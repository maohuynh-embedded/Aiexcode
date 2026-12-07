---
name: api-and-interface-design
description: Design APIs and module interfaces: function signatures, REST, error handling, versioning, contracts; thiết kế API, giao diện hàm, interface
---
- **Contract first**: inputs (types, ranges, units), outputs, errors, side effects, thread/ISR safety, who owns memory. Document it next to the declaration.
- **Make misuse hard**: specific types instead of raw ints/strings, enums for modes, no boolean flag parameters (split functions), const for read-only.
- **Errors**: one consistent style (return codes in C, Result/exceptions elsewhere); never silently ignore; error codes are documented and stable.
- **Small surface**: expose the minimum; keep internals private (`static` in C); add later rather than remove later.
- **Consistency**: same naming, parameter order and units across the API (`module_verb_noun`, ms everywhere).
- **REST/HTTP**: resource nouns, proper verbs and status codes, pagination, idempotent PUT/DELETE, validation errors with field details, versioning (`/v1`).
- **Evolution**: backward compatible changes only within a version; deprecate with a timeline; contract tests.

Based on addyosmani/agent-skills api-and-interface-design (MIT).
