---
name: misra-cpp
description: MISRA C++:2023 and AUTOSAR C++14 guidelines for safety-critical C++ (C++17), deviations, compliance with static analysis; quy tắc MISRA C++, AUTOSAR C++14, C++ an toàn
languages: [cpp]
---
**Editions**: MISRA C++:2023 (targets C++17) supersedes MISRA C++:2008 and absorbs the AUTOSAR C++14 guidelines (R18-10 / R19-03), which are no longer maintained. New projects should use MISRA C++:2023; existing AUTOSAR C++14 projects keep their compliance baseline until they migrate. Categories: Mandatory, Required, Advisory; decidable vs undecidable rules.

Principles the rules enforce (describe these; check rule numbers in the checker report, do not guess them):
- No undefined, unspecified or implementation-defined behavior relied upon; no dead or unreachable code.
- Types: no implicit narrowing; explicit, checked conversions; avoid C-style casts, `reinterpret_cast` only at documented hardware boundaries; use fixed-width integer types for hardware data.
- Memory: no dynamic allocation after initialization in safety code unless justified; RAII for resources; no raw owning pointers (`std::unique_ptr`); no use after move.
- Exceptions: either a documented exception policy (all thrown types caught, `noexcept` where needed) or exceptions disabled with an error-code design.
- Classes: rule of zero/five, `override`/`final`, virtual destructors for polymorphic bases, no slicing.
- Control flow: every `switch` has `default` or covers all enum values; no `goto` backwards; loops with a clear bound.
- Concurrency: no data races; document lock order; atomics with explicit memory order rationale.
- Standard library: avoid functions with undefined behavior on bad input (`atoi`, `std::rand`, C string functions); prefer `std::array`, `std::string_view`, `<chrono>`.

Workflow: enable the MISRA C++:2023 profile in the tool (Helix QAC, Polyspace, Parasoft C/C++test, PC-lint Plus, clang-tidy partial), fix by category, write deviations (rule, reason, risk, mitigation, approver), keep a compliance matrix per guideline (compliant, deviation, disapplied). Behavior must stay identical: add unit tests before refactoring (see googletest, test-case-design).
