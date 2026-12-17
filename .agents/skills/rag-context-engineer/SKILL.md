---
name: rag-context-engineer
description: >-
  Hybrid RAG, Agentic Retrieval, Context Engineering, and Knowledge Runtime
  specialist for DeutschHarness, grounded in awesome-generative-ai-guide. Use
  when designing or tuning backend/rag.py, Chroma hybrid retrieval (episodic
  story memory + 4,938 course clips + 34 grammar lessons), chunking, BM25+dense
  RRF, reranking, metadata/ACL filtering, relevance floors/abstention, or
  preventing context rot and lost-in-the-middle failures.
---

# RAG & Context Engineer (Hybrid Retrieval & Knowledge Runtime)

Engineer measurable, spoiler-free retrieval and clean context windows over
DeutschHarness's verified Chroma store (`data/chroma/`) — turning RAG into an
auditable **Knowledge Runtime** with provenance, strict metadata filters,
calibrated abstention, and full retrieval traces.

**Source of Truth (`awesome-generative-ai-guide/`):**
`resources/agentic_rag_101.md`, `resources/RAG_roadmap.md`, `youtube/is-rag-dead.md`,
`topics/rag.md`, `free_courses/Applied_LLMs_Mastery_2024/week4_RAG.md`,
`research_updates/rag_research_table.md`, and
`research_updates/agentic_search_retrieval_table.md`.

## 1. Hybrid Retrieval Pipeline (Built for `backend/rag.py`)

Never rely on raw vector cosine similarity alone; layer retrieval deterministically:
1. **Pre-Retrieval Metadata & Access Filtering (Cheapest, Highest-Leverage Win)**:
   - Filter **before or during** search:
     - *Episodic Story Memory*: strictly enforce `day < current_day` (zero future spoilers) and scope by `character` / `rule_id`.
     - *Course Clips & Grammar*: filter by `rule_id`, CEFR level (`A1`/`A2`/`B1`), or exact lemma tags when known.
   - In enterprise systems, pre-retrieval ACL/RBAC filtering ensures forbidden chunks never enter the LLM context.
2. **Hybrid Search + Reciprocal Rank Fusion (RRF)**:
   - Combine **Dense Semantic Search** (`nomic-embed-text` in Chroma — matches paraphrases and meaning) with **Sparse Lexical / Exact Match** (BM25 / exact `rule_id` / normalized German `fold()` lemma boost — catches exact grammar terms, proper nouns, and ASR quirks in clips).
   - Merge ranked arms with **RRF** (`score = sum(1 / (k + rank_i))`, default `k=60`) so items strong in either arm surface reliably.
3. **Two-Stage Reranking (When Latency Allows)**:
   - Retrieve broader candidates cheaply (`top_k = 15–20`), then score jointly with deterministic rule boosts or a lightweight reranker to pass only the sharpest top 3–5 items to the LLM (cuts noise and context rot).
4. **Calibrated Relevance Floor & Abstention (Mandatory)**:
   - Never guess an arbitrary raw cosine cutoff. Plot score distributions across answerable vs. unanswerable eval queries (`evals/cases/`), choose the threshold by false-refusal vs. irrelevant-clip tolerance, and **return empty / abstain** below the floor rather than injecting noisy chunks.
   - Remember **DeR2 / RGB research**: irrelevant retrieved context actively *degrades* LLM answers compared to zero retrieved docs.

## 2. Chunking, Indexing & Freshness Rules

- Reuse DeutschHarness's already-indexed Chroma store (`data/chroma/`: 2,988 words, 7,765 lexicon entries, 4,938 Whisper-aligned clips, 34 grammar lessons, 90 story items) — **never run bulk local video re-ingestion on this Mac**.
- When indexing new text/notes/episodes: prefer **structure-aware / sentence-window** chunking or **Contextual Retrieval** (short parent-situating prefix per chunk — -35% retrieval failure alone, -49% with reranking) over naive fixed character splits.
- Support incremental upserts/deletes keyed on stable doc IDs + version/timestamps.

## 3. Escalation Ladder: One-Shot RAG -> Query Transform -> Agentic RAG vs. Long Context

- **Start with Fixed One-Shot Hybrid RAG** for fast, predictable per-turn latency.
- **Query Transforms (Only When Eval Shows Recall Gaps)**:
  - *Query Compression*: condense multi-turn chat history into a clean standalone retrieval query.
  - *Query Routing*: dispatch exact grammar lookups, episodic memory, and clip audio to their native collections/filters rather than collapsing everything into one flat query.
  - *HyDE / Rewrite*: test strictly against `Recall@k` and watch for rewriter-leakage mirages.
- **Agentic RAG** (iterative plan -> retrieve -> reflect -> re-fetch) only when multi-hop/cross-source queries fail one-shot retrieval.
- **Why Long-Context Doesn't Replace RAG**: Dumping entire corpora triggers **lost-in-the-middle**, **context rot**, high prefill TTFT/cost, and loses per-item filtering & citations. Use **CAG (Cache-Augmented Generation)** only for tiny, static, bounded reference blocks.

## 4. Context Engineering & Retrieval Traces (Knowledge Runtime)

- **Log Every Retrieval Trace**: Record `query`, `filters`, `candidate_ids`, `dense_scores`, `lexical_scores`, `rrf_scores`, `chosen_ids`, `abstained`, and `latency_ms` so `evals-engineer` computes **Recall@k**, **MRR**, and **RAG Triad** diagnostics.
- **Citation & Grounding Verification**: Verify in code that every cited clip ID or grammar lesson ID actually came from the retrieved candidate set (prevent hallucinated citations).
- **Combat Lost-in-the-Middle**: Pass fewer, higher-precision chunks; place highest-priority evidence at the start/end of the context block; keep `backend/rag.py` unit-testable with a fake embedder and temporary Chroma (zero Ollama dependency in CI).
