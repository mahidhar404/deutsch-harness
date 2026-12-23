/** The finish: listen, read, write. Every fifth mission this is a boss exam. */

import { useEffect, useState } from 'react';
import { api, type MissionPublic, type SealTheDealPublic } from '../lib/api';
import { missionKey, useApp, type Stage } from '../lib/app';
import { cityFor, sceneFor, voiceFor, wordsOf } from '../lib/content';
import { playSfx } from '../lib/sound';
import { usePersisted } from '../lib/storage';
import { Bruno } from '../art/Bruno';
import { Character } from '../art/Characters';
import { SceneArt } from '../art/Scenes';
import { Icon, type IconName } from '../ui/Icon';
import { Confetti, German, Notice, Speak } from '../ui/kit';
import { UmlautKeys } from './lesson/SentenceSteps';

const MIN_WORDS = 8;

interface Answers {
  step: number;
  listen: number;
  read: number;
  text: string;
}
const EMPTY: Answers = { step: 0, listen: -1, read: -1, text: '' };

interface Outcome {
  passed: boolean;
  /** One entry per part, or null when the server only gives a total. */
  parts: [boolean, boolean, boolean] | null;
  score: number | null;
  notes: string[];
  next: string | null;
}

const PARTS: readonly { label: string; icon: IconName }[] = [
  { label: 'Listen', icon: 'ear' }, { label: 'Read', icon: 'book' }, { label: 'Write', icon: 'pencil' },
];

interface SealScreenProps {
  mission: MissionPublic;
  onPassed: () => void;
  onGo: (stage: Stage) => void;
  onOpen: (missionId: string) => void;
  onReview: () => void;
}

export function SealScreen({ mission, onPassed, onGo, onOpen, onReview }: SealScreenProps) {
  const { speaking, markActive } = useApp();
  const voice = voiceFor(mission.npc_name);
  const [answers, setAnswers] = usePersisted<Answers>(missionKey(mission, 'seal'), EMPTY);
  const [exam, setExam] = useState<SealTheDealPublic | null>(mission.is_boss_exam ? null : mission.seal_the_deal_public);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [peek, setPeek] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  useEffect(() => {
    if (!mission.is_boss_exam) return;
    let live = true;
    setLoadError(null);
    api
      .getBossExam(mission.mission_id)
      .then((ex) => { if (live) setExam(ex); })
      .catch((err: unknown) => { if (live) setLoadError(err instanceof Error ? err.message : 'No connection.'); });
    return () => { live = false; };
  }, [mission.mission_id, mission.is_boss_exam, retry]);

  useEffect(() => { window.scrollTo({ top: 0 }); }, [answers.step, outcome]);

  if (loadError) {
    return <div className="seal"><Notice icon="x" tone="coral"><p>The boss exam did not load. {loadError}</p><button type="button" className="btn btn-white" onClick={() => setRetry((n) => n + 1)}>Try again</button></Notice></div>;
  }
  if (!exam) return <div className="loading"><Bruno mood="think" /><p>Setting up your exam…</p></div>;

  const words = wordsOf(answers.text);
  const targets = exam.required_target_words.map((w) => ({ word: w, hit: wordsOf(w).every((part) => words.includes(part)) }));
  const answered = [answers.listen >= 0, answers.read >= 0, words.length >= MIN_WORDS && targets.every((t) => t.hit)];
  const step = Math.min(2, Math.max(0, answers.step));
  const goTo = (n: number) => setAnswers((a) => ({ ...a, step: n }));

  async function submit() {
    if (busy) return;
    if (answers.listen < 0 || answers.read < 0) {
      setError('Answer the listening and reading parts first.');
      goTo(answers.listen < 0 ? 0 : 1);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      let result: Outcome;
      if (mission.is_boss_exam) {
        const res = await api.gradeBossExam(mission.mission_id, {
          listening_choice_index: answers.listen, reading_trap_index: answers.read, writing_paragraph_de: answers.text.trim(),
        });
        result = { passed: res.passed, parts: null, score: res.score, notes: res.feedback, next: res.next_recommended_mission };
      } else {
        const res = await api.submitSeal(mission.mission_id, {
          listening_choice_index: answers.listen, reading_trap_clause_index: answers.read, paragraph_de: answers.text.trim(),
        });
        result = {
          passed: res.mission_passed, parts: [res.horen_passed, res.lesen_passed, res.schreiben_passed], score: null,
          notes: [res.feedback_en], next: res.unlocked_next_missions[0] ?? null,
        };
      }
      setOutcome(result);
      markActive();
      playSfx(result.passed ? 'win' : 'wrong');
      if (result.passed) {
        setAnswers(EMPTY);
        onPassed();
      }
    } catch (err: unknown) {
      setError(`${err instanceof Error ? err.message : 'No connection.'} Your answers are saved, so you can try again.`);
    } finally {
      setBusy(false);
    }
  }

  if (outcome?.passed) {
    return (
      <div className="victory">
        <Confetti />
        <div className="victory-scene">
          <SceneArt scene={sceneFor(mission.title).scene} city={cityFor(mission.title)?.key ?? null} />
          <Character name={mission.npc_name} mood="convinced" className="victory-npc" />
          <Bruno mood="cheer" className="hop" />
        </div>
        <h1>{mission.is_boss_exam ? 'Boss exam passed!' : 'Mission complete!'}</h1>
        {outcome.score !== null && <p className="bonus-num">{Math.round(outcome.score * 100)}%</p>}
        <p className="lead">{mission.npc_name} is convinced. Everything you used is saved in your review.</p>
        {mission.is_boss_exam && <ul className="plain">{outcome.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
        <div className="row center">
          {outcome.next && <button type="button" className="btn btn-sun btn-big" onClick={() => onOpen(outcome.next as string)}>Next mission <Icon name="arrow" /></button>}
          <button type="button" className="btn btn-white" onClick={onReview}><Icon name="cards" /> Review my words</button>
        </div>
      </div>
    );
  }

  return (
    <div className="seal">
      <header className="seal-head">
        <Character name={mission.npc_name} mood={outcome ? 'skeptical' : 'warming'} talking={speaking === exam.listening_voice_note_de.trim()} disc />
        <div>
          <h1>{mission.is_boss_exam ? 'Boss exam' : 'Finish the mission'}</h1>
          <p>{mission.is_boss_exam ? 'Listening, reading and writing, like the real Goethe test.' : 'Three short tasks and it’s yours.'}</p>
        </div>
      </header>

      <div className="stepper" role="group" aria-label="Parts">
        {PARTS.map((p, i) => {
          const failed = outcome?.parts?.[i] === false;
          return (
            <button key={p.label} type="button" className={`${step === i ? 'is-on' : ''} ${failed ? 'is-wrong' : answered[i] ? 'is-done' : ''}`} aria-current={step === i ? 'step' : undefined} onClick={() => goTo(i)}>
              <Icon name={failed ? 'x' : answered[i] ? 'check' : p.icon} /> {p.label}
            </button>
          );
        })}
      </div>

      {outcome && (
        <Notice icon="redo" tone="sun">
          <p><b>Nearly there{outcome.score !== null ? `: ${Math.round(outcome.score * 100)}%` : ''}.</b> Change your answers and send them again.</p>
          <ul className="plain">{outcome.notes.map((n) => <li key={n}>{n}</li>)}</ul>
        </Notice>
      )}

      {step === 0 && (
        <section className="card seal-card">
          <h2>{mission.npc_name} left you a voice note</h2>
          <div className="row center"><Speak text={exam.listening_voice_note_de} voice={voice} big label="Play" /><Speak text={exam.listening_voice_note_de} voice={voice} slow label="Slowly" /></div>
          <p className="lead">{exam.listening_question_en}</p>
          <div className="choices">{exam.listening_options.map((o, i) => <button key={o} type="button" className={`choice ${answers.listen === i ? 'is-picked' : ''}`} aria-pressed={answers.listen === i} onClick={() => { playSfx('tap'); setAnswers((a) => ({ ...a, listen: i })); }}>{o}</button>)}</div>
          <button type="button" className="btn btn-quiet" aria-expanded={peek} onClick={() => setPeek((v) => !v)}><Icon name="eye" /> {peek ? 'Hide the text' : 'Peek at the text'}</button>
          {peek && <div className="example"><German text={exam.listening_voice_note_de} /></div>}
          <button type="button" className="btn btn-sun btn-big" disabled={answers.listen < 0} onClick={() => goTo(1)}>Next</button>
        </section>
      )}

      {step === 1 && (
        <section className="card seal-card">
          <h2>One line in this letter is a trap</h2>
          <p className="lead">Tap the line that looks wrong or unfair.</p>
          <div className="letter">
            <h3 lang="de">{exam.reading_doc_title}</h3>
            {exam.reading_clauses_de.map((c, i) => <button key={c} type="button" lang="de" className={`clause ${answers.read === i ? 'is-picked' : ''}`} aria-pressed={answers.read === i} onClick={() => { playSfx('tap'); setAnswers((a) => ({ ...a, read: i })); }}>{c}</button>)}
          </div>
          <div className="row"><button type="button" className="btn btn-white" onClick={() => goTo(0)}>Back</button><button type="button" className="btn btn-sun btn-big" disabled={answers.read < 0} onClick={() => goTo(2)}>Next</button></div>
        </section>
      )}

      {step === 2 && (
        <section className="card seal-card">
          <h2>Write to {mission.npc_name}</h2>
          <p className="lead">{exam.writing_prompt_en}</p>
          <textarea lang="de" rows={5} value={answers.text} aria-label="Your German text" placeholder="Schreib auf Deutsch…" autoCorrect="off" spellCheck={false} onChange={(e) => setAnswers((a) => ({ ...a, text: e.target.value }))} />
          <UmlautKeys onKey={(k) => setAnswers((a) => ({ ...a, text: a.text + k }))} />
          <ul className="must" aria-label="What your text needs">
            <li className={words.length >= MIN_WORDS ? 'is-done' : ''}><Icon name={words.length >= MIN_WORDS ? 'check' : 'pencil'} size={16} /> {words.length} {words.length === 1 ? 'word' : 'words'}, at least {MIN_WORDS}</li>
            {targets.map((t) => <li key={t.word} className={t.hit ? 'is-done' : ''}><Icon name={t.hit ? 'check' : 'pencil'} size={16} /> <span>uses “<span lang="de">{t.word}</span>”</span></li>)}
          </ul>
          {error && <Notice icon="x" tone="coral"><p role="alert">{error}</p></Notice>}
          <div className="row">
            <button type="button" className="btn btn-white" onClick={() => goTo(1)}>Back</button>
            {answers.text.trim() && <Speak text={answers.text} voice="learner_de" label="Hear my text" />}
            <button type="button" className="btn btn-sun btn-big" disabled={busy || !answers.text.trim()} onClick={() => void submit()}>{busy ? 'Checking…' : mission.is_boss_exam ? 'Hand in the exam' : 'Finish the mission'}</button>
          </div>
        </section>
      )}
      <button type="button" className="btn btn-quiet" onClick={() => onGo('live')}><Icon name="back" /> Back to the conversation</button>
    </div>
  );
}
