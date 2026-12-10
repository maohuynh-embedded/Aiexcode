// Agent mode: pure rules (no vscode import) so they can be tested.
import type { AgentMessage, ToolSpec } from "./providers/types";

/**
 * Ask: only answers. Plan: reads the project and writes a plan, changes nothing.
 * Manual: asks before every change or command. Auto: acts, but still asks for risky commands.
 */
export type Permission = "ask" | "plan" | "manual" | "auto";

export const READ_TOOLS = new Set(["list_dir", "read_file", "search_text", "todo_write", "repo_map", "file_outline", "read_skill", "semantic_search"]);
export const WRITE_TOOLS = new Set(["write_file", "edit_file", "make_dir"]);

export const TOOLS: ToolSpec[] = [
  {
    name: "repo_map",
    description:
      "Map of the code: each source file with its functions, classes and types (signatures with line numbers). Use it first to find where things are, instead of reading many files.",
    parameters: {
      type: "object",
      properties: {
        path: { type: "string", description: "Folder to map (default: project root)." },
        query: { type: "string", description: "Words to rank matching files first." },
      },
    },
  },
  {
    name: "semantic_search",
    description:
      "Search the project's code, documents and PDFs by meaning (RAG: embeddings + keywords). Returns the few most relevant passages with path:lines. Use it for questions like 'where is X handled' or 'what does the spec say about Y'; use search_text for exact names.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "What you are looking for, in natural language (any language)." },
        k: { type: "integer", description: "Number of passages (default 5, max 12)." },
      },
      required: ["query"],
    },
  },
  {
    name: "read_skill",
    description: "Read the detailed guide (reference) of one of the user's skills, in parts of about 6000 characters.",
    parameters: {
      type: "object",
      properties: { name: { type: "string" }, part: { type: "number", description: "1, 2, ... (default 1)" } },
      required: ["name"],
    },
  },
  {
    name: "file_outline",
    description: "Signatures (functions, classes, types) of one file with line numbers, without the bodies. Then read only the lines you need.",
    parameters: { type: "object", properties: { path: { type: "string" } }, required: ["path"] },
  },
  {
    name: "list_dir",
    description: "List files and folders in a directory of the project. Folders end with '/'.",
    parameters: { type: "object", properties: { path: { type: "string", description: "Directory, relative to the project root ('.' for the root)." } }, required: ["path"] },
  },
  {
    name: "read_file",
    description: "Read a text file of the project. Lines are numbered. Use start_line/end_line for big files.",
    parameters: {
      type: "object",
      properties: {
        path: { type: "string" },
        start_line: { type: "integer", description: "First line, from 1." },
        end_line: { type: "integer", description: "Last line, inclusive." },
      },
      required: ["path"],
    },
  },
  {
    name: "search_text",
    description: "Find a text (case-insensitive) in the project's files. Returns path:line: text matches.",
    parameters: {
      type: "object",
      properties: { query: { type: "string" }, glob: { type: "string", description: "Optional file pattern, e.g. src/**/*.ts" } },
      required: ["query"],
    },
  },
  {
    name: "write_file",
    description: "Create a file, or replace a whole file, with the given content. Missing folders are created.",
    parameters: { type: "object", properties: { path: { type: "string" }, content: { type: "string" } }, required: ["path", "content"] },
  },
  {
    name: "edit_file",
    description: "Replace one exact piece of text in a file. old_text must appear exactly once; include enough lines to make it unique.",
    parameters: {
      type: "object",
      properties: { path: { type: "string" }, old_text: { type: "string" }, new_text: { type: "string" } },
      required: ["path", "old_text", "new_text"],
    },
  },
  {
    name: "make_dir",
    description: "Create a folder (and its parents).",
    parameters: { type: "object", properties: { path: { type: "string" } }, required: ["path"] },
  },
  {
    name: "todo_write",
    description:
      "Keep a short task list for multi-step work, shown to the user. Send the whole list each time; mark one item in_progress while you work on it and done when finished.",
    parameters: {
      type: "object",
      properties: {
        todos: {
          type: "array",
          items: {
            type: "object",
            properties: { content: { type: "string" }, status: { type: "string", enum: ["pending", "in_progress", "done"] } },
            required: ["content", "status"],
          },
        },
      },
      required: ["todos"],
    },
  },
  {
    name: "run_command",
    description:
      "Run a non-interactive shell command in the project root (build, test, git status, mkdir...). Returns exit code and output. Set background to true for commands that keep running (dev servers, watchers): it returns after a few seconds with a job_id.",
    parameters: {
      type: "object",
      properties: { command: { type: "string" }, background: { type: "boolean", description: "Keep it running in the background (servers, watchers)." } },
      required: ["command"],
    },
  },
  {
    name: "command_output",
    description: "Read the new output of a background command, and whether it is still running.",
    parameters: { type: "object", properties: { job_id: { type: "string" } }, required: ["job_id"] },
  },
  {
    name: "stop_command",
    description: "Stop a background command.",
    parameters: { type: "object", properties: { job_id: { type: "string" } }, required: ["job_id"] },
  },
];

/** Tools offered in each permission: Plan mode only gets the read-only ones. */
export function toolsFor(perm: Permission): ToolSpec[] {
  return perm === "plan" ? TOOLS.filter((t) => READ_TOOLS.has(t.name)) : TOOLS;
}

export interface Todo {
  content: string;
  status: "pending" | "in_progress" | "done";
}

export function parseTodos(v: unknown): Todo[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x) => x && typeof x === "object" && typeof (x as Todo).content === "string")
    .slice(0, 30)
    .map((x) => {
      const st = String((x as Todo).status);
      return { content: (x as Todo).content.slice(0, 200), status: st === "done" || st === "completed" ? "done" : st === "in_progress" ? "in_progress" : "pending" };
    });
}

/** Commands that always need the user's yes, even in Auto. */
const RISKY = [
  /\brm\s+(-[a-z]*[rf][a-z]*\s+)+/i,
  /\bsudo\b/,
  /\bgit\s+(push|reset\s+--hard|clean\s+-[a-z]*f|checkout\s+--\s|rebase|commit\s+--amend|branch\s+-D)/i,
  /\b(npm|yarn|pnpm)\s+publish\b/i,
  /\bvsce\s+publish\b/i,
  /\b(curl|wget)\b[^|]*\|\s*(ba|z)?sh\b/i,
  /\bchmod\s+(-R\s+)?777\b/,
  /\b(mkfs|dd\s+if=|shutdown|reboot|kill\s+-9|killall)\b/i,
  />\s*\/(etc|usr|bin|System)\//,
  /\b(drop\s+database|drop\s+table|truncate\s+table)\b/i,
];

export function isRiskyCommand(cmd: string): boolean {
  return RISKY.some((r) => r.test(cmd));
}

/** Whether a tool call needs the user's approval. `always` holds the tools the user allowed for the rest of the chat. */
export function needsApproval(perm: Permission, tool: string, args: Record<string, unknown>, always: Set<string>): boolean {
  if (READ_TOOLS.has(tool) || tool === "command_output" || tool === "stop_command") return false;
  if (tool === "run_command" && isRiskyCommand(String(args.command ?? ""))) return true;
  if (perm === "auto") return false;
  return !always.has(tool);
}

/** Checks the arguments a model sent against the tool's required fields. Returns an error text, or "". */
export function checkArgs(tool: string, args: Record<string, unknown>): string {
  const spec = TOOLS.find((t) => t.name === tool);
  if (!spec) return `Unknown tool: ${tool}`;
  if ("_invalid" in args) return `Arguments are not valid JSON: ${String(args._invalid).slice(0, 200)}`;
  for (const k of spec.parameters.required ?? []) {
    if (args[k] === undefined || args[k] === null) return `Missing argument "${k}" for ${tool}`;
    const type = (spec.parameters.properties[k] as { type?: string }).type;
    if (type === "string" && typeof args[k] !== "string") return `Argument "${k}" of ${tool} must be a string`;
    if (type === "array" && !Array.isArray(args[k])) return `Argument "${k}" of ${tool} must be an array`;
  }
  return "";
}

/** Keeps the start and end of a long output. */
export function clip(text: string, max = 8000): string {
  if (text.length <= max) return text;
  const head = Math.floor(max * 0.6);
  return `${text.slice(0, head)}\n...[${text.length - max} characters cut]...\n${text.slice(text.length - (max - head))}`;
}

/** Replaces exactly one occurrence. Returns undefined with a reason when it is missing or not unique. */
export function replaceOnce(text: string, oldText: string, newText: string): { text?: string; error?: string; note?: string } {
  if (!oldText.trim()) return { error: "old_text is empty or only whitespace. Copy the exact lines to replace." };
  const first = text.indexOf(oldText);
  if (first >= 0) {
    if (text.indexOf(oldText, first + 1) >= 0) return { error: "old_text appears more than once. Include more surrounding lines." };
    return { text: text.slice(0, first) + newText + text.slice(first + oldText.length) };
  }
  // Small models copy text imperfectly: try looser matches, one level at a time, and accept only a unique match.
  const crlf = text.includes("\r\n");
  const t = text.replace(/\r\n/g, "\n");
  let o = oldText.replace(/\r\n/g, "\n");
  let n = newText.replace(/\r\n/g, "\n");
  // Line numbers copied from read_file output ("  12  code").
  const numbered = /^\s*\d+ {2}/;
  const oLines0 = o.split("\n");
  if (oLines0.length > 0 && oLines0.filter((l) => l.trim()).every((l) => numbered.test(l))) {
    o = oLines0.map((l) => l.replace(numbered, "")).join("\n");
    if (n.split("\n").filter((l) => l.trim()).every((l) => numbered.test(l))) n = n.split("\n").map((l) => l.replace(numbered, "")).join("\n");
  }
  const back = (s: string) => (crlf ? s.replace(/\n/g, "\r\n") : s);
  const i2 = t.indexOf(o);
  if (i2 >= 0) {
    if (t.indexOf(o, i2 + 1) >= 0) return { error: "old_text appears more than once. Include more surrounding lines." };
    return { text: back(t.slice(0, i2) + n + t.slice(i2 + o.length)), note: "matched after normalizing line endings/line numbers" };
  }
  const fileLines = t.split("\n");
  const oldLines = o.replace(/^\n+|\n+$/g, "").split("\n");
  const levels: { name: string; norm: (l: string) => string; skipBlank: boolean }[] = [
    { name: "ignoring trailing spaces", norm: (l) => l.trimEnd(), skipBlank: false },
    { name: "ignoring indentation", norm: (l) => l.trim(), skipBlank: false },
    { name: "ignoring indentation, spacing and blank lines", norm: (l) => l.trim().replace(/\s+/g, " "), skipBlank: true },
  ];
  for (const lv of levels) {
    const want = oldLines.map(lv.norm).filter((l) => !lv.skipBlank || l);
    if (!want.length) break;
    const matches: [number, number][] = [];
    for (let s = 0; s < fileLines.length; s++) {
      if (lv.norm(fileLines[s]) !== want[0]) continue;
      let k = 0;
      let e = s;
      for (; e < fileLines.length && k < want.length; e++) {
        const l = lv.norm(fileLines[e]);
        if (lv.skipBlank && !l) continue;
        if (l !== want[k]) break;
        k++;
      }
      if (k === want.length) matches.push([s, e]);
    }
    if (matches.length > 1) return { error: `old_text matches ${matches.length} places (${lv.name}). Include more surrounding lines.` };
    if (matches.length === 1) {
      const [s, e] = matches[0];
      // Keep the file's indentation: shift new_text by the difference between the file and old_text.
      const fileIndent = fileLines[s].match(/^\s*/)![0];
      const oldIndent = (oldLines.find((l) => l.trim()) ?? "").match(/^\s*/)![0];
      let repl = n.replace(/^\n+|\n+$/g, "").split("\n");
      if (fileIndent !== oldIndent) repl = reindent(repl, oldLines, oldIndent, fileLines.slice(s, e), fileIndent);
      const out = [...fileLines.slice(0, s), ...(n.trim() ? repl : []), ...fileLines.slice(e)].join("\n");
      return { text: back(out), note: `matched ${lv.name} (lines ${s + 1}-${e})` };
    }
  }
  return { error: "old_text was not found in the file." + closestHint(fileLines, oldLines) };
}

/** Width of an indentation, tabs counted as `tab` columns. */
function indentWidth(s: string, tab: number): number {
  let w = 0;
  for (const ch of s) w += ch === "\t" ? tab : 1;
  return w;
}

/** Smallest indentation step used in some lines (for example 2 or 4 spaces), or `def`. */
function indentStep(lines: string[], tab: number, def: number): number {
  const ws = [...new Set(lines.filter((l) => l.trim()).map((l) => indentWidth(l.match(/^\s*/)![0], tab)))].sort((a, b) => a - b);
  let step = 0;
  for (let i = 1; i < ws.length; i++) if (ws[i] - ws[i - 1] > 0 && (!step || ws[i] - ws[i - 1] < step)) step = ws[i] - ws[i - 1];
  return step || def;
}

/**
 * Moves new_text to the file's indentation: the base indent of old_text becomes the file's, and deeper levels
 * use the file's unit (tabs, or its own number of spaces) instead of the model's.
 */
function reindent(repl: string[], oldLines: string[], oldIndent: string, fileRegion: string[], fileIndent: string): string[] {
  const useTabs = /^\t/.test(fileIndent) || fileRegion.some((l) => /^\t/.test(l));
  const modelStep = indentStep(oldLines.concat(repl), 4, 4);
  const fileUnit = useTabs ? "\t" : " ".repeat(indentStep(fileRegion, 4, modelStep));
  const base = indentWidth(oldIndent, 4);
  return repl.map((l) => {
    if (!l.trim()) return l;
    const ind = l.match(/^\s*/)![0];
    const extra = Math.max(0, indentWidth(ind, 4) - base);
    const levels = Math.floor(extra / modelStep);
    const rest = " ".repeat(extra % modelStep);
    return fileIndent + fileUnit.repeat(levels) + rest + l.trimStart();
  });
}

/** The file lines most similar to old_text, so the model can copy them exactly next time. */
function closestHint(fileLines: string[], oldLines: string[]): string {
  const want = oldLines.map((l) => l.trim()).filter(Boolean);
  if (!want.length || !fileLines.length) return "";
  const words = (l: string) => new Set(l.match(/[A-Za-z_][A-Za-z0-9_]*|\d+/g) ?? []);
  const w0 = words(want.join(" "));
  let best = { score: 0, start: 0 };
  const span = Math.max(1, oldLines.length);
  for (let s = 0; s < fileLines.length; s++) {
    const w = words(fileLines.slice(s, s + span).join(" "));
    let inter = 0;
    for (const x of w0) if (w.has(x)) inter++;
    const score = inter / (w0.size + w.size - inter || 1);
    if (score > best.score) best = { score, start: s };
  }
  if (best.score < 0.3) return " Read the file again (read_file with a line range) and copy the exact text.";
  const a = best.start;
  const b = Math.min(fileLines.length, a + span);
  const body = fileLines.slice(a, b).map((l, i) => `${String(a + i + 1).padStart(4)}  ${l}`).join("\n");
  return ` The closest text is at lines ${a + 1}-${b}:\n${body.slice(0, 1500)}\nCopy old_text exactly from these lines (without the line numbers)${fileLines.length <= 150 ? ", or rewrite the whole file with write_file" : ""}.`;
}

/** Shortens old tool outputs so a long run fits the model's context. Keeps the last `keep` tool results whole. */
export function trimHistory(messages: AgentMessage[], maxChars: number, keep = 4): AgentMessage[] {
  const size = () => messages.reduce((n, m) => n + m.content.length, 0);
  if (size() <= maxChars) return messages;
  const toolIdx = messages.map((m, i) => (m.role === "tool" ? i : -1)).filter((i) => i >= 0);
  const out = [...messages];
  for (const i of toolIdx.slice(0, Math.max(0, toolIdx.length - keep))) {
    const m = out[i] as Extract<AgentMessage, { role: "tool" }>;
    if (m.content.length > 300) out[i] = { ...m, content: m.content.slice(0, 200) + "\n...[old output trimmed]" };
    if (out.reduce((n, x) => n + x.content.length, 0) <= maxChars) return out;
  }
  // Still too big (a few huge recent outputs): keep the start and end of each, newest last.
  for (const i of toolIdx) {
    if (out.reduce((n, x) => n + x.content.length, 0) <= maxChars) break;
    const m = out[i] as Extract<AgentMessage, { role: "tool" }>;
    if (m.content.length > 4000) out[i] = { ...m, content: clip(m.content, 4000) };
  }
  return out;
}

const MASKED = "[old output removed to save context";

/**
 * Observation masking (as in SWE-agent; "The Complexity Trap", NeurIPS 2025): keep the newest `keep`
 * tool outputs and replace older ones with a short note. It runs in batches of `batch`, so the start of
 * the conversation stays the same for several steps and local servers can reuse their prompt cache.
 */
export function maskObservations(messages: AgentMessage[], keep: number, batch: number): AgentMessage[] {
  const idx = messages.map((m, i) => (m.role === "tool" && !m.content.startsWith(MASKED) && m.content.length > 200 ? i : -1)).filter((i) => i >= 0);
  if (idx.length <= keep + batch) return messages;
  const out = [...messages];
  for (const i of idx.slice(0, idx.length - keep)) {
    const m = out[i] as Extract<AgentMessage, { role: "tool" }>;
    out[i] = { ...m, content: `${MASKED}: ${m.content.length} characters from ${m.name}; call it again if you still need it]` };
  }
  return out;
}

/** One-line summary of a tool call for the chat card. */
export function describeCall(tool: string, args: Record<string, unknown>): string {
  const p = String(args.path ?? "");
  switch (tool) {
    case "list_dir":
      return p || ".";
    case "repo_map":
      return `${p || "."}${args.query ? ` "${String(args.query)}"` : ""}`;
    case "file_outline":
      return p;
    case "semantic_search":
      return `"${String(args.query ?? "")}"`;
    case "read_skill":
      return `${String(args.name ?? "")}${args.part ? ` #${String(args.part)}` : ""}`;
    case "read_file":
      return args.start_line ? `${p}:${args.start_line}-${args.end_line ?? ""}` : p;
    case "search_text":
      return `"${String(args.query ?? "")}"${args.glob ? ` in ${args.glob}` : ""}`;
    case "write_file":
      return `${p} (${String(args.content ?? "").split("\n").length} lines)`;
    case "run_command":
      return String(args.command ?? "") + (args.background === true ? "  (background)" : "");
    case "command_output":
    case "stop_command":
      return String(args.job_id ?? "");
    case "todo_write":
      return `${parseTodos(args.todos).filter((x) => x.status === "done").length}/${parseTodos(args.todos).length}`;
    default:
      return p;
  }
}

/**
 * Tool calls written as text. Small local models (llama3.1:8b, some Qwen/Gemma builds) often print
 * {"name": "edit_file", "parameters": {...}} (or "arguments", in a ```json block, in <tool_call> tags
 * or as a list) instead of using the native tool-call field. Only names in `toolNames` count.
 * Returns the calls and the text without them.
 */
export function extractTextToolCalls(text: string, toolNames: Set<string>): { calls: { name: string; args: Record<string, unknown> }[]; rest: string } {
  const calls: { name: string; args: Record<string, unknown> }[] = [];
  const spans: [number, number][] = [];
  const take = (v: unknown): boolean => {
    if (Array.isArray(v)) {
      const found = v.map(take);
      return found.length > 0 && found.every(Boolean);
    }
    if (!v || typeof v !== "object") return false;
    let o = v as Record<string, unknown>;
    if (o.function && typeof o.function === "object") o = o.function as Record<string, unknown>; // {"type":"function","function":{...}}
    const name = typeof o.name === "string" ? o.name : typeof o.tool === "string" ? o.tool : undefined;
    if (!name || !toolNames.has(name)) return false;
    let args = o.parameters ?? o.arguments ?? o.args ?? o.input ?? {};
    if (typeof args === "string") {
      try {
        args = JSON.parse(args);
      } catch {
        return false;
      }
    }
    if (!args || typeof args !== "object" || Array.isArray(args)) return false;
    calls.push({ name, args: args as Record<string, unknown> });
    return true;
  };
  // Scan every balanced {...} or [...] at the top level, ignoring braces inside strings.
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch !== "{" && ch !== "[") continue;
    const end = balancedEnd(text, i);
    if (end < 0) continue;
    const chunk = text.slice(i, end + 1);
    let parsed: unknown;
    try {
      parsed = JSON.parse(chunk);
    } catch {
      continue;
    }
    const before = calls.length;
    if (take(parsed)) {
      spans.push([i, end + 1]);
      i = end;
    } else calls.length = before;
  }
  let rest = text;
  for (const [a, b] of spans.reverse()) rest = rest.slice(0, a) + rest.slice(b);
  rest = rest.replace(/```(json|tool_call|javascript)?\s*```/gi, "").replace(/<\/?(tool_call|function_call|tools?)>/gi, "").replace(/<\|python_tag\|>/g, "").trim();
  return { calls, rest };
}

function balancedEnd(s: string, start: number): number {
  const stack: string[] = [];
  let inStr = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (inStr) {
      if (c === "\\") i++;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === "{" || c === "[") stack.push(c === "{" ? "}" : "]");
    else if (c === "}" || c === "]") {
      if (stack.pop() !== c) return -1;
      if (!stack.length) return i;
    }
  }
  return -1;
}

/**
 * "System message tools" (as Continue calls them): for models without native tool calling, the tools
 * are described in the system prompt and the model answers with a JSON tool call in its text.
 */
export function textToolsPrompt(tools: ToolSpec[]): string {
  const list = tools
    .map((t) => {
      const props = Object.entries(t.parameters.properties ?? {})
        .map(([k, v]) => `${k}${(t.parameters.required ?? []).includes(k) ? "" : "?"}: ${(v as { type?: string }).type ?? "any"}`)
        .join(", ");
      return `- ${t.name}(${props}): ${t.description}`;
    })
    .join("\n");
  return [
    "TOOLS. To use a tool, reply with only this JSON in a ```json block, then stop and wait for the result:",
    '```json\n{"name": "<tool name>", "parameters": {<arguments>}}\n```',
    "One tool call per reply. When the task is done, reply with plain text (no JSON).",
    ...(tools.some((x) => x.name === "edit_file")
      ? ["To change part of a file you may also write the file path on its own line, then:\n<<<<<<< SEARCH\n(exact existing lines)\n=======\n(new lines)\n>>>>>>> REPLACE"]
      : []),
    "Available tools:",
    list,
  ].join("\n");
}

/**
 * Edits written as Aider-style SEARCH/REPLACE blocks (many coder models are trained on this format):
 *
 *   path/to/file.c
 *   ```c
 *   <<<<<<< SEARCH
 *   old lines
 *   =======
 *   new lines
 *   >>>>>>> REPLACE
 *   ```
 * Each block becomes an edit_file call (an empty SEARCH becomes write_file). The path is the closest
 * line above the block that looks like a file path. Returns the calls and the text without the blocks.
 */
export function extractSearchReplace(text: string): { calls: { name: string; args: Record<string, unknown> }[]; rest: string } {
  const calls: { name: string; args: Record<string, unknown> }[] = [];
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const keep: string[] = [];
  const isPath = (l: string) => {
    const s = l.trim().replace(/^[#*`>\s]+|[*`:\s]+$/g, "");
    return s.length > 0 && s.length < 200 && !/\s/.test(s) && /[./\\]/.test(s) && !/^<{3,}|^={3,}|^>{3,}/.test(s) && !s.startsWith("```") ? s : "";
  };
  let lastPath = "";
  for (let i = 0; i < lines.length; i++) {
    if (!/^\s*<{5,9} ?SEARCH\s*$/.test(lines[i])) {
      const p = isPath(lines[i]);
      if (p) lastPath = p;
      keep.push(lines[i]);
      continue;
    }
    let j = i + 1;
    const search: string[] = [];
    while (j < lines.length && !/^\s*={5,9}\s*$/.test(lines[j])) search.push(lines[j++]);
    const replace: string[] = [];
    j++;
    while (j < lines.length && !/^\s*>{5,9} ?REPLACE\s*$/.test(lines[j])) replace.push(lines[j++]);
    if (j >= lines.length) {
      keep.push(lines[i]);
      continue; // unfinished block: leave the text alone
    }
    // Drop the opening fence and path line(s) we already passed from the kept text.
    while (keep.length && (/^\s*```/.test(keep[keep.length - 1]) || (isPath(keep[keep.length - 1]) && isPath(keep[keep.length - 1]) === lastPath))) keep.pop();
    if (lastPath) {
      const oldText = search.join("\n");
      calls.push(oldText.trim() ? { name: "edit_file", args: { path: lastPath, old_text: oldText, new_text: replace.join("\n") } } : { name: "write_file", args: { path: lastPath, content: replace.join("\n") + "\n" } });
    }
    i = j;
    if (i + 1 < lines.length && /^\s*```\s*$/.test(lines[i + 1])) i++;
  }
  return { calls, rest: keep.join("\n").trim() };
}

/** History for a model that uses text tools: tool calls become JSON text, tool results become user messages. */
export function toTextToolHistory(messages: AgentMessage[]): AgentMessage[] {
  return messages.map((m) => {
    if (m.role === "assistant" && m.toolCalls?.length) {
      const calls = m.toolCalls.map((c) => "```json\n" + JSON.stringify({ name: c.name, parameters: c.args }) + "\n```").join("\n");
      return { role: "assistant", content: [m.content, calls].filter((x) => x.trim()).join("\n") };
    }
    if (m.role === "tool") return { role: "user", content: `Result of ${m.name}${m.isError ? " (error)" : ""}:\n${m.content}` };
    return m;
  });
}

/**
 * Small models often shorten or mangle paths ("project/README.md" for "rust_project/project/README.md",
 * or an absolute path from another machine). Picks the workspace file whose path ends with the most
 * segments of the wanted path. Returns undefined when none or several match equally well.
 */
export function bestPathMatch(wanted: string, candidates: string[]): { match?: string; options: string[] } {
  const segs = wanted.replace(/\\/g, "/").split("/").filter((s) => s && s !== ".");
  if (!segs.length) return { options: [] };
  const score = (c: string) => {
    const cs = c.replace(/\\/g, "/").split("/");
    let n = 0;
    while (n < segs.length && n < cs.length && cs[cs.length - 1 - n] === segs[segs.length - 1 - n]) n++;
    return n;
  };
  const scored = candidates.map((c) => ({ c, s: score(c) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s || a.c.length - b.c.length);
  if (!scored.length) return { options: [] };
  const top = scored.filter((x) => x.s === scored[0].s);
  return { match: top.length === 1 ? top[0].c : undefined, options: scored.slice(0, 5).map((x) => x.c) };
}

/** The agent's system prompt (shared by the extension and the eval harness). */
export function agentSystemPrompt(root: string, platform: string, lang: string, plan: boolean, local: boolean, maxSteps: number): string {
  const planRules = plan
    ? [
        "Plan mode: look at the project (list_dir, read_file, search_text, repo_map) but change nothing.",
        "Reply with a numbered implementation plan: files to create or change, what changes in each, commands to run, and how to verify. The user approves the plan before anything is done.",
      ]
    : ["For work with several steps, keep a short task list with todo_write."];
  const common = [
    "You are the coding agent of AI Router, working inside VS Code on the user's project.",
    `Project root: ${root}. OS: ${platform}. Shell commands run in the project root.`,
    "Use the tools to look at and change the project yourself; do not print code for the user to copy or ask the user to run commands you can run.",
    "Keep commands non-interactive. Delete files or push to git only when the user asked.",
    "Done means: the change builds and the relevant tests pass (use the build/test commands from AGENTS.md when it has them). Run that check once when the changes are complete, not after every edit; if it fails, fix and run it again.",
    "Finish with a short summary of what you changed and how to check it.",
  ];
  const localRules = [
    `Your context window is small and each step is slow on this machine; you have at most ${maxSteps} tool steps.`,
    "How to work:",
    "1. Find the place: repo_map, semantic_search (behaviour, documents) or search_text (exact names). Do not read the whole project.",
    "2. Read only the lines you need (read_file with start_line/end_line, or file_outline).",
    "3. Change one file at a time: edit_file for small changes (old_text copied exactly from the file, without line numbers), write_file for new files or to rewrite a small file.",
    "4. When all changes are made, run the build or tests once.",
    "5. Reply with the summary.",
    "Old tool outputs are removed after a few steps: keep important facts in todo_write notes. Keep command output short (| head -50, -q).",
    "When an earlier turn lists agent steps or unfinished tasks, continue from there: do not redo finished steps or re-read files you already read unless you need exact lines to edit.",
  ];
  return [
    ...planRules,
    ...common,
    ...(local ? localRules : [`You have at most ${maxSteps} tool steps.`]),
    lang === "vi" ? "Write your replies in Vietnamese." : "Write your replies in English.",
  ].join("\n");
}

/**
 * What to tell a local model that ended a step without a tool call, or undefined to accept the end.
 * - "empty": no answer at all, or the whole output went to thinking (cut with no text);
 * - "cut": a real answer cut by the output limit: ask it to go on where it stopped;
 * - "printed": code printed in the answer instead of written to a file while nothing was changed yet.
 */
export function nudgeFor(
  r: { text: string; stop: string },
  s: { changed: number; nudges: number; stepsLeft: number; canWrite: boolean },
): { kind: "empty" | "cut" | "printed"; message: string } | undefined {
  if (s.nudges >= 2 || s.stepsLeft <= 0) return undefined;
  const text = r.text.trim();
  const act = s.canWrite
    ? "Do the next step now with one tool call (for example write_file to create a file or edit_file to change one)."
    : "Do the next step now with one tool call (read_file, search_text, repo_map), or give your answer.";
  if (!text) {
    return {
      kind: "empty",
      message: s.changed > 0 ? "Your reply was empty. If the task is done, reply with a short summary; otherwise " + act[0].toLowerCase() + act.slice(1) : `You stopped without doing the task. ${act} Keep it short; do not explain first.`,
    };
  }
  if (r.stop === "max_tokens") return { kind: "cut", message: "Your reply was cut off by the output limit. Continue exactly where it stopped, without repeating; if code is long, save it with a tool instead of printing it." };
  const code = /```[^\n]*\n([\s\S]*?)```/g;
  let longest = 0;
  for (let m = code.exec(text); m; m = code.exec(text)) longest = Math.max(longest, m[1].split("\n").length);
  if (s.canWrite && s.changed === 0 && longest >= 8) {
    return { kind: "printed", message: "Do not print the code for the user. Save it in the project yourself: write_file for a new file, edit_file to change an existing one. Then run the check." };
  }
  return undefined;
}

/**
 * The assistant turn kept in the chat history after an agent run: its answer plus what it did, so a
 * follow-up such as "continue" knows which files were read or changed even when the run ended without
 * a summary (step limit, empty reply, error).
 */
export function agentHistoryTurn(answer: string, workLog: string[], todos: Todo[] = [], maxLines = 30): string {
  const a = answer.trim();
  const open = todos.filter((x) => x.status !== "done");
  if (!workLog.length && !open.length) return a;
  const parts = [a || "(The run ended before a summary.)"];
  if (workLog.length) {
    const lines = workLog.length > maxLines ? [`... ${workLog.length - maxLines} earlier steps`, ...workLog.slice(-maxLines)] : workLog;
    parts.push(`[Agent steps in this turn:\n${lines.join("\n")}]`);
  }
  if (open.length) parts.push(`[Unfinished tasks:\n${open.map((x) => `- ${x.content}${x.status === "in_progress" ? " (in progress)" : ""}`).join("\n")}]`);
  return parts.join("\n\n");
}

/**
 * Refuses a write_file that would damage an existing file: placeholders such as "... existing code ..."
 * instead of the real code, thinking text, or a file cut to a small part of its size. Returns the reason.
 */
export function checkOverwrite(oldText: string | undefined, newText: string): string | undefined {
  if (/<think>|<\/think>/.test(newText)) return "The content contains <think> text. Write only the file content.";
  if (oldText === undefined || oldText.trim().length < 200) return undefined;
  const placeholder = /^\s*(\/\/|#|\/\*|<!--|--)?\s*\.{3}\s*(rest of|existing|remaining|other|unchanged|previous)[^\n]*$|^\s*(\/\/|#)\s*(rest of (the )?(file|code)|existing code|keep (the )?rest)[^\n]*$/im;
  if (placeholder.test(newText) && !placeholder.test(oldText)) {
    return "The content has a placeholder (\"... existing code ...\") instead of the real code; it would delete that code. Use edit_file to change only the part you need, or write the complete file.";
  }
  const oldLines = oldText.trimEnd().split("\n").length;
  const newLines = newText.trimEnd().split("\n").length;
  if (oldLines >= 40 && newLines < oldLines * 0.4) {
    return `This would shrink ${oldLines} lines to ${newLines}. If you meant to change only a part, use edit_file. If removing the rest is intended, delete it with edit_file in steps.`;
  }
  return undefined;
}

/** "tiếp tục", "tiếp đi", "continue", "go on"... : the user wants the last agent run to go on. */
export function isContinue(text: string): boolean {
  const s = text.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
  return s.length < 60 && /^(tiep tuc|tiep di|tiep|lam tiep|chay tiep|continue|go on|keep going|resume|carry on)\b/.test(s);
}
