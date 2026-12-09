---
name: lang-python
description: Python coding, debugging and testing: venv, type hints, exceptions, pdb, logging, pytest, mocks; lập trình Python, debug Python, lỗi traceback
languages: [python]
globs: ["**/*.py", "**/pyproject.toml"]
---
**Write**: Python 3.10+; type hints; `pathlib`, f-strings, `dataclasses`; small pure functions; `if __name__ == "__main__":` + `argparse` for scripts; `logging` not `print` in tools; virtual env (`python -m venv .venv`) and `pyproject.toml`/`requirements.txt`.
**Quality**: `ruff check .`, `ruff format .`, `mypy src`.

**Debug**:
1. Read the traceback from the bottom: last line = exception, the frame above in your code = where.
2. `breakpoint()` (pdb): `n` next, `s` step, `c` continue, `p x`, `pp obj`, `w` stack, `u`/`d` frames; post-mortem: `python -m pdb script.py`.
3. Common causes: `None` returned by mistake, mutable default argument (`def f(x=[])`), wrong indentation of a block, shadowed module name (`json.py` in the project), bytes vs str (`.decode()`), integer division, import cycle, wrong venv (`which python`).
4. Slow: `python -m cProfile -s cumtime script.py | head -30`.

**Tests**: pytest; `tests/test_<module>.py`, fixtures, `@pytest.mark.parametrize`, `tmp_path`, `monkeypatch`, `unittest.mock.patch("pkg.mod.func")` (patch where it is USED); coverage `pytest --cov=src --cov-report=term-missing`.
