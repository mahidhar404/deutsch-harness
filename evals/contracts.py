"""Phase 5 Architectural Contracts: Portfolio-Grade Evals (k=5 pass^k, RAG Metrics & CI Gate).

Mahi-Ownership Rule: Draft eval cases carry `verified=False` and stay strictly excluded from
regression pass/fail gating until Mahi reviews and sets `verified=True`.
Implementation Status: ARCHITECTURAL INTERFACE SCAFFOLD (ready for Mahi to implement).

TODO(mahi) — Phase 5 Implementation Checklist:
1. Curate starter JSONL suites in `evals/cases/` bootstrapped from downloaded corpora:
   - `falko_merlin_gec.jsonl` (real learner grammar errors, `verified=False` until Mahi signs off).
   - `tatoeba_clean_false_alarm.jsonl` (clean native German for strict false-alarm testing).
   - `universal_cefr_difficulty.jsonl` (A1-C2 difficulty & tone calibration).
   - `rag_retrieval.jsonl` (query -> expected clip/memory IDs + out-of-scope abstention cases).
2. Implement deterministic scorers in `evals/scoring.py` (precision/recall, false-alarm rate,
   English-slip block rate, `pass^k`, RAG `Recall@k`, `MRR`, abstention accuracy).
3. Implement `evals/runner.py` (`k=5` provenance runner writing JSON into gitignored `evals/runs/`)
   and `evals/report.py` (DeepSeek vs. local Ollama comparison + hand-readable failure list).
4. Implement `evals/gate.py` blocking CI merges if verified metrics regress beyond tolerance.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Literal, Protocol

EvalSlice = Literal["gec_detection", "false_alarm", "german_gate", "tone_matching", "rag_retrieval"]


@dataclass(frozen=True)
class EvalCase:
    """Single versioned evaluation case with explicit human verification gate."""

    case_id: str
    slice_name: EvalSlice
    cefr: str
    input_text: str
    expected_status: str
    expected_rule_id: str
    expected_ids: tuple[str, ...] = ()
    verified: bool = False  # MUST be True to count toward CI regression gate!


@dataclass(frozen=True)
class CaseOutcome:
    """Outcome of running one case k times for pass^k reliability measurement."""

    case_id: str
    verified: bool
    k_runs: int
    passes: int
    pass_at_k: bool
    pass_pow_k: bool
    sample_failure: str | None = None


@dataclass(frozen=True)
class EvalMetrics:
    """Aggregated deterministic evaluation metrics (verified vs. unverified reported separately)."""

    verified_count: int
    unverified_count: int
    precision: float
    recall: float
    false_alarm_rate: float
    german_gate_accuracy: float
    tone_match_accuracy: float
    pass_pow_k: float
    rag_recall_at_k: float
    rag_mrr: float
    rag_abstention_accuracy: float


@dataclass(frozen=True)
class RunProvenance:
    """Reproducibility manifest written alongside every eval run."""

    git_sha: str
    dirty_tree: bool
    model_id: str
    provider: str
    prompt_hashes: dict[str, str]
    case_file_hashes: dict[str, str]
    k_runs: int
    total_latency_ms: int
    total_tokens: int


class EvalRunnerProtocol(Protocol):
    """Executes k=5 evaluation runs offline (stub) or against DeepSeek / local Ollama."""

    def run_suite(
        self,
        cases: Sequence[EvalCase],
        *,
        k: int = 5,
    ) -> tuple[EvalMetrics, list[CaseOutcome], RunProvenance]: ...


class RegressionGateProtocol(Protocol):
    """Blocks CI merges whenever verified metrics drop beyond configured tolerance."""

    def check_regression(
        self,
        baseline: EvalMetrics,
        candidate: EvalMetrics,
    ) -> tuple[bool, list[str]]: ...
