/**
 * Tiny translation layer. Source strings are English; the extension plugs in vscode.l10n.t,
 * which looks them up in l10n/bundle.l10n.<lang>.json (Vietnamese ships with the extension).
 * Modules that run outside VS Code (tests) fall back to plain English formatting.
 */
export type Translate = (message: string, ...args: Array<string | number | boolean>) => string;

const format: Translate = (m, ...a) => m.replace(/\{(\d+)\}/g, (_, i) => String(a[Number(i)] ?? ""));
let impl: Translate = format;

export function setTranslator(fn: Translate): void {
  impl = fn;
}

export const t: Translate = (m, ...a) => impl(m, ...a);

/** Language the AI should answer in. */
export type AnswerLang = "en" | "vi";
