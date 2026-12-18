# Intent

> The north star for **DeutschHarness** (Antigravity Instructor). When two good options exist, this file decides.

## One-Sentence North Star

**Learn real German naturally inside a frictionless GTA-style character-arc mission game spanning 600 progressive missions from absolute beginner A1 to native-grade C2 — pre-seeded once in ChromaDB with 3,000+ core Goethe (expanding to 10,000+ A1–C2) vocabulary entries and 2,000+ zero-jargon grammar & real-world tricks, played strictly in German with live LLM characters who push back, coached in real time by a Live Streamer Chat, with ChromaDB as our single AI-native store and every AI boundary measurable and interview-defensible.**

When fun and retention conflict, **retention wins deliberately** — and great game design (real stakes, natural character friction, lively Streamer Chat coaching) is how we make retention feel effortless. When breadth and depth conflict, **depth on the core mission conversation loop wins**.

## The Core Experience (Frictionless Full Workflow)

1. **Choose a Character Arc & Open the 600-Mission Board (A1 → C2 Progressive Mastery — 50 Core + 50 Revision per Band)**:
   - No rigid 60-day calendar and no artificial 20-turn counter — instead, a **600-mission progressive campaign** structured cleanly into **100 missions per CEFR band** (**A1, A2, B1, B2, C1, C2**), split into two clear tracks per band so a complete non-native beginner climbs smoothly all the way to native-grade C2 (*Großes Deutsches Sprachdiplom*):
     - **Core Sequential Campaign (`Missions #1–50` per level = 300 Core Missions):** Completed in strict sequential order (**A1 #1–50 → unlocks A2 #1–50 → unlocks B1 #1–50 → unlocks B2 #1–50 → unlocks C1 #1–50 → unlocks C2 #1–50**). Every 5th core mission is a mandatory **Goethe-Format Boss Exam**, with **Mission #50** acting as the band certification gate unlocking the next CEFR level!
     - **Deep Revision & Reinforcement Track (`Missions #51–100` per level = 300 Revision Missions):** Unlocked per band for targeted FSRS-5 spaced revision, revisiting tricky grammar/idioms, and sharpening mastery after climbing through the core sequence — never blocking forward progression from A1 → C2.
   - **Eval-Gated, Publish-Once, Immutable-After-First-View Missions:** Every new mission (whether seeded or co-created via DeepSeek / Ollama) MUST pass an automated 5-check pre-publication evaluation gate (100% German lexicon validity, zero grammar jargon, cross-mission uniqueness, strict per-mission content isolation across Stages 0→A→B→C→D, and SHA-256 content hash) *before* the learner ever sees it. The moment the learner's eyes land on a mission (`first_viewed_at`), that mission blueprint is **permanently frozen (`published_immutable`)** and can never be modified again — guaranteeing 100% stable history, FSRS-5 links, and Revision Database integrity.
   - **Top-Bar Mission Switcher & Campaign History Drawer:** Always accessible from the header so the learner can browse all 6 CEFR bands (`A1–C2`, Core `#1–50` + Revision `#51–100`), inspect completed/unlocked/Boss Exam status and FSRS recall %, switch directly to any unlocked mission, or revisit any completed mission's Playground and past transcript anytime.
   - **Co-Create Custom Story Missions → Top-50 Core Track (User + Live LLM Collaboration):** At any time, the learner can pitch a real-world German scenario and pick a CEFR band (`A1–C2`) via the **✨ Co-Create** button. The system calls **DeepSeek API** (or local **Ollama** fallback) to synthesize a complete 4-stage `MissionBlueprint` (Stage 0 Brief → Stage A Playground → Stage B Live Mission → Stage C Multi-Modal Seal-the-Deal → Stage D Ledger), runs the mandatory **5-Check Pre-Publication Eval Gate**, and pushes the verified mission directly into that CEFR band's **Top-50 Core Sequential Track** (`published_immutable` on first view).
   - **100% Authentic, Non-Repetitive One-Time Curriculum Seed in ChromaDB:** Built strictly from a beginner-to-native learner perspective so **no two missions repeat the same scenario or reuse copy-pasted tricks** — all **600 unique missions**, **2,000+ distinct zero-jargon grammar & per-word real-world tricks**, and **3,000+ core Goethe A1–B1 vocabulary words expanding to 10,000+ full A1–C2 entries** (grounded in our local Goethe PDFs, `VocabForge` A1–C2, `Kaikki` 371K, `UniversalCEFR`, `Tatoeba` 789K, `Falko–MERLIN`, and 4,938 native clips) are generated, validated deterministically, and seeded **once** into ChromaDB — while every live NPC conversation turn inside a mission is generated dynamically by a live LLM (`DeepSeek API` → local `Ollama`).
   - Each mission is a **real-world German goal-driven moment** (e.g., convincing a skeptical Hamburg landlord, talking your way out of a DB train fine, persuading a tough German lead) split cleanly into **two connected stages**:
     - **Stage A — GTA-Style Pre-Mission Training Playground (100% Beginner-First, Zero-Jargon Heist Prep):** Always assume the player starts as a complete beginner — never dump word lists or textbook grammar terms (`Dativ`, `Akkusativ`, `PREP_DAT_FIXED`) on screen. Every mission begins with a smooth, lively 4-part prep loop blending all 9 retention mechanics + 2 realistic play mechanics:
       1. **Intel & Scene Prep:** Interactive **Tappable Memory Palace** (tap real objects inside the scene to anchor words), slow **1-Word-at-a-Time Visual Cards** (English first → German + gender color + Normal/Slow audio + checkbox), plus the **Previous Applicant's Rejected Voicemail** so you hear all 6 words inside a real story before knocking.
       2. **Puzzle Tricks, Blunder Lab & Sentence DNA:** Conversational zero-jargon **Puzzle-Piece Snaps** with **dynamic per-word tricks** on every tap, a funny **"What NOT to Say" Blunder Preview** with comic NPC reaction (contrastive memory), and **3 Reusable Sentence DNA Blueprints** with swappable slots.
       3. **Lego Sentence Builder, Voice Shadowing & In-Game Phone Pocket Notes:** Tap shuffled German Lego blocks into word order before typing freehand, shadow 3 complete mission sentences at `0.68x → 0.95x` speed, and pin up to **3 Pocket Notes** onto your character's in-game phone (available as an A1 crutch, automatically fading out by B1–C2).
       4. **Lukas Dress Rehearsal, 10-Second Rapid-Fire & Realistic Play Mechanics:** Zero-stakes sparring with Lukas featuring **Dynamic NPC Micro-Expressions** (narrowed eyes vs. softening smile telegraphing `Sie` vs. `du` tone shifts), a **10-Second Doorstep Rapid-Fire** drill, and an **Unexpected Doorstep Distraction** (e.g., a DHL courier ringing mid-conversation) testing real German composure under pressure!
     - **Stage B — Live Mission (`Sprechen`, 100% Live LLM German Conversation + Beginner Subtitles & Voice):** Once armed from the Training Playground, the player enters a fixed-height, independently scrollable workspace where **every NPC turn is dynamically generated by a live LLM** (**DeepSeek API primary → local Ollama `gemma4:12b-mlx` secondary**) under our deterministic guardrails, hooks, and B1 lexicon validator — **never pre-fed static scripts by default** (an optional one-time pre-generated backup cache in ChromaDB activates *only* if both DeepSeek and local Ollama are unavailable, and flags itself honestly). Every NPC German line displays a **smaller-font natural English subtitle underneath** for beginner comprehension plus **voice playback on both NPC lines and the player's own German sentences**, while **only German player turns advance the scene**.
     - **Stage C — Multi-Modal Goethe "Seal-the-Deal" Finale (`Hören` + `Lesen` + `Schreiben` + FSRS-5 Lock-in):** Once live negotiation objectives clear, every mission concludes with four lively, story-woven Goethe skill & retention gates before passing:
       1. **Hören (Listening Recall Gate):** The NPC sends a short final German voice note summarizing key terms (normal + slow playback); the learner passes a quick comprehension check.
       2. **Lesen (Reading Verification — "Spot the Contract/Message Trap"):** The learner reviews a short in-world German document (rental summary, receipt, schedule) containing a deliberate real-world discrepancy and taps the trap clause to catch it.
       3. **Schreiben (Structured Multi-Sentence Paragraph):** The learner writes a 2–3 sentence German confirmation email/message locking in time expressions, mission vocabulary, puzzle-piece grammar, and tone — verified live by Streamer Chat.
       4. **FSRS-5 Vocabulary & Grammar Lock-in:** Every target word and grammar pattern verified across Stages A–C is cross-referenced deterministically with FSRS-5 so spaced-repetition intervals update immediately without manual flashcards.
   - **Unified Gameplay + Auto-Updating Skill Sections (Vocab, Grammar, Listening, Reading, Writing & Paragraphs)**:
     - Listening (in-world voicemails & native German clips), Reading (listings, contracts, messages), and Writing / Paragraphs (in-world messages, apartment applications, work emails) are woven organically *inside* mission gameplay — never disconnected textbook chores.
     - **Automatic Post-Mission Projection & Searchable Personal Revision Database (Stage D Ledger)**: Every time a mission finishes, the append-only event log deterministically updates all 6 personal progression sections — **Vocabulary**, **Grammar**, **Listening**, **Reading**, **Writing**, and **Paragraphs** — AND indexes every encountered word, puzzle trick, native clip, reading/codex note, and paragraph into a **searchable, filterable Personal Revision Database** inside Stage D with instant audio playback and 1-click FSRS-5 quick-revise (`✓ Got It` / `↺ Again`) whenever you want to review (unlocking strictly what you've actually lived through — zero future spoilers — and guaranteeing **100% CEFR A1 → C2 syllabus coverage** across the 600-mission campaign).
   - **Mandatory Goethe-Format Boss Exam (Every 5 Missions — 120 Boss Exams Across A1 → C2)**: Every 5th mission is a real **Goethe-Zertifikat-format Boss Exam Mission** testing everything covered in that 5-mission chapter across `Hören`, `Lesen`, `Schreiben`, and `Sprechen` — with Mission 100 of each CEFR band acting as the full band certification gate unlocking the next level (A1→A2→B1→B2→C1→C2).
2. **German-Only Immersion + Invisible Difficulty Thermostat (A1 → C2)**:
   - NPCs stay **100% in character** with their own personality and hidden friction/objections so they genuinely counter you and carry the scene — eliminating blank-page fatigue.
   - **English turns never advance mission progress** (the NPC reacts naturally in German; only a single-word lifebuoy hint is available if you blank on one word).
   - An **Invisible Difficulty Thermostat** smoothly escalates vocabulary, sentence complexity, register nuance, and conversational friction from **A1 → A2 → B1 → B2 → C1 → C2**, pulling in FSRS-due words and uncovered grammar rules as the exact tools needed to pass each mission.
3. **Live "Streamer Chat" Coach, Functional Rewards & Live Turn Indicator**:
   - Alongside the mission, a tight **2–3 viewer Live German Stream Chat** reacts to your playthrough in real time: hyping clean German, instantly backseat-correcting grammar mistakes with validated fixes (clickable for the exact rule breakdown + native audio clip), calling out English slips, and dropping natural directional nudges when you hesitate.
   - **Streamer Chat Functional Rewards:** Consistently clean German earns in-world viewer hype/tips that unlock *useful* mission tools (a 1-word pocket hint, a deeper native clip replay, or a cultural intel tip) — never empty vanity points.
   - Every message you send displays an honest **3-state Live Turn Indicator**:
     - **Green (`Natürlich`)** — natural, grammatically clean German.
     - **Amber (`Verständlich`)** — understood in character (NPC stays immersed), exact validated fix available in Streamer Chat / tap-to-peek.
     - **Rose (`Blockiert`)** — English or unclear; mission progress pauses until you respond in German.
4. **Living World Immersion (3 Interactive Mechanics)**:
   - **Dynamic Hidden NPC Emotional Tone & Register-Matching Challenge (`Sie` vs. `du`):** Each NPC shifts dynamically between lively emotional tones — e.g., **strict/angry** (demanding formal `Sie`) vs. **warm/sweet** (inviting casual `du`) — without spoiling the mood label upfront in the HUD (the learner reads/hears the vibe themselves or spends `⚡ 10 Tips` on **NPC Intel** to reveal it). Correctly matching the NPC's live tone (`Sie` on strict, `du` on sweet invite) triggers a congratulatory confirmation pop-up and awards **`+10 ⚡ Tips`**.
   - **Interactive Cultural Codex:** Tap highlighted in-world items/phrases inside a scene (e.g., *Kaution*, *Ruhezeit*, `du` vs. `Sie`) to reveal real German cultural etiquette and everyday idioms in context.
   - **Branching Narrative Consequences:** Recurring mistakes, register choices (`du` vs. `Sie`), or missed promises trigger humorous alternate dialogue branches or extra side objectives — and carry forward across missions via Episodic RAG.
5. **Objective 3-Gate "Mission Passed" Criteria (Anti-Gaming)**:
   - A mission passes only when all three gates clear: **(1) German-Only Gate** (resolved in German), **(2) Narrative Goal Gate** (NPC friction genuinely overcome), and **(3) Concept Mastery Gate** (target vocabulary/grammar rules produced cleanly, with a quick 1-turn in-world follow-up if a target rule was missed).
6. **AI-Native Universal Storage**:
   - **ChromaDB** serves as the single vector + metadata database for everything (content, characters, missions, syllabus, episodic memory, and strictly append-only learner history/telemetry).

## The Four Retention Mechanisms

Every feature must name which retention mechanism it strengthens (or honestly label itself as friction-removal):

| Mechanism | Concrete Form in DeutschHarness |
|---|---|
| **Spacing** | FSRS-5 schedules words and grammar rules at expanding intervals and feeds due items directly into upcoming mission friction |
| **Retrieval** | German-only live mission negotiation + Streamer Chat follow-up corrections + in-world listening/reading/writing checkpoints |
| **Encoding context** | Pre-mission **Training Playground** (English-guided vocab, grammar & pronunciation) paired with memorable GTA-style character arcs, recurring NPCs with real stakes, and episodic memory across completed missions |
| **Desirable difficulty** | Invisible Difficulty Thermostat (`i+1`), decoupling foundation prep (Training Playground) from active German-only sentence formation (Live Mission), smart NPC pushback, directional Streamer Chat nudges, and honest 3-gate mastery criteria |

## What This Intent Rules Out

- Rigid day-counted calendars or artificial turn quotas ("survive 20 turns") that break natural conversation flow
- Disconnected textbook tabs or isolated exam drills detached from the story/mission world (Goethe-format exams belong *inside* the campaign every 5 missions as mandatory progression gates)
- Letting English turns advance **live missions** (English guidance belongs strictly in the pre-mission **Training Playground** and rule explanations — never as a shortcut inside the live NPC negotiation), or word-by-word dictionary glosses pretending to be translations
- Noisy, spammy, or unvalidated Streamer Chat lines (chat stays capped at 2–3 crisp reactions and **every German fix passes deterministic validation**)
- Fake streaks, leaderboards, confetti, or empty vanity scores (Streamer Chat hype/tips unlock functional learning tools only — progress stays 100% honest)
- Silent fallback failures or heavy local Mac workloads (bulk 110 GB video transcription or local LoRA training)

## Pre-Build Gate (Answer Before Every Phase)

1. Which of the four retention mechanisms does this strengthen (or what friction does it remove)?
2. Does it make German conversation feel *more* natural, alive, and German-only — never more robotic?
3. What deterministic Layer 1 check and Layer 2/eval metric proves it works?
