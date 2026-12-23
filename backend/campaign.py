"""Phase 2 Contracts: 600-Mission A1-C2 Campaign, Playground, Seal-the-Deal & Boss Exams.

Implementation Status: ARCHITECTURAL INTERFACE SCAFFOLD (ready for Mahi to implement).

TODO(mahi) — Phase 2 Implementation Checklist:
1. Implement `CampaignSeeder` (in `backend/seed_campaign.py`) to run ONCE via `Store` + `Lexicon`:
   - Seed 600 unique missions (100 per CEFR band A1..C2: #1-50 Core Sequential, #51-100 Revision).
   - Seed 2,000+ distinct zero-jargon puzzle/word tricks (zero duplicate trick templates).
   - Expand `words` from 2,988 Goethe A1-B1 to 10,000+ A1-C2 using VocabForge + Kaikki.
2. Implement `MissionPlanner` enforcing strict sequential unlock on Core #1-50 per band:
   - Clearing Mission #50 Boss Exam unlocks the next CEFR band (A1->A2->B1->B2->C1->C2).
   - Unlock #51-100 Revision missions per band for FSRS-5 spaced reinforcement.
3. Implement `BossExamEngine` enforcing a mandatory Goethe-format Boss Exam every 5 missions
   while keeping `reference_answer` strictly server-side (never serialized to client DTOs).
4. Wire `tests/test_campaign.py`, `test_planner.py`, and `test_exams.py` against `isolated_chroma`.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal, Protocol

from backend.events import SkillLedger
from backend.store import Store

CefrBand = Literal["A1", "A2", "B1", "B2", "C1", "C2"]
MissionTrack = Literal["core_sequential", "revision", "custom"]
ToneRegister = Literal["strict_sie", "sweet_du"]
MissionLifecycleState = Literal["draft", "eval_passed", "published_immutable"]


class ImmutableMissionError(Exception):
    """Raised when attempting to mutate a mission after the learner has viewed it."""


@dataclass(frozen=True)
class WordTrainingCard:
    """Stage A Step 1: 1-word-at-a-time beginner card (English first -> German + audio + visual)."""

    word_id: str
    english_meaning: str
    german_word: str
    phonetic_guide: str
    gender_color: Literal["der", "die", "das", "adj"]
    context_sentence_de: str
    context_sentence_en: str
    visual_scene_prompt: str
    audio_clip_id: str | None = None
    emoji: str = ""


@dataclass(frozen=True)
class PuzzleTrickCard:
    """Stage A Step 2: Zero-jargon puzzle snap + unique per-word real-world German trick."""

    trick_id: str
    cefr: CefrBand
    internal_rule_id: str  # Hidden from learner UI; used strictly by backend/evals
    trigger_phrase: str
    snapped_phrase: str
    learner_analogy_en: str
    trick_title: str
    trick_explanation_en: str
    good_example_de: str
    bad_example_de: str
    trigger_phrase_en: str = ""
    snapped_phrase_en: str = ""
    good_example_en: str = ""
    bad_example_en: str = ""


@dataclass(frozen=True)
class BlunderPreview:
    """Contrastive 'What NOT to Say' funny foreigner blunder + comic NPC reaction."""

    wrong_de: str
    right_de: str
    npc_reaction_de: str
    explanation_en: str
    wrong_en: str = ""
    right_en: str = ""
    npc_reaction_en: str = ""


@dataclass(frozen=True)
class SentenceBlueprint:
    """Reusable 'Sentence DNA' skeleton with swappable slots."""

    label_en: str
    template_de: str
    slot_options: tuple[str, ...]
    example_en: str
    template_en: str = ""
    slot_options_en: tuple[str, ...] = ()


@dataclass(frozen=True)
class LegoSentenceExercise:
    """Shuffled German Lego chunks -> freehand sentence builder."""

    english_prompt: str
    ordered_chunks: tuple[str, ...]
    target_sentence_de: str
    ordered_chunks_en: tuple[str, ...] = ()


@dataclass(frozen=True)
class DoorstepDistractionEvent:
    """Unexpected realistic mid-scene interruption (e.g., DHL courier, neighbor)."""

    trigger_label: str
    interruption_de: str
    interruption_en: str
    composure_tip_en: str


@dataclass(frozen=True)
class InsightCard:
    """One short fact: German psychology ("Lukas says") or German culture ("Good to know")."""

    title: str
    text_en: str


@dataclass(frozen=True)
class MissionGoal:
    """A goal the AI judge checks against what the learner really wrote.

    Only `goal_en` is public. The rest would hand over the answer. The `npc_*` lines are the
    scripted conversation used when no AI is running; `must_include` is its content check.
    """

    goal_en: str
    pass_if_en: str
    example_de: str = ""
    example_en: str = ""
    must_include: tuple[tuple[str, ...], ...] = ()
    npc_ask_de: str = ""
    npc_ask_en: str = ""
    npc_yes_de: str = ""
    npc_yes_en: str = ""
    npc_push_de: str = ""
    npc_push_en: str = ""


@dataclass(frozen=True)
class TrainingPlaygroundPacket:
    """Complete Stage A GTA-style Pre-Mission Heist-Prep Playground payload."""

    mission_id: str
    mentor_intro_en: str
    word_cards: tuple[WordTrainingCard, ...]
    puzzle_tricks: tuple[PuzzleTrickCard, ...]
    warmup_prompts: tuple[str, ...]
    memory_palace_hotspots: tuple[str, ...] = ()
    rejected_applicant_voicemail_de: str = ""
    rejected_applicant_voicemail_en: str = ""
    blunder_previews: tuple[BlunderPreview, ...] = ()
    sentence_blueprints: tuple[SentenceBlueprint, ...] = ()
    lego_exercises: tuple[LegoSentenceExercise, ...] = ()
    shadowing_sentences_de: tuple[str, ...] = ()
    sparring_prompts_de: tuple[str, ...] = ()
    rapid_fire_seconds: int = 10
    doorstep_distraction: DoorstepDistractionEvent | None = None
    micro_expression_cues_enabled: bool = True
    max_pocket_notes: int = 3
    psychology: tuple[InsightCard, ...] = ()
    culture: tuple[InsightCard, ...] = ()
    shadowing_sentences_en: tuple[str, ...] = ()
    sparring_prompts_en: tuple[str, ...] = ()


@dataclass(frozen=True)
class SealTheDealSpec:
    """Stage C multi-modal Goethe finale covering Hören, Lesen, Schreiben, and FSRS-5 lock-in."""

    listening_voice_note_de: str
    listening_question_en: str
    listening_options: tuple[str, ...]
    listening_correct_index: int  # Server-side only; never sent in public client DTO
    reading_doc_title: str
    reading_clauses_de: tuple[str, ...]
    reading_trap_clause_index: int  # Server-side only
    writing_prompt_en: str
    required_target_words: tuple[str, ...]
    required_internal_rule_ids: tuple[str, ...]
    listening_voice_note_en: str = ""
    reading_doc_title_en: str = ""
    reading_clauses_en: tuple[str, ...] = ()
    reference_de: str = ""  # Server-side only
    reference_en: str = ""  # Server-side only


@dataclass(frozen=True)
class MissionBlueprint:
    """Immutable blueprint for one of the 600 progressive A1-C2 missions."""

    mission_id: str  # e.g., "A1-001" .. "C2-100"
    cefr: CefrBand
    band_index: int  # 1..50 = Core Sequential; 51..100 = Revision Track
    global_order: int  # 1..600
    track: MissionTrack
    is_boss_exam: bool  # True every 5th mission (Mission #50 certifies CEFR band)
    arc_name: str
    title: str
    npc_name: str
    npc_persona: str
    initial_hidden_tone: ToneRegister
    objectives_en: tuple[str, ...]
    cultural_codex_keys: tuple[str, ...]
    playground: TrainingPlaygroundPacket
    seal_the_deal: SealTheDealSpec
    lifecycle_state: MissionLifecycleState = "draft"
    content_hash: str = ""  # SHA-256 hash frozen once pre-publication evals pass
    first_viewed_at: str | None = None  # Non-null => permanently immutable forever!
    goals: tuple[MissionGoal, ...] = ()
    title_de: str = ""
    story_en: str = ""
    city: str = ""
    place_en: str = ""
    scene_key: str = ""
    npc_gender: str = ""
    opener_de: str = ""
    opener_en: str = ""
    picture_prompt_en: str = ""
    viewers_de: tuple[str, ...] = ()
    viewers_en: tuple[str, ...] = ()


@dataclass(frozen=True)
class MissionEvalReport:
    """5-check automated eval gate run BEFORE a mission is ever shown to the learner."""

    mission_id: str
    lexicon_valid: bool
    zero_jargon_valid: bool
    uniqueness_valid: bool
    stage_consistency_valid: bool
    schema_complete: bool
    passed: bool
    content_hash: str
    failure_reasons: tuple[str, ...] = ()


class MissionPublicationGateProtocol(Protocol):
    """Generates -> evaluates -> freezes missions so viewed missions are NEVER altered."""

    def generate_draft(self, mission_id: str, cefr: CefrBand) -> MissionBlueprint: ...
    def evaluate_before_publish(
        self,
        store: Store,
        draft: MissionBlueprint,
    ) -> MissionEvalReport: ...
    def publish_verified(
        self,
        store: Store,
        draft: MissionBlueprint,
        report: MissionEvalReport,
    ) -> MissionBlueprint: ...
    def mark_viewed_and_freeze(self, store: Store, mission_id: str) -> MissionBlueprint: ...


@dataclass(frozen=True)
class SeedSummary:
    """Audit report returned by the one-time validated curriculum seeder."""

    missions_seeded: int
    tricks_seeded: int
    vocab_seeded: int
    boss_exams_seeded: int
    rejected_items: int


class CampaignSeederProtocol(Protocol):
    """One-time validated curriculum seeder writing strictly via Store + Lexicon."""

    def seed_all(self, store: Store) -> SeedSummary: ...


class MissionPlannerProtocol(Protocol):
    """Deterministic A1-C2 progression, unlock gate, and difficulty thermostat planner."""

    def unlocked_missions(self, ledger: SkillLedger) -> list[str]: ...
    def next_recommended_mission(self, ledger: SkillLedger) -> str: ...
    def is_band_unlocked(self, band: CefrBand, ledger: SkillLedger) -> bool: ...
    def build_playground(
        self, mission_id: str, ledger: SkillLedger
    ) -> TrainingPlaygroundPacket: ...


class BossExamEngineProtocol(Protocol):
    """Server-side Goethe-format Boss Exam generator & grader (every 5 missions)."""

    def public_exam_payload(self, exam_id: str) -> dict[str, object]: ...
    def grade_submission(
        self,
        exam_id: str,
        answers: dict[str, object],
    ) -> tuple[bool, float, list[str]]: ...


@dataclass(frozen=True)
class CustomMissionIdea:
    """Learner-pitched story scenario for collaborative mission creation."""

    scenario_prompt_en: str
    target_cefr: CefrBand
    preferred_npc_tone: ToneRegister = "strict_sie"
    insert_as_next_core_50: bool = True


@dataclass(frozen=True)
class MissionHistorySummary:
    """Single row in the top-bar Mission Switcher & Campaign History Drawer."""

    mission_id: str
    cefr: CefrBand
    band_index: int
    track: MissionTrack
    title: str
    status: Literal["completed", "unlocked", "locked", "boss_exam"]
    fsrs_recall_pct: float | None = None
    completed_runs: int = 0
    title_de: str = ""
    chapter: str = ""
    city: str = ""
    place_en: str = ""
    scene_key: str = ""
    npc_name: str = ""
    npc_gender: str = ""
    story_en: str = ""
    emoji: str = ""


class MissionNavigatorProtocol(Protocol):
    """Top-bar mission switcher allowing forward play & revisiting any completed mission."""

    def list_band_missions(
        self,
        band: CefrBand,
        track: MissionTrack,
        ledger: SkillLedger,
    ) -> list[MissionHistorySummary]: ...

    def reopen_mission_history(self, store: Store, mission_id: str) -> list[dict[str, object]]: ...


class CustomMissionCreatorProtocol(Protocol):
    """Co-creates a 4-stage mission via LLM, runs 5-check evals, and pushes to Band Top-50."""

    def draft_mission_via_llm(self, idea: CustomMissionIdea) -> MissionBlueprint: ...
    def publish_into_core_50(
        self,
        store: Store,
        mission: MissionBlueprint,
        report: MissionEvalReport,
    ) -> MissionBlueprint: ...
