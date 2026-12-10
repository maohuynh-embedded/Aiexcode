---
name: jest-vitest
description: JavaScript/TypeScript unit tests with Jest or Vitest (and node:test): describe/it, expect matchers, vi.fn/jest.fn mocks, module mocks, fake timers, async tests, snapshot use, coverage with v8/istanbul, React Testing Library; viết test jest, vitest
languages: [typescript, javascript]
globs: ["**/*.test.ts", "**/*.spec.ts", "**/*.test.tsx", "**/*.test.js", "**/vitest.config.*", "**/jest.config.*"]
---
1. **Use the runner the repo already has** (`package.json` scripts/devDependencies). New project: Vitest for Vite/ESM/TS, Jest for existing CRA/older setups, `node:test` for small libraries with no dependency.
2. **Files** next to the code or in `test/`: `<module>.test.ts`. `describe("parseFrame", () => { it("rejects a short buffer", () => { expect(() => parseFrame(buf)).toThrow(/too short/); }); });`
3. **Matchers**: `toBe` (identity/primitives), `toEqual` (deep), `toStrictEqual`, `toMatchObject` (subset), `toContain`, `toHaveLength`, `toBeCloseTo`, `toThrow`; async: `await expect(p).rejects.toThrow()`.
4. **Mocks**: functions `vi.fn()` / `jest.fn()` with `.mockReturnValue` / `.mockResolvedValue`; check `toHaveBeenCalledWith(...)`. Modules: `vi.mock("./db")` / `jest.mock("./db")` (hoisted to the top). Spy on a method: `vi.spyOn(obj, "send")`. Reset between tests: `vi.restoreAllMocks()` in `afterEach` (or `restoreMocks: true` in config).
5. **Time**: `vi.useFakeTimers()` + `vi.advanceTimersByTime(1000)`; `vi.setSystemTime(date)`. Restore with `vi.useRealTimers()`.
6. **Async**: return or `await` every promise; a forgotten `await` makes the test pass falsely.
7. **Snapshots** only for stable, reviewed output; never update them blindly (`-u`) to make a failure go away.
8. **UI**: React Testing Library, query by role/text (`getByRole("button", {name: /save/i})`), `userEvent` for interaction; jsdom/happy-dom environment.
9. **Run**: `npx vitest run` / `npx jest`; one file or name: `vitest run parser -t "short buffer"`; coverage `--coverage` (v8); CI reporter `--reporter=junit`.

Design the cases first (positive, negative, boundary; equivalence classes, decision tables, state transitions; MC/DC when required): see test-case-design.
