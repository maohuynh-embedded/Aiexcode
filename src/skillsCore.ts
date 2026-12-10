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
  /** Scope (front matter `languages`, `globs`, `applyTo`, `paths`): VS Code language ids and file globs. */
  languages?: string[];
  globs?: string[];
  /** Front matter `requires`: picked automatically only when the question or the project names one of these (e.g. a commercial tool). */
  requires?: string[];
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
  const languages = parseList(meta.languages ?? meta.language ?? meta.langs).map(normLang);
  const globs = parseList(meta.globs ?? meta.applyto ?? meta.paths ?? meta.files).filter((g) => g !== "**" && g !== "**/*");
  const requires = parseList(meta.requires).map((x) => slug(x));
  return {
    ...(languages.length ? { languages } : {}),
    ...(requires.length ? { requires } : {}),
    ...(globs.length ? { globs } : {}),
    name: slug(name),
    description: meta.description || firstLine(body),
    body: body.trim(),
    path,
    source: isSkillMd ? "claude" : /\.instructions\.md$/i.test(file) ? "gpt" : "text",
    always: /^(true|yes|always)$/i.test(meta.always ?? meta.alwaysapply ?? ""),
  };
}

/** `[a, b]`, `a, b`, `"a" "b"` or YAML `- a - b` (folded by frontMatter) as a list. */
export function parseList(v: string | undefined): string[] {
  if (!v) return [];
  return v
    .replace(/^\[|\]$/g, "")
    .split(/[,\s]+/)
    .map((x) => x.replace(/^["']|["']$/g, "").trim())
    .filter((x) => x && x !== "-");
}

const LANG_ALIASES: Record<string, string> = {
  rs: "rust", "c++": "cpp", cxx: "cpp", cc: "cpp", hpp: "cpp", h: "c", py: "python", ts: "typescript", tsx: "typescriptreact",
  js: "javascript", jsx: "javascriptreact", "c#": "csharp", cs: "csharp", sh: "shellscript", bash: "shellscript", shell: "shellscript",
  ps1: "powershell", batch: "bat", cmd: "bat", golang: "go", kt: "kotlin", md: "markdown", yml: "yaml",
};
export function normLang(l: string): string {
  const x = l.toLowerCase().trim();
  return LANG_ALIASES[x] ?? x;
}

/** Languages in the same family (a C skill also fits C++, TypeScript fits JavaScript...). */
function sameFamily(a: string, b: string): boolean {
  const fam = (x: string) =>
    ({ c: "c", cpp: "c", "objective-c": "c", typescript: "js", typescriptreact: "js", javascript: "js", javascriptreact: "js" })[x] ?? x;
  return fam(a) === fam(b);
}

/** Simple glob → RegExp: `**`, `*`, `?`, `{a,b}`. A glob without "/" matches the file name anywhere. */
export function globToRegExp(glob: string): RegExp {
  let g = glob.trim().replace(/^\.\//, "");
  if (!g.includes("/")) g = "**/" + g;
  let re = "";
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === "*" && g[i + 1] === "*") {
      re += g[i + 2] === "/" ? "(?:.*/)?" : ".*";
      i += g[i + 2] === "/" ? 2 : 1;
    } else if (c === "*") re += "[^/]*";
    else if (c === "?") re += "[^/]";
    else if (c === "{") {
      const end = g.indexOf("}", i);
      re += "(?:" + g.slice(i + 1, end).split(",").map((x) => x.replace(/[.+^$()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*")).join("|") + ")";
      i = end;
    } else re += c.replace(/[.+^$()|[\]\\]/g, "\\$&");
  }
  return new RegExp("^" + re + "$", "i");
}

/** Code languages: when the open file is one of them, it decides the scope; otherwise the project's languages do. */
const PROSE = new Set(["markdown", "plaintext", "json", "jsonc", "yaml", "toml", "ini", "log", "xml", "html", "csv"]);

/**
 * Whether a scoped skill fits the context. Unscoped skills always fit. With no known language and
 * no file, everything fits (nothing to filter on).
 */
export function skillInScope(s: Skill, ctx: { languages: string[]; files: string[] }): boolean {
  if (!s.languages?.length && !s.globs?.length) return true;
  if (!ctx.languages.length && !ctx.files.length) return true;
  if (s.languages?.some((l) => ctx.languages.some((c) => l === c || sameFamily(l, c)))) return true;
  if (s.globs?.length && ctx.files.some((f) => s.globs!.some((g) => globToRegExp(g).test(f.replace(/\\/g, "/"))))) return true;
  return false;
}

/** Languages of the context: the open file's when it is code, else the project's (from marker files). */
export function contextLanguages(fileLanguage: string | undefined, projectLanguages: string[]): string[] {
  const f = fileLanguage ? normLang(fileLanguage) : undefined;
  if (f && !PROSE.has(f)) return [f];
  return projectLanguages.map(normLang);
}

/** Project languages from marker files at the root (Cargo.toml → rust, CMakeLists.txt → c/cpp...). */
export function projectLanguagesFrom(files: string[]): string[] {
  const has = (re: RegExp) => files.some((f) => re.test(f));
  const out: string[] = [];
  if (has(/(^|\/)Cargo\.toml$/)) out.push("rust");
  if (has(/(^|\/)(CMakeLists\.txt|Makefile|.*\.(c|h|cpp|hpp|ioc|uvprojx|ewp))$/i)) out.push("c", "cpp");
  if (has(/(^|\/)(pyproject\.toml|requirements\.txt|setup\.py|Pipfile)$/)) out.push("python");
  if (has(/(^|\/)(package\.json|tsconfig\.json)$/)) out.push("typescript", "javascript");
  if (has(/(^|\/)go\.mod$/)) out.push("go");
  if (has(/(^|\/)(pom\.xml|build\.gradle(\.kts)?)$/)) out.push("java", "kotlin");
  if (has(/\.(csproj|sln)$/)) out.push("csharp");
  return Array.from(new Set(out));
}

/** Lowercase words without Vietnamese accents; short and common words are dropped. */
const STOP = new Set(
  "the and for with that this from into when what how are you your use using code file files skill skills cho cua cac nhung mot nay khi lam viec trong voi duoc khong toi ban hay can la va de".split(" "),
);
export function words(text: string): string[] {
  // Abbreviations engineers type: UT / IT / ST (unit, integration, system test), Vietnamese "kiểm thử".
  const expanded = text
    .replace(/\bUTs?\b/g, " unit test ")
    .replace(/\bITs?\b/g, " integration test ")
    .replace(/\bSTs?\b/g, " system test ")
    .replace(/ki[eể]m th[uử]/gi, " test ");
  // No length cap here: long descriptions must match on all their words. Plural "s" is dropped (tests → test).
  return slug(expanded.replace(/[_./]/g, " "), 100_000)
    .split("-")
    .map((w) => (w.length > 4 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w))
    .filter((w) => w.length > 2 && !STOP.has(w));
}

/** Cosine similarity from which a skill is picked by meaning alone (normalized embeddings). */
export const SEMANTIC_MIN = 0.6;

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
  opts: {
    language?: string;
    auto?: boolean;
    maxAuto?: number;
    /** Languages of the context (see contextLanguages); scoped skills outside them are skipped. */
    languages?: string[];
    /** Files of the context (open file, @mentions), for `globs`. */
    files?: string[];
    /** Similarity (0..1) of each skill's description to the question, by skill path (embeddings). */
    semantic?: Map<string, number>;
    /** Tools found in the project (see projectToolsFrom): skills for them get a bonus, `requires` is met. */
    tools?: string[];
  } = {},
): { selected: Skill[]; mentioned: string[] } {
  const byName = new Map(skills.map((s) => [s.name, s]));
  const mentioned = mentionedSkills(question).filter((n) => byName.has(n));
  const chosen = new Map<string, Skill>();
  for (const s of skills) if (s.always) chosen.set(s.path, s);
  for (const n of mentioned) chosen.set(byName.get(n)!.path, byName.get(n)!);

  if (opts.auto !== false && !mentioned.length) {
    // The language is no longer a keyword of the question: scope filters by language instead.
    const q = new Set(words(question));
    const tools = new Set((opts.tools ?? []).map((x) => slug(x)));
    const ctx = { languages: opts.languages ?? (opts.language ? contextLanguages(opts.language, []) : []), files: opts.files ?? [] };
    const scored = skills
      .filter((s) => !s.always && !chosen.has(s.path) && skillInScope(s, ctx))
      .filter((s) => !s.requires?.length || s.requires.some((r) => q.has(r) || tools.has(r)))
      .map((s) => {
        const nameWords = words(s.name);
        const descWords = new Set(words(s.description));
        let score = 0;
        for (const w of nameWords) if (q.has(w)) score += 2;
        for (const w of descWords) if (q.has(w)) score += 1;
        const keyword = score;
        // The project's own test/build tool: its skill wins over other tools for the same kind of work.
        if (keyword > 0 && [...words(s.name), ...(s.requires ?? [])].some((w) => tools.has(w))) score += 3;
        // A skill made for this language wins over a general one with the same score.
        if (keyword > 0 && (s.languages?.length || s.globs?.length)) score += 1;
        const sim = opts.semantic?.get(s.path);
        const semanticHit = sim !== undefined && sim >= SEMANTIC_MIN;
        if (sim !== undefined) score += Math.max(0, sim - 0.3) * 10;
        return { s, score, ok: keyword >= 2 || semanticHit };
      })
      .filter((x) => x.ok)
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

/** Test and build tools a project uses, from its file names and a few file contents (CMakeLists, package.json...). */
export function projectToolsFrom(paths: string[], contents: Record<string, string> = {}): string[] {
  const out = new Set<string>();
  const has = (re: RegExp) => paths.some((p) => re.test(p));
  const text = Object.values(contents).join("\n");
  if (has(/(^|\/)project\.yml$/) || /ceedling/i.test(text)) out.add("ceedling").add("unity");
  if (/gtest|googletest|GTest::/i.test(text)) out.add("googletest").add("gtest");
  if (/catch2/i.test(text)) out.add("catch2");
  if (/cpputest/i.test(text) || has(/AllTests\.cpp$/)) out.add("cpputest");
  if (/"vitest"/.test(text)) out.add("vitest");
  if (/"jest"/.test(text)) out.add("jest");
  if (/pytest/i.test(text) || has(/(^|\/)(conftest\.py|pytest\.ini)$/)) out.add("pytest");
  if (has(/\.tst$/) || has(/(^|\/)vectorcast\b/i) || /vectorcast|clicast/i.test(text)) out.add("vectorcast");
  if (has(/(^|\/)cantata\b/i) || /cantata/i.test(text)) out.add("cantata");
  if (has(/\.tmb$/) || /\btessy\b/i.test(text)) out.add("tessy");
  if (/\bldra\b|tbrun/i.test(text)) out.add("ldra");
  if (/parasoft|cpptest/i.test(text)) out.add("parasoft");
  return [...out];
}
