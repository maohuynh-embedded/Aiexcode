### GoogleTest template
```cpp
#include <gtest/gtest.h>
#include <gmock/gmock.h>
#include "parser.hpp"
struct MockBus : IBus { MOCK_METHOD(bool, send, (uint32_t id, std::span<const uint8_t>), (override)); };
TEST(Parser, ParsesValidFrame) {
  MockBus bus; Parser p{bus};
  EXPECT_CALL(bus, send(0x123, testing::_)).WillOnce(testing::Return(true));
  EXPECT_TRUE(p.handle({0x01, 0x02}));
}
```
CMake: `enable_testing()`, `FetchContent` googletest, `add_executable(ut ...)`, `target_link_libraries(ut GTest::gmock_main)`, `include(GoogleTest)`, `gtest_discover_tests(ut)`; run `ctest --test-dir build --output-on-failure`.

### lldb equivalents
`b file.cpp:42` · `r` · `bt` · `fr v` (locals) · `p expr` · `watchpoint set variable x`.
