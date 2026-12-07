import { t } from "./i18n";
import { ClaudeProvider, MissingKeyError } from "./providers/claude";
import { OllamaProvider } from "./providers/ollama";
import { OpenAICompatibleProvider } from "./providers/openaiCompatible";
import { ModelInfo, Provider } from "./providers/types";

export interface EndpointConfig {
  name: string;
  kind: "ollama" | "openai";
  url: string;
}

export type ProviderStatus =
  | { state: "online"; models: ModelInfo[] }
  | { state: "offline"; reason: string }
  | { state: "needsKey" };

export interface ProviderEntry {
  provider: Provider;
  url?: string;
  status: ProviderStatus;
}

export function buildProviders(endpoints: EndpointConfig[], claude: ClaudeProvider): Provider[] {
  const locals = endpoints.map((e, i) => {
    const id = `${e.kind}-${i}`;
    return e.kind === "ollama" ? new OllamaProvider(id, e.name, e.url) : new OpenAICompatibleProvider(id, e.name, e.url);
  });
  return [...locals, claude];
}

/** Probes every backend in parallel. A backend that does not answer within the timeout counts as offline. */
export async function discover(providers: Provider[], urls: Map<string, string>, timeoutMs: number): Promise<ProviderEntry[]> {
  return Promise.all(
    providers.map(async (provider): Promise<ProviderEntry> => {
      const url = urls.get(provider.id);
      try {
        // Claude's model list goes over the internet, so give it a little more time.
        const ms = provider.location === "online" ? Math.max(timeoutMs, 8000) : timeoutMs;
        const models = await provider.listModels(AbortSignal.timeout(ms));
        return { provider, url, status: { state: "online", models } };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (err instanceof MissingKeyError) {
          return { provider, url, status: { state: "needsKey" } };
        }
        const reason = /abort|timeout|ECONNREFUSED|fetch failed/i.test(msg) ? t("not running") : msg;
        return { provider, url, status: { state: "offline", reason } };
      }
    }),
  );
}
