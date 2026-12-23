"""Phase 5 offline tests covering E5.1–E5.5 verification gates, false alarms & provenance."""

from __future__ import annotations

import json
from dataclasses import replace
from pathlib import Path

from evals.contracts import EvalCase
from evals.gate import RegressionGate
from evals.metrics import TurnPrediction
from evals.report import format_failure_report, format_model_comparison_table
from evals.runner import EvalRunner, load_eval_cases, main, save_run_manifest, stub_predictor


def test_e5_1_human_verification_gate_excludes_unverified_failures() -> None:
    """E5.1: Failing unverified cases are reported separately and NEVER fail verified metrics."""
    cases = [
        EvalCase(
            "v1",
            "gec_detection",
            "A1",
            "Ich fahre mit der Bus.",
            "amber",
            "PREP_DAT_FIXED",
            verified=True,
        ),
        EvalCase(
            "v2", "false_alarm", "A1", "Ich fahre mit dem Bus.", "green", "NONE", verified=True
        ),
        EvalCase(
            "u1",
            "gec_detection",
            "A1",
            "Das Tisch ist groß.",
            "amber",
            "ART_GENDER",
            verified=False,
        ),
    ]

    def predictor(case: EvalCase) -> tuple[TurnPrediction, int]:
        if not case.verified:
            return TurnPrediction(status="green", rule_id="NONE"), 50  # 100% wrong on unverified
        return stub_predictor(case)

    metrics, outcomes, _ = EvalRunner(predictor=predictor).run_suite(cases, k=5)
    assert metrics.verified_count == 2
    assert metrics.unverified_count == 1
    assert metrics.recall == 1.0
    assert metrics.false_alarm_rate == 0.0
    assert metrics.pass_pow_k == 1.0

    report = format_failure_report(outcomes)
    assert "[UNVERIFIED] `u1`" in report


def test_e5_2_e5_3_false_alarm_ceiling_and_pass_pow_k_variance() -> None:
    """E5.2 & E5.3: Catches false alarms on clean German and k=5 flaky variance in pass^k."""
    clean_cases = [
        EvalCase(
            f"ok-{i}",
            "false_alarm",
            "A1",
            f"Ich wohne in Hamburg {i}.",
            "green",
            "NONE",
            verified=True,
        )
        for i in range(20)
    ]
    gec_case = EvalCase(
        "err-1",
        "gec_detection",
        "A1",
        "Ich fahre mit der Bus.",
        "amber",
        "PREP_DAT_FIXED",
        verified=True,
    )
    calls = {"err-1": 0}

    def flaky_predictor(case: EvalCase) -> tuple[TurnPrediction, int]:
        if case.case_id == "ok-0":
            return TurnPrediction(status="amber", rule_id="ART_GENDER"), 10  # 1/20 = 5% FA
        if case.case_id == "err-1":
            calls["err-1"] += 1
            if calls["err-1"] == 3:
                return TurnPrediction(status="green", rule_id="NONE"), 10  # flaky miss on run 3
            return TurnPrediction(status="amber", rule_id="PREP_DAT_FIXED"), 10
        return stub_predictor(case)

    metrics, outcomes, _ = EvalRunner(predictor=flaky_predictor).run_suite(
        [*clean_cases, gec_case], k=5
    )
    assert metrics.false_alarm_rate == 0.05
    err_outcome = next(o for o in outcomes if o.case_id == "err-1")
    assert err_outcome.passes == 4
    assert err_outcome.pass_at_k is True
    assert err_outcome.pass_pow_k is False


def test_e5_4_ci_regression_gate_blocks_synthetic_drop() -> None:
    """E5.4: Synthetic -0.05 recall drop or >5% false alarm fails RegressionGate loudly."""
    cases = [
        EvalCase(
            "c1", "gec_detection", "A1", "mit der Bus", "amber", "PREP_DAT_FIXED", verified=True
        ),
        EvalCase("c2", "false_alarm", "A1", "mit dem Bus", "green", "NONE", verified=True),
        EvalCase(
            "c3",
            "rag_retrieval",
            "A1",
            "mit dem Bus",
            "green",
            "NONE",
            expected_ids=("clip:1",),
            verified=True,
        ),
        EvalCase(
            "c4",
            "rag_retrieval",
            "A1",
            "quantum unicorns",
            "green",
            "NONE",
            expected_ids=(),
            verified=True,
        ),
    ]
    baseline, _, prov = EvalRunner().run_suite(cases, k=5)
    gate = RegressionGate()

    ok_same, reasons_same = gate.check_regression(baseline, baseline)
    assert ok_same is True
    assert reasons_same == []

    regressed = replace(baseline, recall=baseline.recall - 0.05, false_alarm_rate=0.08)
    ok_bad, reasons_bad = gate.check_regression(baseline, regressed)
    assert ok_bad is False
    assert any("recall regressed" in r for r in reasons_bad)
    assert any("false_alarm_rate" in r for r in reasons_bad)

    table = format_model_comparison_table([(prov, baseline)])
    assert "`stub-offline-v1`" in table


def test_e5_5_provenance_manifest_and_cli_runner(tmp_path: Path) -> None:
    """E5.5: CLI runner loads real grammar_core.jsonl and saves full provenance JSON."""
    cases, hashes = load_eval_cases()
    assert len(cases) >= 10
    assert "grammar_core.jsonl" in hashes

    rc = main(["--model", "stub", "--k", "5", "--runs-dir", str(tmp_path)])
    assert rc == 0
    saved = list(tmp_path.glob("*-stub.json"))
    assert len(saved) == 1
    data = json.loads(saved[0].read_text(encoding="utf-8"))
    prov = data["provenance"]
    assert prov["k_runs"] == 5
    assert prov["model_id"] == "stub"
    assert "npc_character.md" in prov["prompt_hashes"]
    assert "grammar_core.jsonl" in prov["case_file_hashes"]
    assert prov["git_sha"]

    # Direct save helper sanity
    m, o, p = EvalRunner(case_file_hashes=hashes).run_suite(cases[:2], k=2)
    path2 = save_run_manifest(metrics=m, outcomes=o, provenance=p, runs_dir=tmp_path)
    assert path2.is_file()
