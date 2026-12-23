/** Tiny synthesized sound effects (no audio files, no network). */

import { readStored, writeStored } from './storage';

export type Sfx = 'tap' | 'pop' | 'correct' | 'wrong' | 'win' | 'snap' | 'send';

type Note = readonly [freq: number, start: number, length: number];

const TUNES: Record<Sfx, { wave: OscillatorType; volume: number; notes: readonly Note[] }> = {
  tap: { wave: 'sine', volume: 0.05, notes: [[520, 0, 0.05]] },
  pop: { wave: 'sine', volume: 0.08, notes: [[420, 0, 0.05], [700, 0.05, 0.07]] },
  snap: { wave: 'triangle', volume: 0.12, notes: [[260, 0, 0.04], [780, 0.05, 0.09]] },
  send: { wave: 'sine', volume: 0.07, notes: [[480, 0, 0.06], [640, 0.06, 0.08]] },
  correct: { wave: 'triangle', volume: 0.12, notes: [[659, 0, 0.1], [880, 0.1, 0.2]] },
  wrong: { wave: 'triangle', volume: 0.1, notes: [[300, 0, 0.12], [240, 0.12, 0.18]] },
  win: {
    wave: 'triangle',
    volume: 0.13,
    notes: [[523, 0, 0.12], [659, 0.12, 0.12], [784, 0.24, 0.12], [1047, 0.36, 0.34]],
  },
};

let ctx: AudioContext | null = null;
let muted = readStored('muted', false);

export const isMuted = (): boolean => muted;

export function setMuted(next: boolean): void {
  muted = next;
  writeStored('muted', next);
}

export function playSfx(name: Sfx): void {
  if (muted || !('AudioContext' in window)) return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    const tune = TUNES[name];
    const t0 = ctx.currentTime;
    for (const [freq, start, length] of tune.notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = tune.wave;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, t0 + start);
      gain.gain.linearRampToValueAtTime(tune.volume, t0 + start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + start + length);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t0 + start);
      osc.stop(t0 + start + length + 0.02);
    }
  } catch {
    // Sound is decoration. A blocked audio device must never interrupt the lesson.
  }
}
