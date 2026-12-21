/**
 * Standalone Life Basics Session Progress (10-Unit Sequential Mastery Curriculum).
 * Passing a unit at >= 80% marks it mastered and unlocks the next unit.
 * Mastered units always remain replayable.
 * Dual-engine: PostgreSQL primary + SQLite auto-fallback.
 */

const {
  getPgPool,
  getSqliteDb,
  parseJsonField,
  getKstTodayDateString
} = require("./connection");

const VALID_THEME_IDS = [
  "everyday",
  "feelings",
  "opposites",
  "numbers",
  "positions",
  "calendar",
  "clock",
  "classroom",
  "punctuation",
  "math_money"
];

const MASTERY_PASS_PCT = 80;

function defaultProgress(userId) {
  return {
    user_id: userId,
    theme_stats: {},
    item_mastery: {},
    mastered_item_count: 0,
    seen_item_count: 0,
    daily_done_date: null,
    total_sessions: 0,
    completed_theme_count: 0,
    mastered_theme_count: 0,
    total_themes: VALID_THEME_IDS.length,
    current_theme_id: VALID_THEME_IDS[0],
    updated_at: new Date().toISOString()
  };
}

function normalizeItemMasteryMap(rawItems) {
  const result = {};
  let masteredItemCount = 0;
  let seenItemCount = 0;
  if (!rawItems || typeof rawItems !== "object") {
    return { itemMastery: result, masteredItemCount, seenItemCount };
  }
  for (const [itemId, val] of Object.entries(rawItems)) {
    if (!itemId || !val || typeof val !== "object") continue;
    const box = Math.max(0, Math.min(3, Number(val.box) || 0));
    const seen = Math.max(0, Number(val.seen) || 0);
    const correct = Math.max(0, Number(val.correct) || 0);
    const wrong = Math.max(0, Number(val.wrong) || 0);
    result[itemId] = {
      box,
      seen,
      correct,
      wrong,
      last_date: val.last_date || null
    };
    if (seen > 0) seenItemCount += 1;
    if (box >= 2) masteredItemCount += 1;
  }
  return { itemMastery: result, masteredItemCount, seenItemCount };
}

function formatLifeBasicsRow(row, userId) {
  if (!row) return defaultProgress(userId);
  const rawStats = parseJsonField(row.theme_stats_json, {});
  const sourceStats = rawStats && typeof rawStats === "object" ? rawStats : {};
  const themeStats = {};

  for (const [key, val] of Object.entries(sourceStats)) {
    if (key.startsWith("_")) continue;
    if (!val || typeof val !== "object") continue;
    const bestScore = Math.max(0, Number(val.best_score) || 0);
    const sessions = Math.max(0, Number(val.sessions) || 0);
    const mastered = Boolean(val.mastered) || bestScore >= MASTERY_PASS_PCT;
    themeStats[key] = {
      sessions,
      best_score: bestScore,
      mastered,
      last_date: val.last_date || null
    };
  }

  const { itemMastery, masteredItemCount, seenItemCount } = normalizeItemMasteryMap(
    sourceStats._items
  );

  let masteredCount = 0;
  let currentThemeId = null;
  for (const id of VALID_THEME_IDS) {
    if (themeStats[id]?.mastered) {
      masteredCount += 1;
    } else if (!currentThemeId) {
      currentThemeId = id;
    }
  }
  if (!currentThemeId) {
    currentThemeId = VALID_THEME_IDS[VALID_THEME_IDS.length - 1];
  }

  return {
    user_id: row.user_id || userId,
    theme_stats: themeStats,
    item_mastery: itemMastery,
    mastered_item_count: masteredItemCount,
    seen_item_count: seenItemCount,
    daily_done_date: row.daily_done_date || null,
    total_sessions: Math.max(0, Number(row.total_sessions) || 0),
    completed_theme_count: masteredCount,
    mastered_theme_count: masteredCount,
    total_themes: VALID_THEME_IDS.length,
    current_theme_id: currentThemeId,
    updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString()
  };
}

async function getStudentLifeBasicsProgress(userId) {
  const cleanId = String(userId || "").trim();
  if (!cleanId) throw new Error("학생 ID가 필요합니다.");

  const pgPool = getPgPool();
  if (pgPool) {
    const { rows } = await pgPool.query(
      "SELECT * FROM student_life_basics_progress WHERE user_id = $1 LIMIT 1",
      [cleanId]
    );
    return formatLifeBasicsRow(rows[0] || null, cleanId);
  }

  const row = getSqliteDb()
    .prepare("SELECT * FROM student_life_basics_progress WHERE user_id = ? LIMIT 1")
    .get(cleanId);
  return formatLifeBasicsRow(row || null, cleanId);
}

async function recordLifeBasicsCompletion({
  userId,
  themeId,
  correctCount = 0,
  totalCount = 0
}) {
  const cleanId = String(userId || "").trim();
  if (!cleanId) throw new Error("학생 ID가 필요합니다.");
  const cleanTheme = String(themeId || "").trim().toLowerCase();
  if (!VALID_THEME_IDS.includes(cleanTheme)) {
    throw new Error("유효하지 않은 생활 기초 단원입니다.");
  }

  const prev = await getStudentLifeBasicsProgress(cleanId);
  const todayKst = getKstTodayDateString();
  const total = Math.max(1, Number(totalCount) || 1);
  const correct = Math.min(total, Math.max(0, Number(correctCount) || 0));
  const scorePct = Math.round((correct / total) * 100);

  const nextStats = { ...(prev.theme_stats || {}) };
  const curTheme = nextStats[cleanTheme] || {
    sessions: 0,
    best_score: 0,
    mastered: false,
    last_date: null
  };
  const nextBest = Math.max(Number(curTheme.best_score) || 0, scorePct);
  nextStats[cleanTheme] = {
    sessions: Math.max(0, Number(curTheme.sessions) || 0) + 1,
    best_score: nextBest,
    mastered: Boolean(curTheme.mastered) || nextBest >= MASTERY_PASS_PCT,
    last_date: todayKst
  };

  const nextTotalSessions = (Number(prev.total_sessions) || 0) + 1;
  const nowIso = new Date().toISOString();
  const payload = {
    ...nextStats,
    _items: prev.item_mastery || {}
  };

  const pgPool = getPgPool();
  if (pgPool) {
    await pgPool.query(
      `INSERT INTO student_life_basics_progress (
         user_id, theme_stats_json, daily_done_date, total_sessions, updated_at
       ) VALUES ($1, $2::jsonb, $3, $4, NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         theme_stats_json = EXCLUDED.theme_stats_json,
         daily_done_date = EXCLUDED.daily_done_date,
         total_sessions = EXCLUDED.total_sessions,
         updated_at = NOW()`,
      [cleanId, JSON.stringify(payload), todayKst, nextTotalSessions]
    );
    return await getStudentLifeBasicsProgress(cleanId);
  }

  getSqliteDb()
    .prepare(
      `INSERT OR REPLACE INTO student_life_basics_progress (
         user_id, theme_stats_json, daily_done_date, total_sessions, updated_at
       ) VALUES (?, ?, ?, ?, ?)`
    )
    .run(cleanId, JSON.stringify(payload), todayKst, nextTotalSessions, nowIso);

  return await getStudentLifeBasicsProgress(cleanId);
}

async function recordLifeBasicsLesson({ userId, results }) {
  const cleanId = String(userId || "").trim();
  if (!cleanId) throw new Error("학생 ID가 필요합니다.");
  if (!Array.isArray(results) || results.length === 0) {
    throw new Error("학습 결과 배열이 필요합니다.");
  }

  const prev = await getStudentLifeBasicsProgress(cleanId);
  const todayKst = getKstTodayDateString();
  const nextStats = { ...(prev.theme_stats || {}) };
  const nextItems = { ...(prev.item_mastery || {}) };
  const hadWrongByItem = new Set();
  const touchedThemes = new Set();

  for (const row of results) {
    if (!row || typeof row !== "object") continue;
    const itemId = String(row.itemId || "").trim();
    if (!itemId) continue;
    const themeId = String(row.themeId || "").trim().toLowerCase();
    const ok = Boolean(row.ok);

    const prevItem = nextItems[itemId] || {
      box: 0,
      seen: 0,
      correct: 0,
      wrong: 0,
      last_date: null
    };
    const nextItem = {
      box: Math.max(0, Math.min(3, Number(prevItem.box) || 0)),
      seen: Math.max(0, Number(prevItem.seen) || 0) + 1,
      correct: Math.max(0, Number(prevItem.correct) || 0),
      wrong: Math.max(0, Number(prevItem.wrong) || 0),
      last_date: todayKst
    };

    if (ok) {
      nextItem.correct += 1;
      nextItem.box = Math.min(3, nextItem.box + 1);
    } else {
      nextItem.wrong += 1;
      nextItem.box = 0;
      hadWrongByItem.add(itemId);
    }

    nextItems[itemId] = nextItem;
    if (VALID_THEME_IDS.includes(themeId)) {
      touchedThemes.add(themeId);
    }
  }

  // Guarantee any item missed during the lesson stays unmastered (repeats next round)
  for (const itemId of hadWrongByItem) {
    if (nextItems[itemId]) {
      nextItems[itemId].box = Math.min(nextItems[itemId].box, 1);
    }
  }

  for (const themeId of touchedThemes) {
    const curTheme = nextStats[themeId] || {
      sessions: 0,
      best_score: 0,
      mastered: false,
      last_date: null
    };
    nextStats[themeId] = {
      sessions: Math.max(0, Number(curTheme.sessions) || 0) + 1,
      best_score: Math.max(0, Number(curTheme.best_score) || 0),
      mastered: Boolean(curTheme.mastered),
      last_date: todayKst
    };
  }

  const payloadJson = JSON.stringify({
    ...nextStats,
    _items: nextItems
  });
  const nextTotalSessions = (Number(prev.total_sessions) || 0) + 1;
  const nowIso = new Date().toISOString();

  const pgPool = getPgPool();
  if (pgPool) {
    await pgPool.query(
      `INSERT INTO student_life_basics_progress (
         user_id, theme_stats_json, daily_done_date, total_sessions, updated_at
       ) VALUES ($1, $2::jsonb, $3, $4, NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         theme_stats_json = EXCLUDED.theme_stats_json,
         daily_done_date = EXCLUDED.daily_done_date,
         total_sessions = EXCLUDED.total_sessions,
         updated_at = NOW()`,
      [cleanId, payloadJson, todayKst, nextTotalSessions]
    );
    return await getStudentLifeBasicsProgress(cleanId);
  }

  getSqliteDb()
    .prepare(
      `INSERT OR REPLACE INTO student_life_basics_progress (
         user_id, theme_stats_json, daily_done_date, total_sessions, updated_at
       ) VALUES (?, ?, ?, ?, ?)`
    )
    .run(cleanId, payloadJson, todayKst, nextTotalSessions, nowIso);

  return await getStudentLifeBasicsProgress(cleanId);
}

module.exports = {
  VALID_THEME_IDS,
  MASTERY_PASS_PCT,
  getStudentLifeBasicsProgress,
  recordLifeBasicsCompletion,
  recordLifeBasicsLesson
};
