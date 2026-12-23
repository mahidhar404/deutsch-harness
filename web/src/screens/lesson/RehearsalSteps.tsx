import { useEffect, useMemo, useRef, useState } from 'react';
import type { MissionPublic } from '../../lib/api';
import { useApp } from '../../lib/app';
import { seededShuffle, translationFor, voiceOf, withoutMark } from '../../lib/content';
import { playSfx } from '../../lib/sound';
import { Character, type Mood } from '../../art/Characters';
import { Icon } from '../../ui/Icon';
import { German, Notice, Speak } from '../../ui/kit';
import { Choices, type Line, type StepProps } from './shared';

interface Round {
  mood: Mood;
  de: string;
  en: string;
  answer: 'Sie' | 'du';
  why: string;
}

const REPLY_EN = 'Do you have a moment?';
const REPLIES: Record<'Sie' | 'du', string> = { Sie: 'Haben Sie kurz Zeit?', du: 'Hast du kurz Zeit?' };

/** Read the face and the words, then answer with the matching "you". */
export function RehearsalStep({ mission, report, ready }: StepProps) {
  const { speak, speaking } = useApp();
  const rounds = useMemo<Round[]>(() => {
    const own = mission.playground.sparring_prompts_de[0];
    const list: Round[] = [
      { mood: 'strict', de: 'Guten Tag. Was möchten Sie?', en: 'Hello. What would you like?', answer: 'Sie', why: 'A stern face and “Sie” call for a polite “Sie” back.' },
      { mood: 'sweet', de: 'Wir können gern du sagen!', en: 'We can use “du” if you like!', answer: 'du', why: 'They smiled and offered “du”, so take it.' },
    ];
    if (own) {
      const casual = /\b(du|dich|dir|dein\w*|bist|hast)\b/i.test(own);
      list.push({
        mood: casual ? 'warming' : 'skeptical', de: own, en: translationFor(mission, own) ?? '',
        answer: casual ? 'du' : 'Sie', why: casual ? 'They said “du” to you, so you can say it back.' : 'They said “Sie” to you, so stay polite.',
      });
    }
    return list;
  }, [mission]);
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState<'Sie' | 'du' | null>(null);
  const round = rounds[at] as Round;
  const right = picked === round.answer;

  function answer(choice: 'Sie' | 'du') {
    setPicked(choice);
    const ok = choice === round.answer;
    playSfx(ok ? 'correct' : 'wrong');
    if (!ok) return;
    speak(REPLIES[choice], 'learner_de');
    if (at === rounds.length - 1) {
      ready();
      report({ ok: true, title: 'You can read a room!', note: 'Matching their tone in the real conversation earns 10 tips.' });
    }
  }

  return (
    <>
      <h1>Read their face. Sie or du?</h1>
      <div className="pips center" aria-label={`Round ${at + 1} of ${rounds.length}`}>{rounds.map((r, i) => <i key={r.de} className={i < at || (i === at && right) ? 'is-on' : ''} />)}</div>
      <div className="rehearse">
        <Character key={round.mood} name={mission.npc_name} gender={mission.npc_gender} mood={picked && !right ? 'offended' : right ? 'sweet' : round.mood} talking={speaking === round.de.trim()} disc />
        <div className="bubble bubble-left">
          <German text={round.de} className="de-big" /> <Speak text={round.de} voice={voiceOf(mission)} />
          <small>{round.en}</small>
        </div>
      </div>
      <div className="choices choices-2">
        {(['Sie', 'du'] as const).map((c) => (
          <button key={c} type="button" disabled={right} className={`choice ${picked === c ? (c === round.answer ? 'is-right' : 'is-wrong') : ''}`} onClick={() => answer(c)}><span lang="de">{REPLIES[c]}</span><small>{REPLY_EN}</small></button>
        ))}
      </div>
      <div aria-live="polite" className="center">
        {picked && <p className={right ? 'good' : 'bad'}>{right ? round.why : 'Look at the face and listen for “Sie” or “du”. Try the other one.'}</p>}
        {right && at < rounds.length - 1 && <button type="button" className="btn btn-sky" onClick={() => { setAt(at + 1); setPicked(null); }}>Next face <Icon name="arrow" /></button>}
      </div>
    </>
  );
}

interface Quick {
  ask: string;
  options: Line[];
  answer: string;
}

const ARTICLES = ['der', 'die', 'das'] as const;

function quickQuestions(mission: MissionPublic): Quick[] {
  const pg = mission.playground;
  const out: Quick[] = [];
  const seed = mission.mission_id;
  pg.puzzle_tricks.slice(0, 2).forEach((t, i) => {
    out.push({
      ask: 'Which one is right?', answer: t.good_example_de,
      options: seededShuffle([{ de: t.good_example_de, en: t.good_example_en }, { de: t.bad_example_de, en: withoutMark(t.bad_example_en) }], `${seed}q${i}`),
    });
  });
  out.splice(1, 0, {
    ask: 'Someone frowns at you. How do you ask for a moment?', answer: REPLIES.Sie,
    options: seededShuffle([{ de: REPLIES.Sie, en: REPLY_EN }, { de: REPLIES.du, en: REPLY_EN }], `${seed}polite`),
  });
  const nouns = pg.word_cards.filter((w) => /^(der|die|das)\s/.test(w.german_word));
  const word = seededShuffle(nouns, `${seed}noun`)[0];
  if (word) {
    const [article = '', ...rest] = word.german_word.split(' ');
    out.push({
      ask: 'der, die or das?', answer: word.german_word,
      options: ARTICLES.map((a) => ({ de: a === article ? word.german_word : `${a} ${rest.join(' ')}`, en: word.english_meaning })),
    });
  }
  return out;
}

/** Beat the clock, even when someone interrupts. */
export function RapidStep({ mission, report }: StepProps) {
  const { speak } = useApp();
  const pg = mission.playground;
  const total = Math.max(20, pg.rapid_fire_seconds);
  const questions = useMemo(() => quickQuestions(mission), [mission]);
  const [phase, setPhase] = useState<'idle' | 'running' | 'over' | 'won'>('idle');
  const [left, setLeft] = useState(total);
  const [at, setAt] = useState(0);
  const [slip, setSlip] = useState<string | null>(null);
  const [interrupted, setInterrupted] = useState(false);
  const best = useRef(false);

  useEffect(() => {
    if (phase !== 'running') return;
    const timer = window.setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    if (phase === 'running' && left === 0) {
      setPhase('over');
      playSfx('wrong');
    }
  }, [phase, left]);

  function start() {
    setPhase('running');
    setLeft(total);
    setAt(0);
    setSlip(null);
    setInterrupted(false);
    playSfx('pop');
  }

  function pick(opt: string) {
    const q = questions[at];
    if (!q || phase !== 'running') return;
    if (opt !== q.answer) {
      setSlip(opt);
      playSfx('wrong');
      return;
    }
    playSfx('correct');
    setSlip(null);
    if (at === questions.length - 1) {
      setPhase('won');
      if (!best.current) {
        best.current = true;
        report({ ok: true, title: `Done with ${left} seconds left!`, note: 'You’re ready for the real thing.' });
      }
      return;
    }
    setAt(at + 1);
    if (at === 0 && pg.doorstep_distraction) {
      setInterrupted(true);
      speak(pg.doorstep_distraction.interruption_de, 'npc_male_thorsten', 1);
    }
  }

  const q = questions[at];
  const d = pg.doorstep_distraction;
  return (
    <>
      <h1>{total}-second sprint</h1>
      {phase === 'idle' && (
        <div className="sprint-start">
          <p className="lead">{questions.length} quick questions. Someone may interrupt you, so stay calm!</p>
          <button type="button" className="btn btn-coral btn-big" onClick={start}><Icon name="bolt" /> Start the clock</button>
        </div>
      )}
      {phase === 'running' && q && (
        <>
          <div className={`clock ${left <= 3 ? 'is-low' : ''}`} role="timer" aria-label={`${left} seconds left`}><i style={{ width: `${(left / total) * 100}%` }} /><b>{left}</b></div>
          <p className="lead">{q.ask}</p>
          <Choices options={q.options} picked={slip} answer={q.answer} onPick={pick} />
          {interrupted && d && (
            <div className="interruption">
              <Icon name="phone" />
              <div><b>{d.trigger_label}</b><German text={d.interruption_de} /><small>{d.interruption_en}</small></div>
              <button type="button" className="icon-btn" aria-label="Dismiss the interruption" onClick={() => setInterrupted(false)}><Icon name="x" /></button>
            </div>
          )}
        </>
      )}
      {phase === 'over' && (
        <div className="sprint-start">
          <p className="lead">Time’s up! You got {at} of {questions.length}.</p>
          {d && <p className="muted">{d.composure_tip_en}</p>}
          <button type="button" className="btn btn-coral btn-big" onClick={start}><Icon name="redo" /> Go again</button>
        </div>
      )}
      {phase === 'won' && (
        <>
          <Character name={mission.npc_name} gender={mission.npc_gender} mood="sweet" disc className="step-avatar" />
          {d && <Notice icon="phone" tone="sky"><p><span lang="de">“{d.interruption_de}”</span> means “{d.interruption_en}” {d.composure_tip_en}</p></Notice>}
          <button type="button" className="btn btn-quiet" onClick={start}><Icon name="redo" /> Beat your time</button>
        </>
      )}
    </>
  );
}
