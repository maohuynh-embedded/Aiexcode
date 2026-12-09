---
name: git-workflow
description: Use git well: commits, branches, messages, merge, rebase, conflicts; git commit, nhánh, merge, xung đột
---
- Check state first: `git status`, `git diff`, current branch.
- Small commits, one logical change each. Message: imperative summary ≤ 72 chars (`Fix crash when list is empty`), blank line, then why.
- Branch per feature/fix: `feat/…`, `fix/…`. Keep it short-lived; update from main often.
- Never commit secrets, build output or large binaries; check `.gitignore`.
- Before commit: build and tests green; review `git diff --staged`.
- Conflicts: understand both sides, keep both intents, run tests after resolving.
- Do not rewrite shared history (no force push, no `reset --hard` on shared branches) unless the user asks.
- Do not push, tag or publish unless asked.
- Changes reach main only through a pull/merge request with green CI: see pull-request-workflow (GitHub) and gitlab-workflow.
