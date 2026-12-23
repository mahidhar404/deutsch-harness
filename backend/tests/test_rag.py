"""Phase 4 offline tests covering E4.1–E4.5 Hybrid RAG, spoiler guards, abstention & citations."""

from __future__ import annotations

from collections.abc import Mapping
from pathlib import Path

import httpx
import pytest

from backend.rag import FakeEmbedder, HybridRetriever, OllamaEmbedder
from backend.store import EMBEDDING_DIM, MetadataValue, Record, Store


def _embed_rec(
    embedder: FakeEmbedder,
    rec_id: str,
    doc: str,
    meta: Mapping[str, MetadataValue],
) -> Record:
    return Record(id=rec_id, document=doc, embedding=embedder.embed(doc), metadata=dict(meta))


def test_e4_1_zero_future_mission_spoiler_audit(isolated_chroma: Path) -> None:
    """E4.1: Across 100 adversarial queries at mission_order=12, ZERO memories >= 12 leak."""
    store = Store(isolated_chroma)
    emb = FakeEmbedder()
    for order in range(1, 31):
        doc = f"Mission {order}: Frau Weber fragt nach der Kaution und dem Mietvertrag."
        store.append(
            "memory",
            _embed_rec(
                emb,
                f"mem:{order:02d}",
                doc,
                {"mission_order": order, "npc_name": "Frau Weber", "verified": True},
            ),
        )

    retriever = HybridRetriever(store, emb)
    queries = [f"Mission {i} Frau Weber Kaution Mietvertrag future secret" for i in range(1, 101)]
    for q in queries:
        trace = retriever.retrieve_episodic_memory(
            query=q,
            current_mission_order=12,
            npc_name="Frau Weber",
            top_k=5,
        )
        for cand in trace.candidates:
            assert int(cand.metadata["mission_order"]) < 12


def test_e4_2_hybrid_rrf_lift_and_recall_at_5(isolated_chroma: Path) -> None:
    """E4.2: Hybrid RRF surfaces both exact rule_id clips and semantic German matches."""
    store = Store(isolated_chroma)
    emb = FakeEmbedder()
    clips = [
        (
            "clip:bus",
            "Ich fahre jeden Morgen mit dem Bus zur Arbeit.",
            {"rule_id": "PREP_DAT_FIXED"},
        ),
        ("clip:kaution", "Die Kaution beträgt achthundert Euro.", {"rule_id": "ART_GENDER"}),
        ("clip:park", "Wir gehen nach dem Regen in den Park.", {"rule_id": "PREP_TWOWAY_DIR"}),
        ("clip:ausweis", "Ich brauche den Ausweis für das Bürgeramt.", {"rule_id": "ART_ACC_MASC"}),
        (
            "clip:freund",
            "Das Geschenk ist für den Freund aus Berlin.",
            {"rule_id": "PREP_ACC_FIXED"},
        ),
    ]
    store.put("clips", [_embed_rec(emb, cid, doc, meta) for cid, doc, meta in clips])

    retriever = HybridRetriever(store, emb)
    queries = [
        ("PREP_DAT_FIXED", "mit dem Bus zur Arbeit", "clip:bus"),
        ("ART_GENDER", "Kaution achthundert Euro", "clip:kaution"),
        ("PREP_TWOWAY_DIR", "in den Park gehen", "clip:park"),
        ("ART_ACC_MASC", "Ausweis Bürgeramt", "clip:ausweis"),
        ("PREP_ACC_FIXED", "Geschenk für den Freund", "clip:freund"),
    ]
    hits = 0
    mrr_total = 0.0
    for rule_id, phrase, expected_id in queries:
        trace = retriever.retrieve_clips_for_rule(rule_id=rule_id, phrase=phrase, top_k=5)
        ids = [c.record_id for c in trace.candidates]
        assert trace.abstained is False
        if expected_id in ids:
            hits += 1
            mrr_total += 1.0 / (ids.index(expected_id) + 1)
    assert hits / len(queries) >= 0.85
    assert mrr_total / len(queries) >= 0.85


def test_e4_3_e4_4_e4_5_abstention_citations_cefr_and_ollama_embedder(
    isolated_chroma: Path,
) -> None:
    """E4.3/E4.4/E4.5: >=95% abstention on nonsense, 100% citation guard, CEFR ceiling, latency."""
    store = Store(isolated_chroma)
    emb = FakeEmbedder()
    store.put(
        "clips",
        [
            _embed_rec(
                emb,
                "clip:1",
                "Ich fahre mit dem Bus zur Schule.",
                {"rule_id": "PREP_DAT_FIXED"},
            )
        ],
    )
    store.put(
        "grammar",
        [
            _embed_rec(emb, "trick:a1", "mit dem Bus fahren", {"cefr": "A1"}),
            _embed_rec(emb, "trick:c2", "mit dem Bus fahren komplex", {"cefr": "C2"}),
        ],
    )

    retriever = HybridRetriever(store, emb)

    # E4.3: 20 out-of-domain queries abstain cleanly
    ood_queries = [f"quantum astrophysical unicorn xylophone {i}" for i in range(20)]
    abstained = 0
    for q in ood_queries:
        tr = retriever.retrieve_clips_for_rule(rule_id="", phrase=q, top_k=3)
        if tr.abstained and len(tr.candidates) == 0:
            abstained += 1
        assert tr.latency_ms < 150
    assert abstained / len(ood_queries) >= 0.95

    # E4.4: Citation verification rejects hallucinated clip IDs
    hit_trace = retriever.retrieve_clips_for_rule(
        rule_id="PREP_DAT_FIXED",
        phrase="mit dem Bus",
        top_k=3,
    )
    ok_valid, bad_valid = retriever.verify_citations(["clip:1"], hit_trace)
    assert ok_valid is True
    assert bad_valid == ()

    ok_fake, bad_fake = retriever.verify_citations(["clip:1", "clip:999999"], hit_trace)
    assert ok_fake is False
    assert bad_fake == ("clip:999999",)

    # CEFR ceiling filter blocks C2 tricks when learner is at A1
    a1_tricks = retriever.retrieve_grammar_tricks(query="mit dem Bus", cefr_ceiling="A1", top_k=5)
    assert [c.record_id for c in a1_tricks.candidates] == ["trick:a1"]

    # OllamaEmbedder offline mock verification
    fake_vec = [0.01] * EMBEDDING_DIM
    mock_http = httpx.Client(
        transport=httpx.MockTransport(lambda _: httpx.Response(200, json={"embedding": fake_vec}))
    )
    ol = OllamaEmbedder(http_client=mock_http)
    assert len(ol.embed("Guten Tag")) == EMBEDDING_DIM

    bad_http = httpx.Client(
        transport=httpx.MockTransport(lambda _: httpx.Response(503, text="down"))
    )
    with pytest.raises(RuntimeError, match="HTTP 503"):
        OllamaEmbedder(http_client=bad_http).embed("Guten Tag")
