/** The audience: a feed that keeps moving, a head count, and reactions that fly over the scene. */

import { useEffect, useRef } from 'react';
import type { StreamerMessage } from '../../lib/api';
import { Icon } from '../../ui/Icon';
import { German } from '../../ui/kit';
import { FACES } from './crowd';

const IDLE_MS = 13000;

/** Calls `chat` now and then while the learner is thinking and the tab is in view. */
export function useIdleChatter(active: boolean, chat: () => void): void {
  const latest = useRef(chat);
  latest.current = chat;
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => { if (!document.hidden) latest.current(); }, IDLE_MS);
    return () => window.clearInterval(timer);
  }, [active]);
}

const Face = ({ handle }: { handle: string }) => <span className="viewer-face" aria-hidden="true">{FACES[handle] ?? '🙂'}</span>;

export function ViewerFeed({ feed, watching, onWave }: { feed: StreamerMessage[]; watching: number; onWave: () => void }) {
  return (
    <>
      <div className="watching"><span className="live-dot">LIVE</span><b>{watching.toLocaleString('en-US')}</b> watching
        <button type="button" className="chip" onClick={onWave}><span aria-hidden="true">👋</span> Wave</button>
      </div>
      <ul className="viewers">
        {feed.map((f, i) => (
          <li key={feed.length - i + f.handle + f.message} className={`viewer tone-${f.tone}`}>
            <Face handle={f.handle} />
            <div><b>{f.handle}</b><German text={f.message} />{f.subtitle_en && <small>{f.subtitle_en}</small>}</div>
          </li>
        ))}
      </ul>
    </>
  );
}

/** The newest comment, floating over the scene for a moment. */
export function ScenePop({ line }: { line: StreamerMessage | undefined }) {
  if (!line) return null;
  return (
    <div key={line.handle + line.message} className="scene-pop" aria-hidden="true">
      <Face handle={line.handle} />
      <div><German text={line.message} /><small>{line.subtitle_en}</small></div>
    </div>
  );
}

export type Burst = 'goal' | 'good' | 'okay' | 'bad' | 'hello';
const BITS: Record<Burst, readonly string[]> = {
  goal: ['🎉', '⭐', '❤️', '👏', '🎉', '💛'], good: ['❤️', '👏', '💛', '❤️'], okay: ['👍', '💪', '👍'], bad: ['😬', '🙈', '😬'], hello: ['👋', '❤️', '👋', '😄'],
};

export function FloatingBits({ kind, id }: { kind: Burst; id: number }) {
  const bits = [...BITS[kind], ...BITS[kind]];
  return (
    <div key={id} className="floaters" aria-hidden="true">
      {bits.map((b, i) => <i key={i} style={{ left: `${6 + ((i * 37 + id) % 88)}%`, animationDelay: `${i * 0.11}s` }}>{b}</i>)}
    </div>
  );
}

export function GoalBanner({ goal }: { goal: string }) {
  return <div className="goal-banner" role="status"><Icon name="target" size={26} /><div><b>Goal done!</b><p>{goal}</p></div></div>;
}
