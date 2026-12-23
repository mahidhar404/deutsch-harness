/** The real conversation, in German, with a character who reacts to you. */

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { api, type MissionPublic, type StreamerMessage, type TurnResponse, type TurnStatus } from '../lib/api';
import { codexKeysOf, missionKey, pocketKey, registerOf, useApp, type Stage } from '../lib/app';
import { cityFor, codexFor, sceneFor, voiceFor } from '../lib/content';
import { isMuted, playSfx } from '../lib/sound';
import { useDictation } from '../lib/speech';
import { clearStored, readStored, usePersisted, writeStored } from '../lib/storage';
import { Bruno } from '../art/Bruno';
import { Character, moodFrom } from '../art/Characters';
import { SceneArt } from '../art/Scenes';
import { Icon, type IconName } from '../ui/Icon';
import { Confetti, German, Modal, Notice, Progress, Speak } from '../ui/kit';
import { ideasFor, type Idea } from './live/ideas';
import { UmlautKeys } from './lesson/SentenceSteps';

interface Fix {
  span: string | null;
  de: string | null;
  why: string | null;
}

interface ChatTurn {
  id: string;
  who: 'npc' | 'me';
  de: string;
  en?: string;
  status?: TurnStatus;
  /** False when no AI looked at the grammar, so the app must not praise it. */
  checked?: boolean;
  fix?: Fix;
}

interface LiveState {
  turns: ChatTurn[];
  feed: StreamerMessage[];
  trust: number;
  ready: boolean;
  mood: string;
  tone: 'sie' | 'du';
  branch: string;
  offline: boolean;
  intel: string;
}

const STATUS_TEXT: Record<TurnStatus, string> = {
  green: 'Sounds natural', amber: 'Understood, with a small fix', rose: 'German only, please',
};

const START_TRUST = 20;
/** Trust the server asks for before the closing step opens. */
const READY_TRUST = 60;
const TIP_COST = 10;

function openingState(mission: MissionPublic): LiveState {
  const scene = sceneFor(mission.title);
  return {
    turns: [{ id: 'open', who: 'npc', de: scene.openerDe, en: scene.openerEn }],
    feed: [{ handle: '@lukas_hh', message: 'Wir sind live! Du schaffst das.', subtitle_en: 'We’re live! You can do it.', tone: 'neutral' }],
    trust: START_TRUST, ready: false, mood: 'neutral', tone: registerOf(mission), branch: '', offline: false, intel: '',
  };
}

function applyTurn(prev: LiveState, said: string, res: TurnResponse): LiveState {
  const stamp = `${Date.now()}`;
  const hasFix = Boolean(res.correction_de || (res.status === 'amber' && res.explanation_en));
  const mine: ChatTurn = { id: `m${stamp}`, who: 'me', de: said, status: res.status, checked: !res.provider_tier.startsWith('offline') };
  if (hasFix) mine.fix = { span: res.correction_span ?? null, de: res.correction_de ?? null, why: res.explanation_en ?? null };
  return {
    ...prev,
    turns: [...prev.turns, mine, { id: `n${stamp}`, who: 'npc' as const, de: res.npc_reply_de, en: res.npc_subtitle_en }].slice(-120),
    feed: [...res.streamer_messages, ...prev.feed].slice(0, 16),
    trust: res.trust_score,
    // English turns report "not ready" even after the closing step has opened, so keep it open.
    ready: prev.ready || res.mission_ready_for_seal || res.trust_score >= READY_TRUST,
    mood: res.emotional_expression ?? prev.mood,
    branch: res.branch_triggered ?? (res.status === 'green' ? '' : prev.branch),
    offline: res.provider_tier === 'deterministic_gate' ? prev.offline : res.provider_tier.startsWith('offline'),
  };
}

interface LiveScreenProps {
  mission: MissionPublic;
  tips: number;
  onBoardRefresh: () => void;
  onGo: (stage: Stage) => void;
}

export function LiveScreen({ mission, tips, onBoardRefresh, onGo }: LiveScreenProps) {
  const { speak, speaking, toast, markActive } = useApp();
  const voice = voiceFor(mission.npc_name);
  const [live, setLive] = usePersisted<LiveState>(missionKey(mission, 'live'), openingState(mission));
  const [draft, setDraft] = usePersisted<string>(missionKey(mission, 'draft'), '');
  const [pocket] = useState<string[]>(() => readStored<string[]>(pocketKey(mission), []));
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState<'goals' | 'viewers' | 'help' | null>(null);
  const [ideasOpen, setIdeasOpen] = useState(false);
  const [bonus, setBonus] = useState<number | null>(null);
  const [showEnglish, setShowEnglish] = usePersisted<boolean>('subtitles', true);
  const [buying, setBuying] = useState(false);
  const chat = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  const addToDraft = useCallback((text: string) => {
    setDraft((d) => (d.trim() ? `${d.trimEnd()} ${text}` : text));
    input.current?.focus();
  }, [setDraft]);
  const dictation = useDictation(addToDraft, toast);

  useEffect(() => {
    chat.current?.scrollTo({ top: chat.current.scrollHeight, behavior: live.turns.length > 1 ? 'smooth' : 'auto' });
  }, [live.turns.length, sending]);

  async function send(raw: string) {
    const said = raw.trim();
    if (!said || sending) return;
    setSending(true);
    setError(null);
    playSfx('send');
    try {
      const res = await api.submitTurn(mission.mission_id, said);
      // The draft is cleared only once the server has accepted it.
      setDraft((d) => (d.trim() === said ? '' : d));
      const wasReady = live.ready;
      setLive((prev) => applyTurn(prev, said, res));
      if (res.status !== 'rose') markActive();
      playSfx(res.status === 'green' ? 'correct' : res.status === 'rose' ? 'wrong' : 'pop');
      if (!isMuted()) speak(res.npc_reply_de, voice);
      if (res.tone_matched_popup && !readStored('bonus-seen', false)) {
        writeStored('bonus-seen', true);
        setBonus(res.tips_delta);
      } else if (res.tone_matched_popup) toast(`You matched their tone! +${res.tips_delta} tips`);
      else if (!wasReady && res.trust_score >= READY_TRUST) toast(`${mission.npc_name} trusts you. You can finish the mission now!`);
      onBoardRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'No connection.');
    } finally {
      setSending(false);
    }
  }

  async function buy(tool: 'word_hint' | 'npc_intel') {
    if (buying) return;
    setBuying(true);
    try {
      const res = await api.spendTip(mission.mission_id, tool);
      setLive((p) => ({ ...p, intel: res.message }));
      playSfx('pop');
      onBoardRefresh();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'That didn’t work. Your tips are safe.');
    } finally {
      setBuying(false);
    }
  }

  function changeMood() {
    const next = live.tone === 'sie' ? 'du' : 'sie';
    const line = next === 'du'
      ? { de: 'Ach, wir können gern du sagen!', en: 'Oh, we can use “du” if you like!' }
      : { de: 'Entschuldigung, bleiben wir bitte beim Sie.', en: 'Excuse me, let’s stay with “Sie”, please.' };
    setLive((p) => ({ ...p, tone: next, mood: next === 'du' ? 'warming' : 'skeptical', turns: [...p.turns, { id: `t${Date.now()}`, who: 'npc', ...line }] }));
    speak(line.de, voice);
    setIdeasOpen(false);
  }

  function restart() {
    clearStored(missionKey(mission, 'live'));
    setLive({ ...openingState(mission), trust: live.trust, ready: live.ready, offline: live.offline });
    setError(null);
  }

  const lastNpc = [...live.turns].reverse().find((t) => t.who === 'npc');
  const talking = speaking !== null && speaking === lastNpc?.de.trim();
  const goalsDone = live.trust >= 80 ? 3 : live.trust >= READY_TRUST ? 2 : live.trust > START_TRUST ? 1 : 0;

  const tabButton = (key: 'goals' | 'viewers' | 'help', icon: IconName, label: string) => (
    <button type="button" className={panel === key ? 'is-on' : ''} aria-expanded={panel === key} onClick={() => setPanel(panel === key ? null : key)}><Icon name={icon} size={18} /> {label}</button>
  );

  return (
    <div className="live">
      <div className="live-main">
        <section className={`live-scene mood-${live.mood}`} aria-label={`${mission.npc_name}, ${live.mood}`}>
          <SceneArt scene={sceneFor(mission.title).scene} city={cityFor(mission.title)?.key ?? null} />
          <Character name={mission.npc_name} mood={moodFrom(live.mood)} talking={talking} className="live-npc" />
          {live.offline && <p className="live-offline"><Icon name="gear" size={16} /> Practice mode, no AI connected: ready-made replies, no grammar check</p>}
          <div className="live-name"><b>{mission.npc_name}</b></div>
          <div className="live-trust">
            <span><Icon name="star" size={16} /> Trust {live.trust}</span>
            <Progress value={live.trust} label={`Trust from ${mission.npc_name}`} tone={live.ready ? 'leaf' : 'sun'} />
          </div>
        </section>

        <div className="live-tabs" role="group" aria-label="More">
          {tabButton('goals', 'target', `Goals ${goalsDone}/3`)}
          {tabButton('viewers', 'eye', 'Viewers')}
          {tabButton('help', 'bulb', 'Help')}
        </div>

        <div className="chat" ref={chat} role="log" aria-label="Conversation" tabIndex={0}>
          {live.turns.map((t) => (
            <div key={t.id} className={`turn turn-${t.who}`}>
              {t.who === 'npc' && <Character name={mission.npc_name} disc className="turn-face" />}
              <div className="turn-col">
                <div className={`msg msg-${t.who}`}>
                  <German text={t.de} />
                  {t.en && showEnglish && <small>{t.en}</small>}
                  <Speak text={t.de} voice={t.who === 'npc' ? voice : 'learner_de'} />
                </div>
                {t.status && <span className={`turn-status status-${t.status}`}><Icon name={t.status === 'green' ? 'check' : t.status === 'amber' ? 'pencil' : 'x'} size={14} /> {t.status === 'green' && t.checked === false ? 'Sent in German' : STATUS_TEXT[t.status]}</span>}
                {t.fix && (
                  <div className="fix">
                    {t.fix.span && <p className="fix-old" lang="de">{t.fix.span}</p>}
                    {t.fix.de && <p className="fix-new"><Icon name="check" size={16} /> <German text={t.fix.de} /> <Speak text={t.fix.de} voice="learner_de" /></p>}
                    {t.fix.why && <p>{t.fix.why}</p>}
                  </div>
                )}
              </div>
            </div>
          ))}
          {sending && <div className="turn turn-npc"><Character name={mission.npc_name} disc className="turn-face" /><div className="msg msg-npc typing" aria-label={`${mission.npc_name} is thinking`}><i /><i /><i /></div></div>}
        </div>

        {live.branch && <Notice icon="mask" tone="coral"><p><b>The mood changed.</b> {live.branch}</p></Notice>}
        {live.ready && (
          <button type="button" className="ready-bar" onClick={() => onGo('seal')}><Icon name="star" /> <span>You’ve earned their trust. Finish the mission!</span> <Icon name="arrow" /></button>
        )}
        {error && <Notice icon="x" tone="coral"><p role="alert"><b>That didn’t send.</b> {error} Your message is still in the box.</p></Notice>}

        <form className="composer" onSubmit={(e) => { e.preventDefault(); void send(draft); }}>
          <div className="composer-tools">
            <button type="button" className="chip" onClick={() => setIdeasOpen(true)}><Icon name="wand" size={17} /> Ideas</button>
            <UmlautKeys onKey={(k) => { setDraft((d) => d + k); input.current?.focus(); }} />
            <button type="button" className="chip" aria-pressed={showEnglish} onClick={() => setShowEnglish((v) => !v)}>{showEnglish ? 'Hide English' : 'Show English'}</button>
            {pocket.map((note) => <button key={note} type="button" lang="de" className="chip chip-note" onClick={() => addToDraft(note)}><Icon name="pin" size={15} /> {note}</button>)}
          </div>
          <div className="composer-box">
            <textarea
              ref={input} lang="de" rows={2} value={draft} aria-label="Your message in German" placeholder="Schreib auf Deutsch…" autoCorrect="off" spellCheck={false}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(draft); } }}
            />
            {dictation.supported && (
              <button type="button" className={`mic ${dictation.listening ? 'is-on' : ''}`} aria-pressed={dictation.listening} aria-label={dictation.listening ? 'Stop listening' : 'Speak your message'} onClick={dictation.toggle}><Icon name="mic" size={22} /></button>
            )}
            <button type="submit" className="send" disabled={sending || !draft.trim()} aria-label="Send"><Icon name="send" size={24} /></button>
          </div>
        </form>
      </div>

      <aside className="live-side">
        <Panel show={panel === 'goals'} onClose={() => setPanel(null)} title="Your goals" icon="target">
          <ul className="checklist">
            {mission.objectives_en.map((o, i) => <li key={o} className={i < goalsDone ? 'is-done' : ''}><i>{i < goalsDone && <Icon name="check" size={15} />}</i>{o}</li>)}
          </ul>
          <details className="more"><summary>Good to know</summary>
            <dl className="codex">{codexKeysOf(mission).map((k) => { const c = codexFor(k); return <div key={k}><dt>{c.title}</dt><dd>{c.detail}</dd></div>; })}</dl>
          </details>
          <div className="row">
            {!live.ready && <button type="button" className="btn btn-quiet" onClick={() => onGo('seal')}>Skip to the finish</button>}
            <button type="button" className="btn btn-quiet" onClick={restart}><Icon name="redo" /> Clear chat</button>
          </div>
        </Panel>
        <Panel show={panel === 'viewers'} onClose={() => setPanel(null)} title="Live viewers" icon="eye">
          <ul className="viewers">
            {live.feed.map((f, i) => (
              <li key={`${f.handle}${live.feed.length - i}`} className={`viewer tone-${f.tone}`}>
                <b>{f.handle}</b><German text={f.message} />{f.subtitle_en && <small>{f.subtitle_en}</small>}
              </li>
            ))}
          </ul>
        </Panel>
        <Panel show={panel === 'help'} onClose={() => setPanel(null)} title="Need a hand?" icon="bulb">
          <p className="tips-line"><Icon name="bolt" /> You have <b>{tips}</b> tips.</p>
          <div className="help-tools">
            <button type="button" className="btn btn-white" disabled={buying || tips < TIP_COST} onClick={() => void buy('word_hint')}><Icon name="bulb" /> Give me a word <span className="cost">{TIP_COST}</span></button>
            <button type="button" className="btn btn-white" disabled={buying || tips < TIP_COST} onClick={() => void buy('npc_intel')}><Icon name="mask" /> Sie or du? <span className="cost">{TIP_COST}</span></button>
          </div>
          {tips < TIP_COST && <p className="muted">Match their tone in German to earn 10 more.</p>}
          {live.intel && <Notice icon="bulb" tone="sun"><p>{live.intel}</p></Notice>}
        </Panel>
      </aside>

      {ideasOpen && lastNpc && (
        <IdeasModal
          ideas={ideasFor(mission, live.tone)} npc={mission.npc_name} voice={voice} last={lastNpc} busy={sending}
          onClose={() => setIdeasOpen(false)} onMood={changeMood}
          onUse={(line) => { setDraft(line); setIdeasOpen(false); }}
          onSend={(line) => { setIdeasOpen(false); void send(line); }}
        />
      )}
      {bonus !== null && (
        <Modal title="You matched their tone!" onClose={() => setBonus(null)}>
          <Confetti />
          <div className="bonus"><Bruno mood="cheer" className="hop" /><p className="bonus-num"><Icon name="bolt" size={34} /> +{bonus} tips</p><p>You read {mission.npc_name} just right.</p></div>
          <button type="button" className="btn btn-sun btn-wide" onClick={() => setBonus(null)}>Keep talking</button>
        </Modal>
      )}
    </div>
  );
}

function Panel({ show, onClose, title, icon, children }: { show: boolean; onClose: () => void; title: string; icon: IconName; children: ReactNode }) {
  return (
    <section className={`panel ${show ? 'is-open' : ''}`} aria-label={title}>
      <h2><Icon name={icon} /> {title}<button type="button" className="icon-btn panel-close" aria-label={`Close ${title}`} onClick={onClose}><Icon name="x" /></button></h2>
      {children}
    </section>
  );
}

interface IdeasModalProps {
  ideas: Idea[];
  npc: string;
  voice: ReturnType<typeof voiceFor>;
  last: ChatTurn;
  busy: boolean;
  onClose: () => void;
  onMood: () => void;
  onUse: (line: string) => void;
  onSend: (line: string) => void;
}

function IdeasModal({ ideas, npc, voice, last, busy, onClose, onMood, onUse, onSend }: IdeasModalProps) {
  const [at, setAt] = useState(0);
  const idea = ideas[at];
  if (!idea) return null;
  return (
    <Modal title="What happens if I say…" onClose={onClose} wide>
      <div className="segmented segmented-wrap" role="group" aria-label="Examples">
        {ideas.map((x, i) => <button key={x.key} type="button" aria-pressed={i === at} onClick={() => setAt(i)}>{x.tab}</button>)}
      </div>
      <div className="preview">
        <div className="turn turn-npc"><Character name={npc} disc className="turn-face" /><div className="msg msg-npc"><German text={last.de} />{last.en && <small>{last.en}</small>}<Speak text={last.de} voice={voice} /></div></div>
        <div className="turn turn-me"><div className="msg msg-me"><German text={idea.line} /><small>{idea.lineEn}</small><Speak text={idea.line} voice="learner_de" /></div></div>
        <div className="turn turn-npc"><Character name={npc} mood={idea.replyMood} disc className="turn-face" /><div className="msg msg-npc"><German text={idea.replyDe} /><small>{idea.replyEn}</small><Speak text={idea.replyDe} voice={voice} /></div></div>
      </div>
      <Notice icon="bulb" tone="sun"><p>{idea.tip}</p>{idea.betterDe && <p><b>Better:</b> <German text={idea.betterDe} /> <Speak text={idea.betterDe} voice="learner_de" /></p>}</Notice>
      <p className="muted">This is only a preview. In the real chat they may answer differently.</p>
      <div className="row">
        <button type="button" className="btn btn-sun" onClick={() => onUse(idea.betterDe ?? idea.line)}>Put the good version in my message</button>
        <button type="button" className="btn btn-white" disabled={busy} onClick={() => onSend(idea.line)}>Say this one for real</button>
        <button type="button" className="btn btn-quiet" onClick={onMood}><Icon name="mask" /> Practise a mood change</button>
      </div>
    </Modal>
  );
}
