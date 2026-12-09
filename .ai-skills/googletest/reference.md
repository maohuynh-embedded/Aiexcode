# GoogleTest reference

## CMakeLists.txt (FetchContent)
```cmake
cmake_minimum_required(VERSION 3.16)
project(app CXX C)
include(FetchContent)
FetchContent_Declare(googletest
  URL https://github.com/google/googletest/archive/refs/tags/v1.15.2.zip)  # pin the version you use
set(gtest_force_shared_crt ON CACHE BOOL "" FORCE)  # Windows/MSVC
FetchContent_MakeAvailable(googletest)
enable_testing()

add_library(ringbuf src/ringbuf.c)
target_include_directories(ringbuf PUBLIC src)

add_executable(ringbuf_test test/ringbuf_test.cpp)
target_link_libraries(ringbuf_test PRIVATE ringbuf GTest::gtest_main GTest::gmock)
include(GoogleTest)
gtest_discover_tests(ringbuf_test)
```
Run: `cmake -B build -DCMAKE_BUILD_TYPE=Debug && cmake --build build -j && ctest --test-dir build --output-on-failure`.
Offline: use the system package (`find_package(GTest REQUIRED)`) or a vendored copy in `third_party/googletest` with `add_subdirectory`.

## Test for C code
```cpp
extern "C" {
#include "ringbuf.h"
}
#include <gtest/gtest.h>

class RingBufTest : public ::testing::Test {
 protected:
  void SetUp() override { rb_init(&rb, storage, sizeof storage); }
  uint8_t storage[4];
  ringbuf_t rb;
};

TEST_F(RingBufTest, PushPop_ReturnsSameByte) {
  ASSERT_TRUE(rb_push(&rb, 0x42));
  uint8_t out = 0;
  ASSERT_TRUE(rb_pop(&rb, &out));
  EXPECT_EQ(out, 0x42);
}

TEST_F(RingBufTest, Push_WhenFull_ReturnsFalse) {
  for (int i = 0; i < 4; ++i) ASSERT_TRUE(rb_push(&rb, i));
  EXPECT_FALSE(rb_push(&rb, 9)) << "buffer of 4 must reject the 5th byte";
}
```

## Parameterized (boundary table)
```cpp
struct Case { int in; int want; };
class ClampTest : public ::testing::TestWithParam<Case> {};
TEST_P(ClampTest, Clamps) { EXPECT_EQ(clamp_0_100(GetParam().in), GetParam().want); }
INSTANTIATE_TEST_SUITE_P(Bounds, ClampTest, ::testing::Values(
  Case{-1, 0}, Case{0, 0}, Case{100, 100}, Case{101, 100}));
```

## GoogleMock
```cpp
class Bus {                       // seam: production code depends on this interface
 public:
  virtual ~Bus() = default;
  virtual int write(uint16_t id, const uint8_t* d, size_t n) = 0;
};
class MockBus : public Bus {
 public:
  MOCK_METHOD(int, write, (uint16_t id, const uint8_t* d, size_t n), (override));
};

using ::testing::_; using ::testing::Return; using ::testing::InSequence;
TEST(SenderTest, SendsHeaderThenBody) {
  MockBus bus;
  {
    InSequence s;
    EXPECT_CALL(bus, write(0x100, _, 2)).WillOnce(Return(0));
    EXPECT_CALL(bus, write(0x101, _, 8)).WillOnce(Return(0));
  }
  Sender snd(bus);
  EXPECT_EQ(snd.send_frame(), 0);
}
```
Common matchers: `_`, `Eq(v)`, `Ne`, `Lt/Gt`, `IsNull()`, `NotNull()`, `StrEq("x")`, `HasSubstr`, `ElementsAre(1,2,3)`, `Field(&S::x, 5)`, `Pointee(7)`. Actions: `Return(v)`, `SetArgPointee<1>(v)`, `DoAll(a, b)`, `Invoke(fn)`, `Throw(e)`.
`StrictMock<T>` fails on any unexpected call, `NiceMock<T>` ignores them.

## Mocking C functions (no interface)
- **Link seam**: compile the unit with `fake_hal.c` instead of `hal.c` in the test target; the fake records calls into globals the test checks.
- **Function pointer seam**: `int (*hal_read)(void) = hal_read_impl;` the test assigns a lambda-free function.
- Or a small C++ mock class plus `extern "C"` trampolines that forward to a global `MockHal*`.

## Useful flags
`--gtest_filter=RingBuf*` · `--gtest_list_tests` · `--gtest_repeat=50 --gtest_shuffle --gtest_random_seed=0` · `--gtest_break_on_failure` (debugger) · `--gtest_output=xml:out/ut.xml` (JUnit-like XML for CI) · `GTEST_COLOR=1`.

## Coverage
```bash
cmake -B build -DCMAKE_BUILD_TYPE=Debug -DCMAKE_C_FLAGS=--coverage -DCMAKE_CXX_FLAGS=--coverage
cmake --build build && ctest --test-dir build
gcovr -r . --filter src/ --html-details build/cov.html --xml build/cov.xml
```
