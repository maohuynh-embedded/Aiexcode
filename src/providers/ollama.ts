import { ChatMessage, ChatOptions, ChatResult, CompleteOptions, stripThinking, fetchJson, joinUrl, ModelInfo, parseParams, postRaw, Provider, readLines } from "./types";

interface TagsResponse {
  models: { name: string; size?: number; details?: { parameter_size?: string; quantization_level?: string } }[];
}

interface ChatChunk {
  message?: { content: string };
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
        options: { num_predict: opts.maxTokens ?? 64, temperature: 0.2, ...(opts.stop ? { stop: opts.stop } : {}) },
      }),
    });
    return data.response ?? "";
  }

  async chat(model: string, messages: ChatMessage[], opts: ChatOptions = {}): Promise<ChatResult> {
    const res = await postRaw(
      joinUrl(this.baseUrl, "/api/chat"),
      {
        model,
        messages,
        stream: true,
        // Without this, thinking models spend the whole token limit reasoning and return no text.
        ...(opts.noThinking ? { think: false } : {}),
        ...(opts.maxTokens ? { options: { num_predict: opts.maxTokens } } : {}),
      },
      opts.signal,
    );
    let text = "";
    let last: ChatChunk = {};
    for await (const line of readLines(res)) {
      const chunk = JSON.parse(line) as ChatChunk;
      if (chunk.error) throw new Error(chunk.error);
      const piece = chunk.message?.content ?? "";
      if (piece) {
        text += piece;
        opts.onToken?.(piece);
      }
      last = chunk;
    }
    return { text: stripThinking(text), inputTokens: last.prompt_eval_count, outputTokens: last.eval_count };
  }
}
