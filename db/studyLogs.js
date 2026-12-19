/**
 * Daily Student Study Logs (Date x Session Capture & Aggregation).
 * Dual-engine: PostgreSQL primary + SQLite auto-fallback.
 * All capture helpers are strictly non-fatal so student progress saves never fail.
 */

const {
  getPgPool,
  getSqliteDb,
  parseJsonField,
  getKstTodayDateString
} = require("./connection");

const VALID_STUDY_SESSION_TYPES = new Set([
  "book_week",
  "book_quiz",
  "age_track",
  "vocab_quiz",
  "vocab_test",
  "vocab_pronunciation",
  "grammar_warmup",
  "grammar_unit",
  "grammar_boss",
  "phonics_session",
  "phonics_sight_review",
  "phonics_step_test",
  "alphabet",
  "song",
  "recording"
]);

function toIsoOrNull(val) {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  const s = String(val).trim();
  return s || null;
}

function normalizeDateStr(val) {
  const s = String(val || "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

function clampNullableInt(val, min, max) {
  if (val === null || val === undefined || val === "" || typeof val === "boolean") {
    return null;
  }
  const num = Number(val);
  if (!Number.isFinite(num)) return null;
  return Math.min(max, Math.max(min, Math.round(num)));
}

function sanitizeWeakItems(items) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const seenLower = new Set();
  const out = [];
  for (const raw of items) {
    let text = "";
    if (typeof raw === "string") {
      text = raw;
    } else if (raw && typeof raw === "object") {
      text = raw.word || raw.label || raw.symbol || raw.id || "";
    }
    const clean = String(text || "").trim().slice(0, 80);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seenLower.has(key)) continue;
    seenLower.add(key);
    out.push(clean);
    if (out.length >= 30) break;
  }
  return out;
}

function sanitizeMeta(meta) {
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return {};
  const out = {};
  let keyCount = 0;
  for (const [k, v] of Object.entries(meta)) {
    if (keyCount >= 20) break;
    const t = typeof v;
    if (v === undefined || t === "function" || t === "symbol") continue;
    const cleanKey = String(k).trim().slice(0, 60);
    if (!cleanKey) continue;
    out[cleanKey] = t === "string" ? v.slice(0, 200) : v;
    keyCount += 1;
  }
  try {
    if (JSON.stringify(out).length > 4000) {
      return { truncated: true };
    }
  } catch {
    return {};
  }
  return out;
}

function formatStudyLogRow(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    user_id: row.user_id,
    academy_id: row.academy_id || null,
    study_date: row.study_date,
    session_type: row.session_type,
    target_id: row.target_id || null,
    target_label: row.target_label || null,
    score_pct:
      row.score_pct === null || row.score_pct === undefined ? null : Number(row.score_pct),
    correct_count:
      row.correct_count === null || row.correct_count === undefined ? null : Number(row.correct_count),
    total_count:
      row.total_count === null || row.total_count === undefined ? null : Number(row.total_count),
    progress_pct:
      row.progress_pct === null || row.progress_pct === undefined ? null : Number(row.progress_pct),
    weak_items: parseJsonField(row.weak_items_json, []),
    meta: parseJsonField(row.meta_json, {}),
    created_at: toIsoOrNull(row.created_at)
  };
}

async function resolveVocabWordLabels(wordIds = []) {
  if (!Array.isArray(wordIds) || wordIds.length === 0) return [];
  const seen = new Set();
  const cleanIds = [];
  for (const raw of wordIds) {
    const id = String(raw || "").trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    cleanIds.push(id);
    if (cleanIds.length >= 40) break;
  }
  if (cleanIds.length === 0) return [];

  try {
    const pgPool = getPgPool();
    let rows = [];
    if (pgPool) {
      ({ rows } = await pgPool.query(
        "SELECT id, display_word, word FROM vocab_bank WHERE id = ANY($1::text[])",
        [cleanIds]
      ));
    } else {
      const placeholders = cleanIds.map(() => "?").join(", ");
      rows = getSqliteDb()
        .prepare(`SELECT id, display_word, word FROM vocab_bank WHERE id IN (${placeholders})`)
        .all(...cleanIds);
    }
    const labelMap = new Map();
    for (const r of rows) {
      labelMap.set(r.id, r.display_word || r.word || r.id);
    }
    return cleanIds.map((id) => labelMap.get(id) || id);
  } catch {
    return cleanIds;
  }
}

async function recordStudyLog(entry = {}) {
  try {
    const userId = String(entry.userId || "").trim();
    const sessionType = String(entry.sessionType || "").trim();
    if (!userId || !VALID_STUDY_SESSION_TYPES.has(sessionType)) {
      return null;
    }

    const studyDate = normalizeDateStr(entry.studyDate) || getKstTodayDateString();
    const pgPool = getPgPool();
    const sqliteDb = pgPool ? null : getSqliteDb();

    let academyId = null;
    if (entry.academyId === undefined) {
      if (pgPool) {
        const res = await pgPool.query(
          "SELECT academy_id FROM users WHERE id = $1 LIMIT 1",
          [userId]
        );
        academyId = res.rows[0]?.academy_id || null;
      } else {
        const row = sqliteDb
          .prepare("SELECT academy_id FROM users WHERE id = ? LIMIT 1")
          .get(userId);
        academyId = row?.academy_id || null;
      }
    } else {
      academyId = entry.academyId ? String(entry.academyId).trim().slice(0, 80) : null;
    }

    const targetId = entry.targetId ? String(entry.targetId).trim().slice(0, 160) || null : null;
    const targetLabel = entry.targetLabel
      ? String(entry.targetLabel).trim().slice(0, 200) || null
      : null;
    const scorePct = clampNullableInt(entry.scorePct, 0, 100);
    const correctCount = clampNullableInt(entry.correctCount, 0, 10000);
    const totalCount = clampNullableInt(entry.totalCount, 0, 10000);
    const progressPct = clampNullableInt(entry.progressPct, 0, 100);
    const weakItems = sanitizeWeakItems(entry.weakItems);
    const meta = sanitizeMeta(entry.meta);

    if (entry.dedupeDaily) {
      if (pgPool) {
        const dupSql =
          entry.dedupeByTarget && targetId
            ? `SELECT * FROM student_study_logs
               WHERE user_id = $1 AND study_date = $2 AND session_type = $3 AND target_id = $4
               ORDER BY id DESC LIMIT 1`
            : `SELECT * FROM student_study_logs
               WHERE user_id = $1 AND study_date = $2 AND session_type = $3
               ORDER BY id DESC LIMIT 1`;
        const dupParams =
          entry.dedupeByTarget && targetId
            ? [userId, studyDate, sessionType, targetId]
            : [userId, studyDate, sessionType];
        const existingRes = await pgPool.query(dupSql, dupParams);
        if (existingRes.rows[0]) {
          return formatStudyLogRow(existingRes.rows[0]);
        }
      } else {
        const dupSql =
          entry.dedupeByTarget && targetId
            ? `SELECT * FROM student_study_logs
               WHERE user_id = ? AND study_date = ? AND session_type = ? AND target_id = ?
               ORDER BY id DESC LIMIT 1`
            : `SELECT * FROM student_study_logs
               WHERE user_id = ? AND study_date = ? AND session_type = ?
               ORDER BY id DESC LIMIT 1`;
        const dupParams =
          entry.dedupeByTarget && targetId
            ? [userId, studyDate, sessionType, targetId]
            : [userId, studyDate, sessionType];
        const existingRow = sqliteDb.prepare(dupSql).get(...dupParams);
        if (existingRow) {
          return formatStudyLogRow(existingRow);
        }
      }
    }

    if (pgPool) {
      const { rows } = await pgPool.query(
        `INSERT INTO student_study_logs (
           user_id, academy_id, study_date, session_type, target_id, target_label,
           score_pct, correct_count, total_count, progress_pct,
           weak_items_json, meta_json, created_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12::jsonb, NOW())
         RETURNING *`,
        [
          userId,
          academyId,
          studyDate,
          sessionType,
          targetId,
          targetLabel,
          scorePct,
          correctCount,
          totalCount,
          progressPct,
          JSON.stringify(weakItems),
          JSON.stringify(meta)
        ]
      );
      return formatStudyLogRow(rows[0]);
    }

    const nowIso = new Date().toISOString();
    const info = sqliteDb
      .prepare(
        `INSERT INTO student_study_logs (
           user_id, academy_id, study_date, session_type, target_id, target_label,
           score_pct, correct_count, total_count, progress_pct,
           weak_items_json, meta_json, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        userId,
        academyId,
        studyDate,
        sessionType,
        targetId,
        targetLabel,
        scorePct,
        correctCount,
        totalCount,
        progressPct,
        JSON.stringify(weakItems),
        JSON.stringify(meta),
        nowIso
      );
    const insertedRow = sqliteDb
      .prepare("SELECT * FROM student_study_logs WHERE id = ? LIMIT 1")
      .get(Number(info.lastInsertRowid));
    return formatStudyLogRow(insertedRow);
  } catch (err) {
    console.warn("[studyLogs] recordStudyLog failed:", err.message);
    return null;
  }
}

async function recordAlphabetTraceLog({
  userId,
  academyId,
  letters = [],
  progressPct = null,
  source = "student"
} = {}) {
  try {
    const cleanUid = String(userId || "").trim();
    if (!cleanUid || !Array.isArray(letters) || letters.length === 0) return null;

    const cleanLetters = [];
    const seen = new Set();
    for (const raw of letters) {
      const ch = String(raw || "").trim().slice(0, 1).toUpperCase();
      if (!/^[A-Z]$/.test(ch) || seen.has(ch)) continue;
      seen.add(ch);
      cleanLetters.push(ch);
      if (cleanLetters.length >= 26) break;
    }
    if (cleanLetters.length === 0) return null;

    const studyDate = getKstTodayDateString();
    const pgPool = getPgPool();
    const sqliteDb = pgPool ? null : getSqliteDb();

    let existingRow = null;
    if (pgPool) {
      const res = await pgPool.query(
        `SELECT * FROM student_study_logs
         WHERE user_id = $1 AND study_date = $2 AND session_type = 'alphabet' AND target_id = 'trace'
         ORDER BY id DESC LIMIT 1`,
        [cleanUid, studyDate]
      );
      existingRow = res.rows[0] || null;
    } else {
      existingRow = sqliteDb
        .prepare(
          `SELECT * FROM student_study_logs
           WHERE user_id = ? AND study_date = ? AND session_type = 'alphabet' AND target_id = 'trace'
           ORDER BY id DESC LIMIT 1`
        )
        .get(cleanUid, studyDate);
    }

    if (existingRow) {
      const existingMeta = parseJsonField(existingRow.meta_json, {});
      const prevLetters = Array.isArray(existingMeta.letters) ? existingMeta.letters : [];
      const merged = [];
      const mergedSeen = new Set();
      for (const ch of [...prevLetters, ...cleanLetters]) {
        const cleanCh = String(ch || "").trim().slice(0, 1).toUpperCase();
        if (!/^[A-Z]$/.test(cleanCh) || mergedSeen.has(cleanCh)) continue;
        mergedSeen.add(cleanCh);
        merged.push(cleanCh);
        if (merged.length >= 26) break;
      }

      const nextLabel = `알파벳 쓰기 연습 (${merged.join(", ")})`.slice(0, 200);
      const nextProg = clampNullableInt(progressPct, 0, 100);
      const nextMeta = sanitizeMeta({
        ...existingMeta,
        kind: "trace",
        source: String(source || "student"),
        letters: merged
      });

      if (pgPool) {
        const { rows } = await pgPool.query(
          `UPDATE student_study_logs
           SET target_label = $1, total_count = $2, progress_pct = $3, meta_json = $4::jsonb
           WHERE id = $5
           RETURNING *`,
          [nextLabel, merged.length, nextProg, JSON.stringify(nextMeta), existingRow.id]
        );
        return formatStudyLogRow(rows[0]);
      }

      sqliteDb
        .prepare(
          `UPDATE student_study_logs
           SET target_label = ?, total_count = ?, progress_pct = ?, meta_json = ?
           WHERE id = ?`
        )
        .run(nextLabel, merged.length, nextProg, JSON.stringify(nextMeta), existingRow.id);
      const updated = sqliteDb
        .prepare("SELECT * FROM student_study_logs WHERE id = ? LIMIT 1")
        .get(existingRow.id);
      return formatStudyLogRow(updated);
    }

    return recordStudyLog({
      userId: cleanUid,
      academyId,
      studyDate,
      sessionType: "alphabet",
      targetId: "trace",
      targetLabel: `알파벳 쓰기 연습 (${cleanLetters.join(", ")})`.slice(0, 200),
      totalCount: cleanLetters.length,
      progressPct,
      meta: {
        kind: "trace",
        source: String(source || "student"),
        letters: cleanLetters
      }
    });
  } catch (err) {
    console.warn("[studyLogs] recordAlphabetTraceLog failed:", err.message);
    return null;
  }
}

async function listStudentStudyLogs({
  userId,
  startDate,
  endDate,
  sessionType,
  limit = 100
} = {}) {
  const cleanUid = String(userId || "").trim();
  if (!cleanUid) {
    throw new Error("학생 ID가 필요합니다.");
  }

  const safeStart = startDate ? normalizeDateStr(startDate) : null;
  const safeEnd = endDate ? normalizeDateStr(endDate) : null;
  const cleanSession = String(sessionType || "").trim();
  if (cleanSession && !VALID_STUDY_SESSION_TYPES.has(cleanSession)) {
    return { logs: [], dailySummary: [], weakItemCounts: [] };
  }

  const safeLimit = Math.min(500, Math.max(1, Number(limit) || 100));
  const pgPool = getPgPool();

  let rawRows = [];
  if (pgPool) {
    const conds = ["user_id = $1"];
    const params = [cleanUid];
    if (safeStart) {
      params.push(safeStart);
      conds.push(`study_date >= $${params.length}`);
    }
    if (safeEnd) {
      params.push(safeEnd);
      conds.push(`study_date <= $${params.length}`);
    }
    if (cleanSession) {
      params.push(cleanSession);
      conds.push(`session_type = $${params.length}`);
    }
    params.push(safeLimit);
    const { rows } = await pgPool.query(
      `SELECT * FROM student_study_logs
       WHERE ${conds.join(" AND ")}
       ORDER BY study_date DESC, id DESC
       LIMIT $${params.length}`,
      params
    );
    rawRows = rows;
  } else {
    const conds = ["user_id = ?"];
    const params = [cleanUid];
    if (safeStart) {
      conds.push("study_date >= ?");
      params.push(safeStart);
    }
    if (safeEnd) {
      conds.push("study_date <= ?");
      params.push(safeEnd);
    }
    if (cleanSession) {
      conds.push("session_type = ?");
      params.push(cleanSession);
    }
    params.push(safeLimit);
    rawRows = getSqliteDb()
      .prepare(
        `SELECT * FROM student_study_logs
         WHERE ${conds.join(" AND ")}
         ORDER BY study_date DESC, id DESC
         LIMIT ?`
      )
      .all(...params);
  }

  const logs = rawRows.map(formatStudyLogRow);

  const dayMap = new Map();
  const weakMap = new Map();

  for (const log of logs) {
    let dayEntry = dayMap.get(log.study_date);
    if (!dayEntry) {
      dayEntry = {
        study_date: log.study_date,
        log_count: 0,
        sessionTypeSet: new Set(),
        scoreSum: 0,
        scoreCount: 0
      };
      dayMap.set(log.study_date, dayEntry);
    }
    dayEntry.log_count += 1;
    dayEntry.sessionTypeSet.add(log.session_type);
    if (log.score_pct !== null && log.score_pct !== undefined) {
      dayEntry.scoreSum += log.score_pct;
      dayEntry.scoreCount += 1;
    }

    for (const rawWeak of Array.isArray(log.weak_items) ? log.weak_items : []) {
      const display = String(rawWeak || "").trim();
      if (!display) continue;
      const key = display.toLowerCase();
      let wEntry = weakMap.get(key);
      if (!wEntry) {
        wEntry = {
          item: display,
          count: 0,
          sessionTypeSet: new Set()
        };
        weakMap.set(key, wEntry);
      }
      wEntry.count += 1;
      wEntry.sessionTypeSet.add(log.session_type);
    }
  }

  const dailySummary = Array.from(dayMap.values())
    .sort((a, b) => b.study_date.localeCompare(a.study_date))
    .map((d) => ({
      study_date: d.study_date,
      log_count: d.log_count,
      session_types: Array.from(d.sessionTypeSet),
      avg_score_pct: d.scoreCount > 0 ? Math.round(d.scoreSum / d.scoreCount) : null
    }));

  const weakItemCounts = Array.from(weakMap.values())
    .map((w) => ({
      item: w.item,
      count: w.count,
      session_types: Array.from(w.sessionTypeSet)
    }))
    .sort((a, b) => b.count - a.count || a.item.localeCompare(b.item))
    .slice(0, 30);

  return { logs, dailySummary, weakItemCounts };
}

async function getAcademyStudyLogSummary({
  academyId,
  startDate,
  endDate
} = {}) {
  const cleanAcad = String(academyId || "").trim();
  if (!cleanAcad) {
    return { summaries: {} };
  }

  const safeStart = startDate ? normalizeDateStr(startDate) : null;
  const safeEnd = endDate ? normalizeDateStr(endDate) : null;
  const pgPool = getPgPool();

  let rawRows = [];
  if (pgPool) {
    const conds = ["u.academy_id = $1", "u.deleted_at IS NULL"];
    const params = [cleanAcad];
    if (safeStart) {
      params.push(safeStart);
      conds.push(`l.study_date >= $${params.length}`);
    }
    if (safeEnd) {
      params.push(safeEnd);
      conds.push(`l.study_date <= $${params.length}`);
    }
    const { rows } = await pgPool.query(
      `SELECT l.user_id, l.study_date, l.session_type, l.score_pct, l.weak_items_json
       FROM student_study_logs l
       INNER JOIN users u ON u.id = l.user_id
       WHERE ${conds.join(" AND ")}
       ORDER BY l.study_date DESC, l.id DESC`,
      params
    );
    rawRows = rows;
  } else {
    const conds = ["u.academy_id = ?", "u.deleted_at IS NULL"];
    const params = [cleanAcad];
    if (safeStart) {
      conds.push("l.study_date >= ?");
      params.push(safeStart);
    }
    if (safeEnd) {
      conds.push("l.study_date <= ?");
      params.push(safeEnd);
    }
    rawRows = getSqliteDb()
      .prepare(
        `SELECT l.user_id, l.study_date, l.session_type, l.score_pct, l.weak_items_json
         FROM student_study_logs l
         INNER JOIN users u ON u.id = l.user_id
         WHERE ${conds.join(" AND ")}
         ORDER BY l.study_date DESC, l.id DESC`
      )
      .all(...params);
  }

  const userAgg = new Map();
  for (const row of rawRows) {
    const uid = String(row.user_id || "").trim();
    if (!uid) continue;
    let agg = userAgg.get(uid);
    if (!agg) {
      agg = {
        dateSet: new Set(),
        sessionSet: new Set(),
        logCount: 0,
        scoreSum: 0,
        scoreCount: 0,
        lastStudyDate: null,
        weakMap: new Map()
      };
      userAgg.set(uid, agg);
    }
    const studyDate = String(row.study_date || "").trim();
    if (studyDate) {
      agg.dateSet.add(studyDate);
      if (!agg.lastStudyDate || studyDate > agg.lastStudyDate) {
        agg.lastStudyDate = studyDate;
      }
    }
    if (row.session_type) {
      agg.sessionSet.add(String(row.session_type));
    }
    agg.logCount += 1;
    if (row.score_pct !== null && row.score_pct !== undefined) {
      const scoreVal = Number(row.score_pct);
      if (Number.isFinite(scoreVal)) {
        agg.scoreSum += scoreVal;
        agg.scoreCount += 1;
      }
    }
    const weakList = parseJsonField(row.weak_items_json, []);
    for (const rawWeak of Array.isArray(weakList) ? weakList : []) {
      const display = String(rawWeak || "").trim();
      if (!display) continue;
      const key = display.toLowerCase();
      const cur = agg.weakMap.get(key);
      if (cur) {
        cur.count += 1;
      } else {
        agg.weakMap.set(key, { item: display, count: 1 });
      }
    }
  }

  const summaries = {};
  for (const [uid, agg] of userAgg.entries()) {
    const topWeakItems = Array.from(agg.weakMap.values())
      .sort((a, b) => b.count - a.count || a.item.localeCompare(b.item))
      .slice(0, 3);
    summaries[uid] = {
      study_days: agg.dateSet.size,
      log_count: agg.logCount,
      avg_score_pct: agg.scoreCount > 0 ? Math.round(agg.scoreSum / agg.scoreCount) : null,
      last_study_date: agg.lastStudyDate,
      session_types: Array.from(agg.sessionSet),
      top_weak_items: topWeakItems
    };
  }

  return { summaries };
}

module.exports = {
  VALID_STUDY_SESSION_TYPES,
  resolveVocabWordLabels,
  recordStudyLog,
  recordAlphabetTraceLog,
  listStudentStudyLogs,
  getAcademyStudyLogSummary
};
