---
name: catch2
description: Catch2 v3 unit tests for C++: TEST_CASE/SECTION, REQUIRE/CHECK, matchers, GENERATE, BDD SCENARIO, benchmarks, CMake catch_discover_tests, JUnit reporter; viết test Catch2
languages: [cpp]
globs: ["**/*test*.cpp", "**/tests/**/*.cpp"]
---
1. **Build (v3)**: `find_package(Catch2 3 REQUIRED)` or FetchContent; link `Catch2::Catch2WithMain`; `include(Catch)` + `catch_discover_tests(tests)`; run `ctest` or the binary. Include `<catch2/catch_test_macros.hpp>` (v2 used the single header `catch.hpp`; match the version in the repo).
2. **Tests**: `TEST_CASE("ring buffer rejects push when full", "[ringbuf]") { ... }`; tags in brackets select tests: `./tests "[ringbuf]"`, exclude `~[slow]`.
3. **SECTION**: shared setup at the top of a TEST_CASE; each `SECTION` runs separately with a fresh setup, so it replaces fixtures for most cases.
4. **Asserts**: `REQUIRE` stops the test, `CHECK` continues; `REQUIRE_THROWS_AS(expr, Type)`, `REQUIRE_NOTHROW`; floats: `REQUIRE_THAT(x, Catch::Matchers::WithinAbs(1.0, 1e-6))`; strings: `ContainsSubstring`, `StartsWith`.
5. **Data-driven**: `auto v = GENERATE(0, 1, 255, 256);` runs the test once per value; `GENERATE(table<int,int>({{0,0},{5,10}}))` for input/expected pairs.
6. **BDD style** when requirements are written as behavior: `SCENARIO` / `GIVEN` / `WHEN` / `THEN`.
7. **Mocks**: Catch2 has none; use hand-written fakes behind an interface, or add trompeloeil/FakeIt if the project already uses them.
8. **CI**: `./tests --reporter junit --out ut.xml`; `--order rand` to find order dependence.

Design the cases first (positive, negative, boundary; equivalence classes, decision tables, state transitions; MC/DC when required): see test-case-design.
