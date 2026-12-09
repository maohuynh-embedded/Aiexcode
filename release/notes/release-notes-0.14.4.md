## Local AI Router 0.14.4 (preview)

Chat with local AI first (Ollama, LM Studio, llama.cpp, Jan) and Claude only for advanced tasks, inside VS Code.

### Install
1. Download `local-ai-router-0.14.4.vsix` below.
2. VS Code → Extensions view → `…` menu → **Install from VSIX…** (or `code --install-extension local-ai-router-0.14.4.vsix`).
3. Needs VS Code 1.104+. For local AI install Ollama and pull a model (`/pull` in the chat). Claude is optional (AI Router: Sign in to Claude).
4. Open the chat: AI Router icon in the right side bar, or `Cmd/Ctrl+Alt+A`.

Optional: unzip `ai-router-skills.zip` into `~/.ai-router/skills/` for 67 skills (embedded, automotive/ISO, testing, security, PDF...).

### New in 0.14.4
- Agent prompts without emphasis words: short for Claude, five clear steps for small local models; done = build + tests pass, checked once at the end.
- The agent sees its step and time budget after each step.
- `/audit` checks AGENTS.md, CLAUDE.md, skills and commands for agent anti-patterns (no model call, no tokens).

### Also in 0.14.3
- The agent works with any local model: tool calls printed as JSON text are understood; models without tool support get the tools in the prompt.
- Wrong or shortened file paths from small models are corrected.
- Inline suggestions with project context like Continue (definitions, imports, similar code), language-aware, cached while typing.
- Skills scoped by language (`languages`/`globs`/`applyTo`) and picked by meaning.
- Long inputs are no longer cut silently by Ollama: bigger context, or reading in parts.
- 20 new skills: one per language, Jira (REST, MCP, report bot), FreeRTOS, Zephyr, J-Link, Cantata, coverage, test reports, integration tests, input chunking, tool building.

### Highlights since 0.10
- Agent mode (Ask / Plan / Manual / Auto-run) with checkpoints, review and undo.
- `@file` mentions, pasted images, context meter, auto-compact, slash commands (`/init`, `/review`, `/model`, `/pull`, `/mcp`).
- Live command output, background jobs, MCP servers.
- Small-context local agent: repo map, observation masking, detailed skills on demand.
- Chat in an editor tab.
- Semantic search (RAG) over code, documents and PDFs with a local embedding model (new in 0.14.4).

Full list: CHANGELOG.md. Please report problems in Issues.
