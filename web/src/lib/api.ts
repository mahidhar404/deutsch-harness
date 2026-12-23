/** Strict TypeScript API client — the ONLY module in `web/` that talks to FastAPI. */

export type CefrBand = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
export type MissionTrack = 'core_sequential' | 'revision';
export type GenderColor = 'der' | 'die' | 'das' | 'adj';
export type TurnStatus = 'green' | 'amber' | 'rose';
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
}

export interface BlunderPreview {
  wrong_de: string;
  right_de: string;
  npc_reaction_de: string;
  explanation_en: string;
}

export interface SentenceBlueprint {
  label_en: string;
  template_de: string;
  slot_options: string[];
  example_en: string;
}

export interface LegoSentenceExercise {
  english_prompt: string;
  ordered_chunks: string[];
  target_sentence_de: string;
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
}

export interface SealTheDealPublic {
  listening_voice_note_de: string;
  listening_question_en: string;
  listening_options: string[];
  reading_doc_title: string;
  reading_clauses_de: string[];
  writing_prompt_en: string;
  required_target_words: string[];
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
export interface BossExamPublic {
  exam_id: string;
  mission_id: string;
  cefr: CefrBand;
  band_index: number;
  title: string;
  listening_voice_note_de: string;
  listening_question_en: string;
  listening_options: string[];
  reading_doc_title: string;
  reading_clauses_de: string[];
  writing_prompt_en: string;
  required_target_words: string[];
}

export interface BossExamGradeResponse {
  mission_id: string;
  passed: boolean;
  /** Fraction from 0 to 1. */
  score: number;
  /** One line per exam section. */
  feedback: string[];
  next_recommended_mission: string;
}

export interface SealVerdict {
  horen_passed: boolean;
  lesen_passed: boolean;
  schreiben_passed: boolean;
  mission_passed: boolean;
  unlocked_next_missions: string[];
  feedback_en: string;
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

  getBoard: (): Promise<BoardState> => requestJson<BoardState>('/api/board'),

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

  searchRevision: (q: string, category: string, onlyDue: boolean): Promise<RevisionItem[]> => {
    const params = new URLSearchParams({ q, category, only_due: String(onlyDue), limit: '60' });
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
