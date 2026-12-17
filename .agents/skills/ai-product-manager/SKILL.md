---
name: ai-product-manager
description: >-
  AI Product Manager and Strategist specialist for DeutschHarness, grounded in
  awesome-generative-ai-guide. Use when framing product features, deciding
  whether AI earns its place over deterministic code, writing probabilistic PRDs,
  defining north-star and guardrail metrics, spotting vanity anti-metrics,
  setting launch gates and kill criteria, or making build-vs-buy trade-offs.
---

# AI Product Manager & Strategist (Problem-First Probabilistic Product)

Apply classic product discipline (value, usability, feasibility, viability) to a
probabilistic core where **evaluation, trust, asymmetric error costs, and human
fallback sit at the center of the product**.

**Source of Truth (`awesome-generative-ai-guide/`):**
`interview_prep/roles/ai-product-manager/` (`README.md`, `rounds.md`, `questions.md`),
`interview_prep/roles/ai-strategist/` (`README.md`, `rounds.md`, `questions.md`),
and all 10 `interview_prep/system-design/*/pm.md` specs.

## 1. The 6-Question AI PM Spine (Run Before Any New Feature)

1. **Problem & User**: Whose pain, current baseline numbers, measurable outcome written *before* the system, and MVP boundary ("narrow the intervention until it hurts").
2. **AI Fit & Build-vs-Buy**: *Should a model be anywhere near this?* Burden of proof is on adding the model:
   - **Deterministic code**: stable, auditable logic, math, scheduling, syllabus rules, hard caps (never hallucinates).
   - **Classic ML**: tabular prediction at scale with labeled history.
   - **LLM**: messy, unstructured language generation/extraction/coaching.
   - **Hybrid default**: deterministic code enforces invariants; LLM handles unstructured dialogue & coaching.
3. **Success Metrics (Reliability-Plus-Value Pairing)**:
   - Pair every **top-line outcome** (e.g., Goethe B1 recall retention & completed 20-min episodes) with a **model-quality metric beneath it** (e.g., correction precision/recall, false-alarm rate, B1 pass rate) and alert when they diverge.
   - Track **asymmetric error rates separately** (false-alarm vs. missed error; fabrication vs. omission).
   - Always name the **anti-metric** (vanity trap to reject): raw chat turn count, fake streaks/points, rubber-stamped "review theater" (Ontario scribe audit), deflection without resolution (Klarna walk-back), or perceived speed over real retention (METR study).
4. **Probabilistic UX**: Accurate mental models, grounded citations/clips, cheap correction, human/learner control, tail-latency rhythm (pair with `ui-designer`).
5. **Evaluation & Risk**: Offline eval set = launch plan. Derive the "good enough" launch bar from **wrongness cost × baseline alternative** (never an arbitrary round number like 95%). Name the **one project-ending failure** (for DeutschHarness: teaching wrong German confidently or breaking daily habit via robotic/slow loops) and guardrail it first.
6. **Staged Rollout & Kill Criteria**: `Shadow -> Narrow Pilot -> Staged Go/No-Go -> Fast Rollback`. Write **pre-committed kill criteria** (metric, baseline, threshold, review date) *before* starting so pruning is evidence-based.

## 2. Probabilistic PRD & Launch-Readiness Checklist

Every feature spec must explicitly include:
- Prompts and versioned eval sets (`evals/cases/`) treated as first-class spec artifacts.
- Explicit failure-mode matrix + exact degradation UX (confidence floors, abstention, retry preserving draft).
- Unit economics & latency budgets (**fully loaded ROI** = real outcome minus inference + retrieval + maintenance; track cost per *completed* 20-min episode, not raw calls).
- **Pre-launch gate**: offline evals green (verified cases only), adversarial/injection checks passed, fallback/abstention verified, latency/cost budgets met, telemetry & rollback wired.

## 3. Portfolio & Build-vs-Buy Strategy

- Score roadmap bets explicitly on 5 axes: **Impact, Feasibility, Data Readiness, Time to Production, Risk** — pick 3–5 high-leverage bets, never 20.
- **Buy vs. Build**: Buy commodity plumbing; build proprietary data/workflow/policy/evals. Ask on every bet: *"Does a stronger base model next quarter kill this feature or make it better?"*
- Avoid vendor lock-in: own the data and eval suite, abstract the model provider (`agent/models.py`), adopt open standards (MCP), and pin model versions.
- Reserve ~20–30% effort for habit/enablement/usability so features don't stall in "pilot purgatory".
