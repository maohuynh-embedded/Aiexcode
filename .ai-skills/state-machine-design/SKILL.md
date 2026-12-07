---
name: state-machine-design
description: Design and implement finite state machines for firmware and apps: states, events, transitions, guards, actions, hierarchical states; máy trạng thái, state machine
---
1. **List** states (what the system is doing), events (what can happen), and the safe/default state.
2. **Table** first: state × event → next state / action / guard. Every cell is decided (ignore, transition, or error); this finds missing cases.
3. **Implement** simply:
   - `switch (state)` with an inner `switch (event)` for small machines; or a transition table (array of structs) for larger ones;
   - entry/exit actions in one place; no transitions inside actions;
   - events from ISRs go into a queue; the machine runs in one task (run-to-completion).
4. **Hierarchy** (UML statecharts) when many states share transitions (e.g. any state → Fault on error).
5. **Timeouts** as events from a timer; never block inside a state.
6. **Test**: one test per table row, plus invalid events in each state; log transitions with timestamps.
7. Draw it (Mermaid `stateDiagram-v2`) from the same table so code and diagram agree.
