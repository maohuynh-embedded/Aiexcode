### Function-calling tool schema
```json
{
  "name": "read_file",
  "description": "Read a text file of the project with line numbers. Use start_line/end_line for files over 200 lines.",
  "parameters": {
    "type": "object",
    "properties": {
      "path": {"type": "string", "description": "Relative to the project root, e.g. src/main.c"},
      "start_line": {"type": "integer", "description": "First line, from 1"},
      "end_line": {"type": "integer", "description": "Last line, inclusive"}
    },
    "required": ["path"]
  }
}
```

### CLI tool template (Python) with JSON output
```python
#!/usr/bin/env python3
'''Find TODO/FIXME comments. Output: JSON list of {path, line, text}.'''
import argparse, json, pathlib, re, sys
p = argparse.ArgumentParser(description=__doc__)
p.add_argument("root", nargs="?", default=".")
p.add_argument("--max", type=int, default=100)
a = p.parse_args()
hits = []
for f in pathlib.Path(a.root).rglob("*.[ch]"):
    for i, l in enumerate(f.read_text(errors="ignore").splitlines(), 1):
        if re.search(r"\b(TODO|FIXME)\b", l):
            hits.append({"path": str(f), "line": i, "text": l.strip()[:160]})
            if len(hits) >= a.max: break
json.dump(hits, sys.stdout, indent=1)
sys.exit(0 if hits is not None else 1)
```

### Edit tool semantics (as in Claude Code)
- `old_text` must occur exactly once → else error "found N times, add more context".
- Returns a short diff or "ok, 3 lines changed".
- Never rewrites the whole file for a small change.

### Tool for a small local model
- ≤ 10 tools in the list; short descriptions; no nested objects in arguments.
- Accept common mistakes (absolute paths, `arguments` vs `parameters`).
