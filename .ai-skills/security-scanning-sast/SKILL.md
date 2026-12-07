---
name: security-scanning-sast
description: Automated security scanning in code and CI: SAST, dependency audit, secret scanning, SBOM, container scanning; quét bảo mật, kiểm tra mã nguồn, lộ khóa, dependency
---
Run these regularly (locally and in CI), fail the build on high severity:
- **Secrets**: `gitleaks detect` or `trufflehog git file://.` – rotate any real secret found, do not just delete it.
- **SAST**: `semgrep --config auto` (many languages), `bandit -r src` (Python), `cppcheck --enable=all` / clang-tidy / MISRA checker (C/C++), `eslint` security plugins (JS/TS), CodeQL in GitHub.
- **Dependencies**: `npm audit`, `pip-audit`, `osv-scanner -r .`, `cargo audit`; pin versions with lock files.
- **Containers / SBOM**: `syft . -o cyclonedx-json > sbom.json`, `grype sbom:sbom.json` or `trivy fs .` / `trivy image <img>`.
- **IaC / config**: `trivy config .`, checkov.

Triage: confirm true positives, rate severity, fix or document an accepted risk with an expiry date. Keep a baseline file so only new findings fail the build. Add a test for each fixed vulnerability.
