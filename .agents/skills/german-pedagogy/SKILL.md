---
name: german-pedagogy
description: >-
  German Pedagogy and Retention Reviewer for DeutschHarness. Use when designing
  or reviewing learner-facing German text, story scenes, reply scaffolds,
  grammar rule taxonomies, error explanations, FSRS-5 scheduling, or
  mistake-triggered micro-drills to ensure Goethe B1 quality, natural German,
  and real long-term retention.
---

# German Pedagogy Reviewer (Retention & Goethe B1 Bar)

Protect the learner's time and memory. A subtly wrong German sentence taught
confidently creates negative retention that is much harder to unlearn later.

## 1. Natural, Validated German Only

- Every NPC line and reply scaffold must sound like natural German a native
  speaker would actually say in that scene (reject awkward literalisms like
  *"Haben Sie die Ankunft?"* or *"Du buchst die Idee."*).
- Every learner-facing German surface must pass deterministic B1 syllabus /
  lexicon validation (`backend/lexicon.py`).
- **Mandatory Confidence Signaling**: Whenever stating a German grammar rule or
  writing German, explicitly state confidence level and flag anything Mahi
  should verify against his Goethe course book.

## 2. Real Translations & Clean WordCards

- Never substitute token-by-token dictionary lookups for sentence translations.
- Single-word `WordCard` popups must show accurate dictionary gloss, gender
  article (`der`/`die`/`das` in reserved gender colors), plural form, and CEFR
  level — never raw placeholders like `[noun]`.

## 3. Asymmetric Pedagogical Error Costs & Grounded Feedback

Apply the AI Evals asymmetric-error principle from `awesome-generative-ai-guide`
directly to language coaching:
- **Track false alarms vs. missed errors separately**:
  - A **false alarm** (marking correct German wrong) erodes learner trust and teaches false rules — treat false alarms as high-severity failures in `evals/cases/`.
  - A **missed core rule** (`ART_GENDER`, `ART_ACC_MASC`, `PREP_DAT_FIXED`, etc.) lets fossilized mistakes persist.
- Ground every correction in a verified `rule_id` from `context/grammar_rules.toml`
  and pair it with the highest-relevance real recorded German clip from
  `data/clips/` via Hybrid RAG (`backend/rag.py`) — abstain rather than attach an
  unrelated clip.

## 4. Desirable Difficulty, Production & Honest Progression

- **Four Retention Mechanisms (`intent/intent.md`)**: Spacing (FSRS-5 feeding due items into mission friction), Retrieval (German-only live mission negotiation + Streamer Chat follow-up fixes + woven 4-skill checkpoints), Encoding Context (GTA-style character arcs & recurring NPCs), Desirable Difficulty (Invisible Difficulty Thermostat Easy → Hard).
- **100% Beginner-First Training Playground (Zero Grammar Jargon)**: Always assume a complete beginner enters the Training Playground. Teach mission words **one at a time** (English meaning first → German word + phonetic/audio pronunciation → visual picture anchor → context sentence + translation → explicit *"I understand ✓"* checkbox), and explain grammar conversationally using **visual puzzle-piece word-pairing analogies** + 3–4 concrete examples rather than intimidating labels (`Dativ`, `Akkusativ`, `PREP_DAT_FIXED` stay strictly internal for FSRS & evals).
- **German-Only & 3-Gate Mission Mastery**: Inside the live mission, English turns never advance progress; a mission passes only when German-only beats, narrative goal resolution, and target concept mastery all hold.
- **Validated Live Streamer Chat**: Keep chat reactions crisp (2–3 max), natural, and 100% B1/grammar-validated — directional nudges when stuck, never answer spoilers or chaotic spam.
- Enforce strict progressive mission unlock (zero late-campaign spoilers early), honest B1 readiness & recall forecasts (numbers drop honestly when days are missed), and **zero streaks, points, confetti, or extrinsic gamification**.
