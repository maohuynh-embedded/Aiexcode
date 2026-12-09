// Integration with VS Code's own Chat view:
//  1. "AI Router" models in the chat model picker (Language Model Chat Provider API).
//  2. The @router chat participant, with Apply buttons that show a diff first.
import * as vscode from "vscode";
import { applyWithDiff, ApplyTarget } from "./apply";
import { answerLang, AnswerSink, AssistantDeps, gather, Job, Mode, pickSkills, runJob } from "./assistant";
import { t } from "./i18n";
import { lastCodeBlock } from "./textUtil";
import { ChatMessage, estimateTokens } from "./providers/types";
import { systemPrompt, TaskKind, taskPrompt } from "./router";

export const VENDOR = "local-ai-router";
const AUTO = "auto";
const CLAUDE = "claude";

function cfg() {
  return vscode.workspace.getConfiguration("localAiRouter");
}

/** Text of a chat message (tool calls and images are not supported, so they are skipped). */
function textOf(content: ReadonlyArray<unknown>): string {
  return content
    .map((p) => (p instanceof vscode.LanguageModelTextPart ? p.value : typeof p === "string" ? p : ""))
    .join("");
}


/** Adds AbortSignal from a CancellationToken. */
function abortOn(token: vscode.CancellationToken): AbortController {
  const ctrl = new AbortController();
  if (token.isCancellationRequested) ctrl.abort();
  token.onCancellationRequested(() => ctrl.abort());
  return ctrl;
}

// ─────────────────────────── 1. Models in the chat model picker ───────────────────────────

export class RouterModelProvider implements vscode.LanguageModelChatProvider {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeLanguageModelChatInformation = this.changed.event;

  constructor(private readonly deps: AssistantDeps) {}

  /** Call when the list of local models or the Claude sign-in changes. */
  refresh(): void {
    this.changed.fire();
  }

  async provideLanguageModelChatInformation(): Promise<vscode.LanguageModelChatInformation[]> {
    const locals = this.deps.locals().filter((c) => !c.profile.isEmbedding);
    const biggest = Math.max(8192, ...locals.map((c) => c.profile.contextLength ?? 8192));
    const models: vscode.LanguageModelChatInformation[] = [
      {
        id: AUTO,
        name: t("AI Router (auto: local first)"),
        family: "ai-router",
        version: "1",
        detail: t("Local AI first, Claude for advanced tasks"),
        tooltip: t("Routes each request: local models for simple tasks (no tokens), Claude for advanced ones after asking you."),
        maxInputTokens: (await this.deps.claude.hasKey()) ? 200_000 : biggest,
        maxOutputTokens: 8192,
        capabilities: { toolCalling: false, imageInput: false },
      },
    ];
    for (const c of locals) {
      models.push({
        id: c.profile.key,
        name: `${c.profile.modelId}`,
        family: c.profile.modelId.split(/[:/]/)[0],
        version: c.profile.modelId,
        detail: t("Local · {0}", c.provider.name),
        maxInputTokens: c.profile.contextLength ?? 8192,
        maxOutputTokens: 4096,
        capabilities: { toolCalling: false, imageInput: false },
      });
    }
    if (await this.deps.claude.hasKey()) {
      const model = cfg().get<string>("claude.model", "claude-opus-5-5");
      models.push({
        id: CLAUDE,
        name: t("Claude via AI Router ({0})", model),
        family: "claude",
        version: model,
        detail: t("Online · counts against your budget"),
        maxInputTokens: 200_000,
        maxOutputTokens: 16_000,
        capabilities: { toolCalling: false, imageInput: false },
      });
    }
    return models;
  }

  async provideLanguageModelChatResponse(
    model: vscode.LanguageModelChatInformation,
    messages: readonly vscode.LanguageModelChatRequestMessage[],
    _options: vscode.ProvideLanguageModelChatResponseOptions,
    progress: vscode.Progress<vscode.LanguageModelResponsePart>,
    token: vscode.CancellationToken,
  ): Promise<void> {
    const conv: ChatMessage[] = messages.map((m) => ({
      role: m.role === vscode.LanguageModelChatMessageRole.Assistant ? "assistant" : "user",
      content: textOf(m.content),
    }));
    let lastUser = conv.length - 1;
    while (lastUser >= 0 && conv[lastUser].role !== "user") lastUser--;
    const question = lastUser >= 0 ? conv[lastUser].content : "";
    const picked = await pickSkills(this.deps, question);
    const job: Job = {
      kind: "custom",
      system: systemPrompt(answerLang()),
      question: picked.question,
      context: "",
      history: conv.slice(0, Math.max(lastUser, 0)),
      skills: picked.skills,
    };

    let deps = this.deps;
    let mode: Mode = "auto";
    if (model.id === CLAUDE) mode = "online";
    else if (model.id !== AUTO) {
      mode = "local";
      deps = { ...this.deps, locals: () => this.deps.locals().filter((c) => c.profile.key === model.id) };
    }

    const ctrl = abortOn(token);
    let failed = "";
    const sink: AnswerSink = {
      user: () => undefined,
      begin: (meta) => {
        // Only "auto" says where it went; a picked model is already named in the picker.
        if (model.id === AUTO) {
          const where = meta.location === "local" ? `🖥 ${t("Local")}` : "☁️ Claude";
          progress.report(new vscode.LanguageModelTextPart(`*${where} · ${meta.model}*\n\n`));
        }
        return ctrl.signal;
      },
      append: (s) => progress.report(new vscode.LanguageModelTextPart(s)),
      end: () => undefined,
      fail: (msg) => (failed = msg),
      status: () => undefined,
    };
    const answer = await runJob(deps, sink, job, { mode, files: [], multiFile: false });
    if (!answer && failed && !token.isCancellationRequested) throw new Error(`AI Router: ${failed}`);
  }

  async provideTokenCount(_model: vscode.LanguageModelChatInformation, text: string | vscode.LanguageModelChatRequestMessage): Promise<number> {
    return estimateTokens(typeof text === "string" ? text : textOf(text.content));
  }
}

// ─────────────────────────── 2. The @router chat participant ───────────────────────────

const COMMAND_KIND: Record<string, TaskKind> = { explain: "explain", tests: "tests", refactor: "refactor", analyze: "analyze", comment: "comment" };

/** Reads the files and selections attached with # (or drag and drop) in the chat. */
async function referencesContext(refs: readonly vscode.ChatPromptReference[]): Promise<{ text: string; files: vscode.Uri[]; target?: ApplyTarget }> {
  const parts: string[] = [];
  const files: vscode.Uri[] = [];
  let target: ApplyTarget | undefined;
  for (const r of refs) {
    let uri: vscode.Uri | undefined;
    let range: vscode.Range | undefined;
    if (r.value instanceof vscode.Uri) uri = r.value;
    else if (r.value instanceof vscode.Location) {
      uri = r.value.uri;
      range = r.value.range;
    } else if (typeof r.value === "string") {
      parts.push(r.value);
      continue;
    }
    if (!uri || uri.scheme !== "file") continue;
    try {
      const doc = await vscode.workspace.openTextDocument(uri);
      const full = new vscode.Range(0, 0, doc.lineCount, 0);
      const text = doc.getText(range ?? full);
      const name = vscode.workspace.asRelativePath(uri);
      const label = range ? `${name}:${range.start.line + 1}-${range.end.line + 1}` : name;
      parts.push(`File: ${label}\n\`\`\`${doc.languageId}\n${text}\n\`\`\``);
      files.push(uri);
      target ??= { uri, range: range ?? doc.validateRange(full), wholeFile: !range };
    } catch {
      // Not a text file: skip it.
    }
  }
  return { text: parts.join("\n\n"), files, target };
}

function historyOf(ctx: vscode.ChatContext): ChatMessage[] {
  const out: ChatMessage[] = [];
  for (const turn of ctx.history.slice(-8)) {
    if (turn instanceof vscode.ChatRequestTurn) out.push({ role: "user", content: turn.prompt.slice(0, 6000) });
    else if (turn instanceof vscode.ChatResponseTurn) {
      const text = turn.response
        .map((p) => (p instanceof vscode.ChatResponseMarkdownPart ? p.value.value : ""))
        .join("")
        .slice(0, 6000);
      if (text) out.push({ role: "assistant", content: text });
    }
  }
  return out;
}

export function registerRouterParticipant(context: vscode.ExtensionContext, deps: AssistantDeps): void {
  const handler: vscode.ChatRequestHandler = async (request, chatContext, stream, token) => {
    const mode: Mode = request.command === "local" ? "local" : request.command === "claude" ? "online" : "auto";
    const kind: TaskKind = COMMAND_KIND[request.command ?? ""] ?? "custom";
    const refs = await referencesContext(request.references);
    // Without # references, use the open editor (selection, or the whole file).
    const g = refs.text ? undefined : gather(false);
    const contextText = refs.text || g?.context || "";
    const target = refs.target ?? g?.target;
    const prompt = request.prompt.trim() || (kind !== "custom" ? taskPrompt(kind, answerLang()) : "");
    if (!prompt) {
      stream.markdown(t("Ask a question, or use /explain, /tests, /refactor, /analyze, /local, /claude."));
      return;
    }
    if (g?.target && !refs.text) stream.reference(g.target.wholeFile ? g.target.uri : new vscode.Location(g.target.uri, g.target.range));
    const picked = await pickSkills(deps, prompt, g?.language);
    const job: Job = {
      kind,
      system: systemPrompt(answerLang(), g?.language),
      question: picked.question,
      context: contextText,
      history: historyOf(chatContext),
      skills: picked.skills,
    };
    const ctrl = abortOn(token);
    const sink: AnswerSink = {
      user: () => undefined,
      begin: (meta) => {
        const where = meta.location === "local" ? `🖥 **${t("Local")}**` : "☁️ **Claude**";
        const skills = meta.skills?.length ? ` · ${t("Skills")}: ${meta.skills.map((s) => "`/" + s + "`").join(" ")}` : "";
        stream.markdown(`${where} · \`${meta.model}\`${skills}  \n*${meta.reason ?? ""}*\n\n`);
        return ctrl.signal;
      },
      append: (s) => stream.markdown(s),
      end: (note) => stream.markdown(`\n\n*${note}*`),
      fail: (msg) => stream.markdown(`\n\n⚠️ ${msg}`),
      status: (s) => stream.progress(s),
    };
    const answer = await runJob(deps, sink, job, { mode, files: refs.files.length ? refs.files : g?.files ?? [], multiFile: refs.files.length > 1 });
    const code = answer && lastCodeBlock(answer);
    if (code && target) {
      stream.button({ command: "localAiRouter.applyCode", title: "✓ " + t("Apply"), tooltip: t("Show a diff, then write this code into the file you asked about"), arguments: [target, code] });
    }
    if (code) {
      stream.button({ command: "localAiRouter.newFileFromCode", title: t("New file"), arguments: [code] });
    }
  };

  const participant = vscode.chat.createChatParticipant("localAiRouter.router", handler);
  participant.iconPath = vscode.Uri.joinPath(context.extensionUri, "media", "icon.svg");
  participant.followupProvider = {
    provideFollowups: () => [
      { prompt: t("Write tests for this"), command: "tests", label: t("Generate tests") },
      { prompt: t("Ask Claude for a deeper answer"), command: "claude", label: t("Ask Claude") },
    ],
  };
  context.subscriptions.push(
    participant,
    vscode.commands.registerCommand("localAiRouter.applyCode", (target: ApplyTarget, code: string) => applyWithDiff(target, code)),
    vscode.commands.registerCommand("localAiRouter.newFileFromCode", async (code: string) => {
      const doc = await vscode.workspace.openTextDocument({ content: code });
      await vscode.window.showTextDocument(doc);
    }),
  );
}
