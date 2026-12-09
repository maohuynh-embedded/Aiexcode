import * as vscode from "vscode";
import { t } from "./i18n";
import {
  afterDescribingComment, buildFimContext, cleanCompletion, CompletionCache, contextHeader, definitionSnippet, identifiersToLookUp,
  importTargets, opensBlock, pickInlineModel, similarSnippets, Snippet, trimToBlock,
} from "./inlineCore";
import { outline } from "./repoMapCore";
import { LocalCandidate } from "./router";

export { pickInlineModel };

function cfg() {
  return vscode.workspace.getConfiguration("localAiRouter.inlineSuggest");
}

interface Attempt {
  text?: string;
  raw?: string;
  model?: string;
  fim?: boolean;
  ms?: number;
  skipped?: string;
  context?: string[];
}

const withTimeout = <T>(p: Thenable<T>, ms: number): Promise<T | undefined> =>
  Promise.race([Promise.resolve(p).catch(() => undefined), new Promise<undefined>((r) => setTimeout(() => r(undefined), ms))]);

/**
 * Project context for suggestions, like Continue: definitions of the symbols used near the cursor
 * (from the language server), signatures of included/imported files, and similar code from recent files.
 */
class ProjectContext implements vscode.Disposable {
  private recent: vscode.Uri[] = [];
  private outlines = new Map<string, { version: number; text: string }>();
  private readonly subs: vscode.Disposable[] = [];

  constructor() {
    const touch = (d?: vscode.TextDocument) => {
      if (!d || d.uri.scheme !== "file") return;
      this.recent = [d.uri, ...this.recent.filter((u) => u.toString() !== d.uri.toString())].slice(0, 12);
    };
    touch(vscode.window.activeTextEditor?.document);
    this.subs.push(vscode.window.onDidChangeActiveTextEditor((e) => touch(e?.document)));
  }

  dispose() {
    this.subs.forEach((d) => d.dispose());
  }

  async snippets(doc: vscode.TextDocument, pos: vscode.Position, budgetMs: number): Promise<Snippet[]> {
    const rel = (u: vscode.Uri) => vscode.workspace.asRelativePath(u, false);
    const [defs, imports] = await Promise.all([this.definitions(doc, pos, budgetMs), this.imports(doc)]);
    const window = doc.getText(new vscode.Range(Math.max(0, pos.line - 20), 0, pos.line, pos.character));
    const others = this.recent.filter((u) => u.toString() !== doc.uri.toString()).slice(0, 6);
    const files: { path: string; text: string }[] = [];
    for (const u of others) {
      const d = vscode.workspace.textDocuments.find((x) => x.uri.toString() === u.toString());
      if (d && d.getText().length < 200_000) files.push({ path: rel(u), text: d.getText() });
    }
    return [...defs, ...imports, ...similarSnippets(window, files)];
  }

  /** Definitions (signatures and comments) of identifiers on the cursor line and the 3 lines before it. */
  private async definitions(doc: vscode.TextDocument, pos: vscode.Position, budgetMs: number): Promise<Snippet[]> {
    const lines = [];
    for (let l = Math.max(0, pos.line - 3); l <= pos.line; l++) lines.push({ text: l === pos.line ? doc.lineAt(l).text.slice(0, pos.character) : doc.lineAt(l).text, line: l });
    const ids = identifiersToLookUp(lines, 6);
    const results = await Promise.all(
      ids.map((id) =>
        withTimeout(
          vscode.commands.executeCommand<(vscode.Location | vscode.LocationLink)[]>("vscode.executeDefinitionProvider", doc.uri, new vscode.Position(id.line, id.col + 1)),
          budgetMs,
        ),
      ),
    );
    const out: Snippet[] = [];
    const seen = new Set<string>();
    for (const res of results) {
      const loc = res?.[0];
      if (!loc) continue;
      const uri = "targetUri" in loc ? loc.targetUri : loc.uri;
      const range = "targetUri" in loc ? (loc.targetSelectionRange ?? loc.targetRange) : loc.range;
      // Definitions in the visible part of this file are already in the prompt.
      if (uri.toString() === doc.uri.toString() && Math.abs(range.start.line - pos.line) < 80) continue;
      const key = `${uri.toString()}:${range.start.line}`;
      if (seen.has(key)) continue;
      seen.add(key);
      try {
        const d = await vscode.workspace.openTextDocument(uri);
        const text = definitionSnippet(d.getText().split("\n"), range.start.line);
        if (text.trim()) out.push({ path: vscode.workspace.asRelativePath(uri, false), text, kind: "definition" });
      } catch {
        // unreadable
      }
    }
    return out;
  }

  /** Signatures of files the current file includes or imports (headers of a C project, local modules). */
  private async imports(doc: vscode.TextDocument): Promise<Snippet[]> {
    const targets = importTargets(doc.languageId, doc.getText(new vscode.Range(0, 0, Math.min(doc.lineCount, 200), 0)), 6);
    const out: Snippet[] = [];
    const dir = vscode.Uri.joinPath(doc.uri, "..");
    for (const t of targets) {
      const uri = await this.resolveImport(dir, t, doc.languageId);
      if (!uri) continue;
      const key = uri.toString();
      try {
        const d = await vscode.workspace.openTextDocument(uri);
        let cached = this.outlines.get(key);
        if (!cached || cached.version !== d.version) {
          cached = { version: d.version, text: outline(uri.path, d.getText(), 30).map((l) => l.replace(/^\s*\d+:\s*/, "")).join("\n") };
          this.outlines.set(key, cached);
        }
        if (cached.text) out.push({ path: vscode.workspace.asRelativePath(uri, false), text: cached.text, kind: "import" });
      } catch {
        // missing
      }
    }
    return out;
  }

  private async resolveImport(dir: vscode.Uri, target: string, lang: string): Promise<vscode.Uri | undefined> {
    const exists = async (u: vscode.Uri) => {
      try {
        return (await vscode.workspace.fs.stat(u)).type & vscode.FileType.File ? u : undefined;
      } catch {
        return undefined;
      }
    };
    if (/\.(h|hpp|hh|hxx)$/i.test(target)) {
      const near = await exists(vscode.Uri.joinPath(dir, target));
      if (near) return near;
      const found = await vscode.workspace.findFiles(`**/${target.split("/").pop()}`, "**/{node_modules,.git,build,out}/**", 1);
      return found[0];
    }
    if (lang === "python") {
      const dots = target.match(/^\.*/)![0].length;
      let base = dir;
      for (let i = 1; i < dots; i++) base = vscode.Uri.joinPath(base, "..");
      const mod = target.slice(dots).replace(/\./g, "/");
      if (!dots) return undefined;
      return (await exists(vscode.Uri.joinPath(base, mod + ".py"))) ?? (await exists(vscode.Uri.joinPath(base, mod, "__init__.py")));
    }
    if (target.startsWith("crate::")) return undefined;
    for (const ext of ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", "/index.ts", "/index.js"]) {
      const u = await exists(vscode.Uri.joinPath(dir, target + ext));
      if (u) return u;
    }
    return undefined;
  }
}

export class LocalInlineProvider implements vscode.InlineCompletionItemProvider, vscode.Disposable {
  private lastError = 0;
  private readonly project = new ProjectContext();
  private readonly cache = new CompletionCache();

  constructor(
    private readonly candidates: () => LocalCandidate[],
    private readonly log: vscode.OutputChannel,
  ) {}

  dispose() {
    this.project.dispose();
  }

  /** One suggestion at a position. Shared by the provider and the diagnose command. */
  async suggest(doc: vscode.TextDocument, pos: vscode.Position, signal: AbortSignal): Promise<Attempt> {
    const c = cfg();
    const target = pickInlineModel(this.candidates(), c.get<string>("model") || undefined);
    if (!target) return { skipped: t("no local model") };
    const fim = target.profile.fim && typeof target.provider.complete === "function";
    if (!fim && !c.get<boolean>("allowChatModels", true)) return { skipped: t("model {0} has no FIM support and chat models are not allowed", target.profile.modelId) };

    const before = doc.getText(new vscode.Range(0, 0, pos.line, pos.character));
    const after = doc.getText(new vscode.Range(pos, doc.lineAt(doc.lineCount - 1).range.end));
    const fimCtx = buildFimContext(before, after);
    const suffix = fimCtx.suffix;
    let prefix = fimCtx.prefix;
    if (!prefix.trim()) return { skipped: t("empty file") };

    // Project context: path and language header, plus definitions, imports and similar code as comments.
    const relPath = doc.uri.scheme === "file" ? vscode.workspace.asRelativePath(doc.uri, false) : doc.fileName;
    let snippets: Snippet[] = [];
    if (c.get<boolean>("projectContext", true)) {
      snippets = await this.project.snippets(doc, pos, 250);
      if (signal.aborted) return { skipped: t("cancelled") };
    }
    prefix = contextHeader(doc.languageId, relPath, snippets, c.get<number>("contextChars", 3000)) + prefix;

    const linePrefix = doc.lineAt(pos.line).text.slice(0, pos.character);
    const prevLine = pos.line > 0 ? doc.lineAt(pos.line - 1).text : "";
    const block = opensBlock(linePrefix, prevLine) || afterDescribingComment(linePrefix, prevLine);
    const maxTokens = c.get<number>("maxTokens", 64) * (block ? 3 : 1);
    const maxLines = block ? Math.max(c.get<number>("maxLines", 8), 25) : c.get<number>("maxLines", 8);

    const started = Date.now();
    let raw: string;
    if (fim) {
      raw = await target.provider.complete!(target.profile.modelId, prefix, suffix, { signal, maxTokens, stop: ["\n\n\n"] });
    } else {
      const res = await target.provider.chat(
        target.profile.modelId,
        [
          {
            role: "system",
            content:
              "You are a code completion engine. Reply with ONLY the code to insert at <CURSOR>, no explanation, no code fences. " +
              "Reuse the names, helpers, types and test style that already exist in the file and in the project context (the commented lines at the top are from other files of the project). " +
              `Language: ${doc.languageId}. Follow the conventions of this language and of the file.`,
          },
          { role: "user", content: `${prefix}<CURSOR>${suffix}` },
        ],
        { signal, maxTokens, noThinking: Boolean(target.profile.thinking) },
      );
      raw = res.text;
    }
    const text = trimToBlock(cleanCompletion(raw, suffix, maxLines), doc.languageId, linePrefix);
    return { raw, text, model: target.profile.modelId, fim, ms: Date.now() - started, context: snippets.map((x) => `${x.kind}: ${x.path}`) };
  }

  async provideInlineCompletionItems(
    doc: vscode.TextDocument,
    pos: vscode.Position,
    _ctx: vscode.InlineCompletionContext,
    token: vscode.CancellationToken,
  ): Promise<vscode.InlineCompletionItem[] | undefined> {
    const c = cfg();
    if (!c.get<boolean>("enabled", true)) return;
    if (doc.uri.scheme !== "file" && doc.uri.scheme !== "untitled") return;

    // Typing the start of the last suggestion: show the rest without calling the model again.
    const cacheKey = doc.uri.toString();
    const head = doc.getText(new vscode.Range(Math.max(0, pos.line - 30), 0, pos.line, pos.character));
    const cached = this.cache.get(cacheKey, head);
    if (cached) return [new vscode.InlineCompletionItem(cached, new vscode.Range(pos, pos))];

    await new Promise((r) => setTimeout(r, c.get<number>("debounceMs", 300)));
    if (token.isCancellationRequested) return;

    const ctrl = new AbortController();
    const sub = token.onCancellationRequested(() => ctrl.abort());
    try {
      const a = await this.suggest(doc, pos, ctrl.signal);
      if (c.get<boolean>("debugLog", false)) {
        this.log.appendLine(
          a.skipped
            ? `[inline] ${t("skipped")}: ${a.skipped}`
            : `[inline] ${a.model} (${a.fim ? "FIM" : "chat"}) ${a.ms} ms → ${JSON.stringify((a.text ?? "").slice(0, 120))}`,
        );
      }
      if (!a.text?.trim()) return;
      this.cache.set(cacheKey, head, a.text);
      if (token.isCancellationRequested) return;
      return [new vscode.InlineCompletionItem(a.text, new vscode.Range(pos, pos))];
    } catch (err) {
      if (!(err instanceof Error && err.name === "AbortError") && Date.now() - this.lastError > 60000) {
        this.lastError = Date.now();
        this.log.appendLine(t("Inline suggestion failed ({0}): {1}", "", err instanceof Error ? err.message : String(err)));
      }
      return;
    } finally {
      sub.dispose();
    }
  }

  /** Runs one suggestion at the cursor and shows every step, to find out why nothing appears. */
  async diagnose(): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    this.log.show(true);
    this.log.appendLine(`\n━━ ${t("Inline suggestion check")} ━━`);
    const editorSetting = vscode.workspace.getConfiguration("editor").get<boolean>("inlineSuggest.enabled", true);
    this.log.appendLine(`editor.inlineSuggest.enabled = ${editorSetting}${editorSetting ? "" : "  ← " + t("turn this on in VS Code settings")}`);
    this.log.appendLine(`localAiRouter.inlineSuggest.enabled = ${cfg().get<boolean>("enabled", true)}`);
    const cands = this.candidates();
    this.log.appendLine(t("Local models found: {0}", cands.map((c) => `${c.profile.modelId}${c.profile.fim ? " [FIM]" : ""}${c.profile.thinking ? " [thinking]" : ""}`).join(", ") || "—"));
    if (!editor) {
      this.log.appendLine(t("Open a file and put the cursor where you want a suggestion, then run this again."));
      return;
    }
    try {
      const a = await this.suggest(editor.document, editor.selection.active, AbortSignal.timeout(60000));
      if (a.skipped) {
        this.log.appendLine(`${t("skipped")}: ${a.skipped}`);
        return;
      }
      this.log.appendLine(t("Model: {0} ({1}), {2} ms", a.model ?? "", a.fim ? "FIM" : "chat", a.ms ?? 0));
      this.log.appendLine(`${t("Project context")}: ${a.context?.join(", ") || "—"}`);
      this.log.appendLine(`${t("Raw answer")}:\n${a.raw}`);
      this.log.appendLine(`${t("Suggestion shown")}:\n${a.text || "(" + t("empty") + ")"}`);
      if ((a.ms ?? 0) > 3000) this.log.appendLine(t("Tip: this model is slow for suggestions. Download a small FIM model such as qwen2.5-coder:1.5b-base."));
      if (!a.fim) this.log.appendLine(t("Tip: chat models are less precise. A FIM model such as qwen2.5-coder:1.5b-base gives better suggestions."));
    } catch (err) {
      this.log.appendLine(`${t("Error: {0}", err instanceof Error ? err.message : String(err))}`);
    }
  }
}
