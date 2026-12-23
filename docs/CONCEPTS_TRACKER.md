# Technical Concepts Mastery Tracker

> **How this works:** Every time a technical concept appears in **DeutschHarness**, it is
> appended here with a plain-English meaning and exact file reference.
> Mark `[x]` once you feel genuinely confident explaining it out loud in an interview — or
> leave it `[ ]` and ask me to break it down deeper anytime!

---

## Phase 0 — Tooling, Packaging & Safety Rails

| Status | Concept | Plain-English Meaning | Where Used |
|---|---|---|---|
| [ ] | **`uv` & `uv.lock`** | Ultra-fast Python package manager (`uv`) + lockfile (`uv.lock`) guaranteeing everyone installs the exact same dependency versions | `pyproject.toml`, `uv.lock` |
| [ ] | **`pyproject.toml`** | Single standard config file defining Python version, dependencies, linter, typechecker, and test/coverage rules | `pyproject.toml` |
| [ ] | **`Makefile`** | Short command shortcuts (`make check`, `make smoke`) wrapping multi-step developer workflows | `Makefile` |
| [ ] | **`.gitignore` & `.env.example`** | Keeps secrets (`.env`) and large local data (`data/chroma/`, `data/clips/`) out of Git while documenting required env vars | `.gitignore`, `.env.example` |
| [ ] | **`from __future__ import annotations`** | Evaluates Python type hints lazily so annotations stay clean and fast | All `.py` files |
| [ ] | **`@dataclass(frozen=True)`** | Compact Python data container whose fields cannot be mutated after creation (prevents accidental state corruption) | `backend/config.py` |
| [ ] | **`Path(__file__).resolve()`** | Computes absolute paths relative to the file itself so code works from any working directory | `backend/config.py` |
| [ ] | **Environment Variables (`os.environ.get`)** | Runtime config passed outside code so tests or deployments can swap paths/endpoints cleanly | `backend/config.py`, `conftest.py` |
| [ ] | **Unicode NFC vs. NFD & `casefold()`** | Fixes invisible macOS accent differences (`ü` vs `u`+`¨`) and German `ß`/`ss` casing when comparing strings | `backend/config.py` |
| [ ] | **Smoke Test** | Fast, read-only sanity check verifying critical data/services exist and work without mutating anything | `backend/smoke.py` |
| [ ] | **Exit Codes (`0` vs `1`) & `stderr`** | Standard CLI contract: `0` means success, non-zero means failure so scripts/CI catch errors automatically | `backend/smoke.py` |
| [ ] | **`pytest` & `conftest.py`** | Python's testing framework; `conftest.py` holds shared test setup helpers automatically discovered by pytest | `conftest.py`, `*/tests/*` |
| [ ] | **Fixture (`@pytest.fixture(autouse=True)`)** | Reusable test setup; `autouse=True` runs automatically before every test so nobody can forget isolation | `conftest.py` |
| [ ] | **`tmp_path` & `monkeypatch`** | Built-in pytest helpers: disposable temp folder (`tmp_path`) + temporary env-var override (`monkeypatch`) that resets after each test | `conftest.py`, `test_smoke.py` |
| [ ] | **AST (`ast.parse` / `ast.walk`)** | Abstract Syntax Tree — Python's tree representation of source code, letting us inspect imports without running code | `agent/tests/test_boundaries.py` |
| [ ] | **Architectural Boundary Test** | Automated test enforcing module rules (e.g., `agent/` never imports `backend/`) so clean architecture cannot silently rot | `agent/tests/test_boundaries.py` |
| [ ] | **`ruff` & McCabe Complexity (`max-complexity = 10`)** | Fast Python linter/formatter; McCabe caps branching complexity per function to prevent spaghetti code | `pyproject.toml` |
| [ ] | **`pyright` (Static Type Checking)** | Checks type annotations before code runs to catch wrong types or unhandled `None` early | `pyproject.toml` |
| [ ] | **Test Coverage (`pytest-cov`, `fail_under = 80`)** | Measures what % of code lines are executed by tests and fails the build if coverage drops below 80% | `pyproject.toml` |

---

## Architecture, Agentic AI & Customization Concepts

| Status | Concept | Plain-English Meaning | Where Used |
|---|---|---|---|
| [ ] | **Progressive Disclosure (`SKILL.md`)** | Only loading short skill names/descriptions upfront and reading the full playbook on demand to save context and keep focus sharp | `.agents/skills/*/SKILL.md` |
| [ ] | **MCP (Model Context Protocol) & Stdio Transport** | Open standard letting AI agents call tools in your local app over standard input/output (`stdin`/`stdout`) | `.agents/plugins/jana-mcp/` |
| [ ] | **ADR (Architectural Decision Record)** | Short log capturing a decision, why we chose it, alternatives rejected, and when to revisit it | `docs/DECISIONS.md` |
| [ ] | **ChromaDB `PersistentClient`** | Local embedded vector database saved on disk (`data/chroma/`) supporting both metadata filtering and semantic search | `backend/smoke.py` |
| [ ] | **Append-Only Event Log & Projection Replay** | Never editing or deleting past history; computing current state (like FSRS memory) by replaying events from start to finish | `docs/PLAN.md` (Phase 1) |
| [ ] | **FSRS-5 (Spaced Repetition)** | Mathematical memory model estimating when you're about to forget a word/rule and scheduling review right before forgetting | `docs/PLAN.md` (Phase 1) |
| [ ] | **Deterministic Planner / Actor / Coach Split** | Separating scheduling (code), in-character German dialogue (Character LLM), and error correction + contextual hints (Coach LLM) | `docs/PLAN.md` (Phase 2) |
| [ ] | **Hybrid RAG (Metadata Filter + Semantic Search)** | Combining exact rule/day filtering with embedding similarity so retrieval is accurate and spoiler-free | `docs/PLAN.md` (Phase 3) |
| [ ] | **Retrieval Metrics (`Recall@k`, `MRR`)** | Measuring whether the right clip/memory appeared in the top `k` results (`Recall@k`) and how high it ranked (`MRR`) | `docs/PLAN.md` (Phase 4) |
| [ ] | **Reliability (`k=5`, `pass^k`) & Regression Gate** | Running each eval case 5 times to measure variance (`pass^k` = all 5 passed) and blocking changes that drop verified scores | `docs/PLAN.md` (Phase 4) |

---

## Source-of-Truth AI Engineering, FDE & System Design Concepts (Extracted from `awesome-generative-ai-guide/`)

| Status | Concept | Plain-English Meaning | Where Used |
|---|---|---|---|
| [ ] | **5-Step Ambiguity Decomposition** | FDE scoping method: clarify metric -> stakeholders -> real data/unknowns -> value × risk sequence -> thin walking-skeleton MVP | `.agents/skills/forward-deployed-engineer/` |
| [ ] | **Walking-Skeleton MVP** | A thin end-to-end vertical slice touching real data/APIs early, exposing integration risks before polishing components | `.agents/skills/forward-deployed-engineer/` |
| [ ] | **5-Layer Engineering Spine & KARC** | AI system design structure: Model -> Wrapping (**K**now, **A**ct, **R**emember, **C**oordinate) -> Evals/Guardrails -> Production/Ops -> Optimization | `.agents/skills/staff-architect/` |
| [ ] | **Capability Escalation Ladder** | Exhaust simpler layers first: Deterministic code -> Prompting -> RAG -> Fine-Tuning -> Workflow -> Single Agent -> Multi-Agent | `.agents/skills/staff-architect/` |
| [ ] | **Deterministic Policy Engine vs. Bounded Judgment** | Hard business/syllabus rules run in deterministic Python first; LLM acts only inside a safe bounded envelope | `.agents/skills/staff-architect/` |
| [ ] | **7 Whiteboard Defense Axes** | Staff bar checklist: 10x scale, Lethal Trifecta, latency/cost, audit, earned multi-agent, scope expansion, model churn | `.agents/skills/staff-architect/` |
| [ ] | **`Agent = Model + Harness` & Feed-Forward/Feedback** | The model is a stateless commodity; the harness (loop, context, tools, code-enforced gates, observability) creates reliability | `.agents/skills/ai-harness-engineer/` |
| [ ] | **Context Rot & Lost-in-the-Middle** | Model accuracy degrades as long/noisy context grows, and attention drops in the middle of long prompts | `.agents/skills/rag-context-engineer/`, `ai-harness-engineer/` |
| [ ] | **Clear / Compact / Offload** | Three context-shrinking moves: drop finished tool outputs (lossless), summarize old turns (lossy), persist structured state outside the window | `.agents/skills/ai-harness-engineer/` |
| [ ] | **Generator–Evaluator Isolation** | Never give a critic/evaluator the generator's raw reasoning trace so it grades the concrete output independently | `.agents/skills/ai-harness-engineer/` |
| [ ] | **Tool Overload & 4-Layer Stack** | Exposing >45–50 tools crashes accuracy; organize cleanly as `API -> MCP -> Skill -> Plugin` with lean, search-first tools | `.agents/skills/ai-harness-engineer/` |
| [ ] | **Reciprocal Rank Fusion (RRF) & Relevance Floor** | Merging dense + sparse (BM25/exact) rankings via `1/(k+rank)` and abstaining below a calibrated score cutoff so noise never hurts generation | `.agents/skills/rag-context-engineer/` |
| [ ] | **Prefix / KV Cache Ordering** | Putting stable prompts/schemas first and variable per-turn data last to cut cached input cost (~90%) and TTFT (~85%) | `.agents/skills/prompt-model-engineer/` |
| [ ] | **LRM Overthinking / Inverse Scaling** | Reasoning models can lose accuracy and blow latency on simple tasks; route routine turns to fast standard models | `.agents/skills/prompt-model-engineer/` |
| [ ] | **Local AI 4-Bit Sizing (~0.5 GB / 1B params)** | Hardware rule of thumb for quantized model weights + KV cache overhead when deciding Cloud vs. Local Hybrid AI | `.agents/skills/prompt-model-engineer/` |
| [ ] | **Benchmark Illusion & SME Error Analysis** | Public leaderboards don't predict product fit; inspect real outputs with binary Yes/No + "Why?" and map 1 failure pattern = 1 eval | `.agents/skills/evals-engineer/` |
| [ ] | **LLM-as-Judge Calibration (Cohen's $\kappa$)** | Validating automated judges against human labels (~85–90% agreement) + canary fails, watching for position/verbosity/self-preference bias | `.agents/skills/evals-engineer/` |
| [ ] | **RAG Triad & Signal–Metric Divergence** | Localizing RAG bugs (Context Relevance vs. Faithfulness vs. Answer Relevance) and catching unknown failures when user signals clash with green metrics | `.agents/skills/evals-engineer/` |
| [ ] | **Asymmetric Error Costs & Anti-Metrics** | Tracking false alarms vs. missed errors separately and rejecting vanity traps (fake streaks, rubber-stamped review theater, raw deflection) | `.agents/skills/ai-product-manager/`, `german-pedagogy/` |
| [ ] | **The Lethal Trifecta** | Combining untrusted content + private data access + external/write action; break at least one leg structurally | `.agents/skills/ai-security-guardrails/` |
| [ ] | **Indirect Prompt Injection, MCP Tool Poisoning & `MemoryGraft`** | Attackers hiding instructions inside retrieved docs, MCP tool metadata, or vector memory to hijack future turns | `.agents/skills/ai-security-guardrails/` |
| [ ] | **Tamper-Evident Hash-Chained Audit Log** | Append-only log where each record hashes `prev_hash + canonical_json` (SHA-256) so silent history edits are detectable | `.agents/skills/ai-security-guardrails/` |
| [ ] | **Idempotency & Defensive Quarantine** | Using stable keys so retries never duplicate writes, and routing bad input rows to quarantine with reason/counts instead of crashing | `.agents/skills/senior-coder/` |
| [ ] | **Probabilistic AI UX (PAIR / HAX)** | Designing around wrongness: legible provenance/uncertainty, autonomy ladder (`Suggest -> Draft -> Act`), cheap recovery & draft preservation | `.agents/skills/ui-designer/` |
| [ ] | **Cascaded Voice Pipeline (`ASR -> LLM -> TTS`) & TTFA** | Keeping inspectable guardrail seams for language tutoring while targeting <1s time-to-first-audio, semantic turn detection, and barge-in | `.agents/skills/production-llmops-multimodal/` |

---

## 5-Framework Operating Base & Antigravity Harness Concepts (Chapter 0.6)

| Status | Concept | Plain-English Meaning | Where Used |
|---|---|---|---|
| [ ] | **Karpathy Method (Specs, Verifier, Environment)** | Replacing ad-hoc prompting with tight agile specs (explicit human decision sign-off), multi-layer verification, and a compounding workspace | `docs/specs/`, `staff-architect/` |
| [ ] | **Domain Harness Equation & Karpathy Curve** | `Output = (Model + Prompt) × (Base Harness + Domain Harness)` — as raw models commoditize, curated context, specs, hooks, and workflow shape are the moat | `AGENTS.md`, `ai-harness-engineer/` |
| [ ] | **Reversibility Test** | *"If the agent gets this wrong once, can I take it back?"* Irreversible actions go into deterministic deny hooks; judgment calls stay as guidance + rationale | `.agents/hooks/safety_guard.py` |
| [ ] | **Antigravity Lifecycle Hooks (`PreToolUse`, `Stop`)** | Shell scripts configured in `.agents/hooks.json` communicating via camelCase protojson on `stdin`/`stdout` (exit `0` + JSON to enforce `deny`/`force_ask`/`continue`) | `.agents/hooks.json`, `.agents/hooks/` |
| [ ] | **3-Layer Verification Funnel** | Layer 1 Deterministic Pass/Fail -> Layer 2 Fresh-Context AI Judge against references -> Layer 3 Human Taste & Ownership | `AGENTS.md`, `evals-engineer/`, `docs/specs/` |
| [ ] | **Loop Engineering & 4-Condition Loop Test** | Automating repeatable workflows only when: (1) repeats, (2) verifiable done-rule, (3) affordable retry budget, (4) all execution + verification tools present | `.agents/skills/phase-loop-orchestrator/` |
| [ ] | **Loop Training Mode (`ON` / `OFF`)** | Launching every new loop with step-by-step human pauses, skip-passing-steps, and retry caps — graduating to autonomous `OFF` only after 3+ clean runs | `.agents/skills/phase-loop-orchestrator/` |
| [ ] | **Persistent Loop Memory** | Writing a structured Markdown memory log per run (`what worked`, `what failed`, `next lessons`) because *"the agent forgets; the repo doesn't"* | `docs/loop_memory/` |


---

## Phases 2–6 Full-Stack Engineering Concepts

| Status | Concept | Plain-English Meaning | Where Used |
|---|---|---|---|
| [ ] | **Reasoning Token Starvation & Split Token Budgets** | High-thinking models spend `max_tokens` on internal `reasoning_tokens` first; split `2048` (turns) vs `8192` (full blueprint generation) so JSON never truncates | `agent/contracts.py`, `agent/models.py` |
| [ ] | **`contextvars.ContextVar` Per-Request Provenance** | Thread/async-safe per-call storage so a shared `FailoverModelRouter` never mixes telemetry across concurrent requests | `agent/models.py` |
| [ ] | **Publish-Once Immutability Freeze (`published_immutable`)** | Locking a generated mission's SHA-256 hash on `first_viewed_at` so historical transcripts and FSRS links never break | `backend/seed_campaign.py` |
| [ ] | **Public-Key Allowlist DTO vs. Denylist** | Returning only explicitly allowed public exam fields (`PUBLIC_EXAM_KEYS`) so newly added server-side secrets can never leak by omission | `backend/exams.py` |
| [ ] | **Okapi BM25 + Dense Cosine RRF (`k=60`)** | Combining exact German word/rule matching with 768-d semantic embeddings via Reciprocal Rank Fusion + calibrated abstention floor | `backend/rag.py` |
| [ ] | **Verified-Only Eval Regression Gate** | Reporting unverified draft cases separately while gating CI merges strictly on human-verified cases (`verified=True`) | `evals/metrics.py`, `evals/gate.py` |
| [ ] | **Single Service Gateway AST Boundary** | Enforcing via AST that ONLY `backend/service.py` imports `agent/` and ONLY `backend/store.py`/`smoke.py` import `chromadb` | `backend/tests/test_backend_boundaries.py` |
| [ ] | **Draft-Preservation UX Invariant** | Clearing the learner's typed German input ONLY after confirmed HTTP 200 so a transient network/LLM error never wipes their sentence | `web/src/screens/LiveScreen.tsx` |

---

## Missions You Have to Earn

| Status | Concept | Plain-English Meaning | Where Used |
|---|---|---|---|
| [ ] | **Event-Sourced Progress** | Working out the current state by replaying the log, instead of storing a score that could drift | `backend/goals.py` |
| [ ] | **Evidence-Grounded Judge** | An AI judge whose verdict only counts when its quote is really in the learner's text | `backend/goals.py`, `agent/instructions/streamer_coach.md` |
| [ ] | **Graceful Degradation** | Falling back to scripted lines, and saying so, when no AI is running | `backend/service.py` |
| [ ] | **Content Validation at Import** | Checking every written story against the format before a learner can meet it | `backend/stories.py` |
