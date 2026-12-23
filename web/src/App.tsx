/** App shell: routing, navigation, shared services, and the learner's saved place. */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, type BoardState, type HealthState, type MissionPublic, type MissionTrack } from './lib/api';
import { AppContext, readStreak, STAGES, touchStreak, type AppServices, type Stage } from './lib/app';
import { BANDS, cleanTitle } from './lib/content';
import { isMuted, setMuted } from './lib/sound';
import { useSpeech } from './lib/speech';
import { Bruno } from './art/Bruno';
import { BriefScreen } from './screens/BriefScreen';
import { CoCreateDialog } from './screens/CoCreateDialog';
import { LessonScreen } from './screens/LessonScreen';
import { LiveScreen } from './screens/LiveScreen';
import { MapScreen } from './screens/MapScreen';
import { ReviewScreen } from './screens/ReviewScreen';
import { SealScreen } from './screens/SealScreen';
import { AiSwitch } from './ui/AiSwitch';
import { Icon, type IconName } from './ui/Icon';

type Route = { page: 'map' } | { page: 'review' } | { page: 'mission'; id: string; stage: Stage };

function parseHash(hash: string): Route {
  const [page, id, stage] = hash.replace(/^#\/?/, '').split('/');
  if (page === 'review') return { page: 'review' };
  if (page === 'm' && id) return { page: 'mission', id: decodeURIComponent(id), stage: STAGES.find((s) => s === stage) ?? 'brief' };
  return { page: 'map' };
}

const go = (path: string): void => { window.location.hash = `#/${path}`; };
const missionPath = (id: string, stage: Stage = 'brief'): string => `m/${encodeURIComponent(id)}/${stage}`;

const STAGE_TABS: readonly { stage: Stage; label: string; icon: IconName }[] = [
  { stage: 'brief', label: 'Meet', icon: 'flag' }, { stage: 'lesson', label: 'Learn', icon: 'puzzle' },
  { stage: 'live', label: 'Talk', icon: 'chat' }, { stage: 'seal', label: 'Finish', icon: 'star' },
];

/** The learner's own missions are never locked. */
const CUSTOM_PREFIX = 'MY-';

/**
 * Opening a mission freezes its content for good, and the server does not check whether it is
 * unlocked. So a typed or old link must be checked here first.
 */
async function canOpen(id: string): Promise<boolean> {
  if (id.startsWith(CUSTOM_PREFIX)) return true;
  const band = BANDS.find((b) => id.startsWith(`${b}-`));
  if (!band) return false;
  for (const track of ['core_sequential', 'revision'] satisfies MissionTrack[]) {
    const row = (await api.listBandMissions(band, track)).find((r) => r.mission_id === id);
    if (row) return row.status !== 'locked';
  }
  return false;
}

export function App() {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  const [board, setBoard] = useState<BoardState | null>(null);
  const [health, setHealth] = useState<HealthState | null>(null);
  const [mission, setMission] = useState<MissionPublic | null>(null);
  const [created, setCreated] = useState(0);
  const [bootError, setBootError] = useState<string | null>(null);
  const [missionError, setMissionError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [creating, setCreating] = useState(false);
  const [quiet, setQuiet] = useState(isMuted);
  const [streak, setStreak] = useState(readStreak);
  const [notice, setNotice] = useState<{ text: string; id: number } | null>(null);

  const toast = useCallback((text: string) => setNotice({ text, id: Date.now() }), []);
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 3800);
    return () => window.clearTimeout(t);
  }, [notice]);

  const noVoice = useCallback(() => toast('This browser has no voice for German. You can still read along.'), [toast]);
  const { speak, stop, speaking } = useSpeech(noVoice);
  const markActive = useCallback(() => setStreak(touchStreak()), []);
  const services = useMemo<AppServices>(() => ({ speak, speaking, stopSpeaking: stop, toast, markActive }), [speak, speaking, stop, toast, markActive]);

  const refreshBoard = useCallback(async () => {
    const [b, h] = await Promise.all([api.getBoard(), api.getHealth()]);
    setBoard(b);
    setHealth(h);
  }, []);
  /** A background refresh. If it fails, the numbers on screen simply stay as they were. */
  const softRefresh = useCallback(() => { refreshBoard().catch(() => undefined); }, [refreshBoard]);

  useEffect(() => {
    setBootError(null);
    refreshBoard().catch((err: unknown) => setBootError(err instanceof Error ? err.message : 'No connection.'));
  }, [refreshBoard, attempt]);

  useEffect(() => {
    const onHash = () => { stop(); setRoute(parseHash(window.location.hash)); };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [stop]);

  const wantedId = route.page === 'mission' ? route.id : null;
  useEffect(() => {
    if (!wantedId || mission?.mission_id === wantedId) return;
    let live = true;
    setMissionError(null);
    (async () => {
      if (!(await canOpen(wantedId))) {
        if (!live) return;
        toast('That mission is still locked. Here’s the map.');
        go('map');
        return;
      }
      const m = await api.openMission(wantedId);
      if (live) setMission(m);
    })().catch((err: unknown) => { if (live) setMissionError(err instanceof Error ? err.message : 'No connection.'); });
    return () => { live = false; };
  }, [wantedId, mission?.mission_id, toast, attempt]);

  const pageKey = route.page === 'mission' ? `${route.id}/${route.stage}` : route.page;
  useEffect(() => { window.scrollTo({ top: 0 }); }, [pageKey]);

  const openMission = (id: string) => go(missionPath(id));
  const shown = route.page === 'mission' && mission?.mission_id === route.id ? mission : null;
  const inLesson = shown !== null && route.page === 'mission' && route.stage === 'lesson';
  const goStage = (stage: Stage) => { if (shown) go(missionPath(shown.mission_id, stage)); };

  function toggleSound() {
    setMuted(!quiet);
    setQuiet(!quiet);
    if (!quiet) stop();
  }

  const failure = bootError ?? (route.page === 'mission' && !shown ? missionError : null);
  const talkTarget = mission?.mission_id ?? board?.recommended_mission_id;

  return (
    <AppContext.Provider value={services}>
      <div className={`app ${inLesson ? 'app-focus' : ''}`}>
        <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to content</a>
        <nav className="nav" aria-label="Main">
          <button type="button" className="logo" onClick={() => go('map')} aria-label="Deutsch, home"><Bruno /><span>Deutsch</span></button>
          <button type="button" className={`nav-link ${route.page === 'map' ? 'is-on' : ''}`} aria-current={route.page === 'map' ? 'page' : undefined} onClick={() => go('map')}><Icon name="map" size={26} /><span>Map</span></button>
          <button type="button" className={`nav-link ${route.page === 'mission' ? 'is-on' : ''}`} aria-current={route.page === 'mission' ? 'page' : undefined} disabled={!talkTarget} onClick={() => { if (talkTarget) openMission(talkTarget); }}><Icon name="chat" size={26} /><span>Mission</span></button>
          <button type="button" className={`nav-link ${route.page === 'review' ? 'is-on' : ''}`} aria-current={route.page === 'review' ? 'page' : undefined} onClick={() => go('review')}><Icon name="cards" size={26} /><span>Review</span></button>
          <button type="button" className="nav-link" onClick={() => setCreating(true)}><Icon name="wand" size={26} /><span>Create</span></button>
        </nav>

        <div className="page">
          <header className="topbar">
            <div className="topbar-title">{shown ? <><b>{cleanTitle(shown.title)}</b><small>{shown.mission_id}</small></> : null}</div>
            <div className="stats">
              <AiSwitch />
              <span className="stat stat-flame" title="Days in a row"><Icon name="flame" /> {streak}<span className="sr"> day streak</span></span>
              <span className="stat stat-bolt" title="Tips to spend"><Icon name="bolt" /> {board?.ledger_summary.tips_balance ?? 0}<span className="sr"> tips</span></span>
              <button type="button" className="icon-btn" aria-pressed={quiet} aria-label={quiet ? 'Turn sound on' : 'Turn sound off'} onClick={toggleSound}><Icon name={quiet ? 'mute' : 'speaker'} /></button>
            </div>
          </header>
          {shown && route.page === 'mission' && !inLesson && (
            <nav className="stages" aria-label="Mission steps">
              {STAGE_TABS.map((t) => <button key={t.stage} type="button" className={route.stage === t.stage ? 'is-on' : ''} aria-current={route.stage === t.stage ? 'step' : undefined} onClick={() => goStage(t.stage)}><Icon name={t.icon} /> {t.label}</button>)}
            </nav>
          )}

          <main id="main" tabIndex={-1}>
            {failure ? (
              <div className="loading">
                <Bruno mood="oops" />
                <h1>I can’t reach the simulator</h1>
                <p>Check that it is running on your computer, then try again. ({failure})</p>
                <button type="button" className="btn btn-sun" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
              </div>
            ) : !board || (route.page === 'mission' && !shown) ? (
              <div className="loading"><Bruno mood="think" /><p>Getting everything ready…</p></div>
            ) : route.page === 'map' ? (
              <MapScreen board={board} created={created} onOpen={openMission} onCoCreate={() => setCreating(true)} />
            ) : route.page === 'review' ? (
              <ReviewScreen board={board} health={health} mission={mission} streak={streak} onReplay={() => { if (mission) openMission(mission.mission_id); }} onNext={() => openMission(board.recommended_mission_id)} />
            ) : shown && route.stage === 'brief' ? (
              <BriefScreen key={shown.mission_id} mission={shown} onGo={goStage} />
            ) : shown && route.stage === 'lesson' ? (
              <LessonScreen key={shown.mission_id} mission={shown} onGo={goStage} />
            ) : shown && route.stage === 'live' ? (
              <LiveScreen key={shown.mission_id} mission={shown} tips={board.ledger_summary.tips_balance} onBoardRefresh={softRefresh} onGo={goStage} />
            ) : shown ? (
              <SealScreen key={shown.mission_id} mission={shown} onPassed={softRefresh} onGo={goStage} onOpen={openMission} onReview={() => go('review')} />
            ) : null}
          </main>
        </div>

        {creating && (
          <CoCreateDialog
            defaultBand={mission?.cefr ?? board?.active_cefr ?? 'A1'}
            onCreated={() => { setCreated((n) => n + 1); softRefresh(); toast('Your new mission is ready. It’s on the map under My missions.'); }}
            onOpen={(id) => { setCreating(false); openMission(id); }}
            onClose={() => setCreating(false)}
          />
        )}
        <div className="toast-zone" aria-live="polite">{notice && <div key={notice.id} className="toast">{notice.text}</div>}</div>
      </div>
    </AppContext.Provider>
  );
}
