# TDD – worked example and rules

## Example: a function that splits a CAN payload into signals
1. RED – write the test first:
```ts
test("extracts 12-bit little-endian signal at bit 4", () => {
  assert.equal(getSignal(Uint8Array.from([0xF0, 0xAB]), { start: 4, length: 12, intel: true }), 0xABF);
});
```
Run it: it fails with "getSignal is not defined" → wrong reason; create an empty function returning 0 → now it fails with `0 !== 2751` → right reason.
2. GREEN – simplest implementation that passes.
3. Add the next test (Motorola order, signed value, length 64, out of range start) one at a time.
4. REFACTOR when green: names, duplication, helper for bit reading.

## What to test (checklist)
- Normal values, boundaries (0, 1, max, max+1), empty input, null/undefined, wrong type, very large input.
- Error paths: exceptions/return codes and their messages.
- State: before/after calls; idempotency; order of calls.
- Time: use fake timers / injected clock.
- Concurrency: two calls at once (async), reentrancy (ISR).

## Test smells to avoid
- Testing private functions or implementation details (breaks on refactor).
- Several behaviors in one test; long setup copied between tests (use fixtures/helpers).
- Mocks of the thing under test; asserting on mock calls only.
- Random data or real network/files; sleeps instead of awaiting events.
- Tests that never failed (you never saw them red).

## Naming
`<unit>_<condition>_<expected>` or a sentence: `rejects empty email`, `crc8 of 123456789 is 0xF4`.

## For a bug
Write the failing test from the bug report first, confirm it fails, fix, confirm it passes, keep it.
