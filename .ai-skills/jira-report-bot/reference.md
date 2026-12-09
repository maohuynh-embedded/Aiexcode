### Skeleton (Python)
```python
#!/usr/bin/env python3
'''Weekly Jira status report. Usage: report_bot.py report.yaml [--apply]'''
import sys, yaml, datetime, collections
from jira_client import search, transition, comment, link   # see the jira skill
cfg = yaml.safe_load(open(sys.argv[1])); APPLY = "--apply" in sys.argv
week = datetime.date.today().strftime("%G-W%V")
lines = [f"# {cfg['project']} status {week}", ""]
for sec in cfg["sections"]:                       # e.g. {title: "Blockers", jql: "..."}
    issues = search(sec["jql"])
    lines += [f"## {sec['title']} ({len(issues)})", "| Key | Summary | Status | Assignee |", "|---|---|---|---|"]
    for i in issues:
        f = i["fields"]
        lines.append(f"| [{i['key']}]({cfg['url']}/browse/{i['key']}) | {f['summary']} | {f['status']['name']} | {(f.get('assignee') or {}).get('displayName','-')} |")
    lines.append("")
by_status = collections.Counter(i["fields"]["status"]["name"] for i in search(cfg["all_jql"]))
lines += ["## Totals", *[f"- {k}: {v}" for k, v in by_status.most_common()]]
open(f"report_{week}.md", "w", encoding="utf-8").write("\n".join(lines))
for rule in cfg.get("rules", []):                 # {jql, to_status, comment}
    for i in search(rule["jql"]):
        print(("APPLY " if APPLY else "DRY ") + f"{i['key']} -> {rule['to_status']}")
        if APPLY:
            transition(i["key"], rule["to_status"]); comment(i["key"], rule["comment"] + f" [report-bot {week}]")
```

### report.yaml
```yaml
url: https://jira.company.com
project: ECU
all_jql: project = ECU AND sprint in openSprints()
sections:
  - title: Blockers
    jql: project = ECU AND resolution = Unresolved AND (priority = Blocker OR issueLinkType = "is blocked by")
  - title: Done this week
    jql: project = ECU AND status changed to Done during (-7d, now())
rules:
  - jql: project = ECU AND status = "In Review" AND labels = tests-passed
    to_status: Verified
    comment: Unit and integration tests passed.
```
### Schedules
cron: `0 8 * * 1 /usr/bin/python3 /opt/bot/report_bot.py /opt/bot/report.yaml --apply >> /var/log/report_bot.log 2>&1`
Windows: `schtasks /Create /SC WEEKLY /D MON /ST 08:00 /TN JiraReport /TR "py C:\bot\report_bot.py C:\bot\report.yaml --apply"`
CI: GitHub Actions `on: schedule: - cron: "0 1 * * 1"`, GitLab scheduled pipeline, Jenkins `cron('H 8 * * 1')`.

### Teams / Slack webhook
`requests.post(WEBHOOK_URL, json={"text": summary_markdown})`
