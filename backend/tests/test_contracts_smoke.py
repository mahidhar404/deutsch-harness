"""Contract smoke tests verifying all 6-phase interfaces import and validate cleanly."""

from __future__ import annotations

from agent.contracts import (
    DEFAULT_MISSION_GEN_MAX_TOKENS,
    DEFAULT_TURN_MAX_TOKENS,
    DEFAULT_VERTEX_MODEL,
    DEFAULT_VERTEX_THINKING_LEVEL,
    Answer,
    CorrectionResult,
    MissionGateVerdict,
    ModelTelemetry,
    NpcReply,
    StreamerChatMessage,
    ValidationRequest,
)
from backend.campaign import (
    BlunderPreview,
    CustomMissionIdea,
    DoorstepDistractionEvent,
    ImmutableMissionError,
    LegoSentenceExercise,
    MissionBlueprint,
    MissionEvalReport,
    MissionHistorySummary,
    PuzzleTrickCard,
    SealTheDealSpec,
    SeedSummary,
    SentenceBlueprint,
    TrainingPlaygroundPacket,
    WordTrainingCard,
)
from backend.interfaces import (
    LedgerRevisionItem,
    RevisionDatabaseQuery,
    SealSubmission,
    SealVerdict,
    TurnRequest,
    TurnResponse,
)
from backend.rag import RetrievalCandidate, RetrievalTrace
from evals.contracts import CaseOutcome, EvalCase, EvalMetrics, RunProvenance


def test_phase_2_through_6_contracts_instantiate_cleanly() -> None:
    word = WordTrainingCard(
        word_id="word:kaution",
        english_meaning="The Security Deposit",
        german_word="die Kaution",
        phonetic_guide="dee kow-tsee-OHN",
        gender_color="die",
        context_sentence_de="Ich zahle die Kaution pünktlich.",
        context_sentence_en="I pay the security deposit on time.",
        visual_scene_prompt="Euro banknotes on desk",
    )
    trick = PuzzleTrickCard(
        trick_id="trick:0001",
        cefr="A1",
        internal_rule_id="PREP_DAT_FIXED",
        trigger_phrase="mit + der Bus",
        snapped_phrase="mit dem Bus",
        learner_analogy_en="mit snaps der into dem like a puzzle piece",
        trick_title="Transport phrasing",
        trick_explanation_en="Always use mit dem for vehicles",
        good_example_de="Ich fahre mit dem Bus.",
        bad_example_de="Ich fahre mit der Bus.",
    )
    playground = TrainingPlaygroundPacket(
        mission_id="A1-001",
        mentor_intro_en="Let's learn 6 words slowly.",
        word_cards=(word,),
        puzzle_tricks=(trick,),
        warmup_prompts=("Ich fahre mit ___ Bus.",),
        memory_palace_hotspots=("kaution", "bus", "mietvertrag"),
        rejected_applicant_voicemail_de="Sie war streng wegen der Kaution!",
        rejected_applicant_voicemail_en="She was strict about the deposit!",
        blunder_previews=(
            BlunderPreview(
                "Hey du, gib mir das Zimmer!",
                "Können Sie mir das Zimmer zeigen?",
                "Wir sind hier beim 'Sie'!",
                "Never use casual du with a strict landlord.",
            ),
        ),
        sentence_blueprints=(
            SentenceBlueprint(
                "Who I am", "Ich bin sehr {slot}.", ("ruhig", "pünktlich"), "I am very quiet."
            ),
        ),
        lego_exercises=(
            LegoSentenceExercise(
                "I am quiet and go by bus.",
                ("Ich bin", "sehr ruhig", "und fahre", "mit dem Bus."),
                "Ich bin sehr ruhig und fahre mit dem Bus.",
            ),
        ),
        shadowing_sentences_de=("Ich fahre jeden Tag mit dem Bus.",),
        sparring_prompts_de=("Wie fahren Sie zur Arbeit?",),
        rapid_fire_seconds=10,
        doorstep_distraction=DoorstepDistractionEvent(
            "DHL Courier",
            "Paket für Frau Weber!",
            "Package for Frau Weber!",
            "Stay calm and hold your German word order.",
        ),
    )
    assert CustomMissionIdea("DB fine", "B1").target_cefr == "B1"
    hist = MissionHistorySummary(
        "A1-001", "A1", 1, "core_sequential", "WG Room", "completed", 0.94, 1
    )
    assert hist.status == "completed"
    ev_rep = MissionEvalReport("A1-002", True, True, True, True, True, True, "sha256:abc")
    assert ev_rep.passed is True
    assert issubclass(ImmutableMissionError, Exception)
    seal = SealTheDealSpec(
        listening_voice_note_de="Die Miete ist 800 Euro warm.",
        listening_question_en="Is heating included?",
        listening_options=("No (kalt)", "Yes (warm)"),
        listening_correct_index=1,
        reading_doc_title="Mietvertrag",
        reading_clauses_de=("800 Euro kalt",),
        reading_trap_clause_index=0,
        writing_prompt_en="Write a short confirmation email.",
        required_target_words=("Kaution",),
        required_internal_rule_ids=("PREP_DAT_FIXED",),
    )
    mission = MissionBlueprint(
        mission_id="A1-001",
        cefr="A1",
        band_index=1,
        global_order=1,
        track="core_sequential",
        is_boss_exam=False,
        arc_name="Hamburg Arrival",
        title="Secure the WG Room",
        npc_name="Frau Weber",
        npc_persona="Strict Hamburg landlord",
        initial_hidden_tone="strict_sie",
        objectives_en=("Introduce yourself",),
        cultural_codex_keys=("kaution",),
        playground=playground,
        seal_the_deal=seal,
    )
    assert mission.band_index == 1
    assert SeedSummary(600, 2000, 10000, 120, 0).missions_seeded == 600


def test_phase_3_through_6_contracts_instantiate_cleanly() -> None:
    npc = NpcReply(
        reply_de="Guten Tag! Erzählen Sie mir von sich.",
        subtitle_en="Good day! Tell me about yourself.",
        hidden_tone="strict_sie",
        emotional_expression="strict",
        objective_progress_delta=1,
    )
    coach = CorrectionResult(
        status="green",
        tone_matched_bonus=True,
        tips_awarded=10,
        streamer_feed=[
            StreamerChatMessage(handle="@lena_hh", message="Sauber!", tone="green"),
        ],
    )
    telemetry = ModelTelemetry(
        provider="vertex_ai",
        model_id=DEFAULT_VERTEX_MODEL,
        prompt_hash="abc123",
        attempts=1,
        passed=True,
        latency_ms=420,
        input_tokens=300,
        output_tokens=80,
        thinking_level=DEFAULT_VERTEX_THINKING_LEVEL,
    )
    vreq = ValidationRequest(
        schema=NpcReply,
        system_prompt="Stay in German character.",
        user_prompt="Guten Tag!",
    )
    assert DEFAULT_VERTEX_MODEL == "google/gemini-4-hydrogen"
    assert DEFAULT_VERTEX_THINKING_LEVEL == "high"
    assert DEFAULT_TURN_MAX_TOKENS == 2048
    assert DEFAULT_MISSION_GEN_MAX_TOKENS == 8192
    assert telemetry.provider == "vertex_ai"
    assert telemetry.thinking_level == "high"
    assert vreq.thinking_level == "high"
    assert vreq.max_tokens == 2048
    env = Answer(data=npc, telemetry=telemetry)
    gate = MissionGateVerdict(
        german_only_gate=True,
        narrative_goal_gate=True,
        concept_mastery_gate=True,
        passed=True,
    )
    assert env.data.hidden_tone == "strict_sie"
    assert coach.tips_awarded == 10
    assert gate.passed is True

    cand = RetrievalCandidate("clip:1", "clips", "Ich fahre mit dem Bus.", 1, 1, 0.032, {})
    trace = RetrievalTrace("mit dem Bus", "clips", {}, (cand,), False, 0.01, 18)
    assert trace.abstained is False

    ec = EvalCase("c1", "gec_detection", "A1", "mit der Bus", "amber", "PREP_DAT_FIXED")
    co = CaseOutcome("c1", False, 5, 5, True, True)
    em = EvalMetrics(10, 5, 0.9, 0.9, 0.02, 1.0, 0.95, 0.85, 0.9, 0.85, 1.0)
    prov = RunProvenance("abc", False, "stub", "stub", {}, {}, 5, 120, 0)
    assert ec.verified is False
    assert co.pass_pow_k is True
    assert em.false_alarm_rate == 0.02
    assert prov.k_runs == 5

    req = TurnRequest("A1-001", "Guten Tag Frau Weber!")
    resp = TurnResponse(
        "green",
        npc.reply_de,
        npc.subtitle_en,
        None,
        None,
        True,
        10,
        20,
        1,
        (),
        "vertex_ai",
        False,
    )
    sub = SealSubmission("A1-001", 1, 0, "Hallo Frau Weber...")
    verd = SealVerdict(True, True, True, True, ("A1-002",), "Passed!")
    assert req.mission_id == "A1-001"
    assert resp.tone_matched_popup is True
    assert sub.listening_choice_index == 1
    assert verd.mission_passed is True
    rev = LedgerRevisionItem(
        "word:kaution", "word", "A1", "die Kaution", "security deposit", 0.92, None
    )
    q = RevisionDatabaseQuery(search_text="kaution", category="word")
    assert rev.category == "word"
    assert q.search_text == "kaution"
