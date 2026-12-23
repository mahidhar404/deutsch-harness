/** DeutschHarness — Root React 19 Application (Stages 0, A, B, C, D + Switcher + Co-Create). */

import { useCallback, useEffect, useState } from 'react';
import {
  api,
  type BoardState,
  type HealthState,
  type MissionPublic,
  type SealVerdict,
  type VoiceProfile,
} from './lib/api';
import { CoCreateModal } from './components/CoCreateModal';
import { LiveMissionStage } from './components/LiveMissionStage';
import { MissionSwitcherModal } from './components/MissionSwitcherModal';
import { PlaygroundStage } from './components/PlaygroundStage';
import { LedgerStage, SealTheDealStage } from './components/SealAndLedgerStages';

type Stage = 'brief' | 'playground' | 'live' | 'seal' | 'ledger';

export function App() {
  const [board, setBoard] = useState<BoardState | null>(null);
  const [health, setHealth] = useState<HealthState | null>(null);
  const [mission, setMission] = useState<MissionPublic | null>(null);
  const [stage, setStage] = useState<Stage>('brief');
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [coCreateOpen, setCoCreateOpen] = useState(false);
  const [pocketNotes, setPocketNotes] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3400);
  }, []);

  const refreshBoard = useCallback(async () => {
    const [b, h] = await Promise.all([api.getBoard(), api.getHealth()]);
    setBoard(b);
    setHealth(h);
    return b;
  }, []);

  const loadMission = useCallback(async (missionId: string) => {
    setLoadError(null);
    try {
      const m = await api.openMission(missionId);
      setMission(m);
      setPocketNotes([]);
      setStage('brief');
    } catch (err: unknown) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load mission.');
    }
  }, []);

  useEffect(() => {
    refreshBoard()
      .then((b) => loadMission(b.recommended_mission_id))
      .catch((err: unknown) => {
        setLoadError(err instanceof Error ? err.message : 'Backend API unreachable.');
      });
  }, [refreshBoard, loadMission]);

  /** Dual-mode German speech: tries local Piper WAV first, falls back cleanly to browser de-DE TTS. */
  const handleSpeak = useCallback(
    (text: string, voice: VoiceProfile, rate = 0.95) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      api
        .synthesizeTts(cleaned, voice, rate)
        .then((res) => {
          if (res.available && res.audio_url) {
            const audio = new Audio(res.audio_url);
            audio.play().catch(() => {
              if ('speechSynthesis' in window) {
                window.speechSynthesis.cancel();
                const utter = new SpeechSynthesisUtterance(cleaned);
                utter.lang = 'de-DE';
                utter.rate = rate;
                window.speechSynthesis.speak(utter);
              }
            });
            return;
          }
          if ('speechSynthesis' in window) {
            window.speechSynthesis.cancel();
            window.setTimeout(() => {
              const utter = new SpeechSynthesisUtterance(cleaned);
              utter.lang = 'de-DE';
              utter.rate = rate;
              window.speechSynthesis.speak(utter);
            }, 45);
            showToast(`🔊 Speaking (${rate}x): ${cleaned}`);
          }
        })
        .catch(() => {
          if ('speechSynthesis' in window) {
            window.speechSynthesis.cancel();
            const utter = new SpeechSynthesisUtterance(cleaned);
            utter.lang = 'de-DE';
            utter.rate = rate;
            window.speechSynthesis.speak(utter);
          }
        });
    },
    [showToast],
  );

  function handleTogglePocketNote(note: string) {
    setPocketNotes((prev) => {
      if (prev.includes(note)) return prev.filter((item) => item !== note);
      const maxNotes = mission?.playground.max_pocket_notes ?? 3;
      if (prev.length >= maxNotes) {
        showToast(`Phone Pocket full (max ${maxNotes} notes). Unpin one first.`);
        return prev;
      }
      return [...prev, note];
    });
  }

  function handleMissionPassed(verdict: SealVerdict) {
    showToast(`🏆 ${verdict.feedback_en}`);
    void refreshBoard();
    setStage('ledger');
  }

  return (
    <div className="app-shell">
      {/* Top Glass Editorial Bar */}
      <header className="top-bar">
        <div className="brand-cluster">
          <div className="brand-mark">DH</div>
          <div>
            <h1 className="brand-title">DeutschHarness · A1→C2 Mission Engine</h1>
            <div className="brand-meta">
              <span className="live-dot" />
              <span>{mission ? `${mission.mission_id} · ${mission.cefr}` : 'Loading...'}</span>
              {mission?.lifecycle_state === 'published_immutable' && (
                <span className="status-badge status-green">🔒 Eval-Verified &amp; Frozen</span>
              )}
              {mission?.is_boss_exam && (
                <span className="status-badge status-amber">👑 Goethe Boss Exam</span>
              )}
              {board && <span>⚡ {board.ledger_summary.tips_balance} Tips</span>}
              {health && (
                <span>
                  Chroma: {health.collections.story ?? 0} Missions · Chain:{' '}
                  {health.event_chain_valid ? 'SHA-256 ✓' : 'ERR'}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="nav-pills">
          <button type="button" className="btn" onClick={() => setSwitcherOpen(true)}>
            🗺️ Switch Mission (600)
          </button>
          <button
            type="button"
            className="btn"
            style={{ borderColor: 'rgba(56,189,248,0.45)', color: '#7dd3fc' }}
            onClick={() => setCoCreateOpen(true)}
          >
            ✨ Co-Create
          </button>
          <button
            type="button"
            className={`btn ${stage === 'brief' ? 'btn-ghost-active' : ''}`}
            onClick={() => setStage('brief')}
          >
            0. Mission Brief
          </button>
          <button
            type="button"
            className={`btn ${stage === 'playground' ? 'btn-ghost-active' : ''}`}
            onClick={() => setStage('playground')}
          >
            A. Playground
          </button>
          <button
            type="button"
            className={`btn ${stage === 'live' ? 'btn-ghost-active' : ''}`}
            onClick={() => setStage('live')}
          >
            B. Live Mission
          </button>
          <button
            type="button"
            className={`btn ${stage === 'seal' ? 'btn-ghost-active' : ''}`}
            onClick={() => setStage('seal')}
          >
            C. Seal-the-Deal
          </button>
          <button
            type="button"
            className={`btn ${stage === 'ledger' ? 'btn-ghost-active' : ''}`}
            onClick={() => setStage('ledger')}
          >
            D. Ledger
          </button>
        </div>
      </header>

      {loadError && (
        <div className="card" style={{ borderColor: 'rgba(251,113,133,0.45)' }}>
          <div className="eyebrow" style={{ color: 'var(--rose)' }}>Connection Error</div>
          <p style={{ margin: 0 }}>{loadError}</p>
        </div>
      )}

      {/* STAGE 0: Mission Briefing */}
      {stage === 'brief' && mission && (
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 14, borderBottom: '1px solid var(--border-hairline)', paddingBottom: 14 }}>
            <div style={{ flex: '1 1 420px' }}>
              <div className="eyebrow">
                Stage 0 · {mission.arc_name} · {mission.track === 'core_sequential' ? `Core Track (${mission.band_index} of 50)` : `Revision Track (#${mission.band_index})`}
              </div>
              <h2 className="heading-xl german-text">{mission.title}</h2>
              <p style={{ color: 'var(--text-secondary)', maxWidth: 740, marginTop: 8, lineHeight: 1.55 }}>
                {mission.npc_persona}
              </p>
            </div>
            <div style={{ padding: 14, borderRadius: 14, background: 'rgba(6,9,18,0.82)', border: '1px solid var(--border-hairline)', minWidth: 240 }}>
              <div className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>TARGET NPC</div>
              <div style={{ fontWeight: 700, fontSize: 16, color: '#ffd38c', marginTop: 2 }}>{mission.npc_name}</div>
              <div className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>
                Hidden Vibe: Strict (Sie) ↔ Sweet (du)
              </div>
              <div className="mono" style={{ fontSize: 11, color: 'var(--green)', marginTop: 2 }}>
                Reward: +10 ⚡ Tone Bonus + 6 Ledger Updates
              </div>
              <div className="mono" style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>
                Hash: {mission.content_hash}
              </div>
            </div>
          </div>

          <div className="grid-2">
            {/* Left: 3 Checklist Goals */}
            <div style={{ padding: 16, borderRadius: 14, background: 'rgba(6,9,18,0.72)', border: '1px solid var(--border-hairline)', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="eyebrow" style={{ color: 'var(--green)' }}>
                What You Must Do to Win (Your 3 Checklist Goals)
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {mission.objectives_en.map((obj, idx) => (
                  <div
                    key={obj}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 10,
                      background: 'rgba(15,23,42,0.75)',
                      border: '1px solid var(--border-hairline)',
                      fontSize: 13,
                      lineHeight: 1.45,
                    }}
                  >
                    <strong style={{ color: '#ffd38c', marginRight: 6 }}>{idx + 1}.</strong>
                    {obj}
                  </div>
                ))}
              </div>
              <div style={{ marginTop: 6 }}>
                <div className="mono" style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 6 }}>
                  CULTURAL CODEX TAGS FOR THIS SCENE
                </div>
                <div className="nav-pills">
                  {mission.cultural_codex_keys.map((tag) => (
                    <span key={tag} className="tag-pill">
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: Lukas's Suggestions & 4-Stage Training Roadmap */}
            <div style={{ padding: 16, borderRadius: 14, background: 'rgba(6,9,18,0.72)', border: '1px solid rgba(56,189,248,0.3)', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="eyebrow" style={{ color: '#7dd3fc' }}>
                Lukas&apos;s Suggestions &amp; How You Train Before Playing
              </div>
              <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>
                <strong style={{ color: '#ffd38c' }}>Lukas: </strong>
                {mission.playground.mentor_intro_en.replace(/^Lukas:\s*/i, '')}
              </p>
              <ol style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 7, fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                <li>
                  <strong style={{ color: 'var(--text-primary)' }}>Stage A — GTA Training Playground:</strong>{' '}
                  Tap objects in the Memory Palace, hear the rejected voicemail, master words 1-by-1, learn unique puzzle tricks &amp; blunders, assemble Lego sentences, pin Phone Notes, and survive the 10s Rapid-Fire + distraction!
                </li>
                <li>
                  <strong style={{ color: 'var(--text-primary)' }}>Stage B — Live LLM Mission (Sprechen):</strong>{' '}
                  Talk in German (smaller English subtitles beneath NPC lines, dual voice playback, hidden Strict/Sweet tone for +10 Tips, Live Streamer Chat &amp; Prompt Lab).
                </li>
                <li>
                  <strong style={{ color: 'var(--text-primary)' }}>Stage C — Multi-Modal Seal-the-Deal:</strong>{' '}
                  Clear Listening (<em>Hören</em>), spot the sneaky document trap (<em>Lesen</em>), write a structured paragraph (<em>Schreiben</em>), and lock everything into FSRS-5.
                </li>
                <li>
                  <strong style={{ color: 'var(--text-primary)' }}>Stage D — 6-Section Ledger &amp; Revision DB:</strong>{' '}
                  Every encountered word, trick, clip, codex rule, and paragraph is stored forever for on-demand FSRS-5 revision.
                </li>
              </ol>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingTop: 12, borderTop: '1px solid var(--border-hairline)' }}>
            <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Passed all 5 pre-publication eval checks · Frozen permanently on first view ({mission.lifecycle_state})
            </span>
            <div className="nav-pills">
              <button type="button" className="btn" onClick={() => setStage('live')}>
                Jump Straight to Live Mission
              </button>
              <button type="button" className="btn btn-focal" onClick={() => setStage('playground')}>
                Start Stage A: Training Playground (Word 1 of {mission.playground.word_cards.length}) →
              </button>
            </div>
          </div>
        </section>
      )}

      {/* STAGE A */}
      {stage === 'playground' && mission && (
        <PlaygroundStage
          key={mission.mission_id}
          mission={mission}
          onSpeak={handleSpeak}
          pocketNotes={pocketNotes}
          onTogglePocketNote={handleTogglePocketNote}
          onEnterLiveMission={() => setStage('live')}
        />
      )}

      {/* STAGE B */}
      {stage === 'live' && mission && board && (
        <LiveMissionStage
          key={mission.mission_id}
          mission={mission}
          tipsBalance={board.ledger_summary.tips_balance}
          pocketNotes={pocketNotes}
          onSpeak={handleSpeak}
          onBoardRefresh={() => {
            void refreshBoard();
          }}
          onProceedToSeal={() => setStage('seal')}
          onToast={showToast}
        />
      )}

      {/* STAGE C */}
      {stage === 'seal' && mission && (
        <SealTheDealStage
          key={mission.mission_id}
          mission={mission}
          onSpeak={handleSpeak}
          onMissionPassed={handleMissionPassed}
        />
      )}

      {/* STAGE D */}
      {stage === 'ledger' && board && (
        <LedgerStage
          board={board}
          activeMission={mission}
          onSpeak={handleSpeak}
          onToast={showToast}
          onOpenSwitcher={() => setSwitcherOpen(true)}
          onReplayMission={() => {
            if (mission) void loadMission(mission.mission_id);
          }}
        />
      )}

      {switcherOpen && mission && (
        <MissionSwitcherModal
          currentMissionId={mission.mission_id}
          onSelectMission={(mid) => {
            void loadMission(mid);
          }}
          onClose={() => setSwitcherOpen(false)}
        />
      )}

      {coCreateOpen && (
        <CoCreateModal
          defaultBand={mission?.cefr ?? board?.active_cefr ?? 'A1'}
          onMissionCreated={(mid) => {
            void refreshBoard();
            void loadMission(mid);
          }}
          onClose={() => setCoCreateOpen(false)}
        />
      )}

      {toast && <div className="toast-banner">{toast}</div>}
    </div>
  );
}
