---
name: freertos
description: FreeRTOS firmware: tasks, priorities, stack sizes, queues, semaphores, mutexes, event groups, software timers, ISR-safe API (FromISR), FreeRTOSConfig.h, heap, debugging stack overflow, deadlock, priority inversion; lập trình FreeRTOS, task, queue
languages: [c, cpp]
---
**Design**: one task per independent activity (comms, control loop, UI); event-driven (block on a queue/notification), never busy-wait; priority by deadline (control > comms > UI > logging); ISR does the minimum and hands work to a task.

**Primitives** — pick the lightest that works:
- Task notification (`xTaskNotifyGive`/`ulTaskNotifyTake`, `xTaskNotify`): fastest, one receiver.
- Queue (`xQueueSend`/`xQueueReceive`): data between tasks, copies items.
- Binary semaphore: ISR → task signal; Mutex (`xSemaphoreCreateMutex`): shared resource, has priority inheritance — never take a mutex in an ISR.
- Event group: wait for several conditions; Stream/message buffer: byte streams (UART).
- Software timer: periodic/one-shot callbacks in the timer task (keep them short, never block).

**ISR rules**: only `...FromISR` functions; pass `BaseType_t woken = pdFALSE;` then `portYIELD_FROM_ISR(woken);`. ISR priority must be numerically ≥ `configMAX_SYSCALL_INTERRUPT_PRIORITY` (Cortex-M: lower urgency) to call the API — otherwise random hard faults.

**Debug**:
- Stack overflow: `configCHECK_FOR_STACK_OVERFLOW 2` + `vApplicationStackOverflowHook`; measure with `uxTaskGetStackHighWaterMark(NULL)` (words left), keep ≥ 20% margin.
- Heap: `xPortGetFreeHeapSize()`, `xPortGetMinimumEverFreeHeapSize()`, `vApplicationMallocFailedHook`; prefer static allocation (`xTaskCreateStatic`).
- Deadlock: two mutexes taken in different orders → one global order; use timeouts (`pdMS_TO_TICKS(100)`) instead of `portMAX_DELAY` while debugging.
- Starvation: a high-priority task that never blocks; check with `vTaskGetRunTimeStats`.
- `configASSERT` defined (break into the debugger) in every debug build.
- Tools: SEGGER SystemView, Tracealyzer, IDE RTOS-aware debugging (task list, stacks) via J-Link/OpenOCD — see jlink-debugging.
