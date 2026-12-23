import { useMemo, useState } from 'react';
import type { WordTrainingCard } from '../../lib/api';
import { useApp } from '../../lib/app';
import { pictureFor, placeOf, seededShuffle, translationFor, voiceOf } from '../../lib/content';
import { playSfx } from '../../lib/sound';
import { Character } from '../../art/Characters';
import { Picture } from '../../art/Objects';
import { SceneArt } from '../../art/Scenes';
import { Icon } from '../../ui/Icon';
import { GenderTag, German, Speak } from '../../ui/kit';
import { WORDS_PER_ROUND } from './plan';
import type { StepProps } from './shared';

/** Ten places around the character: on the wall, at eye level, and on the floor. */
const SPOTS: readonly (readonly [number, number])[] = [
  [11, 17], [32, 15], [68, 15], [89, 17], [10, 49], [90, 49], [30, 51], [70, 51], [16, 82], [84, 82],
];

/** One picture that holds every word of the mission. Tap each thing to hear and see its name. */
export function SceneStep({ mission, ready }: StepProps) {
  const { speak } = useApp();
  const [open, setOpen] = useState<string | null>(null);
  const [seen, setSeen] = useState<string[]>([]);
  const words = mission.playground.word_cards.slice(0, SPOTS.length);
  const place = placeOf(mission);
  const shown = words.find((w) => w.word_id === open);

  function tap(word: WordTrainingCard) {
    const all = seen.includes(word.word_id) ? seen : [...seen, word.word_id];
    playSfx('pop');
    setOpen(word.word_id);
    setSeen(all);
    speak(word.german_word, 'npc_female_eva', 0.85);
    if (all.length === words.length) ready();
  }

  return (
    <>
      <h1>{seen.length === words.length ? 'Now close your eyes and picture it' : `All ${words.length} words are in this picture. Tap each one.`}</h1>
      <div className="stage-scene stage-words">
        <SceneArt scene={place.scene} city={place.city} />
        <Character name={mission.npc_name} gender={mission.npc_gender} mood="neutral" className="stage-npc" />
        {words.map((w, i) => {
          const [x, y] = SPOTS[i] as readonly [number, number];
          const known = seen.includes(w.word_id);
          return (
            <button key={w.word_id} type="button" className={`thing ${known ? 'is-seen' : ''} ${open === w.word_id ? 'is-on' : ''}`} style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${(i % 5) * 0.3}s` }} aria-label={`${w.german_word}, ${w.english_meaning}`} onClick={() => tap(w)}>
              <Picture emoji={w.emoji} name={pictureFor(w.german_word, w.english_meaning)} />
              {known && <span className="thing-name"><German text={w.german_word} /><small>{w.english_meaning}</small></span>}
            </button>
          );
        })}
      </div>
      <div className="scene-caption" aria-live="polite">
        {shown
          ? <><p><German text={shown.context_sentence_de} className="de-line" /> <Speak text={shown.context_sentence_de} voice="npc_female_eva" /></p><span>{shown.context_sentence_en}</span></>
          : <span>{mission.story_en || 'Each one says its name in German.'}</span>}
      </div>
      <p className="muted">{seen.length} of {words.length} found</p>
    </>
  );
}

export function WordStep({ mission, index }: StepProps) {
  const cards = mission.playground.word_cards;
  const card = cards[index];
  if (!card) return null;
  return (
    <>
      <h1>Word {index + 1} of {cards.length}</h1>
      <article className={`word-card tint-${card.gender_color}`}>
        <Picture emoji={card.emoji} name={pictureFor(card.german_word, card.english_meaning)} label={card.english_meaning} />
        <div>
          <German text={card.german_word} className="word-de" />
          <p className="word-en">{card.english_meaning}</p>
          <p className="phonetic">{card.phonetic_guide && <>say “{card.phonetic_guide}” </>}<GenderTag gender={card.gender_color} /></p>
          <div className="row">
            <Speak text={card.german_word} voice="npc_female_eva" label="Listen" />
            <Speak text={card.german_word} voice="npc_female_eva" slow label="Slowly" />
          </div>
        </div>
      </article>
      <div className="example">
        <Speak text={card.context_sentence_de} voice="npc_female_eva" />
        <div><German text={card.context_sentence_de} /><small>{card.context_sentence_en}</small></div>
      </div>
    </>
  );
}

export function PictureStep({ mission, index, report }: StepProps) {
  const cards = mission.playground.word_cards;
  const card = cards[index];
  const options = useMemo(() => {
    if (!card) return [];
    // Two words may share a picture, and then either would be right.
    const others = cards.filter((c, i) => c.emoji !== card.emoji && cards.findIndex((d) => d.emoji === c.emoji) === i);
    return seededShuffle([card, ...seededShuffle(others, `${mission.mission_id}${index}`).slice(0, 3)], `${mission.mission_id}pic${index}`);
  }, [card, cards, mission.mission_id, index]);
  const [picked, setPicked] = useState<string | null>(null);
  if (!card) return null;
  const solved = picked === card.word_id;
  return (
    <>
      <h1>Which picture is this?</h1>
      <div className="prompt-word"><Speak text={card.german_word} voice="npc_female_eva" big /><div><German text={card.german_word} className="de-big" /><small>{solved ? card.english_meaning : 'Pick a picture to see the English'}</small></div></div>
      <div className="picture-grid">
        {options.map((opt, i) => (
          <button key={opt.word_id} type="button" className={`picture ${picked === opt.word_id ? (solved ? 'is-right' : 'is-wrong') : ''}`} aria-label={`Picture ${i + 1}: ${opt.english_meaning}`}
            onClick={() => { setPicked(opt.word_id); report(opt === card ? { ok: true, title: 'That’s it!', note: `${card.german_word} means “${card.english_meaning}”.` } : { ok: false, title: 'Not that one', note: `That is “${opt.english_meaning}”. You’re looking for “${card.english_meaning}”.` }); }}>
            <Picture emoji={opt.emoji} name={pictureFor(opt.german_word, opt.english_meaning)} />
          </button>
        ))}
      </div>
    </>
  );
}

export function GenderStep({ mission, index, report }: StepProps) {
  const card = mission.playground.word_cards[index];
  const [picked, setPicked] = useState<string | null>(null);
  if (!card) return null;
  const [article = '', ...rest] = card.german_word.split(' ');
  const noun = rest.join(' ');
  return (
    <>
      <h1>Which little word goes in front?</h1>
      <div className="gender-quiz">
        <Picture emoji={card.emoji} name={pictureFor(card.german_word, card.english_meaning)} />
        <div><p lang="de" className="de-big"><span className="gap">{picked === article ? picked : '?'}</span> {noun}</p><small>{card.english_meaning}</small></div>
      </div>
      <div className="gender-row">
        {(['der', 'die', 'das'] as const).map((g) => (
          <button key={g} type="button" lang="de" className={`gender-btn gender-${g} ${picked === g ? (g === article ? 'is-right' : 'is-wrong') : ''}`}
            onClick={() => { setPicked(g); report(g === article ? { ok: true, title: 'Exactly!', note: `${card.german_word} means “${card.english_meaning}”. Learn the two together, like a first and last name.` } : { ok: false, title: 'Not quite', note: 'Say it out loud with each one, then try another.' }); }}>
            {g}
          </button>
        ))}
      </div>
      <p className="muted center">All three mean “the”. Blue is always der, pink is always die, green is always das.</p>
    </>
  );
}

/** Pair each German word with its meaning. */
export function MatchStep({ mission, index, report }: StepProps) {
  const { speak } = useApp();
  const words = useMemo(() => mission.playground.word_cards.slice(index, index + WORDS_PER_ROUND), [mission, index]);
  const left = useMemo(() => seededShuffle(words, `${mission.mission_id}l${index}`), [words, mission.mission_id, index]);
  const right = useMemo(() => seededShuffle(words, `${mission.mission_id}r${index}`), [words, mission.mission_id, index]);
  const [german, setGerman] = useState<string | null>(null);
  const [english, setEnglish] = useState<string | null>(null);
  const [paired, setPaired] = useState<string[]>([]);
  const [wrong, setWrong] = useState(false);

  function choose(de: string | null, en: string | null) {
    setWrong(false);
    setGerman(de);
    setEnglish(en);
    if (!de || !en) return;
    if (de !== en) {
      setWrong(true);
      setGerman(null);
      setEnglish(null);
      playSfx('wrong');
      return;
    }
    const all = [...paired, de];
    setPaired(all);
    setGerman(null);
    setEnglish(null);
    playSfx('snap');
    if (all.length === words.length) report({ ok: true, title: 'All matched!', note: 'These words are starting to stick.' });
  }

  return (
    <>
      <h1>Tap the pairs</h1>
      <div className={`match ${wrong ? 'shake' : ''}`}>
        <div role="group" aria-label="German">
          {left.map((w) => {
            const done = paired.includes(w.word_id);
            return (
              <button key={w.word_id} type="button" disabled={done} aria-pressed={german === w.word_id} className={`choice ${done ? 'is-right' : german === w.word_id ? 'is-picked' : ''}`} onClick={() => { speak(w.german_word, 'npc_female_eva', 0.9); choose(w.word_id, english); }}>
                <German text={w.german_word} />{done && <small>{w.english_meaning}</small>}
              </button>
            );
          })}
        </div>
        <div role="group" aria-label="English">
          {right.map((w) => {
            const done = paired.includes(w.word_id);
            return (
              <button key={w.word_id} type="button" disabled={done} aria-pressed={english === w.word_id} className={`choice ${done ? 'is-right' : english === w.word_id ? 'is-picked' : ''}`} onClick={() => choose(german, w.word_id)}>
                {w.english_meaning} <Picture emoji={w.emoji} name={pictureFor(w.german_word, w.english_meaning)} />
              </button>
            );
          })}
        </div>
      </div>
      <p aria-live="polite" className={wrong ? 'bad' : 'muted'}>{wrong ? 'Those two don’t belong together. Try again.' : `${paired.length} of ${words.length} pairs`}</p>
    </>
  );
}

export function VoicemailStep({ mission }: StepProps) {
  const pg = mission.playground;
  const [open, setOpen] = useState(false);
  const { speaking } = useApp();
  const line = pg.rejected_applicant_voicemail_de;
  return (
    <>
      <h1>A voicemail from the last person who tried</h1>
      <div className="voicemail">
        <Character name="Voicemail caller" gender="m" mood="sad" talking={speaking === line.trim()} disc />
        <div className={`wave ${speaking === line.trim() ? 'is-on' : ''}`} aria-hidden="true">{Array.from({ length: 22 }, (_, i) => <i key={i} style={{ height: 10 + ((i * 17) % 28), animationDelay: `${(i % 7) * 0.09}s` }} />)}</div>
        <div className="row center">
          <Speak text={line} voice="npc_male_thorsten" label="Play message" />
          <Speak text={line} voice="npc_male_thorsten" slow label="Slowly" />
        </div>
      </div>
      <button type="button" className="btn btn-white" aria-expanded={open} onClick={() => setOpen((v) => !v)}><Icon name="eye" /> {open ? 'Hide the text' : 'Show the text'}</button>
      {open && <div className="example"><div><German text={line} /><small>{pg.rejected_applicant_voicemail_en}</small></div></div>}
    </>
  );
}

export function ShadowStep({ mission }: StepProps) {
  const { speaking } = useApp();
  const pg = mission.playground;
  const lines = pg.shadowing_sentences_de.length > 0 ? pg.shadowing_sentences_de : pg.word_cards.map((w) => w.context_sentence_de);
  return (
    <>
      <h1>Say it with them, out loud</h1>
      <p className="lead">Listen slowly first. Then play it at normal speed and speak along.</p>
      <Character name={mission.npc_name} gender={mission.npc_gender} mood="warming" talking={speaking !== null} disc className="step-avatar" />
      {lines.map((line) => (
        <div key={line} className="example">
          <div><German text={line} /><small>{translationFor(mission, line)}</small></div>
          <div className="row"><Speak text={line} voice={voiceOf(mission)} slow label="Slowly" /><Speak text={line} voice={voiceOf(mission)} label="Normal" /></div>
        </div>
      ))}
    </>
  );
}

