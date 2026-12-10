---
name: test-driven-development
description: Write tests first (TDD), add unit tests, regression tests, test cases; viết test, kiểm thử, unit test, test case
---
**Cycle: RED → GREEN → REFACTOR.**

1. **RED** – write one small test for one behavior. Clear name: `rejects empty email`. Run it and *watch it fail for the right reason* (not a typo or import error).
2. **GREEN** – write the simplest code that passes. No extra features.
3. **REFACTOR** – clean names and duplication with all tests green.
4. Repeat for the next behavior.

Good tests:
- Test behavior through the public API, not private details.
- One assertion idea per test; arrange / act / assert.
- Cover edge cases: empty, null/undefined, boundaries (0, 1, max), invalid input, errors, async timing.
- Real code over mocks; mock only slow or external things (network, clock, file system).
- Deterministic: no random data or real time without control.

For a bug: first a test that reproduces it (fails), then the fix (passes). Keep the test.

Before saying "tests pass": run the test command now and read the result (count of pass/fail). For existing projects, use the project's runner and style (look at one existing test file first).

Design the cases first (positive, negative, boundary; equivalence classes, decision tables, state transitions; MC/DC when required): see test-case-design.
