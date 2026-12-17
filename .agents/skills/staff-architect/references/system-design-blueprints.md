# Reference: 10 Production AI System Design Blueprints

Distilled from `awesome-generative-ai-guide/interview_prep/system-design/*/README.md` and `code/` for architecture reuse in **DeutschHarness**.

## 1. Recurring Production Code Patterns to Reuse

| Pattern | Source in Guide | Direct Application in DeutschHarness |
|---|---|---|
| **Deterministic Policy Engine + Bounded Model Envelope** | `document-decisioning/code/policy.py`, `llm.py` | `backend/planner.py` + `backend/lexicon.py` enforce FSRS due words, day locks, and B1 syllabus rules deterministically before/after any LLM call. |
| **Tamper-Evident Hash-Chained Append-Only Audit Log** | `document-decisioning/code/audit.py`, `security-compliance-agent/code/audit.py` | `backend/store.py` + `backend/events.py` enforce append-only history/telemetry with pinned model ID + prompt hash + deterministic replay. |
| **TypedDict State Graph + Business-Owned Step Cap** | `customer-support-agent/code/support_agent.py`, `coding-agent/code/agent.py` | `agent/structured.py` owns `MAX_RETRIES` explicitly in code instead of relying on framework defaults or prompt wishes. |
| **Relevance Floor + Grounding & Injection Gate** | `customer-support-agent/code/kb.py`, `support_agent.py` | `backend/rag.py` applies calibrated relevance floors (return empty rather than noise) and treats retrieved/user text strictly as untrusted data. |
| **Executable Verifier Decides Done** | `coding-agent/code/sandbox.py`, `agent.py` | Deterministic `backend/lexicon.py` + Pydantic schema validation decide whether generated German is acceptable — never LLM self-grading. |
| **Per-Stage Latency Budget Accounting** | `voice-support-agent/code/turn_graph.py` | Track `planner_ms`, `rag_ms`, `character_llm_ms`, `lexicon_ms`, `coach_llm_ms` in telemetry so optimization attacks the real bottleneck. |
| **Boundary PII Masking + Per-Field Confidence Floor** | `document-decisioning/code/documents.py` | Redact sensitive tokens/secrets at boundaries and surface explicit confidence/errors rather than silently masking failures. |
| **Defense-in-Depth Static + Engine Sandbox** | `text-to-sql-analytics/code/guardrails.py`, `db.py` | Enforce append-only rules both in `Store` method contracts and collection-level write guards; isolate test Chroma via `conftest.py`. |
| **Provider-Agnostic Model Wrapper + Offline CI Stub** | All 10 `code/llm.py` | `agent/models.py` (`ModelClient` protocol) + `agent/stub.py` so CI tests run offline at zero cost (never silently swallow live errors with `except Exception: pass`). |

## 2. Empirical Anchors for Whiteboard Defense

- **Reliability vs. Mean (`tau2-bench`)**: ~61% `pass@1` collapses to ~25% `pass^8` — always report `pass^k`, not just single-run averages.
- **Harness Beats Raw Model**: Spider 2.0 enterprise SQL (~74–90%+ engineered system vs. ~26–42% generic scaffold); SWE-bench Verified (minimal prompt + 2 well-engineered tools beat prior SOTA).
- **Multi-Agent Cost (`Anthropic research`)**: Multi-agent boosted deep research by +90.2% at **~15x tokens** — justify every extra agent with empirical evals.
- **Human Fallback Is Non-Optional**: Klarna automated 2.3M chats then walked back to rehire humans when deflection degraded resolution; Intercom Fin Voice picked cascaded `ASR->LLM->TTS` over speech-to-speech specifically for inspectable guardrail seams.
- **Cascading Extraction Errors**: OHRBench (-14% QA from OCR/parse errors); Ontario clinical scribe audit (45% fabricated, 60% wrong meds, 85% missed mental-health details); Text-to-SQL benchmark audit (53–63% annotation errors). Always audit data & labels before tuning prompts.
- **Build vs. Buy & Anti-Lock-In**: Buy commodity plumbing; build proprietary data/evals/workflow/policy logic. Abstract model providers, own the eval suite, and ask: *"Does a better base model kill us or make us better?"*
