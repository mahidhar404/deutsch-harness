/** Shared app services, saved-progress keys, and small derived facts about a mission. */

import { createContext, useContext } from 'react';
import type { MissionPublic, PuzzleTrickCard, VoiceProfile } from './api';
import { readStored, writeStored } from './storage';

export interface AppServices {
  speak: (text: string, voice: VoiceProfile, rate?: number) => void;
  /** The German line being spoken right now, or null. */
  speaking: string | null;
  stopSpeaking: () => void;
  toast: (message: string) => void;
  /** Call when the learner does real work today. Keeps the day streak alive. */
  markActive: () => void;
}

export const AppContext = createContext<AppServices | null>(null);

export function useApp(): AppServices {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppContext');
  return ctx;
}

export type Stage = 'brief' | 'lesson' | 'live' | 'seal';
export const STAGES: readonly Stage[] = ['brief', 'lesson', 'live', 'seal'];

/**
 * Saved progress is tied to the mission's content hash, so progress from an older version of a
 * mission is never applied to different content.
 */
export const missionKey = (m: MissionPublic, part: string): string =>
  `mission:${m.mission_id}:${m.content_hash}:${part}`;

export const pocketKey = (m: MissionPublic): string => missionKey(m, 'pocket');

export interface LessonProgress {
  step: string;
  done: string[];
  finished: boolean;
}
export const EMPTY_LESSON: LessonProgress = { step: '', done: [], finished: false };
export const lessonKey = (m: MissionPublic): string => missionKey(m, 'lesson');

/** The character's starting register, from the mission's own data. */
export const registerOf = (m: MissionPublic): 'sie' | 'du' =>
  m.cultural_codex_keys.some((k) => /(^|_)du$/i.test(k)) ? 'du' : 'sie';

/** Codex keys worth showing. The register is a secret the learner is meant to work out. */
export const codexKeysOf = (m: MissionPublic): string[] =>
  m.cultural_codex_keys.filter((k) => !/(^|_)(sie|du)$/i.test(k));

/** Two pieces for the snap puzzle: "mit + der Bus" gives ["mit", "der Bus"]. */
export function trickPieces(trick: PuzzleTrickCard): string[] {
  return trick.trigger_phrase.split(/\s+\+\s+/).map((s) => s.trim()).filter(Boolean);
}

interface Streak {
  last: string;
  days: number;
}
const dayStamp = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function yesterday(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return dayStamp(d);
}

/** Days in a row with practice, or 0 when the run has lapsed. */
export function readStreak(): number {
  const s = readStored<Streak>('streak', { last: '', days: 0 });
  return s.last === dayStamp(new Date()) || s.last === yesterday() ? s.days : 0;
}

export function touchStreak(): number {
  const today = dayStamp(new Date());
  const s = readStored<Streak>('streak', { last: '', days: 0 });
  if (s.last === today) return s.days;
  const days = s.last === yesterday() ? s.days + 1 : 1;
  writeStored('streak', { last: today, days });
  return days;
}
