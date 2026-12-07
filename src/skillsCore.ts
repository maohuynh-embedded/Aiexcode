// Skills: instruction files written for Claude, Codex/OpenAI or ChatGPT, shared by every model.
// Pure code (no vscode import) so it can be tested.

export type SkillSource = "claude" | "agents" | "gpt" | "text";

export interface Skill {
  /** Short id, used as /name in the chat. */
  name: string;
  description: string;
  body: string;
  path: string;
  source: SkillSource;
  /** Project rules (AGENTS.md, CLAUDE.md, copilot-instructions...) apply to every request. */
  always: boolean;
  /** Longer details (reference.md next to SKILL.md), added when the budget allows or read with read_skill. */
  reference?: string;
}

/** Files that hold rules for the whole project rather than one skill. */
const RULE_FILES = new Set(["agents.md", "claude.md", "copilot-instructions.md", ".cursorrules", "gemini.md"]);

const slug = (s: string, max = 60) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max) || "skill";

function baseName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}
function parentName(path: string): string {
  const parts = path.split(/[\\/]/);
  return parts.length > 1 ? parts[parts.length - 2] : "";
}
function stem(file: string): string {
  return file.replace(/\.(md|markdown|txt|json|instructions\.md)$/i, "").replace(/\.instructions$/i, "");
}

/** Reads `---` YAML front matter (only simple `key: value` lines, enough for name/description). */
export function frontMatter(text: string): { meta: Record<string, string>; body: string } {
  const m = /^﻿?---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!m) return { meta: {}, body: text };
  const meta: Record<string, string> = {};
  let lastKey = "";
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    if (kv) {
      lastKey = kv[1].toLowerCase();
      meta[lastKey] = kv[2].replace(/^["']|["']$/g, "").replace(/^[>|]-?\s*$/, "").trim();
    } else if (lastKey && /^\s+\S/.test(line)) {
      meta[lastKey] = (meta[lastKey] + " " + line.trim()).trim();
    }
  }
  return { meta, body: text.slice(m[0].length) };
}

function firstLine(body: string): string {
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.replace(/^#+\s*/, "").trim();
    if (line) return line.slice(0, 200);
  }
  return "";
}

/** Turns one file into a skill, or undefined if it holds no usable instructions. */
export function parseSkill(path: string, text: string): Skill | undefined {
  const file = baseName(path);
  const lower = file.toLowerCase();

  if (lower.endsWith(".json")) {
    let data: any;
    try {
      data = JSON.parse(text);
    } catch {
      return undefined;
    }
    // ChatGPT custom GPT / OpenAI assistant exports and simple {name, description, instructions} files.
    const g = data?.gizmo?.display ? { ...data.gizmo.display, instructions: data.gizmo.instructions } : data;
    const body = [g?.instructions, g?.prompt, g?.system, g?.system_prompt].find((v) => typeof v === "string" && v.trim());
    if (!body) return undefined;
    const name = String(g.name ?? g.title ?? stem(file));
    return { name: slug(name), description: String(g.description ?? firstLine(body)), body: body.trim(), path, source: "gpt", always: false };
  }

  const { meta, body } = frontMatter(text);
  if (!body.trim()) return undefined;
  if (RULE_FILES.has(lower)) {
    return {
      name: slug(lower === "copilot-instructions.md" ? "copilot-instructions" : stem(file)),
      description: firstLine(body),
      body: body.trim(),
      path,
      source: "agents",
      always: true,
    };
  }
  const isSkillMd = lower === "skill.md";
  const name = meta.name || (isSkillMd ? parentName(path) : stem(file));
  return {
    name: slug(name),
    description: meta.description || firstLine(body),
    body: body.trim(),
    path,
    source: isSkillMd ? "claude" : /\.instructions\.md$/i.test(file) ? "gpt" : "text",
    always: /^(true|yes|always)$/i.test(meta.always ?? meta.alwaysapply ?? ""),
  };
}

/** Lowercase words without Vietnamese accents; short and common words are dropped. */
const STOP = new Set(
  "the and for with that this from into when what how are you your use using code file files skill skills cho cua cac nhung mot nay khi lam viec trong voi duoc khong toi ban hay can la va de".split(" "),
);
export function words(text: string): string[] {
  // No length cap here: long descriptions must match on all their words.
  return slug(text.replace(/[_./]/g, " "), 100_000)
    .split("-")
    .filter((w) => w.length > 2 && !STOP.has(w));
}

/** `/name` mentions typed in the question. */
export function mentionedSkills(question: string): string[] {
  return [...question.matchAll(/(?:^|\s)\/([A-Za-z0-9][\w-]*)/g)].map((m) => m[1].toLowerCase());
}

export function stripMentions(question: string, names: string[]): string {
  if (!names.length) return question;
  const set = new Set(names);
  return question.replace(/(^|\s)\/([A-Za-z0-9][\w-]*)/g, (all, pre, n) => (set.has(n.toLowerCase()) ? pre : all)).trim();
}

/**
 * Picks the skills for one request: rule files, skills named with /name, then the skills whose
 * name and description best match the question and the language.
 */
export function selectSkills(
  skills: Skill[],
  question: string,
  opts: { language?: string; auto?: boolean; maxAuto?: number } = {},
): { selected: Skill[]; mentioned: string[] } {
  const byName = new Map(skills.map((s) => [s.name, s]));
  const mentioned = mentionedSkills(question).filter((n) => byName.has(n));
  const chosen = new Map<string, Skill>();
  for (const s of skills) if (s.always) chosen.set(s.path, s);
  for (const n of mentioned) chosen.set(byName.get(n)!.path, byName.get(n)!);

  if (opts.auto !== false && !mentioned.length) {
    const q = new Set(words(question + " " + (opts.language ?? "")));
    const scored = skills
      .filter((s) => !s.always && !chosen.has(s.path))
      .map((s) => {
        const nameWords = words(s.name);
        const descWords = new Set(words(s.description));
        let score = 0;
        for (const w of nameWords) if (q.has(w)) score += 2;
        for (const w of descWords) if (q.has(w)) score += 1;
        return { s, score };
      })
      .filter((x) => x.score >= 2)
      .sort((a, b) => b.score - a.score)
      .slice(0, opts.maxAuto ?? 2);
    for (const x of scored) chosen.set(x.s.path, x.s);
  }
  return { selected: [...chosen.values()], mentioned };
}

/** Builds the system-prompt block for the selected skills within a token budget (~4 chars/token). */
export function renderSkills(selected: Skill[], maxTokens: number, opts: { canReadMore?: boolean } = {}): string {
  if (!selected.length || maxTokens <= 0) return "";
  let left = maxTokens * 4;
  const parts: string[] = [];
  // 1. The short body of every selected skill.
  for (const s of selected) {
    const head = `### Skill: ${s.name}${s.description ? ` — ${s.description}` : ""}\n`;
    if (left < head.length + 200) break;
    let body = s.body;
    const room = left - head.length;
    if (body.length > room) body = body.slice(0, room - 40) + "\n[...skill truncated]";
    parts.push(head + body);
    left -= head.length + body.length;
  }
  // 2. Details (reference.md) while room is left; otherwise say how to read them.
  for (let i = 0; i < parts.length; i++) {
    const s = selected[i];
    if (!s.reference) continue;
    const more = opts.canReadMore ? `\n(More details: read_skill with name "${s.name}".)` : "";
    if (left > 800) {
      let ref = s.reference.trim();
      const room = left - 60;
      const cut = ref.length > room;
      if (cut) ref = ref.slice(0, room - 40) + "\n[...details cut]";
      parts[i] += `\n\n#### Details\n${ref}${cut ? more : ""}`;
      left -= ref.length + 20;
    } else parts[i] += more;
  }
  if (!parts.length) return "";
  return (
    "The user keeps these skills (instructions) for you. Follow them when they apply to the request; " +
    "the user's own message wins if they disagree.\n\n" +
    parts.join("\n\n")
  );
}
