---
name: vscode-extension-dev
description: Develop this VS Code extension (Local AI Router): TypeScript, esbuild, webview, l10n, tests; phát triển extension vscode
languages: [typescript, javascript]
---
Project facts:
- TypeScript, bundled by esbuild: `npm run build` (extension → dist/extension.js, webview src/webview/chat.ts → media/chat.js).
- Type check: `npx tsc --noEmit`. Tests: `npm test` (node:test, mock HTTP servers on ports 314xx). Package: `npm run package` → .vsix.
- Pure logic lives in `*Core.ts` files with no `vscode` import so tests can run in plain Node; put new logic there and test it in test/core.test.ts.
- Providers: src/providers (ollama, openaiCompatible, claude). Router: src/router.ts. Agent: src/agent.ts + agentCore.ts. Chat UI: src/chatView.ts (host) and src/webview/chat.ts (browser, no Node APIs).
- User-facing strings: `t("English text")` from src/i18n.ts; Vietnamese in l10n/bundle.l10n.vi.json; settings text in package.nls*.json. Every new string needs both languages.
- Never send `.aiignore` files to Claude; redact secrets before online calls.
- Settings live under `localAiRouter.*` in package.json `contributes.configuration`.
- Keep the webview CSP strict: no inline scripts, escape all model output.
