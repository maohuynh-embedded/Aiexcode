---
name: unit-test-tool-selection
description: Choosing and mapping unit test tools across languages and safety levels: GoogleTest, Unity/CMock/Ceedling, CppUTest, Catch2, pytest, Jest/Vitest, JUnit, xUnit, Cantata, VectorCAST, TESSY, LDRA, Parasoft; same concepts (stub, mock, fixture, coverage) in each tool; chọn tool unit test, so sánh công cụ test
---
1. **Use what the project already has.** Look for: `CMakeLists.txt` with GTest/Catch2, `project.yml` (Ceedling), `AllTests.cpp` (CppUTest), `conftest.py`/pytest, `vitest.config`/`jest.config`, `src/test/java`, `*.Tests.csproj`, Cantata/VectorCAST/TESSY project files. Never add a second framework for the same code.
2. **New project, pick by context**:
   - Embedded C, host tests, open source: Unity + CMock (+ Ceedling); CppUTest if you also want leak checks and C++.
   - C++: GoogleTest + GoogleMock (most common, CMake friendly); Catch2 for lighter, header-style tests.
   - Python: pytest. TS/JS: Vitest (or the existing Jest). Java/Kotlin: JUnit 5 + Mockito/MockK. C#: xUnit + Moq/NSubstitute. Go: `testing` package. Rust: `cargo test`.
   - Safety (ISO 26262 ASIL C/D, DO-178C, IEC 62304) needing qualified tools, MC/DC on target and certified reports: Cantata, VectorCAST, TESSY, LDRA, Parasoft (whichever the company licenses).
3. **Same concepts, different names**:
   | Concept | GoogleTest | Unity/CMock | CppUTest | Cantata | VectorCAST | TESSY |
   |---|---|---|---|---|---|---|
   | Setup | fixture SetUp | setUp() | TEST_GROUP setup | test script init | environment / user code | test step / prolog |
   | Replace a dependency | GoogleMock / link fake | mock_x.h (CMock) | CppUMock | stub / isolate | stub | stub function |
   | Observe a real call | spy via wrapper | callback plugin | mock + real call | wrapper | stub with user code | stub with code |
   | Data table | TEST_P | loop / TEST_CASE (Ceedling) | loop | test table | CSV / list values | CTE + TDE |
   | Coverage | gcov/gcovr | gcov plugin | gcov | built in (MC/DC) | built in (MC/DC) | built in (MC/DC) |
4. **Same test design rules in every tool**: one behavior per test; boundary values (min-1, min, max, max+1); error paths; requirement ID in the name or notes; mock only hardware/OS/IO; tests run on the host first, target later.
5. **Coverage evidence**: statement + branch for most code; MC/DC where the safety level requires it; every uncovered item is either tested or justified (see coverage-check, test-reporting).

For the details of one tool, load its skill: googletest, unity-cmock-ceedling, cpputest, catch2, pytest-testing, jest-vitest, junit-mockito, dotnet-xunit-nunit, cantata-unit-test, vectorcast, tessy, ldra-parasoft.

Design the cases first (positive, negative, boundary; equivalence classes, decision tables, state transitions; MC/DC when required): see test-case-design.
