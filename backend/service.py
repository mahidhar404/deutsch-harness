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
from dataclasses import asdict, replace
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Literal

from agent.contracts import (
    DEFAULT_VERTEX_MODEL,
    DEFAULT_VERTEX_THINKING_LEVEL,
    ModelClient,
    ModelTelemetry,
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
from backend.campaign import CefrBand, MissionBlueprint, MissionTrack
from backend.config import fold
from backend.events import SkillLedger, append_event, replay_ledger, verify_chain
from backend.exams import BossExamEngine
from backend.fsrs import Rating, retrievability
from backend.interfaces import (
    LedgerRevisionItem,
    RevisionDatabaseQuery,
    SealSubmission,
    SealVerdict,
    TurnRequest,
    TurnResponse,
)
from backend.lexicon import Lexicon, detect_german_turn, tokenize_german
from backend.planner import MissionNavigator, MissionPlanner
from backend.rag import HybridRetriever
from backend.seed_campaign import (
    CampaignSeeder,
    MissionPublicationGate,
    mission_from_record,
)
from backend.store import Record, Store

TIP_COST_HINT = 10
MIN_SEAL_WORDS = 8
MIN_SCENARIO_PITCH_CHARS = 5
REQUIRED_OBJECTIVES_COUNT = 3
SEAL_READY_TRUST = 60
TRUST_BASE = 20
TRUST_DELTA_STEP = 25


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
    """Assemble live 3-model router from environment variables + explicit offline backup."""
    providers: list[ModelClient] = []
    project_id = os.environ.get("GOOGLE_CLOUD_PROJECT", "").strip()
    cred_path_str = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS", "").strip()
    if project_id and cred_path_str and Path(cred_path_str).is_file():
        raw_level = os.environ.get("VERTEX_THINKING_LEVEL", DEFAULT_VERTEX_THINKING_LEVEL)
        level: ThinkingLevel = (
            raw_level
            if raw_level in ("low", "medium", "high", "xhigh")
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
                model_id=os.environ.get("DEEPSEEK_MODEL", "deepseek-chat"),
            )
        )

    ollama_url = os.environ.get("OLLAMA_BASE_URL", "").strip()
    if ollama_url:
        base = ollama_url.rstrip("/")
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
        if auto_seed and not store.get("story", ["mission:A1-001"]):
            CampaignSeeder().seed_all(store)
        self._lexicon = Lexicon.from_store(store)
        self._retriever = retriever or HybridRetriever(store)
        self._planner = MissionPlanner(store)
        self._navigator = MissionNavigator(store, self._planner)
        self._exams = BossExamEngine(store)
        self._gate = MissionPublicationGate()
        primary = model_client or build_default_model_router()
        self._primary_client: ModelClient = primary
        self._harness = MissionHarness(
            npc_client=primary,
            coach_client=coach_client or primary,
        )
        self._trust_by_mission: dict[str, int] = {}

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
                "error": telemetry.error or "",
            },
        )
        self._store.append("model_calls", rec)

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
        return {
            "active_cefr": self._planner.difficulty_tier(ledger),
            "recommended_mission_id": recommended,
            "unlocked_count": len(unlocked),
            "completed_count": len(ledger.completed_missions),
            "passed_boss_exams": list(ledger.passed_boss_exams),
            "ledger_summary": {
                "vocabulary_count": len(ledger.vocabulary),
                "grammar_rules_tracked": len(ledger.grammar_stats),
                "listening_count": len(ledger.listening_clips),
                "reading_count": len(ledger.reading_docs),
                "writing_turns": ledger.writing_turns,
                "paragraphs_count": len(ledger.paragraphs),
                "german_turn_rate": ledger.german_turn_rate,
                "tips_balance": ledger.tips_balance,
                "tone_matches": ledger.tone_matches,
            },
        }

    def list_band_missions(
        self,
        band: CefrBand,
        track: MissionTrack,
    ) -> list[dict[str, object]]:
        ledger = self.get_ledger()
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
                "writing_prompt_en": seal.writing_prompt_en,
                "required_target_words": list(seal.required_target_words),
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
        passed, score, feedback = self._exams.grade_submission(mission_id, answers)
        if passed:
            append_event(
                self._store,
                "BossExamPassed",
                {"exam_id": mission_id, "score": score},
            )
            append_event(
                self._store,
                "MissionPassed",
                {"mission_id": mission_id, "score": score},
            )
        ledger = self.get_ledger()
        return {
            "mission_id": mission_id,
            "passed": passed,
            "score": score,
            "feedback": feedback,
            "next_recommended_mission": self._planner.next_recommended_mission(ledger),
        }

    def submit_live_turn(self, req: TurnRequest) -> TurnResponse:
        """Execute Stage B live turn with German-only gate, Hybrid RAG & isolated NPC->Coach."""
        mission = self._load_mission(req.mission_id)
        trust = self._trust_by_mission.get(req.mission_id, TRUST_BASE)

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
                trust_score=trust,
                streamer_messages=(
                    {
                        "handle": "@deutsch_guard",
                        "message": "Blockiert! Schreib deinen Satz auf Deutsch — du schaffst das!",
                        "subtitle_en": "Blocked! Write your sentence in German — you've got this!",
                        "tone": "rose",
                    },
                ),
                provider_tier="deterministic_gate",
                mission_ready_for_seal=False,
                emotional_expression="skeptical",
                explanation_en="Deterministic German-only gate: switch to German to advance trust.",
            )

        # 2. Spoiler-free episodic memory retrieval
        mem_trace = self._retriever.retrieve_episodic_memory(
            query=req.learner_text,
            current_mission_order=mission.global_order,
            npc_name=mission.npc_name,
            top_k=3,
        )
        memory_text = "\n".join(c.document for c in mem_trace.candidates)
        mission_ctx = (
            f"Mission {mission.mission_id} ({mission.cefr}): {mission.title}. "
            f"NPC: {mission.npc_name} — {mission.npc_persona}. "
            f"Initial hidden_tone: {mission.initial_hidden_tone}. "
            f"Objectives: {'; '.join(mission.objectives_en)}."
        )
        rules_ctx = "; ".join(
            f"{t.internal_rule_id}: {t.snapped_phrase}" for t in mission.playground.puzzle_tricks
        )

        # 3. Isolated 2-call AI harness (NPC Actor -> Independent Streamer Coach)
        npc_ans = self._harness.run_npc_turn(
            mission_context=mission_ctx,
            episodic_memory=memory_text,
            learner_message=req.learner_text,
        )
        self._log_telemetry("npc_turn", req.mission_id, npc_ans.telemetry)

        coach_ans = self._harness.run_streamer_coach(
            learner_message=req.learner_text,
            npc_reply_de=npc_ans.data.reply_de,
            npc_hidden_tone=npc_ans.data.hidden_tone,
            active_rules_context=rules_ctx,
        )
        self._log_telemetry("streamer_coach", req.mission_id, coach_ans.telemetry)

        # 4. Append-only event persistence & honest progression
        append_event(
            self._store,
            "TurnLogged",
            {
                "mission_id": req.mission_id,
                "is_german": coach_ans.data.status != "rose",
                "status": coach_ans.data.status,
            },
        )
        if coach_ans.data.rule_id and coach_ans.data.rule_id != "NONE":
            append_event(
                self._store,
                "CorrectionLogged",
                {
                    "mission_id": req.mission_id,
                    "rule_id": coach_ans.data.rule_id,
                    "clean": coach_ans.data.status == "green",
                },
            )
        if coach_ans.data.tone_matched_bonus:
            append_event(
                self._store,
                "ToneMatched",
                {"mission_id": req.mission_id, "bonus_tips": coach_ans.data.tips_awarded},
            )

        if coach_ans.data.status != "rose" and npc_ans.data.objective_progress_delta > 0:
            trust = min(100, trust + TRUST_DELTA_STEP)
            self._trust_by_mission[req.mission_id] = trust

        ledger = self.get_ledger()
        feed = tuple(
            {
                "handle": msg.handle,
                "message": msg.message,
                "subtitle_en": msg.subtitle_en or coach_ans.data.explanation_en,
                "tone": msg.tone,
                "clip_rule_id": msg.clip_rule_id or "",
            }
            for msg in coach_ans.data.streamer_feed
        )
        return TurnResponse(
            status=coach_ans.data.status,
            npc_reply_de=npc_ans.data.reply_de,
            npc_subtitle_en=npc_ans.data.subtitle_en,
            npc_audio_url=None,
            learner_audio_url=None,
            tone_matched_popup=coach_ans.data.tone_matched_bonus,
            tips_delta=coach_ans.data.tips_awarded,
            tips_balance=ledger.tips_balance,
            trust_score=trust,
            streamer_messages=feed,
            provider_tier=npc_ans.telemetry.provider,
            mission_ready_for_seal=trust >= SEAL_READY_TRUST,
            emotional_expression=npc_ans.data.emotional_expression,
            branch_triggered=npc_ans.data.branch_triggered,
            correction_span=coach_ans.data.span,
            correction_de=coach_ans.data.correction_de,
            explanation_en=coach_ans.data.explanation_en,
            rule_id=coach_ans.data.rule_id,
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
        first_card = mission.playground.word_cards[0]
        return f"1-Word Lifebuoy: '{first_card.german_word}' ({first_card.english_meaning})"

    def submit_seal_the_deal(self, sub: SealSubmission) -> SealVerdict:
        """Verify Stage C (Hören + Lesen + Schreiben) and update FSRS-5 + 6-section ledger."""
        mission = self._load_mission(sub.mission_id)
        seal = mission.seal_the_deal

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
        folded_tokens = {fold(tok) for tok in tokens}
        has_targets = all(fold(w) in folded_tokens for w in seal.required_target_words)
        schreiben_ok = verdict.is_german and len(tokens) >= MIN_SEAL_WORDS and has_targets

        passed = horen_ok and lesen_ok and schreiben_ok
        if horen_ok:
            append_event(
                self._store,
                "SkillArtifactCompleted",
                {"skill": "listening", "artifact_id": f"listen:{mission.mission_id}"},
            )
        if lesen_ok:
            append_event(
                self._store,
                "SkillArtifactCompleted",
                {"skill": "reading", "artifact_id": f"read:{mission.mission_id}"},
            )
        if schreiben_ok:
            append_event(
                self._store,
                "SkillArtifactCompleted",
                {"skill": "paragraph", "artifact_id": f"para:{mission.mission_id}"},
            )

        for card in mission.playground.word_cards:
            append_event(
                self._store,
                "WordPracticed",
                {
                    "item_id": card.word_id,
                    "rating": int(Rating.GOOD if passed else Rating.HARD),
                },
            )

        if passed:
            append_event(self._store, "MissionPassed", {"mission_id": mission.mission_id})
            if mission.is_boss_exam:
                append_event(self._store, "BossExamPassed", {"exam_id": mission.mission_id})
            run_num = self._store.count("story_runs") + 1
            self._store.append(
                "story_runs",
                Record(
                    id=f"run:{mission.mission_id}:{run_num:04d}",
                    document=f"Completed {mission.mission_id}: {sub.paragraph_de[:120]}",
                    metadata={
                        "mission_id": mission.mission_id,
                        "payload": json.dumps(
                            {
                                "mission_id": mission.mission_id,
                                "completed_at": datetime.now(UTC).isoformat(),
                                "paragraph_de": sub.paragraph_de,
                            },
                            ensure_ascii=False,
                        ),
                    },
                ),
            )

        ledger = self.get_ledger()
        unlocked_next = tuple(
            mid
            for mid in self._planner.unlocked_missions(ledger)
            if mid not in ledger.completed_missions
        )[:3]
        notes: list[str] = []
        if not horen_ok:
            notes.append("Replay the Hören voice note to confirm the detail.")
        if not lesen_ok:
            notes.append("Check the Lesen clauses again to spot the trap.")
        if not schreiben_ok:
            missing = [w for w in seal.required_target_words if fold(w) not in folded_tokens]
            hint = f" Include: {', '.join(missing)}." if missing else ""
            notes.append(f"Write at least {MIN_SEAL_WORDS} natural German words.{hint}")
        feedback = (
            "Mission Passed! All 6 Skill Ledger sections & FSRS-5 intervals updated."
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
        )

    def _encountered_missions(self, ledger: SkillLedger) -> list[MissionBlueprint]:
        ids = list(
            dict.fromkeys(
                [*ledger.completed_missions, self._planner.next_recommended_mission(ledger)]
            )
        )
        recs = self._store.get("story", [f"mission:{mid}" for mid in ids])
        return [mission_from_record(rec) for rec in recs]

    def _collect_mission_revision_items(
        self,
        mission: MissionBlueprint,
        ledger: SkillLedger,
        now: datetime,
    ) -> list[LedgerRevisionItem]:
        """Collect all 6 Stage D categories for a single encountered mission."""
        items: list[LedgerRevisionItem] = []
        for card in mission.playground.word_cards:
            state = ledger.vocabulary.get(card.word_id)
            prob = (
                round(
                    retrievability(
                        state.stability,
                        max(0.0, (now - state.last_review).total_seconds() / 86400.0),
                    ),
                    3,
                )
                if state and state.last_review
                else 0.5
            )
            items.append(
                LedgerRevisionItem(
                    item_id=card.word_id,
                    category="word",
                    cefr=mission.cefr,
                    german_text=card.german_word,
                    english_summary=f"{card.english_meaning} — {card.context_sentence_en}",
                    fsrs_recall_prob=prob,
                    due_iso=state.due.isoformat() if state and state.due else None,
                    audio_clip_id=card.audio_clip_id,
                )
            )
        items.extend(
            LedgerRevisionItem(
                item_id=trick.trick_id,
                category="trick",
                cefr=trick.cefr,
                german_text=f"{trick.trigger_phrase} → {trick.snapped_phrase}",
                english_summary=trick.learner_analogy_en,
                fsrs_recall_prob=0.85,
                due_iso=None,
            )
            for trick in mission.playground.puzzle_tricks
        )
        if mission.playground.rejected_applicant_voicemail_de:
            items.append(
                LedgerRevisionItem(
                    item_id=f"voicemail:{mission.mission_id}",
                    category="listening",
                    cefr=mission.cefr,
                    german_text=mission.playground.rejected_applicant_voicemail_de,
                    english_summary=mission.playground.rejected_applicant_voicemail_en,
                    fsrs_recall_prob=0.82,
                    due_iso=None,
                )
            )
        items.append(
            LedgerRevisionItem(
                item_id=f"listen:{mission.mission_id}",
                category="listening",
                cefr=mission.cefr,
                german_text=mission.seal_the_deal.listening_voice_note_de,
                english_summary=mission.seal_the_deal.listening_question_en,
                fsrs_recall_prob=0.86,
                due_iso=None,
            )
        )
        items.append(
            LedgerRevisionItem(
                item_id=f"read:{mission.mission_id}",
                category="reading",
                cefr=mission.cefr,
                german_text=mission.seal_the_deal.reading_doc_title,
                english_summary=" | ".join(mission.seal_the_deal.reading_clauses_de[:2]),
                fsrs_recall_prob=0.84,
                due_iso=None,
            )
        )
        if ledger.writing_turns > 0:
            items.append(
                LedgerRevisionItem(
                    item_id=f"write:{mission.mission_id}",
                    category="writing",
                    cefr=mission.cefr,
                    german_text=f"{mission.title} ({ledger.writing_turns} live turns)",
                    english_summary=(
                        f"German turn rate: {round(ledger.german_turn_rate * 100)}% "
                        f"across active Stage B dialogues."
                    ),
                    fsrs_recall_prob=0.88,
                    due_iso=None,
                )
            )
        for run in self._navigator.reopen_mission_history(self._store, mission.mission_id):
            para = str(run.get("paragraph_de", "")).strip()
            if para:
                items.append(
                    LedgerRevisionItem(
                        item_id=f"para:{mission.mission_id}",
                        category="paragraph",
                        cefr=mission.cefr,
                        german_text=para,
                        english_summary=f"Seal-the-Deal confirmation ({mission.mission_id})",
                        fsrs_recall_prob=0.9,
                        due_iso=None,
                    )
                )
                break
        return items

    def search_revision_database(self, query: RevisionDatabaseQuery) -> list[LedgerRevisionItem]:
        """Search strictly encountered words, tricks, and artifacts inside Stage D Ledger."""
        ledger = self.get_ledger()
        now = datetime.now(UTC)
        items: list[LedgerRevisionItem] = []
        for mission in self._encountered_missions(ledger):
            items.extend(self._collect_mission_revision_items(mission, ledger, now))

        needle = fold(query.search_text.strip())
        filtered = [
            item
            for item in items
            if query.category in ("all", item.category)
            and (not needle or needle in fold(f"{item.german_text} {item.english_summary}"))
            and not (query.only_due and item.due_iso is not None and item.due_iso > now.isoformat())
        ]
        return filtered[: max(1, query.limit)]

    def record_quick_revision(self, item_id: str, remembered: bool) -> LedgerRevisionItem:
        """Validate `item_id` against encountered items and record real FSRS-5 review."""
        known = {
            item.item_id: item
            for item in self.search_revision_database(RevisionDatabaseQuery(limit=200))
        }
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
        return LedgerRevisionItem(
            item_id=item_id,
            category=meta.category,
            cefr=meta.cefr,
            german_text=meta.german_text,
            english_summary=meta.english_summary,
            fsrs_recall_prob=recall,
            due_iso=due_iso,
            audio_clip_id=meta.audio_clip_id,
        )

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
                "Live LLM required for Co-Create: configure Vertex AI "
                "(GOOGLE_CLOUD_PROJECT + GOOGLE_APPLICATION_CREDENTIALS), DEEPSEEK_API_KEY, "
                "or OLLAMA_BASE_URL in your local .env. DeutschHarness never fakes custom "
                "missions with offline boilerplate."
            )
            raise RuntimeError(msg)

        # Find the first unviewed (mutable) non-boss slot in the selected band's Top-50 Core
        target_slot: MissionBlueprint | None = None
        for idx in range(1, 51):
            if idx % 5 == 0:
                continue
            mid = f"{cefr}-{idx:03d}"
            recs = self._store.get("story", [f"mission:{mid}"])
            if not recs:
                continue
            candidate = mission_from_record(recs[0])
            if candidate.lifecycle_state != "published_immutable":
                target_slot = candidate
                break

        if target_slot is None:
            msg = f"All mutable Core Top-50 slots in {cefr} have already been viewed and frozen."
            raise ValueError(msg)

        sys_prompt = (
            "You are a Goethe-Institut German curriculum designer. Given a learner's scenario "
            "pitch and CEFR level, output STRICT JSON with keys: "
            "title (string, include NPC name), arc_name (string), npc_name (string), "
            "npc_persona (string), objectives_en (array of 3 concise English goals). "
            "Keep zero textbook grammar jargon."
        )
        user_prompt = f"CEFR: {cefr}\nScenario pitch: {cleaned}\nReturn JSON only."
        raw_text, in_tok, out_tok = self._primary_client.complete_json(
            system_prompt=sys_prompt,
            user_prompt=user_prompt,
            schema_name="CoCreateMission",
            max_tokens=2048,
        )
        active_provider = self._primary_client.provider_tier
        telemetry = ModelTelemetry(
            provider=active_provider,
            model_id=self._primary_client.model_id,
            thinking_level=self._primary_client.thinking_level,
            prompt_hash="co_create_v1",
            attempts=1,
            passed=active_provider != "offline_backup",
            latency_ms=0,
            input_tokens=in_tok,
            output_tokens=out_tok,
        )
        self._log_telemetry("co_create_mission", target_slot.mission_id, telemetry)
        if active_provider == "offline_backup":
            msg = (
                "All live LLM providers failed during Co-Create; refusing to fabricate a "
                "custom mission from offline cache."
            )
            raise RuntimeError(msg)

        parsed = json.loads(raw_text)
        objectives = tuple(
            str(x) for x in parsed.get("objectives_en", [])[:REQUIRED_OBJECTIVES_COUNT]
        )
        if len(objectives) != REQUIRED_OBJECTIVES_COUNT:
            objectives = target_slot.objectives_en

        updated = replace(
            target_slot,
            arc_name=str(parsed.get("arc_name") or target_slot.arc_name),
            title=str(parsed.get("title") or f"{cleaned} — {target_slot.npc_name}"),
            npc_name=str(parsed.get("npc_name") or target_slot.npc_name),
            npc_persona=str(parsed.get("npc_persona") or target_slot.npc_persona),
            objectives_en=objectives,
            lifecycle_state="draft",
            first_viewed_at=None,
        )
        report = self._gate.evaluate_before_publish(self._store, updated)
        published = self._gate.publish_verified(self._store, updated, report)
        return {
            "mission_id": published.mission_id,
            "cefr": published.cefr,
            "title": published.title,
            "npc_name": published.npc_name,
            "provider": active_provider,
            "lifecycle_state": published.lifecycle_state,
            "content_hash": published.content_hash,
        }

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
