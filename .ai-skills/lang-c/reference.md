### gdb cheat sheet
`break file.c:42` · `break func if x==3` · `run args` · `next`/`step`/`finish` · `bt full` · `info locals` · `p *ptr@10` (10 elements) · `p/x reg` · `watch var` · `display expr` · `frame 2` · `up`/`down` · core dump: `ulimit -c unlimited; gdb ./app core`.

### Sanitizers
- `-fsanitize=address` (out of bounds, use after free, leaks), `-fsanitize=undefined` (overflow, misaligned, null), `-fsanitize=thread` (data races). Use `-fno-omit-frame-pointer -g`.

### Static analysis
`cppcheck --enable=all --inline-suppr src/`, `clang-tidy src/*.c -- -Iinc`, `scan-build make`.

### Unity test template
```c
#include "unity.h"
#include "ring_buffer.h"
void setUp(void) { rb_init(); }
void tearDown(void) {}
void test_push_then_pop_returns_same_value(void) {
    TEST_ASSERT_TRUE(rb_push(7));
    uint8_t v; TEST_ASSERT_TRUE(rb_pop(&v));
    TEST_ASSERT_EQUAL_UINT8(7, v);
}
int main(void) { UNITY_BEGIN(); RUN_TEST(test_push_then_pop_returns_same_value); return UNITY_END(); }
```
