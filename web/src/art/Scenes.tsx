/** Illustrated places: eighteen situations, each with a window onto one of nine German cities. */

import type { JSX } from 'react';
import type { CityKey, SceneKey } from '../lib/content';

/** Landmark silhouettes drawn in a 160x100 box that sits on the horizon. */
const LANDMARK: Record<CityKey, JSX.Element> = {
  hamburg: (
    <>
      <path d="M6 100V58l18-10 14 8 16-14 18 12 16-8v54Z" fill="#7FB4DC" /><path d="M6 78h82v22H6Z" fill="#B86B4C" />
      <g fill="#fff" opacity=".7">{[14, 28, 42, 56, 70].map((x) => <rect key={x} x={x} y="62" width="7" height="9" rx="2" />)}</g>
      <path d="M100 86h54l-9 14h-38Z" fill="#E5383B" /><rect x="112" y="72" width="26" height="14" fill="#fff" /><rect x="118" y="58" width="8" height="14" fill="#25407A" />
    </>
  ),
  berlin: (
    <>
      <path d="M4 100V66h28v34ZM38 100V54h20v46ZM118 100V60h36v40Z" fill="#9CB6D9" /><path d="M86 100l3-64h4l3 64Z" fill="#7189AF" /><rect x="90" y="2" width="2.5" height="24" fill="#E5383B" /><circle cx="91" cy="33" r="10" fill="#DCE7F5" /><path d="M81 33h20" stroke="#7189AF" strokeWidth="3" />
    </>
  ),
  muenchen: (
    <>
      <path d="M52 100V58h56v42Z" fill="#C9674A" /><path d="M44 66l36-20 36 20Z" fill="#A94F36" />
      {[36, 104].map((x) => <g key={x}><rect x={x} y="32" width="20" height="68" fill="#D97B5B" /><path d={`M${x - 1} 32c0-18 22-18 22 0Z`} fill="#3FA796" /><rect x={x + 9} y="8" width="2.5" height="12" fill="#FFC933" /><rect x={x + 7} y="44" width="6" height="14" rx="3" fill="#8C3E29" /></g>)}
      <path d="M0 100l18-22 14 12 0 10ZM160 100l-20-26-14 26Z" fill="#8DB9A6" />
    </>
  ),
  koeln: (
    <>
      <path d="M44 100V60h72v40Z" fill="#6B7A99" /><path d="M44 60l12-14h48l12 14Z" fill="#55637F" />
      {[40, 90].map((x) => <g key={x}><path d={`M${x} 100V44h30v56Z`} fill="#7D8DAE" /><path d={`M${x} 44l15-42 15 42Z`} fill="#5E6D8C" /><path d={`M${x + 10} 72v-12a5 5 0 0 1 10 0v12Z`} fill="#FFDD73" /></g>)}
      <circle cx="80" cy="66" r="7" fill="#FFDD73" />
    </>
  ),
  frankfurt: (
    <>
      <path d="M6 100V56h22v44Z" fill="#8FB3DC" /><path d="M34 100V26l12-10 12 10v74Z" fill="#5F8FC7" /><path d="M64 100V42h20v58Z" fill="#A8C6E8" /><path d="M90 100V12h22v88Z" fill="#4A78B0" /><rect x="100" y="0" width="2.5" height="14" fill="#E5383B" /><path d="M118 100V48l28-10v62Z" fill="#7FA6D6" />
      <g fill="#fff" opacity=".6">{[24, 38, 52, 66, 80].flatMap((y) => [94, 103].map((x) => <rect key={`${x}-${y}`} x={x} y={y} width="5" height="6" />))}</g>
    </>
  ),
  stuttgart: (
    <>
      <path d="M0 100c20-34 60-44 90-26s50 6 70 0v26Z" fill="#6FBF73" /><path d="M0 100c30-18 90-20 160 0Z" fill="#54A65A" /><path d="M96 78l3-54h4l3 54Z" fill="#C5CFDE" /><path d="M88 22h26l-4 12H92Z" fill="#7D8DAE" /><rect x="100" y="0" width="2.5" height="22" fill="#E5383B" />
      <g stroke="#3F8A47" strokeWidth="3">{[16, 28, 40, 52].map((x) => <path key={x} d={`M${x} 90v-10`} />)}</g>
    </>
  ),
  leipzig: (
    <>
      <path d="M36 100l10-38h68l10 38Z" fill="#8E8FA8" /><path d="M54 62V34h52v28Z" fill="#A5A7BF" /><path d="M54 34c0-28 52-28 52 0Z" fill="#7B7D98" /><path d="M72 100V80a8 8 0 0 1 16 0v20Z" fill="#4D4F6B" /><g fill="#6A6C88">{[60, 74, 88].map((x) => <rect key={x} x={x} y="42" width="7" height="14" rx="3.5" />)}</g>
      <path d="M0 100c8-16 24-16 32 0ZM128 100c8-16 24-16 32 0Z" fill="#6FBF73" />
    </>
  ),
  dresden: (
    <>
      <path d="M44 100V62h72v38Z" fill="#EBCB95" /><path d="M48 62c0-46 64-46 64 0Z" fill="#D9AE6C" /><rect x="72" y="8" width="16" height="16" rx="3" fill="#EBCB95" /><path d="M72 8c0-10 16-10 16 0Z" fill="#B98842" /><rect x="79" y="-6" width="2.5" height="10" fill="#FFC933" />
      {[36, 108].map((x) => <g key={x}><rect x={x} y="50" width="16" height="50" fill="#E0BB7F" /><path d={`M${x} 50l8-16 8 16Z`} fill="#B98842" /></g>)}<path d="M72 100V82a8 8 0 0 1 16 0v18Z" fill="#8C6330" />
    </>
  ),
  bremen: (
    <>
      <path d="M14 100V60l12-6 0-10 14-12 14 12v10l12 6v40Z" fill="#C96B4B" /><g fill="#FFDD73"><rect x="24" y="66" width="8" height="12" rx="2" /><rect x="48" y="66" width="8" height="12" rx="2" /></g>
      <g transform="translate(84 0)"><path d="M6 100V76h52l8-14 8 4-6 18-6 2v14h-8V88H18v12Z" fill="#8D7F78" /><path d="M16 76V62h32l6-8 6 4-6 12-4 2v4Z" fill="#B58455" /><path d="M24 62c0-14 14-16 22-10l4-6 4 6-2 10Z" fill="#5C6479" /><path d="M32 46c-2-12 10-16 14-10l6-4-2 8c2 6-6 10-10 8Z" fill="#E5383B" /><path d="M44 34l3-7 4 6Z" fill="#FFC933" /></g>
    </>
  ),
};

/** City view that fills a 160x120 box: sky, sun, clouds, and a landmark. */
export function CityView({ city }: { city: CityKey | null }) {
  return (
    <>
      <rect width="160" height="120" fill="#BFE6FF" /><circle cx="132" cy="24" r="13" fill="#FFDD73" />
      <g className="art-cloud" fill="#fff" opacity=".9"><ellipse cx="34" cy="24" rx="18" ry="7" /><ellipse cx="44" cy="19" rx="11" ry="7" /></g>
      <g transform="translate(0 14)">{city ? LANDMARK[city] : <path d="M8 100V70l16-14 16 14v30ZM46 100V60l18-16 18 16v40ZM88 100V72l14-12 14 12v28ZM122 100V62l16-14 16 14v38Z" fill="#F08A6B" />}</g>
      <rect y="112" width="160" height="8" fill="#7CCB82" />
    </>
  );
}

export function CityBadge({ city, className }: { city: CityKey | null; className?: string }) {
  return (
    <svg viewBox="0 0 160 120" className={className} aria-hidden="true" preserveAspectRatio="xMidYMax slice"><CityView city={city} /></svg>
  );
}

const Window = ({ x, y, city, w = 160 }: { x: number; y: number; city: CityKey | null; w?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${w / 160})`}>
    <rect x="-9" y="-9" width="178" height="138" rx="10" fill="#fff" />
    <svg width="160" height="120" viewBox="0 0 160 120"><CityView city={city} /></svg>
    <path d="M80 0v120" stroke="#fff" strokeWidth="6" />
    <rect x="-16" y="126" width="192" height="11" rx="5" fill="#E6EEF7" />
  </g>
);

const Plant = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M0 0C-26-14-24-44-20-52-6-42 0-24 0 0ZM0 0c26-14 24-44 20-52C6-42 0-24 0 0ZM0 2c-8-26-4-54 0-66 6 14 8 42 0 66Z" fill="#2FA866" /><path d="M-18 0h36l-5 32h-26Z" fill="#FF8A5C" />
  </g>
);

const Lamp = ({ x, color }: { x: number; color: string }) => (
  <g><path d={`M${x} 0v34`} stroke="#2A2140" strokeWidth="3" /><path d={`M${x - 26} 58c0-32 52-32 52 0Z`} fill={color} /><ellipse cx={x} cy="59" rx="12" ry="5" fill="#FFF3C4" /></g>
);

const Counter = ({ color, dark, top = '#fff' }: { color: string; dark: string; top?: string }) => (
  <g><rect x="0" y="214" width="560" height="86" fill={color} /><rect x="0" y="204" width="560" height="16" fill={top} /><g fill={dark}>{[40, 180, 320, 460].map((x) => <rect key={x} x={x} y="234" width="70" height="50" rx="8" />)}</g></g>
);

/** Backdrops share a 560x300 canvas. The centre is left clear for the character. */
const SCENE: Record<SceneKey, (city: CityKey | null) => JSX.Element> = {
  flat: (c) => (
    <>
      <rect width="560" height="300" fill="#FFE3B8" /><rect y="236" width="560" height="64" fill="#D99A5B" /><path d="M0 256h560M0 278h560" stroke="#C58546" strokeWidth="3" />
      <Window x={46} y={42} city={c} w={150} /><Lamp x={280} color="#FF6B57" />
      <rect x="396" y="150" width="150" height="70" rx="22" fill="#2FA8F5" /><rect x="384" y="184" width="176" height="52" rx="18" fill="#1E88E5" /><rect x="410" y="168" width="44" height="36" rx="10" fill="#FFC933" transform="rotate(-8 432 186)" />
      <rect x="420" y="52" width="58" height="66" rx="6" fill="#fff" /><rect x="428" y="60" width="42" height="50" fill="#FFB3C1" /><circle cx="449" cy="82" r="11" fill="#E8437A" /><rect x="490" y="70" width="42" height="48" rx="6" fill="#fff" /><path d="M496 112l12-20 9 10 7-10 4 20Z" fill="#3CB65F" />
      <Plant x={236} y={208} />
    </>
  ),
  train: (c) => (
    <>
      <rect width="560" height="300" fill="#E9F1F8" /><rect y="0" width="560" height="26" fill="#C9D8E8" /><rect y="190" width="560" height="110" fill="#D5E1EE" /><rect y="190" width="560" height="10" fill="#E5383B" />
      <g className="art-train"><Window x={34} y={48} city={c} w={146} /><Window x={380} y={48} city={null} w={146} /></g>
      <path d="M204 22v28M356 22v28" stroke="#8FA5BE" strokeWidth="5" /><circle cx="204" cy="60" r="12" fill="none" stroke="#FFC933" strokeWidth="6" /><circle cx="356" cy="60" r="12" fill="none" stroke="#FFC933" strokeWidth="6" />
      <g><rect x="20" y="186" width="96" height="114" rx="20" fill="#25407A" /><rect x="34" y="178" width="68" height="30" rx="12" fill="#3B5FA8" /><rect x="444" y="186" width="96" height="114" rx="20" fill="#25407A" /><rect x="458" y="178" width="68" height="30" rx="12" fill="#3B5FA8" /></g>
    </>
  ),
  office: (c) => (
    <>
      <rect width="560" height="300" fill="#D8F3EC" /><Window x={40} y={40} city={c} w={140} />
      <rect x="392" y="36" width="130" height="50" rx="10" fill="#1F2A56" /><text x="457" y="70" textAnchor="middle" fontSize="27" fontWeight="800" fill="#FFC933">A 042</text>
      <g><rect x="396" y="104" width="122" height="92" rx="6" fill="#9FB5C9" /><g fill="#C8D7E5"><rect x="403" y="110" width="108" height="36" rx="4" /><rect x="403" y="152" width="108" height="36" rx="4" /></g><g fill="#fff"><rect x="446" y="122" width="22" height="7" rx="3" /><rect x="446" y="164" width="22" height="7" rx="3" /></g></g>
      <Counter color="#17A398" dark="#0F7F77" /><g fill="#fff"><rect x="70" y="180" width="60" height="7" rx="3" /><rect x="66" y="188" width="64" height="7" rx="3" /><rect x="72" y="196" width="58" height="8" rx="3" /></g>
    </>
  ),
  bakery: (c) => (
    <>
      <rect width="560" height="300" fill="#FFF0CC" /><g>{Array.from({ length: 14 }, (_, i) => <path key={i} d={`M${i * 40} 0h40v26a20 20 0 0 1-40 0Z`} fill={i % 2 ? '#fff' : '#FF6B57'} />)}</g>
      <Window x={34} y={70} city={c} w={130} />
      <g fill="#B86B3C"><rect x="372" y="104" width="166" height="9" rx="4" /><rect x="372" y="158" width="166" height="9" rx="4" /></g>
      <g fill="#E9A24B">{[394, 438, 482, 520].map((x) => <ellipse key={x} cx={x} cy="94" rx="19" ry="11" />)}</g><g fill="none" stroke="#B86B3C" strokeWidth="8">{[400, 452, 504].map((x) => <path key={x} d={`M${x - 14} 142c-6-18 14-20 14-4 0-16 20-14 14 4-6 12-22 12-28 0Z`} />)}</g>
      <Counter color="#FFC76B" dark="#F2AE40" top="#B86B3C" /><g><rect x="60" y="176" width="96" height="30" rx="8" fill="#D7F0FF" opacity=".9" /><g fill="#D98A36"><ellipse cx="84" cy="196" rx="14" ry="8" /><ellipse cx="112" cy="196" rx="14" ry="8" /><ellipse cx="136" cy="197" rx="12" ry="7" /></g></g>
    </>
  ),
  clinic: (c) => (
    <>
      <rect width="560" height="300" fill="#DDF3FF" /><rect y="230" width="560" height="70" fill="#B6DDF2" /><Window x={40} y={44} city={c} w={144} />
      <rect x="400" y="34" width="64" height="64" rx="16" fill="#fff" /><path d="M424 46h16v12h12v16h-12v12h-16V74h-12V58h12Z" fill="#E5383B" />
      <g><rect x="484" y="40" width="48" height="104" rx="8" fill="#fff" /><g fill="#1F2A56" fontWeight="800" textAnchor="middle"><text x="508" y="70" fontSize="24">E</text><text x="508" y="94" fontSize="17">F P</text><text x="508" y="114" fontSize="12">T O Z</text><text x="508" y="130" fontSize="8">L P E D</text></g></g>
      <g><rect x="392" y="176" width="160" height="26" rx="13" fill="#17A398" /><rect x="402" y="200" width="140" height="12" fill="#fff" /><path d="M414 212v50M530 212v50" stroke="#7E97AF" strokeWidth="8" /></g><Plant x={234} y={206} s={0.9} />
    </>
  ),
  bank: (c) => (
    <>
      <rect width="560" height="300" fill="#FFE1CF" /><Window x={40} y={42} city={c} w={140} />
      <g fill="#fff"><rect x="196" y="0" width="22" height="210" /><rect x="342" y="0" width="22" height="210" /></g><g fill="#F6C3A3"><rect x="188" y="0" width="38" height="14" rx="5" /><rect x="334" y="0" width="38" height="14" rx="5" /></g>
      <circle cx="456" cy="104" r="56" fill="#7D8DAE" /><circle cx="456" cy="104" r="44" fill="#A9B8D3" /><g stroke="#55637F" strokeWidth="8" strokeLinecap="round"><path d="M456 78v52M430 104h52" /></g><circle cx="456" cy="104" r="13" fill="#FFC933" />
      <Counter color="#E5553F" dark="#C43F2B" /><g fill="#FFC933">{[0, 1, 2, 3].map((i) => <rect key={i} x="74" y={196 - i * 9} width="38" height="8" rx="4" />)}{[0, 1].map((i) => <rect key={i} x="118" y={196 - i * 9} width="38" height="8" rx="4" />)}</g>
    </>
  ),
  heating: (c) => (
    <>
      <rect width="560" height="300" fill="#D4E8FF" /><rect y="238" width="560" height="62" fill="#A9784F" /><path d="M0 260h560" stroke="#8F623C" strokeWidth="3" /><Window x={40} y={36} city={c} w={150} />
      <g fill="#fff" className="art-snow">{[[66, 60], [100, 90], [140, 56], [168, 104], [84, 118]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="4" />)}</g>
      <g transform="translate(386 134)"><rect x="0" y="14" width="150" height="10" rx="5" fill="#B8C9DB" /><rect x="0" y="76" width="150" height="10" rx="5" fill="#B8C9DB" />{[8, 34, 60, 86, 112].map((x) => <rect key={x} x={x} y="0" width="20" height="104" rx="10" fill="#fff" />)}<circle cx="152" cy="80" r="12" fill="#2FA8F5" /></g>
      <g transform="translate(396 60)"><rect width="120" height="42" rx="10" fill="#fff" /><path d="M20 21h36" stroke="#2FA8F5" strokeWidth="6" strokeLinecap="round" /><text x="86" y="29" textAnchor="middle" fontSize="22" fontWeight="800" fill="#1E88E5">9°</text></g>
      <g transform="translate(214 220)"><rect width="66" height="34" rx="6" fill="#E5383B" /><path d="M20 0v-9h26v9" fill="none" stroke="#7C1E1A" strokeWidth="6" /></g>
    </>
  ),
  post: (c) => (
    <>
      <rect width="560" height="300" fill="#FFF3B8" /><Window x={36} y={44} city={c} w={140} />
      <g fill="#C8893F"><rect x="376" y="96" width="166" height="9" rx="4" /><rect x="376" y="158" width="166" height="9" rx="4" /></g>
      <g><rect x="386" y="52" width="50" height="44" rx="5" fill="#D99A5B" /><rect x="407" y="52" width="9" height="44" fill="#FFC933" /><rect x="444" y="66" width="38" height="30" rx="5" fill="#C98548" /><rect x="490" y="44" width="42" height="52" rx="5" fill="#E8B27A" /><path d="M490 66h42" stroke="#E5383B" strokeWidth="6" /><rect x="392" y="122" width="66" height="36" rx="5" fill="#E8B27A" /><rect x="466" y="116" width="50" height="42" rx="5" fill="#D99A5B" /></g>
      <g transform="translate(216 22)"><rect width="128" height="38" rx="19" fill="#1F2A56" /><path d="M20 12h26v16H20Zl13 10 13-10" fill="#fff" stroke="#1F2A56" strokeWidth="2.5" /><text x="86" y="27" textAnchor="middle" fontSize="20" fontWeight="800" fill="#FFC933">Post</text></g>
      <Counter color="#FFC933" dark="#EBAE0C" top="#1F2A56" />
    </>
  ),
  interview: (c) => (
    <>
      <rect width="560" height="300" fill="#EADFFF" /><rect y="244" width="560" height="56" fill="#C6B2F2" /><Window x={36} y={36} city={c} w={156} />
      <g><rect x="386" y="36" width="150" height="104" rx="10" fill="#fff" /><path d="M406 116l28-28 24 14 40-44" fill="none" stroke="#3CB65F" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" /><circle cx="498" cy="58" r="9" fill="#FFC933" /></g>
      <rect x="0" y="222" width="560" height="16" fill="#fff" /><path d="M40 238v62M520 238v62" stroke="#A78BE0" strokeWidth="14" />
      <g><rect x="410" y="178" width="78" height="46" rx="6" fill="#33415F" /><rect x="398" y="218" width="102" height="8" rx="4" fill="#8FA5BE" /></g><g><path d="M74 196h34v20a8 8 0 0 1-8 8H82a8 8 0 0 1-8-8Z" fill="#FF6B57" /><path d="M108 200c14-2 14 16 0 14" fill="none" stroke="#FF6B57" strokeWidth="5" /></g>
    </>
  ),
  hallway: (c) => (
    <>
      <rect width="560" height="300" fill="#4B479E" /><rect y="246" width="560" height="54" fill="#36327C" /><Window x={34} y={40} city={c} w={130} /><rect x="34" y="40" width="130" height="97" fill="#1F1B5A" opacity=".5" /><path d="M146 52a14 14 0 1 0 6 20 12 12 0 0 1-6-20Z" fill="#FFDD73" />
      <g><rect x="398" y="62" width="112" height="184" rx="10" fill="#FF8A5C" /><rect x="412" y="80" width="84" height="62" rx="7" fill="#E76F41" /><rect x="412" y="156" width="84" height="72" rx="7" fill="#E76F41" /><circle cx="408" cy="152" r="7" fill="#FFC933" /><circle cx="454" cy="70" r="4" fill="#FFF3C4" /></g>
      <rect x="196" y="238" width="170" height="14" rx="7" fill="#E8437A" /><Lamp x={280} color="#FFC933" /><g fill="#fff" fontWeight="800"><text x="356" y="92" fontSize="26">Z</text><text x="376" y="70" fontSize="18">z</text></g>
    </>
  ),
  street: (c) => (
    <>
      <rect width="560" height="300" fill="#BFE6FF" /><circle cx="486" cy="54" r="28" fill="#FFDD73" /><g className="art-cloud" fill="#fff"><ellipse cx="120" cy="52" rx="46" ry="16" /><ellipse cx="146" cy="40" rx="26" ry="16" /></g>
      <g transform="translate(200 90) scale(1.05)">{c ? LANDMARK[c] : null}</g>
      {[[0, '#FF8A5C'], [84, '#FFC933'], [392, '#7CC4F8'], [476, '#F2697E']].map(([x, f]) => <g key={x} transform={`translate(${x} 0)`}><path d="M0 240V130l42-36 42 36v110Z" fill={f as string} /><path d="M-4 134l46-42 46 42" fill="none" stroke="#8C3E29" strokeWidth="9" /><g fill="#fff"><rect x="14" y="144" width="20" height="24" rx="4" /><rect x="50" y="144" width="20" height="24" rx="4" /></g><rect x="30" y="194" width="24" height="46" rx="5" fill="#5B3A29" /></g>)}
      <rect y="238" width="560" height="62" fill="#8FA5BE" /><path d="M0 268h560" stroke="#fff" strokeWidth="5" strokeDasharray="28 20" />
    </>
  ),
  airport: (c) => (
    <>
      <rect width="560" height="300" fill="#D7ECFB" /><rect y="240" width="560" height="60" fill="#B7C9DC" /><path d="M0 262h560" stroke="#CFDDEA" strokeWidth="4" />
      <g fill="#fff"><rect x="18" y="36" width="190" height="118" rx="10" /><rect x="352" y="96" width="190" height="66" rx="10" /></g><svg x="26" y="44" width="174" height="102" viewBox="0 0 160 120" preserveAspectRatio="xMidYMid slice"><CityView city={c} /></svg>
      <path d="M60 92l54-14c8-2 12 4 4 8l-24 10-14 18-8 1 6-16-16 4-8 8-6 0 4-12Z" fill="#fff" stroke="#8FA5BE" strokeWidth="2" /><path d="M113 34v122" stroke="#fff" strokeWidth="6" />
      <g transform="translate(352 26)"><rect width="190" height="58" rx="10" fill="#1F2A56" /><g fill="#FFC933">{[12, 28, 44].map((y) => <g key={y}><rect x="14" y={y - 3} width="42" height="7" rx="3" /><rect x="66" y={y - 3} width="62" height="7" rx="3" opacity=".7" /><rect x="142" y={y - 3} width="34" height="7" rx="3" fill="#7BE08F" /></g>)}</g></g>
      <g><rect x="0" y="206" width="216" height="22" rx="11" fill="#33415F" /><rect x="344" y="206" width="216" height="22" rx="11" fill="#33415F" /><g fill="#7D8DAE">{[20, 56, 92, 128, 164, 364, 400, 436, 472, 508].map((x) => <rect key={x} x={x} y="212" width="22" height="10" rx="4" />)}</g></g>
      <g><rect x="34" y="164" width="60" height="44" rx="8" fill="#E5383B" /><path d="M54 164v-10h20v10" fill="none" stroke="#7C1E1A" strokeWidth="5" /><rect x="456" y="160" width="48" height="48" rx="8" fill="#17A398" /><path d="M470 160v-12h20v12" fill="none" stroke="#0B6F67" strokeWidth="5" /></g>
    </>
  ),
  shop: (c) => (
    <>
      <rect width="560" height="300" fill="#FFF3D6" /><Window x={36} y={34} city={c} w={120} />
      {[0, 1].map((n) => <g key={n} transform={`translate(${n ? 372 : 20} ${n ? 36 : 148})`}><g fill="#C8893F"><rect y="44" width="172" height="8" rx="4" />{n === 1 && <><rect y="96" width="172" height="8" rx="4" /><rect y="148" width="172" height="8" rx="4" /></>}</g>
        <g>{['#E5383B', '#3CB65F', '#FFC933', '#2FA8F5', '#FF8A3D'].map((f, i) => <g key={f} transform={`translate(${6 + i * 33} 0)`}><rect y="10" width="24" height="34" rx="5" fill={f} /><rect y="20" width="24" height="10" fill="#fff" opacity=".8" />{n === 1 && <><circle cx="12" cy="82" r="13" fill={['#F2697E', '#FFC933', '#8CC63F', '#FF8A3D', '#E5383B'][i]} /><rect x="2" y="112" width="20" height="36" rx="8" fill={['#2FA8F5', '#fff', '#9A6BF5', '#17A398', '#FFC933'][i]} /></>}</g>)}</g></g>)}
      <Counter color="#3CB65F" dark="#2A9449" top="#FFFFFF" />
    </>
  ),
  cafe: (c) => (
    <>
      <rect width="560" height="300" fill="#FFE8D2" /><rect y="236" width="560" height="64" fill="#A9704A" /><path d="M0 258h560" stroke="#8F5B39" strokeWidth="3" /><Window x={36} y={46} city={c} w={150} /><Lamp x={236} color="#17A398" /><Lamp x={324} color="#17A398" />
      <g transform="translate(384 34)"><rect width="150" height="92" rx="8" fill="#33415F" stroke="#C8893F" strokeWidth="8" /><g stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity=".85"><path d="M22 26h54M22 46h70M22 66h46" /><path d="M118 26h12M118 46h12M118 66h12" stroke="#FFC933" /></g></g>
      {[70, 456].map((x) => <g key={x}><ellipse cx={x} cy="212" rx="66" ry="14" fill="#fff" /><path d={`M${x} 222v58M${x - 28} 284h56`} stroke="#5B3A29" strokeWidth="9" strokeLinecap="round" /><path d={`M${x - 24} 184h30v14a10 10 0 0 1-10 10h-10a10 10 0 0 1-10-10Z`} fill="#FF6B57" /><path className="art-steam" d={`M${x - 16} 176q5-7 0-14M${x - 4} 176q5-7 0-14`} fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" /><path d={`M${x + 18} 206l10-18 22 6 2 12Z`} fill="#FFDD73" /></g>)}
    </>
  ),
  harbour: (c) => (
    <>
      <rect width="560" height="300" fill="#BFE6FF" /><circle cx="86" cy="60" r="28" fill="#FFDD73" /><g className="art-cloud" fill="#fff"><ellipse cx="420" cy="46" rx="46" ry="15" /><ellipse cx="446" cy="36" rx="26" ry="15" /></g>
      <g transform="translate(196 60) scale(1.1)">{c ? LANDMARK[c] : null}</g><path d="M0 170q20-12 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0V300H0Z" fill="#2FA8F5" /><path d="M0 204q20-12 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0V300H0Z" fill="#1E88E5" />
      <g transform="translate(20 104)"><path d="M0 60h166l-22 40H24Z" fill="#E5383B" /><rect x="28" y="28" width="96" height="32" rx="5" fill="#fff" /><rect x="52" y="4" width="50" height="26" rx="5" fill="#25407A" /><g fill="#6FC1F7">{[38, 62, 86].map((x) => <rect key={x} x={x} y="36" width="16" height="13" rx="4" />)}</g></g>
      <g transform="translate(410 88)"><path d="M50 0v84" stroke="#5B3A29" strokeWidth="6" /><path d="M54 6l50 62H54Z" fill="#fff" /><path d="M46 20L10 68h36Z" fill="#FFC933" /><path d="M0 80h116l-18 28H20Z" fill="#8C5A3C" /></g>
      <path d="M0 262h560v38H0Z" fill="#B8814F" /><path d="M70 262v38M150 262v38M230 262v38M310 262v38M390 262v38M470 262v38" stroke="#8F623C" strokeWidth="4" />
    </>
  ),
  workshop: (c) => (
    <>
      <rect width="560" height="300" fill="#DCE4EE" /><rect y="244" width="560" height="56" fill="#9AA9BD" /><Window x={36} y={40} city={c} w={140} />
      <g transform="translate(372 34)"><rect width="168" height="106" rx="8" fill="#C8A06A" /><g fill="#33415F"><path d="M22 18h12v52H22Z" /><path d="M14 18h28v14H14Z" /><circle cx="70" cy="28" r="12" /><path d="M66 34h8v44h-8Z" /></g><path d="M100 20l34 34M134 20l-34 34" stroke="#E5383B" strokeWidth="8" strokeLinecap="round" /><circle cx="118" cy="82" r="13" fill="none" stroke="#FFC933" strokeWidth="6" /></g>
      <g transform="translate(24 172)" fill="none" strokeLinecap="round"><circle cx="36" cy="66" r="32" stroke="#2A2140" strokeWidth="7" /><circle cx="142" cy="66" r="32" stroke="#2A2140" strokeWidth="7" /><path d="M36 66l34-46h52L86 66ZM70 20L86 66M122 20l20 46M116 6h20M60 12h20" stroke="#E5383B" strokeWidth="7" /></g>
      <g><rect x="372" y="196" width="176" height="14" rx="5" fill="#8F623C" /><path d="M388 210v66M532 210v66" stroke="#8F623C" strokeWidth="12" /><rect x="398" y="166" width="58" height="30" rx="6" fill="#E5383B" /><path d="M416 166v-9h22v9" fill="none" stroke="#7C1E1A" strokeWidth="5" /><rect x="480" y="172" width="42" height="24" rx="5" fill="#2FA8F5" /></g>
    </>
  ),
  park: (c) => (
    <>
      <rect width="560" height="300" fill="#C8EBFF" /><circle cx="470" cy="52" r="28" fill="#FFDD73" /><g className="art-cloud" fill="#fff"><ellipse cx="130" cy="46" rx="46" ry="15" /><ellipse cx="156" cy="36" rx="26" ry="15" /></g>
      <g transform="translate(200 72) scale(1.05)">{c ? LANDMARK[c] : null}</g><path d="M0 190c90-34 190-26 280-6s200 16 280-14v130H0Z" fill="#7CCB82" /><path d="M0 236c120-26 380-26 560 0v64H0Z" fill="#54A65A" />
      {[[60, 1], [506, 1.1], [132, 0.7]].map(([x, k]) => <g key={x} transform={`translate(${x} 208) scale(${k})`}><rect x="-8" y="-40" width="16" height="44" rx="5" fill="#8C5A3C" /><circle cx="-24" cy="-62" r="30" fill="#2FA866" /><circle cx="24" cy="-62" r="30" fill="#2FA866" /><circle cy="-88" r="34" fill="#3CB65F" /></g>)}
      <g transform="translate(388 196)"><rect width="106" height="10" rx="5" fill="#B86B3C" /><rect y="-18" width="106" height="10" rx="5" fill="#B86B3C" /><path d="M12 8v26M94 8v26" stroke="#33415F" strokeWidth="7" /></g>
      <g>{[[40, '#F2697E'], [96, '#FFC933'], [150, '#fff'], [420, '#FFC933'], [470, '#F2697E'], [530, '#fff']].map(([x, f]) => <circle key={x} cx={x} cy="270" r="7" fill={f as string} />)}</g>
    </>
  ),
  hall: (c) => (
    <>
      <rect width="560" height="300" fill="#F1E3FF" /><rect y="244" width="560" height="56" fill="#B98C6A" /><Window x={36} y={34} city={c} w={112} />
      {[178, 360].map((x) => <g key={x} fill="#fff"><rect x={x} y="24" width="22" height="212" /><rect x={x - 8} y="12" width="38" height="14" rx="4" fill="#DCC6F5" /><rect x={x - 8} y="232" width="38" height="14" rx="4" fill="#DCC6F5" /></g>)}
      <g transform="translate(410 34)"><rect width="126" height="92" rx="6" fill="#C8893F" /><rect x="9" y="9" width="108" height="74" fill="#BFE6FF" /><path d="M9 83l34-40 22 22 18-16 34 34Z" fill="#54A65A" /><circle cx="94" cy="28" r="9" fill="#FFC933" /></g>
      <g transform="translate(22 148)">{['#E5383B', '#25407A', '#3CB65F', '#FFC933', '#7A5AD6', '#17A398', '#FF8A3D', '#33415F'].map((f, i) => <rect key={f} x={i * 17} y={(i % 3) * 5} width="14" height={74 - (i % 3) * 5} rx="3" fill={f} />)}<rect x="-6" y="74" width="148" height="10" rx="4" fill="#8F5B39" /></g>
      <g transform="translate(424 150)"><path d="M0 84h100l-10-18H10Z" fill="#8F5B39" /><path d="M20 66l8-40h44l8 40Z" fill="#fff" /><circle cx="50" cy="16" r="16" fill="#E8DFF5" /></g>
    </>
  ),
};

export function SceneArt({ scene, city, className }: { scene: SceneKey; city: CityKey | null; className?: string }) {
  return (
    <svg viewBox="0 0 560 300" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {SCENE[scene](city)}
    </svg>
  );
}
