/** Bruno, the bear who keeps the learner company. */

export type BrunoMood = 'wave' | 'cheer' | 'think' | 'oops' | 'sleep';

const FUR = '#A8643A';
const FUR_DARK = '#87492A';
const CREAM = '#F8DDB8';
const INK = '#2A1B22';

export function Bruno({ mood = 'wave', className = '' }: { mood?: BrunoMood; className?: string }) {
  const armsUp = mood === 'cheer';
  return (
    <svg viewBox="0 0 200 220" className={`bruno bruno-${mood} ${className}`} aria-hidden="true">
      <ellipse cx="100" cy="210" rx="58" ry="8" fill="#1F2A56" opacity=".12" />
      <g className="bruno-body">
        {/* feet */}
        <ellipse cx="72" cy="200" rx="23" ry="13" fill={FUR_DARK} />
        <ellipse cx="128" cy="200" rx="23" ry="13" fill={FUR_DARK} />
        {/* arms */}
        {armsUp ? (
          <g fill={FUR}><path d="M50 140C30 124 18 96 22 78c4-12 20-10 22 2 2 20 10 34 24 44Z" /><path d="M150 140c20-16 32-44 28-62-4-12-20-10-22 2-2 20-10 34-24 44Z" /></g>
        ) : (
          <>
            <path d="M50 132c-18 10-28 30-26 48 2 12 18 12 22 0 2-14 8-22 18-28Z" fill={FUR} />
            {mood === 'wave' ? (
              <path className="bruno-wave" d="M148 142c20-14 34-40 32-58-2-12-20-12-22 0-2 18-12 32-26 42Z" fill={FUR} />
            ) : mood === 'think' ? (
              <path d="M150 138c14 6 14 26-2 26-20 0-34-14-36-32 0-10 16-12 20-2 2 6 8 8 18 8Z" fill={FUR_DARK} />
            ) : (
              <path d="M150 132c18 10 28 30 26 48-2 12-18 12-22 0-2-14-8-22-18-28Z" fill={FUR} />
            )}
          </>
        )}
        {/* body */}
        <path d="M44 160c0-34 24-54 56-54s56 20 56 54-22 46-56 46-56-12-56-46Z" fill={FUR} />
        <ellipse cx="100" cy="168" rx="34" ry="32" fill={CREAM} />
        {/* scarf in black, red and gold */}
        <path d="M58 116c26 14 58 14 84 0l4 14c-30 16-62 16-92 0Z" fill="#23202B" />
        <path d="M56 126c28 15 60 15 88 0l2 8c-30 16-62 16-92 0Z" fill="#E5383B" />
        <path d="M120 132l22-6 8 40-18 6Z" fill="#FFC933" />
        {/* head */}
        <circle cx="52" cy="36" r="19" fill={FUR} /><circle cx="52" cy="36" r="10" fill="#E9A98A" />
        <circle cx="148" cy="36" r="19" fill={FUR} /><circle cx="148" cy="36" r="10" fill="#E9A98A" />
        <path d="M36 74c0-34 28-52 64-52s64 18 64 52-26 52-64 52-64-18-64-52Z" fill={FUR} />
        <ellipse cx="100" cy="92" rx="32" ry="25" fill={CREAM} />
        <path d="M88 80c0-7 24-7 24 0s-7 11-12 11-12-4-12-11Z" fill={INK} />
        {mood === 'sleep' ? (
          <g fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round"><path d="M60 68q9 7 18 0" /><path d="M122 68q9 7 18 0" /></g>
        ) : mood === 'cheer' ? (
          <g fill="none" stroke={INK} strokeWidth="6" strokeLinecap="round"><path d="M60 70q9-12 18 0" /><path d="M122 70q9-12 18 0" /></g>
        ) : (
          <g className="bruno-eyes"><circle cx="69" cy="66" r="8.5" fill={INK} /><circle cx="131" cy="66" r="8.5" fill={INK} /><circle cx={mood === 'think' ? 73 : 72} cy="63" r="3" fill="#fff" /><circle cx={mood === 'think' ? 135 : 134} cy="63" r="3" fill="#fff" /></g>
        )}
        {mood === 'oops' && <g fill="none" stroke={FUR_DARK} strokeWidth="5" strokeLinecap="round"><path d="M58 52l18-6" /><path d="M142 52l-18-6" /></g>}
        <g fill="#FF7C6B" opacity=".4"><circle cx="51" cy="86" r="9" /><circle cx="149" cy="86" r="9" /></g>
        {mood === 'cheer' || mood === 'wave' ? (
          <><path d="M84 97h32c0 11-7 17-16 17s-16-6-16-17Z" fill={INK} /><path d="M91 110c4-5 14-5 18 0-2 3-6 4-9 4s-7-1-9-4Z" fill="#FF7C88" /></>
        ) : mood === 'oops' ? (
          <path d="M88 107q12-9 24 0" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" />
        ) : (
          <path d="M89 101q11 8 22 0" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" />
        )}
      </g>
      {mood === 'sleep' && <g fill="#2FA8F5" fontFamily="Fredoka Variable, sans-serif" fontWeight="700"><text x="160" y="34" fontSize="22">z</text><text x="176" y="16" fontSize="16">z</text></g>}
    </svg>
  );
}
