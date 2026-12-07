// RAG retrieval: chunking, BM25 keyword scores, cosine similarity and rank fusion.
// Pure, no vscode import, so it can be tested.
import { outline } from "./repoMapCore";

export interface Chunk {
  path: string;
  /** First and last line, from 1. For PDFs, the page is in `label`. */
  start: number;
  end: number;
  text: string;
  label?: string;
}

const CODE = /\.(m|c)?[jt]sx?$|\.(py|c|h|cc|cpp|cxx|hpp|hh|ino|go|rs|java|kt|cs)$/i;
const MAX_CHARS = 2400; // about 600 tokens
const CODE_WINDOW = 60;

/** Splits a file into retrieval chunks: code on function boundaries, prose on headings and paragraphs. */
export function chunkText(path: string, text: string): Chunk[] {
  const lines = text.split("\n");
  if (!text.trim()) return [];
  const starts: number[] = [];
  if (CODE.test(path)) {
    for (const o of outline(path, text, 2000)) starts.push(Number(o.split(":")[0].trim()));
  } else {
    lines.forEach((l, i) => {
      if (/^\s{0,3}#{1,6}\s|^\d+(\.\d+)*\.?\s+\S|^\[?[A-Z]{2,}[_-][\w-]*\d+\]?|^={3,}|^-{3,}$/.test(l) || (i > 0 && !lines[i - 1].trim() && l.trim())) starts.push(i + 1);
    });
  }
  // Group boundaries into pieces of at most MAX_CHARS (or CODE_WINDOW lines for code).
  const bounds = Array.from(new Set([1, ...starts])).filter((n) => n >= 1 && n <= lines.length).sort((a, b) => a - b);
  const out: Chunk[] = [];
  let from = 1;
  let size = 0;
  const flush = (to: number) => {
    if (to < from) return;
    const body = lines.slice(from - 1, to).join("\n");
    if (body.trim()) splitLong(path, lines, from, to, out);
    from = to + 1;
    size = 0;
  };
  for (let b = 1; b < bounds.length; b++) {
    const seg = lines.slice(bounds[b - 1] - 1, bounds[b] - 1).join("\n").length + 1;
    if (size > 0 && size + seg > MAX_CHARS) flush(bounds[b - 1] - 1);
    size += seg;
  }
  flush(lines.length);
  return out;
}

function splitLong(path: string, lines: string[], from: number, to: number, out: Chunk[]) {
  let s = from;
  while (s <= to) {
    let e = Math.min(to, s + CODE_WINDOW - 1);
    while (e > s && lines.slice(s - 1, e).join("\n").length > MAX_CHARS) e = s + Math.floor((e - s) / 2);
    const body = lines.slice(s - 1, e).join("\n");
    if (body.trim()) out.push({ path, start: s, end: e, text: body });
    // 5 lines of overlap when a piece had to be cut
    s = e < to ? Math.max(s + 1, e - 4) : e + 1;
  }
}

/** Splits text extracted from a PDF (pages separated by form feeds) into chunks labelled with the page. */
export function chunkPdf(path: string, text: string): Chunk[] {
  const pages = text.split("\f");
  const out: Chunk[] = [];
  pages.forEach((p, i) => {
    for (const c of chunkText(path + ".txt", p)) out.push({ ...c, path, label: `page ${i + 1}` });
  });
  return out;
}

export function tokenize(s: string): string[] {
  // Splits camelCase and snake_case too, so "readFile" matches "read file".
  const raw = s.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
  return raw.match(/[\p{L}\p{N}]+/gu)?.filter((w) => w.length > 1) ?? [];
}

/** BM25 scores of every document for a query. */
export function bm25(docs: string[][], query: string, k1 = 1.5, b = 0.75): number[] {
  const n = docs.length;
  if (!n) return [];
  const avg = docs.reduce((a, d) => a + d.length, 0) / n || 1;
  const q = Array.from(new Set(tokenize(query)));
  const df = new Map<string, number>();
  for (const d of docs) for (const w of new Set(d)) if (q.includes(w)) df.set(w, (df.get(w) ?? 0) + 1);
  return docs.map((d) => {
    const tf = new Map<string, number>();
    for (const w of d) if (df.has(w)) tf.set(w, (tf.get(w) ?? 0) + 1);
    let s = 0;
    for (const [w, f] of tf) {
      const dfw = df.get(w)!;
      const idf = Math.log(1 + (n - dfw + 0.5) / (dfw + 0.5));
      s += (idf * f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.length) / avg));
    }
    return s;
  });
}

export function normalize(v: number[]): Float32Array {
  const out = Float32Array.from(v);
  let n = 0;
  for (const x of out) n += x * x;
  n = Math.sqrt(n) || 1;
  for (let i = 0; i < out.length; i++) out[i] /= n;
  return out;
}

export function dot(a: Float32Array, b: Float32Array): number {
  let s = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) s += a[i] * b[i];
  return s;
}

/** Indexes sorted by score, best first, without zero scores. */
export function ranking(scores: number[], min = 0): number[] {
  return scores.map((s, i) => [s, i] as const).filter(([s]) => s > min).sort((x, y) => y[0] - x[0]).map(([, i]) => i);
}

/** Reciprocal rank fusion of several rankings (lists of indexes, best first). */
export function rrf(rankings: number[][], k = 60): number[] {
  const sc = new Map<number, number>();
  for (const r of rankings) r.forEach((i, rank) => sc.set(i, (sc.get(i) ?? 0) + 1 / (k + rank + 1)));
  return Array.from(sc.keys()).sort((a, b) => sc.get(b)! - sc.get(a)!);
}

/**
 * Hybrid search: BM25 always, plus vector similarity when vectors are given.
 * Returns the best k chunk indexes; at most `perFile` chunks from the same file.
 */
export function hybridSearch(
  chunks: { path: string; tokens: string[]; vec?: Float32Array }[],
  query: string,
  queryVec: Float32Array | undefined,
  k = 5,
  perFile = 2,
): number[] {
  const kw = ranking(bm25(chunks.map((c) => c.tokens), query)).slice(0, 50);
  const lists = [kw];
  if (queryVec) {
    const vs = chunks.map((c) => (c.vec ? dot(c.vec, queryVec) : -1));
    lists.push(ranking(vs, 0.05).slice(0, 50));
  }
  const fused = lists.length > 1 ? rrf(lists) : kw;
  const out: number[] = [];
  const count = new Map<string, number>();
  for (const i of fused) {
    const p = chunks[i].path;
    if ((count.get(p) ?? 0) >= perFile) continue;
    count.set(p, (count.get(p) ?? 0) + 1);
    out.push(i);
    if (out.length >= k) break;
  }
  return out;
}

/** Text of the results for the model, with sources. */
export function formatHits(hits: Chunk[], maxChars: number): string {
  const parts: string[] = [];
  let used = 0;
  for (const h of hits) {
    const head = `── ${h.path}:${h.start}-${h.end}${h.label ? ` (${h.label})` : ""}`;
    const room = maxChars - used - head.length - 2;
    if (room < 200) break;
    const body = h.text.length > room ? h.text.slice(0, room) + "\n[…]" : h.text;
    parts.push(`${head}\n${body}`);
    used += head.length + body.length + 2;
  }
  return parts.join("\n\n");
}

export function encodeVec(v: Float32Array): string {
  return Buffer.from(v.buffer, v.byteOffset, v.byteLength).toString("base64");
}

export function decodeVec(s: string): Float32Array {
  const b = Buffer.from(s, "base64");
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
}
