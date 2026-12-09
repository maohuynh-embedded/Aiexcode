---
name: embedded-c-firmware
description: Write and review embedded C firmware for microcontrollers (STM32, ESP32, ARM Cortex-M, AVR): registers, interrupts, drivers, HAL, bare-metal; lập trình nhúng, vi điều khiển, firmware, embedded, driver, ngoại vi, peripheral, GPIO, UART, SPI, I2C, ADC, timer
languages: [c, cpp]
---
Rules for reliable firmware:
- **Types**: `<stdint.h>` fixed-width types (`uint8_t`, `int32_t`); `bool` from `<stdbool.h>`; unsigned for bit masks; `U` suffix on constants (`1U << 3`).
- **Memory**: no `malloc/free` after init; static buffers with compile-time sizes; check every array index and length; know the stack size of each task/ISR.
- **volatile** for registers and variables shared with ISRs; it does not make access atomic – protect multi-byte or read-modify-write with critical sections or atomics.
- **ISRs**: short; set a flag / push to a queue; no blocking, no printf, no malloc; clear the interrupt flag; mind priority (NVIC) and shared data.
- **Registers**: read-modify-write with masks, `REG = (REG & ~MASK) | (val << POS)`; use the vendor CMSIS/HAL headers' names, not magic addresses.
- **Timing**: no busy-wait delays in production paths; use timers; handle tick overflow with unsigned subtraction (`now - start >= timeout`).
- **Robustness**: watchdog fed only from the main healthy path; check all return codes (HAL_OK); defined fail-safe state; brown-out and reset-cause handling.
- **Portability**: hardware access in a thin driver layer; logic testable on the host (unit tests with mocks of the driver).
- **Build**: `-Wall -Wextra -Werror`, static analysis (cppcheck, clang-tidy, MISRA checker), map file review for RAM/flash use.
