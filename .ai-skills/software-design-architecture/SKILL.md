---
name: software-design-architecture
description: Design software architecture: modules, layers, components, interfaces, design patterns, trade-offs, ADR; thiết kế phần mềm, kiến trúc, design, module, cấu trúc
---
1. **Understand drivers**: main use cases, quality attributes with numbers (latency, memory/flash, safety level, availability, cost), constraints (hardware, RTOS, standards, team).
2. **Decompose** by responsibility: each module has one reason to change, a small public interface and hidden internals. Draw context → containers/components → key sequences.
3. **Dependencies** point inward: business/control logic must not depend on drivers, UI, DB or frameworks (ports & adapters / layered). No cycles.
4. **Interfaces first**: define data types, error handling, ownership of memory, threading/ISR context, timing for each interface.
5. **Patterns** only for a real need: state machine (modes), observer/pub-sub (events), strategy (variants), adapter (HW/vendor APIs), command queue (deferred work), repository (storage).
6. **Trade-offs**: list 2–3 options with pros/cons against the drivers; pick one and record it as an ADR (context, decision, consequences).
7. **Check**: can each module be unit-tested alone? What fails if X fails (fault containment)? Where are the resource budgets?

Output: component list with responsibilities, interface table, one diagram (Mermaid/PlantUML), decisions with reasons, open risks.
