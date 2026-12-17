# Loop Memory: Phase 0.6 — 5-Framework Operating Base & Hooks Setup

- **Date:** 2026-12-17
- **Trigger:** Mahi requested merging all 5 modern AI operator frameworks (Karpathy Specs & Verifier, Domain Harness Engineering, Loop Engineering with Loop Training Mode, Anthropic Reversibility Hooks & Clean Guidance, and 3-Layer Verification Funnel) directly into DeutschHarness as its foundational base, plus applying Karpathy's Spec + Verification Funnel to Phase 1A.
- **What Worked:**
  - Reading `agy-customizations/docs/hooks.md` first caught a crucial Antigravity vs. Claude Code difference: Antigravity `PreToolUse` and `Stop` hooks MUST exit `0` and emit strict camelCase protojson on `stdout` (non-zero exit fails open, unlike Claude Code exit code 2).
  - Inspecting real `data/chroma/` schemas before writing `docs/specs/phase-1a-store.md` exposed all 10 exact collection names, ID formats (`event:000000001`, `call:000000001`, `form:ab`), and metadata keys — preventing blind schema mismatches.
  - Keeping hook scripts stdlib-only (`python3`) keeps execution under ~30ms with zero virtual-env fragility.
- **What Failed / Edge Cases Caught Early (Proving the 3-Layer Verification Funnel):**
  - Layer 1 (`test_hooks.py`): Caught `\b` after `f` missing bundled `git clean -fd`, and `Stop` flat-list structure vs `PreToolUse` grouped structure.
  - Layer 2 Fresh-Context Critic (Pass 1 -> 5/10, Pass 2 -> 6/10 -> fixed cleanly):
    - Caught macOS case-insensitive APFS bypasses (`DATA/chroma`, `GIT reset --hard`, `/repo/.ENV`), path traversal (`evals/x/../scoring.py`), relative paths against `cwd`, shell line continuations (`git reset \\\n--hard`), bundled flags (`git push -uf`), and Antigravity's extra file tools (`view_file`, `write_to_file`, `replace_file_content`, `multi_replace_file_content`).
    - Caught GUI minimal `PATH` silently skipping `uv` in `verification_gate.py` -> switched to resolving `.venv/bin/ruff` directly and surfacing missing tooling loudly.
    - **Huge live empirical catch on Phase 1A Spec**: Verified all 10 collections in `data/chroma/chroma.sqlite3` are `768`-d (`nomic-embed-text`), and ChromaDB 1.5.9 with `embedding=None` triggers an offline-failing `all-MiniLM-L6-v2` (384-d) ONNX download! Locked `EMBEDDING_DIM = 768` + `ZERO_EMBEDDING = (0.0,) * 768` into `docs/specs/phase-1a-store.md` before writing a single line of code.
    - Caught `uv run` trying to re-sync over PyPI offline after editing `pyproject.toml` -> switched `Makefile` checks to `uv run --no-sync` (keeping `make sync` explicit).
- **Lessons to Carry Into Phase 1A (`backend/store.py`):**
  - Always inspect real Chroma records before designing any Phase 1 module (`fsrs.py`, `lexicon.py`, `events.py`, `planner.py`).
  - Keep `LOOP_TRAINING_MODE: ON` for Phases 1A, 1B, and 1C until 3 consecutive clean runs prove our loop stages and fresh-context verifier work smoothly.
  - Because `safety_guard.py` forces `force_ask` on `evals/cases/`, `evals/scoring.py`, `context/grammar_rules.toml`, and `git push`, Mahi's judgment boundary is now mechanically enforced at tool time.
