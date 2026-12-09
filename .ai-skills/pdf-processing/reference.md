### PDF → text → chunks with page labels (for small models and RAG)
```python
#!/usr/bin/env python3
# Usage: pdf_chunks.py spec.pdf out_dir [max_chars]
import sys, pathlib, re, subprocess
pdf, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]); out.mkdir(exist_ok=True)
max_chars = int(sys.argv[3]) if len(sys.argv) > 3 else 6000
try:   # poppler keeps the layout of columns and tables; pages are separated by form feeds
    text = subprocess.run(["pdftotext", "-layout", "-enc", "UTF-8", str(pdf), "-"], capture_output=True, text=True, check=True).stdout
    pages = text.split("\f")
except (FileNotFoundError, subprocess.CalledProcessError):
    from pypdf import PdfReader
    pages = [p.extract_text() or "" for p in PdfReader(str(pdf)).pages]
n, cur, start = 0, "", 1
def flush(end):
    global n, cur, start
    if cur.strip():
        (out / f"{pdf.stem}_{n:03}_p{start}-{end}.txt").write_text(f"[{pdf.name} pages {start}-{end}]\n{cur}", encoding="utf-8"); n += 1
    cur, start = "", end + 1
for i, page in enumerate(pages, 1):
    page = re.sub(r"[ \t]+\n", "\n", page)                    # trailing spaces
    page = re.sub(r"\n\s*(Page \d+ of \d+|\d+)\s*\n?$", "\n", page)  # page footers
    if len(cur) + len(page) > max_chars and cur: flush(i - 1)
    cur += page
flush(len(pages))
print(f"{n} chunks in {out}")
```
Scanned PDF (no text): `ocrmypdf --language eng+vie in.pdf out.pdf` first, then run the script.

### Tables
```python
import pdfplumber, csv
with pdfplumber.open("datasheet.pdf") as pdf:
    for i, page in enumerate(pdf.pages, 1):
        for j, table in enumerate(page.extract_tables()):
            with open(f"table_p{i}_{j}.csv", "w", newline="") as f: csv.writer(f).writerows(table)
```
Camelot (`camelot.read_pdf("f.pdf", pages="12-14", flavor="lattice")`) for ruled tables.

### Pages and outline
- Number of pages: `pdfinfo f.pdf`; pages 10–20 only: `pdftotext -f 10 -l 20 -layout f.pdf part.txt`.
- Bookmarks (chapter → page) to find the section first: `python -c "from pypdf import PdfReader; r=PdfReader('f.pdf'); [print(o.title, r.get_destination_page_number(o)+1) for o in r.outline if not isinstance(o, list)]"`.
- Requirement IDs: `grep -noE "\[?(SWS|SRS|REQ)[_-][A-Za-z_]*[0-9]+\]?" part.txt | sort -u`.

### In this extension
PDFs in the workspace are indexed by semantic search (needs `pdftotext`): ask the agent, it calls `semantic_search` and gets the passage with its page number.
