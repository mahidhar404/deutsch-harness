"""Facts about German culture and psychology: which ones exist, which were read, what comes next.

Every fact is stored with its mission in the `story` collection. Each time the learner sees one,
it is saved in the append-only `insight_views` collection. The next extra fact is always an unread
one, chosen because it is close to the mission or to something the learner has read. No AI is asked.
"""

from __future__ import annotations

import hashlib
import math
import re
import threading
from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from typing import Literal

from backend.campaign import InsightCard, MissionBlueprint
from backend.config import fold
from backend.seed_campaign import mission_from_record
from backend.store import Record, Store

InsightKind = Literal["culture", "psychology"]
VIEWS = "insight_views"
MIN_TOKEN = 4
RECENT_READS = 12
# The next missions show their own facts soon, so those are not given away here.
KEEP_FOR_LATER = 10
MIN_LINK = 0.16
# "Say his name" or "Herr Wagner" only makes sense inside the mission that the fact was written for.
_SOMEONE = re.compile(r"\b(he|him|his|she|her|Herr|Frau)\b")


@dataclass(frozen=True)
class Fact:
    """One fact with the mission it belongs to."""

    fact_id: str
    kind: InsightKind
    title: str
    text_en: str
    mission_id: str
    order: int
    tokens: frozenset[str]
    stands_alone: bool


@dataclass(frozen=True)
class SeenFact:
    """A fact the learner has read, in the words they read."""

    fact_id: str
    kind: str
    title: str
    text_en: str
    mission_id: str
    day: str
    seen_at: str


def _tokens(*texts: str) -> frozenset[str]:
    words = re.findall(r"\w+", fold(" ".join(texts)))
    return frozenset(w for w in words if len(w) >= MIN_TOKEN)


def _fact_id(title: str, text_en: str) -> str:
    return hashlib.sha256(f"{title}\n{text_en}".encode()).hexdigest()[:16]


def _facts_of(mission: MissionBlueprint) -> list[Fact]:
    groups: tuple[tuple[InsightKind, tuple[InsightCard, ...]], ...] = (
        ("culture", mission.playground.culture),
        ("psychology", mission.playground.psychology),
    )
    return [
        Fact(
            _fact_id(card.title, card.text_en),
            kind,
            card.title,
            card.text_en,
            mission.mission_id,
            mission.global_order,
            _tokens(card.title, card.text_en),
            not _SOMEONE.search(card.text_en) and mission.npc_name.split()[-1] not in card.text_en,
        )
        for kind, cards in groups
        for card in cards
    ]


class InsightLibrary:
    """Reads facts from the stored missions and remembers which ones the learner has seen."""

    def __init__(self, store: Store) -> None:
        self._store = store
        self._facts: dict[str, Fact] = {}
        self._topics: dict[str, tuple[int, frozenset[str]]] = {}
        self._weight: dict[str, float] = {}
        self._lock = threading.Lock()
        self.refresh()
        self._save_earlier_reads()

    @property
    def facts(self) -> list[Fact]:
        """Every fact in the stored missions."""
        return list(self._facts.values())

    @facts.setter
    def facts(self, facts: Sequence[Fact]) -> None:
        self._facts = {f.fact_id: f for f in facts}

    def _story_missions(self) -> list[Record]:
        """Older data also holds days, places and people of the first story in this collection."""
        return [rec for rec in self._store.list_records("story") if "payload" in rec.metadata]

    def refresh(self) -> None:
        """Read the missions again, for example after a new one was created."""
        self._facts, self._topics = {}, {}
        for rec in self._story_missions():
            mission = mission_from_record(rec)
            topic = _tokens(mission.title, mission.story_en, mission.place_en)
            self._topics[mission.mission_id] = (mission.global_order, topic)
            self._facts.update({fact.fact_id: fact for fact in _facts_of(mission)})
        spread = Counter(t for fact in self._facts.values() for t in fact.tokens)
        # A word that many facts share, such as "German", says little about what a fact is about.
        self._weight = {t: math.log(len(self._facts) / n) for t, n in spread.items() if n > 1}

    def _closeness(self, a: frozenset[str], b: frozenset[str]) -> float:
        """0 for nothing in common, 1 for the same words. Rare words count more."""
        size = self._size(a) * self._size(b)
        return sum(self._weight.get(t, 0.0) ** 2 for t in a & b) / size if size else 0.0

    def _size(self, tokens: frozenset[str]) -> float:
        return math.sqrt(sum(self._weight.get(t, 0.0) ** 2 for t in tokens))

    def mark_seen(self, title: str, text_en: str, mission_id: str, now: datetime) -> bool:
        """Save that a fact was on screen, once a day. False when the app has no such fact."""
        fact = self._facts.get(_fact_id(title, text_en))
        if fact is None:
            return False
        self._save(fact, mission_id or fact.mission_id, now)
        return True

    def _save(self, fact: Fact, mission_id: str, when: datetime) -> None:
        day = when.date().isoformat()
        record_id = f"seen:{fact.fact_id}:{day}"
        meta: dict[str, str | int | float | bool] = {
            "fact_id": fact.fact_id,
            "kind": fact.kind,
            "title": fact.title,
            "mission_id": mission_id,
            "day": day,
            "seen_at": when.isoformat(),
        }
        with self._lock:  # The page can report the same fact twice at once.
            if not self._store.get(VIEWS, [record_id]):
                self._store.append(
                    VIEWS, Record(id=record_id, document=fact.text_en, metadata=meta)
                )

    def _save_earlier_reads(self) -> None:
        """Save the facts of every mission that was opened, also in a version replaced since.

        This covers what was read before views were saved, and repairs a view that got lost.
        """
        known = {str(rec.metadata["fact_id"]) for rec in self._store.list_records(VIEWS)}
        opened = [
            rec
            for rec in self._store.list_records("story_runs")
            if "archived_mission_id" in rec.metadata  # The learner's own texts are here too.
        ]
        opened += [rec for rec in self._story_missions() if rec.metadata.get("first_viewed_at")]
        for rec in opened:
            mission = mission_from_record(rec)
            if not mission.first_viewed_at:
                continue
            when = datetime.fromisoformat(mission.first_viewed_at).astimezone()
            for fact in _facts_of(mission):
                if fact.fact_id not in known:
                    known.add(fact.fact_id)
                    self._save(fact, mission.mission_id, when)

    def seen(self) -> list[SeenFact]:
        """Every fact the learner has read, newest first, each one once."""
        rows = [
            SeenFact(
                fact_id=str(rec.metadata["fact_id"]),
                kind=str(rec.metadata["kind"]),
                title=str(rec.metadata["title"]),
                text_en=rec.document,
                mission_id=str(rec.metadata["mission_id"]),
                day=str(rec.metadata["day"]),
                seen_at=str(rec.metadata["seen_at"]),
            )
            for rec in self._store.list_records(VIEWS)
        ]
        newest: dict[str, SeenFact] = {}
        for row in sorted(rows, key=lambda r: r.seen_at, reverse=True):
            newest.setdefault(row.fact_id, row)
        return list(newest.values())

    def suggest(
        self, kind: InsightKind, mission_id: str, seen: Sequence[SeenFact]
    ) -> dict[str, str] | None:
        """The best unread fact, and the fact it goes with. When all are read, the oldest one."""
        order, topic = self._topics.get(mission_id, (0, frozenset[str]()))
        pool = [
            f
            for f in self._facts.values()
            if f.kind == kind
            and f.stands_alone
            and f.mission_id != mission_id
            and not 0 < f.order - order <= KEEP_FOR_LATER
        ]
        read_order = {row.fact_id: pos for pos, row in enumerate(seen)}
        # A fact whose wording was improved since is still the same fact to the learner.
        titles = {row.title for row in seen}
        unread = [f for f in pool if f.fact_id not in read_order and f.title not in titles]
        if not unread:
            if not pool:
                return None
            oldest = max(pool, key=lambda f: read_order.get(f.fact_id, 0))
            return {"title": oldest.title, "text_en": oldest.text_en, "goes_with": ""}
        reads = [(row.title, _tokens(row.title, row.text_en)) for row in seen[:RECENT_READS]]

        def score(fact: Fact) -> tuple[float, int]:
            linked = max((self._closeness(fact.tokens, t) for _, t in reads), default=0.0)
            return (linked + self._closeness(fact.tokens, topic), -fact.order)

        best = max(unread, key=score)
        link = max(reads, key=lambda r: self._closeness(best.tokens, r[1]), default=None)
        goes_with = link[0] if link and self._closeness(best.tokens, link[1]) >= MIN_LINK else ""
        return {"title": best.title, "text_en": best.text_en, "goes_with": goes_with}
