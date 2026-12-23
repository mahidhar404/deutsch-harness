"""Phase 2: Server-Side Goethe-Format Boss Exam Engine (Every 5 Missions).

SECURITY INVARIANT (E2.5):
- `public_exam_payload()` NEVER serializes `reference_answer`, `listening_correct_index`,
  or `reading_trap_clause_index` to client DTOs.
- Grading happens deterministically server-side using the 60% Goethe passing threshold plus
  our deterministic German-only turn gate (`detect_german_turn`).
"""

from __future__ import annotations

import json
from typing import Any

from backend.config import fold
from backend.lexicon import detect_german_turn, tokenize_german
from backend.store import Store

PASSING_SCORE_THRESHOLD = 0.60
MIN_WRITING_WORDS = 8
SECTION_WEIGHT = 1.0 / 3.0

SECRET_EXAM_KEYS: frozenset[str] = frozenset(
    {
        "reference_answer",
        "listening_correct_index",
        "reading_trap_clause_index",
        "expected_keywords",
    }
)

PUBLIC_EXAM_KEYS: frozenset[str] = frozenset(
    {
        "exam_id",
        "mission_id",
        "cefr",
        "band_index",
        "title",
        "listening_voice_note_de",
        "listening_question_en",
        "listening_options",
        "reading_doc_title",
        "reading_clauses_de",
        "listening_voice_note_en",
        "reading_doc_title_en",
        "reading_clauses_en",
        "writing_prompt_en",
        "required_target_words",
    }
)


def _normalize_exam_id(exam_id: str) -> str:
    return exam_id if exam_id.startswith("boss:") else f"boss:{exam_id}"


def _extract_public_fields(obj: dict[str, Any]) -> dict[str, object]:
    """Return an explicit allowlist client DTO so secret fields can never leak by omission."""
    return {k: v for k, v in obj.items() if k in PUBLIC_EXAM_KEYS and k not in SECRET_EXAM_KEYS}


def _is_exact_int(value: object, expected: int) -> bool:
    """Reject Python `bool` (`True == 1` / `False == 0`) when matching integer choice indices."""
    return isinstance(value, int) and not isinstance(value, bool) and value == expected


class BossExamEngine:
    """Server-side Goethe-format Boss Exam loader & deterministic grader."""

    def __init__(self, store: Store) -> None:
        self._store = store

    def _load_exam_raw(self, exam_id: str) -> dict[str, Any]:
        recs = self._store.get("exercises", [_normalize_exam_id(exam_id)])
        if not recs:
            msg = f"Boss exam not found: '{exam_id}'"
            raise KeyError(msg)
        raw = json.loads(str(recs[0].metadata["payload"]))
        if not isinstance(raw, dict):
            msg = f"Corrupt boss exam payload for '{exam_id}'"
            raise ValueError(msg)
        return raw

    def public_exam_payload(self, exam_id: str) -> dict[str, object]:
        """Return client-safe Goethe Boss Exam prompts with ALL answer keys stripped."""
        raw = self._load_exam_raw(exam_id)
        return _extract_public_fields(raw)

    def _grade_writing(
        self,
        writing_de: str,
        required_words: list[str],
    ) -> tuple[float, list[str]]:
        feedback: list[str] = []
        verdict = detect_german_turn(writing_de)
        if not verdict.is_german:
            feedback.append("Schreiben blocked: response must be written in German.")
            return 0.0, feedback
        tokens = tokenize_german(writing_de)
        if len(tokens) < MIN_WRITING_WORDS:
            feedback.append(
                f"Schreiben too short ({len(tokens)} words); "
                f"write at least {MIN_WRITING_WORDS} German words."
            )
            return 0.0, feedback
        if not required_words:
            feedback.append("Schreiben passed: clean German paragraph.")
            return 1.0, feedback
        folded_tokens = {fold(tok) for tok in tokens}
        matched = sum(1 for target in required_words if fold(target) in folded_tokens)
        ratio = matched / len(required_words)
        if matched < len(required_words):
            missing = [w for w in required_words if fold(w) not in folded_tokens]
            feedback.append(f"Schreiben missed target words: {', '.join(missing)}")
        else:
            feedback.append("Schreiben passed: clean German paragraph with all target words.")
        return ratio, feedback

    def grade_submission(
        self,
        exam_id: str,
        answers: dict[str, object],
    ) -> tuple[bool, float, list[str]]:
        """Grade Hören, Lesen, and Schreiben deterministically on the server."""
        raw = self._load_exam_raw(exam_id)
        feedback: list[str] = []
        score = 0.0

        listen_ans = answers.get("listening_choice_index")
        if _is_exact_int(listen_ans, int(raw["listening_correct_index"])):
            score += SECTION_WEIGHT
            feedback.append("Hören passed: correct listening detail identified.")
        else:
            feedback.append("Hören missed: replay the voice note carefully.")

        read_ans = answers.get("reading_trap_index")
        if _is_exact_int(read_ans, int(raw["reading_trap_clause_index"])):
            score += SECTION_WEIGHT
            feedback.append("Lesen passed: caught the contract discrepancy.")
        else:
            feedback.append("Lesen missed: check the document clauses for the trap.")

        writing_text = str(answers.get("writing_paragraph_de", ""))
        req_words = [str(w) for w in raw.get("required_target_words", ())]
        write_ratio, write_fb = self._grade_writing(writing_text, req_words)
        score += SECTION_WEIGHT * write_ratio
        feedback.extend(write_fb)

        rounded = round(score, 4)
        passed = rounded >= PASSING_SCORE_THRESHOLD and write_ratio > 0.0
        return passed, rounded, feedback
