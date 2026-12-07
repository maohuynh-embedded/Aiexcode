---
name: data-decoding
description: Decode and convert data: base64, hex, URL, JWT, gzip, protobuf, endianness, binary structs, checksums CRC, timestamps, CAN frames; giải mã, decode, chuyển đổi dữ liệu, mã hóa, frame, payload, bytes
---
Identify first, then decode step by step and show each step:
- **Text encodings**: base64 (`A-Za-z0-9+/=`; URL-safe uses `-_`), hex (`0-9a-f`, even length), URL `%xx`, HTML entities, unicode escapes `\uXXXX`, quoted-printable.
- **Tokens**: JWT = three base64url parts `header.payload.signature`; decode header and payload, never trust them without verifying the signature.
- **Compressed / files**: check magic bytes (`file x`, `xxd x | head`): `1f 8b` gzip, `50 4b 03 04` zip, `7f 45 4c 46` ELF, `25 50 44 46` PDF, `:` lines Intel HEX, `S0..S9` Motorola S-record.
- **Binary structs**: Python `struct.unpack("<HhI", data)` (`<` little-endian, `>` big-endian); write down offset, size, type, scale/offset, unit for each field.
- **Checksums**: CRC-8/16/32 (parameters: poly, init, reflect, xorout – try `crcmod` / `crccheck`), simple sum/XOR, check which bytes are covered.
- **Time**: Unix seconds vs. ms vs. µs (10/13/16 digits), GPS time, BCD dates.
- **CAN**: decode with the DBC (`cantools decode`), mind Intel vs. Motorola bit order.
- **Protobuf** without schema: `protoc --decode_raw < msg.bin`.

Quick tools: `base64 -d`, `xxd -r -p`, `python3 -c`, CyberChef (offline copy) for exploration. Encoding is not encryption: say clearly when data is only encoded.
