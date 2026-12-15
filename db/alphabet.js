/**
 * Standalone Alphabet A-Z Foundation Session Progress (5 Islands + Final A-Z Challenge).
 * Keeps uppercase/lowercase stroke mastery, island stars, and challenge pass state.
 * Dual-engine: PostgreSQL primary + SQLite auto-fallback.
 */

const {
  getPgPool,
  getSqliteDb,
  parseJsonField,
  getKstTodayDateString
} = require("./connection");

const ISLAND_LETTERS = {
  1: ["A", "B", "C", "D", "E"],
  2: ["F", "G", "H", "I", "J"],
  3: ["K", "L", "M", "N", "O"],
  4: ["P", "Q", "R", "S", "T"],
  5: ["U", "V", "W", "X", "Y", "Z"]
};

function defaultProgress(userId) {
  return {
    user_id: userId,
    current_island: 1,
    mastered_letters: {},
    island_stars: {},
    final_challenge_passed: false,
    final_best_score: 0,
    total_stars: 0,
    last_studied_date: null,
    updated_at: new Date().toISOString()
  };
}

function formatAlphabetRow(row, userId) {
  if (!row) return defaultProgress(userId);
  const masteredLetters = parseJsonField(row.mastered_letters_json, {});
  const islandStars = parseJsonField(row.island_stars_json, {});
  return {
    user_id: row.user_id || userId,
    current_island: Math.min(5, Math.max(1, Number(row.current_island) || 1)),
    mastered_letters: masteredLetters && typeof masteredLetters === "object" ? masteredLetters : {},
    island_stars: islandStars && typeof islandStars === "object" ? islandStars : {},
    final_challenge_passed: Boolean(row.final_challenge_passed),
    final_best_score: Math.max(0, Number(row.final_best_score) || 0),
    total_stars: Math.max(0, Number(row.total_stars) || 0),
    last_studied_date: row.last_studied_date || null,
    updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString()
  };
}

function computeTotalStars(masteredLetters, islandStars, finalPassed) {
  const pairStars = Object.values(masteredLetters || {}).filter(
    (entry) => entry && entry.upper && entry.lower
  ).length;
  const islandSum = Object.values(islandStars || {}).reduce(
    (sum, n) => sum + Math.max(0, Math.min(3, Number(n) || 0)),
    0
  );
  return pairStars + islandSum + (finalPassed ? 5 : 0);
}

async function getStudentAlphabetProgress(userId) {
  const cleanId = String(userId || "").trim();
  if (!cleanId) throw new Error("학생 ID가 필요합니다.");

  const pgPool = getPgPool();
  if (pgPool) {
    const { rows } = await pgPool.query(
      "SELECT * FROM student_alphabet_progress WHERE user_id = $1",
      [cleanId]
    );
    return formatAlphabetRow(rows[0] || null, cleanId);
  }

  const row = getSqliteDb()
    .prepare("SELECT * FROM student_alphabet_progress WHERE user_id = ?")
    .get(cleanId);
  return formatAlphabetRow(row || null, cleanId);
}

async function saveStudentAlphabetProgress(payload) {
  const cleanId = String(payload?.userId || "").trim();
  if (!cleanId) throw new Error("학생 ID가 필요합니다.");

  const todayKst = getKstTodayDateString();
  const prev = payload?.resetProgress
    ? defaultProgress(cleanId)
    : await getStudentAlphabetProgress(cleanId);

  const nextMastered = { ...(prev.mastered_letters || {}) };
  const nextIslandStars = { ...(prev.island_stars || {}) };
  let nextIsland = prev.current_island || 1;
  let nextFinalPassed = Boolean(prev.final_challenge_passed);
  let nextFinalBest = Math.max(0, Number(prev.final_best_score) || 0);

  if (payload?.masteredLetter) {
    const upper = String(payload.masteredLetter).trim().slice(0, 1).toUpperCase();
    if (/^[A-Z]$/.test(upper)) {
      const existing = nextMastered[upper] || { upper: false, lower: false };
      const caseType = String(payload.caseType || "both").toLowerCase();
      nextMastered[upper] = {
        upper: Boolean(existing.upper) || caseType === "upper" || caseType === "both",
        lower: Boolean(existing.lower) || caseType === "lower" || caseType === "both"
      };
    }
  }

  if (Array.isArray(payload?.masteredEntries)) {
    for (const item of payload.masteredEntries) {
      const upper = String(item?.letter || "").trim().slice(0, 1).toUpperCase();
      if (!/^[A-Z]$/.test(upper)) continue;
      const existing = nextMastered[upper] || { upper: false, lower: false };
      nextMastered[upper] = {
        upper: Boolean(existing.upper) || Boolean(item?.upper),
        lower: Boolean(existing.lower) || Boolean(item?.lower)
      };
    }
  }

  if (payload?.completedIsland !== undefined) {
    const islandNum = Math.min(5, Math.max(1, Number(payload.completedIsland) || 1));
    const earnedStars = Math.min(3, Math.max(1, Number(payload.stars) || 3));
    nextIslandStars[String(islandNum)] = Math.max(
      Number(nextIslandStars[String(islandNum)] || 0),
      earnedStars
    );
    for (const ch of ISLAND_LETTERS[islandNum] || []) {
      const existing = nextMastered[ch] || { upper: false, lower: false };
      nextMastered[ch] = {
        upper: Boolean(existing.upper) || true,
        lower: Boolean(existing.lower) || true
      };
    }
    nextIsland = Math.min(5, Math.max(nextIsland, islandNum < 5 ? islandNum + 1 : 5));
  }

  if (payload?.currentIsland !== undefined) {
    nextIsland = Math.min(5, Math.max(1, Number(payload.currentIsland) || nextIsland));
  }

  if (payload?.finalScore !== undefined) {
    const score = Math.min(100, Math.max(0, Math.round(Number(payload.finalScore) || 0)));
    nextFinalBest = Math.max(nextFinalBest, score);
  }
  if (payload?.finalChallengePassed !== undefined) {
    nextFinalPassed = nextFinalPassed || Boolean(payload.finalChallengePassed);
  }

  const nextTotalStars = computeTotalStars(nextMastered, nextIslandStars, nextFinalPassed);
  const nowIso = new Date().toISOString();

  const pgPool = getPgPool();
  if (pgPool) {
    await pgPool.query(
      `INSERT INTO student_alphabet_progress (
         user_id, current_island, mastered_letters_json, island_stars_json,
         final_challenge_passed, final_best_score, total_stars, last_studied_date, updated_at
       ) VALUES ($1, $2, $3::jsonb, $4::jsonb, $5, $6, $7, $8, NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         current_island = EXCLUDED.current_island,
         mastered_letters_json = EXCLUDED.mastered_letters_json,
         island_stars_json = EXCLUDED.island_stars_json,
         final_challenge_passed = EXCLUDED.final_challenge_passed,
         final_best_score = EXCLUDED.final_best_score,
         total_stars = EXCLUDED.total_stars,
         last_studied_date = EXCLUDED.last_studied_date,
         updated_at = NOW()`,
      [
        cleanId,
        nextIsland,
        JSON.stringify(nextMastered),
        JSON.stringify(nextIslandStars),
        nextFinalPassed,
        nextFinalBest,
        nextTotalStars,
        todayKst
      ]
    );
    return getStudentAlphabetProgress(cleanId);
  }

  getSqliteDb()
    .prepare(
      `INSERT INTO student_alphabet_progress (
         user_id, current_island, mastered_letters_json, island_stars_json,
         final_challenge_passed, final_best_score, total_stars, last_studied_date, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         current_island = excluded.current_island,
         mastered_letters_json = excluded.mastered_letters_json,
         island_stars_json = excluded.island_stars_json,
         final_challenge_passed = excluded.final_challenge_passed,
         final_best_score = excluded.final_best_score,
         total_stars = excluded.total_stars,
         last_studied_date = excluded.last_studied_date,
         updated_at = excluded.updated_at`
    )
    .run(
      cleanId,
      nextIsland,
      JSON.stringify(nextMastered),
      JSON.stringify(nextIslandStars),
      nextFinalPassed ? 1 : 0,
      nextFinalBest,
      nextTotalStars,
      todayKst,
      nowIso
    );

  return getStudentAlphabetProgress(cleanId);
}

module.exports = {
  ISLAND_LETTERS,
  getStudentAlphabetProgress,
  saveStudentAlphabetProgress
};
