/** Stage A — GTA-Style Pre-Mission Training Playground (Zero Grammar Jargon + Visuals). */

import { useState } from 'react';
import type { MissionPublic, VoiceProfile } from '../lib/api';
import { MemoryPalaceScene, WordIllustration } from './SceneVisuals';

interface PlaygroundStageProps {
  mission: MissionPublic;
  onSpeak: (text: string, voice: VoiceProfile, rate?: number) => void;
  pocketNotes: string[];
  onTogglePocketNote: (note: string) => void;
  onEnterLiveMission: () => void;
}

type PgStep = 'words' | 'tricks' | 'lego' | 'drill';

export function PlaygroundStage({
  mission,
  onSpeak,
  pocketNotes,
  onTogglePocketNote,
  onEnterLiveMission,
}: PlaygroundStageProps) {
  const pg = mission.playground;
  const [step, setStep] = useState<PgStep>('words');
  const [wordIdx, setWordIdx] = useState(0);
  const [confirmedWords, setConfirmedWords] = useState<Record<string, boolean>>({});
  const [activeHotspot, setActiveHotspot] = useState<string | null>(
    pg.memory_palace_hotspots[0] ?? null,
  );
  const [selectedTrickIdx, setSelectedTrickIdx] = useState(0);
  const [builtChunkIndices, setBuiltChunkIndices] = useState<number[]>([]);
  const [distractionTriggered, setDistractionTriggered] = useState(false);

  const currentCard = pg.word_cards[wordIdx] ?? pg.word_cards[0];
  const activeTrick = pg.puzzle_tricks[selectedTrickIdx] ?? pg.puzzle_tricks[0];
  const lego = pg.lego_exercises[0];
  const blunder = pg.blunder_previews[0];
  const blueprint = pg.sentence_blueprints[0];
  const confirmedCount = Object.values(confirmedWords).filter(Boolean).length;

  const shuffledChunks = lego
    ? [...lego.ordered_chunks].sort((a, b) => a.localeCompare(b))
    : [];
  const assembled = builtChunkIndices
    .map((i) => shuffledChunks[i] ?? '')
    .filter(Boolean)
    .join(' ');
  const legoMatched = lego ? assembled === lego.target_sentence_de : false;

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Step Header */}
      <div className="card" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div>
          <div className="eyebrow">Stage A · Pre-Mission Training Playground (Zero Grammar Jargon)</div>
          <h2 className="heading-md german-text">{pg.mentor_intro_en}</h2>
        </div>
        <div className="nav-pills">
          <button
            type="button"
            className={`btn ${step === 'words' ? 'btn-ghost-active' : ''}`}
            onClick={() => setStep('words')}
          >
            1. Scene &amp; Words ({confirmedCount}/{pg.word_cards.length})
          </button>
          <button
            type="button"
            className={`btn ${step === 'tricks' ? 'btn-ghost-active' : ''}`}
            onClick={() => setStep('tricks')}
          >
            2. Puzzle Tricks &amp; Blunders
          </button>
          <button
            type="button"
            className={`btn ${step === 'lego' ? 'btn-ghost-active' : ''}`}
            onClick={() => setStep('lego')}
          >
            3. Lego &amp; Pocket Notes
          </button>
          <button
            type="button"
            className={`btn ${step === 'drill' ? 'btn-ghost-active' : ''}`}
            onClick={() => setStep('drill')}
          >
            4. Doorstep Drill
          </button>
        </div>
      </div>

      {/* STEP 1: Memory Palace + Voicemail + 1-Word-at-a-Time Visual Card */}
      {step === 'words' && (
        <div className="grid-2">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <MemoryPalaceScene
              missionTitle={mission.title}
              npcName={mission.npc_name}
              hotspots={pg.memory_palace_hotspots}
              activeHotspot={activeHotspot}
              onSelect={(spot) => {
                setActiveHotspot(spot);
                onSpeak(spot, 'npc_male_thorsten', 0.85);
              }}
            />

            {pg.rejected_applicant_voicemail_de && (
              <div className="card">
                <div className="eyebrow">Rejected Applicant Voicemail · Hear Words in Context</div>
                <p className="german-text" style={{ margin: '6px 0', fontSize: 15, fontWeight: 600 }}>
                  &ldquo;{pg.rejected_applicant_voicemail_de}&rdquo;
                </p>
                <p style={{ margin: '4px 0 12px', fontSize: 13, color: 'var(--text-secondary)' }}>
                  {pg.rejected_applicant_voicemail_en}
                </p>
                <div className="nav-pills">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => onSpeak(pg.rejected_applicant_voicemail_de, 'npc_male_thorsten', 0.95)}
                  >
                    ▶ Play Voicemail (Normal)
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => onSpeak(pg.rejected_applicant_voicemail_de, 'npc_male_thorsten', 0.68)}
                  >
                    🐢 Slow 0.68x
                  </button>
                </div>
              </div>
            )}
          </div>

          {currentCard && (
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="eyebrow" style={{ marginBottom: 0 }}>
                  Word {wordIdx + 1} of {pg.word_cards.length} · English First → German
                </span>
                <span className={`gender-pill gender-${currentCard.gender_color}`}>
                  {currentCard.gender_color.toUpperCase()}
                </span>
              </div>

              <WordIllustration
                germanWord={currentCard.german_word}
                englishMeaning={currentCard.english_meaning}
                genderColor={currentCard.gender_color}
              />

              <div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                  {currentCard.english_meaning}
                </div>
                <div className="heading-xl german-text" style={{ marginTop: 4 }}>
                  {currentCard.german_word}
                </div>
                <div className="mono" style={{ fontSize: 12, color: 'var(--accent-solid)', marginTop: 4 }}>
                  /{currentCard.phonetic_guide}/
                </div>
              </div>

              <div style={{ padding: 12, borderRadius: 12, background: 'rgba(6,9,18,0.8)', border: '1px solid var(--border-hairline)' }}>
                <div className="german-text" style={{ fontSize: 14, fontWeight: 600 }}>
                  {currentCard.context_sentence_de}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                  {currentCard.context_sentence_en}
                </div>
              </div>

              <div className="nav-pills" style={{ justifyContent: 'space-between' }}>
                <div className="nav-pills">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => onSpeak(currentCard.german_word, 'npc_female_eva', 0.9)}
                  >
                    ▶ Hear Word
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => onSpeak(currentCard.context_sentence_de, 'npc_female_eva', 0.72)}
                  >
                    🐢 Sentence
                  </button>
                </div>

                <button
                  type="button"
                  className={`btn ${confirmedWords[currentCard.word_id] ? 'btn-ghost-active' : 'btn-focal'}`}
                  onClick={() => {
                    setConfirmedWords((prev) => ({ ...prev, [currentCard.word_id]: true }));
                    if (wordIdx + 1 < pg.word_cards.length) {
                      setWordIdx(wordIdx + 1);
                    } else {
                      setStep('tricks');
                    }
                  }}
                >
                  {confirmedWords[currentCard.word_id] ? '✓ Understood' : 'I Understand ✓'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* STEP 2: Puzzle-Piece Grammar Tricks & Blunder Lab */}
      {step === 'tricks' && (
        <div className="grid-2">
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="eyebrow">Tap Any Mission Pattern · Watch the Puzzle Piece Snap</div>
            <div className="nav-pills">
              {pg.puzzle_tricks.map((tr, idx) => (
                <button
                  key={tr.trick_id}
                  type="button"
                  className={`btn ${idx === selectedTrickIdx ? 'btn-ghost-active' : ''}`}
                  onClick={() => setSelectedTrickIdx(idx)}
                >
                  {tr.snapped_phrase}
                </button>
              ))}
            </div>

            {activeTrick && (
              <div key={activeTrick.trick_id} className="puzzle-snap-box" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
                <div className="mono" style={{ fontSize: 13 }}>
                  <span style={{ color: 'var(--text-secondary)' }}>{activeTrick.trigger_phrase}</span>
                  {'  →  '}
                  <strong style={{ color: 'var(--accent-solid)' }}>{activeTrick.snapped_phrase}</strong>
                </div>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{activeTrick.learner_analogy_en}</div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                  {activeTrick.trick_explanation_en}
                </div>
                <div className="grid-2" style={{ width: '100%', marginTop: 6 }}>
                  <div style={{ padding: 10, borderRadius: 10, background: 'rgba(52,211,153,0.1)', border: '1px solid rgba(52,211,153,0.35)' }}>
                    <div className="mono" style={{ fontSize: 10, color: 'var(--green)' }}>✓ NATURAL GERMAN</div>
                    <div className="german-text" style={{ fontSize: 13, marginTop: 4 }}>{activeTrick.good_example_de}</div>
                  </div>
                  <div style={{ padding: 10, borderRadius: 10, background: 'rgba(251,113,133,0.1)', border: '1px solid rgba(251,113,133,0.35)' }}>
                    <div className="mono" style={{ fontSize: 10, color: 'var(--rose)' }}>✕ AVOID</div>
                    <div className="german-text" style={{ fontSize: 13, marginTop: 4 }}>{activeTrick.bad_example_de}</div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn"
                  onClick={() => onSpeak(activeTrick.good_example_de, 'npc_male_thorsten', 0.88)}
                >
                  ▶ Hear Pattern
                </button>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {blunder && (
              <div className="card">
                <div className="eyebrow">Blunder Lab · What NOT to Say</div>
                <div style={{ padding: 10, borderRadius: 10, background: 'rgba(251,113,133,0.1)', border: '1px solid rgba(251,113,133,0.35)', marginBottom: 8 }}>
                  <div className="mono" style={{ fontSize: 10, color: 'var(--rose)' }}>✕ BLUNDER</div>
                  <div className="german-text" style={{ fontWeight: 600 }}>{blunder.wrong_de}</div>
                  <div style={{ fontSize: 12, color: '#fda4af', marginTop: 4 }}>
                    {mission.npc_name}: &ldquo;{blunder.npc_reaction_de}&rdquo;
                  </div>
                </div>
                <div style={{ padding: 10, borderRadius: 10, background: 'rgba(52,211,153,0.1)', border: '1px solid rgba(52,211,153,0.35)' }}>
                  <div className="mono" style={{ fontSize: 10, color: 'var(--green)' }}>✓ PRO PHRASE</div>
                  <div className="german-text" style={{ fontWeight: 600 }}>{blunder.right_de}</div>
                </div>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 10 }}>
                  {blunder.explanation_en}
                </p>
              </div>
            )}

            {blueprint && (
              <div className="card">
                <div className="eyebrow">Sentence DNA Blueprint · {blueprint.label_en}</div>
                <div className="mono german-text" style={{ fontSize: 14, color: '#ffd38c', marginBottom: 8 }}>
                  {blueprint.template_de}
                </div>
                <div className="nav-pills">
                  {blueprint.slot_options.map((opt) => (
                    <span key={opt} className="tag-pill german-text" lang="de">
                      {opt}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* STEP 3: Lego Sentence Builder & In-Game Phone Pocket Notes */}
      {step === 'lego' && (
        <div className="grid-2">
          {lego && (
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="eyebrow">Lego Sentence Builder · Tap Chunks in Order</div>
              <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>{lego.english_prompt}</div>
              <div
                style={{
                  minHeight: 54,
                  padding: 12,
                  borderRadius: 12,
                  background: 'rgba(6,9,18,0.85)',
                  border: `1px solid ${legoMatched ? 'var(--green)' : 'var(--border-hairline)'}`,
                  fontWeight: 600,
                }}
                className="german-text"
              >
                {assembled || 'Tap the German Lego blocks below...'}
              </div>
              <div className="nav-pills">
                {shuffledChunks.map((chunk, idx) => (
                  <button
                    key={`${chunk}-${idx}`}
                    type="button"
                    className="btn german-text"
                    lang="de"
                    disabled={builtChunkIndices.includes(idx)}
                    onClick={() => setBuiltChunkIndices((prev) => [...prev, idx])}
                  >
                    {chunk}
                  </button>
                ))}
              </div>
              <div className="nav-pills">
                <button type="button" className="btn" onClick={() => setBuiltChunkIndices([])}>
                  ↺ Reset Blocks
                </button>
                {legoMatched && (
                  <span className="status-badge status-green">
                    ✓ Perfect German word order!
                  </span>
                )}
              </div>
            </div>
          )}

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="eyebrow">
              In-Game Phone Pocket Notes ({pocketNotes.length}/{pg.max_pocket_notes} Pinned)
            </div>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
              Pin starter phrases to your character&apos;s phone so they carry into Stage B as A1 support.
            </p>
            {[
              ...(pg.shadowing_sentences_de ?? []),
              ...pg.word_cards.map((w) => w.context_sentence_de),
            ]
              .slice(0, 4)
              .map((phrase) => {
                const pinned = pocketNotes.includes(phrase);
                return (
                  <div
                    key={phrase}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      padding: 10,
                      borderRadius: 12,
                      background: 'rgba(6,9,18,0.72)',
                      border: '1px solid var(--border-hairline)',
                    }}
                  >
                    <span className="german-text" style={{ fontSize: 13 }}>{phrase}</span>
                    <button
                      type="button"
                      className={`btn ${pinned ? 'btn-ghost-active' : ''}`}
                      onClick={() => onTogglePocketNote(phrase)}
                    >
                      {pinned ? '📌 Pinned' : '+ Pin'}
                    </button>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* STEP 4: Lukas Doorstep Drill + Unexpected Distraction -> Launch Stage B */}
      {step === 'drill' && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="eyebrow">Step 4 · Lukas Dress Rehearsal &amp; Doorstep Composure Check</div>
          <div className="grid-2">
            <div style={{ padding: 14, borderRadius: 14, background: 'rgba(6,9,18,0.76)', border: '1px solid var(--border-hairline)' }}>
              <div className="mono" style={{ fontSize: 11, color: 'var(--accent-solid)' }}>LUKAS SPARRING PROMPT</div>
              <p className="german-text" style={{ fontSize: 16, fontWeight: 700, margin: '8px 0' }}>
                {pg.sparring_prompts_de[0] ?? 'Guten Tag, wie heißen Sie?'}
              </p>
              <button
                type="button"
                className="btn"
                onClick={() => onSpeak(pg.sparring_prompts_de[0] ?? '', 'npc_male_thorsten', 0.92)}
              >
                ▶ Shadow Prompt
              </button>
            </div>

            {pg.doorstep_distraction && (
              <div style={{ padding: 14, borderRadius: 14, background: 'rgba(255,138,43,0.08)', border: '1px solid rgba(255,166,61,0.32)' }}>
                <div className="mono" style={{ fontSize: 11, color: 'var(--amber)' }}>
                  UNEXPECTED DISTRACTION · {pg.doorstep_distraction.trigger_label}
                </div>
                {distractionTriggered ? (
                  <>
                    <p className="german-text" style={{ fontWeight: 700, margin: '8px 0 4px' }}>
                      &ldquo;{pg.doorstep_distraction.interruption_de}&rdquo;
                    </p>
                    <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0 }}>
                      {pg.doorstep_distraction.interruption_en} — {pg.doorstep_distraction.composure_tip_en}
                    </p>
                  </>
                ) : (
                  <button
                    type="button"
                    className="btn"
                    style={{ marginTop: 10 }}
                    onClick={() => {
                      setDistractionTriggered(true);
                      onSpeak(pg.doorstep_distraction?.interruption_de ?? '', 'npc_male_thorsten', 1.0);
                    }}
                  >
                    ⚡ Simulate Doorstep Interruption
                  </button>
                )}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-focal" onClick={onEnterLiveMission}>
              Knock on Door · Enter Stage B Live German Mission →
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
