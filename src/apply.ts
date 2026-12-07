import * as vscode from "vscode";
import { t } from "./i18n";
import { reindent } from "./textUtil";

/** The code an answer is about: where "Apply" writes the new version. */
export interface ApplyTarget {
  uri: vscode.Uri;
  range: vscode.Range;
  /** True when the request used the whole file (no selection). */
  wholeFile: boolean;
}

const SCHEME = "ai-router-proposal";
const proposals = new Map<string, string>();
const changed = new vscode.EventEmitter<vscode.Uri>();

export function registerProposalProvider(ctx: vscode.ExtensionContext): void {
  ctx.subscriptions.push(
    vscode.workspace.registerTextDocumentContentProvider(SCHEME, {
      onDidChange: changed.event,
      provideTextDocumentContent: (uri) => proposals.get(uri.toString()) ?? "",
    }),
  );
}

/** Shows a diff of the proposed change, then writes it into the file if the user accepts. */
export async function applyWithDiff(target: ApplyTarget, code: string): Promise<boolean> {
  const doc = await vscode.workspace.openTextDocument(target.uri);
  // The range may have moved if the file changed; clamp it to the document.
  const range = doc.validateRange(target.range);
  const original = doc.getText(range);
  let replacement = reindent(code, original);
  if (original.endsWith("\n") && !replacement.endsWith("\n")) replacement += "\n";

  const proposed = doc.getText(new vscode.Range(new vscode.Position(0, 0), range.start)) + replacement + doc.getText(new vscode.Range(range.end, doc.lineAt(doc.lineCount - 1).range.end));
  const name = vscode.workspace.asRelativePath(target.uri);
  const proposalUri = vscode.Uri.from({ scheme: SCHEME, path: "/" + name, query: String(Date.now()) });
  proposals.set(proposalUri.toString(), proposed);
  changed.fire(proposalUri);

  await vscode.commands.executeCommand("vscode.diff", target.uri, proposalUri, t("{0}: current ↔ AI suggestion", name), { preview: true });

  const accept = t("Accept");
  const discard = t("Discard");
  const choice = await vscode.window.showInformationMessage(
    target.wholeFile ? t("Apply the AI change to the whole file {0}?", name) : t("Apply the AI change to {0} (lines {1}-{2})?", name, range.start.line + 1, range.end.line + 1),
    accept,
    discard,
  );
  proposals.delete(proposalUri.toString());
  // Close the diff tab.
  for (const tab of vscode.window.tabGroups.all.flatMap((g) => g.tabs)) {
    const input = tab.input as { modified?: vscode.Uri } | undefined;
    if (input?.modified?.toString() === proposalUri.toString()) await vscode.window.tabGroups.close(tab);
  }
  if (choice !== accept) return false;

  const edit = new vscode.WorkspaceEdit();
  edit.replace(target.uri, range, replacement);
  const ok = await vscode.workspace.applyEdit(edit);
  if (ok) {
    const editor = await vscode.window.showTextDocument(doc, { preview: false });
    const end = doc.positionAt(doc.offsetAt(range.start) + replacement.length);
    editor.selection = new vscode.Selection(range.start, end);
    editor.revealRange(new vscode.Range(range.start, end));
  }
  return ok;
}
