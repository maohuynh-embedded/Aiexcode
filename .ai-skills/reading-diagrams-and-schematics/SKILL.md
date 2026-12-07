---
name: reading-diagrams-and-schematics
description: Read and explain diagrams, images, flowcharts, block diagrams, timing diagrams, electrical schematics, datasheets and pinouts; đọc sơ đồ, đọc mạch điện, sơ đồ nguyên lý, datasheet, hình ảnh
---
Images need a **vision model** (paste the image in the chat; local models such as qwen2.5-vl, gemma3 or llava, or Claude). For PDFs, extract text first (pdf-processing).

**Any diagram**: 1) title, legend, units; 2) list blocks/nodes; 3) follow the flow (signal, data or control) from inputs to outputs; 4) note interfaces and labels; 5) say what is unclear instead of guessing values.

**Electrical schematic**: find power rails and grounds, the MCU and its pins, then each net: pull-ups/downs, decoupling capacitors, crystal, reset/boot pins, level shifters, protection (TVS, fuses, reverse polarity), connectors. Map nets to MCU pins in a table (pin, net, function, direction, notes) for the firmware pin config.

**Datasheet**: absolute maximum vs. recommended ratings, electrical characteristics (min/typ/max), timing diagrams (setup/hold, clock polarity/phase for SPI, I²C addresses), register map with reset values, errata.

**Timing diagram**: read edges and the measured intervals; check them against the MCU's capabilities (clock, interrupt latency).

Report as tables; quote reference designators (R12, U3) and page numbers.
