# Reference: Production Harness Code Patterns (`ns-work-harness` & OpenClaw)

Concrete patterns extracted from `awesome-generative-ai-guide/youtube/code/ns-work-harness/` and `free_courses/openclaw_mastery_for_everyone/`.

## 1. Offline Deterministic Verification (`verify.py` & `runtime.py`)
- **`PreviewModel` Guard**: Accept tool bindings so harnesses compile without API keys, but raise `RuntimeError` if live generation is attempted without `live=True`.
- **`Scripted(PreviewModel)` Harness Tests**: Drive the real harness graph/loop with scripted responses inside `tempfile.TemporaryDirectory` (in DeutschHarness: `conftest.py` `isolated_chroma` + `agent/stub.py`) to verify:
  - Boundary/permission denials return actionable error messages rather than crashing.
  - Validation retries inject rejected tokens back into the next attempt and stop at `MAX_RETRIES`.
  - Persistence checkpoints reopen cleanly and replay identical state.
  - Approval/gate rejections leave side-effect stores completely untouched.

## 2. Application-Owned Tool Binding (`tools/binding.py`, `company.py`)
- Bind runtime context (DB handle, user/role, workspace root) via `contextvars.ContextVar` or service closures — **never** accept DB paths, raw SQL, or caller roles as LLM tool parameters.
- Enforce defense-in-depth: hide unauthorized tools from the prompt schema AND enforce `require(tool_name)` inside the executor (`handle_tool_error=True` feeds `ToolException("Access denied: ...")` cleanly back to the loop).
- Make side-effecting tools idempotent: compute `sha256(canonical_payload)[:16]` and use `INSERT OR IGNORE` / deduplicated append keys so retries never duplicate events.

## 3. Loop Engineering (5 Mandatory Parts)
From `youtube/five-shifts-ai-engineering.md` & `youtube/claude-code-5-levels.md`:
1. **Trigger** (user turn, schedule, or event).
2. **Checkable, specific goal** (not vague prose).
3. **Evaluator separate from the doer** (deterministic validator or isolated critic context without generator CoT).
4. **Persistent memory read at start and updated at finish** (surviving compaction via reloadable bootstrap files or structured external state).
5. **Hard stop condition + outlier/budget cap enforced in code** (never only in the prompt; beware separate parent/sub-agent call limits without a global budget cap).

## 4. Bootstrap & Compaction Discipline (OpenClaw & Claude Code 5 Levels)
- Keep always-loaded instructions crisp (~2,000–2,500 words total ceiling; ETH Zurich Feb 2026 study showed bloated LLM-generated context files *lowered* success ~2–3% and raised cost >20%). Delete any line that wouldn't change behavior.
- **Absolute prohibitions** survive attention dilution better than vague positive adjectives.
- Put **stable prefix first, variable turn data last** to maximize prompt/KV prefix caching (up to ~90% input cost reduction).
- Protect reference paths as read-only (`FilesystemPermission` / `ReferenceBackend`) and guard all file operations against path traversal (`target.is_relative_to(...)`, `not p.is_symlink()`).

## 5. Multi-Agent Anti-Patterns (arXiv:2503.13657)
- **Context contamination**: passing full noisy histories across workers degrades synthesis — pass only the focused task + concrete artifacts.
- **Collusion**: generator and evaluator sharing reasoning traces agree when wrong — isolate evaluator context and anchor it to independent deterministic tools/facts.
- **Runaway recursion**: disable broad general-purpose sub-agent delegation; enforce depth caps, concurrency caps, timeouts, and shared spending caps.
