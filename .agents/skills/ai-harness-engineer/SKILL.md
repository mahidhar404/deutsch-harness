---
name: ai-harness-engineer
description: >-
  Agentic AI, Harness Engineering, Tool Design, Memory, Multi-Agent, and MCP
  specialist for DeutschHarness, grounded in awesome-generative-ai-guide. Use
  when designing or building the Planner/Character/Coach conversation loop,
  structured output validation and retry-with-feedback, agent memory and context
  compaction, multi-agent isolation, telemetry logging, or Jana's MCP server.
---

# AI Harness Engineer (Agent = Model + Harness)

Design reliable, inspectable AI workflows where deterministic code constrains
stochastic language models. *"If you are not the model, you are the harness —
the model is a commodity, the harness is the moat."*

**Source of Truth (`awesome-generative-ai-guide/`):**
`resources/harness_engineering.md`, `paths/harness-engineering.md`,
`youtube/build-your-own-harness.md`, `youtube/code/ns-work-harness/`,
`free_courses/agentic_ai_crash_course/` (parts 1–10), `youtube/mcp-in-2026.md`,
`youtube/mcp-cheatsheet.md`, `youtube/claude-code-5-levels.md`, and
[harness-code-patterns.md](./references/harness-code-patterns.md).

## 1. Harness Engineering Principles & The 8 Domain Harness Components

1. **The Output Equation (Be a Shaper, Not a Taker)**:
   `Output = (Model + Prompt) × (Base Harness + Domain Harness)`.
   Never reinvent the base harness; shape DeutschHarness around its 8 domain components:
   **Rules** (`AGENTS.md`), **Skills** (`.agents/skills/`), **Hooks** (`.agents/hooks.json`), **Context** (`docs/`, `context/`, `data/chroma/`), **MCP** (`.agents/plugins/jana-mcp/`), **Subagents** (fresh-context reviewers), **Interface** (local Web UI + CLI), and **Feedback Mechanism** (learner friction -> `evals/cases/`).
2. **The 5-Layer Harness Stack**: `THE LOOP -> CONTEXT+MEMORY -> TOOLS -> GATES -> OBSERVABILITY`.
3. **Reversibility Test -> Hooks Over Shouting**:
   Ask *"If the agent gets this wrong once, can I take it back?"*
   - Irreversible mistakes (`.env` leaks, `git reset --hard`, wiping `data/`, unapproved `git push`, silently altering Mahi-owned eval truth) live in deterministic **`.agents/hooks.json` `PreToolUse` deny/`force_ask` hooks** — never prompt-only shouting.
   - Judgment calls stay plain-language guidance + rationale.
4. **Feed-Forward vs. Feedback Controls & Hard Caps in Code**:
   - *Feed-forward*: lean goal-oriented `agent/instructions/*.md`, strict Pydantic schemas, Planner constraints, agile specs.
   - *Feedback*: `.agents/hooks.json` `Stop` verification gate, deterministic B1 lexicon checks, retry-with-feedback listing rejected tokens, eval gates.
   - *"A rule that lives only in the prompt is one the model can talk itself out of."* Enforce `MAX_RETRIES`, `MAX_STEPS`, tool permissions, and budgets in code.
5. **Fix the Harness, Not the Diff**: When an agent fails, inspect traces for the missing spec, hook, tool error, or context noise — and pair every workaround with an eval so obsolete scaffolding can be deleted as models improve.
6. **5 Strategic System Questions**: (1) What must it know? -> Context/Specs; (2) What must it never do? -> Deny Hooks; (3) What runs without asking? -> Safe allow boundaries; (4) How do we prove it's good? -> 3-Layer Verification Funnel; (5) How does it get a clean start? -> `phase-loop-orchestrator` + persistent memory.

## 2. DeutschHarness Mission & Streamer Chat Loop (Planner -> NPC Actor -> Streamer Coach)

Never overload one prompt with competing jobs; separate roles cleanly:
1. **Deterministic Mission & Thermostat Planner (`backend/planner.py` — Code, zero LLM)**:
   - Selects the active mission beat, Easy→Hard difficulty tier, target B1 syllabus items, FSRS-due words, and retrieves spoiler-free episodic memory (`mission_order < current_mission`) + relevant course clips before the turn.
   - Runs deterministic **German-only turn detection** (`backend/lexicon.py`) so English turns never advance mission progress.
2. **NPC Character Agent (`agent/harness.py` — LLM + Deterministic Guardrails)**:
   - Stays **100% in character** with its hidden friction/obstacle, counters naturally in German, and resolves the mission organically (no forced 20-turn quota; never lectures on grammar).
   - Output passes strict Pydantic validation + deterministic B1 lexicon check; on violation, retry-with-feedback lists exact rejected tokens (capped by `MAX_RETRIES`).
3. **Inline Coach / Live Streamer Chat Agent (`agent/harness.py` — Independent Context + Schema)**:
   - Evaluates learner German into strict `CorrectionResult` (`status: green|amber|rose`, `has_error`, `errors[]` with `span`, `correction`, `rule_id` from `context/grammar_rules.toml`, English `explanation`) AND generates **2–3 validated Live Streamer Chat viewer reactions** (hype on Green, backseat grammar fix on Amber, German-only callout on Rose, directional nudges when stuck) + checks the 3-gate Mission Passed criteria.
   - **Generator-Evaluator Isolation Rule**: Never feed the NPC Agent's raw reasoning traces into the Coach/Evaluator — pass only the concrete turn artifacts so critique stays independent and unbiased.
4. **Telemetry & Provenance**:
   - Every LLM call returns `Answer(output | error, attempts, latency_ms, input_tokens, output_tokens)` with prompt content hash + pinned model ID.
   - Record live calls to append-only telemetry (`backend/service.py`); test stubs (`agent/stub.py`) NEVER write telemetry.

## 3. Agent Memory & Context Hygiene

- **4 Memory Types**: Working (current turn state), Semantic (learned vocab/grammar facts), Episodic (past story days & prior learner mistakes — prevents repeating solved errors), Procedural (`AGENTS.md`, `agent/instructions/*.md`, skills).
- **3 Context-Shrinking Operations** (combat **context rot** and **context anxiety**):
  1. **Clear**: Drop finished tool results (lossless, always safe).
  2. **Compact**: Summarize older turns at a token trigger while keeping recent turns verbatim (lossy — reload core rules from disk so constraints survive compaction).
  3. **Offload**: Persist structured JSON/Chroma state outside the window and retrieve slices on demand.
- **Isolation & Forgetting**: Strictly filter episodic memory to `day < current_day` (zero future spoilers). Design curation/forgetting rules so stale noise does not accumulate.

## 4. Tool Design & MCP Server (`backend/mcp_server.py`)

- **Tool Design = Token Design**: Keep connected tools lean (< ~20; accuracy degrades sharply past 46–50 tools). Use domain prefixes, search-first interfaces, concise default outputs, explicit "when NOT to call" notes, and read-only default scopes.
- **Error Messages as Durable Agent Feedback**: Return actionable deterministic errors (e.g., `"Invalid rule_id 'X'; allowed IDs: ..."`) so the loop self-corrects cleanly instead of crashing.
- **Application-Owned AuthZ & Idempotency**: Bind user/role/workspace state in application code (`contextvars` / service closure), never as a model-supplied argument; make write tools idempotent via content hashes.
- **4-Layer Stack & 2026 MCP Discipline**: `API -> MCP (connectivity/discovery) -> Skill (workflow playbook) -> Plugin (bundle)`. Expose clean, typed stdio tools (`get_today_context`, `check_sentence`, `send_story_turn`, `retrieve_clips`, `get_progress`) via `.agents/plugins/jana-mcp/`. Prefer stateless tool handlers, validate inputs strictly, and remember auth never substitutes for prompt-injection defense.

## 5. Multi-Agent Discipline & Verification

- **Single Agent First**: Add a second agent only with empirical eval evidence (parallelism, context isolation, distinct least-privilege tools, or cost routing). Never enable unbounded general-purpose delegates.
- **Offline Deterministic Harness Verification**: Follow the `ns-work-harness/verify.py` pattern — test the full compiled harness offline using a `Scripted`/`Stub` model and `tmp_path` to verify retries, RBAC/bounds, persistence, and failure paths at zero API cost.
