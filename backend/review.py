"""Everything a learner can look at again: words, tricks, listening, reading, writing, and texts."""

from __future__ import annotations

import json
from collections.abc import Iterable, Sequence
from datetime import datetime

from backend.campaign import MissionBlueprint, PuzzleTrickCard, WordTrainingCard
from backend.events import EventRecord, SkillLedger
from backend.fsrs import retrievability
from backend.goals import SavedTurn, saved_turn
from backend.interfaces import LedgerRevisionItem, RevisionCategory
from backend.seed_campaign import mission_from_record
from backend.store import Record, Store

NEW_ITEM_RECALL = 0.5
MIN_TURN_WORDS = 3
SECONDS_PER_DAY = 86400.0


class ReviewCollector:
    """Builds review items for one ledger state, so every counter matches its list."""

    def __init__(self, store: Store, ledger: SkillLedger, events: Sequence[EventRecord]) -> None:
        self._store = store
        self._ledger = ledger
        self._events = events

    def missions(self) -> list[MissionBlueprint]:
        """Missions the learner passed or talked in, in the version they really played."""
        passed: dict[str, set[str]] = {}
        for ev in self._events:
            mission_id = str(ev.payload.get("mission_id", ""))
            talked = ev.kind == "TurnLogged" and bool(ev.payload.get("goals"))
            if mission_id and (ev.kind == "MissionPassed" or talked):
                passed.setdefault(mission_id, set()).add(str(ev.payload.get("content_hash", "")))
        archived = self._archived()
        current = {
            rec.metadata["mission_id"]: mission_from_record(rec)
            for rec in self._store.get("story", [f"mission:{mid}" for mid in passed])
        }
        played: list[MissionBlueprint] = []
        for mission_id, hashes in passed.items():
            old = archived.get(mission_id, [])
            versions = [*old, *([current[mission_id]] if mission_id in current else [])]
            # Events from before stories were versioned carry no hash: they belong to the oldest.
            played.extend(
                m
                for pos, m in enumerate(versions)
                if m.content_hash in hashes or ("" in hashes and pos == 0)
            )
        return played

    def _archived(self) -> dict[str, list[MissionBlueprint]]:
        found: dict[str, list[MissionBlueprint]] = {}
        for rec in self._store.list_records("story_runs"):
            mission_id = str(rec.metadata.get("archived_mission_id", ""))
            if mission_id:
                found.setdefault(mission_id, []).append(mission_from_record(rec))
        return found

    def mission_names(self) -> list[dict[str, str]]:
        """The missions with something to review, newest first, each one once."""
        rows = {
            m.mission_id: {
                "mission_id": m.mission_id,
                "cefr": m.cefr,
                "title": m.title,
                "title_de": m.title_de,
            }
            for m in reversed(self.missions())
        }
        return list(rows.values())

    def items(self, now: datetime, mission_id: str = "") -> list[LedgerRevisionItem]:
        """The review items of one mission, or of all, newest mission first, each id once."""
        runs = [r for r in self._store.list_records("story_runs") if "mission_id" in r.metadata]
        unique: dict[str, LedgerRevisionItem] = {}
        for mission in reversed(self.missions()):
            if mission_id and mission.mission_id != mission_id:
                continue
            for item in self._mission_items(mission, runs, now):
                unique.setdefault(item.item_id, item)
        return list(unique.values())

    def _mission_items(
        self,
        mission: MissionBlueprint,
        runs: Sequence[Record],
        now: datetime,
    ) -> Iterable[LedgerRevisionItem]:
        for card in mission.playground.word_cards:
            yield self._word(mission, card, now)
        for trick in mission.playground.puzzle_tricks:
            yield self._trick(mission, trick, now)
        yield from self._listening(mission, now)
        yield self._reading(mission, now)
        for ev in self._events:
            if ev.kind == "TurnLogged" and ev.payload.get("mission_id") == mission.mission_id:
                turn = saved_turn(ev)
                same = ev.payload.get("content_hash") == mission.content_hash
                if same and len(turn.text_de.split()) >= MIN_TURN_WORDS and turn.status != "rose":
                    yield self._message(mission, ev.event_id, turn, now)
        yield from self._texts(mission, runs, now)

    def _item(  # noqa: PLR0913 - one place that fills the shared fields of every item
        self,
        mission: MissionBlueprint,
        item_id: str,
        category: RevisionCategory,
        now: datetime,
        *,
        de: str,
        en: str,
        note_en: str = "",
        lines: tuple[tuple[str, str], ...] = (),
        emoji: str = "",
        audio_clip_id: str | None = None,
    ) -> LedgerRevisionItem:
        state = self._ledger.vocabulary.get(item_id)
        recall = NEW_ITEM_RECALL
        if state and state.last_review:
            days = max(0.0, (now - state.last_review).total_seconds() / SECONDS_PER_DAY)
            recall = round(retrievability(state.stability, days), 3)
        return LedgerRevisionItem(
            item_id=item_id,
            category=category,
            cefr=mission.cefr,
            german_text=de,
            english_summary=en,
            fsrs_recall_prob=recall,
            due_iso=state.due.isoformat() if state and state.due else None,
            audio_clip_id=audio_clip_id,
            note_en=note_en,
            lines=lines,
            emoji=emoji,
            mission_id=mission.mission_id,
            mission_title=mission.title,
        )

    def _word(
        self, mission: MissionBlueprint, card: WordTrainingCard, now: datetime
    ) -> LedgerRevisionItem:
        return self._item(
            mission,
            card.word_id,
            "word",
            now,
            de=card.german_word,
            en=card.english_meaning,
            lines=((card.context_sentence_de, card.context_sentence_en),),
            emoji=card.emoji,
            audio_clip_id=card.audio_clip_id,
        )

    def _trick(
        self, mission: MissionBlueprint, trick: PuzzleTrickCard, now: datetime
    ) -> LedgerRevisionItem:
        return self._item(
            mission,
            trick.trick_id,
            "trick",
            now,
            de=f"{trick.trigger_phrase} → {trick.snapped_phrase}",
            en=trick.snapped_phrase_en or trick.learner_analogy_en,
            note_en=trick.learner_analogy_en,
            lines=((trick.good_example_de, trick.good_example_en),),
        )

    def _listening(self, mission: MissionBlueprint, now: datetime) -> Iterable[LedgerRevisionItem]:
        pg, seal = mission.playground, mission.seal_the_deal
        if pg.rejected_applicant_voicemail_de:
            yield self._item(
                mission,
                f"voicemail:{mission.mission_id}",
                "listening",
                now,
                de=pg.rejected_applicant_voicemail_de,
                en=pg.rejected_applicant_voicemail_en,
            )
        yield self._item(
            mission,
            f"listen:{mission.mission_id}",
            "listening",
            now,
            de=seal.listening_voice_note_de,
            en=seal.listening_voice_note_en or seal.listening_question_en,
        )

    def _reading(self, mission: MissionBlueprint, now: datetime) -> LedgerRevisionItem:
        seal = mission.seal_the_deal
        english = seal.reading_clauses_en or tuple("" for _ in seal.reading_clauses_de)
        return self._item(
            mission,
            f"read:{mission.mission_id}",
            "reading",
            now,
            de=seal.reading_doc_title,
            en=seal.reading_doc_title_en or mission.title,
            lines=tuple(zip(seal.reading_clauses_de, english, strict=False)),
        )

    def _message(
        self, mission: MissionBlueprint, event_id: str, turn: SavedTurn, now: datetime
    ) -> LedgerRevisionItem:
        fixed = ((turn.correction_de, "Better this way"),) if turn.correction_de else ()
        return self._item(
            mission,
            f"write:{event_id}",
            "writing",
            now,
            de=turn.text_de,
            en=turn.text_en or f"What you told {mission.npc_name}",
            note_en=turn.why_en if turn.correction_de else "",
            lines=(*fixed, (turn.npc_de, turn.npc_en)) if turn.npc_de else fixed,
        )

    def _texts(
        self, mission: MissionBlueprint, runs: Sequence[Record], now: datetime
    ) -> Iterable[LedgerRevisionItem]:
        for rec in runs:
            if rec.metadata["mission_id"] != mission.mission_id:
                continue
            payload = json.loads(str(rec.metadata.get("payload", "{}")))
            text = str(payload.get("paragraph_de", "")).strip()
            if (
                not text
                or payload.get("content_hash", mission.content_hash) != mission.content_hash
            ):
                continue
            better = str(payload.get("corrected_de") or "")
            fixed = ((better, str(payload.get("corrected_en") or "")),) if better else ()
            yield self._item(
                mission,
                f"para:{rec.id}",
                "paragraph",
                now,
                de=text,
                en=str(payload.get("paragraph_en") or mission.seal_the_deal.writing_prompt_en),
                note_en=str(payload.get("feedback_en") or ""),
                lines=fixed,
            )


def count_by_category(items: Iterable[LedgerRevisionItem]) -> dict[str, int]:
    counts: dict[str, int] = {}
    for item in items:
        counts[item.category] = counts.get(item.category, 0) + 1
    return counts
