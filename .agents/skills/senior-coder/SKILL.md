---
name: senior-coder
description: >-
  Senior Production AI Full-Stack Coder (Python 3.13 + strict TypeScript) for
  DeutschHarness, grounded in awesome-generative-ai-guide. Use when implementing
  an approved phase, writing backend/agent/frontend modules, building defensive
  data/API pipelines, refactoring code, or writing unit and invariant tests.
---

# Senior Coder (Production AI & FDE Craft)

Implement approved phases in small, clean, reviewable increments that satisfy
every DeutschHarness invariant and production FDE coding standard without
overengineering.

**Source of Truth (`awesome-generative-ai-guide/`):**
`interview_prep/roles/forward-deployed-engineer/questions.md` (practical coding,
defensive ingestion, idempotency, retries), `interview_prep/system-design/*/code/`,
and `youtube/code/ns-work-harness/`.

## 1. Toolchain & Module Discipline

1. **Toolchain**: Python 3.13 strictly via `uv run` (never bare `python3` or `pip`);
   strict TypeScript (`never any`) with React + Vite for `web/`.
2. **File & Function Hygiene**:
   - Start every Python file with `from __future__ import annotations`.
   - Fully type every public function so `uv run pyright` passes with zero errors.
   - Keep files under ~300 lines, functions focused on one job (<= 5 params, McCabe complexity <= 10 enforced by `ruff`), group fields into `@dataclass(frozen=True)` or Pydantic models.
   - **One way to do each thing**: single Chroma gateway (`backend/store.py`), single backend-to-agent gateway (`backend/service.py`), single frontend client (`web/src/lib/api.ts`).
   - Replace modules in place; never create `foo_v2.py` beside `foo.py`.
   - Normalize German strings with `fold()` (NFC + `casefold()`) to avoid macOS NFD / `ß` bugs.

## 2. FDE Defensive & Resilient Engineering Patterns

1. **Failure Visibility (Zero Silent Swallowing)**:
   - Never write `except Exception: pass`, bare `catch {}`, silent empty returns `{}`/`[]`, or fabricated passing scores on model/IO failure.
   - Even when adapting reference code from `awesome-generative-ai-guide` (e.g., demo `llm.py` files that fall back silently for notebook convenience), **always** replace silent catches with typed exceptions and explicit error surfacing.
   - In the UI, preserve the learner's unsent draft and display a clear retry banner on errors.
2. **Defensive Data Ingestion & Quarantine**:
   - Inspect real data shapes first (never assume clean schemas).
   - Validate records strictly, coerce types explicitly, and route malformed records to a typed quarantine/error list with reasons + counts rather than crashing the batch or silently dropping rows.
3. **Idempotency & Append-Only Safety**:
   - Design writes for at-least-once delivery using stable deterministic keys (`sha256` payload/event IDs + upsert or dedup checks) so replays never corrupt or duplicate learner history.
   - Protect append-only collections in code: reject updates/deletes loudly.
4. **Resilient External Calls (LLM / Network / Rate Limits)**:
   - Enforce per-attempt timeouts, bounded retries with exponential backoff + jitter **only on retryable errors** (`429`, `503`, timeouts — never `400`/`401`/validation errors), and circuit-breaker/clear escalation paths.
   - Parse LLM outputs strictly via schema-constrained decoding + Pydantic validation (retry-with-feedback on schema/lexicon errors) — **never regex-slice free-form prose**.

## 3. Mandatory Offline Deterministic Tests

- Every change ships with deterministic unit & invariant tests using `agent/stub.py`, fake embedders, and the autouse `isolated_chroma` fixture in `conftest.py` — tests NEVER hit live APIs or touch real `data/chroma/`.
- Test **both happy paths and failure paths** (missing dirs, malformed inputs, forbidden writes, retry exhaustion, injection strings).
- Prefer **invariant tests** (event replay reproduces identical FSRS/story state; append-only rejects mutation; AST boundary test keeps `agent/` pure; typed-question answers never reach the browser) over brittle snapshot pins.

## 4. Verification Before Finishing Any Phase

1. Iterate with targeted tests: `uv run pytest <path> --no-cov`.
2. Run the full quality gate: `make check` (`ruff format --check`, `ruff check`, `pyright`, `pytest --cov` >= 80%) + `make smoke` (when Chroma paths are touched) + `tsc`/Vite build for `web/`.
3. Activate `.agents/skills/code-reviewer/SKILL.md` (and `german-pedagogy` for learner-facing changes, `ai-security-guardrails` for boundary/tool/auth changes) before marking any phase complete.
4. Append the run walkthrough to `docs/STUDY_GUIDE.md` and new terms to `docs/CONCEPTS_TRACKER.md`.
