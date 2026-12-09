import { LocalCandidate } from "./router";

/** Best local model for inline suggestions: FIM support first, then coder models, then the fastest/smallest. */
export function pickInlineModel(cands: LocalCandidate[], pinned?: string): LocalCandidate | undefined {
  const usable = cands.filter((c) => !c.profile.isEmbedding);
  if (pinned) {
    const p = usable.find((c) => c.profile.key === pinned || c.profile.modelId === pinned);
    if (p) return p;
  }
  const canFim = (c: LocalCandidate) => c.profile.fim && typeof c.provider.complete === "function";
  const score = (c: LocalCandidate) =>
    (canFim(c) ? 100 : 0) +
    (c.profile.isCoder ? 20 : 0) +
    (c.profile.tokensPerSecond ? Math.min(c.profile.tokensPerSecond, 100) / 5 : 0) -
    Math.min(c.profile.paramsB ?? 7, 40);
  return [...usable].sort((a, b) => score(b) - score(a))[0];
}

/** Tidies a raw completion: no code fences, no text that repeats what already follows the cursor. */
export function cleanCompletion(raw: string, suffix: string, maxLines: number): string {
  let s = raw.replace(/<think>[\s\S]*?(<\/think>|$)/g, "").replace(/^```[\w-]*\n?/, "").replace(/\n?```\s*$/, "");
  s = s.replace(/<\|?(fim|file_sep|endoftext|EOT|eot_id)[^>]*>/gi, "");
  const lines = s.split("\n");
  if (lines.length > maxLines) s = lines.slice(0, maxLines).join("\n");
  const nextLine = suffix.split("\n").find((l) => l.trim())?.trim();
  if (nextLine) {
    const i = s.indexOf(nextLine);
    if (i > 0) s = s.slice(0, i);
  }
  return s.replace(/\s+$/, "");
}

/**
 * Text around the cursor for fill-in-the-middle. Small files go in whole, so the model sees every
 * function and existing test; for large files the top (imports) and the code near the cursor are kept.
 */
export function buildFimContext(before: string, after: string, maxPrefix = 8000, maxSuffix = 2500): { prefix: string; suffix: string } {
  let prefix = before;
  if (before.length > maxPrefix) {
    const headEnd = before.lastIndexOf("\n", 1500);
    const head = before.slice(0, headEnd > 0 ? headEnd + 1 : 1500);
    const tailStart = before.indexOf("\n", before.length - (maxPrefix - head.length));
    prefix = head + before.slice(tailStart > 0 ? tailStart + 1 : before.length - (maxPrefix - head.length));
  }
  let suffix = after;
  if (after.length > maxSuffix) {
    const cut = after.lastIndexOf("\n", maxSuffix);
    suffix = after.slice(0, cut > 0 ? cut : maxSuffix);
  }
  return { prefix, suffix };
}

/** True when the cursor opens a block (test case, function body...), where a longer suggestion is useful. */
export function opensBlock(linePrefix: string, previousLine = ""): boolean {
  const l = linePrefix.trimEnd();
  if (/\b(test|it|describe|def test_\w*|func Test\w*)\s*\(?\s*["'`]?[^"'`]*$/.test(l)) return true;
  if (/[{(\[:]$|=>$/.test(l)) return true;
  return l.trim() === "" && /[{:]\s*$/.test(previousLine);
}

// ── Project-aware context (the approach of Continue / Copilot: snippets from other files as comments) ──

/** Line comment of a language, for the context header in front of the prefix. */
export function lineComment(languageId: string): { start: string; end: string } {
  const hash = ["python", "shellscript", "ruby", "perl", "r", "yaml", "toml", "dockerfile", "makefile", "cmake", "powershell", "julia", "elixir", "nim", "coffeescript"];
  const dash = ["sql", "lua", "haskell", "ada", "vhdl"];
  if (hash.includes(languageId)) return { start: "# ", end: "" };
  if (dash.includes(languageId)) return { start: "-- ", end: "" };
  if (["bat"].includes(languageId)) return { start: "REM ", end: "" };
  if (["html", "xml", "markdown", "vue-html", "svg"].includes(languageId)) return { start: "<!-- ", end: " -->" };
  if (["asm", "lisp", "clojure", "scheme", "ini", "arm", "nasm"].includes(languageId)) return { start: "; ", end: "" };
  if (["matlab", "latex", "tex", "erlang"].includes(languageId)) return { start: "% ", end: "" };
  if (["vb"].includes(languageId)) return { start: "' ", end: "" };
  return { start: "// ", end: "" };
}

export interface Snippet {
  path: string;
  text: string;
  /** Why it is here: definition, import, similar. */
  kind: "definition" | "import" | "similar";
}

/**
 * Header put in front of the prefix: the file path, then snippets from other files, each line
 * commented out so the model reads them as context and keeps writing the current file.
 */
export function contextHeader(languageId: string, path: string, snippets: Snippet[], budget: number): string {
  const c = lineComment(languageId);
  const com = (l: string) => `${c.start}${l}${c.end}`;
  const out: string[] = [];
  let used = 0;
  const seen = new Set<string>();
  for (const s of snippets) {
    const body = s.text.replace(/\s+$/, "");
    const key = s.path + "\n" + body;
    if (!body || seen.has(key)) continue;
    seen.add(key);
    const block = [com(`Path: ${s.path}`), ...body.split("\n").map(com)].join("\n");
    if (used + block.length > budget) continue;
    out.push(block);
    used += block.length + 1;
  }
  out.push(com(`Path: ${path}`));
  return out.join("\n") + "\n";
}

const KEYWORDS = new Set(
  ("if else for while do switch case break continue return function func def class struct enum union typedef const let var static " +
    "public private protected void int char long short unsigned signed float double bool true false null nullptr none self this new delete " +
    "import from export include define async await try catch except finally raise throw in of is not and or with as pass lambda yield " +
    "uint8_t uint16_t uint32_t uint64_t int8_t int16_t int32_t int64_t size_t string number boolean any type interface fn mut pub impl use mod match")
    .split(" "),
);

/** Identifiers near the cursor worth looking up (callees, types), with their column on that line. */
export function identifiersToLookUp(lines: { text: string; line: number }[], max = 8): { name: string; line: number; col: number }[] {
  const out: { name: string; line: number; col: number }[] = [];
  const seen = new Set<string>();
  for (const { text, line } of lines) {
    const code = text.replace(/\/\/.*$|#(?!include).*$/, "").replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, (m) => " ".repeat(m.length));
    for (const m of code.matchAll(/[A-Za-z_][A-Za-z0-9_]*/g)) {
      const name = m[0];
      if (name.length < 3 || KEYWORDS.has(name) || seen.has(name)) continue;
      seen.add(name);
      out.push({ name, line, col: m.index ?? 0 });
    }
  }
  // The most recent (closest to the cursor) first.
  return out.reverse().slice(0, max);
}

/** Lines of the definition to show: leading comments, the signature, and a short body for types. */
export function definitionSnippet(lines: string[], startLine: number, maxLines = 12): string {
  let s = startLine;
  while (s > 0 && s > startLine - 6 && /^\s*(\/\/|\/?\*|#\s|"""|'''|@)/.test(lines[s - 1])) s--;
  const out: string[] = [];
  let depth = 0;
  const isType = /\b(struct|enum|union|interface|type|class|typedef)\b/.test(lines[startLine] ?? "");
  for (let i = s; i < lines.length && out.length < maxLines; i++) {
    const l = lines[i];
    out.push(l);
    if (i < startLine) continue;
    if (!isType) {
      // Functions: stop at the end of the signature.
      if (/[{;:]\s*$|=>\s*\{?\s*$/.test(l) || /\)\s*(->\s*[^{]+)?\s*$/.test(l)) break;
    } else {
      for (const ch of l) depth += ch === "{" ? 1 : ch === "}" ? -1 : 0;
      if (depth <= 0 && /[};]\s*$/.test(l) && i > startLine) break;
    }
  }
  return out.join("\n");
}

/** Import or include targets of a file (module paths as written). */
export function importTargets(languageId: string, text: string, max = 8): string[] {
  const out: string[] = [];
  const head = text.split("\n").slice(0, 200);
  for (const l of head) {
    let m: RegExpMatchArray | null;
    if ((m = l.match(/^\s*#\s*include\s*"([^"]+)"/))) out.push(m[1]);
    else if ((m = l.match(/^\s*import\s[^'"]*from\s+['"](\.[^'"]+)['"]/) ?? l.match(/^\s*(?:const|let|var)\s.+require\(\s*['"](\.[^'"]+)['"]\s*\)/))) out.push(m[1]);
    else if (languageId === "python" && (m = l.match(/^\s*from\s+(\.+[\w.]*|\w[\w.]*)\s+import\b/))) out.push(m[1]);
    else if ((m = l.match(/^\s*use\s+(crate::[\w:]+)/))) out.push(m[1]);
    if (out.length >= max) break;
  }
  return out;
}

function tokenSet(s: string): Set<string> {
  return new Set(s.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? []);
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let n = 0;
  for (const x of a) if (b.has(x)) n++;
  return n / (a.size + b.size - n);
}

/** Windows of other files most similar to the code just before the cursor (Continue's "similar code"). */
export function similarSnippets(current: string, files: { path: string; text: string }[], max = 2, window = 20, min = 0.25): Snippet[] {
  const q = tokenSet(current);
  const cands: { s: number; path: string; text: string }[] = [];
  for (const f of files) {
    const lines = f.text.split("\n");
    for (let i = 0; i < lines.length; i += Math.floor(window / 2)) {
      const text = lines.slice(i, i + window).join("\n");
      const s = jaccard(q, tokenSet(text));
      if (s >= min) cands.push({ s, path: f.path, text });
    }
  }
  cands.sort((a, b) => b.s - a.s);
  const out: Snippet[] = [];
  const used = new Set<string>();
  for (const c of cands) {
    if (used.has(c.path)) continue;
    used.add(c.path);
    out.push({ path: c.path, text: c.text, kind: "similar" });
    if (out.length >= max) break;
  }
  return out;
}

/**
 * Cuts a completion where the block at the cursor ends, per language:
 * brace languages stop at a closing brace that would close more than was opened;
 * indentation languages stop when a line dedents below the cursor's indentation.
 */
export function trimToBlock(text: string, languageId: string, linePrefix: string): string {
  const lines = text.split("\n");
  if (["python", "yaml", "nim", "coffeescript"].includes(languageId)) {
    const indent = (linePrefix.match(/^\s*/)?.[0].length ?? 0) + (/:\s*$/.test(linePrefix) ? 1 : 0);
    const out = [lines[0]];
    for (let i = 1; i < lines.length; i++) {
      const l = lines[i];
      if (l.trim() && (l.match(/^\s*/)?.[0].length ?? 0) < indent && indent > 0) break;
      out.push(l);
    }
    return out.join("\n");
  }
  let depth = 0;
  let inStr: string | undefined;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (ch === "\\") i++;
      else if (ch === inStr) inStr = undefined;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") inStr = ch;
    else if (ch === "{" || ch === "(" || ch === "[") depth++;
    else if (ch === "}" || ch === ")" || ch === "]") {
      depth--;
      // Closing something opened before the cursor: keep it only on the first line (e.g. finishing a call).
      if (depth < 0) {
        const nl = text.lastIndexOf("\n", i);
        if (nl >= 0) return text.slice(0, nl);
        depth = 0;
      }
    }
  }
  return text;
}

/** True when the previous line is a comment describing what to write next ("// read the CAN frame and ..."). */
export function afterDescribingComment(linePrefix: string, previousLine: string): boolean {
  return linePrefix.trim() === "" && /^\s*(\/\/|#(?!\s*include|\s*define|\s*if|\s*endif)|\/?\*|--|"""|''')\s*\S.{8,}/.test(previousLine);
}

/**
 * Remembers the last suggestions, so typing the characters of a suggestion keeps showing the rest
 * without asking the model again (fewer GPU calls).
 */
export class CompletionCache {
  private items: { key: string; prefix: string; text: string }[] = [];
  constructor(private readonly size = 50) {}

  get(key: string, prefix: string): string | undefined {
    for (const it of this.items) {
      if (it.key !== key || !prefix.startsWith(it.prefix)) continue;
      const typed = prefix.slice(it.prefix.length);
      if (typed.length > 200 || !it.text.startsWith(typed)) continue;
      const rest = it.text.slice(typed.length);
      if (rest.trim()) return rest;
    }
    return undefined;
  }

  set(key: string, prefix: string, text: string) {
    this.items = [{ key, prefix, text }, ...this.items.filter((x) => !(x.key === key && x.prefix === prefix))].slice(0, this.size);
  }
}
