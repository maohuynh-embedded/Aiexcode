## Local AI Router 0.14.6 (preview)

Chat with local AI first (Ollama, LM Studio, llama.cpp, Jan) and Claude only for advanced tasks, inside VS Code.

### Install
1. Download `local-ai-router-0.14.6.vsix` below.
2. VS Code → Extensions view → `…` menu → **Install from VSIX…** (or `code --install-extension local-ai-router-0.14.6.vsix`).
3. Needs VS Code 1.104+. For local AI install Ollama and pull a model (`/pull` in the chat). Claude is optional (AI Router: Sign in to Claude).
4. Open the chat: AI Router icon in the right side bar, or `Cmd/Ctrl+Alt+A`.

Optional: unzip `ai-router-skills.zip` into `~/.ai-router/skills/` for 79 skills (embedded, automotive/ISO, testing, security, PDF...).

### New in 0.14.6
- The agent no longer stops when Ollama rejects a broken tool call ("invalid arguments in call to tool ... repair failed", HTTP 500, seen with gemma4): the step is asked again with the tools in the prompt and the call is read from the text.
- Fixed abort listeners piling up during long agent runs (MaxListenersExceededWarning).

### Also in 0.14.5
- Edits land more often with small models: `edit_file` tolerates trailing spaces, wrong indentation, copied line numbers and blank lines; Aider-style SEARCH/REPLACE blocks are applied; a miss shows the closest lines.
- Eval harness: `npm run eval -- --model <ollama model>` runs 23 C/Python/JavaScript tasks with hidden tests and reports success rate, steps, minutes and tool errors per model.
- 12 test skills: GoogleTest/GoogleMock, Unity/CMock/Ceedling, CppUTest, Catch2, pytest, Jest/Vitest, JUnit/Mockito, xUnit/NUnit, VectorCAST, TESSY, LDRA/Parasoft, and a guide to pick the tool.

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
- Semantic search (RAG) over code, documents and PDFs with a local embedding model (new in 0.14.6).

Full list: CHANGELOG.md. Please report problems in Issues.
