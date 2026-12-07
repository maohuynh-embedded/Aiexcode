---
name: agents-md
description: Write, review and update AGENTS.md (also CLAUDE.md, copilot-instructions) – the project guide every AI agent reads first: overview, commands, layout, conventions, do-not rules; tạo AGENTS.md, cập nhật AGENTS.md, hướng dẫn cho AI agent, quy tắc dự án, /init
---
AGENTS.md is sent with **every** request, so it must be short and true. Target: 300–600 tokens (≈ 40–70 lines).

1. **Gather facts, don't guess**: README, package/build files (package.json, CMakeLists.txt, Makefile, pyproject.toml), CI config, `repo_map` for the folder layout, one or two main source files for style. Run the test command once to confirm it works.
2. **Write these sections**, in this order:
   - Title + 1–3 lines: what the project is and for whom.
   - **Commands**: install, build, test (whole + one file), lint, run, package/flash – exact, copy-paste ready.
   - **Layout**: main folders/files with one line each (what lives there).
   - **Conventions**: language/style rules that are not obvious from linters; where tests go; naming; error handling; i18n.
   - **Do not**: generated files, secrets, dangerous commands, release steps.
3. **Style**: imperative bullets, concrete paths and commands, no marketing text, no duplicated README content, no secrets.
4. **Keep it current**: when a command, folder or rule changes, update AGENTS.md in the same change. When the AI repeats a mistake, add one line to "Conventions" or "Do not".
5. Large monorepos: a short root AGENTS.md plus one per package/subfolder for local rules.

Template and examples (TypeScript, embedded C, Python): read_skill "agents-md".
