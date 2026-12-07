# Python tools – fuller templates

## CLI with subcommands
```python
#!/usr/bin/env python3
"""Bench tool: flash and test a board.

Examples:
  bench.py flash build/app.hex --port /dev/ttyUSB0
  bench.py test --port COM5 --repeat 10
"""
from __future__ import annotations
import argparse, logging, subprocess, sys, time
from pathlib import Path

log = logging.getLogger("bench")

def run(cmd: list[str], timeout: float = 120) -> str:
    log.debug("run: %s", " ".join(cmd))
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
    if r.returncode != 0:
        raise RuntimeError(f"{cmd[0]} failed ({r.returncode}): {r.stderr.strip()[-500:]}")
    return r.stdout

def cmd_flash(a: argparse.Namespace) -> int:
    if not a.image.exists():
        log.error("image not found: %s", a.image); return 2
    if a.dry_run:
        log.info("would flash %s", a.image); return 0
    run(["openocd", "-f", "board.cfg", "-c", f"program {a.image.as_posix()} verify reset exit"])
    return 0

def cmd_test(a: argparse.Namespace) -> int:
    import serial  # pyserial
    failures = 0
    with serial.Serial(a.port, 115200, timeout=2) as s:
        for i in range(a.repeat):
            s.reset_input_buffer(); s.write(b"selftest\r\n")
            line = s.readline().decode(errors="replace").strip()
            ok = line == "OK"
            failures += not ok
            log.info("run %d/%d: %s", i + 1, a.repeat, line or "<timeout>")
    return 1 if failures else 0

def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("-v", "--verbose", action="store_true")
    sub = p.add_subparsers(dest="cmd", required=True)
    f = sub.add_parser("flash"); f.add_argument("image", type=Path); f.add_argument("--dry-run", action="store_true"); f.set_defaults(fn=cmd_flash)
    t = sub.add_parser("test"); t.add_argument("--port", required=True); t.add_argument("--repeat", type=int, default=1); t.set_defaults(fn=cmd_test)
    a = p.parse_args(argv)
    logging.basicConfig(level=logging.DEBUG if a.verbose else logging.INFO, format="%(asctime)s %(levelname)-7s %(message)s")
    try:
        return a.fn(a)
    except Exception as e:  # top-level: clear message, non-zero exit
        log.error("%s", e); return 1

if __name__ == "__main__":
    sys.exit(main())
```

## Rules of thumb
- Exit codes: 0 ok, 1 failure, 2 usage error.
- Every external call has a timeout. Every loop that waits has a deadline.
- Write results to a file too (`--out report.json`) so CI and other scripts can read them.
- Keep logic in functions that take data and return data → test them with pytest.
- Cross-platform paths: `Path`, `.as_posix()` for tools that need `/`.
- Virtual env: `python -m venv .venv`, `requirements.txt` with pinned versions.
