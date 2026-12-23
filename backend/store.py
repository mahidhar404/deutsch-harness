"""Single ChromaDB storage gateway with structural append-only enforcement."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import chromadb

from backend.config import Settings

EMBEDDING_DIM = 768
ZERO_EMBEDDING: tuple[float, ...] = (0.0,) * EMBEDDING_DIM
_BATCH_SIZE = 1000

CONTENT_COLLECTIONS: frozenset[str] = frozenset(
    {"words", "lexicon", "clips", "grammar", "exercises", "story"}
)
HISTORY_COLLECTIONS: frozenset[str] = frozenset(
    {"events", "memory", "story_runs", "model_calls", "insight_views"}
)
SEQUENCED_COLLECTIONS: frozenset[str] = frozenset({"events", "model_calls"})
ALLOWED_COLLECTIONS: frozenset[str] = CONTENT_COLLECTIONS | HISTORY_COLLECTIONS

MetadataValue = str | int | float | bool
Metadata = dict[str, MetadataValue]


class StoreError(Exception):
    """Base error for Chroma storage invariant violations."""


class UnknownCollectionError(StoreError):
    """Raised when accessing a collection outside ALLOWED_COLLECTIONS."""


class AppendOnlyViolationError(StoreError):
    """Raised on forbidden mutation or deletion of an append-only history collection."""


class DuplicateRecordError(StoreError):
    """Raised when appending an already-existing record ID without idempotent=True."""


@dataclass(frozen=True)
class Record:
    """Typed storage record for both content and append-only history collections."""

    id: str
    document: str
    metadata: Metadata
    embedding: tuple[float, ...] | None = None


def _normalize_metadata(raw: Any) -> Metadata:
    if not isinstance(raw, dict):
        return {}
    clean: Metadata = {}
    for key, val in raw.items():
        if isinstance(val, (str, int, float, bool)):
            clean[str(key)] = val
    return clean


def _to_chroma_meta(meta: Metadata) -> dict[str, Any] | None:
    return dict(meta) if meta else None


def _validate_embedding(embedding: Sequence[float] | None) -> list[float]:
    if embedding is None:
        return list(ZERO_EMBEDDING)
    if len(embedding) != EMBEDDING_DIM:
        msg = f"Expected {EMBEDDING_DIM}-d embedding, got {len(embedding)}"
        raise ValueError(msg)
    return [float(x) for x in embedding]


def _unpack_records(payload: Any) -> list[Record]:
    ids: list[str] = list(payload.get("ids") or [])
    docs: list[str] = list(payload.get("documents") or [])
    metas: list[Any] = list(payload.get("metadatas") or [])
    records: list[Record] = []
    for idx, rec_id in enumerate(ids):
        doc = docs[idx] if idx < len(docs) and docs[idx] is not None else ""
        meta = _normalize_metadata(metas[idx] if idx < len(metas) else None)
        records.append(Record(id=rec_id, document=doc, metadata=meta))
    return records


class Store:
    """Single authorized ChromaDB gateway for DeutschHarness."""

    def __init__(self, chroma_dir: Path | None = None) -> None:
        resolved = chroma_dir if chroma_dir is not None else Settings.from_env().chroma_dir
        resolved.mkdir(parents=True, exist_ok=True)
        self._chroma_dir = resolved
        self._client = chromadb.PersistentClient(path=str(resolved))

    @property
    def chroma_dir(self) -> Path:
        return self._chroma_dir

    def _require_allowed(self, collection: str) -> None:
        if collection not in ALLOWED_COLLECTIONS:
            msg = f"Collection '{collection}' is not in ALLOWED_COLLECTIONS"
            raise UnknownCollectionError(msg)

    def _collection(self, name: str) -> Any:
        self._require_allowed(name)
        return self._client.get_or_create_collection(name=name)

    def count(self, collection: str) -> int:
        return int(self._collection(collection).count())

    def get(
        self,
        collection: str,
        ids: Sequence[str],
        *,
        where: dict[str, Any] | None = None,
    ) -> list[Record]:
        self._require_allowed(collection)
        if not ids:
            return []
        col = self._collection(collection)
        kwargs: dict[str, Any] = {"ids": list(ids), "include": ["documents", "metadatas"]}
        if where is not None:
            kwargs["where"] = where
        return _unpack_records(col.get(**kwargs))

    def list_records(
        self,
        collection: str,
        *,
        where: dict[str, Any] | None = None,
        limit: int | None = None,
        offset: int | None = None,
    ) -> list[Record]:
        col = self._collection(collection)
        kwargs: dict[str, Any] = {"include": ["documents", "metadatas"]}
        if where is not None:
            kwargs["where"] = where
        if limit is not None:
            kwargs["limit"] = limit
        if offset is not None:
            kwargs["offset"] = offset
        return _unpack_records(col.get(**kwargs))

    def query(
        self,
        collection: str,
        query_embedding: Sequence[float],
        *,
        n_results: int = 5,
        where: dict[str, Any] | None = None,
    ) -> list[tuple[Record, float]]:
        self._require_allowed(collection)
        if n_results <= 0:
            msg = f"n_results must be > 0, got {n_results}"
            raise ValueError(msg)
        vec = _validate_embedding(query_embedding)
        col = self._collection(collection)
        total = int(col.count())
        if total == 0:
            return []
        kwargs: dict[str, Any] = {
            "query_embeddings": [vec],
            "n_results": min(n_results, total),
            "include": ["documents", "metadatas", "distances"],
        }
        if where is not None:
            kwargs["where"] = where
        raw = col.query(**kwargs)
        ids = (raw.get("ids") or [[]])[0]
        docs = (raw.get("documents") or [[]])[0]
        metas = (raw.get("metadatas") or [[]])[0]
        dists = (raw.get("distances") or [[]])[0]
        results: list[tuple[Record, float]] = []
        for idx, rec_id in enumerate(ids):
            rec = Record(
                id=rec_id,
                document=docs[idx] if idx < len(docs) and docs[idx] is not None else "",
                metadata=_normalize_metadata(metas[idx] if idx < len(metas) else None),
            )
            dist = float(dists[idx]) if idx < len(dists) else 0.0
            results.append((rec, dist))
        results.sort(key=lambda pair: pair[1])
        return results

    def put(self, collection: str, records: Sequence[Record]) -> None:
        self._require_allowed(collection)
        if collection in HISTORY_COLLECTIONS:
            msg = f"Cannot put() into append-only history collection '{collection}'"
            raise AppendOnlyViolationError(msg)
        if not records:
            return
        col = self._collection(collection)
        for start in range(0, len(records), _BATCH_SIZE):
            batch = records[start : start + _BATCH_SIZE]
            ids = [r.id for r in batch]
            docs = [r.document for r in batch]
            embs = [_validate_embedding(r.embedding) for r in batch]
            metas = [_to_chroma_meta(r.metadata) for r in batch]
            if any(m is not None for m in metas):
                normalized_metas = [m if m is not None else {"_empty": True} for m in metas]
                col.upsert(
                    ids=ids,
                    documents=docs,
                    embeddings=embs,
                    metadatas=normalized_metas,
                )
            else:
                col.upsert(ids=ids, documents=docs, embeddings=embs)

    def delete(self, collection: str, ids: Sequence[str]) -> None:
        self._require_allowed(collection)
        if collection in HISTORY_COLLECTIONS:
            msg = f"Cannot delete() from append-only history collection '{collection}'"
            raise AppendOnlyViolationError(msg)
        if not ids:
            return
        self._collection(collection).delete(ids=list(ids))

    def append(self, collection: str, record: Record, *, idempotent: bool = False) -> bool:
        self._require_allowed(collection)
        if collection not in HISTORY_COLLECTIONS:
            msg = f"append() is only allowed on history collections, not '{collection}'"
            raise ValueError(msg)
        emb = _validate_embedding(record.embedding)
        existing = self.get(collection, [record.id])
        if existing:
            if not idempotent:
                msg = f"Record '{record.id}' already exists in '{collection}'"
                raise DuplicateRecordError(msg)
            prev = existing[0]
            if prev.document == record.document and prev.metadata == record.metadata:
                return False
            msg = f"Idempotent append mismatch for '{record.id}' in '{collection}'"
            raise AppendOnlyViolationError(msg)
        col = self._collection(collection)
        meta = _to_chroma_meta(record.metadata)
        if meta is not None:
            col.add(
                ids=[record.id],
                documents=[record.document],
                embeddings=[emb],
                metadatas=[meta],
            )
        else:
            col.add(ids=[record.id], documents=[record.document], embeddings=[emb])
        return True

    def next_seq(self, collection: str) -> int:
        """Return next monotonic sequence number (local single-process learner store)."""
        self._require_allowed(collection)
        if collection not in SEQUENCED_COLLECTIONS:
            msg = f"next_seq() is only valid for sequenced collections, not '{collection}'"
            raise ValueError(msg)
        records = self.list_records(collection)
        if not records:
            return 1
        max_seq = 0
        for rec in records:
            seq_val = rec.metadata.get("seq", 0)
            if isinstance(seq_val, int) and not isinstance(seq_val, bool):
                max_seq = max(max_seq, seq_val)
        return max_seq + 1
