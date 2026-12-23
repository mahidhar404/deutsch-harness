import type { JSX } from 'react';

export type IconName =
  | 'map' | 'cards' | 'chat' | 'star' | 'bolt' | 'flame' | 'lock' | 'crown' | 'check' | 'x'
  | 'speaker' | 'slow' | 'mic' | 'send' | 'pin' | 'phone' | 'bulb' | 'arrow' | 'back' | 'redo'
  | 'search' | 'mute' | 'plus' | 'eye' | 'target' | 'book' | 'pencil' | 'ear' | 'puzzle' | 'flag' | 'mask' | 'wand' | 'gear';

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

const ICONS: Record<IconName, JSX.Element> = {
  map: <path {...S} d="M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5L9 4Zm0 0v13.5m6-11V20" />,
  cards: <><rect {...S} x="3" y="7" width="12" height="14" rx="3" /><path {...S} d="M8 3.5h9a4 4 0 0 1 4 4V16" /></>,
  chat: <path {...S} d="M4 5h16v11h-9l-5 4v-4H4Z" />,
  star: <path fill="currentColor" d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.3l-5.9 3.2L7.3 14 2.5 9.4l6.6-.9Z" />,
  bolt: <path fill="currentColor" d="M13.5 2 4.5 13.5H11L9.5 22l9.5-12h-6.8Z" />,
  flame: <path fill="currentColor" d="M12.5 2c.5 4-5.5 6-5.5 12a5.5 5.5 0 0 0 11 .5c.2-3-1.5-4.5-2-7-1 .8-1.5 1.6-1.7 2.8C13.5 8 14 5 12.5 2Z" />,
  lock: <><rect x="4" y="10.5" width="16" height="11" rx="3" fill="currentColor" /><path {...S} d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /></>,
  crown: <path fill="currentColor" d="M3 7.5 7.5 11 12 4l4.5 7L21 7.5 19 19H5Z" />,
  check: <path {...S} strokeWidth={3.4} d="m5 12.5 4.5 4.5L19 7.5" />,
  x: <path {...S} strokeWidth={3} d="m6 6 12 12M18 6 6 18" />,
  speaker: <><path fill="currentColor" d="M3 9v6h4l5.5 4.5v-15L7 9Z" /><path {...S} d="M16 9a4 4 0 0 1 0 6m2.5-9a8 8 0 0 1 0 12" /></>,
  mute: <><path fill="currentColor" d="M3 9v6h4l5.5 4.5v-15L7 9Z" /><path {...S} d="m16 9.5 5 5m0-5-5 5" /></>,
  slow: <><path fill="currentColor" d="M4 15a7 6.5 0 0 1 14 0Z" /><circle cx="20" cy="13" r="2.6" fill="currentColor" /><path {...S} d="M7 16v2.5M15 16v2.5" /></>,
  mic: <><rect x="9" y="2.5" width="6" height="12" rx="3" fill="currentColor" /><path {...S} d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3.5" /></>,
  send: <path fill="currentColor" d="M3 4l18.5 8L3 20l2.5-6.5L14 12l-8.5-1.5Z" />,
  pin: <path fill="currentColor" d="M8 3h8l-1 6 3.5 4H13v7l-1 2-1-2v-7H5.5L9 9Z" />,
  phone: <><rect {...S} x="6" y="2.5" width="12" height="19" rx="3" /><path {...S} d="M11 18.5h2" /></>,
  bulb: <><path fill="currentColor" d="M12 2.5a7 7 0 0 0-4 12.7V17h8v-1.8a7 7 0 0 0-4-12.7Z" /><path {...S} d="M9.5 20.5h5" /></>,
  arrow: <path {...S} strokeWidth={3} d="M4 12h15m-6-6.5 6.5 6.5-6.5 6.5" />,
  back: <path {...S} strokeWidth={3} d="M20 12H5m6-6.5L4.5 12l6.5 6.5" />,
  redo: <path {...S} d="M4.5 12a7.5 7.5 0 1 0 2.5-5.6M4 3.5v5h5" />,
  search: <><circle {...S} cx="10.5" cy="10.5" r="6.5" /><path {...S} d="m15.5 15.5 5 5" /></>,
  plus: <path {...S} strokeWidth={3.2} d="M12 5v14M5 12h14" />,
  eye: <><path {...S} d="M2.5 12c5-8.5 14-8.5 19 0-5 8.5-14 8.5-19 0Z" /><circle cx="12" cy="12" r="3" fill="currentColor" /></>,
  target: <><circle {...S} cx="12" cy="12" r="9" /><circle {...S} cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1.5" fill="currentColor" /></>,
  book: <path {...S} d="M12 6.5C9 4.5 6 4 3 4.5V19c3-.5 6 0 9 2 3-2 6-2.5 9-2V4.5c-3-.5-6 0-9 2Zm0 0V21" />,
  pencil: <path {...S} d="m4 20 1-4.5L16.5 4 20 7.5 8.5 19Zm10-13.5L17.5 10" />,
  ear: <path {...S} d="M7 9.5a5.5 5.5 0 1 1 10 3c-1.5 2-2.5 2.5-2.5 4.5a3.5 3.5 0 0 1-6.5 1.5M10 10a2.5 2.5 0 1 1 4 2l-1.5 1" />,
  puzzle: <path fill="currentColor" d="M4 7h4.5a2.8 2.8 0 1 1 5 0H18v4.5a2.8 2.8 0 1 1 0 5V21H4v-4.5a2.8 2.8 0 1 0 0-5Z" />,
  flag: <path {...S} d="M5.5 21.5V3.5c5-2 8 2.5 13.5 0V14c-5.5 2.5-8.5-2-13.5 0" />,
  mask: <><path {...S} d="M4 5c5 2 11 2 16 0 1 8-2 14-8 15.5C6 19 3 13 4 5Z" /><path {...S} d="M8 10.5h1.5m5 0H16M9 15q3 2 6 0" /></>,
  wand: <><path {...S} strokeWidth={3.2} d="m4 20 10-10" /><path fill="currentColor" d="m17 2 1.3 3.7L22 7l-3.7 1.3L17 12l-1.3-3.7L12 7l3.7-1.3Z" /></>,
  gear: <><circle {...S} cx="12" cy="12" r="3.5" /><path {...S} d="M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.2 2.2m8.4 8.4 2.2 2.2m0-12.8-2.2 2.2m-8.4 8.4-2.2 2.2" /></>,
};

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}
