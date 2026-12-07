---
name: document-analysis
description: Analyze long documents, specifications, standards, requirements and reports: summarize, extract, compare; phân tích tài liệu, đọc văn bản, tóm tắt, đặc tả, yêu cầu, tiêu chuẩn
---
For documents longer than the context (specs, standards, reports, logs):

1. **Structure first**: list headings / table of contents (`grep -n '^[0-9]\+\(\.[0-9]\+\)* ' doc.txt` or Markdown `#`). Decide which sections answer the question.
2. **Chunk**: read one section (≤ ~150 lines) at a time. For each, write 3–6 bullet notes with the section number. Keep notes in a file (e.g. `notes.md`) so nothing is lost when history is shortened.
3. **Extract** what was asked, word-exact for requirements: ID, statement ("shall"), conditions, values with units, references. Put them in a table.
4. **Check** quality of requirements: one requirement per statement, measurable, no "fast/appropriate/etc.", no conflict, traceable ID.
5. **Compare** two versions: diff the text files (`diff -u old.txt new.txt`) and report added / removed / changed items by section.
6. **Answer** with citations (section/page). Separate facts from your interpretation; say when something is not in the document.

Never invent clause numbers or values; quote the source.
