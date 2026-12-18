"""Isolated 2-Call Mission Harness: Live NPC Character Actor -> Independent Streamer Coach.

INVARIANT:
- Zero imports from `backend/` or `evals/`.
- Generator-Evaluator Isolation: Streamer Coach receives ONLY concrete turn artifacts
  (never NPC system instructions or reasoning traces).
- All untrusted inputs are wrapped in XML delimiters (`<learner_input>`, `<retrieved_context>`).
"""

from __future__ import annotations

from pathlib import Path

from agent.contracts import (
    DEFAULT_TURN_MAX_TOKENS,
    Answer,
    CorrectionResult,
    LexiconCheckFn,
    ModelClient,
    NpcReply,
    NpcToneState,
    ValidationRequest,
)
from agent.prompts import INSTRUCTIONS_DIR, load_instruction, wrap_untrusted
from agent.structured import StructuredValidator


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
    ) -> Answer[NpcReply]:
        """Generate a validated in-character German NPC reply with prefix-cache ordering."""
        user_prompt = "\n\n".join(
            [
                wrap_untrusted("mission_context", mission_context),
                wrap_untrusted("retrieved_context", episodic_memory or "(none)"),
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
        )
        return self._validator.generate_validated(client=self._npc_client, request=request)

    def run_streamer_coach(
        self,
        *,
        learner_message: str,
        npc_reply_de: str,
        npc_hidden_tone: NpcToneState,
        active_rules_context: str,
    ) -> Answer[CorrectionResult]:
        """Grade the learner turn in a fresh isolated context with zero NPC prompt/CoT leak."""
        user_prompt = "\n\n".join(
            [
                wrap_untrusted("npc_hidden_tone", npc_hidden_tone),
                wrap_untrusted("active_rules", active_rules_context or "(none)"),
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
        )
        return self._validator.generate_validated(client=self._coach_client, request=request)
