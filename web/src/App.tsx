/** DeutschHarness — Root React 19 Application (Stages 0, A, B, C, D + 600-Mission Switcher). */

import { useCallback, useEffect, useState } from 'react';
import {
  api,
  type BoardState,
  type HealthState,
  type MissionPublic,
  type SealVerdict,
  type VoiceProfile,
} from './lib/api';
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
        setLoadError(err instanceof Error ? err.message : 'Backend API unreachable on 127.0.0.1:8000');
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
            showToast(`🔊 Speaking (${rate}x): ${cleaned.slice(0, 42)}`);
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
            className={`btn ${stage === 'brief' ? 'btn-ghost-active' : ''}`}
            onClick={() => setStage('brief')}
          >
            0. Brief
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
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 14 }}>
            <div>
              <div className="eyebrow">
                Stage 0 · {mission.arc_name} · {mission.track === 'core_sequential' ? 'Core Track #1–50' : 'Revision Track #51–100'}
              </div>
              <h2 className="heading-xl german-text">{mission.title}</h2>
              <p style={{ color: 'var(--text-secondary)', maxWidth: 720, marginTop: 8 }}>
                {mission.npc_persona}
              </p>
            </div>
            <div style={{ padding: 14, borderRadius: 14, background: 'rgba(6,9,18,0.82)', border: '1px solid var(--border-hairline)', minWidth: 230 }}>
              <div className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>TARGET NPC</div>
              <div style={{ fontWeight: 700, fontSize: 16, color: '#ffd38c', marginTop: 2 }}>{mission.npc_name}</div>
              <div className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 6 }}>
                Hash: {mission.content_hash}
              </div>
              <div className="mono" style={{ fontSize: 11, color: 'var(--green)', marginTop: 2 }}>
                Tone Bonus: +10 ⚡ Tips
              </div>
            </div>
          </div>

          <div className="grid-2">
            <div style={{ padding: 16, borderRadius: 14, background: 'rgba(6,9,18,0.72)', border: '1px solid var(--border-hairline)' }}>
              <div className="eyebrow">Your 3 Mission Objectives</div>
              <ol style={{ margin: '8px 0 0', paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14 }}>
                {mission.objectives_en.map((obj) => (
                  <li key={obj}>{obj}</li>
                ))}
              </ol>
            </div>
            <div style={{ padding: 16, borderRadius: 14, background: 'rgba(6,9,18,0.72)', border: '1px solid var(--border-hairline)' }}>
              <div className="eyebrow">Cultural Codex Tags</div>
              <div className="nav-pills" style={{ marginTop: 8 }}>
                {mission.cultural_codex_keys.map((tag) => (
                  <span key={tag} className="tag-pill">
                    #{tag}
                  </span>
                ))}
              </div>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 12 }}>
                Train visually in Stage A first, negotiate strictly in German in Stage B, clear the Goethe 4-skill finale in Stage C, and review forever in Stage D.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn" onClick={() => setStage('live')}>
              Jump to Stage B Live Mission
            </button>
            <button type="button" className="btn btn-focal" onClick={() => setStage('playground')}>
              Start Stage A: Visual Training Playground →
            </button>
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
        <LedgerStage board={board} onSpeak={handleSpeak} onToast={showToast} />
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

      {toast && <div className="toast-banner">{toast}</div>}
    </div>
  );
}
