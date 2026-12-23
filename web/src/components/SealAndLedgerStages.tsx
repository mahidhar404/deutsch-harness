/** Stage C (Multi-Modal Goethe Seal-the-Deal) & Stage D (6-Section Ledger + Revision DB). */

import { useEffect, useState } from 'react';
import {
  api,
  type BoardState,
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
  const [listenIdx, setListenIdx] = useState<number>(0);
  const [trapIdx, setTrapIdx] = useState<number>(0);
  const [paragraph, setParagraph] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [verdict, setVerdict] = useState<SealVerdict | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    if (!paragraph.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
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
      <div className="card">
        <div className="eyebrow">Stage C · Multi-Modal Goethe &ldquo;Seal-the-Deal&rdquo; Finale</div>
        <h2 className="heading-md">Clear Hören + Lesen + Schreiben to lock FSRS-5 &amp; unlock the next mission</h2>
      </div>

      <div className="grid-2">
        {/* 1. Hören */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="eyebrow">1. Hören · Final Voice Note Check</div>
          <p className="german-text" style={{ margin: 0, fontWeight: 600 }}>
            &ldquo;{seal.listening_voice_note_de}&rdquo;
          </p>
          <div className="nav-pills">
            <button
              type="button"
              className="btn"
              onClick={() => onSpeak(seal.listening_voice_note_de, 'npc_female_eva', 0.95)}
            >
              ▶ Play Voice Note
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => onSpeak(seal.listening_voice_note_de, 'npc_female_eva', 0.7)}
            >
              🐢 Slow 0.7x
            </button>
          </div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
            {seal.listening_question_en}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {seal.listening_options.map((opt, idx) => (
              <button
                key={opt}
                type="button"
                className={`btn ${listenIdx === idx ? 'btn-ghost-active' : ''}`}
                style={{ justifyContent: 'flex-start' }}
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
          <div style={{ fontWeight: 700, fontSize: 15 }} className="german-text">
            {seal.reading_doc_title}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Tap the single suspicious clause that does not match fair German terms:
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {seal.reading_clauses_de.map((clause, idx) => (
              <button
                key={clause}
                type="button"
                className={`btn german-text ${trapIdx === idx ? 'btn-ghost-active' : ''}`}
                style={{ justifyContent: 'flex-start', textAlign: 'left', padding: '10px 12px' }}
                onClick={() => setTrapIdx(idx)}
              >
                Clause {idx + 1}: {clause}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 3. Schreiben */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="eyebrow">3. Schreiben · Multi-Sentence German Confirmation Paragraph</div>
        <div style={{ fontSize: 14 }}>{seal.writing_prompt_en}</div>
        <div className="nav-pills">
          <span className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            REQUIRED WORDS:
          </span>
          {seal.required_target_words.map((word) => (
            <span key={word} className="tag-pill german-text" lang="de">
              {word}
            </span>
          ))}
        </div>
        <textarea
          rows={3}
          className="textarea-field german-text"
          placeholder="Schreib mindestens 8 Wörter auf Deutsch..."
          value={paragraph}
          onChange={(e) => setParagraph(e.target.value)}
        />
        {error && <div className="status-badge status-rose">{error}</div>}
        {verdict && (
          <div className={`status-badge ${verdict.mission_passed ? 'status-green' : 'status-amber'}`} style={{ borderRadius: 12, padding: '10px 14px' }}>
            Hören: {verdict.horen_passed ? '✓' : '✕'} · Lesen: {verdict.lesen_passed ? '✓' : '✕'} · Schreiben: {verdict.schreiben_passed ? '✓' : '✕'} — {verdict.feedback_en}
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="btn btn-focal"
            disabled={submitting || !paragraph.trim()}
            onClick={() => void handleSubmit()}
          >
            {submitting ? 'Verifying...' : 'Seal the Deal & Lock FSRS-5 →'}
          </button>
        </div>
      </div>
    </section>
  );
}

interface LedgerStageProps {
  board: BoardState;
  onSpeak: (text: string, voice: VoiceProfile, rate?: number) => void;
  onToast: (msg: string) => void;
}

export function LedgerStage({ board, onSpeak, onToast }: LedgerStageProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | 'word' | 'trick'>('all');
  const [items, setItems] = useState<RevisionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [revError, setRevError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setRevError(null);
    api
      .searchRevision(query, category, false)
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
  }, [query, category]);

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

  const sections = [
    { label: 'Vocabulary', val: `${s.vocabulary_count}`, sub: 'FSRS-5 tracked' },
    { label: 'Grammar', val: `${s.grammar_rules_tracked}`, sub: 'Rule buckets' },
    { label: 'Listening', val: `${s.listening_count}`, sub: 'Hören cleared' },
    { label: 'Reading', val: `${s.reading_count}`, sub: 'Lesen traps caught' },
    { label: 'Writing', val: `${s.writing_turns}`, sub: `${Math.round(s.german_turn_rate * 100)}% German` },
    { label: 'Paragraphs', val: `${s.paragraphs_count}`, sub: 'Schreiben locked' },
  ];

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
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

      {/* Searchable Personal Revision Database */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div>
            <div className="eyebrow">Stage D · Searchable Personal Revision Database</div>
            <h3 className="heading-md">Every encountered word &amp; puzzle trick (zero future spoilers)</h3>
          </div>
          <div className="nav-pills">
            {(['all', 'word', 'trick'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                className={`btn ${category === cat ? 'btn-ghost-active' : ''}`}
                onClick={() => setCategory(cat)}
              >
                {cat.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <input
          type="search"
          className="input-field"
          placeholder="Search encountered German words, tricks, or English meanings..."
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
                <div className="german-text" style={{ fontSize: 15, fontWeight: 700 }}>{item.german_text}</div>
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
      </div>
    </section>
  );
}
