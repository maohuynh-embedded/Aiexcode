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
