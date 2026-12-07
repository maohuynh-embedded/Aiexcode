---
name: writing-plans
description: Plan a feature or change: break work into small tasks, implementation plan, spec, roadmap; lập kế hoạch, chia nhỏ công việc, thiết kế tính năng
---
Write a plan a junior developer could follow without guessing.

1. **Goal** in 1–2 sentences and what "done" means (acceptance criteria).
2. **Context**: files and modules involved (paths), existing patterns to reuse.
3. **Tasks**: numbered, each 2–15 minutes of work, in dependency order. For each:
   - files to create/change (exact paths),
   - what to change, briefly,
   - how to verify (test name, command, expected result).
4. **Risks / open questions**: list them; ask before guessing on product decisions.
5. **Out of scope**: what you will not do.

Rules:
- Vertical slices: each task leaves the project building and tests green.
- Test first for logic tasks (see test-driven-development).
- No vague steps like "handle errors" – say which errors and how.
- Prefer small, reversible steps; keep the plan short enough to fit in context.
