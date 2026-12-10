---
name: unity-cmock-ceedling
description: Unit testing embedded C with Unity, CMock and Ceedling (ThrowTheSwitch): TEST_ASSERT macros, setUp/tearDown, mocks generated from headers with Expect/Return/Ignore, Ceedling project.yml, host builds, gcov plugin; test C firmware, unity test, cmock, ceedling
languages: [c]
globs: ["**/test_*.c", "**/project.yml", "**/*.c", "**/*.h"]
---
1. **Ceedling project**: `ceedling new <proj>` (or add `project.yml`); sources in `src/`, tests in `test/test_<module>.c`. Run `ceedling test:all`, one module `ceedling test:<module>`, coverage `ceedling gcov:all` (gcov plugin enabled).
2. **Test file**: `#include "unity.h"`, `#include "<module>.h"`, and `#include "mock_<dep>.h"` for every dependency to fake: CMock generates the mock from `<dep>.h` automatically. `setUp()` / `tearDown()` run around each `void test_...(void)`.
3. **Asserts**: `TEST_ASSERT_EQUAL_UINT8/16/32`, `TEST_ASSERT_EQUAL_HEX8`, `TEST_ASSERT_TRUE/FALSE`, `TEST_ASSERT_NULL`, `TEST_ASSERT_EQUAL_MEMORY(exp, act, len)`, `TEST_ASSERT_EQUAL_UINT8_ARRAY`, `TEST_ASSERT_FLOAT_WITHIN(delta, exp, act)`, `TEST_ASSERT_BITS(mask, exp, act)`; add a message with `..._MESSAGE`.
4. **Mocks (CMock)**: before calling the code, state expectations in call order: `dep_read_ExpectAndReturn(arg, ret);`, `dep_write_Expect(arg);`, `dep_log_Ignore();`, `dep_get_ExpectAnyArgsAndReturn(v)`, output pointers with the ReturnThruPtr plugin (`dep_get_ReturnThruPtr_value(&v)`). Missing, extra or out-of-order calls fail the test.
5. **Hardware**: never touch real registers on the host; put register access behind a small HAL header so it can be mocked, or map registers to a test array via a macro.
6. **Static functions**: test through the public API; if needed use `TEST_FILE`/`#include` of the .c in the test only as a last resort, and say so.
7. **Plain Unity without Ceedling**: compile `unity.c` + module + test + a runner (`generate_test_runner.rb` or a hand-written `main` with `UNITY_BEGIN(); RUN_TEST(test_x); return UNITY_END();`).

Done when `ceedling test:all` passes and gcov shows the new branches covered. Templates: read_skill "unity-cmock-ceedling".

Design the cases first (positive, negative, boundary; equivalence classes, decision tables, state transitions; MC/DC when required): see test-case-design.
