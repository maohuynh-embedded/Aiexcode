---
name: jira
description: Work with Jira: JQL search, create and update issues, transitions (status), comments, issue links, fields, REST API v3 for Cloud and v2 for Server/Data Center, jira CLI; tra cứu Jira, cập nhật issue, đổi trạng thái, link issue
---
**Access** (never put tokens in code or chat; use env vars):
- Cloud: `https://<site>.atlassian.net`, Basic auth `email:API_TOKEN` (id.atlassian.com → Security → API tokens). API v3 (`/rest/api/3`, comments in ADF JSON) or v2 (plain text).
- Server/Data Center: Personal Access Token, header `Authorization: Bearer <PAT>`, API `/rest/api/2`.
- MCP: Atlassian Rovo MCP server (Cloud) or mcp-atlassian (Cloud + Server/DC) — see jira-mcp.

**Common JQL**: `project = ABC AND sprint in openSprints() AND assignee = currentUser()`, `status changed to Done during (-7d, now())`, `issuetype = Bug AND priority in (High, Highest) AND resolution = Unresolved ORDER BY created DESC`, `"Epic Link" = ABC-1` / `parent = ABC-1`, `updated >= -1d`, `labels = regression`, `fixVersion = "1.2.0"`.

**Operations (REST)**:
- Search (Cloud): `POST /rest/api/3/search/jql` `{"jql": "...", "fields": ["summary","status","assignee"], "maxResults": 100}`; page with `nextPageToken`. (The old `/rest/api/3/search` is removed on Cloud; Server/DC still uses `/rest/api/2/search` with `startAt`.)
- Read: `GET /rest/api/3/issue/ABC-123?fields=summary,status`.
- Create: `POST /rest/api/3/issue` `{"fields": {"project": {"key": "ABC"}, "issuetype": {"name": "Bug"}, "summary": "..."}}`.
- Status: `GET .../issue/ABC-123/transitions` → pick id → `POST .../transitions` `{"transition": {"id": "31"}}`.
- Comment: `POST .../issue/ABC-123/comment`.
- Link: `POST /rest/api/3/issueLink` `{"type": {"name": "Blocks"}, "inwardIssue": {"key": "ABC-1"}, "outwardIssue": {"key": "ABC-2"}}` (link type names: `GET /rest/api/3/issueLinkType`).
- Custom fields: find ids with `GET /rest/api/3/field` (e.g. `customfield_10016` story points).

Before changing many issues: run the JQL, show the list, confirm, then update; log every change. Rate limits: handle HTTP 429 with `Retry-After`.
