# AGENTS.md – template and examples

## Template
```markdown
# AGENTS.md – <Project name>

<One to three lines: what it is, main tech, who uses it.>

## Commands
- Install: `...`
- Build: `...`
- Test all: `...`   Test one file: `...`
- Lint/format: `...`
- Run / flash: `...`

## Layout
- `src/<x>/` – ...
- `test/ut/` – unit tests, mirror src paths
- `tools/` – scripts (python)

## Conventions
- ...
- Tests: every new function in `src/` gets a unit test in `test/ut/<same path>`.

## Do not
- Edit generated files in `<path>`.
- Commit secrets, build output, `.env`.
- Push, tag or release unless asked.
```

## Example: embedded C firmware (STM32 + FreeRTOS)
```markdown
# AGENTS.md – Door control ECU firmware

STM32F4 firmware for the door control unit: window motor, lock, CAN (500 kbit/s), UDS diagnostics. FreeRTOS, CMSIS + ST HAL. Safety: ASIL B parts in `app/safety/`.

## Commands
- Build: `cmake --preset debug && cmake --build build/debug`
- Unit tests (host, Unity/Ceedling): `ceedling test:all`   one: `ceedling test:test_window_ctrl`
- Static analysis: `cppcheck --addon=misra --project=build/debug/compile_commands.json`
- Flash: `openocd -f tools/openocd.cfg -c "program build/debug/door.elf verify reset exit"`

## Layout
- `app/` – application logic (no HAL calls), `app/safety/` – ASIL B monitors
- `bsp/` – board support, the only place that touches HAL/registers
- `comm/` – CAN, ISO-TP, UDS (DCM-like), DBC in `comm/dbc/door.dbc`
- `test/ut/` – Unity tests with fakes in `test/ut/fakes/`

## Conventions
- MISRA C:2012; deviations documented in `docs/misra_deviations.md`.
- No dynamic memory; static task creation; check every HAL return.
- ISR → queue/notification → task; no blocking calls in ISRs.
- Signals and IDs only from the DBC (generated `comm/gen/`), never hard-coded.

## Do not
- Edit `comm/gen/` (generated from the DBC by `tools/dbc2c.py`).
- Change linker script or clock tree without asking.
- Touch `app/safety/` without a matching safety requirement ID in the commit message.
```

## Example: Python test tools
```markdown
# AGENTS.md – Bench test tools

Python 3.11 scripts that flash ECUs and run HIL tests over CAN and serial.

## Commands
- Setup: `python -m venv .venv && .venv/bin/pip install -r requirements.txt`
- Tests: `pytest test/ut -q`   HIL: `pytest test/hil -m hil --port /dev/ttyUSB0`
- Lint: `ruff check . && ruff format --check .`

## Layout
- `bench/` – library (can.py, uds.py, flash.py), `cli/` – entry points, `test/` – ut and hil

## Conventions
- CLI tools use argparse + logging, exit code 0/1/2, `--dry-run` for anything that writes to a device.
- Every device call has a timeout.

## Do not
- Run HIL tests or flash without `--port` given by the user.
```

## Review checklist
- [ ] Every command was run once and works.
- [ ] Paths exist (`list_dir`).
- [ ] Under ~70 lines; no paragraphs longer than 3 lines.
- [ ] Nothing secret; nothing that only one developer's machine has (or it says so).
- [ ] Rules are specific ("tests in test/ut mirror src paths"), not vague ("write good tests").
