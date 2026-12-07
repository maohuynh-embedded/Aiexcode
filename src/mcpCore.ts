// MCP (Model Context Protocol) servers: config parsing and tool naming. Pure helpers (no vscode import).

export interface McpServerConfig {
  name: string;
  type: "stdio" | "http" | "sse";
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  cwd?: string;
  url?: string;
  headers?: Record<string, string>;
  /** Where it was found, shown to the user. */
  source: string;
}

const isObj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const strMap = (v: unknown): Record<string, string> | undefined =>
  isObj(v) ? Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x === "string") as [string, string][]) : undefined;

/**
 * Reads servers from any of the common formats:
 * VS Code `.vscode/mcp.json` ({ servers }), Claude Code / Cursor `.mcp.json` ({ mcpServers }), or a plain map (settings).
 * Servers that need VS Code input variables (${input:...}) or are disabled are skipped, with a reason.
 */
export function parseServers(json: unknown, source: string, vars: Record<string, string> = {}): { servers: McpServerConfig[]; skipped: string[] } {
  const servers: McpServerConfig[] = [];
  const skipped: string[] = [];
  if (!isObj(json)) return { servers, skipped };
  const map = isObj(json.servers) ? json.servers : isObj(json.mcpServers) ? json.mcpServers : json;
  const sub = (s: string) => s.replace(/\$\{(workspaceFolder|userHome|env:[A-Za-z_][\w]*)\}/g, (m, k: string) => (k.startsWith("env:") ? vars[k] ?? "" : vars[k] ?? m));
  for (const [name, raw] of Object.entries(map)) {
    if (!isObj(raw)) continue;
    if (raw.disabled === true || raw.enabled === false) continue;
    if (JSON.stringify(raw).includes("${input:")) {
      skipped.push(`${name}: uses \${input:...} variables (set the values in AI Router's own setting instead)`);
      continue;
    }
    const url = typeof raw.url === "string" ? sub(raw.url) : undefined;
    const command = typeof raw.command === "string" ? sub(raw.command) : undefined;
    const t = String(raw.type ?? (url ? "http" : "stdio")).toLowerCase();
    const type: McpServerConfig["type"] = t === "sse" ? "sse" : t === "http" || t === "streamable-http" || t === "streamablehttp" ? "http" : "stdio";
    if (type === "stdio" && !command) {
      skipped.push(`${name}: no command`);
      continue;
    }
    if (type !== "stdio" && !url) {
      skipped.push(`${name}: no url`);
      continue;
    }
    const env = strMap(raw.env);
    const headers = strMap(raw.headers);
    servers.push({
      name,
      type,
      command,
      args: Array.isArray(raw.args) ? raw.args.map((a) => sub(String(a))) : undefined,
      env: env && Object.fromEntries(Object.entries(env).map(([k, v]) => [k, sub(v)])),
      cwd: typeof raw.cwd === "string" ? sub(raw.cwd) : undefined,
      url,
      headers: headers && Object.fromEntries(Object.entries(headers).map(([k, v]) => [k, sub(v)])),
      source,
    });
  }
  return { servers, skipped };
}

/** Tool name the model sees: mcp__server__tool, only [A-Za-z0-9_-], at most 64 characters. */
export function toolName(server: string, tool: string): string {
  const clean = (s: string) => s.replace(/[^A-Za-z0-9_-]+/g, "_");
  const full = `mcp__${clean(server)}__${clean(tool)}`;
  if (full.length <= 64) return full;
  // Keep it unique with a short hash of the full name.
  let h = 0;
  for (const ch of full) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return full.slice(0, 57) + "_" + h.toString(36).slice(0, 6);
}

/** What identifies a server for the "trust once" question: changing the command asks again. */
export function trustKey(s: McpServerConfig): string {
  return JSON.stringify([s.name, s.type, s.command, s.args ?? [], s.url ?? "", s.cwd ?? ""]);
}

/** Text of a tools/call result for the model. Images and other binary content are described, not sent. */
export function resultText(result: { content?: unknown; structuredContent?: unknown; toolResult?: unknown }): string {
  const parts: string[] = [];
  const content = Array.isArray(result.content) ? result.content : [];
  for (const c of content as Record<string, unknown>[]) {
    if (c?.type === "text" && typeof c.text === "string") parts.push(c.text);
    else if (c?.type === "image") parts.push(`[image ${String(c.mimeType ?? "")} not shown]`);
    else if (c?.type === "audio") parts.push(`[audio not shown]`);
    else if (c?.type === "resource" && isObj(c.resource)) {
      const r = c.resource as Record<string, unknown>;
      parts.push(typeof r.text === "string" ? `Resource ${String(r.uri ?? "")}:\n${r.text}` : `[resource ${String(r.uri ?? "")}]`);
    } else if (c?.type === "resource_link") parts.push(`[link ${String(c.uri ?? "")}]`);
  }
  if (!parts.length && result.structuredContent !== undefined) parts.push(JSON.stringify(result.structuredContent, null, 1));
  if (!parts.length && result.toolResult !== undefined) parts.push(JSON.stringify(result.toolResult, null, 1));
  return parts.join("\n") || "(no output)";
}

/** JSON schema from a server, made safe for every provider (object type, properties present). */
export function safeSchema(schema: unknown): { type: "object"; properties: Record<string, unknown>; required?: string[] } {
  const s = isObj(schema) ? schema : {};
  const properties = isObj(s.properties) ? s.properties : {};
  const required = Array.isArray(s.required) ? s.required.filter((x): x is string => typeof x === "string" && x in properties) : undefined;
  const { required: _drop, $schema: _s, ...rest } = s;
  return { ...rest, type: "object", properties, ...(required?.length ? { required } : {}) } as { type: "object"; properties: Record<string, unknown>; required?: string[] };
}
