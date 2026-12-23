# Architectural Decision Records (DECISIONS.md)

Every non-obvious design choice and every new dependency is recorded here so Mahi can defend it at interview depth.

---

## ADR-001: Clean greenfield codebase reusing only verified Chroma data
- **Date:** 2026-12-05
- **Decision:** Build `antigravity-instructor` from scratch on Desktop instead of cloning the full `germaninstructor` codebase. Copy only `data/chroma/` (80 MB), `data/clips/` (188 MB), `data/raw/` (77 MB), `context/grammar_rules.toml`, and `evals/cases/`. Leave `germaninstructor` untouched as backup.
- **Reason:** Avoids inheriting legacy SQLite/Chroma glue, 8 shallow/broken screens, garbled word-by-word glosses, 7.5 GB duplicate local model weights, and 4 reference course repos. Every file in the new repo exists for a clear reason Mahi can explain on a whiteboard.
- **Alternatives rejected:** (1) Full directory copy (too much cleanup & legacy baggage); (2) In-place branch refactor inside `germaninstructor` (Mahi preferred a clean standalone portfolio repository).
- **Revisit trigger:** If a verified deterministic module from `germaninstructor` (such as FSRS-5 or lexicon morphology) is needed, port it cleanly with full invariant tests rather than bulk-copying.

## ADR-002: Focus v1 on the 20-minute Story Conversation core (defer Exam & Codex)
- **Date:** 2026-12-05
- **Decision:** Center v1 strictly on Journey + 20-minute Agentic Story Conversation + Inline Coach + Mistake-Triggered Micro-Drills + Honest Progress (`Me`). Defer all 15 Exam Teile and Codex exploration until the core loop and evals are rock-solid.
- **Reason:** Live A-to-Z testing showed shallow breadth caused garbled translations, loose Writing scoring, and Codex spoilers. One deeply engineered, eval-backed daily loop teaches more German and impresses interviewers far more than eight half-working tabs.
- **Alternatives rejected:** Fixing all 8 screens in parallel (dilutes focus and delays eval depth).
- **Revisit trigger:** Re-introduce Exam modules once Phase 5 is live and verified evals pass on the conversation core.

## ADR-003: Split conversation into Deterministic Planner + Character Agent + Inline Coach
- **Date:** 2026-12-05
- **Decision:** Never ask one prompt to stay in character, schedule vocabulary, enforce B1 syllabus, grade errors, and generate reply options simultaneously. Separate into deterministic Planner (code), Character Agent (reactive dialogue), and Inline Coach (structured `CorrectionResult` + contextual reply scaffolds).
- **Reason:** Eliminates robotic dialogue and disconnected reply suggestions observed on Day 1, and lets each component be evaluated independently.
- **Alternatives rejected:** Single monolithic chat prompt (impossible to isolate failure modes or prevent conflicting incentives).
- **Revisit trigger:** If latency budgets require merging Character + Scaffold generation, only merge if `conversation` evals show zero quality drop.

## ADR-004: Zero local bulk video transcription or local LoRA training
- **Date:** 2026-12-05
- **Decision:** Do not ingest the 110 GB video folder or run local LoRA fine-tuning on Mahi's Mac. Build Hybrid RAG over the 4,938 whisper-aligned clips and 34 grammar lessons already indexed in Chroma; use DeepSeek API for generation and keep local Gemma strictly optional.
- **Reason:** Protects Mac thermals and keeps daily usage completely light (millisecond local vector lookups + remote LLM calls).
- **Alternatives rejected:** Local Whisper over 110 GB video (hours of maxed GPU/CPU); local LoRA (pegged GPU at 99%).
- **Revisit trigger:** Only expand media ingestion lazily (single lesson on demand) or via an external cloud Whisper API if RAG evals show concrete coverage gaps.

## ADR-005: Org-style progressive-disclosure Skills + Daily Learning Gate
- **Date:** 2026-12-05
- **Decision:** Model the AI workflow as role-based Antigravity `SKILL.md` files (`.agents/skills/`) rather than spawning subagents for everything, and require a daily explain-back in `docs/LEARNING.md` before pushing to GitHub.
- **Reason:** Keeps context lean via progressive disclosure and ensures every commit represents real understanding Mahi can defend in German AI engineering interviews.
- **Alternatives rejected:** Unstructured prompting or automated code dumps without explain-backs.
- **Revisit trigger:** Adjust or split skills only when a clear new specialization emerges from Mahi's courses.

## ADR-006: Visually striking, zero-3D lightweight UI
- **Date:** 2026-12-05
- **Decision:** Drop `three.js` / `react-three-fiber` / WebGL completely. Build a visually high-craft, dark-ground editorial UI using pure CSS tokens and lightweight SVG/CSS micro-motion (such as a feather-light CSS/SVG revolving Earth motif while speaking to the instructor).
- **Reason:** Keeps Mac GPU/CPU usage near zero and concentrates engineering time on AI accuracy, RAG precision, and evals while still looking polished and recruiter-ready.
- **Alternatives rejected:** Keeping WebGL 3D scenes (unnecessary GPU load, visual contrast overlap bugs, and maintenance drag).
- **Revisit trigger:** Never add WebGL unless a core learning metric requires 3D spatial interaction.

## ADR-007: Distill `awesome-generative-ai-guide/` into 14 progressive-disclosure `.agents/skills/` (gitignoring the source library)
- **Date:** 2026-12-09
- **Decision:** Extract every core engineering, FDE, product, architecture, harness, RAG, prompting, eval, security, and LLMOps principle from `awesome-generative-ai-guide/` (~390 files) into 14 non-overlapping role skills under `.agents/skills/` (upgrading our 8 original skills + adding 6 new specialist skills + 4 deep `references/` playbooks), and add `awesome-generative-ai-guide/` to `.gitignore`.
- **Reason:** Gives DeutschHarness an authoritative, production-bar operating system grounded in real FDE/AI System Design/Evals/Security frameworks without bloating context windows (progressive disclosure loads only the active role's `SKILL.md` on demand) and without pushing a huge external reference repo to GitHub. Lets Mahi master the guide by building practically rather than passively reading 390 files.
- **Alternatives rejected:** (1) Dumping all frameworks into `AGENTS.md` (violates context-rot/ETH Zurich concise-bootstrap findings and bloats every turn); (2) Creating 35+ micro-skills (triggers Anthropic's tool/skill-overload accuracy drop); (3) Committing `awesome-generative-ai-guide/` to git (bloats repo and mixes third-party reference material with portfolio code).
- **Revisit trigger:** Update individual skills or `references/` files whenever a new course module or empirical failure in DeutschHarness reveals a missing engineering checklist.

## ADR-008: Adopt the 5-Framework Operating Base with Antigravity Lifecycle Hooks & Loop Training Mode
- **Date:** 2026-12-17
- **Decision:** Wire all five modern AI operator frameworks directly into DeutschHarness: (1) Karpathy agile specs in `docs/specs/` with explicit human decision sign-off before coding; (2) Domain Harness 8 components; (3) Loop Engineering via `.agents/skills/phase-loop-orchestrator/SKILL.md` with `LOOP_TRAINING_MODE: ON` and persistent `docs/loop_memory/`; (4) Reversibility Test moving irreversible bans from prompt text into `.agents/hooks.json` (`safety_guard.py` `PreToolUse` deny/`force_ask` + `verification_gate.py` `Stop` Layer 1 check) while trimming `AGENTS.md` to invisible truths + rationale; and (5) a formal 3-Layer Verification Funnel (Deterministic Pass/Fail -> Fresh-Context Subagent Critic -> Mahi Taste/Ownership).
- **Reason:** Prompt-only "NEVER" rules are suggestions that models can violate under long context, whereas deterministic hooks execute before tool calls ever run. Pairing agile specs, fresh-context critics, and persistent loop memory turns every build phase into a repeatable, self-correcting engineering system while keeping Mahi in firm command of understanding and judgment.
- **Alternatives rejected:** (1) Keeping irreversible rules only in `AGENTS.md` markdown (fails the Reversibility Test); (2) Copying Claude Code `.claude/settings.json` / exit-code-2 syntax verbatim (incompatible with Antigravity's `hooks.json` exit-0 protojson contract); (3) Starting loops in autonomous mode immediately (risks uncalibrated drift before 3 clean supervised runs).
- **Revisit trigger:** Revisit `LOOP_TRAINING_MODE` after 3 consecutive clean phase runs, and tighten `.agents/hooks/verification_gate.py` if Phase 2+ introduces fast invariant checks worth running on every stop.

## ADR-009: Pivot from 60-Day / 20-Turn Calendar to GTA-Style Character-Arc Mission Game + Live Streamer Chat Coach (Supersedes ADR-002's Story/Turn Framing)
- **Date:** 2026-12-17
- **Decision:** Replace the rigid 60-day calendar and fixed 20-turn scene quota with a **GTA-style Character-Arc & Mission Game** combining (1) goal-driven Main Story & Side Missions that end naturally when resolved, (2) an **Invisible Difficulty Thermostat** (Easy → Hard) with Listening, Reading, and Writing woven organically inside missions to cover 100% of Goethe B1 by campaign end, (3) **German-Only Immersion** enforced via deterministic gating + a **Green / Amber / Rose** live turn indicator + **3-Gate Mission Pass** criteria, (4) a **Live Streamer Chat** side-feed (2–3 validated German viewers powered by the Inline Coach) for real-time corrections and directional nudges, and (5) **ChromaDB** as the single AI-native database for everything.
- **Reason:** Mahi identified two critical UX failures in a rigid 20-turn calendar format: blank-page fatigue (learners don't know what to talk about for 20 arbitrary turns) and immersion breaks from red-pen grammar lectures. Mission goals + NPC friction solve blank-page fatigue; Live Streamer Chat turns strict Pydantic `CorrectionResult` coaching into an engaging, non-immersion-breaking feedback loop; and weaving 4 skills inside missions achieves full B1 coverage without returning to 8 disconnected screens.
- **Alternatives rejected:** (1) Rigid 60-day / 20-turn daily episodes (artificial pacing, blank-page fatigue); (2) Separate textbook Exam/Codex tabs (shallow breadth, breaks narrative cohesion); (3) Unconstrained free-form English-tolerant chat (lets learners avoid real German production).
- **Revisit trigger:** Revisit Streamer Chat density or mission-gate strictness after Mahi completes his first 5 live missions and reviews real failure traces in `evals/`.

## ADR-010: Parallel Branch Strategy (`main` for Gradual Learning vs. `experiment` for Full 6-Phase End-to-End Architecture)
- **Date:** 2026-12-17
- **Decision:** Keep `main` cleanly anchored at Phase 0 (`5cbcf6b`) so Mahi can learn and build piece-by-piece at his own pace, while executing the full **6-Phase Staff-Architect System Design** (`docs/ARCHITECTURE.md` + `docs/PLAN.md`) on the dedicated `experiment` branch with zero code written until explicit Karpathy Layer 1 bucket sign-off.
- **Reason:** Resolves the tension between wanting a complete working end-to-end GTA German Mission Game quickly vs. taking the time to truly understand and own every single line of code on `main`.
- **Alternatives rejected:** Building everything directly on `main` (overwhelms learning cadence and muddies daily explain-back gates).
- **Revisit trigger:** Cherry-pick or rebuild verified slices onto `main` only after Mahi completes each ownership bite and Daily Learning Gate.

## ADR-011: Decouple Foundation Acquisition (Pre-Mission Training Playground) from Active Production (German-Only Live Mission)
- **Date:** 2026-12-17
- **Decision:** Give every mission a mandatory **Stage A: Training Playground** (English-guided teaching of that mission's exact vocabulary, expected grammar rules, and native/Piper audio pronunciation) immediately before **Stage B: German-Only Live Mission** (where the player actively forms German sentences under NPC pushback and Live Streamer Chat coaching).
- **Reason:** Mahi identified that a pure German-only live mission is impossible for an absolute beginner who has not yet learned the required words, grammar rules, or pronunciations. Splitting prep (English-guided Playground) from performance (German-only Live Mission) preserves 100% immersion during gameplay while making Mission #1 genuinely playable from zero German.
- **Alternatives rejected:** (1) Dropping beginners cold into German-only chat (causes immediate frustration/blank-page stall); (2) Allowing English inside the live NPC negotiation (breaks immersion and lets learners avoid active German sentence formation).
- **Revisit trigger:** Allow returning/advanced players to toggle "Fast-Track Playground" once they score >= 90% on a chapter's pre-check.


## ADR-012: Written Stories, Evidence-Based Goals, and Local AI First
- **Date:** 2026-12-23
- **Context:** Template missions repeated the same ten situations, and progress in a conversation rose with any German sentence.
- **Decision:** Missions come from written stories in `context/stories/`. When a story replaces a template mission the learner already opened, the opened version is kept in the append-only `story_runs` collection. Goals pass only on evidence from the learner's own words in the right tone, and the finish stays shut until all are met. A running local Ollama is used automatically. No paid API is needed.
- **Consequences:** Every German line needs an English one, enforced on import. Without an AI the conversation follows the story's script and grammar is not checked, which the screen states.
