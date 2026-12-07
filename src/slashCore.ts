// Slash commands typed at the start of a chat message. Pure helpers.

export interface SlashCommand {
  name: string;
  description: string;
  /** Built-in, or loaded from a .md file. */
  builtin: boolean;
  /** Custom commands: prompt template ($ARGUMENTS is replaced), and the permission to run it with. */
  prompt?: string;
  permission?: "ask" | "plan" | "manual" | "auto";
}

/** `/name rest of the text` → { name, args }, or undefined if the message is not a command. */
export function parseSlash(text: string): { name: string; args: string } | undefined {
  const m = /^\s*\/([A-Za-z0-9][\w-]*)(?:\s+([\s\S]*))?$/.exec(text);
  return m ? { name: m[1].toLowerCase(), args: (m[2] ?? "").trim() } : undefined;
}

/** Fills a custom command's prompt. Without $ARGUMENTS, the arguments are added at the end. */
export function fillPrompt(template: string, args: string): string {
  if (template.includes("$ARGUMENTS")) return template.split("$ARGUMENTS").join(args);
  return args ? `${template.trim()}\n\n${args}` : template.trim();
}

/** Reads a custom command file: optional front matter (description, permission) + prompt body. */
export function parseCommandFile(name: string, text: string): SlashCommand | undefined {
  const fm = /^﻿?---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  const meta: Record<string, string> = {};
  if (fm) for (const line of fm[1].split(/\r?\n/)) {
    const kv = /^([\w-]+):\s*(.*)$/.exec(line);
    if (kv) meta[kv[1].toLowerCase()] = kv[2].replace(/^["']|["']$/g, "").trim();
  }
  const body = (fm ? text.slice(fm[0].length) : text).trim();
  if (!body) return undefined;
  const perm = meta.permission?.toLowerCase();
  return {
    name: name.toLowerCase().replace(/[^a-z0-9-]+/g, "-"),
    description: meta.description || body.split("\n")[0].replace(/^#+\s*/, "").slice(0, 100),
    builtin: false,
    prompt: body,
    permission: perm === "ask" || perm === "plan" || perm === "manual" || perm === "auto" ? perm : undefined,
  };
}

/** Prompt used by /init to write AGENTS.md. */
export const INIT_PROMPT = `Create (or update) AGENTS.md at the project root: the guide every AI agent reads with each request, so keep it short (300-600 tokens, at most ~70 lines) and true.
Gather facts first, do not guess: README, package/build files (package.json, CMakeLists.txt, Makefile, pyproject.toml), CI config, repo_map for the layout, one or two main source files for style. Run the test command once to check it.
Sections, in this order:
1. Title and 1-3 lines: what the project is.
2. Commands: install, build, test (all and one file), lint, run/flash, package - exact and copy-paste ready.
3. Layout: main folders/files, one line each.
4. Conventions: rules not obvious from linters (style, where tests go, naming, error handling, translations).
5. Do not: generated files, secrets, dangerous or release commands.
Use short imperative bullets with real paths. If AGENTS.md exists, keep what is still true and fix the rest.`;

/** Prompt used by /review on the current git changes. */
export const REVIEW_PROMPT = `Review these uncommitted changes like a careful senior engineer.
List real problems first (bugs, missing edge cases, security, breaking changes), each with file and line, then smaller suggestions. Say clearly if it looks good to commit.`;
