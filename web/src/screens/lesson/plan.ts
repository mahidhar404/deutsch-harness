/** Turns a mission's training packet into an ordered list of small steps. */

import type { MissionPublic } from '../../lib/api';

export type StepKind =
  | 'scene' | 'word' | 'picture' | 'gender' | 'match' | 'voicemail' | 'trick' | 'blunder'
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

/** How many words are met before the learner has to match them up. */
export const WORDS_PER_ROUND = 5;

export function planLesson(mission: MissionPublic): Step[] {
  const pg = mission.playground;
  const steps: Step[] = [];
  const add = (section: SectionKey, kind: StepKind, index = 0) =>
    steps.push({ id: `${kind}-${index}`, kind, section, index });

  if (pg.memory_palace_hotspots.length > 0) add('words', 'scene');
  for (let start = 0; start < pg.word_cards.length; start += WORDS_PER_ROUND) {
    const round = pg.word_cards.slice(start, start + WORDS_PER_ROUND);
    round.forEach((_, i) => add('words', 'word', start + i));
    // One picture and one article question per round keep ten words from turning into forty steps.
    const noun = round.findIndex((w) => /^(der|die|das)\s/.test(w.german_word));
    add('words', 'picture', start + round.length - 1);
    if (noun >= 0) add('words', 'gender', start + noun);
    if (round.length > 1) add('words', 'match', start);
  }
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
