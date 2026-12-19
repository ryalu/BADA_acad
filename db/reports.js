/**
 * Structured Learning Reports & Parent Mobile Share Links.
 * Dual-engine: PostgreSQL primary + SQLite auto-fallback.
 */

const crypto = require("node:crypto");
const { getPgPool, getSqliteDb, parseJsonField } = require("./connection");

const VALID_PERIOD_TYPES = new Set(["weekly", "monthly"]);

function toIsoOrNull(val) {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  const s = String(val).trim();
  return s || null;
}

function generateShareToken() {
  return crypto.randomBytes(14).toString("base64url").slice(0, 18);
}

function sanitizePeriodType(val) {
  const s = String(val || "weekly").trim().toLowerCase();
  return VALID_PERIOD_TYPES.has(s) ? s : "weekly";
}

function sanitizePeriodKey(val) {
  const s = String(val || "").trim();
  if (/^\d{4}-\d{2}(-\d{2})?$/.test(s)) return s;
  return "";
}

function sanitizeDateStr(val) {
  const s = String(val || "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : "";
}

function sanitizeSnapshot(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  try {
    // Strip any accidentally passed base64 audio data from snapshot_json
    const clone = JSON.parse(JSON.stringify(raw));
    if (clone && typeof clone === "object") {
      if (clone.sharedRecordingCandidate && typeof clone.sharedRecordingCandidate === "object") {
        delete clone.sharedRecordingCandidate.audio_data_url;
      }
      if (clone.audio_data_url) delete clone.audio_data_url;
    }
    if (JSON.stringify(clone).length > 100_000) {
      return {};
    }
    return clone;
  } catch {
    return {};
  }
}

function formatReportRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    share_token: row.share_token,
    user_id: row.user_id,
    academy_id: row.academy_id || null,
    period_type: row.period_type === "monthly" ? "monthly" : "weekly",
    period_key: row.period_key,
    start_date: row.start_date,
    end_date: row.end_date,
    teacher_id: row.teacher_id || null,
    teacher_name: row.teacher_name || "",
    teacher_comment: row.teacher_comment || "",
    home_tip: row.home_tip || "",
    include_recording: Boolean(row.include_recording),
    snapshot: parseJsonField(row.snapshot_json, {}),
    shared_at: toIsoOrNull(row.shared_at),
    created_at: toIsoOrNull(row.created_at),
    updated_at: toIsoOrNull(row.updated_at)
  };
}

async function getStudentReport({ userId, periodType, periodKey } = {}) {
  const cleanUid = String(userId || "").trim();
  const cleanType = sanitizePeriodType(periodType);
  const cleanKey = sanitizePeriodKey(periodKey);
  if (!cleanUid || !cleanKey) return null;

  const pgPool = getPgPool();
  if (pgPool) {
    const { rows } = await pgPool.query(
      `SELECT * FROM student_learning_reports
       WHERE user_id = $1 AND period_type = $2 AND period_key = $3
       LIMIT 1`,
      [cleanUid, cleanType, cleanKey]
    );
    return formatReportRow(rows[0] || null);
  }

  const row = getSqliteDb()
    .prepare(
      `SELECT * FROM student_learning_reports
       WHERE user_id = ? AND period_type = ? AND period_key = ?
       LIMIT 1`
    )
    .get(cleanUid, cleanType, cleanKey);
  return formatReportRow(row || null);
}

async function listStudentReportHistory({ userId, limit = 12 } = {}) {
  const cleanUid = String(userId || "").trim();
  if (!cleanUid) return [];
  const safeLimit = Math.min(40, Math.max(1, Number(limit) || 12));

  const pgPool = getPgPool();
  if (pgPool) {
    const { rows } = await pgPool.query(
      `SELECT id, share_token, user_id, academy_id, period_type, period_key,
              start_date, end_date, teacher_id, teacher_name, teacher_comment,
              home_tip, include_recording, shared_at, created_at, updated_at
       FROM student_learning_reports
       WHERE user_id = $1
       ORDER BY end_date DESC, updated_at DESC
       LIMIT $2`,
      [cleanUid, safeLimit]
    );
    return rows.map((r) => formatReportRow({ ...r, snapshot_json: "{}" }));
  }

  const rows = getSqliteDb()
    .prepare(
      `SELECT id, share_token, user_id, academy_id, period_type, period_key,
              start_date, end_date, teacher_id, teacher_name, teacher_comment,
              home_tip, include_recording, shared_at, created_at, updated_at
       FROM student_learning_reports
       WHERE user_id = ?
       ORDER BY end_date DESC, updated_at DESC
       LIMIT ?`
    )
    .all(cleanUid, safeLimit);
  return rows.map((r) => formatReportRow({ ...r, snapshot_json: "{}" }));
}

async function upsertStudentReport({
  userId,
  academyId,
  periodType,
  periodKey,
  startDate,
  endDate,
  teacherId,
  teacherName,
  teacherComment,
  homeTip,
  includeRecording,
  snapshot,
  markShared = false
} = {}) {
  const cleanUid = String(userId || "").trim();
  const cleanType = sanitizePeriodType(periodType);
  const cleanKey = sanitizePeriodKey(periodKey);
  const cleanStart = sanitizeDateStr(startDate);
  const cleanEnd = sanitizeDateStr(endDate);
  if (!cleanUid || !cleanKey || !cleanStart || !cleanEnd) {
    throw new Error("리포트 기간 정보가 올바르지 않습니다.");
  }

  const cleanAcademy = academyId ? String(academyId).trim().slice(0, 80) : null;
  const cleanTeacherId = teacherId ? String(teacherId).trim().slice(0, 80) : null;
  const cleanTeacherName = String(teacherName || "담당 선생님").trim().slice(0, 80);
  const cleanComment = String(teacherComment || "").trim().slice(0, 4000);
  const cleanHomeTip = String(homeTip || "").trim().slice(0, 600);
  const includeRec = Boolean(includeRecording);
  const cleanSnapshot = sanitizeSnapshot(snapshot);
  const nowIso = new Date().toISOString();

  const existing = await getStudentReport({
    userId: cleanUid,
    periodType: cleanType,
    periodKey: cleanKey
  });

  const pgPool = getPgPool();
  if (existing) {
    const nextSharedAt = markShared ? existing.shared_at || nowIso : existing.shared_at;
    if (pgPool) {
      const { rows } = await pgPool.query(
        `UPDATE student_learning_reports
         SET academy_id = COALESCE($1, academy_id),
             start_date = $2,
             end_date = $3,
             teacher_id = $4,
             teacher_name = $5,
             teacher_comment = $6,
             home_tip = $7,
             include_recording = $8,
             snapshot_json = CASE
               WHEN $9::jsonb = '{}'::jsonb THEN snapshot_json
               ELSE $9::jsonb
             END,
             shared_at = COALESCE(shared_at, $10::timestamptz),
             updated_at = NOW()
         WHERE id = $11
         RETURNING *`,
        [
          cleanAcademy,
          cleanStart,
          cleanEnd,
          cleanTeacherId,
          cleanTeacherName,
          cleanComment,
          cleanHomeTip,
          includeRec,
          JSON.stringify(cleanSnapshot),
          markShared ? nextSharedAt : null,
          existing.id
        ]
      );
      return formatReportRow(rows[0]);
    }

    const nextSnapshotJson =
      Object.keys(cleanSnapshot).length > 0
        ? JSON.stringify(cleanSnapshot)
        : JSON.stringify(existing.snapshot || {});
    getSqliteDb()
      .prepare(
        `UPDATE student_learning_reports
         SET academy_id = COALESCE(?, academy_id),
             start_date = ?,
             end_date = ?,
             teacher_id = ?,
             teacher_name = ?,
             teacher_comment = ?,
             home_tip = ?,
             include_recording = ?,
             snapshot_json = ?,
             shared_at = ?,
             updated_at = ?
         WHERE id = ?`
      )
      .run(
        cleanAcademy,
        cleanStart,
        cleanEnd,
        cleanTeacherId,
        cleanTeacherName,
        cleanComment,
        cleanHomeTip,
        includeRec ? 1 : 0,
        nextSnapshotJson,
        nextSharedAt,
        nowIso,
        existing.id
      );
    return await getStudentReport({
      userId: cleanUid,
      periodType: cleanType,
      periodKey: cleanKey
    });
  }

  const newId = `rpt_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  let shareToken = generateShareToken();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const clash = pgPool
      ? (
          await pgPool.query(
            "SELECT 1 FROM student_learning_reports WHERE share_token = $1 LIMIT 1",
            [shareToken]
          )
        ).rows.length > 0
      : Boolean(
          getSqliteDb()
            .prepare("SELECT 1 FROM student_learning_reports WHERE share_token = ? LIMIT 1")
            .get(shareToken)
        );
    if (!clash) break;
    shareToken = generateShareToken();
  }

  if (pgPool) {
    const { rows } = await pgPool.query(
      `INSERT INTO student_learning_reports (
         id, share_token, user_id, academy_id, period_type, period_key,
         start_date, end_date, teacher_id, teacher_name, teacher_comment,
         home_tip, include_recording, snapshot_json, shared_at, created_at, updated_at
       ) VALUES (
         $1, $2, $3, $4, $5, $6,
         $7, $8, $9, $10, $11,
         $12, $13, $14::jsonb, $15::timestamptz, NOW(), NOW()
       )
       RETURNING *`,
      [
        newId,
        shareToken,
        cleanUid,
        cleanAcademy,
        cleanType,
        cleanKey,
        cleanStart,
        cleanEnd,
        cleanTeacherId,
        cleanTeacherName,
        cleanComment,
        cleanHomeTip,
        includeRec,
        JSON.stringify(cleanSnapshot),
        markShared ? nowIso : null
      ]
    );
    return formatReportRow(rows[0]);
  }

  getSqliteDb()
    .prepare(
      `INSERT INTO student_learning_reports (
         id, share_token, user_id, academy_id, period_type, period_key,
         start_date, end_date, teacher_id, teacher_name, teacher_comment,
         home_tip, include_recording, snapshot_json, shared_at, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      newId,
      shareToken,
      cleanUid,
      cleanAcademy,
      cleanType,
      cleanKey,
      cleanStart,
      cleanEnd,
      cleanTeacherId,
      cleanTeacherName,
      cleanComment,
      cleanHomeTip,
      includeRec ? 1 : 0,
      JSON.stringify(cleanSnapshot),
      markShared ? nowIso : null,
      nowIso,
      nowIso
    );
  return await getStudentReport({
    userId: cleanUid,
    periodType: cleanType,
    periodKey: cleanKey
  });
}

async function listAcademyReportStatuses({ academyId, periodType, periodKey } = {}) {
  const cleanAcad = String(academyId || "").trim();
  const cleanType = sanitizePeriodType(periodType);
  const cleanKey = sanitizePeriodKey(periodKey);
  if (!cleanAcad || !cleanKey) return { statuses: {} };

  const pgPool = getPgPool();
  let rows = [];
  if (pgPool) {
    ({ rows } = await pgPool.query(
      `SELECT r.user_id, r.teacher_comment, r.shared_at, r.share_token, r.updated_at
       FROM student_learning_reports r
       INNER JOIN users u ON u.id = r.user_id
       WHERE u.academy_id = $1 AND u.deleted_at IS NULL
         AND r.period_type = $2 AND r.period_key = $3`,
      [cleanAcad, cleanType, cleanKey]
    ));
  } else {
    rows = getSqliteDb()
      .prepare(
        `SELECT r.user_id, r.teacher_comment, r.shared_at, r.share_token, r.updated_at
         FROM student_learning_reports r
         INNER JOIN users u ON u.id = r.user_id
         WHERE u.academy_id = ? AND u.deleted_at IS NULL
           AND r.period_type = ? AND r.period_key = ?`
      )
      .all(cleanAcad, cleanType, cleanKey);
  }

  const statuses = {};
  for (const r of rows) {
    statuses[r.user_id] = {
      hasComment: Boolean(String(r.teacher_comment || "").trim()),
      sharedAt: toIsoOrNull(r.shared_at),
      shareToken: r.share_token || null,
      updatedAt: toIsoOrNull(r.updated_at)
    };
  }
  return { statuses };
}

async function getPublicReportByToken(shareToken) {
  const cleanToken = String(shareToken || "").trim();
  if (!/^[A-Za-z0-9_-]{8,48}$/.test(cleanToken)) return null;

  const pgPool = getPgPool();
  let row = null;
  let academyName = "BADA 영어";
  let studentName = "";
  let studentGrade = "";
  let sharedRecording = null;

  if (pgPool) {
    const { rows } = await pgPool.query(
      `SELECT r.*, u.name AS user_name, u.grade_label AS user_grade,
              a.name AS academy_name
       FROM student_learning_reports r
       LEFT JOIN users u ON u.id = r.user_id
       LEFT JOIN academies a ON a.id = r.academy_id
       WHERE r.share_token = $1
       LIMIT 1`,
      [cleanToken]
    );
    row = rows[0] || null;
    if (!row) return null;
    studentName = row.user_name || "";
    studentGrade = row.user_grade || "";
    academyName = row.academy_name || "BADA 영어";
  } else {
    row = getSqliteDb()
      .prepare(
        `SELECT r.*, u.name AS user_name, u.grade_label AS user_grade,
                a.name AS academy_name
         FROM student_learning_reports r
         LEFT JOIN users u ON u.id = r.user_id
         LEFT JOIN academies a ON a.id = r.academy_id
         WHERE r.share_token = ?
         LIMIT 1`
      )
      .get(cleanToken);
    if (!row) return null;
    studentName = row.user_name || "";
    studentGrade = row.user_grade || "";
    academyName = row.academy_name || "BADA 영어";
  }

  const report = formatReportRow(row);
  const snapshot = report.snapshot && typeof report.snapshot === "object" ? report.snapshot : {};
  const sharedRecId =
    report.include_recording && snapshot.sharedRecordingId
      ? String(snapshot.sharedRecordingId).trim()
      : "";

  if (sharedRecId) {
    if (pgPool) {
      const recRes = await pgPool.query(
        `SELECT id, book_id, week_num, repeat_num, audio_data_url, ai_feedback_json, created_at
         FROM student_recordings
         WHERE id = $1 AND user_id = $2
         LIMIT 1`,
        [sharedRecId, report.user_id]
      );
      const rec = recRes.rows[0];
      if (rec && rec.audio_data_url) {
        const fb = parseJsonField(rec.ai_feedback_json, {});
        sharedRecording = {
          id: rec.id,
          label: snapshot.sharedRecordingLabel || `${rec.week_num}주차 · ${rec.repeat_num}회차 낭독`,
          audio_data_url: rec.audio_data_url,
          score: typeof fb?.score === "number" ? fb.score : null,
          created_at: toIsoOrNull(rec.created_at)
        };
      }
    } else {
      const rec = getSqliteDb()
        .prepare(
          `SELECT id, book_id, week_num, repeat_num, audio_data_url, ai_feedback_json, created_at
           FROM student_recordings
           WHERE id = ? AND user_id = ?
           LIMIT 1`
        )
        .get(sharedRecId, report.user_id);
      if (rec && rec.audio_data_url) {
        const fb = parseJsonField(rec.ai_feedback_json, {});
        sharedRecording = {
          id: rec.id,
          label: snapshot.sharedRecordingLabel || `${rec.week_num}주차 · ${rec.repeat_num}회차 낭독`,
          audio_data_url: rec.audio_data_url,
          score: typeof fb?.score === "number" ? fb.score : null,
          created_at: toIsoOrNull(rec.created_at)
        };
      }
    }
  }

  return {
    id: report.id,
    share_token: report.share_token,
    period_type: report.period_type,
    period_key: report.period_key,
    start_date: report.start_date,
    end_date: report.end_date,
    academy_name: academyName,
    student_name: studentName || snapshot.studentName || "학생",
    student_grade: studentGrade || snapshot.studentGrade || "",
    teacher_name: report.teacher_name || "담당 선생님",
    teacher_comment: report.teacher_comment,
    home_tip: report.home_tip,
    include_recording: report.include_recording,
    snapshot,
    shared_recording: sharedRecording,
    shared_at: report.shared_at,
    updated_at: report.updated_at
  };
}

module.exports = {
  getStudentReport,
  listStudentReportHistory,
  upsertStudentReport,
  listAcademyReportStatuses,
  getPublicReportByToken
};
