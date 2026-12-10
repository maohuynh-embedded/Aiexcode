---
name: ldra-parasoft
description: LDRA tool suite (Testbed, TBrun, TBvision) and Parasoft C/C++test for safety-critical C/C++: static analysis MISRA/CERT, unit tests with harness and stubs, coverage statement/branch/MC/DC including on target, requirements traceability, CI command line and reports for ISO 26262/DO-178C/IEC 62304; dùng LDRA, Parasoft
requires: [ldra, parasoft, tbrun, cpptest]
languages: [c, cpp]
globs: ["**/*.c", "**/*.cpp", "**/*.h"]
---
1. **Same build as product**: both tools need the exact compiler, defines and include paths; import them from the build (build tracing / compile_commands.json) instead of typing them.
2. **Static analysis first**: run the configured rule set (MISRA C:2012/2023, CERT C, project rules); fix or justify each violation with a deviation record (see misra-c). Do not mass-suppress.
3. **Unit tests**:
   - LDRA TBrun: create a test sequence per function, set inputs/expected outputs, generate stubs for called functions, run on host or target; LDRA can also generate test vectors automatically for coverage, but review them against requirements: generated tests prove coverage, not correctness.
   - Parasoft C/C++test: create a test project, generate or write CppUnit-style test cases with stubs, use the Test Case Editor or code (`CPPTEST_ASSERT_*` macros), run in the IDE or with `cpptestcli`.
4. **Coverage**: statement, branch/decision, MC/DC; on target via instrumented build and upload of results. Close gaps with requirement-based tests first; justify the rest.
5. **Traceability**: link requirements (DOORS, Polarion, Jira) to test cases and code; LDRA TBmanager / Parasoft DTP show the matrix.
6. **CI**: run headless (LDRA command line `contestbed` / Parasoft `cpptestcli -config ... -report`), fail the job on new violations or failed tests, publish reports; keep tool qualification kits and versions recorded for the safety case.

Exact commands and macro names depend on the installed version; follow the project's existing configuration files.

Design the cases first (positive, negative, boundary; equivalence classes, decision tables, state transitions; MC/DC when required): see test-case-design.
