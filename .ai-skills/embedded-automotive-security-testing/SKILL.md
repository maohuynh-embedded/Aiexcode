---
name: embedded-automotive-security-testing
description: Security testing of ECUs, embedded devices and vehicle networks on a test bench: CAN fuzzing, UDS security access, debug ports, firmware, secure boot; kiểm thử bảo mật ECU, xe, thiết bị nhúng
---
Work on **your own bench hardware** with authorization, never on a vehicle on public roads.

Checklist:
- **Interfaces**: list every entry point – CAN/CAN FD, automotive Ethernet (DoIP), LIN, OBD-II, USB, Wi-Fi/BT, cellular, UART, JTAG/SWD.
- **Debug ports**: are JTAG/SWD and UART consoles locked in production (readout protection level, fuses, disabled bootloader commands)?
- **UDS** (ISO 14229): which services work in the default session? Is 0x27 SecurityAccess seed random and the key not derivable? Delay and lockout after wrong keys (NRC 0x36/0x37)? Are 0x2E/0x31/0x34 refused without security access? 0x29 Authentication with certificates if supported.
- **CAN robustness**: fuzz IDs, DLCs and payloads on a test bench (python-can, `cangen`), watch for resets, error frames, stuck states; check SecOC/MAC on safety-relevant messages and counters/freshness against replay.
- **Firmware**: signed and verified at boot (secure boot chain)? Update packages signed and anti-rollback? Secrets (keys, passwords) not in plain firmware (`strings`, `binwalk -E` entropy).
- **Network services** on Linux ECUs: open ports, default accounts, outdated packages.

Report each finding mapped to ISO/SAE 21434 assets and cybersecurity goals, with risk and fix.
