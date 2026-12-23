/** Picture for each word in the campaign. */

import type { JSX } from 'react';
import type { ObjectKey } from '../lib/content';

const ART: Record<ObjectKey, JSX.Element> = {
  kaution: (
    <>
      <path d="M96 38c4-12 16-14 18-10-6 4-6 10-4 16Z" fill="#F2697E" />
      <ellipse cx="60" cy="68" rx="42" ry="33" fill="#FF8FA3" />
      <circle cx="96" cy="60" r="22" fill="#FF8FA3" />
      <path d="M84 40l4-14 14 10Z" fill="#F2697E" />
      <rect x="34" y="92" width="14" height="16" rx="5" fill="#F2697E" /><rect x="74" y="92" width="14" height="16" rx="5" fill="#F2697E" />
      <ellipse cx="110" cy="65" rx="9" ry="11" fill="#F2697E" /><circle cx="108" cy="62" r="2.4" fill="#7E2238" /><circle cx="108" cy="69" r="2.4" fill="#7E2238" />
      <circle cx="93" cy="54" r="4" fill="#2A2140" />
      <path d="M18 62c-10-2-10 12-4 12" fill="none" stroke="#F2697E" strokeWidth="5" strokeLinecap="round" />
      <rect x="44" y="36" width="26" height="6" rx="3" fill="#B93F58" />
      <circle cx="57" cy="22" r="16" fill="#FFC933" /><circle cx="57" cy="22" r="11" fill="#FFDD73" />
      <text x="57" y="28" textAnchor="middle" fontSize="17" fontWeight="800" fill="#B07800">€</text>
    </>
  ),
  fahrkarte: (
    <g transform="rotate(-9 60 60)">
      <path d="M10 34h100v16a10 10 0 0 0 0 20v18H10V70a10 10 0 0 0 0-20Z" fill="#fff" />
      <path d="M10 34h32v54H10V70a10 10 0 0 0 0-20Z" fill="#E5383B" />
      <path d="M42 38v46" stroke="#C9D6E6" strokeWidth="3" strokeDasharray="5 5" />
      <g transform="translate(15 48)"><rect width="21" height="22" rx="5" fill="#fff" /><rect x="3.5" y="4" width="14" height="8" rx="2" fill="#6FC1F7" /><circle cx="6" cy="17" r="2" fill="#E5383B" /><circle cx="15" cy="17" r="2" fill="#E5383B" /></g>
      <rect x="52" y="44" width="48" height="8" rx="4" fill="#25407A" /><rect x="52" y="58" width="32" height="6" rx="3" fill="#A9BDD6" />
      <g fill="#25407A">{[52, 58, 62, 70, 74, 82, 86, 94].map((x, i) => <rect key={x} x={x} y="70" width={i % 2 ? 2 : 4} height="12" />)}</g>
    </g>
  ),
  ausweis: (
    <g transform="rotate(6 60 60)">
      <rect x="10" y="26" width="100" height="70" rx="11" fill="#7CC4F8" /><rect x="10" y="26" width="100" height="20" rx="10" fill="#1E88E5" /><rect x="10" y="38" width="100" height="8" fill="#1E88E5" />
      <rect x="20" y="53" width="32" height="35" rx="6" fill="#fff" /><circle cx="36" cy="66" r="8" fill="#F2B18A" /><path d="M23 88c1-10 6-13 13-13s12 3 13 13Z" fill="#7A5AD6" /><path d="M28 65c0-12 16-12 16 0-4-5-12-5-16 0Z" fill="#5B3A29" />
      <rect x="60" y="56" width="40" height="7" rx="3.5" fill="#fff" /><rect x="60" y="68" width="30" height="6" rx="3" fill="#D8EDFF" /><rect x="60" y="79" width="36" height="6" rx="3" fill="#D8EDFF" />
      <g fill="#FFC933">{[72, 82, 92].map((x) => <circle key={x} cx={x} cy="36" r="3.4" />)}</g>
    </g>
  ),
  broetchen: (
    <>
      <ellipse cx="60" cy="98" rx="46" ry="8" fill="#1F2A56" opacity=".12" />
      <path d="M12 74c0-26 22-42 50-42s46 16 46 40-20 28-48 28-48-4-48-26Z" fill="#D98A36" />
      <path d="M16 68c2-22 22-33 45-33s42 12 43 32c-14 12-72 14-88 1Z" fill="#F2AE55" />
      <path d="M28 58c18-14 46-16 64-4-14 8-48 14-64 4Z" fill="#FFE1A8" />
      <g fill="#FFF3D6"><ellipse cx="36" cy="76" rx="4" ry="2.4" /><ellipse cx="58" cy="82" rx="4" ry="2.4" /><ellipse cx="82" cy="78" rx="4" ry="2.4" /></g>
      <g className="art-steam" fill="none" stroke="#B9CDE2" strokeWidth="5" strokeLinecap="round"><path d="M42 24c-6-6 6-10 0-17" /><path d="M62 22c-6-6 6-10 0-17" /><path d="M82 24c-6-6 6-10 0-17" /></g>
    </>
  ),
  termin: (
    <>
      <rect x="16" y="22" width="88" height="84" rx="14" fill="#fff" /><path d="M16 48V36a14 14 0 0 1 14-14h60a14 14 0 0 1 14 14v12Z" fill="#FF6B57" />
      <rect x="34" y="12" width="9" height="20" rx="4.5" fill="#2A2140" /><rect x="77" y="12" width="9" height="20" rx="4.5" fill="#2A2140" />
      <g fill="#D6E3F0">{[28, 46, 64, 82].flatMap((x) => [56, 72, 88].map((y) => <rect key={`${x}-${y}`} x={x} y={y} width="11" height="10" rx="3" />))}</g>
      <circle cx="70" cy="77" r="15" fill="#FFC933" /><path d="M63 77l5 6 10-11" fill="none" stroke="#2A2140" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  vertrag: (
    <>
      <path d="M24 12h52l22 22v66a8 8 0 0 1-8 8H24a8 8 0 0 1-8-8V20a8 8 0 0 1 8-8Z" fill="#fff" /><path d="M76 12l22 22H82a6 6 0 0 1-6-6Z" fill="#BCD3EA" />
      <rect x="28" y="28" width="34" height="8" rx="4" fill="#8A5CF6" />
      <g fill="#D6E3F0"><rect x="28" y="46" width="56" height="6" rx="3" /><rect x="28" y="58" width="48" height="6" rx="3" /><rect x="28" y="70" width="54" height="6" rx="3" /></g>
      <path d="M28 95c6-12 10 4 16-4s6 6 14-2" fill="none" stroke="#1E88E5" strokeWidth="4" strokeLinecap="round" />
      <g transform="rotate(38 88 82)"><rect x="82" y="46" width="13" height="42" rx="3" fill="#FFC933" /><path d="M82 88h13l-6.5 14Z" fill="#2A2140" /><rect x="82" y="42" width="13" height="9" rx="3" fill="#FF6B57" /></g>
    </>
  ),
  heizung: (
    <>
      <g className="art-steam" fill="none" stroke="#FF8A3D" strokeWidth="6" strokeLinecap="round"><path d="M36 30c-8-7 8-12 0-20" /><path d="M60 30c-8-7 8-12 0-20" /><path d="M84 30c-8-7 8-12 0-20" /></g>
      <rect x="12" y="46" width="96" height="9" rx="4.5" fill="#B8C9DB" /><rect x="12" y="84" width="96" height="9" rx="4.5" fill="#B8C9DB" />
      {[18, 36, 54, 72, 90].map((x) => <g key={x}><rect x={x} y="38" width="13" height="64" rx="6.5" fill="#fff" /><rect x={x + 8} y="42" width="4" height="56" rx="2" fill="#D6E3F0" /></g>)}
      <circle cx="109" cy="89" r="9" fill="#E5383B" /><path d="M109 83v6" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />
    </>
  ),
  paket: (
    <>
      <path d="M60 14l46 22v48l-46 24-46-24V36Z" fill="#D99A5B" /><path d="M60 58l46-22v48l-46 24Z" fill="#BE7C40" /><path d="M60 14l46 22-46 22-46-22Z" fill="#EDB87C" />
      <path d="M37 25l46 22v18l-10 5V52L27 30Z" fill="#FFC933" /><path d="M22 74l18 9v10l-18-9Z" fill="#fff" /><path d="M26 80l10 5" stroke="#2A2140" strokeWidth="2.5" />
    </>
  ),
  erfahrung: (
    <>
      <path d="M42 36V26a8 8 0 0 1 8-8h20a8 8 0 0 1 8 8v10" fill="none" stroke="#5B3A29" strokeWidth="8" />
      <rect x="10" y="34" width="100" height="68" rx="13" fill="#B86B3C" /><path d="M10 47a13 13 0 0 1 13-13h74a13 13 0 0 1 13 13v14c-32 14-68 14-100 0Z" fill="#D5864F" />
      <path d="M60 46l7.6 15.4 17 2.5-12.3 12 2.9 16.9L60 84.8l-15.2 8 2.9-16.9-12.3-12 17-2.5Z" fill="#FFC933" stroke="#fff" strokeWidth="4" strokeLinejoin="round" />
    </>
  ),
  ruhezeit: (
    <>
      <circle cx="60" cy="60" r="50" fill="#3E3A8C" /><path d="M76 20c-22 2-34 18-32 36s18 30 36 27c-8 9-20 13-32 10-20-5-31-24-26-44s29-37 54-29Z" fill="#FFDD73" />
      <g fill="#fff"><circle cx="90" cy="34" r="2.6" /><circle cx="98" cy="58" r="2" /><circle cx="26" cy="38" r="2" /></g>
      <g fill="#fff" fontWeight="800" fontFamily="Fredoka Variable, sans-serif"><text x="70" y="62" fontSize="24">Z</text><text x="88" y="48" fontSize="17">z</text></g>
    </>
  ),
  puenktlich: (
    <>
      <path d="M28 100l-9 11M92 100l9 11" stroke="#2A2140" strokeWidth="8" strokeLinecap="round" />
      <path d="M12 38a19 19 0 0 1 28-24Z" fill="#FF6B57" /><path d="M108 38a19 19 0 0 0-28-24Z" fill="#FF6B57" />
      <circle cx="60" cy="64" r="44" fill="#2FA8F5" /><circle cx="60" cy="64" r="34" fill="#fff" />
      <g stroke="#A9BDD6" strokeWidth="4" strokeLinecap="round"><path d="M60 35v5M60 88v5M31 64h5M84 64h5" /></g>
      <path d="M60 64V44" stroke="#2A2140" strokeWidth="6" strokeLinecap="round" /><path className="art-hand" d="M60 64l15 8" stroke="#FF6B57" strokeWidth="6" strokeLinecap="round" /><circle cx="60" cy="64" r="5" fill="#2A2140" />
    </>
  ),
  book: (
    <>
      <path d="M60 32C46 20 28 18 12 22v70c16-4 34-2 48 10 14-12 32-14 48-10V22c-16-4-34-2-48 10Z" fill="#fff" /><path d="M60 32v70" stroke="#BCD3EA" strokeWidth="4" />
      <path d="M12 22v70c16-4 34-2 48 10V94C46 84 32 82 20 84V21Z" fill="#8A5CF6" /><path d="M108 22v70c-16-4-34-2-48 10V94c14-10 28-12 40-10V21Z" fill="#7343E0" />
      <path d="M86 40l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z" fill="#FFC933" /><g fill="#D6E3F0"><rect x="28" y="40" width="22" height="5" rx="2.5" /><rect x="28" y="52" width="18" height="5" rx="2.5" /></g>
    </>
  ),
};

export function ObjectArt({ name, className, label }: { name: ObjectKey; className?: string; label?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {ART[name]}
    </svg>
  );
}

/** A word's own picture: its emoji when the story gives one, otherwise the drawn object. */
export function Picture({ emoji, name, label }: { emoji: string; name: ObjectKey; label?: string }) {
  if (!emoji) return <ObjectArt name={name} label={label} />;
  return (
    <svg viewBox="0 0 120 120" className="emoji" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <text x="60" y="64" textAnchor="middle" dominantBaseline="central" fontSize="88">{emoji}</text>
    </svg>
  );
}
