---
name: binary-and-firmware-analysis
description: Analyze binaries and firmware images: ELF, map files, hex files, strings, binwalk, readelf, objdump, Ghidra, size and memory usage; phân tích firmware, file nhị phân, dịch ngược
---
Analyze firmware you own or are authorized to analyze.
- **Identify**: `file fw.bin`, `binwalk fw.bin` (embedded file systems, compression), `binwalk -E` (entropy: high = compressed/encrypted).
- **Formats**: Intel HEX / S-record → binary with `objcopy -I ihex -O binary fw.hex fw.bin` or `srec_cat`; note load addresses.
- **ELF**: `readelf -h -S -s app.elf`, `arm-none-eabi-size -A app.elf`, `nm --size-sort -S` (biggest symbols), `objdump -d --start-address=` for a function, `addr2line` for crash addresses.
- **Map file**: RAM/flash per section and per object file; find the largest contributors; check stack and heap reservations.
- **Strings and secrets**: `strings -n 6 fw.bin | grep -iE "key|pass|http|ssid|token"`.
- **Reverse engineering**: Ghidra/radare2 with the correct CPU and base address; find the vector table (Cortex-M: initial SP then reset handler at offset 0/4).
- **Compare versions**: `cmp -l`, `bsdiff`, or diff the disassembly of changed functions.

Report addresses, symbols and sizes in tables; separate what is proven from guesses.
