import * as os from "os";
import * as vscode from "vscode";
import { t } from "./i18n";
import { parseSkill, projectLanguagesFrom, projectToolsFrom, Skill } from "./skillsCore";

const MAX_FILES = 600;

/** Skills shipped inside the extension (its .ai-skills folder); set on activation. */
let builtinFolder: vscode.Uri | undefined;
export function setBuiltinSkillsFolder(uri: vscode.Uri): void {
  builtinFolder = uri;
}
const MAX_BYTES = 256 * 1024;
const EXT = /\.(md|markdown|txt|json)$/i;

function cfg() {
  return vscode.workspace.getConfiguration("localAiRouter.skills");
}

const expand = (p: string) => (p.startsWith("~") ? os.homedir() + p.slice(1) : p);

/** The global skills folder the user copies skills into. */
export function userSkillsFolder(): vscode.Uri {
  return vscode.Uri.file(expand(cfg().get<string>("folder", "~/.ai-router/skills")));
}

/** Folders and files searched for skills, most specific first. */
function sources(): { uri: vscode.Uri; dir: boolean }[] {
  const out: { uri: vscode.Uri; dir: boolean }[] = [];
  for (const f of vscode.workspace.workspaceFolders ?? []) {
    for (const d of [".ai-skills", ".claude/skills", ".agents/skills", ".codex/skills", ".github/instructions", ".github/prompts"]) {
      out.push({ uri: vscode.Uri.joinPath(f.uri, d), dir: true });
    }
    for (const file of ["AGENTS.md", "CLAUDE.md", ".github/copilot-instructions.md", ".cursorrules"]) {
      if (cfg().get<boolean>("projectRules", true)) out.push({ uri: vscode.Uri.joinPath(f.uri, file), dir: false });
    }
  }
  out.push({ uri: userSkillsFolder(), dir: true });
  for (const extra of cfg().get<string[]>("extraFolders", [])) out.push({ uri: vscode.Uri.file(expand(extra)), dir: true });
  if (cfg().get<boolean>("includeToolFolders", true)) {
    out.push({ uri: vscode.Uri.file(os.homedir() + "/.claude/skills"), dir: true });
    out.push({ uri: vscode.Uri.file(os.homedir() + "/.codex/skills"), dir: true });
    out.push({ uri: vscode.Uri.file(os.homedir() + "/.agents/skills"), dir: true });
  }
  // Last: the skills that ship with the extension. A project or user skill with the same name wins.
  if (builtinFolder && cfg().get<boolean>("builtin", true)) out.push({ uri: builtinFolder, dir: true });
  return out;
}

async function stat(uri: vscode.Uri): Promise<vscode.FileStat | undefined> {
  try {
    return await vscode.workspace.fs.stat(uri);
  } catch {
    return undefined;
  }
}

/** Skill files under a folder. A folder holding SKILL.md is one skill; its other files are references. */
async function walk(dir: vscode.Uri, depth: number, out: vscode.Uri[]): Promise<void> {
  if (depth > 5 || out.length >= MAX_FILES) return;
  let entries: [string, vscode.FileType][];
  try {
    entries = await vscode.workspace.fs.readDirectory(dir);
  } catch {
    return;
  }
  const skillMd = entries.find(([n, ty]) => ty === vscode.FileType.File && n.toLowerCase() === "skill.md");
  if (skillMd) {
    out.push(vscode.Uri.joinPath(dir, skillMd[0]));
    return;
  }
  for (const [name, type] of entries.sort(([a], [b]) => a.localeCompare(b))) {
    if (name.startsWith(".") || name === "node_modules") continue;
    const uri = vscode.Uri.joinPath(dir, name);
    if (type === vscode.FileType.Directory) await walk(uri, depth + 1, out);
    else if (type === vscode.FileType.File && EXT.test(name) && !/^readme\./i.test(name)) out.push(uri);
  }
}

export class SkillLibrary implements vscode.Disposable {
  private skills: Skill[] = [];
  private readonly changed = new vscode.EventEmitter<Skill[]>();
  readonly onDidChange = this.changed.event;
  private readonly disposables: vscode.Disposable[] = [];
  private timer: NodeJS.Timeout | undefined;
  private loaded = false;

  constructor(private readonly log: vscode.OutputChannel) {
    const w = vscode.workspace.createFileSystemWatcher("**/{.ai-skills,.claude,.agents,.codex,.github}/**");
    const w2 = vscode.workspace.createFileSystemWatcher("**/{AGENTS.md,CLAUDE.md,.cursorrules}");
    for (const watcher of [w, w2]) {
      this.disposables.push(watcher, watcher.onDidChange(() => this.soon()), watcher.onDidCreate(() => this.soon()), watcher.onDidDelete(() => this.soon()));
    }
    this.disposables.push(
      vscode.workspace.onDidChangeWorkspaceFolders(() => this.soon()),
      vscode.workspace.onDidChangeConfiguration((e) => e.affectsConfiguration("localAiRouter.skills") && this.soon()),
      vscode.window.onDidChangeWindowState((s) => s.focused && this.soon()),
    );
  }

  get all(): Skill[] {
    return this.skills;
  }

  private langs: string[] | undefined;
  private langsAt = 0;
  /** Languages of the workspace, from marker files (Cargo.toml, CMakeLists.txt, pyproject.toml...). */
  private tools: string[] | undefined;
  private toolsAt = 0;
  /** Test/build tools the project uses (googletest, ceedling, vitest, pytest, cantata, vectorcast...). */
  async projectTools(): Promise<string[]> {
    if (this.tools && Date.now() - this.toolsAt < 120_000) return this.tools;
    const skip = "**/{node_modules,.git,target,build,dist,out}/**";
    const [markers, configs] = await Promise.all([
      vscode.workspace.findFiles("**/{project.yml,AllTests.cpp,conftest.py,pytest.ini,*.tst,*.tmb}", skip, 50),
      vscode.workspace.findFiles("{,*/}{CMakeLists.txt,package.json,Makefile,pyproject.toml,requirements*.txt,*.mk}", skip, 30),
    ]);
    const contents: Record<string, string> = {};
    for (const u of configs) {
      try {
        contents[u.fsPath] = new TextDecoder().decode(await vscode.workspace.fs.readFile(u)).slice(0, 50_000);
      } catch {
        // unreadable
      }
    }
    this.tools = projectToolsFrom([...markers, ...configs].map((u) => vscode.workspace.asRelativePath(u, false)), contents);
    this.toolsAt = Date.now();
    return this.tools;
  }

  async projectLanguages(): Promise<string[]> {
    if (this.langs && Date.now() - this.langsAt < 120_000) return this.langs;
    const found = await vscode.workspace.findFiles(
      "{*,*/*}/{Cargo.toml,CMakeLists.txt,Makefile,pyproject.toml,requirements.txt,setup.py,package.json,tsconfig.json,go.mod,pom.xml,build.gradle,build.gradle.kts,*.csproj,*.c,*.cpp}",
      "**/{node_modules,.git,target,build,dist,out}/**",
      200,
    );
    const root = await vscode.workspace.findFiles("{Cargo.toml,CMakeLists.txt,Makefile,pyproject.toml,requirements.txt,setup.py,package.json,tsconfig.json,go.mod,pom.xml,build.gradle,*.csproj,*.c,*.cpp}", undefined, 50);
    this.langs = projectLanguagesFrom([...root, ...found].map((u) => vscode.workspace.asRelativePath(u, false)));
    this.langsAt = Date.now();
    return this.langs;
  }

  private embedder: ((texts: string[], kind: "document" | "query") => Promise<Float32Array[] | undefined>) | undefined;
  private vecs = new Map<string, Float32Array>();
  /** Embeddings (from the RAG model) used to pick skills by meaning. */
  setEmbedder(fn: (texts: string[], kind: "document" | "query") => Promise<Float32Array[] | undefined>) {
    this.embedder = fn;
  }

  /** Similarity of each skill's name + description to the question; undefined without an embedding model. */
  async similarity(question: string, timeoutMs = 2500): Promise<Map<string, number> | undefined> {
    if (!this.embedder || !cfg().get<boolean>("semanticSelect", true)) return undefined;
    const run = async () => {
      const key = (s: Skill) => `${s.path}\n${s.description}`;
      const todo = this.skills.filter((s) => !s.always && !this.vecs.has(key(s)));
      for (let i = 0; i < todo.length; i += 32) {
        const batch = todo.slice(i, i + 32);
        const v = await this.embedder!(batch.map((s) => `${s.name.replace(/-/g, " ")}: ${s.description}`), "document");
        if (!v) return undefined;
        batch.forEach((s, j) => this.vecs.set(key(s), v[j]));
      }
      const q = await this.embedder!([question.slice(0, 2000)], "query");
      if (!q) return undefined;
      const out = new Map<string, number>();
      for (const s of this.skills) {
        const v = this.vecs.get(key(s));
        if (!v) continue;
        let d = 0;
        for (let i = 0; i < v.length && i < q[0].length; i++) d += v[i] * q[0][i];
        out.set(s.path, d);
      }
      return out;
    };
    try {
      return await Promise.race([run(), new Promise<undefined>((r) => setTimeout(() => r(undefined), timeoutMs))]);
    } catch {
      return undefined;
    }
  }

  enabled(): boolean {
    return cfg().get<boolean>("enabled", true);
  }

  private soon(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.reload(), 800);
  }

  async reload(): Promise<Skill[]> {
    const files: vscode.Uri[] = [];
    for (const s of sources()) {
      const st = await stat(s.uri);
      if (!st) continue;
      if (s.dir && st.type & vscode.FileType.Directory) await walk(s.uri, 0, files);
      else if (!s.dir && st.type & vscode.FileType.File) files.push(s.uri);
    }
    const seen = new Set<string>();
    const skills: Skill[] = [];
    for (const uri of files) {
      if (seen.has(uri.fsPath)) continue;
      seen.add(uri.fsPath);
      try {
        const st = await vscode.workspace.fs.stat(uri);
        if (st.size > MAX_BYTES) {
          this.log.appendLine(t("Skill skipped (larger than 256 KB): {0}", uri.fsPath));
          continue;
        }
        const text = new TextDecoder().decode(await vscode.workspace.fs.readFile(uri));
        const skill = parseSkill(uri.fsPath, text);
        if (!skill) continue;
        if (/[\\/]skill\.md$/i.test(uri.fsPath)) {
          // Progressive disclosure: reference.md (or REFERENCE.md) next to SKILL.md holds the long version.
          for (const n of ["reference.md", "REFERENCE.md", "Reference.md"]) {
            try {
              const ref = vscode.Uri.joinPath(uri, "..", n);
              const bytes = await vscode.workspace.fs.readFile(ref);
              if (bytes.length <= MAX_BYTES) skill.reference = new TextDecoder().decode(bytes);
              break;
            } catch {
              // none
            }
          }
        }
        // Same name twice: the first (the project's own) wins; later ones get a suffix.
        if (builtinFolder && uri.fsPath.startsWith(builtinFolder.fsPath) && skills.some((x) => x.name === skill.name)) continue;
        let name = skill.name;
        for (let i = 2; skills.some((x) => x.name === name); i++) name = `${skill.name}-${i}`;
        skills.push({ ...skill, name });
      } catch (err) {
        this.log.appendLine(t("Could not read skill {0}: {1}", uri.fsPath, err instanceof Error ? err.message : String(err)));
      }
    }
    const before = this.skills.map((s) => s.path + s.body.length).join("|");
    this.skills = skills;
    if (!this.loaded || before !== skills.map((s) => s.path + s.body.length).join("|")) {
      this.loaded = true;
      this.log.appendLine(t("Skills loaded: {0}", String(skills.length)));
      this.changed.fire(skills);
    }
    return skills;
  }

  /** Creates the global skills folder with a short example the first time. */
  async openFolder(): Promise<void> {
    const dir = userSkillsFolder();
    await vscode.workspace.fs.createDirectory(dir);
    const readme = vscode.Uri.joinPath(dir, "README.md");
    if (!(await stat(readme))) {
      await vscode.workspace.fs.writeFile(readme, new TextEncoder().encode(README));
      const example = vscode.Uri.joinPath(dir, "example-commit-message", "SKILL.md");
      await vscode.workspace.fs.createDirectory(vscode.Uri.joinPath(dir, "example-commit-message"));
      await vscode.workspace.fs.writeFile(example, new TextEncoder().encode(EXAMPLE));
    }
    await vscode.commands.executeCommand("revealFileInOS", readme);
    await this.reload();
  }

  async show(): Promise<void> {
    await this.reload();
    const open = t("Open skills folder");
    if (!this.skills.length) {
      const r = await vscode.window.showInformationMessage(t("No skills found yet. Copy skill files into the skills folder."), open);
      if (r === open) await this.openFolder();
      return;
    }
    const kind: Record<string, string> = { claude: "SKILL.md", agents: t("project rules, always used"), gpt: "GPT", text: "text" };
    const pick = await vscode.window.showQuickPick(
      [
        ...this.skills.map((s) => ({
          label: `/${s.name}`,
          description: kind[s.source],
          detail: `${s.description}  ·  ${vscode.workspace.asRelativePath(s.path)}`,
          path: s.path,
        })),
        { label: "$(folder-opened) " + open, path: "" },
      ],
      { title: t("AI Router skills ({0})", String(this.skills.length)), matchOnDetail: true, placeHolder: t("Pick a skill to open its file") },
    );
    if (!pick) return;
    if (!pick.path) return this.openFolder();
    await vscode.window.showTextDocument(vscode.Uri.file(pick.path));
  }

  dispose(): void {
    if (this.timer) clearTimeout(this.timer);
    this.disposables.forEach((d) => d.dispose());
    this.changed.dispose();
  }
}

const README = `# AI Router skills / Kỹ năng cho AI Router

Copy skill files here. Every AI that AI Router uses (Ollama, LM Studio, Claude...) reads them.
Chép file skill vào đây. Mọi AI mà AI Router dùng (Ollama, LM Studio, Claude...) đều đọc được.

Supported / Hỗ trợ:
- Claude / Codex skills: a folder with SKILL.md (front matter: name, description)
- AGENTS.md, CLAUDE.md, .github/copilot-instructions.md in a project: always used
- ChatGPT custom GPT instructions: paste them into a .md or .txt file
  (first line or "description:" says when to use it)
- JSON: {"name": "...", "description": "...", "instructions": "..."}

In the chat, type /skill-name to use a skill. Otherwise the best-matching skills are picked
automatically from the description. / Trong chat gõ /ten-skill để gọi skill; nếu không,
skill có mô tả khớp câu hỏi sẽ được chọn tự động.
`;

const EXAMPLE = `---
name: commit-message
description: Write git commit messages, commit, conventional commits
---

When asked for a commit message:
- Use the Conventional Commits format: type(scope): summary
- Summary under 72 characters, imperative mood
- Add a short body explaining why, if the change is not obvious
`;
