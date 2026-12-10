import { exec } from "child_process";
import * as os from "os";
import * as path from "path";
import * as vscode from "vscode";
import { answerLang, anyPrivate, AnswerSink, AssistantDeps, gather, Mode, pickSkills, runJob } from "./assistant";
import { t } from "./i18n";
import { AgentMessage, ChatMessage, estimateTokens, ImageInput } from "./providers/types";
import { FileIndex } from "./mentions";
import { AuditFile, auditReport } from "./auditCore";
import { OllamaProvider } from "./providers/ollama";
import { suggestModels } from "./setup";
import { fillPrompt, INIT_PROMPT, parseCommandFile, parseSlash, REVIEW_PROMPT, SlashCommand } from "./slashCore";
import { COMPACT_PROMPT, compacted, fallbackSummary, shouldCompact, stripThink, transcript } from "./compactCore";
import { systemPrompt } from "./router";
import { applyWithDiff, ApplyTarget, resolveWorkspacePath, runInTerminal, writeFileWithDiff } from "./apply";
import { sameLanguage } from "./textUtil";
import { AgentUI, Decision, runAgent } from "./agent";
import type { Permission, Todo } from "./agentCore";
import { agentHistoryTurn, isContinue } from "./agentCore";
import { CheckpointStore, FileChange } from "./checkpoints";

type FromWebview =
  | { type: "ready" }
  | { type: "send"; text: string; mode: Mode; includeContext: boolean; permission?: Permission; images?: ImageInput[] }
  | { type: "mentionQuery"; q: string; seq: number }
  | { type: "dropUris"; uris: string[] }
  | { type: "openFile"; path: string }
  | { type: "toolStop"; id: string }
  | { type: "toolBackground"; id: string }
  | { type: "setPermission"; permission: Permission }
  | { type: "approval"; id: string; decision: Decision }
  | { type: "approvalDiff"; id: string }
  | { type: "review"; turn: string; uri: string }
  | { type: "undoFile"; turn: string; uri: string }
  | { type: "undoTurn"; turn: string }
  | { type: "rewind"; turn: string }
  | { type: "stop" }
  | { type: "newChat" }
  | { type: "history" }
  | { type: "copy"; code: string }
  | { type: "insert"; code: string }
  | { type: "replace"; code: string }
  | { type: "apply"; code: string; answer: number; lang: string }
  | { type: "applyFile"; code: string; answer: number; path: string }
  | { type: "run"; code: string }
  | { type: "newFile"; code: string; lang: string }
  | { type: "command"; id: string }
  | { type: "setMode"; mode: Mode };

/** One shown item of a conversation, kept so it can be reopened from History. */
type Item =
  | { kind: "user"; text: string; context?: string; turn?: string; images?: number }
  | { kind: "notice"; text: string }
  | { kind: "ai"; location: "local" | "online"; model: string; reason?: string; skills?: string[]; text: string; note?: string; thinking?: string }
  | { kind: "todo"; items: Todo[] }
  | { kind: "changes"; turn: string; files: FileChange[] }
  | { kind: "error"; message: string }
  | { kind: "tool"; id: string; name: string; summary: string; ok?: boolean; output?: string };

interface Session {
  id: string;
  title: string;
  updated: number;
  items: Item[];
  history: ChatMessage[];
}

const SESSIONS_KEY = "localAiRouter.sessions";
const MAX_SESSIONS = 30;
const MAX_ITEM_CHARS = 20000;
const MAX_HISTORY = 16;
const MAX_IMAGES = 5;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const BUILTINS = ["clear", "compact", "init", "review", "audit", "model", "pull", "mcp", "help"] as const;
const MAX_HISTORY_CHARS = 6000;

function nonce(): string {
  let s = "";
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  for (let i = 0; i < 32; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
  return s;
}

/** Sidebar chat, like Copilot Chat: conversation, streamed markdown, code-block actions. */
export class ChatView implements vscode.WebviewViewProvider, AnswerSink, AgentUI {
  static readonly id = "localAiRouter.chat";
  private view?: vscode.WebviewView;
  /** The chat in an editor tab, when opened there (then the side bar shows a note). */
  private panel?: vscode.WebviewPanel;
  /** Where the chat is shown now: the editor tab or the side bar. */
  private get webview(): vscode.Webview | undefined {
    return this.panel?.webview ?? this.view?.webview;
  }
  private ready = false;
  private queue: unknown[] = [];
  private waiters: (() => void)[] = [];
  private history: ChatMessage[] = [];
  private lastTodos: Todo[] = [];
  /** Messages of the last agent run, for "continue". */
  private lastRun: (() => AgentMessage[]) | undefined;
  private current?: { ctrl: AbortController; text: string };
  private busy = false;
  private deps?: AssistantDeps;
  /** Apply target of the last user turn, and of each answer by id. */
  private pendingTarget?: ApplyTarget;
  private targets = new Map<number, ApplyTarget>();
  private nextAnswer = 1;
  private session: Session = ChatView.emptySession();
  /** Pending approvals of the agent, by tool call id. */
  private approvals = new Map<string, { resolve: (d: Decision) => void; diff?: () => Promise<void> }>();
  /** Tools allowed with "Always" in this chat. */
  private always = new Set<string>();
  /** File contents before each turn, for review and undo. */
  private readonly checkpoints = new CheckpointStore();
  private turn = "";
  private turnSeq = 0;
  /** Workspace files for @ mentions. */
  private readonly index = new FileIndex();
  private commandCache: SlashCommand[] = [];

  private builtinCommands(): SlashCommand[] {
    const d: Record<(typeof BUILTINS)[number], string> = {
      clear: t("Start a new chat"),
      compact: t("Summarize the conversation so far to free context (optional: what to keep)"),
      init: t("Study the project and write AGENTS.md for AI agents"),
      review: t("Review the uncommitted git changes"),
      audit: t("Check AGENTS.md, CLAUDE.md, skills and commands for agent anti-patterns"),
      model: t("Choose the model for this chat"),
      mcp: t("Show MCP servers and their tools"),
      pull: t("Download a local model with Ollama (e.g. /pull qwen3:8b)"),
      help: t("Show commands, @ mentions and shortcuts"),
    };
    return BUILTINS.map((name) => ({ name, description: d[name], builtin: true }));
  }

  /** Custom commands: .ai-commands/*.md in the workspace, ~/.ai-router/commands/*.md. */
  private async loadCommands(): Promise<SlashCommand[]> {
    const dirs = [
      ...(vscode.workspace.workspaceFolders ?? []).map((f) => vscode.Uri.joinPath(f.uri, ".ai-commands")),
      vscode.Uri.file(path.join(os.homedir(), ".ai-router", "commands")),
    ];
    const found = new Map<string, SlashCommand>();
    for (const dir of dirs) {
      let entries: [string, vscode.FileType][];
      try {
        entries = await vscode.workspace.fs.readDirectory(dir);
      } catch {
        continue;
      }
      for (const [name, type] of entries) {
        if (type !== vscode.FileType.File || !name.toLowerCase().endsWith(".md")) continue;
        try {
          const text = new TextDecoder().decode(await vscode.workspace.fs.readFile(vscode.Uri.joinPath(dir, name)));
          const cmd = parseCommandFile(name.replace(/\.md$/i, ""), text);
          if (cmd && !found.has(cmd.name) && !(BUILTINS as readonly string[]).includes(cmd.name)) found.set(cmd.name, cmd);
        } catch {
          // unreadable: skip
        }
      }
    }
    this.commandCache = [...this.builtinCommands(), ...found.values()];
    return this.commandCache;
  }

  private commandList(): { name: string; description: string; builtin: boolean }[] {
    return this.commandCache.map((c) => ({ name: c.name, description: c.description, builtin: c.builtin }));
  }

  async commandsChanged(): Promise<void> {
    await this.loadCommands();
    if (this.ready) this.post({ type: "commands", commands: this.commandList() });
  }

  contextUsage(used: number, max: number, model: string): void {
    this.post({ type: "usage", used, max, model });
  }

  private notice(text: string): void {
    this.session.items.push({ kind: "notice", text });
    this.post({ type: "notice", text });
  }

  /** Folds old turns into a summary (with a local model when one runs) to keep the context small. */
  private async compact(force: boolean, focus = ""): Promise<boolean> {
    const limit = vscode.workspace.getConfiguration("localAiRouter").get<number>("chat.autoCompactTokens", 6000);
    const tokens = estimateTokens(this.history.map((m) => m.content).join("\n"));
    if (force ? this.history.length < 2 : !shouldCompact(tokens, limit, this.history.length)) return false;
    const keep = force ? [] : this.history.slice(-2);
    const old = this.history.slice(0, this.history.length - keep.length);
    let summary = "";
    const local = this.deps?.locals().filter((c) => !c.profile.isEmbedding).sort((a, b) => (b.profile.paramsB ?? 0) - (a.profile.paramsB ?? 0))[0];
    if (local) {
      this.status(t("Compacting the conversation..."));
      try {
        const res = await local.provider.chat(
          local.profile.modelId,
          [
            { role: "system", content: COMPACT_PROMPT + (focus ? `\nKeep especially: ${focus}` : "") },
            { role: "user", content: transcript(old) },
          ],
          { noThinking: true, maxTokens: 800 },
        );
        summary = stripThink(res.text);
      } catch (err) {
        this.deps?.log.appendLine(`compact failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (!summary) summary = fallbackSummary(old);
    this.history = compacted(summary, keep);
    const after = estimateTokens(this.history.map((m) => m.content).join("\n"));
    this.notice(t("Conversation compacted: ~{0} → ~{1} tokens", String(tokens), String(after)));
    await this.saveSession();
    return true;
  }

  async remember(uri: vscode.Uri): Promise<void> {
    await this.checkpoints.remember(uri);
  }
  todo(items: Todo[]): void {
    this.lastTodos = items;
    const last = [...this.session.items].reverse().find((x) => x.kind === "todo" || x.kind === "user");
    if (last?.kind === "todo") last.items = items;
    else this.session.items.push({ kind: "todo", items });
    this.post({ type: "todo", items });
  }
  thinking(text: string): void {
    const last = this.session.items[this.session.items.length - 1];
    if (last?.kind === "ai") last.thinking = ((last.thinking ?? "") + text).slice(-MAX_ITEM_CHARS);
    this.post({ type: "thinking", text });
  }

  /** Shows (or refreshes) the "files changed" card of a turn. */
  private async showChanges(turn: string): Promise<void> {
    const files = await this.checkpoints.changes(turn);
    const existing = this.session.items.find((x) => x.kind === "changes" && x.turn === turn) as Extract<Item, { kind: "changes" }> | undefined;
    if (existing) existing.files = files;
    else if (files.length) this.session.items.push({ kind: "changes", turn, files });
    this.post({ type: "changes", turn, files });
    void this.saveSession();
  }

  /** Rebuilds the model history from the shown items (after a rewind). */
  private rebuildHistory(): void {
    this.history = [];
    this.lastRun = undefined;
    let q = "";
    for (const it of this.session.items) {
      if (it.kind === "user") q = it.text;
      else if (it.kind === "ai" && q && it.text) {
        this.history.push({ role: "user", content: q.slice(0, MAX_HISTORY_CHARS) }, { role: "assistant", content: it.text.slice(0, MAX_HISTORY_CHARS) });
        q = "";
      }
    }
  }

  private async rewind(turn: string): Promise<void> {
    const idx = this.session.items.findIndex((x) => x.kind === "user" && x.turn === turn);
    if (idx < 0) return;
    const nFiles = this.checkpoints.filesFrom(turn);
    const both = { label: t("Rewind code and conversation"), detail: t("Undo {0} file changes and remove the chat from this message on", String(nFiles)), code: true, chat: true };
    const code = { label: t("Rewind code only"), detail: t("Undo {0} file changes, keep the chat", String(nFiles)), code: true, chat: false };
    const chat = { label: t("Rewind conversation only"), detail: t("Remove the chat from this message on, keep the files"), code: false, chat: true };
    const pick = await vscode.window.showQuickPick(nFiles ? [both, code, chat] : [chat], { title: t("Rewind to before this message") });
    if (!pick) return;
    this.current?.ctrl.abort();
    this.denyAllPending();
    if (pick.code) await this.checkpoints.rewind(turn);
    if (pick.chat) {
      const text = (this.session.items[idx] as Extract<Item, { kind: "user" }>).text;
      this.session.items = this.session.items.slice(0, idx);
      this.rebuildHistory();
      this.post({ type: "restore", title: this.session.title, items: this.session.items });
      this.post({ type: "prefill", text });
    } else {
      for (const it of this.session.items) if (it.kind === "changes" && it.turn >= turn) it.files = [];
      this.post({ type: "restore", title: this.session.title, items: this.session.items });
    }
    await this.saveSession();
    vscode.window.setStatusBarMessage(t("AI Router: rewound"), 3000);
  }

  get permission(): Permission {
    return this.ctx.globalState.get<Permission>("localAiRouter.chatPermission", "ask");
  }

  // ── AgentUI ──
  toolStart(id: string, name: string, summary: string): void {
    this.session.items.push({ kind: "tool", id, name, summary });
    this.post({ type: "tool", id, name, summary });
  }
  /** Live command output, batched so the webview is not flooded. */
  private outBuf = new Map<string, string>();
  private outTimer?: ReturnType<typeof setTimeout>;
  toolOutput(id: string, chunk: string): void {
    this.outBuf.set(id, (this.outBuf.get(id) ?? "") + chunk);
    this.outTimer ??= setTimeout(() => this.flushOutput(), 120);
  }
  private flushOutput(): void {
    this.outTimer = undefined;
    for (const [id, text] of this.outBuf) this.post({ type: "toolOutput", id, text: text.slice(-20000) });
    this.outBuf.clear();
  }
  toolEnd(id: string, ok: boolean, output: string): void {
    if (this.outTimer) {
      clearTimeout(this.outTimer);
      this.flushOutput();
    }
    const it = this.session.items.find((x) => x.kind === "tool" && x.id === id) as Extract<Item, { kind: "tool" }> | undefined;
    if (it) Object.assign(it, { ok, output: output.slice(0, 4000) });
    this.post({ type: "toolEnd", id, ok, output });
  }
  approve(id: string, title: string, detail: string, diff?: () => Promise<void>): Promise<Decision> {
    return new Promise((resolve) => {
      this.approvals.set(id, { resolve, diff });
      this.post({ type: "approval", id, title, detail, hasDiff: Boolean(diff) });
      if (diff && vscode.workspace.getConfiguration("localAiRouter").get<boolean>("agent.openDiffOnApproval", true)) void diff();
    });
  }
  private denyAllPending(): void {
    for (const [, a] of this.approvals) a.resolve("deny");
    this.approvals.clear();
  }

  private static emptySession(): Session {
    return { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), title: "", updated: Date.now(), items: [], history: [] };
  }

  private sessions(): Session[] {
    return this.ctx.workspaceState.get<Session[]>(SESSIONS_KEY, []);
  }

  private async saveSession(): Promise<void> {
    const s = this.session;
    if (!s.items.length) return;
    s.updated = Date.now();
    s.history = this.history.slice(-MAX_HISTORY * 2);
    const rest = this.sessions().filter((x) => x.id !== s.id);
    await this.ctx.workspaceState.update(SESSIONS_KEY, [s, ...rest].slice(0, MAX_SESSIONS));
  }

  private startNewSession(): void {
    this.current?.ctrl.abort();
    this.denyAllPending();
    this.always.clear();
    this.checkpoints.clear();
    void this.saveSession();
    this.session = ChatView.emptySession();
    this.history = [];
    this.lastRun = undefined;
    this.targets.clear();
    this.post({ type: "clear" });
  }

  private async showHistory(): Promise<void> {
    const list = this.sessions();
    if (!list.length) {
      vscode.window.showInformationMessage(t("No earlier conversations in this workspace yet."));
      return;
    }
    const when = (ms: number) => new Date(ms).toLocaleString();
    const pick = await vscode.window.showQuickPick(
      list.map((s) => ({ label: s.title || t("Untitled"), description: when(s.updated), detail: t("{0} messages", String(s.items.length)), s })),
      { title: t("Conversation history"), placeHolder: t("Pick a conversation to reopen"), matchOnDetail: true },
    );
    if (!pick) return;
    this.current?.ctrl.abort();
    await this.saveSession();
    this.checkpoints.clear();
    this.session = { ...pick.s, items: [...pick.s.items] };
    this.turn = "";
    this.history = [...pick.s.history];
    this.targets.clear();
    this.post({ type: "restore", title: this.session.title, items: this.session.items });
  }

  constructor(private readonly ctx: vscode.ExtensionContext) {
    const update = () => this.post({ type: "context", label: gather(false)?.label ?? "" });
    const cmdWatch = vscode.workspace.createFileSystemWatcher("**/.ai-commands/*.md");
    const reload = () => void this.commandsChanged();
    cmdWatch.onDidCreate(reload);
    cmdWatch.onDidChange(reload);
    cmdWatch.onDidDelete(reload);
    void this.loadCommands();
    ctx.subscriptions.push(
      this.index,
      cmdWatch,
      vscode.window.onDidChangeActiveTextEditor(update),
      vscode.window.onDidChangeTextEditorSelection((e) => {
        if (e.textEditor.document.uri.scheme !== "output") update();
      }),
    );
  }

  setDeps(deps: AssistantDeps): void {
    this.deps = deps;
    deps.shell.onJobsChanged = () => this.post({ type: "jobs", jobs: deps.shell.jobs() });
  }

  get mode(): Mode {
    return this.ctx.globalState.get<Mode>("localAiRouter.chatMode", "auto");
  }

  private chatHtml(webview: vscode.Webview): string {
    const media = vscode.Uri.joinPath(this.ctx.extensionUri, "media");
    const n = nonce();
    const script = webview.asWebviewUri(vscode.Uri.joinPath(media, "chat.js"));
    const style = webview.asWebviewUri(vscode.Uri.joinPath(media, "chat.css"));
    const csp = `default-src 'none'; style-src ${webview.cspSource}; img-src ${webview.cspSource} data:; script-src 'nonce-${n}';`;
    return `<!DOCTYPE html><html lang="${answerLang()}"><head><meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link href="${style}" rel="stylesheet"></head>
<body><div id="app"></div><script nonce="${n}" src="${script}"></script></body></html>`;
  }

  private placeholderHtml(): string {
    return `<!DOCTYPE html><html><head><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';"></head>
<body style="font-family:var(--vscode-font-family);color:var(--vscode-descriptionForeground);padding:16px;text-align:center">
<p>${t("The chat is open in an editor tab.")}</p><p><a href="command:localAiRouter.openChat">${t("Show it")}</a></p>
<p style="font-size:11px">${t("Close the tab to bring the chat back here.")}</p></body></html>`;
  }

  /** Shows the chat UI in a webview and makes it the active one. */
  private attach(webview: vscode.Webview): void {
    this.ready = false;
    webview.options = { enableScripts: true, enableCommandUris: false, localResourceRoots: [vscode.Uri.joinPath(this.ctx.extensionUri, "media")] };
    webview.html = this.chatHtml(webview);
  }

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    view.webview.onDidReceiveMessage((m: FromWebview) => {
      if (!this.panel) void this.onMessage(m);
    });
    view.onDidDispose(() => {
      this.view = undefined;
      if (!this.panel) this.ready = false;
    });
    if (this.panel) this.showPlaceholder();
    else this.attach(view.webview);
  }

  private showPlaceholder(): void {
    if (!this.view) return;
    this.view.webview.options = { enableScripts: false, enableCommandUris: ["localAiRouter.openChat"] };
    this.view.webview.html = this.placeholderHtml();
  }

  /** Moves the chat into an editor tab (or shows that tab). Closing the tab moves it back. */
  async openInEditor(): Promise<void> {
    if (this.panel) {
      this.panel.reveal();
      return;
    }
    const panel = vscode.window.createWebviewPanel(ChatView.id + ".editor", "AI Router", vscode.ViewColumn.Beside, {
      retainContextWhenHidden: true,
    });
    panel.iconPath = vscode.Uri.joinPath(this.ctx.extensionUri, "media", "icon.svg");
    this.panel = panel;
    panel.webview.onDidReceiveMessage((m: FromWebview) => {
      if (this.panel === panel) void this.onMessage(m);
    });
    panel.onDidDispose(() => {
      if (this.panel !== panel) return;
      this.panel = undefined;
      if (this.view) this.attach(this.view.webview);
      else this.ready = false;
    });
    this.attach(panel.webview);
    this.showPlaceholder();
  }

  private skillList(): { name: string; description: string }[] {
    return (this.deps?.skills.all ?? []).filter((s) => !s.always).map((s) => ({ name: s.name, description: s.description }));
  }

  /** Sends the current skill names to the chat (for the /name suggestions). */
  skillsChanged(): void {
    if (this.ready) this.post({ type: "skills", skills: this.skillList() });
  }

  private strings(): Record<string, string> {
    return {
      placeholder: t("Ask about your code... (@ to add files, / for commands and skills, Shift+Enter for a new line)"),
      usageTitle: t("Context used by the last answer: {0} of {1} tokens ({2})"),
      removeImage: t("Remove image"),
      images: t("{0} images"),
      tooManyImages: t("At most 5 images per message."),
      imageTooBig: t("Image is too big (max 5 MB)."),
      send: t("Send"),
      stop: t("Stop"),
      newChat: t("New chat"),
      auto: t("Auto"),
      local: t("Local"),
      online: "Claude",
      modeTitle: t("Auto: local first, Claude for advanced tasks. Local: never uses Claude. Claude: always online."),
      includeContext: t("Include"),
      noContext: t("No file open"),
      copy: t("Copy"),
      copied: t("Copied"),
      insert: t("Insert"),
      replace: t("Replace selection"),
      apply: t("Apply"),
      applyFileTitle: t("Show a diff, then create or update {0}"),
      run: t("Run"),
      runTitle: t("Run in the AI Router terminal (asks first)"),
      stopCmd: t("Stop"),
      toBackground: t("Run in background"),
      jobsTitle: t("Background commands"),
      jobExit: t("ended ({0})"),
      applyTitle: t("Show a diff, then write this code into the file you asked about"),
      applied: t("Applied"),
      newFile: t("New file"),
      you: t("You"),
      welcomeTitle: t("AI Router chat"),
      welcomeText: t("Local AI answers first, so most questions cost no tokens. Claude is used for advanced tasks, after asking you."),
      explain: t("Explain code"),
      tests: t("Generate tests"),
      analyze: t("Analyze problems / bugs"),
      refactor: t("Refactor"),
      thinking: t("Working..."),
      skills: t("Skills"),
      permAsk: t("Ask"),
      permPlan: t("Plan"),
      permPlanTitle: t("Plan: the AI reads the project and writes a plan; nothing changes until you approve (Shift+Tab to switch)"),
      runPlanManual: t("Carry out the plan (ask before each change)"),
      runPlanAuto: t("Carry out the plan (auto-run)"),
      executePlan: t("Carry out the plan above."),
      thinkingLabel: t("Thinking"),
      todoTitle: t("Tasks"),
      changesTitle: t("{0} files changed"),
      review: t("Review"),
      undo: t("Undo"),
      undoAll: t("Undo all"),
      rewind: t("Rewind to before this message"),
      fileNew: t("new"),
      fileDeleted: t("deleted"),
      permManual: t("Manual"),
      permAuto: t("Auto-run"),
      permAskTitle: t("Ask: only answers, changes nothing (Shift+Tab to switch)"),
      permManualTitle: t("Manual: the AI works on files and commands, asking before each change (Shift+Tab to switch)"),
      permAutoTitle: t("Auto: the AI edits files and runs commands by itself; risky commands still ask (Shift+Tab to switch)"),
      allow: t("Allow"),
      always: t("Always allow in this chat"),
      deny: t("Deny"),
      viewDiff: t("View diff"),
      allowed: t("Allowed"),
      denied: t("Denied"),
      untitled: t("Untitled"),
      history: t("Conversation history"),
      openInEditor: t("Open the chat in an editor tab"),
      local2: t("Local"),
    };
  }

  private async onMessage(m: FromWebview): Promise<void> {
    switch (m.type) {
      case "ready":
        this.ready = true;
        this.webview?.postMessage({
          type: "init", strings: this.strings(), mode: this.mode, context: gather(false)?.label ?? "", skills: this.skillList(),
          title: this.session.title, permission: this.permission, commands: this.commandList(),
        });
        // A new webview (editor tab, reload): show the conversation again.
        if (this.session.items.length) this.webview?.postMessage({ type: "restore", title: this.session.title, items: this.session.items });
        for (const q of this.queue.splice(0)) this.webview?.postMessage(q);
        this.waiters.splice(0).forEach((w) => w());
        return;
      case "send":
        return this.send(m.text, m.mode, m.includeContext, m.permission ?? "ask", m.images);
      case "mentionQuery":
        this.post({ type: "mentionResults", seq: m.seq, items: await this.index.query(m.q) });
        return;
      case "dropUris": {
        const rel = this.index.relative(m.uris);
        if (rel.length) this.post({ type: "insertText", text: rel.map((p) => "@" + p).join(" ") + " " });
        else vscode.window.showWarningMessage(t("Only files inside the open workspace can be added."));
        return;
      }
      case "toolStop":
        this.deps?.shell.kill(m.id);
        return;
      case "toolBackground":
        this.deps?.shell.detach(m.id);
        return;
      case "openFile": {
        const uri = resolveWorkspacePath(m.path.replace(/\/$/, ""));
        if (uri) await vscode.commands.executeCommand(m.path.endsWith("/") ? "revealInExplorer" : "vscode.open", uri);
        return;
      }
      case "stop":
        this.current?.ctrl.abort();
        this.denyAllPending();
        return;
      case "setPermission":
        await this.ctx.globalState.update("localAiRouter.chatPermission", m.permission);
        return;
      case "approval": {
        const a = this.approvals.get(m.id);
        this.approvals.delete(m.id);
        a?.resolve(m.decision);
        return;
      }
      case "approvalDiff":
        await this.approvals.get(m.id)?.diff?.();
        return;
      case "review":
        await this.checkpoints.review(m.turn, m.uri);
        return;
      case "undoFile":
        await this.checkpoints.undoFile(m.turn, m.uri);
        await this.showChanges(m.turn);
        return;
      case "undoTurn": {
        for (const f of await this.checkpoints.changes(m.turn)) await this.checkpoints.undoFile(m.turn, f.uri);
        await this.showChanges(m.turn);
        return;
      }
      case "rewind":
        await this.rewind(m.turn);
        return;
      case "newChat":
        this.startNewSession();
        return;
      case "history":
        await this.showHistory();
        return;
      case "setMode":
        await this.ctx.globalState.update("localAiRouter.chatMode", m.mode);
        return;
      case "copy":
        await vscode.env.clipboard.writeText(m.code);
        return;
      case "insert":
      case "replace": {
        const editor = vscode.window.visibleTextEditors.find((e) => e.document.uri.scheme !== "output") ?? vscode.window.activeTextEditor;
        if (!editor) {
          vscode.window.showWarningMessage(t("Open a file first."));
          return;
        }
        await editor.edit((b) => {
          if (m.type === "replace" && !editor.selection.isEmpty) b.replace(editor.selection, m.code);
          else b.insert(editor.selection.active, m.code);
        });
        await vscode.window.showTextDocument(editor.document, editor.viewColumn);
        return;
      }
      case "apply": {
        const target = this.targets.get(m.answer);
        if (!target) {
          vscode.window.showWarningMessage(t("This answer is not linked to a file. Use Insert or Replace selection."));
          return;
        }
        const doc = await vscode.workspace.openTextDocument(target.uri);
        if (m.lang && !sameLanguage(m.lang, doc.languageId)) {
          vscode.window.showWarningMessage(
            t("This block is {0}, but {1} is {2}. Not applied: use New file or Copy.", m.lang, vscode.workspace.asRelativePath(target.uri), doc.languageId),
          );
          this.post({ type: "applied", answer: m.answer, ok: false });
          return;
        }
        this.checkpoints.begin(this.turn);
        await this.checkpoints.remember(target.uri);
        const ok = await applyWithDiff(target, m.code);
        this.post({ type: "applied", answer: m.answer, ok });
        if (ok) await this.showChanges(this.turn);
        return;
      }
      case "applyFile": {
        const uri = resolveWorkspacePath(m.path);
        if (!uri) {
          vscode.window.showWarningMessage(t("{0} is outside the open workspace, so it was not written.", m.path));
          this.post({ type: "applied", answer: m.answer, ok: false });
          return;
        }
        this.checkpoints.begin(this.turn);
        await this.checkpoints.remember(uri);
        const ok = await writeFileWithDiff(uri, m.code.endsWith("\n") ? m.code : m.code + "\n");
        this.post({ type: "applied", answer: m.answer, ok });
        if (ok) await this.showChanges(this.turn);
        return;
      }
      case "run":
        await runInTerminal(m.code);
        return;
      case "newFile": {
        const doc = await vscode.workspace.openTextDocument({ content: m.code, language: m.lang || undefined });
        await vscode.window.showTextDocument(doc);
        return;
      }
      case "command":
        if (/^localAiRouter\.[a-zA-Z]+$/.test(m.id)) await vscode.commands.executeCommand(m.id);
        return;
    }
  }

  private async send(text: string, mode: Mode, includeContext: boolean, permission: Permission = "ask", images?: ImageInput[]): Promise<void> {
    if (!this.deps || this.busy || !text.trim()) {
      if (!this.busy) this.post({ type: "idle" });
      return;
    }
    this.busy = true;
    try {
      const slash = parseSlash(text);
      const cmd = slash && (this.commandCache.length ? this.commandCache : await this.loadCommands()).find((c) => c.name === slash.name);
      if (slash && cmd?.builtin) return await this.builtin(slash.name, slash.args, text, mode, permission);
      if (slash && cmd?.prompt) {
        return await this.ask(text, fillPrompt(cmd.prompt, slash.args), mode, includeContext, cmd.permission ?? permission, images);
      }
      await this.ask(text, text, mode, includeContext, permission, images);
    } finally {
      this.busy = false;
      this.post({ type: "idle" });
    }
  }

  private async builtin(name: string, args: string, shown: string, mode: Mode, permission: Permission): Promise<void> {
    switch (name) {
      case "clear":
        this.startNewSession();
        return;
      case "compact":
        if (!(await this.compact(true, args))) this.notice(t("Nothing to compact yet."));
        return;
      case "help":
        return this.help();
      case "model":
        return this.pickModel();
      case "mcp":
        await vscode.commands.executeCommand("localAiRouter.mcpServers");
        return;
      case "pull":
        return this.pullModel(args);
      case "audit":
        return this.audit(args);
      case "init":
        return this.ask(shown, INIT_PROMPT + (args ? `\n\nAlso: ${args}` : ""), mode, false, permission === "auto" ? "auto" : "manual");
      case "review": {
        const diff = await this.gitChanges();
        if (!diff) {
          this.notice(t("No uncommitted changes found (or this is not a git repository)."));
          return;
        }
        return this.ask(shown, REVIEW_PROMPT + (args ? `\n\nFocus: ${args}` : ""), mode, false, "ask", undefined, diff);
      }
    }
  }

  /** /audit: rule-based check of the instructions every agent reads (no model call, no tokens). */
  private async audit(args: string): Promise<void> {
    const files: AuditFile[] = [];
    const read = async (uri: vscode.Uri, kind: AuditFile["kind"]) => {
      try {
        files.push({ path: vscode.workspace.asRelativePath(uri, false), text: new TextDecoder().decode(await vscode.workspace.fs.readFile(uri)), kind });
      } catch {
        // missing
      }
    };
    const ex = "**/{node_modules,.git,dist,out,build}/**";
    for (const u of await vscode.workspace.findFiles("{AGENTS.md,CLAUDE.md,GEMINI.md,.cursorrules,.github/copilot-instructions.md,**/AGENTS.md,**/CLAUDE.md}", ex, 50)) await read(u, "rules");
    for (const u of await vscode.workspace.findFiles("{.ai-skills,.claude/skills,.agents/skills,.codex/skills}/**/SKILL.md", ex, 500)) await read(u, "skill");
    for (const u of await vscode.workspace.findFiles("{.ai-commands,.claude/commands,.github/prompts,.github/instructions}/**/*.md", ex, 200)) await read(u, "command");
    if (/user|global|all/i.test(args)) for (const s of this.deps?.skills.all ?? []) if (!files.some((f) => s.path.endsWith(f.path))) files.push({ path: s.path, text: (await vscode.workspace.fs.readFile(vscode.Uri.file(s.path)).then((b) => new TextDecoder().decode(b), () => "")), kind: s.always ? "rules" : "skill" });
    this.begin({ location: "local", model: "AI Router audit" });
    this.append(files.length ? auditReport(files) : t("No AGENTS.md, CLAUDE.md, skills or commands found in this workspace."));
    this.append("\n\n" + t("Rules: emphasis words, checking after every step, forced sub-agents or thinking formats, tiny token budgets, long fixed procedures, long always-sent files, weak skill descriptions, missing done criteria. `/audit all` also checks your global skills."));
    this.end(t("{0} files checked, no tokens used", String(files.length)));
  }

  private help(): void {
    const lines = [
      `**${t("Commands")}**`,
      ...this.commandCache.map((c) => `- \`/${c.name}\` — ${c.description}${c.builtin ? "" : " *(custom)*"}`),
      "",
      `**${t("Skills")}**: ${this.skillList().map((s) => "`/" + s.name + "`").join(", ") || t("none yet")}`,
      "",
      `**@**: ${t("type @ to add a file or folder (@src/) to the message; drag files from the Explorer with Shift held.")}`,
      `**${t("Images")}**: ${t("paste or drop images; they go to vision models only.")}`,
      `**Shift+Tab**: ${t("switch Ask / Plan / Manual / Auto-run.")}  **↑ / ↓**: ${t("earlier messages.")}`,
      "",
      t("Custom commands: put Markdown files in .ai-commands/ (project) or ~/.ai-router/commands/ (all projects). $ARGUMENTS is replaced by what you type after the command."),
    ];
    this.begin({ location: "local", model: "AI Router" });
    this.append(lines.join("\n"));
    this.end("");
  }

  private async pickModel(): Promise<void> {
    const locals = (this.deps?.locals() ?? []).filter((c) => !c.profile.isEmbedding);
    const cfg = vscode.workspace.getConfiguration("localAiRouter");
    const pinned = cfg.get<string>("localModel", "");
    type P = vscode.QuickPickItem & { mode: Mode; model?: string };
    const items: P[] = [
      { label: "$(sparkle) " + t("Auto"), description: t("local first, Claude for advanced tasks"), mode: "auto", model: "" },
      ...locals.map((c): P => ({
        label: "$(device-desktop) " + c.profile.modelId,
        description: [c.profile.paramsB ? `${c.profile.paramsB}B` : "", c.profile.tools ? "tools" : "", c.profile.vision ? "vision" : "", c.profile.modelId === pinned ? "✓" : ""].filter(Boolean).join(" · "),
        mode: "local",
        model: c.profile.modelId,
      })),
      { label: "$(cloud) Claude", description: cfg.get<string>("claude.model", "claude-opus-5-5"), mode: "online" },
      { label: "$(cloud-download) " + t("Download a local model..."), mode: "auto", model: "__install" },
    ];
    const pick = await vscode.window.showQuickPick(items, { title: t("Choose the model for this chat") });
    if (!pick) return;
    if (pick.model === "__install") return this.pullModel("");
    if (pick.model !== undefined) await cfg.update("localModel", pick.model, vscode.ConfigurationTarget.Global);
    await this.ctx.globalState.update("localAiRouter.chatMode", pick.mode);
    this.post({ type: "mode", mode: pick.mode });
    this.notice(t("Model: {0}", pick.label.replace(/^\$\([\w-]+\)\s*/, "")));
  }

  /** Downloads a model through Ollama's API with progress in the chat. */
  private async pullModel(name: string): Promise<void> {
    const ep = vscode.workspace.getConfiguration("localAiRouter").get<{ kind: string; url: string }[]>("endpoints", []).find((e) => e.kind === "ollama");
    const ollama = new OllamaProvider("pull", "Ollama", ep?.url ?? "http://localhost:11434");
    try {
      await ollama.listModels(AbortSignal.timeout(3000));
    } catch {
      this.notice(t("Ollama is not running. Install or start it first."));
      await vscode.commands.executeCommand("localAiRouter.setupLocalAi");
      return;
    }
    if (!name) {
      const s = suggestModels();
      const ram = Math.round(os.totalmem() / 1024 ** 3);
      type P = vscode.QuickPickItem & { id?: string };
      const items: P[] = [
        { label: s.chat, description: t("chat, explain, refactor"), id: s.chat },
        { label: s.autocomplete, description: t("inline code suggestions"), id: s.autocomplete },
        { label: ram >= 24 ? "qwen2.5vl:7b" : "gemma3:4b", description: t("reads images and diagrams"), id: ram >= 24 ? "qwen2.5vl:7b" : "gemma3:4b" },
        { label: "$(edit) " + t("Other model name..."), id: "" },
      ];
      const pick = await vscode.window.showQuickPick(items, { title: t("Models suggested for this machine ({0} GB RAM)", ram) });
      if (!pick) return;
      name =
        pick.id ||
        (await vscode.window.showInputBox({ prompt: t("Model name from ollama.com/library, e.g. qwen3:8b"), validateInput: (v) => (/^[\w./:-]+$/.test(v.trim()) ? "" : t("Invalid name")) }))?.trim() ||
        "";
      if (!name) return;
    }
    if (!/^[\w./:-]+$/.test(name)) {
      this.notice(t("Invalid model name: {0}", name));
      return;
    }
    const ctrl = new AbortController();
    this.current = { ctrl, text: "" };
    let last = "";
    try {
      await ollama.pull(
        name,
        (status, pct) => {
          const line = pct !== undefined ? `${t("Downloading {0}", name)} · ${status} · ${pct}%` : `${name} · ${status}`;
          if (line !== last) this.status((last = line));
        },
        ctrl.signal,
      );
      this.notice(t("Model {0} is ready.", name));
      await vscode.commands.executeCommand("localAiRouter.refresh");
    } catch (err) {
      this.notice(ctrl.signal.aborted ? t("Download stopped.") : t("Download failed: {0}", err instanceof Error ? err.message : String(err)));
    } finally {
      this.current = undefined;
    }
  }

  /** `git diff HEAD` and untracked files of the first workspace folder. */
  private gitChanges(): Promise<string> {
    const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!root) return Promise.resolve("");
    const run = (cmd: string) =>
      new Promise<string>((resolve) => exec(cmd, { cwd: root, maxBuffer: 8 * 1024 * 1024, timeout: 15000 }, (err, out) => resolve(err ? "" : out)));
    return Promise.all([run("git diff HEAD --stat"), run("git diff HEAD"), run("git ls-files --others --exclude-standard")]).then(([stat, diff, untracked]) => {
      if (!stat.trim() && !untracked.trim()) return "";
      const body = diff.length > 60000 ? diff.slice(0, 60000) + "\n[...diff cut]" : diff;
      return `Changed files:\n${stat}\n${untracked.trim() ? `New (untracked) files:\n${untracked}\n` : ""}\n\`\`\`diff\n${body}\n\`\`\``;
    });
  }

  /** One normal turn: shown text, the question for the model, context, then answer or agent run. */
  private async ask(
    shown: string, question: string, mode: Mode, includeContext: boolean, permission: Permission, images?: ImageInput[], extraContext = "",
  ): Promise<void> {
    if (!this.deps) return;
    const imgs = (images ?? []).filter((i) => /^image\/(png|jpeg|gif|webp)$/.test(i.mime) && i.data.length * 0.75 <= MAX_IMAGE_BYTES).slice(0, MAX_IMAGES);
    await this.compact(false);
    const g = includeContext ? gather(false) : undefined;
    const mentioned = await this.index.context(question);
    const context = [g?.context, mentioned.text, extraContext].filter(Boolean).join("\n\n");
    const files = [...(g?.files ?? []), ...mentioned.files];
    const label = [g?.label, ...mentioned.labels.filter((l) => l !== g?.label)].filter(Boolean).join(", ");
    this.user(shown, label || undefined, g?.target, imgs.length);
    const picked = await pickSkills(this.deps, question, g?.language, files.map((f) => (typeof f === "string" ? f : vscode.workspace.asRelativePath(f as vscode.Uri, false))));
    const history = this.history.slice(-MAX_HISTORY);
    const workLog: string[] = [];
    const prevTodos = this.lastTodos;
    this.lastTodos = [];
    // "tiếp tục" / "continue" right after an agent run goes on from that run's messages.
    const resume = permission !== "ask" && this.lastRun && isContinue(question) ? this.lastRun() : undefined;
    if (resume) this.lastTodos = prevTodos;
    this.lastRun = undefined;
    const answer =
      permission === "ask"
        ? await runJob(
            this.deps,
            this,
            {
              kind: "custom",
              system: systemPrompt(answerLang(), g?.language),
              question: picked.question,
              skills: picked.skills,
              context,
              history,
              images: imgs.length ? imgs : undefined,
            },
            { mode, files, multiFile: mentioned.files.length > 1 },
          )
        : await runAgent(this.deps, this, this, {
            workLog,
            resume,
            keepMessages: (read) => (this.lastRun = read),
            question: picked.question,
            context,
            history,
            skills: picked.skills,
            mode,
            permission,
            always: this.always,
            images: imgs.length ? imgs : undefined,
            privateFiles: await anyPrivate(files, this.deps),
          });
    if (permission === "plan" && answer) this.post({ type: "planReady" });
    if (this.checkpoints.hasChanges(this.turn)) await this.showChanges(this.turn);
    const userTurn = (context ? `${question}\n\n${context}` : question).slice(0, MAX_HISTORY_CHARS);
    const turn = agentHistoryTurn((answer ?? "").slice(0, Math.max(1000, MAX_HISTORY_CHARS - 3000)), workLog, this.lastTodos);
    if (turn) this.history.push({ role: "user", content: userTurn }, { role: "assistant", content: turn.slice(0, MAX_HISTORY_CHARS) });
  }

  /** Shows the chat panel and waits until it can receive messages. */
  async reveal(): Promise<AnswerSink> {
    if (this.panel) {
      this.panel.reveal(undefined, true);
      return this;
    }
    try {
      await vscode.commands.executeCommand(`${ChatView.id}.focus`);
    } catch {
      // Older VS Code, or the view was moved/hidden: open the AI Router side bar, then try again.
      try {
        await vscode.commands.executeCommand("workbench.view.extension.localAiRouterChat");
        await vscode.commands.executeCommand(`${ChatView.id}.focus`);
      } catch {
        const reload = t("Reload window");
        void vscode.window
          .showWarningMessage(t("AI Router chat panel is not available. Reload the window after installing or updating the extension."), reload)
          .then((r) => r === reload && vscode.commands.executeCommand("workbench.action.reloadWindow"));
      }
    }
    if (!this.ready) {
      await new Promise<void>((resolve) => {
        this.waiters.push(resolve);
        setTimeout(resolve, 3000);
      });
    }
    return this;
  }

  private post(msg: unknown): void {
    if (this.webview && this.ready) void this.webview.postMessage(msg);
    else this.queue.push(msg);
  }

  // ── AnswerSink ──
  user(text: string, contextLabel?: string, target?: ApplyTarget, images = 0): void {
    this.pendingTarget = target;
    if (!this.session.title) {
      this.session.title = text.replace(/\s+/g, " ").trim().slice(0, 60);
      this.post({ type: "title", title: this.session.title });
    }
    this.turn = `t${Date.now().toString(36)}${this.turnSeq++}`;
    this.checkpoints.begin(this.turn);
    this.session.items.push({ kind: "user", text: text.slice(0, MAX_ITEM_CHARS), context: contextLabel, turn: this.turn, ...(images ? { images } : {}) });
    this.post({ type: "user", text, context: contextLabel, turn: this.turn, images });
  }
  begin(meta: { location: "local" | "online"; model: string; reason?: string; skills?: string[] }): AbortSignal {
    this.current = { ctrl: new AbortController(), text: "" };
    const id = this.nextAnswer++;
    if (this.pendingTarget) this.targets.set(id, this.pendingTarget);
    this.session.items.push({ kind: "ai", ...meta, text: "" });
    this.post({ type: "begin", ...meta, id, canApply: Boolean(this.pendingTarget) });
    return this.current.ctrl.signal;
  }
  append(text: string): void {
    if (this.current) this.current.text += text;
    this.post({ type: "delta", text });
  }
  end(note: string): void {
    const last = this.session.items[this.session.items.length - 1];
    if (last?.kind === "ai") {
      last.text = (this.current?.text ?? "").slice(0, MAX_ITEM_CHARS);
      last.note = note;
    }
    this.post({ type: "end", note });
    void this.saveSession();
    this.current = undefined;
  }
  fail(message: string): void {
    const last = this.session.items[this.session.items.length - 1];
    if (last?.kind === "ai" && this.current) last.text = this.current.text.slice(0, MAX_ITEM_CHARS);
    this.session.items.push({ kind: "error", message });
    this.post({ type: "fail", message });
    void this.saveSession();
    this.current = undefined;
  }
  status(text: string): void {
    this.post({ type: "status", text });
  }
}
