export type Location = "local" | "online";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ModelInfo {
  /** Model id the provider expects, e.g. "qwen3.5:7b" or "claude-opus-5-5". */
  id: string;
  /** Short human-readable extra info (size, quantization...). */
  detail?: string;
  /** Parameter count in billions when the backend reports it. */
  paramsB?: number;
}

export interface ChatOptions {
  signal?: AbortSignal;
  maxTokens?: number;
  /** When given, the answer is streamed: called with each new piece of text. */
  onToken?: (text: string) => void;
  /** Ask reasoning models (Qwen 3.x, DeepSeek R1...) to answer directly. Used for short, fast requests. */
  noThinking?: boolean;
}

export interface ChatResult {
  text: string;
  inputTokens?: number;
  outputTokens?: number;
  /** Claude only: input tokens served from the prompt cache. */
  cachedInputTokens?: number;
}

/** One AI backend. Every backend, local or online, is called the same way. */
export interface Provider {
  readonly id: string;
  readonly name: string;
  readonly location: Location;
  /** Returns the models the backend offers. Throws if the backend is unreachable or not configured. */
  listModels(signal?: AbortSignal): Promise<ModelInfo[]>;
  chat(model: string, messages: ChatMessage[], opts?: ChatOptions): Promise<ChatResult>;
  /** Fill-in-the-middle completion for inline suggestions (local backends only). */
  complete?(model: string, prefix: string, suffix: string, opts?: CompleteOptions): Promise<string>;
}

export interface CompleteOptions {
  signal?: AbortSignal;
  maxTokens?: number;
  stop?: string[];
}

/** Raw FIM prompt for model families whose server does not take a separate suffix. */
export function fimPrompt(model: string, prefix: string, suffix: string): string | undefined {
  const m = model.toLowerCase();
  if (/qwen.*coder|codegemma/.test(m)) return `<|fim_prefix|>${prefix}<|fim_suffix|>${suffix}<|fim_middle|>`;
  if (/starcoder|stable-code/.test(m)) return `<fim_prefix>${prefix}<fim_suffix>${suffix}<fim_middle>`;
  if (/deepseek.*coder/.test(m)) return `<｜fim▁begin｜>${prefix}<｜fim▁hole｜>${suffix}<｜fim▁end｜>`;
  if (/codellama/.test(m)) return `<PRE> ${prefix} <SUF>${suffix} <MID>`;
  if (/codestral/.test(m)) return `[SUFFIX]${suffix}[PREFIX]${prefix}`;
  return undefined;
}

export class ProviderError extends Error {}

/** Removes <think>...</think> reasoning that some local models put in the answer text. */
export function stripThinking(text: string): string {
  return text.replace(/<think>[\s\S]*?(<\/think>|$)/g, "").replace(/^\s+/, "");
}

export function joinUrl(base: string, path: string): string {
  return base.replace(/\/+$/, "") + path;
}

export async function postRaw(url: string, body: unknown, signal?: AbortSignal): Promise<Response> {
  const res = await fetch(url, {
    method: "POST",
    signal,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new ProviderError(`HTTP ${res.status} ${url}${text ? `: ${text.slice(0, 300)}` : ""}`);
  }
  return res;
}

export async function fetchJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "content-type": "application/json", ...(init.headers ?? {}) },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new ProviderError(`HTTP ${res.status} ${url}${body ? `: ${body.slice(0, 300)}` : ""}`);
  }
  return (await res.json()) as T;
}

/** Yields complete lines from a streamed HTTP body. */
export async function* readLines(res: Response): AsyncGenerator<string> {
  if (!res.body) return;
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    buffer += decoder.decode(chunk, { stream: true });
    let nl: number;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (line) yield line;
    }
  }
  const rest = buffer.trim();
  if (rest) yield rest;
}

/** "7.6B" -> 7.6, "500M" -> 0.5 */
export function parseParams(s?: string): number | undefined {
  const m = s?.match(/([\d.]+)\s*([BM])/i);
  if (!m) return undefined;
  const n = parseFloat(m[1]);
  return m[2].toUpperCase() === "M" ? n / 1000 : n;
}

/** Rough token estimate when the backend gives no count (about 3.5 characters per token for code). */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 3.5);
}
