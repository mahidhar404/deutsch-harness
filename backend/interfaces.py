"""Phase 6 Architectural Contracts: Mission Service Gateway, Piper TTS, FastAPI Web & MCP Server.

Implementation Status: ARCHITECTURAL INTERFACE SCAFFOLD (ready for Mahi to implement).

TODO(mahi) — Phase 6 Implementation Checklist:
1. Implement `MissionService` in `backend/service.py` — the SINGLE authorized gateway from
   `backend/` to `agent/`, enforcing German-only turn gating, hidden dynamic tone bonuses
   (`+10` Tips), 3-Gate Mission Passed verification, and append-only `events`/`model_calls` writes.
2. Implement `PiperSpeechSynthesizer` in `backend/tts.py` using `data/models/piper/` ONNX voices
   to synthesize BOTH tone-inflected NPC lines AND the learner's own German sentences on demand.
3. Implement `backend/web.py` (FastAPI bound strictly to `127.0.0.1`, zero server-side answer key
   leakage) + `backend/cli.py` + `backend/mcp_server.py` (least-privilege stdio MCP for `jana-mcp`).
4. Build `web/` (React 19 + strict TypeScript, zero `any`, zero 3D/WebGL, talking ONLY via
   `web/src/lib/api.ts`) with fixed-height scrollable panels matching our approved simulator.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Literal, Protocol

RevisionCategory = Literal["word", "trick", "listening", "reading", "writing", "paragraph"]
VoiceProfile = Literal["npc_female_eva", "npc_male_thorsten", "learner_de"]


@dataclass(frozen=True)
class TurnRequest:
    """Client payload submitted when the learner sends a German turn in Stage B."""

    mission_id: str
    learner_text: str


@dataclass(frozen=True)
class TurnResponse:
    """Public client DTO returned to web/cli (never exposes hidden NPC goals or answer keys)."""

    status: Literal["green", "amber", "rose"]
    npc_reply_de: str
    npc_subtitle_en: str
    npc_audio_url: str | None
    learner_audio_url: str | None
    tone_matched_popup: bool
    tips_delta: int
    tips_balance: int
    trust_score: int
    streamer_messages: tuple[dict[str, str], ...]
    provider_tier: str
    mission_ready_for_seal: bool
    emotional_expression: str = "neutral"
    branch_triggered: str | None = None
    correction_span: str | None = None
    correction_de: str | None = None
    explanation_en: str | None = None
    rule_id: str = "NONE"
    goals_met: tuple[bool, ...] = ()
    new_goals: tuple[int, ...] = ()
    tone_ok: bool = True
    learner_en: str = ""
    still_missing_en: str = ""


@dataclass(frozen=True)
class SealSubmission:
    """Stage C multi-modal submission (Hören + Lesen + Schreiben)."""

    mission_id: str
    listening_choice_index: int
    reading_trap_clause_index: int
    paragraph_de: str


@dataclass(frozen=True)
class SealVerdict:
    """Result of Stage C verification + automatic 6-Section Skill Ledger update."""

    horen_passed: bool
    lesen_passed: bool
    schreiben_passed: bool
    mission_passed: bool
    unlocked_next_missions: tuple[str, ...]
    feedback_en: str
    paragraph_en: str = ""
    corrected_de: str = ""
    corrected_en: str = ""


class SpeechSynthesizerProtocol(Protocol):
    """Offline Piper ONNX German voice engine for both NPC lines and learner sentences."""

    def synthesize(
        self,
        text_de: str,
        *,
        voice: VoiceProfile,
        rate: float = 1.0,
    ) -> Path: ...


@dataclass(frozen=True)
class LedgerRevisionItem:
    """Single encountered item inside the Stage D Searchable Personal Revision Database."""

    item_id: str
    category: Literal["word", "trick", "listening", "reading", "writing", "paragraph"]
    cefr: str
    german_text: str
    english_summary: str
    fsrs_recall_prob: float
    due_iso: str | None
    audio_clip_id: str | None = None
    note_en: str = ""
    lines: tuple[tuple[str, str], ...] = ()
    emoji: str = ""
    mission_id: str = ""
    mission_title: str = ""


@dataclass(frozen=True)
class RevisionDatabaseQuery:
    """Filter/search query over strictly encountered (unlocked) learner items."""

    search_text: str = ""
    category: Literal["all", "word", "trick", "listening", "reading", "writing", "paragraph"] = (
        "all"
    )
    only_due: bool = False
    limit: int = 50
    mission_id: str = ""  # Empty for every mission.


class MissionServiceProtocol(Protocol):
    """Single backend -> agent gateway orchestrating Stages A, B, C, and D."""

    def submit_live_turn(self, req: TurnRequest) -> TurnResponse: ...
    def spend_hype_tip(self, mission_id: str, tool: Literal["word_hint", "npc_intel"]) -> str: ...
    def submit_seal_the_deal(self, sub: SealSubmission) -> SealVerdict: ...
    def search_revision_database(
        self, query: RevisionDatabaseQuery
    ) -> list[LedgerRevisionItem]: ...
    def record_quick_revision(self, item_id: str, remembered: bool) -> LedgerRevisionItem: ...


class McpToolServerProtocol(Protocol):
    """Least-privilege stdio MCP tool boundary (Store owned by server, never raw paths)."""

    def get_mission_board(self) -> dict[str, object]: ...
    def check_sentence(self, text_de: str) -> dict[str, object]: ...
    def retrieve_clips(self, query: str, top_k: int = 3) -> list[dict[str, object]]: ...
    def get_mastery_ledger(self) -> dict[str, object]: ...
