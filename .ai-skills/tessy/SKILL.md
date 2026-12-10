---
name: tessy
description: TESSY (Razorcat) unit and integration testing for embedded C/C++: test objects, interface analysis (inputs, outputs, globals), classification tree method CTE for test case design, test data, stub functions, coverage C0/C1/MC/DC, target debugger execution, regression and reports for ISO 26262; viết test TESSY, classification tree
requires: [tessy]
languages: [c, cpp]
globs: ["**/*.c", "**/*.h", "**/*.tmb"]
---
1. **Project and module**: create a TESSY module with the target environment (compiler/debugger), the source files, defines and include paths of the real build. Analyze the module: each function becomes a test object.
2. **Interface (TIE)**: mark every variable as IN, OUT, INOUT or IRRELEVANT for the function; external functions are stubbed (define return values / expected calls) or linked as real code.
3. **Test design with the Classification Tree Editor (CTE)**: one classification per input aspect (e.g. value range: below / min / nominal / max / above; state: init / running / error), pick combinations so each class is covered at least once, link test cases to requirements.
4. **Test data (TDE)**: fill inputs and expected outputs per test case and step; use stub return values per step for sequences.
5. **Run** on host (simulation) and on target through the debugger connection; check passed/failed values and call traces.
6. **Coverage**: enable C0 (statement), C1 (branch), MC/DC as required; add cases or justify for every uncovered item.
7. **Regression**: after code changes, TESSY shows interface changes and which test cases must be reused or updated; keep the TESSY project/backup files and reports (HTML/XML/PDF) in version control or the release archive; command line (tessycmd) runs batch tests in CI.

Copy the style of existing TESSY projects; names and options differ by version.

Design the cases first (positive, negative, boundary; equivalence classes, decision tables, state transitions; MC/DC when required): see test-case-design.
