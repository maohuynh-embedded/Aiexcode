---
name: cortex-m-hardfault-debugging
description: Debug ARM Cortex-M HardFault, BusFault, UsageFault, crashes and resets with GDB, OpenOCD, J-Link; lỗi HardFault, treo, reset, debug vi điều khiển
languages: [c, cpp]
---
1. **Catch it**: HardFault handler that saves the stacked frame. Check bit 2 of LR (EXC_RETURN) to pick MSP or PSP; the frame holds R0–R3, R12, LR, **PC**, xPSR.
2. **Read the fault registers** (SCB): CFSR (0xE000ED28) = MMFSR | BFSR | UFSR, HFSR (0xE000ED2C), MMFAR (0xE000ED34), BFAR (0xE000ED38).
   - UFSR: UNDEFINSTR, INVSTATE (Thumb bit / bad function pointer), UNALIGNED, DIVBYZERO (if enabled).
   - BFSR: PRECISERR + BFAR valid → bad address access; IMPRECISERR → write buffer, disable it temporarily to make it precise.
   - MMFSR: DACCVIOL/IACCVIOL with MMFAR → MPU or null pointer.
   - HFSR.FORCED → escalated configurable fault, read CFSR.
3. **Map PC/LR to source**: `arm-none-eabi-addr2line -e app.elf -f -C 0x0800xxxx`, or `info symbol` / `list *0x...` in GDB.
4. **Usual causes**: null/dangling pointer, stack overflow (check stack pointer vs. limits, RTOS high-water marks), array overrun, wrong function pointer, unaligned access to packed structs, peripheral clock not enabled before register access, calling RTOS APIs from high-priority ISRs.
5. **Tools**: OpenOCD + GDB (`target extended-remote :3333`, `monitor reset halt`, `bt`, `x/16wx $sp`), J-Link GDB server / RTT for logs, SWO/ITM trace.

Fix the root cause, then add an assert or test so it cannot return silently.
