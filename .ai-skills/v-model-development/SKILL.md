---
name: v-model-development
description: V-model software development: requirements, architecture, detailed design and unit construction on the left, unit, integration, system and acceptance tests on the right, traceability between each level, reviews and baselines, ASPICE SWE.1-SWE.6 and ISO 26262 part 6 mapping; mô hình chữ V, V model, truy vết yêu cầu, kiểm thử theo cấp
---
**Levels and their tests** (each left level is verified by the right level opposite it):
| Left (specify) | Work product | Right (verify) | Evidence |
|---|---|---|---|
| Stakeholder / system requirements | SRS with IDs (SYS-REQ-12) | Acceptance / system test | System test spec + report |
| Software requirements (SWE.1) | SW-REQ-34, testable, with verification criteria | SW qualification test (SWE.6) | Test cases traced to SW-REQ |
| Software architecture (SWE.2) | Components, interfaces, dynamic behaviour | Integration test (SWE.5) | Interface/sequence tests |
| Detailed design + code (SWE.3) | Unit design, code, static analysis (MISRA) | Unit test (SWE.4) | Unit tests, coverage (statement/branch/MC/DC) |

1. **Write requirements first**, each atomic, testable, with an ID, rationale and verification method (test, analysis, review).
2. **Design test cases at the same time as the left-side item** (test spec written while the requirement/design is reviewed), not after coding.
3. **Traceability** both ways: requirement → design element → code unit → test case → result. Use IDs in code comments and test names (`test_SWREQ_34_overcurrent_shutdown`). No orphan code or tests; every requirement has at least one test.
4. **Reviews and baselines**: each work product is reviewed (checklist, findings recorded) and baselined (git tag / release) before the next level relies on it.
5. **Change**: a change request names the affected requirements; impact analysis follows the trace links down and up; re-run the affected tests (regression).
6. **Agile inside the V**: sprints can deliver increments of each level; the definition of done of a story includes updated requirement, design, tests and trace links.

Done when every requirement at each level is traced to passing tests at the matching level, and the reports are stored with the baseline.
