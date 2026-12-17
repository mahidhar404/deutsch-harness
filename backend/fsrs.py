"""Pure FSRS-5 spaced-repetition scheduling math (zero I/O, deterministic)."""

from __future__ import annotations

import math
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import IntEnum

# Official FSRS-5 default 19 parameters.
FSRS5_WEIGHTS: tuple[float, ...] = (
    0.40255,
    1.18385,
    3.173,
    15.69105,
    7.1949,
    0.5345,
    1.4604,
    0.0046,
    1.54575,
    0.1192,
    1.01925,
    1.9395,
    0.11,
    0.29605,
    2.2698,
    0.2315,
    2.9898,
    0.51655,
    0.6621,
)

DECAY = -0.5
FACTOR = 19.0 / 81.0
MIN_DIFFICULTY = 1.0
MAX_DIFFICULTY = 10.0
MIN_STABILITY = 0.01
MIN_DESIRED_RETENTION = 0.5
MAX_DESIRED_RETENTION = 1.0


class Rating(IntEnum):
    """Learner recall quality ratings."""

    AGAIN = 1
    HARD = 2
    GOOD = 3
    EASY = 4


@dataclass(frozen=True)
class CardState:
    """Immutable FSRS-5 scheduling state for a single vocab word or grammar rule."""

    item_id: str
    stability: float = 0.0
    difficulty: float = 5.0
    reps: int = 0
    lapses: int = 0
    last_review: datetime | None = None
    due: datetime | None = None


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def retrievability(stability: float, elapsed_days: float) -> float:
    """Compute honest FSRS-5 recall probability R(t, S) in [0.0, 1.0]."""
    if stability <= 0.0:
        return 0.0
    days = max(0.0, elapsed_days)
    return float((1.0 + FACTOR * days / stability) ** DECAY)


def next_interval_days(stability: float, desired_retention: float = 0.9) -> int:
    """Convert stability S and target retention R into integer review interval in days."""
    if not (MIN_DESIRED_RETENTION <= desired_retention < MAX_DESIRED_RETENTION):
        msg = f"desired_retention must be in [0.5, 1.0), got {desired_retention}"
        raise ValueError(msg)
    raw = (stability / FACTOR) * (desired_retention ** (1.0 / DECAY) - 1.0)
    return max(1, round(raw))


def _initial_difficulty(rating: Rating) -> float:
    w = FSRS5_WEIGHTS
    d0 = w[4] - math.exp(w[5] * (int(rating) - 1)) + 1.0
    return _clamp(d0, MIN_DIFFICULTY, MAX_DIFFICULTY)


def _next_difficulty(difficulty: float, rating: Rating) -> float:
    w = FSRS5_WEIGHTS
    delta = -w[6] * (int(rating) - 3)
    damped = difficulty + delta * ((10.0 - difficulty) / 9.0)
    reverted = w[7] * _initial_difficulty(Rating.EASY) + (1.0 - w[7]) * damped
    return _clamp(reverted, MIN_DIFFICULTY, MAX_DIFFICULTY)


def _next_recall_stability(d: float, s: float, r: float, rating: Rating) -> float:
    w = FSRS5_WEIGHTS
    hard_penalty = w[15] if rating == Rating.HARD else 1.0
    easy_bonus = w[16] if rating == Rating.EASY else 1.0
    gain = (
        math.exp(w[8])
        * (11.0 - d)
        * (s ** -w[9])
        * (math.exp(w[10] * (1.0 - r)) - 1.0)
        * hard_penalty
        * easy_bonus
    )
    return max(MIN_STABILITY, s * (1.0 + gain))


def _next_forget_stability(d: float, s: float, r: float) -> float:
    w = FSRS5_WEIGHTS
    val = w[11] * (d ** -w[12]) * ((s + 1.0) ** w[13] - 1.0) * math.exp(w[14] * (1.0 - r))
    return max(MIN_STABILITY, min(val, s))


def review_card(
    state: CardState,
    rating: Rating,
    now: datetime,
    *,
    desired_retention: float = 0.9,
) -> CardState:
    """Advance a card's FSRS-5 state deterministically for a single review."""
    if state.reps == 0 or state.last_review is None:
        new_s = max(MIN_STABILITY, FSRS5_WEIGHTS[int(rating) - 1])
        new_d = _initial_difficulty(rating)
        lapses = state.lapses + (1 if rating == Rating.AGAIN else 0)
    else:
        elapsed = max(0.0, (now - state.last_review).total_seconds() / 86400.0)
        r = retrievability(state.stability, elapsed)
        new_d = _next_difficulty(state.difficulty, rating)
        if rating == Rating.AGAIN:
            new_s = _next_forget_stability(new_d, state.stability, r)
            lapses = state.lapses + 1
        else:
            new_s = _next_recall_stability(new_d, state.stability, r, rating)
            lapses = state.lapses

    if rating == Rating.AGAIN:
        next_due = now + timedelta(minutes=10)
    else:
        days = next_interval_days(new_s, desired_retention=desired_retention)
        next_due = now + timedelta(days=days)

    return CardState(
        item_id=state.item_id,
        stability=round(new_s, 6),
        difficulty=round(new_d, 6),
        reps=state.reps + 1,
        lapses=lapses,
        last_review=now,
        due=next_due,
    )


def is_due(state: CardState, now: datetime) -> bool:
    """Return True when an item has never been scheduled or its due time has passed."""
    return state.due is None or state.due <= now


def due_items(states: Mapping[str, CardState], now: datetime, *, limit: int = 10) -> list[str]:
    """Return due item IDs ordered from lowest retrievability (most urgent) first."""
    scored: list[tuple[float, str]] = []
    for item_id, state in states.items():
        if not is_due(state, now):
            continue
        if state.last_review is None:
            r = 0.0
        else:
            elapsed = max(0.0, (now - state.last_review).total_seconds() / 86400.0)
            r = retrievability(state.stability, elapsed)
        scored.append((r, item_id))
    scored.sort(key=lambda pair: (pair[0], pair[1]))
    return [item_id for _, item_id in scored[: max(0, limit)]]
