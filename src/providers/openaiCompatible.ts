import { ImageInput, AgentMessage, newCallId, parseArgs, ToolChatResult, ToolSpec, ToolCall, ChatMessage, ChatOptions, ChatResult, CompleteOptions, fimPrompt, stripThinking, fetchJson, joinUrl, ModelInfo, postRaw, Provider, readLines } from "./types";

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
/** OpenAI-style content: plain text, or text + image parts. */
function oaContent(text: string, images?: ImageInput[]): unknown {
  if (!images?.length) return text;
  return [{ type: "text", text }, ...images.map((i) => ({ type: "image_url", image_url: { url: `data:${i.mime};base64,${i.data}` } }))];
}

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
        messages: [
          ...(opts.noThinking && /qwen3/i.test(model) ? [{ role: "system", content: "/no_think" }] : []),
          ...messages.map((m) => ({ role: m.role, content: oaContent(m.content, m.images) })),
        ],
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

  async chatTools(model: string, messages: AgentMessage[], tools: ToolSpec[], opts: ChatOptions = {}): Promise<ToolChatResult> {
    const wire = messages.map((m) => {
      if (m.role === "assistant") {
        return {
          role: "assistant",
          content: m.content || null,
          ...(m.toolCalls?.length
            ? { tool_calls: m.toolCalls.map((c) => ({ id: c.id, type: "function", function: { name: c.name, arguments: JSON.stringify(c.args) } })) }
            : {}),
        };
      }
      if (m.role === "tool") return { role: "tool", tool_call_id: m.toolCallId, content: m.content };
      return { role: m.role, content: oaContent(m.content, "images" in m ? m.images : undefined) };
    });
    const res = await postRaw(
      joinUrl(this.baseUrl, "/v1/chat/completions"),
      {
        model,
        messages: wire,
        tools: tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.parameters } })),
        stream: true,
        stream_options: { include_usage: true },
        ...(opts.maxTokens ? { max_tokens: opts.maxTokens } : {}),
      },
      opts.signal,
    );
    let text = "";
    let usage: StreamChunk["usage"];
    let finish = "";
    const parts: { id?: string; name: string; args: string }[] = [];
    for await (const line of readLines(res)) {
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") break;
      const chunk = JSON.parse(data) as StreamChunk & {
        choices?: {
          delta?: { reasoning_content?: string; reasoning?: string; tool_calls?: { index?: number; id?: string; function?: { name?: string; arguments?: string } }[] };
          finish_reason?: string | null;
        }[];
      };
      const choice = chunk.choices?.[0];
      const reasoning = choice?.delta?.reasoning_content ?? choice?.delta?.reasoning;
      if (reasoning) opts.onThinking?.(reasoning);
      const piece = choice?.delta?.content ?? "";
      if (piece) {
        text += piece;
        opts.onToken?.(piece);
      }
      for (const d of choice?.delta?.tool_calls ?? []) {
        const i = d.index ?? parts.length;
        parts[i] ??= { name: "", args: "" };
        if (d.id) parts[i].id = d.id;
        if (d.function?.name) parts[i].name += d.function.name;
        if (d.function?.arguments) parts[i].args += d.function.arguments;
      }
      if (choice?.finish_reason) finish = choice.finish_reason;
      if (chunk.usage) usage = chunk.usage;
    }
    const calls: ToolCall[] = parts.filter((p) => p?.name).map((p) => ({ id: p.id || newCallId(), name: p.name, args: parseArgs(p.args) }));
    return {
      text: stripThinking(text),
      toolCalls: calls,
      stop: calls.length ? "tools" : finish === "length" ? "max_tokens" : "end",
      inputTokens: usage?.prompt_tokens,
      outputTokens: usage?.completion_tokens,
    };
  }
}
