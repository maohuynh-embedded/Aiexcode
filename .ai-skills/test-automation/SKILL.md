---
name: test-automation
description: Automate tests and test runs: pytest, unit and integration tests, hardware-in-the-loop scripts, CI pipelines, flaky tests, test reports JUnit; tự động hóa kiểm thử, chạy test, kiểm thử tự động, CI
---
1. **One command** runs everything: `make test` / `npm test` / `pytest` / `run_tests.sh`, same locally and in CI. Exit code non-zero on any failure.
2. **Layers**: fast unit tests (logic, host-built for firmware) → integration (real modules, simulated I/O) → system / HIL (real device via serial, CAN, debugger) → a few end-to-end checks.
3. **pytest patterns**: fixtures for setup/teardown (open serial port, power-cycle the board), `@pytest.mark.parametrize` for many cases, markers (`-m "not hil"`) to choose suites, `--junitxml=report.xml` for CI, `pytest -x --lf` to rerun only failures.
4. **Device tests**: every step has a timeout; reset the device to a known state before each test; log all traffic with timestamps; save logs as artifacts on failure.
5. **Flaky tests**: never just retry; find the cause (timing, shared state, order). Quarantine with an issue link if needed.
6. **CI**: run on every push; cache dependencies; publish reports and coverage; nightly long/HIL runs.
7. **Data-driven**: test vectors in CSV/JSON next to the tests; requirement IDs in test names or markers for traceability.

Design the cases first (positive, negative, boundary; equivalence classes, decision tables, state transitions; MC/DC when required): see test-case-design.
