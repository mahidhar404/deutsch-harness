"""Phase 6 offline tests covering E6.1, E6.2, E6.4, E6.5 (TTS, Service, FastAPI, MCP)."""

from __future__ import annotations

import json
import wave
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from agent.models import FailoverModelRouter, OfflineBackupClient
from agent.stub import StubModelClient
from backend.events import append_event
from backend.exams import SECRET_EXAM_KEYS
from backend.goals import is_real_message
from backend.mcp_server import JanaMcpServer
from backend.seed_campaign import CampaignSeeder, MissionPublicationGate
from backend.service import MissionService, _offline_backup_lookup
from backend.store import Store
from backend.stories import load_stories
from backend.tts import PiperSpeechSynthesizer, TtsUnavailableError, write_valid_wav_stub
from backend.web import LOCAL_HOST, create_app

GREETING = "Guten Abend, können Sie mir bitte helfen?"
BAG = "Das ist nicht mein Koffer, mein Koffer ist schwarz und groß."
FOUND = "In dem Koffer ist ein Foto und ein Schlüssel."


def _npc(reply_de: str) -> str:
    return json.dumps(
        {
            "reply_de": reply_de,
            "subtitle_en": "An English line.",
            "hidden_tone": "strict_sie",
            "emotional_expression": "warming",
            "objective_progress_delta": 1,
        }
    )


def _coach(*goals: tuple[int, str], tone_ok: bool = True) -> str:
    return json.dumps(
        {
            "status": "green",
            "rule_id": "NONE",
            "explanation_en": "Clear and polite.",
            "tone_matched_bonus": tone_ok,
            "tips_awarded": 10,
            "learner_en": "What the learner said, in English.",
            "tone_ok": tone_ok,
            "goals_met": [{"goal": g, "evidence_de": quote} for g, quote in goals],
            "still_missing_en": "" if goals else "Say what is in the bag.",
            "streamer_feed": [
                {
                    "handle": "@lena_hh",
                    "message": "Sehr gut!",
                    "subtitle_en": "Very good!",
                    "tone": "green",
                }
            ],
        }
    )


WRITING_OK = json.dumps(
    {"passes": True, "learner_en": "Hello, my suitcase is black.", "feedback_en": "Lovely text."}
)
WRITING_NO = json.dumps({"passes": False, "feedback_en": "Say what you need from her."})


def _client(store: Store, tmp_path: Path, *scripts: list[str]) -> TestClient:
    """An app whose AI answers from scripts: first the character, then the judge."""
    npc, coach = (StubModelClient(items, provider_tier="stub") for items in scripts)
    service = MissionService(store, model_client=npc, coach_client=coach)
    tts = PiperSpeechSynthesizer(models_dir=tmp_path / "none", cache_dir=tmp_path / "c")
    return TestClient(create_app(service=service, tts=tts))


def _offline_client(store: Store, tmp_path: Path) -> TestClient:
    router = FailoverModelRouter([OfflineBackupClient(_offline_backup_lookup)])
    service = MissionService(store, model_client=router, coach_client=router)
    tts = PiperSpeechSynthesizer(models_dir=tmp_path / "none", cache_dir=tmp_path / "c")
    return TestClient(create_app(service=service, tts=tts))


def _say(client: TestClient, text: str, mission_id: str = "A1-001") -> dict[str, Any]:
    return client.post(f"/api/mission/{mission_id}/turn", json={"learner_text": text}).json()


def _seal(client: TestClient, text: str) -> dict[str, Any]:
    body = {"listening_choice_index": 1, "reading_trap_clause_index": 1, "paragraph_de": text}
    return client.post("/api/mission/A1-001/seal", json=body).json()


CLOSING = "Guten Tag, mein Koffer ist schwarz und groß. Können Sie mir bitte helfen?"


def test_e6_1_dual_voice_piper_tts_caching_and_graceful_degradation(tmp_path: Path) -> None:
    """E6.1: Dual-voice WAV synthesis + cache reuse + loud error if voice model missing."""
    models_dir = tmp_path / "piper"
    models_dir.mkdir()
    (models_dir / "de_DE-eva_k-x_low.onnx").write_bytes(b"fake-onnx")
    (models_dir / "de_DE-thorsten-medium.onnx").write_bytes(b"fake-onnx")

    calls = [0]

    def fake_backend(_text: str, _model: Path, out_wav: Path, _rate: float) -> None:
        calls[0] += 1
        write_valid_wav_stub(out_wav)

    tts = PiperSpeechSynthesizer(
        models_dir=models_dir,
        cache_dir=tmp_path / "cache",
        backend_fn=fake_backend,
    )
    npc_wav = tts.synthesize("Guten Tag Frau Weber!", voice="npc_female_eva")
    learner_wav = tts.synthesize("Ich fahre mit dem Bus.", voice="learner_de")
    cached_wav = tts.synthesize("Guten Tag Frau Weber!", voice="npc_female_eva")

    assert npc_wav == cached_wav
    assert calls[0] == 2
    with wave.open(str(learner_wav), "rb") as w:
        assert w.getnframes() > 0

    missing_tts = PiperSpeechSynthesizer(models_dir=tmp_path / "empty", cache_dir=tmp_path / "c2")
    with pytest.raises(TtsUnavailableError, match="missing"):
        missing_tts.synthesize("Hallo!", voice="npc_female_eva")


def test_e6_2_e6_4_ai_judged_mission_from_start_to_review(
    isolated_chroma: Path,
    tmp_path: Path,
) -> None:
    """A mission passes only through judged goals, then shows up in every review section."""
    assert LOCAL_HOST == "127.0.0.1"
    store = Store(isolated_chroma)
    client = _client(
        store,
        tmp_path,
        [_npc("Na gut."), _npc("Und was ist im Koffer?"), _npc("Merkwürdig!")],
        [
            _coach((1, "können Sie mir bitte helfen")),
            # The judge claims goal 3 with a quote the learner never wrote. It must not count.
            _coach((2, "nicht mein Koffer"), (3, "ein Schlüssel")),
            _coach((3, "ein Foto")),
            WRITING_NO,
            WRITING_OK,
        ],
    )
    assert client.get("/api/health").json()["event_chain_valid"] is True
    assert client.get("/api/board").json()["recommended_mission_id"] == "A1-001"

    mission = client.get("/api/mission/A1-001").json()
    assert mission["lifecycle_state"] == "published_immutable"
    assert len(mission["playground"]["word_cards"]) == 10
    serialized = json.dumps(mission, ensure_ascii=False)
    for secret in (*SECRET_EXAM_KEYS, "pass_if_en", "must_include", "npc_yes_de", "reference_de"):
        assert secret not in serialized
    exam_dto = json.dumps(client.get("/api/exam/A1-005").json())
    assert not any(secret in exam_dto for secret in SECRET_EXAM_KEYS)

    # English is stopped before any AI is asked, and the closing step stays shut.
    rose = _say(client, "Hello please give me my suitcase today")
    assert rose["status"] == "rose"
    assert rose["mission_ready_for_seal"] is False
    blocked = _seal(client, CLOSING)
    assert blocked["mission_passed"] is False
    assert "Finish the conversation first" in blocked["feedback_en"]

    first = _say(client, GREETING)
    assert first["goals_met"] == [True, False, False]
    assert first["learner_en"]
    assert first["tone_matched_popup"] is True
    second = _say(client, BAG)
    assert second["goals_met"] == [True, True, False]
    third = _say(client, FOUND)
    assert third["mission_ready_for_seal"] is True
    assert store.count("model_calls") == 0  # Stubs never write live telemetry.

    # Progress survives a reload because it is rebuilt from the event log.
    reopened = client.get("/api/mission/A1-001").json()["live_progress"]
    assert reopened["goals_met"] == [True, True, True]
    assert reopened["ready"] is True

    assert _seal(client, CLOSING)["feedback_en"] == "Say what you need from her."
    sealed = _seal(client, CLOSING)
    assert sealed["mission_passed"] is True
    assert "A1-002" in sealed["unlocked_next_missions"]

    summary = client.get("/api/board").json()["ledger_summary"]
    params = {"limit": 500}
    for key, category, expected in (
        ("vocabulary_count", "word", 10),
        ("grammar_rules_tracked", "trick", 2),
        ("listening_count", "listening", 2),
        ("reading_count", "reading", 1),
        ("writing_turns", "writing", 3),
        ("paragraphs_count", "paragraph", 1),
    ):
        items = client.get("/api/revision", params={**params, "category": category}).json()
        assert summary[key] == len(items) == expected, category
        assert all(item["german_text"] and item["english_summary"] for item in items)

    # Every kind of item can be graded, and unknown ids are refused.
    for item in client.get("/api/revision", params=params).json():
        graded = client.post(f"/api/revision/{item['item_id']}", json={"remembered": True})
        assert graded.status_code == 200, item["item_id"]
        assert graded.json()["german_text"] == item["german_text"]
    assert client.post("/api/revision/nonexistent:id", json={"remembered": True}).status_code == 404
    assert client.get("/api/tts/file/not-a-valid-hash.wav").status_code == 400

    # The app starts again on data that holds a finished mission and the learner's own text.
    assert MissionService(store).get_mission_board()["completed_count"] == 1

    # A replay starts from zero.
    assert client.get("/api/mission/A1-001").json()["live_progress"]["goals_met"] == [False] * 3


def test_wrong_tone_blocks_goals_even_when_the_ai_is_lenient(
    isolated_chroma: Path, tmp_path: Path
) -> None:
    client = _client(
        Store(isolated_chroma),
        tmp_path,
        [_npc("Wie bitte?")],
        [_coach((1, "kannst du mir bitte helfen"))],
    )
    turn = _say(client, "Guten Abend, kannst du mir bitte helfen?")
    assert turn["goals_met"] == [False, False, False]
    assert turn["tone_ok"] is False
    assert turn["tone_matched_popup"] is False


def test_without_ai_the_story_script_and_rules_carry_the_mission(
    isolated_chroma: Path, tmp_path: Path
) -> None:
    """Rambling, word lists, echoes, and the wrong tone earn nothing. Real answers do."""
    client = _offline_client(Store(isolated_chroma), tmp_path)
    for useless in (
        "Koffer Koffer Koffer weg bitte",
        "Ich esse gern Brot mit Käse und trinke Wasser",
        "Ja",
        "Hallo, kannst du mir bitte helfen?",
    ):
        turn = _say(client, useless)
        assert turn["goals_met"] == [False, False, False], useless
        assert turn["provider_tier"] == "script"
        assert turn["npc_reply_de"]
        assert turn["npc_subtitle_en"]
        assert all(m["subtitle_en"] for m in turn["streamer_messages"])
    assert _say(client, GREETING)["new_goals"] == [0]
    assert _say(client, BAG)["new_goals"] == [1]
    assert _say(client, FOUND)["mission_ready_for_seal"] is True
    assert _seal(client, CLOSING)["mission_passed"] is True


def test_the_review_can_show_one_mission_at_a_time(isolated_chroma: Path, tmp_path: Path) -> None:
    store = Store(isolated_chroma)
    client = _offline_client(store, tmp_path)
    assert client.get("/api/revision/missions").json() == []
    for mission_id in ("A1-001", "A1-002"):
        content_hash = client.get(f"/api/mission/{mission_id}").json()["content_hash"]
        append_event(
            store, "MissionPassed", {"mission_id": mission_id, "content_hash": content_hash}
        )

    rows = client.get("/api/revision/missions").json()
    assert [row["mission_id"] for row in rows] == ["A1-002", "A1-001"]
    assert rows[1]["title"] == "The Swapped Suitcase"
    everything = client.get("/api/revision", params={"limit": 500}).json()
    parts = [
        client.get("/api/revision", params={"limit": 500, "mission_id": row["mission_id"]}).json()
        for row in rows
    ]
    for row, items in zip(rows, parts, strict=True):
        assert items
        assert {item["mission_id"] for item in items} == {row["mission_id"]}
    assert len(everything) == len({i["item_id"] for items in parts for i in items})


def test_new_story_replaces_an_opened_mission_and_keeps_the_old_one(
    isolated_chroma: Path, tmp_path: Path
) -> None:
    """Swapping in written stories must not lose progress or the words already learned."""
    store = Store(isolated_chroma)
    CampaignSeeder(stories_dir=tmp_path / "none").seed_all(store)
    MissionPublicationGate().mark_viewed_and_freeze(store, "A1-001")
    append_event(store, "MissionPassed", {"mission_id": "A1-001"})

    client = _offline_client(store, tmp_path)
    assert client.get("/api/mission/A1-001").json()["title"] == "The Swapped Suitcase"
    board = client.get("/api/board").json()
    assert board["completed_count"] == 1
    assert board["recommended_mission_id"] == "A1-002"
    words = client.get("/api/revision", params={"category": "word"}).json()
    assert [w["german_text"] for w in words] == ["die Kaution", "pünktlich"]
    assert not CampaignSeeder().has_new_stories(store)


def test_co_create_builds_a_playable_mission(isolated_chroma: Path, tmp_path: Path) -> None:
    """Create gets three parts from the AI, adds checked practice, and saves the mission."""
    raw = next(iter(load_stories().values()))
    core_keys = ["title_de", "city", "place_en", "scene", "npc", "story_en", "opener", "goals"]
    finish_keys = [
        "interruption",
        "voicemail",
        "listening",
        "reading",
        "writing",
        "lukas_psychology",
        "culture",
        "viewers",
    ]
    parts = [
        {**{k: raw[k] for k in core_keys}, "title_en": "A Bag for Aunt Mira"},
        {"words": raw["words"], "picture_prompt_en": raw["picture_prompt_en"]},
        {k: raw[k] for k in finish_keys},
    ]
    client = _client(
        Store(isolated_chroma),
        tmp_path,
        [json.dumps(p, ensure_ascii=False) for p in parts],
        ['{"problems": []}'] * len(parts),
    )
    body = {"scenario_pitch": "My aunt's bag got lost on the way", "cefr": "A2"}
    made = client.post("/api/missions/co-create", json=body).json()
    assert made["mission_id"] == "MY-001"
    own = client.get("/api/missions/A2/custom").json()
    assert own[0]["status"] == "unlocked"
    mission = client.get("/api/mission/MY-001").json()
    assert mission["title"].startswith("A Bag for Aunt Mira")
    assert len(mission["playground"]["word_cards"]) == 10
    # The story missions keep their places.
    assert client.get("/api/mission/A2-001").status_code == 200


def test_create_teaches_its_own_practice_only_after_a_clean_check(
    isolated_chroma: Path, tmp_path: Path
) -> None:
    """The first practice set is sent back with the checker's reason, the second one is used."""
    raw = load_stories()["A1-001"]
    finish = ["interruption", "voicemail", "listening", "reading", "writing", "viewers"]
    core = ["title_de", "city", "place_en", "scene", "npc", "story_en", "opener", "goals"]
    chunks = [{"de": "Das Handy", "en": "The phone"}, {"de": "ist", "en": "is"}]
    chunks.append({"de": "kaputt.", "en": "broken."})
    practice = {
        **{k: raw[k] for k in ("tricks", "pattern", "blunder")},
        "lego": {"chunks": chunks, "target_en": "The phone is broken."},
    }
    words = {"words": raw["words"], "picture_prompt_en": raw["picture_prompt_en"]}
    npc = [
        {**{k: raw[k] for k in core}, "title_en": "My Broken Phone"},
        words,
        words,
        {k: raw[k] for k in (*finish, "lukas_psychology", "culture")},
        practice,
        practice,
    ]
    ok: dict[str, list[str]] = {"problems": []}
    wrong_word = {"problems": ["words.3.de: it is der Kundenservice, not die Kundenservice"]}
    # The words are sent back once, and so is the practice.
    checks = [ok, wrong_word, ok, ok, {"problems": ["tricks.0.bad is correct German"]}, ok]
    client = _client(
        Store(isolated_chroma),
        tmp_path,
        [json.dumps(p, ensure_ascii=False) for p in npc],
        [json.dumps(c) for c in checks],
    )
    body = {"scenario_pitch": "My new phone is broken", "cefr": "A1"}
    assert client.post("/api/missions/co-create", json=body).status_code == 200
    packet = client.get("/api/mission/MY-001").json()["playground"]
    assert "kaputt" in json.dumps(packet["lego_exercises"], ensure_ascii=False)


@pytest.mark.parametrize(("wrong", "status"), [(False, "green"), (True, "amber")])
def test_a_correction_needs_a_second_opinion(
    isolated_chroma: Path, tmp_path: Path, wrong: bool, status: str
) -> None:
    flagged = json.loads(_coach())
    flagged |= {"status": "amber", "span": "schön", "correction_de": "Das Wetter ist gut."}
    second = {"reason_en": "Checked.", "original_is_wrong": wrong, "tone_is_wrong": False}
    client = _client(
        Store(isolated_chroma),
        tmp_path,
        [_npc("Aha.")],
        [json.dumps(flagged), json.dumps(second)],
    )
    said = _say(client, "Guten Tag, das Wetter ist heute schön.")
    assert said["status"] == status
    assert bool(said["correction_de"]) is wrong


@pytest.mark.parametrize(
    ("text", "real"),
    [
        ("Kaputt ist mein Koffer leider auch.", True),
        ("Ich suche mein Koffer.", True),
        ("Der Zug fährt um acht Uhr ab.", True),
        ("Meine Schwester wohnt in Köln.", True),
        ("Der Koffer, die Tasche, das Foto", False),
        ("Mein Koffer blau und alt sehr", False),
        ("Koffer blau alt kaputt nicht", False),
    ],
)
def test_a_sentence_is_told_apart_from_a_list_of_words(text: str, real: bool) -> None:
    assert (is_real_message(text, "A1", "Hallo") is None) is real


def test_create_never_publishes_words_that_stay_wrong(
    isolated_chroma: Path, tmp_path: Path
) -> None:
    raw = load_stories()["A1-001"]
    core = ["title_de", "city", "place_en", "scene", "npc", "story_en", "opener", "goals"]
    story = {**{k: raw[k] for k in core}, "title_en": "My Broken Phone"}
    words = {"words": raw["words"], "picture_prompt_en": raw["picture_prompt_en"]}
    client = _client(
        Store(isolated_chroma),
        tmp_path,
        [json.dumps(p, ensure_ascii=False) for p in (story, words, words, words)],
        ['{"problems": []}', *['{"problems": ["die Kundenservice is wrong"]}'] * 3],
    )
    body = {"scenario_pitch": "My new phone is broken", "cefr": "A1"}
    assert client.post("/api/missions/co-create", json=body).status_code == 503
    assert client.get("/api/missions/A1/custom").json() == []


@pytest.mark.parametrize("rude", [False, True])
def test_a_tone_warning_without_du_or_sie_needs_a_second_opinion(
    isolated_chroma: Path, tmp_path: Path, rude: bool
) -> None:
    second = {"reason_en": "Checked.", "original_is_wrong": False, "tone_is_wrong": rude}
    client = _client(
        Store(isolated_chroma),
        tmp_path,
        [_npc("Aha.")],
        [_coach(tone_ok=False), json.dumps(second)],
    )
    said = _say(client, "Kaputt ist mein Koffer leider auch.")
    assert said["tone_ok"] is not rude
    assert said["status"] == ("amber" if rude else "green")
    assert "list of words" not in said["still_missing_en"]


def test_the_character_is_told_not_to_repeat_a_planned_line(
    isolated_chroma: Path, tmp_path: Path
) -> None:
    push = str(load_stories()["A1-001"]["goals"][0]["npc_push"]["de"])
    npc = StubModelClient([_npc(push), _npc("Aha.")], provider_tier="stub")
    coach = StubModelClient([_coach(), _coach()], provider_tier="stub")
    service = MissionService(Store(isolated_chroma), model_client=npc, coach_client=coach)
    tts = PiperSpeechSynthesizer(models_dir=tmp_path / "none", cache_dir=tmp_path / "c")
    client = TestClient(create_app(service=service, tts=tts))
    for text in ("Guten Tag, ich habe eine Frage.", "Ich bin heute sehr müde."):
        _say(client, text)
    first, second = (str(call) for call in npc.calls)
    assert f"The scene plan for this moment: {push}" in first
    assert f"You already said: {push}" in second
    assert "The learner is stuck." in second
    # The viewers must know that Frau Lindner is a woman.
    assert "Frau Lindner, a woman" in str(coach.calls[0])


def test_e6_6_co_create_refuses_offline_faking(isolated_chroma: Path, tmp_path: Path) -> None:
    """Anti-fake invariant: Co-Create returns HTTP 503 when only offline backup is configured."""
    store = Store(isolated_chroma)
    offline_router = FailoverModelRouter([OfflineBackupClient(_offline_backup_lookup)])
    service = MissionService(store, model_client=offline_router, coach_client=offline_router)
    app = create_app(
        service=service,
        tts=PiperSpeechSynthesizer(models_dir=tmp_path / "none", cache_dir=tmp_path / "c"),
    )
    client = TestClient(app)
    resp = client.post(
        "/api/missions/co-create",
        json={"scenario_pitch": "Buying fresh bread at a Hamburg bakery", "cefr": "A1"},
    )
    assert resp.status_code == 503
    assert "never fakes" in resp.json()["detail"].lower()


def test_e6_5_least_privilege_mcp_server(isolated_chroma: Path) -> None:
    """E6.5: All 4 read/check MCP tools work; unknown tools return clean JSON-RPC errors."""
    store = Store(isolated_chroma)
    service = MissionService(store, model_client=StubModelClient([]))
    mcp = JanaMcpServer(service)

    init_resp = mcp.handle_request({"jsonrpc": "2.0", "id": 1, "method": "initialize"})
    assert init_resp["result"]["serverInfo"]["name"] == "jana-mcp"

    tools = mcp.handle_request({"jsonrpc": "2.0", "id": 2, "method": "tools/list"})["result"][
        "tools"
    ]
    tool_names = {t["name"] for t in tools}
    assert tool_names == {
        "get_mission_board",
        "check_sentence",
        "retrieve_clips",
        "get_mastery_ledger",
    }

    check_resp = mcp.handle_request(
        {
            "jsonrpc": "2.0",
            "id": 3,
            "method": "tools/call",
            "params": {
                "name": "check_sentence",
                "arguments": {"text_de": "Ich fahre mit dem Bus."},
            },
        }
    )
    payload = json.loads(check_resp["result"]["content"][0]["text"])
    assert payload["is_german"] is True

    bad_resp = mcp.handle_request(
        {
            "jsonrpc": "2.0",
            "id": 4,
            "method": "tools/call",
            "params": {"name": "delete_database", "arguments": {}},
        }
    )
    assert "error" in bad_resp
    assert bad_resp["error"]["code"] == -32602

    # Non-dict JSON-RPC payload returns -32600 cleanly instead of crashing
    malformed = mcp.handle_request(["not-an-object"])
    assert malformed["error"]["code"] == -32600

    # Unexpected extra argument rejected per additionalProperties: False
    extra_arg = mcp.handle_request(
        {
            "jsonrpc": "2.0",
            "id": 5,
            "method": "tools/call",
            "params": {
                "name": "check_sentence",
                "arguments": {"text_de": "Hallo!", "evil_path": "/etc/passwd"},
            },
        }
    )
    assert extra_arg["error"]["code"] == -32602
