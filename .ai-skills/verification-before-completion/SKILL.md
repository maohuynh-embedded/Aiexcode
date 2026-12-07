---
name: verification-before-completion
description: Verify before saying done: run build, tests and checks and show evidence; kiểm tra trước khi báo xong, xác nhận, hoàn thành
---
**No "done", "fixed" or "passes" without fresh evidence.**

Before claiming success:
1. Which command proves it? (test, build, type check, lint, running the app)
2. Run it now, fully.
3. Read the output: exit code, number of failures, warnings.
4. Report the real status with the evidence ("npm test: 45 passed, 0 failed").

| Claim | Needs |
|---|---|
| Tests pass | test run output with 0 failures |
| Builds | build exit code 0 |
| Bug fixed | the original symptom no longer happens |
| Feature done | each requirement checked |

Avoid "should work", "probably", "looks right". If you could not verify (no test runner, needs a device), say exactly what is unverified.
