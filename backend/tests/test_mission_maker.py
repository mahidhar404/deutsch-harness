"""Create: what the app checks in an AI-written mission, and what it adds itself."""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

from agent.models import FailoverModelRouter, OllamaClient
from agent.story_parts import StoryCore, StoryWords
from agent.stub import StubModelClient
from backend import cli
from backend.config import fold
from backend.mission_maker import (
    PRACTICE_KEYS,
    finish_words,
    part_problem,
    practice_from_library,
)
from backend.service import MissionService, build_default_model_router
from backend.store import Store
from backend.stories import load_stories
from backend.web import create_app

CORE_KEYS = ("title_en", "title_de", "city", "place_en", "scene", "npc", "story_en", "opener")


def _core() -> dict[str, Any]:
    raw = load_stories()["A1-001"]
    return {**{k: raw[k] for k in CORE_KEYS}, "goals": json.loads(json.dumps(raw["goals"]))}


def test_part_problem_names_what_to_rewrite() -> None:
    core = _core()
    assert part_problem(StoryCore.model_validate(core)) is None
    core["story_en"] = "You practise the infinitive with a clerk until the shop closes."
    problem = part_problem(StoryCore.model_validate(core))
    assert problem is not None
    assert "infinitive" in problem


def test_practice_comes_from_a_checked_story_of_the_same_level_and_tone() -> None:
    core = _core()
    practice = practice_from_library(core, [], "A1")
    donors = [
        (mid, s)
        for mid, s in load_stories().items()
        if all(s[k] == practice[k] for k in PRACTICE_KEYS)
    ]
    assert donors
    mission_id, story = donors[0]
    assert mission_id.startswith("A1")
    assert story["npc"]["tone"] == core["npc"]["tone"]
    assert fold("Petersen") not in fold(json.dumps(practice, ensure_ascii=False))


def test_words_get_checked_sounds_and_a_picture_each() -> None:
    known = load_stories()["A1-001"]["words"][0]
    raw = [
        {"de": known["de"], "emoji": "📱"},
        {"de": "das Quatschwort", "emoji": "📱"},
        {"de": "der Unsinnsbegriff", "emoji": " shelf"},
    ]
    words = finish_words(raw)
    assert words[0]["phonetic"] == known["phonetic"]
    assert words[1]["phonetic"] == ""
    assert len({w["emoji"] for w in words}) == len(words)
    assert all(ord(w["emoji"][0]) > 127 for w in words)


def test_ollama_gets_the_schema_only_when_asked() -> None:
    sent: list[dict[str, Any]] = []

    def answer(request: httpx.Request) -> httpx.Response:
        sent.append(json.loads(request.content))
        return httpx.Response(200, json={"choices": [{"message": {"content": "{}"}}]})

    client = OllamaClient(http_client=httpx.Client(transport=httpx.MockTransport(answer)))
    schema = StoryWords.model_json_schema()
    for wanted in (schema, None):
        client.complete_json(
            system_prompt="s", user_prompt="u", schema_name="StoryWords", json_schema=wanted
        )
    assert sent[0]["response_format"]["json_schema"]["schema"] == schema
    assert sent[1]["response_format"] == {"type": "json_object"}


def _two_clouds() -> FailoverModelRouter:
    return FailoverModelRouter(
        [
            StubModelClient(['{"from": "vertex"}'] * 2, provider_tier="vertex_ai"),
            StubModelClient(['{"from": "deepseek"}'] * 2, provider_tier="deepseek_api"),
        ]
    )


def test_the_learner_switches_ai_and_the_choice_survives_a_restart(isolated_chroma: Path) -> None:
    store = Store(isolated_chroma)
    router = _two_clouds()
    service = MissionService(store, model_client=router)
    assert service.ai_choices()["active"] == "vertex_ai"
    assert service.choose_ai("deepseek_api")["active"] == "deepseek_api"
    text, _, _ = router.complete_json(system_prompt="s", user_prompt="u", schema_name="x")
    assert "deepseek" in text
    assert router.provider_tier == "deepseek_api"
    again = MissionService(store, model_client=_two_clouds())
    assert again.ai_choices()["active"] == "deepseek_api"
    client = TestClient(create_app(service=again))
    assert client.get("/api/ai").json()["active"] == "deepseek_api"
    made = client.post("/api/ai", json={"provider": "vertex_ai"}).json()
    assert made["active"] == "vertex_ai"
    assert client.post("/api/ai", json={"provider": "ollama_local"}).status_code == 422


def test_google_is_the_default_when_both_keys_are_there(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    credentials = tmp_path / "key.json"
    credentials.write_text("{}", encoding="utf-8")
    monkeypatch.setenv("GOOGLE_CLOUD_PROJECT", "test-only")
    monkeypatch.setenv("GOOGLE_APPLICATION_CREDENTIALS", str(credentials))
    monkeypatch.setenv("DEEPSEEK_API_KEY", "test-only")
    router = build_default_model_router()
    assert router.first_choice == "vertex_ai"
    assert "deepseek_api" in {p.provider_tier for p in router.providers}


def test_serve_reads_the_keys_but_a_shell_value_wins(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    (tmp_path / ".env").write_text("DEEPSEEK_API_KEY=file\nDEEPSEEK_MODEL=file\n", encoding="utf-8")
    monkeypatch.setattr(cli, "ROOT", tmp_path)
    monkeypatch.setattr(cli, "run_server", lambda port: None)  # noqa: ARG005
    monkeypatch.setenv("DEEPSEEK_MODEL", "shell")
    monkeypatch.setenv("DEEPSEEK_API_KEY", "")
    monkeypatch.delenv("DEEPSEEK_API_KEY")
    assert cli.main(["serve"]) == 0
    assert os.environ["DEEPSEEK_API_KEY"] == "file"
    assert os.environ["DEEPSEEK_MODEL"] == "shell"


def test_a_local_model_never_joins_by_itself(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434")
    monkeypatch.setenv("DEEPSEEK_API_KEY", "test-only")
    tiers = [p.provider_tier for p in build_default_model_router().providers]
    assert tiers == ["deepseek_api", "offline_backup_cache"]
