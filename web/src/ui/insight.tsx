/** Two short reads that go with every mission: German psychology from Lukas, and German culture. */

import { useEffect, useState } from 'react';
import { api, type DailyInsights, type InsightCard, type MissionPublic } from '../lib/api';
import { codexKeysOf } from '../lib/app';
import { cleanMentorLine, codexFor } from '../lib/content';
import { Character } from '../art/Characters';
import { Icon } from './Icon';

/** One pair of extra facts per mission and visit, so they do not change while the learner reads. */
const fresh = new Map<string, Promise<DailyInsights>>();
const reported = new Set<string>();

/** Two facts the learner has not read yet. A failed load leaves the space empty. */
export function useDaily(missionId: string): DailyInsights | null {
  const [daily, setDaily] = useState<DailyInsights | null>(null);
  useEffect(() => {
    let live = true;
    const wanted = fresh.get(missionId) ?? api.getDaily(missionId);
    fresh.set(missionId, wanted);
    wanted.then((d) => { if (live) setDaily(d); }).catch(() => { fresh.delete(missionId); });
    return () => { live = false; };
  }, [missionId]);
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

/** One fact. Showing it saves it, so the next extra facts are new ones. */
export function Insight({ card, missionId }: { card: InsightCard & { goes_with?: string }; missionId: string }) {
  useEffect(() => {
    if (reported.has(card.text_en)) return;
    reported.add(card.text_en);
    api.markInsightSeen(card, missionId).catch(() => { reported.delete(card.text_en); });
  }, [card, missionId]);
  return (
    <div className="insight">
      <h3>{card.title}</h3>
      <p>{card.text_en}</p>
      {card.goes_with && <small>Goes with “{card.goes_with}”</small>}
    </div>
  );
}

/** Fills the space beside a lesson. The cards change as the learner moves along. */
export function InsightSide({ mission, turn }: { mission: MissionPublic; turn: number }) {
  const daily = useDaily(mission.mission_id);
  const mind = [...psychologyOf(mission), ...(daily?.psychology ? [daily.psychology] : [])];
  const culture = [...cultureOf(mission), ...(daily?.culture ? [daily.culture] : [])];
  const psychology = mind[turn % mind.length];
  const fact = culture[turn % Math.max(1, culture.length)];
  return (
    <aside className="insight-side" aria-label="Good to know about Germany">
      {psychology && (
        <section key={psychology.title} className="card card-leaf insight-card">
          <h2><Character name="Lukas Meier" mood="sweet" disc /> Lukas says</h2>
          <Insight card={psychology} missionId={mission.mission_id} />
        </section>
      )}
      {fact && (
        <section key={fact.title} className="card insight-card">
          <h2><Icon name="bulb" /> Good to know</h2>
          <Insight card={fact} missionId={mission.mission_id} />
        </section>
      )}
    </aside>
  );
}
