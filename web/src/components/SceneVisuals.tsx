/** Bespoke Real-World German SVG Illustrations, Interactive Memory Palace & FSRS-5 Chart. */

import type { GenderColor } from '../lib/api';

const GENDER_ACCENT: Record<GenderColor, string> = {
  der: '#60a5fa',
  die: '#fb7185',
  das: '#34d399',
  adj: '#fbbf24',
};

interface WordIllustrationProps {
  germanWord: string;
  englishMeaning: string;
  genderColor: GenderColor;
}

/** Renders a bespoke dark-editorial real-world German vector scene for each vocabulary card. */
export function WordIllustration({
  germanWord,
  englishMeaning,
  genderColor,
}: WordIllustrationProps) {
  const accent = GENDER_ACCENT[genderColor];
  const key = `${germanWord} ${englishMeaning}`.toLowerCase();

  if (key.includes('kaution') || key.includes('deposit')) {
    return (
      <svg viewBox="0 0 280 140" className="w-full" style={{ width: '100%', height: 140 }} role="img" aria-label={englishMeaning}>
        <defs>
          <linearGradient id="bgKaut" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#141b33" />
            <stop offset="100%" stopColor="#090d1a" />
          </linearGradient>
        </defs>
        <rect width="280" height="140" rx="14" fill="url(#bgKaut)" stroke="rgba(255,255,255,0.1)" />
        <rect x="34" y="24" width="128" height="92" rx="10" fill="#0d1428" stroke={accent} strokeWidth="1.5" />
        <line x1="50" y1="46" x2="136" y2="46" stroke="rgba(255,255,255,0.35)" strokeWidth="2" />
        <line x1="50" y1="62" x2="118" y2="62" stroke="rgba(255,255,255,0.2)" strokeWidth="2" />
        <text x="50" y="96" fill={accent} fontSize="22" fontWeight="700" fontFamily="JetBrains Mono, monospace">€ 800</text>
        <circle cx="212" cy="70" r="34" fill="rgba(251,113,133,0.12)" stroke={accent} strokeWidth="1.5" />
        <rect x="198" y="68" width="28" height="22" rx="4" fill={accent} />
        <path d="M204 68 v-8 a8 8 0 0 1 16 0 v8" fill="none" stroke={accent} strokeWidth="3" />
      </svg>
    );
  }

  if (key.includes('fahrkarte') || key.includes('ticket')) {
    return (
      <svg viewBox="0 0 280 140" style={{ width: '100%', height: 140 }} role="img" aria-label={englishMeaning}>
        <rect width="280" height="140" rx="14" fill="#0b1020" stroke="rgba(255,255,255,0.1)" />
        <rect x="28" y="28" width="224" height="84" rx="12" fill="#131c36" stroke={accent} strokeWidth="1.5" />
        <rect x="44" y="42" width="44" height="22" rx="5" fill="#ef4444" />
        <text x="52" y="58" fill="#fff" fontSize="13" fontWeight="700" fontFamily="Space Grotesk, sans-serif">DB</text>
        <text x="100" y="58" fill="#f4f6fb" fontSize="13" fontWeight="600" fontFamily="JetBrains Mono, monospace">ICE · HH → BER</text>
        <line x1="44" y1="78" x2="180" y2="78" stroke="rgba(255,255,255,0.25)" strokeDasharray="4 4" />
        <text x="44" y="96" fill={accent} fontSize="12" fontFamily="JetBrains Mono, monospace">GÜLTIG · 2. KLASSE</text>
        <rect x="196" y="46" width="40" height="40" rx="4" fill="rgba(255,255,255,0.08)" stroke={accent} />
        <rect x="204" y="54" width="8" height="8" fill={accent} />
        <rect x="220" y="54" width="8" height="8" fill={accent} />
        <rect x="204" y="70" width="8" height="8" fill={accent} />
      </svg>
    );
  }

  if (key.includes('ausweis') || key.includes('id card')) {
    return (
      <svg viewBox="0 0 280 140" style={{ width: '100%', height: 140 }} role="img" aria-label={englishMeaning}>
        <rect width="280" height="140" rx="14" fill="#0b1020" stroke="rgba(255,255,255,0.1)" />
        <rect x="34" y="22" width="212" height="96" rx="12" fill="#121b34" stroke={accent} strokeWidth="1.5" />
        <text x="50" y="42" fill={accent} fontSize="10" fontFamily="JetBrains Mono, monospace">PERSONALAUSWEIS · DE</text>
        <circle cx="76" cy="76" r="18" fill="rgba(96,165,250,0.22)" stroke={accent} />
        <line x1="112" y1="64" x2="224" y2="64" stroke="rgba(255,255,255,0.45)" strokeWidth="2.5" />
        <line x1="112" y1="78" x2="196" y2="78" stroke="rgba(255,255,255,0.25)" strokeWidth="2" />
        <line x1="112" y1="94" x2="210" y2="94" stroke={accent} strokeWidth="2" />
      </svg>
    );
  }

  if (key.includes('pünktlich') || key.includes('termin') || key.includes('time') || key.includes('appointment')) {
    return (
      <svg viewBox="0 0 280 140" style={{ width: '100%', height: 140 }} role="img" aria-label={englishMeaning}>
        <rect width="280" height="140" rx="14" fill="#0b1020" stroke="rgba(255,255,255,0.1)" />
        <circle cx="140" cy="70" r="46" fill="#131c36" stroke={accent} strokeWidth="2" />
        <circle cx="140" cy="70" r="38" fill="none" stroke="rgba(255,255,255,0.12)" strokeDasharray="3 6" />
        <line x1="140" y1="70" x2="140" y2="42" stroke="#f4f6fb" strokeWidth="3" strokeLinecap="round" />
        <line x1="140" y1="70" x2="162" y2="70" stroke={accent} strokeWidth="3" strokeLinecap="round" />
        <circle cx="140" cy="70" r="4" fill={accent} />
        <text x="198" y="75" fill={accent} fontSize="13" fontWeight="700" fontFamily="JetBrains Mono, monospace">10:00</text>
      </svg>
    );
  }

  if (key.includes('brötchen') || key.includes('bread')) {
    return (
      <svg viewBox="0 0 280 140" style={{ width: '100%', height: 140 }} role="img" aria-label={englishMeaning}>
        <rect width="280" height="140" rx="14" fill="#0b1020" stroke="rgba(255,255,255,0.1)" />
        <ellipse cx="140" cy="84" rx="64" ry="30" fill="#d97706" stroke={accent} strokeWidth="2" />
        <path d="M100 72 Q140 58 180 72" fill="none" stroke="#fef3c7" strokeWidth="3" strokeLinecap="round" />
        <path d="M115 40 Q120 26 115 18 M140 36 Q145 22 140 14 M165 40 Q170 26 165 18" fill="none" stroke={accent} strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <div
      role="img"
      aria-label={englishMeaning}
      style={{
        minHeight: 140,
        borderRadius: 14,
        background: '#0b1020',
        border: '1px solid rgba(255,255,255,0.1)',
        padding: '16px 18px',
        display: 'flex',
        alignItems: 'center',
        gap: 16,
      }}
    >
      <svg viewBox="0 0 80 80" style={{ width: 68, height: 68, flexShrink: 0 }} aria-hidden="true">
        <circle cx="40" cy="40" r="32" fill="rgba(255,255,255,0.05)" stroke={accent} strokeWidth="2.5" />
        <text x="40" y="46" textAnchor="middle" fill={accent} fontSize="16" fontWeight="700" fontFamily="JetBrains Mono, monospace">
          {genderColor.toUpperCase()}
        </text>
      </svg>
      <div style={{ minWidth: 0 }}>
        <div className="german-text" lang="de" style={{ fontSize: 18, fontWeight: 700, fontFamily: 'Space Grotesk, sans-serif' }}>
          {germanWord}
        </div>
        <div style={{ fontSize: 13, color: '#9aa7c0', marginTop: 4 }}>{englishMeaning}</div>
      </div>
    </div>
  );
}

interface MemoryPalaceProps {
  missionTitle: string;
  npcName: string;
  hotspots: string[];
  activeHotspot: string | null;
  onSelect: (spot: string) => void;
}

/** Interactive SVG Memory Palace anchoring mission vocabulary to spatial landmarks. */
export function MemoryPalaceScene({
  missionTitle,
  npcName,
  hotspots,
  activeHotspot,
  onSelect,
}: MemoryPalaceProps) {
  const coords: readonly [number, number][] = [
    [95, 92],
    [225, 76],
    [355, 102],
  ];

  return (
    <div className="card" style={{ padding: 14 }}>
      <div className="eyebrow">Interactive Real-World Memory Palace · Tap a Hotspot</div>
      <svg viewBox="0 0 460 165" style={{ width: '100%', height: 165, borderRadius: 12, background: '#090d1a' }}>
        <defs>
          <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#121a35" />
            <stop offset="100%" stopColor="#070a14" />
          </linearGradient>
        </defs>
        <rect width="460" height="165" fill="url(#skyGrad)" />
        {/* Architectural German Altbau Facade & Street Silhouette */}
        <rect x="28" y="42" width="118" height="108" rx="6" fill="#131c36" stroke="rgba(148,163,184,0.22)" />
        <rect x="164" y="28" width="132" height="122" rx="6" fill="#172242" stroke="rgba(255,166,61,0.28)" />
        <rect x="312" y="50" width="120" height="100" rx="6" fill="#131c36" stroke="rgba(148,163,184,0.22)" />
        <line x1="16" y1="150" x2="444" y2="150" stroke="rgba(255,166,61,0.4)" strokeWidth="2" />
        <text x="24" y="20" fill="#9aa7c0" fontSize="11" fontFamily="JetBrains Mono, monospace">
          SCENE: {missionTitle.slice(0, 44)} · NPC: {npcName}
        </text>
        {hotspots.slice(0, 3).map((spot, idx) => {
          const [cx, cy] = coords[idx] ?? [140 + idx * 90, 95];
          const isSelected = activeHotspot === spot;
          return (
            <g
              key={spot}
              role="button"
              tabIndex={0}
              aria-label={`Memory Palace hotspot: ${spot}`}
              style={{ cursor: 'pointer' }}
              onClick={() => onSelect(spot)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelect(spot);
                }
              }}
            >
              <circle
                cx={cx}
                cy={cy}
                r={isSelected ? 22 : 16}
                fill={isSelected ? 'rgba(255,138,43,0.28)' : 'rgba(96,165,250,0.18)'}
                stroke={isSelected ? '#ffc947' : '#60a5fa'}
                strokeWidth="2"
              />
              <circle cx={cx} cy={cy} r="5" fill={isSelected ? '#ffc947' : '#60a5fa'} />
              <text
                x={cx}
                y={cy + 34}
                textAnchor="middle"
                fill="#f4f6fb"
                fontSize="11"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
              >
                {spot}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Pure SVG Swiss-editorial FSRS-5 memory retention curve. */
export function FsrsDecayChart({ recallAvg }: { recallAvg: number }) {
  const pct = Math.round(Math.max(0.1, Math.min(1, recallAvg)) * 100);
  return (
    <svg viewBox="0 0 360 120" style={{ width: '100%', height: 120 }} role="img" aria-label="FSRS-5 Retention Curve">
      <rect width="360" height="120" rx="12" fill="#090d1a" stroke="rgba(148,163,184,0.18)" />
      <line x1="28" y1="24" x2="336" y2="24" stroke="rgba(52,211,153,0.2)" strokeDasharray="4 4" />
      <text x="32" y="20" fill="#34d399" fontSize="9" fontFamily="JetBrains Mono, monospace">90% FSRS TARGET</text>
      <path
        d="M 28 28 Q 105 42, 130 68 L 132 26 Q 218 35, 244 52 L 246 25 Q 305 30, 336 38"
        fill="none"
        stroke="#ff9f38"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="132" cy="26" r="4" fill="#34d399" />
      <circle cx="246" cy="25" r="4" fill="#34d399" />
      <text x="28" y="106" fill="#9aa7c0" fontSize="10" fontFamily="JetBrains Mono, monospace">
        DAY 1 → REVIEW 1 → REVIEW 2 · LIVE RECALL: {pct}%
      </text>
    </svg>
  );
}
