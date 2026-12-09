---
name: autosar
description: AUTOSAR Classic and Adaptive: software components, ports, runnables, RTE, BSW, COM, DCM, DEM, ARXML configuration; kiến trúc phần mềm ô tô autosar
languages: [c, cpp]
---
**Classic Platform layers**: Application (SWCs) → **RTE** (generated glue) → BSW: Services (OS, COM, DCM/DEM diagnostics, NvM, WdgM), ECU abstraction, MCAL (drivers), + Complex Device Drivers.

**SWC design**: component types (application, sensor-actuator, service, composition). Ports: **Sender-Receiver** (data elements; queued or last-is-best) and **Client-Server** (operations; sync/async), plus mode-switch and parameter ports. **Runnables** triggered by events (TimingEvent, DataReceivedEvent, OperationInvokedEvent, InitEvent); map runnables to OS tasks respecting order and periods. Access data only through `Rte_Read_/Rte_Write_/Rte_Call_` APIs; inter-runnable variables for sharing inside one SWC; exclusive areas for critical sections.

**Configuration** lives in ARXML (packages, SHORT-NAMEs, references by path); tools: Vector DaVinci, EB tresos, ETAS ISOLAR. Keep ECU extract and system description consistent; regenerate the RTE after changes.

**Diagnostics**: DEM stores events/DTCs (debouncing, operation cycles, freeze frames); DCM implements UDS services and sessions/security. **Safety**: partitioning and memory protection (OS-Applications), WdgM alive/deadline/logical supervision, E2E protection profiles for safety-relevant signals.

**Adaptive Platform** (POSIX, C++14+): applications use ara::com (SOME/IP or DDS service-oriented communication), ara::exec, ara::diag, ara::per; manifests describe deployment.
