/** The real conversation, in German, with a character who reacts to you. */

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { api, type MissionPublic, type LiveProgress, type StreamerMessage, type TurnResponse, type TurnStatus, type VoiceProfile } from '../lib/api';
import { missionKey, pocketKey, registerOf, useApp, type Stage } from '../lib/app';
import { openerOf, placeOf, translationFor, voiceOf } from '../lib/content';
import { isMuted, playSfx } from '../lib/sound';
import { useDictation } from '../lib/speech';
import { clearStored, readStored, usePersisted, writeStored } from '../lib/storage';
import { Bruno } from '../art/Bruno';
import { Character, moodFrom } from '../art/Characters';
import { SceneArt } from '../art/Scenes';
import { Icon, type IconName } from '../ui/Icon';
import { Confetti, German, Modal, Notice, Progress, Speak } from '../ui/kit';
import { cultureOf, Insight, psychologyOf } from '../ui/insight';
import { audienceFor, helloLine, idleLine } from './live/crowd';
import { ideasFor, type Idea } from './live/ideas';
import { FloatingBits, GoalBanner, ScenePop, useIdleChatter, ViewerFeed, type Burst } from './live/Viewers';
import { UmlautKeys } from './lesson/SentenceSteps';

interface Fix {
  span: string | null;
  de: string | null;
  en: string;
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
  wrongTone?: boolean;
  fix?: Fix;
}

interface LiveState {
  turns: ChatTurn[];
  feed: StreamerMessage[];
  progress: LiveProgress;
  /** What the open goal still needs, in plain English. */
  hint: string;
  mood: string;
  tone: 'sie' | 'du';
  branch: string;
  offline: boolean;
  intel: string;
}

const STATUS_TEXT: Record<TurnStatus, string> = {
  green: 'Sounds natural', amber: 'Understood, with a small fix', rose: 'German only, please',
};

const FEED_SIZE = 24;
const TIP_COST = 10;

function openingState(mission: MissionPublic): LiveState {
  return {
    turns: [{ id: 'open', who: 'npc', ...openerOf(mission) }],
    feed: [{ handle: '@lukas_hh', message: 'Wir sind live! Du schaffst das.', subtitle_en: 'We’re live! You can do it.', tone: 'neutral' }],
    progress: mission.live_progress, hint: '', mood: 'neutral', tone: registerOf(mission), branch: '', offline: false, intel: '',
  };
}

const isScripted = (res: TurnResponse): boolean => res.provider_tier === 'script' || res.provider_tier.startsWith('offline');

function applyTurn(prev: LiveState, said: string, res: TurnResponse): LiveState {
  const stamp = `${Date.now()}`;
  const hasFix = Boolean(res.correction_de || (res.status === 'amber' && res.explanation_en));
  const mine: ChatTurn = { id: `m${stamp}`, who: 'me', de: said, status: res.status, checked: !isScripted(res), wrongTone: !res.tone_ok };
  if (res.learner_en) mine.en = res.learner_en;
  if (hasFix) mine.fix = { span: res.correction_span ?? null, de: res.correction_de ?? null, en: res.learner_en, why: res.explanation_en ?? null };
  return {
    ...prev,
    turns: [...prev.turns, mine, { id: `n${stamp}`, who: 'npc' as const, de: res.npc_reply_de, en: res.npc_subtitle_en }].slice(-120),
    feed: [...res.streamer_messages, ...prev.feed].slice(0, FEED_SIZE),
    progress: { ...prev.progress, goals_met: res.goals_met, trust: res.trust_score, ready: res.mission_ready_for_seal },
    hint: res.still_missing_en,
    mood: res.emotional_expression ?? prev.mood,
    branch: res.branch_triggered ?? (res.status === 'green' ? '' : prev.branch),
    offline: res.provider_tier === 'deterministic_gate' ? prev.offline : isScripted(res),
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
  const voice = voiceOf(mission);
  const place = placeOf(mission);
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
  const [burst, setBurst] = useState<{ kind: Burst; id: number } | null>(null);
  const [won, setWon] = useState<string | null>(null);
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

  const { mission_id: missionId } = mission;
  /** The server keeps the score, so what was saved on this device is only a starting point. */
  useEffect(() => {
    let on = true;
    api.openMission(missionId)
      .then((m) => { if (on) setLive((p) => ({ ...p, progress: m.live_progress })); })
      .catch(() => { /* The next message brings the score along. */ });
    return () => { on = false; };
  }, [missionId, setLive]);

  useEffect(() => {
    if (!won) return;
    const t = window.setTimeout(() => setWon(null), 4200);
    return () => window.clearTimeout(t);
  }, [won]);

  const cheer = (kind: Burst) => setBurst({ kind, id: Date.now() });
  const hear = (line: StreamerMessage) => setLive((p) => ({ ...p, feed: [line, ...p.feed].slice(0, FEED_SIZE) }));
  const chatter = useRef(Math.floor(Math.random() * 14));
  useIdleChatter(!sending && !ideasOpen, () => { chatter.current += 1; hear(idleLine(chatter.current)); });

  function wave() {
    playSfx('pop');
    cheer('hello');
    chatter.current += 1;
    hear(helloLine(chatter.current));
  }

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
      const wasReady = live.progress.ready;
      const goal = mission.objectives_en[res.new_goals[0] ?? -1];
      setLive((prev) => applyTurn(prev, said, res));
      if (res.status !== 'rose') markActive();
      cheer(goal ? 'goal' : res.status === 'green' && res.tone_ok ? 'good' : res.status === 'rose' || !res.tone_ok ? 'bad' : 'okay');
      if (goal) setWon(goal);
      playSfx(goal ? 'win' : res.status === 'green' ? 'correct' : res.status === 'rose' ? 'wrong' : 'pop');
      if (!isMuted()) speak(res.npc_reply_de, voice);
      if (res.tone_matched_popup && !readStored('bonus-seen', false)) {
        writeStored('bonus-seen', true);
        setBonus(res.tips_delta);
      } else if (res.tone_matched_popup) toast(`You matched their tone! +${res.tips_delta} tips`);
      else if (!wasReady && res.mission_ready_for_seal) toast(`${mission.npc_name} trusts you. You can finish the mission now!`);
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
    setLive({ ...openingState(mission), progress: live.progress, offline: live.offline });
    setError(null);
  }

  const lastNpc = [...live.turns].reverse().find((t) => t.who === 'npc');
  const talking = speaking !== null && speaking === lastNpc?.de.trim();
  const { trust, ready, goals_met: met } = live.progress;
  const goalsDone = met.filter(Boolean).length;

  const tabButton = (key: 'goals' | 'viewers' | 'help', icon: IconName, label: string) => (
    <button type="button" className={panel === key ? 'is-on' : ''} aria-expanded={panel === key} onClick={() => setPanel(panel === key ? null : key)}><Icon name={icon} size={18} /> {label}</button>
  );

  return (
    <div className="live">
      <div className="live-main">
        <section className={`live-scene mood-${live.mood}`} aria-label={`${mission.npc_name}, ${live.mood}`}>
          <SceneArt scene={place.scene} city={place.city} />
          <Character name={mission.npc_name} gender={mission.npc_gender} mood={moodFrom(live.mood)} talking={talking} className="live-npc" />
          {live.offline && <p className="live-offline"><Icon name="gear" size={16} /> Scripted replies, no grammar check</p>}
          {!won && <ScenePop line={live.feed[0]} />}
          {burst && <FloatingBits key={burst.id} kind={burst.kind} id={burst.id} />}
          {won && <GoalBanner goal={won} />}
          <div className="live-name"><b>{mission.npc_name}</b></div>
          <div className="live-trust">
            <span><Icon name="star" size={16} /> Trust {trust}</span>
            <Progress value={trust} label={`Trust from ${mission.npc_name}`} tone={ready ? 'leaf' : 'sun'} />
          </div>
        </section>

        <div className="live-tabs" role="group" aria-label="More">
          {tabButton('goals', 'target', `Goals ${goalsDone}/${met.length}`)}
          {tabButton('viewers', 'eye', 'Viewers')}
          {tabButton('help', 'bulb', 'Help')}
        </div>

        <div className="chat" ref={chat} role="log" aria-label="Conversation" tabIndex={0}>
          {live.turns.map((t) => (
            <div key={t.id} className={`turn turn-${t.who}`}>
              {t.who === 'npc' && <Character name={mission.npc_name} gender={mission.npc_gender} disc className="turn-face" />}
              <div className="turn-col">
                <div className={`msg msg-${t.who}`}>
                  <German text={t.de} />
                  {t.en && showEnglish && <small>{t.en}</small>}
                  <Speak text={t.de} voice={t.who === 'npc' ? voice : 'learner_de'} />
                </div>
                {t.status && <span className={`turn-status status-${t.status}`}><Icon name={t.status === 'green' ? 'check' : t.status === 'amber' ? 'pencil' : 'x'} size={14} /> {t.wrongTone && t.status !== 'rose' ? 'Right language, wrong tone' : t.status === 'green' && t.checked === false ? 'Sent in German' : STATUS_TEXT[t.status]}</span>}
                {t.fix && (
                  <div className="fix">
                    {t.fix.span && <p className="fix-old" lang="de">{t.fix.span}</p>}
                    {t.fix.de && <p className="fix-new"><Icon name="check" size={16} /> <span><German text={t.fix.de} />{t.fix.en && <small>{t.fix.en}</small>}</span> <Speak text={t.fix.de} voice="learner_de" /></p>}
                    {t.fix.why && <p>{t.fix.why}</p>}
                  </div>
                )}
              </div>
            </div>
          ))}
          {sending && <div className="turn turn-npc"><Character name={mission.npc_name} gender={mission.npc_gender} disc className="turn-face" /><div className="msg msg-npc typing" aria-label={`${mission.npc_name} is thinking`}><i /><i /><i /></div></div>}
        </div>

        {live.branch && <Notice icon="mask" tone="coral"><p><b>The mood changed.</b> {live.branch}</p></Notice>}
        {live.hint && !ready && <Notice icon="target" tone="sky"><p><b>Not quite yet.</b> {live.hint}</p></Notice>}
        {ready && (
          <button type="button" className="ready-bar" onClick={() => onGo('seal')}><Icon name="star" /> <span>All goals done. Finish the mission!</span> <Icon name="arrow" /></button>
        )}
        {error && <Notice icon="x" tone="coral"><p role="alert"><b>That didn’t send.</b> {error} Your message is still in the box.</p></Notice>}

        <form className="composer" onSubmit={(e) => { e.preventDefault(); void send(draft); }}>
          <div className="composer-tools">
            <button type="button" className="chip" onClick={() => setIdeasOpen(true)}><Icon name="wand" size={17} /> Ideas</button>
            <UmlautKeys onKey={(k) => { setDraft((d) => d + k); input.current?.focus(); }} />
            <button type="button" className="chip" aria-pressed={showEnglish} onClick={() => setShowEnglish((v) => !v)}>{showEnglish ? 'Hide English' : 'Show English'}</button>
            {pocket.map((note) => <button key={note} type="button" className="chip chip-note" onClick={() => addToDraft(note)}><Icon name="pin" size={15} /> <span><span lang="de">{note}</span><small>{translationFor(mission, note)}</small></span></button>)}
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
            {mission.objectives_en.map((o, i) => <li key={o} className={met[i] ? 'is-done' : ''}><i>{met[i] && <Icon name="check" size={15} />}</i>{o}</li>)}
          </ul>
          <p className="muted">{ready ? 'You did it all. Time for the finish.' : 'Say each one in your own German, in the right tone, and it ticks off.'}</p>
          <div className="row">
            <button type="button" className="btn btn-quiet" onClick={restart}><Icon name="redo" /> Clear chat</button>
          </div>
        </Panel>
        <Panel show={panel === 'viewers'} onClose={() => setPanel(null)} title="Live viewers" icon="eye">
          <ViewerFeed feed={live.feed} watching={audienceFor(mission, trust) + ((live.feed.length * 7 + live.turns.length * 13) % 40)} onWave={wave} />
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
        <section className="panel panel-reads" aria-label="Good to know">
          <h2><Icon name="star" /> Good to know</h2>
          {[psychologyOf(mission)[live.turns.length % psychologyOf(mission).length], cultureOf(mission)[live.turns.length % Math.max(1, cultureOf(mission).length)]].map((c) => c && <Insight key={c.title} card={c} missionId={mission.mission_id} />)}
        </section>
      </aside>

      {ideasOpen && lastNpc && (
        <IdeasModal
          ideas={ideasFor(mission, live.tone)} mission={mission} voice={voice} last={lastNpc} busy={sending}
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
  mission: MissionPublic;
  voice: VoiceProfile;
  last: ChatTurn;
  busy: boolean;
  onClose: () => void;
  onMood: () => void;
  onUse: (line: string) => void;
  onSend: (line: string) => void;
}

function IdeasModal({ ideas, mission, voice, last, busy, onClose, onMood, onUse, onSend }: IdeasModalProps) {
  const [at, setAt] = useState(0);
  const idea = ideas[at];
  if (!idea) return null;
  return (
    <Modal title="What happens if I say…" onClose={onClose} wide>
      <div className="segmented segmented-wrap" role="group" aria-label="Examples">
        {ideas.map((x, i) => <button key={x.key} type="button" aria-pressed={i === at} onClick={() => setAt(i)}>{x.tab}</button>)}
      </div>
      <div className="preview">
        <div className="turn turn-npc"><Character name={mission.npc_name} gender={mission.npc_gender} disc className="turn-face" /><div className="msg msg-npc"><German text={last.de} />{last.en && <small>{last.en}</small>}<Speak text={last.de} voice={voice} /></div></div>
        <div className="turn turn-me"><div className="msg msg-me"><German text={idea.line} /><small>{idea.lineEn}</small><Speak text={idea.line} voice="learner_de" /></div></div>
        <div className="turn turn-npc"><Character name={mission.npc_name} gender={mission.npc_gender} mood={idea.replyMood} disc className="turn-face" /><div className="msg msg-npc"><German text={idea.replyDe} /><small>{idea.replyEn}</small><Speak text={idea.replyDe} voice={voice} /></div></div>
      </div>
      <Notice icon="bulb" tone="sun"><p>{idea.tip}</p>{idea.betterDe && <p><b>Better:</b> <German text={idea.betterDe} /> <Speak text={idea.betterDe} voice="learner_de" /><small className="under">{idea.betterEn}</small></p>}</Notice>
      <p className="muted">This is only a preview. In the real chat they may answer differently.</p>
      <div className="row">
        <button type="button" className="btn btn-sun" onClick={() => onUse(idea.betterDe ?? idea.line)}>Put the good version in my message</button>
        <button type="button" className="btn btn-white" disabled={busy} onClick={() => onSend(idea.line)}>Say this one for real</button>
        <button type="button" className="btn btn-quiet" onClick={onMood}><Icon name="mask" /> Practise a mood change</button>
      </div>
    </Modal>
  );
}
