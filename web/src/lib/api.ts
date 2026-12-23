/** Strict TypeScript API client — the ONLY module in `web/` that talks to FastAPI. */

export type CefrBand = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
export type MissionTrack = 'core_sequential' | 'revision' | 'custom';
export type GenderColor = 'der' | 'die' | 'das' | 'adj';
export type TurnStatus = 'green' | 'amber' | 'rose';
/** Empty on missions written before characters carried it. */
export type NpcGender = 'm' | 'f' | '';
export type VoiceProfile = 'npc_female_eva' | 'npc_male_thorsten' | 'learner_de';

export interface LedgerSummary {
  vocabulary_count: number;
  grammar_rules_tracked: number;
  listening_count: number;
  reading_count: number;
  writing_turns: number;
  paragraphs_count: number;
  german_turn_rate: number;
  tips_balance: number;
  tone_matches: number;
}

export interface BoardState {
  active_cefr: CefrBand;
  recommended_mission_id: string;
  unlocked_count: number;
  completed_count: number;
  passed_boss_exams: string[];
  /** How many missions and boss exams the main stories have. */
  mission_total: number;
  boss_total: number;
  ledger_summary: LedgerSummary;
}

export interface MissionHistorySummary {
  mission_id: string;
  cefr: CefrBand;
  band_index: number;
  track: MissionTrack;
  title: string;
  status: 'completed' | 'unlocked' | 'locked' | 'boss_exam';
  fsrs_recall_pct: number | null;
  completed_runs: number;
  title_de: string;
  chapter: string;
  city: string;
  place_en: string;
  scene_key: string;
  npc_name: string;
  npc_gender: NpcGender;
  story_en: string;
  emoji: string;
}

export interface WordTrainingCard {
  word_id: string;
  english_meaning: string;
  german_word: string;
  phonetic_guide: string;
  gender_color: GenderColor;
  context_sentence_de: string;
  context_sentence_en: string;
  visual_scene_prompt: string;
  audio_clip_id: string | null;
  emoji: string;
}

export interface PuzzleTrickCard {
  trick_id: string;
  cefr: CefrBand;
  internal_rule_id: string;
  trigger_phrase: string;
  snapped_phrase: string;
  learner_analogy_en: string;
  trick_title: string;
  trick_explanation_en: string;
  good_example_de: string;
  bad_example_de: string;
  trigger_phrase_en: string;
  snapped_phrase_en: string;
  good_example_en: string;
  bad_example_en: string;
}

export interface BlunderPreview {
  wrong_de: string;
  right_de: string;
  npc_reaction_de: string;
  explanation_en: string;
  wrong_en: string;
  right_en: string;
  npc_reaction_en: string;
}

export interface SentenceBlueprint {
  label_en: string;
  template_de: string;
  slot_options: string[];
  example_en: string;
  template_en: string;
  slot_options_en: string[];
}

export interface LegoSentenceExercise {
  english_prompt: string;
  ordered_chunks: string[];
  target_sentence_de: string;
  ordered_chunks_en: string[];
}

/** One short read: a German psychology tip or a fact about German culture. */
export interface InsightCard {
  title: string;
  text_en: string;
}

export interface DoorstepDistractionEvent {
  trigger_label: string;
  interruption_de: string;
  interruption_en: string;
  composure_tip_en: string;
}

export interface TrainingPlaygroundPacket {
  mission_id: string;
  mentor_intro_en: string;
  word_cards: WordTrainingCard[];
  puzzle_tricks: PuzzleTrickCard[];
  warmup_prompts: string[];
  memory_palace_hotspots: string[];
  rejected_applicant_voicemail_de: string;
  rejected_applicant_voicemail_en: string;
  blunder_previews: BlunderPreview[];
  sentence_blueprints: SentenceBlueprint[];
  lego_exercises: LegoSentenceExercise[];
  shadowing_sentences_de: string[];
  sparring_prompts_de: string[];
  rapid_fire_seconds: number;
  doorstep_distraction: DoorstepDistractionEvent | null;
  micro_expression_cues_enabled: boolean;
  max_pocket_notes: number;
  psychology: InsightCard[];
  culture: InsightCard[];
  shadowing_sentences_en: string[];
  sparring_prompts_en: string[];
}

export interface SealTheDealPublic {
  listening_voice_note_de: string;
  listening_question_en: string;
  listening_options: string[];
  reading_doc_title: string;
  reading_clauses_de: string[];
  writing_prompt_en: string;
  required_target_words: string[];
  listening_voice_note_en: string;
  reading_doc_title_en: string;
  reading_clauses_en: string[];
}

/** What the server has accepted so far in the live conversation. */
export interface LiveProgress {
  goals_met: boolean[];
  /** The learner's own words that met each goal, or an empty string. */
  evidence: string[];
  trust: number;
  ready: boolean;
}

export interface MissionPublic {
  mission_id: string;
  cefr: CefrBand;
  band_index: number;
  global_order: number;
  track: MissionTrack;
  is_boss_exam: boolean;
  arc_name: string;
  title: string;
  npc_name: string;
  npc_persona: string;
  objectives_en: string[];
  cultural_codex_keys: string[];
  lifecycle_state: string;
  content_hash: string;
  first_viewed_at: string | null;
  playground: TrainingPlaygroundPacket;
  seal_the_deal_public: SealTheDealPublic;
  past_runs: Record<string, unknown>[];
  title_de: string;
  story_en: string;
  city: string;
  place_en: string;
  scene_key: string;
  npc_gender: NpcGender;
  opener_de: string;
  opener_en: string;
  live_progress: LiveProgress;
}

export interface StreamerMessage {
  handle: string;
  message: string;
  subtitle_en?: string;
  tone: string;
  clip_rule_id?: string;
}

export interface TurnResponse {
  status: TurnStatus;
  npc_reply_de: string;
  npc_subtitle_en: string;
  npc_audio_url: string | null;
  learner_audio_url: string | null;
  tone_matched_popup: boolean;
  tips_delta: number;
  tips_balance: number;
  trust_score: number;
  streamer_messages: StreamerMessage[];
  provider_tier: string;
  mission_ready_for_seal: boolean;
  emotional_expression?: string;
  branch_triggered?: string | null;
  correction_span?: string | null;
  correction_de?: string | null;
  explanation_en?: string | null;
  rule_id?: string;
  goals_met: boolean[];
  new_goals: number[];
  tone_ok: boolean;
  learner_en: string;
  still_missing_en: string;
}

export interface CoCreateResponse {
  mission_id: string;
  cefr: CefrBand;
  title: string;
  npc_name: string;
  provider: string;
  lifecycle_state: string;
  content_hash: string;
}

/** Mirrors `BossExamEngine.public_exam_payload` (answer keys are stripped on the server). */
export interface BossExamPublic extends SealTheDealPublic {
  exam_id: string;
  mission_id: string;
  cefr: CefrBand;
  band_index: number;
  title: string;
}

export interface BossExamGradeResponse {
  mission_id: string;
  passed: boolean;
  /** Fraction from 0 to 1. */
  score: number;
  /** One line per exam section. */
  feedback: string[];
  next_recommended_mission: string;
  corrected_de: string;
  corrected_en: string;
}

export interface SealVerdict {
  horen_passed: boolean;
  lesen_passed: boolean;
  schreiben_passed: boolean;
  mission_passed: boolean;
  unlocked_next_missions: string[];
  feedback_en: string;
  paragraph_en: string;
  corrected_de: string;
  corrected_en: string;
}

export interface ReviewMission {
  mission_id: string;
  cefr: string;
  title: string;
  title_de: string;
}

export interface RevisionItem {
  item_id: string;
  category: 'word' | 'trick' | 'listening' | 'reading' | 'writing' | 'paragraph';
  cefr: string;
  german_text: string;
  english_summary: string;
  fsrs_recall_prob: number;
  due_iso: string | null;
  audio_clip_id: string | null;
  note_en: string;
  /** German lines with their English, such as an example or a corrected sentence. */
  lines: [string, string][];
  emoji: string;
  mission_id: string;
  mission_title: string;
}

/** An extra fact the learner has not read yet. `goes_with` names a read fact it is close to. */
export interface FreshInsight extends InsightCard {
  goes_with: string;
}

export interface DailyInsights {
  day: string;
  culture: FreshInsight | null;
  psychology: FreshInsight | null;
}

export interface SeenInsight extends InsightCard {
  fact_id: string;
  kind: 'culture' | 'psychology';
  mission_id: string;
  day: string;
}

export interface AiChoices {
  choices: { id: string; name: string }[];
  active: string;
}

export interface HealthState {
  status: string;
  event_chain_valid: boolean;
  collections: Record<string, number>;
}

export interface TtsResponse {
  available: boolean;
  audio_url?: string;
  reason?: string;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  let resp: Response;
  try {
    resp = await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new Error('The simulator is not answering.');
  }
  if (!resp.ok) {
    let detail = `HTTP ${resp.status}`;
    try {
      const errBody = (await resp.json()) as { detail?: string };
      if (errBody.detail) detail = errBody.detail;
    } catch {
      // Ignore non-JSON error body
    }
    throw new Error(detail);
  }
  return (await resp.json()) as T;
}

export const api = {
  getHealth: (): Promise<HealthState> => requestJson<HealthState>('/api/health'),

  getAi: (): Promise<AiChoices> => requestJson<AiChoices>('/api/ai'),

  chooseAi: (provider: string): Promise<AiChoices> =>
    requestJson<AiChoices>('/api/ai', { method: 'POST', body: JSON.stringify({ provider }) }),

  getBoard: (): Promise<BoardState> => requestJson<BoardState>('/api/board'),

  getDaily: (missionId: string): Promise<DailyInsights> =>
    requestJson<DailyInsights>(`/api/daily?mission_id=${encodeURIComponent(missionId)}`),

  getSeenInsights: (): Promise<SeenInsight[]> => requestJson<SeenInsight[]>('/api/insights/seen'),

  markInsightSeen: (card: InsightCard, missionId: string): Promise<{ saved: boolean }> =>
    requestJson<{ saved: boolean }>('/api/insights/seen', {
      method: 'POST',
      body: JSON.stringify({ title: card.title, text_en: card.text_en, mission_id: missionId }),
    }),

  listBandMissions: (band: CefrBand, track: MissionTrack): Promise<MissionHistorySummary[]> =>
    requestJson<MissionHistorySummary[]>(`/api/missions/${band}/${track}`),

  openMission: (missionId: string): Promise<MissionPublic> =>
    requestJson<MissionPublic>(`/api/mission/${encodeURIComponent(missionId)}`),

  submitTurn: (missionId: string, learnerText: string): Promise<TurnResponse> =>
    requestJson<TurnResponse>(`/api/mission/${encodeURIComponent(missionId)}/turn`, {
      method: 'POST',
      body: JSON.stringify({ learner_text: learnerText }),
    }),

  spendTip: (missionId: string, tool: 'word_hint' | 'npc_intel'): Promise<{ message: string }> =>
    requestJson<{ message: string }>(`/api/mission/${encodeURIComponent(missionId)}/tip`, {
      method: 'POST',
      body: JSON.stringify({ tool }),
    }),

  submitSeal: (
    missionId: string,
    payload: {
      listening_choice_index: number;
      reading_trap_clause_index: number;
      paragraph_de: string;
    },
  ): Promise<SealVerdict> =>
    requestJson<SealVerdict>(`/api/mission/${encodeURIComponent(missionId)}/seal`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  /** Missions with something to review, newest first. */
  listReviewMissions: (): Promise<ReviewMission[]> => requestJson<ReviewMission[]>('/api/revision/missions'),

  /** An empty `missionId` searches every mission. */
  searchRevision: (q: string, category: string, onlyDue: boolean, missionId: string): Promise<RevisionItem[]> => {
    const params = new URLSearchParams({ q, category, only_due: String(onlyDue), limit: '20000', mission_id: missionId });
    return requestJson<RevisionItem[]>(`/api/revision?${params.toString()}`);
  },

  quickReview: (itemId: string, remembered: boolean): Promise<RevisionItem> =>
    requestJson<RevisionItem>(`/api/revision/${encodeURIComponent(itemId)}`, {
      method: 'POST',
      body: JSON.stringify({ remembered }),
    }),

  synthesizeTts: (textDe: string, voice: VoiceProfile, rate = 1.0): Promise<TtsResponse> =>
    requestJson<TtsResponse>('/api/tts', {
      method: 'POST',
      body: JSON.stringify({ text_de: textDe, voice, rate }),
    }),

  coCreateMission: (scenarioPitch: string, cefr: CefrBand): Promise<CoCreateResponse> =>
    requestJson<CoCreateResponse>('/api/missions/co-create', {
      method: 'POST',
      body: JSON.stringify({ scenario_pitch: scenarioPitch, cefr }),
    }),

  getBossExam: (missionId: string): Promise<BossExamPublic> =>
    requestJson<BossExamPublic>(`/api/exam/${encodeURIComponent(missionId)}`),

  gradeBossExam: (
    missionId: string,
    payload: {
      listening_choice_index: number;
      reading_trap_index: number;
      writing_paragraph_de: string;
    },
  ): Promise<BossExamGradeResponse> =>
    requestJson<BossExamGradeResponse>(`/api/exam/${encodeURIComponent(missionId)}/grade`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
