# Test case design: reference

## Worked example

Requirement REQ-12: `int16_t scale_temp(int16_t raw)` returns `raw / 10` in °C for `raw` in −400…1250 (−40.0…125.0 °C).
Outside that range it returns `TEMP_INVALID` (−32768) and sets `g_temp_err = 1`.

Equivalence classes:
- V1 valid range −400…1250.
- I1 below range (< −400). I2 above range (> 1250).

Boundaries: −401, −400, −399, 1249, 1250, 1251. Plus 0 and the type limits −32768, 32767.

| ID | Req | Technique | Type | Input | Expected |
|----|-----|-----------|------|-------|----------|
| TC_TEMP_001 | REQ-12 | EP V1 | positive | 250 | 25, err 0 |
| TC_TEMP_002 | REQ-12 | BVA | boundary | −400 | −40, err 0 |
| TC_TEMP_003 | REQ-12 | BVA | boundary | −401 | TEMP_INVALID, err 1 |
| TC_TEMP_004 | REQ-12 | BVA | boundary | 1250 | 125, err 0 |
| TC_TEMP_005 | REQ-12 | BVA | boundary | 1251 | TEMP_INVALID, err 1 |
| TC_TEMP_006 | REQ-12 | EP I1 | negative | −32768 | TEMP_INVALID, err 1 |
| TC_TEMP_007 | REQ-12 | EP I2 | negative | 32767 | TEMP_INVALID, err 1 |
| TC_TEMP_008 | REQ-12 | error guessing | negative | −5 | 0 (truncation toward zero, as specified) |
| TC_TEMP_009 | REQ-12 | state | negative | valid call after an invalid one | err reset to 0? (ask: spec is silent) |

TC_TEMP_009 shows a gap in the requirement: report it instead of inventing the answer.

## Decision table example

Door unlock: conditions C1 speed < 5 km/h, C2 key valid, C3 crash detected.

| Rule | R1 | R2 | R3 | R4 |
|------|----|----|----|----|
| C1 speed < 5 | Y | N | - | Y |
| C2 key valid | Y | - | - | N |
| C3 crash | N | N | Y | N |
| Unlock | yes | no | yes (crash unlock) | no |

One test per rule column; "-" means the value does not matter (pick one, note it).

## MC/DC pairs

Decision `if ((a && b) || c)`. Each condition needs a pair of tests that differ only in that condition and flip the outcome.

| Test | a | b | c | Out |
|------|---|---|---|-----|
| T1 | 1 | 1 | 0 | 1 |
| T2 | 0 | 1 | 0 | 0 |
| T3 | 1 | 0 | 0 | 0 |
| T4 | 1 | 0 | 1 | 1 |

a: T1/T2, b: T1/T3, c: T3/T4. Four tests (n+1) for three conditions.
With coupled conditions (same variable twice) use masking MC/DC and say so.

## State transition example

States IDLE, RUN, FAULT. Events start, stop, error, reset.
- Valid transitions (0-switch coverage): IDLE-start→RUN, RUN-stop→IDLE, RUN-error→FAULT, FAULT-reset→IDLE.
- Invalid events, one per state at least: IDLE-stop (ignored), FAULT-start (ignored, stays FAULT).
- 1-switch (pairs of transitions) only for higher integrity levels.

## Negative test ideas by area

- Pointers and buffers: NULL, length 0, length = capacity, length > capacity, overlapping buffers, unaligned address.
- Numbers: 0, −1, type min/max, overflow on add/multiply, division by zero, NaN/Inf for floats.
- Strings and parsing: empty, only whitespace, very long, missing delimiter, wrong encoding, injection characters.
- Time and concurrency: timeout, callback twice, reentrant call, ISR during update, wrap of a tick counter.
- Resources: file missing, permission denied, disk full, allocation failure, peripheral not ready, CAN bus-off.
- Communication: wrong CRC, wrong length, wrong sequence counter, stale message, unknown ID, NRC responses for UDS.

## Test levels (V-model)

| Level | Basis | Typical techniques | Coverage |
|-------|-------|--------------------|----------|
| Unit | detailed design, unit requirements | EP, BVA, error guessing, fault injection | statement / branch / MC/DC |
| Integration | architecture, interfaces | interface tests, call order, resource usage, fault injection | function / call coverage |
| System / qualification | system and SW requirements | requirements-based, state transition, scenario, back-to-back | requirements coverage |

## Sources to cite

- ISO/IEC/IEEE 29119-4:2021 Test techniques (specification-, structure- and experience-based).
- ISTQB Certified Tester Foundation Level syllabus v4.0.
- ISO 26262-6:2018 clauses 9 (unit verification) and 10 (integration and verification), Tables 7–12.
- RTCA DO-178C section 6.4.4 and Annex A table A-7 (structural coverage).
- These are summaries: check the standard edition the project is assessed against.
