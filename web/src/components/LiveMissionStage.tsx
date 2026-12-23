/** Stage B — Fixed-Viewport Broadcast Live German Mission HUD + Streamer Chat. */

import { useState } from 'react';
import { api, type MissionPublic, type StreamerMessage, type TurnStatus, type VoiceProfile } from '../lib/api';

interface ChatTurn {
  id: string;
  speaker: 'npc' | 'user';
  textDe: string;
  subtitleEn?: string;
  status?: TurnStatus;
  provider?: string;
}

interface LiveMissionStageProps {
  mission: MissionPublic;
  tipsBalance: number;
  pocketNotes: string[];
  onSpeak: (text: string, voice: VoiceProfile, rate?: number) => void;
  onBoardRefresh: () => void;
  onProceedToSeal: () => void;
  onToast: (msg: string) => void;
}

export function LiveMissionStage({
  mission,
  tipsBalance,
  pocketNotes,
  onSpeak,
  onBoardRefresh,
  onProceedToSeal,
  onToast,
}: LiveMissionStageProps) {
  const [turns, setTurns] = useState<ChatTurn[]>([
    {
      id: 'intro-0',
      speaker: 'npc',
      textDe: `Guten Tag! Willkommen bei: ${mission.title.replace(/^.*?:\s*/, '')}. Was kann ich für Sie tun?`,
      subtitleEn: `Good day! Welcome to ${mission.title.replace(/^.*?:\s*/, '')}. What can I do for you?`,
      provider: 'scene_open',
    },
  ]);
  const [streamerFeed, setStreamerFeed] = useState<StreamerMessage[]>([
    {
      handle: '@lukas_hh',
      message: 'Live! Sprich auf Deutsch — Englisch blockiert die Mission.',
      tone: 'neutral',
    },
  ]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [trust, setTrust] = useState(20);
  const [lastStatus, setLastStatus] = useState<TurnStatus>('green');
  const [readyForSeal, setReadyForSeal] = useState(false);
  const [intelNote, setIntelNote] = useState<string | null>(null);
  const [activeProvider, setActiveProvider] = useState<string>('vertex_ai / ready');

  async function handleSend() {
    const trimmed = draft.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setSendError(null);
    try {
      const resp = await api.submitTurn(mission.mission_id, trimmed);
      // Clear draft ONLY after confirmed API success (draft-preservation invariant!)
      setDraft('');
      setTrust(resp.trust_score);
      setLastStatus(resp.status);
      setActiveProvider(resp.provider_tier);
      setReadyForSeal(resp.mission_ready_for_seal);
      setTurns((prev) => [
        ...prev,
        { id: `u-${Date.now()}`, speaker: 'user', textDe: trimmed, status: resp.status },
        {
          id: `n-${Date.now() + 1}`,
          speaker: 'npc',
          textDe: resp.npc_reply_de,
          subtitleEn: resp.npc_subtitle_en,
          provider: resp.provider_tier,
        },
      ]);
      setStreamerFeed((prev) => [...resp.streamer_messages, ...prev].slice(0, 14));
      if (resp.tone_matched_popup) {
        onToast(`🎉 Tone Matched! +${resp.tips_delta} ⚡ Tips awarded!`);
      }
      onBoardRefresh();
    } catch (err: unknown) {
      // Preserve learner's unsent German draft intact on failure!
      setSendError(err instanceof Error ? err.message : 'Network error — your German draft is safe.');
    } finally {
      setSending(false);
    }
  }

  async function handleSpendTip(tool: 'word_hint' | 'npc_intel') {
    try {
      const res = await api.spendTip(mission.mission_id, tool);
      setIntelNote(res.message);
      onToast(res.message);
      onBoardRefresh();
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'Could not spend tips.');
    }
  }

  const statusLabel: Record<TurnStatus, string> = {
    green: 'Natürlich · Clean German',
    amber: 'Verständlich · Check Fix',
    rose: 'Blockiert · German Only',
  };

  return (
    <section className="live-hud-grid">
      {/* LEFT / CENTER: Fixed-Height Scrollable Live German Conversation */}
      <div className="hud-panel">
        <div className="hud-header">
          <div>
            <div className="eyebrow" style={{ marginBottom: 2 }}>
              Stage B · Live German Mission ({mission.npc_name})
            </div>
            <div className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
              Engine: {activeProvider} · Hidden Tone: Strict ↔ Sweet
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className={`status-badge status-${lastStatus}`}>{statusLabel[lastStatus]}</span>
            <div style={{ width: 110 }}>
              <div className="mono" style={{ fontSize: 10, color: 'var(--text-secondary)' }}>
                TRUST {trust}%
              </div>
              <div className="trust-track">
                <div className="trust-fill" style={{ width: `${trust}%` }} />
              </div>
            </div>
          </div>
        </div>

        {/* Dedicated Internal Scrollbar for Dialogue */}
        <div className="panel-scroll">
          {turns.map((turn) => (
            <div
              key={turn.id}
              className={`chat-bubble ${turn.speaker === 'npc' ? 'chat-bubble-npc' : 'chat-bubble-user'}`}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <span className="mono" style={{ fontSize: 11, color: 'var(--accent-solid)' }}>
                  {turn.speaker === 'npc' ? mission.npc_name : 'You (Deutsch)'}
                </span>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '3px 8px', fontSize: 11 }}
                  onClick={() =>
                    onSpeak(
                      turn.textDe,
                      turn.speaker === 'npc' ? 'npc_female_eva' : 'learner_de',
                      0.95,
                    )
                  }
                >
                  ▶ Voice
                </button>
              </div>
              <div className="german-text" style={{ fontSize: 15, fontWeight: 500 }}>
                {turn.textDe}
              </div>
              {turn.subtitleEn && <div className="npc-subtitle">{turn.subtitleEn}</div>}
            </div>
          ))}
        </div>

        {/* Composer (Never loses unsent draft on error!) */}
        <div className="hud-composer">
          {sendError && (
            <div className="status-badge status-rose" style={{ borderRadius: 10, padding: '6px 10px' }}>
              ⚠ {sendError} — Your typed German draft was preserved below.
            </div>
          )}
          {intelNote && (
            <div className="status-badge status-amber" style={{ borderRadius: 10, padding: '6px 10px' }}>
              💡 {intelNote}
            </div>
          )}
          {pocketNotes.length > 0 && (
            <div className="nav-pills">
              {pocketNotes.map((note) => (
                <button
                  key={note}
                  type="button"
                  className="btn german-text"
                  lang="de"
                  style={{ padding: '4px 9px', fontSize: 11, textAlign: 'left' }}
                  onClick={() => setDraft((prev) => (prev ? `${prev} ${note}` : note))}
                >
                  📌 {note}
                </button>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              type="text"
              className="input-field german-text"
              placeholder="Antworte auf Deutsch... (e.g. Guten Tag! Ich fahre mit dem Bus und zahle die Kaution.)"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
            />
            <button
              type="button"
              className="btn btn-focal"
              disabled={sending || !draft.trim()}
              onClick={() => void handleSend()}
            >
              {sending ? 'Sending...' : 'Send Deutsch'}
            </button>
          </div>
          <div className="nav-pills" style={{ justifyContent: 'space-between' }}>
            <div className="nav-pills">
              <button
                type="button"
                className="btn"
                style={{ fontSize: 12 }}
                disabled={tipsBalance < 10}
                onClick={() => void handleSpendTip('word_hint')}
              >
                🛟 1-Word Hint (-10 ⚡)
              </button>
              <button
                type="button"
                className="btn"
                style={{ fontSize: 12 }}
                disabled={tipsBalance < 10}
                onClick={() => void handleSpendTip('npc_intel')}
              >
                🕵️ Reveal NPC Tone (-10 ⚡)
              </button>
            </div>
            <button
              type="button"
              className={`btn ${readyForSeal ? 'btn-focal' : ''}`}
              onClick={onProceedToSeal}
            >
              {readyForSeal ? '★ Ready! Go to Stage C Seal-the-Deal →' : 'Proceed to Stage C Seal-the-Deal →'}
            </button>
          </div>
        </div>
      </div>

      {/* RIGHT RAIL: Fixed-Height Scrollable Live Streamer Chat & Objectives */}
      <aside className="hud-panel">
        <div className="hud-header">
          <div>
            <div className="eyebrow" style={{ marginBottom: 2 }}>Live Streamer Chat</div>
            <div className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
              ⚡ {tipsBalance} Hype Tips · Validated German Coaching
            </div>
          </div>
        </div>
        <div className="panel-scroll">
          <div style={{ padding: 12, borderRadius: 12, background: 'rgba(6,9,18,0.72)', border: '1px solid var(--border-hairline)' }}>
            <div className="mono" style={{ fontSize: 10, color: 'var(--accent-solid)', marginBottom: 6 }}>
              MISSION OBJECTIVES (3)
            </div>
            {mission.objectives_en.map((obj, idx) => (
              <div key={obj} style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>
                {idx + 1}. {obj}
              </div>
            ))}
          </div>

          {streamerFeed.map((item, idx) => (
            <div
              key={`${item.handle}-${idx}`}
              style={{
                padding: '10px 12px',
                borderRadius: 12,
                background: 'rgba(14, 20, 36, 0.85)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <span className="mono" style={{ fontSize: 11, fontWeight: 700, color: '#93c5fd' }}>
                  {item.handle}
                </span>
                <span className={`status-badge status-${item.tone === 'green' || item.tone === 'amber' || item.tone === 'rose' ? item.tone : 'neutral'}`}>
                  {item.tone.toUpperCase()}
                </span>
              </div>
              <div className="german-text" style={{ fontSize: 13 }}>{item.message}</div>
            </div>
          ))}
        </div>
      </aside>
    </section>
  );
}
