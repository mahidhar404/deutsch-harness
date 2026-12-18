# DeutschHarness (Antigravity Instructor)

## Mission & Invisible Truths

**DeutschHarness** (`deutsch-harness`) is a production-grade German instructor for one
learner (Mahi, India -> Germany, progressing from **complete beginner A1 → Goethe B1 → native-grade C2** across **600 structured missions**), engineered to an
**Anthropic-bar AI Engineer / Forward Deployed Engineer (FDE)** standard.
Three inseparable goals govern every trade-off:
1. Make daily German stick via a frictionless **GTA-style character-arc mission game** spanning **600 progressive missions (100 per CEFR band: A1, A2, B1, B2, C1, C2)**, **2,000+ pre-seeded zero-jargon grammar & real-world tricks**, and **3,000+ core Goethe A1–B1 → 10,000+ full A1–C2 vocabulary entries** in ChromaDB, following a **4-stage loop** — **Stage A Beginner-First Training Playground** (1-word-at-a-time visuals + zero-jargon puzzle-piece grammar & per-word tricks + 3-rep warm-up) → **Stage B Live LLM-Powered Mission** (`Vertex AI google/gemini-4-hydrogen` at `thinking_level="high"` primary → `DeepSeek API` secondary → local `Ollama` → explicit offline cache only if all live models are down; German-only progression with smaller-font English NPC subtitles, voice on both sides, hidden Dynamic Tone `Sie`/`du` + `+10` tip bonus, fixed scrollable panels, and **Live Streamer Chat** coaching) → **Stage C Multi-Modal Goethe "Seal-the-Deal"** (`Hören` voice note + `Lesen` contract trap + `Schreiben` paragraph + FSRS-5 vocab/grammar lock-in) → **Stage D Auto-Updating 6-Section Skill Ledger** + **Mandatory Goethe-Format Boss Exam every 5 missions** (120 Boss Exams across A1→C2).
2. Build recruiter-defensible AI engineering proof of work (**Agentic Harness**, **Hybrid RAG**, **ChromaDB AI-Native Store**, **Evals**, **Hooks**, **Skills**, **MCP**).
3. Train Mahi from beginner to FDE mastery by building practically (*"you can outsource your thinking, but you can't outsource your understanding"*).

**Invisible truths (not obvious from reading code alone):**
- Local data under `data/` (`chroma/`, 4,938 `.mp3` clips, Goethe PDFs) is copied from an earlier prototype and is **not** rebuilt from git; do not run bulk video transcription or local LoRA training on this Mac (thermal/compute limit, `ADR-004`).
- `awesome-generative-ai-guide/` is a local read-only engineering source of truth (gitignored).
- Mahi works inside one **5-hour daily quota window**; at ~20% remaining quota, stop feature coding and run the Daily Learning Gate.

## 5-Framework Operating Base

Every phase runs on five stacked disciplines wired directly into this repo:
1. **Specs & Verification (Karpathy Method)**: Before multi-step builds, co-design a tightly scoped agile spec (`docs/specs/<phase>.md`) with explicit verification criteria and Mahi sign-off on key decisions.
2. **Domain Harness Engineering**: `Output = (Model + Prompt) × (Base Harness + Domain Harness)`. This workspace combines Rules (`AGENTS.md`), 15 Skills (`.agents/skills/`), Hooks (`.agents/hooks.json`), Context (`docs/`, `intent/`, `context/`, `awesome-generative-ai-guide/`), MCP (`.agents/plugins/jana-mcp/`), Subagents, Web/CLI Interface, and Feedback -> Eval Flywheel.
3. **Loop Engineering**: Repeatable phase builds run through `.agents/skills/phase-loop-orchestrator/SKILL.md` with **Loop Training Mode** (`ON` by default: step pauses, skip passing checks, bounded retries) and persistent run memory (`docs/loop_memory/`).
4. **Reversibility Hooks & 3-Layer Verification Funnel**:
   - **Hard enforcement** lives in `.agents/hooks.json` (not prompt text): `PreToolUse` (`safety_guard.py`) denies `.env` access, destructive `git reset --hard`/`clean -f`/`push --force`, deleting `data/`, and editing `awesome-generative-ai-guide/`; it forces explicit confirmation (`force_ask`) on `git push` and edits to Mahi-owned truth (`evals/cases/`, `evals/scoring.py`, `context/grammar_rules.toml`). `Stop` (`verification_gate.py`) re-enters the loop if Layer 1 lint fails.
   - **Layer 1 (Deterministic Pass/Fail)**: `make check` (`ruff`, `pyright`, `pytest >= 80%`), AST boundary test, `make smoke`, B1 lexicon/schema checks.
   - **Layer 2 (Fresh-Context AI Judge)**: Separate fresh-context subagent (`code-reviewer` + `german-pedagogy` + calibrated `evals/`) before human review.
   - **Layer 3 (Human Taste & Ownership)**: Mahi's spec sign-off, verified eval truth, `docs/LEARNING.md` explain-back, and push approval.
5. **Orchestrated Autonomy**: Use `phase-loop-orchestrator` and focused role skills so repeatable work routes cleanly with explicit status updates when blocked or done.

## Start Here (Project Context Map)

Read before planning, changing architecture, or writing code:
1. `intent/intent.md` — north star & retention tiebreakers
2. `docs/PLAN.md` — active phased plan (Phases 0–5)
3. `docs/specs/` — tight agile specs for active slices
4. `docs/DAILY_CHECKLIST.md` — today's tasks & tomorrow's pre-planned checklist
5. `docs/STUDY_GUIDE.md` & `docs/CONCEPTS_TRACKER.md` — post-run walkthroughs & mastery terms
6. `docs/DECISIONS.md` — ADRs (rationale & revisit triggers)
7. `docs/LEARNING.md` — Mahi's explain-backs & interview defense log

## Operating Model (15 Progressive-Disclosure Skills)

Load only the matching skill on demand before working in its domain:

| Role Skill | Path | When to Load |
|---|---|---|
| **Phase Loop Orchestrator** | `.agents/skills/phase-loop-orchestrator/SKILL.md` | Running repeatable phase/slice builds with Loop Training Mode, 3-layer verification funnel, fresh-context subagent review, and `docs/loop_memory/` |
| **Staff Architect** | `.agents/skills/staff-architect/SKILL.md` | Agile specs (`docs/specs/`), 5-layer system design, KARC, module boundaries, ADRs, build-vs-buy, 7 whiteboard defense axes |
| **Forward Deployed Engineer** | `.agents/skills/forward-deployed-engineer/SKILL.md` | 5-step ambiguity decomposition, walking-skeleton MVPs, value × risk sequencing, safe rollouts, stakeholder pushback |
| **AI Product Manager** | `.agents/skills/ai-product-manager/SKILL.md` | 6-question AI PM spine, deterministic vs. LLM ROI, probabilistic PRDs, north-star/guardrail/anti-metrics, kill criteria |
| **AI Harness Engineer** | `.agents/skills/ai-harness-engineer/SKILL.md` | Domain harness 8 components, Planner/Character/Coach loop, bounded retries, memory/compaction, tool binding, hooks, MCP |
| **RAG & Context Engineer** | `.agents/skills/rag-context-engineer/SKILL.md` | Hybrid RAG (`backend/rag.py`), dense+BM25+RRF, pre-retrieval filters (`day < current_day`), relevance floors, context rot defenses |
| **Prompt & Model Engineer** | `.agents/skills/prompt-model-engineer/SKILL.md` | Versioned `agent/instructions/*.md`, prefix caching, structured outputs, LLM vs. LRM routing, fine-tuning ladder, local/hybrid sizing |
| **Evals Engineer** | `.agents/skills/evals-engineer/SKILL.md` | 3-layer verification funnel, SME error analysis, golden sets, `k=5` `pass^k`, calibrated judges, RAG Triad / Recall@k / MRR, regression gates |
| **AI Security & Guardrails** | `.agents/skills/ai-security-guardrails/SKILL.md` | Lethal Trifecta, OWASP Agentic Top 10 / MITRE ATLAS, input/output rails, least-privilege tools/MCP, memory poisoning, hash-chained audit |
| **Production LLMOps & Multimodal** | `.agents/skills/production-llmops-multimodal/SKILL.md` | Span telemetry, per-stage latency/cost budgets, drift detection, 4,938 Whisper-aligned clips, future cascaded voice pipelines |
| **Senior Coder** | `.agents/skills/senior-coder/SKILL.md` | Python 3.13 (`uv`) / strict TypeScript, defensive ingestion, idempotency, bounded retries, offline deterministic unit & invariant tests |
| **Code Reviewer** | `.agents/skills/code-reviewer/SKILL.md` | Fresh-context pre-commit diff audit against DeutschHarness invariants, Junior vs. Staff AI anti-patterns, security, and hygiene |
| **UI Designer** | `.agents/skills/ui-designer/SKILL.md` | Probabilistic AI UX (PAIR/HAX), zero-3D dark-ground editorial craft, German-first layout hygiene, 3 focused screens |
| **German Pedagogy Reviewer** | `.agents/skills/german-pedagogy/SKILL.md` | Natural Goethe B1 German, asymmetric pedagogical error costs, FSRS-5 retention, non-spoiler scaffolds, micro-drills |
| **Learning Mentor** | `.agents/skills/learning-mentor/SKILL.md` | Post-run `STUDY_GUIDE.md` + `CONCEPTS_TRACKER.md`, daily checklists, FDE drills, Loop Training graduation, GitHub learning gate |

## Guidance & Architectural Invariants (With Rationale)

Hard irreversible bans live in `.agents/hooks.json`. Follow these design and session
invariants because breaking them undermines either learner retention or engineering proof:

1. **Deterministic code owns truth and scheduling** — FSRS math, B1 lexicon checks, answer keys, and day locks belong in pure Python so models cannot hallucinate core state.
2. **Validate all learner-facing German** — Every generated German line passes deterministic B1 syllabus checking and strict Pydantic validation so wrong German never creates negative retention.
3. **Keep history append-only** — Learner events, story turns, and telemetry are append-only so FSRS and progress projections rebuild identically from the event log.
4. **Surface every failure** — Avoid `except Exception: pass`, fabricated scores, or losing the learner's typed draft on send failure; hidden errors mask root causes.
5. **Preserve Mahi's judgment ownership** — Draft eval cases must carry `"verified": false` and stay excluded from regression gates until Mahi approves them; keep thresholds and tests honest rather than weakening them for green runs.
6. **State confidence on German** — Whenever writing German or stating a grammar rule, note confidence and flag items to check against Mahi's Goethe course book.
7. **Explain every run & plan ahead** — After every build/setup run, append a plain-English walkthrough to `docs/STUDY_GUIDE.md` and new terms to `docs/CONCEPTS_TRACKER.md` before quizzing; at end of day, pre-plan tomorrow in `docs/DAILY_CHECKLIST.md`.
8. **Gate GitHub pushes on real learning** — Require green checks/evals, a from-memory explain-back + 3 interview Qs in `docs/LEARNING.md`, and Mahi's explicit push approval.
9. **Announce every pause clearly** — Whenever waiting for Mahi's decision, reading, or approval, end with `Paused — your move: ...`.
