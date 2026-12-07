# Embedded C – patterns with examples

## Register access
```c
/* set bits 4..6 of CR1 to mode */
#define CR1_MODE_POS   4U
#define CR1_MODE_MASK  (0x7UL << CR1_MODE_POS)
PERIPH->CR1 = (PERIPH->CR1 & ~CR1_MODE_MASK) | (((uint32_t)mode << CR1_MODE_POS) & CR1_MODE_MASK);
```
Enable the peripheral clock before touching its registers. Read back after writes that must take effect before continuing (or use `__DSB()`).

## ISR to task handoff
```c
static volatile uint32_t rx_flags;
void USART1_IRQHandler(void) {
    if (USART1->SR & USART_SR_RXNE) {
        uint8_t b = (uint8_t)USART1->DR;      /* reading DR clears RXNE */
        (void)ring_put(&rx_ring, b);         /* lock-free single-producer ring */
    }
}
void app_loop(void) {
    uint8_t b;
    while (ring_get(&rx_ring, &b)) { parser_feed(b); }
}
```
- Ring buffer with power-of-two size, head written only by the ISR, tail only by the task.
- Shared 32-bit values on Cortex-M3+ are atomic for aligned single read/write; read-modify-write is not: disable IRQs briefly (`__disable_irq()` / restore PRIMASK) or use LDREX/STREX.

## Timeouts without overflow bugs
```c
uint32_t start = HAL_GetTick();
while (!ready()) {
    if ((uint32_t)(HAL_GetTick() - start) >= TIMEOUT_MS) { return ERR_TIMEOUT; }
}
```

## Error handling style
- Functions return a status enum; outputs through pointers. Check every return.
- A single `fault_handler(code)` that logs, puts outputs in a safe state, and resets or waits for the watchdog.

## Memory and startup
- Know linker script sections: `.data` (copied from flash), `.bss` (zeroed), stack and heap placement.
- Check the map file after each feature: flash and RAM use, largest symbols (`nm --size-sort -S`).
- Put large buffers in static storage, not on the stack.

## Host testing
Split `driver` (registers) from `logic` (pure C). Compile logic with gcc on the PC and test with Unity; fake the driver API.

## Review checklist
- [ ] fixed-width types, `U` suffixes, no implicit sign conversion
- [ ] volatile on shared/HW data; critical sections for RMW
- [ ] ISR short, no blocking, flags cleared
- [ ] every HAL return checked; timeouts on every wait
- [ ] watchdog strategy; safe state on error
- [ ] no dynamic allocation after init; stack size measured
