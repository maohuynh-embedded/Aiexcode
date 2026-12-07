import { ChatMessage, ChatOptions, ChatResult, CompleteOptions, fimPrompt, stripThinking, fetchJson, joinUrl, ModelInfo, postRaw, Provider, readLines } from "./types";

interface ModelsResponse {
  data: { id: string; owned_by?: string }[];
}

interface StreamChunk {
  choices?: { delta?: { content?: string | null } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number } | null;
}

/**
 * Local servers that speak the OpenAI-style HTTP API: LM Studio (1234), llama.cpp server (8080),
 * Jan (1337), vLLM, LocalAI... Plain HTTP to a local URL only.
 */
export class OpenAICompatibleProvider implements Provider {
  readonly location = "local" as const;
  readonly kind = "openai" as const;
  constructor(readonly id: string, readonly name: string, readonly baseUrl: string) {}

  async listModels(signal?: AbortSignal): Promise<ModelInfo[]> {
    const data = await fetchJson<ModelsResponse>(joinUrl(this.baseUrl, "/v1/models"), { signal });
    return (data.data ?? []).map((m) => {
      const size = m.id.match(/(\d+(?:\.\d+)?)b\b/i);
      return { id: m.id, detail: m.owned_by, paramsB: size ? parseFloat(size[1]) : undefined };
    });
  }

  /** FIM through /v1/completions with the model family's raw FIM tokens. */
  async complete(model: string, prefix: string, suffix: string, opts: CompleteOptions = {}): Promise<string> {
    const prompt = fimPrompt(model, prefix, suffix);
    if (!prompt) throw new Error(`no FIM template for ${model}`);
    const data = await fetchJson<{ choices?: { text?: string }[] }>(joinUrl(this.baseUrl, "/v1/completions"), {
      method: "POST",
      signal: opts.signal,
      body: JSON.stringify({ model, prompt, max_tokens: opts.maxTokens ?? 64, temperature: 0.2, stream: false, ...(opts.stop ? { stop: opts.stop } : {}) }),
    });
    return data.choices?.[0]?.text ?? "";
  }

  async chat(model: string, messages: ChatMessage[], opts: ChatOptions = {}): Promise<ChatResult> {
    const res = await postRaw(
      joinUrl(this.baseUrl, "/v1/chat/completions"),
      {
        model,
        // Qwen 3 models switch reasoning off with this soft tag.
        messages: opts.noThinking && /qwen3/i.test(model) ? [{ role: "system", content: "/no_think" }, ...messages] : messages,
        stream: true,
        stream_options: { include_usage: true },
        ...(opts.maxTokens ? { max_tokens: opts.maxTokens } : {}),
      },
      opts.signal,
    );
    let text = "";
    let usage: StreamChunk["usage"];
    for await (const line of readLines(res)) {
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") break;
      const chunk = JSON.parse(data) as StreamChunk;
      const piece = chunk.choices?.[0]?.delta?.content ?? "";
      if (piece) {
        text += piece;
        opts.onToken?.(piece);
      }
      if (chunk.usage) usage = chunk.usage;
    }
    return { text: stripThinking(text), inputTokens: usage?.prompt_tokens, outputTokens: usage?.completion_tokens };
  }
}
