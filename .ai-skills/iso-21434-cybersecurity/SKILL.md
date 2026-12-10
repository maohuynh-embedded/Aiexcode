---
name: iso-21434-cybersecurity
description: ISO/SAE 21434 automotive cybersecurity and UN R155: TARA, threat analysis, attack feasibility, cybersecurity goals, CAL; an ninh mạng ô tô, bảo mật xe
---
Edition: ISO/SAE 21434:2021 (with UN R155 CSMS and R156 software update; ISO/PAS 5112 for audits). Industrial and IT/OT components: IEC 62443 (4-1 secure development, 4-2 component requirements, security levels SL 1–4).

**TARA (clause 15)** per item:
1. Item definition and **assets** with cybersecurity properties (confidentiality, integrity, availability).
2. **Damage scenarios** and **impact rating** in four categories – Safety, Financial, Operational, Privacy – each Severe / Major / Moderate / Negligible.
3. **Threat scenarios** (STRIDE helps: Spoofing, Tampering, Repudiation, Information disclosure, Denial of service, Elevation of privilege).
4. **Attack path analysis** (attack trees, entry points: OBD, CAN, Ethernet, Wi-Fi/BT, cellular, USB, debug ports, OTA).
5. **Attack feasibility**: attack-potential method (elapsed time, specialist expertise, knowledge of the item, window of opportunity, equipment) → High / Medium / Low / Very low; alternatives: CVSS-based or attack-vector-based.
6. **Risk value** 1–5 from impact × feasibility.
7. **Risk treatment**: avoid, reduce, share, retain → **cybersecurity goals** and claims; CAL 1–4 sets assurance rigor.

Then cybersecurity concept → requirements → design (secure boot, SecOC message authentication, key management/HSM, secure diagnostics with 0x27/0x29, firewall/gateway, logging) → verification (fuzzing, penetration tests) → post-development: vulnerability monitoring, incident response, OTA updates.

UN R155 requires a Cybersecurity Management System (CSMS); UN R156 software update management (SUMS).
