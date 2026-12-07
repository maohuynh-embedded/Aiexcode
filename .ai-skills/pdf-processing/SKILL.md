---
name: pdf-processing
description: Read, extract text and tables from PDF files, split, merge, OCR scanned PDF, fill forms; đọc pdf, trích xuất văn bản, bảng, tài liệu pdf
---
The chat cannot open PDF bytes directly: convert to text with a command, then read the text in slices.

**Extract text** (try in this order):
- `pdftotext -layout file.pdf out.txt` (poppler; keeps columns and tables) – `-f 3 -l 5` for pages 3–5.
- Python: `from pypdf import PdfReader; r = PdfReader("f.pdf"); text = r.pages[i].extract_text()`.
- Tables: `pdfplumber` → `page.extract_tables()`; save as CSV.
- Scanned PDF (no text layer): OCR with `ocrmypdf in.pdf out.pdf` or `pdftoppm -png` + `tesseract img.png out -l eng+vie`.

**Other tasks** (pypdf): merge (`PdfWriter().append(reader)`), split one page per file, rotate (`page.rotate(90)`), metadata (`reader.metadata`), encrypt/decrypt; `qpdf` for repair and fast splitting. Forms: read fields with `reader.get_fields()`, fill with `writer.update_page_form_field_values`.

**Working with big PDFs on a local model**:
1. `pdfinfo f.pdf` for the page count; extract to a .txt file.
2. `grep -n` the text for the section you need; read ~100 lines around it.
3. Summarize page by page into a notes file, then answer from the notes.

Always say which page a fact comes from.

Adapted from Anthropic's pdf skill (Apache-2.0).
