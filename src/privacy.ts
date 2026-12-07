import { t } from "./i18n";

/** Keeps sensitive code away from online AI: .aiignore patterns and secret detection. */

export const DEFAULT_PATTERNS = [".env", ".env.*", "**/*.pem", "**/*.key", "**/id_rsa*", "**/secrets/**", "**/*.p12", "**/*.keystore"];

/** Converts a gitignore-style glob to a RegExp matched against a workspace-relative path. */
export function globToRegExp(glob: string): RegExp {
  let g = glob.trim();
  const anchored = g.startsWith("/");
  if (anchored) g = g.slice(1);
  if (g.endsWith("/")) g += "**";
  let re = "";
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === "*") {
      if (g[i + 1] === "*") {
        re += g[i + 2] === "/" ? "(?:.*/)?" : ".*";
        i += g[i + 2] === "/" ? 2 : 1;
      } else re += "[^/]*";
    } else if (c === "?") re += "[^/]";
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  // A pattern without "/" matches the name in any folder, like .gitignore.
  const prefix = anchored || glob.includes("/") ? "^" : "^(?:.*/)?";
  return new RegExp(prefix + re + "(?:/.*)?$");
}

export function parseIgnoreFile(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));
}

export function isIgnored(relPath: string, patterns: string[]): boolean {
  const p = relPath.replace(/\\/g, "/");
  let ignored = false;
  for (const raw of patterns) {
    const negate = raw.startsWith("!");
    if (globToRegExp(negate ? raw.slice(1) : raw).test(p)) ignored = !negate;
  }
  return ignored;
}

interface SecretRule {
  name: string;
  re: RegExp;
}

const SECRET_RULES: SecretRule[] = [
  { name: "Anthropic API key", re: /sk-ant-[A-Za-z0-9_-]{20,}/g },
  { name: "OpenAI API key", re: /sk-(?:proj-)?[A-Za-z0-9_-]{32,}/g },
  { name: "AWS access key", re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { name: "GitHub token", re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36}\b|github_pat_[A-Za-z0-9_]{50,}/g },
  { name: "Google API key", re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { name: "Slack token", re: /\bxox[abprs]-[A-Za-z0-9-]{10,}/g },
  { name: "Private key", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g },
  { name: "JWT", re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g },
  { name: "Connection string with password", re: /\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@]+:[^\s@/]{3,}@[^\s]+/gi },
  {
    name: "Hard-coded password / secret",
    re: /\b(?:password|passwd|pwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token)\b\s*[:=]\s*["'][^"'\s]{6,}["']/gi,
  },
];

export interface SecretFinding {
  name: string;
  count: number;
}

export function findSecrets(text: string): SecretFinding[] {
  const out: SecretFinding[] = [];
  for (const rule of SECRET_RULES) {
    const n = text.match(rule.re)?.length ?? 0;
    if (n) out.push({ name: t(rule.name), count: n });
  }
  return out;
}

export function redactSecrets(text: string): string {
  let out = text;
  for (const rule of SECRET_RULES) out = out.replace(rule.re, `[REDACTED: ${rule.name}]`);
  return out;
}
