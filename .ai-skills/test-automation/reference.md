# Test automation – details

## Folder layout
```
test/
  ut/        unit tests (host, fast, no hardware)
  it/        integration (several modules, simulated I/O)
  hil/       hardware-in-the-loop (real board via serial/CAN/debugger)
  data/      test vectors (CSV/JSON)
  conftest.py / helpers/
scripts/run_tests.(sh|bat|py)   one entry point
```

## pytest for HIL
```python
# test/hil/conftest.py
import pytest, serial, subprocess
def pytest_addoption(parser):
    parser.addoption("--port", default="/dev/ttyUSB0")
@pytest.fixture(scope="session")
def board(request):
    s = serial.Serial(request.config.getoption("--port"), 115200, timeout=2)
    yield s
    s.close()
@pytest.fixture(autouse=True)
def reset_board(board):
    board.write(b"reset\r\n"); board.readline()   # known state before each test
```
```python
# test/hil/test_selftest.py
import pytest
@pytest.mark.hil
@pytest.mark.parametrize("cmd,expected", [("ver", "1."), ("selftest", "OK")])
def test_command(board, cmd, expected):
    board.write(f"{cmd}\r\n".encode())
    assert board.readline().decode().strip().startswith(expected)
```
Run: `pytest test/hil -m hil --port COM5 --junitxml=reports/hil.xml`.

## Making failures easy to debug
- Log every TX/RX with timestamps to a file per test (`tmp_path` or `reports/<test>.log`).
- On failure, save the log, screenshots, dumps as CI artifacts.
- Print the requirement ID in the test name or a marker: `@pytest.mark.req("SWR-112")`.

## CI example (GitHub Actions)
```yaml
- run: pip install -r requirements.txt
- run: pytest test/ut -q --junitxml=reports/ut.xml --cov=src --cov-report=xml
- uses: actions/upload-artifact@v4
  if: always()
  with: { name: reports, path: reports/ }
```
HIL jobs run on a self-hosted runner connected to the bench, nightly or on demand.

## Flaky tests
1. Rerun 20× locally (`pytest --count 20` with pytest-repeat) to measure.
2. Typical causes: missing wait for the device, shared state, test order, timing assumptions.
3. Fix the cause; quarantine only with an issue link and an owner.
