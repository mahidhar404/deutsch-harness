"""Phase 2: Deterministic A1-C2 Mission Unlock Planner, Difficulty Thermostat & Navigator.

Enforces:
- Strict sequential Core #1-50 progression per CEFR band.
- Every 5th mission is a mandatory Goethe-format Boss Exam gate (e.g. A1-006 blocked until
  A1-005 Boss Exam is in `ledger.passed_boss_exams`).
- Band N+1 (`A2`..`C2`) AND Band N Revision Track (`#51-100`) unlock ONLY after Band N
  Mission `#50` Boss Exam passes.
"""

from __future__ import annotations

import json
from collections.abc import Mapping
from dataclasses import replace
from datetime import UTC, datetime

from backend.campaign import (
    CefrBand,
    MissionHistorySummary,
    MissionTrack,
    TrainingPlaygroundPacket,
)
from backend.events import SkillLedger
from backend.fsrs import due_items, retrievability
from backend.seed_campaign import (
    BOSS_EXAM_INTERVAL,
    CEFR_BANDS,
    CORE_MISSIONS_PER_BAND,
    MISSIONS_PER_BAND,
    mission_from_record,
)
from backend.store import Record, Store


def _boss_id(band: CefrBand, idx: int) -> str:
    return f"{band}-{idx:03d}"


def _band_boss_gate_cleared(
    band: CefrBand,
    target_index: int,
    passed_bosses: frozenset[str],
) -> bool:
    """Verify every Boss Exam strictly before `target_index` in `band` has passed."""
    for boss_idx in range(BOSS_EXAM_INTERVAL, target_index, BOSS_EXAM_INTERVAL):
        if _boss_id(band, boss_idx) not in passed_bosses:
            return False
    return True


def _is_boss_cleared(mission_id: str, passed_bosses: frozenset[str]) -> bool:
    return mission_id in passed_bosses or f"boss:{mission_id}" in passed_bosses


def _normalize_boss_ids(passed_bosses: tuple[str, ...]) -> frozenset[str]:
    normalized: set[str] = set()
    for raw in passed_bosses:
        normalized.add(raw)
        if raw.startswith("boss:"):
            normalized.add(raw.removeprefix("boss:"))
    return frozenset(normalized)


class MissionPlanner:
    """Deterministic A1-C2 unlock gate, difficulty thermostat & FSRS-aware playground builder."""

    def __init__(self, store: Store, lengths: Mapping[str, int] | None = None) -> None:
        self._store = store
        self._lengths = lengths or {}

    def story_length(self, band: CefrBand) -> int:
        """How many missions the main story of a level has. Some levels are shorter than 50."""
        return self._lengths.get(band, CORE_MISSIONS_PER_BAND)

    def _band_finished(self, band: CefrBand, ledger: SkillLedger) -> bool:
        last = self.story_length(band)
        if last == 0:
            return False
        if last % BOSS_EXAM_INTERVAL == 0:
            passed_bosses = _normalize_boss_ids(ledger.passed_boss_exams)
            return _is_boss_cleared(f"{band}-{last:03d}", passed_bosses)
        return f"{band}-{last:03d}" in ledger.completed_missions

    def is_band_unlocked(self, band: CefrBand, ledger: SkillLedger) -> bool:
        """A1 is always unlocked; A2..C2 require finishing the previous band's story."""
        pos = CEFR_BANDS.index(band)
        if pos == 0:
            return True
        return self._band_finished(CEFR_BANDS[pos - 1], ledger)

    def is_revision_track_unlocked(self, band: CefrBand, ledger: SkillLedger) -> bool:
        """Revision missions (#51-100) unlock once a band's story is finished."""
        return self._band_finished(band, ledger)

    def _is_core_mission_unlocked(
        self,
        band: CefrBand,
        idx: int,
        completed: frozenset[str],
        passed_bosses: frozenset[str],
    ) -> bool:
        if idx == 1:
            return True
        prev_id = f"{band}-{idx - 1:03d}"
        if prev_id not in completed:
            return False
        return _band_boss_gate_cleared(band, idx, passed_bosses)

    def unlocked_missions(self, ledger: SkillLedger) -> list[str]:
        """Return every mission ID currently unlocked for the learner (zero future spoilers)."""
        completed = frozenset(ledger.completed_missions)
        passed_bosses = _normalize_boss_ids(ledger.passed_boss_exams)
        unlocked: list[str] = []

        for band in CEFR_BANDS:
            if not self.is_band_unlocked(band, ledger):
                break
            for idx in range(1, self.story_length(band) + 1):
                mid = f"{band}-{idx:03d}"
                if mid in completed or self._is_core_mission_unlocked(
                    band, idx, completed, passed_bosses
                ):
                    unlocked.append(mid)
            if self.is_revision_track_unlocked(band, ledger):
                for idx in range(CORE_MISSIONS_PER_BAND + 1, MISSIONS_PER_BAND + 1):
                    unlocked.append(f"{band}-{idx:03d}")
        return unlocked

    def next_recommended_mission(self, ledger: SkillLedger) -> str:
        """Return earliest uncompleted unlocked Core mission across bands, else the last one."""
        completed = frozenset(ledger.completed_missions)
        unlocked = self.unlocked_missions(ledger)
        for mid in unlocked:
            idx = int(mid.split("-")[1])
            if idx <= CORE_MISSIONS_PER_BAND and mid not in completed:
                return mid
        # The app hides side missions until they have stories of their own, so none is suggested.
        core = [m for m in unlocked if int(m.split("-")[1]) <= CORE_MISSIONS_PER_BAND]
        return core[-1] if core else "A1-001"

    def difficulty_tier(self, ledger: SkillLedger) -> CefrBand:
        """Invisible Difficulty Thermostat computing active target CEFR band from mastery."""
        highest: CefrBand = "A1"
        for band in CEFR_BANDS:
            if not self.is_band_unlocked(band, ledger):
                break
            highest = band
        return highest

    def build_playground(
        self,
        mission_id: str,
        ledger: SkillLedger,
    ) -> TrainingPlaygroundPacket:
        """Load mission playground and prioritize FSRS-due words first for active retention."""
        recs = self._store.get("story", [f"mission:{mission_id}"])
        if not recs:
            msg = f"Mission '{mission_id}' not found in store"
            raise KeyError(msg)
        mission = mission_from_record(recs[0])
        due_set = set(due_items(ledger.vocabulary, datetime.now(UTC)))
        ordered_cards = tuple(
            sorted(
                mission.playground.word_cards,
                key=lambda card: (0 if card.word_id in due_set else 1, card.word_id),
            )
        )
        return replace(mission.playground, word_cards=ordered_cards)


def card_details(rec: Record | None) -> dict[str, str]:
    """The story details a mission card on the map shows, read from the stored mission."""
    if rec is None:
        return {}
    raw = json.loads(str(rec.metadata["payload"]))
    words = raw["playground"]["word_cards"]
    keys = ("title_de", "city", "place_en", "scene_key", "npc_name", "npc_gender", "story_en")
    return {
        **{key: str(raw.get(key, "")) for key in keys},
        "chapter": str(raw.get("arc_name", "")),
        "emoji": str(words[0].get("emoji", "")) if words else "",
    }


class MissionNavigator:
    """Top-bar mission switcher allowing forward play & revisiting completed missions."""

    def __init__(self, store: Store, planner: MissionPlanner) -> None:
        self._store = store
        self._planner = planner

    def _band_recall_pct(self, ledger: SkillLedger) -> float | None:
        if not ledger.vocabulary:
            return None
        now = datetime.now(UTC)
        scores: list[float] = []
        for card in ledger.vocabulary.values():
            if card.last_review is None:
                scores.append(0.0)
            else:
                elapsed = max(0.0, (now - card.last_review).total_seconds() / 86400.0)
                scores.append(retrievability(card.stability, elapsed))
        return round(sum(scores) / len(scores), 4)

    def list_band_missions(
        self,
        band: CefrBand,
        track: MissionTrack,
        ledger: SkillLedger,
    ) -> list[MissionHistorySummary]:
        """List all missions for `(band, track)` with honest lock/completion status."""
        unlocked = frozenset(self._planner.unlocked_missions(ledger))
        completed = frozenset(ledger.completed_missions)
        passed_bosses = _normalize_boss_ids(ledger.passed_boss_exams)
        recall_pct = self._band_recall_pct(ledger)
        start_idx = 1 if track == "core_sequential" else CORE_MISSIONS_PER_BAND + 1
        core_end = self._planner.story_length(band)
        end_idx = core_end if track == "core_sequential" else MISSIONS_PER_BAND

        mission_ids = [f"{band}-{idx:03d}" for idx in range(start_idx, end_idx + 1)]
        records_by_id = {
            str(rec.metadata.get("mission_id", "")): rec
            for rec in self._store.get("story", [f"mission:{mid}" for mid in mission_ids])
        }

        rows: list[MissionHistorySummary] = []
        for idx, mid in zip(range(start_idx, end_idx + 1), mission_ids, strict=True):
            rec = records_by_id.get(mid)
            title = str(rec.metadata.get("title", mid)) if rec else mid
            is_boss = idx % BOSS_EXAM_INTERVAL == 0
            boss_done = (not is_boss) or _is_boss_cleared(mid, passed_bosses)
            if mid in completed and boss_done:
                status = "completed"
                runs = 1
            elif mid in unlocked:
                status = "boss_exam" if is_boss else "unlocked"
                runs = 0
            else:
                status = "locked"
                runs = 0
            rows.append(
                MissionHistorySummary(
                    mission_id=mid,
                    cefr=band,
                    band_index=idx,
                    track=track,
                    title=title,
                    status=status,
                    fsrs_recall_pct=recall_pct if status == "completed" else None,
                    completed_runs=runs,
                    **card_details(rec),  # pyright: ignore[reportArgumentType]
                )
            )
        return rows

    def reopen_mission_history(self, store: Store, mission_id: str) -> list[dict[str, object]]:
        """Return past completed transcripts from append-only `story_runs` for `mission_id`."""
        runs: list[dict[str, object]] = []
        for rec in store.list_records("story_runs"):
            if str(rec.metadata.get("mission_id", "")) != mission_id:
                continue
            raw_payload = rec.metadata.get("payload")
            if isinstance(raw_payload, str):
                parsed = json.loads(raw_payload)
                if isinstance(parsed, dict):
                    runs.append(parsed)
                    continue
            runs.append({"id": rec.id, "document": rec.document, **rec.metadata})
        return runs
