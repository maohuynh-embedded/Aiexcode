---
name: cpputest
description: CppUTest for embedded C/C++ unit tests: TEST_GROUP/TEST, setup/teardown, CHECK/LONGS_EQUAL/STRCMP_EQUAL, memory leak detection, CppUMock mock().expectOneCall, Makefile/CMake, cpputest coverage; viết test CppUTest
languages: [c, cpp]
globs: ["**/*Test.cpp", "**/tests/**/*.cpp", "**/AllTests.cpp"]
---
1. **Structure**: `TEST_GROUP(Module) { void setup() {...} void teardown() { mock().clear(); } };` then `TEST(Module, Behavior) {...}`; `AllTests.cpp` holds `int main(int ac, char** av) { return CommandLineTestRunner::RunAllTests(ac, av); }`.
2. **C code**: include C headers inside `extern "C" {}`; build the module plus tests for the host with `-DUNIT_TEST`.
3. **Asserts**: `CHECK(cond)`, `CHECK_EQUAL(e, a)`, `LONGS_EQUAL`, `UNSIGNED_LONGS_EQUAL`, `BYTES_EQUAL`, `STRCMP_EQUAL`, `MEMCMP_EQUAL(e, a, n)`, `DOUBLES_EQUAL(e, a, tol)`, `POINTERS_EQUAL`, `FAIL("msg")`.
4. **Leak detection** is on by default: every test must free what it allocates, or the test fails with the leak size. Keep allocations inside setup/teardown pairs.
5. **Mocks (CppUMock)**: in the fake function: `mock().actualCall("hal_write").withParameter("id", id).returnIntValueOrDefault(0);` In the test: `mock().expectOneCall("hal_write").withParameter("id", 0x10).andReturnValue(0);` then call the code and `mock().checkExpectations();` (or install `MockSupportPlugin` to check automatically).
6. **Link-time fakes**: swap a driver .c file for a fake in the test build; use `UT_PTR_SET(fnPtr, fake)` to replace a function pointer and restore it automatically after the test.
7. **Run**: `./AllTests -v` (verbose), `-g Group` / `-n Name` to filter, `-ojunit` for CI XML, `-r 10` to repeat.

Done when all groups pass with no leaks reported.

Design the cases first (positive, negative, boundary; equivalence classes, decision tables, state transitions; MC/DC when required): see test-case-design.
