"""Deterministic unit tests for pure FSRS-5 scheduling math."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest

from backend.fsrs import (
    CardState,
    Rating,
    due_items,
    is_due,
    next_interval_days,
    retrievability,
    review_card,
)


def test_retrievability_decays_monotonically() -> None:
    assert retrievability(0.0, 1.0) == 0.0
    r0 = retrievability(5.0, 0.0)
    r3 = retrievability(5.0, 3.0)
    r10 = retrievability(5.0, 10.0)
    assert r0 == pytest.approx(1.0)
    assert 0.0 < r10 < r3 < r0


def test_review_card_progression_and_lapse() -> None:
    t0 = datetime(2026, 1, 1, 9, 0, tzinfo=UTC)
    card = CardState(item_id="word:kaution")
    assert is_due(card, t0)

    c1 = review_card(card, Rating.GOOD, t0)
    assert c1.reps == 1
    assert c1.lapses == 0
    assert c1.stability > 1.0
    assert c1.due is not None
    assert c1.due > t0

    t1 = t0 + timedelta(days=4)
    c2 = review_card(c1, Rating.EASY, t1)
    assert c2.reps == 2
    assert c2.stability > c1.stability
    assert 1.0 <= c2.difficulty <= 10.0

    # Forgetting reduces stability and increments lapses, scheduling immediate 10m retry
    t2 = t1 + timedelta(days=10)
    c3 = review_card(c2, Rating.AGAIN, t2)
    assert c3.lapses == 1
    assert c3.stability <= c2.stability
    assert c3.due == t2 + timedelta(minutes=10)


def test_due_items_orders_most_urgent_first() -> None:
    t0 = datetime(2026, 1, 1, 9, 0, tzinfo=UTC)
    weak = review_card(CardState(item_id="w:weak"), Rating.HARD, t0)
    strong = review_card(CardState(item_id="w:strong"), Rating.EASY, t0)
    never = CardState(item_id="w:new")

    check_time = t0 + timedelta(days=30)
    ordered = due_items({"w:strong": strong, "w:weak": weak, "w:new": never}, check_time, limit=3)
    assert ordered[0] == "w:new"
    assert ordered[1] == "w:weak"
    assert ordered[2] == "w:strong"


def test_next_interval_days_validates_retention_range() -> None:
    assert next_interval_days(5.0, desired_retention=0.9) >= 1
    with pytest.raises(ValueError, match="desired_retention"):
        next_interval_days(5.0, desired_retention=1.0)
