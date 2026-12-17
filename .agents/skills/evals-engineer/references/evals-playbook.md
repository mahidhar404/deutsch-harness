# Reference: AI Evals Playbook, Formulas & Misconceptions

Distilled from `awesome-generative-ai-guide/free_courses/ai_evals_for_everyone/` (chapters 1–10) and `youtube/ai-evals-starter-kit.md`.

## 1. Key RAG & Reliability Metrics

- **Recall@k**: Fraction of relevant gold items appearing in the top $k$ retrieved results.
- **MRR (Mean Reciprocal Rank)**: $\frac{1}{|Q|}\sum_{i=1}^{|Q|}\frac{1}{\text{rank}_i}$ where $\text{rank}_i$ is the position of the first relevant item.
- **Context Precision@k**: $\frac{\sum \text{Precision@k}}{\text{total relevant items in top } K}$ (rewards ranking relevant items higher).
- **Context Recall**: $\frac{|\text{GT sentences attributable to context}|}{|\text{total GT sentences}|}$.
- **Faithfulness (Groundedness)**: $\frac{|\text{claims in answer inferred from context}|}{|\text{total claims in answer}|}$.
- **Reliability (`pass^k`)**: Probability that all $k$ independent trials of a task succeed ($\tau^2$-bench). Always report alongside mean pass rate.
- **Judge Calibration**: Cohen's $\kappa$ / percent agreement against SME-labeled ground truth (target ~85–90%); always verify judges with obvious canary fail cases before trusting them.

## 2. Priority Matrix (Impact × Reliability × Cost)

| Quadrant | Action | Examples |
|---|---|---|
| **High Impact + Low Cost** | **Must Have (100% inline / CI)** | Schema checks, B1 lexicon validation, `rule_id` validity, injection markers, latency/error rates |
| **High Impact + High Cost** | **Strategic Investment (Sampled / Offline)** | Calibrated LLM judges (naturalness, scaffold relevance, faithfulness), SME trace review |
| **Low Impact + Low Cost** | **Nice to Have** | Token length distributions, basic usage stats |
| **Low Impact + High Cost** | **Avoid** | Heavy LLM judging on trivial formatting properties |

## 3. 12 Common Eval Misconceptions & 4 Anti-Patterns to Catch

**Anti-Patterns:**
1. **Evaluation Drift** — measuring what is easy instead of what matters to the learner.
2. **Metric Overload** — dashboards with 20 metrics nobody acts on (keep 3–5 actionable ones).
3. **Calibration Neglect** — deploying an LLM judge without checking agreement against human labels.
4. **Coverage Obsession** — waiting for 500 cases before starting instead of 10–20 sharp real cases.

**Misconceptions to reject in reviews:**
- Public benchmarks predict product quality (*Benchmark Illusion*).
- Engineers alone can define domain eval rubrics (domain/pedagogy judgment is required).
- Code-based metrics are "too simple" (they are the fastest, cheapest, most reliable first layer).
- Synthetic AI-generated datasets are enough for initial golden sets (they hide real messiness).
- Offline evals replace A/B testing (complementary: offline = *"safe to try"*, online = *"actually better for learners"*).
- Eval metrics stay static forever (retire, update, and add metrics as failure modes shift).

## 4. Signal–Metric Divergence Discovery Loop

1. Watch explicit signals (corrections, flags) + implicit signals (retries, rephrasing, abandoning a scene, repeated identical errors).
2. Priority-sample suspicious traces (high priority: errors/safety; medium: anomalies; low: routine).
3. If signals spike while existing eval metrics look green -> **Signal–Metric Divergence**.
4. Run blind human trace review -> name the missing failure category -> add a new metric + fold the trace into versioned `evals/cases/`.
