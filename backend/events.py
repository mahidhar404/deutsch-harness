"""Append-only SHA-256 hash-chained event log and deterministic 6-section ledger replay."""

from __future__ import annotations

import hashlib
import json
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from backend.fsrs import CardState, Rating, review_card
from backend.store import Record, Store

GENESIS_HASH = "GENESIS"

ALLOWED_EVENT_KINDS: frozenset[str] = frozenset(
    {
        "TurnLogged",
        "CorrectionLogged",
        "WordPracticed",
        "SkillArtifactCompleted",
        "MissionPassed",
        "BossExamPassed",
        "ToneMatched",
        "TipSpent",
    }
)


@dataclass(frozen=True)
class EventRecord:
    """Tamper-evident append-only learner event."""

    event_id: str
    seq: int
    ts: str
    kind: str
    payload: dict[str, Any]
    prev_hash: str
    record_hash: str


@dataclass(frozen=True)
class SkillLedger:
    """Deterministic projection of all 6 learner sections + FSRS-5 + campaign progress."""

    vocabulary: dict[str, CardState]
    grammar_stats: dict[str, dict[str, int]]
    listening_clips: tuple[str, ...]
    reading_docs: tuple[str, ...]
    writing_turns: int
    total_turns: int
    german_turn_rate: float
    paragraphs: tuple[str, ...]
    completed_missions: tuple[str, ...]
    passed_boss_exams: tuple[str, ...]
    tips_balance: int
    tone_matches: int


def compute_record_hash(
    seq: int,
    ts: str,
    kind: str,
    payload: dict[str, Any],
    prev_hash: str,
) -> str:
    """Compute canonical SHA-256 hash chaining this event to prev_hash."""
    canonical = json.dumps(
        {
            "seq": seq,
            "ts": ts,
            "kind": kind,
            "payload": payload,
            "prev_hash": prev_hash,
        },
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
    )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _parse_event_record(rec: Record) -> EventRecord | None:
    if "record_hash" not in rec.metadata:
        return None
    raw_payload = str(rec.metadata.get("payload", "{}"))
    payload = json.loads(raw_payload)
    return EventRecord(
        event_id=rec.id,
        seq=int(rec.metadata.get("seq", 0)),
        ts=str(rec.metadata.get("ts", "")),
        kind=str(rec.metadata.get("kind", "")),
        payload=payload if isinstance(payload, dict) else {},
        prev_hash=str(rec.metadata.get("prev_hash", "")),
        record_hash=str(rec.metadata.get("record_hash", "")),
    )


def _chained_events(store: Store) -> list[EventRecord]:
    parsed: list[EventRecord] = []
    for rec in store.list_records("events"):
        ev = _parse_event_record(rec)
        if ev is not None:
            parsed.append(ev)
    parsed.sort(key=lambda e: e.seq)
    return parsed


def list_events(store: Store) -> list[EventRecord]:
    """Every learner event in order, for read-only projections outside this module."""
    return _chained_events(store)


def append_event(
    store: Store,
    kind: str,
    payload: dict[str, Any],
    *,
    ts: str | None = None,
) -> EventRecord:
    """Append a SHA-256 hash-chained event strictly through Store.append()."""
    if kind not in ALLOWED_EVENT_KINDS:
        msg = f"Unsupported event kind: '{kind}'"
        raise ValueError(msg)

    existing = _chained_events(store)
    prev_hash = existing[-1].record_hash if existing else GENESIS_HASH
    seq = store.next_seq("events")
    timestamp = ts if ts is not None else datetime.now(tz=UTC).isoformat()
    record_hash = compute_record_hash(seq, timestamp, kind, payload, prev_hash)
    event_id = f"event:{seq:09d}"
    payload_json = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)

    rec = Record(
        id=event_id,
        document=f"{kind}:{payload_json}",
        metadata={
            "seq": seq,
            "ts": timestamp,
            "kind": kind,
            "payload": payload_json,
            "prev_hash": prev_hash,
            "record_hash": record_hash,
        },
    )
    store.append("events", rec)
    return EventRecord(
        event_id=event_id,
        seq=seq,
        ts=timestamp,
        kind=kind,
        payload=dict(payload),
        prev_hash=prev_hash,
        record_hash=record_hash,
    )


def verify_chain(records: Sequence[Record]) -> tuple[bool, str | None]:
    """Verify hash-chain integrity across all hash-chained events; detects 1-field tampering."""
    events: list[EventRecord] = []
    for rec in records:
        if "record_hash" not in rec.metadata:
            continue
        try:
            ev = _parse_event_record(rec)
        except json.JSONDecodeError as exc:
            return False, f"Corrupt JSON payload in {rec.id}: {exc.msg}"
        if ev is not None:
            events.append(ev)
    events.sort(key=lambda e: e.seq)

    expected_prev = GENESIS_HASH
    last_seq = 0
    for ev in events:
        if ev.seq <= last_seq:
            return False, f"Non-monotonic seq {ev.seq} after {last_seq} at {ev.event_id}"
        if ev.prev_hash != expected_prev:
            return False, f"Broken prev_hash at {ev.event_id}: expected {expected_prev}"
        recomputed = compute_record_hash(ev.seq, ev.ts, ev.kind, ev.payload, ev.prev_hash)
        if recomputed != ev.record_hash:
            return False, f"Tampered payload or metadata detected at {ev.event_id}"
        expected_prev = ev.record_hash
        last_seq = ev.seq
    return True, None


def _parse_ts(ts: str) -> datetime:
    try:
        dt = datetime.fromisoformat(ts)
        return dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)
    except ValueError:
        return datetime.now(tz=UTC)


def _apply_turn(ev: EventRecord, state: dict[str, Any]) -> None:
    state["total_turns"] += 1
    if bool(ev.payload.get("is_german", False)):
        state["writing_turns"] += 1
        if str(ev.payload.get("status", "")) == "green":
            state["tips"] += int(ev.payload.get("tips_earned", 5))


def _apply_artifact(ev: EventRecord, state: dict[str, Any]) -> None:
    skill = str(ev.payload.get("skill", ""))
    artifact_id = str(ev.payload.get("artifact_id", ""))
    if not artifact_id:
        return
    if skill == "listening" and artifact_id not in state["listening"]:
        state["listening"].append(artifact_id)
    elif skill == "reading" and artifact_id not in state["reading"]:
        state["reading"].append(artifact_id)
    elif skill == "paragraph" and artifact_id not in state["paragraphs"]:
        state["paragraphs"].append(artifact_id)


def _apply_word(ev: EventRecord, state: dict[str, Any]) -> None:
    word_id = str(ev.payload.get("item_id", ""))
    if not word_id:
        return
    rating = Rating(int(ev.payload.get("rating", int(Rating.GOOD))))
    prev = state["vocab"].get(word_id, CardState(item_id=word_id))
    state["vocab"][word_id] = review_card(prev, rating, _parse_ts(ev.ts))


def _apply_correction(ev: EventRecord, state: dict[str, Any]) -> None:
    rule_id = str(ev.payload.get("rule_id", "OTHER"))
    bucket = state["grammar"].setdefault(rule_id, {"clean": 0, "corrected": 0})
    bucket["clean" if bool(ev.payload.get("clean", False)) else "corrected"] += 1


def _apply_tone(ev: EventRecord, state: dict[str, Any]) -> None:
    state["tone_matches"] += 1
    state["tips"] += int(ev.payload.get("bonus_tips", 10))


def _apply_tip_spent(ev: EventRecord, state: dict[str, Any]) -> None:
    state["tips"] = max(0, state["tips"] - int(ev.payload.get("cost", 10)))


def _apply_mission_passed(ev: EventRecord, state: dict[str, Any]) -> None:
    mid = str(ev.payload.get("mission_id", ""))
    if mid and mid not in state["missions"]:
        state["missions"].append(mid)


def _apply_boss_passed(ev: EventRecord, state: dict[str, Any]) -> None:
    eid = str(ev.payload.get("exam_id", ""))
    if eid and eid not in state["boss_exams"]:
        state["boss_exams"].append(eid)


_EVENT_HANDLERS = {
    "TurnLogged": _apply_turn,
    "WordPracticed": _apply_word,
    "CorrectionLogged": _apply_correction,
    "SkillArtifactCompleted": _apply_artifact,
    "ToneMatched": _apply_tone,
    "TipSpent": _apply_tip_spent,
    "MissionPassed": _apply_mission_passed,
    "BossExamPassed": _apply_boss_passed,
}


def _apply_event(ev: EventRecord, state: dict[str, Any]) -> None:
    handler = _EVENT_HANDLERS.get(ev.kind)
    if handler is not None:
        handler(ev, state)


def project_events(events: Sequence[EventRecord]) -> SkillLedger:
    """Pure deterministic fold from ordered EventRecords to the 6-section SkillLedger."""
    state: dict[str, Any] = {
        "vocab": {},
        "grammar": {},
        "listening": [],
        "reading": [],
        "paragraphs": [],
        "missions": [],
        "boss_exams": [],
        "writing_turns": 0,
        "total_turns": 0,
        "tips": 10,
        "tone_matches": 0,
    }
    for ev in sorted(events, key=lambda e: e.seq):
        _apply_event(ev, state)

    total = int(state["total_turns"])
    writing = int(state["writing_turns"])
    rate = round(writing / total, 4) if total > 0 else 1.0
    return SkillLedger(
        vocabulary=dict(state["vocab"]),
        grammar_stats={k: dict(v) for k, v in state["grammar"].items()},
        listening_clips=tuple(state["listening"]),
        reading_docs=tuple(state["reading"]),
        writing_turns=writing,
        total_turns=total,
        german_turn_rate=rate,
        paragraphs=tuple(state["paragraphs"]),
        completed_missions=tuple(state["missions"]),
        passed_boss_exams=tuple(state["boss_exams"]),
        tips_balance=int(state["tips"]),
        tone_matches=int(state["tone_matches"]),
    )


def replay_ledger(store: Store) -> SkillLedger:
    """Verify hash-chain integrity and replay the entire 6-section ledger from Store."""
    raw = store.list_records("events")
    ok, reason = verify_chain(raw)
    if not ok:
        msg = f"Event log integrity failure: {reason}"
        raise ValueError(msg)
    return project_events(_chained_events(store))
