### Python splitter (structure first, size second)
```python
import re, sys, pathlib
def split(text, max_chars=6000, overlap=400, boundary=r"^(#{1,6} |\d+(\.\d+)* |\[?[A-Z]+_\w+_\d+)"):
    parts, cur = [], ""
    for line in text.splitlines(keepends=True):
        if len(cur) + len(line) > max_chars and cur and (re.match(boundary, line) or len(cur) > max_chars * 1.3):
            parts.append(cur); cur = cur[-overlap:]
        cur += line
    if cur.strip(): parts.append(cur)
    return parts
for i, p in enumerate(split(pathlib.Path(sys.argv[1]).read_text(errors="ignore"))):
    pathlib.Path(f"chunk_{i:03}.txt").write_text(p)
```

### CSV in row groups with the header
```bash
head -1 big.csv > header; tail -n +2 big.csv | split -l 500 - part_
for f in part_*; do cat header "$f" > "$f.csv"; rm "$f"; done
```

### Logs by time window
`awk '$2 >= "10:00" && $2 < "10:15"' app.log > win1.log`

### Map prompt template
```
QUESTION: <same for all chunks>
CHUNK <i>/<n> (source: <file> lines <a>-<b>):
<text>
Answer ONLY with lines "item | evidence | location". Write NONE if this chunk has nothing.
```
### Reduce prompt template
```
QUESTION: ...
NOTES FROM ALL CHUNKS:
<merged lines>
Answer the question from these notes only and cite locations.
```
