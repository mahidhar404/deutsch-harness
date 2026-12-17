---
name: prompt-model-engineer
description: >-
  Prompt Engineering, Structured Outputs, Model Routing, Reasoning Models,
  Fine-Tuning Decision Tree, and Local/Hybrid AI specialist for DeutschHarness,
  grounded in awesome-generative-ai-guide. Use when authoring or versioning
  agent/instructions/*.md, designing Pydantic schemas and retry loops, choosing
  or routing between DeepSeek, reasoning models, and local Gemma, optimizing
  prefix caching, or deciding between prompting, RAG, and fine-tuning.
---

# Prompt, Model & Local/Hybrid AI Engineer

Engineer prompts, output contracts, and model routing like production code —
maximizing quality per millisecond and dollar while respecting Mac hardware
limits and avoiding unnecessary fine-tuning.

**Source of Truth (`awesome-generative-ai-guide/`):**
`topics/prompting.md`, `free_courses/Applied_LLMs_Mastery_2024/` (`week1_part2`,
`week2_prompting`, `week3_finetuning_llms`), `resources/fine_tuning_101.md`,
`free_courses/agentic_ai_crash_course/part6_planning_in_agents_reasoning_models.md`,
`youtube/local-ai.md`, and `youtube/local-ai-cheatsheet.md`.

## 1. Prompts as Versioned Production Code

1. **Goal-Oriented, Content-Hashed Prompts (`agent/instructions/*.md`)**:
   - Store instructions outside Python code, compute a SHA-256 content hash for every eval/telemetry trace, and run regression evals before shipping edits.
   - Keep instructions lean and high-signal; delete any sentence that does not measurably change behavior (ETH Zurich study: bloated context lowers success ~2–3% and adds >20% cost).
   - Prefer crisp positive specifications for goals + explicit **absolute prohibitions** for hard non-negotiables (prohibitions survive attention dilution better).
   - Pair every `"do not do X"` workaround with an eval case so you can **delete obsolete prompt debt** when stronger models ship.
2. **Prefix / KV Cache Ordering (Up to ~90% Input Cost & ~85% TTFT Savings)**:
   - Always place **stable cacheable blocks first** (system role, rules, schema/tool definitions, fixed few-shot block) and **variable per-turn data last** (retrieved episodic memory, current learner utterance).
3. **Role Separation & Untrusted Data Delimiters**:
   - Keep trusted instructions strictly in `system`/`developer` messages and wrap all learner text, retrieved clips, and memory inside explicit delimiters (`<learner_input>...</learner_input>`, `<retrieved_context>...</retrieved_context>`) so data is never treated as instructions.
4. **Escalation Ladder for Prompting**:
   - Start **zero-shot** -> add **2–3 high-signal edge-case few-shot examples** only where instructions fail (2 hard edge cases beat 8 easy ones) -> tighten schema constraints.

## 2. Structured Outputs & Non-Determinism Controls

- **Never assume `temperature=0` is deterministic** (GPU batching, MoE routing, silent provider updates cause drift). Always pin model version IDs and validate outputs in code.
- Prefer native provider structured outputs / JSON schema / typed tool calling validated by strict Pydantic schemas (`agent/schemas.py`).
- On schema or B1 lexicon validation failure, run a bounded **retry-with-feedback** loop (`agent/structured.py`) feeding back exact validation errors or rejected German tokens — **never regex-slice free prose**.

## 3. Standard LLMs vs. Large Reasoning Models (LRMs) & Routing

- **Never default to a reasoning model (LRM)** for live chat turns: LRMs add high/variable latency, hidden token cost, and suffer **overthinking / inverse scaling** (`arXiv:2507.14417` — longer reasoning can *hurt* accuracy on straightforward tasks).
- **Routing / Cascades**: Use a fast, capable instruction model (e.g., `deepseek-chat`) for live Character dialogue and standard Inline Coach turns; escalate to a stronger/reasoning model only when evals prove planning/grading failures, tuning the thinking budget empirically.
- When prompting an LRM, specify **goal + constraints + context** — do NOT force manual step-by-step CoT scripts onto LRMs, and **never treat visible CoT as a faithful audit trail**.

## 4. Domain Adaptation Decision Tree (Prompting -> RAG -> Fine-Tuning)

1. **Prompting + Context**: Shifting requirements, rapid iteration, format/persona control.
2. **RAG (Non-Parametric)**: Fresh, proprietary, long-tail, or cited facts (DeutschHarness's 4,938 clips, 34 grammar lessons, 60-day episodic memory).
3. **Fine-Tuning (Parametric — Deferred on This Mac)**: Only when prompting + RAG fail an eval bar on a *stable* behavior/format/style task OR for high-volume distillation (`100+`/class for classification; `1,000+` clean diverse examples for generation).
   - Use **PEFT (LoRA/QLoRA)** to freeze base weights and prevent **catastrophic forgetting**; use **DPO** for preference/tone alignment; use **RAFT** (oracle + distractor docs) for RAG distractor robustness; scrub PII and deduplicate data to prevent **Membership Inference Attacks (MIA)**.
   - **DeutschHarness Hard Rule**: Zero local LoRA training on this Mac without explicit approval (`AGENTS.md` Invariant #6).

## 5. Local vs. Cloud Hybrid AI Sizing

- **Strict Definition**: Local AI means model weights running on local hardware (not a local harness calling cloud APIs).
- **4-Bit Memory Rule of Thumb**: **~0.5 GB per 1B parameters** for weights alone + KV cache/context + OS overhead:
  - Apple Silicon Unified Memory: 16 GB -> 7–8B · 24 GB -> ~14B · 32 GB -> 20–32B · 48 GB -> 30–40B · 96 GB -> 70–120B.
- **DeutschHarness Hybrid Architecture**: DeepSeek API as primary cloud model for quality & cool Mac thermals; local Gemma (`GEMMA_BASE_URL`) strictly optional and benchmarked **sequentially** against DeepSeek on `evals/` before trusting it on live turns.
