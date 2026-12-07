---
name: rag-retrieval
description: Build or improve RAG (retrieval-augmented generation): chunking, embeddings, vector database, hybrid search BM25, reranking, evaluation, semantic search over code and documents; tìm kiếm theo nghĩa, truy xuất tài liệu, vector, embedding
---
RAG = find the few passages that answer a question, then give only those to the model. Retrieval quality decides answer quality: fix retrieval before touching the prompt.

**Pipeline (build it in this order, test each step):**
1. **Load + clean**: PDF → text with page numbers (`pdftotext -layout`, pdfplumber for tables); code → files; drop boilerplate (headers, footers, TOC, license blocks). Keep metadata: `source`, `page`/`line`, `section`, `doc_version`.
2. **Chunk**:
   - Prose/specs: 300–800 tokens, 10–15% overlap, split on headings/paragraphs first, never mid-sentence. Prefix each chunk with its heading path (`ISO 26262-6 > 9.4.2 > Table 10`).
   - Code: split on functions/classes (outline), not fixed size; keep the signature + doc comment with the body; very long functions → windows of ~60 lines.
   - Tables: one row group per chunk with the header row repeated.
3. **Embed**: same model for documents and queries. Local (Ollama): `nomic-embed-text` (English, fast), `bge-m3` or `qwen3-embedding` (multilingual, good for Vietnamese). Normalize vectors; store model name + dimension with the index — changing model means re-embedding everything.
4. **Store**: < 100k chunks → a flat array / JSON / SQLite + numpy cosine is enough. Bigger → `sqlite-vec`, Chroma, LanceDB, FAISS, Qdrant, pgvector.
5. **Retrieve (hybrid)**: run vector search AND keyword search (BM25 / ripgrep) — keyword wins on IDs, error codes, register names, `SWS_Com_00123`, DTCs; vectors win on paraphrases. Merge with Reciprocal Rank Fusion: `score = Σ 1/(60 + rank)`.
6. **Rerank** (optional, top 20 → top 5): cross-encoder (`bge-reranker`) or ask the LLM to score relevance 0–3.
7. **Generate**: put chunks with their `source:page` labels; instruct "answer only from the sources, cite them, say 'not found' otherwise".
8. **Incremental update**: hash each file (mtime+size or sha1); re-chunk/re-embed only changed files; delete chunks of removed files.

**Evaluate before tuning** (20–50 real questions with the expected source): recall@5 (is the right chunk in the top 5?), MRR, then answer faithfulness. Change one knob at a time: chunk size → hybrid on/off → embedding model → reranker.

**Common failures:** chunks too big (diluted vectors) or too small (no context); missing keyword search for exact IDs; mixed embedding models in one index; stale index after edits; no citations so wrong answers cannot be checked; retrieving 20 chunks into a 16K-context local model (use 3–6).

**In this extension:** the agent has `semantic_search` (embedding index of the workspace, needs an Ollama embedding model: `ollama pull nomic-embed-text`). Use it for "where is X handled / which document talks about Y", then `search_text` for exact names, then `read_file` with a line range. Command "AI Router: Build semantic index" (re)builds it.
