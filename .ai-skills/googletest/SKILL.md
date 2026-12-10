---
name: googletest
description: GoogleTest and GoogleMock for C++ (and C code compiled as C++): TEST/TEST_F/TEST_P, fixtures, EXPECT/ASSERT, matchers, MOCK_METHOD, EXPECT_CALL, death tests, CMake/CTest, gtest_discover_tests, gcov/lcov coverage, JUnit XML; viết unit test gtest, gmock, google test
languages: [cpp, c]
globs: ["**/*_test.cc", "**/*_test.cpp", "**/*Test.cpp", "**/test/**/*.cpp", "**/CMakeLists.txt"]
---
1. **Build**: CMake + `FetchContent` (or the project's existing gtest). Link `GTest::gtest_main` (and `GTest::gmock`); `include(GoogleTest)` + `gtest_discover_tests(<target>)`; run `ctest --output-on-failure`.
2. **One test file per module**: `<module>_test.cpp`. Names: `TEST(SuiteName, Behavior_Condition_Result)`; no underscores at the start of suite or test names.
3. **EXPECT vs ASSERT**: `EXPECT_*` continues after a failure; `ASSERT_*` stops the test (use it when later lines would crash, e.g. a null pointer). Floats: `EXPECT_NEAR` / `EXPECT_DOUBLE_EQ`; C strings: `EXPECT_STREQ`; add context with `<< "msg"`.
4. **Fixtures** (`TEST_F`): shared setup in the constructor or `SetUp()`, cleanup in `TearDown()`; every test gets a fresh fixture object.
5. **Parameterized**: `TEST_P` + `INSTANTIATE_TEST_SUITE_P(Name, Fixture, ::testing::Values(...))` for tables of inputs (boundary values).
6. **Mocks**: put the dependency behind an interface (or a template parameter / link seam for C); `MOCK_METHOD(ret, name, (args), (override));` then `EXPECT_CALL(mock, name(matchers)).Times(n).WillOnce(Return(v));`. Set expectations BEFORE calling the code; use `NiceMock` to ignore uninteresting calls; `InSequence` for order.
7. **C code**: wrap headers in `extern "C" {}`; replace hardware/driver functions with fake `.c`/`.cpp` files at link time, or function pointers.
8. **Death tests**: `EXPECT_DEATH(fn(), "regex")` for asserts/aborts; name the suite `*DeathTest`.
9. **Run subsets**: `--gtest_filter=Suite.*-Suite.Slow*`, `--gtest_repeat=100 --gtest_shuffle` to find flaky/order bugs, `--gtest_output=xml:report.xml` for CI.
10. **Coverage**: build with `--coverage -O0`, run tests, `gcovr -r . --html-details cov.html` (or lcov).

Done when: `ctest` is green, new behavior has a failing-then-passing test, and the coverage of the changed file did not drop. Examples: read_skill "googletest".

Design the cases first (positive, negative, boundary; equivalence classes, decision tables, state transitions; MC/DC when required): see test-case-design.
