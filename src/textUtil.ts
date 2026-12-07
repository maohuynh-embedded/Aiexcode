/** Keeps the original indentation when the answer comes back flush-left. */
export function reindent(code: string, original: string): string {
  const firstLine = original.split("\n").find((l) => l.trim());
  const indent = firstLine?.match(/^\s*/)?.[0] ?? "";
  if (!indent) return code;
  const lines = code.replace(/\n$/, "").split("\n");
  const codeIndent = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^\s*/)![0].length));
  if (codeIndent >= indent.length) return code;
  return lines.map((l) => (l.trim() ? indent + l.slice(codeIndent) : l)).join("\n");
}

/** Last fenced code block of an answer. */
export function lastCodeBlock(text: string): string | undefined {
  const blocks = [...text.matchAll(/```[^\n]*\n([\s\S]*?)```/g)];
  return blocks.length ? blocks[blocks.length - 1][1].replace(/\n$/, "") : undefined;
}

const SHELL_LANGS = new Set(["bash", "sh", "shell", "zsh", "console", "terminal", "cmd", "powershell", "ps1", "bat", "fish"]);
const PLAIN_LANGS = new Set(["", "text", "txt", "plaintext", "tree", "output", "log"]);
const PATH_RE = /(?:^|[\s`'"(*:])((?:~|\.{1,2})?\/?(?:[\w@.+-]+\/)*[\w@+-][\w@.+-]*\.[A-Za-z][A-Za-z0-9]{0,5})(?=$|[\s`'"),:*])/g;

/** What a fenced code block in an answer is, so the chat offers the right button. */
export interface BlockInfo {
  lang: string;
  kind: "shell" | "plain" | "code";
  /** File the block is meant for, when the answer names one (heading before it, or a first-line comment). */
  path?: string;
}

function lastPath(text: string): string | undefined {
  const all = [...text.matchAll(PATH_RE)].map((m) => m[1]).filter((p) => !/^\d+(\.\d+)+$/.test(p) && !/^(e\.g|i\.e)\./i.test(p));
  const withDir = all.filter((p) => p.includes("/"));
  return (withDir.length ? withDir : all).pop();
}

/** Classifies every fenced block of a markdown answer, in order. */
export function classifyBlocks(markdown: string): BlockInfo[] {
  const out: BlockInfo[] = [];
  const lines = markdown.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const open = /^\s*```\s*([\w+#.-]*)/.exec(lines[i]);
    if (!open) continue;
    const lang = open[1].toLowerCase();
    let j = i + 1;
    while (j < lines.length && !/^\s*```\s*$/.test(lines[j])) j++;
    const body = lines.slice(i + 1, j);
    let kind: BlockInfo["kind"] = SHELL_LANGS.has(lang) ? "shell" : "code";
    if (PLAIN_LANGS.has(lang) || body.some((l) => /[├└]──/.test(l))) kind = kind === "shell" ? "shell" : "plain";
    let path: string | undefined;
    if (kind === "code") {
      // `// file: src/a.ts`, `# src/a.py`, `<!-- a.html -->` on the first line
      const first = /^\s*(?:\/\/|#|--|<!--|\/\*)\s*(?:file(?:name)?\s*:\s*)?(\S+\.\w{1,6})\s*(?:-->|\*\/)?\s*$/i.exec(body[0] ?? "");
      if (first) path = first[1];
      else {
        const before: string[] = [];
        for (let k = i - 1; k >= 0 && before.length < 2; k--) {
          if (/^\s*```/.test(lines[k])) break;
          if (lines[k].trim()) before.unshift(lines[k]);
        }
        path = lastPath(before.join("\n"));
      }
    }
    out.push({ lang, kind, path });
    i = j;
  }
  return out;
}

const LANG_ALIASES: Record<string, string> = {
  ts: "typescript", tsx: "typescriptreact", js: "javascript", jsx: "javascriptreact", mjs: "javascript", cjs: "javascript",
  py: "python", rb: "ruby", rs: "rust", sh: "shellscript", bash: "shellscript", zsh: "shellscript", shell: "shellscript",
  yml: "yaml", md: "markdown", "c++": "cpp", cs: "csharp", kt: "kotlin", golang: "go", objc: "objective-c",
};
const norm = (l: string) => LANG_ALIASES[l.toLowerCase()] ?? l.toLowerCase();

/** Whether a code block's language fits a document's languageId (ts and typescript, tsx and typescriptreact...). */
export function sameLanguage(blockLang: string, languageId: string): boolean {
  const a = norm(blockLang);
  const b = norm(languageId);
  return a === b || a.replace(/react$/, "") === b.replace(/react$/, "");
}

/** Lines added and removed between two texts (LCS on lines; approximate for very large changes). */
export function diffCounts(before: string, after: string): { added: number; removed: number } {
  const a = before ? before.split("\n") : [];
  const b = after ? after.split("\n") : [];
  let s = 0;
  while (s < a.length && s < b.length && a[s] === b[s]) s++;
  let ea = a.length;
  let eb = b.length;
  while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) {
    ea--;
    eb--;
  }
  const x = a.slice(s, ea);
  const y = b.slice(s, eb);
  if (!x.length || !y.length) return { added: y.length, removed: x.length };
  if (x.length * y.length > 4_000_000) {
    const count = new Map<string, number>();
    for (const l of x) count.set(l, (count.get(l) ?? 0) + 1);
    let common = 0;
    for (const l of y) {
      const c = count.get(l) ?? 0;
      if (c > 0) {
        common++;
        count.set(l, c - 1);
      }
    }
    return { added: y.length - common, removed: x.length - common };
  }
  let prev = new Uint32Array(y.length + 1);
  let cur = new Uint32Array(y.length + 1);
  for (let i = 1; i <= x.length; i++) {
    for (let j = 1; j <= y.length; j++) cur[j] = x[i - 1] === y[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
    [prev, cur] = [cur, prev];
  }
  const lcs = prev[y.length];
  return { added: y.length - lcs, removed: x.length - lcs };
}
