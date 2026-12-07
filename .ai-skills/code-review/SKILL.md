---
name: code-review
description: Review code or a diff for bugs, quality, security and readability; review code, pull request, đánh giá code, kiểm tra code
---
Review in this order and report the most important first:

1. **Correctness** – logic errors, off-by-one, null/undefined, wrong conditions, race conditions, unhandled promise rejections, missing `await`, resource leaks.
2. **Edge cases** – empty input, large input, unicode, time zones, concurrency, failures of I/O and network.
3. **Security** – injection (SQL, shell, path), secrets in code, unsafe eval/HTML, missing auth checks, trusting user input.
4. **Breaking changes** – public API, config, data formats, migrations.
5. **Tests** – does a test cover the change? Would it fail without the fix?
6. **Readability** – names, function size, duplication, dead code, comments that explain *why*.
7. **Performance** – only real issues (N+1, work in hot loops, unbounded memory).

Format each finding: `file:line – problem – why it matters – suggested fix`. Mark severity: 🔴 must fix, 🟡 should fix, 🔵 nit. End with a clear verdict: ready / needs changes.

Receiving review: verify each comment against the code before changing; push back with reasons when a suggestion is wrong.
