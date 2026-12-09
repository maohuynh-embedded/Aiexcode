### Producer/consumer from an ISR
```c
static QueueHandle_t rxQ;
void UART_IRQHandler(void) {
    BaseType_t woken = pdFALSE;
    uint8_t b = UART->DR;
    xQueueSendFromISR(rxQ, &b, &woken);
    portYIELD_FROM_ISR(woken);
}
static void rxTask(void *arg) {
    uint8_t b;
    for (;;) {
        if (xQueueReceive(rxQ, &b, pdMS_TO_TICKS(1000)) == pdPASS) parser_feed(b);
        else parser_timeout();
    }
}
void app_init(void) {
    rxQ = xQueueCreate(64, sizeof(uint8_t));
    configASSERT(rxQ);
    xTaskCreate(rxTask, "rx", 256, NULL, tskIDLE_PRIORITY + 3, NULL);
}
```
### Periodic task without drift
```c
TickType_t last = xTaskGetTickCount();
for (;;) { control_step(); vTaskDelayUntil(&last, pdMS_TO_TICKS(10)); }
```
### FreeRTOSConfig.h essentials (debug build)
```c
#define configCHECK_FOR_STACK_OVERFLOW 2
#define configUSE_MALLOC_FAILED_HOOK   1
#define configASSERT(x) if ((x) == 0) { taskDISABLE_INTERRUPTS(); for (;;); }
#define configGENERATE_RUN_TIME_STATS  1
#define configUSE_TRACE_FACILITY       1
#define configRECORD_STACK_HIGH_ADDRESS 1
```
### Unit testing FreeRTOS code
Keep logic in plain functions (no RTOS calls) and test them on the host; for task code, mock the FreeRTOS API (CMock on `queue.h`/`task.h`) or run the FreeRTOS POSIX/Win32 port on the PC.
