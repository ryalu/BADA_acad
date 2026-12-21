export type GradeGroup = "grade_1_2" | "grade_4_plus" | "grade_6";

export interface TagStat {
  tag: string;
  count: number;
  type?: string;
}

export interface StudentUser {
  id: string;
  name: string;
  grade_label: string;
  grade_group: GradeGroup;
  age: number;
  level: string;
  current_book_id: string;
  account_type?: "academy" | "personal";
  academy_id?: string | null;
  email?: string | null;
  login_id?: string | null;
  auth_provider?: string;
  family_id?: string | null;
  is_child_profile?: boolean;
  status?: "pending" | "active" | "suspended" | "rejected";
  last_login_at?: string | null;
  created_at?: string | null;
  pin_code?: string;
  teacher_id?: string | null;
  classcard_level?: number;
  classcard_mode?: "both" | "phonics_only" | "book_only";
  alphabet_enabled?: boolean;
  completed_books?: string[];
  daily_study_dates?: Record<string, string>;
  progress_w1: number;
  progress_w2: number;
  progress_w3: number;
  progress_w4: number;
  audio_w1_url: string;
  audio_w4_url: string;
  w1_wpm: number;
  w4_wpm: number;
  w1_accuracy: number;
  w4_accuracy: number;
  strengths: TagStat[];
  weaknesses: TagStat[];
}

export interface TeacherAccount {
  id: string;
  name: string;
  role: "director" | "teacher";
  title_label: string;
  email: string;
  academy_id?: string;
  is_super_admin?: boolean;
  created_at?: string;
}

export interface Academy {
  id: string;
  name: string;
  join_code: string | null;
  status: "pending" | "active" | "suspended" | "rejected";
  ai_generation_enabled: boolean;
  created_at?: string | null;
  approved_at?: string | null;
}

export interface AdminAcademySummary extends Academy {
  student_count: number;
  teacher_count: number;
  director_name: string;
  director_email: string;
  active_7d_students?: number;
  last_active_at?: string | null;
  book_count?: number;
  ai_calls_this_month?: number;
  is_master?: boolean;
}

export interface AdminOverviewSummary {
  active_academies: number;
  pending_academies: number;
  total_academy_students: number;
  total_personal_users: number;
  pending_personal_users: number;
  active_7d_learners: number;
  ai_calls_this_month: number;
}

export interface PlatformSettings {
  auto_approve_personal: boolean;
}

export interface AdminPersonalUser {
  id: string;
  name: string;
  email: string | null;
  grade_label: string;
  level: string;
  status: "pending" | "active" | "suspended" | "rejected";
  is_family_owner?: boolean;
  child_count?: number;
  last_login_at: string | null;
  created_at: string | null;
}

export interface AdminStudentDirectoryRow {
  id: string;
  name: string;
  grade_label: string;
  level: string;
  account_type: "academy" | "personal";
  academy_id: string | null;
  academy_name: string | null;
  email: string | null;
  login_id: string | null;
  family_id?: string | null;
  is_child_profile?: boolean;
  status: "pending" | "active" | "suspended" | "rejected";
  last_login_at: string | null;
}

export interface FamilySessionInfo {
  id: string;
  ownerUserId: string;
  familyName: string;
  activeProfileUserId: string;
  isOwnerSession: boolean;
  isOwnerProfile: boolean;
  isUnlocked: boolean;
  unlockedUntil: string | null;
}

export interface FamilyProfileSummary {
  id: string;
  name: string;
  grade_label: string;
  level: string;
  classcard_level: number;
  classcard_mode: "both" | "phonics_only" | "book_only";
  alphabet_enabled: boolean;
  current_book_id: string;
  account_type: "academy" | "personal";
  academy_id: string | null;
  academy_name: string | null;
  academy_active: boolean;
  status: "pending" | "active" | "suspended" | "rejected";
  is_owner: boolean;
  is_child_profile: boolean;
  last_login_at: string | null;
  progress_w1?: number;
  progress_w2?: number;
  progress_w3?: number;
  progress_w4?: number;
  w1_wpm?: number;
  w4_wpm?: number;
  w1_accuracy?: number;
  w4_accuracy?: number;
  completed_books?: string[];
  daily_study_dates?: Record<string, string>;
  audio_w1_url?: string;
  audio_w4_url?: string;
}

export interface FamilyPendingJoinRequest {
  id: string;
  user_id: string;
  academy_id: string;
  academy_name: string;
  status: string;
  requested_at: string | null;
}

export interface AdminAuditLog {
  id: number;
  actor_id: string | null;
  actor_email: string | null;
  actor_name: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  detail: string | null;
  created_at: string | null;
}

export interface AcademyJoinRequest {
  id: string;
  user_id: string;
  academy_id: string;
  status: "pending" | "approved" | "rejected";
  requested_at: string;
  student_name: string;
  grade_label: string;
  email?: string | null;
  level: string;
}

export interface PendingJoinRequest {
  id: string;
  academy_id: string;
  academy_name: string;
  join_code?: string | null;
  requested_at: string;
}

export type ContentVisibility = "academy_only" | "all_academies" | "public";

export type VocabVisibilityTierKey =
  | "elem_800"
  | "mid_high"
  | "all"
  | "mid_advanced"
  | "essential_forms";

export type VocabVisibilityMap = Record<VocabVisibilityTierKey, ContentVisibility>;

export interface VocabItem {
  word: string;
  surface?: string;
  meaning_kr: string;
  phonetic?: string;
  pos?: string;
  popo_tip?: string;
}

export interface ChunkItem {
  id?: string;
  sentence_index?: number;
  text: string;
  meaning_kr: string;
}

export interface CoreExpression {
  rank?: number;
  expression: string;
  meaning_kr: string;
  pattern_note?: string;
}

export interface SentenceTranslation {
  index: number;
  en: string;
  kr: string;
}

export interface SpeakingQuestion {
  en: string;
  kr: string;
  target: string;
  expression?: string;
}

export interface PageIllustration {
  page_index: number;
  is_cover?: boolean;
  scene_caption_kr?: string;
  key_objects?: string[];
  image_url?: string;
  svg?: string;
  source?: "ai" | "uploaded" | "prepared";
}

export type BookLearningGoal =
  | "story_comprehension"
  | "alphabet_phonics"
  | "sight_fluency"
  | "grammar_expression";

export type BookArtStylePreset =
  | "auto"
  | "3d_cgi"
  | "cartoon_2d"
  | "gouache_graphic"
  | "storybook_watercolor"
  | "claymation"
  | "adventure_comic"
  | "cinematic_digital"
  | "sepia_ink_spot"
  | "classic_pen_ink"
  | "chapter_ornament";

export type BookIllustrationDensity =
  | "auto"
  | "every_page"
  | "chapter_spot"
  | "minimal_ink"
  | "cover_only";

export interface BookPageBlueprint {
  page_index: number;
  sentences: string[];
  kr?: string[];
  scene_note?: string;
}

export interface BookArtDirection {
  style_preset?: BookArtStylePreset;
  illustration_density?: BookIllustrationDensity;
  character_note?: string;
  inherit_from_book_id?: string;
  art_style_bible?: string;
  character_sheet?: string;
  has_prepared_art?: boolean;
}

export interface WorksheetVocabItem {
  word: string;
  meaning_kr: string;
  phonics_hint?: string;
  missing_word: string;
  missing_answer: string;
  distractors: string[];
  image_url?: string | null;
}

export interface WorksheetChunkItem {
  en: string;
  kr: string;
  daily_kr: string;
  scrambled_words: string[];
  blank_en: string;
  blank_answer: string;
}

export interface WorksheetSentenceItem {
  page_index: number;
  en: string;
  kr: string;
  daily_kr: string;
  scrambled_chunks: string[];
  blank_sentence: string;
  blank_answer: string;
}

export interface WorksheetTrueFalseItem {
  statement_kr: string;
  statement_en?: string;
  answer: "O" | "X";
}

export interface WorksheetPatternSwap {
  base_en: string;
  base_kr: string;
  pattern_en: string;
  pattern_kr: string;
  example_en: string;
  example_kr?: string;
  swap_options: {
    word: string;
    meaning_kr: string;
    image_url?: string | null;
  }[];
}

export interface WorksheetQaItem {
  question_en: string;
  question_kr: string;
  starter_en: string;
  sample_en?: string;
}

export interface WorksheetMiniStoryPrompt {
  prompt_kr: string;
  prompt_en: string;
  starter_en: string;
}

export interface BookWorksheets {
  version?: number;
  book_level?: string;
  vocab_items?: WorksheetVocabItem[];
  chunk_items?: WorksheetChunkItem[];
  sentence_items?: WorksheetSentenceItem[];
  true_false_items?: WorksheetTrueFalseItem[];
  pattern_swaps?: WorksheetPatternSwap[];
  qa_items?: WorksheetQaItem[];
  mini_story_prompts?: WorksheetMiniStoryPrompt[];
  week1?: {
    title_kr: string;
    vocab_test: { word: string; meaning_kr: string; hint?: string }[];
    comprehension: { question_kr: string; answer_hint_kr: string }[];
  };
  week2?: {
    title_kr: string;
    chunk_writing: { en: string; kr: string }[];
    fill_blanks: { sentence_blank: string; answer: string; kr: string }[];
  };
  week3_4?: {
    title_kr: string;
    sentence_copy: { en: string; kr: string }[];
    my_expressions: { base_sentence: string; swap_guide_kr: string; example_en: string }[];
  };
}

export interface Book {
  id: string;
  title: string;
  subtitle_kr: string;
  level: string;
  grade_recommended?: string;
  full_text: string;
  text_hash?: string;
  cover_theme?: string;
  learning_goal?: BookLearningGoal;
  pages?: BookPageBlueprint[];
  art_direction?: BookArtDirection;
  academy_id?: string;
  visibility?: ContentVisibility;
  cover_version?: string;
  vocab: VocabItem[];
  chunks: ChunkItem[];
  core_expressions: CoreExpression[];
  sentence_translations?: SentenceTranslation[];
  speaking_questions?: SpeakingQuestion[];
  page_illustrations?: PageIllustration[];
  worksheets?: BookWorksheets;
  has_illustrations?: boolean;
  has_custom_cover?: boolean;
  has_worksheets?: boolean;
}

export interface TeacherQuestion {
  id: string;
  category: string;
  question_en: string;
  coaching_tip_kr: string;
  target_chunk: string;
}

export interface PopoFeedback {
  evaluation_status: string;
  accuracy_score?: number;
  student_utterance?: string;
  popo_response_template: {
    step1_encourage: string;
    step2_correction: string;
    step3_retry: string;
  };
}

export interface BookPageSpread {
  pageIndex: number;
  sentences: {
    sentenceIndex: number;
    en: string;
    kr: string;
  }[];
}

export interface StudentRecording {
  id: string;
  user_id: string;
  book_id: string;
  week_num: number;
  repeat_num: number;
  transcript: string;
  audio_data_url: string;
  ai_feedback?: {
    score?: number;
    weak_words?: string[];
    pronunciation_tip_kr?: string;
    intonation_tip_kr?: string;
  };
  created_at: string;
  reviewed_at?: string | null;
}

export interface PhonicsCurriculumWord {
  word: string;
  pattern: string;
  meaning_kr: string;
  tip_kr: string;
  example_en: string;
}

export interface BasicVocabularyWord {
  word: string;
  category: string;
  meaning_kr: string;
  example_en: string;
}

export interface PhonicsCurriculumTier {
  id: string;
  level_label: string;
  title_kr: string;
  desc_kr: string;
  sort_order: number;
  phonics_words: PhonicsCurriculumWord[];
  basic_words: BasicVocabularyWord[];
}

export type VocabTier = "all" | "elem_800" | "mid_high";
export type ExtendedVocabTier = VocabTier | "mid_advanced";
export type VocabInputMode = "tiles" | "typing";
export type VocabS1QuizMode = "meaning" | "picture_to_word" | "mixed";

export interface SpecialVocabCategory {
  id: string;
  title_kr: string;
  short_kr: string;
  desc_kr: string;
  deck_ids: string[];
}

export interface SpecialVocabFormItem {
  id: string;
  prompt: string;
  meaning_kr: string;
  forms: string[];
  form_meanings_kr?: string[];
  cell_tts?: string[];
  tts_text: string;
}

export interface SpecialVocabWordItem {
  id: string;
  word: string;
  display_word: string;
  meaning_kr: string;
  tts_text: string;
}

export interface SpecialVocabDeckMeta {
  id: string;
  category_id: string;
  kind: "forms" | "word_list";
  title_kr: string;
  short_label_kr: string;
  columns?: string[];
  prompt_col_index?: number;
  item_count: number;
}

export interface SpecialVocabDeck extends SpecialVocabDeckMeta {
  items: Array<SpecialVocabFormItem | SpecialVocabWordItem>;
}

export interface VocabUnit {
  id: string;
  tier: string;
  stage: 1 | 2 | 3;
  unit_key: string;
  title_kr: string;
  rule_summary_kr: string;
  word_count: number;
  sort_order: number;
}

export interface VocabPhonicsSpan {
  unit_id: string;
  pattern: string;
  start: number;
  end: number;
  silent_e_index?: number;
  sound_kr?: string;
}

export interface VocabWord {
  id: string;
  word: string;
  display_word: string;
  meaning_kr: string;
  tts_text?: string;
  initial_letter: string;
  is_elem_800: boolean;
  is_mid_high: boolean;
  elem_no: number | null;
  mh_no: number | null;
  elem_unit_key: string | null;
  mh_unit_key: string | null;
  image_url?: string | null;
  is_abstract?: boolean;
  phonics_spans: VocabPhonicsSpan[];
  phonics_unit_ids: string[];
}

export interface VocabAffixItem {
  id: string;
  unit_id: string;
  affix: string;
  affix_type: "prefix" | "suffix";
  affix_meaning_kr: string;
  root_word: string;
  root_meaning_kr: string;
  root_pos: string;
  derived_word: string;
  derived_meaning_kr: string;
  derived_pos: string;
  explanation_kr: string;
  root_in_pdf: boolean;
  derived_in_pdf: boolean;
  sort_order: number;
}

export interface StudentVocabProgress {
  user_id: string;
  vocab_tier: VocabTier;
  s1_quiz_mode: VocabS1QuizMode;
  current_stage: 1 | 2 | 3;
  current_unit_key: string;
  unit_started_at: string;
  completed_s1_units: string[];
  early_test_unlocked: boolean;
  current_s2_unit: string;
  s2_input_mode: VocabInputMode;
  completed_s2_units: string[];
  current_s3_unit: string;
  completed_s3_units: string[];
  pronunciation_done_date?: string | null;
  pronunciation_cycle?: PronunciationCycleState;
  updated_at?: string;
}

export interface StudentVocabAttempt {
  id: string;
  user_id: string;
  tier: string;
  stage: number;
  unit_key: string;
  attempt_type: string;
  total_count: number;
  correct_count: number;
  score_pct: number;
  passed: boolean;
  wrong_word_ids: string[];
  created_at: string;
}

export interface StudentVocabState {
  progress: StudentVocabProgress;
  todayKst: string;
  daysElapsed: number;
  monthReady: boolean;
  todayQuizAttempted?: boolean;
  todayPronunciationDone?: boolean;
  todayDailyQuizDone: boolean;
  nextPronunciationMode?: PronunciationMode;
  recentWrongWordIds: string[];
  allowedTiers?: string[];
  effectiveTier?: VocabTier | null;
  stage1ByTier?: Record<VocabTier, VocabUnit[]>;
  units: {
    stage1: VocabUnit[];
    stage2: VocabUnit[];
    stage3: VocabUnit[];
  };
  recentAttempts: StudentVocabAttempt[];
}

export interface VocabStage1Question {
  wordId: string;
  word: string;
  displayWord: string;
  initialLetter: string;
  questionType?: "meaning" | "picture_to_word";
  imageUrl?: string | null;
  correctMeaning: string;
  correctAnswer?: string;
  options: string[];
}

export type PronunciationMode = "day1_listen" | "day2_speak";

export interface PronunciationCycleState {
  unit_scope?: string;
  pending_speak_words?: Array<{
    wordId?: string;
    word: string;
    meaningKr?: string;
    imageUrl?: string | null;
    ruleId?: string;
    phonicsLabel?: string;
    focusText?: string;
    matchStart?: number;
    matchEnd?: number;
    titleKr?: string;
    mouthTipKr?: string;
  }>;
  pending_created_date?: string | null;
  practiced_word_ids?: string[];
  last_mode?: PronunciationMode | null;
  last_completed_date?: string | null;
}

export interface PronunciationFocusOption {
  wordId: string;
  word: string;
  meaningKr: string;
  phonicsLabel: string;
  focusText: string;
  matchStart: number;
  matchEnd: number;
  isCorrect: boolean;
}

export interface PronunciationFocusItem {
  wordId: string;
  word: string;
  meaningKr: string;
  imageUrl?: string | null;
  ruleId: string;
  phonicsLabel: string;
  focusText: string;
  matchStart: number;
  matchEnd: number;
  titleKr: string;
  mouthTipKr: string;
  priority?: number;
  listenPromptKr?: string;
  listenOptions?: PronunciationFocusOption[];
  speakPromptKr?: string;
}

export interface PronunciationEvalResult {
  ok: boolean;
  passed: boolean;
  softPassed: boolean;
  heardText: string;
  confidence: number;
  feedbackKr: string;
  tipKr: string;
}

export interface VocabStage2Question {
  wordId: string;
  word: string;
  meaningKr: string;
  maskedWord: string;
  targetPattern: string;
  targetLetters?: string[];
  letterOptions?: string[];
  soundKr: string;
  span?: VocabPhonicsSpan;
  tileOptions: string[];
}

export interface VocabStage3Question {
  itemId: string;
  affix: string;
  affixType: "prefix" | "suffix";
  affixMeaningKr: string;
  rootWord: string;
  rootMeaningKr: string;
  rootPos: string;
  derivedWord: string;
  derivedMeaningKr: string;
  derivedPos: string;
  explanationKr: string;
  meaningOptions: string[];
  affixOptions: string[];
}

export interface VocabAttemptResult {
  id: string;
  score_pct: number;
  passed: boolean;
  total_count: number;
  correct_count: number;
  advancedToUnit: string | null;
  advancedToStage?: 2 | 3 | null;
  needsExtraMonth: boolean;
}

export type SongTrack = "junior" | "senior";

export interface SongLyricLine {
  index: number;
  section: string;
  en: string;
  kr: string;
  start_sec?: number | null;
  end_sec?: number | null;
  blank_word?: string;
  distractors?: string[];
}

export interface SongVocabItem {
  word: string;
  meaning_kr: string;
  phonetic?: string;
  tip_kr?: string;
  line_index?: number;
}

export interface SeasonalSong {
  id: string;
  season_key: string;
  season_label: string;
  track: SongTrack;
  title: string;
  subtitle_kr: string;
  artist_label: string;
  is_active: boolean;
  youtube_url: string;
  audio_mime: string;
  audio_filename: string;
  has_audio: boolean;
  raw_lyrics: string;
  lines: SongLyricLine[];
  vocab: SongVocabItem[];
  academy_id?: string;
  visibility?: ContentVisibility;
  created_at?: string;
  updated_at?: string;
}

export interface StudentSongProgress {
  id: string;
  user_id: string;
  song_id: string;
  week1_done: boolean;
  week2_done: boolean;
  week3_done: boolean;
  week4_done: boolean;
  practice_days: string[];
  quiz_best_score: number;
  recording_id?: string | null;
  updated_at?: string;
}

export type GrammarPos =
  | "noun"
  | "verb_be"
  | "verb_action"
  | "adj"
  | "adv"
  | "prep"
  | "det"
  | "pron"
  | "conj"
  | "aux";

export type GrammarRole = "S" | "V" | "O" | "C" | "M";

export interface GrammarToken {
  word: string;
  pos: GrammarPos;
  role: GrammarRole;
  mod_group: number | null;
}

export interface GrammarModifierSpan {
  start_idx: number;
  end_idx: number;
  text: string;
  kind: string;
}

export interface BookGrammarSentence {
  index: number;
  en: string;
  kr: string;
  pattern: string;
  grammar_points: string[];
  tokens: GrammarToken[];
  modifier_spans: GrammarModifierSpan[];
  question_transform: {
    question_en: string;
    helper: string;
  };
}

export interface BookGrammarData {
  version: number;
  analyzed_at?: string;
  sentences: BookGrammarSentence[];
}

export interface GrammarUnitMastery {
  days_done: number;
  last_done_date?: string | null;
  best_accuracy?: number;
  mastered: boolean;
}

export interface GrammarStageBossRecord {
  passed: boolean;
  best_accuracy: number;
  attempts: number;
  last_attempt_date?: string | null;
}

export interface StudentGrammarProgress {
  user_id: string;
  current_stage: number;
  current_unit_id: string;
  completed_units: string[];
  warmup_done_date?: string | null;
  lesson_done_date?: string | null;
  weak_tags: Record<string, number>;
  weak_streaks: Record<string, number>;
  unit_mastery: Record<string, GrammarUnitMastery>;
  stage_boss: Record<string, GrammarStageBossRecord>;
  total_stars: number;
  updated_at?: string;
}

export interface StudentGrammarState {
  progress: StudentGrammarProgress;
  todayKst: string;
  warmupDoneToday: boolean;
  lessonDoneToday: boolean;
  stageBossReady: boolean;
  currentUnitDay: 1 | 2 | 3;
  bookGrammar: BookGrammarData;
}

export type PhonicsTrackMode = "phonics" | "sight_words" | "grammar";

export type DolchCategoryKey =
  | "pre_k"
  | "kindergarten"
  | "grade_1"
  | "grade_2"
  | "grade_3"
  | "nouns";

export interface DolchCategoryProgress {
  key: DolchCategoryKey;
  labelKr: string;
  shortLabelKr: string;
  tierOrder: number;
  total: number;
  masteredCount: number;
  practicingCount: number;
  seenCount: number;
  unseenCount: number;
  passed: boolean;
  bestScore: number;
  passedAt?: string | null;
}

export interface DolchSummary {
  total: number;
  masteredCount: number;
  practicingCount: number;
  unseenCount: number;
  masteredPct: number;
  passedCategoryCount: number;
  totalCategories: number;
  currentCategory: DolchCategoryKey;
  allMastered: boolean;
  categories: DolchCategoryProgress[];
}

export interface SightWordCatalogItem {
  id: string;
  word: string;
  word_lower: string;
  category: DolchCategoryKey;
  category_label_kr: string;
  tier_order: number;
  sort_order: number;
  meaning_kr: string;
  short_meaning_kr: string;
  is_heart_word: boolean;
  heart_part: string;
  heart_tip_kr: string;
  example_en: string;
  example_kr: string;
  phonics_step: number | null;
  image_url: string | null;
}

export interface SightWordMasteryEntry {
  box: number;
  seen: number;
  correct: number;
  wrong: number;
  streak: number;
  fast_hits?: number;
  last_date?: string | null;
}

export interface PhonemeMasteryEntry {
  seen: number;
  correct: number;
  wrong: number;
  mastery_pct: number;
  last_date?: string | null;
}

export interface PhonicsStepPassRecord {
  passed: boolean;
  best_score: number;
  passed_at?: string;
  book_id?: string;
}

export interface PhonicsStepTestRecord {
  step: number;
  book_idx: number;
  book_id: string;
  score_pct: number;
  passed: boolean;
  outcome:
    | "next_step"
    | "enter_sight_words"
    | "graduated_grammar"
    | "same_step_next_book"
    | "retry_review";
  missed_phonemes: string[];
  missed_sight_words: string[];
  tested_at: string;
}

export interface StudentPhonicsProgress {
  user_id: string;
  track_mode: PhonicsTrackMode;
  current_step: number;
  current_book_idx: number;
  completed_books: string[];
  phoneme_mastery: Record<string, PhonemeMasteryEntry>;
  sight_word_mastery: Record<string, SightWordMasteryEntry>;
  daily_session_count: number;
  daily_done_date?: string | null;
  weak_phonemes: string[];
  weak_sight_words: string[];
  step_test_history: PhonicsStepTestRecord[];
  step_passed: Record<string, PhonicsStepPassRecord>;
  graduated_to_grammar: boolean;
  total_stars: number;
  updated_at?: string;
}

export interface DailySightWordItem {
  id?: string;
  word: string;
  step: number;
  isBookCore: boolean;
  dolchGroup: string;
  category?: DolchCategoryKey | string;
  categoryLabelKr?: string;
  meaningKr: string;
  shortMeaningKr: string;
  isHeartWord?: boolean;
  heartPart?: string;
  heartTipKr?: string;
  exampleEn: string;
  exampleKr: string;
  imageUrl: string | null;
  badgeText?: string;
  box: number;
  seen: number;
  correct: number;
  wrong: number;
  streak: number;
  fast_hits?: number;
  last_date?: string | null;
  queueRole: "weak" | "review" | "new" | "practice";
}

export interface StudentPhonicsState {
  progress: StudentPhonicsProgress;
  todayKst: string;
  dailyDoneToday: boolean;
  dailySightWordQueue: DailySightWordItem[];
  pairedBookId: string;
  pairedBookProgressPct: number;
  pairedBookCompleted: boolean;
  summary: {
    masteredCount: number;
    practicingCount: number;
    unseenCount: number;
    totalSightWords: number;
    masteredPct: number;
  };
  dolchSummary?: DolchSummary;
}

export interface PhonicsStepTestResult {
  outcome:
    | "next_step"
    | "enter_sight_words"
    | "graduated_grammar"
    | "same_step_next_book"
    | "retry_review";
  passed: boolean;
  scorePct: number;
  testedStep: number;
  testedBookIdx: number;
  nextStep: number;
  nextBookIdx: number;
  nextBookId: string | null;
  missedPhonemes: string[];
  missedSightWords: string[];
  state: StudentPhonicsState;
  user: StudentUser;
}

export interface SightWordCategoryTestResult {
  outcome: "next_category" | "graduated_grammar" | "retry_category";
  passed: boolean;
  scorePct: number;
  category: DolchCategoryKey;
  nextCategory: DolchCategoryKey;
  graduatedToGrammar: boolean;
  state: StudentPhonicsState;
  user: StudentUser;
}

export interface AlphabetLetterMastery {
  upper: boolean;
  lower: boolean;
}

export interface StudentAlphabetProgress {
  user_id: string;
  current_island: number;
  mastered_letters: Record<string, AlphabetLetterMastery>;
  island_stars: Record<string, number>;
  final_challenge_passed: boolean;
  final_best_score: number;
  total_stars: number;
  last_studied_date: string | null;
  updated_at?: string;
}

export type StudySessionType =
  | "book_week"
  | "book_quiz"
  | "age_track"
  | "vocab_quiz"
  | "vocab_test"
  | "vocab_pronunciation"
  | "grammar_warmup"
  | "grammar_unit"
  | "grammar_boss"
  | "phonics_session"
  | "phonics_sight_review"
  | "phonics_step_test"
  | "alphabet"
  | "song"
  | "recording";

export interface StudyLogEntry {
  id: number;
  user_id: string;
  academy_id: string | null;
  study_date: string;
  session_type: StudySessionType;
  target_id: string | null;
  target_label: string | null;
  score_pct: number | null;
  correct_count: number | null;
  total_count: number | null;
  progress_pct: number | null;
  weak_items: string[];
  meta: Record<string, unknown>;
  created_at: string | null;
}

export interface StudyLogDailySummary {
  study_date: string;
  log_count: number;
  session_types: StudySessionType[];
  avg_score_pct: number | null;
}

export interface StudyLogWeakItem {
  item: string;
  count: number;
  session_types: StudySessionType[];
}

export interface StudentStudyLogsPayload {
  userId: string;
  logs: StudyLogEntry[];
  dailySummary: StudyLogDailySummary[];
  weakItemCounts: StudyLogWeakItem[];
}

export interface StudentWeeklySummaryItem {
  study_days: number;
  log_count: number;
  avg_score_pct: number | null;
  last_study_date: string | null;
  session_types: StudySessionType[];
  top_weak_items: Array<{ item: string; count: number }>;
}

export type AcademyStudySummaryMap = Record<string, StudentWeeklySummaryItem>;

export type PrintBundlePeriodDays = 5 | 10 | 20;
export type PrintBundleLayoutMode = "single_a4" | "booklet_a5";
export type PrintOrderBindingType = "spring" | "wireless" | "booklet_staple";
export type PrintOrderStatus = "requested" | "producing" | "shipped" | "completed" | "cancelled";

export interface PrintBundleConfig {
  periodDays: PrintBundlePeriodDays;
  layoutMode: PrintBundleLayoutMode;
  bindingMargin: boolean;
  includeAnswerKey: boolean;
  includeBook: boolean;
  includeBookStoryFront: boolean;
  bookId: string;
  bookTitle: string;
  bookStartWeek: 1 | 2 | 3 | 4;
  includeVocab: boolean;
  vocabTier: ExtendedVocabTier;
  vocabStage: 1 | 2 | 3;
  vocabUnitKeys: string[];
  includeAlphabet: boolean;
  alphabetLetters: string[];
  includePhonics: boolean;
  phonicsStep: 1 | 2 | 3 | 4;
  phonicsBookIdx: 1 | 2 | 3;
  includeGrammar: boolean;
  grammarStage: number;
  grammarStartUnitId: string;
}

export interface PrintOrderRecord {
  id: string;
  order_code: string;
  requester_type: "teacher" | "family" | "personal";
  requester_id: string;
  requester_name: string;
  requester_email: string | null;
  academy_id: string | null;
  academy_name: string | null;
  student_id: string;
  student_name: string;
  bundle_title: string;
  period_days: PrintBundlePeriodDays;
  layout_mode: PrintBundleLayoutMode;
  binding_type: PrintOrderBindingType;
  copies: number;
  estimated_pages: number;
  bundle_config: Partial<PrintBundleConfig>;
  recipient_name: string;
  recipient_phone: string;
  postal_code: string | null;
  address_line1: string;
  address_line2: string | null;
  delivery_memo: string | null;
  status: PrintOrderStatus;
  tracking_carrier: string | null;
  tracking_number: string | null;
  admin_note: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export type ReportPeriodType = "weekly" | "monthly";

export interface ReportRhythmItem {
  key: string;
  label: string;
  subLabel?: string;
  active: boolean;
  count: number;
  avgScorePct: number | null;
}

export interface ReportDomainCard {
  id: "reading" | "vocab" | "phonics" | "alphabet" | "grammar";
  titleKr: string;
  subtitleKr: string;
  statusText: string;
  primaryMetric: string;
  secondaryMetric?: string;
  progressPct?: number | null;
  weakItems: Array<{ label: string; sub?: string }>;
  noteKr?: string;
}

export interface ReportFocusPlan {
  topic: string;
  plan: string;
}

export interface StructuredLearningReport {
  periodType: ReportPeriodType;
  periodKey: string;
  periodLabelKr: string;
  shortRangeKr: string;
  startDate: string;
  endDate: string;
  issuedDateKr: string;
  academyName: string;
  teacherName: string;
  studentId: string;
  studentName: string;
  studentGrade: string;
  stageLabel: string;
  bookTitle: string;
  summary: {
    studyDays: number;
    totalDays: number;
    prevStudyDays: number;
    studyDaysDelta: number;
    totalActivities: number;
    avgScorePct: number | null;
    prevAvgScorePct: number | null;
    scoreDelta: number | null;
    statusLevel: "excellent" | "good" | "attention";
    headlineKr: string;
    rhythmItems: ReportRhythmItem[];
  };
  domains: ReportDomainCard[];
  highlights: string[];
  focusPlans: ReportFocusPlan[];
  defaultTeacherComment: string;
  defaultHomeTip: string;
  sharedRecordingId?: string | null;
  sharedRecordingLabel?: string | null;
  sharedRecordingScore?: number | null;
  sharedRecordingCreatedAt?: string | null;
}

export interface SavedLearningReport {
  id: string;
  share_token: string;
  user_id: string;
  academy_id: string | null;
  period_type: ReportPeriodType;
  period_key: string;
  start_date: string;
  end_date: string;
  teacher_id: string | null;
  teacher_name: string;
  teacher_comment: string;
  home_tip: string;
  include_recording: boolean;
  snapshot: Partial<StructuredLearningReport>;
  shared_at: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface AcademyReportStatusItem {
  hasComment: boolean;
  sharedAt: string | null;
  shareToken: string | null;
  updatedAt: string | null;
}

export type AcademyReportStatusMap = Record<string, AcademyReportStatusItem>;

export interface AcademyRecordingSummaryItem {
  totalCount: number;
  unreviewedCount: number;
  latestRecording: {
    id: string;
    book_id: string;
    week_num: number;
    repeat_num: number;
    created_at: string | null;
    reviewed_at: string | null;
    has_audio: boolean;
    score: number | null;
  } | null;
}

export type AcademyRecordingSummaryMap = Record<string, AcademyRecordingSummaryItem>;

export interface PublicReportPayload {
  id: string;
  share_token: string;
  period_type: ReportPeriodType;
  period_key: string;
  start_date: string;
  end_date: string;
  academy_name: string;
  student_name: string;
  student_grade: string;
  teacher_name: string;
  teacher_comment: string;
  home_tip: string;
  include_recording: boolean;
  snapshot: Partial<StructuredLearningReport>;
  shared_recording: {
    id: string;
    label: string;
    audio_data_url: string;
    score: number | null;
    created_at: string | null;
  } | null;
  shared_at: string | null;
  updated_at: string | null;
}

export type LifeBasicsThemeId =
  | "everyday"
  | "feelings"
  | "opposites"
  | "numbers"
  | "positions"
  | "calendar"
  | "clock"
  | "classroom"
  | "punctuation"
  | "math_money";

export interface LifeBasicsThemeStat {
  sessions: number;
  best_score: number;
  mastered?: boolean;
  last_date?: string | null;
}

export interface LifeBasicsItemMastery {
  box: number;
  seen: number;
  correct: number;
  wrong: number;
  last_date: string | null;
}

export interface StudentLifeBasicsProgress {
  user_id: string;
  theme_stats: Record<string, LifeBasicsThemeStat>;
  item_mastery?: Record<string, LifeBasicsItemMastery>;
  mastered_item_count?: number;
  seen_item_count?: number;
  daily_done_date?: string | null;
  total_sessions: number;
  completed_theme_count: number;
  mastered_theme_count?: number;
  total_themes?: number;
  current_theme_id?: LifeBasicsThemeId;
  updated_at?: string;
}

export type QaRoleKey = "student_phonics" | "student_elem" | "family" | "teacher";

export type QaJumpPreset =
  | "phonics_step1"
  | "phonics_step4"
  | "sight_words_1"
  | "sight_words_6"
  | "grammar_stage1"
  | "life_basics_all"
  | "life_basics_reset"
  | "clear_today_done";

export interface AdminImpersonationState {
  active: boolean;
  realAdminId: string;
  realAdminName: string;
  realAdminEmail?: string | null;
  targetType: "teacher" | "student";
  targetId: string;
  targetLabel: string;
}



