// /audit: checks agent instructions (AGENTS.md, CLAUDE.md, skills, commands) for patterns that cost
// tokens or quality with current models. Pure rules, no vscode import.

export interface AuditFinding {
  file: string;
  line: number;
  rule: string;
  text: string;
  advice: string;
}

export interface AuditFile {
  path: string;
  text: string;
  kind: "rules" | "skill" | "command";
}

const RULES: { id: string; re: RegExp; advice: string; kinds?: AuditFile["kind"][] }[] = [
  {
    id: "booster",
    re: /\b(IMPORTANT|CRITICAL|MUST|NEVER|ALWAYS|DO NOT|YOU MUST|MANDATORY)\b|!!+|\*\*\s*(important|critical|warning)\s*[:!]?\s*\*\*/,
    advice: "Emphasis words do not make models follow a rule better; they cost tokens and make other rules look less important. State the rule plainly; keep emphasis only for real hard limits (security, safety).",
  },
  {
    id: "verify-every-step",
    re: /\b(after|before) (each|every) (step|change|edit|file|tool call)\b.*\b(verify|check|test|review|re-?read|confirm)|\b(verify|check|test|review|re-?read|confirm)\w*\b.*\b(after|before) (each|every) (step|change|edit|file|tool call)\b/i,
    advice: "Checking after every step costs time and tokens without better results. Define when the task is done (build passes, tests pass) and check once at the end.",
  },
  {
    id: "forced-subagents",
    re: /\b(always|every task|for every|each task)\b.*\b(sub-?agents?|reviewer agent|second agent)\b|\b(sub-?agents?)\b.*\b(always|for every|each)\b/i,
    advice: "Forcing sub-agents or a reviewer agent for every task raises cost a lot. Let the agent split work only when a task really needs it.",
  },
  {
    id: "forced-thinking",
    re: /think step[- ]by[- ]step|<thinking>|<scratchpad>|brainstorm tags?|use the think tool|before answering,? (always )?think/i,
    advice: "Current models reason on their own; forced thinking formats add tokens. Remove them (use the model's effort/thinking setting instead).",
  },
  {
    id: "low-budget",
    re: /\b(max(imum)?|at most|limit|under|no more than)\b[^.\n]{0,30}\b([1-4]\s?k|[1-4],?\d{3})\s*tokens?\b/i,
    advice: "A very small token budget makes agents stop before the task is done. Save tokens by sending less context, not by cutting the answer budget.",
  },
];

const NUMBERED = /^\s*(\d+)[.)]\s+\S/;

/** Findings for one file. */
export function auditFile(f: AuditFile): AuditFinding[] {
  const out: AuditFinding[] = [];
  const lines = f.text.split(/\r?\n/);
  let inCode = false;
  let longestRun = 0;
  let run = 0;
  let runStart = 0;
  lines.forEach((l, i) => {
    if (/^\s*```/.test(l)) inCode = !inCode;
    if (inCode) return;
    for (const r of RULES) {
      if (r.kinds && !r.kinds.includes(f.kind)) continue;
      if (r.re.test(l)) out.push({ file: f.path, line: i + 1, rule: r.id, text: l.trim().slice(0, 140), advice: r.advice });
    }
    const m = NUMBERED.exec(l);
    if (m) {
      if (Number(m[1]) === 1) {
        run = 1;
        runStart = i + 1;
      } else run++;
      if (run > longestRun) longestRun = run;
      if (run === 11) {
        out.push({
          file: f.path,
          line: runStart,
          rule: "fixed-process",
          text: `numbered procedure with more than 10 steps`,
          advice: "Long fixed procedures keep strong models from better approaches. Keep goal, context, conventions and done criteria; for small local models keep at most 5-7 short steps.",
        });
      }
    }
  });
  const size = f.text.length;
  const limit = f.kind === "rules" ? 6000 : f.kind === "skill" ? 5000 : 3000;
  if (size > limit) {
    out.push({
      file: f.path,
      line: 1,
      rule: "too-long",
      text: `${size} characters (~${Math.round(size / 4)} tokens)`,
      advice:
        f.kind === "rules"
          ? "This file is sent with every request. Keep it to what is not obvious from the code: commands, layout, conventions, do-nots, done criteria (300-600 tokens)."
          : "Long skills crowd out the code in a small model's context. Keep SKILL.md short and move details to reference.md (read on demand).",
    });
  }
  if (f.kind === "skill") {
    const desc = /^---[\s\S]*?\ndescription:\s*(.*)\n[\s\S]*?---/m.exec(f.text)?.[1]?.trim() ?? "";
    if (desc.length < 30) {
      out.push({ file: f.path, line: 1, rule: "weak-description", text: desc || "(no description)", advice: "Skills are picked by their description: say what it does and when to use it, with the words users type (also in Vietnamese)." });
    }
  }
  if (f.kind === "rules" && size > 400 && !/\b(done|definition of done|complete when|tests? pass|build pass)/i.test(f.text)) {
    out.push({ file: f.path, line: 1, rule: "no-done-criteria", text: "no done criteria found", advice: "Say when a task is finished (e.g. 'build passes and the tests of the changed module pass'), so the agent checks once at the end." });
  }
  return out;
}

/** Report in Markdown, grouped by rule, with counts. */
export function auditReport(files: AuditFile[], maxPerRule = 8): string {
  const all = files.flatMap(auditFile);
  if (!all.length) return `No anti-patterns found in ${files.length} files.`;
  const by = new Map<string, AuditFinding[]>();
  for (const f of all) by.set(f.rule, [...(by.get(f.rule) ?? []), f]);
  const parts = [`**${all.length} findings in ${new Set(all.map((f) => f.file)).size} of ${files.length} files**`, ""];
  for (const [rule, list] of [...by.entries()].sort((a, b) => b[1].length - a[1].length)) {
    parts.push(`**${rule}** (${list.length}): ${list[0].advice}`);
    for (const f of list.slice(0, maxPerRule)) parts.push(`- \`${f.file}:${f.line}\` ${f.text.replace(/`/g, "'")}`);
    if (list.length > maxPerRule) parts.push(`- … ${list.length - maxPerRule} more`);
    parts.push("");
  }
  return parts.join("\n");
}
