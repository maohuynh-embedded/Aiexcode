### flash.jlink (Commander script)
```
r
h
loadfile build/app.hex
verifybin build/app.bin 0x08000000
r
g
exit
```
`JLinkExe -device STM32F429ZI -if SWD -speed 4000 -autoconnect 1 -CommandFile flash.jlink`
Windows: `JLink.exe` instead of `JLinkExe`.

### VS Code launch.json (Cortex-Debug)
```json
{
  "name": "J-Link debug",
  "type": "cortex-debug",
  "request": "launch",
  "servertype": "jlink",
  "device": "STM32F429ZI",
  "interface": "swd",
  "executable": "${workspaceFolder}/build/app.elf",
  "svdFile": "${workspaceFolder}/STM32F429.svd",
  "runToEntryPoint": "main",
  "rtos": "FreeRTOS",
  "rttConfig": { "enabled": true, "address": "auto", "decoders": [{ "port": 0, "type": "console" }] }
}
```
### RTT in firmware
```c
#include "SEGGER_RTT.h"
SEGGER_RTT_Init();
SEGGER_RTT_printf(0, "adc=%u\n", value);
```
### Useful GDB for embedded
`monitor reset halt` · `monitor semihosting enable` · `set $pc = Reset_Handler` · `p/x *(uint32_t*)0xE000ED28` (CFSR) · `info frame` · `watch -l buffer[63]` (hardware watchpoint, max 4 on Cortex-M) · `dump binary memory ram.bin 0x20000000 0x20020000`.
### Automating in CI / HIL
`JLinkExe` with a command file and exit code check; or `pylink-square` (`import pylink; j = pylink.JLink(); j.open(); j.set_tif(pylink.enums.JLinkInterfaces.SWD); j.connect("STM32F429ZI"); j.flash_file("app.bin", 0x08000000); j.reset()`).
