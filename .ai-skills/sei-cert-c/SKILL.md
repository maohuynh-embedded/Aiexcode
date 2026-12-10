---
name: sei-cert-c
description: SEI CERT C secure coding standard: rules and recommendations (INT, STR, ARR, MEM, FIO, EXP, ERR, ENV, MSC), priority levels, mapping to CWE and MISRA; lập trình C an toàn bảo mật, CERT C, tràn bộ đệm
languages: [c, cpp]
---
SEI CERT C Coding Standard (Carnegie Mellon SEI, 2016 edition plus the online wiki). **Rules** are normative (violations are defects); **recommendations** improve security. Each guideline has a priority from severity × likelihood × remediation cost → levels L1 (fix first), L2, L3.

High-value rules (IDs as in the standard):
- INT30-C unsigned wrap, INT31-C lossy conversions, INT32-C signed overflow, INT33-C division by zero / remainder.
- ARR30-C no out-of-bounds pointers or subscripts; ARR38-C library functions must not form invalid pointers (length arguments).
- STR31-C destination has room for data and the null terminator; STR32-C pass only null-terminated strings to string functions.
- MEM30-C no access to freed memory; MEM31-C free dynamic memory once; MEM35-C allocate enough memory for the object.
- EXP33-C no reading uninitialized memory; EXP34-C no NULL dereference.
- FIO30-C exclude user input from format strings; FIO42-C close files when no longer needed.
- ERR33-C detect and handle errors from standard library functions.
- ENV33-C do not call `system()`; MSC32-C seed random generators properly; MSC33-C do not pass invalid data to `asctime()`.
- CON (concurrency) and SIG (signal handlers): only async-signal-safe functions in handlers (SIG30-C).

How to apply:
1. Enable a checker that maps to CERT (clang-tidy `cert-*`, Cppcheck premium, Coverity, Polyspace, Helix QAC, Parasoft, CodeSonar). GCC/Clang flags: `-Wall -Wextra -Wconversion -Wformat=2 -fsanitize=address,undefined` in host tests.
2. Fix L1 first; for each finding keep behavior, add a negative test that would have triggered it (see test-case-design).
3. Deviations: rule, location, reason, why it is safe, reviewer.

Relation to other standards: MISRA C:2012 Amendment 1/2 and later editions added security rules and MISRA publishes a CERT C mapping; ISO/IEC TS 17961 (C secure coding rules) overlaps; CWE IDs link findings to ISO/SAE 21434 and IEC 62443-4-1 secure development evidence. Do not invent rule IDs: if unsure, name the principle.
