---
name: iec-61508-functional-safety
description: IEC 61508 functional safety of E/E/PE systems (SIL 1–4, PFD/PFH, safety lifecycle, part 3 software techniques) and the sector standards derived from it (IEC 61511, IEC 62061, EN 50716/50128 rail, IEC 62304 medical, DO-178C avionics); an toàn chức năng công nghiệp, SIL
---
Edition: IEC 61508:2010 (edition 2), parts 1–7. Basic safety standard; sector standards adapt it (ISO 26262 for road vehicles).

**Safety integrity levels** (target failure measures, part 1 Tables 2–3)

| SIL | Low demand: PFDavg | High demand / continuous: PFH (per hour) |
|-----|--------------------|-------------------------------------------|
| 4 | ≥10⁻⁵ to <10⁻⁴ | ≥10⁻⁹ to <10⁻⁸ |
| 3 | ≥10⁻⁴ to <10⁻³ | ≥10⁻⁸ to <10⁻⁷ |
| 2 | ≥10⁻³ to <10⁻² | ≥10⁻⁷ to <10⁻⁶ |
| 1 | ≥10⁻² to <10⁻¹ | ≥10⁻⁶ to <10⁻⁵ |

**Lifecycle**: hazard and risk analysis → overall safety requirements → allocation to safety functions with a SIL → realization (part 2 hardware, part 3 software) → validation → operation, modification, decommissioning. Functional safety management and functional safety assessment run across it.

**Hardware (part 2)**: random failures (PFD/PFH), architectural constraints by safe failure fraction (SFF) and hardware fault tolerance (HFT), Type A/B elements, Route 1H / 2H; systematic capability SC 1–4.

**Software (part 3)**: V-model; techniques chosen from Annex A tables (summary) and Annex B (detail), rated R/HR/NR per SIL. Examples: coding standard and limited language subset, defensive programming, static analysis, boundary value analysis, equivalence classes, structural coverage (statement → branch → MC/DC as SIL rises), fault insertion, formal methods at SIL 3–4. Off-line support tools classified T1/T2/T3 (clause 7.4.4) with evidence for T2/T3.

**Sector map**

| Sector | Standard | Integrity levels |
|--------|----------|------------------|
| Process industry | IEC 61511 | SIL 1–4 |
| Machinery | IEC 62061 (ISO 13849 uses PL a–e) | SIL 1–3 |
| Rail | EN 50716:2023 (replaces EN 50128 for software), EN 50126/50129 | SIL 0–4 |
| Road vehicles | ISO 26262 | ASIL A–D |
| Medical device software | IEC 62304 (with ISO 14971 risk management) | Class A/B/C |
| Airborne software | RTCA DO-178C / EUROCAE ED-12C | DAL A–E (MC/DC at A, decision at B, statement at C) |

When asked "which SIL/ASIL/DAL": do not decide alone; show the risk parameters, the table used, and mark it as a proposal for the safety engineer. Summaries only: check the edition the project is assessed against.
