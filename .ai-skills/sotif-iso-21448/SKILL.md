---
name: sotif-iso-21448
description: ISO 21448 SOTIF (safety of the intended functionality) for ADAS and automated driving: functional insufficiencies, triggering conditions, ODD, known/unknown unsafe scenarios, validation targets; an toàn chức năng dự định, ADAS, cảm biến, kịch bản nguy hiểm
---
Edition: ISO 21448:2022. Complements ISO 26262: 26262 covers hazards from *faults* (E/E malfunctions); SOTIF covers hazards from the *intended function* when it is insufficient, with no fault present (sensor limits, perception errors, ML misclassification, reasonably foreseeable misuse).

**Core terms**
- *Functional insufficiency*: insufficiency of the specification, or performance insufficiency (sensor range, resolution, algorithm, ML model).
- *Triggering condition*: a specific condition of a scenario that activates an insufficiency (low sun glare, wet road reflection, unusual object, faded lane marks).
- *ODD* (operational design domain): road types, speed, weather, lighting, traffic participants the function is designed for.

**Scenario areas**: 1 known safe, 2 known unsafe, 3 unknown unsafe, 4 unknown safe. Goal: make area 2 acceptably small by design changes or function restriction, and area 3 acceptably small by analysis, testing and field monitoring.

**Workflow**
1. Specify the function and ODD; identify hazards (reuse HARA style: severity, controllability).
2. Analyse insufficiencies and triggering conditions (sensor-by-sensor, algorithm-by-algorithm; scenario catalogues; system-theoretic analyses such as STPA are commonly used).
3. Define acceptance criteria and validation targets (e.g. hours or km without a hazardous behavior, derived from a residual-risk argument; state the statistical method).
4. Modify the function: improve sensors or algorithms, restrict the ODD, add driver warnings or handover.
5. Verify known scenarios (simulation, HIL, track tests with the triggering conditions) and validate unknown ones (open-road driving, randomized simulation, corner-case search).
6. Release argument and operation phase: field monitoring, update process.

**Test design for SOTIF**: parametrize scenarios (speed, distance, weather, object type) and use boundary values and combinatorial coverage on the parameters (see test-case-design); log every triggering condition found and link it to a measure.

For ML components also see ISO/PAS 8800:2024 (AI in road vehicles). Summaries only: check the standard's clauses for normative text.
