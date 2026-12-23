"""Phase 6: DeutschHarness Command-Line Interface (`board`, `seed`, `smoke`, `serve`)."""

from __future__ import annotations

import argparse
import json
from collections.abc import Sequence

from dotenv import load_dotenv

from backend.config import ROOT, Settings
from backend.seed_campaign import CampaignSeeder
from backend.service import MissionService
from backend.smoke import inspect_chroma
from backend.store import Store
from backend.web import DEFAULT_PORT, run_server


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="deutsch-harness", description="DeutschHarness CLI")
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("board", help="Show active CEFR tier, recommended mission, and 6-section ledger")
    sub.add_parser("seed", help="Seed 600 A1-C2 missions, 2,400 tricks, and 120 Boss Exams")
    sub.add_parser("smoke", help="Verify local ChromaDB store health")
    serve_p = sub.add_parser("serve", help="Start local FastAPI server on 127.0.0.1")
    serve_p.add_argument("--port", type=int, default=DEFAULT_PORT)

    args = parser.parse_args(argv)
    settings = Settings.from_env()

    if args.cmd == "smoke":
        print(json.dumps(inspect_chroma(settings.chroma_dir), indent=2))
        return 0
    if args.cmd == "seed":
        summary = CampaignSeeder().seed_all(Store(settings.chroma_dir))
        print(json.dumps(summary.__dict__, indent=2))
        return 0
    if args.cmd == "board":
        svc = MissionService(Store(settings.chroma_dir))
        print(json.dumps(svc.get_mission_board(), indent=2))
        return 0
    if args.cmd == "serve":
        # The learner's own keys. Git ignores this file, so a pull or a merge never changes it.
        load_dotenv(ROOT / ".env")
        run_server(port=args.port)
        return 0
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
