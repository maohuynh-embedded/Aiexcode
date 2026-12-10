export type Location = "local" | "online";

/** A pasted or dropped image (base64 without the data: prefix). */
export interface ImageInput {
  mime: string;
  data: string;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
  /** Images for vision models (user messages only). */
  images?: ImageInput[];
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
  /** Reasoning of thinking models, streamed separately from the answer. */
  onThinking?: (text: string) => void;
  /** Ask a thinking model to think (Ollama `think`); undefined leaves the server default. */
  think?: boolean;
  /** Context window to ask a local server for (Ollama num_ctx), agent mode only. */
  contextTokens?: number;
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
  /** Chat with tools (agent mode). Text is streamed through opts.onToken. */
  chatTools?(model: string, messages: AgentMessage[], tools: ToolSpec[], opts?: ChatOptions): Promise<ToolChatResult>;
}

let callSeq = 0;
export const newCallId = () => `call_${Date.now().toString(36)}_${(callSeq++).toString(36)}`;

/** Parses tool arguments that may come as a JSON string or an object. */
export function parseArgs(v: unknown): Record<string, unknown> {
  if (v && typeof v === "object") return v as Record<string, unknown>;
  if (typeof v === "string" && v.trim()) {
    try {
      const o = JSON.parse(v);
      return o && typeof o === "object" ? o : { _invalid: v };
    } catch {
      return { _invalid: v };
    }
  }
  return {};
}

/** A tool the model may call (agent mode). `parameters` is a JSON Schema object. */
export interface ToolSpec {
  name: string;
  description: string;
  parameters: { type: "object"; properties: Record<string, unknown>; required?: string[] };
}

export interface ToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

/** Conversation of an agent run. `raw` keeps the provider's own assistant content so it can be sent back unchanged. */
export type AgentMessage =
  | { role: "system" | "user"; content: string; images?: ImageInput[] }
  | { role: "assistant"; content: string; toolCalls?: ToolCall[]; raw?: unknown }
  | { role: "tool"; toolCallId: string; name: string; content: string; isError?: boolean };

export interface ToolChatResult extends ChatResult {
  toolCalls: ToolCall[];
  /** Why the model stopped: "tools", "end", "max_tokens" or "refusal". */
  stop: "tools" | "end" | "max_tokens" | "refusal";
  raw?: unknown;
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

/**
 * POST with a streamed answer. Uses node:http instead of fetch: fetch gives up ("fetch failed")
 * when a big local model needs more than 5 minutes before its first byte, e.g. a long agent context.
 */
export async function postRaw(url: string, body: unknown, signal?: AbortSignal, headers: Record<string, string> = {}): Promise<Response> {
  const u = new URL(url);
  const lib = u.protocol === "https:" ? await import("node:https") : await import("node:http");
  const { Readable } = await import("node:stream");
  const data = Buffer.from(JSON.stringify(body));
  const res = await new Promise<import("node:http").IncomingMessage>((resolve, reject) => {
    const req = lib.request(
      u,
      { method: "POST", headers: { "content-type": "application/json", "content-length": String(data.length), ...headers } },
      resolve,
    );
    req.setTimeout(0);
    req.on("error", (err) => reject(signal?.aborted ? abortError() : connectionError(url, err)));
    if (signal) {
      if (signal.aborted) return reject(abortError());
      const onAbort = () => req.destroy(abortError());
      signal.addEventListener("abort", onAbort, { once: true });
      // Remove the listener when the request ends, so long agent runs do not pile up listeners on one signal.
      req.on("close", () => signal.removeEventListener("abort", onAbort));
    }
    req.end(data);
  });
  if (signal) {
    const onAbort = () => res.destroy(abortError());
    signal.addEventListener("abort", onAbort, { once: true });
    res.on("close", () => signal.removeEventListener("abort", onAbort));
  }
  const status = res.statusCode ?? 0;
  const out = new Response(status === 204 ? null : (Readable.toWeb(res) as unknown as ReadableStream), {
    status: status || 200,
    headers: Object.entries(res.headers).flatMap(([k, v]) => (v === undefined ? [] : [[k, String(v)] as [string, string]])),
  });
  if (!out.ok) {
    const text = await out.text().catch(() => "");
    throw new ProviderError(`HTTP ${status} ${url}${text ? `: ${text.slice(0, 300)}` : ""}`);
  }
  return out;
}

function abortError(): Error {
  const e = new Error("Aborted");
  e.name = "AbortError";
  return e;
}

/** A clear message when the local server cannot be reached or drops the connection. */
export function connectionError(url: string, err: unknown): ProviderError {
  const code = (err as { code?: string; cause?: { code?: string } })?.code ?? (err as { cause?: { code?: string } })?.cause?.code ?? "";
  const host = (() => {
    try {
      return new URL(url).host;
    } catch {
      return url;
    }
  })();
  const what =
    code === "ECONNREFUSED"
      ? `nothing is running at ${host}`
      : code === "ECONNRESET" || code === "UND_ERR_SOCKET" || code === "EPIPE"
        ? `${host} closed the connection (the model server may have crashed or run out of memory)`
        : `${host}: ${err instanceof Error ? err.message : String(err)}${code ? ` (${code})` : ""}`;
  const e = new ProviderError(`Connection to the AI server failed: ${what}`);
  (e as { code?: string }).code = code || "ECONN";
  return e;
}

/** Errors worth one retry: dropped or refused connections. */
export function isConnectionError(err: unknown): boolean {
  if (!(err instanceof Error) || err.name === "AbortError") return false;
  const code = (err as { code?: string }).code ?? (err as { cause?: { code?: string } }).cause?.code ?? "";
  return /^(ECONN|EPIPE|UND_ERR|ETIMEDOUT)/.test(code) || err.message === "fetch failed" || /terminated|socket hang up/i.test(err.message);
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
/** How long a stream may stay silent: the first data may wait for a model to load; later gaps mean a stuck server. */
export const STREAM_TIMEOUTS = { firstMs: 300_000, idleMs: 120_000 };

/** Error for a local server that stopped sending data (retried once like a dropped connection). */
export function silentServerError(seconds: number): Error {
  const e = new ProviderError(`No data from the AI server for ${seconds} s. It may be stuck (e.g. Ollama "Stopping..."): restart it or try again.`);
  (e as { code?: string }).code = "ETIMEDOUT";
  return e;
}

export async function* readLines(res: Response, timeouts = STREAM_TIMEOUTS): AsyncGenerator<string> {
  if (!res.body) return;
  const decoder = new TextDecoder();
  let buffer = "";
  const it = (res.body as unknown as AsyncIterable<Uint8Array>)[Symbol.asyncIterator]();
  let first = true;
  for (;;) {
    const wait = first ? timeouts.firstMs : timeouts.idleMs;
    let timer: NodeJS.Timeout | undefined;
    const next = await Promise.race([
      it.next(),
      new Promise<"timeout">((r) => {
        timer = setTimeout(() => r("timeout"), wait);
      }),
    ]).finally(() => clearTimeout(timer));
    if (next === "timeout") {
      void Promise.resolve(it.return?.()).catch(() => undefined);
      throw silentServerError(Math.round(wait / 1000));
    }
    if (next.done) break;
    first = false;
    const chunk = next.value;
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
