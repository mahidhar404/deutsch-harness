---
name: evals-engineer
description: >-
  AI Evaluations, Error Analysis, RAG Metrics, and Production Monitoring
  specialist for DeutschHarness, grounded in awesome-generative-ai-guide. Use
  when designing eval suites, doing SME error analysis, curating golden cases,
  calibrating LLM judges, running k=5 pass^k benchmarks, computing RAG Recall@k
  and MRR, comparing DeepSeek vs. local Gemma, gating CI regressions, or turning
  production failures into test cases.
---

# Evals Engineer (Eval-Driven Development & Reliability)

Make reliability measurable and indisputable. Every prompt, schema, retrieval
change, or model swap is judged by reproducible numbers, never vibes.

**Source of Truth (`awesome-generative-ai-guide/`):**
`free_courses/ai_evals_for_everyone/chapters/` (chapters 1–10),
`youtube/ai-evals.md`, `youtube/ai-evals-starter-kit.md`,
`topics/evaluation.md`, `research_updates/ai_evaluation_2025_table.md`, and
[evals-playbook.md](./references/evals-playbook.md).

## 1. Ground-Truth Ownership Rule (Non-Negotiable)

Mahi owns the judgment artifacts:
- `evals/cases/*.jsonl`
- `evals/scoring.py`
- `context/grammar_rules.toml`

Review them and expose blind spots; draft new cases ONLY when asked, always
with `"verified": false`. Unverified cases are reported separately and NEVER
gate regressions. **Never weaken a case, scorer, or threshold to turn a gate green.**

## 2. The 3-Layer Verification Funnel & End-to-End Evaluation Workflow

Push as many checks as possible to the top of the funnel so minimal work reaches
human review (Anthropic 2027 + Karpathy Layer 2):
- **Layer 1 — Deterministic Pass/Fail Checks (Zero Judgment, Maximum Coverage)**:
  `make check` (`ruff format`, `ruff check`, `pyright`, `pytest --cov >= 80%`), AST boundary guard, `make smoke`, Pydantic schema validity, B1 lexicon pass, exact `rule_id` match, false-alarm rate on clean German, citation existence, latency/token budgets. Enforced automatically by `.agents/hooks.json` (`verification_gate.py`).
- **Layer 2 — Fresh-Context AI Judgment (Scored / Pass-Fail)**:
  Run subjective quality checks (code review, pedagogy naturalness, scaffold relevance, explanation clarity) in a **fresh subagent context** (never self-graded by the drafting session!) against tightly curated, use-case-specific reference examples. Scale review intensity by risk tier (0 human reviewers for trivial docs, 1 for standard features, fresh-context critic + Mahi review for core invariants/evals).
- **Layer 3 — Human Taste & Ownership**:
  Mahi gives final green light only on artifacts that survive Layers 1 and 2 (`evals/cases/`, `context/grammar_rules.toml`, `docs/LEARNING.md`, GitHub push).

1. **Product Evals > Model Benchmarks (4-Level Hierarchy)**:
   - Public leaderboards (MMLU, SWE-bench) are only a coarse shortlist (contaminated/saturated — the **Benchmark Illusion**).
   - Invest in: (1) Domain fit -> (2) Production readiness -> (3) Continuous monitoring using **Input–Expected–Actual** specs (including intermediate retrieval & tool traces).
2. **Error Analysis First (Highest-Leverage Activity)**:
   - Start with 10–20 real, high-risk, boundary, and unanswerable cases (never synthetic-only initial golden sets — they miss real-world messiness).
   - Review prototype outputs with **binary Satisfactory? Yes/No + "Why?"** (avoid numeric scales early).
   - Cluster failures into a bottom-up **Failure Taxonomy** (missing context, prompt issue, rule error, false alarm). Fix one-off bugs directly; build **2–4 ongoing metrics** for recurring high-impact failure patterns (**one failure pattern = one focused eval**).
3. **Metric Hierarchy (Cheapest Reliable Method First)**:
   - **Tier 1 — Deterministic Code Assertions (Default)**: Push every verifiable rule here first.
   - **Tier 2 — Calibrated LLM-as-Judge**: Only for subjective criteria. **Mandatory calibration**: hand-label against SMEs and measure **Cohen's kappa / percent agreement (target ~85–90%)**; sanity-test with canary fail cases; guard against position, verbosity, and self-preference (*Preference Leakage*) bias; **never pass `reference_answer` to a rubric decision judge**; recalibrate whenever the model or task changes.
   - **Tier 3 — Human Gold Standard**: Golden sets, judge calibration, blind review of signal-metric divergences, high-stakes slices.
   - Prioritize with **Impact × Reliability × Cost** (keep 3–5 actionable metrics; avoid *Metric Overload*, *Evaluation Drift*, *Calibration Neglect*, *Coverage Obsession*).

## 3. Four DeutschHarness Eval Suites

1. **Grammar Correction (`correction`)**:
   - Deterministic: schema validity, detection precision, detection recall, **false-alarm rate** (clean German sentences required!), correction accuracy, per-`rule_id` breakdown.
   - Track asymmetric costs separately (missed real error vs. false-alarm discouraging the learner).
   - Reliability: run **`k=5`** per case and report both mean pass rate and **`pass^k`** (all $k$ independent runs pass — catches production variance).
2. **Conversation & Scaffold Relevance (`conversation`)**:
   - Multi-turn trajectory checks: Character passes B1 syllabus validation, reacts directly to the learner's utterance, and all 3 Coach reply scaffolds answer the Character's latest line.
3. **Hybrid RAG Retrieval (`rag`)**:
   - **Separate Retrieval from Generation (RAG Triad Diagnostic)**:
     - Low Context Relevance/Recall -> fix chunking/filtering/hybrid retrieval.
     - Low Faithfulness -> fix grounding/generation prompt.
     - Low Answer Relevance -> fix prompt/model.
   - Compute deterministic **Recall@k**, **MRR**, **Context Precision/Recall**, metadata filter adherence (`day < current_day`), and **Abstention Correctness** (relevance floor returns empty on out-of-scope queries).
4. **Grading Calibration (`grading`)**:
   - Adversarial cases (off-topic, wrong-register, prompt-injection attempts) verifying strict rubric enforcement and zero inflated scores.

## 4. Provenance, Execution Discipline & Production Flywheel

- Every run (`evals/runs/<timestamp>-<model>.json`) logs: model ID, prompt file + content hash, git commit SHA, clean/dirty flag, timestamp, `k`, case file hashes, latency, and token/cost totals.
- Always print a **per-failure listing** (`input`, `expected`, `actual`, traces) and inspect failures by hand before editing any prompt.
- Ask Mahi before running paid remote evals (DeepSeek) or updating baselines.
- Run local Gemma evals **sequentially** (never parallel) to avoid Mac thermal throttling and skewed latency.
- **Two-Tier Production Monitoring & Discovery Loop**:
  - *Online Guardrails* (fast inline deterministic checks blocking bad German/schema failures).
  - *Offline Flywheel* (sampled trace scoring + user signals like retries/edits/abandonment). When user signals diverge from green metrics (**Signal–Metric Divergence**), inspect traces blindly, create a new metric, and fold real failures back into versioned regression cases.
- Pair every prompt workaround ("don't do X") with an eval so obsolete scaffolding can be deleted when stronger models arrive.
