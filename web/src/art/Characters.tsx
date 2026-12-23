/** The illustrated cast. Every campaign character has a fixed look; new names get a stable one. */

import type { JSX } from 'react';
import type { NpcGender } from '../lib/api';
import { genderOf } from '../lib/content';

export type Mood =
  | 'neutral' | 'strict' | 'skeptical' | 'warming' | 'sweet' | 'offended' | 'convinced' | 'sad';

type Hair = 'bun' | 'short' | 'bob' | 'curly' | 'bald' | 'long' | 'ponytail' | 'slick' | 'buzz';
type Extra =
  | 'glasses' | 'moustache' | 'beard' | 'conductor' | 'worker' | 'scarf'
  | 'headband' | 'headphones' | 'stethoscope' | 'tie' | 'pearls' | 'lanyard' | 'apron' | 'hood';

interface Look {
  skin: string;
  shade: string;
  hair: Hair;
  hairColor: string;
  top: string;
  topDark: string;
  bg: string;
  extras: readonly Extra[];
}

const CAST: Record<string, Look> = {
  'Frau Weber': { skin: '#FAD3B8', shade: '#EDB594', hair: 'bun', hairColor: '#B9BFD0', top: '#7A5AD6', topDark: '#5F41B8', bg: '#E4DBFF', extras: ['pearls', 'glasses'] },
  'Herr Brandt': { skin: '#F2C19C', shade: '#DDA077', hair: 'short', hairColor: '#5B3A29', top: '#25407A', topDark: '#1A2F5E', bg: '#FFD9D3', extras: ['conductor', 'moustache', 'tie'] },
  'Frau Keller': { skin: '#C98B62', shade: '#AE7049', hair: 'bob', hairColor: '#2B1D1A', top: '#17A398', topDark: '#0F7F77', bg: '#CDF3EC', extras: ['glasses', 'lanyard'] },
  'Lukas Meier': { skin: '#FBD0AE', shade: '#EDB088', hair: 'curly', hairColor: '#C4662B', top: '#3CB65F', topDark: '#2A9449', bg: '#D7F5DB', extras: ['hood'] },
  'Dr. Hoffmann': { skin: '#EFC5A2', shade: '#D9A47C', hair: 'bald', hairColor: '#8D93A6', top: '#FFFFFF', topDark: '#D8E4F0', bg: '#CDEBFF', extras: ['glasses', 'stethoscope'] },
  'Katrin Schulz': { skin: '#FCD9C2', shade: '#F0B899', hair: 'ponytail', hairColor: '#F2B53B', top: '#F2697E', topDark: '#D64D64', bg: '#FFE9BF', extras: ['scarf', 'apron'] },
  'Herr Fischer': { skin: '#8E5A3C', shade: '#74462C', hair: 'slick', hairColor: '#20161A', top: '#33415F', topDark: '#232E47', bg: '#FFE0C2', extras: ['tie', 'glasses'] },
  'Nina Becker': { skin: '#E8B48F', shade: '#D09468', hair: 'long', hairColor: '#4A2440', top: '#FF8A3D', topDark: '#E36D20', bg: '#FFDDEA', extras: ['headphones'] },
  'Herr Wagner': { skin: '#F5C7A5', shade: '#E0A581', hair: 'short', hairColor: '#D5D9E3', top: '#2F7FD1', topDark: '#2164AB', bg: '#D5E9FF', extras: ['worker', 'beard'] },
  'Tobias Richter': { skin: '#B47A52', shade: '#985F3A', hair: 'buzz', hairColor: '#241814', top: '#E9463F', topDark: '#C42F2A', bg: '#DDF7D2', extras: ['headband'] },
};

const SKINS = [['#FAD3B8', '#EDB594'], ['#F2C19C', '#DDA077'], ['#E8B48F', '#D09468'], ['#C98B62', '#AE7049'], ['#8E5A3C', '#74462C']] as const;
const HAIR_COLORS = ['#2B1D1A', '#5B3A29', '#C4662B', '#F2B53B', '#4A2440', '#20161A'] as const;
const TOPS = [
  ['#7A5AD6', '#5F41B8', '#E4DBFF'], ['#17A398', '#0F7F77', '#CDF3EC'], ['#F2697E', '#D64D64', '#FFE1E8'], ['#2F7FD1', '#2164AB', '#D5E9FF'],
  ['#FF8A3D', '#E36D20', '#FFE3CC'], ['#3CB65F', '#2A9449', '#D7F5DB'], ['#33415F', '#232E47', '#FFE0C2'], ['#E9463F', '#C42F2A', '#FFD9D3'],
] as const;
const HAIR_BY_GENDER = { f: ['bob', 'long', 'ponytail', 'bun', 'curly'], m: ['short', 'slick', 'buzz', 'curly', 'bald'] } as const;
const EXTRAS_BY_GENDER = {
  f: [[], ['glasses'], ['pearls'], ['lanyard'], ['scarf'], ['glasses', 'pearls'], ['hood']],
  m: [[], ['beard'], ['glasses'], ['moustache'], ['tie'], ['glasses', 'beard'], ['hood']],
} as const satisfies Record<'f' | 'm', readonly (readonly Extra[])[]>;

/** Main characters are drawn by hand. Everyone else gets a stable look built from their name. */
export function lookFor(name: string, gender?: NpcGender): Look {
  const known = CAST[name];
  if (known) return known;
  let h = 7;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 1000003;
  const take = <T,>(list: readonly T[]): T => {
    const item = list[h % list.length] as T;
    h = Math.floor(h / list.length) + 7919 * (h % 13);
    return item;
  };
  const g = genderOf(name, gender);
  const [skin, shade] = take(SKINS);
  const [top, topDark, bg] = take(TOPS);
  const hair = take<Hair>(HAIR_BY_GENDER[g]);
  const old = hair === 'bun' || hair === 'bald';
  return { skin, shade, top, topDark, bg, hair, hairColor: old ? '#B9BFD0' : take(HAIR_COLORS), extras: take<readonly Extra[]>(EXTRAS_BY_GENDER[g]) };
}

const has = (look: Look, extra: Extra): boolean => look.extras.includes(extra);

function HairBack({ look }: { look: Look }): JSX.Element | null {
  const c = look.hairColor;
  switch (look.hair) {
    case 'bun':
      return <><circle cx="100" cy="24" r="19" fill={c} /><ellipse cx="100" cy="82" rx="52" ry="50" fill={c} /></>;
    case 'bob':
      return <path d="M46 88C40 36 72 24 100 24s60 12 54 64l4 44c-14 8-28 6-34 2H76c-6 4-20 6-34-2Z" fill={c} />;
    case 'long':
      return <path d="M44 90C38 34 72 22 100 22s62 12 56 68l10 74c-20 10-34 6-42-2H76c-8 8-22 12-42 2Z" fill={c} />;
    case 'ponytail':
      return <><path d="M146 58c34 2 40 40 24 74-6 10-18 6-16-4 6-24 2-36-14-44Z" fill={c} /><ellipse cx="100" cy="80" rx="51" ry="50" fill={c} /></>;
    case 'curly':
      return (
        <g fill={c}>
          {[[58, 66, 20], [66, 42, 21], [88, 28, 21], [114, 28, 21], [136, 42, 21], [143, 66, 20], [52, 88, 13], [148, 88, 13]].map(
            ([x, y, r]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />,
          )}
        </g>
      );
    default:
      return null;
  }
}

function HairFront({ look }: { look: Look }): JSX.Element | null {
  const c = look.hairColor;
  switch (look.hair) {
    case 'bun':
      return <path d="M54 82c0-34 22-48 46-48s46 14 46 48c-10-18-24-26-46-26s-36 8-46 26Z" fill={c} />;
    case 'bob':
      return <path d="M54 88c-2-38 20-54 48-54 26 0 46 16 44 54-6-14-12-22-20-26-24 6-48 4-62-2-4 8-8 16-10 28Z" fill={c} />;
    case 'long':
      return <path d="M54 92c-4-40 20-58 46-58s50 18 46 58c-4-18-20-26-44-40-10 18-32 22-48 40Z" fill={c} />;
    case 'ponytail':
      return <path d="M54 84c0-34 22-50 46-50s46 16 46 50c-8-10-22-24-34-28-18 16-42 14-58 28Z" fill={c} />;
    case 'curly':
      return (
        <g fill={c}>
          {[[70, 54, 13], [88, 47, 14], [108, 47, 14], [127, 53, 13]].map(([x, y, r]) => (
            <circle key={x} cx={x} cy={y} r={r} />
          ))}
        </g>
      );
    case 'short':
      return <path d="M53 84c-6-38 20-54 48-54 30 0 52 18 46 54l-7-2c0-12-4-20-10-24-20 4-44 4-60-2-6 6-9 14-10 26Z" fill={c} />;
    case 'slick':
      return <path d="M53 80c-4-36 20-52 50-50 28 2 48 18 44 52l-6-2c-2-14-8-24-20-28-22-4-42 0-54 6-4 6-6 12-8 22Z" fill={c} />;
    case 'buzz':
      return <path d="M54 76c0-32 22-44 46-44s46 12 46 44c-10-14-26-20-46-20s-36 6-46 20Z" fill={c} />;
    case 'bald':
      return <g fill={c}><path d="M50 98c-8-18-4-34 6-40 0 14 0 26-1 40Z" /><path d="M150 98c8-18 4-34-6-40 0 14 0 26 1 40Z" /></g>;
  }
}

interface Face {
  browL: string;
  browR: string;
  mouth: JSX.Element;
  lid?: boolean;
  blush?: boolean;
}

const INK = '#2A2140';
const line = (d: string): JSX.Element => (
  <path d={d} fill="none" stroke={INK} strokeWidth="4.5" strokeLinecap="round" />
);

function faceFor(mood: Mood): Face {
  switch (mood) {
    case 'strict':
      return { browL: 'M70 76l20 7', browR: 'M130 76l-20 7', mouth: line('M88 122h24'), lid: true };
    case 'skeptical':
      return { browL: 'M70 80h20', browR: 'M110 76q10-8 20-3', mouth: line('M88 123q12-5 24 1'), lid: true };
    case 'offended':
      return { browL: 'M68 74l22 11', browR: 'M132 74l-22 11', mouth: line('M86 127q14-13 28 0') };
    case 'sad':
      return { browL: 'M70 82l18-7', browR: 'M130 82l-18-7', mouth: line('M87 127q13-11 26 0') };
    case 'warming':
      return { browL: 'M70 77q10-6 20-1', browR: 'M110 76q10-5 20 1', mouth: line('M84 117q16 14 32 0'), blush: true };
    case 'sweet':
    case 'convinced':
      return {
        browL: 'M69 74q11-9 21-2',
        browR: 'M110 72q10-7 21 2',
        blush: true,
        mouth: (
          <>
            <path d="M80 114h40c0 16-8 24-20 24s-20-8-20-24Z" fill={INK} />
            <path d="M84 114h32v6H84Z" fill="#fff" />
            <path d="M90 134c4-6 16-6 20 0-3 3-6 4-10 4s-7-1-10-4Z" fill="#FF7C88" />
          </>
        ),
      };
    default:
      return { browL: 'M71 78q9-4 18 0', browR: 'M111 78q9-4 18 0', mouth: line('M87 119q13 8 26 0') };
  }
}

interface CharacterProps {
  name: string;
  gender?: NpcGender;
  mood?: Mood;
  talking?: boolean;
  /** Draw a coloured disc behind the character. */
  disc?: boolean;
  className?: string;
}

export function Character({ name, gender, mood = 'neutral', talking = false, disc = false, className }: CharacterProps) {
  const look = lookFor(name, gender);
  const face = faceFor(mood);
  const clip = `disc-${name.replace(/[^a-z]/gi, '')}`;
  const figure = (
    <g className="char-figure">
      <HairBack look={look} />
      {has(look, 'hood') && <ellipse cx="100" cy="160" rx="54" ry="22" fill={look.topDark} />}
      {/* body */}
      <path d="M18 230c0-46 26-70 60-74h44c34 4 60 28 60 74Z" fill={look.top} />
      <path d="M84 132h32v26c0 10-32 10-32 0Z" fill={look.shade} />
      <path d="M78 156q22 20 44 0l6 3q-28 28-56 0Z" fill={look.topDark} />
      {has(look, 'tie') && (
        <>
          <path d="M76 156l24 24 24-24 6 3-18 34H88l-18-34Z" fill="#fff" />
          <path d="M94 176h12l5 40-11 12-11-12Z" fill="#FFC933" />
        </>
      )}
      {has(look, 'pearls') && (
        <g fill="#fff">{[78, 86, 95, 105, 114, 122].map((x, i) => <circle key={x} cx={x} cy={[164, 170, 174, 174, 170, 164][i]} r="4.6" />)}</g>
      )}
      {has(look, 'lanyard') && (
        <><path d="M78 160l22 40 22-40" fill="none" stroke="#FFC933" strokeWidth="5" /><rect x="86" y="196" width="28" height="22" rx="4" fill="#fff" /><rect x="91" y="201" width="9" height="11" rx="2" fill="#9CC9F5" /></>
      )}
      {has(look, 'apron') && <path d="M66 176c20 10 48 10 68 0l8 54H58Z" fill="#fff" />}
      {has(look, 'stethoscope') && (
        <><path d="M76 160c-4 26 8 38 22 40M124 160c4 24-6 38-18 40" fill="none" stroke="#3B4A6B" strokeWidth="5" strokeLinecap="round" /><circle cx="102" cy="204" r="9" fill="#9CB2CC" stroke="#3B4A6B" strokeWidth="4" /></>
      )}
      {has(look, 'hood') && (
        <g stroke="#fff" strokeWidth="4" strokeLinecap="round"><path d="M88 176v20" /><path d="M112 176v20" /></g>
      )}
      {has(look, 'worker') && <g fill={look.topDark}><rect x="60" y="164" width="12" height="66" /><rect x="128" y="164" width="12" height="66" /><rect x="60" y="200" width="80" height="30" rx="6" /></g>}
      {/* head */}
      <circle cx="52" cy="98" r="11" fill={look.shade} />
      <circle cx="148" cy="98" r="11" fill={look.shade} />
      <path d="M54 82c0-32 20-44 46-44s46 12 46 44v18c0 30-22 46-46 46s-46-16-46-46Z" fill={look.skin} />
      {has(look, 'beard') && <path d="M54 102c4 8 14 8 22 6 10-6 38-6 48 0 8 2 18 2 22-6 0 36-22 52-46 52s-46-16-46-52Z" fill={look.hairColor} />}
      {face.blush && <g fill="#FF6F7D" opacity=".32"><circle cx="67" cy="110" r="9" /><circle cx="133" cy="110" r="9" /></g>}
      <g className="char-eyes">
        <ellipse cx="80" cy="94" rx="6" ry="7.5" fill={INK} />
        <ellipse cx="120" cy="94" rx="6" ry="7.5" fill={INK} />
        <circle cx="82" cy="91" r="2.2" fill="#fff" />
        <circle cx="122" cy="91" r="2.2" fill="#fff" />
        {face.lid && <g fill={look.skin}><rect x="71" y="84" width="18" height="6" /><rect x="111" y="84" width="18" height="6" /></g>}
      </g>
      <path d="M100 98q7 10-3 11" fill="none" stroke={look.shade} strokeWidth="4.5" strokeLinecap="round" />
      <HairFront look={look} />
      <g fill="none" stroke={look.hair === 'bun' || look.hair === 'bald' ? '#7C839A' : INK} strokeWidth="5" strokeLinecap="round">
        <path d={face.browL} /><path d={face.browR} />
      </g>
      {talking ? <ellipse className="char-talk" cx="100" cy="122" rx="12" ry="9" fill={INK} /> : face.mouth}
      {has(look, 'moustache') && <path d="M100 109c8-6 22-2 26 8-8 2-20 2-26-3-6 5-18 5-26 3 4-10 18-14 26-8Z" fill={look.hairColor} />}
      {has(look, 'glasses') && (
        <g fill="rgba(255,255,255,.22)" stroke="#39324F" strokeWidth="4"><circle cx="80" cy="94" r="15" /><circle cx="120" cy="94" r="15" /><path d="M95 92q5-4 10 0" fill="none" /></g>
      )}
      {has(look, 'conductor') && (
        <><path d="M46 54c0-26 24-38 54-38s54 12 54 38c-34-8-74-8-108 0Z" fill="#D9342B" /><path d="M46 52c34-9 74-9 108 0v12c-34-8-74-8-108 0Z" fill="#A92019" /><path d="M54 62c30-8 62-8 92 0-12 12-80 12-92 0Z" fill="#2A2140" /><circle cx="100" cy="38" r="8" fill="#FFC933" /></>
      )}
      {has(look, 'worker') && (
        <><path d="M50 58c0-28 22-40 50-40s50 12 50 40Z" fill="#FFC933" /><path d="M44 56h112c4 0 6 10 0 10H44c-6 0-4-10 0-10Z" fill="#E9A400" /></>
      )}
      {has(look, 'scarf') && (
        <><path d="M50 62c4-28 26-40 50-40s46 12 50 40c-30-14-70-14-100 0Z" fill="#fff" /><g fill="#F2697E"><circle cx="76" cy="42" r="4" /><circle cx="100" cy="35" r="4" /><circle cx="124" cy="42" r="4" /></g></>
      )}
      {has(look, 'headband') && <path d="M54 64c30-12 62-12 92 0v12c-30-12-62-12-92 0Z" fill="#fff" />}
      {has(look, 'headphones') && (
        <><path d="M46 92c-4-50 26-70 54-70s58 20 54 70" fill="none" stroke="#2FA8F5" strokeWidth="8" /><rect x="36" y="82" width="18" height="32" rx="9" fill="#1E88E5" /><rect x="146" y="82" width="18" height="32" rx="9" fill="#1E88E5" /></>
      )}
    </g>
  );
  return (
    <svg viewBox={disc ? '0 0 200 200' : '0 0 200 230'} className={className} aria-hidden="true">
      {disc ? (
        <>
          <clipPath id={clip}><circle cx="100" cy="100" r="98" /></clipPath>
          <circle cx="100" cy="100" r="98" fill={look.bg} />
          <g clipPath={`url(#${clip})`}><g transform="translate(6 12) scale(.94)">{figure}</g></g>
        </>
      ) : (
        figure
      )}
    </svg>
  );
}

const MOODS: Record<string, Mood> = {
  strict: 'strict', skeptical: 'skeptical', warming: 'warming',
  sweet: 'sweet', offended: 'offended', convinced: 'convinced',
};

export const moodFrom = (expression: string | undefined): Mood => MOODS[expression ?? ''] ?? 'neutral';
