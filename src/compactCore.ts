// Compacting a long chat history into a short summary. Pure helpers (no vscode import).
import type { ChatMessage } from "./providers/types";

export const COMPACT_PROMPT = `You compress a conversation between a developer and an AI coding assistant.
Write a short summary (at most 250 words) that keeps everything needed to continue the work:
the goal, decisions made, files and functions involved, code changes done, open problems and next steps.
Use short bullet points. Do not add anything that was not said. Write in the language of the conversation.`;

const CUT = 1500;

/** The history as a plain transcript, each message cut to a sane length. */
export function transcript(history: ChatMessage[], cut = CUT): string {
  return history
    .filter((m) => m.role !== "system")
    .map((m) => {
      const body = m.content.length > cut ? m.content.slice(0, cut) + " [...]" : m.content;
      return `${m.role === "user" ? "User" : "Assistant"}: ${body}`;
    })
    .join("\n\n");
}

/** Summary without a model: the start of each question and answer. */
export function fallbackSummary(history: ChatMessage[]): string {
  return history
    .filter((m) => m.role !== "system")
    .map((m) => `- ${m.role === "user" ? "User asked" : "Assistant answered"}: ${m.content.replace(/\s+/g, " ").trim().slice(0, m.role === "user" ? 200 : 300)}`)
    .join("\n");
}

/** Removes a `<think>...</think>` prefix that some local models print. */
export function stripThink(text: string): string {
  return text.replace(/^\s*<think>[\s\S]*?<\/think>\s*/, "").trim();
}

/** New history: the summary as one exchange, then the kept recent messages. */
export function compacted(summary: string, keep: ChatMessage[]): ChatMessage[] {
  return [
    { role: "user", content: `Summary of our earlier conversation:\n${summary}` },
    { role: "assistant", content: "Understood. I will continue from this summary." },
    ...keep,
  ];
}

/** Whether the history should be compacted: big enough and with something old to fold. */
export function shouldCompact(historyTokens: number, limit: number, messages: number): boolean {
  return limit > 0 && historyTokens > limit && messages >= 4;
}
