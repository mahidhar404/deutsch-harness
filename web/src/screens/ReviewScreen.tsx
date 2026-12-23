/** Everything the learner has met so far: progress, flashcards, and a searchable list. */

import { useEffect, useState } from 'react';
import { api, type BoardState, type HealthState, type MissionPublic, type ReviewMission, type RevisionItem, type SeenInsight } from '../lib/api';
import { useApp } from '../lib/app';
import { cleanTip, cleanTitle, objectFor } from '../lib/content';
import { playSfx } from '../lib/sound';
import { Bruno } from '../art/Bruno';
import { Picture } from '../art/Objects';
import { Icon, type IconName } from '../ui/Icon';
import { BrunoSays, German, Notice, Progress, Speak } from '../ui/kit';

type Category = 'all' | RevisionItem['category'];

const TABS: readonly { id: Category; label: string }[] = [
  { id: 'all', label: 'Everything' }, { id: 'word', label: 'Words' }, { id: 'trick', label: 'Tricks' }, { id: 'listening', label: 'Listening' },
  { id: 'reading', label: 'Reading' }, { id: 'writing', label: 'Writing' }, { id: 'paragraph', label: 'Texts' },
];
const NAMES: Record<RevisionItem['category'], string> = {
  word: 'Word', trick: 'Trick', listening: 'Listening', reading: 'Reading', writing: 'Writing', paragraph: 'Text',
};
const DECK = 10;
/** Rows added each time, so hundreds of saved items stay quick to scroll. */
const PAGE = 24;
const FACTS = 6;

const EMPTY_TEXT: Record<Category, string> = {
  all: 'Finish a mission and all of it lands here.', word: 'Open a mission to collect its ten words.', trick: 'Open a mission to collect its tricks.',
  listening: 'Voicemails and voice notes from your missions land here.', reading: 'Letters and forms land here when you finish a mission.',
  writing: 'Every message you send in a conversation lands here.', paragraph: 'The text you write at the end of a mission lands here.',
};
const CATEGORY_EMOJI: Record<RevisionItem['category'], string> = { word: '', trick: '🧩', listening: '🎧', reading: '📄', writing: '💬', paragraph: '✍️' };

const groupOf = (m: ReviewMission) => (m.mission_id.startsWith('MY-') ? 'Your own missions' : `Level ${m.cefr}`);
const artFor = (item: RevisionItem) => (item.category === 'word' ? objectFor(`${item.german_text} ${item.english_summary}`) : 'book');

interface ReviewScreenProps {
  board: BoardState;
  health: HealthState | null;
  mission: MissionPublic | null;
  streak: number;
  onReplay: () => void;
  onNext: () => void;
}

export function ReviewScreen({ board, health, mission, streak, onReplay, onNext }: ReviewScreenProps) {
  const { toast, markActive } = useApp();
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<Category>('all');
  const [visible, setVisible] = useState(PAGE);
  const [dueOnly, setDueOnly] = useState(false);
  const [missions, setMissions] = useState<ReviewMission[] | null>(null);
  /** Null until the learner picks one: then the newest mission shows. Empty means all missions. */
  const [everything, setEverything] = useState<RevisionItem[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [items, setItems] = useState<RevisionItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [deck, setDeck] = useState<RevisionItem[] | null>(null);
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setSearch(query.trim()), 250);
    return () => window.clearTimeout(t);
  }, [query]);

  useEffect(() => {
    let live = true;
    api
      .listReviewMissions()
      .then((res) => { if (live) setMissions(res); return api.searchRevision('', 'all', false, ''); })
      .then((res) => { if (live) setEverything(res); })
      .catch((err: unknown) => { if (live) setError(err instanceof Error ? err.message : 'No connection.'); });
    return () => { live = false; };
  }, [retry]);

  const from = picked ?? missions?.[0]?.mission_id ?? '';

  useEffect(() => {
    if (!missions) return;
    let live = true;
    setError(null);
    setVisible(PAGE);
    api
      .searchRevision(search, category, dueOnly, from)
      .then((res) => { if (live) setItems(res); })
      .catch((err: unknown) => { if (live) { setItems([]); setError(err instanceof Error ? err.message : 'No connection.'); } });
    return () => { live = false; };
  }, [search, category, dueOnly, from, missions]);

  async function grade(item: RevisionItem, remembered: boolean): Promise<boolean> {
    if (saving) return false;
    setSaving(item.item_id);
    try {
      const next = await api.quickReview(item.item_id, remembered);
      const update = (list: RevisionItem[] | null) => list?.map((x) => (x.item_id === item.item_id ? { ...x, fsrs_recall_prob: next.fsrs_recall_prob, due_iso: next.due_iso } : x)) ?? null;
      setItems(update);
      setEverything(update);
      playSfx(remembered ? 'correct' : 'pop');
      markActive();
      return true;
    } catch {
      toast('That didn’t save. Please try again.');
      return false;
    } finally {
      setSaving(null);
    }
  }

  const s = board.ledger_summary;
  const skills: { icon: IconName; label: string; value: number; tone: string }[] = [
    { icon: 'cards', label: 'Words', value: s.vocabulary_count, tone: 'sky' },
    { icon: 'puzzle', label: 'Tricks', value: s.grammar_rules_tracked, tone: 'grape' },
    { icon: 'ear', label: 'Listening', value: s.listening_count, tone: 'leaf' },
    { icon: 'book', label: 'Reading', value: s.reading_count, tone: 'coral' },
    { icon: 'chat', label: 'Messages', value: s.writing_turns, tone: 'sun' },
    { icon: 'pencil', label: 'Texts', value: s.paragraphs_count, tone: 'sky' },
  ];
  const strong = everything?.filter((i) => i.fsrs_recall_prob >= 0.85).length ?? 0;
  const fading = everything?.filter((i) => i.fsrs_recall_prob < 0.6).length ?? 0;
  const middle = (everything?.length ?? 0) - strong - fading;

  function startDeck(source: RevisionItem[], kind: Category) {
    const cards = source.filter((i) => i.category === 'word' || i.category === 'trick' || kind !== 'all').sort((a, b) => a.fsrs_recall_prob - b.fsrs_recall_prob).slice(0, DECK);
    setDeck(cards.length > 0 ? cards : source.slice(0, DECK));
  }

  if (deck) return <Deck cards={deck} busy={saving !== null} onGrade={grade} onClose={() => { setDeck(null); setRetry((n) => n + 1); }} />;

  return (
    <div className="review">
      <header className="review-head">
        <Bruno mood={streak > 0 ? 'cheer' : 'wave'} />
        <div>
          <h1>{board.completed_count === 0 ? 'Your collection starts here' : `${board.completed_count} ${board.completed_count === 1 ? 'mission' : 'missions'} done!`}</h1>
          <p>{board.completed_count} of {board.mission_total} missions · {board.passed_boss_exams.length} of {board.boss_total} boss exams{streak > 0 ? ` · ${streak}-day streak` : ''}</p>
        </div>
      </header>

      <div className="skills">
        {skills.map((k) => <div key={k.label} className={`skill skill-${k.tone}`}><Icon name={k.icon} size={26} /><b>{k.value}</b><span>{k.label}</span></div>)}
      </div>

      <div className="review-grid">
        <section className="card card-sky deck-card">
          <h2>Flashcards</h2>
          <p>From all your missions. The ones you’re closest to forgetting come first.</p>
          <button type="button" className="btn btn-sun btn-big" disabled={!everything || everything.length === 0} onClick={() => startDeck(everything ?? [], 'all')}><Icon name="cards" /> Practise now</button>
        </section>
        <section className="card">
          <h2>How well it’s sticking</h2>
          {everything && everything.length > 0 ? (
            <>
              <div className="memory" role="img" aria-label={`${strong} strong, ${middle} so-so, ${fading} fading`}>
                {strong > 0 && <i className="mem-strong" style={{ flexGrow: strong }} />}{middle > 0 && <i className="mem-mid" style={{ flexGrow: middle }} />}{fading > 0 && <i className="mem-fade" style={{ flexGrow: fading }} />}
              </div>
              <ul className="legend"><li className="mem-strong">{strong} strong</li><li className="mem-mid">{middle} so-so</li><li className="mem-fade">{fading} fading</li></ul>
            </>
          ) : <p className="muted">Open a mission and this fills up.</p>}
          {s.writing_turns > 0 && <p className="muted">{Math.round(s.german_turn_rate * 100)}% of your messages were in German.</p>}
        </section>
      </div>

      <section className="collection">
        <div className="collection-head">
          <h2>Your collection</h2>
          <label className="switch"><input type="checkbox" checked={dueOnly} onChange={(e) => setDueOnly(e.target.checked)} /><i /> Only what’s due</label>
        </div>
        {missions && missions.length > 0 && (
          <div className="mission-pick">
            <label htmlFor="mission-pick">Mission</label>
            <select id="mission-pick" value={from} onChange={(e) => setPicked(e.target.value)}>
              <option value="">All missions ({missions.length})</option>
              {[...new Set(missions.map(groupOf))].sort().map((group) => (
                <optgroup key={group} label={group}>
                  {missions.filter((m) => groupOf(m) === group).map((m) => <option key={m.mission_id} value={m.mission_id}>{m.mission_id} · {cleanTitle(m.title)}</option>)}
                </optgroup>
              ))}
            </select>
            <button type="button" className="btn btn-white" disabled={!items || items.length === 0} onClick={() => startDeck(items ?? [], category)}><Icon name="cards" /> Practise these</button>
          </div>
        )}
        <label className="search"><Icon name="search" /><input type="search" value={query} placeholder="Search German or English" aria-label="Search your collection" onChange={(e) => setQuery(e.target.value)} /></label>
        <div className="segmented segmented-wrap" role="group" aria-label="Kind">{TABS.map((t) => <button key={t.id} type="button" aria-pressed={category === t.id} onClick={() => setCategory(t.id)}>{t.label}</button>)}</div>
        {error && <Notice icon="x" tone="coral"><p>Your collection did not load. {error}</p><button type="button" className="btn btn-white" onClick={() => setRetry((n) => n + 1)}>Try again</button></Notice>}
        {!items && !error && <p className="muted">Loading…</p>}
        {items?.length === 0 && !error && (
          <BrunoSays mood={dueOnly ? 'cheer' : 'think'}>{dueOnly ? 'Nothing is due right now. Nice work!' : search ? `Nothing matches “${search}”.` : EMPTY_TEXT[category]}
            {search && from && <button type="button" className="btn btn-white" onClick={() => setPicked('')}>Search all missions</button>}
          </BrunoSays>
        )}
        <ul className="items">
          {items?.slice(0, visible).map((item) => (
            <li key={item.item_id} className="item">
              <Picture emoji={item.emoji || CATEGORY_EMOJI[item.category]} name={artFor(item)} />
              <div className="item-text">
                <small className="muted">{NAMES[item.category]} · {item.cefr}{item.mission_title && ` · ${cleanTitle(item.mission_title)}`}</small>
                <German text={item.german_text} />
                <p className="item-en">{cleanTip(item.english_summary)}</p>
                {item.lines.map(([de, en]) => <p key={de} className="item-line"><German text={de} /><small>{en}</small></p>)}
                {item.note_en && <p>{cleanTip(item.note_en)}</p>}
                <Progress value={item.fsrs_recall_prob * 100} label={`Chance you remember it: ${Math.round(item.fsrs_recall_prob * 100)}%`} tone={item.fsrs_recall_prob >= 0.85 ? 'leaf' : item.fsrs_recall_prob >= 0.6 ? 'sun' : 'coral'} />
              </div>
              <div className="item-actions">
                <Speak text={item.german_text.split(' → ').pop() ?? item.german_text} voice="npc_female_eva" />
                <button type="button" className="btn btn-leaf" disabled={saving !== null} onClick={() => { void grade(item, true).then((ok) => { if (ok) toast('Great! You’ll see it again later.'); }); }}>Got it</button>
                <button type="button" className="btn btn-white" disabled={saving !== null} onClick={() => { void grade(item, false).then((ok) => { if (ok) toast('No problem. It’ll come back soon.'); }); }}>Again</button>
              </div>
            </li>
          ))}
        </ul>
        {items && items.length > visible && <button type="button" className="btn btn-white" onClick={() => setVisible((n) => n + PAGE)}>Show more ({items.length - visible} left)</button>}
      </section>

      <div className="row center">
        {mission && <button type="button" className="btn btn-white" onClick={onReplay}><Icon name="redo" /> Replay {mission.mission_id}</button>}
        <button type="button" className="btn btn-sun btn-big" onClick={onNext}>Next mission: {board.recommended_mission_id} <Icon name="arrow" /></button>
      </div>

      <ReadFacts />

      <details className="card more">
        <summary>Behind the scenes</summary>
        <dl className="codex">
          <div><dt>Saved history</dt><dd>{health ? (health.event_chain_valid ? 'Checked and intact.' : 'Something in the saved history does not add up.') : 'Not checked yet.'}</dd></div>
          {health && <div><dt>Library</dt><dd>{health.collections.story ?? 0} missions, {health.collections.words ?? 0} words, {health.collections.grammar ?? 0} tricks.</dd></div>}
          {mission && <div><dt>Last mission opened</dt><dd>{mission.mission_id}, version <code>{mission.content_hash}</code>. It never changes once you open it.</dd></div>}
        </dl>
      </details>
    </div>
  );
}

function Deck({ cards, busy, onGrade, onClose }: { cards: RevisionItem[]; busy: boolean; onGrade: (item: RevisionItem, ok: boolean) => Promise<boolean>; onClose: () => void }) {
  const [at, setAt] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState(0);
  const card = cards[at];
  // Tricks are stored as "before → after", so the front must not show the answer.
  const [front = '', after] = card?.category === 'trick' ? card.german_text.split(' → ') : [card?.german_text];

  async function answer(ok: boolean) {
    if (!card || !(await onGrade(card, ok))) return;
    if (ok) setKnown((n) => n + 1);
    setFlipped(false);
    setAt((n) => n + 1);
  }

  if (!card) {
    return (
      <div className="lesson lesson-end">
        <Bruno mood="cheer" className="hop" />
        <h1>{known} of {cards.length} remembered</h1>
        <p className="lead">The rest will come back soon.</p>
        <button type="button" className="btn btn-sun btn-big" onClick={onClose}>Done</button>
      </div>
    );
  }
  return (
    <div className="lesson">
      <div className="lesson-top"><button type="button" className="icon-btn" aria-label="Stop practising" onClick={onClose}><Icon name="x" /></button><Progress value={(at / cards.length) * 100} label="Flashcards done" /><span className="muted">{at + 1}/{cards.length}</span></div>
      <div className="lesson-body">
        <h1>{flipped ? 'Did you know it?' : after ? 'How do these fit together?' : 'What does this mean?'}</h1>
        <button type="button" key={card.item_id} className={`flash ${flipped ? 'is-flipped' : ''}`} aria-label={flipped ? 'Show the front' : 'Show the answer'} onClick={() => { playSfx('pop'); setFlipped((f) => !f); }}>
          {flipped ? <><Picture emoji={card.emoji || CATEGORY_EMOJI[card.category]} name={artFor(card)} />{after && <German text={after} className="de-big" />}<span className="flash-en">{cleanTip(card.english_summary)}</span>{card.lines[0] && <span className="flash-line"><German text={card.lines[0][0]} /><small>{card.lines[0][1]}</small></span>}</> : <span className="flash-front"><German text={front} className="de-big" /><small>Tap to flip</small></span>}
        </button>
        {(flipped || !after) && <Speak text={after ?? card.german_text} voice="npc_female_eva" label="Listen" />}
        <div className="row center">
          <button type="button" className="btn btn-white btn-big" disabled={!flipped || busy} onClick={() => void answer(false)}>Again</button>
          <button type="button" className="btn btn-leaf btn-big" disabled={!flipped || busy} onClick={() => void answer(true)}>Got it</button>
        </div>
      </div>
    </div>
  );
}

/** Every fact about Germany the learner has read, to look up again. */
function ReadFacts() {
  const [facts, setFacts] = useState<SeenInsight[]>([]);
  const [all, setAll] = useState(false);
  useEffect(() => { api.getSeenInsights().then(setFacts).catch(() => undefined); }, []);
  if (facts.length === 0) return null;
  const shown = all ? facts : facts.slice(0, FACTS);
  return (
    <section className="card" aria-label="Facts you have read">
      <h2><Icon name="bulb" /> Facts you’ve read <small className="muted">{facts.length}</small></h2>
      <div className="read-facts">
        {shown.map((f) => (
          <div key={f.fact_id} className="insight">
            <small>{f.kind === 'psychology' ? 'Lukas says' : 'Good to know'}</small>
            <h3>{f.title}</h3>
            <p>{f.text_en}</p>
          </div>
        ))}
      </div>
      {facts.length > FACTS && <button type="button" className="btn btn-white" onClick={() => setAll(!all)}>{all ? 'Show fewer' : 'Show all'}</button>}
    </section>
  );
}
