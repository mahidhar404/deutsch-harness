# Master Architecture & Implementation Plan

> Status: **Aligned to Mahi's updated vision (`intent/intent.md`, ADR-009).** Implementation of Phase 1+ stays paused until Mahi completes ownership walkthrough & confirms Stage 1 specs.

## 1. North Star & Scope

**Intent check (`intent/intent.md`):**
- **Core Product:** A frictionless, **GTA-style Character-Arc & Mission Game** for learning real German — German-only conversations with intelligent NPCs who push back, coached live by a **2–3 viewer Live Streamer Chat** side-feed with an honest **Green / Amber / Rose** speaking indicator, an **Invisible Difficulty Thermostat** (Easy → Hard), **Vocabulary, Grammar, Listening, Reading, Writing & Paragraphs** woven natively into mission gameplay and automatically updated from the event log after every completed mission, and a mandatory **Goethe-format Boss Exam Mission every 5 missions** gating progression to the next tier so **100% of Goethe B1** is mastered by campaign completion.
- **Retention mechanisms strengthened:** Spacing (FSRS-5 feeding due items into mission beats), Retrieval (German-only negotiation + Streamer Chat correction replays + 4-skill mission tasks), Encoding Context (recurring GTA-style character arcs + episodic NPC memory), Desirable Difficulty (Invisible Difficulty Thermostat + directional nudges, zero spoilers).
- **AI-Native Universal Store:** **ChromaDB** (`data/chroma/`) is the single database for everything (content, characters, missions, B1 syllabus, episodic memory, and strictly append-only learner history/telemetry).
- **Portfolio / Career Goal:** Every phase doubles as recruiter-ready proof of work across **Agentic Harness Engineering**, **Hybrid RAG**, **Evals**, **Antigravity Hooks**, **Skills**, and **MCP**.

**Explicitly ruled out:**
- Rigid 60-day calendars, artificial 20-turn counters, or disconnected standalone textbook/exam tabs (all 4 skills live *inside* missions).
- Bulk transcription of the 110 GB video folder and local LoRA training on this Mac (`ADR-004`).

---

## 2. Target System Architecture

```text
antigravity-instructor/
├── agent/                  # Pure AI layer (NEVER imports backend/ or evals/)
│   ├── models.py           # ModelClient protocol: DeepSeek (primary) + optional Gemma fallback
│   ├── schemas.py          # Strict Pydantic schemas (NpcReply, CorrectionResult, StreamerChatFeed, MissionGateVerdict)
│   ├── structured.py       # Schema check + B1 syllabus guardrail + retry-with-feedback + telemetry Answer
│   ├── instructions/       # Goal-oriented, SHA-256 content-hashed markdown prompts
│   │   ├── npc_character.md
│   │   ├── streamer_coach.md
│   │   └── mission_debrief.md
│   ├── harness.py          # Mission Planner -> NPC Character Actor -> Inline Coach / Streamer Chat pipeline
│   └── stub.py             # Deterministic stub for offline CI tests (never recorded as live telemetry)
├── backend/                # Deterministic state, ChromaDB universal store, Hybrid RAG, API, CLI, MCP
│   ├── store.py            # Single ChromaDB gateway (content: put; history/telemetry: strictly append-only)
│   ├── fsrs.py             # Pure FSRS-5 scheduling math (zero I/O)
│   ├── lexicon.py          # Deterministic Goethe B1 syllabus, morphology & German-only language gate
│   ├── events.py           # Append-only event log + SHA-256 hash chain + deterministic FSRS/campaign replay
│   ├── rag.py              # Hybrid RAG: Episodic NPC Memory + 4,938 Course Clips/Voicemails + Grammar + traces
│   ├── planner.py          # Deterministic Mission & Difficulty Thermostat planner (mission beats, FSRS-due & uncovered B1 targets)
│   ├── service.py          # Single backend -> agent/ boundary + 3-gate mission pass verifier + live telemetry
│   ├── web.py              # FastAPI adapter (typed answers & hidden NPC state stay server-side)
│   ├── cli.py              # Typer CLI for terminal missions & evals
│   └── mcp_server.py       # Stdio MCP server wired to .agents/plugins/jana-mcp/
├── context/
│   └── grammar_rules.toml  # Mahi's owned grammar rule taxonomy
├── evals/                  # Eval-first reliability suite
│   ├── cases/              # Mahi's owned JSONL cases (correction, mission_conversation, rag, mission_gates)
│   ├── scoring.py          # Deterministic scorers + RAG Recall@k / MRR
│   ├── runner.py           # k=5 runner with git SHA, prompt hash, latency/token provenance
│   ├── gate.py             # Regression gate against committed baselines (verified cases only)
│   └── report.py           # Per-rule breakdown + hand-readable failure listing
├── web/                    # Single polished React 19 + strict TypeScript UI (Mission Board + Live Mission/Streamer Chat + B1 Readiness)
└── data/                   # Gitignored: ChromaDB universal store (80 MB), 4,938 real clips (188 MB), Goethe PDFs (77 MB)
```

### Hard Dependency Rules
1. `agent/` imports NOTHING from `backend/` or `evals/` (enforced by AST test).
2. Only `backend/store.py` writes to ChromaDB; history collections are strictly append-only (enforced by code + AST test).
3. Only `backend/service.py` calls `agent/`.
4. `web/` talks to the backend exclusively through `web/src/lib/api.ts`.

---

## 3. Phased Build Plan

Every phase runs through `.agents/skills/phase-loop-orchestrator/SKILL.md` (**Karpathy Spec → Build → Layer 1 Deterministic Checks → Layer 2 Fresh-Context Subagent Critic → Study Guide & Loop Memory → Layer 3 Mahi Learning Gate**).

### Phase 0 — Repo Foundation, Data, Toolchain & 5-Framework Harness
**Builds:** `pyproject.toml`, `Makefile`, `.env.example`, verified ChromaDB data copy, 15 progressive-disclosure skills, `.agents/hooks.json` (`safety_guard.py` + `verification_gate.py`), and Phase 1A Karpathy spec.
**Success criteria:**
- [x] `make check` (`ruff format`, `ruff check`, `pyright`, `pytest --cov >= 80%`) passes offline
- [x] `make smoke` confirms `data/chroma/` loads all 10 collections (`2,988` words, `7,765` lexicon, `4,938` clips, `34` grammar, `90` story, etc.)
- [x] `.agents/hooks.json` verified via adversarial unit tests and Layer 2 fresh-context critic (`9/10`, 0 blockers)
- [x] `.gitignore` verified: `.env`, `data/chroma/`, `data/clips/`, `evals/runs/`, and `awesome-generative-ai-guide/` stay untracked

### Phase 1 — Deterministic Core (Universal Store, FSRS, Lexicon + German Gate, Event Replay, Mission Thermostat)
**Builds:** `backend/store.py`, `backend/fsrs.py`, `backend/lexicon.py`, `backend/events.py`, `backend/planner.py`.
**Why:** Deterministic code owns truth, German-only gating, B1 syllabus coverage tracking, FSRS-5 math, and mission progression before any LLM enters the loop.
**Success criteria:**
- [ ] Single ChromaDB gateway (`store.py`) enforces append-only history, offline 768-d placeholder handling, and AST single-gateway boundary
- [ ] Event replay proves dropping derived state and replaying events produces identical FSRS & campaign/mission state
- [ ] Lexicon unit tests pass on inflections, separable verbs, compounds, strict proper nouns, and deterministic **German-only turn detection**
- [ ] Mission & Difficulty Thermostat planner (`planner.py`) selects missions, Easy→Hard difficulty tier, FSRS-due words, uncovered B1 grammar targets, and mandatory **every-5-mission Goethe Boss Exam gates** with zero LLM calls

### Phase 2 — Agentic Mission & Live Streamer Chat Harness
**Builds:** `agent/models.py`, `agent/schemas.py`, `agent/structured.py`, `agent/instructions/{npc_character,streamer_coach,mission_debrief}.md`, `agent/harness.py`, `backend/service.py`.
**Why:** Separates immersive NPC roleplay + pushback from deterministic German-only gating, Green/Amber/Rose accuracy judging, and 2–3 viewer Live Streamer Chat reactions so immersion never breaks and every correction is validated.
**Success criteria:**
- [ ] Boundary test enforces `agent/` imports nothing from `backend/` or `evals/`
- [ ] NPC Character Agent holds its hidden friction/obstacle, counters naturally in German, passes B1 syllabus validation with retry-with-feedback, and never breaks character to lecture
- [ ] Inline Coach outputs strict `CorrectionResult` + **Green/Amber/Rose** turn status + 2–3 validated **Live Streamer Chat** viewer messages (corrections when Amber, German callout when Rose, directional nudges when stuck)
- [ ] Deterministic 3-gate **Mission Passed** check enforces: (1) German-only beats, (2) narrative goal achieved, (3) target rules mastered (with 1-turn follow-up when a target rule was missed)
- [ ] Live calls log full telemetry (`latency_ms`, tokens, attempts, prompt hash, pass/fail); stub calls never log

### Phase 3 — Hybrid RAG (Episodic Character Memory + 4,938 Course Clips & In-World Assets)
**Builds:** `backend/rag.py` combining pre-retrieval metadata filtering + `nomic-embed-text` semantic similarity + exact `rule_id`/lemma BM25 boost + RRF + calibrated relevance floors, with full retrieval traces.
**Why:** Makes recurring NPCs remember earlier missions and player choices without future spoilers, powers clickable native German audio clips inside Streamer Chat rule cards, and supplies in-world listening voicemails & grammar clues.
**Success criteria:**
- [ ] Episodic RAG filters strictly to completed missions (`mission_order < current_mission`, zero future spoilers)
- [ ] Course-Clip RAG maps a detected `rule_id` + phrase to real `.mp3` clips from `data/clips/` and matching grammar lessons — abstaining cleanly below relevance floor
- [ ] Retrieval traces record query, filters, candidates, scores, abstention flag, and latency
- [ ] Unit tests run offline with fake embedder and `isolated_chroma`

### Phase 4 — Portfolio-Grade Evals (`k=5`, RAG Metrics, Regression Gate)
**Builds:** `evals/runner.py`, `evals/report.py`, `evals/gate.py`, plus Mahi-reviewed `evals/scoring.py` and verified cases in `evals/cases/` across:
1. Grammar correction & Green/Amber/Rose accuracy (`k=5` `pass^k`, precision, recall, false-alarm rate, English-slip detection, per-`rule_id` accuracy)
2. Mission conversation & Streamer Chat relevance (NPC stays in character & counters naturally; Streamer Chat gives accurate, non-spoiler, validated German)
3. Hybrid RAG retrieval (**Recall@k**, **MRR**, abstention correctness)
4. 3-Gate Mission Pass calibration (adversarial tests ensuring English or unresolved goals cannot pass a mission) + DeepSeek vs. optional local Gemma comparison
**Success criteria:**
- [ ] Mahi reviews and marks starter cases `"verified": true` (including deciding `prep-002`)
- [ ] `uv run -m evals run --model deepseek --k 5` produces provenance-tagged report + per-failure listing
- [ ] `uv run -m evals rag` reports Recall@k and MRR on gold retrieval pairs
- [ ] `uv run -m evals gate` fails deterministically when verified scores regress

### Phase 5 — Lightweight Game UI, CLI & MCP Server
**Builds:** FastAPI `backend/web.py`, Typer `backend/cli.py`, stdio `backend/mcp_server.py` (enabling `.agents/plugins/jana-mcp`), and a sleek **zero-3D / zero-WebGL** dark-ground React UI focused on **three cohesive screens**:
1. **Mission Board** (character arc overview, unlocked Main Story + Side Missions scaling Easy → Hard, integrated in-world Listening/Reading/Writing briefings, zero future spoilers)
2. **Live Mission + Streamer Chat** (center-stage German-only NPC conversation, Green/Amber/Rose live turn dots, Mission Goal Meter, right-rail Live Streamer Chat with clickable rule breakdowns + playable native German clips, one-word lifebuoy, and clean `WordCard`)
3. **B1 Readiness & Skill Ledger (`Me`)** (automatically updated after every completed mission across all 6 sections — **Vocabulary, Grammar, Listening, Reading, Writing, and Paragraphs** — showing only unlocked progress up to where your story currently sits, plus honest B1 syllabus % covered, German-only turn rate, FSRS recall forecast, and live model/RAG telemetry)
**Success criteria:**
- [ ] Zero word-by-word garbled glosses; `WordCard` and Streamer Chat have zero badge overlaps and pass `Krankenversicherungskarte` layout checks
- [ ] Failed sends preserve the learner's German draft with clear retry banner
- [ ] Hidden NPC objectives & typed answers never leak to the browser (verified by API tests)
- [ ] `jana-mcp` plugin enabled and verified over stdio MCP
- [ ] Live A-to-Z browser walkthrough passes with zero HTTP 500s and zero console errors
