/** Front-end knowledge about the campaign: which picture, person, and voice belongs to what. */

import type { CefrBand, MissionPublic, NpcGender, VoiceProfile } from './api';

export type SceneKey =
  | 'flat' | 'train' | 'office' | 'bakery' | 'clinic'
  | 'bank' | 'heating' | 'post' | 'interview' | 'hallway' | 'street'
  | 'airport' | 'shop' | 'cafe' | 'harbour' | 'workshop' | 'park' | 'hall';

export type ObjectKey =
  | 'kaution' | 'fahrkarte' | 'ausweis' | 'broetchen' | 'termin' | 'vertrag'
  | 'heizung' | 'paket' | 'erfahrung' | 'ruhezeit' | 'puenktlich' | 'book';

export type CityKey =
  | 'hamburg' | 'berlin' | 'muenchen' | 'koeln' | 'frankfurt'
  | 'stuttgart' | 'leipzig' | 'dresden' | 'bremen';

export const BANDS: readonly CefrBand[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export const BAND_INFO: Record<CefrBand, { name: string; blurb: string }> = {
  A1: { name: 'Arrival', blurb: 'Land in Germany and handle your first days.' },
  A2: { name: 'Settling in', blurb: 'Meet the neighbours and find your rhythm.' },
  B1: { name: 'Work and paperwork', blurb: 'Hold your own when people push back.' },
  B2: { name: 'Career', blurb: 'Negotiate, debate and get what you need.' },
  C1: { name: 'Leadership', blurb: 'Persuade people with idiom and nuance.' },
  C2: { name: 'Mastery', blurb: 'Speak like you grew up here.' },
};

interface SceneInfo {
  scene: SceneKey;
  object: ObjectKey;
  /** A register-neutral opening line, so it never gives away whether to use Sie or du. */
  openerDe: string;
  openerEn: string;
}

const SCENES: readonly (SceneInfo & { match: RegExp })[] = [
  { match: /wg room|flat|apartment viewing|wohnung/i, scene: 'flat', object: 'kaution', openerDe: 'Guten Tag! Es geht um das WG-Zimmer, richtig?', openerEn: "Hello! This is about the room in the shared flat, right?" },
  { match: /train|ticket|fahrkarte/i, scene: 'train', object: 'fahrkarte', openerDe: 'Guten Tag! Die Fahrkarte, bitte.', openerEn: 'Hello! The ticket, please.' },
  { match: /registration|bürgeramt|anmeldung/i, scene: 'office', object: 'ausweis', openerDe: 'Guten Tag! Es geht um die Anmeldung, richtig?', openerEn: 'Hello! This is about the registration, right?' },
  { match: /bakery|bäcker/i, scene: 'bakery', object: 'broetchen', openerDe: 'Guten Morgen! Was darf es sein?', openerEn: 'Good morning! What can I get you?' },
  { match: /doctor|arzt|clinic/i, scene: 'clinic', object: 'termin', openerDe: 'Guten Tag! Es geht um einen Termin, richtig?', openerEn: 'Hello! This is about an appointment, right?' },
  { match: /bank/i, scene: 'bank', object: 'vertrag', openerDe: 'Guten Tag! Es geht um ein neues Konto, richtig?', openerEn: 'Hello! This is about a new account, right?' },
  { match: /heating|heizung/i, scene: 'heating', object: 'heizung', openerDe: 'Guten Tag! Was ist denn mit der Heizung los?', openerEn: "Hello! So what's wrong with the heater?" },
  { match: /post office|parcel|paket/i, scene: 'post', object: 'paket', openerDe: 'Guten Tag! Es geht um ein Paket, richtig?', openerEn: 'Hello! This is about a parcel, right?' },
  { match: /interview|job/i, scene: 'interview', object: 'erfahrung', openerDe: 'Guten Tag! Schön, dass es heute mit dem Gespräch klappt.', openerEn: 'Hello! Great that the interview is happening today.' },
  { match: /neighbo|quiet/i, scene: 'hallway', object: 'ruhezeit', openerDe: 'Guten Tag! Es geht um die Ruhezeit, richtig?', openerEn: 'Hello! This is about the quiet hours, right?' },
];

const DEFAULT_SCENE: SceneInfo = {
  scene: 'street',
  object: 'book',
  openerDe: 'Guten Tag! Worum geht es denn?',
  openerEn: 'Hello! What is this about?',
};

const sceneByTitle = (title: string): SceneInfo => SCENES.find((s) => s.match.test(title)) ?? DEFAULT_SCENE;

const CITY_NAMES: readonly [CityKey, string][] = [
  ['hamburg', 'Hamburg'], ['berlin', 'Berlin'], ['muenchen', 'München'], ['koeln', 'Köln'],
  ['frankfurt', 'Frankfurt'], ['stuttgart', 'Stuttgart'], ['leipzig', 'Leipzig'],
  ['dresden', 'Dresden'], ['bremen', 'Bremen'],
];

export function cityFor(text: string): { key: CityKey; name: string } | null {
  const lower = text.toLowerCase();
  const hit = CITY_NAMES.find(([key, name]) => lower.includes(name.toLowerCase()) || lower === key);
  return hit ? { key: hit[0], name: hit[1] } : null;
}

interface Located {
  title: string;
  scene_key: string;
  city: string;
  place_en: string;
}

/** A story names its exact place, which often has a better backdrop than its broad scene. */
const PLACES: readonly (readonly [RegExp, SceneKey])[] = [
  [/airport(?!.*station)/i, 'airport'], [/kitchen|flat|living room|apartment/i, 'flat'],
  [/supermarket|\bshop|\bstore|market|pharmacy|salon|kiosk/i, 'shop'], [/caf[eé]|restaurant|pub\b|bar\b|beer|canteen|breakfast/i, 'cafe'],
  [/harbour|ferry|boat|ship|pier|lake|river|beach|canal/i, 'harbour'], [/workshop|garage|factory|warehouse(?! district)|studio/i, 'workshop'],
  [/park\b|garden|courtyard|forest|allotment|playground|hill|cemetery/i, 'park'],
  [/museum|gallery|archive|library|theatre|opera|court\b|courtroom|university|lecture|auction|parliament|stage/i, 'hall'],
];

export interface Place {
  scene: SceneKey;
  object: ObjectKey;
  city: CityKey | null;
}

/** Where a mission happens. Older missions only say it in their title. */
export function placeOf(m: Located): Place {
  const byTitle = sceneByTitle(m.title);
  const known = [...SCENES, DEFAULT_SCENE].find((s) => s.scene === m.scene_key);
  const exact = PLACES.find(([re]) => re.test(m.place_en))?.[1];
  return { scene: exact ?? (known ?? byTitle).scene, object: (known ?? byTitle).object, city: cityFor(m.city || m.title)?.key ?? null };
}

/** The first thing the character says. */
export function openerOf(m: MissionPublic): { de: string; en: string } {
  if (m.opener_de) return { de: m.opener_de, en: m.opener_en };
  const scene = sceneByTitle(m.title);
  return { de: scene.openerDe, en: scene.openerEn };
}

/** "A1 #01 [Core]: WG Room Negotiation in Hamburg" becomes "WG Room Negotiation in Hamburg". */
export const cleanTitle = (title: string): string => title.replace(/^[^:]*\]:\s*/, '').replace(/\s*\(#\d+\)$/, '');

/** Drop internal tags such as "[A1 Hamburg]" and "during wg room negotiation in Hamburg". */
export function cleanTip(text: string): string {
  const s = text.replace(/^\[[^\]]*\]\s*/, '').replace(/\s+during\s+.+?\s+in\s+\S+\.$/i, '.');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export const cleanMentorLine = (text: string): string => text.replace(/^Lukas:\s*/i, '');

const OBJECT_WORDS: readonly (readonly [RegExp, ObjectKey])[] = [
  [/kaution|deposit/, 'kaution'], [/fahrkarte|ticket/, 'fahrkarte'], [/ausweis|id card/, 'ausweis'],
  [/brötchen|broetchen|bread/, 'broetchen'], [/termin|appointment/, 'termin'],
  [/vertrag|contract/, 'vertrag'], [/heizung|heater/, 'heizung'], [/paket|parcel/, 'paket'],
  [/erfahrung|experience/, 'erfahrung'], [/ruhezeit|quiet/, 'ruhezeit'],
  [/pünktlich|puenktlich|punctual|on time/, 'puenktlich'],
];

export function objectFor(text: string): ObjectKey {
  const lower = text.toLowerCase();
  return OBJECT_WORDS.find(([re]) => re.test(lower))?.[1] ?? 'book';
}

/** Picture for a word card, trying the German word first and its meaning second. */
export function pictureFor(german: string, english: string): ObjectKey {
  const byGerman = objectFor(german);
  return byGerman === 'book' ? objectFor(english) : byGerman;
}

/** Picture choices for quizzes. */
export const PICTURE_WORDS: readonly { key: ObjectKey; de: string }[] = [
  { key: 'kaution', de: 'die Kaution' }, { key: 'fahrkarte', de: 'die Fahrkarte' },
  { key: 'ausweis', de: 'der Ausweis' }, { key: 'broetchen', de: 'das Brötchen' },
  { key: 'termin', de: 'der Termin' }, { key: 'vertrag', de: 'der Vertrag' },
  { key: 'heizung', de: 'die Heizung' }, { key: 'paket', de: 'das Paket' },
  { key: 'erfahrung', de: 'die Erfahrung' }, { key: 'ruhezeit', de: 'die Ruhezeit' },
  { key: 'puenktlich', de: 'pünktlich' },
];

/** The stated gender wins. Older missions only have a name to go by. */
export const genderOf = (npcName: string, stated: NpcGender | undefined): 'm' | 'f' =>
  stated || (/^(herr|dr\.?|lukas|tobias)\b/i.test(npcName) ? 'm' : 'f');

export const voiceOf = (m: { npc_name: string; npc_gender: NpcGender }): VoiceProfile =>
  genderOf(m.npc_name, m.npc_gender) === 'm' ? 'npc_male_thorsten' : 'npc_female_eva';

/** Example sentences marked "(wrong form)" would give the answer away before the learner picks. */
export const withoutMark = (english: string): string => english.replace(/\s*\(wrong[^)]*\)\s*$/i, '');

export interface CodexEntry {
  title: string;
  detail: string;
}

const CODEX: Record<string, CodexEntry> = {
  kaution: { title: 'die Kaution', detail: 'A security deposit. Landlords may ask for up to three months of cold rent (Kaltmiete). You get it back when you move out.' },
  ruhezeit: { title: 'die Ruhezeit', detail: 'Quiet hours, usually from 22:00 to 06:00 and all day on Sunday. Promising to stay "ruhig" wins over sceptical neighbours.' },
  puenktlich: { title: 'Pünktlichkeit', detail: 'Being on time. Arriving five minutes early tells people they can rely on you.' },
  sie: { title: 'Sie or du?', detail: 'Start with the polite "Sie" for strangers, landlords, doctors and officials. Switch to "du" when they offer it.' },
  du: { title: 'Sie or du?', detail: 'Friends, flatmates and many coworkers say "du". When someone uses "du" with you, you can use it back.' },
  entwerten: { title: 'entwerten', detail: 'Stamping a paper ticket. In many cities you do it at a small machine before you ride.' },
  anmeldung: { title: 'die Anmeldung', detail: 'Registering your address at the Bürgeramt, within 14 days of moving in. You need a form from your landlord.' },
  pfand: { title: 'das Pfand', detail: 'A deposit on bottles and cans, from 8 to 25 cents. You get it back at the machine in the supermarket.' },
};

export function codexFor(rawKey: string): CodexEntry {
  const norm = rawKey.toLowerCase().replace(/ü/g, 'ue');
  const direct = Object.keys(CODEX).find((k) => k.length > 3 && norm.includes(k));
  if (direct) return CODEX[direct] as CodexEntry;
  if (/(^|_)du$/.test(norm)) return CODEX.du as CodexEntry;
  if (/(^|_)sie$/.test(norm)) return CODEX.sie as CodexEntry;
  const city = cityFor(rawKey);
  if (city) {
    return { title: city.name, detail: `This mission takes place in ${city.name}. Say "in ${city.name}" to mention where you are.` };
  }
  const readable = rawKey.replace(/[_-]+/g, ' ');
  return { title: readable, detail: `A theme in this mission. Try to use "${readable}" in one of your German sentences.` };
}

/** Repeatable shuffle, so a reload shows the same order. */
export function seededShuffle<T>(items: readonly T[], seed: string): T[] {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) + i;
    const j = Math.abs(h) % (i + 1);
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/** Same words, ignoring case, spacing, and punctuation. */
export const normalizeGerman = (s: string): string =>
  s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim();

export const wordsOf = (s: string): string[] => normalizeGerman(s).split(' ').filter(Boolean);

/** English for any German line the mission already translates. Null when there is none. */
export function translationFor(mission: MissionPublic, line: string): string | null {
  const pg = mission.playground;
  const pairs: [string, string][] = [
    ...pg.word_cards.flatMap((w): [string, string][] => [[w.context_sentence_de, w.context_sentence_en], [w.german_word, w.english_meaning]]),
    ...pg.lego_exercises.map((x): [string, string] => [x.target_sentence_de, x.english_prompt]),
    ...pg.shadowing_sentences_de.map((de, i): [string, string] => [de, pg.shadowing_sentences_en[i] ?? '']),
    ...pg.sparring_prompts_de.map((de, i): [string, string] => [de, pg.sparring_prompts_en[i] ?? '']),
    ...pg.blunder_previews.flatMap((b): [string, string][] => [[b.right_de, b.right_en], [b.wrong_de, b.wrong_en], [b.npc_reaction_de, b.npc_reaction_en]]),
    ...pg.puzzle_tricks.flatMap((t): [string, string][] => [[t.good_example_de, t.good_example_en], [t.bad_example_de, t.bad_example_en], [t.snapped_phrase, t.snapped_phrase_en]]),
  ];
  const key = normalizeGerman(line);
  const known = pairs.find(([de, en]) => en && normalizeGerman(de) === key);
  if (known) return known[1];
  const greeting = /^(?:Guten Tag|Hallo) (.+), ich komme pünktlich zum Termin\.$/.exec(line);
  if (greeting) return `Hello ${greeting[1]}, I will be on time for the appointment.`;
  const why = /^Warum (?:sind Sie|bist du) heute in (.+)\?$/.exec(line);
  if (why) return `Why are you in ${why[1]} today?`;
  return null;
}
