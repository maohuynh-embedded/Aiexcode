---
name: local-context-budget
description: Work inside a small context window (local AI): analyze a large project, many files, whole codebase; phân tích dự án lớn, nhiều file, toàn bộ project, thiếu context
---
Local models have a small context window. Long tool outputs fill it and the server may stop ("fetch failed", out of memory). Work like this:

1. **Map before reading.** `list_dir` the root and the folders you need. Read README/AGENTS.md/package.json first, not every source file.
2. **Search, then read slices.** Use `search_text` to find the symbol or text, then `read_file` with `start_line`/`end_line` around the hit (about 80 lines). Never read a whole file over ~300 lines unless you must edit all of it.
3. **One area at a time.** Split a big request ("analyze/test the whole project") into parts: one module or folder per step. Finish and summarize a part before opening the next.
4. **Keep notes short.** After reading a file, keep only what matters (names, signatures, the bug line). Do not repeat file contents in your reply.
5. **Small outputs from commands.** Add `| head -50`, `--silent`, `-q`, or run one test file instead of the whole suite. For big logs, grep for `error|fail`.
6. **Track the plan** with todo_write so you can continue after the history is shortened.
7. **Write in small edits.** Prefer `edit_file` with a short unique `old_text` over rewriting large files.
8. If the task really needs everything at once, say so and suggest Claude (online) or a larger context model.

Budget guide for an 8k–32k context: at most 3–4 file slices in view at once; summarize, then move on.
