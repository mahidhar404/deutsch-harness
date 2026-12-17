"""Invariant tests for SHA-256 hash-chained event logs and 6-section ledger replay."""

from __future__ import annotations

from pathlib import Path

import pytest

from backend.events import append_event, replay_ledger, verify_chain
from backend.fsrs import Rating
from backend.store import Record, Store


def test_hash_chain_and_deterministic_6_section_replay(isolated_chroma: Path) -> None:
    store = Store(isolated_chroma)
    ts = "2026-06-01T10:00:00+00:00"

    append_event(
        store, "TurnLogged", {"is_german": True, "status": "green", "tips_earned": 5}, ts=ts
    )
    append_event(store, "TurnLogged", {"is_german": False, "status": "rose"}, ts=ts)
    append_event(store, "ToneMatched", {"register": "strict_sie", "bonus_tips": 10}, ts=ts)
    append_event(
        store, "WordPracticed", {"item_id": "word:kaution", "rating": int(Rating.GOOD)}, ts=ts
    )
    append_event(store, "CorrectionLogged", {"rule_id": "PREP_DAT_FIXED", "clean": True}, ts=ts)
    append_event(
        store, "SkillArtifactCompleted", {"skill": "listening", "artifact_id": "clip:1"}, ts=ts
    )
    append_event(
        store, "SkillArtifactCompleted", {"skill": "reading", "artifact_id": "doc:wg1"}, ts=ts
    )
    append_event(
        store, "SkillArtifactCompleted", {"skill": "paragraph", "artifact_id": "email:m1"}, ts=ts
    )
    append_event(store, "TipSpent", {"tool": "npc_intel", "cost": 10}, ts=ts)
    append_event(store, "MissionPassed", {"mission_id": "A1-001"}, ts=ts)
    append_event(store, "BossExamPassed", {"exam_id": "A1-BOSS-01"}, ts=ts)

    # Replaying twice from scratch produces bit-identical ledger state
    ledger1 = replay_ledger(store)
    ledger2 = replay_ledger(store)
    assert ledger1 == ledger2

    assert "word:kaution" in ledger1.vocabulary
    assert ledger1.vocabulary["word:kaution"].reps == 1
    assert ledger1.grammar_stats["PREP_DAT_FIXED"] == {"clean": 1, "corrected": 0}
    assert ledger1.listening_clips == ("clip:1",)
    assert ledger1.reading_docs == ("doc:wg1",)
    assert ledger1.writing_turns == 1
    assert ledger1.total_turns == 2
    assert ledger1.german_turn_rate == 0.5
    assert ledger1.paragraphs == ("email:m1",)
    assert ledger1.completed_missions == ("A1-001",)
    assert ledger1.passed_boss_exams == ("A1-BOSS-01",)
    assert ledger1.tone_matches == 1
    assert ledger1.tips_balance == 15  # 10 start + 5 clean + 10 tone - 10 intel


def test_verify_chain_detects_single_field_tampering(isolated_chroma: Path) -> None:
    store = Store(isolated_chroma)
    append_event(store, "MissionPassed", {"mission_id": "A1-001"}, ts="2026-06-01T10:00:00+00:00")
    append_event(store, "MissionPassed", {"mission_id": "A1-002"}, ts="2026-06-01T10:05:00+00:00")

    raw = store.list_records("events")
    ok, reason = verify_chain(raw)
    assert ok is True
    assert reason is None

    # Simulate a single-field tamper on the first event's payload
    tampered_meta = dict(raw[0].metadata)
    tampered_meta["payload"] = '{"mission_id":"A1-999"}'
    tampered = [Record(id=raw[0].id, document=raw[0].document, metadata=tampered_meta), raw[1]]
    ok2, reason2 = verify_chain(tampered)
    assert ok2 is False
    assert reason2 is not None
    assert "Tampered" in reason2


def test_unsupported_event_kind_raises(isolated_chroma: Path) -> None:
    store = Store(isolated_chroma)
    with pytest.raises(ValueError, match="Unsupported event kind"):
        append_event(store, "FakeEvent", {})
