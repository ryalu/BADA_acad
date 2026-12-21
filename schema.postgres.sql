-- ============================================================================
-- BADA English (바다 영어) PostgreSQL Schema
-- 로컬 PostgreSQL 및 클라우드 PostgreSQL (Railway, Supabase, Neon, RDS) 공용
-- ============================================================================

CREATE TABLE IF NOT EXISTS teachers (
  id VARCHAR(80) PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  role VARCHAR(40) NOT NULL DEFAULT 'teacher',
  title_label VARCHAR(80) NOT NULL DEFAULT '담임 강사',
  email VARCHAR(120) UNIQUE NOT NULL,
  password_hash VARCHAR(128) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS books (
  id VARCHAR(120) PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle_kr TEXT NOT NULL,
  level VARCHAR(50) NOT NULL,
  grade_recommended VARCHAR(80) NOT NULL,
  full_text TEXT NOT NULL,
  text_hash VARCHAR(64) NOT NULL,
  cover_theme VARCHAR(40) DEFAULT 'aqua'
);

CREATE TABLE IF NOT EXISTS vocab_chunks (
  text_hash VARCHAR(64) PRIMARY KEY,
  book_id VARCHAR(120),
  raw_text TEXT NOT NULL,
  vocab_json JSONB NOT NULL,
  chunks_json JSONB NOT NULL,
  core_expressions_json JSONB NOT NULL,
  sentence_translations_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  speaking_questions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  lookup_count INTEGER DEFAULT 1,
  extraction_source VARCHAR(60) DEFAULT 'LLM_INITIAL_EXTRACT',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_hit_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(80) PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  grade_label VARCHAR(60) NOT NULL,
  grade_group VARCHAR(40) NOT NULL,
  age INTEGER NOT NULL,
  level VARCHAR(40) NOT NULL,
  current_book_id VARCHAR(120) NOT NULL,
  pin_code VARCHAR(10) NOT NULL DEFAULT '1234',
  teacher_id VARCHAR(80) NOT NULL DEFAULT 'tch_director',
  classcard_level INTEGER NOT NULL DEFAULT 2,
  progress_w1 INTEGER DEFAULT 0,
  progress_w2 INTEGER DEFAULT 0,
  progress_w3 INTEGER DEFAULT 0,
  progress_w4 INTEGER DEFAULT 0,
  audio_w1_url TEXT NOT NULL,
  audio_w4_url TEXT NOT NULL,
  w1_wpm INTEGER DEFAULT 38,
  w4_wpm INTEGER DEFAULT 94,
  w1_accuracy INTEGER DEFAULT 64,
  w4_accuracy INTEGER DEFAULT 96,
  strengths_json JSONB NOT NULL,
  weaknesses_json JSONB NOT NULL
);

-- Safe schema migration for existing deployments
ALTER TABLE users ADD COLUMN IF NOT EXISTS pin_code VARCHAR(10) NOT NULL DEFAULT '1234';
ALTER TABLE users ADD COLUMN IF NOT EXISTS teacher_id VARCHAR(80) NOT NULL DEFAULT 'tch_director';
ALTER TABLE users ADD COLUMN IF NOT EXISTS classcard_level INTEGER NOT NULL DEFAULT 2;
ALTER TABLE users ADD COLUMN IF NOT EXISTS classcard_mode VARCHAR(30) NOT NULL DEFAULT 'both';
ALTER TABLE users ADD COLUMN IF NOT EXISTS completed_books_json JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE users ADD COLUMN IF NOT EXISTS daily_study_dates_json JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE users ADD COLUMN IF NOT EXISTS alphabet_enabled BOOLEAN;
ALTER TABLE vocab_chunks ADD COLUMN IF NOT EXISTS sentence_translations_json JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE vocab_chunks ADD COLUMN IF NOT EXISTS speaking_questions_json JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE vocab_chunks ADD COLUMN IF NOT EXISTS page_illustrations_json JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE vocab_chunks ADD COLUMN IF NOT EXISTS worksheets_json JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE books ADD COLUMN IF NOT EXISTS learning_goal VARCHAR(40) NOT NULL DEFAULT 'story_comprehension';
ALTER TABLE books ADD COLUMN IF NOT EXISTS pages_json JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE books ADD COLUMN IF NOT EXISTS art_direction_json JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS cache_audit_logs (
  id SERIAL PRIMARY KEY,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  text_preview TEXT NOT NULL,
  text_hash VARCHAR(64) NOT NULL,
  status VARCHAR(60) NOT NULL,
  detail TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS student_recordings (
  id VARCHAR(80) PRIMARY KEY,
  user_id VARCHAR(80) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  book_id VARCHAR(80) NOT NULL,
  week_num INTEGER NOT NULL DEFAULT 1,
  repeat_num INTEGER NOT NULL DEFAULT 1,
  transcript TEXT DEFAULT '',
  audio_data_url TEXT NOT NULL,
  ai_feedback_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tts_audio_cache (
  cache_key VARCHAR(255) PRIMARY KEY,
  content_type VARCHAR(60) NOT NULL DEFAULT 'audio/mpeg',
  audio_bytes BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS phonics_curriculum (
  id VARCHAR(60) PRIMARY KEY,
  level_label VARCHAR(80) NOT NULL,
  title_kr VARCHAR(120) NOT NULL,
  desc_kr TEXT NOT NULL,
  phonics_words_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  basic_words_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  sort_order INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_books_text_hash ON books(text_hash);
CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON cache_audit_logs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_student_recordings_user ON student_recordings(user_id, created_at DESC);

-- ============================================================================
-- 3-STAGE VOCABULARY LEARNING (A-Z / PHONICS VISUALIZATION / AFFIX EXPANSION)
-- ============================================================================
CREATE TABLE IF NOT EXISTS vocab_bank (
  id VARCHAR(120) PRIMARY KEY,
  word VARCHAR(120) UNIQUE NOT NULL,
  display_word VARCHAR(140) NOT NULL,
  meaning_kr TEXT NOT NULL,
  initial_letter VARCHAR(4) NOT NULL,
  is_elem_800 BOOLEAN NOT NULL DEFAULT FALSE,
  is_mid_high BOOLEAN NOT NULL DEFAULT FALSE,
  elem_no INTEGER,
  mh_no INTEGER,
  elem_unit_key VARCHAR(30),
  mh_unit_key VARCHAR(30),
  image_url TEXT,
  is_abstract BOOLEAN NOT NULL DEFAULT FALSE,
  phonics_spans_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  phonics_unit_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE IF NOT EXISTS vocab_units (
  id VARCHAR(80) PRIMARY KEY,
  tier VARCHAR(20) NOT NULL,
  stage INTEGER NOT NULL,
  unit_key VARCHAR(40) NOT NULL,
  title_kr VARCHAR(140) NOT NULL,
  rule_summary_kr TEXT NOT NULL,
  word_count INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS vocab_affix_items (
  id VARCHAR(100) PRIMARY KEY,
  unit_id VARCHAR(80) NOT NULL,
  affix VARCHAR(30) NOT NULL,
  affix_type VARCHAR(20) NOT NULL,
  affix_meaning_kr VARCHAR(120) NOT NULL,
  root_word VARCHAR(80) NOT NULL,
  root_meaning_kr VARCHAR(140) NOT NULL,
  root_pos VARCHAR(40) NOT NULL,
  derived_word VARCHAR(80) NOT NULL,
  derived_meaning_kr VARCHAR(140) NOT NULL,
  derived_pos VARCHAR(40) NOT NULL,
  explanation_kr TEXT NOT NULL,
  root_in_pdf BOOLEAN NOT NULL DEFAULT TRUE,
  derived_in_pdf BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS student_vocab_progress (
  user_id VARCHAR(80) PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  vocab_tier VARCHAR(20) NOT NULL DEFAULT 'all',
  s1_quiz_mode VARCHAR(20) NOT NULL DEFAULT 'meaning',
  current_stage INTEGER NOT NULL DEFAULT 1,
  current_unit_key VARCHAR(40) NOT NULL DEFAULT 'A',
  unit_started_at VARCHAR(20) NOT NULL,
  completed_s1_units_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  early_test_unlocked BOOLEAN NOT NULL DEFAULT FALSE,
  current_s2_unit VARCHAR(60) NOT NULL DEFAULT 's2_long_a',
  s2_input_mode VARCHAR(20) NOT NULL DEFAULT 'tiles',
  completed_s2_units_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  current_s3_unit VARCHAR(60) NOT NULL DEFAULT 's3_pre_un',
  completed_s3_units_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  pronunciation_done_date VARCHAR(20),
  pronunciation_cycle_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE vocab_bank ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE vocab_bank ADD COLUMN IF NOT EXISTS is_abstract BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE student_vocab_progress ADD COLUMN IF NOT EXISTS s1_quiz_mode VARCHAR(20) NOT NULL DEFAULT 'meaning';
ALTER TABLE student_vocab_progress ADD COLUMN IF NOT EXISTS pronunciation_done_date VARCHAR(20);
ALTER TABLE student_vocab_progress ADD COLUMN IF NOT EXISTS pronunciation_cycle_json JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS student_vocab_attempts (
  id VARCHAR(100) PRIMARY KEY,
  user_id VARCHAR(80) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tier VARCHAR(20) NOT NULL,
  stage INTEGER NOT NULL,
  unit_key VARCHAR(40) NOT NULL,
  attempt_type VARCHAR(20) NOT NULL,
  total_count INTEGER NOT NULL,
  correct_count INTEGER NOT NULL,
  score_pct INTEGER NOT NULL,
  passed BOOLEAN NOT NULL DEFAULT FALSE,
  wrong_word_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vocab_bank_letter ON vocab_bank(initial_letter);
CREATE INDEX IF NOT EXISTS idx_vocab_bank_elem_unit ON vocab_bank(elem_unit_key);
CREATE INDEX IF NOT EXISTS idx_vocab_bank_mh_unit ON vocab_bank(mh_unit_key);
CREATE INDEX IF NOT EXISTS idx_vocab_units_stage ON vocab_units(stage, tier, sort_order);
CREATE INDEX IF NOT EXISTS idx_vocab_attempts_user ON student_vocab_attempts(user_id, stage, created_at DESC);

-- ============================================================================
-- SEASONAL BONUS SONGS (CHRISTMAS CAROLS / POP SONGS / YOUTUBE & MP3)
-- ============================================================================
CREATE TABLE IF NOT EXISTS seasonal_songs (
  id VARCHAR(80) PRIMARY KEY,
  season_key VARCHAR(40) NOT NULL DEFAULT 'christmas',
  season_label VARCHAR(100) NOT NULL DEFAULT '12월 크리스마스 스페셜',
  track VARCHAR(20) NOT NULL DEFAULT 'junior',
  title TEXT NOT NULL,
  subtitle_kr TEXT NOT NULL DEFAULT '',
  artist_label TEXT NOT NULL DEFAULT 'Traditional Christmas Carol',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  youtube_url TEXT NOT NULL DEFAULT '',
  audio_mime VARCHAR(80) NOT NULL DEFAULT '',
  audio_filename TEXT NOT NULL DEFAULT '',
  audio_bytes BYTEA,
  raw_lyrics TEXT NOT NULL DEFAULT '',
  lines_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  vocab_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS student_song_progress (
  id VARCHAR(160) PRIMARY KEY,
  user_id VARCHAR(80) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  song_id VARCHAR(80) NOT NULL REFERENCES seasonal_songs(id) ON DELETE CASCADE,
  week1_done BOOLEAN NOT NULL DEFAULT FALSE,
  week2_done BOOLEAN NOT NULL DEFAULT FALSE,
  week3_done BOOLEAN NOT NULL DEFAULT FALSE,
  week4_done BOOLEAN NOT NULL DEFAULT FALSE,
  practice_days_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  quiz_best_score INTEGER NOT NULL DEFAULT 0,
  recording_id VARCHAR(80),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_seasonal_songs_track ON seasonal_songs(is_active, track, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_student_song_progress_user ON student_song_progress(user_id, song_id);

-- ============================================================================
-- 10-STAGE STORYBOOK GRAMMAR CURRICULUM & DAILY 5-MINUTE GRAMMAR GYM
-- ============================================================================
ALTER TABLE vocab_chunks ADD COLUMN IF NOT EXISTS grammar_json JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS student_grammar_progress (
  user_id VARCHAR(80) PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  current_stage INTEGER NOT NULL DEFAULT 1,
  current_unit_id VARCHAR(40) NOT NULL DEFAULT 's1_u1',
  completed_units_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  warmup_done_date VARCHAR(20),
  lesson_done_date VARCHAR(20),
  weak_tags_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  weak_streaks_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  unit_mastery_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  stage_boss_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  total_stars INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE student_grammar_progress ADD COLUMN IF NOT EXISTS weak_streaks_json JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE student_grammar_progress ADD COLUMN IF NOT EXISTS unit_mastery_json JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE student_grammar_progress ADD COLUMN IF NOT EXISTS stage_boss_json JSONB NOT NULL DEFAULT '{}'::jsonb;

-- ============================================================================
-- KINDERGARTEN PRE-GRAMMAR PHONICS + DOLCH SIGHT WORDS TRACK
-- ============================================================================
CREATE TABLE IF NOT EXISTS student_phonics_progress (
  user_id VARCHAR(80) PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  track_mode VARCHAR(20) NOT NULL DEFAULT 'grammar',
  current_step INTEGER NOT NULL DEFAULT 1,
  current_book_idx INTEGER NOT NULL DEFAULT 1,
  completed_books_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  phoneme_mastery_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  sight_word_mastery_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  daily_session_count INTEGER NOT NULL DEFAULT 0,
  daily_done_date VARCHAR(20),
  weak_phonemes_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  weak_sight_words_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  step_test_history_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  step_passed_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  graduated_to_grammar BOOLEAN NOT NULL DEFAULT FALSE,
  total_stars INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS student_alphabet_progress (
  user_id VARCHAR(50) PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  current_island INTEGER NOT NULL DEFAULT 1,
  mastered_letters_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  island_stars_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  final_challenge_passed BOOLEAN NOT NULL DEFAULT FALSE,
  final_best_score INTEGER NOT NULL DEFAULT 0,
  total_stars INTEGER NOT NULL DEFAULT 0,
  last_studied_date VARCHAR(20),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- PHASE 1: MULTI-ACADEMY + PERSONAL MEMBER AUTHENTICATION & TENANT ISOLATION
-- ============================================================================
CREATE TABLE IF NOT EXISTS academies (
  id VARCHAR(80) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  join_code VARCHAR(16) UNIQUE,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  ai_generation_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  approved_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS academy_join_requests (
  id VARCHAR(80) PRIMARY KEY,
  user_id VARCHAR(80) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  academy_id VARCHAR(80) NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  resolved_by_teacher_id VARCHAR(80)
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash VARCHAR(64) PRIMARY KEY,
  actor_type VARCHAR(20) NOT NULL,
  actor_id VARCHAR(80) NOT NULL,
  academy_id VARCHAR(80),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS content_visibility (
  content_key VARCHAR(120) PRIMARY KEY,
  academy_id VARCHAR(80) NOT NULL DEFAULT 'acad_bada',
  visibility VARCHAR(20) NOT NULL DEFAULT 'academy_only',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE teachers ALTER COLUMN password_hash TYPE TEXT;
ALTER TABLE teachers ADD COLUMN IF NOT EXISTS academy_id VARCHAR(80) NOT NULL DEFAULT 'acad_bada';
ALTER TABLE teachers ADD COLUMN IF NOT EXISTS is_super_admin BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE users ADD COLUMN IF NOT EXISTS account_type VARCHAR(20) NOT NULL DEFAULT 'academy';
ALTER TABLE users ADD COLUMN IF NOT EXISTS academy_id VARCHAR(80);
ALTER TABLE users ADD COLUMN IF NOT EXISTS email VARCHAR(160);
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS login_id VARCHAR(60);
ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_provider VARCHAR(30) NOT NULL DEFAULT 'local';
ALTER TABLE users ADD COLUMN IF NOT EXISTS provider_uid VARCHAR(160);
ALTER TABLE users ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

ALTER TABLE users ALTER COLUMN teacher_id DROP NOT NULL;
ALTER TABLE users ALTER COLUMN teacher_id DROP DEFAULT;
ALTER TABLE users ALTER COLUMN current_book_id DROP NOT NULL;
ALTER TABLE users ALTER COLUMN current_book_id SET DEFAULT '';
ALTER TABLE users ALTER COLUMN audio_w1_url SET DEFAULT '';
ALTER TABLE users ALTER COLUMN audio_w4_url SET DEFAULT '';
ALTER TABLE users ALTER COLUMN strengths_json SET DEFAULT '[]'::jsonb;
ALTER TABLE users ALTER COLUMN weaknesses_json SET DEFAULT '[]'::jsonb;

ALTER TABLE books ADD COLUMN IF NOT EXISTS academy_id VARCHAR(80) NOT NULL DEFAULT 'acad_bada';
ALTER TABLE books ADD COLUMN IF NOT EXISTS visibility VARCHAR(20) NOT NULL DEFAULT 'academy_only';

ALTER TABLE seasonal_songs ADD COLUMN IF NOT EXISTS academy_id VARCHAR(80) NOT NULL DEFAULT 'acad_bada';
ALTER TABLE seasonal_songs ADD COLUMN IF NOT EXISTS visibility VARCHAR(20) NOT NULL DEFAULT 'academy_only';

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower
  ON users (LOWER(email)) WHERE email IS NOT NULL AND deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_teachers_email_lower
  ON teachers (LOWER(email));
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_academy_login_id
  ON users (academy_id, LOWER(login_id)) WHERE academy_id IS NOT NULL AND login_id IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_auth_sessions_actor
  ON auth_sessions (actor_type, actor_id);
CREATE INDEX IF NOT EXISTS idx_join_requests_academy
  ON academy_join_requests (academy_id, status);

-- ============================================================================
-- PHASE 1-A: PLATFORM ADMIN CONSOLE, APPROVAL SETTINGS, MONITORING & AUDIT
-- ============================================================================
CREATE TABLE IF NOT EXISTS platform_settings (
  setting_key VARCHAR(80) PRIMARY KEY,
  setting_value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_usage_logs (
  id SERIAL PRIMARY KEY,
  academy_id VARCHAR(80),
  actor_id VARCHAR(80),
  action VARCHAR(60) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  actor_id VARCHAR(80),
  actor_email VARCHAR(160),
  actor_name VARCHAR(80),
  action VARCHAR(60) NOT NULL,
  target_type VARCHAR(40),
  target_id VARCHAR(120),
  detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'active';
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE teachers ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_ai_usage_academy_created
  ON ai_usage_logs (academy_id, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created
  ON audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_users_account_status
  ON users (account_type, status) WHERE deleted_at IS NULL;

-- ============================================================================
-- PHASE 2: FAMILY ACCOUNTS & 1-TIME 72-HOUR STUDENT TRANSFER CODES
-- ============================================================================
CREATE TABLE IF NOT EXISTS families (
  id VARCHAR(80) PRIMARY KEY,
  owner_user_id VARCHAR(80) NOT NULL UNIQUE,
  parent_pin_hash TEXT NOT NULL,
  family_name VARCHAR(80),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS student_transfer_codes (
  code VARCHAR(20) PRIMARY KEY,
  student_id VARCHAR(80) NOT NULL,
  source_academy_id VARCHAR(80),
  created_by_teacher_id VARCHAR(80),
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  used_by_actor_id VARCHAR(80),
  used_mode VARCHAR(30),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS family_id VARCHAR(80);
ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS active_profile_user_id VARCHAR(80);
ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS parent_unlocked_until TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_users_family_id
  ON users (family_id) WHERE family_id IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_transfer_codes_student
  ON student_transfer_codes (student_id, created_at DESC);

CREATE TABLE IF NOT EXISTS student_study_logs (
  id SERIAL PRIMARY KEY,
  user_id VARCHAR(80) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  academy_id VARCHAR(80),
  study_date VARCHAR(10) NOT NULL,
  session_type VARCHAR(40) NOT NULL,
  target_id VARCHAR(160),
  target_label VARCHAR(200),
  score_pct INTEGER,
  correct_count INTEGER,
  total_count INTEGER,
  progress_pct INTEGER,
  weak_items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  meta_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_study_logs_user_date
  ON student_study_logs (user_id, study_date DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_study_logs_academy_date
  ON student_study_logs (academy_id, study_date DESC);

-- ============================================================================
-- PHASE 3: BUNDLE PRINT & BINDING ORDERS (HQ BINDING & DELIVERY)
-- ============================================================================
CREATE TABLE IF NOT EXISTS print_orders (
  id VARCHAR(80) PRIMARY KEY,
  order_code VARCHAR(32) NOT NULL UNIQUE,
  requester_type VARCHAR(20) NOT NULL,
  requester_id VARCHAR(80) NOT NULL,
  requester_name VARCHAR(80) NOT NULL,
  requester_email VARCHAR(140),
  academy_id VARCHAR(80),
  academy_name VARCHAR(100),
  student_id VARCHAR(80) NOT NULL,
  student_name VARCHAR(80) NOT NULL,
  bundle_title VARCHAR(160) NOT NULL,
  period_days INTEGER NOT NULL DEFAULT 20,
  layout_mode VARCHAR(24) NOT NULL DEFAULT 'single_a4',
  binding_type VARCHAR(30) NOT NULL DEFAULT 'spring',
  copies INTEGER NOT NULL DEFAULT 1,
  estimated_pages INTEGER NOT NULL DEFAULT 0,
  bundle_config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  recipient_name VARCHAR(80) NOT NULL,
  recipient_phone VARCHAR(40) NOT NULL,
  postal_code VARCHAR(16),
  address_line1 VARCHAR(200) NOT NULL,
  address_line2 VARCHAR(200),
  delivery_memo TEXT,
  status VARCHAR(24) NOT NULL DEFAULT 'requested',
  tracking_carrier VARCHAR(60),
  tracking_number VARCHAR(80),
  admin_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_print_orders_requester
  ON print_orders (requester_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_print_orders_academy
  ON print_orders (academy_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_print_orders_status
  ON print_orders (status, created_at DESC);

-- ============================================================================
-- PHASE 4: STRUCTURED LEARNING REPORTS, PARENT SHARE LINKS & RECORDING REVIEW
-- ============================================================================
CREATE TABLE IF NOT EXISTS student_learning_reports (
  id VARCHAR(80) PRIMARY KEY,
  share_token VARCHAR(48) NOT NULL UNIQUE,
  user_id VARCHAR(80) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  academy_id VARCHAR(80),
  period_type VARCHAR(16) NOT NULL,
  period_key VARCHAR(20) NOT NULL,
  start_date VARCHAR(10) NOT NULL,
  end_date VARCHAR(10) NOT NULL,
  teacher_id VARCHAR(80),
  teacher_name VARCHAR(80),
  teacher_comment TEXT NOT NULL DEFAULT '',
  home_tip TEXT NOT NULL DEFAULT '',
  include_recording BOOLEAN NOT NULL DEFAULT FALSE,
  snapshot_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  shared_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_learning_reports_user_period
  ON student_learning_reports (user_id, period_type, period_key);
CREATE INDEX IF NOT EXISTS idx_learning_reports_academy_period
  ON student_learning_reports (academy_id, period_type, period_key);

ALTER TABLE student_recordings ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

-- ============================================================================
-- PHASE 5: FULL 315 DOLCH SIGHT WORDS MASTER BANK & PROGRESS
-- ============================================================================
CREATE TABLE IF NOT EXISTS dolch_sight_words (
  id VARCHAR(80) PRIMARY KEY,
  word VARCHAR(60) NOT NULL,
  word_lower VARCHAR(60) NOT NULL UNIQUE,
  category VARCHAR(24) NOT NULL,
  category_label_kr VARCHAR(60) NOT NULL,
  tier_order INTEGER NOT NULL,
  sort_order INTEGER NOT NULL,
  meaning_kr VARCHAR(120) NOT NULL,
  short_meaning_kr VARCHAR(60) NOT NULL,
  is_heart_word BOOLEAN NOT NULL DEFAULT FALSE,
  heart_part VARCHAR(24) NOT NULL DEFAULT '',
  heart_tip_kr VARCHAR(160) NOT NULL DEFAULT '',
  example_en TEXT NOT NULL DEFAULT '',
  example_kr TEXT NOT NULL DEFAULT '',
  phonics_step INTEGER,
  image_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dolch_sight_words_cat
  ON dolch_sight_words (category, sort_order);
CREATE INDEX IF NOT EXISTS idx_dolch_sight_words_tier
  ON dolch_sight_words (tier_order, sort_order);

CREATE TABLE IF NOT EXISTS student_sight_word_progress (
  user_id VARCHAR(80) PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  current_category VARCHAR(24) NOT NULL DEFAULT 'pre_k',
  mastery_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  weak_words_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  daily_done_date VARCHAR(10),
  daily_session_count INTEGER NOT NULL DEFAULT 0,
  total_stars INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- PHASE 6: STANDALONE LIFE BASICS SESSION (5 THEMES)
-- ============================================================================
CREATE TABLE IF NOT EXISTS student_life_basics_progress (
  user_id VARCHAR(80) PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  theme_stats_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  daily_done_date VARCHAR(10),
  total_sessions INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- PHASE 7: SUPER-ADMIN QA PREVIEW / IMPERSONATION
-- ============================================================================
ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS impersonate_actor_type VARCHAR(20);
ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS impersonate_actor_id VARCHAR(80);
