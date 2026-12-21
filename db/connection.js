/**
 * Database connection management (PostgreSQL Primary + SQLite Fallback),
 * shared schema initialization, hashing, JSON parsing, and KST date utilities.
 */

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");
const { analyzeTextWithLLM } = require("../ai-engine");
const {
  INITIAL_TEACHERS,
  INITIAL_BOOKS,
  INITIAL_USERS,
  INITIAL_PHONICS_CURRICULUM
} = require("./seeds");

const ROOT_DIR = path.resolve(__dirname, "..");

function loadDotEnv() {
  const envPath = path.join(ROOT_DIR, ".env");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^['"]|['"]$/g, "");
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadDotEnv();

const DEFAULT_ACADEMY_ID = "acad_bada";
const VOCAB_TIER_KEYS = ["elem_800", "mid_high", "all", "mid_advanced", "essential_forms"];
const JOIN_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateJoinCode(length = 6) {
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += JOIN_CODE_ALPHABET[bytes[i] % JOIN_CODE_ALPHABET.length];
  }
  return out;
}

function legacySha256Hash(pw) {
  return crypto
    .createHash("sha256")
    .update(`bada_salt_v1:${String(pw || "").trim()}`)
    .digest("hex");
}

function hashPassword(pw) {
  const raw = String(pw || "").trim();
  const salt = crypto.randomBytes(16).toString("hex");
  const key = crypto.scryptSync(raw, salt, 32).toString("hex");
  return `scrypt$${salt}$${key}`;
}

function verifyPassword(rawPw, storedHash) {
  const raw = String(rawPw || "").trim();
  const stored = String(storedHash || "").trim();
  if (!raw || !stored) return { ok: false, needsUpgrade: false };

  if (stored.startsWith("scrypt$")) {
    const parts = stored.split("$");
    if (parts.length !== 3) return { ok: false, needsUpgrade: false };
    const [, salt, hexKey] = parts;
    if (!salt || !hexKey) return { ok: false, needsUpgrade: false };
    try {
      const derived = crypto.scryptSync(raw, salt, 32);
      const expected = Buffer.from(hexKey, "hex");
      if (derived.length !== expected.length) return { ok: false, needsUpgrade: false };
      return { ok: crypto.timingSafeEqual(derived, expected), needsUpgrade: false };
    } catch (_) {
      return { ok: false, needsUpgrade: false };
    }
  }

  // Legacy 64-char static-salt SHA-256 hash support
  try {
    const legacy = Buffer.from(legacySha256Hash(raw), "hex");
    const expected = Buffer.from(stored, "hex");
    if (legacy.length !== expected.length) return { ok: false, needsUpgrade: false };
    const ok = crypto.timingSafeEqual(legacy, expected);
    return { ok, needsUpgrade: ok };
  } catch (_) {
    return { ok: false, needsUpgrade: false };
  }
}

function hashText(text) {
  return crypto
    .createHash("sha256")
    .update(text.trim().replace(/\s+/g, " ").toLowerCase())
    .digest("hex")
    .slice(0, 24);
}

/**
 * Safely parses JSONB values (object/array in PostgreSQL or string in SQLite)
 * supporting both arrays and plain objects depending on `fallback`.
 */
function parseJsonField(val, fallback = []) {
  const expectArray = Array.isArray(fallback);
  if (val == null) return fallback;
  if (expectArray && Array.isArray(val)) return val;
  if (!expectArray && typeof val === "object" && !Array.isArray(val)) return val;
  if (typeof val !== "string") return fallback;
  try {
    const parsed = JSON.parse(val);
    if (expectArray) return Array.isArray(parsed) ? parsed : fallback;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : fallback;
  } catch (_) {
    return fallback;
  }
}

function getKstTodayDateString() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
}

// ============================================================================
// ENGINE 1: SQLITE FALLBACK / LOCAL CACHE
// ============================================================================
const DB_PATH = process.env.SQLITE_DB_PATH
  ? path.resolve(process.env.SQLITE_DB_PATH)
  : path.join(ROOT_DIR, "bada_english.sqlite");
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const sqliteDb = new DatabaseSync(DB_PATH);

function initSqliteDatabase() {
  sqliteDb.exec(`
    CREATE TABLE IF NOT EXISTS teachers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'teacher',
      title_label TEXT NOT NULL DEFAULT '전담 코칭 강사',
      email TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS books (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      subtitle_kr TEXT NOT NULL,
      level TEXT NOT NULL,
      grade_recommended TEXT NOT NULL,
      full_text TEXT NOT NULL,
      text_hash TEXT NOT NULL,
      cover_theme TEXT DEFAULT 'aqua'
    );

    CREATE TABLE IF NOT EXISTS vocab_chunks (
      text_hash TEXT PRIMARY KEY,
      book_id TEXT,
      raw_text TEXT NOT NULL,
      vocab_json TEXT NOT NULL,
      chunks_json TEXT NOT NULL,
      core_expressions_json TEXT NOT NULL,
      sentence_translations_json TEXT DEFAULT '[]',
      speaking_questions_json TEXT DEFAULT '[]',
      lookup_count INTEGER DEFAULT 1,
      extraction_source TEXT DEFAULT 'LLM_INITIAL_EXTRACT',
      created_at TEXT NOT NULL,
      last_hit_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      grade_label TEXT NOT NULL,
      grade_group TEXT NOT NULL,
      age INTEGER NOT NULL,
      level TEXT NOT NULL,
      current_book_id TEXT NOT NULL,
      pin_code TEXT NOT NULL DEFAULT '1234',
      teacher_id TEXT DEFAULT 'tch_emma',
      classcard_level INTEGER DEFAULT 2,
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
      strengths_json TEXT NOT NULL,
      weaknesses_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cache_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      timestamp TEXT NOT NULL,
      text_preview TEXT NOT NULL,
      text_hash TEXT NOT NULL,
      status TEXT NOT NULL,
      detail TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS student_recordings (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      book_id TEXT NOT NULL,
      week_num INTEGER NOT NULL DEFAULT 1,
      repeat_num INTEGER NOT NULL DEFAULT 1,
      transcript TEXT DEFAULT '',
      audio_data_url TEXT NOT NULL,
      ai_feedback_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tts_audio_cache (
      cache_key TEXT PRIMARY KEY,
      content_type TEXT NOT NULL DEFAULT 'audio/mpeg',
      audio_bytes BLOB NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS phonics_curriculum (
      id TEXT PRIMARY KEY,
      level_label TEXT NOT NULL,
      title_kr TEXT NOT NULL,
      desc_kr TEXT NOT NULL,
      phonics_words_json TEXT NOT NULL DEFAULT '[]',
      basic_words_json TEXT NOT NULL DEFAULT '[]',
      sort_order INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS vocab_bank (
      id TEXT PRIMARY KEY,
      word TEXT UNIQUE NOT NULL,
      display_word TEXT NOT NULL,
      meaning_kr TEXT NOT NULL,
      initial_letter TEXT NOT NULL,
      is_elem_800 INTEGER NOT NULL DEFAULT 0,
      is_mid_high INTEGER NOT NULL DEFAULT 0,
      elem_no INTEGER,
      mh_no INTEGER,
      elem_unit_key TEXT,
      mh_unit_key TEXT,
      image_url TEXT,
      is_abstract INTEGER NOT NULL DEFAULT 0,
      phonics_spans_json TEXT NOT NULL DEFAULT '[]',
      phonics_unit_ids_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS vocab_units (
      id TEXT PRIMARY KEY,
      tier TEXT NOT NULL,
      stage INTEGER NOT NULL,
      unit_key TEXT NOT NULL,
      title_kr TEXT NOT NULL,
      rule_summary_kr TEXT NOT NULL,
      word_count INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS vocab_affix_items (
      id TEXT PRIMARY KEY,
      unit_id TEXT NOT NULL,
      affix TEXT NOT NULL,
      affix_type TEXT NOT NULL,
      affix_meaning_kr TEXT NOT NULL,
      root_word TEXT NOT NULL,
      root_meaning_kr TEXT NOT NULL,
      root_pos TEXT NOT NULL,
      derived_word TEXT NOT NULL,
      derived_meaning_kr TEXT NOT NULL,
      derived_pos TEXT NOT NULL,
      explanation_kr TEXT NOT NULL,
      root_in_pdf INTEGER NOT NULL DEFAULT 1,
      derived_in_pdf INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS student_vocab_progress (
      user_id TEXT PRIMARY KEY,
      vocab_tier TEXT NOT NULL DEFAULT 'all',
      s1_quiz_mode TEXT NOT NULL DEFAULT 'meaning',
      current_stage INTEGER NOT NULL DEFAULT 1,
      current_unit_key TEXT NOT NULL DEFAULT 'A',
      unit_started_at TEXT NOT NULL,
      completed_s1_units_json TEXT NOT NULL DEFAULT '[]',
      early_test_unlocked INTEGER NOT NULL DEFAULT 0,
      current_s2_unit TEXT NOT NULL DEFAULT 's2_long_a',
      s2_input_mode TEXT NOT NULL DEFAULT 'tiles',
      completed_s2_units_json TEXT NOT NULL DEFAULT '[]',
      current_s3_unit TEXT NOT NULL DEFAULT 's3_pre_un',
      completed_s3_units_json TEXT NOT NULL DEFAULT '[]',
      pronunciation_done_date TEXT,
      pronunciation_cycle_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS student_vocab_attempts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      tier TEXT NOT NULL,
      stage INTEGER NOT NULL,
      unit_key TEXT NOT NULL,
      attempt_type TEXT NOT NULL,
      total_count INTEGER NOT NULL,
      correct_count INTEGER NOT NULL,
      score_pct INTEGER NOT NULL,
      passed INTEGER NOT NULL DEFAULT 0,
      wrong_word_ids_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_vocab_bank_letter ON vocab_bank(initial_letter);
    CREATE INDEX IF NOT EXISTS idx_vocab_bank_elem_unit ON vocab_bank(elem_unit_key);
    CREATE INDEX IF NOT EXISTS idx_vocab_bank_mh_unit ON vocab_bank(mh_unit_key);
    CREATE INDEX IF NOT EXISTS idx_vocab_units_stage ON vocab_units(stage, tier, sort_order);
    CREATE INDEX IF NOT EXISTS idx_vocab_attempts_user ON student_vocab_attempts(user_id, stage, created_at DESC);

    CREATE TABLE IF NOT EXISTS seasonal_songs (
      id TEXT PRIMARY KEY,
      season_key TEXT NOT NULL DEFAULT 'christmas',
      season_label TEXT NOT NULL DEFAULT '12월 크리스마스 스페셜',
      track TEXT NOT NULL DEFAULT 'junior',
      title TEXT NOT NULL,
      subtitle_kr TEXT NOT NULL DEFAULT '',
      artist_label TEXT NOT NULL DEFAULT 'Traditional Christmas Carol',
      is_active INTEGER NOT NULL DEFAULT 1,
      youtube_url TEXT NOT NULL DEFAULT '',
      audio_mime TEXT NOT NULL DEFAULT '',
      audio_filename TEXT NOT NULL DEFAULT '',
      audio_bytes BLOB,
      raw_lyrics TEXT NOT NULL DEFAULT '',
      lines_json TEXT NOT NULL DEFAULT '[]',
      vocab_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS student_song_progress (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      song_id TEXT NOT NULL,
      week1_done INTEGER NOT NULL DEFAULT 0,
      week2_done INTEGER NOT NULL DEFAULT 0,
      week3_done INTEGER NOT NULL DEFAULT 0,
      week4_done INTEGER NOT NULL DEFAULT 0,
      practice_days_json TEXT NOT NULL DEFAULT '[]',
      quiz_best_score INTEGER NOT NULL DEFAULT 0,
      recording_id TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_seasonal_songs_track ON seasonal_songs(is_active, track, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_student_song_progress_user ON student_song_progress(user_id, song_id);

    CREATE TABLE IF NOT EXISTS student_grammar_progress (
      user_id TEXT PRIMARY KEY,
      current_stage INTEGER NOT NULL DEFAULT 1,
      current_unit_id TEXT NOT NULL DEFAULT 's1_u1',
      completed_units_json TEXT NOT NULL DEFAULT '[]',
      warmup_done_date TEXT,
      lesson_done_date TEXT,
      weak_tags_json TEXT NOT NULL DEFAULT '{}',
      weak_streaks_json TEXT NOT NULL DEFAULT '{}',
      unit_mastery_json TEXT NOT NULL DEFAULT '{}',
      stage_boss_json TEXT NOT NULL DEFAULT '{}',
      total_stars INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS student_phonics_progress (
      user_id TEXT PRIMARY KEY,
      track_mode TEXT NOT NULL DEFAULT 'grammar',
      current_step INTEGER NOT NULL DEFAULT 1,
      current_book_idx INTEGER NOT NULL DEFAULT 1,
      completed_books_json TEXT NOT NULL DEFAULT '[]',
      phoneme_mastery_json TEXT NOT NULL DEFAULT '{}',
      sight_word_mastery_json TEXT NOT NULL DEFAULT '{}',
      daily_session_count INTEGER NOT NULL DEFAULT 0,
      daily_done_date TEXT,
      weak_phonemes_json TEXT NOT NULL DEFAULT '[]',
      weak_sight_words_json TEXT NOT NULL DEFAULT '[]',
      step_test_history_json TEXT NOT NULL DEFAULT '[]',
      step_passed_json TEXT NOT NULL DEFAULT '{}',
      graduated_to_grammar INTEGER NOT NULL DEFAULT 0,
      total_stars INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS student_alphabet_progress (
      user_id TEXT PRIMARY KEY,
      current_island INTEGER NOT NULL DEFAULT 1,
      mastered_letters_json TEXT NOT NULL DEFAULT '{}',
      island_stars_json TEXT NOT NULL DEFAULT '{}',
      final_challenge_passed INTEGER NOT NULL DEFAULT 0,
      final_best_score INTEGER NOT NULL DEFAULT 0,
      total_stars INTEGER NOT NULL DEFAULT 0,
      last_studied_date TEXT,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS dolch_sight_words (
      id TEXT PRIMARY KEY,
      word TEXT NOT NULL,
      word_lower TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      category_label_kr TEXT NOT NULL,
      tier_order INTEGER NOT NULL,
      sort_order INTEGER NOT NULL,
      meaning_kr TEXT NOT NULL,
      short_meaning_kr TEXT NOT NULL,
      is_heart_word INTEGER NOT NULL DEFAULT 0,
      heart_part TEXT NOT NULL DEFAULT '',
      heart_tip_kr TEXT NOT NULL DEFAULT '',
      example_en TEXT NOT NULL DEFAULT '',
      example_kr TEXT NOT NULL DEFAULT '',
      phonics_step INTEGER,
      image_url TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS student_sight_word_progress (
      user_id TEXT PRIMARY KEY,
      current_category TEXT NOT NULL DEFAULT 'pre_k',
      mastery_json TEXT NOT NULL DEFAULT '{}',
      weak_words_json TEXT NOT NULL DEFAULT '[]',
      daily_done_date TEXT,
      daily_session_count INTEGER NOT NULL DEFAULT 0,
      total_stars INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS student_life_basics_progress (
      user_id TEXT PRIMARY KEY,
      theme_stats_json TEXT NOT NULL DEFAULT '{}',
      daily_done_date TEXT,
      total_sessions INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS academies (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      join_code TEXT UNIQUE,
      status TEXT NOT NULL DEFAULT 'pending',
      ai_generation_enabled INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      approved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS academy_join_requests (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      academy_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      requested_at TEXT NOT NULL,
      resolved_at TEXT,
      resolved_by_teacher_id TEXT
    );

    CREATE TABLE IF NOT EXISTS auth_sessions (
      token_hash TEXT PRIMARY KEY,
      actor_type TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      academy_id TEXT,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS content_visibility (
      content_key TEXT PRIMARY KEY,
      academy_id TEXT NOT NULL DEFAULT 'acad_bada',
      visibility TEXT NOT NULL DEFAULT 'academy_only',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS platform_settings (
      setting_key TEXT PRIMARY KEY,
      setting_value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_usage_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      academy_id TEXT,
      actor_id TEXT,
      action TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id TEXT,
      actor_email TEXT,
      actor_name TEXT,
      action TEXT NOT NULL,
      target_type TEXT,
      target_id TEXT,
      detail TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS families (
      id TEXT PRIMARY KEY,
      owner_user_id TEXT NOT NULL UNIQUE,
      parent_pin_hash TEXT NOT NULL,
      family_name TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS student_transfer_codes (
      code TEXT PRIMARY KEY,
      student_id TEXT NOT NULL,
      source_academy_id TEXT,
      created_by_teacher_id TEXT,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      used_by_actor_id TEXT,
      used_mode TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS student_study_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      academy_id TEXT,
      study_date TEXT NOT NULL,
      session_type TEXT NOT NULL,
      target_id TEXT,
      target_label TEXT,
      score_pct INTEGER,
      correct_count INTEGER,
      total_count INTEGER,
      progress_pct INTEGER,
      weak_items_json TEXT NOT NULL DEFAULT '[]',
      meta_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS print_orders (
      id TEXT PRIMARY KEY,
      order_code TEXT NOT NULL UNIQUE,
      requester_type TEXT NOT NULL,
      requester_id TEXT NOT NULL,
      requester_name TEXT NOT NULL,
      requester_email TEXT,
      academy_id TEXT,
      academy_name TEXT,
      student_id TEXT NOT NULL,
      student_name TEXT NOT NULL,
      bundle_title TEXT NOT NULL,
      period_days INTEGER NOT NULL DEFAULT 20,
      layout_mode TEXT NOT NULL DEFAULT 'single_a4',
      binding_type TEXT NOT NULL DEFAULT 'spring',
      copies INTEGER NOT NULL DEFAULT 1,
      estimated_pages INTEGER NOT NULL DEFAULT 0,
      bundle_config_json TEXT NOT NULL DEFAULT '{}',
      recipient_name TEXT NOT NULL,
      recipient_phone TEXT NOT NULL,
      postal_code TEXT,
      address_line1 TEXT NOT NULL,
      address_line2 TEXT,
      delivery_memo TEXT,
      status TEXT NOT NULL DEFAULT 'requested',
      tracking_carrier TEXT,
      tracking_number TEXT,
      admin_note TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS student_learning_reports (
      id TEXT PRIMARY KEY,
      share_token TEXT NOT NULL UNIQUE,
      user_id TEXT NOT NULL,
      academy_id TEXT,
      period_type TEXT NOT NULL,
      period_key TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      teacher_id TEXT,
      teacher_name TEXT,
      teacher_comment TEXT NOT NULL DEFAULT '',
      home_tip TEXT NOT NULL DEFAULT '',
      include_recording INTEGER NOT NULL DEFAULT 0,
      snapshot_json TEXT NOT NULL DEFAULT '{}',
      shared_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  const upsertPhonicsStmt = sqliteDb.prepare(`
    INSERT INTO phonics_curriculum (id, level_label, title_kr, desc_kr, phonics_words_json, basic_words_json, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      level_label = excluded.level_label,
      title_kr = excluded.title_kr,
      desc_kr = excluded.desc_kr,
      phonics_words_json = excluded.phonics_words_json,
      basic_words_json = excluded.basic_words_json,
      sort_order = excluded.sort_order
  `);
  for (const tier of INITIAL_PHONICS_CURRICULUM) {
    upsertPhonicsStmt.run(
      tier.id,
      tier.level_label,
      tier.title_kr,
      tier.desc_kr,
      JSON.stringify(tier.phonics_words),
      JSON.stringify(tier.basic_words),
      tier.sort_order
    );
  }

  const alterStmts = [
    "ALTER TABLE users ADD COLUMN pin_code TEXT NOT NULL DEFAULT '1234'",
    "ALTER TABLE users ADD COLUMN teacher_id TEXT DEFAULT 'tch_director'",
    "ALTER TABLE users ADD COLUMN classcard_level INTEGER DEFAULT 2",
    "ALTER TABLE users ADD COLUMN classcard_mode TEXT DEFAULT 'both'",
    "ALTER TABLE users ADD COLUMN completed_books_json TEXT DEFAULT '[]'",
    "ALTER TABLE users ADD COLUMN daily_study_dates_json TEXT DEFAULT '{}'",
    "ALTER TABLE vocab_chunks ADD COLUMN sentence_translations_json TEXT DEFAULT '[]'",
    "ALTER TABLE vocab_chunks ADD COLUMN speaking_questions_json TEXT DEFAULT '[]'",
    "ALTER TABLE vocab_chunks ADD COLUMN page_illustrations_json TEXT DEFAULT '[]'",
    "ALTER TABLE vocab_chunks ADD COLUMN worksheets_json TEXT DEFAULT '{}'",
    "ALTER TABLE vocab_chunks ADD COLUMN grammar_json TEXT DEFAULT '{}'",
    "ALTER TABLE vocab_bank ADD COLUMN image_url TEXT",
    "ALTER TABLE vocab_bank ADD COLUMN is_abstract INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE student_vocab_progress ADD COLUMN s1_quiz_mode TEXT NOT NULL DEFAULT 'meaning'",
    "ALTER TABLE student_vocab_progress ADD COLUMN pronunciation_done_date TEXT",
    "ALTER TABLE student_vocab_progress ADD COLUMN pronunciation_cycle_json TEXT NOT NULL DEFAULT '{}'",
    "ALTER TABLE student_grammar_progress ADD COLUMN weak_streaks_json TEXT NOT NULL DEFAULT '{}'",
    "ALTER TABLE student_grammar_progress ADD COLUMN unit_mastery_json TEXT NOT NULL DEFAULT '{}'",
    "ALTER TABLE student_grammar_progress ADD COLUMN stage_boss_json TEXT NOT NULL DEFAULT '{}'",
    "ALTER TABLE books ADD COLUMN learning_goal TEXT NOT NULL DEFAULT 'story_comprehension'",
    "ALTER TABLE books ADD COLUMN pages_json TEXT NOT NULL DEFAULT '[]'",
    "ALTER TABLE books ADD COLUMN art_direction_json TEXT NOT NULL DEFAULT '{}'",
    "ALTER TABLE users ADD COLUMN alphabet_enabled INTEGER",
    "ALTER TABLE teachers ADD COLUMN academy_id TEXT DEFAULT 'acad_bada'",
    "ALTER TABLE teachers ADD COLUMN is_super_admin INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE users ADD COLUMN account_type TEXT NOT NULL DEFAULT 'academy'",
    "ALTER TABLE users ADD COLUMN academy_id TEXT",
    "ALTER TABLE users ADD COLUMN email TEXT",
    "ALTER TABLE users ADD COLUMN password_hash TEXT",
    "ALTER TABLE users ADD COLUMN login_id TEXT",
    "ALTER TABLE users ADD COLUMN auth_provider TEXT NOT NULL DEFAULT 'local'",
    "ALTER TABLE users ADD COLUMN provider_uid TEXT",
    "ALTER TABLE users ADD COLUMN deleted_at TEXT",
    "ALTER TABLE books ADD COLUMN academy_id TEXT NOT NULL DEFAULT 'acad_bada'",
    "ALTER TABLE books ADD COLUMN visibility TEXT NOT NULL DEFAULT 'academy_only'",
    "ALTER TABLE seasonal_songs ADD COLUMN academy_id TEXT NOT NULL DEFAULT 'acad_bada'",
    "ALTER TABLE seasonal_songs ADD COLUMN visibility TEXT NOT NULL DEFAULT 'academy_only'",
    "ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active'",
    "ALTER TABLE users ADD COLUMN last_login_at TEXT",
    "ALTER TABLE users ADD COLUMN created_at TEXT",
    "ALTER TABLE teachers ADD COLUMN last_login_at TEXT",
    "ALTER TABLE users ADD COLUMN family_id TEXT",
    "ALTER TABLE auth_sessions ADD COLUMN active_profile_user_id TEXT",
    "ALTER TABLE auth_sessions ADD COLUMN parent_unlocked_until TEXT",
    "ALTER TABLE auth_sessions ADD COLUMN impersonate_actor_type TEXT",
    "ALTER TABLE auth_sessions ADD COLUMN impersonate_actor_id TEXT",
    "ALTER TABLE student_recordings ADD COLUMN reviewed_at TEXT"
  ];
  for (const sql of alterStmts) {
    try {
      sqliteDb.exec(sql);
    } catch (_) {
      // Column already exists
    }
  }

  const indexStmts = [
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower ON users (LOWER(email)) WHERE email IS NOT NULL AND deleted_at IS NULL",
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_teachers_email_lower ON teachers (LOWER(email))",
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_academy_login_id ON users (academy_id, LOWER(login_id)) WHERE academy_id IS NOT NULL AND login_id IS NOT NULL AND deleted_at IS NULL",
    "CREATE INDEX IF NOT EXISTS idx_auth_sessions_actor ON auth_sessions (actor_type, actor_id)",
    "CREATE INDEX IF NOT EXISTS idx_join_requests_academy ON academy_join_requests (academy_id, status)",
    "CREATE INDEX IF NOT EXISTS idx_ai_usage_academy_created ON ai_usage_logs (academy_id, created_at)",
    "CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs (created_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_users_account_status ON users (account_type, status) WHERE deleted_at IS NULL",
    "CREATE INDEX IF NOT EXISTS idx_users_family_id ON users (family_id) WHERE family_id IS NOT NULL AND deleted_at IS NULL",
    "CREATE INDEX IF NOT EXISTS idx_transfer_codes_student ON student_transfer_codes (student_id, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_study_logs_user_date ON student_study_logs (user_id, study_date DESC, id DESC)",
    "CREATE INDEX IF NOT EXISTS idx_study_logs_academy_date ON student_study_logs (academy_id, study_date DESC)",
    "CREATE INDEX IF NOT EXISTS idx_print_orders_requester ON print_orders (requester_id, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_print_orders_academy ON print_orders (academy_id, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_print_orders_status ON print_orders (status, created_at DESC)",
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_learning_reports_user_period ON student_learning_reports (user_id, period_type, period_key)",
    "CREATE INDEX IF NOT EXISTS idx_learning_reports_academy_period ON student_learning_reports (academy_id, period_type, period_key)",
    "CREATE INDEX IF NOT EXISTS idx_dolch_sight_words_cat ON dolch_sight_words (category, sort_order)",
    "CREATE INDEX IF NOT EXISTS idx_dolch_sight_words_tier ON dolch_sight_words (tier_order, sort_order)"
  ];
  for (const sql of indexStmts) {
    try {
      sqliteDb.exec(sql);
    } catch (_) {
      // Index creation guard
    }
  }

  sqliteDb.exec("UPDATE users SET teacher_id = 'tch_director' WHERE teacher_id = 'tch_emma'");
  sqliteDb.exec("DELETE FROM teachers WHERE id = 'tch_emma'");

  const teacherCount = sqliteDb.prepare("SELECT COUNT(*) AS cnt FROM teachers").get().cnt;
  if (teacherCount === 0) {
    const insertTeacher = sqliteDb.prepare(`
      INSERT INTO teachers (id, name, role, title_label, email, password_hash, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const now = new Date().toISOString();
    for (const t of INITIAL_TEACHERS) {
      insertTeacher.run(t.id, t.name, t.role, t.title_label, t.email, hashPassword(t.password), now);
    }
  }

  const bookCount = sqliteDb.prepare("SELECT COUNT(*) AS cnt FROM books").get().cnt;
  if (bookCount === 0) {
    const insertBook = sqliteDb.prepare(`
      INSERT INTO books (id, title, subtitle_kr, level, grade_recommended, full_text, text_hash, cover_theme)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertVocab = sqliteDb.prepare(`
      INSERT OR IGNORE INTO vocab_chunks (
        text_hash, book_id, raw_text, vocab_json, chunks_json, core_expressions_json,
        sentence_translations_json, speaking_questions_json,
        lookup_count, extraction_source, created_at, last_hit_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'SEED_LLM_EXTRACTED', ?, ?)
    `);
    const now = new Date().toISOString();
    for (const b of INITIAL_BOOKS) {
      const tHash = hashText(b.full_text);
      insertBook.run(b.id, b.title, b.subtitle_kr, b.level, b.grade_recommended, b.full_text, tHash, b.cover_theme);
      const extracted = analyzeTextWithLLM(b.full_text, b.level);
      insertVocab.run(
        tHash,
        b.id,
        b.full_text.trim(),
        JSON.stringify(extracted.vocab),
        JSON.stringify(extracted.chunks),
        JSON.stringify(extracted.core_expressions),
        JSON.stringify(extracted.sentence_translations),
        JSON.stringify(extracted.speaking_questions),
        now,
        now
      );
    }

    const insertUser = sqliteDb.prepare(`
      INSERT INTO users (
        id, name, grade_label, grade_group, age, level, current_book_id,
        pin_code, teacher_id, classcard_level,
        progress_w1, progress_w2, progress_w3, progress_w4,
        audio_w1_url, audio_w4_url, w1_wpm, w4_wpm, w1_accuracy, w4_accuracy,
        strengths_json, weaknesses_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
      for (const u of INITIAL_USERS) {
        insertUser.run(
          u.id, u.name, u.grade_label, u.grade_group, u.age, u.level, u.current_book_id,
          u.pin_code || "1234", u.teacher_id || "tch_director", u.classcard_level || 2,
          u.progress_w1, u.progress_w2, u.progress_w3, u.progress_w4,
          u.audio_w1_url, u.audio_w4_url, u.w1_wpm, u.w4_wpm, u.w1_accuracy, u.w4_accuracy,
          JSON.stringify(u.strengths), JSON.stringify(u.weaknesses)
        );
      }
    }
  backfillMultiAcademySqlite();
}

function backfillMultiAcademySqlite() {
  const now = new Date().toISOString();
  const existingBada = sqliteDb
    .prepare("SELECT * FROM academies WHERE id = ? LIMIT 1")
    .get(DEFAULT_ACADEMY_ID);

  if (!existingBada) {
    let code = generateJoinCode();
    for (let i = 0; i < 20; i += 1) {
      const clash = sqliteDb.prepare("SELECT 1 FROM academies WHERE join_code = ? LIMIT 1").get(code);
      if (!clash) break;
      code = generateJoinCode();
    }
    sqliteDb
      .prepare(
        `INSERT INTO academies (id, name, join_code, status, ai_generation_enabled, created_at, approved_at)
         VALUES (?, 'BADA 영어', ?, 'active', 1, ?, ?)`
      )
      .run(DEFAULT_ACADEMY_ID, code, now, now);
  } else {
    let code = existingBada.join_code;
    if (!code) {
      for (let i = 0; i < 20; i += 1) {
        const cand = generateJoinCode();
        const clash = sqliteDb.prepare("SELECT 1 FROM academies WHERE join_code = ? LIMIT 1").get(cand);
        if (!clash) {
          code = cand;
          break;
        }
      }
    }
    sqliteDb
      .prepare(
        `UPDATE academies SET join_code = ?, status = 'active', ai_generation_enabled = 1 WHERE id = ?`
      )
      .run(code || generateJoinCode(), DEFAULT_ACADEMY_ID);
  }

  sqliteDb
    .prepare("UPDATE teachers SET is_super_admin = 1, academy_id = ? WHERE id = 'tch_director'")
    .run(DEFAULT_ACADEMY_ID);
  sqliteDb
    .prepare("UPDATE teachers SET academy_id = ? WHERE academy_id IS NULL OR academy_id = ''")
    .run(DEFAULT_ACADEMY_ID);
  sqliteDb
    .prepare("UPDATE users SET account_type = 'academy' WHERE account_type IS NULL OR account_type = ''")
    .run();
  sqliteDb
    .prepare(
      "UPDATE users SET academy_id = ? WHERE account_type = 'academy' AND (academy_id IS NULL OR academy_id = '')"
    )
    .run(DEFAULT_ACADEMY_ID);
  sqliteDb
    .prepare("UPDATE books SET academy_id = ? WHERE academy_id IS NULL OR academy_id = ''")
    .run(DEFAULT_ACADEMY_ID);
  sqliteDb
    .prepare("UPDATE books SET visibility = 'academy_only' WHERE visibility IS NULL OR visibility = ''")
    .run();
  sqliteDb
    .prepare("UPDATE seasonal_songs SET academy_id = ? WHERE academy_id IS NULL OR academy_id = ''")
    .run(DEFAULT_ACADEMY_ID);
  sqliteDb
    .prepare("UPDATE seasonal_songs SET visibility = 'academy_only' WHERE visibility IS NULL OR visibility = ''")
    .run();

  const visStmt = sqliteDb.prepare(
    `INSERT OR IGNORE INTO content_visibility (content_key, academy_id, visibility, updated_at)
     VALUES (?, ?, 'academy_only', ?)`
  );
  for (const key of VOCAB_TIER_KEYS) {
    visStmt.run(`vocab_tier:${key}`, DEFAULT_ACADEMY_ID, now);
  }

  sqliteDb
    .prepare(
      `INSERT OR IGNORE INTO platform_settings (setting_key, setting_value, updated_at)
       VALUES ('auto_approve_personal', 'false', ?)`
    )
    .run(now);
  sqliteDb.prepare("UPDATE users SET status = 'active' WHERE status IS NULL OR status = ''").run();
  sqliteDb.prepare("UPDATE users SET created_at = ? WHERE created_at IS NULL OR created_at = ''").run(now);
}

async function backfillMultiAcademyPostgres(pool) {
  const existingBadaRes = await pool.query("SELECT * FROM academies WHERE id = $1 LIMIT 1", [DEFAULT_ACADEMY_ID]);
  const existingBada = existingBadaRes.rows[0] || null;
  if (!existingBada) {
    let code = generateJoinCode();
    for (let i = 0; i < 20; i += 1) {
      const clash = await pool.query("SELECT 1 FROM academies WHERE join_code = $1 LIMIT 1", [code]);
      if (clash.rows.length === 0) break;
      code = generateJoinCode();
    }
    await pool.query(
      `INSERT INTO academies (id, name, join_code, status, ai_generation_enabled, created_at, approved_at)
       VALUES ($1, 'BADA 영어', $2, 'active', TRUE, NOW(), NOW())
       ON CONFLICT (id) DO NOTHING`,
      [DEFAULT_ACADEMY_ID, code]
    );
  } else {
    let code = existingBada.join_code;
    if (!code) {
      for (let i = 0; i < 20; i += 1) {
        const cand = generateJoinCode();
        const clash = await pool.query("SELECT 1 FROM academies WHERE join_code = $1 LIMIT 1", [cand]);
        if (clash.rows.length === 0) {
          code = cand;
          break;
        }
      }
    }
    await pool.query(
      `UPDATE academies SET join_code = $1, status = 'active', ai_generation_enabled = TRUE WHERE id = $2`,
      [code || generateJoinCode(), DEFAULT_ACADEMY_ID]
    );
  }

  await pool.query(
    "UPDATE teachers SET is_super_admin = TRUE, academy_id = $1 WHERE id = 'tch_director'",
    [DEFAULT_ACADEMY_ID]
  );
  await pool.query(
    "UPDATE teachers SET academy_id = $1 WHERE academy_id IS NULL OR academy_id = ''",
    [DEFAULT_ACADEMY_ID]
  );
  await pool.query(
    "UPDATE users SET account_type = 'academy' WHERE account_type IS NULL OR account_type = ''"
  );
  await pool.query(
    "UPDATE users SET academy_id = $1 WHERE account_type = 'academy' AND (academy_id IS NULL OR academy_id = '')",
    [DEFAULT_ACADEMY_ID]
  );
  await pool.query(
    "UPDATE books SET academy_id = $1 WHERE academy_id IS NULL OR academy_id = ''",
    [DEFAULT_ACADEMY_ID]
  );
  await pool.query(
    "UPDATE books SET visibility = 'academy_only' WHERE visibility IS NULL OR visibility = ''"
  );
  await pool.query(
    "UPDATE seasonal_songs SET academy_id = $1 WHERE academy_id IS NULL OR academy_id = ''",
    [DEFAULT_ACADEMY_ID]
  );
  await pool.query(
    "UPDATE seasonal_songs SET visibility = 'academy_only' WHERE visibility IS NULL OR visibility = ''"
  );

  for (const key of VOCAB_TIER_KEYS) {
    await pool.query(
      `INSERT INTO content_visibility (content_key, academy_id, visibility, updated_at)
       VALUES ($1, $2, 'academy_only', NOW())
       ON CONFLICT (content_key) DO NOTHING`,
      [`vocab_tier:${key}`, DEFAULT_ACADEMY_ID]
    );
  }

  await pool.query(
    `INSERT INTO platform_settings (setting_key, setting_value, updated_at)
     VALUES ('auto_approve_personal', 'false', NOW())
     ON CONFLICT (setting_key) DO NOTHING`
  );
  await pool.query("UPDATE users SET status = 'active' WHERE status IS NULL OR status = ''");
}

// ============================================================================
// ENGINE 2: POSTGRESQL PRIMARY ENGINE (LOCAL OR CLOUD)
// ============================================================================
let pgPool = null;
let activeDbEngine = "sqlite";

function formatPgError(err) {
  if (!err) return "unknown";
  if (err.message) return err.message;
  if (err.code) return String(err.code);
  if (Array.isArray(err.errors) && err.errors.length > 0) {
    const inner = err.errors
      .map((e) => e?.message || e?.code || String(e || ""))
      .filter(Boolean);
    if (inner.length > 0) return inner.join(", ");
  }
  return String(err);
}

async function initPostgresPoolIfConfigured() {
  const dbUrl = process.env.DATABASE_URL;
  const usePg = Boolean(dbUrl || process.env.PGHOST || process.env.USE_POSTGRES === "true");
  if (!usePg) {
    return false;
  }

  let Pool = null;
  try {
    ({ Pool } = require("pg"));
  } catch (_) {
    console.warn("⚠️ [BADA DB] 'pg' 패키지가 아직 설치되지 않아 내장 SQLite 모드로 동작합니다. (설치: npm install pg)");
    return false;
  }

  const poolConfig = dbUrl
    ? {
        connectionString: dbUrl,
        connectionTimeoutMillis: 15000,
        idleTimeoutMillis: 30000,
        keepAlive: true,
        ssl: process.env.PGSSLMODE === "require" || (dbUrl.includes("supabase") || dbUrl.includes("neon.tech"))
          ? { rejectUnauthorized: false }
          : false
      }
    : {
        host: process.env.PGHOST || "localhost",
        port: Number(process.env.PGPORT) || 5432,
        user: process.env.PGUSER || "postgres",
        password: process.env.PGPASSWORD || "postgres",
        database: process.env.PGDATABASE || "bada_english",
        connectionTimeoutMillis: 15000,
        idleTimeoutMillis: 30000,
        keepAlive: true
      };

  const MAX_CONNECT_ATTEMPTS = 8;
  const RETRY_DELAY_MS = 2000;
  let candidatePool = null;
  let lastConnectErr = null;

  for (let attempt = 1; attempt <= MAX_CONNECT_ATTEMPTS; attempt += 1) {
    const attemptPool = new Pool(poolConfig);
    try {
      await attemptPool.query("SELECT 1");
      candidatePool = attemptPool;
      break;
    } catch (err) {
      lastConnectErr = err;
      await attemptPool.end().catch(() => {});
      if (attempt < MAX_CONNECT_ATTEMPTS) {
        console.warn(
          `⏳ [BADA DB] PostgreSQL 연결 재시도 (${attempt}/${MAX_CONNECT_ATTEMPTS}): ${formatPgError(err)}`
        );
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
      }
    }
  }

  if (!candidatePool) {
    console.warn(
      `⚠️ [BADA DB] PostgreSQL 연결 실패 (${formatPgError(lastConnectErr)}) ➔ 내장 SQLite 엔진으로 자동 전환하여 실행합니다.`
    );
    return false;
  }

  try {

    const schemaSql = fs.readFileSync(path.join(ROOT_DIR, "schema.postgres.sql"), "utf8");
    await candidatePool.query(schemaSql);

    for (const tier of INITIAL_PHONICS_CURRICULUM) {
      await candidatePool.query(
        `INSERT INTO phonics_curriculum (id, level_label, title_kr, desc_kr, phonics_words_json, basic_words_json, sort_order)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7)
         ON CONFLICT (id) DO UPDATE SET
           level_label = EXCLUDED.level_label,
           title_kr = EXCLUDED.title_kr,
           desc_kr = EXCLUDED.desc_kr,
           phonics_words_json = EXCLUDED.phonics_words_json,
           basic_words_json = EXCLUDED.basic_words_json,
           sort_order = EXCLUDED.sort_order`,
        [
          tier.id,
          tier.level_label,
          tier.title_kr,
          tier.desc_kr,
          JSON.stringify(tier.phonics_words),
          JSON.stringify(tier.basic_words),
          tier.sort_order
        ]
      );
    }

    await candidatePool.query("UPDATE users SET teacher_id = 'tch_director' WHERE teacher_id = 'tch_emma'");
    await candidatePool.query("DELETE FROM teachers WHERE id = 'tch_emma'");

    const tRes = await candidatePool.query("SELECT COUNT(*)::int AS cnt FROM teachers");
    if (tRes.rows[0].cnt === 0) {
      for (const t of INITIAL_TEACHERS) {
        await candidatePool.query(
          `INSERT INTO teachers (id, name, role, title_label, email, password_hash)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (id) DO NOTHING`,
          [t.id, t.name, t.role, t.title_label, t.email, hashPassword(t.password)]
        );
      }
    }

    const { rows } = await candidatePool.query("SELECT COUNT(*)::int AS cnt FROM books");
    if (rows[0].cnt === 0) {
      for (const b of INITIAL_BOOKS) {
        const tHash = hashText(b.full_text);
        await candidatePool.query(
          `INSERT INTO books (id, title, subtitle_kr, level, grade_recommended, full_text, text_hash, cover_theme)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (id) DO NOTHING`,
          [b.id, b.title, b.subtitle_kr, b.level, b.grade_recommended, b.full_text, tHash, b.cover_theme]
        );
        const extracted = analyzeTextWithLLM(b.full_text, b.level);
        await candidatePool.query(
          `INSERT INTO vocab_chunks (
             text_hash, book_id, raw_text, vocab_json, chunks_json, core_expressions_json,
             sentence_translations_json, speaking_questions_json,
             lookup_count, extraction_source
           ) VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb, $7::jsonb, $8::jsonb, 1, 'SEED_LLM_EXTRACTED')
           ON CONFLICT (text_hash) DO NOTHING`,
          [
            tHash,
            b.id,
            b.full_text.trim(),
            JSON.stringify(extracted.vocab),
            JSON.stringify(extracted.chunks),
            JSON.stringify(extracted.core_expressions),
            JSON.stringify(extracted.sentence_translations),
            JSON.stringify(extracted.speaking_questions)
          ]
        );
      }

      for (const u of INITIAL_USERS) {
        await candidatePool.query(
          `INSERT INTO users (
             id, name, grade_label, grade_group, age, level, current_book_id,
             pin_code, teacher_id, classcard_level,
             progress_w1, progress_w2, progress_w3, progress_w4,
             audio_w1_url, audio_w4_url, w1_wpm, w4_wpm, w1_accuracy, w4_accuracy,
             strengths_json, weaknesses_json
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21::jsonb,$22::jsonb)
           ON CONFLICT (id) DO NOTHING`,
          [
            u.id, u.name, u.grade_label, u.grade_group, u.age, u.level, u.current_book_id,
            u.pin_code || "1234", u.teacher_id || "tch_director", u.classcard_level || 2,
            u.progress_w1, u.progress_w2, u.progress_w3, u.progress_w4,
            u.audio_w1_url, u.audio_w4_url, u.w1_wpm, u.w4_wpm, u.w1_accuracy, u.w4_accuracy,
            JSON.stringify(u.strengths), JSON.stringify(u.weaknesses)
          ]
        );
      }
    }

    await backfillMultiAcademyPostgres(candidatePool);

    candidatePool.on("error", (err) => {
      console.warn("[BADA DB] PG idle pool error:", formatPgError(err));
    });

    const isTransientPgError = (err) => {
      if (!err) return false;
      const codes = new Set(["ETIMEDOUT", "ECONNREFUSED", "ECONNRESET", "EPIPE", "57P01", "57P03"]);
      if (codes.has(err.code)) return true;
      if (Array.isArray(err.errors) && err.errors.some((e) => codes.has(e?.code))) return true;
      const msg = String(err.message || "");
      return /Connection terminated|timeout expired|too many clients|socket hang up/i.test(msg);
    };

    const rawQuery = candidatePool.query.bind(candidatePool);
    candidatePool.query = async (...args) => {
      const sqlText = typeof args[0] === "string" ? args[0] : String(args[0]?.text || "");
      const isTxControl = /^\s*(BEGIN|COMMIT|ROLLBACK|SAVEPOINT|RELEASE)/i.test(sqlText);
      const maxAttempts = isTxControl ? 1 : 3;
      let lastErr = null;
      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        try {
          return await rawQuery(...args);
        } catch (err) {
          lastErr = err;
          if (!isTransientPgError(err) || attempt >= maxAttempts) {
            throw err;
          }
          const waitMs = 1200 * attempt;
          console.warn(`[BADA DB] 일시적 연결 오류 재시도 (${attempt}/${maxAttempts}, ${waitMs}ms): ${formatPgError(err)}`);
          await new Promise((resolve) => setTimeout(resolve, waitMs));
        }
      }
      throw lastErr;
    };

    pgPool = candidatePool;
    activeDbEngine = "postgresql";
    console.log("🐘 [BADA DB] PostgreSQL 데이터베이스 연결 및 스키마 동기화 완료!");
    return true;
  } catch (err) {
    await candidatePool.end().catch(() => {});
    console.warn(`⚠️ [BADA DB] PostgreSQL 연결 실패 (${formatPgError(err)}) ➔ 내장 SQLite 엔진으로 자동 전환하여 실행합니다.`);
    return false;
  }
}

initSqliteDatabase();

function getPgPool() {
  return pgPool;
}

function getSqliteDb() {
  return sqliteDb;
}

function getActiveDbEngine() {
  return activeDbEngine;
}

function getDbEngineInfo() {
  return {
    engine: activeDbEngine,
    postgresConnected: Boolean(pgPool)
  };
}

module.exports = {
  DEFAULT_ACADEMY_ID,
  VOCAB_TIER_KEYS,
  generateJoinCode,
  getPgPool,
  getSqliteDb,
  getActiveDbEngine,
  initPostgresPoolIfConfigured,
  getDbEngineInfo,
  parseJsonField,
  hashPassword,
  verifyPassword,
  hashText,
  getKstTodayDateString
};
