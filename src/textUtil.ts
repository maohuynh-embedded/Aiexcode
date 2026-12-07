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
