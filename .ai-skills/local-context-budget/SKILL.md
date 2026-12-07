---
name: local-context-budget
description: Work inside a small context window with a local AI on a large project: map the code first, read only the needed lines, one module at a time; use for analyze, explore, write tests, refactor or document a whole project, many files, codebase; phân tích dự án lớn, nhiều file, toàn bộ project, thiếu context, đầy context, timeout
---
Your context is small (often 8k–32k tokens). Reading every file first fills it and the run fails ("fetch failed", timeout, 90 % context). Follow this order:

1. **Map, don't read**: call `repo_map` (whole project) or `repo_map` with `path` = one folder and `query` = words of the task. It returns each file with its functions and line numbers.
2. **Pick 1–3 files** that matter for the *current* step. For a big file call `file_outline`, then `read_file` with `start_line`/`end_line` (about 40–120 lines around the function you need).
3. **Write early**: as soon as you know the API of the code you test/change, create the file. Don't collect everything first.
4. **One module per step**: finish (write → run → fix) one module before opening the next. Keep a `todo_write` list: one item per module.
5. **Notes over memory**: old tool outputs are removed after a few steps. Put the facts you will need again (function names, signatures, commands) in the todo item text or your message.
6. **Short command output**: `| head -40`, `-q`, run one test file.
7. If the task truly needs the whole project at once, say so and suggest Claude.

Details and examples: read_skill "local-context-budget".
