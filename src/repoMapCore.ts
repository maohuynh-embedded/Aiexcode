// Compact views of code for small context windows: file outlines and a repository map
// (the idea of Aider's repo map, with regexes instead of tree-sitter). Pure, no vscode import.

const PATTERNS: { langs: RegExp; re: RegExp }[] = [
  // TypeScript / JavaScript
  {
    langs: /\.(m|c)?[jt]sx?$/,
    re: /^\s*(export\s+(default\s+)?)?((async\s+)?function\*?\s+\w+\s*(<[^>]*>)?\s*\([^)]*\)?|(abstract\s+)?class\s+\w+|interface\s+\w+|type\s+\w+\s*(<[^>]*>)?\s*=|enum\s+\w+|const\s+\w+\s*(:\s*[^=]+)?=\s*(async\s*)?(\([^)]*\)|\w+)\s*=>|(public|private|protected|static|async|readonly|get|set|\s)*\w+\s*(<[^>]*>)?\s*\([^)]*\)\s*(:\s*[^{;]+)?\s*\{)/,
  },
  // Python
  { langs: /\.py$/, re: /^\s*(async\s+def|def|class)\s+\w+/ },
  // C / C++ / headers: function definitions or prototypes, structs, enums, macros with arguments
  {
    langs: /\.(c|h|cc|cpp|cxx|hpp|hh|ino)$/,
    re: /^(?!\s*(if|for|while|switch|return|else)\b)\s*((static|inline|extern|const|unsigned|signed|struct|enum|volatile|virtual)\s+)*[A-Za-z_][\w:<>,*&\s]*?\b[A-Za-z_]\w*\s*\([^;{]*\)\s*(const)?\s*(\{|;)?\s*$|^\s*(typedef\s+)?(struct|enum|union|class|namespace)\s+\w+|^\s*#define\s+\w+\(/,
  },
  { langs: /\.go$/, re: /^\s*(func|type)\s+/ },
  { langs: /\.rs$/, re: /^\s*(pub(\([^)]*\))?\s+)?(async\s+)?(fn|struct|enum|trait|impl|mod)\b/ },
  { langs: /\.(java|kt|cs)$/, re: /^\s*(public|private|protected|internal|static|abstract|final|override|suspend|fun|class|interface|enum|record|\s)+[\w<>\[\],\s]*\b\w+\s*(\(|\{|:)/ },
];

/** Signature lines of a source file, with line numbers ("  12: export function foo(a: string)"). */
export function outline(path: string, text: string, maxLines = 80): string[] {
  const p = PATTERNS.find((x) => x.langs.test(path.toLowerCase()));
  if (!p) return [];
  const out: string[] = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length && out.length < maxLines; i++) {
    const l = lines[i];
    if (l.length > 300 || /^\s*(\/\/|\*|\/\*|#(?!define))/.test(l)) continue;
    if (p.re.test(l)) out.push(`${String(i + 1).padStart(5)}: ${l.trim().replace(/\s*\{\s*$/, "").slice(0, 160)}`);
  }
  return out;
}

/**
 * Repository map within a character budget: each file with its main signatures.
 * Files whose path or symbols match the query words come first; then smaller paths (closer to the root).
 */
export function repoMap(files: { path: string; text: string; sig?: string[] }[], query = "", budgetChars = 6000): string {
  const words = query.toLowerCase().split(/[^a-z0-9_]+/).filter((w) => w.length > 2);
  const entries = files.map((f) => {
    const sig = f.sig ?? outline(f.path, f.text, 25);
    const hay = (f.path + "\n" + sig.join("\n")).toLowerCase();
    const score = words.reduce((n, w) => n + (hay.includes(w) ? 1 : 0), 0);
    return { path: f.path, sig, lines: f.text.split("\n").length, score };
  });
  entries.sort((a, b) => b.score - a.score || a.path.split("/").length - b.path.split("/").length || a.path.localeCompare(b.path));
  const parts: string[] = [];
  let used = 0;
  let skipped = 0;
  for (const e of entries) {
    const head = `${e.path} (${e.lines} lines)`;
    const body = e.sig.map((s) => "  " + s.trim()).join("\n");
    const full = body ? `${head}\n${body}` : head;
    if (used + full.length <= budgetChars) {
      parts.push(full);
      used += full.length + 1;
    } else if (used + head.length <= budgetChars) {
      parts.push(head);
      used += head.length + 1;
    } else skipped++;
  }
  if (skipped) parts.push(`[${skipped} more files not shown: use list_dir or search_text]`);
  return parts.join("\n");
}

/** Symbol kinds worth showing in an outline (VS Code SymbolKind numbers, File = 0). */
const KIND_NAMES: Record<number, string> = {
  1: "module", 2: "namespace", 4: "class", 5: "method", 7: "field", 8: "constructor", 9: "enum", 10: "interface",
  11: "function", 12: "variable", 13: "constant", 22: "struct", 23: "event",
};
export interface SymbolLike {
  name: string;
  detail?: string;
  kind: number;
  line: number;
  children?: SymbolLike[];
}

/** Outline lines from language-server symbols (more exact than regexes: macros, generics, nested types). */
export function symbolOutline(symbols: SymbolLike[], lines: string[], maxLines = 80): string[] {
  const out: string[] = [];
  const walk = (list: SymbolLike[], depth: number) => {
    for (const s of [...list].sort((a, b) => a.line - b.line)) {
      if (out.length >= maxLines) return;
      if (!(s.kind in KIND_NAMES) || (s.kind === 12 && depth > 0) || (s.kind === 7 && depth > 1)) continue;
      const src = (lines[s.line] ?? "").trim().replace(/\s*\{\s*$/, "");
      const text = src.includes(s.name) && src.length <= 160 ? src : `${KIND_NAMES[s.kind]} ${s.name}${s.detail ? " " + s.detail : ""}`;
      out.push(`${String(s.line + 1).padStart(5)}: ${"  ".repeat(depth)}${text.slice(0, 160)}`);
      if (s.children?.length && depth < 1 && [1, 2, 4, 9, 10, 22].includes(s.kind)) walk(s.children, depth + 1);
    }
  };
  walk(symbols, 0);
  return out;
}
