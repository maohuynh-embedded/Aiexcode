// Pure helpers for shell output (no vscode import).

/** Keeps the end of a growing output, cut at a line start when possible. */
export function tailBuffer(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(text.length - max);
  const nl = cut.indexOf("\n");
  return nl >= 0 && nl < 2000 ? cut.slice(nl + 1) : cut;
}
