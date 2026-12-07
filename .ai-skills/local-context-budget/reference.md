# Working with a small context – detailed guide

## Why runs fail
Each step sends the whole conversation to the model again: system prompt + skills + tool list + every earlier tool output. A 400-line file is ~4 000 tokens. Ten files = the whole 32k window. The local server then needs minutes per step (timeouts) or drops old text silently (the model forgets the task).

## The budget
| Item | Typical size |
|---|---|
| System prompt + tools | 2–3k tokens |
| Skills | up to 2.5k |
| Your answer room | 8k |
| **Left for files and outputs** | ~15k of a 32k window ≈ 3–4 file slices |

## Workflow with examples

**Task: "create a unit test framework for test/ut"**
1. `repo_map {"path": "src", "query": "test"}` → see modules and their exported functions.
2. `list_dir {"path": "test"}` and `read_file {"path": "package.json"}` → test runner and scripts.
3. `todo_write` with one item per module, e.g. `"ut for src/textUtil.ts: classifyBlocks, diffCounts"`.
4. For the first module: `file_outline {"path": "src/textUtil.ts"}` → `read_file {"path": "src/textUtil.ts", "start_line": 40, "end_line": 110}`.
5. `write_file {"path": "test/ut/textUtil.test.ts", ...}` → `run_command {"command": "npx tsx --test test/ut/textUtil.test.ts | tail -30"}` → fix → mark the todo done.
6. Next module. Never re-read modules that are done.

**Task: "analyze the whole project"** → `repo_map` once, then write the analysis per folder; read code only to confirm a specific claim.

**Task: "fix bug X"** → `search_text` for the error text or function name → read ±60 lines around the hit → fix → run the one related test.

## Reading rules
- Never `read_file` a file over ~250 lines without a range; use `file_outline` first.
- Prefer `search_text` over `list_dir` + reading many files.
- Do not read generated files, lock files, build output, minified code, vendored libraries.
- Read tests of a module only when you write tests for it.

## Command output rules
- `ls` → use `list_dir` instead (shorter).
- Build/test: show only the end or errors: `npm test 2>&1 | tail -40`, `pytest -q -x`, `make 2>&1 | grep -E "error|warning" | head -30`.
- Long-running servers: `run_command` with `background: true`.

## Keeping memory
- Update `todo_write` items with short facts: "done – 6 tests, uses mock serial in test/ut/helpers.ts".
- At the end of each module write one sentence of what was done. This survives when old outputs are removed.

## When to stop and ask
- The same tool call fails twice.
- You need more than ~5 files at once to answer.
- The context meter in the chat is above ~80 %: finish the current item, summarize, and suggest continuing in a new chat (`/compact` or New chat).
