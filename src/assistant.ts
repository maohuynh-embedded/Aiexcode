import * as vscode from "vscode";
import { compressContext } from "./compress";
import { AnswerLang, t } from "./i18n";
import { findSecrets, isIgnored, redactSecrets } from "./privacy";
import { ClaudeProvider } from "./providers/claude";
import { ChatMessage, estimateTokens, ImageInput } from "./providers/types";
import {
  LocalCandidate, looksPoor, route, RouterSettings, systemPrompt, TASK_IS_CODE, TASK_KINDS, TaskKind, taskLabel, taskPrompt,
} from "./router";
import { fmtTokens, Prices, UsageTracker } from "./usage";
import type { ApplyTarget } from "./apply";
import type { SkillLibrary } from "./skills";
import { contextLanguages, mentionedSkills, renderSkills, selectSkills, Skill, stripMentions } from "./skillsCore";

/** Where an answer is shown: the chat panel (or any other view) implements this. */
export interface AnswerSink {
  /** A new user turn: what was asked, and which code it is about. */
  user(text: string, contextLabel?: string, target?: ApplyTarget): void;
  /** An answer starts. Returns the signal that the Stop button aborts. */
  begin(meta: { location: "local" | "online"; model: string; reason?: string; skills?: string[] }): AbortSignal;
  append(text: string): void;
  /** Answer finished; `note` is the footer (time, tokens, cost). */
  end(note: string): void;
  fail(message: string): void;
  /** Short status line inside the conversation (e.g. "filtering context..."). */
  status(text: string): void;
  /** Reasoning text of thinking models, shown folded. */
  thinking?(text: string): void;
  /** How full the model's context window was for this answer. */
  contextUsage?(used: number, max: number, model: string): void;
}

export interface AssistantDeps {
  claude: ClaudeProvider;
  usage: UsageTracker;
  log: vscode.OutputChannel;
  locals: () => LocalCandidate[];
  ignorePatterns: (folder?: vscode.WorkspaceFolder) => Promise<string[]>;
  skills: SkillLibrary;
  /** Opens the chat panel and returns its sink. */
  sink: () => Promise<AnswerSink>;
  /** Shell commands of the agent (live output, stop, background jobs). */
  shell: import("./shell").ProcessManager;
  /** Tools of the configured MCP servers. */
  mcp?: import("./mcp").McpManager;
  /** Semantic index of the workspace (RAG). */
  rag?: import("./rag").SemanticIndex;
}

export type Mode = "auto" | "local" | "online";

/** One request: what the model is asked, with the code it is about and earlier turns. */
export interface Job {
  kind: TaskKind;
  system: string;
  question: string;
  context: string;
  history: ChatMessage[];
  /** Skills (instruction files) added to the system prompt. */
  skills?: Skill[];
  /** Pasted images, for vision models. */
  images?: ImageInput[];
}

/** Picks the skills for a question and removes the /name mentions from it. */
export async function pickSkills(deps: AssistantDeps, question: string, language?: string, files: string[] = []): Promise<{ skills: Skill[]; question: string }> {
  if (!deps.skills.enabled()) return { skills: [], question };
  const c = cfg();
  const ed = vscode.window.activeTextEditor;
  const lang = language ?? ed?.document.languageId;
  const ctxFiles = [...files, ...(ed && ed.document.uri.scheme === "file" ? [vscode.workspace.asRelativePath(ed.document.uri, false)] : [])];
  const auto = c.get<boolean>("skills.autoSelect", true) && !mentionedSkills(question).length;
  const [projectLangs, semantic, tools] = await Promise.all([
    deps.skills.projectLanguages(),
    auto ? deps.skills.similarity(stripMentions(question, [])) : undefined,
    auto ? deps.skills.projectTools() : Promise.resolve([]),
  ]);
  const { selected, mentioned } = selectSkills(deps.skills.all, question, {
    languages: contextLanguages(lang, projectLangs),
    files: ctxFiles,
    semantic,
    tools,
    auto: c.get<boolean>("skills.autoSelect", true),
    maxAuto: c.get<number>("skills.maxAuto", 2),
  });
  return { skills: selected, question: stripMentions(question, mentioned) || question };
}

function skillBudget(location: "local" | "online"): number {
  return location === "local" ? cfg().get<number>("skills.maxTokensLocal", 2500) : cfg().get<number>("skills.maxTokensOnline", 6000);
}

export interface Gathered {
  context: string;
  language: string;
  files: vscode.Uri[];
  multiFile: boolean;
  label: string;
  /** Where "Apply" writes a suggested change (single file only). */
  target?: ApplyTarget;
}

function cfg() {
  return vscode.workspace.getConfiguration("localAiRouter");
}

/** "auto" follows VS Code's display language: Vietnamese UI gets Vietnamese answers, anything else English. */
export function answerLang(): AnswerLang {
  const v = cfg().get<string>("answerLanguage", "auto");
  if (v === "en" || v === "vi") return v;
  return vscode.env.language.toLowerCase().startsWith("vi") ? "vi" : "en";
}

export function prices(): Prices {
  const c = cfg();
  return {
    inputPerMTok: c.get<number>("claude.inputPricePerMTok", 4),
    outputPerMTok: c.get<number>("claude.outputPricePerMTok", 20),
    cachedInputPerMTok: c.get<number>("claude.cachedInputPricePerMTok", 0.2),
  };
}

function routerSettings(): RouterSettings {
  const c = cfg();
  return {
    pinnedLocalModel: c.get<string>("localModel") || undefined,
    contextHeadroom: 0.75,
    advancedRefactorTokens: c.get<number>("advancedRefactorTokens", 3000),
  };
}

const fence = (lang: string, code: string) => "```" + lang + "\n" + code + "\n```";

/** Code the request is about: the selection, the whole active file, or every open file. */
export function gather(multi: boolean): Gathered | undefined {
  if (multi) {
    const docs = new Map<string, vscode.TextDocument>();
    for (const e of vscode.window.visibleTextEditors) if (e.document.uri.scheme === "file") docs.set(e.document.uri.toString(), e.document);
    for (const tab of vscode.window.tabGroups.all.flatMap((g) => g.tabs)) {
      const input = tab.input as { uri?: vscode.Uri } | undefined;
      const doc = input?.uri && vscode.workspace.textDocuments.find((d) => d.uri.toString() === input.uri!.toString());
      if (doc && doc.uri.scheme === "file") docs.set(doc.uri.toString(), doc);
    }
    if (!docs.size) return undefined;
    const list = [...docs.values()];
    return {
      context: list.map((d) => `File: ${vscode.workspace.asRelativePath(d.uri)}\n${fence(d.languageId, d.getText())}`).join("\n\n"),
      language: list[0].languageId,
      files: list.map((d) => d.uri),
      multiFile: list.length > 1,
      label: t("{0} open files", list.length),
    };
  }
  const editor = vscode.window.activeTextEditor;
  if (!editor || editor.document.uri.scheme === "output") return undefined;
  const sel = editor.selection;
  const doc = editor.document;
  const name = vscode.workspace.asRelativePath(doc.uri);
  const text = sel.isEmpty ? doc.getText() : doc.getText(sel);
  const label = sel.isEmpty ? name : `${name}:${sel.start.line + 1}-${sel.end.line + 1}`;
  const range = sel.isEmpty ? new vscode.Range(0, 0, doc.lineCount - 1, doc.lineAt(doc.lineCount - 1).text.length) : new vscode.Range(sel.start, sel.end);
  return {
    context: `File: ${label}\n${fence(doc.languageId, text)}`,
    language: doc.languageId,
    files: [doc.uri],
    multiFile: false,
    label,
    target: { uri: doc.uri, range, wholeFile: sel.isEmpty },
  };
}

export async function anyPrivate(files: vscode.Uri[], deps: AssistantDeps): Promise<boolean> {
  for (const f of files) {
    const patterns = await deps.ignorePatterns(vscode.workspace.getWorkspaceFolder(f));
    if (isIgnored(vscode.workspace.asRelativePath(f, false), patterns)) return true;
  }
  return false;
}

/** Stops the online call when the daily or monthly budget would be passed, unless the user insists. */
export async function checkBudget(estimate: number, deps: AssistantDeps): Promise<boolean> {
  const daily = cfg().get<number>("budget.dailyTokens", 200000);
  const monthly = cfg().get<number>("budget.monthlyTokens", 3000000);
  const usedDay = deps.usage.today.claudeInput + deps.usage.today.claudeOutput;
  const usedMonth = deps.usage.month.claudeInput + deps.usage.month.claudeOutput;
  const over =
    (daily > 0 && usedDay + estimate > daily && t("the daily budget ({0}/{1} tokens)", fmtTokens(usedDay), fmtTokens(daily))) ||
    (monthly > 0 && usedMonth + estimate > monthly && t("the monthly budget ({0}/{1} tokens)", fmtTokens(usedMonth), fmtTokens(monthly)));
  if (over) {
    const send = t("Send anyway this time");
    const ok = await vscode.window.showWarningMessage(t("This request (~{0} tokens) would exceed {1}.", fmtTokens(estimate), over), { modal: true }, send);
    return ok === send;
  }
  const near = (daily > 0 && usedDay + estimate > daily * 0.8) || (monthly > 0 && usedMonth + estimate > monthly * 0.8);
  if (near) vscode.window.showWarningMessage(t("AI Router: more than 80% of the Claude token budget is used."));
  return true;
}

function messagesOf(job: Job, location: "local" | "online" = "local"): ChatMessage[] {
  const user = job.context ? `${job.question}\n\n${job.context}` : job.question;
  const skills = renderSkills(job.skills ?? [], skillBudget(location));
  const system = skills ? `${job.system}\n\n${skills}` : job.system;
  return [{ role: "system", content: system }, ...job.history, { role: "user", content: user, ...(job.images?.length ? { images: job.images } : {}) }];
}

const isAbort = (err: unknown) => err instanceof Error && (err.name === "AbortError" || err.name === "APIUserAbortError");
const msgOf = (err: unknown) => (err instanceof Error ? err.message : String(err));
const secs = (start: number) => ((Date.now() - start) / 1000).toFixed(1);

/** Routes one job, runs it and streams the answer into the sink. Returns the answer text (empty if none). */
export async function runJob(
  deps: AssistantDeps,
  sink: AnswerSink,
  job: Job,
  opts: { mode: Mode; files: vscode.Uri[]; multiFile: boolean },
): Promise<string> {
  const privateFile = await anyPrivate(opts.files, deps);
  // Images need a vision model: hide the local models that cannot see them.
  if (job.images?.length) {
    const base = deps;
    deps = { ...base, locals: () => base.locals().filter((c) => c.profile.vision) };
  }
  const all = messagesOf(job);
  const decision = route(
    {
      kind: job.kind,
      text: all.map((m) => m.content).join("\n"),
      forceOnline: opts.mode === "online",
      multiFile: opts.multiFile,
      privateFile,
      onlineAvailable: await deps.claude.hasKey(),
    },
    // "Local only" mode: hide Claude from the router.
    deps.locals(),
    routerSettings(),
  );
  if (opts.mode === "local" && decision.target === "online") {
    if (decision.local) {
      decision.target = "local";
      decision.reason = t("Local only mode ({0})", decision.local.profile.modelId);
    } else {
      decision.target = "blocked";
      decision.reason = t("Local only mode, but no local AI is running");
    }
  }
  deps.log.appendLine(`[${new Date().toLocaleTimeString()}] ${taskLabel(job.kind)}: ${decision.target} — ${decision.reason}`);

  if (decision.target === "blocked") {
    sink.fail(decision.reason);
    const setup = t("Install local AI");
    const signIn = t("Sign in to Claude");
    const r = await vscode.window.showErrorMessage(`AI Router: ${decision.reason}.`, setup, ...(privateFile ? [] : [signIn]));
    if (r === setup) await vscode.commands.executeCommand("localAiRouter.setupLocalAi");
    if (r === signIn) await vscode.commands.executeCommand("localAiRouter.signInClaude");
    return "";
  }
  if (decision.target === "local" && decision.local) {
    const res = await runLocal(deps, sink, decision.local, job, decision.reason);
    if (res.ok || res.aborted || privateFile || opts.mode === "local") return res.text;
    if (!(await deps.claude.hasKey())) return res.text;
    const askClaude = t("Ask Claude");
    const up = await vscode.window.showWarningMessage(t("The local answer looks weak. Send to Claude (uses tokens)?"), askClaude, t("No"));
    if (up !== askClaude) return res.text;
    return runOnline(deps, sink, decision.local, job, t("You asked Claude after a weak local answer"));
  }
  return runOnline(deps, sink, decision.local, job, decision.reason);
}

async function runLocal(
  deps: AssistantDeps, sink: AnswerSink, local: LocalCandidate, job: Job, reason: string,
): Promise<{ ok: boolean; aborted: boolean; text: string }> {
  const signal = sink.begin({ location: "local", model: local.profile.modelId, reason, skills: job.skills?.map((s) => s.name) });
  // Context window: as big as the input needs, up to the model's limit and the user's cap.
  const cap = Math.min(local.profile.contextLength ?? 16384, cfg().get<number>("local.maxContextTokens", 32768));
  const reserve = 2048;
  let messages = messagesOf(job, "local");
  let need = estimateTokens(messages.map((m) => m.content).join("\n")) + reserve;
  if (need > cap && job.context && cfg().get<boolean>("local.splitLargeInput", true)) {
    // Too big for the model: read the input in parts, keep what the question needs, then answer.
    try {
      const r = await compressContext(local, job.question, job.context, signal, {
        contextTokens: cap,
        force: true,
        onPart: (i, n) => sink.status(t("The input is larger than the model's context: reading part {0}/{1}...", i, n)),
      });
      deps.log.appendLine(`  split input: ${r.beforeTokens} → ${r.afterTokens} tokens`);
      messages = messagesOf({ ...job, context: r.context }, "local");
      need = estimateTokens(messages.map((m) => m.content).join("\n")) + reserve;
    } catch (err) {
      if (isAbort(err)) {
        sink.end(t("Stopped"));
        return { ok: true, aborted: true, text: "" };
      }
      deps.log.appendLine(`  split input failed: ${msgOf(err)}`);
    }
  }
  // One size per model (the same as the agent's): Ollama reloads the model whenever num_ctx changes,
  // which costs seconds to minutes and drops its prompt cache.
  const contextTokens = cap;
  const started = Date.now();
  try {
    const res = await local.provider.chat(local.profile.modelId, messages, {
      signal,
      contextTokens,
      // Some local models never emit their stop token and repeat forever: cap the answer.
      maxTokens: Math.max(2048, Math.min(16384, Math.floor(contextTokens / 2))),
      onToken: (s) => sink.append(s),
      onThinking: sink.thinking ? (s) => sink.thinking!(s) : undefined,
    });
    const inTok = res.inputTokens ?? estimateTokens(messages.map((m) => m.content).join(""));
    const outTok = res.outputTokens ?? estimateTokens(res.text);
    sink.end(t("{0} s · local, no Claude tokens used", secs(started)));
    await deps.usage.recordLocal(inTok, outTok);
    sink.contextUsage?.(inTok + outTok, contextTokens, local.profile.modelId);
    return { ok: !looksPoor(res.text), aborted: false, text: res.text };
  } catch (err) {
    if (isAbort(err)) {
      sink.end(t("Stopped"));
      return { ok: true, aborted: true, text: "" };
    }
    sink.fail(t("Local error: {0}", msgOf(err)));
    return { ok: false, aborted: false, text: "" };
  }
}

async function runOnline(deps: AssistantDeps, sink: AnswerSink, local: LocalCandidate | undefined, job: Job, reason: string): Promise<string> {
  let { question, context } = job;
  let history = job.history;

  // 1. Secrets never leave the machine as-is.
  const secrets = findSecrets(context + question + history.map((m) => m.content).join("\n"));
  if (secrets.length) {
    const list = secrets.map((s) => `${s.name} (${s.count})`).join(", ");
    const redact = t("Hide them, then send");
    const useLocal = t("Use local AI");
    const choice = await vscode.window.showWarningMessage(
      t("Sensitive data found: {0}. It will not be sent to Claude as-is.", list),
      { modal: true },
      redact,
      ...(local ? [useLocal] : []),
    );
    if (choice === useLocal && local) return (await runLocal(deps, sink, local, job, t("You chose local AI to keep secrets on this machine"))).text;
    if (choice !== redact) {
      sink.fail(t("Cancelled"));
      return "";
    }
    context = redactSecrets(context);
    question = redactSecrets(question);
    history = history.map((m) => ({ ...m, content: redactSecrets(m.content) }));
  }

  // 2. Let a local model cut the context down first.
  const threshold = cfg().get<number>("compress.minTokens", 1500);
  if (local && context && cfg().get<boolean>("compress.enabled", true) && estimateTokens(context) > threshold) {
    sink.status(t("{0} is filtering the context before sending to Claude...", local.profile.modelId));
    try {
      const r = await compressContext(local, question, context);
      if (r.afterTokens < r.beforeTokens) {
        const note = t("Context compressed: {0} → {1} tokens", fmtTokens(r.beforeTokens), fmtTokens(r.afterTokens));
        deps.log.appendLine(`  ${note}`);
        sink.status(note);
        await deps.usage.recordCompression(r.beforeTokens - r.afterTokens);
        context = r.context;
      }
    } catch (err) {
      deps.log.appendLine(`  ${t("Skipped context compression: {0}", msgOf(err))}`);
    }
  }
  const finalJob: Job = { ...job, question, context, history };
  const messages = messagesOf(finalJob, "online");

  // 3. Budget and confirmation.
  const estimate = estimateTokens(messages.map((m) => m.content).join("\n")) + 1500;
  if (!(await checkBudget(estimate, deps))) {
    sink.fail(t("Cancelled"));
    return "";
  }
  if (cfg().get<boolean>("confirmOnline", true)) {
    const cost = (estimate * prices().inputPerMTok) / 1e6;
    const send = t("Send");
    const ok = await vscode.window.showInformationMessage(
      t("Send about {0} input tokens to Claude (~${1}, not counting the answer)?", fmtTokens(estimate), cost.toFixed(4)),
      { modal: true },
      send,
    );
    if (ok !== send) {
      sink.fail(t("Cancelled"));
      return "";
    }
  }

  const model = cfg().get<string>("claude.model", "claude-opus-5-5");
  const signal = sink.begin({ location: "online", model, reason, skills: job.skills?.map((s) => s.name) });
  const started = Date.now();
  try {
    const res = await deps.claude.chat(model, messages, { signal, onToken: (s) => sink.append(s) });
    const inTok = res.inputTokens ?? 0;
    const outTok = res.outputTokens ?? 0;
    const cached = res.cachedInputTokens ?? 0;
    await deps.usage.recordClaude(inTok, outTok, cached);
    sink.contextUsage?.(inTok + outTok, 200_000, model);
    const p = prices();
    const cost = ((inTok - cached) * p.inputPerMTok + cached * p.cachedInputPerMTok + outTok * p.outputPerMTok) / 1e6;
    sink.end(t("{0} s · {1} in{2} / {3} out · ~${4}", secs(started), fmtTokens(inTok), cached ? t(" ({0} from cache)", fmtTokens(cached)) : "", fmtTokens(outTok), cost.toFixed(4)));
    return res.text;
  } catch (err) {
    if (isAbort(err)) {
      sink.end(t("Stopped"));
      return "";
    }
    sink.fail(t("Claude error: {0}", msgOf(err)));
    return "";
  }
}

/** Editor commands (explain, tests, refactor...): the answer goes to the chat panel. */
export async function ask(deps: AssistantDeps, opts: { kind?: TaskKind; forceOnline?: boolean; multiFile?: boolean } = {}): Promise<void> {
  const lang = answerLang();
  let kind = opts.kind;
  if (!kind) {
    const pick = await vscode.window.showQuickPick(
      TASK_KINDS.map((k) => ({ label: taskLabel(k), task: k })),
      { title: opts.forceOnline ? t("Ask online AI (Claude)") : t("Ask AI (picks local or online)") },
    );
    if (!pick) return;
    kind = pick.task;
  }
  const g = gather(Boolean(opts.multiFile));
  if (!g) {
    vscode.window.showWarningMessage(t("Open a file (or select code or text) first."));
    return;
  }
  let question = taskPrompt(kind, lang);
  let shown = taskLabel(kind);
  if (kind === "custom" || opts.forceOnline || opts.multiFile) {
    const q = await vscode.window.showInputBox({ title: t("Question for the AI"), value: kind === "custom" ? "" : question, ignoreFocusOut: true });
    if (!q) return;
    question = q;
    shown = q;
  }
  const picked = await pickSkills(deps, question, g.language);
  const sink = await deps.sink();
  sink.user(shown, g.label, g.target);
  await runJob(
    deps,
    sink,
    {
      kind,
      system: systemPrompt(lang, TASK_IS_CODE[kind] ? g.language : undefined),
      question: picked.question,
      context: g.context,
      history: [],
      skills: picked.skills,
    },
    { mode: opts.forceOnline ? "online" : "auto", files: g.files, multiFile: g.multiFile },
  );
}
