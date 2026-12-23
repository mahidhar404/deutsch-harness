"""Phase 6 offline tests covering E6.1, E6.2, E6.4, E6.5 (TTS, Service, FastAPI, MCP)."""

from __future__ import annotations

import json
import wave
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from agent.models import FailoverModelRouter, OfflineBackupClient
from agent.stub import StubModelClient
from backend.exams import SECRET_EXAM_KEYS
from backend.mcp_server import JanaMcpServer
from backend.service import MissionService, _offline_backup_lookup
from backend.store import Store
from backend.tts import PiperSpeechSynthesizer, TtsUnavailableError, write_valid_wav_stub
from backend.web import LOCAL_HOST, create_app

STUB_NPC_TURN = json.dumps(
    {
        "reply_de": (
            "Guten Tag! Das klingt sehr zuverlässig. Haben Sie auch das Geld für die Kaution?"
        ),
        "subtitle_en": "Good day! That sounds reliable. Do you also have the deposit ready?",
        "hidden_tone": "strict_sie",
        "emotional_expression": "warming",
        "objective_progress_delta": 1,
        "branch_triggered": None,
        "cultural_codex_tags": ["kaution"],
    }
)

STUB_COACH_TURN = json.dumps(
    {
        "status": "green",
        "span": None,
        "correction_de": None,
        "rule_id": "NONE",
        "explanation_en": "Spot-on formal Sie register!",
        "tone_matched_bonus": True,
        "tips_awarded": 10,
        "streamer_feed": [{"handle": "@lena_hh", "message": "Sauberes Deutsch!", "tone": "green"}],
    }
)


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


def test_e6_2_e6_4_end_to_end_mission_api_and_secret_isolation(
    isolated_chroma: Path,
    tmp_path: Path,
) -> None:
    """E6.2 & E6.4: Full A->B->C->D mission via FastAPI on 127.0.0.1 with zero secret leaks."""
    assert LOCAL_HOST == "127.0.0.1"
    store = Store(isolated_chroma)
    stub_client = StubModelClient(
        [STUB_NPC_TURN, STUB_COACH_TURN, STUB_NPC_TURN, STUB_COACH_TURN],
        provider_tier="stub",
    )
    service = MissionService(store, model_client=stub_client, coach_client=stub_client)
    app = create_app(
        service=service,
        tts=PiperSpeechSynthesizer(models_dir=tmp_path / "none", cache_dir=tmp_path / "c"),
    )
    client = TestClient(app)

    # Health & Board
    assert client.get("/api/health").json()["event_chain_valid"] is True
    board = client.get("/api/board").json()
    assert board["recommended_mission_id"] == "A1-001"

    # Open A1-001 -> freezes on first view and leaks ZERO answer keys
    m1 = client.get("/api/mission/A1-001").json()
    assert m1["lifecycle_state"] == "published_immutable"
    serialized_m1 = json.dumps(m1)
    for forbidden in SECRET_EXAM_KEYS:
        assert forbidden not in serialized_m1

    # Public Boss Exam DTO leaks ZERO answer keys
    exam_dto = client.get("/api/exam/A1-005").json()
    for forbidden in SECRET_EXAM_KEYS:
        assert forbidden not in json.dumps(exam_dto)

    # Stage B English turn -> deterministic Rose block
    rose = client.post(
        "/api/mission/A1-001/turn",
        json={"learner_text": "Hello please give me the apartment room today"},
    ).json()
    assert rose["status"] == "rose"
    assert rose["mission_ready_for_seal"] is False

    # Stage B clean German turns -> stub writes 0 telemetry rows, awards +10 tips & builds trust
    t1 = client.post(
        "/api/mission/A1-001/turn",
        json={"learner_text": "Guten Tag Frau Weber! Ich fahre jeden Tag mit dem Bus."},
    ).json()
    assert t1["status"] == "green"
    assert t1["tone_matched_popup"] is True
    assert t1["emotional_expression"] == "warming"
    assert t1["tips_balance"] == 25  # 10 starter + 5 green turn + 10 tone-match bonus
    assert store.count("model_calls") == 0  # Stub NEVER writes live telemetry!

    # Spend earned hype tip on NPC Intel
    tip_resp = client.post("/api/mission/A1-001/tip", json={"tool": "npc_intel"})
    assert tip_resp.status_code == 200
    assert "Sie" in tip_resp.json()["message"]

    # Stage C Multi-Modal Seal-the-Deal -> passes A1-001, unlocks A1-002, updates 6-section ledger
    seal = client.post(
        "/api/mission/A1-001/seal",
        json={
            "listening_choice_index": 1,
            "reading_trap_clause_index": 0,
            "paragraph_de": (
                "Guten Tag Frau Weber! Ich überweise die Kaution morgen pünktlich vor dem Einzug."
            ),
        },
    ).json()
    assert seal["mission_passed"] is True
    assert "A1-002" in seal["unlocked_next_missions"]

    # Verify all 6 Skill Ledger sections updated deterministically after Seal-the-Deal
    updated_board = client.get("/api/board").json()["ledger_summary"]
    assert updated_board["vocabulary_count"] >= 2
    assert updated_board["listening_count"] == 1
    assert updated_board["reading_count"] == 1
    assert updated_board["paragraphs_count"] == 1
    assert updated_board["tips_balance"] == 15  # 25 - 10 spent on npc_intel

    # Stage D Revision Database covers all 6 categories & 1-click FSRS-5 quick review
    for cat in ("word", "trick", "listening", "reading", "writing", "paragraph"):
        cat_items = client.get("/api/revision", params={"category": cat}).json()
        assert len(cat_items) >= 1, f"Expected Stage D items for category={cat}"
    rev_items = client.get("/api/revision", params={"q": "Kaution", "category": "word"}).json()
    assert len(rev_items) >= 1
    reviewed = client.post(
        f"/api/revision/{rev_items[0]['item_id']}",
        json={"remembered": True},
    ).json()
    assert reviewed["fsrs_recall_prob"] > 0.0
    assert reviewed["german_text"] != rev_items[0]["item_id"]

    # Negative security regressions: unknown item_id -> 404, TTS path traversal -> 400
    assert client.post("/api/revision/nonexistent:id", json={"remembered": True}).status_code == 404
    assert client.get("/api/tts/file/not-a-valid-hash.wav").status_code == 400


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
