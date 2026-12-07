// MCP servers: their tools are offered to the agent next to the built-in ones.
import * as os from "os";
import * as vscode from "vscode";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { getDefaultEnvironment, StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { t } from "./i18n";
import { McpServerConfig, parseServers, resultText, safeSchema, toolName, trustKey } from "./mcpCore";
import type { ToolSpec } from "./providers/types";

interface Conn {
  config: McpServerConfig;
  client?: Client;
  error?: string;
  tools: { spec: ToolSpec; tool: string; readOnly: boolean }[];
  connecting?: Promise<void>;
}

const TRUST_KEY = "localAiRouter.mcpTrusted";
const CONNECT_TIMEOUT = 30_000;
const CALL_TIMEOUT = 180_000;

function cfg() {
  return vscode.workspace.getConfiguration("localAiRouter");
}

/** Connects to the configured MCP servers on first use and routes their tool calls. */
export class McpManager implements vscode.Disposable {
  private conns = new Map<string, Conn>();
  private byTool = new Map<string, { conn: Conn; tool: string; readOnly: boolean }>();
  private skipped: string[] = [];
  private loaded = false;
  private readonly subs: vscode.Disposable[] = [];

  constructor(private readonly ctx: vscode.ExtensionContext, private readonly log: vscode.OutputChannel) {
    const reset = () => void this.reset();
    const w = vscode.workspace.createFileSystemWatcher("**/{.vscode/mcp.json,.mcp.json}");
    this.subs.push(
      w, w.onDidChange(reset), w.onDidCreate(reset), w.onDidDelete(reset),
      vscode.workspace.onDidChangeConfiguration((e) => e.affectsConfiguration("localAiRouter.mcp") && reset()),
    );
  }

  private vars(folder?: vscode.WorkspaceFolder): Record<string, string> {
    const v: Record<string, string> = { userHome: os.homedir(), workspaceFolder: folder?.uri.fsPath ?? "" };
    for (const [k, val] of Object.entries(process.env)) if (val !== undefined) v[`env:${k}`] = val;
    return v;
  }

  /** All servers: AI Router setting, then .vscode/mcp.json and .mcp.json of each workspace folder. */
  private async configs(): Promise<McpServerConfig[]> {
    const out = new Map<string, McpServerConfig>();
    this.skipped = [];
    const add = (r: { servers: McpServerConfig[]; skipped: string[] }) => {
      for (const s of r.servers) if (!out.has(s.name)) out.set(s.name, s);
      this.skipped.push(...r.skipped);
    };
    add(parseServers(cfg().get<Record<string, unknown>>("mcp.servers", {}), t("AI Router settings"), this.vars(vscode.workspace.workspaceFolders?.[0])));
    for (const f of vscode.workspace.workspaceFolders ?? []) {
      for (const rel of [".vscode/mcp.json", ".mcp.json"]) {
        const uri = vscode.Uri.joinPath(f.uri, rel);
        try {
          const text = new TextDecoder().decode(await vscode.workspace.fs.readFile(uri));
          // mcp.json may contain comments (JSONC).
          const json = JSON.parse(text.replace(/^\s*\/\/.*$/gm, "").replace(/,(\s*[}\]])/g, "$1"));
          add(parseServers(json, `${f.name}/${rel}`, this.vars(f)));
        } catch {
          // missing or invalid
        }
      }
    }
    return [...out.values()];
  }

  private async reset(): Promise<void> {
    const old = [...this.conns.values()];
    this.conns.clear();
    this.byTool.clear();
    this.loaded = false;
    await Promise.all(old.map((c) => c.client?.close().catch(() => undefined)));
  }

  /** A server's command runs on this computer: ask once before starting a server the user has not allowed yet. */
  private async trusted(s: McpServerConfig): Promise<boolean> {
    const list = this.ctx.globalState.get<string[]>(TRUST_KEY, []);
    const key = trustKey(s);
    if (list.includes(key)) return true;
    const what = s.type === "stdio" ? `${s.command} ${(s.args ?? []).join(" ")}` : s.url!;
    const allow = t("Allow");
    const r = await vscode.window.showWarningMessage(
      t("Start MCP server \"{0}\" from {1}?", s.name, s.source),
      { modal: true, detail: t("It runs: {0}\nOnly allow servers you trust: they run with your user's rights and the AI can call their tools.", what) },
      allow,
    );
    if (r !== allow) return false;
    await this.ctx.globalState.update(TRUST_KEY, [...list, key].slice(-100));
    return true;
  }

  private async connect(conn: Conn): Promise<void> {
    const s = conn.config;
    if (!(await this.trusted(s))) {
      conn.error = t("not allowed");
      return;
    }
    const client = new Client({ name: "local-ai-router", version: "1" });
    const transport =
      s.type === "stdio"
        ? new StdioClientTransport({
            command: s.command!,
            args: s.args,
            env: { ...getDefaultEnvironment(), ...(s.env ?? {}) },
            cwd: s.cwd ?? vscode.workspace.workspaceFolders?.[0]?.uri.fsPath,
            stderr: "pipe",
          })
        : s.type === "sse"
          ? new SSEClientTransport(new URL(s.url!), { requestInit: { headers: s.headers } })
          : new StreamableHTTPClientTransport(new URL(s.url!), { requestInit: { headers: s.headers } });
    if (transport instanceof StdioClientTransport) {
      transport.stderr?.on("data", (b: Buffer) => this.log.appendLine(`[mcp ${s.name}] ${b.toString().trimEnd()}`));
    }
    try {
      await Promise.race([
        client.connect(transport),
        new Promise((_, rej) => setTimeout(() => rej(new Error(t("no answer in {0} s", String(CONNECT_TIMEOUT / 1000)))), CONNECT_TIMEOUT)),
      ]);
      const tools: Conn["tools"] = [];
      let cursor: string | undefined;
      do {
        const page = await client.listTools(cursor ? { cursor } : undefined);
        for (const tl of page.tools) {
          const name = toolName(s.name, tl.name);
          tools.push({
            tool: tl.name,
            readOnly: tl.annotations?.readOnlyHint === true,
            spec: { name, description: `[MCP ${s.name}] ${(tl.description ?? tl.title ?? tl.name).slice(0, 1000)}`, parameters: safeSchema(tl.inputSchema) },
          });
        }
        cursor = page.nextCursor;
      } while (cursor && tools.length < 500);
      conn.client = client;
      conn.tools = tools;
      conn.error = undefined;
      this.log.appendLine(`[mcp ${s.name}] connected, ${tools.length} tools`);
    } catch (err) {
      conn.error = err instanceof Error ? err.message : String(err);
      this.log.appendLine(`[mcp ${s.name}] ${conn.error}`);
      await client.close().catch(() => undefined);
    }
  }

  private async ensure(status?: (m: string) => void): Promise<void> {
    if (!cfg().get<boolean>("mcp.enabled", true)) return;
    if (!this.loaded) {
      this.loaded = true;
      for (const c of await this.configs()) this.conns.set(c.name, { config: c, tools: [] });
    }
    const todo = [...this.conns.values()].filter((c) => !c.client && !c.error);
    if (todo.length) status?.(t("Starting MCP servers: {0}...", todo.map((c) => c.config.name).join(", ")));
    // Ask for trust one by one (modal), then connect in parallel.
    await Promise.all(todo.map((c) => (c.connecting ??= this.connect(c).finally(() => (c.connecting = undefined)))));
    this.byTool.clear();
    for (const c of this.conns.values()) for (const tl of c.tools) this.byTool.set(tl.spec.name, { conn: c, tool: tl.tool, readOnly: tl.readOnly });
  }

  /** Tool specs for the agent. In Plan mode only tools the server marks read-only. */
  async tools(readOnlyOnly: boolean, status?: (m: string) => void): Promise<ToolSpec[]> {
    await this.ensure(status);
    const max = cfg().get<number>("mcp.maxTools", 60);
    const out: ToolSpec[] = [];
    for (const c of this.conns.values()) for (const tl of c.tools) if (!readOnlyOnly || tl.readOnly) out.push(tl.spec);
    return out.slice(0, max);
  }

  has(name: string): boolean {
    return this.byTool.has(name);
  }

  isReadOnly(name: string): boolean {
    return this.byTool.get(name)?.readOnly === true;
  }

  async call(name: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<{ ok: boolean; out: string }> {
    const hit = this.byTool.get(name);
    if (!hit?.conn.client) return { ok: false, out: `MCP tool ${name} is not available.` };
    try {
      const res = await hit.conn.client.callTool({ name: hit.tool, arguments: args }, undefined, { signal, timeout: CALL_TIMEOUT });
      return { ok: res.isError !== true, out: resultText(res as Parameters<typeof resultText>[0]) };
    } catch (err) {
      return { ok: false, out: `MCP error: ${err instanceof Error ? err.message : String(err)}` };
    }
  }

  /** "AI Router: MCP servers": state of each server, reconnect, open the config. */
  async showStatus(): Promise<void> {
    await this.ensure();
    type P = vscode.QuickPickItem & { act?: "reload" | "open" | "settings" };
    const items: P[] = [...this.conns.values()].map((c) => ({
      label: `${c.client ? "$(pass-filled)" : "$(error)"} ${c.config.name}`,
      description: c.client ? t("{0} tools", String(c.tools.length)) : c.error,
      detail: `${c.config.source} · ${c.config.type === "stdio" ? `${c.config.command} ${(c.config.args ?? []).join(" ")}` : c.config.url}`,
    }));
    for (const s of this.skipped) items.push({ label: "$(warning) " + s });
    if (!items.length) items.push({ label: t("No MCP servers configured yet."), detail: t("Add them to .vscode/mcp.json, .mcp.json or the setting localAiRouter.mcp.servers.") });
    items.push(
      { label: "", kind: vscode.QuickPickItemKind.Separator },
      { label: "$(refresh) " + t("Reconnect all"), act: "reload" },
      { label: "$(json) " + t("Open .vscode/mcp.json"), act: "open" },
      { label: "$(gear) " + t("Open AI Router MCP settings"), act: "settings" },
    );
    const pick = await vscode.window.showQuickPick(items, { title: t("MCP servers") });
    if (pick?.act === "reload") {
      await this.reset();
      await this.showStatus();
    } else if (pick?.act === "open") {
      const f = vscode.workspace.workspaceFolders?.[0];
      if (!f) return;
      const uri = vscode.Uri.joinPath(f.uri, ".vscode", "mcp.json");
      try {
        await vscode.workspace.fs.stat(uri);
      } catch {
        const sample = { servers: { filesystem: { type: "stdio", command: "npx", args: ["-y", "@modelcontextprotocol/server-filesystem", "${workspaceFolder}"] } } };
        await vscode.workspace.fs.writeFile(uri, new TextEncoder().encode(JSON.stringify(sample, null, 2) + "\n"));
      }
      await vscode.window.showTextDocument(uri);
    } else if (pick?.act === "settings") {
      await vscode.commands.executeCommand("workbench.action.openSettings", "localAiRouter.mcp");
    }
  }

  dispose(): void {
    this.subs.forEach((d) => d.dispose());
    void this.reset();
  }
}
