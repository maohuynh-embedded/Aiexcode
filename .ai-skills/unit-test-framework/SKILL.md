---
name: unit-test-framework
description: Set up a unit test framework and structure for a project (TypeScript/JavaScript, Python, C/C++ embedded firmware): test folder layout, runner, mocks, coverage, scripts, CI; tạo unit test framework, khung kiểm thử, cấu trúc thư mục test, test/ut, unit test cho dự án
---
Goal: one command runs all unit tests, fast, on the host, with a clear folder layout and one example test per module.

1. **Detect the stack** (do not read all code): `package.json` / `pyproject.toml` / `CMakeLists.txt` / `Makefile`, existing test folders, CI files. Use `repo_map` for the module list.
2. **Choose the runner** matching what exists; don't add a second framework:
   - TypeScript/JS: existing runner, else `node:test` (no dependency) or Vitest.
   - Python: pytest.
   - C (embedded): Unity (+ CMock for mocks) or Ceedling; C++: GoogleTest + GoogleMock with CMake/CTest.
3. **Layout**: `test/ut/<same path as src>/<module>.test.<ext>`, `test/ut/helpers/` for fakes and fixtures, `test/it/` for integration.
4. **Script**: `npm run test:ut` / `pytest test/ut` / `ctest -L ut`; add coverage (`c8`, `pytest --cov`, `gcovr`).
5. **First tests**: for each module, one file with 2–4 tests of its public functions (happy path, edge case, error). Mock only I/O: VS Code API, network, files, hardware registers.
6. **Run it**, fix until green, then add it to CI and the README.

Work module by module (see local-context-budget). Details and templates for each stack: read_skill "unit-test-framework"; per tool: googletest, unity-cmock-ceedling, cpputest, catch2, pytest-testing, jest-vitest, junit-mockito, dotnet-xunit-nunit (see unit-test-tool-selection).

Design the cases first (positive, negative, boundary; equivalence classes, decision tables, state transitions; MC/DC when required): see test-case-design.
