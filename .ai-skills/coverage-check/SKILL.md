---
name: coverage-check
description: Code coverage: measure statement, branch/decision and MC/DC coverage (gcov/gcovr/lcov, llvm-cov, pytest-cov, c8/istanbul, JaCoCo, Cantata, Testwell CTC++, BullseyeCoverage), set thresholds, find uncovered code, fail CI below target, ISO 26262 coverage levels; kiểm tra coverage, độ phủ code
---
1. **Instrument and run** (debug build, no optimisation for C/C++):
   - GCC: `-O0 --coverage` (= `-fprofile-arcs -ftest-coverage`), run tests, then `gcovr -r . --txt --branches` / `--html-details cov.html` / `--cobertura cov.xml`; lcov: `lcov -c -d build -o cov.info && genhtml cov.info -o cov`.
   - Clang: `-fprofile-instr-generate -fcoverage-mapping` → `llvm-profdata merge` → `llvm-cov report/show` (`-show-mcdc` with `-fcoverage-mcdc` in Clang ≥ 18).
   - Python `pytest --cov=src --cov-branch --cov-report=term-missing`; JS/TS `c8`/`vitest --coverage`; Java JaCoCo; Rust `cargo llvm-cov`; embedded/qualified tools: Cantata, CTC++, Bullseye, VectorCAST, LDRA.
2. **Exclude** only generated/vendor code (`--exclude 'build/|third_party/'`), never the code under test to reach the number.
3. **Read the gaps**: list uncovered lines/branches per file (`gcovr --txt --branches --sort-uncovered`, `term-missing`); for each gap decide: missing test (write it), dead code (remove), defensive code (justify), or unreachable by design (document deviation).
4. **Targets**: typical 80% statement / 70% branch for normal software; ISO 26262-6 Table 9 recommends statement (ASIL A-B highly recommended), branch (ASIL B-D highly recommended), MC/DC (ASIL D highly recommended) at unit level. Agree targets per project.
5. **Enforce in CI**: `gcovr --fail-under-line 80 --fail-under-branch 70`, `pytest --cov-fail-under=80`, `c8 --check-coverage --lines 80`; publish the report with the test report.
6. **On target hardware**: coverage on the host build is the norm; for target coverage use tool support (Cantata, CTC++ target mode, gcov with semihosting/dump of `.gcda` via debugger).

Coverage shows what is not tested; 100% does not prove correctness — check assertions are meaningful.

Design the cases first (positive, negative, boundary; equivalence classes, decision tables, state transitions; MC/DC when required): see test-case-design.
