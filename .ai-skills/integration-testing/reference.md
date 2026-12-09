### pytest IT example with a real service in Docker
```python
import pytest, requests, time
pytestmark = pytest.mark.it
@pytest.fixture(scope="session")
def api():
    base = "http://localhost:8080"
    for _ in range(30):
        try:
            if requests.get(f"{base}/health", timeout=1).ok: return base
        except requests.ConnectionError: pass
        time.sleep(1)
    pytest.fail("service did not start")
def test_create_and_read_order(api):
    r = requests.post(f"{api}/orders", json={"item": "A", "qty": 2}); assert r.status_code == 201
    assert requests.get(f"{api}/orders/{r.json()['id']}").json()["qty"] == 2
```
`pytest -m it --junitxml=reports/it.xml`

### CAN integration test (python-can, virtual bus for SIL)
```python
import can
bus = can.Bus(interface="virtual", channel="vcan0")  # real HW: interface="pcan"/"vector"/"socketcan"
bus.send(can.Message(arbitration_id=0x7E0, data=[0x02, 0x10, 0x03], is_extended_id=False))
resp = bus.recv(timeout=1.0)
assert resp and resp.data[1] == 0x50  # positive response to DiagnosticSessionControl
```

### Wait helper
```python
def wait_until(cond, timeout=5, step=0.05):
    end = time.time() + timeout
    while time.time() < end:
        if cond(): return True
        time.sleep(step)
    raise TimeoutError
```
