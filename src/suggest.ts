export interface ModelSuggestion {
  chat: string;
  autocomplete: string;
}

/** Ollama models that fit a machine with this much RAM. Base (non-instruct) coder models are best for FIM. */
export function baseSuggestion(totalGB: number): ModelSuggestion {
  if (totalGB < 12) return { chat: "gemma3:4b", autocomplete: "qwen2.5-coder:1.5b-base" };
  if (totalGB < 24) return { chat: "qwen2.5-coder:7b", autocomplete: "qwen2.5-coder:1.5b-base" };
  return { chat: "qwen3-coder:30b", autocomplete: "qwen2.5-coder:7b-base" };
}
