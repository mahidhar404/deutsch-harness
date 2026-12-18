# DeutschHarness — Staff-Architect System Design & Engineering Blueprint

> **Role Applied:** `.agents/skills/staff-architect/SKILL.md` (grounded in `awesome-generative-ai-guide/` 5-Layer Engineering Spine, KARC, Capability Escalation Ladder, and 7 Whiteboard Defense Axes)
> **Status:** Complete architecture & design documentation for Mahi's review before Phase 1 coding.
> **Branch:** `experiment` (`main` remains frozen at Phase 0 commit `5cbcf6b`).

---

## 1. Problem-First Scope & Explicit Assumptions

### 1.1 Real Goal & Measurable Outcome
- **User & Pain:** One learner (Mahi, India → Germany, progressing from **complete beginner A1 → Goethe B1 → native-grade C2**) who needs daily German practice that feels like a real, alive conversation (zero blank-page fatigue, zero robotic 20-turn textbook quotas, zero English crutches) while rigorously guaranteeing **100% CEFR A1–C2 grammar, vocabulary (3,000+ core Goethe → 10,000+ full A1–C2), and 4-skill mastery** across **600 progressive missions** — and serving as a whiteboard-defensible **AI Engineer / FDE** portfolio system.
- **Measurable Outcome (Written Before Building):**
  1. **German-Only Turn Rate** >= 95% on completed missions (English turns never advance state).
  2. **Grammar Correction Quality** (`evals/cases/`): high detection recall with strict low **false-alarm rate** on clean German (asymmetric error cost), measured across `k=5` (`pass^5`).
  3. **Hybrid RAG Precision**: deterministic `Recall@5`, `MRR`, zero future-mission spoilers (`mission_order < current_mission`), and calibrated abstention on out-of-scope queries.
  4. **Full A1 → C2 Syllabus Coverage**: **600 pre-seeded unique missions** (100 per level: **Missions #1–50 Core Sequential** unlocking the next CEFR level A1→A2→B1→B2→C1→C2, plus **Missions #51–100 Deep Revision** per band), **2,000+ distinct zero-jargon grammar & per-word tricks**, **3,000+ core Goethe A1–B1 → 10,000+ full A1–C2 vocabulary entries**, gated every 5 missions by a **Goethe-format Boss Exam** (Mission #50 certifies each CEFR band).
- **Four Explicit Assumption Buckets:**
  - *Data shape:* Single local ChromaDB store (`data/chroma/`, 10 collections, **768-d** `nomic-embed-text`), 4,938 native `.mp3` clips (`data/clips/`), Goethe A1/A2/B1 PDFs (`data/raw/`), plus ~790 MB curated open datasets (`Kaikki` 371K entries, `Falko-MERLIN` 24K GEC pairs, `UniversalCEFR` 1,542 graded texts, `VocabForge`, `Tatoeba` 789K sentences) and 81 MB offline `Piper TTS` German voices.
  - *Input types:* German learner chat text, in-world reading/writing/paragraph submissions, Goethe Boss Exam answers, and local audio playback (`clips/` + `Piper TTS`).
  - *Operating constraints:* Single learner on one Apple Silicon Mac; interactive turn target **p95 < 2.5s** (non-blocking audio); local server bound strictly to `127.0.0.1`; cool Mac thermals (no bulk local Whisper transcription or local LoRA training; **Vertex AI `google/gemini-4-hydrogen` (`thinking_level="high"`) primary** → **DeepSeek API secondary** → local `gemma4:12b-mlx` strictly optional/sequential).
  - *Blast radius:* Wrong German taught confidently causes negative retention; silent DB mutation corrupts learner history; secret leaks expose GCP service account keys or `DEEPSEEK_API_KEY`. Every high-risk invariant is enforced in deterministic code + `.agents/hooks.json`.

---

## 2. High-Level System Architecture (The 5-Layer Spine + KARC)

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│  CLIENTS (Zero business logic; server-side answer keys & hidden NPC goals)  │
│  [web/ React 19 + TS] ──api.ts──▶ [FastAPI web.py]   [Typer cli.py]  [MCP]  │
└─────────────────────────────────────────┬───────────────────────────────────┘
                                          ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  BACKEND DETERMINISTIC CORE (backend/ — Owns Truth, Math, Policy & State)   │
│                                                                             │
│  ┌────────────────────┐  ┌─────────────────────┐  ┌──────────────────────┐  │
│  │ planner.py         │  │ lexicon.py          │  │ events.py + fsrs.py  │  │
│  │ • Mission Beats    │  │ • Goethe B1 Check   │  │ • Append-Only Log    │  │
│  │ • Diff. Thermostat │  │ • Kaikki Morphology │  │ • SHA-256 Hash Chain │  │
│  │ • 5-Mission Boss   │  │ • German-Only Gate  │  │ • 6-Section Replay   │  │
│  └─────────┬──────────┘  └──────────┬──────────┘  └──────────┬───────────┘  │
│            │                        │                        │              │
│            ▼                        ▼                        ▼              │
│  ┌────────────────────────────────────────────────────────────────────────┐ │
│  │ service.py (SINGLE Gateway to agent/ + 3-Gate Mission Verifier + Logs) │ │
│  └──────────────────┬─────────────────────────────────┬───────────────────┘ │
│                     │                                 │                     │
│                     ▼                                 ▼                     │
│  ┌───────────────────────────────────┐   ┌───────────────────────────────┐  │
│  │ rag.py (Hybrid Knowledge Runtime) │   │ store.py (SINGLE Chroma Gate) │  │
│  │ • Pre-filter (mission_order < cur)│   │ • 6 Mutable Content Colls     │  │
│  │ • Dense (768-d) + BM25 + RRF      │◀─▶│ • 4 Append-Only History Colls │  │
│  │ • Relevance Floor & Abstention    │   │ • 768-d Offline Zero Vector   │  │
│  │ • Retrieval Traces                │   └───────────────┬───────────────┘  │
│  └───────────────────────────────────┘                   ▼                  │
│  ┌───────────────────────────────────┐         [data/chroma/ 768-d]         │
│  │ tts.py (Piper Offline NPC Voices) │         [data/clips/ 4,938 .mp3]     │
│  └───────────────────────────────────┘         [data/models/piper/ .onnx]   │
└─────────────────────────────────────────────────────────────────────────────┘
                                          │ ONLY called by backend/service.py
                                          ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  PURE AI LAYER (agent/ — NEVER imports backend/ or evals/; AST-enforced)    │
│  • models.py (Vertex AI Hydrogen High, DeepSeek, Ollama, StubModel CI)      │
│  • schemas.py (NpcReply, CorrectionResult, StreamerChatFeed, GateVerdict)   │
│  • structured.py (Schema + B1 Lexicon Check + Bounded MAX_RETRIES)          │
│  • instructions/*.md (Goal-oriented, SHA-256 content-hashed, cache-ordered) │
│  • harness.py (NPC Actor <-> Independent Streamer Chat Coach, no CoT leak)  │
└─────────────────────────────────────────────────────────────────────────────┘
                                          ▲
                                          │ evaluated offline & gated in CI
┌─────────────────────────────────────────────────────────────────────────────┐
│  EVALS & RELIABILITY SUITE (evals/ — Mahi Owns Cases & Scoring Truth)       │
│  • cases/*.jsonl (Falko-MERLIN, Tatoeba, UniversalCEFR; verified gate)      │
│  • scoring.py (Precision/Recall, False-Alarm, Recall@k, MRR, pass^k)        │
│  • runner.py (k=5 provenance runs) + gate.py (CI regression blocker)        │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 2.1 Capability Escalation Ladder Applied
| Responsibility | Chosen Layer | Why |
|---|---|---|
| Append-only enforcement, FSRS-5 math, 6-section projection, B1 syllabus %, 5-mission boss gate, German-only language detection, B1 lexicon validation | **Deterministic Python** | Zero hallucination, 100% reproducible, <10ms, unit-testable offline. |
| Episodic NPC recall (`mission_order < current`), course-clip & grammar rule grounding | **Hybrid RAG** (`backend/rag.py`) | Grounded citations, zero spoilers, calibrated abstention, no fine-tuning needed. |
| Natural German NPC dialogue with hidden friction/pushback & dynamic tone | **Live LLM (`Vertex AI google/gemini-4-hydrogen` `high` → `DeepSeek API` → Local `Ollama`) + Guardrails** | Every NPC turn is generated dynamically under strict Pydantic + B1 lexicon guardrails (never pre-fed by default; optional pre-seeded ChromaDB backup cache activates *only* if all live providers are unreachable and surfaces an explicit Offline Backup badge). |
| Live Streamer Chat coaching (`green/amber/rose`, exact span fix, 2–3 viewer reactions) | **Independent Coach LLM + Strict Schema** | Separate context window (no generator CoT leak), tied to `context/grammar_rules.toml`. |
| Multi-agent expansion / Fine-tuning | **Not used in v1** | Earned complexity only; DeepSeek + Harness + Hybrid RAG clears bar cleanly without 15x token overhead or Mac GPU load. |

### 2.2 Mission Publication & Immutability Gate (`draft` → `eval_passed` → `published_immutable`)
- **Zero Unverified Content Shown to Learner:** Every newly generated mission (from DeepSeek API / Ollama or `seed_campaign.py`) runs through `MissionPublicationGateProtocol.evaluate_before_publish()` checking (1) `lexicon.py` 100% valid German, (2) zero textbook jargon, (3) uniqueness against existing ChromaDB missions/tricks, (4) full Stage 0→A→B→C→D content isolation (zero cross-mission bleed when switching missions!), and (5) SHA-256 `content_hash`.
- **Immutable After First View:** Once `first_viewed_at` is stamped on first learner open, the mission moves to `published_immutable` — any subsequent mutation attempt raises `ImmutableMissionError` so learner history and Revision Database pointers never break.

---

## 3. Turn & Mission Lifecycle (Training Playground → Live Mission)

```text
STAGE A — PRE-MISSION TRAINING PLAYGROUND (100% Beginner-First, Zero Grammar Jargon)
   • planner.build_playground(mission, fsrs_state) supplies:
     1. One-by-One Vocabulary Cards (English first -> German + phonetics/audio -> Visual SVG -> Context Sentence -> "I understand ✓" gate)
     2. Conversational "Puzzle-Piece" Grammar Coach (zero Dativ/Akkusativ jargon; tapping EACH mission word dynamically updates BOTH its puzzle snap AND a dedicated word-specific real-world German trick — fresh per mission and matched to uncovered B1 rules; rule_id stays internal)
     3. Pronunciation & 3-Step Guided Warm-Up (native data/clips/ + offline Piper German voices)
   • Player checks off every word, masters the puzzle-piece pattern & 3 warm-up reps -> clicks "Enter Mission"
   │
   ▼
STAGE B — LIVE MISSION (100% German-Only Sentence Formation)
Learner submits German turn in Mission M (Beat B)
   │
   ▼
1. [Deterministic] lexicon.detect_language(text)
   ├─ English-heavy? ──▶ Status = ROSE ("Blockiert")
   │                     • Mission progress PAUSED (never advances on English)
   │                     • NPC responds in-character in German ("Auf Deutsch bitte...")
   │                     • Streamer Chat drops playful German callout + 1-word nudge
   └─ Valid German ──▶ continue
   │
   ▼
2. [Deterministic] planner.plan_turn(mission_state, fsrs_state)
   • Selects Difficulty Tier (A1/A2/B1), active NPC friction beat, FSRS-due words, uncovered B1 rules
   │
   ▼
3. [Hybrid RAG] rag.retrieve_context(query, mission_order < M.order, active_rules)
   • Episodic NPC memory (prior completed missions only — zero future spoilers)
   • Candidate grammar rules & native audio clips (logs full RetrievalTrace)
   │
   ▼
4. [Bounded Live LLM #1: Vertex AI google/gemini-4-hydrogen (high) -> DeepSeek API -> Local Ollama -> Explicit Offline Cache Only If All Down] agent.run_npc_turn(plan, memory, learner_msg)
   • Always hits live LLM (never static pre-fed scripts by default); stays 100% in character under hooks & guardrails
   • Returns natural German reply + smaller-font beginner English subtitle + hidden Dynamic NPC Tone (`strict_sie` vs. `sweet_du`)
   • Tone-matching check awards congratulatory pop-up + `+10 ⚡ Tips` when player matches register (`Sie` on strict, `du` on sweet invite); NPC Intel reveals hidden tone on demand
   • Drives Branching Narrative Consequences (politeness/register or recurring slips open alternate paths/side objectives)
   • Validated by Pydantic + lexicon.validate_b1_surface(); retry-with-feedback (MAX_RETRIES=3)
   • Local Piper TTS voices BOTH NPC lines (tone-inflected) AND the player's own German sentences on click
   │
   ▼
5. [Bounded LLM #2 — Fresh Isolated Context] agent.run_streamer_coach(learner_msg, npc_reply, rules)
   • Receives concrete turn artifacts ONLY (zero NPC reasoning trace)
   • Emits strict CorrectionResult (green/amber, span, correction, rule_id, explanation_en)
   • Emits 2–3 B1-validated Live Streamer Chat viewer reactions + functional hype/tip rewards on clean German
   • Exposes Interactive Cultural Codex tags (e.g., Ruhezeit, Kaution, du/Sie etiquette) for tap-to-inspect
   • On Amber error: rag.retrieve_clip_for_rule(rule_id, phrase) attaches clickable native .mp3 clip
   │
   ▼
6. [Stage C — Multi-Modal Goethe "Seal-the-Deal" Finale (Hören + Lesen + Schreiben + FSRS-5 Lock-in)]
   • Hören: NPC final German voice note (normal/slow Piper/clip playback) + comprehension check
   • Lesen: In-world written document summary with 1 deliberate real-world discrepancy ("Spot the Trap")
   • Schreiben: 2–3 sentence German confirmation paragraph validated by Streamer Chat Coach
   • FSRS-5 Lock-in: Every target word & grammar pattern produced across Stages A–C is cross-referenced deterministically into FSRS-5 spaced scheduling
   │
   ▼
7. [Deterministic] service.evaluate_mission_gates(mission_state, correction, npc_verdict, seal_result)
   • Gate 1: German-Only Gate (all progress beats resolved in German)
   • Gate 2: Narrative Goal & Multi-Modal Seal Gate (NPC obstacle resolved + Hören/Lesen/Schreiben finale cleared)
   • Gate 3: Concept Mastery Gate (target B1 rules/words produced cleanly; if missed, trigger 1-turn follow-up)
   │
   ▼
8. [Append-Only Persistence] store.append("events", ...) & store.append("model_calls", ...)
   • When all 3 gates pass ──▶ emit MissionCompleted event
   • events.replay() deterministically updates all 6 Skill Ledger sections:
     [Vocabulary] [Grammar] [Listening] [Reading] [Writing] [Paragraphs]
   • Every 5th completed mission ──▶ unlocks mandatory Goethe-Format Boss Exam Gate!
```

---

## 4. Universal ChromaDB Data Model (`data/chroma/`, 768-d)

All 10 existing collections are preserved and accessed **exclusively** through `backend/store.py`:

| Class | Collection | Write Policy | Schema & Role in GTA Mission Game |
|---|---|---|---|
| **Content** | `words` (3,000–10,000+) | Mutable `put` | Core 2,988 Goethe A1–B1 lemmas expanded to **10,000+ full CEFR A1–C2 vocabulary entries** (`gender`, `gloss_en`, `pos`, `cefr`, `freq_rank`, `mission_id`) sourced from Goethe PDFs + `VocabForge` A1–C2 + `Kaikki`. |
| **Content** | `lexicon` (7,765–371K) | Mutable `put` | Inflected surface forms → lemmas enriched cleanly from `Kaikki` 371K JSONL for full A1–C2 conjugations, plurals, compounds & separable verbs. |
| **Content** | `clips` (4,938) | Mutable `put` | Native German `.mp3` transcripts + `path`, `seconds`, `exam`, `source` → powers clickable Streamer Chat clips & in-world Listening voicemails. |
| **Content** | `grammar` (34 + 2,000+ tricks) | Mutable `put` | Structured A1–C2 grammar lessons + **2,000+ validated zero-jargon "Puzzle-Piece" & per-word real-world tricks** linked to `context/grammar_rules.toml` rule IDs and CEFR band. |
| **Content** | `exercises` (71+ / 120 Boss Exams) | Mutable `put` | Official Goethe exam tasks + `UniversalCEFR` Reading/Writing/Paragraph benchmarks powering **120 Mandatory Goethe-Format Boss Exams** (every 5 missions across A1–C2; reference answers strictly server-side!). |
| **Content** | `story` (600 missions) | Mutable `put` | **600 pre-seeded progressive Character-Arc Missions** (**100 each for A1, A2, B1, B2, C1, C2**), each storing NPC persona/hidden friction, Stage A Training Playground packet, Stage B objectives, Stage C multi-modal `Hören`/`Lesen`/`Schreiben` prompts, `target_rules`, `target_words`, and `is_boss_exam` — plus optional offline emergency fallback dialogue cache. |
| **History** | `events` | **Append-Only** | Monotonic `seq`, SHA-256 `prev_hash`/`record_hash`, typed events (`TurnLogged`, `CorrectionLogged`, `WordPracticed`, `SkillArtifactCompleted`, `MissionPassed`, `BossExamPassed`). Single source of truth for FSRS-5 & 6-section Skill Ledger replay. |
| **History** | `memory` | **Append-Only** | Embedded episodic facts & player promises tagged with `mission_order`, `npc_id`, `verified` (`MemoryGraft` provenance protection). |
| **History** | `story_runs` | **Append-Only** | Immutable completed mission transcripts & debrief snapshots. |
| **History** | `model_calls` | **Append-Only** | Full telemetry spans: `model`, `provider`, `prompt_hash`, `attempts`, `passed`, `latency_ms`, `input_tokens`, `output_tokens`, `error` (never written by test stubs). |

---

## 5. Security, Observability & Latency Budgets

### 5.1 Breaking the Lethal Trifecta (`ai-security-guardrails`)
- **Untrusted Data Isolation:** Learner utterances, retrieved clips, and episodic memories are wrapped in explicit XML delimiters (`<learner_input>`, `<retrieved_context>`) strictly separate from `system` instructions.
- **Deterministic Enforcement First:** Append-only guards (`store.py`), German-only gate & B1 lexicon check (`lexicon.py`), 3-gate mission pass (`service.py`), and `.agents/hooks/safety_guard.py` execute in Python independent of LLM compliance.
- **Least-Privilege Boundaries:** `web.py` binds strictly to `127.0.0.1`, keeps Boss Exam answer keys & NPC hidden obstacles server-side, and `mcp_server.py` exposes typed read-only-by-default tools with application-owned `Store` binding (never accepting raw paths/roles from the model).

### 5.2 Per-Stage Latency & Cost Budget (Interactive Turn)
| Stage | Target Budget (p95) | Optimization Lever (Layer 5) |
|---|---:|---|
| Deterministic Planner + German Gate | < 20 ms | Pure Python + in-memory `lexicon` index |
| Hybrid RAG (`nomic-embed-text` + RRF) | < 150 ms | Pre-filter metadata first; single local Ollama embed |
| NPC Character LLM + B1 Validation | < 1,200 ms | Prefix-cached stable prompt first (~90% cached input discount) |
| Streamer Chat Coach LLM | < 1,000 ms | Compact JSON schema; runs concurrently or immediately after NPC line |
| Optional Piper NPC Voice Synthesis | < 200 ms | Fast local CPU ONNX synthesis (`de_DE-thorsten-medium` / `eva_k`) |

---

## 6. Whiteboard Defense Across All 7 Staff Axes

1. **10x Scale — What breaks first?** Not the LLM: local single-process `ChromaDB` write contention (`next_seq`) and synchronous local `nomic-embed-text`/Piper CPU queues break first. *Upgrade path:* swap `Store` behind its single gateway interface to Qdrant/pgvector + Postgres event store + async TTS worker queue with zero changes to `agent/` or `web/`.
2. **Security / Lethal Trifecta:** Untrusted learner text + private history + write actions are separated structurally: deterministic Python owns all writes (`events` append-only), untrusted data is delimited, episodic memory carries provenance metadata against `MemoryGraft`, and `.agents/hooks.json` blocks secrets/destructive commands at tool time.
3. **Latency & Cost Optimization Without Regression:** Per-stage span telemetry (`model_calls`) isolates exact bottlenecks; prefix-cache prompt ordering cuts input cost ~90%; every prompt/routing optimization is blocked by `evals/gate.py` if verified `pass^5`, false-alarm rate, or RAG `Recall@5` drops.
4. **Audit & Reproducibility:** Every `events` record is append-only with SHA-256 hash chaining (`prev_hash + canonical_json`), and every `model_calls` row pins `model_id`, `prompt_hash`, and `rule_id` taxonomy version — enabling deterministic drop-and-rebuild replay.
5. **Earned Multi-Agent:** We deliberately use **only 2 isolated LLM calls** (NPC Actor + Independent Streamer Coach) rather than a 5-agent swarm (avoiding Anthropic's ~15x token blowup) — justified strictly because self-grading creates collusion/bias and mixing character roleplay with structured grammar correction degrades both.
6. **Horizontal Scope Expansion (e.g., B2 Level or French):** The 4-box diagram and `store.py`/`harness.py`/`rag.py`/`evals/` engines stay **100% unchanged** — only the syllabus data (`data/`), grammar taxonomy (`context/`), mission JSON definitions, and per-slice eval cases expand.
7. **Model Churn (New Model Next Quarter):** `agent/models.py` abstracts providers behind a strict `ModelClient` protocol; every prompt workaround is paired with an eval case in `evals/cases/`, so upgrading models is a config swap + `k=5` eval run + deleting obsolete prompt debt.
