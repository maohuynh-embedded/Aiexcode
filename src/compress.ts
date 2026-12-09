import { LocalCandidate } from "./router";
import { estimateTokens } from "./providers/types";

// English works well for every local model; the extracted text is copied verbatim anyway.
const SYSTEM =
  "You are a context filter. From CONTEXT, copy VERBATIM only the code or text needed to answer QUESTION. " +
  "Keep file names, function signatures, types and relevant imports. Drop everything unrelated. " +
  "Do not explain and do not answer the question. If everything is relevant, copy it all.";

export interface CompressResult {
  context: string;
  beforeTokens: number;
  afterTokens: number;
}

function chunks(text: string, maxChars: number): string[] {
  if (text.length <= maxChars) return [text];
  const out: string[] = [];
  let cur = "";
  for (const line of text.split("\n")) {
    if (cur.length + line.length + 1 > maxChars && cur) {
      out.push(cur);
      cur = "";
    }
    cur += line + "\n";
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * Uses a local model to cut the context down to what the question needs, before it is sent to Claude.
 * Large contexts are processed in pieces that fit the local model. The original is kept when the gain is small.
 */
export async function compressContext(
  local: LocalCandidate,
  question: string,
  context: string,
  signal?: AbortSignal,
  opts: { contextTokens?: number; onPart?: (i: number, n: number) => void; force?: boolean } = {},
): Promise<CompressResult> {
  const beforeTokens = estimateTokens(context);
  const ctx = opts.contextTokens ?? local.profile.contextLength ?? 8192;
  const pieceChars = Math.max(2000, Math.floor(ctx * 0.45 * 3.5));
  const parts: string[] = [];
  const pieces = chunks(context, pieceChars);
  for (const [i, piece] of pieces.entries()) {
    opts.onPart?.(i + 1, pieces.length);
    const res = await local.provider.chat(
      local.profile.modelId,
      [
        { role: "system", content: SYSTEM },
        { role: "user", content: `QUESTION:\n${question}\n\nCONTEXT:\n${piece}` },
      ],
      { signal, maxTokens: Math.floor(ctx * 0.4), contextTokens: ctx },
    );
    parts.push(res.text.trim());
  }
  const compressed = parts.filter(Boolean).join("\n\n");
  const afterTokens = estimateTokens(compressed);
  if (!compressed || (!opts.force && afterTokens > beforeTokens * 0.8)) {
    return { context, beforeTokens, afterTokens: beforeTokens };
  }
  return { context: compressed, beforeTokens, afterTokens };
}
