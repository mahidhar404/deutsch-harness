/** Stage A — GTA-Style Pre-Mission Training Playground (100% Simulator Feature Parity). */

import { useEffect, useMemo, useState } from 'react';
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

interface WarmupQuestion {
  id: string;
  tag: string;
  prompt: string;
  sentencePre: string;
  sentencePost: string;
  options: [string, string];
  correct: string;
  spokenDe: string;
  goodFb: string;
  badFb: string;
}

export function PlaygroundStage({
  mission,
  onSpeak,
  pocketNotes,
  onTogglePocketNote,
  onEnterLiveMission,
}: PlaygroundStageProps) {
  const pg = mission.playground;
  const [step, setStep] = useState<PgStep>('words');

  // Step 1 state
  const [wordIdx, setWordIdx] = useState(0);
  const [confirmedWords, setConfirmedWords] = useState<Record<string, boolean>>({});
  const [activeHotspot, setActiveHotspot] = useState<string | null>(
    pg.memory_palace_hotspots[0] ?? null,
  );
  const [showVoicemailTranscript, setShowVoicemailTranscript] = useState(false);

  // Step 2 state
  const [selectedTrickIdx, setSelectedTrickIdx] = useState(0);
  const [blunderTested, setBlunderTested] = useState(false);
  const [selectedDnaSlots, setSelectedDnaSlots] = useState<Record<number, string>>({});
  const [puzzleUnderstood, setPuzzleUnderstood] = useState(false);

  // Step 3 state
  const [builtChunkIndices, setBuiltChunkIndices] = useState<number[]>([]);
  const [freehandInput, setFreehandInput] = useState('');
  const [freehandResult, setFreehandResult] = useState<'idle' | 'ok' | 'retry'>('idle');

  // Step 4 state
  const [rehearsalMood, setRehearsalMood] = useState<'strict' | 'sweet'>('strict');
  const [rehearsalFeedback, setRehearsalFeedback] = useState<{ ok: boolean; msg: string } | null>(
    null,
  );
  const [rapidSeconds, setRapidSeconds] = useState(pg.rapid_fire_seconds || 10);
  const [rapidRunning, setRapidRunning] = useState(false);
  const [distractionTriggered, setDistractionTriggered] = useState(false);
  const [warmupAnswers, setWarmupAnswers] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!rapidRunning) return;
    if (rapidSeconds <= 0) {
      setRapidRunning(false);
      return;
    }
    const timer = window.setInterval(() => {
      setRapidSeconds((prev) => {
        if (prev <= 1) {
          setRapidRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [rapidRunning, rapidSeconds]);

  const currentCard = pg.word_cards[wordIdx] ?? pg.word_cards[0];
  const activeTrick = pg.puzzle_tricks[selectedTrickIdx] ?? pg.puzzle_tricks[0];
  const lego = pg.lego_exercises[0];
  const blunder = pg.blunder_previews[0];
  const confirmedCount = Object.values(confirmedWords).filter(Boolean).length;

  const shuffledChunks = useMemo(
    () => (lego ? [...lego.ordered_chunks].sort((a, b) => a.localeCompare(b)) : []),
    [lego],
  );
  const assembled = builtChunkIndices
    .map((i) => shuffledChunks[i] ?? '')
    .filter(Boolean)
    .join(' ');
  const legoMatched = lego ? assembled === lego.target_sentence_de : false;

  // Build 3 mission-specific interactive warm-up checks for Step 4
  const warmups: WarmupQuestion[] = useMemo(() => {
    const firstTrick = pg.puzzle_tricks[0];
    const firstWord = pg.word_cards[0];
    const secondWord = pg.word_cards[1] ?? pg.word_cards[0];

    const q1: WarmupQuestion = firstTrick
      ? {
          id: 'wu-1',
          tag: 'WARM-UP 1 · PUZZLE SNAP',
          prompt: `Which snapped phrase matches "${firstTrick.trigger_phrase}"?`,
          sentencePre: 'Natural German: ',
          sentencePost: '',
          options: [firstTrick.snapped_phrase, firstTrick.bad_example_de],
          correct: firstTrick.snapped_phrase,
          spokenDe: firstTrick.good_example_de,
          goodFb: `✓ Locked in! ${firstTrick.learner_analogy_en}`,
          badFb: `Watch the snap: use "${firstTrick.snapped_phrase}" instead!`,
        }
      : {
          id: 'wu-1',
          tag: 'WARM-UP 1 · PUZZLE SNAP',
          prompt: 'Which piece snaps right after "mit"?',
          sentencePre: 'Ich fahre mit ',
          sentencePost: ' Bus.',
          options: ['dem', 'der'],
          correct: 'dem',
          spokenDe: 'Ich fahre mit dem Bus.',
          goodFb: '✓ Locked in! Right after "mit", "der" snaps to "dem".',
          badFb: 'Remember: after "mit", blue "der" locks into "dem".',
        };

    const q2: WarmupQuestion = {
      id: 'wu-2',
      tag: 'WARM-UP 2 · POLITE REGISTER',
      prompt: `Talking to strict ${mission.npc_name} for the first time — which "you"?`,
      sentencePre: 'Haben ',
      sentencePost: ' kurz Zeit?',
      options: ['Sie', 'du'],
      correct: 'Sie',
      spokenDe: 'Haben Sie kurz Zeit?',
      goodFb: `✓ Respectful "Sie" keeps ${mission.npc_name} calm!`,
      badFb: 'Careful! Casual "du" is only after an NPC invites it — start with "Sie".',
    };

    const q3: WarmupQuestion = firstWord
      ? {
          id: 'wu-3',
          tag: 'WARM-UP 3 · REAL CONTEXT',
          prompt: `Which German word means "${firstWord.english_meaning}"?`,
          sentencePre: 'Mission vocabulary: ',
          sentencePost: '',
          options: [
            firstWord.german_word,
            secondWord && secondWord.german_word !== firstWord.german_word
              ? secondWord.german_word
              : 'der Tisch',
          ],
          correct: firstWord.german_word,
          spokenDe: firstWord.context_sentence_de,
          goodFb: `✓ Spot on! "${firstWord.german_word}" = ${firstWord.english_meaning}.`,
          badFb: `Close — "${firstWord.german_word}" is "${firstWord.english_meaning}".`,
        }
      : {
          id: 'wu-3',
          tag: 'WARM-UP 3 · REAL CONTEXT',
          prompt: 'Which phrase sounds polite in German?',
          sentencePre: '',
          sentencePost: ', ich habe eine Frage.',
          options: ['Entschuldigen Sie bitte', 'Hey du'],
          correct: 'Entschuldigen Sie bitte',
          spokenDe: 'Entschuldigen Sie bitte, ich habe eine Frage.',
          goodFb: '✓ Polite openers instantly raise German trust!',
          badFb: 'Use "Entschuldigen Sie bitte" to open respectfully.',
        };

    return [q1, q2, q3];
  }, [pg.puzzle_tricks, pg.word_cards, mission.npc_name]);

  const warmupsPassed = warmups.filter((q) => warmupAnswers[q.id] === q.correct).length;

  /** Map any mission German line to a clear English subtitle so beginners are never left guessing. */
  const englishForLine = useMemo(() => {
    const map = new Map<string, string>();
    for (const wc of pg.word_cards) {
      map.set(wc.context_sentence_de.trim(), wc.context_sentence_en);
      map.set(wc.german_word.trim(), wc.english_meaning);
    }
    for (const tr of pg.puzzle_tricks) {
      map.set(tr.good_example_de.trim(), tr.learner_analogy_en);
    }
    for (const ex of pg.lego_exercises) {
      map.set(ex.target_sentence_de.trim(), ex.english_prompt);
    }
    return (germanText: string): string => {
      const exact = map.get(germanText.trim());
      if (exact) return exact;
      const lower = germanText.toLowerCase();
      if (lower.includes('heißen sie')) return 'Good day, what is your name? (formal Sie)';
      if (lower.includes('wann können sie')) return 'When can you move in or come by? (formal Sie)';
      if (lower.includes('wie kommen sie')) return 'How do you commute / get here? (formal Sie)';
      if (lower.includes('kaution')) return 'Question or statement about the security deposit (die Kaution).';
      if (lower.includes('fahrkarte')) return 'Question or statement about the train ticket (die Fahrkarte).';
      return 'Listen carefully and repeat the German rhythm aloud.';
    };
  }, [pg.word_cards, pg.puzzle_tricks, pg.lego_exercises]);

  function renderDnaSentence(templateDe: string, chosenSlot: string): string {
    if (templateDe.includes('{slot}')) {
      return templateDe.replace('{slot}', chosenSlot);
    }
    if (templateDe.includes('___')) {
      return templateDe.replace('___', chosenSlot);
    }
    if (templateDe.includes('[') && templateDe.includes(']')) {
      return templateDe.replace(/\[[^\]]+\]/, chosenSlot);
    }
    return `${templateDe} ${chosenSlot}`;
  }

  function handleCheckFreehand() {
    if (!lego) return;
    const norm = (s: string) => s.toLowerCase().replace(/[.,!?]/g, '').replace(/\s+/g, ' ').trim();
    const ok = norm(freehandInput) === norm(lego.target_sentence_de);
    setFreehandResult(ok ? 'ok' : 'retry');
    if (ok) {
      onSpeak(lego.target_sentence_de, 'learner_de', 0.92);
    }
  }

  function handleRehearsalReply(choice: 'sie' | 'du') {
    const matched =
      (rehearsalMood === 'strict' && choice === 'sie') ||
      (rehearsalMood === 'sweet' && choice === 'du');
    if (matched) {
      setRehearsalFeedback({
        ok: true,
        msg:
          choice === 'sie'
            ? '✓ Nailed the strict vibe with formal "Sie"! +10 ⚡ Tone Bonus ready for Stage B.'
            : '✓ Caught the warm smile cue and switched to friendly "du"! +10 ⚡ Tone Bonus ready.',
      });
    } else {
      setRehearsalFeedback({
        ok: false,
        msg:
          rehearsalMood === 'strict'
            ? '✕ Watch the narrowed brows! Strict face = formal "Sie". Try the Sie button!'
            : '✕ She smiled and invited "du" — formal "Sie" feels stiff here. Try matching "du"!',
      });
    }
  }

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Step Header */}
      <div
        className="card"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <div>
          <div className="eyebrow">
            Stage A · GTA-Style Pre-Mission Training Playground (Zero Grammar Jargon)
          </div>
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
            2. Tricks &amp; Blunders {puzzleUnderstood ? '✓' : ''}
          </button>
          <button
            type="button"
            className={`btn ${step === 'lego' ? 'btn-ghost-active' : ''}`}
            onClick={() => setStep('lego')}
          >
            3. Lego, Shadowing &amp; Phone
          </button>
          <button
            type="button"
            className={`btn ${step === 'drill' ? 'btn-ghost-active' : ''}`}
            onClick={() => setStep('drill')}
          >
            4. Doorstep Drill ({warmupsPassed}/3)
          </button>
        </div>
      </div>

      {/* STEP 1: Memory Palace + Collapsible Voicemail + Word Dots + 1-Word-at-a-Time Visual Card */}
      {step === 'words' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="grid-2">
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
              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <div className="eyebrow" style={{ marginBottom: 0, color: 'var(--rose)' }}>
                    📞 Rejected Applicant Voicemail · Hear Words Live
                  </div>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '4px 9px', fontSize: 11 }}
                    onClick={() => setShowVoicemailTranscript((v) => !v)}
                  >
                    {showVoicemailTranscript ? 'Hide Transcript' : 'Transcript'}
                  </button>
                </div>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)' }}>
                  Hear how the last person blew {mission.npc_name}&apos;s scene using your mission words!
                </p>
                <div className="nav-pills">
                  <button
                    type="button"
                    className="btn"
                    onClick={() =>
                      onSpeak(pg.rejected_applicant_voicemail_de, 'npc_male_thorsten', 0.92)
                    }
                  >
                    ▶ Play Voicemail (Normal)
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() =>
                      onSpeak(pg.rejected_applicant_voicemail_de, 'npc_male_thorsten', 0.68)
                    }
                  >
                    🐢 Slow 0.68x
                  </button>
                </div>
                {showVoicemailTranscript && (
                  <div
                    style={{
                      padding: 10,
                      borderRadius: 10,
                      background: 'rgba(6,9,18,0.82)',
                      border: '1px solid var(--border-hairline)',
                    }}
                  >
                    <div className="german-text" lang="de" style={{ fontSize: 13, fontWeight: 600 }}>
                      &ldquo;{pg.rejected_applicant_voicemail_de}&rdquo;
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                      {pg.rejected_applicant_voicemail_en}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Lukas Encouragement Strip + Clickable Word Progress Dots */}
          <div
            className="card"
            style={{
              padding: '12px 16px',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <div style={{ fontSize: 13 }}>
              <strong className="mono" style={{ color: 'var(--accent-solid)' }}>Lukas: </strong>
              &ldquo;Take it slow — English first, listen normal &amp; slow, picture the scene, and tick the box when it clicks!&rdquo;
            </div>
            <div className="nav-pills">
              {pg.word_cards.map((wc, idx) => {
                const done = Boolean(confirmedWords[wc.word_id]);
                const active = idx === wordIdx;
                return (
                  <button
                    key={wc.word_id}
                    type="button"
                    aria-label={`Jump to word ${idx + 1}: ${wc.german_word}`}
                    onClick={() => setWordIdx(idx)}
                    className="btn mono"
                    style={{
                      padding: '4px 10px',
                      fontSize: 11,
                      borderColor: done
                        ? 'rgba(52,211,153,0.6)'
                        : active
                          ? 'var(--accent-solid)'
                          : 'var(--border-hairline)',
                      color: done ? '#6ee7b7' : active ? '#ffd38c' : 'var(--text-secondary)',
                    }}
                  >
                    {done ? `✓ ${idx + 1}` : `${idx + 1}`}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 1-Word-at-a-Time Visual Card */}
          {currentCard && (
            <div className="card grid-2" style={{ alignItems: 'center' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center' }}>
                <WordIllustration
                  germanWord={currentCard.german_word}
                  englishMeaning={currentCard.english_meaning}
                  genderColor={currentCard.gender_color}
                />
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', textAlign: 'center', fontStyle: 'italic' }}>
                  {currentCard.visual_scene_prompt}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="eyebrow" style={{ marginBottom: 0 }}>
                    Word {wordIdx + 1} of {pg.word_cards.length} · English First → German
                  </span>
                  <span className={`gender-pill gender-${currentCard.gender_color}`}>
                    {currentCard.gender_color.toUpperCase()}
                  </span>
                </div>

                <div>
                  <div className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                    1. IN ENGLISH
                  </div>
                  <div style={{ fontSize: 22, fontWeight: 700, marginTop: 2 }}>
                    {currentCard.english_meaning}
                  </div>
                </div>

                <div
                  style={{
                    padding: 12,
                    borderRadius: 12,
                    background: 'rgba(6,9,18,0.82)',
                    border: '1px solid var(--border-hairline)',
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                  }}
                >
                  <div>
                    <div className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                      2. IN GERMAN (NOTICE THE GENDER COLOR)
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
                      <span className={`gender-pill gender-${currentCard.gender_color} german-text`} lang="de" style={{ fontSize: 18 }}>
                        {currentCard.german_word}
                      </span>
                      <span className="mono" style={{ fontSize: 12, color: 'var(--accent-solid)' }}>
                        /{currentCard.phonetic_guide}/
                      </span>
                    </div>
                  </div>
                  <div className="nav-pills">
                    <button
                      type="button"
                      className="btn"
                      onClick={() => onSpeak(currentCard.german_word, 'npc_female_eva', 0.9)}
                    >
                      ▶ Normal
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => onSpeak(currentCard.german_word, 'npc_female_eva', 0.58)}
                    >
                      🐢 Slow
                    </button>
                  </div>
                </div>

                <div
                  style={{
                    padding: 12,
                    borderRadius: 12,
                    background: 'rgba(6,9,18,0.8)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                      3. SEE IT IN A REAL SENTENCE
                    </span>
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '3px 8px', fontSize: 11 }}
                      onClick={() => onSpeak(currentCard.context_sentence_de, 'npc_female_eva', 0.85)}
                    >
                      ▶ Hear Sentence
                    </button>
                  </div>
                  <div className="german-text" lang="de" style={{ fontSize: 14, fontWeight: 600 }}>
                    {currentCard.context_sentence_de}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                    {currentCard.context_sentence_en}
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    paddingTop: 8,
                    borderTop: '1px solid var(--border-hairline)',
                  }}
                >
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(confirmedWords[currentCard.word_id])}
                      onChange={(e) =>
                        setConfirmedWords((prev) => ({
                          ...prev,
                          [currentCard.word_id]: e.target.checked,
                        }))
                      }
                    />
                    <span>I understand this word &amp; pronunciation ✓</span>
                  </label>

                  <div className="nav-pills">
                    <button
                      type="button"
                      className="btn"
                      disabled={wordIdx === 0}
                      onClick={() => setWordIdx((i) => Math.max(0, i - 1))}
                    >
                      ← Prev
                    </button>
                    <button
                      type="button"
                      className="btn btn-focal"
                      onClick={() => {
                        setConfirmedWords((prev) => ({ ...prev, [currentCard.word_id]: true }));
                        if (wordIdx + 1 < pg.word_cards.length) {
                          setWordIdx(wordIdx + 1);
                        } else {
                          setStep('tricks');
                        }
                      }}
                    >
                      {wordIdx + 1 < pg.word_cards.length ? 'Next Word →' : 'Step 2: Tricks & Blunders →'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* STEP 2: Puzzle-Piece Grammar Tricks + Dedicated Per-Word Trick + Blunder Lab + Interactive Sentence DNA */}
      {step === 'tricks' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card" style={{ borderColor: 'rgba(255,166,61,0.35)' }}>
            <div className="eyebrow">Lukas Explains It Like a Friend (Zero Textbook Jargon!)</div>
            <p style={{ margin: 0, fontSize: 13, lineHeight: 1.55 }}>
              Tap every mission word pattern below to watch the German puzzle piece snap into place AND unlock a dedicated real-world trick for that word.
            </p>
          </div>

          <div className="grid-2">
            {/* Left: Interactive Puzzle Snapper */}
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="eyebrow">Tap Any Mission Pattern · Watch the Puzzle Piece Snap</div>
              <div className="nav-pills">
                {pg.puzzle_tricks.map((tr, idx) => (
                  <button
                    key={tr.trick_id}
                    type="button"
                    className={`btn german-text ${idx === selectedTrickIdx ? 'btn-ghost-active' : ''}`}
                    lang="de"
                    onClick={() => setSelectedTrickIdx(idx)}
                  >
                    {tr.trigger_phrase}
                  </button>
                ))}
              </div>

              {activeTrick && (
                <div key={activeTrick.trick_id} className="puzzle-snap-box" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
                  <div className="mono" style={{ fontSize: 14 }}>
                    <span style={{ color: 'var(--text-secondary)' }}>{activeTrick.trigger_phrase}</span>
                    {'  →  '}
                    <strong className="german-text" lang="de" style={{ color: 'var(--accent-solid)' }}>
                      {activeTrick.snapped_phrase}
                    </strong>
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>{activeTrick.learner_analogy_en}</div>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => onSpeak(activeTrick.good_example_de, 'npc_male_thorsten', 0.88)}
                  >
                    ▶ Hear Snapped Pattern
                  </button>
                </div>
              )}
            </div>

            {/* Right: Dedicated Real-World Trick Panel */}
            {activeTrick && (
              <div className="card" style={{ borderColor: 'rgba(56,189,248,0.35)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="eyebrow" style={{ color: '#7dd3fc' }}>
                  Dedicated Trick · {activeTrick.trick_title}
                </div>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  {activeTrick.trick_explanation_en}
                </p>
                <div className="grid-2">
                  <div style={{ padding: 10, borderRadius: 10, background: 'rgba(52,211,153,0.1)', border: '1px solid rgba(52,211,153,0.35)' }}>
                    <div className="mono" style={{ fontSize: 10, color: 'var(--green)' }}>✓ NATURAL GERMAN</div>
                    <div className="german-text" lang="de" style={{ fontSize: 13, marginTop: 4 }}>{activeTrick.good_example_de}</div>
                  </div>
                  <div style={{ padding: 10, borderRadius: 10, background: 'rgba(251,113,133,0.1)', border: '1px solid rgba(251,113,133,0.35)' }}>
                    <div className="mono" style={{ fontSize: 10, color: 'var(--rose)' }}>✕ AVOID</div>
                    <div className="german-text" lang="de" style={{ fontSize: 13, marginTop: 4 }}>{activeTrick.bad_example_de}</div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Row 2: Interactive Blunder Lab + Interactive Sentence DNA Blueprints */}
          <div className="grid-2">
            {blunder && (
              <div className="card" style={{ borderColor: 'rgba(251,113,133,0.32)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <div className="eyebrow" style={{ marginBottom: 0, color: 'var(--rose)' }}>
                    😬 Funny Blunder Lab (&ldquo;What NOT to Say!&rdquo;)
                  </div>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '4px 10px', fontSize: 11, borderColor: 'rgba(251,113,133,0.45)', color: '#fda4af' }}
                    onClick={() => {
                      setBlunderTested(true);
                      onSpeak(blunder.npc_reaction_de, 'npc_female_eva', 0.95);
                    }}
                  >
                    ▶ Test Blunder Reaction
                  </button>
                </div>
                <div style={{ padding: 10, borderRadius: 10, background: 'rgba(251,113,133,0.1)', border: '1px solid rgba(251,113,133,0.35)' }}>
                  <div className="mono" style={{ fontSize: 10, color: 'var(--rose)' }}>✕ COMMON BEGINNER BLUNDER</div>
                  <div className="german-text" lang="de" style={{ fontWeight: 600, marginTop: 2 }}>{blunder.wrong_de}</div>
                  {blunderTested && (
                    <div className="german-text" lang="de" style={{ fontSize: 12, color: '#fda4af', marginTop: 6 }}>
                      <strong>{mission.npc_name}:</strong> &ldquo;{blunder.npc_reaction_de}&rdquo;
                    </div>
                  )}
                </div>
                <div style={{ padding: 10, borderRadius: 10, background: 'rgba(52,211,153,0.1)', border: '1px solid rgba(52,211,153,0.35)' }}>
                  <div className="mono" style={{ fontSize: 10, color: 'var(--green)' }}>✓ PRO PHRASE INSTEAD</div>
                  <div className="german-text" lang="de" style={{ fontWeight: 600, marginTop: 2 }}>{blunder.right_de}</div>
                </div>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)' }}>{blunder.explanation_en}</p>
              </div>
            )}

            <div className="card" style={{ borderColor: 'rgba(52,211,153,0.32)', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div className="eyebrow" style={{ marginBottom: 0, color: 'var(--green)' }}>
                  🧬 Reusable &ldquo;Sentence DNA&rdquo; Blueprints
                </div>
                <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                  Swap 1 slot = new sentences
                </span>
              </div>
              {pg.sentence_blueprints.map((bp, bpIdx) => {
                const chosen = selectedDnaSlots[bpIdx] ?? bp.slot_options[0] ?? '';
                const liveSentence = renderDnaSentence(bp.template_de, chosen);
                return (
                  <div
                    key={bp.label_en}
                    style={{
                      padding: 10,
                      borderRadius: 12,
                      background: 'rgba(6,9,18,0.82)',
                      border: '1px solid var(--border-hairline)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span className="mono" style={{ fontSize: 11, color: '#ffd38c' }}>{bp.label_en}</span>
                      <button
                        type="button"
                        className="btn"
                        style={{ padding: '3px 8px', fontSize: 11 }}
                        onClick={() => onSpeak(liveSentence, 'npc_male_thorsten', 0.9)}
                      >
                        ▶ Hear
                      </button>
                    </div>
                    <div className="german-text" lang="de" style={{ fontSize: 14, fontWeight: 600 }}>
                      {liveSentence}
                    </div>
                    <div className="nav-pills">
                      {bp.slot_options.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          className={`btn german-text ${chosen === opt ? 'btn-ghost-active' : ''}`}
                          lang="de"
                          style={{ padding: '4px 9px', fontSize: 11 }}
                          onClick={() => {
                            setSelectedDnaSlots((prev) => ({ ...prev, [bpIdx]: opt }));
                            onSpeak(renderDnaSentence(bp.template_de, opt), 'npc_male_thorsten', 0.9);
                          }}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div
            className="card"
            style={{
              padding: '12px 16px',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={puzzleUnderstood}
                onChange={(e) => setPuzzleUnderstood(e.target.checked)}
              />
              <span>Got it — I see this mission&apos;s unique puzzle snaps, blunders &amp; Sentence DNA ✓</span>
            </label>
            <button type="button" className="btn btn-focal" onClick={() => setStep('lego')}>
              Next: Step 3 (Lego Builder, Shadowing &amp; Phone Notes) →
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: Lego Sentence Builder (Chunks -> Freehand) + Voice Shadowing + Phone Pocket Notes */}
      {step === 'lego' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="grid-2">
            {lego && (
              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div className="eyebrow" style={{ marginBottom: 0 }}>
                    🧱 Lego Sentence Builder (Chunks → Freehand)
                  </div>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '4px 9px', fontSize: 11 }}
                    onClick={() => {
                      setBuiltChunkIndices([]);
                      setFreehandResult('idle');
                    }}
                  >
                    ↺ Reset Blocks
                  </button>
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{lego.english_prompt}</div>
                <div
                  style={{
                    minHeight: 52,
                    padding: 12,
                    borderRadius: 12,
                    background: 'rgba(6,9,18,0.85)',
                    border: `1px dashed ${legoMatched ? 'var(--green)' : 'rgba(255,166,61,0.5)'}`,
                    fontWeight: 600,
                  }}
                  className="german-text"
                  lang="de"
                >
                  {assembled || 'Tap the shuffled German Lego blocks below in order...'}
                </div>
                <div className="nav-pills">
                  {shuffledChunks.map((chunk, idx) => (
                    <button
                      key={`${chunk}-${idx}`}
                      type="button"
                      className="btn german-text"
                      lang="de"
                      disabled={builtChunkIndices.includes(idx)}
                      onClick={() => {
                        const next = [...builtChunkIndices, idx];
                        setBuiltChunkIndices(next);
                        const candidate = next
                          .map((i) => shuffledChunks[i] ?? '')
                          .filter(Boolean)
                          .join(' ');
                        if (candidate === lego.target_sentence_de) {
                          onSpeak(lego.target_sentence_de, 'learner_de', 0.92);
                        }
                      }}
                    >
                      {chunk}
                    </button>
                  ))}
                </div>
                {legoMatched && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 10, borderTop: '1px solid var(--border-hairline)' }}>
                    <span className="status-badge status-green" style={{ alignSelf: 'flex-start' }}>
                      ✓ Perfect German word order! Now type it freehand:
                    </span>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        type="text"
                        className="input-field german-text"
                        lang="de"
                        placeholder="Type the exact German sentence from memory..."
                        value={freehandInput}
                        onChange={(e) => setFreehandInput(e.target.value)}
                      />
                      <button type="button" className="btn" onClick={handleCheckFreehand}>
                        Check
                      </button>
                    </div>
                    {freehandResult === 'ok' && (
                      <div className="status-badge status-green">✓ Locked into muscle memory!</div>
                    )}
                    {freehandResult === 'retry' && (
                      <div className="status-badge status-amber">
                        Almost! Match: &ldquo;{lego.target_sentence_de}&rdquo;
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Voice Shadowing (0.68x Slow -> 0.95x Normal) */}
              <div className="card" style={{ borderColor: 'rgba(56,189,248,0.32)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="eyebrow" style={{ color: '#7dd3fc' }}>
                  🎙️ Voice Shadowing (0.68x Slow → 0.95x Normal)
                </div>
                {(pg.shadowing_sentences_de.length > 0
                  ? pg.shadowing_sentences_de
                  : pg.word_cards.map((w) => w.context_sentence_de)
                ).map((line) => (
                  <div
                    key={line}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      padding: 10,
                      borderRadius: 10,
                      background: 'rgba(6,9,18,0.75)',
                      border: '1px solid var(--border-hairline)',
                    }}
                  >
                    <div style={{ flex: 1 }}>
                      <div className="german-text" lang="de" style={{ fontSize: 13 }}>{line}</div>
                      <div className="npc-subtitle" style={{ marginTop: 2 }}>{englishForLine(line)}</div>
                    </div>
                    <div className="nav-pills" style={{ flexShrink: 0 }}>
                      <button
                        type="button"
                        className="btn"
                        style={{ padding: '4px 8px', fontSize: 11 }}
                        onClick={() => onSpeak(line, 'npc_female_eva', 0.68)}
                      >
                        🐢 0.68x
                      </button>
                      <button
                        type="button"
                        className="btn"
                        style={{ padding: '4px 8px', fontSize: 11 }}
                        onClick={() => onSpeak(line, 'npc_female_eva', 0.95)}
                      >
                        ▶ 0.95x
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Phone Pocket Notes */}
              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div className="eyebrow" style={{ marginBottom: 0 }}>
                    📱 In-Game Phone &ldquo;Pocket Notes&rdquo;
                  </div>
                  <span className="mono" style={{ fontSize: 11, color: 'var(--green)' }}>
                    {pocketNotes.length} / {pg.max_pocket_notes} pinned
                  </span>
                </div>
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
                        <div style={{ flex: 1 }}>
                          <div className="german-text" lang="de" style={{ fontSize: 13 }}>{phrase}</div>
                          <div className="npc-subtitle" style={{ marginTop: 2 }}>{englishForLine(phrase)}</div>
                        </div>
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
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-focal" onClick={() => setStep('drill')}>
              Next: Step 4 (Live Rehearsal &amp; 10s Rapid-Fire) →
            </button>
          </div>
        </div>
      )}

      {/* STEP 4: Lukas Dress Rehearsal (Micro-Expressions) + 10s Countdown Rapid-Fire + Distraction + 3 Warm-Ups */}
      {step === 'drill' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="grid-2">
            {/* Lukas Dress Rehearsal + Micro-Expression SVG */}
            <div className="card" style={{ borderColor: 'rgba(56,189,248,0.32)', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <div className="eyebrow" style={{ marginBottom: 0, color: '#7dd3fc' }}>
                  🎭 Lukas Dress Rehearsal + Micro-Expressions
                </div>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '4px 9px', fontSize: 11 }}
                  onClick={() => {
                    setRehearsalMood((m) => (m === 'strict' ? 'sweet' : 'strict'));
                    setRehearsalFeedback(null);
                  }}
                >
                  Toggle Eyes/Smile Cue
                </button>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: 12,
                  borderRadius: 12,
                  background: 'rgba(6,9,18,0.82)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                <svg viewBox="0 0 48 48" style={{ width: 50, height: 50, flexShrink: 0 }} aria-hidden="true">
                  <circle cx="24" cy="24" r="20" fill="rgba(15,23,42,0.9)" stroke={rehearsalMood === 'strict' ? '#fb7185' : '#34d399'} strokeWidth="2" />
                  <path
                    d={rehearsalMood === 'strict' ? 'M13 15 L20 18 M35 15 L28 18' : 'M13 17 Q17 14 21 17 M27 17 Q31 14 35 17'}
                    stroke={rehearsalMood === 'strict' ? '#fb7185' : '#34d399'}
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    fill="none"
                  />
                  <circle cx="17" cy="22" r="2.1" fill="#f4f6fb" />
                  <circle cx="31" cy="22" r="2.1" fill="#f4f6fb" />
                  <path
                    d={rehearsalMood === 'strict' ? 'M17 33 Q24 29 31 33' : 'M16 30 Q24 38 32 30'}
                    stroke={rehearsalMood === 'strict' ? '#fb7185' : '#34d399'}
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    fill="none"
                  />
                </svg>
                <div>
                  <div className="mono" style={{ fontSize: 11, color: rehearsalMood === 'strict' ? '#fda4af' : '#6ee7b7' }}>
                    {rehearsalMood === 'strict'
                      ? 'CUE: NARROWED BROWS · STRICT (USE SIE)'
                      : 'CUE: WARM SMILE · INVITED CASUAL (USE DU)'}
                  </div>
                  <div className="german-text" lang="de" style={{ fontSize: 14, fontWeight: 600, marginTop: 4 }}>
                    {pg.sparring_prompts_de[0] ?? 'Guten Tag, wie heißen Sie?'}
                  </div>
                  <div className="npc-subtitle" style={{ marginTop: 2 }}>
                    {englishForLine(pg.sparring_prompts_de[0] ?? 'Guten Tag, wie heißen Sie?')}
                  </div>
                </div>
              </div>

              <div className="nav-pills">
                <button
                  type="button"
                  className="btn"
                  onClick={() => onSpeak(pg.sparring_prompts_de[0] ?? '', 'npc_male_thorsten', 0.92)}
                >
                  ▶ Hear Prompt
                </button>
                <button type="button" className="btn" onClick={() => handleRehearsalReply('sie')}>
                  Reply Respectful (Sie)
                </button>
                <button type="button" className="btn" onClick={() => handleRehearsalReply('du')}>
                  Reply Friendly (du)
                </button>
              </div>
              {rehearsalFeedback && (
                <div className={`status-badge ${rehearsalFeedback.ok ? 'status-green' : 'status-rose'}`} style={{ borderRadius: 10, padding: '8px 10px' }}>
                  {rehearsalFeedback.msg}
                </div>
              )}
            </div>

            {/* 10-Second Countdown Rapid-Fire + Sudden Distraction */}
            <div className="card" style={{ borderColor: 'rgba(255,166,61,0.35)', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div className="eyebrow" style={{ marginBottom: 0 }}>
                  ⏱️ 10-Second Rapid-Fire + Sudden Distraction
                </div>
                <span className={`status-badge ${rapidSeconds <= 3 && rapidRunning ? 'status-rose' : 'status-amber'}`}>
                  {rapidRunning ? `${rapidSeconds}s left!` : rapidSeconds === 0 ? "Time's Up!" : `${rapidSeconds}s Ready`}
                </span>
              </div>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)' }}>
                Beat the 10-second clock on the 3 warm-up checks below — even when a real-world German interruption hits!
              </p>
              <div className="nav-pills">
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setRapidSeconds(pg.rapid_fire_seconds || 10);
                    setRapidRunning(true);
                  }}
                >
                  ▶ Start {pg.rapid_fire_seconds || 10}s Countdown
                </button>
                {pg.doorstep_distraction && (
                  <button
                    type="button"
                    className="btn"
                    style={{ borderColor: 'rgba(192,132,252,0.45)', color: '#d8b4fe' }}
                    onClick={() => {
                      setDistractionTriggered(true);
                      onSpeak(pg.doorstep_distraction?.interruption_de ?? '', 'npc_male_thorsten', 1.0);
                    }}
                  >
                    ⚡ {pg.doorstep_distraction.trigger_label}
                  </button>
                )}
              </div>
              {distractionTriggered && pg.doorstep_distraction && (
                <div
                  style={{
                    padding: 10,
                    borderRadius: 10,
                    background: 'rgba(192,132,252,0.12)',
                    border: '1px solid rgba(192,132,252,0.45)',
                    fontSize: 12,
                  }}
                >
                  <div className="german-text" lang="de" style={{ fontWeight: 700 }}>
                    &ldquo;{pg.doorstep_distraction.interruption_de}&rdquo;
                  </div>
                  <div style={{ color: 'var(--text-secondary)', marginTop: 4 }}>
                    {pg.doorstep_distraction.interruption_en} — {pg.doorstep_distraction.composure_tip_en}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 3 Interactive Warm-Up Check Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 14 }}>
            {warmups.map((wu) => {
              const picked = warmupAnswers[wu.id];
              const isOk = picked === wu.correct;
              return (
                <div key={wu.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div className="mono" style={{ fontSize: 10, color: 'var(--accent-solid)' }}>{wu.tag}</div>
                  <div style={{ fontSize: 13 }}>{wu.prompt}</div>
                  <div className="german-text mono" lang="de" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {wu.sentencePre}
                    <strong style={{ color: '#ffd38c' }}>{picked ?? '____'}</strong>
                    {wu.sentencePost}
                  </div>
                  <div className="nav-pills">
                    {wu.options.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        className={`btn german-text ${picked === opt ? 'btn-ghost-active' : ''}`}
                        lang="de"
                        style={{ padding: '5px 10px', fontSize: 12 }}
                        onClick={() => {
                          setWarmupAnswers((prev) => ({ ...prev, [wu.id]: opt }));
                          if (opt === wu.correct) {
                            onSpeak(wu.spokenDe, 'npc_female_eva', 0.92);
                          }
                        }}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                  {picked && (
                    <div className={`status-badge ${isOk ? 'status-green' : 'status-rose'}`} style={{ borderRadius: 10, padding: '6px 9px' }}>
                      {isOk ? wu.goodFb : wu.badFb}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Launch Stage B */}
          <div
            className="card"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <div>
              <div className="mono" style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent-solid)' }}>
                DOORSTEP READINESS: {warmupsPassed} / 3 WARM-UPS CLEARED · {confirmedCount}/{pg.word_cards.length} WORDS CHECKED
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                Now YOU form the German sentences inside the live mission!
              </div>
            </div>
            <button type="button" className="btn btn-focal" onClick={onEnterLiveMission}>
              Knock on {mission.npc_name}&apos;s Door · Enter Stage B Live Mission →
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
