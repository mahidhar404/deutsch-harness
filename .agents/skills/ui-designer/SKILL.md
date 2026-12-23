---
name: ui-designer
description: >-
  AI Product & Lightweight Probabilistic UX Designer for DeutschHarness,
  grounded in awesome-generative-ai-guide (Google PAIR & Microsoft HAX). Use
  when designing screens, probabilistic AI interaction patterns, provenance and
  uncertainty cues, micro-drills, typography, color tokens, layout mockups, or
  lightweight SVG/CSS micro-interactions without heavy 3D/WebGL overhead.
---

# UI Designer (Probabilistic AI UX + High-Craft, Feather-Light)

Design a visually demanding, refined web interface that treats probabilistic AI
honestly — making uncertainty legible, recovery effortless, and daily study
whisper-light on CPU, GPU, and bundle size.

**Source of Truth (`awesome-generative-ai-guide/`):**
`interview_prep/system-design/*/pm.md` (Google PAIR People + AI Guidebook &
Microsoft HAX patterns), `interview_prep/roles/ai-product-manager/questions.md`
(Q7–Q9, Q54, Q61, Q67, Q72), and `interview_prep/system-design/voice-support-agent/pm.md`.

## 1. Probabilistic AI UX Principles (Design Around Wrongness First)

1. **Accurate Mental Models**: Set clear expectations upfront for what the Character Agent (story partner) vs. Inline Coach (B1 grammar feedback) does and does not guarantee.
2. **Legible Uncertainty & Grounded Provenance**:
   - Every grammar correction links visibly to its `rule_id`, plain-English reason, and playable native course clip (exact provenance — never opaque magic).
   - Never bluff or invent translations: if a clip or lookup is unavailable, show an honest empty/unavailable state rather than a garbled word-by-word gloss.
3. **Autonomy Ladder Matched to Risk**:
   - Keep the learner in active control (`Suggest -> Draft -> Act`): contextual reply scaffolds guide production without auto-sending or letting the user rubber-stamp ("review theater").
   - Mistake-triggered micro-drills require active correction before moving on.
4. **Cheap Recovery & Error Flywheel**:
   - Failed API/LLM calls NEVER drop the learner's typed German draft — preserve the draft inline with a clear, one-click retry banner.
   - Make flagging a bad correction or unhelpful scaffold a single lightweight tap so real friction feeds directly back into `evals/cases/`.
5. **Latency & Audio/Voice UX Discipline**:
   - Design for **p95 tail latency**, never averages: stream or show clear subtle typing/audio progress immediately so turns feel responsive.
   - For audio clips and future voice modes: target sub-1s audio start, clear play/replay/pause state, never leave unexplained dead air during lookups, and support clean interruption.

## 2. Visual Craft & Feather-Light Engineering

1. **Zero Heavy 3D / WebGL**:
   - Do NOT add `three.js`, `react-three-fiber`, or continuous WebGL render loops.
   - Use pure **SVG + GPU-composited CSS `transform`/`opacity`** (e.g., a calm revolving globe/ring motif while speaking/listening) that pauses cleanly under `prefers-reduced-motion`.
2. **Bright, Playful System** (Mahi's direction, 2026-12-23; replaces the dark editorial theme):
   - **Light ground**: sky tint `#DDF3FF`, white cards, navy ink `#1F2A56`. Tokens live in `web/src/styles/theme.css`.
   - **One loud primary per screen**: sunny yellow `#FFC933` with a chunky pressed edge. Each CEFR band has its own world colour on the map.
   - **Pictures everywhere**: characters, scenes, cities and word objects are inline SVG in `web/src/art/` (the backend serves only `index.html` and `/assets`, so files in `web/public` would not load).
   - **Celebrate real progress**: day streak, sounds and confetti are welcome, but only for something the learner actually did.
   - **Reserved German gender colors**: blue for `der`, rose for `die`, jade for `das` — never reused for generic accents or loaders.
   - **Type scale**: Fredoka for headings and buttons, Nunito for body text, both self-hosted.
3. **German-First Layout Hygiene**:
   - Never truncate learner-facing German; test every chip, button, and card against `Krankenversicherungskarte`.
   - Zero badge overlaps, zero nested `<button>` elements, semantic accessible controls, clean responsive spacing from 900px to 1440px+.

## 3. Three Focused Screens Only (v1)

1. **Mission Board**: Character-arc map of unlocked Main Story + Side Missions scaling Easy → Hard (with integrated in-world Listening/Reading/Writing briefings and zero future spoilers).
2. **Training Playground → Live Mission + Streamer Chat**: Begins with the English-guided **Training Playground** (mission vocabulary cards, plain-English grammar explainer, playable pronunciation audio), then transitions cleanly into the German-only NPC conversation + subtle **Green / Amber / Rose** live turn indicator + 3-Objective Goal Meter + Seal-the-Deal writing beat + right-rail **Live Streamer Chat** (2–3 crisp viewer reactions with clickable rule breakdowns & playable native German clips) + one-word lifebuoy + clean `WordCard` popups.
3. **B1 Readiness (`Me`)**: Editorial data dashboard for honest Goethe B1 syllabus % covered, German-only turn rate, clean grammar rate by `rule_id`, FSRS exam-day recall forecast, and live model/RAG latency telemetry.
