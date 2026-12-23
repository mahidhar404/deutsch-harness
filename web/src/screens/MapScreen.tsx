/** The journey: a winding path of missions, grouped into chapters that end in a boss exam. */

import { useEffect, useRef, useState } from 'react';
import { api, type BoardState, type CefrBand, type MissionHistorySummary, type MissionTrack } from '../lib/api';
import { BAND_INFO, BANDS, cityFor, cleanTitle, sceneFor } from '../lib/content';
import { usePersisted } from '../lib/storage';
import { playSfx } from '../lib/sound';
import { Bruno } from '../art/Bruno';
import { ObjectArt } from '../art/Objects';
import { CityBadge, SceneArt } from '../art/Scenes';
import { Icon } from '../ui/Icon';
import { BrunoSays, Modal, Notice, Progress } from '../ui/kit';

const CHAPTER = 5;
/** Horizontal sway of the path, in percent of its width. */
const SWAY = [0, 24, 30, 6, -14] as const;
const ROW = 152;

interface MapScreenProps {
  board: BoardState;
  customIds: readonly string[];
  onOpen: (missionId: string) => void;
  onCoCreate: () => void;
}

export function MapScreen({ board, customIds, onOpen, onCoCreate }: MapScreenProps) {
  const [band, setBand] = usePersisted<CefrBand>('map:band', board.active_cefr);
  const [track, setTrack] = usePersisted<MissionTrack>('map:track', 'core_sequential');
  const [rows, setRows] = useState<MissionHistorySummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [picked, setPicked] = useState<MissionHistorySummary | null>(null);
  const [next, setNext] = useState<MissionHistorySummary | null>(null);
  const currentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    setRows(null);
    setError(null);
    api
      .listBandMissions(band, track)
      .then((res) => { if (live) setRows(res); })
      .catch((err: unknown) => { if (live) setError(err instanceof Error ? err.message : 'The missions did not load.'); });
    return () => { live = false; };
  }, [band, track, retry, board.completed_count, customIds.length]);

  useEffect(() => {
    let live = true;
    const nextBand = BANDS.find((b) => board.recommended_mission_id.startsWith(b)) ?? board.active_cefr;
    api
      .listBandMissions(nextBand, 'core_sequential')
      .then((list) => { if (live) setNext(list.find((r) => r.mission_id === board.recommended_mission_id) ?? null); })
      .catch(() => { /* The path reports load errors. This card just stays out of the way. */ });
    return () => { live = false; };
  }, [board.recommended_mission_id, board.active_cefr]);

  useEffect(() => {
    if (rows && board.completed_count > 0) currentRef.current?.scrollIntoView({ block: 'center' });
  }, [rows, board.completed_count]);

  const isOpen = (r: MissionHistorySummary) => r.status !== 'locked' || customIds.includes(r.mission_id);
  const current = rows?.find((r) => r.mission_id === board.recommended_mission_id) ?? rows?.find((r) => isOpen(r) && r.status !== 'completed');
  const chapters: MissionHistorySummary[][] = [];
  rows?.forEach((r, i) => {
    if (i % CHAPTER === 0) chapters.push([]);
    chapters[chapters.length - 1]?.push(r);
  });
  const done = rows?.filter((r) => r.status === 'completed').length ?? 0;
  const toBoss = CHAPTER - (board.completed_count % CHAPTER);

  return (
    <div className={`map-screen world-${band}`}>
      <div className="map-main">
        <nav className="bands" aria-label="Levels">
          {BANDS.map((b) => (
            <button key={b} type="button" className={`band world-${b} ${b === band ? 'is-on' : ''}`} aria-pressed={b === band} onClick={() => { playSfx('tap'); setBand(b); }}>
              <b>{b}</b><span>{BAND_INFO[b].name}</span>
            </button>
          ))}
        </nav>

        <header className="world-head">
          <div>
            <h1>{BAND_INFO[band].name}</h1>
            <p>{BAND_INFO[band].blurb}</p>
            {rows && <div className="world-progress"><Progress value={(done / Math.max(1, rows.length)) * 100} label={`${band} missions finished`} tone="sun" /><span>{done} of {rows.length}</span></div>}
          </div>
          <div className="world-art"><CityBadge city={(['hamburg', 'berlin', 'muenchen', 'koeln', 'dresden', 'frankfurt'] as const)[BANDS.indexOf(band)] ?? null} /></div>
        </header>

        <div className="segmented" role="group" aria-label="Track">
          <button type="button" aria-pressed={track === 'core_sequential'} onClick={() => setTrack('core_sequential')}>Main story</button>
          <button type="button" aria-pressed={track === 'revision'} onClick={() => setTrack('revision')}>Extra practice</button>
        </div>

        {error && (
          <Notice icon="x" tone="coral">
            <p>The missions did not load. {error}</p>
            <button type="button" className="btn btn-white" onClick={() => setRetry((n) => n + 1)}>Try again</button>
          </Notice>
        )}
        {!rows && !error && <div className="loading"><Bruno mood="think" /><p>Unfolding the map…</p></div>}
        {rows && !rows.some(isOpen) && (
          <BrunoSays mood="think">
            {track === 'revision'
              ? 'These open up as you finish missions in the main story.'
              : `Finish the earlier levels to reach ${BAND_INFO[band].name}. Have a look around, though!`}
          </BrunoSays>
        )}

        {chapters.map((chapter, c) => (
          <section key={chapter[0]?.mission_id} className="chapter">
            <h2><span>Chapter {c + 1}</span>{chapter.filter((r) => r.status === 'completed').length}/{chapter.length}</h2>
            <div className="path" style={{ height: chapter.length * ROW }}>
              <svg className="path-line" viewBox={`0 0 100 ${chapter.length * ROW}`} preserveAspectRatio="none" aria-hidden="true">
                <path d={pathLine(chapter.length, c % 2 === 1)} />
              </svg>
              <CityBadge city={cityFor(chapter[1]?.title ?? '')?.key ?? null} className={`path-city ${c % 2 ? 'on-right' : 'on-left'}`} />
              {chapter.map((row, i) => {
                const open = isOpen(row);
                const boss = (row.band_index % CHAPTER) === 0 && track === 'core_sequential';
                const isCurrent = row.mission_id === current?.mission_id;
                const title = cleanTitle(row.title);
                return (
                  <div key={row.mission_id} ref={isCurrent ? currentRef : undefined} className="node-row" style={{ top: i * ROW, left: `${50 + sway(i, c % 2 === 1)}%` }}>
                    {isCurrent && <span className="node-flag">Start here</span>}
                    <button
                      type="button"
                      className={`node ${row.status === 'completed' ? 'is-done' : open ? 'is-open' : 'is-locked'} ${boss ? 'is-boss' : ''} ${isCurrent ? 'is-current' : ''}`}
                      aria-label={`${row.mission_id}: ${title}${boss ? ', boss exam' : ''}${row.status === 'completed' ? ', finished' : open ? '' : ', locked'}`}
                      onClick={() => { playSfx(open ? 'pop' : 'tap'); setPicked(row); }}
                    >
                      <ObjectArt name={sceneFor(row.title).object} />
                      {row.status === 'completed' && <span className="node-badge badge-done"><Icon name="check" size={16} /></span>}
                      {!open && <span className="node-badge badge-lock"><Icon name="lock" size={14} /></span>}
                      {boss && <span className="node-crown"><Icon name="crown" size={26} /></span>}
                    </button>
                    <span className="node-label">{title.replace(/ in \S+$/, '')}</span>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      <aside className="map-side">
        {next && (
          <article className="continue-card">
            <SceneArt scene={sceneFor(next.title).scene} city={cityFor(next.title)?.key ?? null} />
            <div>
              <p className="muted">Up next · {next.mission_id}</p>
              <h2>{cleanTitle(next.title)}</h2>
              <button type="button" className="btn btn-sun btn-wide" onClick={() => onOpen(next.mission_id)}>Let’s go <Icon name="arrow" /></button>
            </div>
          </article>
        )}
        <article className="card">
          <h2><Icon name="crown" /> Boss exam</h2>
          <p>{toBoss === 1 ? 'It’s your very next mission. Good luck!' : `${toBoss - 1} more ${toBoss === 2 ? 'mission' : 'missions'}, then a boss exam.`}</p>
          <div className="pips" aria-hidden="true">{Array.from({ length: CHAPTER }, (_, i) => <i key={i} className={i < CHAPTER - toBoss ? 'is-on' : ''} />)}</div>
        </article>
        <article className="card card-grape">
          <h2><Icon name="wand" /> Make your own</h2>
          <p>Describe a real situation you need German for, and it becomes a mission.</p>
          <button type="button" className="btn btn-white" onClick={onCoCreate}>Create a mission</button>
        </article>
      </aside>

      {picked && (
        <Modal title={cleanTitle(picked.title)} onClose={() => setPicked(null)}>
          <SceneArt className="modal-scene" scene={sceneFor(picked.title).scene} city={cityFor(picked.title)?.key ?? null} />
          {isOpen(picked) ? (
            <>
              <p>
                {picked.status === 'completed'
                  ? `Finished ${picked.completed_runs === 1 ? 'once' : `${picked.completed_runs} times`}.${picked.fsrs_recall_pct !== null ? ` You probably still remember about ${Math.round(picked.fsrs_recall_pct)}% of it.` : ''}`
                  : picked.status === 'boss_exam'
                    ? 'A boss exam: practise first, then pass listening, reading and writing.'
                    : 'Learn the words, practise, then have the conversation for real.'}
              </p>
              <button type="button" className="btn btn-sun btn-wide" onClick={() => onOpen(picked.mission_id)}>
                {picked.status === 'completed' ? 'Play again' : 'Start'} <Icon name="arrow" />
              </button>
            </>
          ) : (
            <Notice icon="lock" tone="sky"><p>Still locked. Finish the missions before this one to open it.</p></Notice>
          )}
        </Modal>
      )}
    </div>
  );
}

const sway = (i: number, flip: boolean): number => (SWAY[i % SWAY.length] ?? 0) * (flip ? -1 : 1);

function pathLine(count: number, flip: boolean): string {
  let d = '';
  for (let i = 0; i < count; i += 1) {
    const x = 50 + sway(i, flip);
    const y = i * ROW + 44;
    if (i === 0) d = `M50 ${y - 44}Q${x} ${y - 30} ${x} ${y}`;
    else {
      const px = 50 + sway(i - 1, flip);
      const mid = y - ROW / 2;
      d += `C${px} ${mid} ${x} ${mid} ${x} ${y}`;
    }
  }
  return d;
}
