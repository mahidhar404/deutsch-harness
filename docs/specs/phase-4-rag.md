# Spec: Phase 4 — Hybrid RAG Knowledge Runtime (`backend/rag.py`)

> **Branch:** `experiment`
> **Contracts:** `EmbedderProtocol`, `HybridRetrieverProtocol`, `RetrievalCandidate`, `RetrievalTrace`.

## 1. Real Decision & Outcome
- Deliver an auditable, spoiler-free Hybrid RAG engine over `Store` combining **768-d Dense Search (`nomic-embed-text` / `FakeEmbedder`) + Okapi BM25 / exact `rule_id` / `fold()` lexical scoring merged via Reciprocal Rank Fusion (`k = 60`)**.
- Strictly enforce pre-retrieval `mission_order < current_mission_order` filtering (zero future-mission spoilers), calibrated relevance floor abstention (`abstained=True` on out-of-scope queries), and deterministic citation verification (`verify_citations`).

## 2. Verification (`E4.1–E4.5`)
- `E4.1`: 0 leaked memories with `mission_order >= current_mission_order` across 100 adversarial queries.
- `E4.2`: Hybrid RRF `Recall@5 >= 0.85` and beats single-arm MRR on mixed exact-ID + paraphrase queries.
- `E4.3`: >= 95% clean abstention on 20 out-of-domain queries.
- `E4.4`: 100% rejection of hallucinated/unretrieved IDs in `verify_citations()`.
- `E4.5`: p95 < 150 ms with full `RetrievalTrace` metadata on every call.
