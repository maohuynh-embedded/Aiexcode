import * as vscode from "vscode";
import { answerLang, AnswerSink, AssistantDeps, gather, Mode, pickSkills, runJob } from "./assistant";
import { t } from "./i18n";
import { ChatMessage } from "./providers/types";
import { systemPrompt } from "./router";
import { applyWithDiff, ApplyTarget, resolveWorkspacePath, runInTerminal, writeFileWithDiff } from "./apply";
import { sameLanguage } from "./textUtil";
import { AgentUI, Decision, runAgent } from "./agent";
import type { Permission, Todo } from "./agentCore";
import { CheckpointStore, FileChange } from "./checkpoints";

type FromWebview =
  | { type: "ready" }
  | { type: "send"; text: string; mode: Mode; includeContext: boolean; permission?: Permission }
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
  | { kind: "user"; text: string; context?: string; turn?: string }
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
const MAX_HISTORY = 8;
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
  private ready = false;
  private queue: unknown[] = [];
  private waiters: (() => void)[] = [];
  private history: ChatMessage[] = [];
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

  async remember(uri: vscode.Uri): Promise<void> {
    await this.checkpoints.remember(uri);
  }
  todo(items: Todo[]): void {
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
  toolEnd(id: string, ok: boolean, output: string): void {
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
    this.history = [...pick.s.history];
    this.targets.clear();
    this.post({ type: "restore", title: this.session.title, items: this.session.items });
  }

  constructor(private readonly ctx: vscode.ExtensionContext) {
    const update = () => this.post({ type: "context", label: gather(false)?.label ?? "" });
    ctx.subscriptions.push(
      vscode.window.onDidChangeActiveTextEditor(update),
      vscode.window.onDidChangeTextEditorSelection((e) => {
        if (e.textEditor.document.uri.scheme !== "output") update();
      }),
    );
  }

  setDeps(deps: AssistantDeps): void {
    this.deps = deps;
  }

  get mode(): Mode {
    return this.ctx.globalState.get<Mode>("localAiRouter.chatMode", "auto");
  }

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    this.ready = false;
    const media = vscode.Uri.joinPath(this.ctx.extensionUri, "media");
    view.webview.options = { enableScripts: true, localResourceRoots: [media] };
    const n = nonce();
    const script = view.webview.asWebviewUri(vscode.Uri.joinPath(media, "chat.js"));
    const style = view.webview.asWebviewUri(vscode.Uri.joinPath(media, "chat.css"));
    const csp = `default-src 'none'; style-src ${view.webview.cspSource}; img-src ${view.webview.cspSource} data:; script-src 'nonce-${n}';`;
    view.webview.html = `<!DOCTYPE html><html lang="${answerLang()}"><head><meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link href="${style}" rel="stylesheet"></head>
<body><div id="app"></div><script nonce="${n}" src="${script}"></script></body></html>`;
    view.webview.onDidReceiveMessage((m: FromWebview) => this.onMessage(m));
    view.onDidDispose(() => {
      this.view = undefined;
      this.ready = false;
    });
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
      placeholder: t("Ask about your code... (Enter to send, Shift+Enter for a new line, / for skills)"),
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
      local2: t("Local"),
    };
  }

  private async onMessage(m: FromWebview): Promise<void> {
    switch (m.type) {
      case "ready":
        this.ready = true;
        this.view?.webview.postMessage({ type: "init", strings: this.strings(), mode: this.mode, context: gather(false)?.label ?? "", skills: this.skillList(), title: this.session.title, permission: this.permission });
        for (const q of this.queue.splice(0)) this.view?.webview.postMessage(q);
        this.waiters.splice(0).forEach((w) => w());
        return;
      case "send":
        return this.send(m.text, m.mode, m.includeContext, m.permission ?? "ask");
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

  private async send(text: string, mode: Mode, includeContext: boolean, permission: Permission = "ask"): Promise<void> {
    if (!this.deps || this.busy || !text.trim()) return;
    const g = includeContext ? gather(false) : undefined;
    this.user(text, g?.label, g?.target);
    const picked = pickSkills(this.deps, text, g?.language);
    const job = {
      kind: "custom" as const,
      system: systemPrompt(answerLang(), g?.language),
      question: picked.question,
      skills: picked.skills,
      context: g?.context ?? "",
      history: this.history.slice(-MAX_HISTORY),
    };
    this.busy = true;
    try {
      const answer =
        permission === "ask"
          ? await runJob(this.deps, this, job, { mode, files: g?.files ?? [], multiFile: false })
          : await runAgent(this.deps, this, this, {
              question: picked.question,
              context: g?.context ?? "",
              history: job.history,
              skills: picked.skills,
              mode,
              permission,
              always: this.always,
            });
      if (permission === "plan" && answer) this.post({ type: "planReady" });
      if (this.checkpoints.hasChanges(this.turn)) await this.showChanges(this.turn);
      const userTurn = (g ? `${text}\n\n${g.context}` : text).slice(0, MAX_HISTORY_CHARS);
      if (answer) this.history.push({ role: "user", content: userTurn }, { role: "assistant", content: answer.slice(0, MAX_HISTORY_CHARS) });
    } finally {
      this.busy = false;
      this.post({ type: "idle" });
    }
  }

  /** Shows the chat panel and waits until it can receive messages. */
  async reveal(): Promise<AnswerSink> {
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
    if (this.view && this.ready) void this.view.webview.postMessage(msg);
    else this.queue.push(msg);
  }

  // ── AnswerSink ──
  user(text: string, contextLabel?: string, target?: ApplyTarget): void {
    this.pendingTarget = target;
    if (!this.session.title) {
      this.session.title = text.replace(/\s+/g, " ").trim().slice(0, 60);
      this.post({ type: "title", title: this.session.title });
    }
    this.turn = `t${Date.now().toString(36)}${this.turnSeq++}`;
    this.checkpoints.begin(this.turn);
    this.session.items.push({ kind: "user", text: text.slice(0, MAX_ITEM_CHARS), context: contextLabel, turn: this.turn });
    this.post({ type: "user", text, context: contextLabel, turn: this.turn });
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
