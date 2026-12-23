/** What the audience says while the learner is thinking, so the stream never goes quiet. */

import type { MissionPublic, StreamerMessage } from '../../lib/api';

export const FACES: Record<string, string> = {
  '@oma_erna': '👵', '@max_berlin': '🧢', '@lena_hh': '⚓', '@studi_ravi': '🎒', '@kiosk_kalle': '⚽', '@lukas_hh': '🧡',
};

type Line = readonly [handle: string, de: string, en: string];

const WAITING: readonly Line[] = [
  ['@oma_erna', 'Lass dir Zeit, mein Schatz. Der Kaffee ist noch warm.', 'Take your time, dear. The coffee is still warm.'],
  ['@kiosk_kalle', 'Spannung im Stadion! Was kommt jetzt?', 'Tension in the stadium! What comes next?'],
  ['@studi_ravi', 'Ich übe mit. Was würdet ihr sagen?', 'I’m practising along. What would you all say?'],
  ['@max_berlin', 'Ick sag nix. Ick guck nur.', 'I’m not saying anything. I’m just watching.'],
  ['@lena_hh', 'Moin! Bin gerade erst dazugekommen. Was ist passiert?', 'Hi! I only just joined. What happened?'],
  ['@oma_erna', 'Ein kurzer Satz reicht. Hauptsache, er kommt von Herzen.', 'A short sentence is enough, as long as it comes from the heart.'],
  ['@kiosk_kalle', 'Noch ist alles drin!', 'It’s all still to play for!'],
  ['@studi_ravi', 'Mein Tipp: Das Verb kommt an Platz zwei.', 'My tip: the action word goes in second place.'],
  ['@lena_hh', 'Tief durchatmen. Das wird.', 'Deep breath. This will work out.'],
  ['@max_berlin', 'Wer jetzt „bitte“ sagt, gewinnt.', 'Whoever says “please” now wins.'],
  ['@oma_erna', 'Früher habe ich im Zug Deutsch unterrichtet. Du bist gut!', 'I used to teach German on the train. You’re good!'],
  ['@kiosk_kalle', 'Ich hole mir schnell eine Cola. Nicht ohne mich weitermachen!', 'Just getting a cola. Don’t carry on without me!'],
  ['@studi_ravi', 'Dieses Wort schreibe ich mir auf.', 'I’m writing that word down.'],
  ['@lena_hh', 'Schaut mal, das Gesicht! Genau hinsehen.', 'Look at that face! Watch closely.'],
];

const HELLO: readonly Line[] = [
  ['@oma_erna', 'Huhu! Ich winke zurück!', 'Yoo-hoo! I’m waving back!'],
  ['@kiosk_kalle', 'Der ganze Block winkt!', 'The whole stand is waving!'],
  ['@studi_ravi', 'Hallo! Wir sind auf deiner Seite!', 'Hello! We’re on your side!'],
  ['@max_berlin', 'Na, du? Weiter so.', 'Hey, you. Keep it up.'],
  ['@lena_hh', 'Moin moin! Schön, dass du da bist.', 'Hello! Good to have you here.'],
];

const toMessage = ([handle, message, subtitle_en]: Line): StreamerMessage => ({ handle, message, subtitle_en, tone: 'neutral' });
const pick = (list: readonly Line[], n: number): StreamerMessage => toMessage(list[n % list.length] as Line);

export const idleLine = (n: number): StreamerMessage => pick(WAITING, n);
export const helloLine = (n: number): StreamerMessage => pick(HELLO, n);

/** A stable starting audience per mission that grows with trust. */
export function audienceFor(mission: MissionPublic, trust: number): number {
  let h = 0;
  for (const ch of mission.mission_id) h = (h * 31 + ch.charCodeAt(0)) % 700;
  return 180 + h + trust * 9;
}
