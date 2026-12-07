## Local AI Router 0.14.2 (preview)

Chat with local AI first (Ollama, LM Studio, llama.cpp, Jan) and Claude only for advanced tasks, inside VS Code.

### Install
1. Download `local-ai-router-0.14.2.vsix` below.
2. VS Code → Extensions view → `…` menu → **Install from VSIX…** (or `code --install-extension local-ai-router-0.14.2.vsix`).
3. Needs VS Code 1.104+. For local AI install Ollama and pull a model (`/pull` in the chat). Claude is optional (AI Router: Sign in to Claude).
4. Open the chat: AI Router icon in the right side bar, or `Cmd/Ctrl+Alt+A`.

Optional: unzip `ai-router-skills.zip` into `~/.ai-router/skills/` for 47 skills (embedded, automotive/ISO, testing, security, PDF...).

### Highlights since 0.10
- Agent mode (Ask / Plan / Manual / Auto-run) with checkpoints, review and undo.
- `@file` mentions, pasted images, context meter, auto-compact, slash commands (`/init`, `/review`, `/model`, `/pull`, `/mcp`).
- Live command output, background jobs, MCP servers.
- Small-context local agent: repo map, observation masking, detailed skills on demand.
- Chat in an editor tab.
- Semantic search (RAG) over code, documents and PDFs with a local embedding model (new in 0.14.2).

Full list: CHANGELOG.md. Please report problems in Issues.
