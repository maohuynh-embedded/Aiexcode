---
name: iso-25010-quality-model
description: ISO/IEC 25010 product quality model (SQuaRE) to write and review non-functional requirements and quality metrics: functional suitability, performance efficiency, compatibility, interaction capability, reliability, security, maintainability, flexibility, safety; yêu cầu phi chức năng, chất lượng phần mềm
---
Edition: ISO/IEC 25010:2023 (the 2011 model had 8 characteristics; 2023 renamed usability → interaction capability, portability → flexibility, and added safety).

| Characteristic | Sub-characteristics (selection) | Example measurable requirement |
|----------------|--------------------------------|--------------------------------|
| Functional suitability | completeness, correctness, appropriateness | 100 % of REQ-xx acceptance tests pass |
| Performance efficiency | time behaviour, resource utilization, capacity | ISR latency ≤ 20 µs; RAM ≤ 48 KiB; 500 req/s at p95 ≤ 200 ms |
| Compatibility | co-existence, interoperability | works with CAN FD and classic CAN on the same bus |
| Interaction capability | learnability, operability, user error protection, inclusivity | a new user completes setup in ≤ 5 min |
| Reliability | faultlessness, availability, fault tolerance, recoverability | recovers from bus-off within 200 ms; availability 99.9 % |
| Security | confidentiality, integrity, non-repudiation, accountability, authenticity, resistance | firmware images signed and verified before boot |
| Maintainability | modularity, reusability, analysability, modifiability, testability | cyclomatic complexity ≤ 15 per function; unit coverage ≥ 80 % branch |
| Flexibility | adaptability, scalability, installability, replaceability | port to a second MCU family by changing only the HAL |
| Safety | operational constraint, risk identification, fail safe, hazard warning, safe integration | enters safe state within FTTI |

Use it to:
1. Check a requirements set for missing quality characteristics (list each, mark covered / not applicable with reason / missing).
2. Turn vague wording ("fast", "robust", "user friendly") into a measurable criterion with a verification method (test, analysis, inspection, demonstration).
3. Pick metrics from ISO/IEC 25023 and evaluation steps from ISO/IEC 25040.

See requirements-engineering for requirement syntax and traceability. Summary only: check the standard for definitions.
