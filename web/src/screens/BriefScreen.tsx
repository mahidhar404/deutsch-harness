/** Meet the person, see the goals, and choose how to begin. */

import type { MissionPublic } from '../lib/api';
import { codexKeysOf, EMPTY_LESSON, lessonKey, type LessonProgress, type Stage } from '../lib/app';
import { cityFor, cleanMentorLine, cleanTitle, codexFor, pictureFor, sceneFor } from '../lib/content';
import { readStored } from '../lib/storage';
import { Character } from '../art/Characters';
import { ObjectArt } from '../art/Objects';
import { SceneArt } from '../art/Scenes';
import { Icon } from '../ui/Icon';
import { GenderTag, German } from '../ui/kit';

export function BriefScreen({ mission, onGo }: { mission: MissionPublic; onGo: (stage: Stage) => void }) {
  const title = cleanTitle(mission.title);
  const place = sceneFor(mission.title);
  const lesson = readStored<LessonProgress>(lessonKey(mission), EMPTY_LESSON);
  const started = lesson.done.length > 0 && !lesson.finished;

  return (
    <div className="brief">
      <section className="hero">
        <SceneArt scene={place.scene} city={cityFor(mission.title)?.key ?? null} className="hero-scene" />
        <Character name={mission.npc_name} mood="neutral" className="hero-npc" />
        <div className="hero-card">
          <p className="muted">{mission.is_boss_exam ? 'Boss exam' : `Mission ${mission.band_index}`} · {mission.cefr}</p>
          <h1>{title}</h1>
          <p><b>{mission.npc_name}.</b> {mission.npc_persona}.</p>
          <div className="row">
            <button type="button" className="btn btn-sun btn-big" onClick={() => onGo('lesson')}>
              {started ? 'Continue the lesson' : lesson.finished ? 'Practise again' : 'Start the lesson'} <Icon name="arrow" />
            </button>
            <button type="button" className="btn btn-white" onClick={() => onGo('live')}><Icon name="chat" /> Go straight to the conversation</button>
          </div>
        </div>
      </section>

      <div className="brief-grid">
        <section className="card">
          <h2><Icon name="target" /> Your goals</h2>
          <ol className="goals">{mission.objectives_en.map((o) => <li key={o}>{o}</li>)}</ol>
        </section>
        <section className="card">
          <h2><Icon name="cards" /> Words you’ll use</h2>
          <ul className="word-list">
            {mission.playground.word_cards.map((w) => (
              <li key={w.word_id}>
                <ObjectArt name={pictureFor(w.german_word, w.english_meaning)} />
                <div><German text={w.german_word} /><small>{w.english_meaning}</small></div>
                <GenderTag gender={w.gender_color} />
              </li>
            ))}
          </ul>
        </section>
        <section className="card card-leaf mentor">
          <Character name="Lukas Meier" mood="sweet" disc />
          <div>
            <h2>Lukas says</h2>
            <p>{cleanMentorLine(mission.playground.mentor_intro_en)}</p>
            <p>Watch their face. A frown means polite “Sie”. A smile may mean friendly “du”, and reading it right earns 10 tips.</p>
          </div>
        </section>
        <section className="card">
          <h2><Icon name="bulb" /> Good to know</h2>
          <dl className="codex">
            {codexKeysOf(mission).map((k) => { const c = codexFor(k); return <div key={k}><dt>{c.title}</dt><dd>{c.detail}</dd></div>; })}
          </dl>
        </section>
      </div>
    </div>
  );
}
