# Systematic debugging – detailed steps

## Phase 1: investigate (before any change)
1. Copy the **exact** error text and stack trace. Note file:line, error code, first frame in *our* code.
2. Reproduce: the smallest command or input that shows the bug every time. Write it down.
3. What changed? `git log --oneline -10`, `git diff HEAD~1 --stat`, dependency or config updates, environment (OS, compiler, board revision).
4. Instrument boundaries: log input and output of each layer once (UI → handler → service → driver). Find the first layer where data is wrong.
5. Trace backwards from the bad value to where it is created.

## Phase 2: compare
- Find a similar path that works (another command, older commit, other board). List every difference.
- `git bisect start; git bisect bad; git bisect good <tag>` to find the breaking commit automatically (`git bisect run <test command>`).

## Phase 3: hypothesis
Write: "The bug happens because ___; if true, then ___ should also be observable." Test that prediction with one change or one log line. If wrong, discard it and form a new one.

## Phase 4: fix
1. Failing test that reproduces the bug.
2. One fix at the root cause.
3. Run the test, then the related suite.
4. Look for the same pattern elsewhere (`search_text`).
5. Record in docs/known-issues.md if it can happen again.

## Typical root causes by symptom
| Symptom | Look at |
|---|---|
| Works locally, fails in CI | env vars, paths/case sensitivity, timing, missing files, tool versions |
| Intermittent | race condition, uninitialized memory, timeouts, order-dependent tests |
| Wrong number | units, integer overflow, signed/unsigned, float precision, endianness |
| Crash after change elsewhere | shared global state, ABI/struct layout, stack size |
| Hangs | deadlock, waiting on event never sent, infinite retry, blocking I/O |

## Stop rule
After 3 failed fixes: stop changing code, summarize evidence, and question the design or ask the user.
