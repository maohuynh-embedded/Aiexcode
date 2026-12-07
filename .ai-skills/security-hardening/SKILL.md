---
name: security-hardening
description: Secure code: validate input, avoid injection, protect secrets, auth; bảo mật, an toàn, lỗ hổng, security, password, token
---
Check and fix:
- **Input**: validate type, length and format at the boundary; reject, do not "fix up".
- **Injection**: parameterized SQL; no string-built shell commands (use argument arrays); escape HTML output; never `eval` user data; resolve paths and keep them inside the allowed folder.
- **Secrets**: never in code, logs or error messages; use env vars or a secret store; `.env` in `.gitignore`.
- **Auth**: check permission on every server action, not only in the UI; least privilege.
- **Data**: hash passwords (bcrypt/argon2); HTTPS; do not log personal data.
- **Dependencies**: pin versions; check advisories (`npm audit`); avoid abandoned packages.
- **Errors**: fail closed; generic messages to users, details in logs.
- **Web**: CSP, CSRF protection, secure cookies (HttpOnly, Secure, SameSite), rate limits.

Explain each risk found with the file and line and a concrete fix.
