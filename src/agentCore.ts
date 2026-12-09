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
export function replaceOnce(text: string, oldText: string, newText: string): { text?: string; error?: string } {
  if (!oldText) return { error: "old_text is empty" };
  const first = text.indexOf(oldText);
  if (first < 0) {
    // Models often get line endings or trailing spaces wrong: try again ignoring \r.
    const t2 = text.replace(/\r\n/g, "\n");
    const o2 = oldText.replace(/\r\n/g, "\n");
    const i2 = t2.indexOf(o2);
    if (i2 >= 0 && t2.indexOf(o2, i2 + 1) < 0) return { text: t2.slice(0, i2) + newText + t2.slice(i2 + o2.length) };
    return { error: "old_text was not found in the file. Read the file again and copy the exact text." };
  }
  if (text.indexOf(oldText, first + 1) >= 0) return { error: "old_text appears more than once. Include more surrounding lines." };
  return { text: text.slice(0, first) + newText + text.slice(first + oldText.length) };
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
    "TOOLS. To use a tool, reply with ONLY this JSON in a ```json block, then stop and wait for the result:",
    '```json\n{"name": "<tool name>", "parameters": {<arguments>}}\n```',
    "One tool call per reply. When the task is done, reply with plain text (no JSON).",
    "Available tools:",
    list,
  ].join("\n");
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
