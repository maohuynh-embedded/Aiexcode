---
name: rtos-firmware
description: Design and debug RTOS firmware (FreeRTOS, Zephyr, ThreadX): tasks, priorities, queues, mutex, semaphores, ISR, deadlock, stack overflow; hệ điều hành thời gian thực, đa nhiệm, task
languages: [c, cpp]
---
Design:
- One task per independent activity; communicate with **queues / message buffers**, not shared globals.
- Priorities by deadline (rate-monotonic: shorter period → higher priority). Keep the idle task able to run.
- Protect shared resources with a **mutex** (priority inheritance), not a binary semaphore; keep critical sections short; always take multiple locks in the same order.
- From ISRs use only `...FromISR` APIs, pass `pxHigherPriorityTaskWoken` and call `portYIELD_FROM_ISR`; defer work to a task (task notification is the lightest).
- No blocking calls with infinite timeout in safety paths; check every return value (`pdPASS`, `pdTRUE`).
- Size stacks from measurement: `uxTaskGetStackHighWaterMark`; enable `configCHECK_FOR_STACK_OVERFLOW = 2` and the malloc-failed hook; prefer static allocation (`xTaskCreateStatic`).
- Watchdog: each task reports alive to a supervisor; feed only when all report.

Debug checklist: deadlock (lock order, waiting forever), priority inversion, starvation (busy loops without delay), stack overflow (corrupted variables, HardFault), ISR priority above `configMAX_SYSCALL_INTERRUPT_PRIORITY` calling RTOS APIs (assert in port), race conditions on non-atomic shared data. Use trace tools (SEGGER SystemView, Tracealyzer) to see the real schedule.
