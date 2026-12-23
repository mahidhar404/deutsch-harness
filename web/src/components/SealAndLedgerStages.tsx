/** Stage C (Multi-Modal Goethe Seal-the-Deal + Boss Exam) & Stage D (6-Section Ledger + Revision DB). */

import { useEffect, useMemo, useState } from 'react';
import {
  api,
  type BoardState,
  type BossExamGradeResponse,
  type BossExamPublic,
  type MissionPublic,
  type RevisionItem,
  type SealVerdict,
  type VoiceProfile,
} from '../lib/api';
import { FsrsDecayChart } from './SceneVisuals';

interface SealStageProps {
  mission: MissionPublic;
  onSpeak: (text: string, voice: VoiceProfile, rate?: number) => void;
  onMissionPassed: (verdict: SealVerdict) => void;
}

export function SealTheDealStage({ mission, onSpeak, onMissionPassed }: SealStageProps) {
  const seal = mission.seal_the_deal_public;
  const [listenIdx, setListenIdx] = useState<number | null>(null);
  const [trapIdx, setTrapIdx] = useState<number | null>(null);
  const [showTranscript, setShowTranscript] = useState(false);
  const [paragraph, setParagraph] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [verdict, setVerdict] = useState<SealVerdict | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Optional Goethe Boss Exam panel when mission.is_boss_exam is true
  const [bossExam, setBossExam] = useState<BossExamPublic | null>(null);
  const [bossGrade, setBossGrade] = useState<BossExamGradeResponse | null>(null);

  useEffect(() => {
    if (!mission.is_boss_exam) {
      setBossExam(null);
      return;
    }
    let active = true;
    api
      .getBossExam(mission.mission_id)
      .then((ex) => {
        if (active) setBossExam(ex);
      })
      .catch(() => {
        // Non-fatal if standard Seal-the-Deal is still available
      });
    return () => {
      active = false;
    };
  }, [mission.mission_id, mission.is_boss_exam]);

  // Live FSRS-5 Vocabulary & Grammar Lock-In Chips
  const lockTargets = useMemo(() => {
    const words = seal.required_target_words.map((w) => ({ label: w, needle: w.toLowerCase() }));
    const trick = mission.playground.puzzle_tricks[0];
    if (trick && !words.some((w) => w.needle === trick.snapped_phrase.toLowerCase())) {
      words.push({
        label: `${trick.snapped_phrase} (Puzzle)`,
        needle: trick.snapped_phrase.toLowerCase(),
      });
    }
    return words;
  }, [seal.required_target_words, mission.playground.puzzle_tricks]);

  const lowerPara = paragraph.toLowerCase();
  const matchedLocks = lockTargets.filter((t) => lowerPara.includes(t.needle)).length;
  const wordCount = paragraph.trim() ? paragraph.trim().split(/\s+/).length : 0;

  async function handleSubmit() {
    if (!paragraph.trim() || submitting) return;
    if (listenIdx === null || trapIdx === null) {
      setError('Select an answer in both 1. Hören and 2. Lesen before sealing the deal!');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      if (mission.is_boss_exam && bossExam) {
        const res = await api.gradeBossExam(mission.mission_id, {
          listening_choice_index: listenIdx,
          reading_trap_index: trapIdx,
          writing_paragraph_de: paragraph.trim(),
        });
        setBossGrade(res);
        if (res.passed) {
          onMissionPassed({
            horen_passed: true,
            lesen_passed: true,
            schreiben_passed: true,
            mission_passed: true,
            unlocked_next_missions: [res.next_recommended_mission],
            feedback_en: `👑 Goethe Boss Exam Passed (${res.score}%)! ${res.feedback}`,
          });
        }
        return;
      }

      const res = await api.submitSeal(mission.mission_id, {
        listening_choice_index: listenIdx,
        reading_trap_clause_index: trapIdx,
        paragraph_de: paragraph.trim(),
      });
      setVerdict(res);
      if (res.mission_passed) {
        onMissionPassed(res);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Seal submission failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Header + 4 Dynamic Status Badges */}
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
          <div className="eyebrow">
            {mission.is_boss_exam
              ? '👑 Mandatory Goethe-Format Boss Exam (Every 5 Missions)'
              : 'Stage C · Multi-Modal Goethe "Seal-the-Deal" Finale (Hören + Lesen + Schreiben + FSRS-5)'}
          </div>
          <h2 className="heading-md german-text">
            {bossExam ? bossExam.title : `Clear all remaining Goethe skills for ${mission.title}`}
          </h2>
        </div>
        <div className="nav-pills">
          <span className={`status-badge ${verdict?.horen_passed ? 'status-green' : listenIdx !== null ? 'status-amber' : 'status-neutral'}`}>
            {verdict?.horen_passed ? '✓' : '☐'} 1. Hören
          </span>
          <span className={`status-badge ${verdict?.lesen_passed ? 'status-green' : trapIdx !== null ? 'status-amber' : 'status-neutral'}`}>
            {verdict?.lesen_passed ? '✓' : '☐'} 2. Lesen
          </span>
          <span className={`status-badge ${verdict?.schreiben_passed ? 'status-green' : wordCount >= 8 ? 'status-amber' : 'status-neutral'}`}>
            {verdict?.schreiben_passed ? '✓' : '☐'} 3. Schreiben
          </span>
          <span className="status-badge status-green">
            ✓ 4. FSRS-5 Lock ({matchedLocks}/{lockTargets.length})
          </span>
        </div>
      </div>

      <div className="grid-2">
        {/* 1. Hören (with Collapsible Peek Transcript) */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="eyebrow" style={{ marginBottom: 0 }}>1. Hören · Final Voice Note Check</div>
            <button
              type="button"
              className="btn"
              style={{ padding: '4px 9px', fontSize: 11 }}
              onClick={() => setShowTranscript((v) => !v)}
            >
              {showTranscript ? 'Hide Transcript' : 'Peek Transcript'}
            </button>
          </div>
          <div className="nav-pills">
            <button
              type="button"
              className="btn"
              onClick={() =>
                onSpeak(
                  bossExam ? bossExam.listening_transcript_de : seal.listening_voice_note_de,
                  'npc_female_eva',
                  0.95,
                )
              }
            >
              ▶ Play Voice Note
            </button>
            <button
              type="button"
              className="btn"
              onClick={() =>
                onSpeak(
                  bossExam ? bossExam.listening_transcript_de : seal.listening_voice_note_de,
                  'npc_female_eva',
                  0.7,
                )
              }
            >
              🐢 Slow 0.7x
            </button>
          </div>
          {showTranscript && (
            <div
              style={{
                padding: 10,
                borderRadius: 10,
                background: 'rgba(6,9,18,0.82)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <p className="german-text" lang="de" style={{ margin: 0, fontWeight: 600, fontSize: 13 }}>
                &ldquo;{bossExam ? bossExam.listening_transcript_de : seal.listening_voice_note_de}&rdquo;
              </p>
            </div>
          )}
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
            {bossExam ? bossExam.listening_question_en : seal.listening_question_en}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {(bossExam ? bossExam.listening_options : seal.listening_options).map((opt, idx) => (
              <button
                key={opt}
                type="button"
                className={`btn ${listenIdx === idx ? 'btn-ghost-active' : ''}`}
                style={{ justifyContent: 'flex-start', textAlign: 'left' }}
                onClick={() => setListenIdx(idx)}
              >
                {idx + 1}. {opt}
              </button>
            ))}
          </div>
        </div>

        {/* 2. Lesen */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="eyebrow">2. Lesen · Spot the Contract Discrepancy Trap</div>
          <div style={{ fontWeight: 700, fontSize: 15 }} className="german-text" lang="de">
            {bossExam ? bossExam.reading_passage_de : seal.reading_doc_title}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Tap the single suspicious clause that contradicts what was promised:
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {(bossExam ? bossExam.reading_clauses_de : seal.reading_clauses_de).map((clause, idx) => (
              <button
                key={clause}
                type="button"
                className={`btn german-text ${trapIdx === idx ? 'btn-ghost-active' : ''}`}
                lang="de"
                style={{ justifyContent: 'flex-start', textAlign: 'left', padding: '10px 12px' }}
                onClick={() => setTrapIdx(idx)}
              >
                §{idx + 1}: {clause}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 3. Schreiben + 4. Live FSRS-5 Lock-In Chips */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div>
            <div className="eyebrow" style={{ marginBottom: 2 }}>
              3. Schreiben · Multi-Sentence German Confirmation Paragraph
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              {bossExam ? bossExam.writing_prompt_en : seal.writing_prompt_en}
            </div>
          </div>
          <button
            type="button"
            className="btn"
            disabled={!paragraph.trim()}
            onClick={() => onSpeak(paragraph, 'learner_de', 0.9)}
          >
            ▶ Hear My Paragraph
          </button>
        </div>

        <textarea
          rows={3}
          className="textarea-field german-text"
          lang="de"
          placeholder="Schreib mindestens 8 Wörter auf Deutsch... (Write at least 8 German words using the target words below...)"
          value={paragraph}
          onChange={(e) => setParagraph(e.target.value)}
        />

        {/* Live FSRS-5 Vocab & Grammar Lock-In Box */}
        <div
          style={{
            padding: 12,
            borderRadius: 12,
            background: 'rgba(192,132,252,0.08)',
            border: '1px solid rgba(192,132,252,0.32)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span className="mono" style={{ fontSize: 11, color: '#d8b4fe', fontWeight: 700 }}>
              4. FSRS-5 VOCAB &amp; GRAMMAR LOCK-IN (LIVE CHECK)
            </span>
            <span className="mono" style={{ fontSize: 11, color: 'var(--green)' }}>
              {matchedLocks} / {lockTargets.length} targets · {wordCount} words
            </span>
          </div>
          <div className="nav-pills">
            {lockTargets.map((target) => {
              const hit = lowerPara.includes(target.needle);
              return (
                <span
                  key={target.label}
                  className={`status-badge german-text ${hit ? 'status-green' : 'status-neutral'}`}
                  lang="de"
                >
                  {hit ? '✓ ' : '☐ '}
                  {target.label}
                </span>
              );
            })}
          </div>
        </div>

        {error && <div className="status-badge status-rose">{error}</div>}
        {verdict && (
          <div
            className={`status-badge ${verdict.mission_passed ? 'status-green' : 'status-amber'}`}
            style={{ borderRadius: 12, padding: '10px 14px' }}
          >
            Hören: {verdict.horen_passed ? '✓' : '✕'} · Lesen: {verdict.lesen_passed ? '✓' : '✕'} · Schreiben:{' '}
            {verdict.schreiben_passed ? '✓' : '✕'} — {verdict.feedback_en}
          </div>
        )}
        {bossGrade && (
          <div
            className={`status-badge ${bossGrade.passed ? 'status-green' : 'status-amber'}`}
            style={{ borderRadius: 12, padding: '10px 14px' }}
          >
            Boss Exam Score: {bossGrade.score}% — {bossGrade.feedback}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="btn btn-focal"
            disabled={submitting || !paragraph.trim()}
            onClick={() => void handleSubmit()}
          >
            {submitting
              ? 'Verifying...'
              : mission.is_boss_exam
                ? 'Submit Goethe Boss Exam & Unlock Next Tier →'
                : 'Seal the Deal & Auto-Update 6-Section Ledger →'}
          </button>
        </div>
      </div>
    </section>
  );
}

type RevisionCategory = 'all' | 'word' | 'trick' | 'listening' | 'reading' | 'writing' | 'paragraph';

interface LedgerStageProps {
  board: BoardState;
  activeMission: MissionPublic | null;
  onSpeak: (text: string, voice: VoiceProfile, rate?: number) => void;
  onToast: (msg: string) => void;
  onOpenSwitcher: () => void;
  onReplayMission: () => void;
}

const REV_TABS: readonly { id: RevisionCategory; label: string }[] = [
  { id: 'all', label: 'All Items' },
  { id: 'word', label: 'Words' },
  { id: 'trick', label: 'Grammar Tricks' },
  { id: 'listening', label: 'Listening' },
  { id: 'reading', label: 'Reading & Codex' },
  { id: 'writing', label: 'Writing' },
  { id: 'paragraph', label: 'Paragraphs' },
];

export function LedgerStage({
  board,
  activeMission,
  onSpeak,
  onToast,
  onOpenSwitcher,
  onReplayMission,
}: LedgerStageProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<RevisionCategory>('all');
  const [onlyDue, setOnlyDue] = useState(false);
  const [items, setItems] = useState<RevisionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [revError, setRevError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setRevError(null);
    api
      .searchRevision(query, category, onlyDue)
      .then((res) => {
        if (active) setItems(res);
      })
      .catch((err: unknown) => {
        if (active) {
          setItems([]);
          setRevError(err instanceof Error ? err.message : 'Failed to load revision database.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query, category, onlyDue]);

  async function handleQuickReview(itemId: string, remembered: boolean) {
    try {
      const updated = await api.quickReview(itemId, remembered);
      setItems((prev) =>
        prev.map((it) =>
          it.item_id === itemId
            ? { ...it, fsrs_recall_prob: updated.fsrs_recall_prob, due_iso: updated.due_iso }
            : it,
        ),
      );
      onToast(remembered ? '✓ FSRS-5 interval expanded!' : '↺ Scheduled soon for active recall.');
    } catch {
      onToast('Could not save quick review.');
    }
  }

  const s = board.ledger_summary;
  const avgRecall =
    items.length > 0
      ? items.reduce((acc, it) => acc + it.fsrs_recall_prob, 0) / items.length
      : 0.88;
  const missionsToBoss = board.completed_count % 5;

  const sections = [
    { label: '1. Vocabulary', val: `${s.vocabulary_count}`, sub: 'FSRS-5 tracked' },
    { label: '2. Grammar', val: `${s.grammar_rules_tracked}`, sub: 'Rule buckets' },
    { label: '3. Listening', val: `${s.listening_count}`, sub: 'Hören cleared' },
    { label: '4. Reading', val: `${s.reading_count}`, sub: 'Lesen traps caught' },
    { label: '5. Writing', val: `${s.writing_turns}`, sub: `${Math.round(s.german_turn_rate * 100)}% German` },
    { label: '6. Paragraphs', val: `${s.paragraphs_count}`, sub: 'Schreiben locked' },
  ];

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Stage D Banner + Boss Exam Gate Progress */}
      <div
        className="card"
        style={{
          borderColor: 'rgba(52,211,153,0.4)',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <div>
          <div className="eyebrow" style={{ color: 'var(--green)' }}>
            Stage D · Auto-Updating 6-Section Skill Ledger ({board.completed_count} / 600 Missions Passed)
          </div>
          <h2 className="heading-md">
            Active Band: {board.active_cefr} · Next Recommended: {board.recommended_mission_id}
          </h2>
        </div>
        <div
          style={{
            padding: '10px 14px',
            borderRadius: 12,
            background: 'rgba(6,9,18,0.82)',
            border: '1px solid var(--border-hairline)',
          }}
        >
          <div className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            Goethe Boss Exam Gate:{' '}
            <strong style={{ color: 'var(--accent-solid)' }}>{missionsToBoss} / 5 Missions</strong>
          </div>
          <div className="mono" style={{ fontSize: 10, color: 'var(--green)', marginTop: 2 }}>
            Passed Boss Exams: {board.passed_boss_exams.length} / 120
          </div>
        </div>
      </div>

      {/* Honest 6-Section Swiss Telemetry Grid */}
      <div className="grid-6">
        {sections.map((sec) => (
          <div key={sec.label} className="card" style={{ padding: 14 }}>
            <div className="eyebrow">{sec.label}</div>
            <div className="mono" style={{ fontSize: 24, fontWeight: 700 }}>{sec.val}</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>{sec.sub}</div>
          </div>
        ))}
      </div>

      {/* Pure SVG FSRS-5 Decay Forecast */}
      <div className="card">
        <div className="eyebrow">FSRS-5 Memory Retention Curve · Honest Readiness ({board.active_cefr})</div>
        <FsrsDecayChart recallAvg={avgRecall} />
      </div>

      {/* Searchable Personal Revision Database (All 6 Categories + Due-Only Toggle) */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div>
            <div className="eyebrow">📚 Personal Revision Database (Strictly Encountered Missions)</div>
            <h3 className="heading-md">Browse, search, hear native voice, and 1-click FSRS-5 revise anytime</h3>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={onlyDue}
              onChange={(e) => setOnlyDue(e.target.checked)}
            />
            <span className="mono">Due for FSRS Review Only</span>
          </label>
        </div>

        <div className="nav-pills">
          {REV_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`btn ${category === tab.id ? 'btn-ghost-active' : ''}`}
              style={{ padding: '5px 10px', fontSize: 11 }}
              onClick={() => setCategory(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <input
          type="search"
          className="input-field"
          placeholder="Search encountered German words, tricks, listening clips, reading docs, or paragraphs..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />

        {revError && (
          <div className="status-badge status-rose" style={{ borderRadius: 10, padding: '8px 12px' }}>
            ⚠ {revError}
          </div>
        )}

        {loading ? (
          <div className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Loading revision items...</div>
        ) : items.length === 0 ? (
          <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            No encountered items match this filter yet — complete turns or Stage C to populate this bucket!
          </div>
        ) : (
          <div className="grid-2">
            {items.map((item) => (
              <div
                key={item.item_id}
                className="card-interactive"
                style={{
                  padding: 14,
                  borderRadius: 14,
                  background: 'rgba(8,12,24,0.82)',
                  border: '1px solid var(--border-hairline)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span className="mono" style={{ fontSize: 11, color: 'var(--accent-solid)' }}>
                    {item.cefr} · {item.category.toUpperCase()}
                  </span>
                  <span className="mono" style={{ fontSize: 11, color: 'var(--green)' }}>
                    Recall {Math.round(item.fsrs_recall_prob * 100)}%
                  </span>
                </div>
                <div className="german-text" lang="de" style={{ fontSize: 14, fontWeight: 700 }}>{item.german_text}</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{item.english_summary}</div>
                <div className="nav-pills">
                  <button
                    type="button"
                    className="btn"
                    style={{ fontSize: 11, padding: '5px 10px' }}
                    onClick={() => onSpeak(item.german_text, 'npc_female_eva', 0.9)}
                  >
                    ▶ Hear
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{ fontSize: 11, padding: '5px 10px' }}
                    onClick={() => void handleQuickReview(item.item_id, true)}
                  >
                    ✓ Got It
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{ fontSize: 11, padding: '5px 10px' }}
                    onClick={() => void handleQuickReview(item.item_id, false)}
                  >
                    ↺ Again
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Bottom Next Mission / Replay Footer */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            paddingTop: 12,
            borderTop: '1px solid var(--border-hairline)',
          }}
        >
          <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Next up: <strong style={{ color: 'var(--text-primary)' }}>{board.recommended_mission_id}</strong>
            {activeMission ? ` · Active: ${activeMission.mission_id}` : ''}
          </span>
          <div className="nav-pills">
            <button type="button" className="btn" onClick={onReplayMission}>
              ↺ Replay Active Mission
            </button>
            <button type="button" className="btn btn-focal" onClick={onOpenSwitcher}>
              🗺️ Switch / Next Mission →
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
