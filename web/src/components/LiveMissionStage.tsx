/** Stage B — Fixed-Viewport Broadcast Live German Mission HUD + Streamer Chat (Full Parity). */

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

interface StreamerFeedEntry extends StreamerMessage {
  correctionSpan?: string | null;
  correctionDe?: string | null;
  explanationEn?: string | null;
  ruleId?: string;
}

type ScenarioKind = 'green' | 'amber' | 'rose' | 'tone';

interface ScenarioSpec {
  kind: ScenarioKind;
  badgeLabel: string;
  badgeClass: string;
  title: string;
  samplePrompt: string;
  samplePromptEn: string;
  npcReplyDe: string;
  npcReplyEn: string;
  streamerCoach: string;
  cleanNativeExampleDe?: string;
  cleanNativeExampleEn?: string;
  tipNote: string;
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

const CODEX_LIBRARY: Record<string, { title: string; detail: string }> = {
  kaution: {
    title: 'die Kaution (Security Deposit)',
    detail:
      'German landlords legally ask for up to 3 months of cold rent (Kaltmiete) as a refundable deposit — confirming punctual transfer builds instant trust.',
  },
  ruhezeit: {
    title: 'Ruhezeit (German Quiet Hours)',
    detail:
      'Quiet hours (22:00–06:00 and all day Sunday) are strictly respected in German apartment buildings. Promising to stay "ruhig" wins skeptical landlords.',
  },
  puenktlichkeit: {
    title: 'Pünktlichkeit (Punctuality)',
    detail:
      'Arriving 5 minutes early and honoring exact dates/times signals reliability across German offices, landlords, and workplaces.',
  },
  sie: {
    title: 'Sie vs. du (Formal vs. Casual Register)',
    detail:
      'Start with respectful "Sie" with strangers, landlords, doctors, and officials until they explicitly smile and offer "du".',
  },
  entwerten: {
    title: 'Entwerten (Ticket Validation)',
    detail:
      'Paper transit tickets in many German cities must be stamped at the yellow/orange platform validator before boarding to avoid the €60 fine.',
  },
  anmeldung: {
    title: 'Anmeldung (City Address Registration)',
    detail:
      'Within 14 days of moving into a German flat, you register at the Bürgeramt using your Wohnungsgeberbestätigung from the landlord.',
  },
  pfand: {
    title: 'Pfand (Bottle Return Deposit)',
    detail:
      'Most plastic and glass bottles in Germany carry an €0.08–€0.25 deposit refunded at supermarket return machines.',
  },
};

function describeCodexKey(rawKey: string): { title: string; detail: string } {
  const norm = rawKey.toLowerCase().replace(/[^a-z0-9]/g, '');
  for (const [k, info] of Object.entries(CODEX_LIBRARY)) {
    if (norm.includes(k)) return info;
  }
  const readable = rawKey.replace(/[_-]+/g, ' ');
  return {
    title: `#${readable} (German Cultural Codex)`,
    detail: `Real-world etiquette anchor for this mission: stay polite with formal "Sie" until invited to use "du", and mention "${readable}" clearly in German.`,
  };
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
  const [streamerFeed, setStreamerFeed] = useState<StreamerFeedEntry[]>([
    {
      handle: '@lukas_hh',
      message: 'Live! Sprich auf Deutsch — Englisch blockiert die Mission.',
      subtitle_en: 'Live! Speak in German — English pauses the mission.',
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
  const [toneRevealed, setToneRevealed] = useState<string | null>(null);
  const [activeProvider, setActiveProvider] = useState<string>('vertex_ai / ready');
  const [simulatedTone, setSimulatedTone] = useState<'strict_sie' | 'sweet_du'>('strict_sie');
  const [npcExpression, setNpcExpression] = useState<string>('neutral');
  const [branchBanner, setBranchBanner] = useState<string | null>(null);
  const [activeCodexKey, setActiveCodexKey] = useState<string | null>(null);
  const [showPocketDrawer, setShowPocketDrawer] = useState(false);
  const [activeScenario, setActiveScenario] = useState<ScenarioKind | null>(null);
  const [tonePopup, setTonePopup] = useState<{ tipsDelta: number; detail: string } | null>(null);

  const primaryTrick = mission.playground.puzzle_tricks[0];
  const primaryWord = mission.playground.word_cards[0];
  const primaryBlunder = mission.playground.blunder_previews[0];
  const completedObjectives = trust >= 70 ? 3 : trust >= 45 ? 2 : trust > 20 ? 1 : 0;
  const lastNpcTurn =
    [...turns].reverse().find((t) => t.speaker === 'npc') ?? turns[0];

  const scenarios: Record<ScenarioKind, ScenarioSpec> = {
    green: {
      kind: 'green',
      badgeLabel: '✓ GREEN · Natürlich',
      badgeClass: 'status-green',
      title: 'Clean German + Register Match (+10 ⚡ Tips)',
      samplePrompt:
        primaryBlunder?.right_de ??
        primaryWord?.context_sentence_de ??
        'Guten Tag! Ich komme pünktlich und fahre mit dem Bus.',
      samplePromptEn:
        primaryWord?.context_sentence_en ??
        'Good day! I am polite, reliable, and confirm the details on time.',
      npcReplyDe:
        simulatedTone === 'sweet_du'
          ? 'Super, das klingt richtig gut! Schön, dass du so zuverlässig bist.'
          : 'Sehr ordentlich! Das klingt zuverlässig — genau das möchte ich hören.',
      npcReplyEn:
        simulatedTone === 'sweet_du'
          ? "Awesome, that sounds really good! Glad you're so reliable."
          : "Very proper! That sounds reliable — that's exactly what I want to hear.",
      streamerCoach: `Sauber!! Matched ${mission.npc_name}'s register + nailed natural German → +5 green turn + +10 ⚡ Tone-Match Tips!`,
      tipNote: 'Clean sentence structure and matching register advance Mission Trust immediately.',
    },
    amber: {
      kind: 'amber',
      badgeLabel: '⚠ AMBER · Verständlich',
      badgeClass: 'status-amber',
      title: `Grammar Slip (${primaryTrick?.trigger_phrase ?? 'mit + der Bus'}) — NPC Stays Immersed`,
      samplePrompt:
        primaryTrick?.bad_example_de ?? 'Guten Tag! Ich fahre jeden Tag mit der Bus zur Arbeit.',
      samplePromptEn:
        'Learner attempt with a small puzzle-piece article slip (still understandable in German!).',
      npcReplyDe:
        'Verstanden — danke für die Info! Erzählen Sie mir bitte noch kurz, wie es weitergeht.',
      npcReplyEn:
        'Understood — thanks for the info! Please tell me briefly how we should proceed.',
      streamerCoach: primaryTrick
        ? `CLIPPED!! Remember the puzzle snap: "${primaryTrick.trigger_phrase}" locks into "${primaryTrick.snapped_phrase}"! (${primaryTrick.learner_analogy_en})`
        : 'CLIPPED!! Right after "mit", blue "der Bus" locks into "mit DEM Bus"!',
      cleanNativeExampleDe: primaryTrick?.good_example_de ?? 'Ich fahre jeden Tag mit dem Bus zur Arbeit.',
      cleanNativeExampleEn:
        primaryTrick?.learner_analogy_en ?? 'Natural German using the snapped puzzle piece.',
      tipNote: 'The NPC keeps speaking German naturally while Live Streamer Chat clips the exact fix.',
    },
    rose: {
      kind: 'rose',
      badgeLabel: '✕ ROSE · Blockiert (English)',
      badgeClass: 'status-rose',
      title: 'English Turn — Mission Pauses Until You Reply in German',
      samplePrompt: 'Hello, can you please give me the room today? I can pay the deposit.',
      samplePromptEn: '(English sentence — blocked by our deterministic German-only gate!)',
      npcReplyDe:
        'Entschuldigung, ich spreche hier nur Deutsch. Können Sie das bitte auf Deutsch sagen?',
      npcReplyEn:
        'Excuse me, I only speak German here. Could you please say that in German?',
      streamerCoach: `AUF DEUTSCH!! Mission paused — try: "${primaryWord?.context_sentence_de ?? 'Guten Tag! Ich zahle die Kaution pünktlich.'}" (${primaryWord?.context_sentence_en ?? 'I pay the deposit on time.'})`,
      tipNote: 'Deterministic gate catches English before any progress happens; zero LLM tokens wasted.',
    },
    tone: {
      kind: 'tone',
      badgeLabel: '⚡ TONE CHANGER · Sie ↔ du',
      badgeClass: 'status-amber',
      title:
        simulatedTone === 'strict_sie'
          ? 'Used Casual "du" While Strict — Branch Triggered!'
          : 'Matched Warm "du" Invite — +10 ⚡ Tips Bonus!',
      samplePrompt:
        simulatedTone === 'strict_sie'
          ? (primaryBlunder?.wrong_de ?? 'Hey du, gib mir bitte sofort das Zimmer!')
          : `Hallo ${mission.npc_name.split(' ')[0] ?? 'du'}! Kannst du mir bitte kurz helfen?`,
      samplePromptEn:
        simulatedTone === 'strict_sie'
          ? 'Too casual ("du") with a strict German NPC — triggers an offended recovery branch!'
          : `Hello ${mission.npc_name.split(' ')[0] ?? ''}! Can you (warm "du") briefly help me?`,
      npcReplyDe:
        simulatedTone === 'strict_sie'
          ? (primaryBlunder?.npc_reaction_de ??
            'Entschuldigung?! Wir sind hier beim förmlichen „Sie“! Bitte bleiben Sie höflich.')
          : 'Klar, sehr gern! Schön, dass wir beim „du“ sind — lass uns das direkt klären!',
      npcReplyEn:
        simulatedTone === 'strict_sie'
          ? "Excuse me?! We're on formal 'Sie' terms here! Please stay polite."
          : "Sure, gladly! Nice that we're on 'du' terms — let's sort this right out!",
      streamerCoach:
        simulatedTone === 'strict_sie'
          ? 'WRONG TONE 😭 Branch triggered — apologize politely with "Sie" to recover trust!'
          : '🎯 TONE MATCHED!! Caught the warm "du" shift → +10 ⚡ Tips awarded!',
      tipNote: 'Use the 🎭 Tone Shift button in the HUD header to test Strict (Sie) vs. Sweet (du) reactions.',
    },
  };

  async function sendText(rawText: string) {
    const trimmed = rawText.trim();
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
      if (resp.emotional_expression) {
        setNpcExpression(resp.emotional_expression);
      }
      if (resp.branch_triggered) {
        setBranchBanner(resp.branch_triggered);
      } else if (resp.status === 'green') {
        setBranchBanner(null);
      }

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

      const enrichedFeed: StreamerFeedEntry[] = resp.streamer_messages.map((msg, idx) =>
        idx === 0
          ? {
              ...msg,
              correctionSpan: resp.correction_span,
              correctionDe: resp.correction_de,
              explanationEn: resp.explanation_en,
              ruleId: resp.rule_id,
            }
          : msg,
      );
      setStreamerFeed((prev) => [...enrichedFeed, ...prev].slice(0, 16));

      if (resp.tone_matched_popup) {
        setTonePopup({
          tipsDelta: resp.tips_delta || 10,
          detail:
            resp.explanation_en ??
            `You read ${mission.npc_name}'s tone accurately and matched the right German register!`,
        });
        onToast(`🎯 Tone Matched! +${resp.tips_delta || 10} ⚡ Tips awarded!`);
      }
      onBoardRefresh();
    } catch (err: unknown) {
      // Preserve learner's unsent German draft intact on failure!
      setSendError(err instanceof Error ? err.message : 'Network error — your German draft is safe.');
    } finally {
      setSending(false);
    }
  }

  function handleSend() {
    void sendText(draft);
  }

  function handleToggleToneShift() {
    const next = simulatedTone === 'strict_sie' ? 'sweet_du' : 'strict_sie';
    setSimulatedTone(next);
    setNpcExpression(next === 'sweet_du' ? 'warming' : 'skeptical');
    const firstName = mission.npc_name.split(' ')[0] ?? mission.npc_name;
    setTurns((prev) => [
      ...prev,
      {
        id: `tone-${Date.now()}`,
        speaker: 'npc',
        textDe:
          next === 'sweet_du'
            ? `Ach, wir können gern „du“ sagen! Ich bin ${firstName} — wie läuft es bis jetzt?`
            : `Entschuldigung, bleiben wir bitte beim förmlichen „Sie“.`,
        subtitleEn:
          next === 'sweet_du'
            ? `Oh, we can happily use informal 'du'! I'm ${firstName} — how is it going so far?`
            : `Excuse me, please let us stick with formal 'Sie'.`,
        provider: 'tone_shift',
      },
    ]);
    onToast(
      next === 'sweet_du'
        ? '🎭 Vibe shifted: NPC warmed up! Watch for informal "du" cues.'
        : '🎭 Vibe shifted: NPC turned strict! Switch back to polite "Sie".',
    );
  }

  async function handleSpendTip(tool: 'word_hint' | 'npc_intel') {
    try {
      const res = await api.spendTip(mission.mission_id, tool);
      setIntelNote(res.message);
      if (tool === 'npc_intel') {
        setToneRevealed(res.message.includes('Sie') ? 'Revealed: Strict (Sie)' : 'Revealed: Warm (du)');
      }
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

  const selectedModalSpec = activeScenario ? scenarios[activeScenario] : null;
  const activeCodex = activeCodexKey ? describeCodexKey(activeCodexKey) : null;
  const isWarmFace = simulatedTone === 'sweet_du' || npcExpression === 'warming' || npcExpression === 'pleased';

  return (
    <section className="live-hud-grid">
      {/* LEFT / CENTER: Fixed-Height Scrollable Live German Conversation */}
      <div className="hud-panel">
        {/* Top NPC Header */}
        <div className="hud-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {/* Dynamic NPC Micro-Expression Avatar SVG */}
            <svg
              viewBox="0 0 48 48"
              style={{
                width: 42,
                height: 42,
                borderRadius: '50%',
                background: 'rgba(15,23,42,0.9)',
                border: `2px solid ${isWarmFace ? '#34d399' : '#94a3b8'}`,
                flexShrink: 0,
              }}
              aria-hidden="true"
            >
              <circle cx="17" cy="20" r="2.2" fill="#f4f6fb" />
              <circle cx="31" cy="20" r="2.2" fill="#f4f6fb" />
              <path
                d={isWarmFace ? 'M16 30 Q24 37 32 30' : 'M17 32 Q24 30 31 32'}
                fill="none"
                stroke={isWarmFace ? '#34d399' : '#fbbf24'}
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </svg>
            <div>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                <span style={{ fontWeight: 700, fontSize: 14 }}>{mission.npc_name}</span>
                <span className={`status-badge ${toneRevealed ? 'status-green' : 'status-neutral'}`}>
                  {toneRevealed ?? 'Tone: ??? (Read vibe!)'}
                </span>
              </div>
              <div className="mono" style={{ fontSize: 10, color: 'var(--text-secondary)', marginTop: 2 }}>
                Engine: {activeProvider} · Strict → Sie · Sweet → du
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="btn"
              style={{ padding: '5px 10px', fontSize: 11 }}
              onClick={handleToggleToneShift}
            >
              🎭 Tone Shift ({simulatedTone === 'strict_sie' ? 'Strict' : 'Sweet'})
            </button>
            <span className={`status-badge status-${lastStatus}`}>{statusLabel[lastStatus]}</span>
            <div style={{ width: 104 }}>
              <div className="mono" style={{ fontSize: 10, color: 'var(--text-secondary)' }}>
                TRUST {completedObjectives}/3 ({trust}%)
              </div>
              <div className="trust-track">
                <div className="trust-fill" style={{ width: `${trust}%` }} />
              </div>
            </div>
          </div>
        </div>

        {/* Compact Mission Checklist + Interactive Cultural Codex Pill Bar + Pocket Notes Drawer */}
        <div
          style={{
            padding: '10px 14px',
            borderBottom: '1px solid var(--border-hairline)',
            background: 'rgba(6,9,18,0.6)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
            <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
              MISSION CHECKLIST ({completedObjectives}/3):
            </span>
            <div className="nav-pills" style={{ gap: 6 }}>
              {mission.cultural_codex_keys.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className={`btn mono ${activeCodexKey === tag ? 'btn-ghost-active' : ''}`}
                  style={{ padding: '3px 8px', fontSize: 10 }}
                  onClick={() => setActiveCodexKey((curr) => (curr === tag ? null : tag))}
                >
                  ? {tag}
                </button>
              ))}
              {pocketNotes.length > 0 && (
                <button
                  type="button"
                  className={`btn mono ${showPocketDrawer ? 'btn-ghost-active' : ''}`}
                  style={{ padding: '3px 8px', fontSize: 10, borderColor: 'rgba(192,132,252,0.45)', color: '#d8b4fe' }}
                  onClick={() => setShowPocketDrawer((v) => !v)}
                >
                  📱 Pocket ({pocketNotes.length})
                </button>
              )}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
            {mission.objectives_en.map((obj, idx) => {
              const done = idx < completedObjectives;
              return (
                <div
                  key={obj}
                  style={{
                    padding: '6px 8px',
                    borderRadius: 8,
                    fontSize: 11,
                    lineHeight: 1.3,
                    background: done ? 'rgba(52,211,153,0.12)' : 'rgba(15,23,42,0.72)',
                    border: `1px solid ${done ? 'rgba(52,211,153,0.45)' : 'var(--border-hairline)'}`,
                    color: done ? '#a7f3d0' : 'var(--text-secondary)',
                  }}
                >
                  {done ? '☑ ' : '☐ '}
                  {obj}
                </div>
              );
            })}
          </div>

          {branchBanner && (
            <div
              style={{
                padding: '7px 10px',
                borderRadius: 8,
                background: 'rgba(251,113,133,0.14)',
                border: '1px solid rgba(251,113,133,0.45)',
                fontSize: 12,
                color: '#fda4af',
              }}
            >
              <strong>⚡ BRANCHING CONSEQUENCE: </strong>
              {branchBanner}
            </div>
          )}

          {activeCodex && (
            <div
              style={{
                padding: '8px 10px',
                borderRadius: 8,
                background: 'rgba(56,189,248,0.1)',
                border: '1px solid rgba(56,189,248,0.35)',
                fontSize: 12,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: 8,
              }}
            >
              <div>
                <strong style={{ color: '#7dd3fc' }}>{activeCodex.title}: </strong>
                <span style={{ color: 'var(--text-secondary)' }}>{activeCodex.detail}</span>
              </div>
              <button
                type="button"
                className="btn"
                style={{ padding: '2px 7px', fontSize: 10 }}
                onClick={() => setActiveCodexKey(null)}
              >
                ✕
              </button>
            </div>
          )}

          {showPocketDrawer && pocketNotes.length > 0 && (
            <div
              style={{
                padding: 8,
                borderRadius: 8,
                background: 'rgba(192,132,252,0.1)',
                border: '1px solid rgba(192,132,252,0.4)',
                display: 'flex',
                flexWrap: 'wrap',
                gap: 6,
              }}
            >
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
              <div className="german-text" lang="de" style={{ fontSize: 15, fontWeight: 500 }}>
                {turn.textDe}
              </div>
              {turn.subtitleEn && <div className="npc-subtitle">{turn.subtitleEn}</div>}
            </div>
          ))}
        </div>

        {/* Composer + 4 Quick Scenario Pop-Up Buttons */}
        <div className="hud-composer">
          {sendError && (
            <div className="status-badge status-rose" style={{ borderRadius: 10, padding: '6px 10px' }}>
              ⚠ {sendError} — Your typed German draft was preserved below.
            </div>
          )}

          {/* 4 Scenario Pop-Up Triggers */}
          <div className="nav-pills" style={{ gap: 6 }}>
            <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Prompt Lab (pop-up):
            </span>
            <button
              type="button"
              className="btn"
              style={{ padding: '4px 10px', fontSize: 11, borderColor: 'rgba(52,211,153,0.45)', color: '#6ee7b7' }}
              onClick={() => setActiveScenario('green')}
            >
              ✓ Green Best Prompt
            </button>
            <button
              type="button"
              className="btn"
              style={{ padding: '4px 10px', fontSize: 11, borderColor: 'rgba(251,191,36,0.45)', color: '#fcd34d' }}
              onClick={() => setActiveScenario('amber')}
            >
              ⚠ Yellow Grammar Slip
            </button>
            <button
              type="button"
              className="btn"
              style={{ padding: '4px 10px', fontSize: 11, borderColor: 'rgba(251,113,133,0.45)', color: '#fda4af' }}
              onClick={() => setActiveScenario('rose')}
            >
              ✕ Red English Block
            </button>
            <button
              type="button"
              className="btn"
              style={{ padding: '4px 10px', fontSize: 11, borderColor: 'rgba(192,132,252,0.5)', color: '#d8b4fe' }}
              onClick={() => setActiveScenario('tone')}
            >
              🎭 Tone Changer (Sie/du)
            </button>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <input
              type="text"
              className="input-field german-text"
              lang="de"
              placeholder="Type YOUR OWN German sentence (Sie when strict, du when sweet)..."
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
            />
            <button
              type="button"
              className="btn btn-focal"
              disabled={sending || !draft.trim()}
              onClick={handleSend}
            >
              {sending ? 'Sending...' : 'Send (DE)'}
            </button>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Try: &ldquo;{primaryWord?.context_sentence_de ?? 'Guten Tag! Ich fahre mit dem Bus.'}&rdquo;{' '}
              <span style={{ opacity: 0.8 }}>
                ({primaryWord?.context_sentence_en ?? 'Good day! I travel by bus.'})
              </span>
            </span>
            <button
              type="button"
              className={`btn ${readyForSeal ? 'btn-ghost-active' : ''}`}
              onClick={onProceedToSeal}
            >
              {readyForSeal ? '★ Trust Ready! Go to Stage C Seal-the-Deal →' : 'Proceed to Stage C Seal-the-Deal →'}
            </button>
          </div>
        </div>
      </div>

      {/* RIGHT RAIL: Fixed-Height Scrollable Live Streamer Chat + Hype Tip Tools */}
      <aside className="hud-panel">
        <div className="hud-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="live-dot" style={{ background: 'var(--rose)' }} />
            <div className="eyebrow" style={{ marginBottom: 0 }}>Live Streamer Chat</div>
          </div>
          <span className="status-badge status-amber">⚡ {tipsBalance} Tips</span>
        </div>

        <div className="panel-scroll">
          {streamerFeed.map((item, idx) => (
            <div
              key={`${item.handle}-${idx}`}
              style={{
                padding: '10px 12px',
                borderRadius: 12,
                background: 'rgba(14, 20, 36, 0.85)',
                border: '1px solid var(--border-hairline)',
                display: 'flex',
                flexDirection: 'column',
                gap: 5,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="mono" style={{ fontSize: 11, fontWeight: 700, color: '#93c5fd' }}>
                  {item.handle}
                </span>
                <span
                  className={`status-badge status-${item.tone === 'green' || item.tone === 'amber' || item.tone === 'rose' ? item.tone : 'neutral'}`}
                >
                  {item.tone.toUpperCase()}
                </span>
              </div>
              <div className="german-text" lang="de" style={{ fontSize: 13 }}>{item.message}</div>
              {(item.subtitle_en || item.explanationEn) && (
                <div className="npc-subtitle" style={{ marginTop: 2 }}>
                  {item.subtitle_en || item.explanationEn}
                </div>
              )}
              {item.correctionDe && (
                <div
                  style={{
                    marginTop: 4,
                    padding: '6px 8px',
                    borderRadius: 8,
                    background: 'rgba(251,191,36,0.1)',
                    border: '1px solid rgba(251,191,36,0.35)',
                    fontSize: 12,
                  }}
                >
                  <div className="mono" style={{ fontSize: 10, color: '#fcd34d' }}>
                    CLIPPED FIX {item.ruleId && item.ruleId !== 'NONE' ? `· ${item.ruleId}` : ''}
                  </div>
                  {item.correctionSpan && (
                    <div className="german-text" lang="de" style={{ color: '#fda4af', textDecoration: 'line-through' }}>
                      {item.correctionSpan}
                    </div>
                  )}
                  <div className="german-text" lang="de" style={{ color: '#6ee7b7', fontWeight: 600 }}>
                    → {item.correctionDe}
                  </div>
                  {item.explanationEn && (
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
                      {item.explanationEn}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Functional Hype Tip Tools pinned to Streamer Chat footer */}
        <div
          style={{
            padding: 12,
            borderTop: '1px solid var(--border-hairline)',
            background: 'rgba(6,9,18,0.72)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            flexShrink: 0,
          }}
        >
          <div className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
            SPEND HYPE TIPS (FUNCTIONAL TOOLS):
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn"
              style={{ flex: 1, fontSize: 11, padding: '6px 8px' }}
              disabled={tipsBalance < 10}
              onClick={() => void handleSpendTip('word_hint')}
            >
              ⚡10 · 1-Word Hint
            </button>
            <button
              type="button"
              className="btn"
              style={{ flex: 1, fontSize: 11, padding: '6px 8px' }}
              disabled={tipsBalance < 10}
              onClick={() => void handleSpendTip('npc_intel')}
            >
              ⚡10 · NPC Intel
            </button>
          </div>
          {intelNote && (
            <div
              style={{
                padding: '7px 9px',
                borderRadius: 8,
                background: 'rgba(255,166,61,0.12)',
                border: '1px solid rgba(255,166,61,0.35)',
                fontSize: 12,
                color: '#ffd38c',
              }}
            >
              💡 {intelNote}
            </div>
          )}
        </div>
      </aside>

      {/* Isolated 3-Turn Scenario Preview Pop-Up Modal (NPC Last -> Sample Player -> NPC Reply + Coach) */}
      {selectedModalSpec && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={selectedModalSpec.title}
        >
          <div className="modal-sheet" style={{ maxWidth: 660 }}>
            <div className="hud-header">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span className={`status-badge ${selectedModalSpec.badgeClass}`} style={{ alignSelf: 'flex-start' }}>
                  {mission.mission_id} · {selectedModalSpec.badgeLabel}
                </span>
                <h3 className="heading-md">{selectedModalSpec.title}</h3>
              </div>
              <button type="button" className="btn" onClick={() => setActiveScenario(null)}>
                ✕ Close
              </button>
            </div>
            <div className="panel-scroll" style={{ padding: 18, maxHeight: '72vh', display: 'flex', flexDirection: 'column', gap: 12 }}>
              {/* Turn 1: NPC's Latest Message */}
              {lastNpcTurn && (
                <div
                  style={{
                    padding: 12,
                    borderRadius: 12,
                    background: 'rgba(6,9,18,0.84)',
                    border: '1px solid var(--border-hairline)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                      1. {mission.npc_name} (LAST MESSAGE)
                    </span>
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '2px 8px', fontSize: 10 }}
                      onClick={() => onSpeak(lastNpcTurn.textDe, 'npc_female_eva', 0.92)}
                    >
                      ▶ Voice
                    </button>
                  </div>
                  <div className="german-text" lang="de" style={{ fontSize: 14, fontWeight: 500 }}>
                    {lastNpcTurn.textDe}
                  </div>
                  {lastNpcTurn.subtitleEn && (
                    <div className="npc-subtitle" style={{ marginTop: 2 }}>{lastNpcTurn.subtitleEn}</div>
                  )}
                </div>
              )}

              {/* Turn 2: Sample Player Sentence */}
              <div
                style={{
                  padding: 12,
                  borderRadius: 12,
                  background: 'rgba(255,166,61,0.1)',
                  border: '1px solid rgba(255,166,61,0.38)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="mono" style={{ fontSize: 10, color: '#ffd38c' }}>
                    2. SAMPLE PLAYER SENTENCE (YOU)
                  </span>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '2px 8px', fontSize: 10 }}
                    onClick={() => onSpeak(selectedModalSpec.samplePrompt, 'learner_de', 0.92)}
                  >
                    ▶ Voice
                  </button>
                </div>
                <div className="german-text" lang="de" style={{ fontSize: 14, fontWeight: 600 }}>
                  &ldquo;{selectedModalSpec.samplePrompt}&rdquo;
                </div>
                <div className="npc-subtitle" style={{ marginTop: 2 }}>
                  {selectedModalSpec.samplePromptEn}
                </div>
              </div>

              {/* Turn 3: NPC Reply Back */}
              <div
                style={{
                  padding: 12,
                  borderRadius: 12,
                  background: 'rgba(6,9,18,0.84)',
                  border: '1px solid var(--border-hairline)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                    3. {mission.npc_name} (REPLY BACK)
                  </span>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '2px 8px', fontSize: 10 }}
                    onClick={() => onSpeak(selectedModalSpec.npcReplyDe, 'npc_female_eva', 0.92)}
                  >
                    ▶ Voice
                  </button>
                </div>
                <div className="german-text" lang="de" style={{ fontSize: 14, fontWeight: 500 }}>
                  {selectedModalSpec.npcReplyDe}
                </div>
                <div className="npc-subtitle" style={{ marginTop: 2 }}>{selectedModalSpec.npcReplyEn}</div>
              </div>

              {/* Streamer Coach Reaction */}
              <div
                style={{
                  padding: 11,
                  borderRadius: 12,
                  background: 'rgba(56,189,248,0.08)',
                  border: '1px solid rgba(56,189,248,0.32)',
                  fontSize: 12,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div>
                  <strong className="mono" style={{ color: '#ffd38c' }}>@streamer_coach: </strong>
                  <span>{selectedModalSpec.streamerCoach}</span>
                </div>
                {selectedModalSpec.cleanNativeExampleDe && (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                    <div>
                      <div className="german-text" lang="de" style={{ color: '#6ee7b7', fontWeight: 600 }}>
                        ✓ Clean German: {selectedModalSpec.cleanNativeExampleDe}
                      </div>
                      {selectedModalSpec.cleanNativeExampleEn && (
                        <div className="npc-subtitle" style={{ marginTop: 1 }}>
                          {selectedModalSpec.cleanNativeExampleEn}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '3px 8px', fontSize: 10 }}
                      onClick={() =>
                        onSpeak(selectedModalSpec.cleanNativeExampleDe ?? '', 'npc_female_eva', 0.9)
                      }
                    >
                      ▶ Hear Clean Native Example
                    </button>
                  </div>
                )}
              </div>

              <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                Mainframe chat stays clean while previewing — or try it directly below:
              </div>

              <div className="nav-pills" style={{ justifyContent: 'flex-end', marginTop: 2 }}>
                <button
                  type="button"
                  className="btn"
                  onClick={() => onSpeak(selectedModalSpec.samplePrompt, 'learner_de', 0.92)}
                >
                  ▶ Hear Prompt
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setDraft(selectedModalSpec.samplePrompt);
                    setActiveScenario(null);
                  }}
                >
                  Load into Input
                </button>
                <button
                  type="button"
                  className="btn btn-focal"
                  onClick={() => {
                    const prompt = selectedModalSpec.samplePrompt;
                    setActiveScenario(null);
                    void sendText(prompt);
                  }}
                >
                  ▶ Run Live Scenario
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Congratulatory Tone-Matched Pop-Up Modal (🎯 +10 ⚡ Tips) */}
      {tonePopup && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Tone Matched Bonus Awarded"
        >
          <div className="modal-sheet" style={{ maxWidth: 440, textAlign: 'center', padding: 24, gap: 14 }}>
            <div style={{ fontSize: 34 }}>🎯</div>
            <div className="mono" style={{ fontSize: 11, color: 'var(--green)', fontWeight: 700 }}>
              TONE MATCHED · +{tonePopup.tipsDelta} ⚡ TIPS AWARDED
            </div>
            <h3 className="heading-md">Congratulations! You read the tone properly!</h3>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {tonePopup.detail}
            </p>
            <button
              type="button"
              className="btn btn-focal"
              style={{ width: '100%' }}
              onClick={() => setTonePopup(null)}
            >
              Continue Conversation →
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
