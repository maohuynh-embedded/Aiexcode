---
name: can-bus-and-uds
description: CAN and CAN FD bus, DBC signals, ISO-TP, UDS diagnostics ISO 14229, DTC, bootloader flashing; mạng CAN, chẩn đoán, diagnostic, xe hơi
---
**CAN**: 11-bit (standard) or 29-bit (extended) ID, lower ID = higher priority; classic DLC ≤ 8 bytes, CAN FD up to 64 bytes. DBC files define messages and signals: start bit, length, byte order (Intel little-endian / Motorola big-endian), factor/offset (`phys = raw * factor + offset`), min/max, unit. Check bus load (keep < ~60–70 %), cycle times, and error frames (bus-off recovery).

**ISO-TP (ISO 15765-2)**: Single Frame, First Frame, Consecutive Frames (SN 1–15 wraps to 0), Flow Control (BS, STmin). Timeouts N_As/N_Bs/N_Cr.

**UDS (ISO 14229-1)** request = SID + data; positive response = SID + 0x40; negative = `7F <SID> <NRC>`.
Main services: 0x10 DiagnosticSessionControl (01 default, 02 programming, 03 extended), 0x11 ECUReset, 0x14 ClearDiagnosticInformation, 0x19 ReadDTCInformation, 0x22 ReadDataByIdentifier, 0x27 SecurityAccess (seed/key), 0x28 CommunicationControl, 0x29 Authentication, 0x2E WriteDataByIdentifier, 0x31 RoutineControl, 0x34/0x36/0x37 RequestDownload / TransferData / RequestTransferExit, 0x3E TesterPresent, 0x85 ControlDTCSetting.
Common NRCs: 0x11 serviceNotSupported, 0x12 subFunctionNotSupported, 0x13 incorrectMessageLength, 0x22 conditionsNotCorrect, 0x24 requestSequenceError, 0x31 requestOutOfRange, 0x33 securityAccessDenied, 0x35 invalidKey, 0x36 exceededNumberOfAttempts, 0x37 requiredTimeDelayNotExpired, 0x78 responsePending, 0x7E/0x7F not supported in active session.
Timing: P2 / P2* server; keep the session alive with TesterPresent (S3 timeout).

Tools: SocketCAN (`candump`, `cansend`, `isotpsend`), python-can, cantools (DBC decode), udsoncan.
