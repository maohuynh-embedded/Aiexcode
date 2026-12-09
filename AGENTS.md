# AGENTS.md – Local AI Router (VS Code extension)

VS Code extension that answers coding questions with local AI first (Ollama, LM Studio, llama.cpp, Jan) and Claude only for advanced tasks. Chat panel, agent mode with tools, skills, MCP. UI in English and Vietnamese.

## Commands
- Install: `npm install`
- Type check: `npx tsc --noEmit`
- Build: `npm run build` (esbuild: src/extension.ts → dist/extension.js, src/webview/chat.ts → media/chat.js)
- Test: `npm test` (node:test, one file test/core.test.ts, mock HTTP servers on ports 314xx)
- Package: `npm run package` → release/vsix/local-ai-router-<version>.vsix
- Eval self-test: `npm run eval -- --selftest`; with a model: `npm run eval -- --model <ollama model>`
- Done when: `npx tsc --noEmit`, `npm test` and `npm run eval -- --selftest` pass (run them once when the change is complete).

## Workflow
- Work on a branch (`feat/…`, `fix/…`, `skills/…`), open a pull request to `main`; never push to `main`. Merge only when CI is green and the owner has tested and approved (see CONTRIBUTING.md).
- Version bump and CHANGELOG heading only in a `release/<version>` PR.

## Layout
- src/extension.ts – activation, commands, wiring
- src/providers/ – ollama.ts, openaiCompatible.ts, claude.ts, types.ts (shared types, postRaw)
- src/router.ts – local vs Claude decision; src/assistant.ts – runs a question (runJob)
- src/agent.ts + agentCore.ts – agent loop and tools; src/checkpoints.ts – undo/rewind
- src/chatView.ts – chat host (webview provider); src/webview/chat.ts – chat UI (browser code, no Node APIs)
- src/skills*.ts, mentions*.ts, slashCore.ts, mcp*.ts, shell*.ts, repoMapCore.ts, rag*.ts (semantic index), compactCore.ts
- l10n/ – UI translations; package.nls*.json – settings/command texts; .ai-skills/ – skills for the AI

## Conventions
- Pure logic goes in `*Core.ts` files without `import "vscode"`, so tests run in plain Node. Test new logic in test/core.test.ts.
- User-facing text: `t("English text")`; add the Vietnamese text to l10n/bundle.l10n.vi.json (and package.nls.vi.json for settings).
- Settings live under `localAiRouter.*` in package.json.
- Webview: strict CSP, escape all model output, no inline scripts.
- Files matched by .aiignore are not sent to Claude; secrets are redacted before online calls.

## Do not
- Edit dist/, media/chat.js or out/ (generated).
- Commit .vsix files, secrets or node_modules; add session links to commit messages.
- Push to `main`, tag or publish without an approved, green pull request.
