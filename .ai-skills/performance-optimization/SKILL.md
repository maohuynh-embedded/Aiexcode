---
name: performance-optimization
description: Make code faster or use less memory: profiling, slow, optimize, bottleneck; tối ưu hiệu năng, chậm, tốn bộ nhớ, performance
---
1. **Measure first.** Reproduce the slow case, time it (profiler, `console.time`, benchmarks). No optimization without numbers.
2. Find the bottleneck (usually one hot loop, query, or I/O call).
3. Fix in this order:
   - better algorithm / data structure (O(n²) → O(n log n), array search → Map/Set),
   - less work: cache, memoize, avoid repeated parsing, batch I/O and queries (no N+1),
   - do work lazily or in the background; stream big data instead of loading it all,
   - only then micro-optimizations.
4. Measure again; keep the change only if it helps and the code stays clear.
5. Watch memory: unbounded caches, listeners never removed, big arrays kept alive.
