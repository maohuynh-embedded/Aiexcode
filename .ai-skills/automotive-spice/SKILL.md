---
name: automotive-spice
description: Automotive SPICE (ASPICE) process assessment: SYS, SWE, HWE, SUP, MAN processes, work products, traceability, capability levels; quy trình ASPICE, đánh giá quy trình
---
**Editions**: Automotive SPICE PAM 4.0 (VDA QMC, 2023) is current; 3.1 is still used in older assessments. Name the version you assess against.

**Process groups**
- 4.0: SYS.1 requirements elicitation, SYS.2 system requirements analysis, SYS.3 system architectural design, SYS.4 system integration and integration verification, SYS.5 system verification; SWE.1 software requirements analysis, SWE.2 software architectural design, SWE.3 software detailed design and unit construction, SWE.4 software unit verification, SWE.5 software component verification and integration verification, SWE.6 software verification; VAL.1 validation; HWE.1–4 hardware engineering; MLE.1–4 machine learning engineering with SUP.11 ML data management.
- 3.1 names that changed: SWE.5 software integration and integration test, SWE.6 software qualification test, SYS.4 system integration and integration test, SYS.5 system qualification test.
- Supporting and management: SUP.1 quality assurance, SUP.8 configuration management, SUP.9 problem resolution, SUP.10 change request management, MAN.3 project management, ACQ.4 supplier monitoring.

**Capability levels** 0 incomplete → 1 performed → 2 managed → 3 established → 4 predictive → 5 innovating. Each process attribute is rated **N/P/L/F** (0–15 %, >15–50 %, >50–85 %, >85–100 %). Level 2 needs PA 2.1 (performance management) and PA 2.2 (work product management).

Typical evidence per SWE process: requirements spec with attributes and verification criteria; architecture (static + dynamic views, interfaces, resource budgets); unit test spec and results; integration test spec; **bidirectional traceability** and **consistency** (requirement ↔ design ↔ code ↔ test), review records, baselines, change and problem records.

Test evidence for SWE.4–SWE.6: test specification with derived test cases (positive, negative, boundary; see test-case-design), results, coverage, and traceability from each requirement to its tests.

Gap analysis: for each base practice list evidence found, gap, risk, action, owner, date. Be concrete: name the missing work product, not "improve documentation".
