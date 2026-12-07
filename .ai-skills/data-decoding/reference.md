# Decoding – recipes

## Identify the encoding
| Looks like | Probably |
|---|---|
| `SGVsbG8=` (A–Z a–z 0–9 + / =, length multiple of 4) | base64 |
| `SGVsbG8` with `-` `_` | base64url (JWT) |
| `48656c6c6f` | hex |
| `%48%65` | URL encoding |
| `eyJ...` three parts with dots | JWT |
| `\x1f\x8b` at start | gzip |
| lines starting `:10000000` | Intel HEX |
| lines starting `S1`/`S3` | Motorola S-record |

## Python one-liners
```python
import base64, binascii, gzip, json, struct, zlib
base64.b64decode(s + "=" * (-len(s) % 4))          # tolerant padding
base64.urlsafe_b64decode(seg + "=" * (-len(seg) % 4))
bytes.fromhex("48656c6c6f")
gzip.decompress(data); zlib.decompress(data)       # zlib starts 78 9c / 78 da
json.loads(base64.urlsafe_b64decode(jwt.split(".")[1] + "=="))
struct.unpack("<HhIf", data[:12])                  # u16, i16, u32, float32 little-endian
int.from_bytes(b, "big", signed=True)
```

## Binary record decoding procedure
1. Hexdump: `xxd -g1 file | head`.
2. Find constants (sync bytes, lengths, counters that increase by 1).
3. Guess field boundaries, test with `struct`, check values make sense (ranges, units).
4. Write the layout table: offset | size | type | endian | scale | unit | meaning.
5. Verify the checksum to confirm boundaries.

## CRC finder
Try common CRCs over different byte ranges until one matches:
```python
import crcmod.predefined as p
for name in ["crc-8", "crc-8-maxim", "crc-16", "modbus", "crc-ccitt-false", "x-25", "crc-32", "crc-32c"]:
    f = p.mkCrcFun(name); print(name, hex(f(payload)))
```

## CAN signal extraction (Intel / little-endian)
```python
raw = int.from_bytes(data, "little")
value = (raw >> start_bit) & ((1 << length) - 1)
if signed and value & (1 << (length - 1)): value -= 1 << length
phys = value * factor + offset
```
Motorola (big-endian) signals use the DBC start bit as the MSB position: prefer `cantools` to avoid mistakes.

## Timestamps
10 digits = seconds, 13 = milliseconds, 16 = microseconds since 1970-01-01 UTC. `datetime.fromtimestamp(ts, tz=timezone.utc)`.
