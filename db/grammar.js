/**
 * 10-Stage Storybook Grammar Curriculum, 3-Day Mastery Loop & Stage Boss Repository
 * (PostgreSQL Primary + SQLite Auto-Fallback)
 */

const { analyzeBookGrammarWithLLM } = require("../ai-engine");
const {
  getPgPool,
  getSqliteDb,
  parseJsonField,
  hashText,
  getKstTodayDateString
} = require("./connection");
const usersMod = require("./users");

const inFlightGrammarJobs = new Map();

const STAGE_UNIT_IDS = {
  1: ["s1_u1", "s1_u2", "s1_u3", "s1_u4"],
  2: ["s2_u1", "s2_u2", "s2_u3", "s2_u4", "s2_u5"],
  3: ["s3_u1", "s3_u2", "s3_u3", "s3_u4", "s3_u5", "s3_u6"],
  4: ["s4_u1", "s4_u2", "s4_u3", "s4_u4", "s4_u5"]
};

function inferDefaultGrammarStage(user) {
  const lv = String(user?.level || "").trim();
  const age = Number(user?.age) || 8;
  if (/Pre/i.test(lv) || /Level\s*1\b/i.test(lv) || age <= 7) return 1;
  if (/Level\s*2\b/i.test(lv) || age === 8) return 2;
  if (/Level\s*3\b/i.test(lv) || age === 9) return 3;
  return 4;
}

function defaultUnitForStage(stage) {
  const cleanStage = Math.max(1, Math.min(10, Number(stage) || 1));
  return `s${cleanStage}_u1`;
}

function formatGrammarProgressRow(row) {
  if (!row) return null;
  return {
    user_id: row.user_id,
    current_stage: Number(row.current_stage) || 1,
    current_unit_id: row.current_unit_id || "s1_u1",
    completed_units: parseJsonField(row.completed_units_json, []),
    warmup_done_date: row.warmup_done_date || null,
    lesson_done_date: row.lesson_done_date || null,
    weak_tags: parseJsonField(row.weak_tags_json, {}),
    weak_streaks: parseJsonField(row.weak_streaks_json, {}),
    unit_mastery: parseJsonField(row.unit_mastery_json, {}),
    stage_boss: parseJsonField(row.stage_boss_json, {}),
    total_stars: Number(row.total_stars) || 0,
    updated_at: row.updated_at
  };
}

function applyWeakTagUpdate(existingTags, existingStreaks, missedTags = [], cleanTags = []) {
  const nextWeak = { ...(existingTags && typeof existingTags === "object" ? existingTags : {}) };
  const nextStreaks = {
    ...(existingStreaks && typeof existingStreaks === "object" ? existingStreaks : {})
  };
  const missedSet = new Set();

  if (Array.isArray(missedTags)) {
    for (const rawTag of missedTags) {
      const tag = String(rawTag || "").trim().slice(0, 60);
      if (!tag) continue;
      missedSet.add(tag);
      nextWeak[tag] = (Number(nextWeak[tag]) || 0) + 1;
      nextStreaks[tag] = 0;
    }
  }

  if (Array.isArray(cleanTags)) {
    for (const rawTag of cleanTags) {
      const tag = String(rawTag || "").trim().slice(0, 60);
      if (!tag || missedSet.has(tag)) continue;
      if ((Number(nextWeak[tag]) || 0) > 0) {
        const streak = (Number(nextStreaks[tag]) || 0) + 1;
        if (streak >= 3) {
          delete nextWeak[tag];
          delete nextStreaks[tag];
        } else {
          nextStreaks[tag] = streak;
        }
      }
    }
  }

  return { nextWeak, nextStreaks };
}

function isUnitMastered(unitId, unitMastery, completedSet) {
  return Boolean(unitMastery?.[unitId]?.mastered || completedSet.has(unitId));
}

function computeStageBossReady(progress) {
  const stage = Number(progress?.current_stage) || 1;
  const units = STAGE_UNIT_IDS[stage] || [];
  if (units.length === 0) return false;
  if (progress?.stage_boss?.[String(stage)]?.passed === true) return false;

  const completedSet = new Set(Array.isArray(progress?.completed_units) ? progress.completed_units : []);
  const mastery = progress?.unit_mastery || {};
  return units.every((uid) => isUnitMastered(uid, mastery, completedSet));
}

function computeCurrentUnitDay(progress) {
  const uid = progress?.current_unit_id || "s1_u1";
  const done = Number(progress?.unit_mastery?.[uid]?.days_done) || 0;
  if (done <= 0) return 1;
  if (done === 1) return 2;
  return 3;
}

async function runGetOrAnalyzeBookGrammar(bookId) {
  const cleanId = String(bookId || "").trim();
  if (!cleanId) return { version: 1, sentences: [] };

  const pgPool = getPgPool();
  if (pgPool) {
    const { rows: bRows } = await pgPool.query("SELECT * FROM books WHERE id = $1 LIMIT 1", [cleanId]);
    const b = bRows[0];
    if (!b) return { version: 1, sentences: [] };

    const tHash = b.text_hash || hashText(b.full_text);
    const { rows: vcRows } = await pgPool.query(
      "SELECT sentence_translations_json, grammar_json FROM vocab_chunks WHERE text_hash = $1 LIMIT 1",
      [tHash]
    );
    const vc = vcRows[0];
    const existing = parseJsonField(vc?.grammar_json, {});
    if (existing && Number(existing.version) >= 1 && Array.isArray(existing.sentences) && existing.sentences.length > 0) {
      return existing;
    }

    const hydratedBook = {
      ...b,
      sentence_translations: parseJsonField(vc?.sentence_translations_json, [])
    };
    const analyzed = await analyzeBookGrammarWithLLM(hydratedBook);
    await pgPool.query(
      "UPDATE vocab_chunks SET grammar_json = $1::jsonb WHERE text_hash = $2",
      [JSON.stringify(analyzed), tHash]
    );
    return analyzed;
  }

  const sqliteDb = getSqliteDb();
  const b = sqliteDb.prepare("SELECT * FROM books WHERE id = ? LIMIT 1").get(cleanId);
  if (!b) return { version: 1, sentences: [] };
  const tHash = b.text_hash || hashText(b.full_text);
  const vc = sqliteDb
    .prepare("SELECT sentence_translations_json, grammar_json FROM vocab_chunks WHERE text_hash = ? LIMIT 1")
    .get(tHash);
  const existing = parseJsonField(vc?.grammar_json, {});
  if (existing && Number(existing.version) >= 1 && Array.isArray(existing.sentences) && existing.sentences.length > 0) {
    return existing;
  }

  const hydratedBook = {
    ...b,
    sentence_translations: parseJsonField(vc?.sentence_translations_json, [])
  };
  const analyzed = await analyzeBookGrammarWithLLM(hydratedBook);
  sqliteDb
    .prepare("UPDATE vocab_chunks SET grammar_json = ? WHERE text_hash = ?")
    .run(JSON.stringify(analyzed), tHash);
  return analyzed;
}

async function getOrAnalyzeBookGrammar(bookId) {
  const cleanId = String(bookId || "").trim();
  if (!cleanId) return { version: 1, sentences: [] };
  if (inFlightGrammarJobs.has(cleanId)) {
    return inFlightGrammarJobs.get(cleanId);
  }
  const job = runGetOrAnalyzeBookGrammar(cleanId).finally(() => {
    inFlightGrammarJobs.delete(cleanId);
  });
  inFlightGrammarJobs.set(cleanId, job);
  return job;
}

async function getOrInitStudentGrammarProgress(userId) {
  const cleanUid = String(userId || "").trim();
  if (!cleanUid) throw new Error("userId is required.");

  const pgPool = getPgPool();
  if (pgPool) {
    const existingRes = await pgPool.query(
      "SELECT * FROM student_grammar_progress WHERE user_id = $1 LIMIT 1",
      [cleanUid]
    );
    if (existingRes.rows.length > 0) {
      return formatGrammarProgressRow(existingRes.rows[0]);
    }
    const { rows: uRows } = await pgPool.query("SELECT * FROM users WHERE id = $1 LIMIT 1", [cleanUid]);
    if (uRows.length === 0) throw new Error("학생을 찾을 수 없습니다.");
    const stage = inferDefaultGrammarStage(uRows[0]);
    const unitId = defaultUnitForStage(stage);
    await pgPool.query(
      `INSERT INTO student_grammar_progress (
         user_id, current_stage, current_unit_id, completed_units_json,
         weak_tags_json, weak_streaks_json, unit_mastery_json, stage_boss_json, total_stars
       ) VALUES ($1, $2, $3, '[]'::jsonb, '{}'::jsonb, '{}'::jsonb, '{}'::jsonb, '{}'::jsonb, 0)
       ON CONFLICT (user_id) DO NOTHING`,
      [cleanUid, stage, unitId]
    );
    const { rows } = await pgPool.query(
      "SELECT * FROM student_grammar_progress WHERE user_id = $1 LIMIT 1",
      [cleanUid]
    );
    return formatGrammarProgressRow(rows[0]);
  }

  const sqliteDb = getSqliteDb();
  const existing = sqliteDb
    .prepare("SELECT * FROM student_grammar_progress WHERE user_id = ? LIMIT 1")
    .get(cleanUid);
  if (existing) {
    return formatGrammarProgressRow(existing);
  }
  const userRow = sqliteDb.prepare("SELECT * FROM users WHERE id = ? LIMIT 1").get(cleanUid);
  if (!userRow) throw new Error("학생을 찾을 수 없습니다.");
  const stage = inferDefaultGrammarStage(userRow);
  const unitId = defaultUnitForStage(stage);
  const now = new Date().toISOString();
  sqliteDb
    .prepare(
      `INSERT OR IGNORE INTO student_grammar_progress (
         user_id, current_stage, current_unit_id, completed_units_json,
         warmup_done_date, lesson_done_date, weak_tags_json, weak_streaks_json,
         unit_mastery_json, stage_boss_json, total_stars, updated_at
       ) VALUES (?, ?, ?, '[]', NULL, NULL, '{}', '{}', '{}', '{}', 0, ?)`
    )
    .run(cleanUid, stage, unitId, now);
  const row = sqliteDb.prepare("SELECT * FROM student_grammar_progress WHERE user_id = ? LIMIT 1").get(cleanUid);
  return formatGrammarProgressRow(row);
}

async function getStudentGrammarState(userId, bookId = "") {
  const cleanUid = String(userId || "").trim();
  const progress = await getOrInitStudentGrammarProgress(cleanUid);
  const todayKst = getKstTodayDateString();

  let targetBookId = String(bookId || "").trim();
  if (!targetBookId) {
    const pgPool = getPgPool();
    if (pgPool) {
      const { rows } = await pgPool.query("SELECT current_book_id FROM users WHERE id = $1 LIMIT 1", [cleanUid]);
      targetBookId = rows[0]?.current_book_id || "";
    } else {
      const u = getSqliteDb().prepare("SELECT current_book_id FROM users WHERE id = ? LIMIT 1").get(cleanUid);
      targetBookId = u?.current_book_id || "";
    }
  }

  const bookGrammar = targetBookId ? await getOrAnalyzeBookGrammar(targetBookId) : { version: 1, sentences: [] };

  return {
    progress,
    todayKst,
    warmupDoneToday: progress.warmup_done_date === todayKst,
    lessonDoneToday: progress.lesson_done_date === todayKst,
    stageBossReady: computeStageBossReady(progress),
    currentUnitDay: computeCurrentUnitDay(progress),
    bookGrammar
  };
}

async function completeGrammarWarmup({
  userId,
  weakTags = [],
  cleanTags = [],
  earnedStars = 5
}) {
  const cleanUid = String(userId || "").trim();
  const prev = await getOrInitStudentGrammarProgress(cleanUid);
  const todayKst = getKstTodayDateString();
  const { nextWeak, nextStreaks } = applyWeakTagUpdate(
    prev.weak_tags,
    prev.weak_streaks,
    weakTags,
    cleanTags
  );
  const nextStars = prev.total_stars + Math.max(0, Number(earnedStars) || 5);

  const pgPool = getPgPool();
  if (pgPool) {
    await pgPool.query(
      `UPDATE student_grammar_progress
       SET warmup_done_date = $1, weak_tags_json = $2::jsonb, weak_streaks_json = $3::jsonb,
           total_stars = $4, updated_at = NOW()
       WHERE user_id = $5`,
      [todayKst, JSON.stringify(nextWeak), JSON.stringify(nextStreaks), nextStars, cleanUid]
    );
  } else {
    getSqliteDb()
      .prepare(
        `UPDATE student_grammar_progress
         SET warmup_done_date = ?, weak_tags_json = ?, weak_streaks_json = ?,
             total_stars = ?, updated_at = ?
         WHERE user_id = ?`
      )
      .run(
        todayKst,
        JSON.stringify(nextWeak),
        JSON.stringify(nextStreaks),
        nextStars,
        new Date().toISOString(),
        cleanUid
      );
  }

  return getStudentGrammarState(cleanUid);
}

async function saveProgressUpdate(cleanUid, fields) {
  const pgPool = getPgPool();
  if (pgPool) {
    await pgPool.query(
      `UPDATE student_grammar_progress
       SET current_stage = $1, current_unit_id = $2, completed_units_json = $3::jsonb,
           unit_mastery_json = $4::jsonb, stage_boss_json = $5::jsonb,
           lesson_done_date = $6, weak_tags_json = $7::jsonb, weak_streaks_json = $8::jsonb,
           total_stars = $9, updated_at = NOW()
       WHERE user_id = $10`,
      [
        fields.currentStage,
        fields.currentUnitId,
        JSON.stringify(fields.completedUnits),
        JSON.stringify(fields.unitMastery),
        JSON.stringify(fields.stageBoss),
        fields.lessonDoneDate,
        JSON.stringify(fields.weakTags),
        JSON.stringify(fields.weakStreaks),
        fields.totalStars,
        cleanUid
      ]
    );
  } else {
    getSqliteDb()
      .prepare(
        `UPDATE student_grammar_progress
         SET current_stage = ?, current_unit_id = ?, completed_units_json = ?,
             unit_mastery_json = ?, stage_boss_json = ?,
             lesson_done_date = ?, weak_tags_json = ?, weak_streaks_json = ?,
             total_stars = ?, updated_at = ?
         WHERE user_id = ?`
      )
      .run(
        fields.currentStage,
        fields.currentUnitId,
        JSON.stringify(fields.completedUnits),
        JSON.stringify(fields.unitMastery),
        JSON.stringify(fields.stageBoss),
        fields.lessonDoneDate,
        JSON.stringify(fields.weakTags),
        JSON.stringify(fields.weakStreaks),
        fields.totalStars,
        new Date().toISOString(),
        cleanUid
      );
  }
}

async function completeGrammarUnit({
  userId,
  unitId,
  firstTryCorrect = null,
  totalRounds = null,
  weakTags = [],
  earnedStars = 10
}) {
  const cleanUid = String(userId || "").trim();
  const cleanUnit = String(unitId || "").trim();
  if (!cleanUid || !cleanUnit) throw new Error("userId and unitId are required.");

  const prev = await getOrInitStudentGrammarProgress(cleanUid);
  const todayKst = getKstTodayDateString();

  // Enforce strict 1 session per KST day
  if (prev.lesson_done_date === todayKst) {
    const state = await getStudentGrammarState(cleanUid);
    return {
      state,
      user: null,
      outcome: "already_done_today",
      alreadyDoneToday: true,
      accuracy: 100
    };
  }

  const totalNum = totalRounds !== null ? Number(totalRounds) : 0;
  const correctNum = firstTryCorrect !== null ? Number(firstTryCorrect) : 0;
  const accuracy =
    totalNum > 0 && firstTryCorrect !== null
      ? Math.min(100, Math.round((Math.max(0, correctNum) / totalNum) * 100))
      : 100;

  const completedSet = new Set(Array.isArray(prev.completed_units) ? prev.completed_units : []);
  const unitMastery = { ...(prev.unit_mastery || {}) };
  const entry = unitMastery[cleanUnit] || { days_done: 0, mastered: false, best_accuracy: 0 };
  const daysDone = Number(entry.days_done) || 0;

  let targetStage = prev.current_stage;
  let targetUnit = prev.current_unit_id || cleanUnit;
  let outcome = "day_completed";
  let completedDay = daysDone + 1;

  if (daysDone < 2) {
    const nextDays = daysDone + 1;
    unitMastery[cleanUnit] = {
      days_done: nextDays,
      last_done_date: todayKst,
      best_accuracy: Math.max(Number(entry.best_accuracy) || 0, accuracy),
      mastered: false
    };
    outcome = "day_completed";
    completedDay = nextDays;
  } else if (accuracy >= 80) {
    unitMastery[cleanUnit] = {
      days_done: 3,
      last_done_date: todayKst,
      best_accuracy: Math.max(Number(entry.best_accuracy) || 0, accuracy),
      mastered: true
    };
    completedSet.add(cleanUnit);
    completedDay = 3;

    const stageUnits = STAGE_UNIT_IDS[prev.current_stage] || [];
    const nextInStage = stageUnits.find((uid) => !isUnitMastered(uid, unitMastery, completedSet));
    if (nextInStage) {
      targetUnit = nextInStage;
      outcome = "unit_mastered";
    } else {
      targetUnit = cleanUnit;
      outcome = "unit_mastered_boss_unlocked";
    }
  } else {
    unitMastery[cleanUnit] = {
      days_done: 2,
      last_done_date: todayKst,
      best_accuracy: Math.max(Number(entry.best_accuracy) || 0, accuracy),
      mastered: false
    };
    outcome = "day3_retry_tomorrow";
    completedDay = 2;
  }

  const { nextWeak, nextStreaks } = applyWeakTagUpdate(
    prev.weak_tags,
    prev.weak_streaks,
    weakTags,
    []
  );
  const nextStars = prev.total_stars + Math.max(0, Number(earnedStars) || 10);

  await saveProgressUpdate(cleanUid, {
    currentStage: targetStage,
    currentUnitId: targetUnit,
    completedUnits: Array.from(completedSet),
    unitMastery,
    stageBoss: prev.stage_boss || {},
    lessonDoneDate: todayKst,
    weakTags: nextWeak,
    weakStreaks: nextStreaks,
    totalStars: nextStars
  });

  const ageRes = await usersMod.markAgeTrackCompleteToday(cleanUid);
  const state = await getStudentGrammarState(cleanUid);
  return { state, user: ageRes.user, outcome, accuracy, completedDay, alreadyDoneToday: false };
}

async function completeGrammarStageBoss({
  userId,
  stage,
  firstTryCorrect = 0,
  totalRounds = 8,
  weakTags = [],
  earnedStars = 20
}) {
  const cleanUid = String(userId || "").trim();
  if (!cleanUid) throw new Error("userId is required.");

  const prev = await getOrInitStudentGrammarProgress(cleanUid);
  const todayKst = getKstTodayDateString();

  if (prev.lesson_done_date === todayKst) {
    const state = await getStudentGrammarState(cleanUid);
    return {
      state,
      user: null,
      passed: false,
      alreadyDoneToday: true,
      accuracy: 0,
      nextStage: prev.current_stage
    };
  }

  const stageNum = Math.max(1, Math.min(4, Number(stage) || prev.current_stage || 1));
  const rounds = Math.max(1, Number(totalRounds) || 8);
  const accuracy = Math.min(
    100,
    Math.round((Math.max(0, Number(firstTryCorrect) || 0) / rounds) * 100)
  );
  const passed = accuracy >= 75;

  const stageBoss = { ...(prev.stage_boss || {}) };
  const prevBoss = stageBoss[String(stageNum)] || { passed: false, best_accuracy: 0, attempts: 0 };
  stageBoss[String(stageNum)] = {
    passed: passed || Boolean(prevBoss.passed),
    best_accuracy: Math.max(Number(prevBoss.best_accuracy) || 0, accuracy),
    attempts: (Number(prevBoss.attempts) || 0) + 1,
    last_attempt_date: todayKst
  };

  let targetStage = prev.current_stage;
  let targetUnit = prev.current_unit_id;
  if (passed) {
    targetStage = Math.min(10, stageNum + 1);
    targetUnit = defaultUnitForStage(targetStage);
  }

  const { nextWeak, nextStreaks } = applyWeakTagUpdate(
    prev.weak_tags,
    prev.weak_streaks,
    weakTags,
    []
  );
  const nextStars = prev.total_stars + Math.max(0, Number(earnedStars) || 20);

  await saveProgressUpdate(cleanUid, {
    currentStage: targetStage,
    currentUnitId: targetUnit,
    completedUnits: prev.completed_units || [],
    unitMastery: prev.unit_mastery || {},
    stageBoss,
    lessonDoneDate: todayKst,
    weakTags: nextWeak,
    weakStreaks: nextStreaks,
    totalStars: nextStars
  });

  const ageRes = await usersMod.markAgeTrackCompleteToday(cleanUid);
  const state = await getStudentGrammarState(cleanUid);
  return {
    state,
    user: ageRes.user,
    passed,
    accuracy,
    nextStage: targetStage,
    alreadyDoneToday: false
  };
}

async function updateStudentGrammarSettings({
  userId,
  currentStage,
  currentUnitId = "",
  resetWeakTags = false,
  resetTodayLesson = false,
  resetCurrentUnitDay = false,
  markCurrentUnitMastered = false
}) {
  const cleanUid = String(userId || "").trim();
  const prev = await getOrInitStudentGrammarProgress(cleanUid);
  const todayKst = getKstTodayDateString();

  let nextStage = Math.max(1, Math.min(10, Number(currentStage) || prev.current_stage || 1));
  let nextUnit = String(currentUnitId || "").trim() || defaultUnitForStage(nextStage);
  const completedSet = new Set(Array.isArray(prev.completed_units) ? prev.completed_units : []);
  const unitMastery = { ...(prev.unit_mastery || {}) };
  const stageBoss = { ...(prev.stage_boss || {}) };
  const nextWeak = resetWeakTags ? {} : prev.weak_tags;
  const nextStreaks = resetWeakTags ? {} : prev.weak_streaks;
  const nextLessonDoneDate = resetTodayLesson ? null : prev.lesson_done_date;

  if (markCurrentUnitMastered) {
    const uidToMaster = prev.current_unit_id || nextUnit;
    unitMastery[uidToMaster] = {
      days_done: 3,
      last_done_date: todayKst,
      best_accuracy: Math.max(Number(unitMastery[uidToMaster]?.best_accuracy) || 0, 100),
      mastered: true
    };
    completedSet.add(uidToMaster);
    nextStage = prev.current_stage;
    const stageUnits = STAGE_UNIT_IDS[nextStage] || [];
    const nextInStage = stageUnits.find((uid) => !isUnitMastered(uid, unitMastery, completedSet));
    nextUnit = nextInStage || uidToMaster;
  } else {
    if (resetCurrentUnitDay) {
      unitMastery[nextUnit] = { days_done: 0, mastered: false, best_accuracy: 0 };
      completedSet.delete(nextUnit);
    }
    if (nextStage !== prev.current_stage && stageBoss[String(nextStage)]?.passed) {
      delete stageBoss[String(nextStage)];
    }
  }

  await saveProgressUpdate(cleanUid, {
    currentStage: nextStage,
    currentUnitId: nextUnit,
    completedUnits: Array.from(completedSet),
    unitMastery,
    stageBoss,
    lessonDoneDate: nextLessonDoneDate,
    weakTags: nextWeak,
    weakStreaks: nextStreaks,
    totalStars: prev.total_stars
  });

  return getStudentGrammarState(cleanUid);
}

module.exports = {
  inferDefaultGrammarStage,
  getOrAnalyzeBookGrammar,
  getOrInitStudentGrammarProgress,
  getStudentGrammarState,
  completeGrammarWarmup,
  completeGrammarUnit,
  completeGrammarStageBoss,
  updateStudentGrammarSettings
};
