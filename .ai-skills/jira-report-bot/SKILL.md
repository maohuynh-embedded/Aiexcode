---
name: jira-report-bot
description: Automate Jira reporting: scheduled bot that collects issues by JQL, updates status and fields, links issues, posts daily/weekly status reports (Markdown, HTML, Excel, Confluence, Teams/Slack), test result sync; bot tự động cập nhật report, status, link issue
---
Build it as a small script run on a schedule (cron, Windows Task Scheduler, CI pipeline), not as a long-running service.

1. **Config file** (`report.yaml`): Jira URL, project, JQL per section, status mapping, recipients. Secrets from env vars (`JIRA_TOKEN`/`JIRA_PAT`).
2. **Collect**: run each JQL (see jira for the client; paginate), keep key, summary, status, assignee, priority, updated, links, fix version, sprint.
3. **Compute**: counts per status/assignee, new/closed in the period (`status changed to Done during (-7d, now())`), overdue (`duedate < now() AND resolution = Unresolved`), blockers (`issueLinkType = "is blocked by"` / priority), burn-down numbers.
4. **Update (optional, guarded)**: rules like "test run passed → transition to Verified + comment with report link", "PR merged → link issue to PR", "child bugs → link to parent Epic". Dry-run by default (`--apply` to write), log every change, never more than N changes per run without confirmation.
5. **Publish**: Markdown/HTML file, Excel (openpyxl), Confluence page update (REST `PUT /wiki/api/v2/pages/{id}` with new version number), or a Teams/Slack incoming webhook message with the summary and links.
6. **Test results → Jira**: parse JUnit XML / Cantata / coverage reports, comment the summary on the test issue, link failing tests to bugs (create the bug if missing, label `auto-created`).
7. **Run reliably**: exit code ≠ 0 on errors, retry on 429/5xx, keep a log file, idempotent (re-running does not duplicate comments: store a marker like `[report-bot 2026-W49]`).
