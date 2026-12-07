import Anthropic from "@anthropic-ai/sdk";
import { loadConfig } from "@anthropic-ai/sdk/core/credentials";
import { t } from "../i18n";
import { ChatMessage, ChatOptions, ChatResult, ModelInfo, Provider, ProviderError } from "./types";

export class MissingKeyError extends ProviderError {}

/** How the extension reaches Claude: a pasted API key, or a browser sign-in made with the `ant` CLI. */
export type ClaudeAuth = "key" | "signin" | "none";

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
      .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));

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
}
