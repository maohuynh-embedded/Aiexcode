---
name: agent-tool-design
description: Build tools for AI agents and automation like Claude's tools: clear CLI scripts, JSON input/output, function-calling schemas, MCP tools, safe file edit/search/run tools; tạo tools như Claude, viết tool cho AI, tool calling
---
A good tool does ONE job, has a precise name and description, takes few typed arguments, returns short structured output, and fails with an actionable message. Claude Code's tools are the model: Read (file + line range), Edit (exact old → new text, must be unique), Write, Grep/Glob (search), Bash (command with timeout), Todo.

**Design checklist**
1. **Name + description** say what it does, when to use it, and what it returns ("Search files for a regex. Returns path:line: text, max 100 hits. Use before read_file").
2. **Arguments**: JSON Schema with types, `required`, enums, defaults, examples in descriptions. Prefer `path`, `start_line`/`end_line`, `query` over free text.
3. **Output**: short and stable; cap size (head N lines + "[cut: use a range]"); include locations (file:line); errors as plain text the model can act on ("X not found. Did you mean: a, b").
4. **Safety**: stay inside the workspace, refuse destructive actions without confirmation, timeouts on commands, no secrets in output.
5. **Idempotent and deterministic** where possible; edits by exact match (not line numbers that shift).
6. **Test** with a small model: does it choose the tool, pass valid arguments, understand the output?

**Forms**: a CLI script (`tools/x.py --json`), a function-calling tool (name/description/parameters), or an MCP server tool (see mcp-builder). Start with a CLI script: every agent (and CI) can run it.
