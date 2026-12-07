# Unit test framework – templates

## TypeScript / JavaScript

**node:test with esbuild or tsx (no extra framework)**
```jsonc
// package.json
"scripts": {
  "test:ut": "tsx --test \"test/ut/**/*.test.ts\"",
  "test:cov": "c8 --reporter=text --reporter=lcov npm run test:ut"
}
```
```ts
// test/ut/textUtil.test.ts
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { diffCounts } from "../../src/textUtil";

describe("diffCounts", () => {
  test("counts added and removed lines", () => {
    assert.deepEqual(diffCounts("a\nb", "a\nc\nd"), { added: 2, removed: 1 });
  });
  test("identical text has no changes", () => {
    assert.deepEqual(diffCounts("x", "x"), { added: 0, removed: 0 });
  });
});
```
- Code that imports `vscode` cannot run in plain Node: test the pure `*Core.ts` modules, or alias `vscode` to a fake: `esbuild --alias:vscode=./test/ut/helpers/vscode-fake.ts` or `@vscode/test-electron` for integration tests in `test/it/`.
- Vitest alternative: `npm i -D vitest`, `"test:ut": "vitest run test/ut"`, `vi.mock()` for modules, `vi.useFakeTimers()` for time.

## Python (pytest)
```
pyproject.toml   [tool.pytest.ini_options] testpaths = ["test/ut"]  addopts = "-q"
test/ut/conftest.py   shared fixtures
test/ut/test_parser.py
```
```python
import pytest
from mypkg.parser import parse_frame

@pytest.mark.parametrize("raw,expected", [(b"\x01\x02", 0x0102), (b"\xff\xff", 0xFFFF)])
def test_parse_frame(raw, expected):
    assert parse_frame(raw).value == expected

def test_parse_frame_too_short():
    with pytest.raises(ValueError):
        parse_frame(b"\x01")
```
Mocks: `monkeypatch`, `unittest.mock.patch("mypkg.io.serial.Serial")`. Coverage: `pytest --cov=mypkg --cov-report=term-missing`.

## C embedded (Unity + CMock, or Ceedling)
```
test/ut/
  unity/            (Unity sources: unity.c, unity.h, unity_internals.h)
  test_crc.c
  mocks/            (CMock generated or hand-written fakes of HAL functions)
  CMakeLists.txt or Makefile  – builds with the HOST compiler (gcc/clang), not arm-none-eabi
```
```c
#include "unity.h"
#include "crc.h"
void setUp(void) {}
void tearDown(void) {}
void test_crc8_empty_returns_init(void) { TEST_ASSERT_EQUAL_HEX8(0x00, crc8(NULL, 0)); }
void test_crc8_known_vector(void) {
    const uint8_t d[] = {0x31,0x32,0x33,0x34,0x35,0x36,0x37,0x38,0x39};
    TEST_ASSERT_EQUAL_HEX8(0xF4, crc8(d, sizeof d));   /* CRC-8/SMBUS check value */
}
int main(void) { UNITY_BEGIN(); RUN_TEST(test_crc8_empty_returns_init); RUN_TEST(test_crc8_known_vector); return UNITY_END(); }
```
- Separate hardware access behind small functions/headers (`hal_gpio_write`) so tests link a fake instead of the real HAL.
- Registers: point a `volatile` struct pointer to a RAM array in tests.
- Ceedling (`gem install ceedling`, `ceedling new proj`, `ceedling test:all`) generates runners and mocks automatically from `#include "mock_hal_gpio.h"`.
- Coverage: build with `--coverage`, then `gcovr -r . --html-details`.

## C++ (GoogleTest + CMake)
```cmake
include(FetchContent)
FetchContent_Declare(googletest URL https://github.com/google/googletest/archive/refs/tags/v1.15.2.zip)
FetchContent_MakeAvailable(googletest)
add_executable(ut_tests test/ut/test_parser.cpp src/parser.cpp)
target_link_libraries(ut_tests GTest::gtest_main GTest::gmock)
include(GoogleTest)
gtest_discover_tests(ut_tests PROPERTIES LABELS ut)
```
Run: `cmake -B build && cmake --build build && ctest --test-dir build -L ut --output-on-failure`.

## Checklist before saying "done"
- [ ] One command runs all unit tests and returns non-zero on failure.
- [ ] Each module has at least one test file in the mirrored path.
- [ ] Fakes for I/O live in `test/ut/helpers` (or `mocks`).
- [ ] The command was run and the result shown (number passed/failed).
- [ ] README has a "Run unit tests" line; CI runs it.
