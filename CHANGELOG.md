# Changelog

## 0.14.7
- "tiếp tục" / "continue" right after an agent run goes on from that run's own messages (files read, command output), instead of starting over.
- A local AI server that stops sending data (e.g. Ollama stuck in "Stopping...") no longer hangs the chat: after 5 min without a first byte or 2 min of silence the request fails with a clear message and is retried once.
- Thinking stays off for the rest of an agent run once a model used its whole output on thinking; a cut-off answer is continued instead of replaced; the "no answer" message stays in the chat.
- Chat and agent use the same Ollama context size per model, so switching between them does not reload the model.
- Skill picking: "UT/IT/ST" and plurals are understood; the project's own test tool (GoogleTest, Ceedling, CppUTest, Catch2, pytest, Jest/Vitest...) is preferred; commercial tool skills (Cantata, VectorCAST, TESSY, LDRA/Parasoft) are picked only when asked for or used by the project (`requires`).
- Skills ship inside the extension (`skills.builtin`): no skill pack to unzip. A project or user skill with the same name wins.
- New skills: pull-request-workflow, gitlab-workflow, v-model-development, scrum-agile, release-versioning.
- "Continue" works after an agent run: the chat history keeps the steps the agent took and its unfinished tasks, also when the run ended without a summary; the agent is told not to redo them.
- `write_file` refuses to damage an existing file: placeholders like "... existing code ...", thinking text, or cutting a large file to a fraction (seen in Continue/Cline issues with Qwen models).
- Local chat answers are capped (some models never stop); Ollama context sizes come in a few fixed steps, and inline suggestions use a fixed 8K context, so the model is not reloaded on every request and long prefixes are not cut.
- Agent no longer ends silently when a local model spends its whole output on thinking or replies with nothing (seen with gemma4:12b after read_file): it is asked, without thinking, to do the next step (up to 2 times); otherwise a clear message is shown.
- When a local model prints the code in its answer instead of writing the file (and nothing was changed yet), it is asked to save it with write_file/edit_file.
- `edit_file` re-indents to the file's own unit: tabs stay tabs, 2-space text from the model becomes 4 spaces in a 4-space file. An old_text of only whitespace is refused instead of matching a blank line.
- The fallback for broken tool-call JSON respects `agent.toolMode: native`.
- C-only skills (cantata-unit-test, freertos, zephyr-rtos, rtos-firmware, jlink-debugging, autosar) are scoped to C/C++ files and python-tooling to Python.
- Eval: same recovery as the extension, `--think` to leave thinking on, nudge count in the report.
- New skill test-case-design: positive, negative and boundary cases, black-box (equivalence partitioning, boundary values, decision table, state transition, pairwise; ISO/IEC/IEEE 29119-4) and white-box (statement, branch, MC/DC; ISO 26262-6 Tables 7-12). The test tool skills point to it, and "Generate tests" asks for positive, negative and boundary cases.
- Standards skills reviewed against current editions: automotive-spice uses ASPICE 4.0 process names, misra-c covers MISRA C:2023/2025 and MISRA Compliance:2020, iso-26262 and iso-21434 name their editions. New skills: sotif-iso-21448, iec-61508-functional-safety (with IEC 61511, IEC 62061, EN 50716, IEC 62304, DO-178C), sei-cert-c, misra-cpp (MISRA C++:2023 / AUTOSAR C++14), iso-25010-quality-model. 90 built-in skills.
- Eval (gemma4:12b): 20/23 tasks solved, 0 failed edits.

## 0.14.6
- Agent: when Ollama rejects a broken tool call ("invalid arguments in call to tool ... repair failed", HTTP 500, seen with gemma4), the step is asked again with the tools in the prompt and the call is read from the text, instead of stopping the run.
- Fixed abort listeners piling up on long agent runs (MaxListenersExceededWarning).
- First eval numbers (gemma4:12b, 7 C tasks): 5/7 solved, 0 failed edits out of 8 (6 saved by the fuzzy matching).

## 0.14.5
- Reliable edits: `edit_file` matches text copied imperfectly (trailing spaces, indentation, line numbers from `read_file`, blank lines), re-indents the new text to the file, and only accepts a unique match; on a miss it shows the closest lines and suggests `write_file` for small files.
- Aider-style SEARCH/REPLACE blocks in a model's answer are applied as edits (an empty SEARCH creates the file).
- Eval harness (`npm run eval`): 23 tasks on C, Python and JavaScript fixtures with hidden tests, run against real Ollama models with the extension's own prompt and tools; reports success, steps, minutes, tool errors and edit statistics. `--selftest` validates the tasks.
- 12 new test skills: googletest, unity-cmock-ceedling, cpputest, catch2, pytest-testing, jest-vitest, junit-mockito, dotnet-xunit-nunit, vectorcast, tessy, ldra-parasoft, unit-test-tool-selection (which tool to use and how concepts map between them).

## 0.14.4
- Agent prompts follow current agent-design lessons: no emphasis words; a short prompt for Claude (goal, rules, done criteria) and five explicit steps for small local models; "done" = build and relevant tests pass, checked once at the end instead of after every edit.
- The agent is told its step budget, and after each step how many steps and minutes are used; near the limit it is asked to finish and summarize.
- `/audit`: rule-based check (no model call) of AGENTS.md, CLAUDE.md, skills and commands for emphasis words, verify-every-step loops, forced sub-agents or thinking formats, tiny token budgets, long fixed procedures, long always-sent files, weak skill descriptions and missing done criteria. `/audit all` includes global skills.
- Skills cleaned with the same rules (no capitalised emphasis, incremental-implementation checks per finished step).

## 0.14.3
- Agent works with any local model: tool calls written as JSON text are read anywhere in the answer (plain, ```json, `<tool_call>`, arrays); models without tool support get the tools in the prompt (`agent.toolMode`).
- Wrong or shortened paths are matched to the existing file with the same ending.
- Inline suggestions with project context like Continue: definitions near the cursor from the language server, included/imported files' signatures, similar code from recent files; language-aware header and block end; cache while typing; block after a describing comment.
- Skills: scope by `languages` / `globs` / `applyTo`, project language detection, selection by meaning with the embedding model; the language is no longer a keyword.
- Local answers: Ollama context sized to the input (`local.maxContextTokens`); input larger than the context is read in parts (`local.splitLargeInput`).
- `repo_map` / `file_outline` use language-server symbols when available.
- 20 new skills: lang-c, lang-cpp, lang-rust, lang-python, lang-typescript, lang-go, lang-java-kotlin, lang-csharp, input-chunking, integration-testing, agent-tool-design, jira, jira-mcp, jira-report-bot, freertos, zephyr-rtos, jlink-debugging, test-reporting, coverage-check, cantata-unit-test; PDF-to-chunks reference for pdf-processing.

## 0.14.2
- Semantic search (RAG): `semantic_search` agent tool over code, documents and PDFs; hybrid embeddings (Ollama `/api/embed` or OpenAI-compatible `/v1/embeddings`) + BM25 with rank fusion; incremental index per workspace; commands "Build semantic index" and "Search project by meaning"; settings `localAiRouter.rag.*`.
- New skill rag-retrieval (with reference: Python RAG, BM25/RRF, chunking specs and datasheets, evaluation, model choice).

## 0.14.1
- AGENTS.md for this repository; `/init` writes a shorter, fact-checked AGENTS.md (300-600 tokens).
- New skills: agents-md (with template and examples), ai-agent-task-guide.

## 0.14.0
- Local agent keeps its context small: `repo_map` and `file_outline` tools, outline instead of whole text for big files, observation masking of old tool outputs (in batches, cache friendly), shorter command output, prompt rules to map first and write early.
- Skills can have a detailed `reference.md`; it is added while the budget allows and readable with `read_skill`. Local skill budget 1500 → 2500 tokens.
- New skill unit-test-framework; detailed references for 12 skills; local-context-budget rewritten and always used by local agent runs.

## 0.13.0
- Chat in an editor tab (⧉ button or "AI Router: Open chat in editor tab").
- `/pull` downloads Ollama models with progress in the chat; `/model` offers it too.
- Marketplace metadata: icon, repository, keywords, changelog.

## 0.12.0
- Agent commands stream their output live, with Stop and Run in background; long commands move to the background; `command_output` and `stop_command` tools; background jobs listed above the input.
- MCP servers (stdio, streamable HTTP, SSE) from `.vscode/mcp.json`, `.mcp.json` or `localAiRouter.mcp.servers`; `/mcp`.
- Skill auto-selection reads the whole description; smaller file reads for local agents.
- 33 compact skills for local models in the repository's `.ai-skills/`.

## 0.11.1
- Fix "fetch failed" when a big local model needs more than 5 minutes before answering; clearer connection errors with one retry.

## 0.11.0
- `@file` / `@folder` mentions, drag and drop from the Explorer, pasted images for vision models.
- Context meter, auto-compact and `/compact`; `/init`, `/review`, `/model`, `/clear`, `/help` and custom commands in `.ai-commands/`; ↑ / ↓ input history.

## 0.10.0
- Checkpoints per turn: files-changed card, review diffs, undo file / turn, rewind code and/or conversation.
- Plan mode, task list, thinking display.

## 0.9.0
- Agent mode: Ask / Manual / Auto-run with tool calling for Ollama, OpenAI-compatible servers and Claude. Safer Apply buttons.

## 0.8.0
- Chat in the secondary side bar with a Claude Code-like layout and saved conversations.

## 0.7.0
- Models in VS Code's Chat model picker and the `@router` chat participant.

## 0.6.0
- Skills folder shared by every model (Claude / Codex / ChatGPT formats).

## 0.5.0 and earlier
- Chat panel with Apply, local-first routing with Claude for advanced tasks, inline suggestions, test generation, token tracking and budgets, `.aiignore`, English and Vietnamese.
