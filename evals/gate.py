"""Phase 5: Deterministic CI Regression Gate (Verified Cases Only)."""

from __future__ import annotations

from dataclasses import dataclass

from evals.contracts import EvalMetrics

MAX_FALSE_ALARM_CEILING = 0.05


@dataclass(frozen=True)
class GateTolerance:
    """Maximum allowed regression deltas on verified evaluation metrics."""

    max_drop: float = 0.02
    max_false_alarm_increase: float = 0.01
    false_alarm_ceiling: float = MAX_FALSE_ALARM_CEILING


class RegressionGate:
    """Deterministically blocks CI merges whenever verified metrics drop beyond tolerance."""

    def __init__(self, tolerance: GateTolerance | None = None) -> None:
        self._tol = tolerance or GateTolerance()

    def check_regression(
        self,
        baseline: EvalMetrics,
        candidate: EvalMetrics,
    ) -> tuple[bool, list[str]]:
        """Compare candidate vs. baseline strictly on verified metrics."""
        reasons: list[str] = []
        if baseline.verified_count > 0 and candidate.verified_count < baseline.verified_count:
            reasons.append(
                f"Verified case count shrank from {baseline.verified_count} "
                f"to {candidate.verified_count}"
            )

        higher_is_better = (
            ("precision", baseline.precision, candidate.precision),
            ("recall", baseline.recall, candidate.recall),
            ("german_gate_accuracy", baseline.german_gate_accuracy, candidate.german_gate_accuracy),
            ("tone_match_accuracy", baseline.tone_match_accuracy, candidate.tone_match_accuracy),
            ("pass_pow_k", baseline.pass_pow_k, candidate.pass_pow_k),
            ("rag_recall_at_k", baseline.rag_recall_at_k, candidate.rag_recall_at_k),
            ("rag_mrr", baseline.rag_mrr, candidate.rag_mrr),
            (
                "rag_abstention_accuracy",
                baseline.rag_abstention_accuracy,
                candidate.rag_abstention_accuracy,
            ),
        )
        for name, base_val, cand_val in higher_is_better:
            if cand_val < (base_val - self._tol.max_drop):
                reasons.append(
                    f"{name} regressed from {base_val:.4f} to {cand_val:.4f} "
                    f"(allowed drop <= {self._tol.max_drop:.4f})"
                )

        if candidate.false_alarm_rate > self._tol.false_alarm_ceiling:
            reasons.append(
                f"false_alarm_rate {candidate.false_alarm_rate:.4f} exceeded "
                f"ceiling {self._tol.false_alarm_ceiling:.4f}"
            )
        elif candidate.false_alarm_rate > (
            baseline.false_alarm_rate + self._tol.max_false_alarm_increase
        ):
            reasons.append(
                f"false_alarm_rate increased from {baseline.false_alarm_rate:.4f} "
                f"to {candidate.false_alarm_rate:.4f}"
            )

        return len(reasons) == 0, reasons
