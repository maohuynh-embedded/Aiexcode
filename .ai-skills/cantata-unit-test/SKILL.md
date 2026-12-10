---
name: cantata-unit-test
description: Cantata (QA Systems) unit and integration testing for C/C++: test scripts, stubs, isolates and wrappers for call control, expected call sequences, checks, coverage (statement, decision, MC/DC) and reports, Cantata Makefiles/IDE, ISO 26262 tool qualification; viết test Cantata, unit test C với Cantata
requires: [cantata]
languages: [c, cpp]
---
Cantata generates a C/C++ test script per source file under test and builds it with the project compiler (host or target). Work in this order:

1. **Project setup**: Cantata project/Makefile with the same compiler options, defines and include paths as the product build; select the source file(s) under test; enable coverage instrumentation (statement, decision, MC/DC as the ASIL requires).
2. **Generate the test script** from the Cantata IDE (Eclipse) or command line: it creates a test case skeleton per function with parameters, globals and call interface.
3. **Call control** for every external call:
   - **Stub**: replaces a function that is not in the build (returns programmed values, checks parameters).
   - **Isolate**: replaces a function that is in the build, for chosen test cases only.
   - **Wrapper**: intercepts a real call (BEFORE / REPLACE / AFTER sections) to check or modify parameters and return values while the real function still runs.
   Program the expected call order per test case ("expected calls" list with instance numbers, e.g. `HAL_Read#1;HAL_Write#1`); Cantata reports unexpected or missing calls.
4. **Test cases**: set inputs and globals, call the function, check return values, outputs and globals with Cantata check directives (typed checks for signed/unsigned ints, floats with tolerance, memory blocks, strings); cover normal, boundary, invalid and error paths; one requirement ID per test case (traceability).
5. **Run** on host first, then on target if required; read the Cantata log/report: each check PASS/FAIL, call sequence, coverage per function.
6. **Coverage gaps**: Cantata shows uncovered statements/decisions/conditions; add test cases or document justification. Use coverage rule sets (e.g. 100% statement+decision, MC/DC for ASIL D) as pass criteria.
7. **Reports**: export HTML/XML/ASCII; keep test scripts and reports in version control with the software version for ISO 26262/ASPICE evidence (Cantata has a tool qualification kit).

Keep the exact macro names from your Cantata version's generated script and manual (they differ by version); copy the style of existing scripts in the project. For C modules without Cantata, the same structure works with Unity + CMock or GoogleTest; other qualified tools (VectorCAST, TESSY, LDRA, Parasoft) use the same concepts: see unit-test-tool-selection.

Design the cases first (positive, negative, boundary; equivalence classes, decision tables, state transitions; MC/DC when required): see test-case-design.
