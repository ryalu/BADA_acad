/**
 * Isolated QA Sandbox Accounts, State-Jump Presets & Reset Helpers
 * for Platform Super-Admin Preview Mode.
 * Zero pollution of real academy metrics or student progress.
 * Dual-engine: PostgreSQL primary + SQLite auto-fallback.
 */

const {
  getPgPool,
  getSqliteDb,
  hashPassword
} = require("./connection");
const { VALID_THEME_IDS } = require("./lifeBasics");

const QA_ACADEMY_ID = "acad_qa_sandbox";
const QA_TEACHER_ID = "tch_qa_director";
const QA_FAMILY_ID = "fam_qa_sandbox";

const QA_ROLES = {
  student_phonics: {
    actorType: "student",
    actorId: "stu_qa_phonics",
    targetPath: "/student",
    label: "체험 학생 (유치 · 파닉스/사이트워드)"
  },
  student_elem: {
    actorType: "student",
    actorId: "stu_qa_elem",
    targetPath: "/student",
    label: "체험 학생 (초등 · 원서/문법/생활영어)"
  },
  family: {
    actorType: "student",
    actorId: "stu_qa_parent",
    targetPath: "/family/profiles",
    label: "체험 학부모 (가족 · PIN 1234)"
  },
  teacher: {
    actorType: "teacher",
    actorId: QA_TEACHER_ID,
    targetPath: "/teacher",
    label: "체험 선생님 (QA 학원 원장)"
  }
};

const QA_STUDENT_IDS = [
  "stu_qa_phonics",
  "stu_qa_elem",
  "stu_qa_parent",
  "stu_qa_child1",
  "stu_qa_child2"
];

async function pickDefaultElemBookId(pgPool) {
  try {
    if (pgPool) {
      const { rows } = await pgPool.query(
        "SELECT id FROM books WHERE id NOT LIKE 'ph_s%' ORDER BY created_at ASC LIMIT 1"
      );
      if (rows[0]?.id) return rows[0].id;
    } else {
      const row = getSqliteDb()
        .prepare("SELECT id FROM books WHERE id NOT LIKE 'ph_s%' LIMIT 1")
        .get();
      if (row?.id) return row.id;
    }
  } catch (_) {
    // ignore
  }
  return "b1";
}

async function ensureQaSandboxAccounts() {
  const pgPool = getPgPool();
  const nowIso = new Date().toISOString();
  const elemBookId = await pickDefaultElemBookId(pgPool);
  const teacherPwHash = hashPassword("QaSandbox!2026");
  const parentPwHash = hashPassword("QaParent!2026");
  const pinHash = hashPassword("1234");

  if (pgPool) {
    await pgPool.query(
      `INSERT INTO academies (id, name, join_code, status, ai_generation_enabled, created_at, approved_at)
       VALUES ($1, 'QA 체험 학원', 'QATEST', 'active', TRUE, NOW(), NOW())
       ON CONFLICT (id) DO NOTHING`,
      [QA_ACADEMY_ID]
    );

    await pgPool.query(
      `INSERT INTO teachers (id, name, role, title_label, email, password_hash, academy_id, is_super_admin)
       VALUES ($1, 'QA 체험 원장', 'director', '체험 원장', 'qa-teacher@bada.internal', $2, $3, FALSE)
       ON CONFLICT (id) DO NOTHING`,
      [QA_TEACHER_ID, teacherPwHash, QA_ACADEMY_ID]
    );

    const students = [
      {
        id: "stu_qa_phonics",
        name: "체험유아",
        grade_label: "7세 유치부",
        grade_group: "lower",
        age: 7,
        level: "Pre-Level A",
        current_book_id: "ph_s1_b1",
        account_type: "academy",
        academy_id: QA_ACADEMY_ID,
        teacher_id: QA_TEACHER_ID,
        login_id: "qa-phonics",
        email: null,
        password_hash: null,
        family_id: null,
        alphabet_enabled: true
      },
      {
        id: "stu_qa_elem",
        name: "체험초등",
        grade_label: "초3",
        grade_group: "lower",
        age: 10,
        level: "Level 2",
        current_book_id: elemBookId,
        account_type: "academy",
        academy_id: QA_ACADEMY_ID,
        teacher_id: QA_TEACHER_ID,
        login_id: "qa-elem",
        email: null,
        password_hash: null,
        family_id: null,
        alphabet_enabled: true
      },
      {
        id: "stu_qa_parent",
        name: "체험학부모",
        grade_label: "학부모",
        grade_group: "upper",
        age: 35,
        level: "Level 2",
        current_book_id: elemBookId,
        account_type: "personal",
        academy_id: null,
        teacher_id: null,
        login_id: null,
        email: "qa-parent@bada.internal",
        password_hash: parentPwHash,
        family_id: QA_FAMILY_ID,
        alphabet_enabled: false
      },
      {
        id: "stu_qa_child1",
        name: "체험자녀1",
        grade_label: "7세 유치부",
        grade_group: "lower",
        age: 7,
        level: "Pre-Level A",
        current_book_id: "ph_s1_b1",
        account_type: "personal",
        academy_id: null,
        teacher_id: null,
        login_id: null,
        email: null,
        password_hash: null,
        family_id: QA_FAMILY_ID,
        alphabet_enabled: true
      },
      {
        id: "stu_qa_child2",
        name: "체험자녀2",
        grade_label: "초3",
        grade_group: "lower",
        age: 10,
        level: "Level 2",
        current_book_id: elemBookId,
        account_type: "personal",
        academy_id: null,
        teacher_id: null,
        login_id: null,
        email: null,
        password_hash: null,
        family_id: QA_FAMILY_ID,
        alphabet_enabled: true
      }
    ];

    for (const s of students) {
      await pgPool.query(
        `INSERT INTO users (
           id, name, grade_label, grade_group, age, level, current_book_id,
           pin_code, teacher_id, academy_id, account_type, email, password_hash, login_id,
           family_id, alphabet_enabled, classcard_level,
           progress_w1, progress_w2, progress_w3, progress_w4,
           audio_w1_url, audio_w4_url, strengths_json, weaknesses_json,
           daily_study_dates_json, completed_books_json, status
         ) VALUES (
           $1,$2,$3,$4,$5,$6,$7,
           '1234',$8,$9,$10,$11,$12,$13,
           $14,$15,2,
           0,0,0,0,
           '','','[]'::jsonb,'[]'::jsonb,
           '{}'::jsonb,'[]'::jsonb,'active'
         )
         ON CONFLICT (id) DO NOTHING`,
        [
          s.id, s.name, s.grade_label, s.grade_group, s.age, s.level, s.current_book_id,
          s.teacher_id, s.academy_id, s.account_type, s.email, s.password_hash, s.login_id,
          s.family_id, s.alphabet_enabled
        ]
      );
    }

    await pgPool.query(
      `INSERT INTO families (id, owner_user_id, family_name, parent_pin_hash, created_at)
       VALUES ($1, 'stu_qa_parent', 'QA 체험 가족', $2, NOW())
       ON CONFLICT (id) DO NOTHING`,
      [QA_FAMILY_ID, pinHash]
    );

    await pgPool.query(
      `INSERT INTO student_phonics_progress (
         user_id, track_mode, current_step, current_book_idx,
         completed_books_json, phoneme_mastery_json, sight_word_mastery_json,
         daily_session_count, weak_phonemes_json, weak_sight_words_json,
         step_test_history_json, step_passed_json, graduated_to_grammar, total_stars
       ) VALUES ('stu_qa_phonics', 'phonics', 1, 1, '[]'::jsonb, '{}'::jsonb, '{}'::jsonb, 0, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, '{}'::jsonb, FALSE, 0)
       ON CONFLICT (user_id) DO NOTHING`
    );

    await pgPool.query(
      `INSERT INTO student_phonics_progress (
         user_id, track_mode, current_step, current_book_idx,
         completed_books_json, phoneme_mastery_json, sight_word_mastery_json,
         daily_session_count, weak_phonemes_json, weak_sight_words_json,
         step_test_history_json, step_passed_json, graduated_to_grammar, total_stars
       ) VALUES ('stu_qa_elem', 'grammar', 4, 3, '[]'::jsonb, '{}'::jsonb, '{}'::jsonb, 0, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, '{}'::jsonb, TRUE, 0)
       ON CONFLICT (user_id) DO NOTHING`
    );

    await pgPool.query(
      `INSERT INTO student_grammar_progress (
         user_id, current_stage, current_unit_id, completed_units_json,
         weak_tags_json, weak_streaks_json, unit_mastery_json, stage_boss_json, total_stars
       ) VALUES ('stu_qa_elem', 1, 's1_u1', '[]'::jsonb, '{}'::jsonb, '{}'::jsonb, '{}'::jsonb, '{}'::jsonb, 0)
       ON CONFLICT (user_id) DO NOTHING`
    );

    return { ok: true, academyId: QA_ACADEMY_ID };
  }

  // SQLite path
  const sqliteDb = getSqliteDb();
  sqliteDb
    .prepare(
      `INSERT OR IGNORE INTO academies (id, name, join_code, status, ai_generation_enabled, created_at, approved_at)
       VALUES (?, 'QA 체험 학원', 'QATEST', 'active', 1, ?, ?)`
    )
    .run(QA_ACADEMY_ID, nowIso, nowIso);

  sqliteDb
    .prepare(
      `INSERT OR IGNORE INTO teachers (id, name, role, title_label, email, password_hash, academy_id, is_super_admin, created_at)
       VALUES (?, 'QA 체험 원장', 'director', '체험 원장', 'qa-teacher@bada.internal', ?, ?, 0, ?)`
    )
    .run(QA_TEACHER_ID, teacherPwHash, QA_ACADEMY_ID, nowIso);

  const insertUser = sqliteDb.prepare(
    `INSERT OR IGNORE INTO users (
       id, name, grade_label, grade_group, age, level, current_book_id,
       pin_code, teacher_id, academy_id, account_type, email, password_hash, login_id,
       family_id, alphabet_enabled, classcard_level,
       progress_w1, progress_w2, progress_w3, progress_w4,
       audio_w1_url, audio_w4_url, strengths_json, weaknesses_json,
       daily_study_dates_json, completed_books_json, status, created_at
     ) VALUES (
       ?,?,?,?,?,?,?,
       '1234',?,?,?,?,?,?,
       ?,?,2,
       0,0,0,0,
       '','','[]','[]',
       '{}','[]','active',?
     )`
  );

  const sqliteStudents = [
    ["stu_qa_phonics", "체험유아", "7세 유치부", "lower", 7, "Pre-Level A", "ph_s1_b1", QA_TEACHER_ID, QA_ACADEMY_ID, "academy", null, null, "qa-phonics", null, 1, nowIso],
    ["stu_qa_elem", "체험초등", "초3", "lower", 10, "Level 2", elemBookId, QA_TEACHER_ID, QA_ACADEMY_ID, "academy", null, null, "qa-elem", null, 1, nowIso],
    ["stu_qa_parent", "체험학부모", "학부모", "upper", 35, "Level 2", elemBookId, null, null, "personal", "qa-parent@bada.internal", parentPwHash, null, QA_FAMILY_ID, 0, nowIso],
    ["stu_qa_child1", "체험자녀1", "7세 유치부", "lower", 7, "Pre-Level A", "ph_s1_b1", null, null, "personal", null, null, null, QA_FAMILY_ID, 1, nowIso],
    ["stu_qa_child2", "체험자녀2", "초3", "lower", 10, "Level 2", elemBookId, null, null, "personal", null, null, null, QA_FAMILY_ID, 1, nowIso]
  ];
  for (const args of sqliteStudents) {
    insertUser.run(...args);
  }

  sqliteDb
    .prepare(
      `INSERT OR IGNORE INTO families (id, owner_user_id, family_name, parent_pin_hash, created_at, updated_at)
       VALUES (?, 'stu_qa_parent', 'QA 체험 가족', ?, ?, ?)`
    )
    .run(QA_FAMILY_ID, pinHash, nowIso, nowIso);

  sqliteDb
    .prepare(
      `INSERT OR IGNORE INTO student_phonics_progress (
         user_id, track_mode, current_step, current_book_idx,
         completed_books_json, phoneme_mastery_json, sight_word_mastery_json,
         daily_session_count, daily_done_date, weak_phonemes_json, weak_sight_words_json,
         step_test_history_json, step_passed_json, graduated_to_grammar, total_stars, updated_at
       ) VALUES ('stu_qa_phonics', 'phonics', 1, 1, '[]', '{}', '{}', 0, NULL, '[]', '[]', '[]', '{}', 0, 0, ?)`
    )
    .run(nowIso);

  sqliteDb
    .prepare(
      `INSERT OR IGNORE INTO student_phonics_progress (
         user_id, track_mode, current_step, current_book_idx,
         completed_books_json, phoneme_mastery_json, sight_word_mastery_json,
         daily_session_count, daily_done_date, weak_phonemes_json, weak_sight_words_json,
         step_test_history_json, step_passed_json, graduated_to_grammar, total_stars, updated_at
       ) VALUES ('stu_qa_elem', 'grammar', 4, 3, '[]', '{}', '{}', 0, NULL, '[]', '[]', '[]', '{}', 1, 0, ?)`
    )
    .run(nowIso);

  sqliteDb
    .prepare(
      `INSERT OR IGNORE INTO student_grammar_progress (
         user_id, current_stage, current_unit_id, completed_units_json,
         warmup_done_date, lesson_done_date, weak_tags_json, weak_streaks_json,
         unit_mastery_json, stage_boss_json, total_stars, updated_at
       ) VALUES ('stu_qa_elem', 1, 's1_u1', '[]', NULL, NULL, '{}', '{}', '{}', '{}', 0, ?)`
    )
    .run(nowIso);

  return { ok: true, academyId: QA_ACADEMY_ID };
}

async function applyQaStateJump({ targetUserId, preset }) {
  const uid = String(targetUserId || "").trim();
  if (!uid.startsWith("stu_qa_")) {
    throw new Error("QA 체험 계정에만 상태 점프를 적용할 수 있습니다.");
  }

  await ensureQaSandboxAccounts();
  const pgPool = getPgPool();
  const nowIso = new Date().toISOString();
  const passedObj = { passed: true, best_score: 100, passed_at: nowIso };

  const upsertPhonics = async ({ trackMode, step, bookIdx, stepPassed, graduated }) => {
    const spJson = JSON.stringify(stepPassed || {});
    if (pgPool) {
      await pgPool.query(
        `INSERT INTO student_phonics_progress (
           user_id, track_mode, current_step, current_book_idx,
           completed_books_json, phoneme_mastery_json, sight_word_mastery_json,
           daily_session_count, daily_done_date, weak_phonemes_json, weak_sight_words_json,
           step_test_history_json, step_passed_json, graduated_to_grammar, total_stars, updated_at
         ) VALUES ($1,$2,$3,$4,'[]'::jsonb,'{}'::jsonb,'{}'::jsonb,0,NULL,'[]'::jsonb,'[]'::jsonb,'[]'::jsonb,$5::jsonb,$6,0,NOW())
         ON CONFLICT (user_id) DO UPDATE SET
           track_mode = EXCLUDED.track_mode,
           current_step = EXCLUDED.current_step,
           current_book_idx = EXCLUDED.current_book_idx,
           daily_done_date = NULL,
           step_passed_json = EXCLUDED.step_passed_json,
           graduated_to_grammar = EXCLUDED.graduated_to_grammar,
           updated_at = NOW()`,
        [uid, trackMode, step, bookIdx, spJson, Boolean(graduated)]
      );
    } else {
      getSqliteDb()
        .prepare(
          `INSERT OR REPLACE INTO student_phonics_progress (
             user_id, track_mode, current_step, current_book_idx,
             completed_books_json, phoneme_mastery_json, sight_word_mastery_json,
             daily_session_count, daily_done_date, weak_phonemes_json, weak_sight_words_json,
             step_test_history_json, step_passed_json, graduated_to_grammar, total_stars, updated_at
           ) VALUES (?,?,?,?,'[]','{}','{}',0,NULL,'[]','[]','[]',?,?,0,?)`
        )
        .run(uid, trackMode, step, bookIdx, spJson, graduated ? 1 : 0, nowIso);
    }
  };

  const clearDailyFlags = async () => {
    if (pgPool) {
      await pgPool.query("UPDATE users SET daily_study_dates_json = '{}'::jsonb WHERE id = $1", [uid]);
      await pgPool.query("UPDATE student_phonics_progress SET daily_done_date = NULL WHERE user_id = $1", [uid]);
      await pgPool.query("UPDATE student_grammar_progress SET warmup_done_date = NULL, lesson_done_date = NULL WHERE user_id = $1", [uid]);
      await pgPool.query("UPDATE student_vocab_progress SET daily_done_date = NULL, daily_quiz_attempted_date = NULL, pronunciation_done_date = NULL WHERE user_id = $1", [uid]).catch(() => {});
    } else {
      const db = getSqliteDb();
      db.prepare("UPDATE users SET daily_study_dates_json = '{}' WHERE id = ?").run(uid);
      db.prepare("UPDATE student_phonics_progress SET daily_done_date = NULL WHERE user_id = ?").run(uid);
      db.prepare("UPDATE student_grammar_progress SET warmup_done_date = NULL, lesson_done_date = NULL WHERE user_id = ?").run(uid);
      try {
        db.prepare("UPDATE student_vocab_progress SET daily_done_date = NULL, daily_quiz_attempted_date = NULL, pronunciation_done_date = NULL WHERE user_id = ?").run(uid);
      } catch (_) {
        // ignore if optional column differs
      }
    }
  };

  const setUserBook = async (bookId) => {
    if (!bookId) return;
    if (pgPool) {
      await pgPool.query("UPDATE users SET current_book_id = $1 WHERE id = $2", [bookId, uid]);
    } else {
      getSqliteDb().prepare("UPDATE users SET current_book_id = ? WHERE id = ?").run(bookId, uid);
    }
  };

  if (preset === "phonics_step1") {
    await upsertPhonics({ trackMode: "phonics", step: 1, bookIdx: 1, stepPassed: {}, graduated: false });
    await setUserBook("ph_s1_b1");
    await clearDailyFlags();
  } else if (preset === "phonics_step4") {
    await upsertPhonics({
      trackMode: "phonics",
      step: 4,
      bookIdx: 1,
      stepPassed: { "1": passedObj, "2": passedObj, "3": passedObj },
      graduated: false
    });
    await setUserBook("ph_s4_b1");
    await clearDailyFlags();
  } else if (preset === "sight_words_1") {
    await upsertPhonics({
      trackMode: "sight_words",
      step: 4,
      bookIdx: 3,
      stepPassed: {
        "1": passedObj, "2": passedObj, "3": passedObj, "4": passedObj,
        _sight_current_category: "pre_k"
      },
      graduated: false
    });
    await clearDailyFlags();
  } else if (preset === "sight_words_6") {
    await upsertPhonics({
      trackMode: "sight_words",
      step: 4,
      bookIdx: 3,
      stepPassed: {
        "1": passedObj, "2": passedObj, "3": passedObj, "4": passedObj,
        dolch_pre_k: passedObj,
        dolch_kindergarten: passedObj,
        dolch_grade_1: passedObj,
        dolch_grade_2: passedObj,
        dolch_grade_3: passedObj,
        _sight_current_category: "nouns"
      },
      graduated: false
    });
    await clearDailyFlags();
  } else if (preset === "grammar_stage1") {
    await upsertPhonics({
      trackMode: "grammar",
      step: 4,
      bookIdx: 3,
      stepPassed: { "1": passedObj, "2": passedObj, "3": passedObj, "4": passedObj },
      graduated: true
    });
    const elemBookId = await pickDefaultElemBookId(pgPool);
    await setUserBook(elemBookId);
    if (pgPool) {
      await pgPool.query(
        `INSERT INTO student_grammar_progress (
           user_id, current_stage, current_unit_id, completed_units_json,
           warmup_done_date, lesson_done_date, weak_tags_json, weak_streaks_json,
           unit_mastery_json, stage_boss_json, total_stars
         ) VALUES ($1, 1, 's1_u1', '[]'::jsonb, NULL, NULL, '{}'::jsonb, '{}'::jsonb, '{}'::jsonb, '{}'::jsonb, 0)
         ON CONFLICT (user_id) DO UPDATE SET
           current_stage = 1, current_unit_id = 's1_u1', warmup_done_date = NULL, lesson_done_date = NULL, updated_at = NOW()`,
        [uid]
      );
    } else {
      getSqliteDb()
        .prepare(
          `INSERT OR REPLACE INTO student_grammar_progress (
             user_id, current_stage, current_unit_id, completed_units_json,
             warmup_done_date, lesson_done_date, weak_tags_json, weak_streaks_json,
             unit_mastery_json, stage_boss_json, total_stars, updated_at
           ) VALUES (?, 1, 's1_u1', '[]', NULL, NULL, '{}', '{}', '{}', '{}', 0, ?)`
        )
        .run(uid, nowIso);
    }
    await clearDailyFlags();
  } else if (preset === "life_basics_all") {
    const today = nowIso.slice(0, 10);
    const allStats = {};
    for (const id of VALID_THEME_IDS) {
      allStats[id] = { sessions: 1, best_score: 100, mastered: true, last_date: today };
    }
    const starterItems = [
      "ev_color_red",
      "ev_color_blue",
      "ev_shape_circle",
      "ev_color_yellow",
      "ev_color_green",
      "ev_shape_square",
      "ev_color_orange",
      "ev_color_pink",
      "ev_shape_triangle"
    ];
    allStats._items = {};
    for (const itemId of starterItems) {
      allStats._items[itemId] = { box: 2, seen: 2, correct: 2, wrong: 0, last_date: today };
    }
    const json = JSON.stringify(allStats);
    if (pgPool) {
      await pgPool.query(
        `INSERT INTO student_life_basics_progress (user_id, theme_stats_json, daily_done_date, total_sessions, updated_at)
         VALUES ($1, $2::jsonb, NULL, 10, NOW())
         ON CONFLICT (user_id) DO UPDATE SET theme_stats_json = EXCLUDED.theme_stats_json, total_sessions = 10, updated_at = NOW()`,
        [uid, json]
      );
    } else {
      getSqliteDb()
        .prepare(
          `INSERT OR REPLACE INTO student_life_basics_progress (user_id, theme_stats_json, daily_done_date, total_sessions, updated_at)
           VALUES (?, ?, NULL, 10, ?)`
        )
        .run(uid, json, nowIso);
    }
  } else if (preset === "life_basics_reset") {
    if (pgPool) {
      await pgPool.query("DELETE FROM student_life_basics_progress WHERE user_id = $1", [uid]);
    } else {
      getSqliteDb().prepare("DELETE FROM student_life_basics_progress WHERE user_id = ?").run(uid);
    }
  } else if (preset === "clear_today_done") {
    await clearDailyFlags();
  } else {
    throw new Error("지원하지 않는 상태 점프 프리셋입니다.");
  }

  return { ok: true, targetUserId: uid, preset };
}

async function resetQaSandboxData() {
  const pgPool = getPgPool();
  const tables = [
    "student_phonics_progress",
    "student_sight_word_progress",
    "student_grammar_progress",
    "student_vocab_progress",
    "student_alphabet_progress",
    "student_life_basics_progress",
    "student_song_progress",
    "study_logs"
  ];

  if (pgPool) {
    for (const tbl of tables) {
      await pgPool.query(
        `DELETE FROM ${tbl} WHERE user_id = ANY($1::text[])`,
        [QA_STUDENT_IDS]
      ).catch(() => {});
    }
    await pgPool.query(
      `UPDATE users
       SET progress_w1 = 0, progress_w2 = 0, progress_w3 = 0, progress_w4 = 0,
           daily_study_dates_json = '{}'::jsonb, completed_books_json = '[]'::jsonb
       WHERE id = ANY($1::text[])`,
      [QA_STUDENT_IDS]
    );
  } else {
    const db = getSqliteDb();
    const placeholders = QA_STUDENT_IDS.map(() => "?").join(",");
    for (const tbl of tables) {
      try {
        db.prepare(`DELETE FROM ${tbl} WHERE user_id IN (${placeholders})`).run(...QA_STUDENT_IDS);
      } catch (_) {
        // table may not exist
      }
    }
    db.prepare(
      `UPDATE users
       SET progress_w1 = 0, progress_w2 = 0, progress_w3 = 0, progress_w4 = 0,
           daily_study_dates_json = '{}', completed_books_json = '[]'
       WHERE id IN (${placeholders})`
    ).run(...QA_STUDENT_IDS);
  }

  await ensureQaSandboxAccounts();
  return { ok: true, resetCount: QA_STUDENT_IDS.length };
}

module.exports = {
  QA_ACADEMY_ID,
  QA_TEACHER_ID,
  QA_FAMILY_ID,
  QA_ROLES,
  QA_STUDENT_IDS,
  ensureQaSandboxAccounts,
  applyQaStateJump,
  resetQaSandboxData
};
