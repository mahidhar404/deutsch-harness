"""Phase 5: Hand-Readable Failure Reports & Multi-Model Eval Comparison Table."""

from __future__ import annotations

from collections.abc import Sequence

from evals.contracts import CaseOutcome, EvalMetrics, RunProvenance


def format_failure_report(outcomes: Sequence[CaseOutcome]) -> str:
    """Render a crisp, hand-readable per-failure listing separating verified vs unverified."""
    failures = [o for o in outcomes if not o.pass_pow_k]
    if not failures:
        return "All evaluated cases passed k/k runs (0 failures)."
    lines = ["## Eval Failures"]
    for item in failures:
        tag = "VERIFIED" if item.verified else "UNVERIFIED"
        detail = item.sample_failure or "failed consistency check"
        lines.append(f"- [{tag}] `{item.case_id}` ({item.passes}/{item.k_runs} passed): {detail}")
    return "\n".join(lines)


def format_model_comparison_table(
    runs: Sequence[tuple[RunProvenance, EvalMetrics]],
) -> str:
    """Render a Markdown comparison table across Vertex Hydrogen, DeepSeek, Ollama & Stub."""
    header = (
        "| Provider | Model | Verified | Precision | Recall | False Alarm | "
        "pass^k | RAG Recall@k | RAG MRR | Latency (ms) |\n"
        "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|"
    )
    rows = [header]
    for prov, met in runs:
        rows.append(
            f"| {prov.provider} | `{prov.model_id}` | {met.verified_count} | "
            f"{met.precision:.2%} | {met.recall:.2%} | {met.false_alarm_rate:.2%} | "
            f"{met.pass_pow_k:.2%} | {met.rag_recall_at_k:.2%} | {met.rag_mrr:.3f} | "
            f"{prov.total_latency_ms} |"
        )
    return "\n".join(rows)
