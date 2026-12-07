### Minimal local RAG in Python (Ollama + numpy, no server)
```python
import json, hashlib, pathlib, numpy as np, requests
OLLAMA = "http://localhost:11434"; MODEL = "nomic-embed-text"

def embed(texts):  # batch; Ollama >= 0.3 /api/embed
    r = requests.post(f"{OLLAMA}/api/embed", json={"model": MODEL, "input": texts}, timeout=600)
    v = np.array(r.json()["embeddings"], dtype=np.float32)
    return v / np.linalg.norm(v, axis=1, keepdims=True)

def chunks(text, size=1800, overlap=200):  # ~450 tokens
    paras, cur, out = text.split("\n\n"), "", []
    for p in paras:
        if len(cur) + len(p) > size and cur:
            out.append(cur); cur = cur[-overlap:]
        cur += p + "\n\n"
    if cur.strip(): out.append(cur)
    return out

def build(paths, index="index.npz"):
    meta, texts = [], []
    for path in paths:
        for i, c in enumerate(chunks(pathlib.Path(path).read_text(errors="ignore"))):
            meta.append({"source": str(path), "chunk": i}); texts.append(c)
    vecs = np.vstack([embed(texts[i:i+32]) for i in range(0, len(texts), 32)])
    np.savez(index, vecs=vecs, meta=json.dumps(meta), texts=json.dumps(texts), model=MODEL)

def search(q, index="index.npz", k=5):
    d = np.load(index); vecs = d["vecs"]; texts = json.loads(str(d["texts"])); meta = json.loads(str(d["meta"]))
    s = vecs @ embed([q])[0]
    return [(float(s[i]), meta[i], texts[i]) for i in np.argsort(-s)[:k]]
```
nomic-embed-text works better with task prefixes: `search_document: ...` for chunks, `search_query: ...` for queries.

### BM25 + RRF (hybrid) without a library
```python
import math, re, collections
def tok(s): return re.findall(r"[a-z0-9_]+", s.lower())
class BM25:
    def __init__(self, docs, k1=1.5, b=0.75):
        self.d = [tok(x) for x in docs]; self.avg = sum(map(len, self.d)) / len(self.d)
        self.df = collections.Counter(w for doc in self.d for w in set(doc)); self.k1, self.b, self.N = k1, b, len(docs)
    def scores(self, q):
        out = []
        for doc in self.d:
            tf = collections.Counter(doc); s = 0.0
            for w in tok(q):
                if w in tf:
                    idf = math.log(1 + (self.N - self.df[w] + .5) / (self.df[w] + .5))
                    s += idf * tf[w] * (self.k1 + 1) / (tf[w] + self.k1 * (1 - self.b + self.b * len(doc) / self.avg))
            out.append(s)
        return out
def rrf(*rankings, k=60):  # each ranking = list of doc ids, best first
    sc = collections.defaultdict(float)
    for r in rankings:
        for rank, i in enumerate(r): sc[i] += 1 / (k + rank + 1)
    return sorted(sc, key=sc.get, reverse=True)
```

### Chunking documents with structure
- Standards/specs (ISO, AUTOSAR SWS, datasheets): split on numbered headings `^\d+(\.\d+)*\s` and requirement IDs (`[SWS_\w+_\d+]`, `REQ-\d+`); one requirement = one chunk when possible; keep the heading path in the chunk text.
- Datasheets: register tables → one chunk per register (name, address, fields).
- Markdown: split on `#`/`##`; code blocks stay whole.
- Code: use the file outline (function start lines) as boundaries; include the file path and class name in the chunk header.

### Evaluation file (`rag_eval.jsonl`)
```json
{"q": "What is the default timeout of the UDS P2 server?", "expect_source": "docs/uds_spec.pdf", "expect_page": 42}
```
Script: for each line run `search(q, k=5)`, count hits where source (and page) match → recall@5; print the misses to see why (wrong chunking? missing keyword? needs reranking?).

### Choosing an embedding model (local)
| Model (Ollama) | Dim | Languages | Notes |
|---|---|---|---|
| nomic-embed-text | 768 | English | small (~270 MB), fast, 8K context; use task prefixes |
| mxbai-embed-large | 1024 | English | stronger English retrieval, slower |
| bge-m3 | 1024 | 100+ incl. Vietnamese | good default for VI/EN mixed documents |
| qwen3-embedding (0.6b/4b/8b) | 1024+ | multilingual | strong; 0.6b is light enough to run beside a chat model |
Pick by measuring recall@5 on your own eval file, not by leaderboard.

### Vector store choice
- Up to ~100k chunks: numpy / JSON file / SQLite blob — brute-force cosine is milliseconds.
- `sqlite-vec` (single file, SQL filters), LanceDB (embedded, columnar), Chroma (simple API), FAISS (fast ANN, no metadata), Qdrant/pgvector (server, multi-user).
- Always store: chunk text, source, location (page/line), file hash, embedding model name.
