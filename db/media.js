/**
 * Student voice recordings (with AI pronunciation feedback) and OpenAI TTS audio cache.
 */

const { analyzePronunciationWithLLM } = require("../ai-engine");
const { getPgPool, getSqliteDb, parseJsonField } = require("./connection");

async function saveStudentRecording({
  userId,
  bookId,
  weekNum,
  repeatNum,
  transcript,
  audioDataUrl,
  expectedText,
  level
}) {
  const id = `rec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const aiFeedback = await analyzePronunciationWithLLM({
    expectedText: expectedText || "",
    spokenTranscript: transcript || "",
    level: level || "Level 2"
  });
  const now = new Date().toISOString();
  const pgPool = getPgPool();

  if (pgPool) {
    await pgPool.query(
      `INSERT INTO student_recordings (id, user_id, book_id, week_num, repeat_num, transcript, audio_data_url, ai_feedback_json)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)`,
      [
        id,
        userId,
        bookId,
        Number(weekNum) || 1,
        Number(repeatNum) || 1,
        String(transcript || "").slice(0, 1000),
        String(audioDataUrl || ""),
        JSON.stringify(aiFeedback)
      ]
    );
    return {
      id,
      user_id: userId,
      book_id: bookId,
      week_num: Number(weekNum) || 1,
      repeat_num: Number(repeatNum) || 1,
      transcript: String(transcript || ""),
      audio_data_url: String(audioDataUrl || ""),
      ai_feedback: aiFeedback,
      created_at: now
    };
  }

  getSqliteDb()
    .prepare(
      `INSERT INTO student_recordings (id, user_id, book_id, week_num, repeat_num, transcript, audio_data_url, ai_feedback_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      userId,
      bookId,
      Number(weekNum) || 1,
      Number(repeatNum) || 1,
      String(transcript || "").slice(0, 1000),
      String(audioDataUrl || ""),
      JSON.stringify(aiFeedback),
      now
    );

  return {
    id,
    user_id: userId,
    book_id: bookId,
    week_num: Number(weekNum) || 1,
    repeat_num: Number(repeatNum) || 1,
    transcript: String(transcript || ""),
    audio_data_url: String(audioDataUrl || ""),
    ai_feedback: aiFeedback,
    created_at: now
  };
}

async function listStudentRecordings(userId, options = {}) {
  const cleanUid = String(userId || "").trim();
  const academyId = options.academyId ? String(options.academyId).trim() : null;
  const pgPool = getPgPool();
  if (pgPool) {
    let rows;
    if (cleanUid) {
      ({ rows } = await pgPool.query(
        "SELECT * FROM student_recordings WHERE user_id = $1 ORDER BY created_at DESC LIMIT 40",
        [cleanUid]
      ));
    } else if (academyId) {
      ({ rows } = await pgPool.query(
        `SELECT r.*
         FROM student_recordings r
         JOIN users u ON u.id = r.user_id
         WHERE u.academy_id = $1 AND u.deleted_at IS NULL
         ORDER BY r.created_at DESC LIMIT 60`,
        [academyId]
      ));
    } else {
      ({ rows } = await pgPool.query("SELECT * FROM student_recordings ORDER BY created_at DESC LIMIT 60"));
    }
    return rows.map((r) => ({
      ...r,
      reviewed_at: r.reviewed_at instanceof Date ? r.reviewed_at.toISOString() : r.reviewed_at || null,
      ai_feedback: parseJsonField(r.ai_feedback_json, {})
    }));
  }

  const sqliteDb = getSqliteDb();
  let rows;
  if (cleanUid) {
    rows = sqliteDb
      .prepare("SELECT * FROM student_recordings WHERE user_id = ? ORDER BY created_at DESC LIMIT 40")
      .all(cleanUid);
  } else if (academyId) {
    rows = sqliteDb
      .prepare(
        `SELECT r.*
         FROM student_recordings r
         JOIN users u ON u.id = r.user_id
         WHERE u.academy_id = ? AND u.deleted_at IS NULL
         ORDER BY r.created_at DESC LIMIT 60`
      )
      .all(academyId);
  } else {
    rows = sqliteDb.prepare("SELECT * FROM student_recordings ORDER BY created_at DESC LIMIT 60").all();
  }
  return rows.map((r) => ({
    ...r,
    reviewed_at: r.reviewed_at || null,
    ai_feedback: parseJsonField(r.ai_feedback_json, {})
  }));
}

async function getAcademyRecordingSummary(academyId) {
  const cleanAcad = String(academyId || "").trim();
  if (!cleanAcad) return { summaries: {} };

  const pgPool = getPgPool();
  let rows = [];
  if (pgPool) {
    ({ rows } = await pgPool.query(
      `SELECT r.id, r.user_id, r.book_id, r.week_num, r.repeat_num,
              r.created_at, r.reviewed_at,
              (LENGTH(COALESCE(r.audio_data_url, '')) > 0) AS has_audio,
              r.ai_feedback_json
       FROM student_recordings r
       INNER JOIN users u ON u.id = r.user_id
       WHERE u.academy_id = $1 AND u.deleted_at IS NULL
       ORDER BY r.created_at DESC`,
      [cleanAcad]
    ));
  } else {
    rows = getSqliteDb()
      .prepare(
        `SELECT r.id, r.user_id, r.book_id, r.week_num, r.repeat_num,
                r.created_at, r.reviewed_at,
                (LENGTH(COALESCE(r.audio_data_url, '')) > 0) AS has_audio,
                r.ai_feedback_json
         FROM student_recordings r
         INNER JOIN users u ON u.id = r.user_id
         WHERE u.academy_id = ? AND u.deleted_at IS NULL
         ORDER BY r.created_at DESC`
      )
      .all(cleanAcad);
  }

  const summaries = {};
  for (const r of rows) {
    const uid = String(r.user_id || "").trim();
    if (!uid) continue;
    const hasAudio = Boolean(r.has_audio);
    const reviewedAt = r.reviewed_at instanceof Date ? r.reviewed_at.toISOString() : r.reviewed_at || null;
    const createdAt = r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at || null;
    const fb = parseJsonField(r.ai_feedback_json, {});
    if (!summaries[uid]) {
      summaries[uid] = {
        totalCount: 0,
        unreviewedCount: 0,
        latestRecording: {
          id: r.id,
          book_id: r.book_id,
          week_num: Number(r.week_num) || 1,
          repeat_num: Number(r.repeat_num) || 1,
          created_at: createdAt,
          reviewed_at: reviewedAt,
          has_audio: hasAudio,
          score: typeof fb?.score === "number" ? fb.score : null
        }
      };
    }
    summaries[uid].totalCount += 1;
    if (hasAudio && !reviewedAt) {
      summaries[uid].unreviewedCount += 1;
    }
  }
  return { summaries };
}

async function markRecordingReviewed({ recordingId, academyId, isSuperAdmin = false, reviewed = true } = {}) {
  const cleanId = String(recordingId || "").trim();
  if (!cleanId) {
    const err = new Error("recordingId가 필요합니다.");
    err.statusCode = 400;
    throw err;
  }

  const pgPool = getPgPool();
  let ownerRow = null;
  if (pgPool) {
    const { rows } = await pgPool.query(
      `SELECT r.id, r.user_id, u.academy_id
       FROM student_recordings r
       INNER JOIN users u ON u.id = r.user_id
       WHERE r.id = $1 AND u.deleted_at IS NULL
       LIMIT 1`,
      [cleanId]
    );
    ownerRow = rows[0] || null;
  } else {
    ownerRow = getSqliteDb()
      .prepare(
        `SELECT r.id, r.user_id, u.academy_id
         FROM student_recordings r
         INNER JOIN users u ON u.id = r.user_id
         WHERE r.id = ? AND u.deleted_at IS NULL
         LIMIT 1`
      )
      .get(cleanId);
  }

  if (!ownerRow) {
    const err = new Error("녹음 기록을 찾을 수 없습니다.");
    err.statusCode = 404;
    throw err;
  }
  if (!isSuperAdmin && academyId && ownerRow.academy_id !== academyId) {
    const err = new Error("소속 학원 학생의 녹음만 확인할 수 있습니다.");
    err.statusCode = 403;
    throw err;
  }

  const nextVal = reviewed ? new Date().toISOString() : null;
  if (pgPool) {
    await pgPool.query(
      "UPDATE student_recordings SET reviewed_at = $1::timestamptz WHERE id = $2",
      [nextVal, cleanId]
    );
  } else {
    getSqliteDb()
      .prepare("UPDATE student_recordings SET reviewed_at = ? WHERE id = ?")
      .run(nextVal, cleanId);
  }

  return { id: cleanId, user_id: ownerRow.user_id, reviewed_at: nextVal };
}

async function getCachedTtsAudio(cacheKey) {
  const pgPool = getPgPool();
  if (pgPool) {
    const { rows } = await pgPool.query(
      "SELECT audio_bytes FROM tts_audio_cache WHERE cache_key = $1 LIMIT 1",
      [cacheKey]
    );
    return rows[0]?.audio_bytes || null;
  }
  const row = getSqliteDb()
    .prepare("SELECT audio_bytes FROM tts_audio_cache WHERE cache_key = ? LIMIT 1")
    .get(cacheKey);
  return row?.audio_bytes ? Buffer.from(row.audio_bytes) : null;
}

async function saveCachedTtsAudio(cacheKey, audioBuf) {
  if (!audioBuf || !audioBuf.length) return;
  const pgPool = getPgPool();
  if (pgPool) {
    await pgPool.query(
      `INSERT INTO tts_audio_cache (cache_key, content_type, audio_bytes)
       VALUES ($1, 'audio/mpeg', $2)
       ON CONFLICT (cache_key) DO UPDATE SET
         content_type = EXCLUDED.content_type,
         audio_bytes = EXCLUDED.audio_bytes`,
      [cacheKey, audioBuf]
    );
    return;
  }
  getSqliteDb()
    .prepare(
      `INSERT OR REPLACE INTO tts_audio_cache (cache_key, content_type, audio_bytes, created_at)
       VALUES (?, 'audio/mpeg', ?, ?)`
    )
    .run(cacheKey, audioBuf, new Date().toISOString());
}

module.exports = {
  saveStudentRecording,
  listStudentRecordings,
  getAcademyRecordingSummary,
  markRecordingReviewed,
  getCachedTtsAudio,
  saveCachedTtsAudio
};
