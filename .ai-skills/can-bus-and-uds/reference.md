# CAN / UDS – worked examples

## UDS request/response bytes (on ISO-TP)
| Purpose | Request | Positive response |
|---|---|---|
| Extended session | `10 03` | `50 03 00 32 01 F4` (P2=50 ms, P2*=5000 ms) |
| Read VIN | `22 F1 90` | `62 F1 90 <17 ASCII bytes>` |
| Seed (level 1) | `27 01` | `67 01 <seed>` |
| Send key | `27 02 <key>` | `67 02` |
| Read DTCs by status mask | `19 02 FF` | `59 02 <availability mask> [<DTC 3 bytes> <status>]...` |
| Clear all DTCs | `14 FF FF FF` | `54` |
| Tester present (no response) | `3E 80` | — |
| Negative example | `22 F1 90` in wrong session | `7F 22 31` (requestOutOfRange) or `7F 22 7F` |

## ISO-TP frames (classic CAN, 8 bytes)
- Single frame: `0L data…` (L = length ≤ 7): `03 22 F1 90 00 00 00 00`.
- First frame: `1L LL data…` (12-bit length), then flow control from receiver `30 BS STmin`, then consecutive frames `21 …`, `22 …` … `2F`, `20`.

## python-can + udsoncan sketch
```python
import can, isotp, udsoncan
from udsoncan.connections import PythonIsoTpConnection
from udsoncan.client import Client
bus = can.Bus(interface="socketcan", channel="can0", bitrate=500000)
tp = isotp.CanStack(bus, address=isotp.Address(isotp.AddressingMode.Normal_11bits, txid=0x7E0, rxid=0x7E8))
with Client(PythonIsoTpConnection(tp), request_timeout=2) as c:
    c.change_session(3)
    print(c.read_data_by_identifier(0xF190))
```
(udsoncan needs a `config` with data identifiers codecs for real use.)

## DBC signal line
`SG_ EngineSpeed : 24|16@1+ (0.125,0) [0|8031.875] "rpm" ECU2` → start bit 24, 16 bits, `@1` Intel, `+` unsigned, factor 0.125, offset 0.

## Debug checklist
- No response: bitrate, termination (120 Ω at both ends), IDs (physical vs functional 0x7DF), ISO-TP padding.
- NRC 0x78 repeated: server busy – wait P2*.
- NRC 0x22 conditionsNotCorrect: vehicle state (speed, ignition), session.
- NRC 0x35/0x36: wrong key algorithm / too many attempts – wait for the delay timer.
