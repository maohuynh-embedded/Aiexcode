import * as os from "os";
import * as path from "path";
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

/**
 * Resolves a path the AI gave (relative to the first workspace folder, or absolute) and refuses
 * anything outside the open workspace folders.
 */
export function resolveWorkspacePath(p: string): vscode.Uri | undefined {
  const folders = vscode.workspace.workspaceFolders ?? [];
  if (!folders.length || !p) return undefined;
  const raw = p.replace(/^~(?=\/|$)/, os.homedir());
  const abs = path.isAbsolute(raw) ? path.resolve(raw) : path.resolve(folders[0].uri.fsPath, raw);
  for (const f of folders) {
    const rel = path.relative(f.uri.fsPath, abs);
    if (rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel))) return vscode.Uri.file(abs);
  }
  return undefined;
}

async function exists(uri: vscode.Uri): Promise<boolean> {
  try {
    await vscode.workspace.fs.stat(uri);
    return true;
  } catch {
    return false;
  }
}

/**
 * Writes a whole file (creating it and its folders if needed). With `confirm`, shows the diff first
 * and asks; returns false if the user declines.
 */
export async function writeFileWithDiff(uri: vscode.Uri, content: string, confirm = true): Promise<boolean> {
  const isNew = !(await exists(uri));
  const name = vscode.workspace.asRelativePath(uri);
  if (confirm) {
    const before = isNew ? "" : new TextDecoder().decode(await vscode.workspace.fs.readFile(uri));
    const left = vscode.Uri.from({ scheme: SCHEME, path: "/" + name, query: "before" + Date.now() });
    const right = vscode.Uri.from({ scheme: SCHEME, path: "/" + name, query: "after" + Date.now() });
    proposals.set(left.toString(), before);
    proposals.set(right.toString(), content);
    await vscode.commands.executeCommand("vscode.diff", left, right, t("{0}: current ↔ AI suggestion", name), { preview: true });
    const accept = isNew ? t("Create") : t("Accept");
    const choice = await vscode.window.showInformationMessage(
      isNew ? t("Create the new file {0}?", name) : t("Replace the whole file {0} with the AI version?", name),
      accept,
      t("Discard"),
    );
    proposals.delete(left.toString());
    proposals.delete(right.toString());
    for (const tab of vscode.window.tabGroups.all.flatMap((g) => g.tabs)) {
      const input = tab.input as { modified?: vscode.Uri } | undefined;
      if (input?.modified?.toString() === right.toString()) await vscode.window.tabGroups.close(tab);
    }
    if (choice !== accept) return false;
  }
  const edit = new vscode.WorkspaceEdit();
  if (isNew) {
    await vscode.workspace.fs.createDirectory(vscode.Uri.joinPath(uri, ".."));
    edit.createFile(uri, { ignoreIfExists: true, contents: new TextEncoder().encode(content) });
  } else {
    const doc = await vscode.workspace.openTextDocument(uri);
    edit.replace(uri, new vscode.Range(0, 0, doc.lineCount, 0), content);
  }
  const ok = await vscode.workspace.applyEdit(edit);
  if (ok) {
    const doc = await vscode.workspace.openTextDocument(uri);
    await doc.save();
    if (confirm) await vscode.window.showTextDocument(doc, { preview: false });
  }
  return ok;
}

let terminal: vscode.Terminal | undefined;

/** Runs shell commands from an answer in a visible terminal, after the user confirms. */
export async function runInTerminal(command: string, confirm = true): Promise<boolean> {
  const cmd = command.split("\n").map((l) => l.replace(/^\s*\$\s+/, "")).join("\n").trim();
  if (!cmd) return false;
  if (confirm) {
    const run = t("Run");
    const choice = await vscode.window.showWarningMessage(t("Run this in the terminal?"), { modal: true, detail: cmd }, run);
    if (choice !== run) return false;
  }
  if (!terminal || terminal.exitStatus) {
    terminal = vscode.window.createTerminal({ name: "AI Router", cwd: vscode.workspace.workspaceFolders?.[0]?.uri });
  }
  terminal.show(true);
  terminal.sendText(cmd, true);
  return true;
}

/** Opens a diff of a proposed whole-file change without asking anything (for agent approvals). */
export async function previewDiff(uri: vscode.Uri, content: string): Promise<void> {
  const name = vscode.workspace.asRelativePath(uri);
  const isNew = !(await exists(uri));
  const left = isNew ? vscode.Uri.from({ scheme: SCHEME, path: "/" + name, query: "empty" + Date.now() }) : uri;
  if (isNew) proposals.set(left.toString(), "");
  const right = vscode.Uri.from({ scheme: SCHEME, path: "/" + name, query: "agent" + Date.now() });
  proposals.set(right.toString(), content);
  await vscode.commands.executeCommand("vscode.diff", left, right, t("{0}: current ↔ AI suggestion", name), { preview: true });
}
