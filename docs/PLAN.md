# 6-Phase Master Development Plan (DeutschHarness)

> **Status:** Complete 6-phase Staff-Architect roadmap aligned to [intent.md](../intent/intent.md) and [ARCHITECTURE.md](./ARCHITECTURE.md).
> **Branch:** `experiment` (`main` frozen cleanly at Phase 0 commit `5cbcf6b`). **Zero application code written — awaiting Mahi's explicit green signal before starting Phase 1.**

---

## Foundation Complete: Phase 0 (Done on `main`)
- [x] Packaging & quality gates (`pyproject.toml`, `Makefile` offline `--no-sync`, `uv.lock`, `conftest.py` `isolated_chroma`, `agent/tests/test_boundaries.py`)
- [x] Local corpus verified (`make smoke`: 10 ChromaDB 768-d collections, 4,938 native `.mp3` clips, Goethe A1–B1 PDFs) + curated open datasets & Piper German voices (~871 MB, 100% gitignored, cataloged in `data/README.md`)
- [x] 5-Framework Operating Base wired: 15 progressive-disclosure skills, `.agents/hooks.json` (`safety_guard.py` + `verification_gate.py`, Layer 2 verified at `9/10`), Karpathy Phase 1A spec (`docs/specs/phase-1a-store.md`), and `docs/loop_memory/`

---

## Hard Architectural Invariants (Enforced Across All 6 Phases)
1. `agent/` imports **NOTHING** from `backend/` or `evals/` (AST test).
2. Only `backend/store.py` writes to ChromaDB; `events`, `memory`, `story_runs`, `model_calls` are **strictly append-only** (code + AST test).
3. Only `backend/service.py` calls `agent/`.
4. `web/` talks to the backend **exclusively** through `web/src/lib/api.ts`; hidden NPC goals & Boss Exam answer keys stay strictly server-side.
5. Every phase runs through `.agents/skills/phase-loop-orchestrator/SKILL.md` (**Karpathy Spec → Build → Layer 1 Deterministic Checks → Layer 2 Fresh-Context Critic >= 8/10 → Study Guide & Loop Memory → Layer 3 Human Sign-Off**).

---

## Phase 1 — Deterministic Core, Universal Store & Enriched Morphology
**Builds:**
- `backend/store.py` — Single ChromaDB gateway (6 mutable content + 4 append-only history collections, 768-d zero-vector offline placeholder, idempotent `append`, monotonic `next_seq`).
- `backend/fsrs.py` — Pure FSRS-5 spaced-repetition math (zero I/O, honest recall decay).
- `backend/lexicon.py` — Deterministic Goethe B1 syllabus validator, `fold()` NFC/casefold normalizer, **German-only turn detector** (rejects English shortcuts), and streaming morphology loader for `data/raw/datasets/kaikki_german/kaikki-german.jsonl.gz` + `vocabforge_cefr_german`.
- `backend/events.py` — Append-only event log with **SHA-256 hash chain** (`verify_chain()`) and deterministic drop-and-rebuild projection replay across **FSRS-5** + all **6 Skill Ledger sections** (*Vocabulary, Grammar, Listening, Reading, Writing, Paragraphs*).
- `backend/tests/test_store.py`, `test_fsrs.py`, `test_lexicon.py`, `test_events.py`, `test_boundaries.py`.

**Why:** Deterministic code owns truth, German-only gating, B1 morphology, and 6-section progression before any LLM enters the loop.
**Out of Scope:** Missions, LLM calls, RAG embeddings, HTTP/UI.
**Acceptance Criteria:**
- [ ] Append-only collections reject `put()`/`delete()` even on empty lists; `append(idempotent=True)` handles identical replay vs. mutated-payload rejection
- [ ] Offline `embedding=None` writes use 768-d zero vector (zero ONNX download); AST test confines `chromadb` imports to `store.py` & `smoke.py`
- [ ] Event replay proves dropping derived state and replaying `events` yields bit-identical FSRS + 6-section Skill Ledger state, and `verify_chain()` detects single-field tampering
- [ ] Lexicon tests pass on German inflections, separable verbs, compounds, strict proper nouns, and deterministic English-turn blocking
- [ ] `make check` green (>= 80% cov) + Layer 2 fresh-context critic >= 8/10

---

## Phase 2 — 600-Mission A1→C2 Campaign Engine, One-Time Curriculum Seeder & 120 Goethe Boss Exams
**Builds:**
- `backend/campaign.py` — Typed Character Arcs, NPC personas (personality, hidden friction/obstacle, **Hidden Dynamic Tone** transitions `strict_sie` vs. `sweet_du`, **Branching Narrative Consequence** hooks, and **Interactive Cultural Codex** entries), and the **600-mission A1→C2 curriculum schema** (**100 per band: `Missions #1–50` Core Sequential Track unlocking the next CEFR band A1→A2→B1→B2→C1→C2, plus `Missions #51–100` Revision & Reinforcement Track** per band) stored in ChromaDB (`story`), each defining its **Stage A Training Playground** (unique mission vocabulary + distinct zero-jargon Puzzle & Cultural Tricks — zero duplicate tricks across missions + pronunciation clip/TTS targets), **Stage B Live Mission (`Sprechen`)** (3 concrete negotiation objectives), AND **Stage C Multi-Modal Goethe "Seal-the-Deal" Finale** (`Hören` voice note check + `Lesen` contract/message discrepancy trap + `Schreiben` structured German paragraph + deterministic FSRS-5 lock-in).
- `backend/seed_campaign.py` — **One-Time Validated Curriculum Seeder** (runs once via `store.py` + `lexicon.py` validation, grounded in Goethe PDFs, `VocabForge` A1–C2, `Kaikki` 371K, `UniversalCEFR`, `Tatoeba` 789K, `Falko–MERLIN`, and `4,938` clips): populates `data/chroma/` cleanly with **600 unique, non-repetitive A1–C2 missions** (300 Core `#1–50` + 300 Revision `#51–100`), **2,000+ distinct zero-jargon grammar & per-word tricks**, **3,000+ core Goethe A1–B1 → 10,000+ full A1–C2 vocabulary entries**, and optional emergency offline fallback templates (never bypassing `store.py` or `lexicon.py`).
- `backend/planner.py` — Deterministic **Mission, Playground & Invisible Difficulty Thermostat Planner (A1 → C2)**: enforces sequential unlock across Core `#1–50` per band (clearing Band `#50` Boss Exam unlocks the next CEFR band `#1–50`, while `#51–100` unlock as optional FSRS-5 revision missions) with zero LLM calls and zero future spoilers.
- `backend/exams.py` — Mandatory **Every-5-Missions Goethe-Format Boss Exam** engine (Core Boss Exams every 5 missions, with Mission `#50` of each CEFR band acting as the band certification gate unlocking the next level A1→A2→B1→B2→C1→C2, plus revision checkpoints in `#51–100`), strictly keeping answer keys server-side.
- `backend/tests/test_campaign.py`, `test_seed_campaign.py`, `test_planner.py`, `test_exams.py`.

**Why:** Eliminates blank-page fatigue and disconnected textbook tabs by wiring 4-skill progression, B1 syllabus coverage, and Goethe exam milestones cleanly into the game loop.
**Out of Scope:** Live LLM turns, vector RAG queries, web frontend.
**Acceptance Criteria:**
- [ ] Progressive unlock strictly hides locked tiers and blocks Mission 6+ until Boss Exam #1 (Mission 5) passes
- [ ] Completing a mission emits typed events that auto-update all 6 Skill Ledger sections (`Vocabulary, Grammar, Listening, Reading, Writing, Paragraphs`)
- [ ] Difficulty Thermostat shifts target tier deterministically based on live FSRS/grammar mastery
- [ ] Boss Exam answer keys never serialize into public client payload models
- [ ] `make check` green + Layer 2 fresh-context critic >= 8/10

---

## Phase 3 — Agentic Mission & Live Streamer Chat Harness
**Builds:**
- `agent/models.py` — Provider-agnostic `ModelClient` protocol wiring **live LLM-first generation** on every turn: **Vertex AI `google/gemini-4-hydrogen` (`thinking_level="high"`, OpenAI `reasoning_effort="high"`, global endpoint with ADC token refresh) PRIMARY → DeepSeek API (`deepseek-chat`) secondary & independent cross-model judge → local Ollama (`gemma4:12b-mlx`) local fallback**, with timeouts, bounded backoff+jitter on retryable `429`/`503`/timeout only, plus an **explicitly flagged Offline Backup Cache** (one-time pre-seeded fallback bank in ChromaDB used *only* when all live providers are unavailable — never pre-fed by default).
- `agent/schemas.py` — Strict Pydantic models: `NpcReply` (German text + beginner English subtitle + hidden `tone_register: strict_sie|sweet_du` + emotional state), `CorrectionResult` (`status: green|amber|rose`, exact `span`, `correction`, `rule_id`, `explanation_en`, `tone_matched_bonus`), `StreamerChatMessage` / `StreamerChatFeed` (2–3 crisp validated viewer messages), `MissionGateVerdict`, `Answer[T]` telemetry envelope.
- `agent/instructions/{npc_character,streamer_coach,mission_debrief}.md` — Goal-oriented, SHA-256 content-hashed prompts ordered for **Prefix/KV caching** (stable instructions first, XML-delimited untrusted learner/context data last).
- `agent/structured.py` — Strict Pydantic + deterministic B1 lexicon validator with code-enforced `MAX_RETRIES = 3` retry-with-feedback listing exact rejected tokens.
- `agent/harness.py` — Isolated **NPC Character Actor → Independent Streamer Chat Coach** pipeline (zero NPC CoT leaked to Coach!).
- `agent/stub.py` — Deterministic scripted stub model for offline CI (never writes live telemetry).
- `backend/service.py` — Single `backend/ -> agent/` gateway enforcing German-only turn gating, **3-Gate Mission Passed** verification (German-only + narrative goal resolved + target concepts mastered with 1-turn follow-up on missed rule), and append-only `model_calls` telemetry.
- `agent/tests/test_harness.py`, `backend/tests/test_service.py`.

**Why:** Delivers natural in-character German pushback + live Twitch-style validated coaching while keeping every failure visible and every AI call measurable.
**Out of Scope:** Vector RAG similarity search (wired in Phase 4), live web UI.
**Acceptance Criteria:**
- [ ] `agent/tests/test_boundaries.py` proves `agent/` imports zero modules from `backend/` or `evals/`
- [ ] English turn returns `status="rose"`, pauses mission progress, triggers in-character German nudge + Streamer Chat German callout
- [ ] Every NPC line and Streamer Chat German correction passes B1/lexicon validation with bounded retries; exhausted retries surface typed error (never swallowed, never fake Green)
- [ ] Live calls write full provenance (`model`, `prompt_hash`, `latency_ms`, `tokens`, `attempts`) to `model_calls`; stub calls never write telemetry
- [ ] `make check` green + Layer 2 fresh-context critic (`code-reviewer` + `german-pedagogy` + `ai-security-guardrails`) >= 8/10

---

## Phase 4 — Hybrid RAG Knowledge Runtime
**Builds:**
- `backend/rag.py` — Auditable Hybrid Retrieval engine over `data/chroma/` (`nomic-embed-text` 768-d local embeddings + BM25/exact `rule_id` + `fold()` lemma boost merged via **RRF `k=60`**):
  1. **Episodic Character Memory:** Strict pre-retrieval filter `mission_order < current_mission` (zero future spoilers) recalling prior player choices & recurring mistakes.
  2. **Course-Clip & Grammar RAG:** Maps detected `rule_id` + phrase to real `.mp3` clips from `data/clips/` (4,938 clips) and matching grammar lessons (`34` lessons) for clickable Streamer Chat cards and in-world Listening voicemails.
  3. **Calibrated Relevance Floor & Abstention:** Returns empty cleanly below threshold rather than injecting noisy chunks (defeating DeR2 degradation).
  4. **Citation & Retrieval Traces:** Verifies every cited clip/lesson ID came from retrieved candidates and logs `RetrievalTrace` (`query`, `filters`, `candidates`, `scores`, `abstained`, `latency_ms`).
- `backend/tests/test_rag.py` (offline fake 768-d embedder + `isolated_chroma`, zero Ollama required in CI).

**Why:** Makes NPCs remember your past missions and grounds every Streamer Chat fix in authentic native German audio clips with measurable Recall@k and MRR.
**Out of Scope:** Bulk media re-transcription (`ADR-004`).
**Acceptance Criteria:**
- [ ] Episodic retrieval never returns records with `mission_order >= current_mission` (verified by adversarial unit test)
- [ ] Hybrid RRF beats single-arm retrieval on exact `rule_id`/lemma + paraphrase queries in deterministic tests
- [ ] Out-of-scope queries abstain cleanly below relevance floor instead of returning random clips
- [ ] Cited ID verification rejects hallucinated clip/lesson IDs
- [ ] `make check` green + Layer 2 fresh-context critic >= 8/10

---

## Phase 5 — Portfolio-Grade Evals (`k=5`, Non-Synthetic Datasets, RAG Metrics & CI Gate)
**Builds:**
- Curated starter datasets in `evals/cases/` bootstrapped from **Falko–MERLIN** (real learner GEC pairs, marked `"verified": false` until Mahi signs off), **Tatoeba** (clean-German false-alarm tests), and **UniversalCEFR** (reading/paragraph difficulty calibration).
- `evals/scoring.py` (Mahi-owned truth) — Deterministic scorers: schema validity, precision/recall, **false-alarm rate** (asymmetric error cost), English-slip detection, per-`rule_id` accuracy, **`pass^k`** reliability, RAG **`Recall@k` / `MRR` / abstention**, and 3-gate anti-gaming calibration.
- `evals/runner.py` — `k=5` runner recording git SHA, clean/dirty tree flag, pinned model ID, prompt content hashes, case file hashes, latency, and token/cost totals into gitignored `evals/runs/`.
- `evals/report.py` — Per-rule breakdown + hand-readable per-failure listing (`input`, `expected`, `actual`, traces) + **Vertex AI `google/gemini-4-hydrogen` (`high`) vs. DeepSeek API vs. local `gemma4:12b-mlx`** 3-way comparison table.
- `evals/gate.py` — Deterministic regression gate blocking merges whenever verified metrics drop beyond tolerance (unverified cases reported separately, never gating).
- `evals/tests/test_evals.py`.

**Why:** Turns DeutschHarness into an auditable, recruiter-defensible AI engineering benchmark where every prompt, retrieval, or model change is proved by numbers — never vibes.
**Out of Scope:** Uncalibrated LLM judges without Cohen's kappa check against SME labels.
**Acceptance Criteria:**
- [ ] Unverified cases (`"verified": false`) are strictly excluded from `evals/gate.py` regression pass/fail
- [ ] `uv run --no-sync python -m evals.runner --model stub --k 5` runs offline end-to-end with full provenance JSON + per-failure report
- [ ] RAG eval computes exact `Recall@k`, `MRR`, and abstention accuracy on curated query → clip/memory pairs
- [ ] `evals/gate.py` fails deterministically on synthetic score drop and passes on baseline match
- [ ] `make check` green + Layer 2 fresh-context critic >= 8/10

---

## Phase 6 — Lightweight Game Web UI, Offline Piper NPC Voices, CLI & MCP Server
**Builds:**
- `backend/tts.py` — Offline local German voice synthesis via `Piper` ONNX models in `data/models/piper/` (`de_DE-thorsten-medium` + `de_DE-eva_k-x_low`) voicing **both NPC replies and the learner's own German sentences** with caching & graceful degradation.
- `backend/web.py` — FastAPI adapter bound strictly to `127.0.0.1` serving mission endpoints, SSE/streaming turn updates, safe `data/clips/` + Piper audio playback, and server-side Boss Exam grading (zero answer leakage).
- `backend/cli.py` — Clean CLI for terminal missions, smoke checks, and eval runs.
- `backend/mcp_server.py` — Stdio MCP server exposing typed, least-privilege tools (`get_mission_board`, `check_sentence`, `send_mission_turn`, `retrieve_clips`, `get_b1_readiness`) and enabling `.agents/plugins/jana-mcp/`.
- `web/` — Visually high-craft, **zero-3D / zero-WebGL** dark-ground (`#06070D`, warm saffron/gold focal accent, reserved `der`/`die`/`das` gender colors) React 19 + strict TypeScript (`never any`) UI talking exclusively via `web/src/lib/api.ts`, focused on **3 cohesive screens**:
  1. **Mission Board & Top-Bar Mission Switcher / History Drawer** — Character arc overview, instant top-bar switcher across all 6 CEFR bands (`A1–C2`, Core `#1–50` sequential + Revision `#51–100`), revisit any completed mission or past transcript anytime, mandatory every-5-missions Goethe Boss Exam milestones, plus `✨ Co-Create Custom Mission`.
  2. **Training Playground → Fixed-Viewport Live Mission (`Sprechen`) → Multi-Modal Goethe "Seal-the-Deal" (`Hören` + `Lesen` + `Schreiben`)** — Starts in the **100% Beginner-First Training Playground** (slow 1-word-at-a-time cards with English first → German + audio pronunciation → visual picture → context sentence → explicit "I understand ✓" checkbox; conversational zero-jargon "puzzle-piece" grammar coach with dynamic per-word tricks; and 3 guided warm-up reps), transitions into a **fixed-height split viewport with dedicated internal scrollbars** for both the center **Live LLM-Powered Mission** (Vertex AI `google/gemini-4-hydrogen` `high` primary → DeepSeek API secondary → local Ollama fallback → explicit offline cache only if all live models are down; smaller-font English subtitles beneath NPC German lines; `▶ Voice` on both NPC and player sentences; hidden Dynamic NPC Tone `strict`→`Sie` vs. `sweet`→`du` with `+10 ⚡ Tips` Tone-Matched celebration pop-up and NPC Intel reveal; Cultural Codex; Branching Consequences; Green/Amber/Rose live indicator; 3-objective Trust Meter) and right-rail **Live Streamer Chat** (beginner-friendly fixes, functional hype/tip rewards, clickable rule cards & native clips, draft preserved on error), and concludes in the **Multi-Modal Goethe Seal-the-Deal Finale** (`Hören` voice note recall + `Lesen` Spot-the-Trap document verification + `Schreiben` structured German paragraph).
  3. **B1–C2 Readiness, 6-Section Skill Ledger & Personal Revision Database (`Stage D`)** — Auto-updated **Vocabulary, Grammar, Listening, Reading, Writing, Paragraphs** PLUS a **searchable, filterable Personal Revision Database** of every encountered word, grammar trick, voice clip, cultural note, and paragraph with `▶ Hear` audio playback and 1-click FSRS-5 quick-revise (`✓ Got It` / `↺ Again`), strictly unlocked progress (zero future spoilers), honest CEFR % covered, German-only rate, FSRS recall forecast, and live model/RAG latency telemetry.
- `backend/tests/test_web.py`, `test_mcp.py`, `test_tts.py`.

**Why:** Delivers one unforgettable, fast, bug-free daily German game backed by real native audio, local NPC voices, and production MCP tooling.
**Acceptance Criteria:**
- [ ] Zero `any` in TypeScript; `tsc` + Vite production build pass cleanly; zero 3D/WebGL dependencies
- [ ] Layout passes `Krankenversicherungskarte` overflow check, zero nested `<button>`, zero badge overlaps, unsent German draft preserved on send failure
- [ ] API tests prove Boss Exam answers and hidden NPC friction never leak to the browser
- [ ] `jana-mcp` plugin enabled and verified over stdio MCP
- [ ] Live A-to-Z browser walkthrough passes with zero HTTP 500s and zero console errors + full `make check` green + Layer 2 critic >= 8/10
