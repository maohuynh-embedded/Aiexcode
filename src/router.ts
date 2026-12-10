import { AnswerLang, t } from "./i18n";
import { ModelProfile } from "./profiler";
import { estimateTokens, Provider } from "./providers/types";

export type TaskKind = "explain" | "comment" | "name" | "suggest" | "analyze" | "tests" | "text" | "refactor" | "custom";

export const TASK_KINDS: TaskKind[] = ["explain", "tests", "comment", "name", "suggest", "analyze", "text", "refactor", "custom"];

/** Whether the task is about code (prefers coder models). */
export const TASK_IS_CODE: Record<TaskKind, boolean> = {
  explain: true, tests: true, comment: true, name: true, suggest: true, analyze: true, text: false, refactor: true, custom: true,
};

export function taskLabel(k: TaskKind): string {
  switch (k) {
    case "explain": return t("Explain code");
    case "comment": return t("Write comments / docstrings");
    case "name": return t("Suggest better names");
    case "suggest": return t("Suggest next functions / code");
    case "analyze": return t("Analyze problems / bugs");
    case "tests": return t("Generate tests");
    case "text": return t("Analyze text");
    case "refactor": return t("Refactor");
    case "custom": return t("Free question");
  }
}

const PROMPTS: Record<AnswerLang, Record<TaskKind, string>> = {
  en: {
    explain: "Briefly explain what the following code does, part by part.",
    comment: "Write comments and docstrings following the language's conventions for the following code. Return only the commented code.",
    name: "Suggest clearer names for the variables, functions and classes in the following code, as a table: old name, new name, reason.",
    suggest: "Based on the following code, suggest the functions or code to write next, in the same language and style.",
    analyze: "Analyze the following code: hidden bugs, edge cases, performance, security. Propose short fixes.",
    tests: "Write unit tests for the following code. Use the test framework and style already used in the file or project (e.g. Jest/Vitest test(), pytest, Go testing). Design the cases first: positive cases for each valid input class, negative cases (invalid input, errors, failing dependencies), and boundary values on both sides of each limit; cover every branch. Name each test after what it checks. Return only the test code.",
    text: "Analyze the following text: main points, unclear parts, suggested improvements.",
    refactor: "Refactor the following code to be clearer and easier to maintain, keeping its behavior. Return the new code and briefly explain the changes.",
    custom: "",
  },
  vi: {
    explain: "Giải thích ngắn gọn đoạn code sau làm gì, từng phần chính.",
    comment: "Viết comment và docstring phù hợp chuẩn của ngôn ngữ cho đoạn code sau. Chỉ trả về code đã thêm comment.",
    name: "Gợi ý tên rõ nghĩa hơn cho biến, hàm, class trong đoạn code sau, dạng bảng: tên cũ, tên mới, lý do.",
    suggest: "Dựa vào đoạn code sau, gợi ý các hàm hoặc đoạn code nên viết tiếp, đúng ngôn ngữ và phong cách hiện có.",
    analyze: "Phân tích đoạn code sau: lỗi tiềm ẩn, trường hợp biên, hiệu năng, bảo mật. Đề xuất cách sửa ngắn gọn.",
    tests: "Viết unit test cho đoạn code sau. Dùng đúng framework và phong cách test đã có trong file hoặc dự án (ví dụ Jest/Vitest test(), pytest, Go testing). Thiết kế case trước: case dương cho từng lớp đầu vào hợp lệ, case âm (đầu vào sai, lỗi, phụ thuộc bị lỗi) và giá trị biên ở hai phía mỗi giới hạn; phủ mọi nhánh. Đặt tên mỗi test theo điều nó kiểm tra. Chỉ trả về code test.",
    text: "Phân tích đoạn văn bản sau: ý chính, điểm chưa rõ, đề xuất cải thiện.",
    refactor: "Refactor đoạn code sau cho rõ ràng, dễ bảo trì, giữ nguyên hành vi. Trả về code mới và giải thích ngắn các thay đổi.",
    custom: "",
  },
};

export function taskPrompt(k: TaskKind, lang: AnswerLang): string {
  return PROMPTS[lang][k];
}

export function systemPrompt(lang: AnswerLang, language?: string): string {
  return lang === "vi"
    ? `Bạn là trợ lý lập trình trong VS Code.${language ? ` Ngôn ngữ lập trình: ${language}.` : ""} Trả lời bằng tiếng Việt, ngắn gọn, code đặt trong khối \`\`\`.`
    : `You are a coding assistant inside VS Code.${language ? ` Programming language: ${language}.` : ""} Answer in English, concisely, with code in \`\`\` blocks.`;
}

export interface LocalCandidate {
  provider: Provider;
  profile: ModelProfile;
}

export interface RouteRequest {
  kind: TaskKind;
  /** Full text that would be sent: instructions + question + context. */
  text: string;
  forceOnline: boolean;
  /** Context comes from several files (project-wide work). */
  multiFile: boolean;
  /** Context comes from a file matched by .aiignore. */
  privateFile: boolean;
  onlineAvailable: boolean;
}

export interface RouteDecision {
  target: "local" | "online" | "blocked";
  local?: LocalCandidate;
  reason: string;
  estimatedTokens: number;
}

export interface RouterSettings {
  pinnedLocalModel?: string; // "providerId/modelId" or just modelId
  /** Fraction of a local model's context window we allow before calling the task too big. */
  contextHeadroom: number;
  /** Refactors bigger than this many tokens count as advanced. */
  advancedRefactorTokens: number;
}

const DEFAULT_LOCAL_CONTEXT = 8192;

/** Picks the best local model for a task: coder models for code, bigger is smarter, too slow is penalized. */
export function pickLocal(cands: LocalCandidate[], kind: TaskKind, needTokens: number, s: RouterSettings): LocalCandidate | undefined {
  const usable = cands.filter((c) => !c.profile.isEmbedding);
  if (s.pinnedLocalModel) {
    const pinned = usable.find((c) => c.profile.key === s.pinnedLocalModel || c.profile.modelId === s.pinnedLocalModel);
    if (pinned) return pinned;
  }
  const code = TASK_IS_CODE[kind];
  const score = (c: LocalCandidate): number => {
    const p = c.profile;
    let v = Math.min(p.paramsB ?? 4, 32) / 4;
    if (code && p.isCoder) v += 3;
    if (!code && p.isCoder) v -= 1;
    if (p.tokensPerSecond !== undefined) v += p.tokensPerSecond < 5 ? -4 : p.tokensPerSecond > 30 ? 1 : 0;
    const ctx = p.contextLength ?? DEFAULT_LOCAL_CONTEXT;
    if (needTokens > ctx * s.contextHeadroom) v -= 100; // will not fit
    return v;
  };
  return [...usable].sort((a, b) => score(b) - score(a))[0];
}

export function contextFits(c: LocalCandidate, needTokens: number, s: RouterSettings): boolean {
  return needTokens <= (c.profile.contextLength ?? DEFAULT_LOCAL_CONTEXT) * s.contextHeadroom;
}

/** Local first. Online only when asked for, or when the task is too big or too broad for local models. */
export function route(req: RouteRequest, cands: LocalCandidate[], s: RouterSettings): RouteDecision {
  const estimatedTokens = estimateTokens(req.text) + 512;
  const local = pickLocal(cands, req.kind, estimatedTokens, s);
  const localName = local ? local.profile.modelId : "";

  if (req.privateFile) {
    return local
      ? { target: "local", local, estimatedTokens, reason: t("File is listed in .aiignore, so only local AI is used ({0})", localName) }
      : { target: "blocked", estimatedTokens, reason: t("File is listed in .aiignore but no local AI is running") };
  }
  const online = (reason: string): RouteDecision =>
    req.onlineAvailable
      ? { target: "online", local, estimatedTokens, reason }
      : local
        ? { target: "local", local, estimatedTokens, reason: t("{0}, but you are not signed in to Claude, so local AI is used ({1})", reason, localName) }
        : { target: "blocked", estimatedTokens, reason: t("No local AI is running and you are not signed in to Claude") };

  if (req.forceOnline) return online(t("You chose to ask online AI"));
  if (!local) return online(t("No local AI is running"));
  if (!contextFits(local, estimatedTokens, s)) {
    const ctx = local.profile.contextLength ?? DEFAULT_LOCAL_CONTEXT;
    return online(t("Context of about {0} tokens is too large for the local model ({1}, {2} tokens)", estimatedTokens, localName, ctx));
  }
  if (req.multiFile) return online(t("Tasks across several files count as advanced"));
  if (req.kind === "refactor" && estimatedTokens > s.advancedRefactorTokens) {
    return online(t("Large refactor (about {0} tokens) counts as advanced", estimatedTokens));
  }
  return { target: "local", local, estimatedTokens, reason: t("\"{0}\" runs locally on {1}", taskLabel(req.kind), localName) };
}

/** A local answer that is empty, cut very short or a refusal counts as poor: offer Claude instead. */
export function looksPoor(answer: string): boolean {
  const s = answer.trim();
  if (s.length < 20) return true;
  return /^(i('m| am) sorry|i cannot|i can't|as an ai|tôi xin lỗi|tôi không thể)/i.test(s);
}
