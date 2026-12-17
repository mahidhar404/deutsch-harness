"""Deterministic offline tests for German-only gating, lexicon validation, and dataset loaders."""

from __future__ import annotations

import gzip
import json
from pathlib import Path

from backend.lexicon import (
    Lexicon,
    detect_german_turn,
    iter_kaikki_german,
    load_vocabforge_cefr,
)
from backend.store import Record, Store


def test_german_only_gate_accepts_german_and_blocks_english() -> None:
    good = detect_german_turn("Guten Tag Frau Weber! Ich fahre jeden Tag mit dem Bus.")
    assert good.is_german is True

    bad = detect_german_turn("Sorry, can I move in on the first and pay the deposit?")
    assert bad.is_german is False
    assert "sorry" in bad.english_hits

    empty = detect_german_turn("   ")
    assert empty.is_german is False


def test_lexicon_validates_compounds_umlauts_and_proper_nouns(isolated_chroma: Path) -> None:
    store = Store(isolated_chroma)
    store.put(
        "words",
        [
            Record(id="word:1", document="Miete", metadata={"lemma": "Miete", "cefr": "A2"}),
            Record(id="word:2", document="Vertrag", metadata={"lemma": "Vertrag", "cefr": "B1"}),
            Record(
                id="word:3", document="pünktlich", metadata={"lemma": "pünktlich", "cefr": "A2"}
            ),
        ],
    )
    store.put("lexicon", [Record(id="form:täglich", document="täglich", metadata={"cefr": "A2"})])

    lex = Lexicon.from_store(store)
    res = lex.validate_surface(
        "Frau Weber, ich zahle täglich pünktlich und bringe den Mietvertrag!",
        extra_allowed=["Weber", "bringe"],
    )
    assert res.ok is True
    assert res.unknown_tokens == ()

    bad = lex.validate_surface("Ich fahre mit dem Superfliegenmonster.")
    assert bad.ok is False
    assert "Superfliegenmonster" in bad.unknown_tokens


def test_kaikki_and_vocabforge_defensive_loaders(tmp_path: Path) -> None:
    gz_file = tmp_path / "kaikki.jsonl.gz"
    rows = [
        json.dumps(
            {
                "word": "Kaution",
                "pos": "noun",
                "senses": [{"glosses": ["security deposit"]}],
                "forms": [{"form": "Kautionen"}],
            }
        ),
        "{corrupt json line",
        json.dumps({"word": "einziehen", "pos": "verb", "senses": [{"glosses": ["to move in"]}]}),
    ]
    with gzip.open(gz_file, "wt", encoding="utf-8") as fh:
        fh.write("\n".join(rows) + "\n")

    gen, errs = iter_kaikki_german(gz_file)
    entries = list(gen)
    assert [e.lemma for e in entries] == ["Kaution", "einziehen"]
    assert entries[0].forms == ("Kautionen",)
    assert len(errs) == 1

    csv_dir = tmp_path / "vocabforge"
    csv_dir.mkdir()
    (csv_dir / "german_B2.csv").write_text(
        "word,pos,english\nVerhandlung,noun,negotiation\n,noun,missing\n",
        encoding="utf-8",
    )
    vf_entries, report = load_vocabforge_cefr(csv_dir)
    assert len(vf_entries) == 1
    assert vf_entries[0].cefr == "B2"
    assert report.loaded == 1
    assert report.quarantined == 1
