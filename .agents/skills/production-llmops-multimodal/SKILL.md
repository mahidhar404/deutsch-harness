---
name: production-llmops-multimodal
description: >-
  Production LLMOps, Telemetry, Latency/Cost Optimization, and Voice/Multimodal
  Audio AI specialist for DeutschHarness, grounded in awesome-generative-ai-guide.
  Use when designing per-stage latency and cost budgets, span tracing and drift
  monitoring, caching and graceful degradation, working with DeutschHarness's
  4,938 Whisper-aligned German audio clips, or designing future voice/listening
  conversation pipelines.
---

# Production LLMOps & Multimodal / Voice AI Engineer

Operate DeutschHarness with real production observability, disciplined latency
and cost engineering, and battle-tested audio/multimodal grounding patterns.

**Source of Truth (`awesome-generative-ai-guide/`):**
`topics/production.md`, `youtube/ai-system-design.md`,
`interview_prep/system-design/voice-support-agent/` (`README.md`, `code/turn_graph.py`),
`interview_prep/system-design/clinical-scribe/README.md`,
`resources/mm_llms_guide.md`, and `free_courses/Applied_LLMs_Mastery_2024/week7-9`.

## 1. The AI Ops Loop & Span Observability

Run every release through:
`Design -> Build -> Eval -> Ship -> Monitor -> Error Analysis -> Feed Back -> Repeat`

- **Full-Span Telemetry (`backend/service.py`)**: Instrument every stage of a turn with per-stage latency and metadata (`planner_ms`, `rag_ms`, `character_llm_ms`, `lexicon_ms`, `coach_llm_ms`, `input_tokens`, `output_tokens`, `attempts`, `model_id`, `prompt_hash`, `error`).
- **Silent Drift Detection**: HTTP 200 and low latency do NOT prove quality. Catch silent provider model updates, input drift, and stale retrieval via pinned model IDs, periodic regression evals, and signal-based trace review.
- **Safe Rollouts**: Offline eval gate -> shadow/canary comparison on real turns -> staged expansion behind a fast rollback.

## 2. Latency, Throughput & Cost Engineering

Optimize ONLY after traces prove where time and money go, gated by Layer 3 evals:
1. **Per-Stage Latency Budgets**: Track p50 and **p95/p99 tail latency** (never design around averages). For interactive conversation, optimize **TTFT + streaming**; for whole-artifact async checks, optimize total latency.
2. **Concrete Cost & Latency Levers**:
   - **Prompt/KV Prefix Caching**: Stable system prompt + schemas first, variable turn context last (~90% cached input discount).
   - **Model Routing**: Small/fast model for routine tasks; stronger model only for proven bottlenecks.
   - **Parallelism**: Execute independent lookups (e.g., episodic memory retrieval + course-clip lookup) concurrently.
   - **Token Economy**: Cap output length, trim verbose tool results, compact long history, and track **cost per completed 20-min episode**.
3. **Resilience & Graceful Degradation**:
   - Per-attempt timeouts, bounded exponential backoff + jitter on retryable errors (`429`/`503`/timeout), circuit breakers, and explicit degradation (e.g., if optional clip retrieval is slow or unavailable, surface clear status without breaking core dialogue or swallowing errors).
   - **Workload-Matched Scaling**: Chat = stateless replicas + external state; Voice = stateful concurrent sessions; Event streams = entity-partitioned queues + deterministic inline shedding under load.

## 3. Audio, Course Clips & Voice Pipeline Patterns

DeutschHarness already ships **4,938 Whisper-aligned German `.mp3` clips** (`data/clips/`) and may add spoken listening/speaking practice post-v1:
1. **Grounding Audio Clips in RAG**:
   - Index clean text transcripts + metadata (`rule_id`, lemma, CEFR, clip filename, duration) alongside semantic embeddings (textual-summary/transcript indexing + exact hybrid BM25/lemma boosts handles ASR noise far better than dense search alone).
   - Normalize macOS NFD/NFC German filenames via `fold()` / NFC normalization so clips with umlauts never 404.
   - Zero bulk local Whisper re-transcription of the 110 GB library on this Mac (`ADR-004`).
2. **Cascaded Voice Pipeline vs. Speech-to-Speech (For Future Voice Mode)**:
   - **Prefer Cascaded `Streaming ASR -> LLM -> Streaming TTS`** for language tutoring (Intercom Fin Voice pattern): gives inspectable, loggable, deterministic guardrail seams (`backend/lexicon.py` + `CorrectionResult`) at every hop.
   - Target **Time-to-First-Audio (TTFA) < ~1s**: budget across endpointing (~200–500ms), streaming ASR partials (~0–100ms), retrieve + LLM first token (~300–500ms), streaming TTS first chunk (~100–200ms).
   - Use **semantic turn detection** over brittle silence timers (crucial for language learners who pause mid-sentence while thinking!), **duplex barge-in** distinguishing backchannels (`"ja"`, `"mhm"`), and **spoken fillers** during multi-second lookups.
3. **Multimodal & Voice Metrics**:
   - Track **WER / CER** and **entity/grammar-word error rate** (critical German articles `der`/`die`/`das` and endings matter far more than filler words), **TTS pronunciation accuracy** (MOS), TTFA p95, and separate **omission rate vs. fabrication rate** on audio extraction.
