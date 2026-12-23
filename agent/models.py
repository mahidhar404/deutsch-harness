"""Phase 3 Live 3-Model Provider Clients & Failover Router.

Routing priority:
1. Vertex AI (`google/gemini-4-hydrogen`, `thinking_level="high"` via `reasoning_effort`)
2. DeepSeek API (`deepseek-flash`; `deepseek-chat` was retired in July 2026)
3. Local Ollama (`gemma4:12b-mlx`)
4. Explicit Offline Backup Cache (`offline_backup_cache`) — ONLY if all live providers fail.

INVARIANT: Zero imports from `backend/` or `evals/`. Never logs API keys or Bearer tokens.
"""

from __future__ import annotations

import base64
import contextlib
import contextvars
import json
import os
import random
import subprocess
import tempfile
import threading
import time
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import httpx

from agent.contracts import (
    DEFAULT_TURN_MAX_TOKENS,
    DEFAULT_VERTEX_MODEL,
    DEFAULT_VERTEX_THINKING_LEVEL,
    ModelClient,
    ProviderTier,
    ThinkingLevel,
)

RETRYABLE_STATUS_CODES: frozenset[int] = frozenset({408, 429, 500, 502, 503, 504})
JWT_LIFETIME_SECONDS = 3600
TOKEN_REFRESH_BUFFER_SECONDS = 300
DEFAULT_TRANSPORT_RETRIES = 1
DEFAULT_BACKOFF_BASE_S = 0.25
VERTEX_SCOPE = "https://www.googleapis.com/auth/cloud-platform"
OAUTH_EXCHANGE_URL = "https://oauth2.googleapis.com/token"
OPENSSL_BIN = "/usr/bin/openssl"

TokenFetcher = Callable[[], tuple[str, float]]
SleepFn = Callable[[float], None]
ClockFn = Callable[[], float]
JitterFn = Callable[[float], float]
BackupLookupFn = Callable[[str, str], str]

_DEFAULT_JITTER_RATIO = 0.25


def _bounded_jitter(base_delay_s: float) -> float:
    return random.uniform(0.0, base_delay_s * _DEFAULT_JITTER_RATIO)  # noqa: S311


class ModelClientError(RuntimeError):
    """Non-retryable model provider error (config, auth, bad request)."""


class EmptyCompletionError(ModelClientError):
    """Raised when a model returns empty text (e.g. reasoning tokens consumed max_tokens)."""


class RetryableModelError(ModelClientError):
    """Transient provider error eligible for bounded backoff or failover (429/5xx/timeout)."""


class AllProvidersFailedError(ModelClientError):
    """Raised when every provider in `FailoverModelRouter` fails."""

    def __init__(self, failures: Sequence[tuple[str, str]]) -> None:
        self.failures = tuple(failures)
        summary = "; ".join(f"{name}: {reason}" for name, reason in self.failures)
        super().__init__(f"All model providers failed: {summary}")


LOCAL_TIMEOUT_S = 240.0
_failed_tries: contextvars.ContextVar[tuple[str, ...]] = contextvars.ContextVar(
    "failed_tries", default=()
)


@dataclass(frozen=True)
class EndpointConfig:
    """Configuration for an OpenAI-compatible chat completions endpoint."""

    provider_tier: ProviderTier
    model_id: str
    base_url: str
    thinking_level: ThinkingLevel | None = None
    default_max_tokens: int = DEFAULT_TURN_MAX_TOKENS
    thinking_off: bool = False
    supports_json_schema: bool = False
    max_transport_retries: int = DEFAULT_TRANSPORT_RETRIES
    backoff_base_s: float = DEFAULT_BACKOFF_BASE_S
    # A local model needs longer than the callers, who expect a cloud answer, allow.
    min_timeout_s: float = 0.0


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _sign_rs256(signing_input: bytes, private_key_pem: str) -> bytes:
    """Sign JWT bytes with RS256 via macOS OpenSSL using an ephemeral 0600 file."""
    fd, pem_path = tempfile.mkstemp(prefix="vertex_sa_", suffix=".pem")
    try:
        try:
            os.chmod(pem_path, 0o600)
        except OSError as exc:
            os.close(fd)
            raise ModelClientError(
                f"Failed setting temp key permissions: {type(exc).__name__}"
            ) from exc
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            handle.write(private_key_pem)
        proc = subprocess.run(  # noqa: S603
            [OPENSSL_BIN, "dgst", "-sha256", "-sign", pem_path],
            input=signing_input,
            capture_output=True,
            check=True,
        )
        return proc.stdout
    except (subprocess.CalledProcessError, OSError) as exc:
        raise ModelClientError(f"Vertex RS256 signing failed: {type(exc).__name__}") from exc
    finally:
        with contextlib.suppress(OSError):
            os.unlink(pem_path)


def _load_service_account(credentials_path: Path) -> tuple[str, str, str]:
    """Read and validate required GCP service account fields without leaking key content."""
    if not credentials_path.is_file():
        msg = f"GCP service account file not found: {credentials_path}"
        raise ModelClientError(msg)
    try:
        raw = json.loads(credentials_path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise ModelClientError(f"Invalid GCP service account JSON: {type(exc).__name__}") from exc
    if not isinstance(raw, dict):
        raise ModelClientError("Invalid GCP service account JSON: expected object")
    client_email = raw.get("client_email")
    private_key = raw.get("private_key")
    if not isinstance(client_email, str) or not isinstance(private_key, str):
        raise ModelClientError("GCP service account JSON missing client_email or private_key")
    token_uri = str(raw.get("token_uri", OAUTH_EXCHANGE_URL))
    return client_email, private_key, token_uri


def _mint_service_account_token(
    credentials_path: Path,
    http_client: httpx.Client,
    now_s: float,
) -> tuple[str, float]:
    """Exchange a local GCP service account JSON file for a ~1-hour OAuth2 Bearer token."""
    client_email, private_key, token_uri = _load_service_account(credentials_path)
    iat = int(now_s)
    exp = iat + JWT_LIFETIME_SECONDS
    header = _b64url(json.dumps({"alg": "RS256", "typ": "JWT"}, separators=(",", ":")).encode())
    claims = _b64url(
        json.dumps(
            {
                "iss": client_email,
                "scope": VERTEX_SCOPE,
                "aud": token_uri,
                "iat": iat,
                "exp": exp,
            },
            separators=(",", ":"),
        ).encode()
    )
    signing_input = f"{header}.{claims}".encode("ascii")
    sig = _b64url(_sign_rs256(signing_input, private_key))
    try:
        resp = http_client.post(
            token_uri,
            data={
                "grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer",
                "assertion": f"{header}.{claims}.{sig}",
            },
            timeout=20.0,
        )
    except httpx.HTTPError as exc:
        raise RetryableModelError(
            f"Vertex OAuth2 token exchange failed: {type(exc).__name__}"
        ) from exc
    if resp.status_code in RETRYABLE_STATUS_CODES:
        raise RetryableModelError(f"Vertex OAuth2 transient HTTP {resp.status_code}")
    if not resp.is_success:
        raise ModelClientError(f"Vertex OAuth2 rejected HTTP {resp.status_code}")
    try:
        payload = resp.json()
    except ValueError as exc:
        raise ModelClientError("Vertex OAuth2 returned non-JSON response") from exc
    token = str(payload.get("access_token", "")) if isinstance(payload, dict) else ""
    if not token:
        raise ModelClientError("Vertex OAuth2 response missing access_token")
    expires_in = float(payload.get("expires_in", JWT_LIFETIME_SECONDS))
    return token, now_s + expires_in


class VertexTokenCache:
    """Thread-safe cache for a Vertex AI OAuth2 Bearer token (~1-hour refresh)."""

    def __init__(
        self,
        *,
        credentials_path: Path | None = None,
        token_fetcher: TokenFetcher | None = None,
        http_client: httpx.Client | None = None,
        clock: ClockFn = time.time,
    ) -> None:
        self._credentials_path = credentials_path
        self._token_fetcher = token_fetcher
        self._http_client = http_client or httpx.Client()
        self._clock = clock
        self._lock = threading.Lock()
        self._cached_token: str | None = None
        self._expires_at: float = 0.0

    def invalidate(self) -> None:
        """Force the next `get_token()` call to mint a fresh Bearer token."""
        with self._lock:
            self._cached_token = None
            self._expires_at = 0.0

    def get_token(self) -> str:
        """Return a valid Bearer token, refreshing early within `TOKEN_REFRESH_BUFFER_SECONDS`."""
        with self._lock:
            now = self._clock()
            if self._cached_token and now < (self._expires_at - TOKEN_REFRESH_BUFFER_SECONDS):
                return self._cached_token
            if self._token_fetcher is not None:
                token, expires_at = self._token_fetcher()
            else:
                cred_path = self._credentials_path or Path(
                    os.environ.get("GOOGLE_APPLICATION_CREDENTIALS", "")
                )
                token, expires_at = _mint_service_account_token(cred_path, self._http_client, now)
            self._cached_token = token
            self._expires_at = expires_at
            return token


def _extract_completion(payload: dict[str, Any]) -> tuple[str, int, int]:
    """Extract content text and token counts from an OpenAI-compatible response."""
    choices = payload.get("choices")
    if not isinstance(choices, list) or not choices:
        raise ModelClientError("Model response contained no choices")
    first = choices[0]
    message = first.get("message", {}) if isinstance(first, dict) else {}
    content = message.get("content") if isinstance(message, dict) else None
    text = content.strip() if isinstance(content, str) else ""
    raw_usage = payload.get("usage")
    usage: dict[str, Any] = raw_usage if isinstance(raw_usage, dict) else {}
    in_tok = int(usage.get("prompt_tokens", 0) or 0)
    out_tok = int(usage.get("completion_tokens", 0) or 0)
    if not text:
        raw_details = usage.get("completion_tokens_details")
        reasoning = (
            int(raw_details.get("reasoning_tokens", 0) or 0) if isinstance(raw_details, dict) else 0
        )
        msg = (
            "Model returned empty content "
            f"(reasoning_tokens={reasoning}, completion_tokens={out_tok}); "
            "increase max_tokens headroom."
        )
        raise EmptyCompletionError(msg)
    return text, in_tok, out_tok


def _safe_error_detail(resp: httpx.Response) -> str:
    """Extract a short, secret-free error detail from a failed HTTP response."""
    try:
        data = resp.json()
        if isinstance(data, dict):
            err = data.get("error")
            if isinstance(err, dict) and err.get("message"):
                return str(err["message"])[:220]
            if isinstance(data.get("message"), str):
                return str(data["message"])[:220]
        if isinstance(data, list) and data and isinstance(data[0], dict):
            err = data[0].get("error")
            if isinstance(err, dict) and err.get("message"):
                return str(err["message"])[:220]
    except ValueError:
        pass
    return resp.text.strip().replace("\n", " ")[:220]


class OpenAICompatibleClient:
    """Shared OpenAI-compatible JSON completion transport with bounded retries."""

    def __init__(
        self,
        *,
        config: EndpointConfig,
        auth_header_fn: Callable[[], str | None],
        http_client: httpx.Client | None = None,
        sleep_fn: SleepFn = time.sleep,
        jitter_fn: JitterFn = _bounded_jitter,
    ) -> None:
        self._config = config
        self._auth_header_fn = auth_header_fn
        self._owns_client = http_client is None
        self._http_client = http_client or httpx.Client()
        self._sleep_fn = sleep_fn
        self._jitter_fn = jitter_fn

    def close(self) -> None:
        """Close the underlying httpx client if owned by this instance."""
        if self._owns_client:
            self._http_client.close()

    @property
    def provider_tier(self) -> ProviderTier:
        return self._config.provider_tier

    @property
    def model_id(self) -> str:
        return self._config.model_id

    @property
    def thinking_level(self) -> ThinkingLevel | None:
        return self._config.thinking_level

    def _build_body(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        max_tokens: int | None,
        json_schema: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        resolved_tokens = max_tokens if max_tokens is not None else self._config.default_max_tokens
        body: dict[str, Any] = {
            "model": self._config.model_id,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "response_format": {"type": "json_object"},
            "max_tokens": resolved_tokens,
        }
        if self._config.thinking_level is not None:
            body["reasoning_effort"] = self._config.thinking_level
        elif self._config.thinking_off:
            body["reasoning_effort"] = "none"
        if json_schema is not None and self._config.supports_json_schema:
            body["response_format"] = {
                "type": "json_schema",
                "json_schema": {"name": "answer", "schema": json_schema, "strict": True},
            }
        return body

    def _post_once(self, body: dict[str, Any], timeout_s: float) -> tuple[str, int, int]:
        url = f"{self._config.base_url.rstrip('/')}/chat/completions"
        headers: dict[str, str] = {"Content-Type": "application/json"}
        auth_header = self._auth_header_fn()
        if auth_header:
            headers["Authorization"] = auth_header
        try:
            resp = self._http_client.post(url, json=body, headers=headers, timeout=timeout_s)
        except (httpx.TimeoutException, httpx.TransportError) as exc:
            raise RetryableModelError(
                f"{self._config.provider_tier} transport error: {type(exc).__name__}"
            ) from exc
        if resp.status_code in RETRYABLE_STATUS_CODES:
            raise RetryableModelError(
                f"{self._config.provider_tier} HTTP {resp.status_code} (retryable)"
            )
        if not resp.is_success:
            detail = _safe_error_detail(resp)
            raise ModelClientError(
                f"{self._config.provider_tier} HTTP {resp.status_code}: {detail}"
            )
        try:
            payload = resp.json()
        except ValueError as exc:
            raise ModelClientError(
                f"{self._config.provider_tier} returned invalid JSON body"
            ) from exc
        if not isinstance(payload, dict):
            raise ModelClientError(f"{self._config.provider_tier} returned non-object JSON")
        return _extract_completion(payload)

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
        """Call chat completions with bounded backoff + jitter on retryable errors only."""
        del schema_name
        body = self._build_body(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            max_tokens=max_tokens,
            json_schema=json_schema,
        )
        last_exc: RetryableModelError | None = None
        for attempt in range(self._config.max_transport_retries + 1):
            try:
                return self._post_once(body, max(timeout_s, self._config.min_timeout_s))
            except RetryableModelError as exc:
                last_exc = exc
                _failed_tries.set((*_failed_tries.get(), str(exc)))
                if attempt < self._config.max_transport_retries:
                    base_delay = self._config.backoff_base_s * (2**attempt)
                    self._sleep_fn(base_delay + self._jitter_fn(base_delay))
        raise last_exc or RetryableModelError(f"{self._config.provider_tier} exhausted retries")


def build_vertex_base_url(project_id: str, location: str = "global") -> str:
    """Build the Vertex AI OpenAI-compatible endpoint URL for global or regional hosts."""
    host = (
        "aiplatform.googleapis.com"
        if location == "global"
        else f"{location}-aiplatform.googleapis.com"
    )
    return f"https://{host}/v1/projects/{project_id}/locations/{location}/endpoints/openapi"


@dataclass(frozen=True)
class VertexOptions:
    """Optional overrides for `VertexHydrogenClient`."""

    location: str = "global"
    model_id: str = DEFAULT_VERTEX_MODEL
    thinking_level: ThinkingLevel = DEFAULT_VERTEX_THINKING_LEVEL
    default_max_tokens: int = DEFAULT_TURN_MAX_TOKENS


class VertexHydrogenClient(OpenAICompatibleClient):
    """Primary model client: Vertex AI `google/gemini-4-hydrogen` (`thinking_level='high'`)."""

    def __init__(
        self,
        *,
        project_id: str,
        token_cache: VertexTokenCache,
        options: VertexOptions | None = None,
        http_client: httpx.Client | None = None,
        sleep_fn: SleepFn = time.sleep,
    ) -> None:
        opts = options or VertexOptions()
        config = EndpointConfig(
            provider_tier="vertex_ai",
            model_id=opts.model_id,
            base_url=build_vertex_base_url(project_id, opts.location),
            thinking_level=opts.thinking_level,
            default_max_tokens=opts.default_max_tokens,
        )
        super().__init__(
            config=config,
            auth_header_fn=lambda: f"Bearer {token_cache.get_token()}",
            http_client=http_client,
            sleep_fn=sleep_fn,
        )


class DeepSeekClient(OpenAICompatibleClient):
    """Secondary cloud fallback & independent cross-model judge via DeepSeek API."""

    def __init__(
        self,
        *,
        api_key: str,
        model_id: str = "deepseek-flash",
        base_url: str = "https://api.deepseek.com",
        http_client: httpx.Client | None = None,
        sleep_fn: SleepFn = time.sleep,
    ) -> None:
        if not api_key:
            raise ModelClientError("DEEPSEEK_API_KEY is required for DeepSeekClient")
        config = EndpointConfig(
            provider_tier="deepseek_api",
            model_id=model_id,
            base_url=base_url,
            thinking_level=None,
            # DeepSeek thinks by default, which makes a live reply slow and can use up its tokens.
            thinking_off=True,
            default_max_tokens=DEFAULT_TURN_MAX_TOKENS,
        )
        super().__init__(
            config=config,
            auth_header_fn=lambda: f"Bearer {api_key}",
            http_client=http_client,
            sleep_fn=sleep_fn,
        )


class OllamaClient(OpenAICompatibleClient):
    """Local Apple Silicon fallback client (`gemma4:12b-mlx` via Ollama OpenAI API)."""

    def __init__(
        self,
        *,
        model_id: str = "gemma4:12b-mlx",
        base_url: str = "http://127.0.0.1:11434/v1",
        http_client: httpx.Client | None = None,
        sleep_fn: SleepFn = time.sleep,
    ) -> None:
        config = EndpointConfig(
            provider_tier="ollama_local",
            model_id=model_id,
            base_url=base_url,
            thinking_level=None,
            supports_json_schema=True,
            # A local model can spend its whole token budget thinking and never answer.
            thinking_off=True,
            default_max_tokens=DEFAULT_TURN_MAX_TOKENS,
            min_timeout_s=LOCAL_TIMEOUT_S,
        )
        super().__init__(
            config=config,
            auth_header_fn=lambda: None,
            http_client=http_client,
            sleep_fn=sleep_fn,
        )


class OfflineBackupClient:
    """Explicit offline emergency fallback — activates ONLY when all live models fail."""

    def __init__(
        self,
        lookup: BackupLookupFn,
        *,
        model_id: str = "offline-backup-v1",
    ) -> None:
        self._lookup = lookup
        self._model_id = model_id

    @property
    def provider_tier(self) -> ProviderTier:
        return "offline_backup_cache"

    @property
    def model_id(self) -> str:
        return self._model_id

    @property
    def thinking_level(self) -> ThinkingLevel | None:
        return None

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
        del system_prompt, timeout_s, max_tokens, json_schema
        return self._lookup(schema_name, user_prompt), 0, 0


class FailoverModelRouter:
    """Thread/context-safe ordered router: Vertex Hydrogen -> DeepSeek -> Ollama -> Offline."""

    def __init__(self, providers: Sequence[ModelClient]) -> None:
        if not providers:
            raise ValueError("FailoverModelRouter requires at least one ModelClient")
        self._providers = tuple(providers)
        self._preferred: ProviderTier | None = None
        self._active_var: contextvars.ContextVar[ModelClient] = contextvars.ContextVar(
            f"router_active_{id(self)}",
            default=self._providers[0],
        )
        self._failures_var: contextvars.ContextVar[tuple[tuple[str, str], ...]] = (
            contextvars.ContextVar(f"router_failures_{id(self)}", default=())
        )

    @property
    def provider_tier(self) -> ProviderTier:
        return self._active_var.get().provider_tier

    @property
    def model_id(self) -> str:
        return self._active_var.get().model_id

    @property
    def thinking_level(self) -> ThinkingLevel | None:
        return self._active_var.get().thinking_level

    @property
    def providers(self) -> tuple[ModelClient, ...]:
        """Ordered tuple of configured model clients."""
        return self._providers

    def prefer(self, tier: ProviderTier) -> None:
        """Ask this provider first from now on. The others stay as a fallback, in their order."""
        if tier not in {p.provider_tier for p in self._providers}:
            msg = f"No provider '{tier}' is configured"
            raise ValueError(msg)
        self._preferred = tier

    @property
    def first_choice(self) -> ProviderTier:
        """The provider that is asked first."""
        return self._in_order()[0].provider_tier

    def _in_order(self) -> list[ModelClient]:
        return sorted(self._providers, key=lambda p: p.provider_tier != self._preferred)

    @property
    def last_failures(self) -> tuple[tuple[str, str], ...]:
        """Per-context diagnostics for providers skipped during the most recent call."""
        return self._failures_var.get()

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
        """Try each provider in priority order and pin per-context telemetry to the winner."""
        order = self._in_order()
        self._active_var.set(order[0])
        failures: list[tuple[str, str]] = []
        for provider in order:
            _failed_tries.set(())
            try:
                result = provider.complete_json(
                    system_prompt=system_prompt,
                    user_prompt=user_prompt,
                    schema_name=schema_name,
                    timeout_s=timeout_s,
                    max_tokens=max_tokens,
                    json_schema=json_schema,
                )
                self._active_var.set(provider)
                if _failed_tries.get():
                    # It answered in the end. The lost tries explain a slow turn.
                    lost = (
                        f"answered after {len(_failed_tries.get())} lost: {_failed_tries.get()[-1]}"
                    )
                    failures.append((f"{provider.provider_tier}:{provider.model_id}", lost))
                self._failures_var.set(tuple(failures))
                return result
            except ModelClientError as exc:
                failures.append((f"{provider.provider_tier}:{provider.model_id}", str(exc)))
        self._active_var.set(order[0])
        self._failures_var.set(tuple(failures))
        raise AllProvidersFailedError(failures)
