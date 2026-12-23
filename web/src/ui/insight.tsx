/** Two short reads that go with every mission: German psychology from Lukas, and German culture. */

import { useEffect, useState } from 'react';
import { api, type DailyInsights, type InsightCard, type MissionPublic } from '../lib/api';
import { codexKeysOf } from '../lib/app';
import { cleanMentorLine, codexFor } from '../lib/content';
import { Character } from '../art/Characters';
import { Icon } from './Icon';

let today: Promise<DailyInsights> | null = null;

/** Today's extra facts. A failed load leaves the space empty and tries again next time. */
export function useDaily(): DailyInsights | null {
  const [daily, setDaily] = useState<DailyInsights | null>(null);
  useEffect(() => {
    let live = true;
    today ??= api.getDaily();
    today.then((d) => { if (live) setDaily(d); }).catch(() => { today = null; });
    return () => { live = false; };
  }, []);
  return daily;
}

export function psychologyOf(mission: MissionPublic): InsightCard[] {
  const own = mission.playground.psychology;
  return own.length > 0 ? own : [{ title: 'Before you meet', text_en: cleanMentorLine(mission.playground.mentor_intro_en) }];
}

export function cultureOf(mission: MissionPublic): InsightCard[] {
  const own = mission.playground.culture;
  if (own.length > 0) return own;
  return codexKeysOf(mission).map((k) => { const c = codexFor(k); return { title: c.title, text_en: c.detail }; });
}

export function Insight({ card }: { card: InsightCard }) {
  return <div className="insight"><h3>{card.title}</h3><p>{card.text_en}</p></div>;
}

/** Fills the space beside a lesson. The cards change as the learner moves along. */
export function InsightSide({ mission, turn }: { mission: MissionPublic; turn: number }) {
  const daily = useDaily();
  const mind = [...psychologyOf(mission), ...(daily?.psychology ? [daily.psychology] : [])];
  const culture = [...cultureOf(mission), ...(daily?.culture ? [daily.culture] : [])];
  const psychology = mind[turn % mind.length];
  const fact = culture[turn % Math.max(1, culture.length)];
  return (
    <aside className="insight-side" aria-label="Good to know about Germany">
      {psychology && (
        <section key={psychology.title} className="card card-leaf insight-card">
          <h2><Character name="Lukas Meier" mood="sweet" disc /> Lukas says</h2>
          <Insight card={psychology} />
        </section>
      )}
      {fact && (
        <section key={fact.title} className="card insight-card">
          <h2><Icon name="bulb" /> Good to know</h2>
          <Insight card={fact} />
        </section>
      )}
    </aside>
  );
}
