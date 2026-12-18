# Spec: Phase 3 — Live 3-Model Agentic Mission Harness & Streamer Chat Coach

> **Branch:** `experiment` (full end-to-end build branch; `main` remains at `66000ea` for Mahi's gradual learning track).
> **Contracts:** `agent/contracts.py` (Pure AI layer — ZERO imports from `backend/` or `evals/`).

## 1. Real Decision & Outcome
- Deliver a production-grade, provider-agnostic live LLM harness powering Stage B Live Missions and Independent Streamer Chat Coaching across all 3 configured models:
  1. **Primary:** `VertexHydrogenClient` (`vertex_ai`, `google/gemini-4-hydrogen`, `thinking_level="high"` via `reasoning_effort="high"`, ~1-hour OAuth2 token cache/refresh, `DEFAULT_TURN_MAX_TOKENS=2048`, `DEFAULT_MISSION_GEN_MAX_TOKENS=8192`).
  2. **Secondary / Cross-Model Judge:** `DeepSeekClient` (`deepseek_api`, `deepseek-chat`).
  3. **Local Fallback:** `OllamaClient` (`ollama_local`, `gemma4:12b-mlx` via OpenAI-compatible local endpoint).
  4. **Explicit Emergency Fallback:** `OfflineBackupClient` (`offline_backup_cache`) used **only** when all configured live providers fail — always tagged explicitly in `ModelTelemetry.provider`.
- Enforce strict **Generator-Evaluator Isolation** (NPC Actor and Streamer Chat Coach run in separate contexts with zero CoT leak) and bounded `MAX_RETRIES = 3` retry-with-feedback on schema errors, empty/reasoning-starved completions, or rejected German lexicon tokens.

## 2. Module Boundaries & Security Invariants
- `agent/prompts.py` + `agent/instructions/*.md`: Prefix-cache-ordered prompts (stable rules first, XML-delimited `<learner_input>` / `<retrieved_context>` last) with SHA-256 content hashes.
- `agent/models.py`: Shared `httpx`-based OpenAI-compatible transport, bounded exponential backoff + jitter on retryable errors only (`429`, `503`, timeouts, network errors — never retrying `400`/`401`/`403`), plus `FailoverModelRouter`. Never logs secrets or Bearer tokens.
- `agent/structured.py`: `StructuredValidator` enforcing Pydantic validation + optional injected `LexiconCheckFn` up to `max_retries` (hard-capped at `MAX_RETRIES = 3`).
- `agent/harness.py`: `MissionHarness` orchestrating `run_npc_turn` and `run_streamer_coach` cleanly.
- `agent/stub.py`: Offline deterministic `StubModelClient` (`provider_tier="stub"`).
- AST invariant (`agent/tests/test_boundaries.py`): Zero `backend` or `evals` imports inside `agent/`.

## 3. 3-Layer Verification Funnel
- **Layer 1 (Deterministic):** `make check` (`ruff format --check`, `ruff check`, `pyright`, `pytest --cov >= 80%`) + all 5 Phase 3 evaluations (`E3.1–E3.5`) passing offline in `agent/tests/test_harness.py`.
- **Layer 2 (Fresh-Context AI Critic):** Independent `research` subagent auditing `git diff main..HEAD` against `code-reviewer`, `ai-security-guardrails`, and `german-pedagogy` (target >= 8/10, 0 blockers).
- **Layer 3 (Human Ownership):** Mahi review on `experiment` + explicit approval before any `git push`.
