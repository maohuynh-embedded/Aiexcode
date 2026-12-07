# ISO 26262 – work product templates

## HARA row
| ID | Function | Malfunction | Operational situation | Hazard | S | E | C | ASIL | Safety goal | Safe state | FTTI |
|---|---|---|---|---|---|---|---|---|---|---|---|
| H-01 | Brake assist | Unintended full braking | Highway, 100–130 km/h, dense traffic | Rear-end collision | S3 | E4 | C3 | D | SG-01 Avoid unintended braking > 0.3 g | Brake request = 0 | 200 ms |

Rationale columns per rating are expected: why S3 (speed, injuries), why E4 (share of driving time), why C3 (driver cannot avoid).

Remember: Exposure rates the **situation**, not how often the fault happens.

## ASIL table (S + E + C)
| S+E+C | 10 | 9 | 8 | 7 | ≤6 |
|---|---|---|---|---|---|
| ASIL | D | C | B | A | QM |
(valid only when S ≥ 1, E ≥ 1, C ≥ 1)

## Requirement template
```
ID: FSR-012   ASIL: C   Allocated to: Brake ECU SW
The brake ECU shall set the brake request to 0 within 50 ms when the plausibility check between the two pedal sensors fails for more than 20 ms.
Derived from: SG-01   Verified by: TC-FSR-012 (HIL fault injection)
```

## Software methods by ASIL (Part 6, simplified, ++ = highly recommended)
| Method | A | B | C | D |
|---|---|---|---|---|
| Coding guidelines (MISRA) | ++ | ++ | ++ | ++ |
| Static analysis | ++ | ++ | ++ | ++ |
| Requirements-based tests | ++ | ++ | ++ | ++ |
| Statement coverage | ++ | ++ | + | + |
| Branch coverage | + | ++ | ++ | ++ |
| MC/DC | + | + | + | ++ |
| Fault injection tests | + | + | + | ++ |
(Check the current edition's tables before using this in a safety plan.)

## Freedom from interference – what to show
- Memory: MPU partitions, no shared writable data between ASIL and QM without protection.
- Timing: watchdog / deadline monitoring, task budgets.
- Communication: E2E protection (CRC, counter, timeout) on safety signals.
