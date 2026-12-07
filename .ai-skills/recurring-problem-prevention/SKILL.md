---
name: recurring-problem-prevention
description: Stop the same problem from happening again: automate repeated manual steps, regression tests, checklists, known-issues log, lessons learned; tránh lặp lại lỗi, việc lặp đi lặp lại, tự động hóa, bài học kinh nghiệm
---
When a problem or manual task shows up a second time, make it impossible or automatic the third time:

1. **Write it down** in `docs/known-issues.md` (or the repo's issue tracker): symptom, exact error text, root cause, fix, how to detect it. Search this file first next time (`grep -i "<error text>" docs/known-issues.md`).
2. **Regression test**: a test that reproduces the bug and now passes. It stays in the suite forever.
3. **Automate repeated steps**: if you typed the same commands twice, put them in a script (`scripts/<task>.py|sh|bat`) with `--help`, checks and clear errors. Add it to the README.
4. **Guard rails**: turn the lesson into a check that runs automatically – lint rule, static-analysis rule, pre-commit hook, CI step, assert in code, schema validation, config default.
5. **Checklist** for steps that cannot be automated (release, flashing, calibration): short, ordered, kept in the repo.
6. **Fix the class, not the instance**: search the codebase for the same pattern (`search_text`) and fix all occurrences.
7. **Tell the AI**: add one line to AGENTS.md (or a skill) so future sessions know the rule.

Before solving a new error, check git log, known-issues and existing scripts – the answer may already exist.
