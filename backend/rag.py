"""Phase 4: Auditable Hybrid RAG Knowledge Runtime (768-d Dense + Okapi BM25 + RRF k=60).

INVARIANT:
- NEVER imports `chromadb` directly; reads exclusively through `backend.store.Store`.
- Strictly enforces pre-retrieval `mission_order < current_mission_order` (zero spoilers).
- Abstains cleanly (`abstained=True`, `candidates=()`) below calibrated relevance floor.
"""

from __future__ import annotations

import hashlib
import math
import re
import time
from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any, Protocol

import httpx

from backend.config import DEFAULT_OLLAMA_URL, fold
from backend.store import EMBEDDING_DIM, Record, Store

RRF_K = 60
BM25_K1 = 1.5
BM25_B = 0.75
DEFAULT_RELEVANCE_FLOOR = 0.015
MAX_DENSE_DISTANCE = 0.65
EXACT_RULE_BOOST = 4.0
MIN_TRIGRAM_LEN = 4
CEFR_ORDER: dict[str, int] = {"A1": 1, "A2": 2, "B1": 3, "B2": 4, "C1": 5, "C2": 6}
_TOKEN_RE = re.compile(r"[A-Za-zÄÖÜäöüß0-9_]+")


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


def _tokenize(text: str) -> list[str]:
    return [fold(tok) for tok in _TOKEN_RE.findall(text) if tok]


class FakeEmbedder:
    """Deterministic 768-d bag-of-ngrams hashed embedder for 100% offline CI tests."""

    def __init__(self, dim: int = EMBEDDING_DIM) -> None:
        self._dim = dim

    @property
    def dim(self) -> int:
        return self._dim

    def embed(self, text: str) -> tuple[float, ...]:
        vec = [0.0] * self._dim
        tokens = _tokenize(text)
        if not tokens:
            return tuple(vec)
        features: list[str] = list(tokens)
        for tok in tokens:
            if len(tok) >= MIN_TRIGRAM_LEN:
                features.extend(tok[i : i + 3] for i in range(len(tok) - 2))
        for feat in features:
            digest = hashlib.sha256(feat.encode("utf-8")).digest()
            bucket = int.from_bytes(digest[:4], "big") % self._dim
            sign = 1.0 if (digest[4] & 1) == 0 else -1.0
            vec[bucket] += sign
        norm = math.sqrt(sum(v * v for v in vec))
        if norm <= 0.0:
            return tuple(vec)
        return tuple(round(v / norm, 6) for v in vec)


class OllamaEmbedder:
    """Local 768-d `nomic-embed-text` embedder calling Ollama's HTTP endpoint."""

    def __init__(
        self,
        *,
        base_url: str = DEFAULT_OLLAMA_URL,
        model: str = "nomic-embed-text",
        http_client: httpx.Client | None = None,
        timeout_s: float = 10.0,
    ) -> None:
        self._base_url = base_url.rstrip("/")
        self._model = model
        self._http_client = http_client or httpx.Client()
        self._timeout_s = timeout_s

    @property
    def dim(self) -> int:
        return EMBEDDING_DIM

    def embed(self, text: str) -> tuple[float, ...]:
        url = f"{self._base_url}/api/embeddings"
        try:
            resp = self._http_client.post(
                url,
                json={"model": self._model, "prompt": text},
                timeout=self._timeout_s,
            )
        except httpx.HTTPError as exc:
            msg = f"Ollama embedding request failed: {type(exc).__name__}"
            raise RuntimeError(msg) from exc
        if not resp.is_success:
            msg = f"Ollama embeddings HTTP {resp.status_code}"
            raise RuntimeError(msg)
        data = resp.json()
        raw = data.get("embedding") if isinstance(data, dict) else None
        if not isinstance(raw, list) or len(raw) != EMBEDDING_DIM:
            msg = f"Expected {EMBEDDING_DIM}-d embedding from Ollama"
            raise ValueError(msg)
        return tuple(float(v) for v in raw)


def _bm25_rank(
    query: str,
    records: Sequence[Record],
    *,
    exact_rule_id: str | None = None,
) -> list[tuple[Record, float]]:
    """Compute Okapi BM25 + exact rule_id / metadata lemma boost across records."""
    if not records:
        return []
    q_tokens = _tokenize(query)
    if not q_tokens and not exact_rule_id:
        return []

    docs_tokens: list[list[str]] = []
    df: Counter[str] = Counter()
    for rec in records:
        meta_text = " ".join(str(v) for v in rec.metadata.values() if isinstance(v, str))
        toks = _tokenize(f"{rec.document} {meta_text}")
        docs_tokens.append(toks)
        df.update(set(toks))

    n_docs = len(records)
    avgdl = max(1.0, sum(len(t) for t in docs_tokens) / n_docs)
    rule_folded = fold(exact_rule_id) if exact_rule_id else ""

    scored: list[tuple[Record, float]] = []
    for rec, toks in zip(records, docs_tokens, strict=True):
        tf = Counter(toks)
        dl = len(toks)
        score = 0.0
        for qt in q_tokens:
            freq = tf.get(qt, 0)
            if freq == 0:
                continue
            idf = math.log((n_docs - df[qt] + 0.5) / (df[qt] + 0.5) + 1.0)
            denom = freq + BM25_K1 * (1.0 - BM25_B + BM25_B * (dl / avgdl))
            score += idf * ((freq * (BM25_K1 + 1.0)) / denom)
        if rule_folded:
            rec_rule = fold(
                str(rec.metadata.get("rule_id") or rec.metadata.get("internal_rule_id") or "")
            )
            if rec_rule == rule_folded:
                score += EXACT_RULE_BOOST
        if score > 0.0:
            scored.append((rec, score))

    scored.sort(key=lambda item: (-item[1], item[0].id))
    return scored


def _record_meta(rec: Record) -> dict[str, str | int | float | bool]:
    return {k: v for k, v in rec.metadata.items() if isinstance(v, (str, int, float, bool))}


@dataclass(frozen=True)
class _FusionQuery:
    collection: str
    query: str
    pool: Sequence[Record]
    where: dict[str, Any] | None
    exact_rule_id: str | None
    top_k: int


class HybridRetriever:
    """Hybrid dense + BM25 RRF retriever with pre-filtering, abstention, and citation checks."""

    def __init__(
        self,
        store: Store,
        embedder: EmbedderProtocol | None = None,
        *,
        relevance_floor: float = DEFAULT_RELEVANCE_FLOOR,
        max_dense_distance: float = MAX_DENSE_DISTANCE,
        rrf_k: int = RRF_K,
    ) -> None:
        self._store = store
        self._embedder = embedder or FakeEmbedder()
        self._relevance_floor = relevance_floor
        self._max_dense_distance = max_dense_distance
        self._rrf_k = rrf_k

    def _dense_hits(
        self,
        collection: str,
        query: str,
        *,
        where: dict[str, Any] | None,
        fetch_k: int,
    ) -> dict[str, tuple[int, float, Record]]:
        q_vec = self._embedder.embed(query)
        if not any(abs(v) > 0.0 for v in q_vec):
            return {}
        raw_hits = self._store.query(collection, q_vec, n_results=fetch_k, where=where)
        dense_map: dict[str, tuple[int, float, Record]] = {}
        rank = 0
        for rec, dist in raw_hits:
            if dist <= self._max_dense_distance:
                rank += 1
                dense_map[rec.id] = (rank, dist, rec)
        return dense_map

    def _fuse_candidates(self, fq: _FusionQuery) -> tuple[RetrievalCandidate, ...]:
        if not fq.pool or fq.top_k <= 0:
            return ()
        allowed_ids = {rec.id for rec in fq.pool}
        records_by_id = {rec.id: rec for rec in fq.pool}
        fetch_k = min(len(fq.pool), max(fq.top_k * 4, 15))

        dense_raw = self._dense_hits(fq.collection, fq.query, where=fq.where, fetch_k=fetch_k)
        dense_ranks: dict[str, int] = {}
        rank_counter = 0
        for rec_id in dense_raw:
            if rec_id in allowed_ids:
                rank_counter += 1
                dense_ranks[rec_id] = rank_counter

        bm25_hits = _bm25_rank(fq.query, fq.pool, exact_rule_id=fq.exact_rule_id)
        lexical_ranks = {rec.id: idx for idx, (rec, _) in enumerate(bm25_hits, start=1)}

        candidate_ids = set(dense_ranks) | set(lexical_ranks)
        fused: list[RetrievalCandidate] = []
        for rec_id in candidate_ids:
            d_rank = dense_ranks.get(rec_id)
            l_rank = lexical_ranks.get(rec_id)
            rrf = (1.0 / (self._rrf_k + d_rank) if d_rank is not None else 0.0) + (
                1.0 / (self._rrf_k + l_rank) if l_rank is not None else 0.0
            )
            if rrf < self._relevance_floor:
                continue
            rec = records_by_id[rec_id]
            fused.append(
                RetrievalCandidate(
                    record_id=rec.id,
                    collection=fq.collection,
                    document=rec.document,
                    dense_rank=d_rank,
                    lexical_rank=l_rank,
                    rrf_score=round(rrf, 6),
                    metadata=_record_meta(rec),
                )
            )
        fused.sort(key=lambda c: (-c.rrf_score, c.record_id))
        return tuple(fused[: fq.top_k])

    def retrieve_episodic_memory(
        self,
        *,
        query: str,
        current_mission_order: int,
        npc_name: str | None = None,
        top_k: int = 5,
    ) -> RetrievalTrace:
        """Retrieve strictly past episodic memories (`mission_order < current_mission_order`)."""
        t0 = time.perf_counter()
        where: dict[str, Any] = {"mission_order": {"$lt": current_mission_order}}
        if npc_name:
            where = {
                "$and": [{"mission_order": {"$lt": current_mission_order}}, {"npc_name": npc_name}]
            }

        # Pre-filter in Store AND enforce explicit Python guard (defense-in-depth against spoilers)
        raw_pool = self._store.list_records("memory", where=where)
        safe_pool = [
            rec
            for rec in raw_pool
            if isinstance(rec.metadata.get("mission_order"), int)
            and not isinstance(rec.metadata.get("mission_order"), bool)
            and int(rec.metadata["mission_order"]) < current_mission_order
            and (npc_name is None or str(rec.metadata.get("npc_name", "")) == npc_name)
        ]
        candidates = self._fuse_candidates(
            _FusionQuery(
                collection="memory",
                query=query,
                pool=safe_pool,
                where=where,
                exact_rule_id=None,
                top_k=top_k,
            )
        )
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        filters: dict[str, object] = {"mission_order_lt": current_mission_order}
        if npc_name:
            filters["npc_name"] = npc_name
        return RetrievalTrace(
            query=query,
            collection="memory",
            filters_applied=filters,
            candidates=candidates,
            abstained=len(candidates) == 0,
            relevance_floor=self._relevance_floor,
            latency_ms=elapsed_ms,
        )

    def retrieve_clips_for_rule(
        self,
        *,
        rule_id: str,
        phrase: str,
        top_k: int = 3,
    ) -> RetrievalTrace:
        """Retrieve grounded native audio clips matching a grammar rule and learner phrase."""
        t0 = time.perf_counter()
        query = f"{rule_id} {phrase}".strip()
        pool = self._store.list_records("clips")
        candidates = self._fuse_candidates(
            _FusionQuery(
                collection="clips",
                query=query,
                pool=pool,
                where=None,
                exact_rule_id=rule_id or None,
                top_k=top_k,
            )
        )
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        return RetrievalTrace(
            query=query,
            collection="clips",
            filters_applied={"rule_id": rule_id},
            candidates=candidates,
            abstained=len(candidates) == 0,
            relevance_floor=self._relevance_floor,
            latency_ms=elapsed_ms,
        )

    def retrieve_grammar_tricks(
        self,
        *,
        query: str,
        cefr_ceiling: str,
        top_k: int = 5,
    ) -> RetrievalTrace:
        """Retrieve zero-jargon puzzle tricks filtered strictly to `cefr <= cefr_ceiling`."""
        t0 = time.perf_counter()
        max_ord = CEFR_ORDER.get(cefr_ceiling.upper(), 6)
        allowed_bands = [band for band, rank in CEFR_ORDER.items() if rank <= max_ord]
        where: dict[str, Any] = {"cefr": {"$in": allowed_bands}}
        raw_pool = self._store.list_records("grammar", where=where)
        safe_pool = [
            rec
            for rec in raw_pool
            if CEFR_ORDER.get(str(rec.metadata.get("cefr", "A1")).upper(), 1) <= max_ord
        ]
        candidates = self._fuse_candidates(
            _FusionQuery(
                collection="grammar",
                query=query,
                pool=safe_pool,
                where=where,
                exact_rule_id=None,
                top_k=top_k,
            )
        )
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        return RetrievalTrace(
            query=query,
            collection="grammar",
            filters_applied={"cefr_ceiling": cefr_ceiling, "allowed_bands": allowed_bands},
            candidates=candidates,
            abstained=len(candidates) == 0,
            relevance_floor=self._relevance_floor,
            latency_ms=elapsed_ms,
        )

    def verify_citations(
        self,
        cited_ids: Sequence[str],
        trace: RetrievalTrace,
    ) -> tuple[bool, tuple[str, ...]]:
        """Verify every cited clip/memory/trick ID came from the retrieved trace candidates."""
        retrieved = {c.record_id for c in trace.candidates}
        hallucinated = tuple(cid for cid in cited_ids if cid not in retrieved)
        return len(hallucinated) == 0, hallucinated
