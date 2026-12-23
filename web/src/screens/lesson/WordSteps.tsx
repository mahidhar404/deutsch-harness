import { useMemo, useState } from 'react';
import { useApp } from '../../lib/app';
import { cityFor, codexFor, objectFor, pictureFor, PICTURE_WORDS, sceneFor, seededShuffle, translationFor, voiceFor, type ObjectKey } from '../../lib/content';
import { playSfx } from '../../lib/sound';
import { Character } from '../../art/Characters';
import { ObjectArt } from '../../art/Objects';
import { CityBadge, SceneArt } from '../../art/Scenes';
import { Icon } from '../../ui/Icon';
import { GenderTag, German, Speak } from '../../ui/kit';
import type { StepProps } from './shared';

const PICTURE_NAMES: Record<ObjectKey, string> = {
  kaution: 'piggy bank', fahrkarte: 'ticket', ausweis: 'ID card', broetchen: 'bread roll',
  termin: 'calendar', vertrag: 'contract', heizung: 'radiator', paket: 'parcel',
  erfahrung: 'briefcase', ruhezeit: 'moon', puenktlich: 'alarm clock', book: 'book',
};

/** Tap the things in the room to hear their German names. */
export function SceneStep({ mission, ready }: StepProps) {
  const { speak } = useApp();
  const [open, setOpen] = useState<string | null>(null);
  const [seen, setSeen] = useState<string[]>([]);
  const spots = mission.playground.memory_palace_hotspots;

  const info = (spot: string) => {
    const city = cityFor(spot);
    if (city) return { de: city.name, en: codexFor(spot).detail, city: city.key };
    const word = mission.playground.word_cards.find((w) =>
      w.german_word.toLowerCase().replace(/ü/g, 'ue').includes(spot.toLowerCase().replace(/ü/g, 'ue')));
    return { de: word?.german_word ?? spot.replace(/ue/g, 'ü'), en: word?.english_meaning ?? codexFor(spot).detail, city: null };
  };
  const shown = open ? info(open) : null;

  function tap(spot: string) {
    const all = seen.includes(spot) ? seen : [...seen, spot];
    playSfx('pop');
    setOpen(spot);
    setSeen(all);
    speak(info(spot).de, 'npc_female_eva', 0.85);
    if (all.length === spots.length) ready();
  }

  return (
    <>
      <h1>Look around. Tap the {spots.length} glowing things.</h1>
      <div className="stage-scene">
        <SceneArt scene={sceneFor(mission.title).scene} city={cityFor(mission.title)?.key ?? null} />
        <Character name={mission.npc_name} mood="neutral" className="stage-npc" />
        {spots.map((spot, i) => {
          const item = info(spot);
          return (
            <button key={spot} type="button" className={`hotspot hotspot-${i % 3} ${seen.includes(spot) ? 'is-seen' : ''} ${open === spot ? 'is-on' : ''}`} aria-label={item.de} onClick={() => tap(spot)}>
              {item.city ? <CityBadge city={item.city} /> : <ObjectArt name={objectFor(spot)} />}
              {seen.includes(spot) && <span className="node-badge badge-done"><Icon name="check" size={14} /></span>}
            </button>
          );
        })}
      </div>
      <div className="scene-caption" aria-live="polite">
        {shown ? <><German text={shown.de} className="de-big" /><span>{shown.en}</span></> : <span>Each one says its name in German.</span>}
      </div>
    </>
  );
}

export function WordStep({ mission, index }: StepProps) {
  const card = mission.playground.word_cards[index];
  if (!card) return null;
  return (
    <>
      <h1>{index === 0 ? 'Here’s your first word' : 'Another useful word'}</h1>
      <article className={`word-card tint-${card.gender_color}`}>
        <ObjectArt name={pictureFor(card.german_word, card.english_meaning)} label={card.english_meaning} />
        <div>
          <p className="word-en">{card.english_meaning}</p>
          <German text={card.german_word} className="word-de" />
          <p className="phonetic">say “{card.phonetic_guide}” <GenderTag gender={card.gender_color} /></p>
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
  const card = mission.playground.word_cards[index];
  const answer = card ? pictureFor(card.german_word, card.english_meaning) : 'book';
  const options = useMemo(() => {
    const others = seededShuffle(PICTURE_WORDS.filter((p) => p.key !== answer), `${mission.mission_id}${index}`).slice(0, 3);
    return seededShuffle([answer, ...others.map((o) => o.key)], `${mission.mission_id}pic${index}`);
  }, [answer, mission.mission_id, index]);
  const [picked, setPicked] = useState<string | null>(null);
  if (!card) return null;
  return (
    <>
      <h1>Which picture is this?</h1>
      <div className="prompt-word"><Speak text={card.german_word} voice="npc_female_eva" big /><German text={card.german_word} className="de-big" /></div>
      <div className="picture-grid">
        {options.map((key, i) => (
          <button key={key} type="button" className={`picture ${picked === key ? (key === answer ? 'is-right' : 'is-wrong') : ''}`} aria-label={`Picture ${i + 1}: ${PICTURE_NAMES[key]}`}
            onClick={() => { setPicked(key); report(key === answer ? { ok: true, title: 'That’s it!', note: `${card.german_word} means “${card.english_meaning}”.` } : { ok: false, title: 'Not that one', note: `You’re looking for “${card.english_meaning}”.` }); }}>
            <ObjectArt name={key} />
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
        <ObjectArt name={pictureFor(card.german_word, card.english_meaning)} />
        <p lang="de" className="de-big"><span className="gap">{picked === article ? picked : '?'}</span> {noun}</p>
      </div>
      <div className="gender-row">
        {(['der', 'die', 'das'] as const).map((g) => (
          <button key={g} type="button" lang="de" className={`gender-btn gender-${g} ${picked === g ? (g === article ? 'is-right' : 'is-wrong') : ''}`}
            onClick={() => { setPicked(g); report(g === article ? { ok: true, title: 'Exactly!', note: `${card.german_word}. Learn the two together, like a first and last name.` } : { ok: false, title: 'Not quite', note: 'Say it out loud with each one, then try another.' }); }}>
            {g}
          </button>
        ))}
      </div>
      <p className="muted center">Blue is always der, pink is always die, green is always das.</p>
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
        <Character name="Voicemail caller" mood="sad" talking={speaking === line.trim()} disc />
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
      <Character name={mission.npc_name} mood="warming" talking={speaking !== null} disc className="step-avatar" />
      {lines.map((line) => (
        <div key={line} className="example">
          <div><German text={line} /><small>{translationFor(mission, line)}</small></div>
          <div className="row"><Speak text={line} voice={voiceFor(mission.npc_name)} slow label="Slowly" /><Speak text={line} voice={voiceFor(mission.npc_name)} label="Normal" /></div>
        </div>
      ))}
    </>
  );
}

