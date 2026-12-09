---
name: input-chunking
description: Split input that is too large for the model (long logs, specs, PDFs, CSV, big source files) into chunks and process them map-reduce so nothing is silently cut; chia nhỏ dữ liệu đầu vào, file quá lớn, model không đọc hết, context đầy
---
Small/old local models have 4K–32K tokens of context (~3–4 characters per token). Input beyond that is cut silently: the model answers from the part it saw. Never paste or read a whole large file.

1. **Measure first**: `wc -c file` / `wc -l file`; tokens ≈ chars / 3.5. Budget for input = context − system prompt − answer (keep ~30% free).
2. **Narrow before reading**: `grep -n`, `search_text`, `semantic_search`, `file_outline`, PDF page ranges. Often only 1–5% of a file matters.
3. **Split on structure**, not fixed size: headings/requirement IDs for specs, functions for code, pages for PDF, time windows for logs, N rows (+ header row repeated) for CSV. Chunk ≈ 25–40% of the context, 5–10% overlap.
4. **Map**: one prompt per chunk with the SAME question and a fixed output format ("list matching items as `id | value | location`; write NONE if nothing"). Keep chunk-local facts with their location (file:line, page).
5. **Reduce**: merge the small per-chunk outputs (dedupe, sort), then answer from the merged notes only. If the notes are still too big, reduce in a tree (pairs of notes).
6. **Verify**: spot-check 2–3 facts against the source by line/page.

Prefer a script for counting, filtering, joining and statistics (exact and fast) and use the model only for understanding text. This extension does steps 3–5 automatically when the chat input is larger than the local model's context.
