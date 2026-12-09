---
name: python-tooling
description: Write Python tools and scripts for automation, testing and data processing: CLI with argparse, logging, subprocess, serial, files, reusable utilities; viết tool python, script tự động, công cụ
languages: [python]
---
Template for a reliable tool:
```python
#!/usr/bin/env python3
"""One line: what it does. Example: tool.py --port COM3 run."""
import argparse, logging, sys
from pathlib import Path

log = logging.getLogger(__name__)

def main(argv=None) -> int:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("input", type=Path)
    p.add_argument("-v", "--verbose", action="store_true")
    a = p.parse_args(argv)
    logging.basicConfig(level=logging.DEBUG if a.verbose else logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    ...
    return 0  # non-zero on failure

if __name__ == "__main__":
    sys.exit(main())
```
Rules: pure functions for the logic (unit-testable with pytest); `pathlib` for paths (works on Windows/macOS/Linux); `subprocess.run([...], check=True, capture_output=True, text=True, timeout=...)` with argument lists (no `shell=True` with user input); explicit encodings (`utf-8`); clear exit codes; `--dry-run` for anything that changes files or devices; config in a file or CLI flags, not edited constants. Serial: `pyserial` with timeouts; CAN: `python-can`. Pin dependencies in `requirements.txt`; add a README usage line.
