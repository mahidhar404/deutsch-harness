"""Offline deterministic unit & invariant tests for backend/store.py."""

from __future__ import annotations

from pathlib import Path

import pytest

from backend.store import (
    CONTENT_COLLECTIONS,
    EMBEDDING_DIM,
    HISTORY_COLLECTIONS,
    AppendOnlyViolationError,
    DuplicateRecordError,
    Record,
    Store,
    UnknownCollectionError,
)


def test_unknown_collection_raises_without_creating(isolated_chroma: Path) -> None:
    store = Store(isolated_chroma)
    with pytest.raises(UnknownCollectionError):
        store.count("evil_collection")
    with pytest.raises(UnknownCollectionError):
        store.put("evil_collection", [])
    with pytest.raises(UnknownCollectionError):
        store.get("evil_collection", [])


@pytest.mark.parametrize("collection", sorted(HISTORY_COLLECTIONS))
def test_history_collections_reject_put_and_delete_even_when_empty(
    isolated_chroma: Path,
    collection: str,
) -> None:
    store = Store(isolated_chroma)
    with pytest.raises(AppendOnlyViolationError):
        store.put(collection, [])
    with pytest.raises(AppendOnlyViolationError):
        store.delete(collection, [])


@pytest.mark.parametrize("collection", sorted(CONTENT_COLLECTIONS))
def test_content_collections_reject_append(isolated_chroma: Path, collection: str) -> None:
    store = Store(isolated_chroma)
    rec = Record(id="x:1", document="der Bus", metadata={"cefr": "A1"})
    with pytest.raises(ValueError, match="history collections"):
        store.append(collection, rec)


def test_put_get_list_delete_and_offline_zero_vector(isolated_chroma: Path) -> None:
    store = Store(isolated_chroma)
    rec1 = Record(id="word:1", document="die Kaution", metadata={"cefr": "B1", "lemma": "Kaution"})
    rec2 = Record(id="word:2", document="der Bus", metadata={})
    store.put("words", [rec1, rec2])

    assert store.count("words") == 2
    assert store.get("words", []) == []
    fetched = store.get("words", ["word:1"])
    assert len(fetched) == 1
    assert fetched[0].document == "die Kaution"
    assert fetched[0].metadata["cefr"] == "B1"

    filtered = store.list_records("words", where={"cefr": "B1"})
    assert [r.id for r in filtered] == ["word:1"]

    store.delete("words", ["word:2"])
    assert store.count("words") == 1


def test_embedding_dimension_validation_and_query_ordering(isolated_chroma: Path) -> None:
    store = Store(isolated_chroma)
    bad_vec = (0.1,) * 384
    with pytest.raises(ValueError, match="768-d"):
        store.put("words", [Record(id="w:bad", document="x", metadata={}, embedding=bad_vec)])

    vec_a = (1.0,) + (0.0,) * (EMBEDDING_DIM - 1)
    vec_b = (0.0, 1.0) + (0.0,) * (EMBEDDING_DIM - 2)
    store.put(
        "words",
        [
            Record(id="w:a", document="Bus", metadata={"cefr": "A1"}, embedding=vec_a),
            Record(id="w:b", document="Miete", metadata={"cefr": "A2"}, embedding=vec_b),
        ],
    )

    hits = store.query("words", vec_a, n_results=2)
    assert [r.id for r, _ in hits] == ["w:a", "w:b"]
    assert hits[0][1] <= hits[1][1]

    with pytest.raises(ValueError, match="n_results"):
        store.query("words", vec_a, n_results=0)
    with pytest.raises(ValueError, match="768-d"):
        store.query("words", bad_vec, n_results=2)


def test_append_duplicate_and_idempotent_semantics(isolated_chroma: Path) -> None:
    store = Store(isolated_chroma)
    rec = Record(id="event:000000001", document="TurnLogged", metadata={"seq": 1, "kind": "Turn"})
    assert store.append("events", rec) is True

    with pytest.raises(DuplicateRecordError):
        store.append("events", rec)

    # Identical payload with idempotent=True is a clean no-op (False)
    assert store.append("events", rec, idempotent=True) is False

    # Mutated payload with same ID raises AppendOnlyViolationError
    tampered = Record(
        id="event:000000001",
        document="TurnLogged:MUTATED",
        metadata={"seq": 1, "kind": "Turn"},
    )
    with pytest.raises(AppendOnlyViolationError):
        store.append("events", tampered, idempotent=True)


def test_next_seq_monotonic_and_guarded(isolated_chroma: Path) -> None:
    store = Store(isolated_chroma)
    assert store.next_seq("events") == 1
    assert store.next_seq("model_calls") == 1

    store.append("events", Record(id="event:1", document="a", metadata={"seq": 1}))
    store.append("events", Record(id="event:2", document="b", metadata={"seq": 2}))
    assert store.next_seq("events") == 3

    with pytest.raises(ValueError, match="sequenced collections"):
        store.next_seq("story_runs")
    with pytest.raises(ValueError, match="sequenced collections"):
        store.next_seq("words")
