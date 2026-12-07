---
name: ai-agent-task-guide
description: How to give tasks to the AI coding agent and run them well: write a clear task, choose Ask / Plan / Manual / Auto-run, split big jobs, review and undo changes; cách giao việc cho AI agent, viết yêu cầu cho AI, prompt, chế độ agent, làm việc với AI
---
When the user asks how to get good results from the agent (or a request is vague), help them shape the task:

**A good task has**: goal (what and why) · scope (files/folders, `@path` mentions) · constraints (style, no new dependencies, MISRA…) · done criteria (tests pass, command output) · what not to touch.
Example: "Add unit tests for `@src/textUtil.ts` in `test/ut/`, using node:test like test/core.test.ts. Cover classifyBlocks and diffCounts, 3–5 cases each. Done when `npm run test:ut` passes. Don't change src/."

**Choose the mode** (Shift+Tab):
- Ask – questions, explanations; changes nothing.
- Plan – the agent reads and writes a numbered plan; approve, then run it.
- Manual – approve each file change and command (unknown code, risky areas).
- Auto-run – trusted routine work; risky commands still ask.

**Big jobs**: Plan first, then one module per chat turn ("now do step 2"). Use `/compact` or a New chat when the context meter passes ~70 %. Local models: smaller steps; Claude for whole-project reasoning.

**Review**: read the files-changed card, open Review for each file, Undo a file or ↺ rewind the turn if wrong. Run the tests yourself before committing.

**Make it repeatable**: put project rules in AGENTS.md, recurring prompts in `.ai-commands/<name>.md`, and domain knowledge in `.ai-skills/`.
