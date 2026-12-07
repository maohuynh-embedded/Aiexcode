---
name: algorithms-and-data-structures
description: Choose and implement algorithms and data structures, complexity Big-O, sorting, search, graph, dynamic programming; thuật toán, cấu trúc dữ liệu, độ phức tạp
---
Approach:
1. Restate the problem with input size limits and edge cases. Write 2–3 small examples, including the empty and largest case.
2. Start with a brute force; state its complexity. Improve only if the limits need it.
3. Pick by need:
   - lookup / dedupe → hash map / set, O(1);
   - ordered data, ranges → sort + binary search, balanced tree, O(log n);
   - min/max repeatedly, top-k, scheduling → heap / priority queue;
   - sequences with sums/windows → prefix sums, two pointers, sliding window;
   - shortest path → BFS (unweighted), Dijkstra (weights ≥ 0), topological sort (DAG);
   - connectivity → union-find; overlapping subproblems → dynamic programming (define state, transition, base case);
   - text search → trie, KMP; caching → LRU (map + linked list).
4. Write clear code with names, then test with the examples, edge cases and a large random case against the brute force.
5. Report time and space complexity.

Prefer the language's standard library (sort, Map, Set, heapq…) over hand-written versions.
