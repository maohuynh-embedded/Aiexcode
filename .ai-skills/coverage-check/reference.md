### CMake option for coverage
```cmake
option(COVERAGE "Build with coverage" OFF)
if(COVERAGE)
  add_compile_options(-O0 -g --coverage)
  add_link_options(--coverage)
endif()
```
`cmake -B build -DCOVERAGE=ON && cmake --build build && ctest --test-dir build && gcovr -r . --branches --txt --html-details build/cov.html --fail-under-line 80`

### MC/DC in short
Each condition in a decision must be shown to independently change the decision's outcome. For `if (a && b)`: tests (T,T)→T, (F,T)→F, (T,F)→F = 3 tests (n+1 for n conditions). Tools: Cantata, VectorCAST, LDRA, CTC++, `llvm-cov --show-mcdc`, `gcc -fcondition-coverage` (GCC 14+, `gcov --conditions`).

### Finding the next tests to write
`gcovr -r . --txt --branches --sort-uncovered | head -30` → open the file at the listed lines → write a test per uncovered branch (often the error path: return codes, timeouts, invalid input).
