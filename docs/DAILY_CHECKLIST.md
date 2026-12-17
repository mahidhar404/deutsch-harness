# Daily Engineering & FDE Checklist (Planned One Day Ahead)

> Operating rule: Work strictly within one 5-hour daily quota window. When ~20% quota
> remains, stop coding, run the Daily Learning Gate (`docs/LEARNING.md`), write
> **tomorrow's** checklist below, and push to GitHub only after Mahi is convinced he
> genuinely learned today's concepts.

---

## Day 1 — Today (2026-12-05): Phase 0 Foundation + Phase 1 Start

**Engineering Bar:** Production Python packaging, strict static checks, hard architectural boundaries, and deterministic data verification.

### Build Track
- [x] Create clean `antigravity-instructor` workspace for **DeutschHarness** (`deutsch-harness`)
- [x] Configure 8 progressive-disclosure org skills (`.agents/skills/`) + `jana-mcp` plugin scaffold
- [x] Copy verified Chroma store, clips, raw wordlists, grammar taxonomy, and eval cases (~345 MB)
- [x] **Phase 0:** Scaffold `pyproject.toml`, `Makefile`, `backend/config.py`, `backend/smoke.py`, `conftest.py`, boundary test, and verify `make check` + `make smoke` green
- [ ] **Phase 1 (Part A):** Design & implement `backend/store.py` (single Chroma gateway with strict append-only enforcement on history collections + unit tests)

### FDE Code-Reading Drill (15 min)
- [ ] Read `pyproject.toml` (strict ruff rules, `max-complexity = 10`, `fail_under = 80`) and explain *why* each guardrail catches production bugs early
- [ ] Read `backend/config.py`, `backend/smoke.py`, and `agent/tests/test_boundaries.py` line by line — trace how an AST boundary test prevents accidental architecture drift

### Course Integration Slot
- [ ] Optional: Plug in 1 topic from Mahi's **Agentic AI / AI Production / AI FDE** course into Phase 1

### End-of-Day GitHub Gate (Stop at ~20% quota)
- [ ] Review `evals/cases/grammar_core.jsonl` and decide `prep-002` (`PREP_DAT_FIXED` vs `PREP_CONTRACTION`)
- [ ] Write Day 1 explain-back in `docs/LEARNING.md` from memory
- [ ] Answer 3 mid-level interview questions + 1 deliberate-bug prediction
- [ ] Update Day 2 checklist below based on actual progress, then commit & push to GitHub (`deutsch-harness`)

---

## Day 2 — Tomorrow (Pre-Planned Today): Phase 1 Completion + Phase 2 Schemas

**Engineering Bar:** Pure deterministic algorithms (zero I/O), event-sourced state replay, and strict LLM output contracts.

### Build Track
- [ ] Implement `backend/fsrs.py` (pure FSRS-5 scheduling math with unit tests & edge cases)
- [ ] Implement `backend/lexicon.py` (deterministic Goethe B1 syllabus & morphology validator — strict proper-noun rule, inflections, compounds)
- [ ] Implement `backend/events.py` (append-only event log + drop-and-rebuild replay invariant test)
- [ ] Implement `backend/planner.py` (deterministic daily turn planner: scene beat + 8–12 target words + 4–6 due words)
- [ ] Start **Phase 2:** Define strict Pydantic contracts in `agent/schemas.py` (`CharacterReply`, `CorrectionResult`, `CoachScaffolds`, `MicroDrill`)

### FDE Code-Reading Drill (20 min)
- [ ] Read `backend/events.py` and `backend/fsrs.py` cold — trace what happens when an event is replayed twice or arrives out of order
- [ ] Read `backend/lexicon.py` — find 2 German edge cases (separable verbs, `ß`/`ss` casefolding, macOS NFD filenames) and trace how the code handles them

### Course Integration Slot
- [ ] Integrate 1 **Agentic AI / AI Production / AI FDE** course topic into Phase 2's harness design

### End-of-Day GitHub Gate
- [ ] Explain-back in `docs/LEARNING.md` + 3 interview questions + 1 deliberate bug (e.g., breaking event-replay determinism or omitting a structural key)
- [ ] Pre-plan Day 3 checklist (Phase 2 Character/Coach agents + live DeepSeek telemetry)
- [ ] Commit & push to GitHub after Mahi confirms learning
