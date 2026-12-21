/**
 * Full 315 Dolch Sight Words Master Bank (PostgreSQL Primary + SQLite Auto-Fallback)
 * Source: dolch_group.pdf (Pre-K 40, Kindergarten 52, 1st 41, 2nd 46, 3rd 41, Nouns 95).
 */

const fs = require("node:fs");
const path = require("node:path");
const { getPgPool, getSqliteDb } = require("./connection");

const DATA_PATH = path.resolve(__dirname, "..", "data", "dolch_sight_words.json");

let cachedMaster = null;
function loadDolchMaster() {
  if (!cachedMaster) {
    cachedMaster = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
  }
  return cachedMaster;
}

function formatDolchRow(r) {
  return {
    id: r.id,
    word: r.word,
    word_lower: r.word_lower,
    category: r.category,
    category_label_kr: r.category_label_kr,
    tier_order: Number(r.tier_order) || 1,
    sort_order: Number(r.sort_order) || 1,
    meaning_kr: r.meaning_kr,
    short_meaning_kr: r.short_meaning_kr,
    is_heart_word: Boolean(r.is_heart_word),
    heart_part: r.heart_part || "",
    heart_tip_kr: r.heart_tip_kr || "",
    example_en: r.example_en || "",
    example_kr: r.example_kr || "",
    phonics_step: r.phonics_step == null ? null : Number(r.phonics_step),
    image_url: r.image_url || null
  };
}

async function loadExistingVocabImagesMap() {
  const pgPool = getPgPool();
  const map = new Map();
  try {
    const rows = pgPool
      ? (
          await pgPool.query(
            "SELECT LOWER(word) AS w, image_url FROM vocab_bank WHERE image_url IS NOT NULL AND image_url <> ''"
          )
        ).rows
      : getSqliteDb()
          .prepare("SELECT LOWER(word) AS w, image_url FROM vocab_bank WHERE image_url IS NOT NULL AND image_url <> ''")
          .all();
    for (const r of rows) {
      if (r.w && r.image_url && !map.has(r.w)) {
        map.set(r.w, r.image_url);
      }
    }
  } catch (_) {
    // vocab_bank might not be seeded yet; safe to ignore
  }
  return map;
}

async function seedDolchSightWordsIfEmpty() {
  const master = loadDolchMaster();
  const words = Array.isArray(master.words) ? master.words : [];
  const pgPool = getPgPool();

  if (pgPool) {
    const preCountRes = await pgPool.query("SELECT COUNT(*)::int AS cnt FROM dolch_sight_words");
    const preCount = Number(preCountRes.rows[0]?.cnt || 0);
    if (preCount >= words.length && words.length > 0) {
      return { skipped: true, inserted: 0, total: preCount, engine: "postgresql" };
    }

    const imageMap = await loadExistingVocabImagesMap();
    const now = new Date().toISOString();
    for (const w of words) {
      const lower = String(w.word).trim().toLowerCase();
      const imgUrl = imageMap.get(lower) || null;
      await pgPool.query(
        `INSERT INTO dolch_sight_words (
           id, word, word_lower, category, category_label_kr, tier_order, sort_order,
           meaning_kr, short_meaning_kr, is_heart_word, heart_part, heart_tip_kr,
           example_en, example_kr, phonics_step, image_url, created_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
         ON CONFLICT (word_lower) DO UPDATE SET
           image_url = COALESCE(dolch_sight_words.image_url, EXCLUDED.image_url)`,
        [
          w.id,
          w.word,
          lower,
          w.category,
          w.category_label_kr,
          w.tier_order,
          w.sort_order,
          w.meaning_kr,
          w.short_meaning_kr,
          Boolean(w.is_heart_word),
          w.heart_part || "",
          w.heart_tip_kr || "",
          w.example_en || "",
          w.example_kr || "",
          w.phonics_step ?? null,
          imgUrl,
          now
        ]
      );
    }
    const countRes = await pgPool.query("SELECT COUNT(*)::int AS cnt FROM dolch_sight_words");
    const total = Number(countRes.rows[0]?.cnt || 0);
    const summary = await getDolchSightWordSummary();
    return { skipped: false, inserted: Math.max(0, total - preCount), total, summary, engine: "postgresql" };
  }

  const db = getSqliteDb();
  const before = Number(db.prepare("SELECT COUNT(*) AS cnt FROM dolch_sight_words").get().cnt || 0);
  if (before >= words.length && words.length > 0) {
    return { skipped: true, inserted: 0, total: before, engine: "sqlite" };
  }

  const imageMap = await loadExistingVocabImagesMap();
  const now = new Date().toISOString();
  let inserted = 0;
  const insertStmt = db.prepare(`
    INSERT INTO dolch_sight_words (
      id, word, word_lower, category, category_label_kr, tier_order, sort_order,
      meaning_kr, short_meaning_kr, is_heart_word, heart_part, heart_tip_kr,
      example_en, example_kr, phonics_step, image_url, created_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(word_lower) DO UPDATE SET
      image_url = COALESCE(dolch_sight_words.image_url, excluded.image_url)
  `);

  db.exec("BEGIN");
  try {
    for (const w of words) {
      const lower = String(w.word).trim().toLowerCase();
      const imgUrl = imageMap.get(lower) || null;
      insertStmt.run(
        w.id,
        w.word,
        lower,
        w.category,
        w.category_label_kr,
        w.tier_order,
        w.sort_order,
        w.meaning_kr,
        w.short_meaning_kr,
        w.is_heart_word ? 1 : 0,
        w.heart_part || "",
        w.heart_tip_kr || "",
        w.example_en || "",
        w.example_kr || "",
        w.phonics_step ?? null,
        imgUrl,
        now
      );
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  const after = db.prepare("SELECT COUNT(*) AS cnt FROM dolch_sight_words").get().cnt;
  inserted = Math.max(0, after - before);
  const summary = await getDolchSightWordSummary();
  return { inserted, total: after, summary, engine: "sqlite" };
}

async function getDolchSightWordSummary() {
  const pgPool = getPgPool();
  const catRows = pgPool
    ? (
        await pgPool.query(
          `SELECT category, category_label_kr, tier_order,
                  COUNT(*)::int AS count,
                  SUM(CASE WHEN is_heart_word THEN 1 ELSE 0 END)::int AS heart_count,
                  SUM(CASE WHEN image_url IS NOT NULL AND image_url <> '' THEN 1 ELSE 0 END)::int AS image_count
           FROM dolch_sight_words
           GROUP BY category, category_label_kr, tier_order
           ORDER BY tier_order ASC`
        )
      ).rows
    : getSqliteDb()
        .prepare(
          `SELECT category, category_label_kr, tier_order,
                  COUNT(*) AS count,
                  SUM(CASE WHEN is_heart_word = 1 THEN 1 ELSE 0 END) AS heart_count,
                  SUM(CASE WHEN image_url IS NOT NULL AND image_url <> '' THEN 1 ELSE 0 END) AS image_count
           FROM dolch_sight_words
           GROUP BY category, category_label_kr, tier_order
           ORDER BY tier_order ASC`
        )
        .all();

  const total = catRows.reduce((s, r) => s + Number(r.count || 0), 0);
  const heartTotal = catRows.reduce((s, r) => s + Number(r.heart_count || 0), 0);
  const imageTotal = catRows.reduce((s, r) => s + Number(r.image_count || 0), 0);
  return {
    total,
    heartTotal,
    imageTotal,
    categories: catRows.map((r) => ({
      category: r.category,
      label_kr: r.category_label_kr,
      tier_order: Number(r.tier_order),
      count: Number(r.count),
      heart_count: Number(r.heart_count),
      image_count: Number(r.image_count)
    }))
  };
}

async function listDolchSightWords({ category = "", search = "", heartOnly = false } = {}) {
  const pgPool = getPgPool();
  const cleanCat = String(category || "").trim().toLowerCase();
  const cleanSearch = String(search || "").trim().toLowerCase();

  if (pgPool) {
    const conds = [];
    const params = [];
    if (cleanCat && cleanCat !== "all") {
      params.push(cleanCat);
      conds.push(`category = $${params.length}`);
    }
    if (heartOnly) {
      conds.push("is_heart_word = TRUE");
    }
    if (cleanSearch) {
      params.push(`%${cleanSearch}%`);
      conds.push(`(word_lower LIKE $${params.length} OR LOWER(meaning_kr) LIKE $${params.length})`);
    }
    const whereSql = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
    const res = await pgPool.query(
      `SELECT * FROM dolch_sight_words ${whereSql} ORDER BY tier_order ASC, sort_order ASC`,
      params
    );
    return res.rows.map(formatDolchRow);
  }

  const conds = [];
  const params = [];
  if (cleanCat && cleanCat !== "all") {
    conds.push("category = ?");
    params.push(cleanCat);
  }
  if (heartOnly) {
    conds.push("is_heart_word = 1");
  }
  if (cleanSearch) {
    conds.push("(word_lower LIKE ? OR LOWER(meaning_kr) LIKE ?)");
    params.push(`%${cleanSearch}%`, `%${cleanSearch}%`);
  }
  const whereSql = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  const rows = getSqliteDb()
    .prepare(`SELECT * FROM dolch_sight_words ${whereSql} ORDER BY tier_order ASC, sort_order ASC`)
    .all(...params);
  return rows.map(formatDolchRow);
}

const DOLCH_CATEGORY_ORDER = [
  { key: "pre_k", labelKr: "1단계 · 기초", shortLabelKr: "1단계", tierOrder: 1 },
  { key: "kindergarten", labelKr: "2단계 · 유치", shortLabelKr: "2단계", tierOrder: 2 },
  { key: "grade_1", labelKr: "3단계 · 초등 1", shortLabelKr: "3단계", tierOrder: 3 },
  { key: "grade_2", labelKr: "4단계 · 초등 2", shortLabelKr: "4단계", tierOrder: 4 },
  { key: "grade_3", labelKr: "5단계 · 초등 3", shortLabelKr: "5단계", tierOrder: 5 },
  { key: "nouns", labelKr: "6단계 · 필수 명사", shortLabelKr: "6단계", tierOrder: 6 }
];

let cachedAllRows = null;
let cachedAllRowsAt = 0;

async function getAllDolchWordsCached() {
  const now = Date.now();
  if (cachedAllRows && cachedAllRows.length >= 300 && now - cachedAllRowsAt < 60000) {
    return cachedAllRows;
  }
  try {
    const rows = await listDolchSightWords();
    if (Array.isArray(rows) && rows.length > 0) {
      cachedAllRows = rows;
      cachedAllRowsAt = now;
      return rows;
    }
  } catch (_) {
    // Fallback to JSON master if DB table is unavailable
  }
  const master = loadDolchMaster();
  const words = Array.isArray(master.words) ? master.words : [];
  return words.map((w) =>
    formatDolchRow({
      ...w,
      word_lower: String(w.word || "").trim().toLowerCase(),
      image_url: w.image_url || null
    })
  );
}

async function upsertStudentSightWordProgress(userId, payload = {}) {
  const cleanUid = String(userId || "").trim();
  if (!cleanUid) return;
  const currentCategory = String(payload.currentCategory || "pre_k").trim() || "pre_k";
  const masteryJson = JSON.stringify(payload.mastery || {});
  const weakWordsJson = JSON.stringify(Array.isArray(payload.weakWords) ? payload.weakWords : []);
  const dailyDoneDate = payload.dailyDoneDate || null;
  const dailySessionCount = Number(payload.dailySessionCount) || 0;
  const totalStars = Number(payload.totalStars) || 0;
  const nowIso = new Date().toISOString();

  const pgPool = getPgPool();
  if (pgPool) {
    await pgPool.query(
      `INSERT INTO student_sight_word_progress (
         user_id, current_category, mastery_json, weak_words_json,
         daily_done_date, daily_session_count, total_stars, updated_at
       ) VALUES ($1, $2, $3::jsonb, $4::jsonb, $5, $6, $7, NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         current_category = EXCLUDED.current_category,
         mastery_json = EXCLUDED.mastery_json,
         weak_words_json = EXCLUDED.weak_words_json,
         daily_done_date = EXCLUDED.daily_done_date,
         daily_session_count = EXCLUDED.daily_session_count,
         total_stars = EXCLUDED.total_stars,
         updated_at = NOW()`,
      [
        cleanUid,
        currentCategory,
        masteryJson,
        weakWordsJson,
        dailyDoneDate,
        dailySessionCount,
        totalStars
      ]
    );
    return;
  }

  getSqliteDb()
    .prepare(
      `INSERT OR REPLACE INTO student_sight_word_progress (
         user_id, current_category, mastery_json, weak_words_json,
         daily_done_date, daily_session_count, total_stars, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      cleanUid,
      currentCategory,
      masteryJson,
      weakWordsJson,
      dailyDoneDate,
      dailySessionCount,
      totalStars,
      nowIso
    );
}

module.exports = {
  DOLCH_CATEGORY_ORDER,
  loadDolchMaster,
  seedDolchSightWordsIfEmpty,
  getDolchSightWordSummary,
  listDolchSightWords,
  getAllDolchWordsCached,
  upsertStudentSightWordProgress
};
