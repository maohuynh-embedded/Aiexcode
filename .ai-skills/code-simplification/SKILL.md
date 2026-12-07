---
name: code-simplification
description: Simplify and refactor code without changing behavior; refactor, clean code, giảm phức tạp, tái cấu trúc, làm gọn code
---
Goal: same behavior, less complexity.

1. Make sure tests cover the code first; add characterization tests if not.
2. Look for: deep nesting (use early returns), long functions (extract with a clear name), duplicated blocks, flags that switch behavior (split functions), unused code and parameters, clever one-liners that hide intent, needless abstractions with one user.
3. Rename for clarity: names say what, not how.
4. One refactoring at a time; run tests after each.
5. Do not change public APIs, behavior, or formatting of untouched code.
6. Prefer the standard library and existing helpers over new code.

Stop when the code is clear; shorter is not always simpler.
