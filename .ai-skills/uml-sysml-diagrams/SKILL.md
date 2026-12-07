---
name: uml-sysml-diagrams
description: Create and explain UML and SysML diagrams: class, sequence, state machine, activity, component, block diagrams in Mermaid or PlantUML; vẽ sơ đồ, biểu đồ uml, sysml, sequence diagram
---
Write diagrams as text (Mermaid or PlantUML) so they live in the repo and diff well.

Pick the right view:
- **Sequence**: who calls whom, in time order (`sequenceDiagram`, participants, `->>` sync, `-->>` reply, `alt/loop/par`).
- **State machine**: modes and transitions (`stateDiagram-v2`, `[*] --> Idle`, `Idle --> Run : start [ok] / init()` = event [guard] / action).
- **Class / component**: structure, interfaces, dependencies (`classDiagram`, `<|--` inheritance, `*--` composition, `..>` dependency).
- **Activity / flowchart**: algorithms and processes (`flowchart TD`, decisions `{}`).
- **SysML**: BDD (blocks, parts), IBD (ports, flows between parts), requirement diagram (`satisfy`, `verify`, `deriveReqt`), parametric for equations.

Reading a diagram: list the elements, then the relations, then the behavior; point out missing pieces (no error path, transition without trigger, unconnected port, state with no exit).

Keep one idea per diagram, ≤ ~15 elements; name elements as in the code.
