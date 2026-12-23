"""Phase 6: MissionService — SINGLE Authorized Gateway from `backend/` to `agent/`.

ARCHITECTURAL INVARIANTS:
- ONLY this module inside `backend/` imports `agent/`.
- Deterministic German-only turn gating runs BEFORE any NPC progress advances.
- Every state change writes to append-only SHA-256 hash-chained `events`; stub model calls
  NEVER write rows to `model_calls`.
- Hidden NPC friction and Stage C/Boss Exam answer keys NEVER serialize into public DTOs.
"""

from __future__ import annotations

import json
import os
from concurrent.futures import ThreadPoolExecutor
from dataclasses import asdict, dataclass, replace
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Literal, cast

from pydantic import BaseModel

from agent.contracts import (
    DEFAULT_VERTEX_MODEL,
    DEFAULT_VERTEX_THINKING_LEVEL,
    Answer,
    CorrectionResult,
    ModelClient,
    ModelTelemetry,
    ProviderTier,
    SlipCheck,
    ThinkingLevel,
)
from agent.harness import MissionHarness
from agent.models import (
    DeepSeekClient,
    FailoverModelRouter,
    OfflineBackupClient,
    OllamaClient,
    VertexHydrogenClient,
    VertexOptions,
    VertexTokenCache,
)
from agent.story_parts import (
    PRACTICE_ABOUT,
    STORY_PARTS,
    StoryPractice,
    as_practice,
    merge_parts,
)
from agent.structured import StructuredValidationError
from backend.campaign import CefrBand, MissionBlueprint, MissionHistorySummary, MissionTrack
from backend.config import DEFAULT_OLLAMA_URL, ENV_LOCAL_AI, fold
from backend.events import (
    SkillLedger,
    append_event,
    list_events,
    replay_ledger,
    verify_chain,
)
from backend.exams import BossExamEngine
from backend.fsrs import Rating, retrievability
from backend.goals import (
    MissionProgress,
    RuleVerdict,
    confirmed_goals,
    goals_of,
    is_real_message,
    judge_by_rules,
    next_line,
    project_progress,
    tone_slip,
)
from backend.insights import InsightLibrary
from backend.interfaces import (
    LedgerRevisionItem,
    RevisionDatabaseQuery,
    SealSubmission,
    SealVerdict,
    TurnRequest,
    TurnResponse,
)
from backend.lexicon import Lexicon, detect_german_turn, tokenize_german
from backend.mission_maker import finish_words, part_problem, practice_from_library
from backend.planner import MissionNavigator, MissionPlanner, card_details
from backend.rag import HybridRetriever
from backend.review import ReviewCollector, count_by_category
from backend.seed_campaign import (
    BOSS_EXAM_INTERVAL,
    CEFR_BANDS,
    CORE_MISSIONS_PER_BAND,
    CampaignSeeder,
    MissionPublicationGate,
    main_story_lengths,
    mission_from_record,
)
from backend.store import Record, Store
from backend.stories import blueprint_from_story
from backend.viewers import Moment, react

TIP_COST_HINT = 10
MIN_SEAL_WORDS = 8
MIN_SCENARIO_PITCH_CHARS = 5
OFFLINE_TIER = "offline_backup_cache"
SCRIPT_TIER = "script"
MAX_HISTORY_TURNS = 8
CUSTOM_PREFIX = "MY-"
CUSTOM_ORDER_BASE = 10_000
AI_NAMES: dict[ProviderTier, str] = {
    "deepseek_api": "DeepSeek",
    "vertex_ai": "Google Vertex",
    "ollama_local": "Local AI",
}
PART_TRIES = 3
AI_CHOICE_FILE = "ai_choice.txt"


@dataclass(frozen=True)
class WritingCheck:
    """Verdict on the closing text."""

    passes: bool
    feedback_en: str
    learner_en: str = ""
    corrected_de: str = ""
    corrected_en: str = ""


@dataclass(frozen=True)
class NpcLine:
    """What the character says next, and how they look while saying it."""

    de: str
    en: str
    mood: str
    branch: str | None


@dataclass(frozen=True)
class JudgedTurn:
    """One learner message after judging, by AI or by the rules."""

    status: Literal["green", "amber", "rose"]
    earned: tuple[int, ...]
    tone_ok: bool
    missing_en: str
    why_en: str
    matched: bool
    tips: int
    feed: tuple[dict[str, str], ...]
    provider: str
    correction_de: str = ""
    span: str = ""
    rule_id: str = "NONE"
    text_en: str = ""


def _offline_backup_lookup(schema_name: str, user_prompt: str) -> str:
    """Explicit offline emergency fallback JSON (ONLY used if all live models are down)."""
    if schema_name == "NpcReply":
        is_informal = "sweet_du" in user_prompt
        return json.dumps(
            {
                "reply_de": (
                    "Super, das klingt gut! Erzähl mir noch kurz, wann du einziehen möchtest."
                    if is_informal
                    else "Verstanden. Bitte erklären Sie mir noch kurz Ihren Plan für die Kaution."
                ),
                "subtitle_en": (
                    "Great, that sounds good! Tell me briefly when you want to move in."
                    if is_informal
                    else "Understood. Please briefly explain your plan for the deposit."
                ),
                "hidden_tone": "sweet_du" if is_informal else "strict_sie",
                "emotional_expression": "warming",
                "objective_progress_delta": 1,
                "branch_triggered": None,
                "cultural_codex_tags": ["kaution", "puenktlichkeit"],
            },
            ensure_ascii=False,
        )
    return json.dumps(
        {
            "status": "green",
            "span": None,
            "correction_de": None,
            "rule_id": "NONE",
            "explanation_en": "Offline Backup Mode: German turn recorded cleanly.",
            "tone_matched_bonus": True,
            "tips_awarded": 10,
            "streamer_feed": [
                {
                    "handle": "@offline_mod",
                    "message": "Offline-Modus aktiv — sauber auf Deutsch geantwortet!",
                    "subtitle_en": "Offline mode active — clean German reply!",
                    "tone": "neutral",
                    "clip_rule_id": None,
                }
            ],
        },
        ensure_ascii=False,
    )


def build_default_model_router() -> FailoverModelRouter:
    """Assemble the cloud providers that have keys, then the scripted backup.

    The local model joins only when `DEUTSCH_HARNESS_LOCAL_AI` is set, never by itself.
    """
    providers: list[ModelClient] = []
    project_id = os.environ.get("GOOGLE_CLOUD_PROJECT", "").strip()
    cred_path_str = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS", "").strip()
    if project_id and cred_path_str and Path(cred_path_str).is_file():
        raw_level = os.environ.get("VERTEX_THINKING_LEVEL", DEFAULT_VERTEX_THINKING_LEVEL)
        level: ThinkingLevel = (
            raw_level
            if raw_level in ("minimal", "low", "medium", "high", "xhigh")
            else DEFAULT_VERTEX_THINKING_LEVEL
        )
        providers.append(
            VertexHydrogenClient(
                project_id=project_id,
                token_cache=VertexTokenCache(credentials_path=Path(cred_path_str)),
                options=VertexOptions(
                    location=os.environ.get("GOOGLE_CLOUD_LOCATION", "global"),
                    model_id=os.environ.get("VERTEX_MODEL", DEFAULT_VERTEX_MODEL),
                    thinking_level=level,
                ),
            )
        )

    deepseek_key = os.environ.get("DEEPSEEK_API_KEY", "").strip()
    if deepseek_key:
        providers.append(
            DeepSeekClient(
                api_key=deepseek_key,
                model_id=os.environ.get("DEEPSEEK_MODEL", "deepseek-flash"),
            )
        )

    if os.environ.get(ENV_LOCAL_AI):
        base = (os.environ.get("OLLAMA_BASE_URL", "").strip() or DEFAULT_OLLAMA_URL).rstrip("/")
        if not base.endswith("/v1"):
            base = f"{base}/v1"
        providers.append(
            OllamaClient(
                model_id=os.environ.get("OLLAMA_MODEL", "gemma4:12b-mlx"),
                base_url=base,
            )
        )

    providers.append(OfflineBackupClient(_offline_backup_lookup))
    return FailoverModelRouter(providers)


def _about_npc(mission: MissionBlueprint) -> str:
    """Name and pronoun of the character, so that nobody calls Frau Lindner "er"."""
    pronoun = {"m": "a man: er, ihm, ihn, sein", "f": "a woman: sie, ihr, ihre"}
    known = pronoun.get(mission.npc_gender)
    return f"{mission.npc_name}, {known}" if known else mission.npc_name


class MissionService:
    """Single backend -> agent orchestrator powering Stages 0, A, B, C, and D."""

    def __init__(
        self,
        store: Store,
        *,
        model_client: ModelClient | None = None,
        coach_client: ModelClient | None = None,
        retriever: HybridRetriever | None = None,
        auto_seed: bool = True,
    ) -> None:
        self._store = store
        if auto_seed:
            seeder = CampaignSeeder()
            if not store.get("story", ["mission:A1-001"]) or seeder.has_new_stories(store):
                seeder.seed_all(store)
        self._lexicon = Lexicon.from_store(store)
        self._retriever = retriever or HybridRetriever(store)
        self._planner = MissionPlanner(store, main_story_lengths())
        self._navigator = MissionNavigator(store, self._planner)
        self._exams = BossExamEngine(store)
        self._gate = MissionPublicationGate()
        self._insights = InsightLibrary(store)
        primary = model_client or build_default_model_router()
        self._primary_client: ModelClient = primary
        self._harness = MissionHarness(
            npc_client=primary,
            coach_client=coach_client or primary,
        )
        self._ai_choice_path = store.chroma_dir / AI_CHOICE_FILE
        self._restore_ai_choice()

    def _restore_ai_choice(self) -> None:
        if not self._ai_choice_path.is_file():
            return
        saved = self._ai_choice_path.read_text(encoding="utf-8").strip()
        # A saved provider whose key is gone is simply not used.
        if saved in {row["id"] for row in self.ai_choices()["choices"]}:
            self.choose_ai(saved)

    def ai_choices(self) -> dict[str, Any]:
        """The AI providers the learner can switch between, and the one asked first."""
        router = self._primary_client
        if not isinstance(router, FailoverModelRouter):
            return {"choices": [], "active": ""}
        tiers = [p.provider_tier for p in router.providers]
        return {
            "choices": [{"id": t, "name": AI_NAMES[t]} for t in tiers if t in AI_NAMES],
            "active": router.first_choice if router.first_choice in AI_NAMES else "",
        }

    def choose_ai(self, provider_id: str) -> dict[str, Any]:
        """Use this provider for replies, judging and Create, now and after a restart."""
        router = self._primary_client
        if not isinstance(router, FailoverModelRouter) or provider_id not in {
            row["id"] for row in self.ai_choices()["choices"]
        }:
            msg = "That AI is not connected. Its key is missing on this computer."
            raise ValueError(msg)
        router.prefer(cast(ProviderTier, provider_id))
        self._ai_choice_path.write_text(provider_id, encoding="utf-8")
        return self.ai_choices()

    def _load_mission(self, mission_id: str) -> MissionBlueprint:
        recs = self._store.get("story", [f"mission:{mission_id}"])
        if not recs:
            msg = f"Mission '{mission_id}' not found"
            raise KeyError(msg)
        return mission_from_record(recs[0])

    def _log_telemetry(self, stage: str, mission_id: str, telemetry: ModelTelemetry) -> None:
        """Append live model call span; NEVER persist stub test calls."""
        if telemetry.provider == "stub":
            return
        seq = self._store.next_seq("model_calls")
        rec = Record(
            id=f"call:{seq:06d}",
            document=f"{stage} {mission_id} {telemetry.provider}:{telemetry.model_id}",
            metadata={
                "seq": seq,
                "stage": stage,
                "mission_id": mission_id,
                "provider": telemetry.provider,
                "model_id": telemetry.model_id,
                "thinking_level": telemetry.thinking_level or "",
                "prompt_hash": telemetry.prompt_hash,
                "attempts": telemetry.attempts,
                "passed": telemetry.passed,
                "latency_ms": telemetry.latency_ms,
                "input_tokens": telemetry.input_tokens,
                "output_tokens": telemetry.output_tokens,
                "error": telemetry.error or self._failover_note(),
            },
        )
        self._store.append("model_calls", rec)

    def _failover_note(self) -> str:
        """Say which provider failed before the one that answered, so a fallback leaves a trace."""
        if not isinstance(self._primary_client, FailoverModelRouter):
            return ""
        return "; ".join(f"{who}: {why}" for who, why in self._primary_client.last_failures)[:500]

    def get_ledger(self) -> SkillLedger:
        return replay_ledger(self._store)

    def get_health(self) -> dict[str, object]:
        chain_ok, chain_err = verify_chain(self._store.list_records("events"))
        return {
            "status": "ok" if chain_ok else "degraded",
            "event_chain_valid": chain_ok,
            "event_chain_error": chain_err,
            "collections": {
                "story": self._store.count("story"),
                "grammar": self._store.count("grammar"),
                "words": self._store.count("words"),
                "clips": self._store.count("clips"),
                "exercises": self._store.count("exercises"),
                "events": self._store.count("events"),
                "model_calls": self._store.count("model_calls"),
            },
        }

    def get_mission_board(self) -> dict[str, object]:
        """Return honest CEFR progress, 6-section ledger summary, and active mission."""
        ledger = self.get_ledger()
        recommended = self._planner.next_recommended_mission(ledger)
        unlocked = self._planner.unlocked_missions(ledger)
        lengths = [self._planner.story_length(band) for band in CEFR_BANDS]
        counts = count_by_category(self._review().items(datetime.now(UTC)))
        return {
            "active_cefr": self._planner.difficulty_tier(ledger),
            "recommended_mission_id": recommended,
            "unlocked_count": len(unlocked),
            "completed_count": len(ledger.completed_missions),
            "passed_boss_exams": list(ledger.passed_boss_exams),
            "mission_total": sum(lengths),
            "boss_total": sum(n // BOSS_EXAM_INTERVAL for n in lengths),
            "ledger_summary": {
                "vocabulary_count": counts.get("word", 0),
                "grammar_rules_tracked": counts.get("trick", 0),
                "listening_count": counts.get("listening", 0),
                "reading_count": counts.get("reading", 0),
                "writing_turns": counts.get("writing", 0),
                "paragraphs_count": counts.get("paragraph", 0),
                "german_turn_rate": ledger.german_turn_rate,
                "tips_balance": ledger.tips_balance,
                "tone_matches": ledger.tone_matches,
            },
        }

    def daily_insights(self, mission_id: str = "") -> dict[str, object]:
        """One unread culture fact and one unread psychology tip that fit this mission."""
        seen = self._insights.seen()
        return {
            "day": datetime.now().astimezone().date().isoformat(),
            "culture": self._insights.suggest("culture", mission_id, seen),
            "psychology": self._insights.suggest("psychology", mission_id, seen),
        }

    def mark_insight_seen(self, title: str, text_en: str, mission_id: str) -> dict[str, object]:
        now = datetime.now().astimezone()
        return {"saved": self._insights.mark_seen(title, text_en, mission_id, now)}

    def seen_insights(self) -> list[dict[str, object]]:
        """Every fact the learner has read, newest first."""
        return [asdict(row) for row in self._insights.seen()]

    def list_band_missions(
        self,
        band: CefrBand,
        track: MissionTrack,
    ) -> list[dict[str, object]]:
        ledger = self.get_ledger()
        if track == "custom":
            return self.list_custom_missions()
        rows = self._navigator.list_band_missions(band, track, ledger)
        return [asdict(row) for row in rows]

    def open_mission_public(self, mission_id: str) -> dict[str, object]:
        """Freeze mission on first view and return client-safe DTO (ZERO answer keys)."""
        mission = self._load_mission(mission_id)
        if mission.lifecycle_state == "eval_passed" and mission.first_viewed_at is None:
            mission = self._gate.mark_viewed_and_freeze(self._store, mission_id)
        ledger = self.get_ledger()
        playground = self._planner.build_playground(mission_id, ledger)
        seal = mission.seal_the_deal
        progress = self._progress(mission)
        return {
            "mission_id": mission.mission_id,
            "cefr": mission.cefr,
            "band_index": mission.band_index,
            "global_order": mission.global_order,
            "track": mission.track,
            "is_boss_exam": mission.is_boss_exam,
            "arc_name": mission.arc_name,
            "title": mission.title,
            "npc_name": mission.npc_name,
            "npc_persona": mission.npc_persona,
            "objectives_en": list(mission.objectives_en),
            "cultural_codex_keys": list(mission.cultural_codex_keys),
            "lifecycle_state": mission.lifecycle_state,
            "content_hash": mission.content_hash,
            "first_viewed_at": mission.first_viewed_at,
            "playground": asdict(playground),
            "seal_the_deal_public": {
                "listening_voice_note_de": seal.listening_voice_note_de,
                "listening_question_en": seal.listening_question_en,
                "listening_options": list(seal.listening_options),
                "reading_doc_title": seal.reading_doc_title,
                "reading_clauses_de": list(seal.reading_clauses_de),
                "listening_voice_note_en": seal.listening_voice_note_en,
                "reading_doc_title_en": seal.reading_doc_title_en,
                "reading_clauses_en": list(seal.reading_clauses_en),
                "writing_prompt_en": seal.writing_prompt_en,
                "required_target_words": list(seal.required_target_words),
            },
            "title_de": mission.title_de,
            "story_en": mission.story_en,
            "city": mission.city,
            "place_en": mission.place_en,
            "scene_key": mission.scene_key,
            "npc_gender": mission.npc_gender,
            "opener_de": mission.opener_de,
            "opener_en": mission.opener_en,
            "live_progress": {
                "goals_met": list(progress.goals_met),
                "evidence": list(progress.evidence),
                "trust": progress.trust,
                "ready": progress.ready,
            },
            "past_runs": self._navigator.reopen_mission_history(self._store, mission_id),
        }

    def get_public_boss_exam(self, mission_id: str) -> dict[str, object]:
        return self._exams.public_exam_payload(mission_id)

    def grade_boss_exam(
        self,
        mission_id: str,
        answers: dict[str, object],
    ) -> dict[str, object]:
        mission = self._load_mission(mission_id)
        blocked = self._goals_still_open(mission)
        text = str(answers.get("writing_paragraph_de", ""))
        writing = WritingCheck(passes=False, feedback_en="")
        if blocked:
            passed, score, feedback = False, 0.0, [blocked]
        else:
            passed, score, feedback = self._exams.grade_submission(mission_id, answers)
            writing = self._review_writing(mission, text)
            if not writing.passes:
                passed = False
            if writing.feedback_en:
                feedback = [*feedback, writing.feedback_en]
        if passed:
            append_event(
                self._store,
                "BossExamPassed",
                {"exam_id": mission_id, "score": score},
            )
            self._record_pass(mission, text, writing, score=score)
        ledger = self.get_ledger()
        return {
            "mission_id": mission_id,
            "passed": passed,
            "score": score,
            "feedback": feedback,
            "corrected_de": writing.corrected_de,
            "corrected_en": writing.corrected_en,
            "next_recommended_mission": self._planner.next_recommended_mission(ledger),
        }

    def _progress(self, mission: MissionBlueprint) -> MissionProgress:
        return project_progress(list_events(self._store), mission)

    def _goals_still_open(self, mission: MissionBlueprint) -> str:
        """Say what is missing before the closing step may be graded. Empty means nothing is."""
        progress = self._progress(mission)
        if progress.ready:
            return ""
        if progress.open_goals:
            goal = goals_of(mission)[progress.open_goals[0]].goal_en
            return f"Finish the conversation first. Still open: {goal}"
        return f"Go back and put the tone right with {mission.npc_name} first."

    def _record_pass(
        self,
        mission: MissionBlueprint,
        text_de: str,
        writing: WritingCheck,
        *,
        score: float = 1.0,
    ) -> None:
        """Write one finished mission into every part of the review."""
        for skill, prefix in (("listening", "listen"), ("reading", "read"), ("paragraph", "para")):
            append_event(
                self._store,
                "SkillArtifactCompleted",
                {"skill": skill, "artifact_id": f"{prefix}:{mission.mission_id}"},
            )
        for card in mission.playground.word_cards:
            append_event(
                self._store,
                "WordPracticed",
                {"item_id": card.word_id, "rating": int(Rating.GOOD)},
            )
        run_num = self._store.count("story_runs") + 1
        self._store.append(
            "story_runs",
            Record(
                id=f"run:{mission.mission_id}:{run_num:04d}",
                document=f"Completed {mission.mission_id}: {text_de[:120]}",
                metadata={
                    "mission_id": mission.mission_id,
                    "payload": json.dumps(
                        {
                            "mission_id": mission.mission_id,
                            "content_hash": mission.content_hash,
                            "completed_at": datetime.now(UTC).isoformat(),
                            "paragraph_de": text_de,
                            "paragraph_en": writing.learner_en,
                            "corrected_de": writing.corrected_de,
                            "corrected_en": writing.corrected_en,
                            "feedback_en": writing.feedback_en,
                        },
                        ensure_ascii=False,
                    ),
                },
            ),
        )
        append_event(
            self._store,
            "MissionPassed",
            {
                "mission_id": mission.mission_id,
                "content_hash": mission.content_hash,
                "score": score,
            },
        )

    def _review_writing(self, mission: MissionBlueprint, text_de: str) -> WritingCheck:
        """Judge the closing text: tone always by rule, meaning by AI when one is running."""
        slip = tone_slip(text_de, mission.initial_hidden_tone)
        if slip:
            wanted = "Sie" if mission.initial_hidden_tone == "strict_sie" else "du"
            return WritingCheck(
                passes=False,
                feedback_en=f"“{slip}” is the wrong tone for {mission.npc_name}. Use “{wanted}”.",
            )
        if not self._has_live_llm():
            return WritingCheck(passes=True, feedback_en="")
        try:
            ans = self._harness.review_writing(
                task=mission.seal_the_deal.writing_prompt_en,
                tone=mission.initial_hidden_tone,
                text_de=text_de,
            )
        except StructuredValidationError as exc:
            self._log_telemetry("writing_review", mission.mission_id, exc.telemetry)
            return WritingCheck(passes=True, feedback_en="")
        self._log_telemetry("writing_review", mission.mission_id, ans.telemetry)
        if ans.telemetry.provider == OFFLINE_TIER:
            return WritingCheck(passes=True, feedback_en="")
        better_de = ans.data.corrected_de or ""
        if fold(better_de) == fold(text_de):
            better_de = ""
        return WritingCheck(
            passes=ans.data.passes,
            feedback_en=ans.data.feedback_en,
            learner_en=ans.data.learner_en,
            corrected_de=better_de,
            corrected_en=(ans.data.corrected_en or "") if better_de else "",
        )

    def submit_live_turn(self, req: TurnRequest) -> TurnResponse:
        """Execute Stage B live turn with German-only gate, Hybrid RAG & isolated NPC->Coach."""
        mission = self._load_mission(req.mission_id)
        before = self._progress(mission)

        # 1. Deterministic German-only turn gate (English NEVER advances mission progress)
        verdict = detect_german_turn(req.learner_text)
        if not verdict.is_german:
            append_event(
                self._store,
                "TurnLogged",
                {"mission_id": req.mission_id, "is_german": False, "status": "rose"},
            )
            ledger = self.get_ledger()
            nudge_de = (
                "Auf Deutsch bitte! Ich verstehe Englisch hier leider nicht."
                if mission.initial_hidden_tone == "strict_sie"
                else "Hey, versuch's kurz auf Deutsch — ich helfe dir!"
            )
            return TurnResponse(
                status="rose",
                npc_reply_de=nudge_de,
                npc_subtitle_en=(
                    "In German please! Mission progress pauses until you reply in German."
                ),
                npc_audio_url=None,
                learner_audio_url=None,
                tone_matched_popup=False,
                tips_delta=0,
                tips_balance=ledger.tips_balance,
                trust_score=before.trust,
                goals_met=before.goals_met,
                streamer_messages=(
                    {
                        "handle": "@deutsch_guard",
                        "message": "Blockiert! Schreib deinen Satz auf Deutsch — du schaffst das!",
                        "subtitle_en": "Blocked! Write your sentence in German — you've got this!",
                        "tone": "rose",
                    },
                ),
                provider_tier="deterministic_gate",
                mission_ready_for_seal=before.ready,
                emotional_expression="skeptical",
                explanation_en="Deterministic German-only gate: switch to German to advance trust.",
            )

        progress = self._progress(mission)
        last_line = progress.turns[-1].npc_de if progress.turns else mission.opener_de
        rules = judge_by_rules(req.learner_text, mission, progress, last_line)
        judged = self._judge_with_ai(mission, req.learner_text, progress, rules, last_line)
        turn = judged or self._judge_without_ai(mission, progress, rules)
        with ThreadPoolExecutor(max_workers=1) as pool:
            # The reply does not depend on the correction, so both can be worked on at once.
            # After a wrong tone the correction shows the right form, so it always stays.
            doubtful = turn.tone_ok and bool(turn.correction_de)
            check = (
                pool.submit(self._ask_slip, mission, req.learner_text, turn) if doubtful else None
            )
            reply = (
                self._reply_with_ai(mission, req.learner_text, progress, turn) if judged else None
            )
            turn = self._settle_slip(mission, turn, check.result() if check else None)
        if reply is None:
            reply = self._scripted_reply(mission, progress, turn)
        return self._save_turn(mission, req.learner_text, turn, reply)

    def _ask_slip(
        self, mission: MissionBlueprint, text_de: str, turn: JudgedTurn | CorrectionResult
    ) -> Answer[SlipCheck] | None:
        why = turn.why_en if isinstance(turn, JudgedTurn) else turn.explanation_en
        try:
            return self._harness.check_slip(
                text_de=text_de,
                tone=mission.initial_hidden_tone,
                correction_de=turn.correction_de or "",
                why_en=why,
            )
        except StructuredValidationError:
            return None

    def _settle_slip(
        self, mission: MissionBlueprint, turn: JudgedTurn, check: Answer[SlipCheck] | None
    ) -> JudgedTurn:
        """Drop a correction when a second look finds the learner's German to be right."""
        if check is None:
            return turn
        self._log_telemetry("slip_check", mission.mission_id, check.telemetry)
        if check.telemetry.provider == OFFLINE_TIER or check.data.original_is_wrong:
            return turn
        return replace(
            turn,
            status="green",
            why_en="",
            correction_de="",
            span="",
            rule_id="NONE",
        )

    def _judge_with_ai(
        self,
        mission: MissionBlueprint,
        text_de: str,
        progress: MissionProgress,
        rules: RuleVerdict,
        last_line: str,
    ) -> JudgedTurn | None:
        """Ask the coach to judge the goals. None means no AI answered, so the rules decide."""
        if not self._has_live_llm():
            return None
        goals = goals_of(mission)
        open_goals = "\n".join(
            f"{idx + 1}. {goals[idx].goal_en}. Passes only if: {goals[idx].pass_if_en}"
            for idx in progress.open_goals
        )
        rules_ctx = "; ".join(
            f"{t.internal_rule_id}: {t.snapped_phrase}" for t in mission.playground.puzzle_tricks
        )
        try:
            ans = self._harness.run_streamer_coach(
                learner_message=text_de,
                npc_reply_de=last_line,
                npc_hidden_tone=mission.initial_hidden_tone,
                active_rules_context=rules_ctx,
                open_goals=open_goals,
                npc_about=_about_npc(mission),
            )
        except StructuredValidationError as exc:
            self._log_telemetry("streamer_coach", mission.mission_id, exc.telemetry)
            return None
        self._log_telemetry("streamer_coach", mission.mission_id, ans.telemetry)
        if ans.telemetry.provider == OFFLINE_TIER:
            return None
        data = ans.data
        tone_ok = data.tone_ok and rules.tone_slip is None
        if not data.tone_ok and rules.tone_slip is None:
            # The rules saw no wrong "du" or "Sie". A tone warning then needs a second opinion.
            check = self._ask_slip(mission, text_de, data)
            if check is not None:
                self._log_telemetry("tone_check", mission.mission_id, check.telemetry)
                tone_ok = check.telemetry.provider != OFFLINE_TIER and not check.data.tone_is_wrong
        thin = is_real_message(text_de, mission.cefr, last_line)
        earned: tuple[int, ...] = ()
        if tone_ok and thin is None:
            claims = [(g.goal - 1, g.evidence_de) for g in data.goals_met]
            earned = confirmed_goals(claims, text_de, progress)
        matched = tone_ok and data.tone_matched_bonus
        why = rules.note_en if rules.tone_slip else data.explanation_en
        # English never gets this far, so a "rose" here is the judge being too hard on real German.
        slip = data.status != "green" and bool(data.correction_de)
        return JudgedTurn(
            status="amber" if slip or not tone_ok else "green",
            earned=earned,
            tone_ok=tone_ok,
            missing_en="" if earned else (thin or data.still_missing_en),
            why_en=why,
            correction_de=data.correction_de or "",
            span=data.span or "",
            rule_id=data.rule_id or "NONE",
            text_en=data.learner_en,
            matched=matched,
            tips=data.tips_awarded if matched else 0,
            feed=tuple(
                {
                    "handle": msg.handle,
                    "message": msg.message,
                    "subtitle_en": msg.subtitle_en or data.explanation_en,
                    "tone": msg.tone,
                    "clip_rule_id": msg.clip_rule_id or "",
                }
                for msg in data.streamer_feed
            ),
            provider=ans.telemetry.provider,
        )

    def _judge_without_ai(
        self,
        mission: MissionBlueprint,
        progress: MissionProgress,
        rules: RuleVerdict,
    ) -> JudgedTurn:
        tone_ok = rules.tone_slip is None
        left = len(progress.open_goals) - len(rules.goals)
        moment: Moment = "chat"
        if not tone_ok:
            moment = "tone"
        elif rules.goals:
            moment = "goal" if left else "all_done"
        elif progress.open_goals:
            moment = "push"
        matched = tone_ok and bool(rules.goals)
        return JudgedTurn(
            status="green" if tone_ok else "amber",
            earned=rules.goals,
            tone_ok=tone_ok,
            missing_en=rules.note_en if tone_ok else "",
            why_en="" if tone_ok else rules.note_en,
            span=rules.tone_slip or "",
            matched=matched,
            tips=TIP_COST_HINT if matched else 0,
            feed=react(mission, moment, len(progress.turns)),
            provider=SCRIPT_TIER,
        )

    def _reply_with_ai(
        self,
        mission: MissionBlueprint,
        text_de: str,
        progress: MissionProgress,
        turn: JudgedTurn,
    ) -> NpcLine | None:
        """Let the character answer, guided by what the judge decided. None means use the script."""
        goals = goals_of(mission)
        script_de, _ = next_line(
            mission, progress, turn.earned, None if turn.tone_ok else turn.span or "tone"
        )
        open_after = [idx for idx in progress.open_goals if idx not in turn.earned]
        said_before = any(script_de in past.npc_de for past in progress.turns)
        notes = [
            f"You already said: {script_de} Do not say it again. Ask for the same in new words, "
            "and answer what the learner just said."
            if said_before
            else f"The scene plan for this moment: {script_de}"
        ]
        if said_before and progress.turns:
            notes.append(
                "The learner is stuck. Do not repeat your last questions, which were: "
                f"{progress.turns[-1].npc_de} React to a detail the learner just gave, then ask "
                "for only one small thing that leads to the next job. Ask for nothing the job does "
                "not need, such as a name."
            )
        if not turn.tone_ok:
            notes.append("The learner used the wrong tone. React to that first.")
        else:
            notes.append(
                "The learner's tone was fine this time. Do not scold it, and leave any scolding "
                "about tone out of the scene plan. An earlier slip is forgiven."
            )
        if turn.missing_en:
            notes.append(f"Still missing: {turn.missing_en}")
        notes.append(
            "The learner's next job, which you wait for and never do or say for them: "
            f"{goals[open_after[0]].goal_en}"
            if open_after
            else "Every goal is met. Wrap up warmly and say goodbye."
            if progress.open_goals
            else "Every goal was met before and you already said goodbye. Answer what the learner "
            "just said in one short sentence that fits it. No new goodbye and no question."
        )
        memory = self._retriever.retrieve_episodic_memory(
            query=text_de,
            current_mission_order=mission.global_order,
            npc_name=mission.npc_name,
            top_k=3,
        )
        history = [f"{mission.npc_name}: {mission.opener_de}"]
        for past in progress.turns[-MAX_HISTORY_TURNS:]:
            history += [f"Learner: {past.text_de}", f"{mission.npc_name}: {past.npc_de}"]
        try:
            ans = self._harness.run_npc_turn(
                mission_context=(
                    f"Mission {mission.mission_id} ({mission.cefr}): {mission.title}. "
                    f"Place: {mission.place_en or 'Germany'}, {mission.city}. "
                    f"Story: {mission.story_en} "
                    f"NPC: {mission.npc_name} — {mission.npc_persona}. "
                    f"Initial hidden_tone: {mission.initial_hidden_tone}. "
                    f"Objectives: {'; '.join(mission.objectives_en)}."
                ),
                episodic_memory="\n".join(c.document for c in memory.candidates),
                learner_message=text_de,
                conversation="\n".join(history),
                director_notes="\n".join(notes),
            )
        except StructuredValidationError as exc:
            self._log_telemetry("npc_turn", mission.mission_id, exc.telemetry)
            return None
        self._log_telemetry("npc_turn", mission.mission_id, ans.telemetry)
        if ans.telemetry.provider == OFFLINE_TIER:
            return None
        return NpcLine(
            de=ans.data.reply_de,
            en=ans.data.subtitle_en,
            mood=ans.data.emotional_expression,
            branch=ans.data.branch_triggered,
        )

    def _scripted_reply(
        self, mission: MissionBlueprint, progress: MissionProgress, turn: JudgedTurn
    ) -> NpcLine:
        line_de, line_en = next_line(
            mission, progress, turn.earned, None if turn.tone_ok else turn.span or "tone"
        )
        mood = "warming" if turn.earned else "skeptical"
        if not turn.tone_ok:
            mood = "offended"
        elif not [i for i in progress.open_goals if i not in turn.earned]:
            mood = "convinced"
        return NpcLine(de=line_de, en=line_en, mood=mood, branch=None)

    def _save_turn(
        self, mission: MissionBlueprint, text_de: str, turn: JudgedTurn, reply: NpcLine
    ) -> TurnResponse:
        """Append the turn to the event log, then answer from what the log now says."""
        append_event(
            self._store,
            "TurnLogged",
            {
                "mission_id": mission.mission_id,
                "content_hash": mission.content_hash,
                "is_german": turn.status != "rose",
                "status": turn.status,
                "text_de": text_de,
                "text_en": turn.text_en,
                "npc_de": reply.de,
                "npc_en": reply.en,
                "correction_de": turn.correction_de,
                "why_en": turn.why_en,
                "tone_ok": turn.tone_ok,
                "goals": list(turn.earned),
            },
        )
        if turn.rule_id != "NONE":
            append_event(
                self._store,
                "CorrectionLogged",
                {
                    "mission_id": mission.mission_id,
                    "rule_id": turn.rule_id,
                    "clean": turn.status == "green",
                },
            )
        if turn.matched:
            append_event(
                self._store,
                "ToneMatched",
                {"mission_id": mission.mission_id, "bonus_tips": turn.tips},
            )
        progress = self._progress(mission)
        return TurnResponse(
            status=turn.status,
            npc_reply_de=reply.de,
            npc_subtitle_en=reply.en,
            npc_audio_url=None,
            learner_audio_url=None,
            tone_matched_popup=turn.matched,
            tips_delta=turn.tips,
            tips_balance=self.get_ledger().tips_balance,
            trust_score=progress.trust,
            streamer_messages=turn.feed,
            provider_tier=turn.provider,
            mission_ready_for_seal=progress.ready,
            emotional_expression=reply.mood,
            branch_triggered=reply.branch,
            correction_span=turn.span or None,
            correction_de=turn.correction_de or None,
            explanation_en=turn.why_en or None,
            rule_id=turn.rule_id,
            goals_met=progress.goals_met,
            new_goals=turn.earned,
            tone_ok=turn.tone_ok,
            learner_en=turn.text_en,
            still_missing_en=turn.missing_en,
        )

    def spend_hype_tip(
        self,
        mission_id: str,
        tool: Literal["word_hint", "npc_intel"],
    ) -> str:
        """Spend 10 earned hype tips for a functional lifebuoy hint or hidden NPC tone reveal."""
        mission = self._load_mission(mission_id)
        ledger = self.get_ledger()
        if ledger.tips_balance < TIP_COST_HINT:
            msg = f"Need {TIP_COST_HINT} tips (current balance: {ledger.tips_balance})"
            raise ValueError(msg)
        append_event(
            self._store,
            "TipSpent",
            {"mission_id": mission_id, "tool": tool, "cost": TIP_COST_HINT},
        )
        if tool == "npc_intel":
            vibe = (
                "Strict formal register — use 'Sie' to win +10 Tone-Match Tips!"
                if mission.initial_hidden_tone == "strict_sie"
                else "Warm friendly register — casual 'du' matches this NPC's vibe!"
            )
            return f"NPC Intel ({mission.npc_name}): {vibe}"
        said = fold(" ".join(t.text_de for t in self._progress(mission).turns))
        cards = mission.playground.word_cards
        unused = [c for c in cards if fold(c.german_word.split()[-1]) not in said]
        card = (unused or list(cards))[0]
        return f"Try this word: {card.german_word} ({card.english_meaning})"

    def submit_seal_the_deal(self, sub: SealSubmission) -> SealVerdict:
        """Verify Stage C (Hören + Lesen + Schreiben) and update FSRS-5 + 6-section ledger."""
        mission = self._load_mission(sub.mission_id)
        seal = mission.seal_the_deal
        blocked = self._goals_still_open(mission)
        if blocked:
            return SealVerdict(
                horen_passed=False,
                lesen_passed=False,
                schreiben_passed=False,
                mission_passed=False,
                unlocked_next_missions=(),
                feedback_en=blocked,
            )

        horen_ok = (
            isinstance(sub.listening_choice_index, int)
            and not isinstance(sub.listening_choice_index, bool)
            and sub.listening_choice_index == seal.listening_correct_index
        )
        lesen_ok = (
            isinstance(sub.reading_trap_clause_index, int)
            and not isinstance(sub.reading_trap_clause_index, bool)
            and sub.reading_trap_clause_index == seal.reading_trap_clause_index
        )

        verdict = detect_german_turn(sub.paragraph_de)
        tokens = tokenize_german(sub.paragraph_de)
        has_targets = all(fold(w) in fold(sub.paragraph_de) for w in seal.required_target_words)
        schreiben_ok = verdict.is_german and len(tokens) >= MIN_SEAL_WORDS and has_targets
        writing = WritingCheck(passes=False, feedback_en="")
        if schreiben_ok:
            writing = self._review_writing(mission, sub.paragraph_de)
            schreiben_ok = writing.passes

        passed = horen_ok and lesen_ok and schreiben_ok
        if passed:
            self._record_pass(mission, sub.paragraph_de, writing)
            if mission.is_boss_exam:
                append_event(self._store, "BossExamPassed", {"exam_id": mission.mission_id})

        ledger = self.get_ledger()
        unlocked_next = tuple(
            mid
            for mid in self._planner.unlocked_missions(ledger)
            if mid not in ledger.completed_missions
            and int(mid.split("-")[1]) <= CORE_MISSIONS_PER_BAND
        )[:3]
        notes: list[str] = []
        if not horen_ok:
            notes.append("Listen to the voice note once more. The detail is in there.")
        if not lesen_ok:
            notes.append("Read the document again. One line is unfair.")
        if not schreiben_ok:
            missing = [
                w for w in seal.required_target_words if fold(w) not in fold(sub.paragraph_de)
            ]
            hint = f" Include: {', '.join(missing)}." if missing else ""
            notes.append(
                writing.feedback_en or f"Write at least {MIN_SEAL_WORDS} German words.{hint}"
            )
        feedback = (
            writing.feedback_en or "Everything you used is saved in your review."
            if passed
            else " ".join(notes)
        )
        return SealVerdict(
            horen_passed=horen_ok,
            lesen_passed=lesen_ok,
            schreiben_passed=schreiben_ok,
            mission_passed=passed,
            unlocked_next_missions=unlocked_next,
            feedback_en=feedback,
            paragraph_en=writing.learner_en,
            corrected_de=writing.corrected_de,
            corrected_en=writing.corrected_en,
        )

    def _review(self) -> ReviewCollector:
        return ReviewCollector(self._store, self.get_ledger(), list_events(self._store))

    def review_missions(self) -> list[dict[str, str]]:
        """The missions the learner can pick in the review, newest first."""
        return self._review().mission_names()

    def search_revision_database(self, query: RevisionDatabaseQuery) -> list[LedgerRevisionItem]:
        """Search strictly encountered words, tricks, and artifacts inside Stage D Ledger."""
        now = datetime.now(UTC)
        items = self._review().items(now, query.mission_id)
        needle = fold(query.search_text.strip())
        filtered = [
            item
            for item in items
            if query.category in ("all", item.category)
            and (
                not needle
                or needle in fold(f"{item.german_text} {item.english_summary} {item.mission_title}")
            )
            and not (query.only_due and item.due_iso is not None and item.due_iso > now.isoformat())
        ]
        return filtered[: max(1, query.limit)]

    def record_quick_revision(self, item_id: str, remembered: bool) -> LedgerRevisionItem:
        """Validate `item_id` against encountered items and record real FSRS-5 review."""
        known = {item.item_id: item for item in self._review().items(datetime.now(UTC))}
        if item_id not in known:
            msg = f"Revision item not found in encountered items: '{item_id}'"
            raise KeyError(msg)
        meta = known[item_id]
        rating = Rating.GOOD if remembered else Rating.AGAIN
        append_event(
            self._store,
            "WordPracticed",
            {"item_id": item_id, "rating": int(rating)},
        )
        ledger = self.get_ledger()
        state = ledger.vocabulary[item_id]
        now = datetime.now(UTC)
        elapsed = (
            max(0.0, (now - state.last_review).total_seconds() / 86400.0)
            if state.last_review
            else 0.0
        )
        recall = round(retrievability(state.stability, elapsed), 3)
        due_iso = state.due.isoformat() if state.due else None
        return replace(meta, fsrs_recall_prob=recall, due_iso=due_iso)

    def retrieve_clips(self, query: str, *, top_k: int = 3) -> list[dict[str, object]]:
        trace = self._retriever.retrieve_clips_for_rule(rule_id="", phrase=query, top_k=top_k)
        return [
            {
                "record_id": c.record_id,
                "document": c.document,
                "rrf_score": c.rrf_score,
                "metadata": c.metadata,
            }
            for c in trace.candidates
        ]

    def _has_live_llm(self) -> bool:
        """Return True iff at least one real live LLM client (non-offline) is configured."""
        if isinstance(self._primary_client, FailoverModelRouter):
            return any(
                not isinstance(p, OfflineBackupClient) for p in self._primary_client.providers
            )
        return not isinstance(self._primary_client, OfflineBackupClient)

    def co_create_mission(self, scenario_pitch: str, cefr: CefrBand) -> dict[str, object]:
        """Generate a custom scenario mission via live LLM + 5-Check Eval Gate.

        Honors anti-fake invariant: explicitly refuses with RuntimeError when no live LLM
        (Vertex AI Hydrogen, DeepSeek, or Ollama) is configured rather than faking templates.
        """
        cleaned = scenario_pitch.strip()
        if len(cleaned) < MIN_SCENARIO_PITCH_CHARS:
            msg = "Please describe a real-world German scenario (at least 5 characters)."
            raise ValueError(msg)
        if not self._has_live_llm():
            msg = (
                "Creating a mission needs an AI. Start the app with your DeepSeek or Google Vertex "
                "key. It never fakes a mission without one."
            )
            raise RuntimeError(msg)

        parts: dict[str, dict[str, Any]] = {}
        provider = ""
        context = f"CEFR level: {cefr}\nSituation: {cleaned}"
        for key, schema, about in STORY_PARTS:
            part, provider = self._write_checked_part(key, schema, about, context, parts)
            if part is None:
                msg = (
                    "The AI could not finish this story. Please try again, or word it differently."
                )
                raise RuntimeError(msg)
            parts[key] = part.model_dump()

        parts["words"]["words"] = finish_words(parts["words"]["words"])
        practice = self._write_practice(parts, context) or practice_from_library(
            parts["core"], parts["words"]["words"], cefr
        )
        number = 1 + len(self._custom_records())
        draft = blueprint_from_story(
            merge_parts(parts, practice),
            mission_id=f"{CUSTOM_PREFIX}{number:03d}",
            cefr=cefr,
            band_index=number,
            global_order=CUSTOM_ORDER_BASE + number,
            track="custom",
        )
        draft = replace(draft, title=f"{draft.title} (#{number})")
        report = self._gate.evaluate_before_publish(self._store, draft)
        if not report.passed:
            msg = f"The story did not pass its checks: {'; '.join(report.failure_reasons)}"
            raise RuntimeError(msg)
        published = self._gate.publish_verified(self._store, draft, report)
        self._insights.refresh()
        return {
            "mission_id": published.mission_id,
            "cefr": published.cefr,
            "title": published.title,
            "npc_name": published.npc_name,
            "provider": provider,
            "lifecycle_state": published.lifecycle_state,
            "content_hash": published.content_hash,
        }

    def _write_checked_part[T: BaseModel](
        self,
        key: str,
        schema: type[T],
        about: str,
        context: str,
        parts: dict[str, dict[str, Any]],
    ) -> tuple[T | None, str]:
        """Let the AI write one part until a second call finds no mistake in it.

        Returns None when it never gets there: a mission with wrong German is not published.
        """
        known = {k: parts[k] for k in ("core", "words") if k in parts}
        story = json.dumps(known, ensure_ascii=False)
        told = f"{context}\nThe story so far: {story}" if parts else context
        fixes = ""
        for _ in range(PART_TRIES):
            try:
                ans = self._harness.write_story_part(
                    schema=schema, part=about, context=told + fixes, content_check=part_problem
                )
                self._log_telemetry("co_create_mission", key, ans.telemetry)
                review = self._harness.check_part(story=told, part=ans.data.model_dump_json())
            except StructuredValidationError as exc:
                self._log_telemetry("co_create_mission", key, exc.telemetry)
                return None, exc.telemetry.provider
            self._log_telemetry("co_create_mission", f"{key}_check", review.telemetry)
            if OFFLINE_TIER in (ans.telemetry.provider, review.telemetry.provider):
                return None, OFFLINE_TIER
            if not review.data.problems:
                return ans.data, ans.telemetry.provider
            fixes = (
                f"\nYour last version: {ans.data.model_dump_json()}"
                f"\nKeep what is right and fix these mistakes: {review.data.problems}"
            )
        return None, ""

    def _write_practice(
        self, parts: dict[str, dict[str, Any]], context: str
    ) -> dict[str, Any] | None:
        """Practice that fits the story, or None when the AI cannot write it without mistakes."""
        if self._primary_client.provider_tier == "ollama_local":
            return None  # The small local model taught wrong German here.
        part, _ = self._write_checked_part(
            "practice", StoryPractice, PRACTICE_ABOUT, context, parts
        )
        return as_practice(part) if part else None

    def _custom_records(self) -> list[Record]:
        recs = self._store.list_records("story")
        return [rec for rec in recs if rec.metadata.get("track") == "custom"]

    def list_custom_missions(self) -> list[dict[str, object]]:
        """The learner's own missions, newest first. They are always open."""
        done = set(self.get_ledger().completed_missions)
        rows = [
            MissionHistorySummary(
                mission_id=str(rec.metadata["mission_id"]),
                cefr=cast(CefrBand, rec.metadata["cefr"]),
                band_index=int(rec.metadata["band_index"]),
                track="custom",
                title=str(rec.metadata["title"]),
                status="completed" if rec.metadata["mission_id"] in done else "unlocked",
                completed_runs=1 if rec.metadata["mission_id"] in done else 0,
                **card_details(rec),  # pyright: ignore[reportArgumentType]
            )
            for rec in self._custom_records()
        ]
        return [asdict(row) for row in sorted(rows, key=lambda r: -r.band_index)]

    def check_sentence_quick(self, text_de: str) -> dict[str, Any]:
        verdict = detect_german_turn(text_de)
        lex_res = self._lexicon.validate_surface(text_de)
        return {
            "is_german": verdict.is_german,
            "english_ratio": verdict.english_ratio,
            "reason": verdict.reason,
            "lexicon_ok": lex_res.ok,
            "unknown_tokens": list(lex_res.unknown_tokens),
        }
