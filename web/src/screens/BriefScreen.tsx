/** Meet the person, see the goals, and choose how to begin. */

import { useRef } from 'react';
import type { MissionPublic, WordTrainingCard } from '../lib/api';
import { EMPTY_LESSON, lessonKey, type LessonProgress, type Stage } from '../lib/app';
import { cleanTitle, pictureFor, placeOf } from '../lib/content';
import { readStored } from '../lib/storage';
import { Character } from '../art/Characters';
import { Picture } from '../art/Objects';
import { SceneArt } from '../art/Scenes';
import { Icon } from '../ui/Icon';
import { cultureOf, Insight, psychologyOf, useDaily } from '../ui/insight';
import { GenderTag, German, Speak } from '../ui/kit';

export function BriefScreen({ mission, onGo }: { mission: MissionPublic; onGo: (stage: Stage) => void }) {
  const place = placeOf(mission);
  const lesson = readStored<LessonProgress>(lessonKey(mission), EMPTY_LESSON);
  const started = lesson.done.length > 0 && !lesson.finished;
  const daily = useDaily(mission.mission_id);
  const persona = mission.npc_persona.replace(/\.$/, '');

  return (
    <div className="brief">
      <section className="hero">
        <SceneArt scene={place.scene} city={place.city} className="hero-scene" />
        <Character name={mission.npc_name} gender={mission.npc_gender} mood="neutral" className="hero-npc" />
        <div className="hero-card">
          <p className="muted">{mission.is_boss_exam ? 'Boss exam' : mission.track === 'custom' ? 'Your own mission' : `Mission ${mission.band_index}`} · {mission.cefr}{mission.place_en ? ` · ${mission.place_en}` : ''}</p>
          <div>
            <h1>{cleanTitle(mission.title)}</h1>
            {mission.title_de && <p className="title-de"><German text={mission.title_de} /></p>}
          </div>
          {mission.story_en && <p>{mission.story_en}</p>}
          <p><b>{mission.npc_name}.</b> {persona}.</p>
          <div className="row">
            <button type="button" className="btn btn-sun btn-big" onClick={() => onGo('lesson')}>
              {started ? 'Continue the lesson' : lesson.finished ? 'Practise again' : 'Start the lesson'} <Icon name="arrow" />
            </button>
            <button type="button" className="btn btn-white" onClick={() => onGo('live')}><Icon name="chat" /> Go straight to the conversation</button>
          </div>
        </div>
      </section>

      <WordSlider words={mission.playground.word_cards} />

      <div className="brief-grid">
        <section className="card brief-goals">
          <h2><Icon name="target" /> Your goals</h2>
          <ol className="goals">{mission.objectives_en.map((o) => <li key={o}>{o}</li>)}</ol>
          <p className="muted">Each goal only ticks when you really say it in German, in the right tone.</p>
        </section>
        <section className="card card-leaf">
          <h2><Character name="Lukas Meier" mood="sweet" disc /> Lukas says</h2>
          {psychologyOf(mission).map((c) => <Insight key={c.title} card={c} missionId={mission.mission_id} />)}
        </section>
        <section className="card">
          <h2><Icon name="bulb" /> Good to know</h2>
          {cultureOf(mission).map((c) => <Insight key={c.title} card={c} missionId={mission.mission_id} />)}
        </section>
      </div>

      {daily?.culture && daily.psychology && (
        <section className="card card-sky daily">
          <h2><Icon name="star" /> New for you</h2>
          <Insight card={daily.culture} missionId={mission.mission_id} />
          <Insight card={daily.psychology} missionId={mission.mission_id} />
        </section>
      )}
    </div>
  );
}

function WordSlider({ words }: { words: WordTrainingCard[] }) {
  const rail = useRef<HTMLUListElement>(null);
  const slide = (way: 1 | -1) => rail.current?.scrollBy({ left: way * rail.current.clientWidth * 0.8, behavior: 'smooth' });
  return (
    <section className="card word-slider" aria-label="Words you’ll use">
      <div className="slider-head">
        <h2><Icon name="cards" /> {words.length} words you’ll use</h2>
        <div className="row">
          <button type="button" className="icon-btn" aria-label="Previous words" onClick={() => slide(-1)}><Icon name="back" /></button>
          <button type="button" className="icon-btn" aria-label="More words" onClick={() => slide(1)}><Icon name="arrow" /></button>
        </div>
      </div>
      <ul ref={rail} className="slider-rail" tabIndex={0} aria-label="Word cards">
        {words.map((w) => (
          <li key={w.word_id} className={`slide tint-${w.gender_color}`}>
            <Picture emoji={w.emoji} name={pictureFor(w.german_word, w.english_meaning)} />
            <German text={w.german_word} className="slide-de" />
            <span>{w.english_meaning}</span>
            <GenderTag gender={w.gender_color} />
            <p className="slide-line"><German text={w.context_sentence_de} /><small>{w.context_sentence_en}</small></p>
            <div className="row center"><Speak text={w.german_word} voice="npc_female_eva" label="Word" /><Speak text={w.context_sentence_de} voice="npc_female_eva" label="Sentence" /></div>
          </li>
        ))}
      </ul>
    </section>
  );
}
