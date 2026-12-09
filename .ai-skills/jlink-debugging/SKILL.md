---
name: jlink-debugging
description: SEGGER J-Link debugging and flashing for ARM Cortex-M/R/A and RISC-V: JLinkExe commands, J-Link GDB Server, VS Code Cortex-Debug, RTT logging, SWO, breakpoints, reading registers and memory, recovering a locked chip, Ozone, SystemView; debug bằng J-Link, nạp firmware
languages: [c, cpp]
---
**Connect**: target power on, SWD (SWDIO, SWCLK, GND, VTref) wired; `JLinkExe -device STM32F429ZI -if SWD -speed 4000 -autoconnect 1`. If it fails: lower speed (`-speed 1000`), check VTref voltage, try "connect under reset" (`-JLinkScriptFile` or Cortex-Debug `"resetToEntryPoint"`), make sure the firmware does not disable SWD pins or enter deep sleep immediately.

**JLinkExe (Commander) basics**: `h` halt · `g` go · `r` reset · `regs` · `mem32 0x20000000 16` · `w4 0x40021000 0x1` · `loadfile build/app.hex` · `verifybin app.bin 0x08000000` · `erase` · `savebin dump.bin 0x08000000 0x10000` · `exit`. Script: `JLinkExe -device X -if SWD -speed 4000 -CommandFile flash.jlink`.

**GDB**: `JLinkGDBServer -device STM32F429ZI -if SWD -speed 4000` (port 2331), then `arm-none-eabi-gdb build/app.elf` → `target remote :2331`, `monitor reset halt`, `load`, `break main`, `continue`, `bt`, `info registers`, `x/8wx $sp`. VS Code: Cortex-Debug with `"servertype": "jlink"` (+ `svdFile` for peripheral registers, `"rtos": "FreeRTOS"` for the task list).

**Logs without UART**: RTT (`SEGGER_RTT_printf(0, ...)`, view with `JLinkRTTViewer` or `JLinkRTTClient` while the GDB server runs); SWO/ITM if wired (needs the core clock value).

**Fault analysis**: halt → read `CFSR (0xE000ED28)`, `HFSR`, `MMFAR`, `BFAR`, stacked PC/LR → `addr2line -e app.elf <pc>` (see cortex-m-hardfault-debugging).

**Locked/bricked chip**: `JLinkExe` → `unlock Kinetis` (NXP) or STM32 option-byte RDP regression via STM32CubeProgrammer; full `erase` then reflash. Always confirm before mass erase.
