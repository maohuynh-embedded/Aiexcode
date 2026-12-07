---
name: systematic-debugging
description: Find the root cause of a bug, error, failing test or unexpected behavior before fixing; debug, lỗi, sửa lỗi, bug, crash, exception, stack trace
---
**Rule: no fix without the root cause.** Symptom patches create new bugs.

**1. Investigate**
- Read the whole error and stack trace: file, line, error code often give the answer.
- Reproduce it reliably (exact command or steps). If you cannot, gather more data; do not guess.
- Check recent changes: `git diff`, `git log -5 --stat`, new dependencies or config.
- Multi-layer systems (UI → API → DB, CI → build): log what enters and leaves each layer once, to see *where* it breaks.
- Trace bad values backwards to where they are created; fix there.

**2. Compare**
- Find similar code that works in the same project. List every difference, however small.

**3. Hypothesis**
- State one hypothesis: "X is the cause because Y". Test it with the smallest change or a log line. One variable at a time.
- Wrong? Form a new hypothesis. Do not stack fixes.

**4. Fix**
- Write a failing test (or a reproduction script) first.
- Make one fix at the root cause. Run the test and the related suite.
- After 3 failed fixes, stop: the design is probably wrong. Explain what you found and ask.

Red flags: "quick fix for now", "just try X", changing several things at once, fixing without reproducing.
