// Agent mode: the AI reads and changes files and runs commands in the workspace, like Claude Code.
import * as os from "os";
import * as vscode from "vscode";
import { previewDiff, resolveWorkspacePath, writeFileWithDiff } from "./apply";
import { answerLang, AnswerSink, AssistantDeps, checkBudget, prices } from "./assistant";
import {
  checkArgs, clip, describeCall, maskObservations, needsApproval, parseTodos, Permission, replaceOnce, Todo, toolsFor, trimHistory,
} from "./agentCore";
import { t } from "./i18n";
import { formatHits } from "./ragCore";
import { findSecrets, isIgnored, redactSecrets } from "./privacy";
import { AgentMessage, ChatMessage, estimateTokens, isConnectionError, Provider } from "./providers/types";
import { LocalCandidate } from "./router";
import { renderSkills, Skill } from "./skillsCore";
import { fmtTokens } from "./usage";
import { formatRun } from "./shellCore";
import { outline, repoMap } from "./repoMapCore";

export type Decision = "allow" | "always" | "deny";

/** What the chat shows while the agent works. */
export interface AgentUI {
  toolStart(id: string, name: string, summary: string): void;
  toolEnd(id: string, ok: boolean, output: string): void;
  /** Asks the user; `diff` opens the proposed change in the editor. */
  approve(id: string, title: string, detail: string, diff?: () => Promise<void>): Promise<Decision>;
  /** Called before a file or folder is created or changed, so the turn can be undone. */
  remember(uri: vscode.Uri): Promise<void>;
  /** The agent's task list changed. */
  todo(items: Todo[]): void;
  /** Live output of a running command. */
  toolOutput?(id: string, chunk: string): void;
}

export interface AgentRequest {
  question: string;
  context: string;
  history: ChatMessage[];
  skills: Skill[];
  mode: "auto" | "local" | "online";
  images?: import("./providers/types").ImageInput[];
  permission: Exclude<Permission, "ask">;
  /** Tools the user allowed with "Always" in this chat. */
  always: Set<string>;
  /** A mentioned file is private (.aiignore): only a local model may see it. */
  privateFiles?: boolean;
}

function cfg() {
  return vscode.workspace.getConfiguration("localAiRouter");
}

/** Best local model for tool calling: tool-capable, biggest first. */
export function pickAgentLocal(cands: LocalCandidate[]): LocalCandidate | undefined {
  const pinned = cfg().get<string>("agent.localModel", "");
  const ok = cands.filter((c) => !c.profile.isEmbedding && c.profile.tools && c.provider.chatTools);
  if (pinned) {
    const p = ok.find((c) => c.profile.modelId === pinned || c.profile.key === pinned);
    if (p) return p;
  }
  return ok.sort((a, b) => (b.profile.paramsB ?? 0) - (a.profile.paramsB ?? 0))[0];
}

function systemPrompt(root: string, lang: string, plan: boolean, local: boolean): string {
  const planRules = plan
    ? [
        "PLAN MODE: you may only look at the project (list_dir, read_file, search_text). Do not try to change anything.",
        "Study what is needed, then reply with a clear, numbered implementation plan: files to create or change, what to change in each, commands to run, and how to verify. The user will approve the plan before anything is done.",
      ]
    : ["For work with several steps, keep a task list with todo_write and update it as you go."];
  return [
    ...planRules,
    "You are the coding agent of AI Router, working inside VS Code on the user's project.",
    `Project root: ${root}. OS: ${os.platform()}. Shell commands run in the project root.`,
    "Use the tools to look at and change the project yourself: do not print code for the user to copy, and do not ask the user to run commands you can run.",
    "Paths are relative to the project root. Read a file before editing it. Use edit_file for small changes and write_file for new files or full rewrites.",
    "Keep commands non-interactive (no editors, no prompts). Do not delete files or push to git unless the user asked.",
    "If a tool fails, read the error and try another way. When the task is done, reply with a short summary of what you changed and how to check it.",
    ...(local
      ? [
          "Your context window is small. Do NOT read the whole project first. Start with repo_map (or file_outline for one file, or semantic_search for questions about behaviour and documents), then read only the line ranges you need with read_file start_line/end_line, and start writing as soon as you know enough.",
          "Work on one file or module at a time. Old tool outputs are removed after a few steps, so keep what you learned in todo_write notes or your messages.",
          "Keep command output short (| head -50, -q, --silent, run one test file).",
        ]
      : []),
    lang === "vi" ? "Write your replies in Vietnamese." : "Write your replies in English.",
  ].join("\n");
}

const dec = new TextDecoder();

async function readText(uri: vscode.Uri): Promise<string> {
  const open = vscode.workspace.textDocuments.find((d) => d.uri.toString() === uri.toString());
  return open ? open.getText() : dec.decode(await vscode.workspace.fs.readFile(uri));
}

/** Runs the agent loop in the chat. Returns the final text for the chat history. */
export async function runAgent(deps: AssistantDeps, sink: AnswerSink, ui: AgentUI, req: AgentRequest): Promise<string> {
  const root = vscode.workspace.workspaceFolders?.[0];
  if (!root) {
    sink.fail(t("Open a folder first: the agent works inside the open workspace."));
    return "";
  }

  // 1. Pick the model.
  const local = req.mode === "online" && !req.privateFiles ? undefined : pickAgentLocal(deps.locals().filter((c) => !req.images?.length || c.profile.vision));
  const claudeOk = req.mode !== "local" && !req.privateFiles && (await deps.claude.hasKey());
  let provider: Provider;
  let model: string;
  let reason: string;
  let online = false;
  if (local) {
    provider = local.provider;
    model = local.profile.modelId;
    reason = t("Agent runs locally on {0} (no Claude tokens)", model);
  } else if (claudeOk) {
    provider = deps.claude;
    model = cfg().get<string>("claude.model", "claude-opus-5-5");
    online = true;
    reason = req.mode === "online" ? t("You chose Claude") : t("No local model that can use tools, so Claude is used");
  } else {
    sink.fail(
      req.privateFiles
        ? t("A mentioned file is private (.aiignore), so only a local AI may read it, and no local model that can use tools is running.")
        : req.mode === "local"
        ? t("No local model that can use tools. Pull one, e.g. qwen3 or llama3.1, or switch to Claude.")
        : t("No model that can use tools: run a local one (qwen3, llama3.1...) or sign in to Claude."),
    );
    return "";
  }

  if (online && cfg().get<boolean>("confirmOnline", true)) {
    const go = t("Start");
    const ok = await vscode.window.showInformationMessage(
      t("The agent will use Claude. Each step sends the conversation again (cached input is cheaper). Start?"),
      { modal: true },
      go,
    );
    if (ok !== go) {
      sink.fail(t("Cancelled"));
      return "";
    }
  }

  const ignore = await deps.ignorePatterns(root);
  // Local models: the small-context skill always comes first when the user has it.
  const budgetSkill = online ? undefined : deps.skills.all.find((x) => x.name === "local-context-budget");
  const agentSkills = budgetSkill && !req.skills.includes(budgetSkill) ? [budgetSkill, ...req.skills] : req.skills;
  const skills = renderSkills(agentSkills, cfg().get<number>(online ? "skills.maxTokensOnline" : "skills.maxTokensLocal", online ? 6000 : 2500), { canReadMore: true });
  const plan = req.permission === "plan";
  const system = systemPrompt(root.uri.fsPath, answerLang(), plan, !online) + (skills ? `\n\n${skills}` : "");
  const mcpTools = deps.mcp ? await deps.mcp.tools(req.permission === "plan", (m) => sink.status(m)) : [];
  const tools = [...toolsFor(req.permission), ...mcpTools];
  let user = req.context ? `${req.question}\n\n${req.context}` : req.question;
  if (online && findSecrets(user).length) user = redactSecrets(user);
  let messages: AgentMessage[] = [
    { role: "system", content: system },
    ...req.history,
    { role: "user", content: user, ...(req.images?.length ? { images: req.images } : {}) },
  ];

  const signal = sink.begin({ location: online ? "online" : "local", model, reason, skills: agentSkills.map((s) => s.name) });
  const ctxTokens = online ? 180_000 : Math.min(local?.profile.contextLength ?? 16384, cfg().get<number>("agent.localContextTokens", 32768));
  const maxSteps = cfg().get<number>("agent.maxSteps", 25);
  const started = Date.now();
  let totalIn = 0;
  let totalOut = 0;
  let finalText = "";
  let changed = 0;

  const relOf = (uri: vscode.Uri) => vscode.workspace.asRelativePath(uri, false);
  const isPrivate = (uri: vscode.Uri) => isIgnored(relOf(uri), ignore);

  // 2. One tool call.
  const runTool = async (name: string, args: Record<string, unknown>, callId: string): Promise<{ ok: boolean; out: string }> => {
    if (deps.mcp?.has(name)) return deps.mcp.call(name, args, signal);
    const bad = checkArgs(name, args);
    if (bad) return { ok: false, out: bad };
    const path = String(args.path ?? ".");
    const uri = ["run_command", "search_text", "command_output", "stop_command", "repo_map", "read_skill", "semantic_search"].includes(name) ? root.uri : resolveWorkspacePath(path);
    if (!uri) return { ok: false, out: t("{0} is outside the open workspace.", path) };
    if (online && name === "read_file" && isPrivate(uri)) {
      return { ok: false, out: t("{0} is listed in .aiignore and is never sent to Claude.", relOf(uri)) };
    }
    switch (name) {
      case "repo_map": {
        const base = resolveWorkspacePath(String(args.path || ".")) ?? root.uri;
        const found = await vscode.workspace.findFiles(
          new vscode.RelativePattern(base, "**/*.{ts,tsx,js,jsx,mjs,cjs,py,c,h,cc,cpp,cxx,hpp,hh,ino,go,rs,java,kt,cs}"),
          "**/{node_modules,.git,dist,out,build,.next,.venv,venv,__pycache__,target,vendor,third_party}/**",
          600,
        );
        const files: { path: string; text: string }[] = [];
        for (const f of found) {
          if (online && isPrivate(f)) continue;
          try {
            if ((await vscode.workspace.fs.stat(f)).size > 300 * 1024) continue;
            files.push({ path: relOf(f), text: await readText(f) });
          } catch {
            // unreadable
          }
        }
        const map = repoMap(files, String(args.query ?? req.question).slice(0, 300), online ? 16000 : Math.max(3000, Math.min(8000, ctxTokens / 4)));
        return { ok: true, out: map || t("No source files found.") };
      }
      case "semantic_search": {
        if (!deps.rag?.enabled) return { ok: false, out: "Semantic search is turned off (localAiRouter.rag.enabled). Use repo_map and search_text." };
        const k = Math.min(12, Math.max(1, Number(args.k ?? (online ? 8 : 5)) || 5));
        const { hits, note } = await deps.rag.search(String(args.query), k, (p) => online && isIgnored(p, ignore), (m) => sink.status(m), signal);
        const text = formatHits(hits, online ? 16000 : Math.max(3000, Math.min(9000, ctxTokens / 3)));
        return { ok: true, out: (text || t("No matching passages.")) + (note ? `\n\n[${note}]` : "") + (hits.length ? "\n\n[Cite sources as path:line. Read more with read_file start_line/end_line.]" : "") };
      }
      case "read_skill": {
        const sk = deps.skills.all.find((x) => x.name === String(args.name).replace(/^\//, ""));
        if (!sk) return { ok: false, out: `No skill "${String(args.name)}". Skills: ${deps.skills.all.map((x) => x.name).join(", ")}` };
        const text = sk.reference ?? sk.body;
        const size = 6000;
        const parts = Math.max(1, Math.ceil(text.length / size));
        const n = Math.min(parts, Math.max(1, Number(args.part ?? 1) || 1));
        return { ok: true, out: `${sk.name} – part ${n} of ${parts}\n\n${text.slice((n - 1) * size, n * size)}` };
      }
      case "file_outline": {
        const text = await readText(uri);
        const o = outline(relOf(uri), text, 150);
        return { ok: true, out: `${relOf(uri)}: ${text.split("\n").length} lines\n${o.join("\n") || "(no outline for this file type: use read_file with a line range)"}` };
      }
      case "list_dir": {
        const entries = await vscode.workspace.fs.readDirectory(uri);
        const isDir = (ty: vscode.FileType) => (ty & vscode.FileType.Directory ? 1 : 0);
        const list = entries
          .filter(([n]) => n !== ".git" && n !== "node_modules")
          .sort(([a, ta], [b, tb]) => isDir(tb) - isDir(ta) || a.localeCompare(b))
          .slice(0, 300)
          .map(([n, ty]) => (isDir(ty) ? n + "/" : n));
        return { ok: true, out: list.join("\n") || "(empty)" };
      }
      case "read_file": {
        const all = await readText(uri);
        const lines = all.split("\n");
        // Small context: a big file without a range gives its outline and its start, not the whole text.
        if (!online && args.start_line === undefined && lines.length > 250) {
          const o = outline(relOf(uri), all, 80);
          const head = lines.slice(0, 60).map((l, i) => `${String(i + 1).padStart(4)}  ${l}`).join("\n");
          return {
            ok: true,
            out: `${relOf(uri)} has ${lines.length} lines. Outline:\n${o.join("\n") || "(none)"}\n\nLines 1-60:\n${head}\n[read the part you need with start_line/end_line]`,
          };
        }
        const from = Math.max(1, Number(args.start_line ?? 1));
        const to = Math.min(lines.length, Number(args.end_line ?? lines.length));
        const body = lines.slice(from - 1, to).map((l, i) => `${String(from + i).padStart(4)}  ${l}`).join("\n");
        // Local models get smaller slices so a few reads do not fill their context.
        const cap = online ? 40000 : Math.min(40000, Math.max(6000, ctxTokens));
        const shown = clip(body, cap);
        const note = shown.length < body.length ? `\n[cut: read a smaller range with start_line/end_line]` : "";
        return { ok: true, out: shown + note + (to < lines.length ? `\n[${lines.length} lines in total]` : "") };
      }
      case "search_text": {
        const q = String(args.query).toLowerCase();
        const files = await vscode.workspace.findFiles(String(args.glob || "**/*"), "**/{node_modules,.git,dist,out,build,.next}/**", 3000);
        const hits: string[] = [];
        for (const f of files) {
          if (hits.length >= 100) break;
          if (online && isPrivate(f)) continue;
          try {
            const st = await vscode.workspace.fs.stat(f);
            if (st.size > 512 * 1024) continue;
            const text = await readText(f);
            if (text.includes("\u0000")) continue;
            text.split("\n").forEach((l, i) => {
              if (hits.length < 100 && l.toLowerCase().includes(q)) hits.push(`${relOf(f)}:${i + 1}: ${l.trim().slice(0, 200)}`);
            });
          } catch {
            // unreadable: skip
          }
        }
        return { ok: true, out: hits.join("\n") || t("No matches.") };
      }
      case "todo_write":
        ui.todo(parseTodos(args.todos));
        return { ok: true, out: "Task list updated." };
      case "make_dir":
        await ui.remember(uri);
        await vscode.workspace.fs.createDirectory(uri);
        changed++;
        return { ok: true, out: `Created ${relOf(uri)}/` };
      case "write_file": {
        await ui.remember(uri);
        const ok = await writeFileWithDiff(uri, String(args.content), false);
        if (ok) changed++;
        return { ok, out: ok ? `Wrote ${relOf(uri)}` : "Write failed" };
      }
      case "edit_file": {
        let text: string;
        try {
          text = await readText(uri);
        } catch {
          return { ok: false, out: `${relOf(uri)} does not exist. Use write_file to create it.` };
        }
        const r = replaceOnce(text, String(args.old_text), String(args.new_text));
        if (r.text === undefined) return { ok: false, out: r.error ?? "edit failed" };
        await ui.remember(uri);
        const ok = await writeFileWithDiff(uri, r.text, false);
        if (ok) changed++;
        return { ok, out: ok ? `Edited ${relOf(uri)}` : "Edit failed" };
      }
      case "run_command": {
        const r = await deps.shell.run(callId, String(args.command), root.uri.fsPath, {
          signal,
          background: args.background === true,
          timeoutMs: cfg().get<number>("agent.commandTimeoutSec", 120) * 1000,
          onOutput: ui.toolOutput ? (c) => ui.toolOutput!(callId, c) : undefined,
        });
        return { ok: r.code === 0 || Boolean(r.background), out: formatRun(r, callId, (x) => clip(x, online ? 8000 : 3000)) };
      }
      case "command_output": {
        const r = deps.shell.readNew(String(args.job_id));
        if (!r.job) return { ok: false, out: `No job "${String(args.job_id)}".` };
        const state = r.running ? "still running" : `ended with exit code ${r.job.exit ?? "?"}`;
        return { ok: true, out: `Job ${r.job.id} (${r.job.command}) is ${state}.\nNew output:\n${clip(r.text.trim()) || "(none)"}` };
      }
      case "stop_command":
        return deps.shell.kill(String(args.job_id))
          ? { ok: true, out: `Stopped job ${String(args.job_id)}.` }
          : { ok: false, out: `Job "${String(args.job_id)}" is not running.` };
    }
    return { ok: false, out: `Unknown tool ${name}` };
  };

  // Proposed new content, for the Diff button of an approval.
  const proposed = async (name: string, args: Record<string, unknown>): Promise<{ uri: vscode.Uri; text: string } | undefined> => {
    const uri = resolveWorkspacePath(String(args.path ?? ""));
    if (!uri) return undefined;
    if (name === "write_file") return { uri, text: String(args.content ?? "") };
    if (name === "edit_file") {
      try {
        const r = replaceOnce(await readText(uri), String(args.old_text ?? ""), String(args.new_text ?? ""));
        return r.text !== undefined ? { uri, text: r.text } : undefined;
      } catch {
        return undefined;
      }
    }
    return undefined;
  };

  // 3. The loop.
  try {
    for (let step = 1; step <= maxSteps; step++) {
      if (signal.aborted) break;
      // Room for the answer (8k) and the tool list; ~3 chars per token for code.
      messages = maskObservations(messages, online ? 8 : 3, online ? 8 : 3);
      messages = trimHistory(messages, online ? ctxTokens * 3 : Math.max(8000, (ctxTokens - 8192 - 2500) * 3));
      if (online) {
        const est = estimateTokens(messages.map((m) => m.content).join("\n")) + 2000;
        if (!(await checkBudget(est, deps))) {
          sink.fail(t("Stopped: token budget"));
          return finalText;
        }
      }
      if (step > 1) sink.status(t("Step {0}...", step));
      const call = () =>
        provider.chatTools!(model, messages, tools, {
          signal,
          onToken: (s) => sink.append(s),
          onThinking: sink.thinking ? (s) => sink.thinking!(s) : undefined,
          think: online || cfg().get<boolean>("agent.showThinking", true) ? (online ? true : local?.profile.thinking) : false,
          maxTokens: online ? 32000 : 8192,
          contextTokens: ctxTokens,
        });
      let res: Awaited<ReturnType<typeof call>>;
      try {
        res = await call();
      } catch (err) {
        // A local server that dropped the connection (restart, memory) often works on a second try.
        if (online || signal.aborted || !isConnectionError(err)) throw err;
        deps.log.appendLine(`agent: ${err instanceof Error ? err.message : String(err)}; retrying`);
        sink.status(t("The local AI dropped the connection. Trying again..."));
        await new Promise((r) => setTimeout(r, 3000));
        try {
          res = await call();
        } catch (err2) {
          if (!isConnectionError(err2)) throw err2;
          throw new Error(
            t("{0}. If the model ran out of memory, lower localAiRouter.agent.localContextTokens (now {1}) or use a smaller model.", err2 instanceof Error ? err2.message : String(err2), String(ctxTokens)),
          );
        }
      }
      totalIn += res.inputTokens ?? 0;
      sink.contextUsage?.((res.inputTokens ?? 0) + (res.outputTokens ?? 0), ctxTokens, model);
      totalOut += res.outputTokens ?? 0;
      if (online) await deps.usage.recordClaude(res.inputTokens ?? 0, res.outputTokens ?? 0, res.cachedInputTokens ?? 0);
      else await deps.usage.recordLocal(res.inputTokens ?? 0, res.outputTokens ?? 0);
      if (res.text.trim()) finalText = res.text;

      if (res.stop === "refusal") {
        sink.fail(t("Claude declined this request."));
        return finalText;
      }
      if (!res.toolCalls.length) break;
      if (res.stop === "max_tokens") {
        sink.fail(t("The model stopped in the middle of a tool call (output limit). Try a smaller step."));
        return finalText;
      }
      messages.push({ role: "assistant", content: res.text, toolCalls: res.toolCalls, raw: res.raw });

      for (const call of res.toolCalls) {
        const isMcp = deps.mcp?.has(call.name) ?? false;
        const summary = isMcp ? clip(JSON.stringify(call.args), 160) : describeCall(call.name, call.args);
        if (call.name !== "todo_write") ui.toolStart(call.id, call.name, summary);
        let result: { ok: boolean; out: string };
        const run = () => runTool(call.name, call.args, call.id).catch((err) => ({ ok: false, out: err instanceof Error ? err.message : String(err) }));
        if (signal.aborted) result = { ok: false, out: "Stopped by the user" };
        else if (needsApproval(req.permission, call.name, call.args, req.always) && !(isMcp && deps.mcp!.isReadOnly(call.name))) {
          const diff = await proposed(call.name, call.args);
          const decision = await ui.approve(call.id, t("Allow {0}?", call.name), summary, diff ? () => previewDiff(diff.uri, diff.text) : undefined);
          if (decision === "always") req.always.add(call.name);
          result = decision === "deny" ? { ok: false, out: "The user declined this action. Do not retry it; ask or choose another way." } : await run();
        } else {
          result = await run();
        }
        let out = result.out;
        if (online && findSecrets(out).length) out = redactSecrets(out);
        if (call.name !== "todo_write") ui.toolEnd(call.id, result.ok, clip(result.out, 4000));
        messages.push({ role: "tool", toolCallId: call.id, name: call.name, content: out, isError: !result.ok });
      }
      if (step === maxSteps) sink.status(t("Reached the step limit ({0}).", maxSteps));
    }
  } catch (err) {
    const aborted = err instanceof Error && (err.name === "AbortError" || err.name === "APIUserAbortError");
    if (aborted) {
      sink.end(t("Stopped"));
      return finalText;
    }
    sink.fail(t("Agent error: {0}", err instanceof Error ? err.message : String(err)));
    return finalText;
  }

  const secs = ((Date.now() - started) / 1000).toFixed(1);
  const files = changed ? t(" · {0} changes", changed) : "";
  if (online) {
    const p = prices();
    const cost = (totalIn * p.inputPerMTok + totalOut * p.outputPerMTok) / 1e6;
    sink.end(t("{0} s · {1} in / {2} out · ≤ ~${3}", secs, fmtTokens(totalIn), fmtTokens(totalOut), cost.toFixed(4)) + files);
  } else {
    sink.end(t("{0} s · local, no Claude tokens used", secs) + files);
  }
  return finalText;
}
