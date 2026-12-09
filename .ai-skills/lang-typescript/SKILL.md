---
name: lang-typescript
description: TypeScript and JavaScript coding, type errors, async bugs, debugging and testing: tsc, eslint, node inspector, vitest/jest/node:test; lập trình TypeScript JavaScript, lỗi type
languages: [typescript, javascript, typescriptreact, javascriptreact]
globs: ["**/*.ts", "**/*.tsx", "**/*.js", "**/package.json"]
---
**Write**: `strict` TypeScript; types at module boundaries, inference inside; `unknown` over `any`, narrow with type guards; `async/await` with `try/catch` at the edges; `const` by default; small modules with named exports; no floating promises (`await` or `void` + handle errors).
**Commands**: `npx tsc --noEmit`, `npx eslint .`, `npm test`.

**Type errors**: read the LAST line of a long TS error (the actual mismatch). Typical fixes: narrow `T | undefined` (`if (!x) return`), add a missing property to the interface, `as const` for literal types, generic constraint `<T extends ...>`. Avoid `as any`; `// @ts-expect-error` only with a reason.

**Debug**: `node --inspect-brk dist/app.js` + VS Code "Attach", or a JavaScript Debug Terminal; `console.log(JSON.stringify(x, null, 2))`; source maps on. Async bugs: missing `await` (Promise printed instead of value), unhandled rejection, race between two awaits, `forEach` with async callback (use `for...of` or `Promise.all`). `this` lost in callbacks → arrow functions.

**Tests**: the runner already in package.json (vitest/jest/mocha/node:test); `describe/it`, `vi.fn()`/`jest.fn()`, fake timers; mock only I/O (fs, network, vscode API). Coverage: `vitest --coverage` or `c8 node --test`.
