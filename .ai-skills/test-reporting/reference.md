### JUnit XML → summary (Python, no dependency)
```python
import sys, glob, xml.etree.ElementTree as ET, collections
rows = []
for f in glob.glob(sys.argv[1] if len(sys.argv) > 1 else "reports/**/*.xml", recursive=True):
    for tc in ET.parse(f).getroot().iter("testcase"):
        res = "fail" if tc.find("failure") is not None else "error" if tc.find("error") is not None else "skip" if tc.find("skipped") is not None else "pass"
        msg = next((e.get("message", "") for e in tc if e.tag in ("failure", "error")), "")
        rows.append((tc.get("classname", ""), tc.get("name"), res, float(tc.get("time") or 0), msg[:200]))
c = collections.Counter(r[2] for r in rows)
total = len(rows) or 1
print(f"Total {len(rows)} | pass {c['pass']} ({100*c['pass']/total:.1f}%) | fail {c['fail']} | error {c['error']} | skip {c['skip']}")
for r in rows:
    if r[2] in ("fail", "error"): print(f"- {r[0]}.{r[1]}: {r[4]}")
```
### Excel report (openpyxl)
```python
from openpyxl import Workbook
from openpyxl.styles import PatternFill
wb = Workbook(); ws = wb.active; ws.title = "Results"
ws.append(["Suite", "Test", "Result", "Time (s)", "Message"])
fill = {"pass": "C6EFCE", "fail": "FFC7CE", "error": "FFC7CE", "skip": "FFEB9C"}
for r in rows:
    ws.append(list(r)); ws.cell(ws.max_row, 3).fill = PatternFill("solid", fgColor=fill[r[2]])
wb.save("test_report.xlsx")
```
### HTML quickly
`pip install junit2html && junit2html reports/ut.xml report.html`; coverage: `gcovr --html-details coverage.html`, `genhtml coverage.info -o cov/`, `pytest --cov --cov-report=html`.
### Traceability
Name tests with requirement IDs (`test_SWR_123_overvoltage_cutoff`) or tag them (`@pytest.mark.req("SWR-123")`); build the matrix requirement → tests → result and list requirements with no passing test.
