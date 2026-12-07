---
name: iso-26262-functional-safety
description: ISO 26262 functional safety for road vehicles: HARA, ASIL, safety goals, FSC, TSC, safety requirements, FMEA, FTA, safety case; an toàn chức năng ô tô, tiêu chuẩn iso 26262
---
**Lifecycle (parts)**: 2 management, 3 concept (item definition, HARA, FSC), 4 system, 5 hardware, 6 software, 7 production/operation, 8 supporting processes (configuration, change, verification, tool qualification), 9 ASIL-oriented analyses (decomposition, dependent failures), 10 guideline, 11 semiconductors, 12 motorcycles.

**HARA**: for each malfunctioning behavior × operational situation rate
- Severity S0–S3 (injury), Exposure E0–E4 (how often/long the *situation* occurs), Controllability C0–C3 (average driver).
- ASIL shortcut: S + E + C (S1–3, E1–4, C1–3): 10 → D, 9 → C, 8 → B, 7 → A, ≤ 6 → QM (any class 0 → QM).
- Safety goal per hazard (top-level, "Avoid unintended ...") with ASIL, safe state and fault tolerant time interval.

**Requirements chain**: safety goals → functional safety requirements (FSC) → technical safety requirements (TSC) → HW / SW safety requirements. Each requirement: ID, ASIL, verifiable statement, allocation, traceability up and down.

**ASIL decomposition**: e.g. D → C(D)+A(D) or B(D)+B(D), only with sufficient independence (check dependent / common-cause failures).

**Software (part 6)**: architecture with freedom from interference (memory, timing, communication), coding guidelines (MISRA C), unit and integration tests with coverage (statement → branch → MC/DC as ASIL rises), requirements-based tests, fault injection, static analysis.

**Analyses**: FMEA (bottom-up), FTA (top-down), DFA; HW metrics SPFM/LFM/PMHF (part 5). Output: work products feeding the safety case and confirmation measures (reviews, audit, assessment).

Be precise: mark interpretations as such and refer the user to the standard's clause for normative text.
