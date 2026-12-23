"""Phase 5: Deterministic Eval Metrics Engine (Verified-Only Gating, pass^k & RAG Metrics)."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass

from evals.contracts import CaseOutcome, EvalCase, EvalMetrics


@dataclass(frozen=True)
class TurnPrediction:
    """Single predicted outcome for one eval case execution."""

    status: str
    rule_id: str
    tone_matched: bool = False
    retrieved_ids: tuple[str, ...] = ()
    abstained: bool = False


def evaluate_single_prediction(case: EvalCase, pred: TurnPrediction) -> tuple[bool, str | None]:
    """Compare one predicted result against an `EvalCase` deterministically."""
    if case.slice_name == "rag_retrieval":
        if not case.expected_ids:
            ok = pred.abstained and len(pred.retrieved_ids) == 0
            return ok, None if ok else f"Expected abstention, got {pred.retrieved_ids}"
        ok = any(eid in pred.retrieved_ids for eid in case.expected_ids)
        return (
            ok,
            None if ok else f"Missed expected IDs {case.expected_ids} in {pred.retrieved_ids}",
        )

    if case.slice_name == "tone_matching":
        want_match = case.expected_status == "green"
        ok = pred.status == case.expected_status and pred.tone_matched == want_match
        if not ok:
            return False, (
                f"Expected status={case.expected_status} tone={want_match}, "
                f"got status={pred.status} tone={pred.tone_matched}"
            )
        return True, None

    status_ok = pred.status == case.expected_status
    rule_ok = case.expected_rule_id in ("", "ANY") or pred.rule_id == case.expected_rule_id
    if status_ok and rule_ok:
        return True, None
    return False, (
        f"Expected ({case.expected_status}, {case.expected_rule_id}), "
        f"got ({pred.status}, {pred.rule_id})"
    )


def aggregate_case_runs(case: EvalCase, predictions: Sequence[TurnPrediction]) -> CaseOutcome:
    """Aggregate `k` independent runs of one case into `pass@k` and `pass^k`."""
    k_runs = len(predictions)
    passes = 0
    sample_failure: str | None = None
    for pred in predictions:
        ok, err = evaluate_single_prediction(case, pred)
        if ok:
            passes += 1
        elif sample_failure is None:
            sample_failure = err
    return CaseOutcome(
        case_id=case.case_id,
        verified=case.verified,
        k_runs=k_runs,
        passes=passes,
        pass_at_k=passes > 0,
        pass_pow_k=(k_runs > 0 and passes == k_runs),
        sample_failure=sample_failure,
    )


def _safe_rate(num: int, den: int, *, default: float = 1.0) -> float:
    return round(num / den, 4) if den > 0 else default


def _compute_rag_metrics(
    rag_pairs: Sequence[tuple[EvalCase, TurnPrediction]],
) -> tuple[float, float, float]:
    answerable = [(c, p) for c, p in rag_pairs if c.expected_ids]
    unanswerable = [(c, p) for c, p in rag_pairs if not c.expected_ids]

    recall_hits = 0
    mrr_sum = 0.0
    for case, pred in answerable:
        best_rank: int | None = None
        for idx, rid in enumerate(pred.retrieved_ids, start=1):
            if rid in case.expected_ids:
                best_rank = idx
                break
        if best_rank is not None:
            recall_hits += 1
            mrr_sum += 1.0 / best_rank

    abstain_hits = sum(1 for _, p in unanswerable if p.abstained and not p.retrieved_ids)
    recall_at_k = _safe_rate(recall_hits, len(answerable), default=1.0)
    mrr = round(mrr_sum / len(answerable), 4) if answerable else 1.0
    abstain_acc = _safe_rate(abstain_hits, len(unanswerable), default=1.0)
    return recall_at_k, mrr, abstain_acc


def _tally_gec_confusion(
    pairs: Sequence[tuple[EvalCase, TurnPrediction]],
) -> tuple[int, int, int, int]:
    tp = fp = fn = tn = 0
    for case, pred in pairs:
        has_error = case.expected_status != "green"
        pred_error = pred.status != "green"
        if has_error and pred_error:
            tp += 1
        elif not has_error and pred_error:
            fp += 1
        elif has_error and not pred_error:
            fn += 1
        else:
            tn += 1
    return tp, fp, fn, tn


def compute_eval_metrics(
    cases: Sequence[EvalCase],
    outcomes: Sequence[CaseOutcome],
    first_predictions: dict[str, TurnPrediction],
) -> EvalMetrics:
    """Compute metrics strictly over `verified=True` cases while counting unverified separately."""
    verified_count = sum(1 for c in cases if c.verified)
    unverified_count = len(cases) - verified_count

    cases_by_id = {c.case_id: c for c in cases if c.verified}
    verified_outcomes = [o for o in outcomes if o.verified and o.case_id in cases_by_id]

    gec_pairs: list[tuple[EvalCase, TurnPrediction]] = []
    rag_pairs: list[tuple[EvalCase, TurnPrediction]] = []
    german_outcomes: list[CaseOutcome] = []
    tone_outcomes: list[CaseOutcome] = []

    for outcome in verified_outcomes:
        case = cases_by_id[outcome.case_id]
        pred = first_predictions.get(case.case_id)
        if pred is None:
            continue
        if case.slice_name in ("gec_detection", "false_alarm"):
            gec_pairs.append((case, pred))
        elif case.slice_name == "german_gate":
            german_outcomes.append(outcome)
        elif case.slice_name == "tone_matching":
            tone_outcomes.append(outcome)
        elif case.slice_name == "rag_retrieval":
            rag_pairs.append((case, pred))

    tp, fp, fn, tn = _tally_gec_confusion(gec_pairs)
    precision = _safe_rate(tp, tp + fp, default=1.0)
    recall = _safe_rate(tp, tp + fn, default=1.0)
    false_alarm_rate = _safe_rate(fp, fp + tn, default=0.0)
    german_gate_acc = _safe_rate(
        sum(1 for o in german_outcomes if o.pass_pow_k),
        len(german_outcomes),
        default=1.0,
    )
    tone_acc = _safe_rate(
        sum(1 for o in tone_outcomes if o.pass_pow_k),
        len(tone_outcomes),
        default=1.0,
    )
    pass_pow_k = _safe_rate(
        sum(1 for o in verified_outcomes if o.pass_pow_k),
        len(verified_outcomes),
        default=1.0,
    )
    rag_recall, rag_mrr, rag_abstain = _compute_rag_metrics(rag_pairs)

    return EvalMetrics(
        verified_count=verified_count,
        unverified_count=unverified_count,
        precision=precision,
        recall=recall,
        false_alarm_rate=false_alarm_rate,
        german_gate_accuracy=german_gate_acc,
        tone_match_accuracy=tone_acc,
        pass_pow_k=pass_pow_k,
        rag_recall_at_k=rag_recall,
        rag_mrr=rag_mrr,
        rag_abstention_accuracy=rag_abstain,
    )
