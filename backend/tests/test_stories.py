"""Every written story must meet the format before it can reach a learner."""

from __future__ import annotations

import copy
from pathlib import Path

import pytest

from backend.seed_campaign import (
    CEFR_BANDS,
    MISSIONS_PER_BAND,
    build_campaign_mission,
    has_forbidden_jargon,
    mission_from_record,
    mission_to_record,
)
from backend.seed_campaign import _mission_learner_texts as learner_texts
from backend.service import MissionService
from backend.store import Store
from backend.stories import check_story, load_stories, stems_hit

STORIES = load_stories()


@pytest.mark.parametrize("mission_id", sorted(STORIES))
def test_story_is_complete_and_playable(mission_id: str) -> None:
    raw = STORIES[mission_id]
    assert check_story(raw) == []
    band, number = mission_id.split("-")
    mission = build_campaign_mission(raw["cefr"], int(number), STORIES)
    assert mission.cefr == band
    assert mission_from_record(mission_to_record(mission)) == mission
    assert [t for t in learner_texts(mission) if has_forbidden_jargon(t)] == []


def test_titles_never_repeat() -> None:
    titles = [
        build_campaign_mission(band, idx, STORIES).title.casefold()
        for band in CEFR_BANDS
        for idx in range(1, MISSIONS_PER_BAND + 1)
    ]
    assert len(set(titles)) == len(titles)


def test_a_german_line_without_english_is_refused() -> None:
    raw = copy.deepcopy(STORIES["A1-001"])
    raw["words"][0]["sentence"]["en"] = " "
    assert any("sentence.en is empty" in e for e in check_story(raw))
    del raw["culture"]
    assert "culture" in check_story(raw)[0]


def test_short_stems_only_match_the_start_of_a_word() -> None:
    assert stems_hit("Ich esse Brot.", (("rot",),)) == (False,)
    assert stems_hit("Der Koffer ist rot.", (("rot",),)) == (True,)
    assert stems_hit("Wo ist mein Koffer?", (("?",), ("koff",))) == (True, True)


def test_daily_insights_serve_one_culture_fact_and_one_psychology_tip(tmp_path: Path) -> None:
    daily = MissionService(Store(tmp_path / "chroma")).daily_insights()
    for key in ("culture", "psychology"):
        card = daily[key]
        assert isinstance(card, dict)
        assert card["title"]
        assert card["text_en"]
