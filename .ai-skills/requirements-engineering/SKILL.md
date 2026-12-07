---
name: requirements-engineering
description: Write and review requirements: EARS templates, INCOSE quality rules, acceptance criteria, traceability matrix; viết yêu cầu, đặc tả yêu cầu, truy vết
---
**EARS patterns**
- Ubiquitous: The <system> shall <response>.
- Event: When <trigger>, the <system> shall <response>.
- State: While <state>, the <system> shall <response>.
- Unwanted: If <unwanted condition>, then the <system> shall <response>.
- Optional: Where <feature is included>, the <system> shall <response>.
- Complex: combine (While …, when …, the … shall …).

**Quality checklist (INCOSE-style)**: necessary, singular (one "shall"), unambiguous (no "fast, user-friendly, etc., and/or, as appropriate, TBD"), measurable with units and tolerances, feasible, verifiable (state the method: test, analysis, inspection, demonstration), consistent, complete conditions and error cases, implementation-free (what, not how).

Attributes: ID, text, rationale, source, priority, ASIL/CAL if safety/security, verification method, status, owner, links.

**Traceability**: stakeholder → system → software/hardware → design → test; every requirement has at least one test, every test traces to a requirement; report orphans and gaps.

When rewriting a requirement, show before/after and explain each problem fixed.
