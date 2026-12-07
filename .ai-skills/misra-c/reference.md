# MISRA C – fixing common findings

| Finding | Non-compliant | Compliant |
|---|---|---|
| 10.4 mixed essential types | `if (u8 + s16 > 3)` | cast to a common type first: `if ((int32_t)u8 + (int32_t)s16 > 3)` |
| 10.3 narrowing assignment | `uint8_t x = u32;` | `uint8_t x = (uint8_t)(u32 & 0xFFU);` (after checking range) |
| 14.4 non-boolean condition | `if (ptr)` / `while (n)` | `if (ptr != NULL)` / `while (n > 0U)` |
| 15.6 missing braces | `if (a) b();` | `if (a) { b(); }` |
| 16.4 switch without default | — | add `default: /* no action */ break;` |
| 17.7 ignored return | `memcpy(d, s, n);` | `(void)memcpy(d, s, n);` |
| 21.3 malloc | `p = malloc(n);` | static pool / fixed array |
| 8.13 missing const | `int sum(int *a, int n)` | `int sum(const int *a, int n)` |
| 12.1 precedence | `a << b + 1` | `a << (b + 1)` |
| 7.2 unsigned constants | `x & 0x80` with unsigned x | `x & 0x80U` |

## Deviation record template
```
Rule: 11.3 (cast between pointer to object types)
Location: drv/flash.c:142
Reason: access to memory-mapped flash controller registers
Risk: wrong alignment or type; mitigated by static assert on struct layout and HW test
Approved by: <name>, <date>
```

## Workflow
1. Run the checker (e.g. `cppcheck --addon=misra --enable=style src/`), sort findings by rule.
2. Fix mechanical rules in bulk (braces, U suffixes, const, (void) casts) – one rule per commit.
3. Review semantic rules (essential types, pointer casts) one by one with tests.
4. Document remaining deviations.
