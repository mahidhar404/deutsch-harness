"""Phase 6: FastAPI Local Web Adapter (Strictly Bound to 127.0.0.1, Zero Secret Leakage)."""

from __future__ import annotations

import re
from dataclasses import asdict
from pathlib import Path
from typing import Annotated, Literal

import uvicorn
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from backend.campaign import CefrBand, MissionTrack
from backend.config import ROOT, Settings
from backend.interfaces import RevisionDatabaseQuery, SealSubmission, TurnRequest, VoiceProfile
from backend.service import MissionService
from backend.store import Store
from backend.tts import PiperSpeechSynthesizer, TtsUnavailableError

LOCAL_HOST = "127.0.0.1"
DEFAULT_PORT = 8000
_VALID_TTS_FILENAME_RE = re.compile(r"^[0-9a-f]{20}\.wav$")

ALLOWED_ORIGINS = [
    "http://127.0.0.1:5173",
    "http://localhost:5173",
    "http://127.0.0.1:8000",
    "http://localhost:8000",
    "http://127.0.0.1:8088",
    "http://localhost:8088",
]


class TurnBody(BaseModel):
    learner_text: str = Field(min_length=1, max_length=1200)


class TipBody(BaseModel):
    tool: Literal["word_hint", "npc_intel"]


class SealBody(BaseModel):
    listening_choice_index: int = Field(ge=0, le=10)
    reading_trap_clause_index: int = Field(ge=0, le=10)
    paragraph_de: str = Field(min_length=1, max_length=2000)


class ExamGradeBody(BaseModel):
    listening_choice_index: int = Field(ge=0, le=10)
    reading_trap_index: int = Field(ge=0, le=10)
    writing_paragraph_de: str = Field(min_length=1, max_length=2000)


class QuickReviewBody(BaseModel):
    remembered: bool


class TtsBody(BaseModel):
    text_de: str = Field(min_length=1, max_length=400)
    voice: VoiceProfile = "npc_female_eva"
    rate: float = Field(default=1.0, ge=0.5, le=1.6)


class AiChoiceBody(BaseModel):
    provider: str = Field(min_length=1, max_length=40)


class InsightSeenBody(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    text_en: str = Field(min_length=1, max_length=2000)
    mission_id: str = Field(default="", max_length=20)


class CoCreateBody(BaseModel):
    scenario_pitch: str = Field(min_length=5, max_length=400)
    cefr: CefrBand = "A1"


def _register_ai_routes(app: FastAPI, service: MissionService) -> None:
    @app.get("/api/ai")
    def ai_choices() -> dict[str, object]:
        return service.ai_choices()

    @app.post("/api/ai")
    def choose_ai(body: AiChoiceBody) -> dict[str, object]:
        try:
            return service.choose_ai(body.provider)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc


def _register_insight_routes(app: FastAPI, service: MissionService) -> None:
    @app.get("/api/daily")
    def daily(mission_id: str = "") -> dict[str, object]:
        return service.daily_insights(mission_id)

    @app.get("/api/insights/seen")
    def seen_insights() -> list[dict[str, object]]:
        return service.seen_insights()

    @app.post("/api/insights/seen")
    def mark_insight_seen(body: InsightSeenBody) -> dict[str, object]:
        return service.mark_insight_seen(body.title, body.text_en, body.mission_id)


def _register_core_routes(app: FastAPI, service: MissionService) -> None:
    @app.get("/api/health")
    def health() -> dict[str, object]:
        return service.get_health()

    @app.get("/api/board")
    def board() -> dict[str, object]:
        return service.get_mission_board()

    @app.get("/api/missions/{band}/{track}")
    def list_missions(band: CefrBand, track: MissionTrack) -> list[dict[str, object]]:
        return service.list_band_missions(band, track)

    @app.get("/api/mission/{mission_id}")
    def open_mission(mission_id: str) -> dict[str, object]:
        try:
            return service.open_mission_public(mission_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @app.post("/api/missions/co-create")
    def co_create_mission(body: CoCreateBody) -> dict[str, object]:
        try:
            return service.co_create_mission(body.scenario_pitch, body.cefr)
        except RuntimeError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc


def _register_turn_routes(app: FastAPI, service: MissionService) -> None:
    @app.post("/api/mission/{mission_id}/turn")
    def submit_turn(mission_id: str, body: TurnBody) -> dict[str, object]:
        try:
            resp = service.submit_live_turn(
                TurnRequest(mission_id=mission_id, learner_text=body.learner_text)
            )
            return asdict(resp)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @app.post("/api/mission/{mission_id}/tip")
    def spend_tip(mission_id: str, body: TipBody) -> dict[str, str]:
        try:
            return {"message": service.spend_hype_tip(mission_id, body.tool)}
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @app.post("/api/mission/{mission_id}/seal")
    def submit_seal(mission_id: str, body: SealBody) -> dict[str, object]:
        try:
            verdict = service.submit_seal_the_deal(
                SealSubmission(
                    mission_id=mission_id,
                    listening_choice_index=body.listening_choice_index,
                    reading_trap_clause_index=body.reading_trap_clause_index,
                    paragraph_de=body.paragraph_de,
                )
            )
            return asdict(verdict)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


def _register_exam_routes(app: FastAPI, service: MissionService) -> None:
    @app.get("/api/exam/{mission_id}")
    def get_exam(mission_id: str) -> dict[str, object]:
        try:
            return service.get_public_boss_exam(mission_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @app.post("/api/exam/{mission_id}/grade")
    def grade_exam(mission_id: str, body: ExamGradeBody) -> dict[str, object]:
        try:
            return service.grade_boss_exam(mission_id, body.model_dump())
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


def _register_revision_routes(app: FastAPI, service: MissionService) -> None:
    @app.get("/api/revision/missions")
    def review_missions() -> list[dict[str, str]]:
        return service.review_missions()

    @app.get("/api/revision")
    def search_revision(
        q: Annotated[str, Query(max_length=120)] = "",
        category: Literal[
            "all", "word", "trick", "listening", "reading", "writing", "paragraph"
        ] = "all",
        only_due: bool = False,
        limit: Annotated[int, Query(ge=1, le=20000)] = 50,
        mission_id: Annotated[str, Query(max_length=20)] = "",
    ) -> list[dict[str, object]]:
        items = service.search_revision_database(
            RevisionDatabaseQuery(
                search_text=q,
                category=category,
                only_due=only_due,
                limit=limit,
                mission_id=mission_id,
            )
        )
        return [asdict(item) for item in items]

    @app.post("/api/revision/{item_id:path}")
    def quick_review(item_id: str, body: QuickReviewBody) -> dict[str, object]:
        try:
            updated = service.record_quick_revision(item_id, body.remembered)
            return asdict(updated)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


def _register_tts_routes(app: FastAPI, tts: PiperSpeechSynthesizer) -> None:
    @app.post("/api/tts")
    def synthesize_speech(body: TtsBody) -> dict[str, object]:
        try:
            wav_path = tts.synthesize(body.text_de, voice=body.voice, rate=body.rate)
            return {"available": True, "audio_url": f"/api/tts/file/{wav_path.name}"}
        except TtsUnavailableError as exc:
            return {"available": False, "reason": str(exc)}

    @app.get("/api/tts/file/{filename}")
    def serve_tts_file(filename: str) -> FileResponse:
        if not _VALID_TTS_FILENAME_RE.fullmatch(filename):
            raise HTTPException(status_code=400, detail="Invalid audio filename")
        cache_dir = tts.cache_dir.resolve()
        raw_target = cache_dir / filename
        if raw_target.is_symlink():
            raise HTTPException(status_code=400, detail="Symlink audio paths forbidden")
        target = raw_target.resolve()
        if not target.is_relative_to(cache_dir) or not target.is_file():
            raise HTTPException(status_code=404, detail="Audio file not found")
        return FileResponse(target, media_type="audio/wav")


def create_app(
    *,
    service: MissionService | None = None,
    tts: PiperSpeechSynthesizer | None = None,
    static_dir: Path | None = None,
) -> FastAPI:
    """Create the DeutschHarness FastAPI app with optional injected test dependencies."""
    app = FastAPI(title="DeutschHarness API", version="1.0.0")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=ALLOWED_ORIGINS,
        allow_credentials=False,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type"],
    )

    resolved_service = service or MissionService(Store(Settings.from_env().chroma_dir))
    resolved_tts = tts or PiperSpeechSynthesizer()
    _register_ai_routes(app, resolved_service)
    _register_insight_routes(app, resolved_service)
    _register_core_routes(app, resolved_service)
    _register_turn_routes(app, resolved_service)
    _register_exam_routes(app, resolved_service)
    _register_revision_routes(app, resolved_service)
    _register_tts_routes(app, resolved_tts)

    dist_dir = static_dir or (ROOT / "web" / "dist")
    if dist_dir.is_dir():
        assets_dir = dist_dir / "assets"
        if assets_dir.is_dir():
            app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

        @app.get("/{full_path:path}")
        def serve_spa(full_path: str) -> FileResponse:
            if full_path.startswith("api/"):
                raise HTTPException(status_code=404, detail="API route not found")
            index_file = dist_dir / "index.html"
            if not index_file.is_file():
                raise HTTPException(status_code=404, detail="Frontend bundle not built")
            return FileResponse(index_file)

    return app


def run_server(port: int = DEFAULT_PORT) -> None:
    """Run Uvicorn strictly bound to localhost (`127.0.0.1`)."""
    uvicorn.run(create_app(), host=LOCAL_HOST, port=port, log_level="info")


if __name__ == "__main__":
    run_server()
