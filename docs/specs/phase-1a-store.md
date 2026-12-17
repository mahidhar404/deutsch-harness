# Spec: Phase 1A — Single Chroma Gateway (`backend/store.py`)

> **Status:** Awaiting Mahi's explicit confirmation on Section 4 decisions before coding.
> **Orchestrator Mode:** `LOOP_TRAINING_MODE: ON` (`.agents/skills/phase-loop-orchestrator/SKILL.md`)

---

## 1. Real Goal & Decision It Drives (Karpathy Layer 1)

Every downstream layer of DeutschHarness — FSRS-5 event replay (`events.py`), B1 syllabus checking (`lexicon.py`), Hybrid RAG (`rag.py`), live telemetry (`service.py`), and Evals (`evals/`) — reads and writes ChromaDB (`data/chroma/`).

**The decision this slice protects:** Guarantee structurally (in code, not comments) that **no module can accidentally overwrite, delete, or silently corrupt Mahi's append-only learning history**, while giving all backend modules one clean, typed, offline-testable gateway to the 10 verified Chroma collections (all 768-dimensional from `nomic-embed-text`).

---

## 2. Observed Real Data Contract (`data/chroma/` Inspected Live)

| Kind | Collection | Existing Rows | Dim | Observed ID Format | Observed Metadata Keys | Allowed Operations |
|---|---|---:|---:|---|---|---|
| **Content (Mutable)** | `words` | 2,988 | 768 | `word:1` | `cefr, gender, gloss_en, item_type, lemma, pos, source, sql_id` | `get`, `list_records`, `query`, `put`, `delete` |
| **Content (Mutable)** | `lexicon` | 7,765 | 768 | `form:ab` | `cefr, source` | `get`, `list_records`, `query`, `put`, `delete` |
| **Content (Mutable)** | `clips` | 4,938 | 768 | `clip:1` | `end_s, exam, path, seconds, source, sql_id, start_s` | `get`, `list_records`, `query`, `put`, `delete` |
| **Content (Mutable)** | `grammar` | 34 | 768 | `grammar:1` | `cefr, description_en, name, rank, sql_id` | `get`, `list_records`, `query`, `put`, `delete` |
| **Content (Mutable)** | `exercises` | 71 | 768 | `exercise:1` | `body, created_at, generated_by, item_ids, module, old_day, prompt, reference_answer, source, sql_id, task_type, teil, validated` | `get`, `list_records`, `query`, `put`, `delete` |
| **Content (Mutable)** | `story` | 90 | 768 | `bible` / day IDs | `at, json, kind` | `get`, `list_records`, `query`, `put`, `delete` |
| **History (Append-Only)** | `events` | 113 | 768 | `event:000000001` | `kind, payload, seq, ts` | `get`, `list_records`, `query`, **`append` ONLY**, `next_seq` |
| **History (Append-Only)** | `memory` | 297 | 768 | `old:event:1` | `era, kind, payload, seq, ts, type` | `get`, `list_records`, `query`, **`append` ONLY** |
| **History (Append-Only)** | `story_runs` | 93 | 768 | `bible:<iso>` | `json, kind` | `get`, `list_records`, `query`, **`append` ONLY** |
| **History (Append-Only)** | `model_calls` | 83 | 768 | `call:000000001` | `attempts, error, input_tokens, latency_ms, model, output, output_tokens, passed, prompt, provider, seq, task, ts` | `get`, `list_records`, `query`, **`append` ONLY**, `next_seq` |

---

## 3. Target Module Contract & Boundaries

- **Single file**: `backend/store.py` (<= 250 lines, McCabe <= 10 per function).
- **Zero network / zero LLM imports**: Pure ChromaDB + stdlib (`collections.abc`, `dataclasses`, `pathlib`, `typing`).
- **Core types & constants (written once)**:
  - `EMBEDDING_DIM = 768` (matches `nomic-embed-text` across all 10 existing Chroma collections).
  - `ZERO_EMBEDDING: tuple[float, ...] = (0.0,) * EMBEDDING_DIM` — passed explicitly to Chroma whenever `record.embedding is None` so ChromaDB 1.5.9's default ONNX embedder (`all-MiniLM-L6-v2`, 384-d) **never runs offline** and never violates the 768-d schema.
  - `CONTENT_COLLECTIONS: frozenset[str]` (`words`, `lexicon`, `clips`, `grammar`, `exercises`, `story`).
  - `HISTORY_COLLECTIONS: frozenset[str]` (`events`, `memory`, `story_runs`, `model_calls`).
  - `SEQUENCED_COLLECTIONS: frozenset[str]` (`events`, `model_calls`).
  - `ALLOWED_COLLECTIONS = CONTENT_COLLECTIONS | HISTORY_COLLECTIONS`.
  - `Metadata = dict[str, str | int | float | bool]`.
  - Loud typed exceptions (never swallowed): `StoreError`, `AppendOnlyViolationError(StoreError)`, `DuplicateRecordError(StoreError)`, `UnknownCollectionError(StoreError)`.
  - `@dataclass(frozen=True) class Record`: `id: str`, `document: str`, `metadata: Metadata`, `embedding: tuple[float, ...] | None = None`.
- **`class Store`** (holds private `_client: chromadb.ClientAPI`, constructed from `Settings` or explicit `chroma_dir: Path`):
  - **Allowlist-first invariant**: Every method validates `collection in ALLOWED_COLLECTIONS` (raising `UnknownCollectionError`) and write-mode permissions **before** checking empty inputs or touching `get_or_create_collection`.
  - **Dimension invariant**: Any supplied `embedding` (on `put`, `append`, or `query`) must have `len(embedding) == EMBEDDING_DIM`, else raise `ValueError`.
  - `count(collection: str) -> int`
  - `get(collection: str, ids: Sequence[str], *, where: dict[str, Any] | None = None) -> list[Record]` — returns `[]` immediately when `ids` is empty (after allowlist check; avoids ChromaDB 1.5.9 `ValueError` on empty IDs).
  - `list_records(collection: str, *, where: dict[str, Any] | None = None, limit: int | None = None, offset: int | None = None) -> list[Record]` — full/filtered scans needed by `events.py` replay and `lexicon.py`.
  - `query(collection: str, query_embedding: Sequence[float], *, n_results: int = 5, where: dict[str, Any] | None = None) -> list[tuple[Record, float]]` — singular 768-d query vector; raises `ValueError` if `n_results <= 0` or `len(query_embedding) != EMBEDDING_DIM`; returns `(Record, distance)` sorted by Chroma distance (**lower = closer**).
  - `put(collection: str, records: Sequence[Record]) -> None` — raises `AppendOnlyViolationError` if `collection in HISTORY_COLLECTIONS`; normalizes empty `metadata={}` safely for Chroma (`None` when empty); substitutes `ZERO_EMBEDDING` when `record.embedding is None`; no-op if `records` is empty (after allowlist + append-only checks).
  - `delete(collection: str, ids: Sequence[str]) -> None` — raises `AppendOnlyViolationError` if `collection in HISTORY_COLLECTIONS`; no-op if `ids` is empty (after allowlist + append-only checks).
  - `append(collection: str, record: Record, *, idempotent: bool = False) -> bool` — raises `ValueError` if `collection not in HISTORY_COLLECTIONS`; substitutes `ZERO_EMBEDDING` when `record.embedding is None` and validates `EMBEDDING_DIM` when supplied. Checks existing record by `record.id`:
    - If absent: inserts and returns `True`.
    - If present and `idempotent=False`: raises `DuplicateRecordError`.
    - If present and `idempotent=True`: compares **`(existing.document, existing.metadata) == (record.document, record.metadata)`** (ignoring stored placeholder/embedding when `record.embedding is None`). Returns `False` (safe no-op) if equal; raises `AppendOnlyViolationError` if payload differs!
  - `next_seq(collection: str) -> int` — raises `ValueError` if `collection not in SEQUENCED_COLLECTIONS`. Returns `1` on an empty collection, otherwise `max(int(r.metadata["seq"])) + 1`. Documented single-process local assumption (single learner on one Mac).
- **Explicitly Out of Scope for Phase 1A**: FSRS math (`fsrs.py`), event projection replay (`events.py`), embeddings/Ollama calls (`rag.py`), or touching real `data/chroma/` in tests.

---

## 4. Explicit Decisions for Mahi to Confirm Before Coding

1. **Idempotent `append()` semantics**: Default raises `DuplicateRecordError` on duplicate ID; opt-in `idempotent=True` checks `(document, metadata)` equality -> returns `False` on identical replay and raises `AppendOnlyViolationError` if the same ID carries different data. **Confirm?**
2. **Offline 768-d zero-vector placeholder for `embedding=None`**: For non-semantic writes (e.g., pure structured events/telemetry when no embedder ran), pass `(0.0,) * 768` explicitly so ChromaDB 1.5.9 never attempts an offline ONNX download or mismatches our 768-d collections. **Confirm?**
3. **Hash-chain placement & AST Single-Gateway Guard**: Keep `store.py` focused strictly on collection storage + append-only enforcement (putting SHA-256 hash-chain verification in `backend/events.py` in Phase 1C), AND add `backend/tests/test_boundaries.py` asserting that no module in `backend/` except `store.py` and `smoke.py` imports `chromadb` directly and `store.py` imports zero network/LLM libraries. **Confirm?**

---

## 5. 3-Layer Verification Funnel

### Layer 1 — Deterministic Pass/Fail Checks (Zero Judgment)
- `uv run pytest backend/tests/test_store.py backend/tests/test_boundaries.py` passes offline against `conftest.py`'s `isolated_chroma`:
  - `put()` and `delete()` (even with empty lists!) on every `HISTORY_COLLECTIONS` member raise `AppendOnlyViolationError`.
  - `append()` on any `CONTENT_COLLECTIONS` member raises `ValueError`.
  - Unknown collection name raises `UnknownCollectionError` without creating any collection in Chroma.
  - `put()` and `append()` with `embedding=None` succeed completely offline (zero ONNX download), round-trip cleanly, and wrong-dimension embeddings raise `ValueError`.
  - `get(collection, ids=[])` returns `[]` cleanly after allowlist check; `query()` validates `n_results > 0` and `len(query_embedding) == 768`, returning `(Record, distance)` closest-first.
  - `append()` handles new insert (`True`), duplicate default (`DuplicateRecordError`), `idempotent=True` identical replay (`False`), and `idempotent=True` mutated payload (`AppendOnlyViolationError`).
  - `list_records()` filters via `where` and returns all records; empty `metadata={}` round-trips cleanly.
  - `next_seq()` returns `1` on empty `events`/`model_calls`, increments monotonically, and raises `ValueError` on `story_runs` or `CONTENT_COLLECTIONS`.
  - AST boundary test verifies `chromadb` is imported only in `store.py` and `smoke.py`, and `store.py` imports zero network/LLM libraries.
- Full `make check` green (`ruff format --check`, `ruff check`, `pyright`, `pytest --cov >= 80%`) + `make smoke` green against real `data/chroma/` (read-only).

### Layer 2 — Fresh-Context AI Judge (Separate Subagent, Score >= 8/10)
- Fresh-context `research` subagent loads `.agents/skills/code-reviewer/SKILL.md` + `.agents/skills/ai-security-guardrails/SKILL.md`, inspects `docs/specs/phase-1a-store.md`, `backend/store.py`, and tests with zero drafting context, reports **Blockers** (must be 0) and **Suggestions**, and scores `1–10`.

### Layer 3 — Human Taste & Ownership (Mahi)
- Read Chapter 1 in `docs/STUDY_GUIDE.md` + new terms in `docs/CONCEPTS_TRACKER.md`.
- Complete FDE code-reading drill on `backend/store.py`, Day 1 explain-back in `docs/LEARNING.md`, and approve initial commit/push.
