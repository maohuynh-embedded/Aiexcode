---
name: vectorcast
description: VectorCAST/C++ (Vector) unit and integration testing for embedded C/C++: environments, units under test and stubbing (stub by function, stub all), test cases with inputs/expected values, user code, compound tests, coverage statement/branch/MC/DC, target execution, scripts .tst and clicast, regression and reports for ISO 26262/DO-178C; viết test VectorCAST
requires: [vectorcast, clicast]
languages: [c, cpp]
globs: ["**/*.tst", "**/*.env", "**/*.vcm", "**/*.c", "**/*.cpp"]
---
1. **Environment**: create one per unit (or small group) with the project's compiler template, the same defines and include paths as the product build. Choose the Unit Under Test (UUT); dependent units are stubbed (stub all, or stub by function) or kept real (not stubbed) for integration.
2. **Test cases** per function: set parameter and global inputs, set expected values for return, outputs and globals, and for stubs set return values and expected parameters. Use ranges / list values for boundaries; add requirement IDs in test notes (traceability).
3. **User code** for things the GUI cannot express (complex structures, pointer setup, custom checks); keep it short and commented.
4. **Compound tests** for call sequences across functions (init then process then read state); **test case values from CSV** for large tables.
5. **Execute** on host first, then on target/simulator via the target harness; review PASS/FAIL per expected value and the execution report.
6. **Coverage**: enable statement + branch, MC/DC for ASIL D / DAL A; look at uncovered lines in the coverage viewer and add cases, or record a justification (coverage analysis notes).
7. **Scripting and CI**: export tests as `.tst` scripts and keep them in version control; build and run headless with `clicast` / VectorCAST project (`manage`) commands, e.g. `clicast -e ENV test script run ENV.tst` then `clicast -e ENV execute batch` and `clicast -e ENV reports custom full` (check the exact syntax in your version's manual); publish reports from CI.
8. **Regression**: re-run all environments when a unit changes; VectorCAST/Manage tracks results per build.

Keep exact command and file names from your installed version; copy the style of existing `.tst` scripts in the project. Concepts map to Cantata (stub/isolate/wrapper) and Tessy: see unit-test-tool-selection.

Design the cases first (positive, negative, boundary; equivalence classes, decision tables, state transitions; MC/DC when required): see test-case-design.
