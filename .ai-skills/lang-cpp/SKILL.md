---
name: lang-cpp
description: C++ coding, debugging and unit testing: RAII, smart pointers, STL, templates, CMake, gdb/lldb, sanitizers, GoogleTest; lập trình C++, debug C++
languages: [cpp]
globs: ["**/*.cpp", "**/*.hpp", "**/*.cc"]
---
**Write**: C++17/20; RAII for every resource; `std::unique_ptr` by default, `shared_ptr` only for shared ownership; no raw `new/delete`; `const&` parameters for big types, return by value; `enum class`; `std::array`/`std::vector`/`std::string_view`; `override`, `explicit`, `noexcept` where true. Embedded: no exceptions/RTTI if the project disables them, no heap after init.
**Build**: CMake (`cmake -B build -DCMAKE_BUILD_TYPE=Debug && cmake --build build -j`), warnings `-Wall -Wextra -Wpedantic -Werror`.

**Debug**:
1. Template errors: read the FIRST error and the "required from here" line; ignore the rest.
2. Crashes: `-fsanitize=address,undefined -g`, then gdb/lldb `bt`.
3. Dangling references (returning ref to local, iterator invalidation after `push_back`), double free from copying an owning raw pointer (rule of 0/3/5), static init order, object slicing, missing virtual destructor.
4. Link errors "undefined reference": missing source in CMake target, missing `inline`/template definition in header, C/C++ name mangling (`extern "C"`).

**Unit test**: GoogleTest + GoogleMock with CTest (`gtest_discover_tests`); inject dependencies through interfaces or templates to mock them.
