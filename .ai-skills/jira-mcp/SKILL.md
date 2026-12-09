---
name: jira-mcp
description: Connect AI agents to Jira and Confluence through MCP: Atlassian Rovo MCP server (Cloud, OAuth or API token) or mcp-atlassian (Server/Data Center), configure .vscode/mcp.json, safe read-only use; MCP Jira, kết nối Jira với AI
---
**Options**
- **Atlassian Rovo MCP server** (official, Cloud only): remote HTTP endpoint `https://mcp.atlassian.com/v2/mcp` (v1 `/v1/mcp` still works; the old `/v1/sse` stops after June 2026). Auth: OAuth 2.1 in the browser, or API token (Basic `email:token`, enabled by an org admin) for headless use. Tools: search with JQL, read/create/edit issues, transitions, comments, Confluence pages.
- **mcp-atlassian** (open source, `sooperset/mcp-atlassian`): runs locally (uvx/Docker), works with Cloud AND Server/Data Center via `JIRA_URL` + `JIRA_PERSONAL_TOKEN` (or `JIRA_USERNAME` + `JIRA_API_TOKEN`); `READ_ONLY_MODE=true` to block writes.

**Setup in this extension** (`.vscode/mcp.json` or setting `localAiRouter.mcp.servers`), then `/mcp` in the chat to check:
```json
{ "servers": {
  "atlassian": { "type": "http", "url": "https://mcp.atlassian.com/v2/mcp" },
  "jira-dc": { "command": "uvx", "args": ["mcp-atlassian"],
               "env": { "JIRA_URL": "https://jira.company.com", "JIRA_PERSONAL_TOKEN": "${env:JIRA_PAT}", "READ_ONLY_MODE": "true" } }
} }
```
**Use safely**: start read-only; the agent asks before write tools; for bulk changes prefer a reviewed script (jira, jira-report-bot). Company Jira on a private network needs the local server (mcp-atlassian), not the cloud endpoint. Small local models handle 5–10 tools best: set `localAiRouter.mcp.maxTools` or enable only the Jira tools you need.
