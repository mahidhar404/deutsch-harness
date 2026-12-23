"""Isolated 2-Call Mission Harness: Live NPC Character Actor -> Independent Streamer Coach.

INVARIANT:
- Zero imports from `backend/` or `evals/`.
- Generator-Evaluator Isolation: Streamer Coach receives ONLY concrete turn artifacts
  (never NPC system instructions or reasoning traces).
- All untrusted inputs are wrapped in XML delimiters (`<learner_input>`, `<retrieved_context>`).
"""

from __future__ import annotations

import json
from collections.abc import Callable
from pathlib import Path

from pydantic import BaseModel

from agent.contracts import (
    DEFAULT_MISSION_GEN_MAX_TOKENS,
    DEFAULT_TURN_MAX_TOKENS,
    Answer,
    CorrectionResult,
    LexiconCheckFn,
    ModelClient,
    NpcReply,
    NpcToneState,
    PartReview,
    SlipCheck,
    ValidationRequest,
    WritingReview,
)
from agent.prompts import INSTRUCTIONS_DIR, load_instruction, wrap_untrusted
from agent.structured import StructuredValidator

STORY_TIMEOUT_S = 60.0
# The learner waits for these. A cloud model that hangs is asked once more, then the next one is.
TURN_TIMEOUT_S = 12.0


class MissionHarness:
    """Orchestrates NPC Character Actor and Independent Streamer Chat Coach."""

    def __init__(
        self,
        *,
        npc_client: ModelClient,
        coach_client: ModelClient | None = None,
        validator: StructuredValidator | None = None,
        lexicon_check: LexiconCheckFn | None = None,
        instructions_dir: Path = INSTRUCTIONS_DIR,
    ) -> None:
        self._npc_client = npc_client
        self._coach_client = coach_client or npc_client
        self._validator = validator or StructuredValidator()
        self._lexicon_check = lexicon_check
        self._npc_prompt = load_instruction("npc_character", instructions_dir)
        self._coach_prompt = load_instruction("streamer_coach", instructions_dir)
        self._writing_prompt = load_instruction("writing_judge", instructions_dir)
        self._story_prompt = load_instruction("story_writer", instructions_dir)
        self._slip_prompt = load_instruction("slip_checker", instructions_dir)
        self._mission_check_prompt = load_instruction("mission_checker", instructions_dir)

    @property
    def npc_prompt_hash(self) -> str:
        return self._npc_prompt.sha256

    @property
    def coach_prompt_hash(self) -> str:
        return self._coach_prompt.sha256

    def run_npc_turn(
        self,
        *,
        mission_context: str,
        episodic_memory: str,
        learner_message: str,
        conversation: str = "",
        director_notes: str = "",
    ) -> Answer[NpcReply]:
        """Generate a validated in-character German NPC reply with prefix-cache ordering."""
        user_prompt = "\n\n".join(
            [
                wrap_untrusted("mission_context", mission_context),
                wrap_untrusted("retrieved_context", episodic_memory or "(none)"),
                wrap_untrusted("conversation", conversation or "(just started)"),
                wrap_untrusted("director_notes", director_notes or "(none)"),
                wrap_untrusted("learner_input", learner_message),
            ]
        )
        request = ValidationRequest(
            schema=NpcReply,
            system_prompt=self._npc_prompt.content,
            user_prompt=user_prompt,
            lexicon_check=self._lexicon_check,
            thinking_level=self._npc_client.thinking_level,
            max_tokens=DEFAULT_TURN_MAX_TOKENS,
            timeout_s=TURN_TIMEOUT_S,
        )
        return self._validator.generate_validated(client=self._npc_client, request=request)

    def run_streamer_coach(  # noqa: PLR0913 - one call, keyword only
        self,
        *,
        learner_message: str,
        npc_reply_de: str,
        npc_hidden_tone: NpcToneState,
        active_rules_context: str,
        open_goals: str = "",
        npc_about: str = "",
    ) -> Answer[CorrectionResult]:
        """Grade the learner turn in a fresh isolated context with zero NPC prompt/CoT leak."""
        user_prompt = "\n\n".join(
            [
                wrap_untrusted("npc_about", npc_about or "(unknown)"),
                wrap_untrusted("npc_hidden_tone", npc_hidden_tone),
                wrap_untrusted("active_rules", active_rules_context or "(none)"),
                wrap_untrusted("open_goals", open_goals or "(none)"),
                wrap_untrusted("npc_reply", npc_reply_de),
                wrap_untrusted("learner_input", learner_message),
            ]
        )
        request = ValidationRequest(
            schema=CorrectionResult,
            system_prompt=self._coach_prompt.content,
            user_prompt=user_prompt,
            lexicon_check=self._lexicon_check,
            thinking_level=self._coach_client.thinking_level,
            max_tokens=DEFAULT_TURN_MAX_TOKENS,
            timeout_s=TURN_TIMEOUT_S,
        )
        return self._validator.generate_validated(client=self._coach_client, request=request)

    def review_writing(
        self, *, task: str, tone: NpcToneState, text_de: str
    ) -> Answer[WritingReview]:
        """Judge the closing text on content, tone, and effort, in a fresh context."""
        user_prompt = "\n\n".join(
            [
                wrap_untrusted("task", task),
                wrap_untrusted("npc_hidden_tone", tone),
                wrap_untrusted("learner_input", text_de),
            ]
        )
        request = ValidationRequest(
            schema=WritingReview,
            system_prompt=self._writing_prompt.content,
            user_prompt=user_prompt,
            thinking_level=self._coach_client.thinking_level,
            timeout_s=TURN_TIMEOUT_S,
        )
        return self._validator.generate_validated(client=self._coach_client, request=request)

    def check_slip(
        self, *, text_de: str, tone: NpcToneState, correction_de: str, why_en: str
    ) -> Answer[SlipCheck]:
        """Ask in a fresh context whether the language or the tone is really wrong."""
        request = ValidationRequest(
            schema=SlipCheck,
            system_prompt=self._slip_prompt.content,
            user_prompt="\n\n".join(
                [
                    wrap_untrusted("npc_hidden_tone", tone),
                    wrap_untrusted("learner_input", text_de),
                    wrap_untrusted("proposed_correction", f"{correction_de}\n{why_en}"),
                ]
            ),
            thinking_level=self._coach_client.thinking_level,
            timeout_s=TURN_TIMEOUT_S,
        )
        return self._validator.generate_validated(client=self._coach_client, request=request)

    def check_part(self, *, story: str, part: str) -> Answer[PartReview]:
        """List what is wrong with one AI-written mission part, in a fresh context."""
        request = ValidationRequest(
            schema=PartReview,
            system_prompt=self._mission_check_prompt.content,
            user_prompt="\n\n".join(
                [wrap_untrusted("story", story), wrap_untrusted("new_part", part)]
            ),
            thinking_level=self._coach_client.thinking_level,
            max_tokens=DEFAULT_MISSION_GEN_MAX_TOKENS,
            timeout_s=STORY_TIMEOUT_S,
        )
        return self._validator.generate_validated(client=self._coach_client, request=request)

    def write_story_part[T: BaseModel](
        self,
        *,
        schema: type[T],
        part: str,
        context: str,
        content_check: Callable[[T], str | None] | None = None,
    ) -> Answer[T]:
        """Write one part of a learner-requested mission. Small parts keep small models reliable."""
        user_prompt = "\n\n".join(
            [
                wrap_untrusted("learner_request", context),
                f"Write ONLY this part: {part}",
                f"JSON schema: {json.dumps(schema.model_json_schema(), ensure_ascii=False)}",
            ]
        )
        request = ValidationRequest(
            schema=schema,
            system_prompt=self._story_prompt.content,
            user_prompt=user_prompt,
            thinking_level=self._npc_client.thinking_level,
            max_tokens=DEFAULT_MISSION_GEN_MAX_TOKENS,
            timeout_s=STORY_TIMEOUT_S,
            enforce_schema=True,
            content_check=content_check,
        )
        return self._validator.generate_validated(client=self._npc_client, request=request)
