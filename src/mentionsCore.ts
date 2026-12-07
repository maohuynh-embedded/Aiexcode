// @file / @folder mentions in the chat. Pure helpers (no vscode import).

/** `@path` tokens in a message (path without spaces; a trailing / means a folder). */
export function extractMentions(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/(?:^|\s)@([^\s@]+)/g)) {
    const p = m[1].replace(/[),.;:!?]+$/, "");
    if (p && !out.includes(p)) out.push(p);
  }
  return out;
}

/** Best matches for what was typed after @: name start first, then name contains, then path contains. */
export function rankPaths(paths: string[], query: string, limit = 12): string[] {
  const q = query.toLowerCase();
  if (!q) return paths.filter((p) => !p.includes("/") || p.split("/").length <= 2).slice(0, limit);
  const scored: { p: string; s: number }[] = [];
  for (const p of paths) {
    const lower = p.toLowerCase();
    const name = lower.replace(/\/$/, "").split("/").pop() ?? lower;
    let s = -1;
    if (name === q) s = 0;
    else if (name.startsWith(q)) s = 1;
    else if (name.includes(q)) s = 2;
    else if (lower.includes(q)) s = 3;
    else {
      // letters in order: "chv" matches "chatView.ts"
      let i = 0;
      for (const ch of lower) if (ch === q[i]) i++;
      if (i === q.length) s = 4;
    }
    if (s >= 0) scored.push({ p, s });
  }
  return scored.sort((a, b) => a.s - b.s || a.p.length - b.p.length || a.p.localeCompare(b.p)).slice(0, limit).map((x) => x.p);
}

/** Folder paths ("src/", "src/providers/") of a file list. */
export function foldersOf(files: string[]): string[] {
  const set = new Set<string>();
  for (const f of files) {
    const parts = f.split("/");
    for (let i = 1; i < parts.length; i++) set.add(parts.slice(0, i).join("/") + "/");
  }
  return [...set].sort();
}
