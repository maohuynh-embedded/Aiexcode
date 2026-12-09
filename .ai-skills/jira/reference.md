### Python client (requests, Cloud v3 + Server v2)
```python
import os, requests
BASE = os.environ["JIRA_URL"].rstrip("/")
if os.environ.get("JIRA_PAT"):            # Server / Data Center
    S = requests.Session(); S.headers["Authorization"] = f"Bearer {os.environ['JIRA_PAT']}"; API = "/rest/api/2"
else:                                     # Cloud
    S = requests.Session(); S.auth = (os.environ["JIRA_EMAIL"], os.environ["JIRA_TOKEN"]); API = "/rest/api/3"
S.headers["Accept"] = "application/json"

def search(jql, fields=("summary", "status", "assignee", "priority")):
    if API.endswith("/3"):
        body, out = {"jql": jql, "fields": list(fields), "maxResults": 100}, []
        while True:
            r = S.post(f"{BASE}{API}/search/jql", json=body); r.raise_for_status(); d = r.json()
            out += d.get("issues", [])
            if not d.get("nextPageToken"): return out
            body["nextPageToken"] = d["nextPageToken"]
    out, start = [], 0
    while True:
        r = S.get(f"{BASE}{API}/search", params={"jql": jql, "fields": ",".join(fields), "startAt": start, "maxResults": 100}); r.raise_for_status(); d = r.json()
        out += d["issues"]; start += len(d["issues"])
        if start >= d["total"] or not d["issues"]: return out

def transition(key, to_status):
    ts = S.get(f"{BASE}{API}/issue/{key}/transitions").json()["transitions"]
    t = next((t for t in ts if t["to"]["name"].lower() == to_status.lower() or t["name"].lower() == to_status.lower()), None)
    if not t: raise ValueError(f"{key}: no transition to {to_status}; available: {[x['name'] for x in ts]}")
    S.post(f"{BASE}{API}/issue/{key}/transitions", json={"transition": {"id": t["id"]}}).raise_for_status()

def comment(key, text):
    body = {"body": {"type": "doc", "version": 1, "content": [{"type": "paragraph", "content": [{"type": "text", "text": text}]}]}} if API.endswith("/3") else {"body": text}
    S.post(f"{BASE}{API}/issue/{key}/comment", json=body).raise_for_status()

def link(inward, outward, kind="Relates"):
    S.post(f"{BASE}{API}/issueLink", json={"type": {"name": kind}, "inwardIssue": {"key": inward}, "outwardIssue": {"key": outward}}).raise_for_status()
```

### jira CLI (ankitpokhrel/jira-cli)
`jira init` · `jira issue list -q "project = ABC AND status = 'In Progress'" --plain` · `jira issue move ABC-1 "Done"` · `jira issue comment add ABC-1 "text"` · `jira issue link ABC-1 ABC-2 Blocks`.

### Link types (default)
Blocks (blocks / is blocked by), Relates, Duplicate, Cloners; projects may add "Tests"/"Implements" — list them first.
