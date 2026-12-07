import * as vscode from "vscode";
import { t } from "./i18n";
import { diffCounts } from "./textUtil";

/** What a file looked like before a chat turn changed it. `null` means it did not exist. */
interface Snapshot {
  before: string | null;
}

export interface FileChange {
  path: string;
  uri: string;
  status: "new" | "modified" | "deleted";
  added: number;
  removed: number;
}

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const SNAP_SCHEME = "ai-router-snapshot";

async function readOrNull(uri: vscode.Uri): Promise<string | null> {
  const open = vscode.workspace.textDocuments.find((d) => d.uri.toString() === uri.toString());
  if (open) return open.getText();
  try {
    const st = await vscode.workspace.fs.stat(uri);
    if (st.type & vscode.FileType.Directory) return null;
    if (st.size > MAX_FILE_BYTES) throw new Error("too big");
    return new TextDecoder().decode(await vscode.workspace.fs.readFile(uri));
  } catch (err) {
    if (err instanceof Error && err.message === "too big") throw err;
    return null;
  }
}

async function writeText(uri: vscode.Uri, text: string): Promise<void> {
  const edit = new vscode.WorkspaceEdit();
  const exists = await vscode.workspace.fs.stat(uri).then(() => true, () => false);
  if (exists) {
    const doc = await vscode.workspace.openTextDocument(uri);
    edit.replace(uri, new vscode.Range(0, 0, doc.lineCount, 0), text);
    await vscode.workspace.applyEdit(edit);
    await doc.save();
  } else {
    await vscode.workspace.fs.createDirectory(vscode.Uri.joinPath(uri, ".."));
    await vscode.workspace.fs.writeFile(uri, new TextEncoder().encode(text));
  }
}

/**
 * Checkpoints: before a turn changes a file, its old content is kept, so the turn can be reviewed
 * (diff against the old content) and undone, file by file or all at once (rewind).
 */
export class CheckpointStore {
  /** turn id → file uri → snapshot, in turn order. */
  private turns = new Map<string, Map<string, Snapshot>>();
  private current?: string;
  private static content = new Map<string, string>();

  static register(ctx: vscode.ExtensionContext): void {
    ctx.subscriptions.push(
      vscode.workspace.registerTextDocumentContentProvider(SNAP_SCHEME, {
        provideTextDocumentContent: (uri) => CheckpointStore.content.get(uri.toString()) ?? "",
      }),
    );
  }

  begin(turn: string): void {
    this.current = turn;
    if (!this.turns.has(turn)) this.turns.set(turn, new Map());
  }

  clear(): void {
    this.turns.clear();
    this.current = undefined;
  }

  /** Call before a file is created, changed or deleted in the current turn. */
  async remember(uri: vscode.Uri): Promise<void> {
    if (!this.current) return;
    const snaps = this.turns.get(this.current)!;
    if (snaps.has(uri.toString())) return;
    try {
      snaps.set(uri.toString(), { before: await readOrNull(uri) });
    } catch {
      // Too big to keep: this file cannot be undone from the chat.
    }
  }

  hasChanges(turn: string): boolean {
    return (this.turns.get(turn)?.size ?? 0) > 0;
  }

  async changes(turn: string): Promise<FileChange[]> {
    const out: FileChange[] = [];
    for (const [key, snap] of this.turns.get(turn) ?? []) {
      const uri = vscode.Uri.parse(key);
      const now = await readOrNull(uri).catch(() => null);
      if (now === snap.before) continue;
      const { added, removed } = diffCounts(snap.before ?? "", now ?? "");
      out.push({
        path: vscode.workspace.asRelativePath(uri, false),
        uri: key,
        status: snap.before === null ? "new" : now === null ? "deleted" : "modified",
        added,
        removed,
      });
    }
    return out;
  }

  /** Opens old ↔ current. In the diff editor each block can be reverted with its gutter arrow. */
  async review(turn: string, key: string): Promise<void> {
    const snap = this.turns.get(turn)?.get(key);
    if (!snap) return;
    const uri = vscode.Uri.parse(key);
    const name = vscode.workspace.asRelativePath(uri, false);
    const left = vscode.Uri.from({ scheme: SNAP_SCHEME, path: "/" + name, query: `${turn}-${Date.now()}` });
    CheckpointStore.content.set(left.toString(), snap.before ?? "");
    await vscode.commands.executeCommand("vscode.diff", left, uri, t("{0}: before ↔ after the AI change", name), { preview: false });
  }

  private async restore(key: string, before: string | null): Promise<void> {
    const uri = vscode.Uri.parse(key);
    if (before === null) {
      await vscode.workspace.fs.delete(uri, { useTrash: true }).then(undefined, () => undefined);
    } else {
      await writeText(uri, before);
    }
  }

  /** Puts one file back as it was before the turn. */
  async undoFile(turn: string, key: string): Promise<void> {
    const snap = this.turns.get(turn)?.get(key);
    if (!snap) return;
    await this.restore(key, snap.before);
    this.turns.get(turn)!.delete(key);
  }

  /** Puts every file changed in this turn and all later turns back as it was before this turn. */
  async rewind(turn: string): Promise<number> {
    const ids = [...this.turns.keys()];
    const from = ids.indexOf(turn);
    if (from < 0) return 0;
    // The earliest snapshot of each file wins: that is its content before `turn`.
    const earliest = new Map<string, string | null>();
    for (const id of ids.slice(from)) {
      for (const [key, snap] of this.turns.get(id)!) if (!earliest.has(key)) earliest.set(key, snap.before);
    }
    for (const [key, before] of earliest) await this.restore(key, before);
    for (const id of ids.slice(from)) this.turns.get(id)!.clear();
    return earliest.size;
  }

  /** Files changed in this turn and later ones. */
  filesFrom(turn: string): number {
    const ids = [...this.turns.keys()];
    const from = ids.indexOf(turn);
    if (from < 0) return 0;
    const keys = new Set<string>();
    for (const id of ids.slice(from)) for (const k of this.turns.get(id)!.keys()) keys.add(k);
    return keys.size;
  }
}
