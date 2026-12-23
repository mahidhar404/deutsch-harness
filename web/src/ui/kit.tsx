/** Small building blocks shared by every screen. */

import { useEffect, useMemo, useRef, type KeyboardEvent, type ReactNode } from 'react';
import type { GenderColor, VoiceProfile } from '../lib/api';
import { useApp } from '../lib/app';
import { Bruno, type BrunoMood } from '../art/Bruno';
import { Icon, type IconName } from './Icon';

/** Play a German line at normal or slow speed. */
export function Speak({
  text, voice, slow = false, label, big = false,
}: { text: string; voice: VoiceProfile; slow?: boolean; label?: string; big?: boolean }) {
  const { speak, speaking } = useApp();
  const active = speaking === text.trim();
  return (
    <button
      type="button"
      className={`speak ${big ? 'speak-big' : ''} ${slow ? 'speak-slow' : ''} ${active ? 'is-on' : ''}`}
      aria-label={label ? undefined : `${slow ? 'Hear it slowly' : 'Hear it'}: ${text}`}
      onClick={() => speak(text, voice, slow ? 0.65 : 0.95)}
    >
      <Icon name={slow ? 'slow' : 'speaker'} size={big ? 30 : 20} />
      {label && <span>{label}</span>}
    </button>
  );
}

const GENDER_NOTE: Record<GenderColor, string> = {
  der: 'der word', die: 'die word', das: 'das word', adj: 'describing word',
};

export function GenderTag({ gender }: { gender: GenderColor }) {
  return <span className={`gender gender-${gender}`}>{GENDER_NOTE[gender]}</span>;
}

/** German text whose leading article carries its reserved colour. */
export function German({ text, className = '' }: { text: string; className?: string }) {
  const m = /^(der|die|das)\s+(.+)$/.exec(text);
  return (
    <span lang="de" className={`de ${className}`}>
      {m ? <><span className={`art-${m[1]}`}>{m[1]}</span> {m[2]}</> : text}
    </span>
  );
}

export function Progress({ value, label, tone = 'leaf' }: { value: number; label: string; tone?: string }) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className={`progress progress-${tone}`} role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div style={{ width: `${pct}%` }} />
    </div>
  );
}

export function BrunoSays({ mood = 'wave', children }: { mood?: BrunoMood; children: ReactNode }) {
  return (
    <div className="bruno-says">
      <Bruno mood={mood} />
      <div className="bubble bubble-left">{children}</div>
    </div>
  );
}

export function Notice({ icon, tone, children }: { icon: IconName; tone: 'sun' | 'coral' | 'leaf' | 'sky'; children: ReactNode }) {
  return (
    <div className={`notice notice-${tone}`}>
      <Icon name={icon} />
      <div>{children}</div>
    </div>
  );
}

const FOCUSABLE = 'button:not([disabled]), input, select, textarea, [href], [tabindex="0"]';

export function Modal({
  title, onClose, children, wide = false, hideTitle = false,
}: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; hideTitle?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    document.body.classList.add('modal-open');
    return () => {
      document.body.classList.remove('modal-open');
      before?.focus();
    };
  }, []);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close.current();
      return;
    }
    if (e.key !== 'Tab' || !box.current) return;
    const items = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const first = items[0];
    const last = items[items.length - 1];
    const at = document.activeElement;
    if (e.shiftKey && (at === first || at === box.current)) {
      e.preventDefault();
      last?.focus();
    } else if (!e.shiftKey && at === last) {
      e.preventDefault();
      first?.focus();
    }
  }

  return (
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} onKeyDown={onKeyDown}>
        <div className="modal-head">
          {hideTitle ? <span /> : <h2>{title}</h2>}
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="x" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

const CONFETTI = ['#FFC933', '#FF6B57', '#2FA8F5', '#3CB65F', '#8A5CF6', '#FF8FA3'];

export function Confetti() {
  const bits = useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => ({
        left: (i * 37.7) % 100,
        delay: (i % 14) * 0.07,
        time: 2.2 + ((i * 13) % 10) / 6,
        spin: (i * 53) % 360,
        color: CONFETTI[i % CONFETTI.length],
        round: i % 3 === 0,
      })),
    [],
  );
  return (
    <div className="confetti" aria-hidden="true">
      {bits.map((b, i) => (
        <i key={i} style={{ left: `${b.left}%`, background: b.color, borderRadius: b.round ? '50%' : 3, animationDelay: `${b.delay}s`, animationDuration: `${b.time}s`, rotate: `${b.spin}deg` }} />
      ))}
    </div>
  );
}
