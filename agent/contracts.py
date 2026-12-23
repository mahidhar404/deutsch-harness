"""Phase 3 Pure AI Layer Contracts: Live LLM Routing, NPC Actor & Independent Streamer Coach.

INVARIANT: `agent/` NEVER imports from `backend/` or `evals/` (enforced by AST boundary test).
Implementation Status: ARCHITECTURAL INTERFACE SCAFFOLD (ready for Mahi to implement).

TODO(mahi) — Phase 3 Implementation Checklist:
1. Implement `VertexHydrogenClient` (PRIMARY key model: Vertex AI OpenAI-compatible global
   endpoint using `google/gemini-4-hydrogen` at `thinking_level="high"` via `reasoning_effort`,
   refreshing ADC OAuth2 tokens before ~1-hour expiry, and applying task-sized token headroom:
   `DEFAULT_TURN_MAX_TOKENS = 2048` for live turns and `DEFAULT_MISSION_GEN_MAX_TOKENS = 8192`
   for full Co-Create mission blueprints so high-level reasoning tokens never starve JSON output),
   `DeepSeekClient` (secondary cloud fallback & cross-model judge), and `OllamaClient`
   (`gemma4:12b-mlx` local fallback) in
   `agent/models.py` with timeouts + bounded exponential backoff on retryable errors only
   (`429`, `503`, timeout), plus an explicitly flagged Offline Backup adapter when ALL live
   providers are down.
2. Author SHA-256 content-hashed, prefix-cache-ordered prompts in `agent/instructions/`:
   - `npc_character.md` (stable persona + guardrails first; XML-delimited learner turn last).
   - `streamer_coach.md` (isolated fresh context — zero NPC reasoning trace!).
3. Implement `StructuredValidator` in `agent/structured.py` with `MAX_RETRIES = 3` retry-with-
   feedback listing rejected tokens from the injected lexicon checker callback.
4. Implement `MissionHarness` in `agent/harness.py` orchestrating NPC Actor -> Streamer Coach
   and `StubModelClient` in `agent/stub.py` for 100% offline deterministic CI tests.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import Any, Literal, Protocol

from pydantic import BaseModel, Field, field_validator

TurnStatus = Literal["green", "amber", "rose"]
NpcToneState = Literal["strict_sie", "sweet_du"]
ProviderTier = Literal["vertex_ai", "deepseek_api", "ollama_local", "offline_backup_cache", "stub"]
ThinkingLevel = Literal["minimal", "low", "medium", "high", "xhigh"]

DEFAULT_VERTEX_MODEL = "google/gemini-4-hydrogen"
DEFAULT_VERTEX_THINKING_LEVEL: ThinkingLevel = "high"
DEFAULT_TURN_MAX_TOKENS = 2048
DEFAULT_MISSION_GEN_MAX_TOKENS = 8192


class NpcReply(BaseModel):
    """Strict validated output from the Live NPC Character LLM."""

    reply_de: str = Field(min_length=1)
    subtitle_en: str = Field(min_length=1)
    hidden_tone: NpcToneState
    emotional_expression: Literal[
        "strict", "skeptical", "warming", "sweet", "offended", "convinced"
    ]
    objective_progress_delta: int = Field(ge=0, le=1)
    branch_triggered: str | None = None
    cultural_codex_tags: list[str] = Field(default_factory=list)


class StreamerChatMessage(BaseModel):
    """One crisp, B1-validated live viewer reaction in the right-rail Streamer Chat."""

    handle: str = Field(min_length=2, max_length=24)
    message: str = Field(min_length=1, max_length=180)
    subtitle_en: str = Field(default="", max_length=240)
    tone: Literal["green", "amber", "rose", "neutral"]
    clip_rule_id: str | None = None

    @field_validator("handle")
    @classmethod
    def _always_with_at_sign(cls, value: str) -> str:
        return value if value.startswith("@") else f"@{value}"


class GoalCheck(BaseModel):
    """One goal the learner's message earned, with the words that earned it."""

    goal: int = Field(ge=1, le=5)
    evidence_de: str = Field(min_length=1)


class CorrectionResult(BaseModel):
    """Independent Streamer Coach evaluation (fresh context, zero generator CoT leak)."""

    status: TurnStatus
    span: str | None = None
    correction_de: str | None = None
    rule_id: str = "NONE"
    explanation_en: str = ""
    tone_matched_bonus: bool = False
    tips_awarded: int = Field(default=0, ge=0, le=20)
    streamer_feed: list[StreamerChatMessage] = Field(min_length=1, max_length=4)
    learner_en: str = ""
    tone_ok: bool = True
    goals_met: list[GoalCheck] = Field(default_factory=list)
    still_missing_en: str = ""

    @field_validator("explanation_en", "learner_en", "still_missing_en", mode="before")
    @classmethod
    def _null_is_nothing_to_say(cls, value: object) -> object:
        """Small models send null instead of an empty string. That is no reason to ask again."""
        return "" if value is None else value

    @field_validator("goals_met", mode="before")
    @classmethod
    def _null_is_no_goal(cls, value: object) -> object:
        return [] if value is None else value


class WritingReview(BaseModel):
    """Judgement of the short text that closes a mission."""

    passes: bool
    learner_en: str = ""
    corrected_de: str | None = None
    corrected_en: str | None = None
    feedback_en: str = Field(min_length=1)


class SlipCheck(BaseModel):
    """Second opinion on a correction, so the learner is never told that good German is wrong."""

    reason_en: str = Field(min_length=1)
    original_is_wrong: bool
    tone_is_wrong: bool


class PartReview(BaseModel):
    """Everything that is wrong with one AI-written part. Empty means it can be taught."""

    problems: list[str] = Field(default_factory=list, max_length=12)


class MissionGateVerdict(BaseModel):
    """3-Gate anti-gaming verdict evaluated before passing a mission."""

    german_only_gate: bool
    narrative_goal_gate: bool
    concept_mastery_gate: bool
    passed: bool
    followup_prompt_de: str | None = None


@dataclass(frozen=True)
class ModelTelemetry:
    """Full provenance span logged to append-only `model_calls` (never written by stubs)."""

    provider: ProviderTier
    model_id: str
    prompt_hash: str
    attempts: int
    passed: bool
    latency_ms: int
    input_tokens: int
    output_tokens: int
    thinking_level: ThinkingLevel | None = None
    error: str | None = None


@dataclass(frozen=True)
class Answer[T: BaseModel]:
    """Typed envelope pairing validated structured output with call provenance."""

    data: T
    telemetry: ModelTelemetry


class ModelClient(Protocol):
    """Provider-agnostic LLM client (Vertex AI Hydrogen High -> DeepSeek -> Ollama -> Offline)."""

    @property
    def provider_tier(self) -> ProviderTier: ...
    @property
    def model_id(self) -> str: ...
    @property
    def thinking_level(self) -> ThinkingLevel | None: ...
    def complete_json(  # noqa: PLR0913 - one call, keyword only
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        schema_name: str,
        timeout_s: float = 20.0,
        max_tokens: int | None = None,
        json_schema: dict[str, Any] | None = None,
    ) -> tuple[str, int, int]: ...


LexiconCheckFn = Callable[[str], tuple[bool, tuple[str, ...]]]


@dataclass(frozen=True)
class ValidationRequest[T: BaseModel]:
    """Grouped parameters for bounded structured generation."""

    schema: type[T]
    system_prompt: str
    user_prompt: str
    lexicon_check: LexiconCheckFn | None = None
    thinking_level: ThinkingLevel | None = DEFAULT_VERTEX_THINKING_LEVEL
    max_tokens: int = DEFAULT_TURN_MAX_TOKENS
    max_retries: int = 3
    timeout_s: float = 60.0
    # Send the schema with the call, so a local model can only write JSON that fits it.
    enforce_schema: bool = False
    # Says what is wrong with a valid answer, or None. The reason goes into the next attempt.
    content_check: Callable[[T], str | None] | None = None


class StructuredValidatorProtocol(Protocol):
    """Bounded retry-with-feedback validator (MAX_RETRIES = 3)."""

    def generate_validated[T: BaseModel](
        self,
        *,
        client: ModelClient,
        request: ValidationRequest[T],
    ) -> Answer[T]: ...


class MissionHarnessProtocol(Protocol):
    """Isolated 2-call pipeline: Live NPC Character Actor -> Independent Streamer Coach."""

    def run_npc_turn(
        self,
        *,
        mission_context: str,
        episodic_memory: str,
        learner_message: str,
    ) -> Answer[NpcReply]: ...

    def run_streamer_coach(
        self,
        *,
        learner_message: str,
        npc_reply_de: str,
        npc_hidden_tone: NpcToneState,
        active_rules_context: str,
    ) -> Answer[CorrectionResult]: ...
