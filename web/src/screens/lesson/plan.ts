/** Turns a mission's training packet into an ordered list of small steps. */

import type { MissionPublic } from '../../lib/api';
import { pictureFor } from '../../lib/content';

export type StepKind =
  | 'scene' | 'word' | 'picture' | 'gender' | 'voicemail' | 'trick' | 'blunder'
  | 'slots' | 'build' | 'freehand' | 'shadow' | 'pocket' | 'rehearsal' | 'rapid';

export type SectionKey = 'words' | 'tricks' | 'sentences' | 'rehearsal';

export interface Step {
  id: string;
  kind: StepKind;
  section: SectionKey;
  index: number;
}

export const SECTIONS: readonly { key: SectionKey; label: string }[] = [
  { key: 'words', label: 'Words' },
  { key: 'tricks', label: 'Tricks' },
  { key: 'sentences', label: 'Sentences' },
  { key: 'rehearsal', label: 'Rehearsal' },
];

export function planLesson(mission: MissionPublic): Step[] {
  const pg = mission.playground;
  const steps: Step[] = [];
  const add = (section: SectionKey, kind: StepKind, index = 0) =>
    steps.push({ id: `${kind}-${index}`, kind, section, index });

  if (pg.memory_palace_hotspots.length > 0) add('words', 'scene');
  pg.word_cards.forEach((w, i) => {
    add('words', 'word', i);
    if (pictureFor(w.german_word, w.english_meaning) !== 'book') add('words', 'picture', i);
    if (/^(der|die|das)\s/.test(w.german_word)) add('words', 'gender', i);
  });
  if (pg.rejected_applicant_voicemail_de) add('words', 'voicemail');

  pg.puzzle_tricks.forEach((_, i) => add('tricks', 'trick', i));
  if (pg.blunder_previews.length > 0) add('tricks', 'blunder');

  pg.sentence_blueprints.forEach((_, i) => add('sentences', 'slots', i));
  pg.lego_exercises.forEach((_, i) => {
    add('sentences', 'build', i);
    add('sentences', 'freehand', i);
  });
  add('sentences', 'shadow');
  add('sentences', 'pocket');

  add('rehearsal', 'rehearsal');
  add('rehearsal', 'rapid');
  return steps;
}
