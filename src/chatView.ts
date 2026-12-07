import * as vscode from "vscode";
import { answerLang, AnswerSink, AssistantDeps, gather, Mode, pickSkills, runJob } from "./assistant";
import { t } from "./i18n";
import { ChatMessage } from "./providers/types";
import { systemPrompt } from "./router";
import { applyWithDiff, ApplyTarget } from "./apply";

type FromWebview =
  | { type: "ready" }
  | { type: "send"; text: string; mode: Mode; includeContext: boolean }
  | { type: "stop" }
  | { type: "newChat" }
  | { type: "history" }
  | { type: "copy"; code: string }
  | { type: "insert"; code: string }
  | { type: "replace"; code: string }
  | { type: "apply"; code: string; answer: number }
  | { type: "newFile"; code: string; lang: string }
  | { type: "command"; id: string }
  | { type: "setMode"; mode: Mode };

/** One shown item of a conversation, kept so it can be reopened from History. */
type Item =
  | { kind: "user"; text: string; context?: string }
  | { kind: "ai"; location: "local" | "online"; model: string; reason?: string; skills?: string[]; text: string; note?: string }
  | { kind: "error"; message: string };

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
export class ChatView implements vscode.WebviewViewProvider, AnswerSink {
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
      untitled: t("Untitled"),
      history: t("Conversation history"),
      local2: t("Local"),
    };
  }

  private async onMessage(m: FromWebview): Promise<void> {
    switch (m.type) {
      case "ready":
        this.ready = true;
        this.view?.webview.postMessage({ type: "init", strings: this.strings(), mode: this.mode, context: gather(false)?.label ?? "", skills: this.skillList(), title: this.session.title });
        for (const q of this.queue.splice(0)) this.view?.webview.postMessage(q);
        this.waiters.splice(0).forEach((w) => w());
        return;
      case "send":
        return this.send(m.text, m.mode, m.includeContext);
      case "stop":
        this.current?.ctrl.abort();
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
        const ok = await applyWithDiff(target, m.code);
        this.post({ type: "applied", answer: m.answer, ok });
        return;
      }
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

  private async send(text: string, mode: Mode, includeContext: boolean): Promise<void> {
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
      const answer = await runJob(this.deps, this, job, { mode, files: g?.files ?? [], multiFile: false });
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
    this.session.items.push({ kind: "user", text: text.slice(0, MAX_ITEM_CHARS), context: contextLabel });
    this.post({ type: "user", text, context: contextLabel });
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
