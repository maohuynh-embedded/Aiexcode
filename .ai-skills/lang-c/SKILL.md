---
name: lang-c
description: C coding, debugging and unit testing: pointers, memory, undefined behaviour, gcc/clang warnings, gdb, sanitizers, Unity; lập trình C, debug C, lỗi segfault
languages: [c]
globs: ["**/*.c", "**/*.h"]
---
**Write**: C99/C11; fixed-width types (`uint8_t`), `const` on read-only pointers, `static` for file-local; one module = `.c` + `.h` with include guards; check every return value; no magic numbers (`#define`/`enum`).
**Compile strict**: `-Wall -Wextra -Wpedantic -Wshadow -Wconversion -Werror -g -O0` while developing.

**Debug, in this order**:
1. Read the first compiler error/warning only, fix, rebuild.
2. Crash/segfault: `gcc -g -fsanitize=address,undefined` and run → exact line and cause. No ASan (target): `gdb ./app` → `run`, `bt`, `frame N`, `p var`, `x/16xb ptr`.
3. Wrong value: add `printf("%s:%d x=%d\n", __FILE__, __LINE__, x)` around the suspect step or `gdb` breakpoint + `watch var`.
4. Leaks: `valgrind --leak-check=full ./app` (host) or ASan.
5. Common causes: off-by-one in arrays, missing `\0`, use after `free`, uninitialised local, signed/unsigned compare, integer overflow, wrong `sizeof` (pointer vs array), missing `volatile` for ISR-shared data.

**Unit test**: Unity (+ CMock) or Ceedling on the host; hardware access behind a small HAL so it can be faked. See unit-test-framework / cantata-unit-test.
Embedded specifics: embedded-c-firmware, misra-c, freertos, cortex-m-hardfault-debugging.
