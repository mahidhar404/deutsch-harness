# Spec: Phase 5 — Portfolio-Grade Evals (`k=5` `pass^k`, RAG Metrics & CI Regression Gate)

> **Branch:** `experiment`
> **Mahi-Ownership Guard:** Never modifies `evals/cases/*` or `context/grammar_rules.toml`. Draft/unverified cases (`verified=False`) are reported separately and NEVER gate CI regressions.

## 1. Modules
- `evals/metrics.py`: Deterministic precision, recall, false-alarm rate, German-gate accuracy, tone-match accuracy, `pass^k`, RAG `Recall@k`, `MRR`, and abstention accuracy.
- `evals/runner.py`: `k=5` runner (`python -m evals.runner --model stub --k 5`) writing full `RunProvenance` JSON into gitignored `evals/runs/`.
- `evals/report.py`: Multi-model comparison table (Vertex Hydrogen vs. DeepSeek vs. Ollama vs. Stub) + hand-readable per-failure listing.
- `evals/gate.py`: `RegressionGate` deterministically failing CI on verified metric regressions.
- `evals/tests/test_evals.py`: Offline tests covering `E5.1–E5.5`.
