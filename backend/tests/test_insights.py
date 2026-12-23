"""Extra facts: saved when read, never repeated while unread ones are left."""

from __future__ import annotations

from dataclasses import replace
from datetime import UTC, datetime, timedelta
from pathlib import Path

from fastapi.testclient import TestClient

from backend.campaign import InsightCard
from backend.insights import InsightLibrary
from backend.seed_campaign import archive_record, mission_from_record
from backend.service import MissionService
from backend.store import Record, Store
from backend.web import create_app


def test_facts_are_saved_and_the_next_ones_are_new(isolated_chroma: Path) -> None:
    store = Store(isolated_chroma)
    client = TestClient(create_app(service=MissionService(store)))
    mission = client.get("/api/mission/A1-001").json()
    own = [*mission["playground"]["culture"], *mission["playground"]["psychology"]]
    for card in own:
        body = {**card, "mission_id": "A1-001"}
        assert client.post("/api/insights/seen", json=body).json() == {"saved": True}

    met = {card["title"] for card in own}
    for _ in range(5):
        daily = client.get("/api/daily", params={"mission_id": "A1-001"}).json()
        for kind in ("culture", "psychology"):
            card = daily[kind]
            assert card["title"] not in met
            met.add(card["title"])
            body = {"title": card["title"], "text_en": card["text_en"], "mission_id": "A1-001"}
            client.post("/api/insights/seen", json=body)

    made_up = {"title": "Invented", "text_en": "Not from the app."}
    assert client.post("/api/insights/seen", json=made_up).json() == {"saved": False}

    # The history is in the database, so a restart keeps it and still knows what is new.
    seen = MissionService(store).seen_insights()
    assert {row["title"] for row in seen} == met
    assert all(row["text_en"] for row in seen)


def test_when_everything_is_read_the_oldest_fact_returns(isolated_chroma: Path) -> None:
    store = Store(isolated_chroma)
    MissionService(store)
    library = InsightLibrary(store)
    start = datetime(2026, 1, 1, 12, 0, tzinfo=UTC)
    # Far from every mission in the map, so that nothing is kept back for later.
    pool = [f for f in library.facts if f.kind == "culture" and f.stands_alone]
    assert len(pool) > 50
    library.facts = pool[:3]
    first = library.suggest("culture", "", library.seen())
    assert first is not None
    library.mark_seen(first["title"], first["text_en"], "", start)
    for minute in (1, 2):
        card = library.suggest("culture", "", library.seen())
        assert card is not None
        assert card["title"] != first["title"]
        library.mark_seen(card["title"], card["text_en"], "", start + timedelta(minutes=minute))
    again = library.suggest("culture", "", library.seen())
    assert again is not None
    assert again["title"] == first["title"]


def test_facts_read_before_views_were_saved_are_added_once(isolated_chroma: Path) -> None:
    store = Store(isolated_chroma)
    service = MissionService(store)
    assert service.seen_insights() == []
    mission = service.open_mission_public("A1-002")
    playground = mission["playground"]
    assert isinstance(playground, dict)
    own = {card["title"] for card in (*playground["culture"], *playground["psychology"])}
    for _ in range(2):  # Every start checks again and never saves a fact twice.
        seen = MissionService(store).seen_insights()
        assert {row["title"] for row in seen} == own
        assert store.count("insight_views") == len(own)
        assert {row["mission_id"] for row in seen} == {"A1-002"}
    # The archive of a replaced story counts as well.
    old = store.get("story", ["mission:A1-002"])[0]
    changed = replace(mission_from_record(old), mission_id="A1-900")
    card = InsightCard(title="An older fact", text_en="It was on screen before the story changed.")
    changed = replace(changed, playground=replace(changed.playground, culture=(card,)))
    store.append("story_runs", archive_record(changed))
    assert "An older fact" in {row["title"] for row in MissionService(store).seen_insights()}


def test_older_story_records_that_are_no_missions_are_passed_over(isolated_chroma: Path) -> None:
    store = Store(isolated_chroma)
    store.put("story", [Record(id="day-01", document="Day 1", metadata={"kind": "day"})])
    client = TestClient(create_app(service=MissionService(store)))
    assert client.get("/api/mission/A1-001").status_code == 200
    assert client.get("/api/daily", params={"mission_id": "A1-001"}).json()["culture"]
