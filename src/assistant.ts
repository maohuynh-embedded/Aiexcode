import * as vscode from "vscode";
import { compressContext } from "./compress";
import { AnswerLang, t } from "./i18n";
import { findSecrets, isIgnored, redactSecrets } from "./privacy";
import { ClaudeProvider } from "./providers/claude";
import { ChatMessage, estimateTokens } from "./providers/types";
import {
  LocalCandidate, looksPoor, route, RouterSettings, systemPrompt, TASK_IS_CODE, TASK_KINDS, TaskKind, taskLabel, taskPrompt,
} from "./router";
import { fmtTokens, Prices, UsageTracker } from "./usage";

export interface AssistantDeps {
  claude: ClaudeProvider;
  usage: UsageTracker;
  answers: vscode.OutputChannel;
  log: vscode.OutputChannel;
  locals: () => LocalCandidate[];
  ignorePatterns: (folder?: vscode.WorkspaceFolder) => Promise<string[]>;
}

interface Gathered {
  context: string;
  language: string;
  files: vscode.Uri[];
  multiFile: boolean;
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

function gather(multi: boolean): Gathered | undefined {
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
      context: list.map((d) => `// File: ${vscode.workspace.asRelativePath(d.uri)}\n${d.getText()}`).join("\n\n"),
      language: list[0].languageId,
      files: list.map((d) => d.uri),
      multiFile: list.length > 1,
    };
  }
  const editor = vscode.window.activeTextEditor;
  if (!editor) return undefined;
  const sel = editor.selection;
  const text = sel.isEmpty ? editor.document.getText() : editor.document.getText(sel);
  return { context: text, language: editor.document.languageId, files: [editor.document.uri], multiFile: false };
}

async function anyPrivate(files: vscode.Uri[], deps: AssistantDeps): Promise<boolean> {
  for (const f of files) {
    const patterns = await deps.ignorePatterns(vscode.workspace.getWorkspaceFolder(f));
    if (isIgnored(vscode.workspace.asRelativePath(f, false), patterns)) return true;
  }
  return false;
}

/** Stops the online call when the daily or monthly budget would be passed, unless the user insists. */
async function checkBudget(estimate: number, deps: AssistantDeps): Promise<boolean> {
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
  if (kind === "custom" || opts.forceOnline || opts.multiFile) {
    const q = await vscode.window.showInputBox({ title: t("Question for the AI"), value: kind === "custom" ? "" : question, ignoreFocusOut: true });
    if (!q) return;
    question = q;
  }
  const system = systemPrompt(lang, TASK_IS_CODE[kind] ? g.language : undefined);

  const privateFile = await anyPrivate(g.files, deps);
  const decision = route(
    {
      kind,
      text: system + question + g.context,
      forceOnline: Boolean(opts.forceOnline),
      multiFile: g.multiFile,
      privateFile,
      onlineAvailable: await deps.claude.hasKey(),
    },
    deps.locals(),
    routerSettings(),
  );
  deps.log.appendLine(`[${new Date().toLocaleTimeString()}] ${taskLabel(kind)}: ${decision.target} — ${decision.reason}`);

  if (decision.target === "blocked") {
    const setup = t("Install local AI");
    const signIn = t("Sign in to Claude");
    const r = await vscode.window.showErrorMessage(`AI Router: ${decision.reason}.`, setup, ...(privateFile ? [] : [signIn]));
    if (r === setup) await vscode.commands.executeCommand("localAiRouter.setupLocalAi");
    if (r === signIn) await vscode.commands.executeCommand("localAiRouter.signInClaude");
    return;
  }
  if (decision.target === "local" && decision.local) {
    const ok = await runLocal(deps, decision.local, system, question, g.context, kind);
    if (ok || privateFile) return;
    if (!(await deps.claude.hasKey())) return;
    const askClaude = t("Ask Claude");
    const up = await vscode.window.showWarningMessage(t("The local answer looks weak. Send to Claude (uses tokens)?"), askClaude, t("No"));
    if (up !== askClaude) return;
  }
  await runOnline(deps, decision.local, system, question, g.context, kind);
}

type StreamResult = { text: string; inputTokens?: number; outputTokens?: number; cachedInputTokens?: number };

function stream(title: string, deps: AssistantDeps, run: (signal: AbortSignal, onToken: (s: string) => void) => Promise<StreamResult>) {
  deps.answers.show(true);
  return vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title, cancellable: true }, (_p, token) => {
    const ctrl = new AbortController();
    token.onCancellationRequested(() => ctrl.abort());
    return run(ctrl.signal, (s) => deps.answers.append(s));
  });
}

const isAbort = (err: unknown) => err instanceof Error && (err.name === "AbortError" || err.name === "APIUserAbortError");
const msgOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

async function runLocal(deps: AssistantDeps, local: LocalCandidate, system: string, question: string, context: string, kind: TaskKind): Promise<boolean> {
  const messages: ChatMessage[] = [
    { role: "system", content: system },
    { role: "user", content: `${question}\n\n${context}` },
  ];
  deps.answers.appendLine(`\n━━ ${taskLabel(kind)} · local · ${local.profile.modelId} (${local.provider.name}) ━━`);
  const started = Date.now();
  try {
    const res = await stream(t("Asking {0} (local)... press Cancel to stop", local.profile.modelId), deps, (signal, onToken) =>
      local.provider.chat(local.profile.modelId, messages, { signal, onToken: (s) => onToken(s) }),
    );
    const inTok = res.inputTokens ?? estimateTokens(messages.map((m) => m.content).join(""));
    const outTok = res.outputTokens ?? estimateTokens(res.text);
    deps.answers.appendLine(`\n(${t("{0} s · local, no Claude tokens used", ((Date.now() - started) / 1000).toFixed(1))})`);
    await deps.usage.recordLocal(inTok, outTok);
    return !looksPoor(res.text);
  } catch (err) {
    if (isAbort(err)) {
      deps.answers.appendLine(`\n(${t("Stopped")})`);
      return true;
    }
    deps.answers.appendLine(`\n${t("Local error: {0}", msgOf(err))}`);
    return false;
  }
}

async function runOnline(deps: AssistantDeps, local: LocalCandidate | undefined, system: string, question: string, context: string, kind: TaskKind): Promise<void> {
  // 1. Secrets never leave the machine as-is.
  const secrets = findSecrets(context + question);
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
    if (choice === useLocal && local) {
      await runLocal(deps, local, system, question, context, kind);
      return;
    }
    if (choice !== redact) return;
    context = redactSecrets(context);
    question = redactSecrets(question);
  }

  // 2. Let a local model cut the context down first.
  const threshold = cfg().get<number>("compress.minTokens", 1500);
  if (local && cfg().get<boolean>("compress.enabled", true) && estimateTokens(context) > threshold) {
    try {
      const r = await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: t("{0} is filtering the context before sending to Claude...", local.profile.modelId), cancellable: true },
        (_p, token) => {
          const ctrl = new AbortController();
          token.onCancellationRequested(() => ctrl.abort());
          return compressContext(local, question, context, ctrl.signal);
        },
      );
      if (r.afterTokens < r.beforeTokens) {
        deps.log.appendLine(`  ${t("Context compressed: {0} → {1} tokens", fmtTokens(r.beforeTokens), fmtTokens(r.afterTokens))}`);
        await deps.usage.recordCompression(r.beforeTokens - r.afterTokens);
        context = r.context;
      }
    } catch (err) {
      deps.log.appendLine(`  ${t("Skipped context compression: {0}", msgOf(err))}`);
    }
  }

  // 3. Budget and confirmation.
  const estimate = estimateTokens(system + question + context) + 1500;
  if (!(await checkBudget(estimate, deps))) return;
  if (cfg().get<boolean>("confirmOnline", true)) {
    const cost = (estimate * prices().inputPerMTok) / 1e6;
    const send = t("Send");
    const ok = await vscode.window.showInformationMessage(
      t("Send about {0} input tokens to Claude (~${1}, not counting the answer)?", fmtTokens(estimate), cost.toFixed(4)),
      { modal: true },
      send,
    );
    if (ok !== send) return;
  }

  const model = cfg().get<string>("claude.model", "claude-opus-5-5");
  deps.answers.appendLine(`\n━━ ${taskLabel(kind)} · online · ${model} ━━`);
  const started = Date.now();
  try {
    const res = await stream(t("Asking Claude... press Cancel to stop"), deps, (signal, onToken) =>
      deps.claude.chat(model, [{ role: "system", content: system }, { role: "user", content: `${question}\n\n${context}` }], { signal, onToken }),
    );
    const inTok = res.inputTokens ?? 0;
    const outTok = res.outputTokens ?? 0;
    const cached = res.cachedInputTokens ?? 0;
    await deps.usage.recordClaude(inTok, outTok, cached);
    const p = prices();
    const cost = ((inTok - cached) * p.inputPerMTok + cached * p.cachedInputPerMTok + outTok * p.outputPerMTok) / 1e6;
    deps.answers.appendLine(
      `\n(${t("{0} s · {1} in{2} / {3} out · ~${4}", ((Date.now() - started) / 1000).toFixed(1), fmtTokens(inTok), cached ? t(" ({0} from cache)", fmtTokens(cached)) : "", fmtTokens(outTok), cost.toFixed(4))})`,
    );
  } catch (err) {
    if (isAbort(err)) {
      deps.answers.appendLine(`\n(${t("Stopped")})`);
      return;
    }
    deps.answers.appendLine(`\n${t("Claude error: {0}", msgOf(err))}`);
    vscode.window.showErrorMessage(`Claude: ${msgOf(err)}`);
  }
}
