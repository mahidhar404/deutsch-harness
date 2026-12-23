/** The finish: listen, read, write. Every fifth mission this is a boss exam. */

import { useEffect, useState } from 'react';
import { api, type LiveProgress, type MissionPublic, type SealTheDealPublic } from '../lib/api';
import { missionKey, useApp, type Stage } from '../lib/app';
import { pictureFor, placeOf, voiceOf, wordsOf } from '../lib/content';
import { playSfx } from '../lib/sound';
import { clearStored, readStored, usePersisted } from '../lib/storage';
import { Bruno } from '../art/Bruno';
import { Character } from '../art/Characters';
import { Picture } from '../art/Objects';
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
  text: string;
  textEn: string;
  betterDe: string;
  betterEn: string;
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
  const voice = voiceOf(mission);
  const place = placeOf(mission);
  const [progress, setProgress] = useState<LiveProgress | null>(null);
  const [answers, setAnswers] = usePersisted<Answers>(missionKey(mission, 'seal'), EMPTY);
  const [exam, setExam] = useState<SealTheDealPublic | null>(mission.is_boss_exam ? null : mission.seal_the_deal_public);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [peek, setPeek] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  useEffect(() => {
    let live = true;
    api
      .openMission(mission.mission_id)
      .then((m) => { if (live) setProgress(m.live_progress); })
      .catch((err: unknown) => { if (live) setLoadError(err instanceof Error ? err.message : 'No connection.'); });
    return () => { live = false; };
  }, [mission.mission_id, retry]);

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
    return <div className="seal"><Notice icon="x" tone="coral"><p>The finish did not load. {loadError}</p><button type="button" className="btn btn-white" onClick={() => { setLoadError(null); setRetry((n) => n + 1); }}>Try again</button></Notice></div>;
  }
  if (!exam || !progress) return <div className="loading"><Bruno mood="think" /><p>Setting up the finish…</p></div>;

  if (!progress.ready && !outcome?.passed) {
    return (
      <div className="seal seal-locked">
        <Character name={mission.npc_name} gender={mission.npc_gender} mood="skeptical" disc className="step-avatar" />
        <h1>{mission.npc_name} isn’t convinced yet</h1>
        <p className="lead">The finish opens when every goal is done in the conversation, in the right tone.</p>
        <ul className="checklist card">
          {mission.objectives_en.map((o, i) => <li key={o} className={progress.goals_met[i] ? 'is-done' : ''}><i>{progress.goals_met[i] && <Icon name="check" size={15} />}</i>{o}</li>)}
        </ul>
        <button type="button" className="btn btn-sun btn-big" onClick={() => onGo('live')}><Icon name="chat" /> Back to the conversation</button>
      </div>
    );
  }

  const words = wordsOf(answers.text);
  const targets = exam.required_target_words.map((w) => ({ word: w, hit: wordsOf(w).every((part) => words.includes(part)) }));
  const answered = [answers.listen >= 0, answers.read >= 0, words.length >= MIN_WORDS && targets.every((t) => t.hit)];
  const step = Math.min(2, Math.max(0, answers.step));
  const goTo = (n: number) => setAnswers((a) => ({ ...a, step: n }));

  const cardOf = (word: string) => mission.playground.word_cards.find((w) => wordsOf(w.german_word).includes(word.toLowerCase()));
  const english = (word: string) => cardOf(word)?.english_meaning ?? '';
  const lastLine = readStored<{ turns: { who: string; de: string; en?: string }[] }>(missionKey(mission, 'live'), { turns: [] }).turns.filter((t) => t.who === 'npc').at(-1);
  // A boss exam is a test, so it names the words but gives no example.
  const clues = mission.is_boss_exam ? [] : targets.filter((t) => !t.hit).flatMap((t) => cardOf(t.word) ?? []);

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
        result = { passed: res.passed, parts: null, score: res.score, notes: res.feedback, next: res.next_recommended_mission, text: answers.text.trim(), textEn: '', betterDe: res.corrected_de, betterEn: res.corrected_en };
      } else {
        const res = await api.submitSeal(mission.mission_id, {
          listening_choice_index: answers.listen, reading_trap_clause_index: answers.read, paragraph_de: answers.text.trim(),
        });
        result = {
          passed: res.mission_passed, parts: [res.horen_passed, res.lesen_passed, res.schreiben_passed], score: null,
          notes: res.feedback_en ? [res.feedback_en] : [], next: res.unlocked_next_missions[0] ?? null,
          text: answers.text.trim(), textEn: res.paragraph_en, betterDe: res.corrected_de, betterEn: res.corrected_en,
        };
      }
      setOutcome(result);
      markActive();
      playSfx(result.passed ? 'win' : 'wrong');
      if (result.passed) {
        setAnswers(EMPTY);
        // The next play-through starts a fresh conversation, as it does on the server.
        clearStored(missionKey(mission, 'live'));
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
          <SceneArt scene={place.scene} city={place.city} />
          <Character name={mission.npc_name} gender={mission.npc_gender} mood="convinced" className="victory-npc" />
          <Bruno mood="cheer" className="hop" />
        </div>
        <h1>{mission.is_boss_exam ? 'Boss exam passed!' : 'Mission complete!'}</h1>
        {outcome.score !== null && <p className="bonus-num">{Math.round(outcome.score * 100)}%</p>}
        <p className="lead">{mission.npc_name} is convinced. All of this is now in your review:</p>
        <Saved mission={mission} exam={exam} outcome={outcome} />
        {mission.is_boss_exam && <ul className="plain">{outcome.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
        <div className="row center">
          {outcome.next && <button type="button" className="btn btn-sun btn-big" onClick={() => onOpen(outcome.next as string)}>Next mission <Icon name="arrow" /></button>}
          <button type="button" className="btn btn-white" onClick={onReview}><Icon name="cards" /> See it in Review</button>
        </div>
      </div>
    );
  }

  return (
    <div className="seal">
      <header className="seal-head">
        <Character name={mission.npc_name} gender={mission.npc_gender} mood={outcome ? 'skeptical' : 'warming'} talking={speaking === exam.listening_voice_note_de.trim()} disc />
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
          {outcome.betterDe && <p><b>Your text, corrected:</b> <German text={outcome.betterDe} /><small className="under">{outcome.betterEn}</small></p>}
        </Notice>
      )}

      {step === 0 && (
        <section className="card seal-card">
          <h2>{mission.npc_name} left you a voice note</h2>
          <div className="row center"><Speak text={exam.listening_voice_note_de} voice={voice} big label="Play" /><Speak text={exam.listening_voice_note_de} voice={voice} slow label="Slowly" /></div>
          <p className="lead">{exam.listening_question_en}</p>
          <div className="choices">{exam.listening_options.map((o, i) => <button key={o} type="button" className={`choice ${answers.listen === i ? 'is-picked' : ''}`} aria-pressed={answers.listen === i} onClick={() => { playSfx('tap'); setAnswers((a) => ({ ...a, listen: i })); }}>{o}</button>)}</div>
          <button type="button" className="btn btn-quiet" aria-expanded={peek} onClick={() => setPeek((v) => !v)}><Icon name="eye" /> {peek ? 'Hide the text' : 'Peek at the text'}</button>
          {peek && <div className="example"><div><German text={exam.listening_voice_note_de} /><small>{exam.listening_voice_note_en}</small></div></div>}
          <button type="button" className="btn btn-sun btn-big" disabled={answers.listen < 0} onClick={() => goTo(1)}>Next</button>
        </section>
      )}

      {step === 1 && (
        <section className="card seal-card">
          <h2>One line in this letter is a trap</h2>
          <p className="lead">Tap the line that looks wrong or unfair.</p>
          <div className="letter">
            <h3><span lang="de">{exam.reading_doc_title}</span><small>{exam.reading_doc_title_en}</small></h3>
            {exam.reading_clauses_de.map((c, i) => <button key={c} type="button" className={`clause ${answers.read === i ? 'is-picked' : ''}`} aria-pressed={answers.read === i} onClick={() => { playSfx('tap'); setAnswers((a) => ({ ...a, read: i })); }}><span lang="de">{c}</span><small>{exam.reading_clauses_en[i]}</small></button>)}
          </div>
          <div className="row"><button type="button" className="btn btn-white" onClick={() => goTo(0)}>Back</button><button type="button" className="btn btn-sun btn-big" disabled={answers.read < 0} onClick={() => goTo(2)}>Next</button></div>
        </section>
      )}

      {step === 2 && (
        <section className="card seal-card">
          <h2>Write to {mission.npc_name}</h2>
          <p className="lead">{exam.writing_prompt_en}</p>
          {lastLine && (
            <div className="last-line">
              <Character name={mission.npc_name} gender={mission.npc_gender} disc className="turn-face" />
              <div className="msg msg-npc"><b>{mission.npc_name} said last</b><p><German text={lastLine.de} />{lastLine.en && <small className="under">{lastLine.en}</small>}</p></div>
              <Speak text={lastLine.de} voice={voice} />
            </div>
          )}
          <textarea lang="de" rows={5} value={answers.text} aria-label="Your German text" placeholder="Schreib auf Deutsch…" autoCorrect="off" spellCheck={false} onChange={(e) => setAnswers((a) => ({ ...a, text: e.target.value }))} />
          <UmlautKeys onKey={(k) => setAnswers((a) => ({ ...a, text: a.text + k }))} />
          <ul className="must" aria-label="What your text needs">
            <li className={words.length >= MIN_WORDS ? 'is-done' : ''}><Icon name={words.length >= MIN_WORDS ? 'check' : 'pencil'} size={16} /> {words.length} {words.length === 1 ? 'word' : 'words'}, at least {MIN_WORDS}</li>
            {targets.map((t) => <li key={t.word} className={t.hit ? 'is-done' : ''}><Icon name={t.hit ? 'check' : 'pencil'} size={16} /> <span>uses “<span lang="de">{t.word}</span>”{english(t.word) && ` (${english(t.word)})`}</span></li>)}
          </ul>
          {clues.length > 0 && (
            <div className="clues">
              <b>{clues.length === 1 ? 'Clue for the word you still need' : 'Clues for the words you still need'}</b>
              {clues.map((w) => <p key={w.word_id}><Picture emoji={w.emoji} name={pictureFor(w.german_word, w.english_meaning)} /><span><German text={w.context_sentence_de} /><small className="under">{w.context_sentence_en}</small></span></p>)}
            </div>
          )}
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

/** Exactly what a finished mission adds to the review. */
function Saved({ mission, exam, outcome }: { mission: MissionPublic; exam: SealTheDealPublic; outcome: Outcome }) {
  const pg = mission.playground;
  return (
    <div className="saved">
      <section className="card">
        <h2><Icon name="cards" /> {pg.word_cards.length} words</h2>
        <ul className="saved-words">
          {pg.word_cards.map((w) => <li key={w.word_id}><Picture emoji={w.emoji} name={pictureFor(w.german_word, w.english_meaning)} /><div><German text={w.german_word} /><small>{w.english_meaning}</small></div></li>)}
        </ul>
      </section>
      <section className="card">
        <h2><Icon name="puzzle" /> {pg.puzzle_tricks.length} tricks</h2>
        {pg.puzzle_tricks.map((t) => <p key={t.trick_id}><German text={t.snapped_phrase} /><small className="under">{t.snapped_phrase_en}</small></p>)}
        <h2><Icon name="ear" /> Listening and <Icon name="book" /> reading</h2>
        <p><German text={exam.reading_doc_title} /><small className="under">{exam.reading_doc_title_en}</small></p>
      </section>
      <section className="card saved-text">
        <h2><Icon name="pencil" /> Your text and your messages</h2>
        <p><German text={outcome.text} />{outcome.textEn && <small className="under">{outcome.textEn}</small>}</p>
        {outcome.betterDe && <p className="good-line"><b>Even better:</b> <German text={outcome.betterDe} /><small className="under">{outcome.betterEn}</small></p>}
      </section>
    </div>
  );
}
