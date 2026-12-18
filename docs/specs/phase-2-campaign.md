# Spec: Phase 2 — 600-Mission A1→C2 Campaign, Publication Gate, Planner & Boss Exams

> **Branch:** `experiment` (`main` remains at `66000ea`).
> **Contracts:** `backend/campaign.py`, `backend/store.py`, `backend/events.py`, `backend/lexicon.py`.

## 1. Real Decision & Outcome
- Deliver the complete deterministic campaign engine powering DeutschHarness's **600 progressive A1→C2 missions** (**100 per CEFR band**: `#1–50` Core Sequential + `#51–100` Revision), **2,000+ distinct zero-jargon puzzle & word tricks**, **120 mandatory every-5-missions Goethe-format Boss Exams**, **5-check Pre-Publication Eval & Immutability Gate** (`draft → eval_passed → published_immutable`), **Mission Navigator**, and **Server-Side Boss Exam Grader**.
- Enforce zero leakage of Boss Exam answer keys (`listening_correct_index`, `reading_trap_clause_index`, `reference_answer`) to client DTOs, zero textbook grammar jargon in learner-facing copy, and strict sequential progression (Mission `A1-006` blocked until Boss Exam `A1-005` passes; `A2-001` and `A1-051..100` blocked until `A1-050` Boss Exam passes).

## 2. Module Boundaries & Invariants
- `backend/seed_campaign.py`: `MissionPublicationGate`, `CampaignSeeder`, `mission_to_record`, `mission_from_record`, zero-jargon checker, deterministic 600-mission + 2,000-trick + 120-boss-exam generator writing strictly via `Store` (`chromadb` is NEVER imported here!).
- `backend/planner.py`: `MissionPlanner`, `MissionNavigator` — pure deterministic unlock math over `SkillLedger` + FSRS-5 recall projections.
- `backend/exams.py`: `BossExamEngine` — server-side answer key storage, sanitized `public_exam_payload()`, deterministic Goethe 60%-pass grader (`Hören` + `Lesen` + German-only `Schreiben`).
- `backend/tests/test_campaign.py`: Offline deterministic tests covering `E2.1–E2.5` + immutability + navigator + AST boundary (`backend/tests/test_backend_boundaries.py`).

## 3. 3-Layer Verification Funnel
- **Layer 1:** `make check` (`ruff`, `pyright`, `pytest --cov >= 80%`) passing all `E2.1–E2.5` evaluations offline.
- **Layer 2:** Fresh-context `research` critic (`code-reviewer` + `german-pedagogy`, score >= 8/10, 0 blockers).
- **Live 5-Case Vertex AI Stress Test:** Evaluate 5 sampled A1–C2 seeded missions + Boss Exam payloads through live Vertex AI `google/gemini-4-hydrogen` (`high`) checking German authenticity, zero jargon, CEFR fit, stage isolation, and answer-key safety.
