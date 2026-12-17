"""Phase 4 Architectural Contracts: Hybrid RAG Knowledge Runtime (Dense + BM25 + RRF).

Implementation Status: ARCHITECTURAL INTERFACE SCAFFOLD (ready for Mahi to implement).

TODO(mahi) — Phase 4 Implementation Checklist:
1. Implement `OllamaEmbedder` (`nomic-embed-text`, 768-d) + `FakeEmbedder` for offline CI tests.
2. Implement `HybridRetriever` combining:
   - Strict pre-retrieval metadata filter (`mission_order < current_mission_order`, zero spoilers!).
   - Dense Chroma cosine search (768-d) + BM25 / exact `rule_id` / `fold()` lemma lexical score.
   - Reciprocal Rank Fusion (RRF, `k = 60`).
3. Implement calibrated relevance floor & clean abstention (return empty rather than noisy chunks).
4. Implement citation verification asserting every cited clip/lesson ID came from retrieved hits,
   and emit structured `RetrievalTrace` objects for every query.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True)
class RetrievalCandidate:
    """Single retrieved knowledge unit with hybrid fusion breakdown."""

    record_id: str
    collection: str
    document: str
    dense_rank: int | None
    lexical_rank: int | None
    rrf_score: float
    metadata: dict[str, str | int | float | bool]


@dataclass(frozen=True)
class RetrievalTrace:
    """Auditable retrieval trace used by telemetry, debugging, and RAG evals."""

    query: str
    collection: str
    filters_applied: dict[str, object]
    candidates: tuple[RetrievalCandidate, ...]
    abstained: bool
    relevance_floor: float
    latency_ms: int


class EmbedderProtocol(Protocol):
    """768-d local embedding adapter (`nomic-embed-text` via Ollama or offline fake)."""

    @property
    def dim(self) -> int: ...
    def embed(self, text: str) -> tuple[float, ...]: ...


class HybridRetrieverProtocol(Protocol):
    """Auditable Hybrid RAG engine over Store (never imports chromadb directly)."""

    def retrieve_episodic_memory(
        self,
        *,
        query: str,
        current_mission_order: int,
        npc_name: str | None = None,
        top_k: int = 5,
    ) -> RetrievalTrace: ...

    def retrieve_clips_for_rule(
        self,
        *,
        rule_id: str,
        phrase: str,
        top_k: int = 3,
    ) -> RetrievalTrace: ...

    def retrieve_grammar_tricks(
        self,
        *,
        query: str,
        cefr_ceiling: str,
        top_k: int = 5,
    ) -> RetrievalTrace: ...

    def verify_citations(
        self,
        cited_ids: Sequence[str],
        trace: RetrievalTrace,
    ) -> tuple[bool, tuple[str, ...]]: ...
