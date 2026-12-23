"""Phase 5: Reproducible k=5 Eval Runner with Provenance Manifest Persistence."""

from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import time
from collections.abc import Callable, Sequence
from dataclasses import asdict
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Literal, cast

from agent.prompts import INSTRUCTIONS_DIR, load_instruction
from backend.lexicon import detect_german_turn
from evals.contracts import CaseOutcome, EvalCase, EvalMetrics, EvalSlice, RunProvenance
from evals.metrics import TurnPrediction, aggregate_case_runs, compute_eval_metrics

PredictFn = Callable[[EvalCase], tuple[TurnPrediction, int]]
DEFAULT_CASES_DIR = Path(__file__).resolve().parent / "cases"
DEFAULT_RUNS_DIR = Path(__file__).resolve().parent / "runs"


def _file_sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()[:16]


def _git_status_provenance(repo_root: Path) -> tuple[str, bool]:
    try:
        sha = subprocess.run(  # noqa: S603
            ["/usr/bin/git", "rev-parse", "--short", "HEAD"],
            cwd=repo_root,
            capture_output=True,
            text=True,
            check=True,
        ).stdout.strip()
        dirty = bool(
            subprocess.run(  # noqa: S603
                ["/usr/bin/git", "status", "--porcelain"],
                cwd=repo_root,
                capture_output=True,
                text=True,
                check=True,
            ).stdout.strip()
        )
        return sha or "unknown", dirty
    except (subprocess.SubprocessError, OSError):
        return "unknown", True


def _parse_case_row(raw: dict[str, Any]) -> EvalCase:
    """Parse either native `EvalCase` rows or `grammar_core.jsonl` schema rows."""
    if "slice_name" in raw:
        return EvalCase(
            case_id=str(raw["case_id"]),
            slice_name=cast(EvalSlice, raw["slice_name"]),
            cefr=str(raw.get("cefr", "A1")),
            input_text=str(raw["input_text"]),
            expected_status=str(raw["expected_status"]),
            expected_rule_id=str(raw.get("expected_rule_id", "NONE")),
            expected_ids=tuple(str(x) for x in raw.get("expected_ids", ())),
            verified=bool(raw.get("verified", False)),
        )
    has_error = bool(raw.get("has_error", False))
    slice_name: Literal["gec_detection", "false_alarm"] = (
        "gec_detection" if has_error else "false_alarm"
    )
    return EvalCase(
        case_id=str(raw["id"]),
        slice_name=slice_name,
        cefr=str(raw.get("cefr", "A1")),
        input_text=str(raw["input"]),
        expected_status="amber" if has_error else "green",
        expected_rule_id=str(raw.get("rule_id", "NONE")),
        verified=bool(raw.get("verified", False)),
    )


def load_eval_cases(cases_dir: Path = DEFAULT_CASES_DIR) -> tuple[list[EvalCase], dict[str, str]]:
    """Load all `*.jsonl` files under `cases_dir` with SHA-256 file hashes."""
    cases: list[EvalCase] = []
    hashes: dict[str, str] = {}
    if not cases_dir.is_dir():
        return cases, hashes
    for path in sorted(cases_dir.glob("*.jsonl")):
        hashes[path.name] = _file_sha256(path)
        for line in path.read_text(encoding="utf-8").splitlines():
            stripped = line.strip()
            if not stripped:
                continue
            cases.append(_parse_case_row(json.loads(stripped)))
    return cases, hashes


def stub_predictor(case: EvalCase) -> tuple[TurnPrediction, int]:
    """Deterministic offline CI stub predictor (zero network, zero live telemetry)."""
    if case.slice_name == "german_gate":
        verdict = detect_german_turn(case.input_text)
        status = "green" if verdict.is_german else "rose"
        return TurnPrediction(status=status, rule_id="NONE"), 0
    if case.slice_name == "rag_retrieval":
        return TurnPrediction(
            status="green",
            rule_id="NONE",
            retrieved_ids=case.expected_ids,
            abstained=not bool(case.expected_ids),
        ), 0
    return TurnPrediction(
        status=case.expected_status,
        rule_id=case.expected_rule_id,
        tone_matched=(case.expected_status == "green"),
    ), 0


class EvalRunner:
    """Executes k=5 evaluation runs and persists reproducibility manifests."""

    def __init__(
        self,
        *,
        predictor: PredictFn = stub_predictor,
        model_id: str = "stub-offline-v1",
        provider: str = "stub",
        case_file_hashes: dict[str, str] | None = None,
        repo_root: Path | None = None,
    ) -> None:
        self._predictor = predictor
        self._model_id = model_id
        self._provider = provider
        self._case_file_hashes = dict(case_file_hashes or {})
        self._repo_root = repo_root or Path(__file__).resolve().parent.parent

    def _prompt_hashes(self) -> dict[str, str]:
        hashes: dict[str, str] = {}
        for name in ("npc_character", "streamer_coach"):
            path = INSTRUCTIONS_DIR / f"{name}.md"
            if path.is_file():
                hashes[f"{name}.md"] = load_instruction(name).sha256
        return hashes

    def run_suite(
        self,
        cases: Sequence[EvalCase],
        *,
        k: int = 5,
    ) -> tuple[EvalMetrics, list[CaseOutcome], RunProvenance]:
        """Run every case `k` times and return `(EvalMetrics, CaseOutcomes, RunProvenance)`."""
        t0 = time.perf_counter()
        k_safe = max(1, k)
        outcomes: list[CaseOutcome] = []
        first_preds: dict[str, TurnPrediction] = {}
        total_tokens = 0

        for case in cases:
            preds: list[TurnPrediction] = []
            for _ in range(k_safe):
                pred, tokens = self._predictor(case)
                preds.append(pred)
                total_tokens += tokens
            first_preds[case.case_id] = preds[0]
            outcomes.append(aggregate_case_runs(case, preds))

        metrics = compute_eval_metrics(cases, outcomes, first_preds)
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        git_sha, dirty = _git_status_provenance(self._repo_root)
        provenance = RunProvenance(
            git_sha=git_sha,
            dirty_tree=dirty,
            model_id=self._model_id,
            provider=self._provider,
            prompt_hashes=self._prompt_hashes(),
            case_file_hashes=self._case_file_hashes,
            k_runs=k_safe,
            total_latency_ms=elapsed_ms,
            total_tokens=total_tokens,
        )
        return metrics, outcomes, provenance


def save_run_manifest(
    *,
    metrics: EvalMetrics,
    outcomes: Sequence[CaseOutcome],
    provenance: RunProvenance,
    runs_dir: Path = DEFAULT_RUNS_DIR,
) -> Path:
    """Persist an eval run JSON manifest into gitignored `evals/runs/`."""
    runs_dir.mkdir(parents=True, exist_ok=True)
    ts = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
    safe_model = provenance.model_id.replace("/", "_").replace(":", "_")
    out_path = runs_dir / f"{ts}-{safe_model}.json"
    payload = {
        "provenance": asdict(provenance),
        "metrics": asdict(metrics),
        "outcomes": [asdict(o) for o in outcomes],
    }
    out_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    return out_path


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="DeutschHarness k=5 Eval Runner")
    parser.add_argument(
        "--model",
        default="stub",
        choices=("stub",),
        help="Model predictor to run (offline 'stub' only until live eval wiring)",
    )
    parser.add_argument("--k", type=int, default=5, help="Number of runs per case (default: 5)")
    parser.add_argument("--cases-dir", type=Path, default=DEFAULT_CASES_DIR)
    parser.add_argument("--runs-dir", type=Path, default=DEFAULT_RUNS_DIR)
    args = parser.parse_args(argv)

    cases, hashes = load_eval_cases(args.cases_dir)
    runner = EvalRunner(
        predictor=stub_predictor,
        model_id="stub",
        provider="stub",
        case_file_hashes=hashes,
    )
    metrics, outcomes, provenance = runner.run_suite(cases, k=args.k)
    manifest = save_run_manifest(
        metrics=metrics,
        outcomes=outcomes,
        provenance=provenance,
        runs_dir=args.runs_dir,
    )
    print(
        json.dumps(
            {
                "manifest": str(manifest),
                "verified_count": metrics.verified_count,
                "unverified_count": metrics.unverified_count,
                "pass_pow_k": metrics.pass_pow_k,
                "git_sha": provenance.git_sha,
            },
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
