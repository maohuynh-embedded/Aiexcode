// Semantic index of the workspace (RAG retrieval): chunks of code, documents and PDFs,
// embedded by a local model (Ollama /api/embed or OpenAI-compatible /v1/embeddings), plus BM25.
// Stored per workspace; only changed files are re-chunked and re-embedded.
import { execFile } from "child_process";
import * as vscode from "vscode";
import { t } from "./i18n";
import { joinUrl } from "./providers/types";
import { Chunk, chunkPdf, chunkText, decodeVec, encodeVec, hybridSearch, normalize, tokenize } from "./ragCore";

export interface EmbedEndpoint {
  kind: "ollama" | "openai";
  baseUrl: string;
}

interface StoredChunk {
  start: number;
  end: number;
  label?: string;
  text: string;
  vec?: string;
}
interface StoredFile {
  mtime: number;
  size: number;
  chunks: StoredChunk[];
}
interface Stored {
  version: 1;
  model: string;
  files: Record<string, StoredFile>;
}

interface Loaded extends Chunk {
  tokens: string[];
  vec?: Float32Array;
}

const DEFAULT_INCLUDE =
  "**/*.{ts,tsx,js,jsx,mjs,cjs,py,c,h,cc,cpp,cxx,hpp,hh,ino,go,rs,java,kt,cs,md,markdown,txt,rst,adoc,arxml,yaml,yml,toml,ini,cfg,sh,ps1,bat,cmake,pdf}";
const EXCLUDE = "**/{node_modules,.git,dist,out,build,.next,.venv,venv,__pycache__,target,vendor,.vscode-test,coverage}/**";
const dec = new TextDecoder();
const cfg = () => vscode.workspace.getConfiguration("localAiRouter.rag");

export class SemanticIndex implements vscode.Disposable {
  private data: Stored | undefined;
  private loaded: Loaded[] = [];
  private running: Promise<string> | undefined;
  private lastUpdate = 0;
  private dirty = true;
  private embedError: string | undefined;
  private readonly watcher: vscode.FileSystemWatcher;

  constructor(
    private readonly storage: vscode.Uri,
    private readonly endpoint: () => EmbedEndpoint | undefined,
    private readonly log: vscode.OutputChannel,
  ) {
    this.watcher = vscode.workspace.createFileSystemWatcher("**/*");
    const mark = () => (this.dirty = true);
    this.watcher.onDidChange(mark);
    this.watcher.onDidCreate(mark);
    this.watcher.onDidDelete(mark);
  }

  dispose() {
    this.watcher.dispose();
  }

  get enabled(): boolean {
    return cfg().get<boolean>("enabled", true);
  }

  private get model(): string {
    return cfg().get<string>("embeddingModel", "nomic-embed-text") || "nomic-embed-text";
  }

  private get file(): vscode.Uri {
    return vscode.Uri.joinPath(this.storage, "rag-index.json");
  }

  /** Brings the index up to date (only changed files). Returns a one-line summary. */
  update(progress?: (msg: string) => void, signal?: AbortSignal, force = false): Promise<string> {
    if (this.running) return this.running;
    if (!force && !this.dirty && Date.now() - this.lastUpdate < 60_000 && this.data) return Promise.resolve(this.summary());
    this.running = this.doUpdate(progress, signal, force).finally(() => (this.running = undefined));
    return this.running;
  }

  private summary(): string {
    const files = Object.keys(this.data?.files ?? {}).length;
    const vecs = this.loaded.filter((c) => c.vec).length;
    return t("Semantic index: {0} files, {1} chunks, {2} with embeddings ({3}).", files, this.loaded.length, vecs, this.data?.model ?? this.model) +
      (this.embedError ? " " + this.embedError : "");
  }

  private async load(): Promise<Stored> {
    if (this.data) return this.data;
    try {
      const d = JSON.parse(dec.decode(await vscode.workspace.fs.readFile(this.file))) as Stored;
      if (d.version === 1 && d.model === this.model) return (this.data = d);
    } catch {
      // no index yet
    }
    return (this.data = { version: 1, model: this.model, files: {} });
  }

  private async doUpdate(progress?: (msg: string) => void, signal?: AbortSignal, force = false): Promise<string> {
    const data = await this.load();
    if (data.model !== this.model || force) {
      data.model = this.model;
      if (force) data.files = {};
    }
    this.dirty = false;
    this.embedError = undefined;
    const include = cfg().get<string>("include", "") || DEFAULT_INCLUDE;
    const max = cfg().get<number>("maxFiles", 3000);
    const found = await vscode.workspace.findFiles(include, EXCLUDE, max);
    const seen = new Set<string>();
    const todo: { rel: string; uri: vscode.Uri; stat: vscode.FileStat }[] = [];
    for (const uri of found) {
      const rel = vscode.workspace.asRelativePath(uri, false);
      seen.add(rel);
      try {
        const stat = await vscode.workspace.fs.stat(uri);
        const limit = uri.path.toLowerCase().endsWith(".pdf") ? 50 * 1024 * 1024 : 1024 * 1024;
        if (stat.size > limit) continue;
        const old = data.files[rel];
        const needsVec = old?.chunks.some((c) => !c.vec);
        if (!old || old.mtime !== stat.mtime || old.size !== stat.size || (needsVec && !this.embedError)) todo.push({ rel, uri, stat });
      } catch {
        // gone
      }
    }
    for (const rel of Object.keys(data.files)) if (!seen.has(rel)) delete data.files[rel];

    let done = 0;
    for (const f of todo) {
      if (signal?.aborted) break;
      progress?.(t("Indexing {0}/{1}: {2}", ++done, todo.length, f.rel));
      const old = data.files[f.rel];
      let chunks: StoredChunk[];
      if (old && old.mtime === f.stat.mtime && old.size === f.stat.size) chunks = old.chunks;
      else {
        try {
          chunks = (await this.chunkFile(f.rel, f.uri)).map(({ start, end, label, text }) => ({ start, end, label, text }));
        } catch (err) {
          this.log.appendLine(`RAG: cannot read ${f.rel}: ${err instanceof Error ? err.message : String(err)}`);
          continue;
        }
      }
      if (!this.embedError) await this.embedChunks(f.rel, chunks, signal);
      data.files[f.rel] = { mtime: f.stat.mtime, size: f.stat.size, chunks };
    }
    await this.save();
    this.rebuild();
    this.lastUpdate = Date.now();
    const s = this.summary();
    this.log.appendLine(s);
    return s;
  }

  private async chunkFile(rel: string, uri: vscode.Uri): Promise<Chunk[]> {
    if (uri.path.toLowerCase().endsWith(".pdf")) {
      const text = await pdfToText(uri.fsPath);
      return chunkPdf(rel, text);
    }
    const open = vscode.workspace.textDocuments.find((d) => d.uri.toString() === uri.toString());
    const text = open ? open.getText() : dec.decode(await vscode.workspace.fs.readFile(uri));
    if (text.includes("\u0000")) return []; // binary
    return chunkText(rel, text);
  }

  private async embedChunks(rel: string, chunks: StoredChunk[], signal?: AbortSignal) {
    const need = chunks.filter((c) => !c.vec);
    for (let i = 0; i < need.length && !this.embedError; i += 32) {
      const batch = need.slice(i, i + 32);
      const vecs = await this.embed(batch.map((c) => `${rel}${c.label ? ` (${c.label})` : ""}\n${c.text}`), "document", signal);
      if (!vecs) return;
      batch.forEach((c, j) => (c.vec = encodeVec(normalize(vecs[j]))));
    }
  }

  /** Embeddings, or undefined (and embedError set) when no embedding model is available. */
  private async embed(texts: string[], kind: "document" | "query", signal?: AbortSignal): Promise<number[][] | undefined> {
    const ep = this.endpoint();
    if (!ep) {
      this.embedError = t("No local AI server for embeddings: keyword search only.");
      return undefined;
    }
    const model = this.model;
    // nomic-embed-text was trained with task prefixes.
    const input = /nomic/i.test(model) ? texts.map((x) => `search_${kind}: ${x}`) : texts;
    try {
      const url = ep.kind === "ollama" ? joinUrl(ep.baseUrl, "/api/embed") : joinUrl(ep.baseUrl, "/v1/embeddings");
      const body = ep.kind === "ollama" ? { model, input, truncate: true, keep_alive: "10m" } : { model, input };
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: signal ?? AbortSignal.timeout(300_000),
      });
      const raw = await res.text();
      if (!res.ok) {
        this.embedError = /not found|pull/i.test(raw)
          ? t("Embedding model {0} is not installed (ollama pull {0}): keyword search only.", model)
          : t("Embeddings failed ({0}): keyword search only.", `${res.status} ${raw.slice(0, 120)}`);
        return undefined;
      }
      const json = JSON.parse(raw) as { embeddings?: number[][]; data?: { embedding: number[] }[] };
      const out = json.embeddings ?? json.data?.map((d) => d.embedding);
      if (!out || out.length !== texts.length) {
        this.embedError = t("Embeddings failed ({0}): keyword search only.", "bad response");
        return undefined;
      }
      return out;
    } catch (err) {
      if (signal?.aborted) return undefined;
      this.embedError = t("Embeddings failed ({0}): keyword search only.", err instanceof Error ? err.message : String(err));
      return undefined;
    }
  }

  private async save() {
    if (!this.data) return;
    try {
      await vscode.workspace.fs.createDirectory(this.storage);
      await vscode.workspace.fs.writeFile(this.file, new TextEncoder().encode(JSON.stringify(this.data)));
    } catch (err) {
      this.log.appendLine(`RAG: cannot save the index: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  private rebuild() {
    this.loaded = [];
    for (const [path, f] of Object.entries(this.data?.files ?? {})) {
      for (const c of f.chunks) {
        this.loaded.push({ path, start: c.start, end: c.end, label: c.label, text: c.text, tokens: tokenize(path + " " + c.text), vec: c.vec ? decodeVec(c.vec) : undefined });
      }
    }
  }

  /** Best chunks for a query. `skip` filters out files (e.g. .aiignore when the answer goes online). */
  async search(query: string, k: number, skip: (path: string) => boolean, progress?: (msg: string) => void, signal?: AbortSignal): Promise<{ hits: Chunk[]; note: string }> {
    await this.update(progress, signal);
    const pool = this.loaded.filter((c) => !skip(c.path));
    let qv: Float32Array | undefined;
    if (pool.some((c) => c.vec)) {
      const before = this.embedError;
      const v = await this.embed([query], "query", signal);
      if (v) qv = normalize(v[0]);
      else this.embedError = before ?? this.embedError;
    }
    const idx = hybridSearch(pool, query, qv, k);
    const note = qv ? "" : this.embedError ?? t("No embeddings yet: keyword search only.");
    return { hits: idx.map((i) => pool[i]), note };
  }

  /** Normalized embeddings for other features (skill selection); undefined when no model is available. */
  async embedTexts(texts: string[], kind: "document" | "query" = "document", signal?: AbortSignal): Promise<Float32Array[] | undefined> {
    if (!this.enabled) return undefined;
    const before = this.embedError;
    const v = await this.embed(texts, kind, signal);
    if (!v) {
      const err = this.embedError;
      this.embedError = before;
      if (err) this.log.appendLine(`embeddings: ${err}`);
      return undefined;
    }
    return v.map(normalize);
  }

  async clear() {
    this.data = { version: 1, model: this.model, files: {} };
    this.loaded = [];
    try {
      await vscode.workspace.fs.delete(this.file);
    } catch {
      // none
    }
  }
}

function pdfToText(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile("pdftotext", ["-layout", "-enc", "UTF-8", path, "-"], { maxBuffer: 64 * 1024 * 1024, timeout: 120_000 }, (err, stdout) => {
      if (err) reject(new Error((err as NodeJS.ErrnoException).code === "ENOENT" ? "pdftotext is not installed (brew install poppler)" : err.message));
      else resolve(stdout);
    });
  });
}
