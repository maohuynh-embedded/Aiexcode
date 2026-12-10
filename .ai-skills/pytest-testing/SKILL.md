---
name: pytest-testing
description: Writing Python unit tests with pytest: test layout, fixtures and conftest.py, parametrize, monkeypatch, unittest.mock patch/MagicMock, tmp_path, raises, markers, pytest-cov coverage, JUnit XML, debugging failures; viết test python, pytest
languages: [python]
globs: ["**/test_*.py", "**/*_test.py", "**/conftest.py", "**/pyproject.toml"]
---
1. **Layout**: `tests/test_<module>.py`, functions `def test_<behavior>():`; shared fixtures in `tests/conftest.py`. Config in `pyproject.toml` `[tool.pytest.ini_options]` (testpaths, markers, `addopts = "-ra"`).
2. **Plain asserts**: `assert result == expected`; pytest shows both values. Exceptions: `with pytest.raises(ValueError, match="bad id"):`. Floats: `pytest.approx(0.1, rel=1e-6)`.
3. **Fixtures** for setup: `@pytest.fixture` returning the object; `yield` for teardown; scope `function` by default (`module`/`session` only for slow immutable resources). Built-ins: `tmp_path` (files), `monkeypatch` (env, attributes), `capsys` (stdout), `caplog` (logs).
4. **Parametrize** tables: `@pytest.mark.parametrize("raw,celsius", [(0, -40), (2048, 25), (4095, 125)])`; add `ids=` for readable names.
5. **Mocks**: patch where the name is USED: `mocker.patch("app.sensor.serial.Serial")` (pytest-mock) or `unittest.mock.patch("app.sensor.read_adc", return_value=100)`; check calls with `m.assert_called_once_with(...)`. Mock I/O only (network, serial, time, files); not the code under test. Use `autospec=True` so wrong signatures fail.
6. **Markers**: `@pytest.mark.slow`, `@pytest.mark.hil`; run `pytest -m "not hil"`. Register markers in config.
7. **Run and debug**: `pytest -x --lf` (stop at first failure, rerun failed), `-k name`, `-vv`, `--pdb`; coverage `pytest --cov=app --cov-branch --cov-report=term-missing --cov-report=xml`; CI `--junitxml=report.xml`.

Done when `pytest` is green and `--cov` shows the new code covered.

Design the cases first (positive, negative, boundary; equivalence classes, decision tables, state transitions; MC/DC when required): see test-case-design.
