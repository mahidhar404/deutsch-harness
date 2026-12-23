/** Four example turns the learner can listen to, borrow, or try out live. */

import type { MissionPublic } from '../../lib/api';
import { cleanTip, withoutMark } from '../../lib/content';

export interface Idea {
  key: 'good' | 'slip' | 'english' | 'tone';
  tab: string;
  title: string;
  line: string;
  lineEn: string;
  replyDe: string;
  replyEn: string;
  replyMood: 'sweet' | 'neutral' | 'skeptical' | 'offended';
  tip: string;
  betterDe?: string;
  betterEn?: string;
}

export function ideasFor(mission: MissionPublic, tone: 'sie' | 'du'): Idea[] {
  const pg = mission.playground;
  const word = pg.word_cards[0];
  const trick = pg.puzzle_tricks[0];
  const blunder = pg.blunder_previews[0];
  const du = tone === 'du';
  const example = word?.context_sentence_de ?? 'Ich komme pünktlich zum Termin.';
  const exampleEn = word?.context_sentence_en ?? 'I will be on time for the appointment.';
  return [
    {
      key: 'good', tab: 'Sounds natural', title: 'A clean German sentence',
      line: example, lineEn: exampleEn,
      replyDe: du ? 'Super, das klingt richtig gut!' : 'Sehr gut, das klingt zuverlässig.',
      replyEn: du ? 'Great, that sounds really good!' : 'Very good, that sounds reliable.',
      replyMood: 'sweet',
      tip: 'Clear German in the right tone builds trust. Matching the tone also earns 10 tips.',
    },
    {
      key: 'slip', tab: 'A small slip', title: 'Understandable, with one mistake',
      line: trick?.bad_example_de ?? 'Ich fahre mit der Bus zur Arbeit.', lineEn: trick ? withoutMark(trick.bad_example_en) : 'I take the bus to work.',
      replyDe: du ? 'Verstanden, danke! Erzähl mir bitte noch mehr.' : 'Verstanden, danke! Erzählen Sie mir bitte noch mehr.',
      replyEn: 'Understood, thanks! Please tell me more.',
      replyMood: 'neutral',
      tip: `They will understand you, but one word is off. ${trick ? cleanTip(trick.learner_analogy_en) : '“mit” turns “der” into “dem”.'}`,
      betterDe: trick?.good_example_de ?? 'Ich fahre mit dem Bus zur Arbeit.',
      betterEn: trick?.good_example_en ?? 'I take the bus to work.',
    },
    {
      key: 'english', tab: 'English', title: 'English pauses the mission',
      line: 'Hello, can you please help me today?', lineEn: '(This one is already in English.)',
      replyDe: 'Auf Deutsch, bitte!', replyEn: 'In German, please!',
      replyMood: 'skeptical',
      tip: 'Nobody here answers in English, but nothing is lost. Answer in German and the conversation goes on.',
      betterDe: example,
      betterEn: exampleEn,
    },
    {
      key: 'tone', tab: 'Wrong tone', title: 'When the tone is off',
      line: blunder?.wrong_de ?? 'Hey du, gib mir das!', lineEn: blunder?.wrong_en ?? 'Hey you, give me that!',
      replyDe: blunder?.npc_reaction_de ?? 'Moment mal, bitte bleiben Sie höflich!',
      replyEn: blunder?.npc_reaction_en ?? 'Just a moment, please stay polite!',
      replyMood: 'offended',
      tip: `${blunder ? `${blunder.explanation_en} ` : ''}Say sorry in their tone and carry on.`,
      betterDe: blunder?.right_de ?? 'Entschuldigung, können Sie mir bitte helfen?',
      betterEn: blunder?.right_en ?? 'Excuse me, could you please help me?',
    },
  ];
}
