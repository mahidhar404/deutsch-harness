"""Bounded retry-with-feedback structured output & German lexicon validator."""

from __future__ import annotations

import time
from typing import Any

from pydantic import BaseModel, ValidationError

from agent.contracts import Answer, ModelClient, ModelTelemetry, ValidationRequest
from agent.models import EmptyCompletionError, ModelClientError, RetryableModelError
from agent.prompts import hash_prompt

MAX_RETRIES = 3
MIN_FENCED_LINES = 2
GERMAN_TEXT_FIELDS = ("reply_de", "correction_de", "followup_prompt_de")


class StructuredValidationError(RuntimeError):
    """Raised loudly when structured validation exhausts `MAX_RETRIES`."""

    def __init__(self, message: str, *, telemetry: ModelTelemetry) -> None:
        super().__init__(message)
        self.telemetry = telemetry


def _strip_json_fences(raw: str) -> str:
    """Strip outer ```json ... ``` markdown fences if present, never slicing prose."""
    cleaned = raw.strip()
    if cleaned.startswith("```"):
        lines = cleaned.splitlines()
        if len(lines) >= MIN_FENCED_LINES and lines[-1].strip() == "```":
            return "\n".join(lines[1:-1]).strip()
    return cleaned


def _extract_german_texts(instance: BaseModel) -> tuple[str, ...]:
    """Collect validated learner-facing German strings from a parsed schema."""
    values: list[str] = []
    for field_name in GERMAN_TEXT_FIELDS:
        val: Any = getattr(instance, field_name, None)
        if isinstance(val, str) and val.strip():
            values.append(val)
    return tuple(values)


def _check_lexicon[T: BaseModel](
    instance: T,
    request: ValidationRequest[T],
) -> tuple[str, ...]:
    """Run injected deterministic German lexicon check across learner-facing fields."""
    if request.lexicon_check is None:
        return ()
    rejected: list[str] = []
    for text in _extract_german_texts(instance):
        ok, bad_tokens = request.lexicon_check(text)
        if not ok:
            rejected.extend(bad_tokens)
    return tuple(dict.fromkeys(rejected))


def _format_retry_feedback(reason: str) -> str:
    return (
        "\n\n<validation_feedback>\n"
        f"Your previous output was rejected: {reason}\n"
        "Return ONLY valid JSON matching the exact schema and fix every listed issue.\n"
        "</validation_feedback>"
    )


class StructuredValidator:
    """Bounded retry-with-feedback validator enforcing schema + German lexicon checks."""

    def generate_validated[T: BaseModel](
        self,
        *,
        client: ModelClient,
        request: ValidationRequest[T],
    ) -> Answer[T]:
        """Generate and validate structured output up to `MAX_RETRIES = 3`."""
        attempts_limit = max(1, min(request.max_retries, MAX_RETRIES))
        prompt_hash = hash_prompt(request.system_prompt)
        user_prompt = request.user_prompt
        total_in = 0
        total_out = 0
        last_error = "Unknown validation failure"
        t0 = time.perf_counter()

        attempts_made = 0
        for attempt in range(1, attempts_limit + 1):
            attempts_made = attempt
            try:
                raw_text, in_tok, out_tok = client.complete_json(
                    system_prompt=request.system_prompt,
                    user_prompt=user_prompt,
                    schema_name=request.schema.__name__,
                    timeout_s=request.timeout_s,
                    max_tokens=request.max_tokens,
                    json_schema=request.schema.model_json_schema()
                    if request.enforce_schema
                    else None,
                )
            except (EmptyCompletionError, RetryableModelError) as exc:
                last_error = str(exc)
                if attempt < attempts_limit:
                    user_prompt = request.user_prompt + _format_retry_feedback(last_error)
                    continue
                break
            except ModelClientError as exc:
                # Non-retryable provider failure (e.g. 401/403/400): fail fast loudly.
                last_error = str(exc)
                break

            total_in += in_tok
            total_out += out_tok

            try:
                parsed = request.schema.model_validate_json(_strip_json_fences(raw_text))
            except ValidationError as exc:
                first_err = exc.errors()[0]
                loc = ".".join(str(part) for part in first_err.get("loc", ()))
                last_error = (
                    f"Schema error at '{loc}': {first_err['msg']}"
                    if loc
                    else f"Schema error: {first_err['msg']}"
                )
                user_prompt = request.user_prompt + _format_retry_feedback(last_error)
                continue

            bad_tokens = _check_lexicon(parsed, request)
            if bad_tokens:
                joined = ", ".join(bad_tokens)
                last_error = f"Rejected German lexicon tokens: {joined}"
                user_prompt = request.user_prompt + _format_retry_feedback(last_error)
                continue

            problem = request.content_check(parsed) if request.content_check else None
            if problem:
                last_error = problem
                user_prompt = request.user_prompt + _format_retry_feedback(last_error)
                continue

            elapsed_ms = int((time.perf_counter() - t0) * 1000)
            telemetry = ModelTelemetry(
                provider=client.provider_tier,
                model_id=client.model_id,
                prompt_hash=prompt_hash,
                attempts=attempt,
                passed=True,
                latency_ms=elapsed_ms,
                input_tokens=total_in,
                output_tokens=total_out,
                thinking_level=client.thinking_level,
            )
            return Answer(data=parsed, telemetry=telemetry)

        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        failed_telemetry = ModelTelemetry(
            provider=client.provider_tier,
            model_id=client.model_id,
            prompt_hash=prompt_hash,
            attempts=attempts_made,
            passed=False,
            latency_ms=elapsed_ms,
            input_tokens=total_in,
            output_tokens=total_out,
            thinking_level=client.thinking_level,
            error=last_error,
        )
        msg = (
            f"Structured validation failed for {request.schema.__name__} "
            f"after {attempts_made} attempts: {last_error}"
        )
        raise StructuredValidationError(msg, telemetry=failed_telemetry)
