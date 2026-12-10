---
name: test-case-design
description: Design test cases that cover a function or requirement: positive and negative cases, black-box (equivalence partitioning, boundary values, decision table, state transition, pairwise) and white-box (statement, branch, MC/DC), ISO/IEC/IEEE 29119-4, ISTQB, ISO 26262-6 test methods; thiết kế test case, case âm case dương, kiểm thử hộp đen hộp trắng, phân vùng tương đương, giá trị biên
---
Use before writing tests in any framework (googletest, Unity, pytest, Jest, JUnit…). Design first, then code.

**1. Every function or requirement gets three kinds of cases**
- **Positive** (valid input, expected behavior): at least one per equivalence class of valid input.
- **Negative** (invalid input, error path): null/empty, out of range, wrong type or format, missing resource, failing dependency (mock returns error, timeout, I/O failure). Check the *reaction*: error code, exception, safe state, nothing written, no crash.
- **Boundary**: min, min−1, min+1, max, max−1, max+1, 0, empty, full, one element, overflow/wrap points.

**2. Black-box techniques (from the spec, not the code)** — ISO/IEC/IEEE 29119-4 names:
- *Equivalence partitioning*: split each input into valid and invalid classes; one test per class; invalid classes one at a time.
- *Boundary value analysis*: two- or three-value boundaries of each ordered class.
- *Decision table / cause-effect*: conditions × actions; one test per rule column; collapse "don't care".
- *State transition*: states, events, guards; cover every valid transition (0-switch) and at least one invalid event per state.
- *Combinatorial*: pairwise / each-choice when many parameters; all-combinations only when few.
- *Error guessing*: past bugs, division by zero, integer overflow, re-entrancy, reset during write, endianness, NaN.
- *Requirements-based*: one or more tests per requirement, with the requirement ID in the test name or tag.

**3. White-box techniques (from the code)** — measure, then add tests for what is missing:
- *Statement* → *branch/decision* (each `if`/`switch` outcome) → *MC/DC* (each condition shown to independently change the decision; n conditions need at least n+1 tests).
- Also: loop 0/1/many iterations, every `default`/`else`, every early `return`, every error `goto`.
- Coverage shows what is untested, not that tests are good: each added test still needs a spec-based expected result.

**4. Choose rigor by integrity level** (interpretation; check the standard):
- ISO 26262-6:2018 unit level: methods in Table 7 (requirements-based, interface, fault injection, resource usage, back-to-back), test case derivation in Table 8 (requirements analysis, equivalence classes, boundary values, error guessing), coverage in Table 9 (statement highly recommended for ASIL A–B, branch for B–D, MC/DC for D). Integration level: Tables 10–12 (function and call coverage).
- DO-178C: statement (Level C), decision (B), MC/DC (A). IEC 61508-3: coverage and methods rise with SIL (Annex A/B).
- Non-safety code: positive + negative + boundary per public function, branch coverage on core logic.

**5. Write the design down before the code** (table; template in reference.md):
`ID | Requirement | Technique | Type (pos/neg/boundary) | Precondition | Input | Expected result`.
Then implement one test per row, name it after the row (`TC_CRC_007_rejects_null_buffer`), and report which rows pass.

**Checklist before finishing**: every requirement traced to ≥1 test; every valid and invalid class covered; boundaries on both sides; every error return and exception path triggered; coverage target met or gaps justified; expected values come from the spec, not from running the code.

Details, a worked example and MC/DC pairs: read_skill "test-case-design" reference.md.
