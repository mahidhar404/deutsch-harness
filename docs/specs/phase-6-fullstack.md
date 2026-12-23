# Spec: Phase 6 — Mission Service, Piper TTS, FastAPI Web, CLI, MCP & React 19 UI

> **Branch:** `experiment`
> **Security Invariants:**
> - ONLY `backend/service.py` imports `agent/`.
> - FastAPI binds strictly to `127.0.0.1`; localhost CORS only.
> - Zero hidden NPC friction goals or Boss Exam / Seal-the-Deal answer keys serialized to client DTOs.
> - `web/` talks ONLY via `web/src/lib/api.ts`, strict TypeScript (`never any`), zero 3D/WebGL, zero nested `<button>`, draft preserved on send failure.

## 1. Unified 5-Concept Creative React Frontend (`web/`)
Synthesizes 5 lightweight pure CSS + bespoke SVG design disciplines:
1. **Berlin Midnight Editorial** (`#06070D` ground, glassmorphic dark surfaces, saffron→gold focal accent `#FF8A2B → #FFC947`).
2. **Tactile Spatial Depth** (GPU-composited hover tilt/elevation, ambient radial aura, SVG acoustic voice rings respecting `prefers-reduced-motion`).
3. **Chromatic Gender Grammar** (reserved `der` blue, `die` rose, `das` jade, `adj` amber + bespoke SVG scene illustration for EVERY vocabulary word & scenario + tappable Memory Palace SVG).
4. **GTA-Style Broadcast Live Mission HUD** (fixed-height viewport with independent internal scrollbars, smaller English NPC subtitles, dual voice playback, hidden Strict/Sweet tone challenge + `+10 ⚡ Tips` toast, Live Streamer Chat right rail).
5. **Swiss Telemetry & FSRS-5 Editorial Ledger** (pure SVG FSRS-5 decay curve, 6-section honest progress bars, Stage D Searchable Personal Revision Database with 1-click FSRS quick-revise, Top-Bar 600-Mission Switcher Drawer).
