"""Deterministic offline StubModelClient for CI tests (never writes live telemetry)."""

from __future__ import annotations

from collections import deque
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

from agent.contracts import ProviderTier, ThinkingLevel
from agent.models import ModelClientError

StubItem = str | Exception


@dataclass(frozen=True)
class StubCall:
    """Recorded call arguments for verifying prompt isolation and retry feedback."""

    system_prompt: str
    user_prompt: str
    schema_name: str
    timeout_s: float
    max_tokens: int | None = None
    json_schema: dict[str, Any] | None = None


class StubModelClient:
    """Scripted offline `ModelClient` returning queued JSON payloads or raising exceptions."""

    def __init__(
        self,
        responses: Sequence[StubItem],
        *,
        model_id: str = "stub-offline-v1",
        provider_tier: ProviderTier = "stub",
        thinking_level: ThinkingLevel | None = None,
    ) -> None:
        self._queue: deque[StubItem] = deque(responses)
        self._model_id = model_id
        self._provider_tier: ProviderTier = provider_tier
        self._thinking_level: ThinkingLevel | None = thinking_level
        self.calls: list[StubCall] = []

    @property
    def provider_tier(self) -> ProviderTier:
        return self._provider_tier

    @property
    def model_id(self) -> str:
        return self._model_id

    @property
    def thinking_level(self) -> ThinkingLevel | None:
        return self._thinking_level

    def complete_json(  # noqa: PLR0913 - one call, keyword only
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        schema_name: str,
        timeout_s: float = 20.0,
        max_tokens: int | None = None,
        json_schema: dict[str, Any] | None = None,
    ) -> tuple[str, int, int]:
        self.calls.append(
            StubCall(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                schema_name=schema_name,
                timeout_s=timeout_s,
                max_tokens=max_tokens,
                json_schema=json_schema,
            )
        )
        if not self._queue:
            raise ModelClientError("StubModelClient response queue exhausted")
        item = self._queue.popleft()
        if isinstance(item, Exception):
            raise item
        in_tok = max(1, len(system_prompt.split()) + len(user_prompt.split()))
        out_tok = max(1, len(item.split()))
        return item, in_tok, out_tok
