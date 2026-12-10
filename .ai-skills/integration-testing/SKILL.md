---
name: integration-testing
description: Integration and system tests (IT): test several modules together, real interfaces, test environments, HIL/SIL for embedded, API and database tests, test data, CI stages; kiểm thử tích hợp, integration test, test IT, HIL SIL
---
Unit tests (UT) check one module with its dependencies faked. Integration tests (IT) check that real modules work TOGETHER through real interfaces: drivers + protocol stack, service + database, app + API.

1. **Pick the seams** from the architecture: interfaces between components (CAN/UART/SPI, REST, DB, IPC, files). One IT suite per seam; list scenarios from requirements (normal, boundary, error, timeout, recovery).
2. **Environment**: as close to real as affordable — containers (`docker compose`) for DB/brokers, a simulator or SIL build for ECUs, HIL rig for hardware timing. Fake only what is outside the system boundary.
3. **Test data**: created by the test (fixtures/seed scripts), cleaned up after; never depend on the order of tests or on shared state.
4. **Assertions on behaviour**: messages on the bus, responses, DB rows, logs, timing windows — not on internal variables.
5. **Stability**: explicit waits with timeouts (poll until condition), not `sleep`; retries only for known-flaky infrastructure; record logs/traces on failure.
6. **Layout and CI**: `test/it/`, separate command (`pytest -m it`, `ctest -L it`, `npm run test:it`), run after UT in CI; tag slow/hardware tests so they can run nightly.
7. **Traceability**: each IT case references the requirement/interface ID it verifies (ASPICE SWE.5/SYS.4); export results as JUnit XML for reports.

Embedded: SIL first (same code on host with simulated HAL), then HIL for timing, electrical and diagnostics (UDS) — see can-bus-and-uds, test-automation, test-reporting.

Design the cases first (positive, negative, boundary; equivalence classes, decision tables, state transitions; MC/DC when required): see test-case-design.
