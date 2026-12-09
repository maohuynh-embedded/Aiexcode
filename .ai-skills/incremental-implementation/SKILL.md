---
name: incremental-implementation
description: Implement a feature step by step in small, safe increments; code a new feature, build, thêm tính năng, triển khai, viết code
---
1. Read the code you will touch and one similar example already in the project. Follow its style.
2. Make the **smallest change that compiles and works**.
3. Commit-sized steps: one concern per step (data model → logic → UI → docs). Keep refactoring and behaviour changes in separate steps.
4. When a step is complete (not after every edit): build and run the relevant tests; if red, fix before the next step.
5. Keep the code simple: no speculative abstractions, flags, or options nobody asked for (YAGNI).
6. Handle errors where they can happen (input, I/O, network) with clear messages.
7. Update docs, types and tests in the same step as the code.
8. At the end: re-read the request, check each requirement, and report what changed and how to check it.

If a step grows beyond ~100 changed lines, split it.
