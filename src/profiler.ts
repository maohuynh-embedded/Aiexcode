import { t } from "./i18n";
import { OllamaProvider } from "./providers/ollama";
import { ModelInfo, Provider } from "./providers/types";

/** What we know about one local model. Used by the router to pick the right one. */
export interface ModelProfile {
  key: string; // providerId/modelId
  providerId: string;
  modelId: string;
  paramsB?: number;
  contextLength?: number;
  /** Fill-in-the-middle support, needed for inline autocomplete. */
  fim: boolean;
  isCoder: boolean;
  isEmbedding: boolean;
  /** Reasoning model (shows <think> or has Ollama's "thinking" capability). */
  thinking?: boolean;
  /** Understands images. */
  vision?: boolean;
  /** Can call tools (agent mode). */
  tools?: boolean;
  /** Measured generation speed, tokens per second. */
  tokensPerSecond?: number;
  measuredAt?: number;
}

const CODER = /(coder|code|starcoder|codestral|codegemma|deepseek-coder|codellama|devstral)/i;
const FIM_BY_NAME = /(coder|starcoder|codestral|codegemma|deepseek-coder|codellama|stable-code)/i;
const EMBED = /(embed|bge|e5-|minilm|nomic)/i;

export function profileKey(providerId: string, modelId: string): string {
  return `${providerId}/${modelId}`;
}

/** Reads static facts about a model. Cheap: no generation. */
/** Families known to call tools, for servers that do not report it. */
export const TOOLS_BY_NAME = /qwen ?(2\.5|3)|llama-?3\.[1-3]|llama-?4|mistral|mixtral|devstral|gpt-oss|granite|command-r|hermes|firefunction|deepseek-v3|glm-4|kimi|gemma-?3n?|phi-?4/i;

export async function inspect(provider: Provider, model: ModelInfo, known?: ModelProfile): Promise<ModelProfile> {
  const profile: ModelProfile = {
    key: profileKey(provider.id, model.id),
    providerId: provider.id,
    modelId: model.id,
    paramsB: model.paramsB,
    fim: FIM_BY_NAME.test(model.id),
    isCoder: CODER.test(model.id),
    isEmbedding: EMBED.test(model.id),
    thinking: /qwen3|deepseek-r1|qwq|gpt-oss|magistral/i.test(model.id),
    tools: TOOLS_BY_NAME.test(model.id),
    vision: /llava|vision|[-:]vl\b|vl:|qwen2\.5vl|qwen3-?vl|gemma-?3(?!n)|minicpm-v|moondream|llama-?4|mistral-small-?3\.[12]|granite3\.2-vision/i.test(model.id),
    tokensPerSecond: known?.tokensPerSecond,
    measuredAt: known?.measuredAt,
  };
  if (provider instanceof OllamaProvider) {
    try {
      const show = await provider.show(model.id, AbortSignal.timeout(3000));
      const caps = show.capabilities ?? [];
      if (caps.length) {
        profile.fim = caps.includes("insert");
        profile.isEmbedding = caps.includes("embedding") && !caps.includes("completion");
        profile.thinking = caps.includes("thinking");
        profile.tools = caps.includes("tools");
        profile.vision = caps.includes("vision");
      }
      for (const [k, v] of Object.entries(show.model_info ?? {})) {
        if (k.endsWith(".context_length") && typeof v === "number") profile.contextLength = v;
      }
    } catch {
      // Older Ollama or model being pulled: keep name-based guesses.
    }
  }
  return profile;
}

/** Measures speed with a tiny prompt. Costs nothing but a few seconds of local compute. */
export async function benchmark(provider: Provider, profile: ModelProfile, signal?: AbortSignal): Promise<ModelProfile> {
  // First call may include model load time; warm up, then measure.
  await provider.chat(profile.modelId, [{ role: "user", content: "Hi" }], { maxTokens: 1, signal });
  const started = Date.now();
  const res = await provider.chat(
    profile.modelId,
    [{ role: "user", content: "Write a JavaScript function that checks whether a number is prime." }],
    { maxTokens: 128, signal, onToken: () => undefined },
  );
  const seconds = (Date.now() - started) / 1000;
  const tokens = res.outputTokens ?? Math.ceil(res.text.length / 3.5);
  return { ...profile, tokensPerSecond: Math.round((tokens / Math.max(seconds, 0.01)) * 10) / 10, measuredAt: Date.now() };
}

export function describe(p: ModelProfile): string {
  return [
    p.paramsB ? `${p.paramsB}B` : undefined,
    p.contextLength ? t("{0}k context", Math.round(p.contextLength / 1024)) : undefined,
    p.fim ? "FIM" : undefined,
    p.isCoder ? "coder" : undefined,
    p.isEmbedding ? "embedding" : undefined,
    p.tokensPerSecond ? `${p.tokensPerSecond} tok/s` : undefined,
  ]
    .filter(Boolean)
    .join(" · ");
}
