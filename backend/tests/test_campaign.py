"""Phase 2 offline tests covering E2.1–E2.5, immutability freeze, planner & Boss Exams."""

from __future__ import annotations

import json
import tomllib
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest

from backend.campaign import ImmutableMissionError
from backend.events import SkillLedger
from backend.exams import SECRET_EXAM_KEYS, BossExamEngine
from backend.fsrs import CardState
from backend.planner import MissionNavigator, MissionPlanner
from backend.seed_campaign import (
    CEFR_BANDS,
    CampaignSeeder,
    MissionPublicationGate,
    build_mission_blueprint,
    has_forbidden_jargon,
    main_story_lengths,
    mission_from_record,
    mission_to_record,
)
from backend.store import Record, Store

# These tests cover the template curriculum. Written stories have their own tests.
NO_STORIES = Path(__file__).resolve().parent / "no-stories"


def _empty_ledger(
    *,
    completed: tuple[str, ...] = (),
    bosses: tuple[str, ...] = (),
    vocab: dict[str, CardState] | None = None,
) -> SkillLedger:
    return SkillLedger(
        vocabulary=vocab or {},
        grammar_stats={},
        listening_clips=(),
        reading_docs=(),
        writing_turns=0,
        total_turns=0,
        german_turn_rate=1.0,
        paragraphs=(),
        completed_missions=completed,
        passed_boss_exams=bosses,
        tips_balance=0,
        tone_matches=0,
    )


def test_e2_1_e2_2_seed_600_missions_2400_tricks_and_120_boss_exams(isolated_chroma: Path) -> None:
    """E2.1 & E2.2: 600 unique missions (50+50/band), 2,400 zero-jargon tricks, 120 exams."""
    store = Store(isolated_chroma)
    summary = CampaignSeeder(stories_dir=NO_STORIES).seed_all(store)

    assert summary.missions_seeded == 600
    assert summary.tricks_seeded == 2400
    assert summary.boss_exams_seeded == 120
    assert summary.rejected_items == 0

    stories = store.list_records("story")
    assert len(stories) == 600

    titles: set[str] = set()
    band_counts: dict[str, dict[str, int]] = {
        band: {"core_sequential": 0, "revision": 0} for band in CEFR_BANDS
    }
    for rec in stories:
        title = str(rec.metadata["title"])
        assert title not in titles
        titles.add(title)
        band_counts[str(rec.metadata["cefr"])][str(rec.metadata["track"])] += 1

    for band in CEFR_BANDS:
        assert band_counts[band]["core_sequential"] == 50
        assert band_counts[band]["revision"] == 50

    # Round-trip serialization check
    a1_recs = store.get("story", ["mission:A1-001"])
    assert len(a1_recs) == 1
    restored = mission_from_record(a1_recs[0])
    assert restored.mission_id == "A1-001"
    assert restored.playground.mission_id == "A1-001"
    assert restored.content_hash.startswith("sha256:")

    # Register consistency audit: sweet_du missions never mix formal Sie/Ihre/Ihnen into listening
    for rec in stories:
        m = mission_from_record(rec)
        if m.initial_hidden_tone == "sweet_du":
            voice = m.seal_the_deal.listening_voice_note_de
            assert " Sie " not in f" {voice} "
            assert " Ihre " not in f" {voice} "
            assert " Ihnen " not in f" {voice} "

    # E2.2: 2,400 unique zero-jargon tricks mapped to valid grammar_rules.toml IDs
    rules_path = Path(__file__).resolve().parent.parent.parent / "context" / "grammar_rules.toml"
    valid_rule_ids = set(tomllib.loads(rules_path.read_text(encoding="utf-8"))["rules"].keys())

    tricks = store.list_records("grammar")
    assert len(tricks) == 2400
    trick_ids = {rec.id for rec in tricks}
    assert len(trick_ids) == 2400
    for rec in tricks:
        assert str(rec.metadata["internal_rule_id"]) in valid_rule_ids
        assert not has_forbidden_jargon(str(rec.metadata["learner_analogy_en"]))
        assert not has_forbidden_jargon(str(rec.metadata["trick_explanation_en"]))


def test_e2_3_publication_gate_immutability_and_vocabforge_seeding(
    isolated_chroma: Path,
    tmp_path: Path,
) -> None:
    """E2.3: 5-check publication gate, permanent freeze on first view, and VocabForge CSV ingest."""
    store = Store(isolated_chroma)
    gate = MissionPublicationGate()

    draft = gate.generate_draft("A1-001", "A1")
    report = gate.evaluate_before_publish(store, draft)
    assert report.passed is True
    assert report.zero_jargon_valid is True

    published = gate.publish_verified(store, draft, report)
    assert published.lifecycle_state == "eval_passed"

    # Rejects both German AND English textbook jargon before learner ever sees it
    bad_pg = replace(
        draft.playground,
        mentor_intro_en="Remember to use the dative case here!",
    )
    bad_draft = replace(draft, mission_id="A1-002", title="Jargon Mission", playground=bad_pg)
    bad_report = gate.evaluate_before_publish(store, bad_draft)
    assert bad_report.passed is False
    assert bad_report.zero_jargon_valid is False
    with pytest.raises(ValueError, match="Cannot publish unverified"):
        gate.publish_verified(store, bad_draft, bad_report)

    # Blocker #4: Rejects draft/report hash mismatch & freezing an unevaluated raw draft
    mutated = replace(draft, title="Sneaky Mutated Title")
    with pytest.raises(ValueError, match="hash mismatch"):
        gate.publish_verified(store, mutated, report)

    raw_draft = gate.generate_draft("A1-003", "A1")
    store.put("story", [mission_to_record(raw_draft)])
    with pytest.raises(ValueError, match="must pass pre-publication eval first"):
        gate.mark_viewed_and_freeze(store, "A1-003")

    # First view freezes mission permanently -> subsequent mutation raises ImmutableMissionError
    frozen = gate.mark_viewed_and_freeze(store, "A1-001", viewed_at="2026-12-18T20:00:00Z")
    assert frozen.lifecycle_state == "published_immutable"
    assert frozen.first_viewed_at == "2026-12-18T20:00:00Z"

    with pytest.raises(ImmutableMissionError):
        gate.publish_verified(store, draft, report)

    # Blocker #3: Re-running CampaignSeeder.seed_all() preserves already-viewed immutable mission
    CampaignSeeder(stories_dir=NO_STORIES).seed_all(store)
    still_frozen = mission_from_record(store.get("story", ["mission:A1-001"])[0])
    assert still_frozen.lifecycle_state == "published_immutable"
    assert still_frozen.first_viewed_at == "2026-12-18T20:00:00Z"

    # VocabForge CSV ingestion through CampaignSeeder
    vf_dir = tmp_path / "vocabforge"
    vf_dir.mkdir()
    (vf_dir / "german_A1.csv").write_text(
        "lemma,gloss,pos,gender\nKaution,security deposit,noun,die\nMietvertrag,lease,noun,der\n",
        encoding="utf-8",
    )
    summary = CampaignSeeder(vocabforge_dir=vf_dir, stories_dir=NO_STORIES).seed_all(
        Store(tmp_path / "chroma2")
    )
    assert summary.vocab_seeded >= 1202


def test_the_story_ends_where_the_written_missions_end(isolated_chroma: Path) -> None:
    store = Store(isolated_chroma)
    planner = MissionPlanner(store)
    everything = replace(
        _empty_ledger(completed=(), bosses=()),
        completed_missions=tuple(f"{b}-{i:03d}" for b in CEFR_BANDS for i in range(1, 51)),
        passed_boss_exams=tuple(f"{b}-{i:03d}" for b in CEFR_BANDS for i in range(5, 51, 5)),
    )
    assert planner.next_recommended_mission(everything) == "C2-050"

    # A level with a shorter story ends there: the next level opens, and nothing follows it.
    short = MissionPlanner(store, {"A1": 25, "C2": 25})
    a1_short = _empty_ledger(
        completed=tuple(f"A1-{i:03d}" for i in range(1, 26)),
        bosses=tuple(f"A1-{i:03d}" for i in range(5, 26, 5)),
    )
    assert short.next_recommended_mission(a1_short) == "A2-001"
    assert "A1-026" not in short.unlocked_missions(a1_short)
    assert short.next_recommended_mission(everything) == "C2-025"
    rows = MissionNavigator(store, short).list_band_missions("C2", "core_sequential", a1_short)
    assert len(rows) == 25
    lengths = main_story_lengths()
    assert (lengths["A1"], lengths["C1"], lengths["C2"]) == (50, 25, 0)
    assert MissionPlanner(store, lengths).next_recommended_mission(everything) == "C1-025"


def test_e2_4_sequential_band_gate_boss_unlocks_and_navigator(isolated_chroma: Path) -> None:
    """E2.4: Blocks A1-006 until Boss A1-005 passes; blocks A2-001 & A1-051 until A1-050 passes."""
    store = Store(isolated_chroma)
    gate = MissionPublicationGate()
    for idx in (1, 2, 5, 6, 50, 51):
        d = gate.generate_draft(f"A1-{idx:03d}", "A1")
        gate.publish_verified(store, d, gate.evaluate_before_publish(store, d))

    planner = MissionPlanner(store)
    navigator = MissionNavigator(store, planner)

    # Fresh learner: only A1-001 unlocked
    fresh = _empty_ledger()
    assert planner.unlocked_missions(fresh) == ["A1-001"]
    assert planner.next_recommended_mission(fresh) == "A1-001"
    assert planner.is_band_unlocked("A2", fresh) is False

    # Completed A1-001..A1-005 WITHOUT passing Boss Exam A1-005 -> A1-006 strictly BLOCKED
    no_boss = _empty_ledger(completed=tuple(f"A1-{i:03d}" for i in range(1, 6)))
    assert "A1-006" not in planner.unlocked_missions(no_boss)

    # Pass Boss Exam A1-005 -> A1-006 unlocks cleanly
    with_boss5 = _empty_ledger(
        completed=tuple(f"A1-{i:03d}" for i in range(1, 6)),
        bosses=("A1-005",),
    )
    assert "A1-006" in planner.unlocked_missions(with_boss5)
    assert planner.next_recommended_mission(with_boss5) == "A1-006"

    # Complete all A1 Core #1-50 & pass Boss #5..#50 -> unlocks A2-001 AND A1-051..100 Revision
    all_a1_core = tuple(f"A1-{i:03d}" for i in range(1, 51))
    all_a1_bosses = tuple(f"A1-{i:03d}" for i in range(5, 51, 5))
    a1_grad = _empty_ledger(completed=all_a1_core, bosses=all_a1_bosses)
    unlocked_after_a1 = planner.unlocked_missions(a1_grad)
    assert planner.is_band_unlocked("A2", a1_grad) is True
    assert "A2-001" in unlocked_after_a1
    assert "A1-051" in unlocked_after_a1
    assert "A1-100" in unlocked_after_a1
    assert planner.next_recommended_mission(a1_grad) == "A2-001"
    assert planner.difficulty_tier(a1_grad) == "A2"

    # FSRS due-word prioritization in build_playground
    overdue = CardState(
        item_id="word:a1-001:2",
        stability=1.0,
        difficulty=5.0,
        reps=1,
        lapses=0,
        last_review=datetime.now(UTC) - timedelta(days=5),
        due=datetime.now(UTC) - timedelta(days=1),
    )
    due_ledger = _empty_ledger(vocab={"word:a1-001:2": overdue})
    pg = planner.build_playground("A1-001", due_ledger)
    assert pg.word_cards[0].word_id == "word:a1-001:2"

    # Navigator band list & story_runs history reopen
    rows_no_boss = navigator.list_band_missions("A1", "core_sequential", no_boss)
    assert rows_no_boss[4].status == "boss_exam"

    rows = navigator.list_band_missions("A1", "core_sequential", with_boss5)
    assert len(rows) == 50
    assert rows[0].status == "completed"
    assert rows[5].status == "unlocked"
    assert rows[6].status == "locked"

    store.append(
        "story_runs",
        Record(
            id="run:1",
            document="A1-001 completed",
            metadata={
                "mission_id": "A1-001",
                "payload": json.dumps({"mission_id": "A1-001", "turns": 4}),
            },
        ),
    )
    history = navigator.reopen_mission_history(store, "A1-001")
    assert len(history) == 1
    assert history[0]["turns"] == 4


def test_e2_5_boss_exam_answer_key_isolation_and_server_grading(isolated_chroma: Path) -> None:
    """E2.5: Public exam DTO leaks ZERO answer keys; grading enforces German-only & 60% pass."""
    store = Store(isolated_chroma)
    mission = build_mission_blueprint("A1", 5)
    assert mission.is_boss_exam is True
    # Seed exams cleanly
    CampaignSeeder(stories_dir=NO_STORIES).seed_all(store)

    engine = BossExamEngine(store)
    public_dto = engine.public_exam_payload("A1-005")
    serialized = json.dumps(public_dto)

    for forbidden in SECRET_EXAM_KEYS:
        assert forbidden not in public_dto
        assert forbidden not in serialized

    # English writing submission is blocked even if listening/reading are correct
    correct_listen = mission.seal_the_deal.listening_correct_index
    correct_trap = mission.seal_the_deal.reading_trap_clause_index
    en_passed, en_score, en_fb = engine.grade_submission(
        "A1-005",
        {
            "listening_choice_index": correct_listen,
            "reading_trap_index": correct_trap,
            "writing_paragraph_de": "Hello I will bring the appointment tomorrow on time please.",
        },
    )
    assert en_passed is False
    assert en_score < 0.70
    assert any("German" in line for line in en_fb)

    # Bool answer (True == 1) must NOT pass listening choice
    bool_passed, bool_score, _ = engine.grade_submission(
        "A1-005",
        {
            "listening_choice_index": True,
            "reading_trap_index": correct_trap,
            "writing_paragraph_de": "Guten Tag! Ich komme morgen pünktlich zum Termin vorbei.",
        },
    )
    assert bool_score < 1.0
    assert isinstance(bool_passed, bool)

    # Authentic German paragraph with required words passes cleanly at 100%
    target_word = mission.seal_the_deal.required_target_words[0]
    de_passed, de_score, _ = engine.grade_submission(
        "A1-005",
        {
            "listening_choice_index": correct_listen,
            "reading_trap_index": correct_trap,
            "writing_paragraph_de": (
                f"Guten Tag! Ich komme morgen pünktlich zum Gespräch "
                f"und kläre {target_word} direkt."
            ),
        },
    )
    assert de_passed is True
    assert de_score == 1.0
