# Local AI Router (preview 0.14.7)

**English** · Tiếng Việt: xem file `README.vi.md`

A VS Code extension that connects local AI and Claude, **local first to save tokens**.

## Language
The UI (commands, menus, settings, messages) follows VS Code's display language: English or Vietnamese. Change it with **Configure Display Language**.
The language the AI answers in is set by `localAiRouter.answerLanguage`: `auto` (follows VS Code), `en`, `vi`.

## First run: local AI
If no local AI is found, the extension tells you and the **AI Router** panel shows what to do next:
- **Nothing installed** → install **Ollama** (recommended, ollama.com) or **LM Studio** (lmstudio.ai).
- **Installed but not running** → one click starts it.
- **Running but no models** → it suggests models that fit your RAM and downloads them with `ollama pull` in a terminal:

| RAM | Chat / explain / refactor | Inline suggestions |
|---|---|---|
| < 12 GB | `gemma3:4b` | `qwen2.5-coder:1.5b-base` |
| 12–24 GB | `qwen2.5-coder:7b` | `qwen2.5-coder:1.5b-base` |
| ≥ 24 GB | `qwen3-coder:30b` | `qwen2.5-coder:7b-base` |

Change the suggestions with `localAiRouter.setup.suggestedModels`. Command: **AI Router: Install / start local AI**.

## Connecting Claude
Command **AI Router: Sign in to Claude** (or the account icon on the panel) offers two ways:
1. **Sign in with browser**: uses Anthropic's `ant` CLI (`ant auth login`). The extension installs it with Homebrew on macOS if needed, opens the terminal, and detects the sign-in by itself. No key to copy.
2. **Paste an API key**: create one at platform.claude.com → Settings → API Keys (starts with `sk-ant-`). Stored in VS Code SecretStorage (Keychain on macOS).

A claude.ai Pro/Max subscription **cannot** be used by extensions: the Claude API needs a Claude Console account with credits (Settings → Billing). Some Max/Team plans include monthly API credits you can claim on claude.ai → Settings → Billing.

## Inline suggestions
While you type, a local model proposes code as grey ghost text; press **Tab** to accept. It never uses Claude, so it costs no tokens.
- Prefers models with FIM (fill-in-the-middle) support, e.g. `qwen2.5-coder:*-base`. Chat-only models also work, slower.
- The status bar shows the model in use (`✨ qwen2.5-coder:1.5b-base`); click it to turn suggestions on/off.
- Small files are sent whole, so suggestions reuse your existing functions and test style. After `test("`, `it(`, `{`, `=>` or a comment that describes what to write, the suggestion can be a whole block (up to 25 lines).
- **Project context, like Continue:** each suggestion also gets, as comments in front of the code, the definitions of the functions and types used near the cursor (from the language server: C headers, Rust crates, TS modules...), the signatures of the files the current file includes or imports, and similar code from files you opened recently. `inlineSuggest.projectContext`, `inlineSuggest.contextChars`.
- **Language aware:** the header uses the file's comment syntax, and a suggestion stops where the block ends (closing brace in C/C++/Rust/TS, dedent in Python).
- **Fewer GPU calls:** while you type the characters of a suggestion, the rest is shown from a cache without asking the model again.
- Reasoning models (Qwen 3.x...) are asked to answer without thinking, so they do not use up the length limit.
- Nothing appears? Put the cursor there and run **AI Router: Check inline suggestions at cursor**: Output → AI Router shows the model, time and raw answer.
- Settings: `localAiRouter.inlineSuggest.*` (model, debounce, length, `debugLog`).

## Generating tests
Select a function and run **AI Router: Generate tests** (also in the right-click menu). It uses the test framework already in your file, and asks for positive, negative and boundary cases and branch coverage (see the built-in **test-case-design** skill).

## Quick start
- Select code (or nothing, to use the whole file), press **Ctrl+Shift+A** on macOS (Windows/Linux: Ctrl+Alt+A) and pick a task.
- Or right-click in the editor → **AI Router**: Explain, Analyze problems, Write comments, Refactor, Ask online AI, Ask about open files.
- **Ctrl+Shift+O** on macOS (Windows/Linux: Ctrl+Alt+Shift+A): ask Claude directly.
- **Ctrl+Shift+T** on macOS (Windows/Linux: Ctrl+Alt+T): generate tests.
- Change any shortcut in Keyboard Shortcuts (Cmd+K Cmd+S), search "AI Router".
- Answers appear in the **Chat** panel (see below).
- Why each request went local or online is logged in Output → "AI Router".

## Chat panel

The chat now sits in the **right-hand (secondary) side bar**, next to Chat and Claude Code, with a conversation title, **History** (🕘, reopen earlier conversations of this workspace) and **New chat** (＋). The input box holds the attached-file chip, the Auto / Local / Claude switch and the send button. If you do not see it, run "AI Router: Open chat" (Ctrl+Shift+I) or View > Appearance > Secondary Side Bar.

Click the **AI Router** icon in the activity bar → **Chat** (or **Ctrl+Shift+I** on macOS, Ctrl+Alt+I elsewhere). It works like Copilot Chat:
- Type a question; answers stream in with formatted markdown and code. **Stop** cancels.
- The 📎 checkbox attaches the current file or selection. The conversation is remembered until **New chat**.
- Mode switch: **Auto** (local first, Claude for advanced tasks), **Local** (never uses Claude), **Claude** (always online).
- Each answer shows whether it ran locally or on Claude, the model, why it was routed there, and time / tokens / cost.
- Editor commands (Explain, Generate tests, Refactor...) also answer in the chat.

### Applying changes
Every code block has buttons: **✓ Apply**, Copy, Insert, Replace selection, New file.
**Apply** (when the question was about a file or selection) opens a diff of the current code against the AI's version; press **Accept** to write it into the file, or **Discard**. Indentation is kept, and the changed code is selected afterwards so you can undo with Cmd+Z.

## Agent mode (Ask / Manual / Auto-run)

The button at the bottom left of the chat input (or **Shift+Tab**) switches what the AI may do:

- **💬 Ask:** answers only, changes nothing (as before).
- **✋ Manual:** the AI works like Claude Code: it lists and reads files, creates folders, writes and edits files and runs commands, but asks before each change or command. The card has **Allow**, **Always allow in this chat**, **View diff** and **Deny**. Reading files never asks.
- **⚡ Auto-run:** the AI does everything by itself. Risky commands (`rm -rf`, `sudo`, `git push`, `curl | sh`, publish...) still ask.

Each step appears as a small card (📄 read_file, ✏️ write_file, ▶ run_command...) that you can open to see the output. The agent only works inside the open folder, never sends `.aiignore` files to Claude and hides secrets it finds.

The agent needs a model that can call tools: a local one such as qwen3, qwen2.5, llama3.1 or gpt-oss (the biggest one is used; pick one with `localAiRouter.agent.localModel`), or Claude. In Auto model mode the local model is used first; Claude is asked once per run and each step counts against the budget.

**Apply buttons:** shell blocks now get **▶ Run** (runs in the AI Router terminal after asking); blocks with a file name above them (or in their first-line comment) get **✓ Apply → file** that creates or updates that file after a diff; folder trees only get Copy. Apply on the attached file refuses a block of another language.

## Reviewing and undoing AI changes

- After a turn that changed files, a **files changed** card lists each file with `+added −removed`. **Review** opens *before ↔ after* in the diff editor, where each block can be reverted with its gutter arrow. **Undo** puts one file back; **Undo all** the whole turn.
- Hover your message and click **↺** to rewind: code and conversation, code only, or conversation only. Your message comes back in the input so you can change it. (Commands the agent ran cannot be undone.)
- **📋 Plan** (a fourth permission, Shift+Tab): the AI only reads the project and writes a numbered plan. Buttons under the plan carry it out with Manual or Auto-run.
- The agent keeps a **task list** for multi-step work, and thinking models show their reasoning in a folded **💭 Thinking** block.

## Mentions, images and commands

- **Chat in an editor tab:** the ⧉ button at the top of the chat (or "AI Router: Open chat in editor tab") moves the chat into a wide editor tab; close the tab to bring it back to the side bar.
- **Download models from the chat:** `/pull qwen3:8b`, or `/pull` alone for models suggested for your RAM; progress shows in the chat.
- **@ mentions:** type `@` for a file or folder list (`@src/` adds the folder's file list). Mentioned files go to the AI with your message; `.aiignore` files only go to a local AI. Drag files from the Explorer into the input with **Shift** held to add them as `@path`. Click a mention in a sent message to open it.
- **Images:** paste (Cmd/Ctrl+V) or drop screenshots into the input (max 5, 5 MB each). They go to vision models only (local models with vision, or Claude).
- **Context meter:** `◔ 42%` next to the permission button shows how full the model's context was for the last answer.
- **Auto-compact:** when the history passes `localAiRouter.chat.autoCompactTokens` (6000), older turns are summarized by a local AI. `/compact [what to keep]` does it now.
- **Commands** (type `/` at the start): `/init` writes AGENTS.md for the project, `/review` reviews uncommitted git changes, `/compact`, `/clear`, `/model` (pick a model or install one), `/help`.
- **Custom commands:** a Markdown file in `.ai-commands/` (project) or `~/.ai-router/commands/` becomes `/file-name`. Optional front matter: `description:` and `permission: ask|plan|manual|auto`. `$ARGUMENTS` is replaced by what you type after the command.
- **↑ / ↓** in an empty input brings back earlier messages.

## Big projects on a local model

Local models have small context windows, so the agent works like Aider and SWE-agent:
- **repo_map** gives the model each source file with its functions and line numbers (regex-based, like Aider's repository map), and **file_outline** does it for one file. Reading a big file without a line range returns its outline and first 60 lines.
- **Observation masking**: only the newest 3 tool outputs stay in full; older ones become a one-line note, in batches so Ollama can keep reusing its prompt cache. Research (“The Complexity Trap”, NeurIPS 2025) found this works as well as LLM summaries at much lower cost.
- The local system prompt tells the model to map first, read by line range, and write early; the **local-context-budget** skill is always added for local agent runs when you have it.
- **Skill details on demand**: a skill folder can hold `reference.md` next to `SKILL.md`. Its text is added while the skill budget allows (`skills.maxTokensLocal`, now 2500), and the agent can read the rest with the `read_skill` tool.

## Small and older local models

- **Tool calls written as text:** many local models (llama3.1, qwen2.5-coder...) print `{"name": "read_file", "arguments": {...}}` instead of a real tool call, sometimes after a sentence. The agent finds such JSON anywhere in the answer (plain, in a ```json block or in `<tool_call>` tags) and runs it when the name is one of its tools. Models without tool support get the tools described in the prompt instead (`agent.toolMode`: `auto`, `native`, `text`), so any local model can run the agent.
- **Wrong paths:** when a model shortens or mangles a path (`project/README.md` for `rust_project/project/README.md`, or an absolute path from another machine), the file with the same ending is used, or the agent gets a list of candidates.
- **Big inputs:** Ollama's default context is only a few thousand tokens and cuts longer input silently. The context window now grows with the input (up to `local.maxContextTokens`, 32K by default, and the model's limit). Input that is still too big is read in parts: each part is filtered for what the question needs, then the model answers from the result (`local.splitLargeInput`).
- **Edits that land:** `edit_file` accepts text copied imperfectly: trailing spaces, lost or changed indentation (the new text gets the file's indentation), line numbers copied from `read_file`, extra blank lines. Only a unique match is used. When nothing matches, the agent gets the closest lines with their numbers (and, for small files, the hint to rewrite the whole file). Aider-style `<<<<<<< SEARCH / ======= / >>>>>>> REPLACE` blocks under a file path are also applied, since many coder models are trained on that format.
- **Recovering instead of stopping:** when a model spends its whole answer on thinking or replies with nothing, it is asked again without thinking (up to 2 times); a cut-off answer is continued; a model that prints code instead of saving it is asked to write the file; broken tool-call JSON (Ollama HTTP 500) switches to tools in the prompt. `write_file` refuses to damage a file (placeholders like "... existing code ...", thinking text, cutting a large file to a fraction).
- **"Continue" goes on where the agent stopped:** typing "continue" / "tiếp tục" right after an agent run reuses that run's messages; later turns keep the steps done and the unfinished tasks, so the model does not redo them.
- **No hangs:** a local server that stops sending data fails after 5 min without a first byte or 2 min of silence, with a clear message, and is retried once. Chat, agent and inline suggestions use fixed Ollama context sizes, so the model is not reloaded between requests.
- **Repo map from the language server:** `repo_map` and `file_outline` use the language server's symbols when one answers (exact for C macros, Rust generics, nested types) and fall back to regexes.

## Agent prompts and /audit

The agent prompts follow current findings on agent design: plain rules without emphasis words, a short prompt for Claude and five explicit steps for small local models, a clear "done" (build and relevant tests pass) checked once at the end, and the step and time budget shown to the model after each step.
`/audit` checks the instructions your agents read (AGENTS.md, CLAUDE.md, `.ai-skills`, `.claude/skills`, `.ai-commands`...) for patterns that cost tokens or quality: emphasis words (IMPORTANT, MUST...), checking after every step, forced sub-agents or thinking formats, tiny token budgets, procedures longer than 10 steps, long always-sent files, weak skill descriptions and missing done criteria. It runs locally without a model; `/audit all` also checks your global skills.

## Semantic search (RAG)

The agent has a **semantic_search** tool: it finds the few passages of code, Markdown/text documents and PDFs that answer a question, so a local model does not need to read whole files.
- The index is built on your machine the first time it is needed (or with **AI Router: Build semantic index (RAG)**) and stored per workspace; only changed files are re-indexed.
- Search is hybrid: embeddings from your local server plus BM25 keywords, merged by reciprocal rank fusion (keywords catch exact IDs such as `SWS_Com_00123` or DTC codes).
- Embedding model: `ollama pull nomic-embed-text` (English) or `ollama pull bge-m3` / `qwen3-embedding:0.6b` (Vietnamese and mixed), then set `localAiRouter.rag.embeddingModel`. Without one, search falls back to keywords only.
- PDFs need `pdftotext` (macOS: `brew install poppler`; Windows: poppler for Windows on PATH). Results carry the page.
- **AI Router: Search project by meaning (RAG)** lets you search yourself and jump to the result.
- Settings: `rag.enabled`, `rag.embeddingModel`, `rag.include` (glob), `rag.maxFiles`. Files in `.aiignore` are never returned to Claude.

## Long-running commands and MCP servers

- Commands the agent runs show their output **live** in the tool card, with **■ Stop** and **⇲ Run in background**. A command that runs longer than `localAiRouter.agent.commandTimeoutSec` (120 s) is moved to the background instead of being killed. The agent can also start dev servers and watchers in the background itself, read their new output (`command_output`) and stop them (`stop_command`). Running background commands are listed above the input, each with a stop button; all of them stop when the window closes.
- **MCP servers**: the agent can use the tools of MCP servers from `.vscode/mcp.json` (VS Code format), `.mcp.json` (Claude Code / Cursor format) or the setting `localAiRouter.mcp.servers`. stdio, streamable HTTP and SSE servers work. Each server asks once before it starts. Read-only tools run without asking; in Plan mode only read-only tools are offered. Type `/mcp` or run "AI Router: MCP servers" to see their state, reconnect, or create `.vscode/mcp.json`.
- `localAiRouter.mcp.maxTools` (60) limits how many MCP tools a model sees: small local models get confused by long tool lists.

## VS Code Chat (model picker and @router)

AI Router also works inside VS Code's own Chat view (needs VS Code 1.104 or later):

- **Model picker:** at the bottom of the Chat input, open the model list and pick **AI Router (auto: local first)**, one of your local models, or **Claude via AI Router**. If they are not listed, run "Chat: Manage Language Models" and turn them on, or reload the window. These models have no tool calling, so they show in **Ask** mode, not in Agent mode.
- **@router:** type `@router` in Chat, with `/local`, `/claude`, `/explain`, `/tests`, `/refactor`, `/analyze` or `/comment`. Attach files with `#`. Without attachments, the open editor (selection or whole file) is used. Answers that contain code get a **✓ Apply** button (diff first) and a **New file** button.
- Token tracking, the budget, `.aiignore` and skills apply here too.

## Skills

- **Built-in skills:** 90 short skills made for small local models ship inside the extension (`skills.builtin`, on by default; a project or user skill with the same name wins). Languages (C, C++, Rust, Python, TypeScript/JavaScript, Go, Java/Kotlin, C#); test tools (GoogleTest, Unity/CMock/Ceedling, CppUTest, Catch2, pytest, Jest/Vitest, JUnit, xUnit/NUnit, Cantata, VectorCAST, TESSY, LDRA/Parasoft) and test case design (positive/negative, black-box/white-box, MC/DC); standards (ISO 26262, ISO 21448 SOTIF, ISO/SAE 21434, IEC 61508, ASPICE 4.0, MISRA C/C++, SEI CERT C, ISO 25010, AUTOSAR, CAN/UDS); workflow (git, pull requests, GitLab, V-model, Scrum, release versioning); embedded (RTOS, FreeRTOS, Zephyr, J-Link, HardFault), Jira, debugging, TDD, design, security testing, PDF, log analysis and more. Commercial test tool skills are only picked when asked for or used by the project (`requires`). The skills are summaries, not the normative text of a standard. Sources and licenses: `.ai-skills/CREDITS.md`.

Copy the skills you already use with Claude, Codex/OpenAI or ChatGPT into a folder, and every AI here (local and Claude) reads them.

- **Where:** your own folder `~/.ai-router/skills` (command "AI Router: Open skills folder" creates it with an example), the project's `.ai-skills/`, `.claude/skills/`, `.agents/skills/`, and also `~/.claude/skills`, `~/.codex/skills`.
- **Formats:** a folder with `SKILL.md` (Claude / Codex skills, front matter `name` and `description`); `AGENTS.md`, `CLAUDE.md`, `.github/copilot-instructions.md`, `.cursorrules` (project rules, always used); ChatGPT custom GPT instructions pasted into a `.md` / `.txt` file (the first line is the description); JSON `{"name", "description", "instructions"}`.
- **Use:** type `/` in the chat to pick a skill, e.g. `/commit-message`. Without `/name`, up to 2 skills whose name or description matches the question are added, by keywords and, with an embedding model installed (see RAG), by meaning (`skills.semanticSelect`). The answer shows which skills were used.
- **Scope by language:** add `languages: [rust]` and/or `globs: ["**/*.rs", "**/Cargo.toml"]` to a skill's front matter (Copilot's `applyTo` and Cursor's `globs` are read too). Such a skill is only picked when the open file (or, for Markdown/no file, the project: `Cargo.toml`, `CMakeLists.txt`, `pyproject.toml`, `package.json`...) is in that language. `/name` always works.
- **Learning:** the models are not retrained. The skill text is sent with each request (up to 2,500 tokens for local models, 6,000 for Claude, where it is cached). Edit a file and the next request uses the new version.

## How the router picks an AI
1. File matches `.aiignore` → **local only**, even if you asked for online.
2. You chose "Ask online AI" → Claude.
3. No local AI running → Claude.
4. Context above ~75% of the local model's context window → Claude.
5. Work across several files, or a refactor larger than `advancedRefactorTokens` → Claude.
6. Everything else → local. The local model is chosen by: coder models for code tasks, bigger is smarter, very slow models (<5 tok/s) are penalized. You can pin one model.
7. A local answer that is empty, very short or a refusal → you are asked whether to send it to Claude.

## Before anything goes to Claude
- **Secret scan**: API keys (Anthropic, OpenAI, AWS, GitHub, Google, Slack), private keys, JWTs, connection strings with passwords, `password = "..."`. You choose: hide them and send, use local, or cancel.
- **Local context compression**: a local model copies only the parts relevant to the question (context > 1500 tokens). Used only if it saves more than 20%.
- **Budget**: 200k tokens/day and 3M tokens/month by default. Asks before going over; warns at 80%.
- **Confirmation** with token count and estimated cost (turn off with `confirmOnline`).
- Claude **prompt caching** is on: repeated prompt prefixes are billed at a lower rate.

## Model capabilities
- On scan, the extension reads context length and FIM support (needed for autocomplete) from Ollama `/api/show`. For LM Studio / llama.cpp / Jan it guesses from the model name.
- The **Measure speed** button on the panel measures tokens/second for each local model. Results are saved and used by the router.

## Status bar
`Local 12 · Claude 3.4k`: local requests and Claude tokens today. Hover for cost and estimated savings; click for the daily/monthly table.

## Main settings
| Setting | Default | Meaning |
|---|---|---|
| `localAiRouter.answerLanguage` | `auto` | Answer language: auto / en / vi |
| `localAiRouter.inlineSuggest.enabled` | `true` | Inline code suggestions from a local model |
| `localAiRouter.inlineSuggest.model` | empty | Model for inline suggestions (empty = automatic) |
| `localAiRouter.localModel` | empty | Pin a local model, e.g. `ollama-0/qwen3.5:7b` (or click the pin icon on the panel) |
| `localAiRouter.claude.model` | `claude-opus-5-5` | Claude model for advanced tasks |
| `localAiRouter.confirmOnline` | `true` | Ask before every Claude call |
| `localAiRouter.compress.enabled` | `true` | Compress context with local AI before sending |
| `localAiRouter.budget.dailyTokens` / `monthlyTokens` | 200000 / 3000000 | Claude token budget |
| `localAiRouter.privacy.extraPatterns` | `[]` | Extra local-only file patterns besides `.aiignore` |
| `localAiRouter.endpoints` | Ollama, LM Studio, llama.cpp, Jan | Local servers to scan |

## .aiignore
**AI Router: Create / open .aiignore** creates a template at the workspace root. Syntax like `.gitignore`. Always blocked: `.env*`, `*.pem`, `*.key`, `id_rsa*`, `secrets/`.

## Adding a translation
UI strings live in `package.nls.json` / `package.nls.vi.json` (commands, settings) and `l10n/bundle.l10n.vi.json` (messages). Copy them with another language code, e.g. `package.nls.ja.json` and `l10n/bundle.l10n.ja.json`.

## Publishing to the Marketplace

1. Create a publisher with the ID `maohuynh` at https://marketplace.visualstudio.com/manage (sign in with a Microsoft account).
2. Create an Azure DevOps personal access token with the **Marketplace (Manage)** scope (organization: *All accessible organizations*).
3. `npx vsce login maohuynh` and paste the token, then `npm run publish` (bump `version` in package.json first).
4. Optional, for VSCodium / Cursor users: publish the same .vsix to Open VSX with `npx ovsx publish local-ai-router-<version>.vsix -p <token>`.

## Build and test
```
npm install
npm test          # 70 tests with simulated Ollama, LM Studio, Claude servers
npm run package   # builds the .vsix
```

### Measuring local models (eval)
`eval/` holds 23 small tasks on three fixture projects (C, Python, JavaScript): bug fixes, new functions, renames, new modules, tests, edits in large files and in tab-indented code. Each task is checked by hidden tests after the agent ends.
```
npm run eval -- --model qwen2.5-coder:7b --model llama3.1:8b      # needs Ollama, cc, python3, node
npm run eval -- --model qwen2.5-coder:7b --tasks "c-*,py-low-stock" --repeat 3
npm run eval -- --selftest                                         # checks the tasks with reference solutions
```
It runs the same prompt, tools, text tool-call recovery, fuzzy edits and context masking as the extension, and writes `eval/results/eval-<time>.md` and `.json`: success rate, steps, minutes, tool errors, failed/fuzzy edits, tool calls found in text, SEARCH/REPLACE blocks and path fixes per model and task. Options: `--ctx 16384`, `--tool-mode auto|native|text`, `--timeout-min 10`, `--url`, `--keep` (keep the work folders), `--think` (leave thinking on).

Result on 0.14.7: gemma4:12b solved 20 of 23 tasks with no failed edit.
Try it: open the folder in VS Code, run `npm run build`, press F5, pick "VS Code Extension Development".
