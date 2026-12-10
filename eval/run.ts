// Eval harness: runs the agent loop with real local models (Ollama) on small fixture projects and
// measures success, steps, time and tool errors. Uses the same prompt, tools, text tool-call recovery,
// fuzzy edits and context masking as the extension (pure modules, no VS Code).
//
//   npm run eval -- --model qwen2.5-coder:7b [--model llama3.1:8b] [--tasks c-*,py-low-stock]
//                   [--url http://localhost:11434] [--ctx 16384] [--tool-mode auto|native|text]
//                   [--repeat 1] [--timeout-min 10] [--keep] [--think] [--selftest]
import { execSync, spawnSync } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import {
  agentSystemPrompt, bestPathMatch, nudgeFor, checkOverwrite, checkArgs, clip, extractSearchReplace, extractTextToolCalls, maskObservations,
  replaceOnce, textToolsPrompt, toTextToolHistory, toolsFor, trimHistory,
} from "../src/agentCore";
import { OllamaProvider } from "../src/providers/ollama";
import { AgentMessage, newCallId, ToolChatResult, ToolSpec } from "../src/providers/types";
import { outline, repoMap } from "../src/repoMapCore";

interface Task { id: string; fixture: string; prompt: string; check: string; maxSteps: number }
interface Result {
  model: string; task: string; run: number; success: boolean; steps: number; seconds: number;
  toolCalls: number; toolErrors: number; textCalls: number; searchReplace: number;
  edits: number; editFails: number; fuzzyEdits: number; pathFixes: number; nudges: number; writes: number;
  inputTokens: number; outputTokens: number; stopped: string; checkOutput: string; error?: string; textModeSwitches?: number;
}

const EVAL = path.resolve(__dirname, "..", "eval");
const args = process.argv.slice(2);
const opt = (name: string, def?: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : def; };
const all = (name: string) => args.flatMap((a, i) => (a === `--${name}` ? [args[i + 1]] : []));
const flag = (name: string) => args.includes(`--${name}`);

const SKIP = new Set(["semantic_search", "read_skill", "command_output", "stop_command"]);
const TOOLS: ToolSpec[] = toolsFor("auto").filter((t) => !SKIP.has(t.name));

function listFiles(dir: string, base = dir, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if ([".git", "node_modules", "build", "__pycache__"].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) listFiles(p, base, out);
    else out.push(path.relative(base, p).split(path.sep).join("/"));
  }
  return out;
}

function copyDir(from: string, to: string): void {
  fs.mkdirSync(to, { recursive: true });
  fs.cpSync(from, to, { recursive: true });
}

/** Minimal versions of the extension's tools, on a temp copy of the fixture. */
function makeTools(root: string, ctxTokens: number, stats: Result) {
  const inside = (p: string) => {
    const abs = path.resolve(root, p);
    return abs === root || abs.startsWith(root + path.sep) ? abs : undefined;
  };
  return async (name: string, a: Record<string, unknown>, question: string): Promise<{ ok: boolean; out: string }> => {
    const bad = checkArgs(name, a);
    if (bad) return { ok: false, out: bad };
    let p = String(a.path ?? ".");
    let abs = inside(p);
    let note = "";
    if (["read_file", "file_outline", "edit_file"].includes(name) && (!abs || !fs.existsSync(abs))) {
      const pick = bestPathMatch(p, listFiles(root));
      if (pick.match) {
        note = `[${p} does not exist; using ${pick.match}]\n`;
        p = pick.match;
        abs = inside(p);
        stats.pathFixes++;
      } else if (pick.options.length) return { ok: false, out: `${p} does not exist. Did you mean one of:\n${pick.options.join("\n")}` };
    }
    if (!abs) return { ok: false, out: `${p} is outside the project.` };
    const rel = path.relative(root, abs) || ".";
    const r = await (async (): Promise<{ ok: boolean; out: string }> => {
      switch (name) {
        case "repo_map": {
          const files = listFiles(root).filter((f) => /\.(c|h|py|js|ts|cpp|hpp|rs|go)$/.test(f)).map((f) => ({ path: f, text: fs.readFileSync(path.join(root, f), "utf8") }));
          return { ok: true, out: repoMap(files, String(a.query ?? question), Math.max(3000, Math.min(8000, ctxTokens / 4))) || "No source files found." };
        }
        case "file_outline": {
          const text = fs.readFileSync(abs!, "utf8");
          return { ok: true, out: `${rel}: ${text.split("\n").length} lines\n${outline(rel, text, 150).join("\n") || "(no outline: use read_file with a line range)"}` };
        }
        case "list_dir": {
          const es = fs.readdirSync(abs!, { withFileTypes: true }).filter((e) => e.name !== ".git");
          return { ok: true, out: es.sort((x, y) => Number(y.isDirectory()) - Number(x.isDirectory()) || x.name.localeCompare(y.name)).map((e) => (e.isDirectory() ? e.name + "/" : e.name)).join("\n") || "(empty)" };
        }
        case "read_file": {
          const lines = fs.readFileSync(abs!, "utf8").split("\n");
          if (a.start_line === undefined && lines.length > 250) {
            const head = lines.slice(0, 60).map((l, i) => `${String(i + 1).padStart(4)}  ${l}`).join("\n");
            return { ok: true, out: `${rel} has ${lines.length} lines. Outline:\n${outline(rel, lines.join("\n"), 80).join("\n")}\n\nLines 1-60:\n${head}\n[read the part you need with start_line/end_line]` };
          }
          const from = Math.max(1, Number(a.start_line ?? 1));
          const to = Math.min(lines.length, Number(a.end_line ?? lines.length));
          const body = lines.slice(from - 1, to).map((l, i) => `${String(from + i).padStart(4)}  ${l}`).join("\n");
          return { ok: true, out: clip(body, Math.min(40000, Math.max(6000, ctxTokens))) + (to < lines.length ? `\n[${lines.length} lines in total]` : "") };
        }
        case "search_text": {
          const q = String(a.query).toLowerCase();
          const hits: string[] = [];
          for (const f of listFiles(root)) {
            fs.readFileSync(path.join(root, f), "utf8").split("\n").forEach((l, i) => {
              if (hits.length < 100 && l.toLowerCase().includes(q)) hits.push(`${f}:${i + 1}: ${l.trim().slice(0, 200)}`);
            });
          }
          return { ok: true, out: hits.join("\n") || "No matches." };
        }
        case "todo_write":
          return { ok: true, out: "Task list updated." };
        case "make_dir":
          fs.mkdirSync(abs!, { recursive: true });
          return { ok: true, out: `Created ${rel}/` };
        case "write_file": {
          const bad = checkOverwrite(fs.existsSync(abs!) ? fs.readFileSync(abs!, "utf8") : undefined, String(a.content));
          if (bad) return { ok: false, out: bad };
          stats.writes++;
          fs.mkdirSync(path.dirname(abs!), { recursive: true });
          fs.writeFileSync(abs!, String(a.content));
          return { ok: true, out: `Wrote ${rel}` };
        }
        case "edit_file": {
          stats.edits++;
          if (!fs.existsSync(abs!)) {
            stats.editFails++;
            return { ok: false, out: `${rel} does not exist. Use write_file to create it.` };
          }
          const e = replaceOnce(fs.readFileSync(abs!, "utf8"), String(a.old_text), String(a.new_text));
          if (e.text === undefined) {
            stats.editFails++;
            return { ok: false, out: e.error ?? "edit failed" };
          }
          if (e.note) stats.fuzzyEdits++;
          fs.writeFileSync(abs!, e.text);
          return { ok: true, out: `Edited ${rel}${e.note ? ` (${e.note})` : ""}` };
        }
        case "run_command": {
          const res = spawnSync(String(a.command), { cwd: root, shell: true, encoding: "utf8", timeout: 120000, maxBuffer: 8 << 20 });
          const out = `${res.stdout ?? ""}${res.stderr ?? ""}`.trim();
          return { ok: res.status === 0, out: `exit code ${res.status ?? (res.error ? res.error.message : "?")}\n${clip(out, 3000)}` };
        }
      }
      return { ok: false, out: `Unknown tool ${name}` };
    })().catch((err) => ({ ok: false, out: err instanceof Error ? err.message : String(err) }));
    return note ? { ...r, out: note + r.out } : r;
  };
}

function runCheck(root: string, task: Task): { ok: boolean; out: string } {
  const hidden = path.join(EVAL, "hidden", task.id);
  if (fs.existsSync(hidden)) fs.cpSync(hidden, root, { recursive: true });
  const res = spawnSync(task.check, { cwd: root, shell: true, encoding: "utf8", timeout: 180000 });
  return { ok: res.status === 0, out: clip(`${res.stdout ?? ""}${res.stderr ?? ""}`.trim(), 1500) };
}

async function runTask(provider: OllamaProvider, model: string, task: Task, run: number, o: { ctx: number; toolMode: string; timeoutMs: number; keep: boolean; think: boolean }): Promise<Result> {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), `airouter-eval-${task.id}-`));
  copyDir(path.join(EVAL, "fixtures", task.fixture), root);
  const stats: Result = {
    model, task: task.id, run, success: false, steps: 0, seconds: 0, toolCalls: 0, toolErrors: 0, textCalls: 0, searchReplace: 0,
    edits: 0, editFails: 0, fuzzyEdits: 0, pathFixes: 0, nudges: 0, writes: 0, inputTokens: 0, outputTokens: 0, stopped: "", checkOutput: "",
  };
  const tool = makeTools(root, o.ctx, stats);
  const agentsMd = fs.existsSync(path.join(root, "AGENTS.md")) ? fs.readFileSync(path.join(root, "AGENTS.md"), "utf8") : "";
  const system = agentSystemPrompt(root, os.platform(), "en", false, true, task.maxSteps) + (agentsMd ? `\n\nProject rules (AGENTS.md):\n${agentsMd}` : "");
  let messages: AgentMessage[] = [{ role: "system", content: system }, { role: "user", content: task.prompt }];
  let textTools = o.toolMode === "text";
  let thinkNext = true;
  const withText = (msgs: AgentMessage[]): AgentMessage[] => {
    const h = toTextToolHistory(msgs);
    h[0] = { role: "system", content: `${(h[0] as { content: string }).content}\n\n${textToolsPrompt(TOOLS)}` };
    return h;
  };
  const started = Date.now();
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), o.timeoutMs);
  try {
    for (let step = 1; step <= task.maxSteps; step++) {
      stats.steps = step;
      messages = maskObservations(messages, 3, 3);
      messages = trimHistory(messages, Math.max(8000, (o.ctx - 8192 - 2500) * 3));
      let res: ToolChatResult;
      const thinkNow = thinkNext;
      thinkNext = true;
      try {
        res = await provider.chatTools(model, textTools ? withText(messages) : messages, textTools ? [] : TOOLS, { signal: ac.signal, maxTokens: 8192, contextTokens: o.ctx, think: o.think && thinkNow ? undefined : false });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (!textTools && o.toolMode === "auto" && /does not support tools|invalid (arguments|character|json)[^\n]*tool|repair failed|error parsing tool call|failed to parse tool/i.test(msg)) {
          textTools = true;
          stats.textModeSwitches = (stats.textModeSwitches ?? 0) + 1;
          step--;
          continue;
        }
        throw err;
      }
      stats.inputTokens += res.inputTokens ?? 0;
      stats.outputTokens += res.outputTokens ?? 0;
      if (o.toolMode !== "native" && !res.toolCalls.length && /[{]|<<<<<<< ?SEARCH/.test(res.text)) {
        const names = new Set(TOOLS.map((t) => t.name));
        let found = extractTextToolCalls(res.text, names);
        if (found.calls.length) stats.textCalls += found.calls.length;
        else {
          found = extractSearchReplace(res.text);
          stats.searchReplace += found.calls.length;
        }
        if (found.calls.length) res = { ...res, text: found.rest, toolCalls: found.calls.map((c) => ({ id: newCallId(), name: c.name, args: c.args })), stop: "tools" };
      }
      if (!res.toolCalls.length) {
        const changed = stats.edits - stats.editFails + stats.writes;
        const nudge = nudgeFor(res, { changed, nudges: stats.nudges, stepsLeft: task.maxSteps - step, canWrite: true });
        if (nudge) {
          stats.nudges++;
          thinkNext = false;
          if (res.text.trim()) messages.push({ role: "assistant", content: res.text });
          messages.push({ role: "user", content: nudge.message });
          continue;
        }
        stats.stopped = "answered";
        break;
      }
      messages.push({ role: "assistant", content: res.text, toolCalls: res.toolCalls });
      for (const c of res.toolCalls) {
        stats.toolCalls++;
        const r = await tool(c.name, c.args, task.prompt);
        if (!r.ok) stats.toolErrors++;
        messages.push({ role: "tool", toolCallId: c.id, name: c.name, content: r.out, isError: !r.ok });
        if (process.env.EVAL_VERBOSE) console.log(`    ${c.name} ${clip(JSON.stringify(c.args), 120)} -> ${r.ok ? "ok" : "ERR"} ${clip(r.out, 160).replace(/\n/g, " | ")}`);
      }
      const last = messages[messages.length - 1];
      if (last.role === "tool") {
        const left = task.maxSteps - step;
        last.content += `\n[step ${step} of ${task.maxSteps}, ${((Date.now() - started) / 60000).toFixed(1)} min used${left <= 3 ? `, ${left} left: finish the change, run the check and summarize` : ""}]`;
      }
      if (step === task.maxSteps) stats.stopped = "step limit";
    }
  } catch (err) {
    stats.stopped = ac.signal.aborted ? "timeout" : "error";
    stats.error = err instanceof Error ? err.message : String(err);
  } finally {
    clearTimeout(timer);
  }
  stats.seconds = Math.round((Date.now() - started) / 100) / 10;
  const chk = runCheck(root, task);
  stats.success = chk.ok;
  stats.checkOutput = chk.ok ? "" : chk.out;
  if (!o.keep) fs.rmSync(root, { recursive: true, force: true });
  else stats.checkOutput += `\n(workspace kept: ${root})`;
  return stats;
}

function selftest(tasks: Task[]): void {
  let fail = 0;
  for (const t of tasks) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), `airouter-self-${t.id}-`));
    copyDir(path.join(EVAL, "fixtures", t.fixture), root);
    const before = runCheck(root, t);
    fs.rmSync(root, { recursive: true, force: true });
    copyDir(path.join(EVAL, "fixtures", t.fixture), root);
    fs.cpSync(path.join(EVAL, "solutions", t.id), root, { recursive: true });
    const after = runCheck(root, t);
    const ok = !before.ok && after.ok;
    if (!ok) fail++;
    console.log(`${ok ? "ok  " : "FAIL"} ${t.id}${before.ok ? " (passes without a fix)" : ""}${after.ok ? "" : `\n${after.out}`}`);
    fs.rmSync(root, { recursive: true, force: true });
  }
  console.log(fail ? `${fail} task(s) broken` : `all ${tasks.length} tasks valid`);
  process.exitCode = fail ? 1 : 0;
}

function report(results: Result[], models: string[]): string {
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "-");
  const avg = (xs: number[]) => (xs.length ? (xs.reduce((s, x) => s + x, 0) / xs.length).toFixed(1) : "-");
  const lines = [`# AI Router eval, ${new Date().toISOString().slice(0, 16).replace("T", " ")}`, ""];
  lines.push("| Model | Success | Avg steps | Avg min | Tool errors | Edit fails / edits | Fuzzy edits | Text calls | SEARCH/REPLACE | Path fixes | Nudges |", "|---|---|---|---|---|---|---|---|---|---|---|");
  for (const m of models) {
    const r = results.filter((x) => x.model === m);
    const sum = (k: keyof Result) => r.reduce((s, x) => s + (x[k] as number), 0);
    lines.push(`| ${m} | ${r.filter((x) => x.success).length}/${r.length} (${pct(r.filter((x) => x.success).length, r.length)}) | ${avg(r.map((x) => x.steps))} | ${avg(r.map((x) => x.seconds / 60))} | ${sum("toolErrors")} | ${sum("editFails")}/${sum("edits")} | ${sum("fuzzyEdits")} | ${sum("textCalls")} | ${sum("searchReplace")} | ${sum("pathFixes")} | ${sum("nudges")} |`);
  }
  lines.push("", "## Per task", "", `| Task | ${models.join(" | ")} |`, `|---|${models.map(() => "---").join("|")}|`);
  for (const id of [...new Set(results.map((x) => x.task))]) {
    lines.push(`| ${id} | ${models.map((m) => results.filter((x) => x.model === m && x.task === id).map((x) => `${x.success ? "✅" : "❌"} ${x.steps}st ${(x.seconds / 60).toFixed(1)}m${x.stopped === "answered" ? "" : ` (${x.stopped})`}`).join("<br>")).join(" | ")} |`);
  }
  const failed = results.filter((x) => !x.success);
  if (failed.length) {
    lines.push("", "## Failures", "");
    for (const f of failed) lines.push(`- **${f.model} / ${f.task}**: ${f.stopped}${f.error ? `, ${f.error}` : ""}\n  \`\`\`\n  ${f.checkOutput.split("\n").slice(-8).join("\n  ")}\n  \`\`\``);
  }
  return lines.join("\n") + "\n";
}

async function main(): Promise<void> {
  const tasksAll = (JSON.parse(fs.readFileSync(path.join(EVAL, "tasks.json"), "utf8")) as { tasks: Task[] }).tasks;
  const pats = (opt("tasks") ?? "*").split(",").map((p) => new RegExp("^" + p.trim().replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$"));
  const tasks = tasksAll.filter((t) => pats.some((re) => re.test(t.id)));
  if (flag("selftest")) return selftest(tasks);
  const models = all("model");
  if (!models.length) {
    console.log("Usage: npm run eval -- --model <ollama model> [--model ...] [--tasks c-*,py-*] [--repeat N] [--ctx 16384] [--tool-mode auto|native|text] [--selftest]");
    process.exitCode = 2;
    return;
  }
  const url = opt("url", "http://localhost:11434")!;
  const provider = new OllamaProvider("ollama", "Ollama", url);
  const o = { ctx: Number(opt("ctx", "16384")), toolMode: opt("tool-mode", "auto")!, timeoutMs: Number(opt("timeout-min", "10")) * 60000, keep: flag("keep"), think: flag("think") };
  const repeat = Number(opt("repeat", "1"));
  const outDir = path.resolve(opt("out", path.join(EVAL, "results"))!);
  fs.mkdirSync(outDir, { recursive: true });
  for (const tool of ["cc", "python3", "node"]) {
    try { execSync(`command -v ${tool}`, { stdio: "ignore" }); } catch { console.warn(`warning: ${tool} not found; tasks that need it will fail`); }
  }
  const results: Result[] = [];
  const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 16);
  const save = () => {
    fs.writeFileSync(path.join(outDir, `eval-${stamp}.json`), JSON.stringify(results, null, 2));
    fs.writeFileSync(path.join(outDir, `eval-${stamp}.md`), report(results, models));
  };
  for (const m of models) {
    for (const t of tasks) {
      for (let r = 1; r <= repeat; r++) {
        process.stdout.write(`${m} ${t.id}${repeat > 1 ? ` #${r}` : ""} ... `);
        const res = await runTask(provider, m, t, r, o);
        results.push(res);
        console.log(`${res.success ? "PASS" : "FAIL"} ${res.steps} steps ${res.seconds}s${res.toolErrors ? ` ${res.toolErrors} tool errors` : ""}${res.error ? ` (${res.error})` : ""}`);
        save();
      }
    }
  }
  console.log("\n" + report(results, models));
  console.log(`Saved to ${outDir}/eval-${stamp}.md and .json`);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
