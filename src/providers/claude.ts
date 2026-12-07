import Anthropic from "@anthropic-ai/sdk";
import { loadConfig } from "@anthropic-ai/sdk/core/credentials";
import { t } from "../i18n";
import { ImageInput, AgentMessage, ChatMessage, ChatOptions, ChatResult, ModelInfo, Provider, ProviderError, ToolCall, ToolChatResult, ToolSpec } from "./types";

export class MissingKeyError extends ProviderError {}

/** How the extension reaches Claude: a pasted API key, or a browser sign-in made with the `ant` CLI. */
export type ClaudeAuth = "key" | "signin" | "none";

type ImageMime = "image/png" | "image/jpeg" | "image/gif" | "image/webp";

/** Claude content: plain text, or images then text. */
function claudeContent(text: string, images?: ImageInput[]): string | Anthropic.Beta.Messages.BetaContentBlockParam[] {
  if (!images?.length) return text;
  return [
    ...images.map((i) => ({ type: "image" as const, source: { type: "base64" as const, media_type: i.mime as ImageMime, data: i.data } })),
    { type: "text" as const, text },
  ];
}

/** Claude through the official Anthropic SDK. Used only for advanced tasks. */
export class ClaudeProvider implements Provider {
  readonly id = "claude";
  readonly name = "Claude";
  readonly location = "online" as const;

  constructor(private readonly getApiKey: () => Promise<string | undefined>, private readonly defaultModel: () => string) {}

  private async key(): Promise<string | undefined> {
    return (await this.getApiKey()) || process.env.ANTHROPIC_API_KEY || undefined;
  }

  async authMode(): Promise<ClaudeAuth> {
    if (await this.key()) return "key";
    // `ant auth login` writes a profile under ~/.config/anthropic that the SDK reads by itself.
    const profile = await loadConfig().catch(() => null);
    return profile ? "signin" : "none";
  }

  async hasKey(): Promise<boolean> {
    return (await this.authMode()) !== "none";
  }

  private async client(): Promise<Anthropic> {
    const apiKey = await this.key();
    if (apiKey) return new Anthropic({ apiKey });
    if ((await this.authMode()) === "signin") return new Anthropic();
    throw new MissingKeyError(t("Not signed in to Claude yet"));
  }

  async listModels(signal?: AbortSignal): Promise<ModelInfo[]> {
    const client = await this.client();
    const models: ModelInfo[] = [];
    for await (const m of client.models.list({}, { signal })) {
      models.push({ id: m.id, detail: m.display_name });
    }
    const def = this.defaultModel();
    models.sort((a, b) => Number(b.id === def) - Number(a.id === def));
    return models;
  }

  async chat(model: string, messages: ChatMessage[], opts: ChatOptions = {}): Promise<ChatResult> {
    const client = await this.client();
    const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
    const turns = messages
      .filter((m) => m.role !== "system")
      .map((m) => ({ role: m.role as "user" | "assistant", content: m.role === "user" ? claudeContent(m.content, m.images) : m.content }));

    const stream = client.beta.messages.stream(
      {
        model: model || this.defaultModel(),
        max_tokens: opts.maxTokens ?? 16000,
        ...(system ? { system } : {}),
        messages: turns,
        // Reuse the unchanged start of the prompt between calls: cached input costs far less.
        cache_control: { type: "ephemeral" },
        // If a safety classifier declines, let the API retry on a suitable fallback model.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      },
      { signal: opts.signal },
    );
    if (opts.onToken) {
      stream.on("text", (s) => opts.onToken!(s));
    }
    const response = await stream.finalMessage();

    if (response.stop_reason === "refusal") {
      throw new ProviderError(t("Claude declined this request."));
    }
    const text = response.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    const u = response.usage;
    return {
      text,
      inputTokens: (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0),
      outputTokens: u.output_tokens,
      cachedInputTokens: u.cache_read_input_tokens ?? 0,
    };
  }

  /** One step of an agent run: streams text, returns the tool calls Claude asked for. */
  async chatTools(model: string, messages: AgentMessage[], tools: ToolSpec[], opts: ChatOptions = {}): Promise<ToolChatResult> {
    const client = await this.client();
    const system = messages.filter((m) => m.role === "system").map((m) => (m as { content: string }).content).join("\n\n");
    const turns: Anthropic.Beta.Messages.BetaMessageParam[] = [];
    for (const m of messages) {
      if (m.role === "system") continue;
      if (m.role === "tool") {
        const block: Anthropic.Beta.Messages.BetaToolResultBlockParam = {
          type: "tool_result",
          tool_use_id: m.toolCallId,
          content: m.content,
          ...(m.isError ? { is_error: true } : {}),
        };
        // Results of one assistant turn go back together in one user message.
        const prev = turns[turns.length - 1];
        if (prev?.role === "user" && Array.isArray(prev.content) && prev.content.every((b) => (b as { type: string }).type === "tool_result")) {
          (prev.content as Anthropic.Beta.Messages.BetaToolResultBlockParam[]).push(block);
        } else turns.push({ role: "user", content: [block] });
        continue;
      }
      if (m.role === "assistant") {
        // Send Claude's own content back unchanged (it may hold thinking blocks).
        if (m.raw) turns.push({ role: "assistant", content: m.raw as Anthropic.Beta.Messages.BetaContentBlockParam[] });
        else turns.push({ role: "assistant", content: m.content || "…" });
        continue;
      }
      turns.push({ role: "user", content: claudeContent(m.content, m.images) });
    }

    const stream = client.beta.messages.stream(
      {
        model: model || this.defaultModel(),
        max_tokens: opts.maxTokens ?? 32000,
        ...(system ? { system } : {}),
        messages: turns,
        thinking: { type: "adaptive", display: "summarized" },
        tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters, eager_input_streaming: true })),
        cache_control: { type: "ephemeral" },
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      },
      { signal: opts.signal },
    );
    if (opts.onToken) stream.on("text", (s) => opts.onToken!(s));
    if (opts.onThinking) stream.on("thinking", (d) => opts.onThinking!(d));
    const response = await stream.finalMessage();

    const text = response.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    const calls: ToolCall[] = response.content
      .filter((b): b is Anthropic.Beta.Messages.BetaToolUseBlock => b.type === "tool_use")
      .map((b) => ({ id: b.id, name: b.name, args: (b.input ?? {}) as Record<string, unknown> }));
    const u = response.usage;
    const stop =
      response.stop_reason === "refusal" ? "refusal" : response.stop_reason === "max_tokens" ? "max_tokens" : calls.length ? "tools" : "end";
    return {
      text,
      toolCalls: calls,
      stop,
      raw: response.content,
      inputTokens: (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0),
      outputTokens: u.output_tokens,
      cachedInputTokens: u.cache_read_input_tokens ?? 0,
    };
  }
}
