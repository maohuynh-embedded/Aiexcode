import * as vscode from "vscode";
import { resolveWorkspacePath } from "./apply";
import { extractMentions, foldersOf, rankPaths } from "./mentionsCore";

const EXCLUDE = "**/{node_modules,.git,dist,out,build,.next,.venv,venv,__pycache__,target}/**";
const MAX_FILE_CHARS = 40_000;
const MAX_TOTAL_CHARS = 120_000;

/** Workspace file list for @ suggestions, refreshed when files are created or deleted. */
export class FileIndex implements vscode.Disposable {
  private paths: string[] | undefined;
  private readonly watcher = vscode.workspace.createFileSystemWatcher("**/*", false, true, false);

  constructor() {
    this.watcher.onDidCreate(() => (this.paths = undefined));
    this.watcher.onDidDelete(() => (this.paths = undefined));
  }

  private async all(): Promise<string[]> {
    if (!this.paths) {
      const files = (await vscode.workspace.findFiles("**/*", EXCLUDE, 8000)).map((u) => vscode.workspace.asRelativePath(u, false));
      this.paths = [...foldersOf(files), ...files.sort()];
    }
    return this.paths;
  }

  async query(q: string): Promise<{ path: string; folder: boolean }[]> {
    return rankPaths(await this.all(), q).map((p) => ({ path: p, folder: p.endsWith("/") }));
  }

  /** Relative paths for dropped files (absolute URIs). */
  relative(uris: string[]): string[] {
    return uris
      .map((u) => {
        try {
          const uri = vscode.Uri.parse(u.trim());
          const rel = vscode.workspace.asRelativePath(uri, false);
          return rel === uri.fsPath ? "" : rel;
        } catch {
          return "";
        }
      })
      .filter(Boolean);
  }

  /** Reads the files and folders mentioned with @ in a message. */
  async context(text: string): Promise<{ text: string; files: vscode.Uri[]; labels: string[] }> {
    const parts: string[] = [];
    const files: vscode.Uri[] = [];
    const labels: string[] = [];
    let total = 0;
    for (const m of extractMentions(text)) {
      const uri = resolveWorkspacePath(m.replace(/\/$/, ""));
      if (!uri) continue;
      let st: vscode.FileStat;
      try {
        st = await vscode.workspace.fs.stat(uri);
      } catch {
        continue;
      }
      const rel = vscode.workspace.asRelativePath(uri, false);
      if (st.type & vscode.FileType.Directory) {
        const found = await vscode.workspace.findFiles(new vscode.RelativePattern(uri, "**/*"), EXCLUDE, 300);
        const list = found.map((u) => vscode.workspace.asRelativePath(u, false)).sort();
        parts.push(`Folder: ${rel}/ (${list.length} files)\n${list.join("\n")}`);
        labels.push(rel + "/");
      } else {
        if (total > MAX_TOTAL_CHARS) break;
        try {
          const doc = await vscode.workspace.openTextDocument(uri);
          let body = doc.getText();
          if (body.length > MAX_FILE_CHARS) body = body.slice(0, MAX_FILE_CHARS) + "\n[...cut]";
          total += body.length;
          parts.push(`File: ${rel}\n\`\`\`${doc.languageId}\n${body}\n\`\`\``);
          files.push(uri);
          labels.push(rel);
        } catch {
          // binary or unreadable
        }
      }
    }
    return { text: parts.join("\n\n"), files, labels };
  }

  dispose(): void {
    this.watcher.dispose();
  }
}
