---
name: phase-loop-orchestrator
description: >-
  Repeatable Phase Build & Verification Loop Orchestrator for DeutschHarness,
  implementing Karpathy Specs, Loop Engineering (with Loop Training Mode),
  3-Layer Verification Funnel, Fresh-Context Subagent Review, and Persistent
  Loop Memory. Use whenever executing a planned phase or slice from docs/PLAN.md
  so every build follows the same disciplined, self-correcting loop.
---

# Phase Loop Orchestrator (Skill-Driven Loop Engineering)

```yaml
# ============================================================
# LOOP TRAINING MODE TOGGLE (Flip to OFF only after 3+ clean runs)
# ON  = Pause after every stage for Mahi's approval; skip already-passing
#       steps; re-run only failing checks; enforce MAX_RETRIES.
# OFF = Run Stages 2-5 autonomously with done-rules + MAX_RETRIES intact,
#       pausing only at Stage 1 (Spec Sign-Off) and Stage 6 (Layer 3 Human Gate).
# ============================================================
LOOP_TRAINING_MODE: ON
MAX_RETRIES: 3
VERIFIER_SCORE_THRESHOLD: 8  # out of 10 in fresh-context Layer 2 review
```

## 1. The 4-Condition Loop Test (Why This Loop Exists)

1. **Repeats?** Yes — every slice across Phases 1–5 follows the identical spec -> build -> verify -> review -> learn lifecycle.
2. **Clear Verifiable Definition of Done?** Yes — Layer 1 deterministic checks (`make check`, invariant tests) + Layer 2 fresh-context critic score >= `VERIFIER_SCORE_THRESHOLD` + Layer 3 Mahi sign-off.
3. **Bounded Retry Cost?** Yes — hard `MAX_RETRIES = 3` per stage; escalate clearly to Mahi if retries exhaust.
4. **All Tools & Execution Skills Present?** Yes — `.agents/skills/*`, `.agents/hooks.json`, `Makefile`, `uv`, and fresh-context `research` subagent.

## 2. The 6-Stage Execution Loop

Before starting any stage, check if its done-rule already passes (e.g., spec already approved, Layer 1 already green) — **skip already-passing stages and only re-run failures**.

### Stage 1 — Agile Spec & Explicit Decision Sign-Off (Karpathy Layer 1)
- Load `staff-architect` + `forward-deployed-engineer` (and domain specialist skills).
- Write or update a tight, compartmentalized spec in `docs/specs/<slice>.md` covering: real decision driven, exact contracts/boundaries, explicit trade-offs for Mahi to confirm, and the 3-Layer Verification Funnel.
- **Done-Rule**: Spec exists in `docs/specs/` and Mahi has explicitly confirmed all key decisions.
- **Always pause here** (`Paused — your move: ...`) regardless of Training Mode.

### Stage 2 — Implementation & Deterministic Tests
- Load `senior-coder` + domain skills (`rag-context-engineer`, `ai-harness-engineer`, `ai-security-guardrails`, etc.).
- Implement only what the approved spec authorizes, shipping offline deterministic unit + invariant tests (`conftest.py` `isolated_chroma`, stubs/fakes).
- *If `LOOP_TRAINING_MODE == ON`*: pause and summarize files created/changed before running verification.

### Stage 3 — Layer 1 Verification (Deterministic Pass/Fail Funnel)
- Run `make check` (`ruff format --check`, `ruff check`, `pyright`, `pytest --cov >= 80%`) and any slice-specific smoke/eval commands.
- On failure: fix root cause and re-run **only failed checks** up to `MAX_RETRIES = 3`. If still failing at retry 3, stop and report the blocker to Mahi.
- **Done-Rule**: Zero format/lint/type errors, all tests pass, coverage >= 80%.
- *If `LOOP_TRAINING_MODE == ON`*: report Layer 1 results and pause for approval.

### Stage 4 — Layer 2 Verification (Fresh-Context Subagent Critic)
- Launch a **separate fresh-context `research` subagent** (zero drafting bias — do NOT pass our internal reasoning traces, only the spec path and `git diff` / changed files!).
- Instruct the verifier to load `.agents/skills/code-reviewer/SKILL.md` (and `german-pedagogy` / `ai-security-guardrails` when relevant), audit against the spec's Layer 2 criteria, list **Blockers vs. Suggestions**, and emit a `1-10` readiness score.
- Report proactively to Mahi when the verifier finishes or flags blockers.
- **Done-Rule**: Zero Blockers AND score >= `VERIFIER_SCORE_THRESHOLD` (8/10). If below threshold, fix blockers and re-run Stage 3 + Stage 4 (sharing a combined cap of `MAX_RETRIES = 3` rework cycles). If retries exhaust, stop and escalate clearly with `Paused — your move: ...`.
- *If `LOOP_TRAINING_MODE == ON`*: show verifier report and pause for approval.

### Stage 5 — Output, Study Guide & Persistent Loop Memory
- Load `learning-mentor`.
- Write **two durable outputs** (*"The agent forgets; the repo doesn't."*):
  1. Append plain-English walkthrough to `docs/STUDY_GUIDE.md` + new terms to `docs/CONCEPTS_TRACKER.md` (+ ADR in `docs/DECISIONS.md` if an architectural decision was made).
  2. Write/update `docs/loop_memory/<slice>-memory.md` logging: run date, stages skipped/retried, Layer 1 & Layer 2 results, what worked, what failed, and concrete lessons to apply in the next slice.
- *If `LOOP_TRAINING_MODE == ON`*: pause so Mahi can read `docs/STUDY_GUIDE.md` and ask questions.

### Stage 6 — Layer 3 Human Taste & Daily Learning Gate
- Present the 5–8 line summary, run the FDE code-reading drill + 3 interview Qs + 1 deliberate-bug prediction, record Mahi's explain-back in `docs/LEARNING.md`, and update tomorrow's `docs/DAILY_CHECKLIST.md`.
- Only commit and push after Mahi's explicit approval (`git push` is mechanically gated via `force_ask` in `.agents/hooks/safety_guard.py`).

## 3. Graduating Out of Training Mode

After 3 consecutive slices finish cleanly with `LOOP_TRAINING_MODE: ON`, ask Mahi whether to flip `LOOP_TRAINING_MODE` to `OFF` at the top of this file (keeping Stage 1 Spec Sign-Off, Layer 1/2 done-rules, `MAX_RETRIES`, and Stage 6 Human Gate intact).
