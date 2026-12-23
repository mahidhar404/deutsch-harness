# DeutschHarness — Master Engineering Study Guide

> **How to use this document:** After EVERY build run, a new chapter is appended here.
> It explains **my exact thinking, why every single file exists, what breaks without it in
> production, and a plain-English line-by-line walkthrough** — taking you from beginner
> foundations to mid-level AI Engineer / Forward Deployed Engineer (FDE) mastery.
>
> Pair this with [CONCEPTS_TRACKER.md](./CONCEPTS_TRACKER.md) to check off every technical
> term as you master it.

---

# Chapter 0: Foundation & Phase 0 (Everything Built So Far)

## 1. The Big Picture — What We Actually Built So Far

Before writing a single AI prompt or chatbot screen, a production engineering team builds
the **foundation and safety rails** of the repository. Think of building a house:

- You do **not** start by painting walls (the UI) or buying furniture (LLM prompts).
- You first pour the concrete slab (`pyproject.toml`, `Makefile`), put up fences so nobody
  accidentally drives a truck through the living room (`.gitignore`, `conftest.py`,
  `test_boundaries.py`), and verify the water and electricity lines actually work (`backend/smoke.py`).

Every file in `/Users/mahidhargedela/Desktop/antigravity-instructor` right now belongs to
one of **four buckets**:

1. **Workspace & Organization Rules** (`AGENTS.md`, `intent/intent.md`, `.agents/skills/*`, `.agents/plugins/jana-mcp/*`, `docs/*`)
2. **Project Packaging & Quality Gates** (`pyproject.toml`, `Makefile`, `.gitignore`, `.env.example`)
3. **Runtime Foundation Code** (`backend/config.py`, `backend/smoke.py`)
4. **Automated Safety Nets / Tests** (`conftest.py`, `backend/tests/test_smoke.py`, `agent/tests/test_boundaries.py`)

Let's walk through **every single one** from scratch.

---

## 2. Bucket 1 — Workspace, Organization Skills & Plugins

### `AGENTS.md`
- **Why it exists:** Whenever an AI coding agent opens this folder, it automatically reads
  `AGENTS.md` first. It is the "employee handbook" for this repo: the mission, the hard
  rules (like "never commit `.env`", "never touch real learner data in tests"), and where
  to find every specialized skill.
- **What breaks without it:** Every new conversation starts from zero and makes inconsistent
  architectural guesses.

### `.agents/skills/<role>/SKILL.md` (8 Role Skills)
- **Files created:**
  - `staff-architect/SKILL.md` — System design & module boundaries
  - `senior-coder/SKILL.md` — Clean Python/TypeScript coding & testing rules
  - `ai-harness-engineer/SKILL.md` — Multi-agent orchestration, Hybrid RAG, guardrails, MCP
  - `evals-engineer/SKILL.md` — `k=5` reliability runs, RAG Recall@k/MRR, regression gates
  - `german-pedagogy/SKILL.md` — Natural German, B1 syllabus, FSRS retention rules
  - `code-reviewer/SKILL.md` — Pre-commit audit against invariants
  - `ui-designer/SKILL.md` — Sleek, zero-3D, lightweight interface design
  - `learning-mentor/SKILL.md` — Daily learning, FDE code reading, and GitHub gate
- **Why it exists (Progressive Disclosure):**
  If you stuffed 2,000 lines of instructions into one giant prompt, the AI gets distracted
  and wastes tokens. Antigravity uses **progressive disclosure**: at startup, it only loads
  each skill's 2-line `name` and `description` (from the YAML block between `---` lines).
  Only when a task actually needs that role does it read the full `SKILL.md`.
- **Interview soundbite:** *"Instead of one bloated system prompt or spinning up expensive
  subagents for every small job, we organize domain playbooks as progressive-disclosure
  skills loaded on demand."*

### `.agents/plugins/jana-mcp/` (`plugin.json`, `mcp_config.json`, `rules/AGENTS.md`)
- **Why it exists:** **MCP (Model Context Protocol)** is the open standard that lets an AI
  agent (like Antigravity or Claude Desktop) call tools in your app directly — e.g.,
  `check_sentence("Ich fahre mit der Bus.")` or `get_progress()`.
- **Why `"disabled": true` right now:** We haven't written `backend/mcp_server.py` yet
  (that's Phase 5). Keeping `"disabled": true` in `plugin.json` gives us the exact
  folder structure now without causing startup errors before Phase 5 exists.

### `docs/PLAN.md`, `docs/DECISIONS.md`, `docs/DAILY_CHECKLIST.md`, `docs/LEARNING.md`, `intent/intent.md`
- **`intent/intent.md`:** Our north star. Whenever two good engineering options disagree,
  this file is the tiebreaker (retention beats gimmicks; depth on the 20-min conversation
  beats 8 half-broken tabs).
- **`docs/PLAN.md`:** The blueprint of Phases 0–5 with exact checkboxes so we build in
  small, verifiable steps.
- **`docs/DECISIONS.md`:** **ADRs (Architectural Decision Records)**. Senior engineers write
  down *why* they chose A over B, and *when they would revisit it*. In an interview, this
  file is literally your cheat sheet for "Why did you design it this way?"
- **`docs/DAILY_CHECKLIST.md`:** Plans today AND tomorrow (one day ahead) so every 5-hour
  window has clear build, code-reading, and learning targets.
- **`docs/LEARNING.md`:** Your daily explain-back log before pushing to GitHub.

---

## 3. Bucket 2 — Packaging, Safety & Quality Gates

### `.gitignore`
- **Why it exists:** Tells Git which files must **never** be uploaded to GitHub.
- **What breaks without it:**
  1. Accidentally pushing `.env` leaks your paid `DEEPSEEK_API_KEY` publicly within seconds.
  2. Accidentally pushing `data/chroma/` (80 MB), `data/clips/` (188 MB), or `.venv/`
     bloats GitHub, violates course material licensing, and breaks Git pushes.
- **How we verified it:** Running `git status -uall --short` showed **only** `data/README.md`
  and `data/raw/.gitkeep` under `data/` — zero secrets, zero database blobs, zero audio clips.

### `.env.example`
- **Why it exists:** Shows another engineer (or future you on a new laptop) which
  environment variables the app expects (`DEEPSEEK_API_KEY`, `OLLAMA_BASE_URL`,
  `GEMMA_BASE_URL`) without ever storing real secret values.

### `pyproject.toml` (The Control Center of Modern Python)
- **Why it exists:** In beginner Python scripts, people run `pip install ...` randomly and
  nobody knows which versions or quality rules the project uses. In production Python,
  `pyproject.toml` defines **everything in one single source of truth**:
  1. **`requires-python = ">=3.13"` & `dependencies`**: Exact core libraries (`chromadb`,
     `fastapi`, `openai`, `pydantic`, `uvicorn`, `numpy`) installed reproducibly by **`uv`**
     (a super-fast Rust-based Python package manager) and pinned in `uv.lock`.
  2. **`[dependency-groups] dev`**: Tools needed only for development/CI (`pytest`,
     `pytest-cov`, `ruff`, `pyright`, `httpx`), kept separate from runtime dependencies.
  3. **`[tool.ruff.lint]`**: Automated linter & formatter. Notice two production settings:
     - `select = ["E", "F", "W", "I", "B", "SIM", "UP", "PL", "S", "PT", "FAST", "C90", "PLR1702"]`
       catches unused imports, bug-prone patterns (`B`), security risks (`S`, like shell
       injection or hardcoded passwords), FastAPI mistakes (`FAST`), and style drift.
     - **`max-complexity = 10` (McCabe Complexity)**: Counts how many branching paths
       (`if`/`elif`/`for`/`try`) exist in a single function. If a function exceeds 10,
       ruff **fails the build**, forcing you to split messy spaghetti logic into clean,
       readable small functions!
  4. **`[tool.pyright]`**: Static type checker. Reads your type annotations (`chroma_dir: Path`,
     `-> dict[str, int]`) *before running the code* and catches bugs like passing a `str`
     where a `Path` is expected or forgetting to handle `None`.
  5. **`[tool.coverage.report] fail_under = 80`**: If automated tests execute less than
     **80%** of your Python lines, `pytest --cov` **fails**. This stops untested code from
     sneaking into the repo.

### `Makefile`
- **Why it exists:** Short, memorable one-word shortcuts so you don't have to remember long
  flags:
  - `make check` runs **lint + typecheck + test** in one command.
  - `make smoke` runs our read-only Chroma health check.
- **Interview soundbite:** *"Any engineer can clone the repo and run `make check` to verify
  formatting, static types, complexity caps, architectural boundaries, and >=80% test
  coverage offline in under 5 seconds."*

---

## 4. Bucket 3 — Runtime Foundation Code (Line-by-Line Walkthrough)

### `backend/config.py`
**Why we created this file:**
In beginner projects, paths like `"data/chroma"` and URLs like `"http://127.0.0.1:11434"`
get copy-pasted across 15 files. Then when you want to run a test against a temporary folder
(instead of corrupting your real database!), it's impossible to swap the path cleanly.

**My thinking:** Put ALL paths, default URLs, and text-normalization rules in **one single
immutable config object (`Settings`)** that reads optional environment variable overrides.

**Line-by-line walkthrough:**
```python
from __future__ import annotations
```
- Tells Python to evaluate type hints lazily (modern Python standard; lets you reference
  types cleanly without import-order headaches).

```python
ROOT = Path(__file__).resolve().parent.parent
```
- `__file__` is `.../antigravity-instructor/backend/config.py`.
- `.resolve()` converts it to a clean absolute path.
- `.parent` is `backend/`, `.parent.parent` is the project root (`antigravity-instructor/`).
- Why this matters: the code works **no matter which terminal folder** you run it from!

```python
ENV_CHROMA_DIR = "DEUTSCH_HARNESS_CHROMA_DIR"
```
- **Rule: Write a literal once.** Both `config.py` AND `conftest.py` import this constant
  so a typo in the environment variable name can never silently break test isolation.

```python
@dataclass(frozen=True)
class Settings: ...
```
- `@dataclass` auto-generates `__init__` and `__repr__`.
- **`frozen=True`** makes the object **immutable** (read-only after creation). Nobody can
  accidentally mutate `settings.chroma_dir = ...` halfway through a request and cause a
  ghost bug!

```python
@classmethod
def from_env(cls, root: Path = ROOT) -> Settings:
    chroma_override = os.environ.get(ENV_CHROMA_DIR)
    chroma_dir = Path(chroma_override) if chroma_override else root / "data" / "chroma"
```
- Checks if `DEUTSCH_HARNESS_CHROMA_DIR` is set in the environment.
  - During normal app use: it is NOT set → uses the real `data/chroma/`.
  - During `pytest`: `conftest.py` sets it to a temporary folder → tests NEVER touch your
    real `data/chroma/`!
- Notice: it does **NOT** read `.env` secrets automatically, keeping config deterministic
  and safe in tests.

```python
def fold(text: str) -> str:
    return unicodedata.normalize("NFC", text).casefold()
```
- **Why this tiny 1-line function prevents a classic macOS + German bug:**
  - On macOS, accented characters like `ü` can be stored in two different invisible Unicode
    forms: **NFC** (1 codepoint: `ü`) or **NFD** (2 codepoints: `u` + combining umlaut `¨`).
    To human eyes they look identical, but `"ü" == "u\u0308"` is **`False`** in Python!
  - `.casefold()` is the Unicode-aware version of `.lower()` (handles German `ß` → `ss`
    and uppercase `Ü` → `ü`).
  - Passing both sides through `fold()` guarantees reliable German string comparisons.

---

### `backend/smoke.py`
**Why we created this file:**
Remember we copied 345 MB of your verified data (`data/chroma/`) from `germaninstructor`
into this brand-new project. In production / FDE work, **you NEVER assume a data copy or
migration worked** — you write a fast, read-only **smoke test** (a quick sanity check that
proves the critical data is present and readable without modifying anything).

**My thinking:** Keep it small, pure, testable, and read-only. Separate the core logic
(`inspect_chroma`, `missing_expected`) from the CLI entry point (`main`) so unit tests can
test every branch cleanly!

**Line-by-line walkthrough:**
```python
EXPECTED_COLLECTIONS: tuple[str, ...] = (
    "words",
    "lexicon",
    "clips",
    "grammar",
    "story",
)
```
- Lists the 5 core Chroma collections DeutschHarness cannot run without (stored as an
  immutable `tuple`).

```python
def inspect_chroma(chroma_dir: Path) -> dict[str, int]:
    if not chroma_dir.exists():
        msg = f"Chroma directory does not exist: {chroma_dir}"
        raise FileNotFoundError(msg)

    client = chromadb.PersistentClient(path=str(chroma_dir))
    counts: dict[str, int] = {}
    for collection in client.list_collections():
        counts[collection.name] = collection.count()
    return dict(sorted(counts.items()))
```
- **Why check `if not chroma_dir.exists()` first?** Because `chromadb.PersistentClient`
  would silently *create* an empty folder if you passed a typo'd path! Failing loudly with
  `FileNotFoundError` follows our invariant: **never hide or swallow mistakes.**
- Loops through every collection in Chroma, counts its items (read-only), and returns a
  clean sorted dictionary like `{"clips": 4938, "grammar": 34, "words": 2988, ...}`.

```python
def missing_expected(counts: dict[str, int]) -> list[str]:
    return [name for name in EXPECTED_COLLECTIONS if counts.get(name, 0) <= 0]
```
- Pure function (zero I/O!): checks if any required collection is missing or has 0 rows.

```python
def main() -> int:
    ...
    if missing:
        print(f"Missing or empty required collections: {', '.join(missing)}", file=sys.stderr)
        return 1
    return 0
```
- Unix / production CLI convention: return exit code **`0`** on success and **`1`** (with
  error printed to `stderr`) on failure, so CI pipelines and scripts know automatically
  whether the check passed.

---

## 5. Bucket 4 — Automated Safety Nets (The Production Secret Sauce!)

### `conftest.py` (Why This File Is So Important!)
**What is `conftest.py`?**
It is a special filename recognized automatically by `pytest`. Any **fixture** (reusable
setup helper) placed in the root `conftest.py` is automatically available to **every test
file in the entire repository**.

**Why did we write it on Day 1?**
Imagine you write a test tomorrow that calls `store.append_event(...)` or deletes a test
collection. If that test accidentally points at your real `data/chroma/`, **your unit test
just corrupted your real German learning history!**

**Line-by-line walkthrough:**
```python
@pytest.fixture(autouse=True)
def isolated_chroma(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    chroma_dir = tmp_path / "chroma"
    chroma_dir.mkdir()
    monkeypatch.setenv(ENV_CHROMA_DIR, str(chroma_dir))
    return chroma_dir
```
- **`@pytest.fixture(autouse=True)`**: `autouse=True` means `pytest` runs this setup
  **automatically before EVERY SINGLE TEST**, even if the test author forgets to ask for it!
- **`tmp_path`**: A built-in pytest fixture that creates a brand-new disposable temporary
  directory for each test and cleans it up afterwards.
- **`monkeypatch.setenv(...)`**: Temporarily sets the `DEUTSCH_HARNESS_CHROMA_DIR`
  environment variable to that disposable folder for the duration of the test, and
  automatically restores the original environment when the test finishes.
- **Result:** It is now **structurally impossible** for a normal unit test to accidentally
  corrupt your real `data/chroma/`.

---

### `backend/tests/test_smoke.py`
**Why we created this file:**
Tests both the **happy path** AND the **failure paths** of `config.py` and `smoke.py`:
1. `test_fold_handles_nfd_and_case`: Proves macOS NFD `"Übung"` equals NFC `"übung"`.
2. `test_settings_respects_isolated_chroma_fixture`: Proves our safety net in `conftest.py`
   actually redirects `Settings.from_env()` away from real `data/chroma/`.
3. `test_inspect_chroma_raises_for_missing_dir`: Proves a bad path fails loudly with
   `FileNotFoundError` instead of silently creating an empty database.
4. `test_inspect_chroma_and_main_success`: Builds a tiny fake Chroma DB inside `tmp_path`,
   adds 1 fake row to each expected collection, and proves `main()` returns `0`.
5. `test_main_returns_nonzero_when_collections_missing`: Proves an empty Chroma DB fails
   loudly with exit code `1`.

---

### `agent/tests/test_boundaries.py` (The AST Architecture Guard!)
**Why we created this file on Day 1:**
Remember one of our biggest architectural rules in `docs/PLAN.md`:
> `agent/` (LLM clients, prompts, schemas) must **NEVER** import `backend/` (database,
> FastAPI, FSRS) or `evals/`.

Why? Because if `agent/` starts importing `backend/`, your AI layer becomes tangled with
your web server and database — you can no longer test prompts cleanly in isolation, reuse
the agent in a CLI/MCP server, or swap backends cleanly.

In beginner projects, teams write that rule in a README and 3 weeks later someone breaks it
by accident. In a **production / Anthropic-bar codebase**, you turn architecture rules into
**automated tests**!

**How it works (What is an AST?):**
- **AST = Abstract Syntax Tree**. Before Python runs a `.py` file, Python parses the text
  into a structured tree of syntax nodes (`Import`, `ImportFrom`, `FunctionDef`, `ClassDef`).
- Python's built-in `ast` module lets our test **inspect the exact structure of our own
  source code** without even executing it!

**Line-by-line walkthrough:**
```python
def _imported_roots(file_path: Path) -> set[str]:
    tree = ast.parse(file_path.read_text(encoding="utf-8"), filename=str(file_path))
    roots: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                roots.add(alias.name.split(".")[0])
        elif isinstance(node, ast.ImportFrom) and node.module:
            roots.add(node.module.split(".")[0])
    return roots
```
- Reads a `.py` file, parses it into an AST (`ast.parse`), walks every node (`ast.walk`):
  - For `import backend.store` → records `"backend"`.
  - For `from evals.runner import run` → records `"evals"`.

```python
def test_agent_never_imports_backend_or_evals() -> None:
    ...
    assert violations == []
```
- Scans every non-test `.py` file inside `agent/`. If ANY file ever imports `backend` or
  `evals`, `make check` immediately fails with the exact offending file and import!
- **Interview soundbite:** *"We don't rely on code review memory to enforce clean
  architecture — we enforce module boundaries mechanically with an AST test in CI."*

---

## 6. Verification Results from Phase 0

All four checks ran cleanly on 2026-12-05:
- `uv run ruff format --check` → 23 files formatted
- `uv run ruff check` → All checks passed
- `uv run pyright` → 0 errors, 0 warnings
- `uv run pytest --cov` → 6 passed, **96.49% coverage** (bar >= 80%)
- `uv run python -m backend.smoke` → Verified real `data/chroma/`:
  `words: 2988`, `lexicon: 7765`, `clips: 4938`, `grammar: 34`, `story: 90`

---

---

# Chapter 0.5: Turning `awesome-generative-ai-guide/` into Our 14-Skill Production OS

## 1. My Engineering Thinking — Why 14 Skills (Not 1 Giant Prompt, Not 40 Micro-Skills)

You dropped `awesome-generative-ai-guide/` (~390 files covering FDE playbooks, 10 full AI system design blueprints with Python code, a 10-chapter AI Evals course, Harness Engineering + `ns-work-harness`, Agentic AI & Applied LLMs courses, RAG research tables, and Agentic Security) into the workspace as our source of truth.

How does a Staff AI Engineer turn a 390-file knowledge base into something that actually governs every line of code we write — **without** hurting model accuracy?

Two empirical findings *inside the guide itself* dictated our exact design:
1. **Context Rot & Bootstrap Bloat (ETH Zurich, Feb 2026)**: Stuffing thousands of lines of instructions into `AGENTS.md` (loaded on every turn) actually *lowers* task success by ~2–3% and raises token cost >20%.
2. **Tool / Skill Overload (Anthropic & GeoEngine benchmarks)**: Exposing 46–50+ overlapping tools/skills at once causes selection accuracy to collapse (~49%).

**The production solution (ADR-007):** **Progressive Disclosure** using **14 crisp, non-overlapping `.agents/skills/<role>/SKILL.md` playbooks** + **4 deep `references/` files** for bulky checklists/patterns:
- At startup, only each skill's 2-line `name` + `description` is visible.
- When we design architecture, build RAG, write prompts, audit security, or run evals, we load **only** the matching specialist skill (and its `references/` file only when needed).
- We added `awesome-generative-ai-guide/` to `.gitignore` so our portfolio GitHub repo stays 100% clean, original code — while every skill cites exact files inside your local copy.

---

## 2. Complete Map of All 14 Role Skills (and What Breaks Without Each)

### A. Upgraded Core Skills (8 Existing Skills Supercharged with the Guide)
1. **`.agents/skills/staff-architect/SKILL.md`** (+ `references/system-design-blueprints.md`)
   - *Adds from the guide:* Problem-First Scope, the **5-Layer Engineering Spine** (`Model -> Wrapping/KARC -> Evals & Guardrails -> Production & Ops -> Optimization`), **Capability Escalation Ladder** (exhaust deterministic code before touching LLMs/agents), **Deterministic Policy Engine vs. Bounded Model Judgment**, and the **7 Whiteboard Defense Axes** (10x scale, Lethal Trifecta, latency/cost, audit, earned multi-agent, scope expansion, model churn).
   - *What breaks without it:* Overengineered multi-agent spaghetti or indefensible architecture on an interview whiteboard.
2. **`.agents/skills/ai-harness-engineer/SKILL.md`** (+ `references/harness-code-patterns.md`)
   - *Adds from the guide:* **`Agent = Model + Harness`**, 5-Layer Harness Stack, **Feed-Forward vs. Feedback Controls**, *"hard caps live in code, never only in prompts"*, *"fix the harness, not the diff"*, **Loop Engineering (5 mandatory parts)**, **Generator–Evaluator Isolation** (never feed generator CoT to the critic), `ns-work-harness` offline verification (`Scripted`/`PreviewModel`), `ContextVar`-bound authZ, **3 Context-Shrinking Ops (Clear/Compact/Offload)**, 4 memory types, and **2026 MCP 4-layer stack** (`API -> MCP -> Skill -> Plugin`).
   - *What breaks without it:* Runaway retries, context rot, self-grading bias, or fragile prompt-only rules the LLM talks itself out of.
3. **`.agents/skills/evals-engineer/SKILL.md`** (+ `references/evals-playbook.md`)
   - *Adds from the guide:* **Input–Expected–Actual**, **4-Level Evaluation Hierarchy** (defeating the *Benchmark Illusion*), **SME binary Yes/No Error Analysis** ("one failure pattern = one eval"), no synthetic-only initial golden sets, **Impact × Reliability × Cost Matrix**, **LLM-as-Judge Calibration** (Cohen's kappa ~85–90%, canary fail tests, never passing `reference_answer` to rubric decision judges), **RAG Triad Diagnostic Localization**, **`pass^k`** reliability, **Two-Tier Online Guardrails vs. Offline Flywheel**, and the **Signal–Metric Divergence Discovery Loop**.
   - *What breaks without it:* "Vibe-driven" prompt tweaks, uncalibrated LLM judges, and silent quality decay in production.
4. **`.agents/skills/senior-coder/SKILL.md`**
   - *Adds from the guide:* FDE defensive ingestion (inspect real data first; route bad rows to quarantine with reason/counts), idempotency keys, bounded retries with exponential backoff + jitter *only* on retryable errors (`429`/`503`/timeout), and replacing silent demo catches (`except Exception: pass`) with explicit typed failures.
   - *What breaks without it:* Duplicate history events on network retries or silent data corruption.
5. **`.agents/skills/code-reviewer/SKILL.md`**
   - *Adds from the guide:* The **Junior vs. Senior/Staff AI Engineer Anti-Pattern Audit** — catching compounding-error math (`0.95^20 ≈ 36%`), free-prose regex parsing, unbounded loops, Lethal Trifecta exposure, missing RAG relevance floors, prompt/eval debt, and treating CoT as an audit trail.
   - *What breaks without it:* Classic AI production bugs slip through standard Python linting.
6. **`.agents/skills/ui-designer/SKILL.md`**
   - *Adds from the guide:* **Probabilistic AI UX** (Google PAIR + Microsoft HAX) — designing around wrongness from sketch #1, legible provenance/uncertainty, **Autonomy Ladder UX** (`Suggest -> Draft -> Act`), cheap 1-step error flagging back into `evals/`, and p95/streaming latency craft.
   - *What breaks without it:* Users over-trust hallucinated outputs ("review theater") or lose typed drafts when an API call hiccups.
7. **`.agents/skills/german-pedagogy/SKILL.md`**
   - *Adds from the guide:* **Asymmetric Pedagogical Error Costs** — explicitly separating false alarms (marking correct German wrong, destroying learner trust) from missed core errors, plus abstaining rather than attaching irrelevant course clips.
8. **`.agents/skills/learning-mentor/SKILL.md`**
   - *Adds from the guide:* Rotating daily FDE interview mini-drills (**5-Step Ambiguity Decomposition**, **7 Whiteboard Defense Axes**, **Client Pushback**) alongside code-reading drills so every day's build directly prepares you for real FDE rounds.

### B. 6 Brand-New Specialist Skills Extracted Directly from the Guide
9. **`.agents/skills/forward-deployed-engineer/SKILL.md`**
   - Owns the **3-Layer FDE Breadth Stack**, **5-Step Ambiguity Decomposition** (never jump to code before scoping), **Value × Risk** sequencing, thin **walking-skeleton MVPs**, **3-Rung Autonomy Ladder** (`Consult -> Augment -> Automate`), **4 Production Automation Controls** (named owner, review cadence, tripwires, hard floor), and **Engineer-Diplomat Pushback**.
10. **`.agents/skills/ai-product-manager/SKILL.md`**
    - Owns the **6-Question AI PM Spine**, **Rules vs. Classic ML vs. LLM** capability check, **Reliability-Plus-Value metric pairing**, **Anti-Metrics** (Klarna deflection walk-back, METR perceived-vs-real speed, Ontario review-theater audit), **Probabilistic PRDs**, **Pre-Committed Kill Criteria**, and **5-Axis Portfolio Scoring**.
11. **`.agents/skills/rag-context-engineer/SKILL.md`**
    - Owns **Hybrid Search (Dense + Sparse BM25/exact `rule_id` + RRF)**, **Pre-Retrieval Metadata/ACL Filtering** (`day < current_day`), **Two-Stage Reranking**, **Calibrated Relevance Floors & Abstention** (preventing DeR2 noise degradation), **Contextual Retrieval**, **Knowledge Runtime** citation verification, and **Lost-in-the-Middle / Context Rot** defenses.
12. **`.agents/skills/prompt-model-engineer/SKILL.md`**
    - Owns **Prompts as Versioned Code** (SHA-256 hashes + prompt-debt retirement), **Prefix/KV Cache Ordering** (stable first, variable last = ~90% cached input discount), **Untrusted Data Delimiters**, **LLM vs. Large Reasoning Model (LRM) Routing** (guarding against *overthinking / inverse scaling*), **Domain Adaptation Decision Tree (`Prompting -> RAG -> Fine-Tuning/LoRA/DPO/RAFT`)**, and **Local/Hybrid AI Sizing** (Apple Silicon 4-bit ~0.5 GB/1B params).
13. **`.agents/skills/ai-security-guardrails/SKILL.md`** (+ `references/threat-model-checklist.md`)
    - Owns **Breaking the Lethal Trifecta** (`untrusted content + private data + external/write action`), **OWASP Agentic Top 10 (2026) & MITRE ATLAS**, **Layered Deterministic Detector**, **Indirect Prompt Injection / MCP Tool Poisoning / `MemoryGraft` defenses**, **Application-Owned AuthZ (OBO/RBAC)**, **Boundary PII Masking**, **SHA-256 Hash-Chained Audit Trails**, and **Local Hardening** (`127.0.0.1`).
14. **`.agents/skills/production-llmops-multimodal/SKILL.md`**
    - Owns the **AI Ops Loop**, **Full-Span Telemetry & Per-Stage Latency Budgets**, **Silent Drift Detection**, **Caching & Graceful Degradation**, **Audio Clip Grounding** (our 4,938 Whisper-aligned `.mp3` clips), and **Cascaded Voice Pipeline (`ASR -> LLM -> TTS`)** craft (TTFA < 1s, semantic turn detection, duplex barge-in, WER/entity error rate).

---

## 3. Other Files Updated in This Run

- **`.gitignore`**: Added `awesome-generative-ai-guide/` so the external reference library stays local and never enters Git history.
- **`AGENTS.md`**: Registered all 14 skills in the Operating Model table and added `awesome-generative-ai-guide/` to Invariant #7.
- **`docs/DECISIONS.md`**: Added **ADR-007** explaining why we chose 14 progressive-disclosure skills + 4 `references/` playbooks.
- **`docs/STUDY_GUIDE.md`**: Fixed a 1-line `ruff format` preview warning on a Chapter 0 code block (`class Settings: ...`) and added this Chapter 0.5.

---

---

# Chapter 0.6: Wiring the 5-Framework Operating Base & Deterministic Antigravity Hooks

## 1. My Engineering Thinking — Moving from "Prompt Rules" to a Self-Enforcing Harness

In Chapters 0 and 0.5, we built our project packaging, tests, and 14 specialist skills.
Now we took the leap from **prompting an agent** to **operating a complete Domain Harness**
combining all five production AI operator frameworks:

1. **Karpathy's Method (Specs & Verification)**: Write tight agile specs (`docs/specs/`) where the human explicitly verifies key trade-offs before a single line of feature code is written.
2. **Domain Harness Engineering**: Shape the workspace around all 8 components (`Rules`, `Skills`, `Hooks`, `Context`, `MCP`, `Subagents`, `Interface`, `Feedback`).
3. **Loop Engineering (with Loop Training Mode)**: Turn every phase build into a repeatable 6-stage loop (`phase-loop-orchestrator`) that logs persistent run memory (`docs/loop_memory/`) and starts in **Training Mode ON** (pausing at every stage until 3 clean runs earn autonomy).
4. **The Reversibility Test & Antigravity Hooks**: Ask *"If the agent gets this wrong once, can I take it back?"* Anything irreversible belongs in deterministic **tool-level hooks** (`.agents/hooks.json`), NOT just shouting `"NEVER!"` in `AGENTS.md`.
5. **The 3-Layer Verification Funnel**: Push maximum checks into **Layer 1 (Deterministic Pass/Fail)** -> pass survivors to **Layer 2 (Fresh-Context AI Subagent Critic)** -> send only clean survivors to **Layer 3 (Mahi's Human Taste & Learning Gate)**.

---

## 2. File-by-File Walkthrough of Everything Added/Changed

### `.agents/hooks.json` + `.agents/hooks/safety_guard.py` (Deterministic `PreToolUse` Guard)
- **Why it exists:** A sentence in `AGENTS.md` saying *"never read `.env` or run `git reset --hard`"* is only advice. A `PreToolUse` hook runs **before the tool ever executes**, inspecting the exact tool name and arguments in pure Python!
- **Crucial Antigravity vs. Claude Code Detail (Protojson Contract):**
  - In Claude Code, a hook blocks by exiting with code `2`.
  - In **Antigravity**, a non-zero exit code in a workspace hook **fails open** (so a buggy script doesn't brick your workspace). To block a tool in Antigravity, your script **must exit `0`** and print strict camelCase JSON to `stdout`:
    - `{"decision": "deny", "reason": "..."}` -> **Hard block**: reading/editing `.env` (while allowing `.env.example`), `git reset --hard`, `git clean -f`, `git push --force`, `rm -rf data/(chroma|clips|raw)`, and writing to read-only `awesome-generative-ai-guide/`.
    - `{"decision": "force_ask", "reason": "..."}` -> **Mandatory confirmation**: `git push` (enforcing your Daily Learning Gate!) and editing your owned truth files (`evals/cases/`, `evals/scoring.py`, `context/grammar_rules.toml`).
    - `{"decision": "allow"}` -> Proceed normally.
- **Why stdlib-only Python (`python3`)?** Hooks run on the critical path of tool calls; using zero external packages keeps startup under ~30ms even outside `.venv`.

### `.agents/hooks/verification_gate.py` (Deterministic `Stop` Hook)
- **Why it exists:** Prevents the agent from declaring "done!" while Layer 1 lint checks (`uv run ruff check`) are broken.
- **How it avoids infinite loops:** Checks `payload.get("continuationActive")` first! If the hook already forced one continuation this turn, it returns `{"decision": "allow"}` so it can never trap the agent forever. It also ignores `USER_CANCELED` or `ERROR` exits so it only runs on normal `NO_TOOL_CALL` completions.

### `backend/tests/test_hooks.py`
- **Why it exists:** *"Never ship an untested safety rail!"* Tests every single branch of `safety_guard.py` and `verification_gate.py` offline — including spawning `safety_guard.py` as a real subprocess to verify exit code `0` and valid JSON output. Because it lives under `backend/tests/`, `make check` automatically verifies your safety hooks on every run!

### `.agents/skills/phase-loop-orchestrator/SKILL.md` (15th Skill — Loop Engineering)
- **Why it exists:** Encodes our repeatable 6-stage build loop (`Spec -> Build -> Layer 1 Verify -> Layer 2 Fresh-Context Subagent Critic -> Study Guide + Loop Memory -> Layer 3 Human Gate`) with `LOOP_TRAINING_MODE: ON`, `MAX_RETRIES: 3`, and `VERIFIER_SCORE_THRESHOLD: 8/10` documented right at the top.
- **Key pattern:** Stage 4 spawns a **fresh-context subagent** that never saw our drafting thoughts, eliminating self-grading bias!

### `AGENTS.md` + Upgraded Core Skills (`staff-architect`, `ai-harness-engineer`, `evals-engineer`, `learning-mentor`)
- **Why changed:** Trimmed `AGENTS.md` to **invisible truths + clean guidance with rationale** (moving hard irreversible bans into `.agents/hooks.json`), registered all **15 progressive-disclosure skills**, and fused the 5 frameworks cleanly into our existing skills with zero duplication.

### `docs/specs/phase-1a-store.md` & `docs/loop_memory/phase-0-6-five-frameworks-memory.md`
- **Why they exist:**
  - `docs/specs/phase-1a-store.md` applies **Karpathy Layer 1 + the 3-Layer Verification Funnel** directly to our next slice (`backend/store.py`) — grounded in a live read-only inspection of all 10 collections in `data/chroma/` (`words`, `lexicon`, `clips`, `grammar`, `exercises`, `story`, `events`, `memory`, `story_runs`, `model_calls`), with **3 explicit architectural decisions** paused for your sign-off before coding.
  - `docs/loop_memory/phase-0-6-five-frameworks-memory.md` starts our persistent repo memory (*"The agent forgets; the repo doesn't."*) so lessons compound across sessions.

---

---

# Chapter 0.7: Mahi's Product Pivot — GTA-Style Conversational Missions & Live Streamer Chat (`ADR-009`)

## 1. Why This Pivot Is Classic AI Product Management / FDE Mastery

Before writing a single line of Phase 1 application code, you opened `intent/intent.md`,
questioned the core assumption (*"Does a rigid 60-day, 20-turn story actually feel natural?"*),
and spotted **three real UX failure modes** that would have sabotaged the app on Day 3:
1. **Blank-page fatigue**: Learners don't know what to talk about for 20 arbitrary turns.
2. **Passive chatbot drift**: Without an NPC obstacle/goal, LLMs fall into repetitive *"Und was machst du jetzt?"* loops.
3. **Immersion-breaking red pen**: Interrupting a natural conversation with dry textbook grammar boxes kills flow.

Changing `intent/intent.md` and `docs/PLAN.md` **before coding** cost 5 minutes instead of 2 weeks of thrown-away code.

## 2. What Changed Across Our Source-of-Truth Files

- **`intent/intent.md` & `docs/PLAN.md`**:
  - Replaced the rigid 60-day / 20-turn format with a **GTA-style Character-Arc & Mission Game** (Main Story + Side Missions ending naturally when the situation resolves).
  - Added the **Invisible Difficulty Thermostat** (Easy → Hard) + organic **Listening / Reading / Writing** mission hooks guaranteeing **100% Goethe B1 grammar & vocab coverage** by campaign completion.
  - Added **German-Only Immersion** (English turns pause progress) + honest **Green / Amber / Rose** live turn indicator + **3-Gate Mission Passed** criteria.
  - Reimagined the Inline Coach UI as a **2–3 viewer Live Streamer Chat** side-feed (real-time German reactions, validated backseat grammar fixes clickable for rule cards + native audio clips, and directional nudges when stuck).
  - Locked **ChromaDB** as the single AI-native database for everything.
- **`AGENTS.md`, `ai-harness-engineer`, `ui-designer`, `german-pedagogy`**: Synchronized to the exact same mission + Streamer Chat model so zero stale "20-turn" contradictions remain.
- **`docs/DECISIONS.md`**: Recorded **ADR-009** (superseding ADR-002's 60-day/20-turn framing).

*(Notice how cleanly our underlying architecture survived the pivot: `backend/store.py`, `fsrs.py`, `lexicon.py`, `events.py`, Hybrid RAG, and the Planner -> Character -> Coach split all stay intact — proving the Staff Architect "Horizontal Scope / Modular Spine" principle!)*

---

---

# Chapter 0.8: Staff-Architect 6-Phase Blueprint & `experiment` Branch (`ADR-010`)

## 1. Why Split `main` vs. `experiment`?
- **`main` (`5cbcf6b`)**: Frozen cleanly at Phase 0 (your 100 lines of runtime code, 15 skills, hooks, and updated vision) so you can learn every concept bite-by-bite without feeling behind.
- **`experiment`**: Dedicated sandbox branch holding our complete Staff-Architect design (`docs/ARCHITECTURE.md` + 6-phase `docs/PLAN.md`), ready for agile, checkpoint-verified buckets once you sign off on key decisions.

## 2. What `docs/ARCHITECTURE.md` & `docs/PLAN.md` Document
- **5-Layer Engineering Spine + KARC** across all 4 isolated boxes (`web/`, `backend/`, `agent/`, `evals/`).
- **7-step Turn & Mission Lifecycle**: Deterministic German-only gate → Mission & Difficulty Thermostat Planner → Spoiler-free Hybrid RAG → NPC Actor (bounded B1 retry loop) → Independent Streamer Chat Coach (zero CoT leak) → 3-Gate Mission Pass → Append-only `events` replay updating all 6 Skill Ledger sections (`Vocabulary, Grammar, Listening, Reading, Writing, Paragraphs`) + mandatory **every-5-missions Goethe Boss Exam**.
- **Per-Stage Latency Budget** (p95 < 2.5s interactive turn) and **All 7 Whiteboard Defense Axes** (10x scale, Lethal Trifecta, latency/cost, audit/hash-chain, earned 2-agent split, horizontal expansion, model churn).
- **6 Build Phases**: Phase 1 (Deterministic Core + Kaikki Morphology + 6-Section Replay) → Phase 2 (GTA Campaign + Difficulty Thermostat + 5-Mission Goethe Boss Exams) → Phase 3 (Agent Harness + Live Streamer Chat) → Phase 4 (Hybrid RAG) → Phase 5 (Falko–MERLIN/Tatoeba `k=5` Evals & CI Gate) → Phase 6 (Piper NPC Voices + FastAPI + CLI + MCP + Zero-3D React Game UI).

---

*(Chapter 1 will be appended here automatically right after we build Phase 1!)*


---

# Chapter 2–6: Full End-to-End Build on `experiment` (Phases 2, 3, 4, 5 & 6)

## 1. What We Built Across All 6 Phases
DeutschHarness is now a complete full-stack AI-native German mission engine on branch `experiment`:
- **Phase 1 (`backend/store.py`, `fsrs.py`, `lexicon.py`, `events.py`)**: Single ChromaDB gateway (6 mutable + 4 append-only history collections), 19-parameter FSRS-5 math, deterministic German-only turn gate, SHA-256 hash-chained `events` log.
- **Phase 2 (`backend/seed_campaign.py`, `planner.py`, `exams.py`)**: 600 unique progressive A1–C2 missions (50 Core Sequential + 50 Revision per band), 2,400 zero-jargon puzzle tricks, 120 mandatory every-5-missions Goethe-format Boss Exams, 5-check `MissionPublicationGate` freezing missions permanently (`published_immutable`) on first view, and server-side Boss Exam grading with an explicit public-key allowlist (`PUBLIC_EXAM_KEYS`) so zero answer keys ever leak.
- **Phase 3 (`agent/models.py`, `structured.py`, `harness.py`, `prompts.py`, `stub.py`)**: Pure AI layer (zero `backend`/`evals` imports) with a thread/context-safe `FailoverModelRouter` (`Vertex AI google/gemini-4-hydrogen` at `thinking_level="high"` → `DeepSeek API` → local `Ollama gemma4:12b-mlx` → explicit `OfflineBackupClient`), split token headroom (`2048` turns vs `8192` Co-Create), bounded `MAX_RETRIES = 3` retry-with-feedback, HTML-escaped XML delimiters (`wrap_untrusted`), and Generator–Evaluator Isolation (NPC Actor ↔ Independent Streamer Chat Coach).
- **Phase 4 (`backend/rag.py`)**: Auditable Hybrid RAG combining 768-d Dense search (`OllamaEmbedder` / `FakeEmbedder`) + Okapi BM25 + exact `rule_id` boost merged via Reciprocal Rank Fusion (`k = 60`), strict `mission_order < current_mission_order` spoiler guards, calibrated relevance floor abstention, and citation verification.
- **Phase 5 (`evals/metrics.py`, `runner.py`, `report.py`, `gate.py`)**: Reproducible `k=5` `pass^k` runner writing full provenance JSON manifests to gitignored `evals/runs/`, strictly excluding unverified cases (`verified=False`) from `RegressionGate` CI blocking, and computing Precision, Recall, False-Alarm Rate, German-Gate Accuracy, RAG `Recall@k`, `MRR`, and Abstention.
- **Phase 6 (`backend/service.py`, `tts.py`, `web.py`, `cli.py`, `mcp_server.py`, `web/`)**:
  - `MissionService` is the **SINGLE** module in `backend/` allowed to import `agent/` (AST-enforced!).
  - `PiperSpeechSynthesizer` caches local German WAV synthesis (`de_DE-eva_k-x_low.onnx`, `de_DE-thorsten-medium.onnx`) with graceful fallback to browser `de-DE` TTS.
  - `web.py` runs FastAPI strictly on `127.0.0.1:8000`, serves the built React 19 + strict TypeScript frontend (`web/dist/`), and enforces zero secret leakage.
  - `mcp_server.py` exposes 4 least-privilege stdio JSON-RPC 2.0 tools (`get_mission_board`, `check_sentence`, `retrieve_clips`, `get_mastery_ledger`) powering `.agents/plugins/jana-mcp/`.
  - `web/` unifies 5 feather-light zero-3D creative design disciplines (Berlin Midnight Editorial, Tactile Spatial Depth, Chromatic German Gender Grammar + bespoke SVG word illustrations & interactive Memory Palace, Fixed-Viewport GTA Broadcast Live Mission HUD, and Swiss Telemetry + SVG FSRS-5 Retention Curve + Stage D Searchable Revision Database).

## 2. Biggest Real-World Catches From Our 3-Layer Verification Funnel
1. **Reasoning Token Starvation (`Vertex AI Hydrogen high`):** A `max_tokens=128` probe spent all 128 tokens on `reasoning_tokens`, returning an empty string -> caught live and fixed with `EmptyCompletionError` + split `2048` / `8192` token headroom.
2. **Fail-Fast & XML Breakout Defense (Phase 3 Layer 2 Critic):** Caught non-retryable `401`/`403` retry amplification and sibling-tag XML injection -> fixed with fail-fast `ModelClientError`, full `html.escape`, and `ContextVar` router provenance (`7.0/10` → `9.5/10`).
3. **Pedagogical Case & Register Bugs (Phase 2 Live Vertex + Layer 2 Critic):** First seeder pass failed `0/5` live due to nominative template slotting (`"bringen Sie der Termin"`) and `sweet_du`/`Sie` audio clashes -> fixed with 10 typed German `_ScenarioSpec` templates, 8 rule-matched `_TrickFamily` examples, and informal `du` voice scripts (`0/5` → `5/5`, `8.8/10` avg).
4. **Event Payload Alignment (Phase 6 Integration Test):** Caught payload key mismatches between `MissionService` and `events.py` (`skill` vs `kind`, `bonus_tips`, `cost`, `exam_id`) before shipping.


---

# Chapter 7: The Playful Front End

## 1. What Changed
The whole learner-facing app in `web/` was redrawn. The backend and its API did not change.
- **`web/src/art/`**: every picture is code (inline SVG), so characters can blink, talk and change mood, and nothing has to be downloaded.
- **`web/src/screens/`**: map, brief, lesson, live conversation, finish and review. The address bar says where you are (`#/m/A1-001/live`), so reload and the back button work.
- **`web/src/lib/storage.ts`**: saves your place, chat, drafts and answers in the browser. Keys include the mission's `content_hash`, so old progress never lands on different content.

## 2. Catches Worth Remembering
1. **A type that lies is worse than no type.** The old boss exam screen expected fields the server never sent, so TypeScript was happy and the voice note could never play. Types at an API edge have to be checked against a real response.
2. **Opening a mission is a write.** The first `GET /api/mission/{id}` freezes it for good and does not check the lock, so the app checks before following a typed link.
3. **Clear the draft only after success.** The message box is emptied after the server replies, never before.


---

# Chapter 8: Missions You Have to Earn

## 1. What Changed
- **Written stories (`context/stories/*.json`, `backend/stories.py`)**: one JSON object per mission. `check_story` refuses a story with a missing English line, fewer than ten words, or an example answer that would not meet its own goal.
- **Goals (`backend/goals.py`)**: progress is never stored as a number. It is rebuilt from the `TurnLogged` events, so the log stays the only truth. A goal needs real German, the right "Sie" or "du", and either the story's key words or a judgement from the AI that quotes the learner's own words.
- **AI switch (`backend/service.py`, `GET`/`POST /api/ai`)**: DeepSeek or Google Vertex writes replies, judges goals, reviews the final text and creates missions. `serve` reads the keys from `.env`, which git ignores. Google Vertex is the default, and the learner can switch at the top of the screen. If it fails, the other one answers. Without any key the story's own lines are used and the screen says so. A local model joins only when `DEUTSCH_HARNESS_LOCAL_AI=1` is set.
- **Create**: the AI writes a mission in three parts, then practice that fits the story. A second call checks each part like a strict teacher, and the first call fixes what it finds, up to three times. A story part that is still wrong stops the mission, so no wrong German is saved. Practice that is still wrong is replaced by practice from the closest checked story. Sound guides always come from the checked stories. It is saved as `MY-001` and never takes a slot on the map.
- **Length of a level**: the map shows only written stories (`main_story_lengths` in `backend/seed_campaign.py`). Today that is 50 missions each for A1 to B2, 25 for C1 and none for C2. New stories in `context/stories/` make a level longer by themselves.
- **Side missions**: the 300 missions 051 to 100 stay in the database, but the map hides them and the app never suggests one until they have stories of their own.
- **Facts (`backend/insights.py`)**: "Lukas says" and "Good to know" are written in advance and stored with their mission, so no AI is asked while you play. Every fact you see is saved in `insight_views` (append-only). The extra facts are always unread ones, picked by shared rare words with the mission and with facts you read before. The next ten missions keep their facts for themselves.
- **Review by mission**: `GET /api/revision/missions` lists the missions with something to review, and `mission_id` on `GET /api/revision` loads only one of them. The page starts with the newest mission; "All missions" is the first entry of the drop-down.
- **Review (`backend/review.py`)**: words, tricks, voice notes, letters, every message and every final text of a finished mission.

## 2. Catches Worth Remembering
1. **Never trust a judge without evidence.** The AI must quote what the learner wrote. If the quote is not in the message, the goal stays open.
2. **Key words alone can be gamed.** "Koffer Koffer Koffer weg bitte" held the right word, so a message must also look like a sentence: enough words, few repeats, small connecting words.
3. **Search stems at the start of a word.** The stem "rot" also sits inside "Brot".
