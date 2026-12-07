import * as vscode from "vscode";
import { t } from "./i18n";
import { buildFimContext, cleanCompletion, opensBlock, pickInlineModel } from "./inlineCore";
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
}

export class LocalInlineProvider implements vscode.InlineCompletionItemProvider {
  private lastError = 0;

  constructor(
    private readonly candidates: () => LocalCandidate[],
    private readonly log: vscode.OutputChannel,
  ) {}

  /** One suggestion at a position. Shared by the provider and the diagnose command. */
  async suggest(doc: vscode.TextDocument, pos: vscode.Position, signal: AbortSignal): Promise<Attempt> {
    const c = cfg();
    const target = pickInlineModel(this.candidates(), c.get<string>("model") || undefined);
    if (!target) return { skipped: t("no local model") };
    const fim = target.profile.fim && typeof target.provider.complete === "function";
    if (!fim && !c.get<boolean>("allowChatModels", true)) return { skipped: t("model {0} has no FIM support and chat models are not allowed", target.profile.modelId) };

    const before = doc.getText(new vscode.Range(0, 0, pos.line, pos.character));
    const after = doc.getText(new vscode.Range(pos, doc.lineAt(doc.lineCount - 1).range.end));
    const { prefix, suffix } = buildFimContext(before, after);
    if (!prefix.trim()) return { skipped: t("empty file") };

    const linePrefix = doc.lineAt(pos.line).text.slice(0, pos.character);
    const prevLine = pos.line > 0 ? doc.lineAt(pos.line - 1).text : "";
    const block = opensBlock(linePrefix, prevLine);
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
              "Reuse the names, helpers and test style that already exist in the file. " +
              `Language: ${doc.languageId}.`,
          },
          { role: "user", content: `${prefix}<CURSOR>${suffix}` },
        ],
        { signal, maxTokens, noThinking: Boolean(target.profile.thinking) },
      );
      raw = res.text;
    }
    return { raw, text: cleanCompletion(raw, suffix, maxLines), model: target.profile.modelId, fim, ms: Date.now() - started };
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
      if (token.isCancellationRequested || !a.text?.trim()) return;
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
      this.log.appendLine(`${t("Raw answer")}:\n${a.raw}`);
      this.log.appendLine(`${t("Suggestion shown")}:\n${a.text || "(" + t("empty") + ")"}`);
      if ((a.ms ?? 0) > 3000) this.log.appendLine(t("Tip: this model is slow for suggestions. Download a small FIM model such as qwen2.5-coder:1.5b-base."));
      if (!a.fim) this.log.appendLine(t("Tip: chat models are less precise. A FIM model such as qwen2.5-coder:1.5b-base gives better suggestions."));
    } catch (err) {
      this.log.appendLine(`${t("Error: {0}", err instanceof Error ? err.message : String(err))}`);
    }
  }
}
