import {
  AgentMessage, newCallId, parseArgs, ToolChatResult, ToolSpec, ToolCall, ChatMessage, ChatOptions, ChatResult, CompleteOptions, stripThinking, fetchJson, joinUrl, ModelInfo, parseParams, postRaw, Provider, readLines } from "./types";

interface TagsResponse {
  models: { name: string; size?: number; details?: { parameter_size?: string; quantization_level?: string } }[];
}

interface ChatChunk {
  message?: { content: string; thinking?: string };
  done?: boolean;
  prompt_eval_count?: number;
  eval_count?: number;
  error?: string;
}

export interface OllamaShow {
  capabilities?: string[];
  model_info?: Record<string, unknown>;
  details?: { parameter_size?: string; family?: string };
}

/** Ollama's native API (default port 11434). */
export class OllamaProvider implements Provider {
  readonly location = "local" as const;
  readonly kind = "ollama" as const;
  constructor(readonly id: string, readonly name: string, readonly baseUrl: string) {}

  async listModels(signal?: AbortSignal): Promise<ModelInfo[]> {
    const data = await fetchJson<TagsResponse>(joinUrl(this.baseUrl, "/api/tags"), { signal });
    return (data.models ?? []).map((m) => ({
      id: m.name,
      paramsB: parseParams(m.details?.parameter_size),
      detail: [m.details?.parameter_size, m.details?.quantization_level, m.size ? `${(m.size / 1e9).toFixed(1)} GB` : undefined]
        .filter(Boolean)
        .join(" · "),
    }));
  }

  /** Model details: context length and capabilities ("insert" means fill-in-the-middle support). */
  show(model: string, signal?: AbortSignal): Promise<OllamaShow> {
    return fetchJson<OllamaShow>(joinUrl(this.baseUrl, "/api/show"), {
      method: "POST",
      signal,
      body: JSON.stringify({ model }),
    });
  }

  /** Ollama applies the model's own FIM template when a suffix is given. */
  async complete(model: string, prefix: string, suffix: string, opts: CompleteOptions = {}): Promise<string> {
    const data = await fetchJson<{ response?: string }>(joinUrl(this.baseUrl, "/api/generate"), {
      method: "POST",
      signal: opts.signal,
      body: JSON.stringify({
        model,
        prompt: prefix,
        suffix,
        stream: false,
        keep_alive: "30m",
        // Fixed 8K context: the default (2-4K) cuts the start of a long prefix, and a changing num_ctx reloads the model.
        options: { num_ctx: 8192, num_predict: opts.maxTokens ?? 64, temperature: 0.2, ...(opts.stop ? { stop: opts.stop } : {}) },
      }),
    });
    return data.response ?? "";
  }

  async chat(model: string, messages: ChatMessage[], opts: ChatOptions = {}): Promise<ChatResult> {
    const res = await postRaw(
      joinUrl(this.baseUrl, "/api/chat"),
      {
        model,
        messages: messages.map((m) => (m.images?.length ? { role: m.role, content: m.content, images: m.images.map((i) => i.data) } : m)),
        stream: true,
        // Without this, thinking models spend the whole token limit reasoning and return no text.
        ...(opts.noThinking ? { think: false } : {}),
        // Ollama's default context is small (2-4K): without num_ctx, a long input is cut silently.
        ...(opts.maxTokens || opts.contextTokens
          ? { options: { ...(opts.maxTokens ? { num_predict: opts.maxTokens } : {}), ...(opts.contextTokens ? { num_ctx: opts.contextTokens } : {}) } }
          : {}),
      },
      opts.signal,
    );
    let text = "";
    let last: ChatChunk = {};
    for await (const line of readLines(res)) {
      const chunk = JSON.parse(line) as ChatChunk;
      if (chunk.error) throw new Error(chunk.error);
      if (chunk.message?.thinking) opts.onThinking?.(chunk.message.thinking);
      const piece = chunk.message?.content ?? "";
      if (piece) {
        text += piece;
        opts.onToken?.(piece);
      }
      last = chunk;
    }
    return { text: stripThinking(text), inputTokens: last.prompt_eval_count, outputTokens: last.eval_count };
  }

  /** Downloads a model (POST /api/pull), reporting status and percent. */
  async pull(model: string, onProgress: (status: string, pct?: number) => void, signal?: AbortSignal): Promise<void> {
    const res = await postRaw(joinUrl(this.baseUrl, "/api/pull"), { model, stream: true }, signal);
    for await (const line of readLines(res)) {
      const c = JSON.parse(line) as { status?: string; total?: number; completed?: number; error?: string };
      if (c.error) throw new Error(c.error);
      onProgress(c.status ?? "", c.total ? Math.floor(((c.completed ?? 0) / c.total) * 100) : undefined);
    }
  }

  async chatTools(model: string, messages: AgentMessage[], tools: ToolSpec[], opts: ChatOptions = {}): Promise<ToolChatResult> {
    const wire = messages.map((m) => {
      if (m.role === "assistant") {
        return {
          role: "assistant",
          content: m.content,
          ...(m.toolCalls?.length ? { tool_calls: m.toolCalls.map((c) => ({ function: { name: c.name, arguments: c.args } })) } : {}),
        };
      }
      if (m.role === "tool") return { role: "tool", content: m.content, tool_name: m.name };
      return { role: m.role, content: m.content, ...("images" in m && m.images?.length ? { images: m.images.map((i) => i.data) } : {}) };
    });
    const res = await postRaw(
      joinUrl(this.baseUrl, "/api/chat"),
      {
        model,
        messages: wire,
        tools: tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.parameters } })),
        stream: true,
        ...(opts.think !== undefined ? { think: opts.think } : opts.noThinking ? { think: false } : {}),
        options: { num_ctx: opts.contextTokens ?? 16384, ...(opts.maxTokens ? { num_predict: opts.maxTokens } : {}) },
      },
      opts.signal,
    );
    let text = "";
    let last: ChatChunk = {};
    const calls: ToolCall[] = [];
    for await (const line of readLines(res)) {
      const chunk = JSON.parse(line) as ChatChunk & { message?: { tool_calls?: { function?: { name?: string; arguments?: unknown } }[] } };
      if (chunk.error) throw new Error(chunk.error);
      if (chunk.message?.thinking) opts.onThinking?.(chunk.message.thinking);
      const piece = chunk.message?.content ?? "";
      if (piece) {
        text += piece;
        opts.onToken?.(piece);
      }
      for (const c of chunk.message?.tool_calls ?? []) {
        if (c.function?.name) calls.push({ id: newCallId(), name: c.function.name, args: parseArgs(c.function.arguments) });
      }
      last = chunk;
    }
    const done = (last as { done_reason?: string }).done_reason;
    return {
      text: stripThinking(text),
      toolCalls: calls,
      stop: calls.length ? "tools" : done === "length" ? "max_tokens" : "end",
      inputTokens: last.prompt_eval_count,
      outputTokens: last.eval_count,
    };
  }
}
