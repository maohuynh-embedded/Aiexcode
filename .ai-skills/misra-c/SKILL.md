---
name: misra-c
description: Apply MISRA C:2012/2023/2025 coding guidelines for safety-critical C, compliance, deviations, static analysis; quy tắc MISRA, lập trình an toàn, kiểm tra tĩnh
languages: [c, cpp]
---
**Editions**: MISRA C:2012 (with Amendments 1–4), MISRA C:2023 (consolidated, C11/C18), MISRA C:2025 (current; rolling releases; adds a *disapplied* category, e.g. Rule 15.5 is disapplied, and deleted rule numbers are never reused). Use the edition named in the project's compliance plan; numbering below is common to these editions unless noted.

MISRA C classifies guidelines as **Mandatory**, **Required** (deviation needs a documented, approved record) or **Advisory**. Rules are checked by tools (Helix QAC, Polyspace, PC-lint, Cppcheck MISRA addon); directives need review.

Common rules (MISRA C:2012 numbering):
- 9.1 no reading of uninitialized automatic variables (mandatory).
- 10.x essential type model: no implicit narrowing, no mixing signed/unsigned or bool/int in arithmetic; cast explicitly.
- 11.x pointer conversions: no casts between object pointers of different types or between pointers and integers (except documented HW access).
- 14.4 `if`/`while` conditions are essentially Boolean (`if (p != NULL)`, not `if (p)`).
- 15.5 single exit point (advisory in 2012/2023, disapplied in 2025); 15.6 bodies of `if`/loops always in `{ }`; 15.7 `else if` chains end with `else`.
- 16.4 every `switch` has `default`; 16.3 every case ends with `break`.
- 17.2 no recursion; 17.7 use or explicitly `(void)` cast return values.
- 21.3 no `malloc/calloc/realloc/free`; 21.6 no `<stdio.h>` in production code; Dir 4.12 no dynamic memory.
- 8.13 pointer parameters to `const` when not modified; 8.4/8.7 declarations and linkage visible and minimal (`static`).
- 18.1 pointer arithmetic only inside the same array.

When fixing: keep behavior identical, add tests, and for a justified violation write a deviation (rule, reason, risk, mitigation, approver). Compliance follows MISRA Compliance:2020 (guideline enforcement plan, deviations, guideline re-categorization, compliance summary). For C++ see misra-cpp; for security rules see sei-cert-c. Do not guess rule numbers: if unsure, describe the principle and suggest checking the tool's report.
