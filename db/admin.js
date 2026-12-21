/**
 * Platform Super-Admin console queries, platform settings, usage monitoring,
 * personal user moderation, student transfers, and audit logging
 * (PostgreSQL Primary + SQLite Auto-Fallback).
 */

const crypto = require("node:crypto");
const {
  DEFAULT_ACADEMY_ID,
  getPgPool,
  getSqliteDb,
  getKstTodayDateString
} = require("./connection");
const {
  listContentVisibility,
  updateAcademyStatus,
  updateAcademyAiEnabled
} = require("./academies");
const { allocateLoginIdIfNeeded } = require("./users");
const { applyAcademy } = require("./auth");

const VALID_PERSONAL_STATUSES = new Set(["active", "suspended", "rejected"]);

function getKstMonthStartIso() {
  const today = getKstTodayDateString();
  const ym = today.slice(0, 7);
  return new Date(`${ym}-01T00:00:00+09:00`).toISOString();
}

function toIsoOrNull(val) {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? String(val) : d.toISOString();
}

function maxIsoDate(a, b) {
  const ia = toIsoOrNull(a);
  const ib = toIsoOrNull(b);
  if (!ia) return ib;
  if (!ib) return ia;
  return new Date(ia).getTime() >= new Date(ib).getTime() ? ia : ib;
}

async function getPlatformSettings() {
  const pgPool = getPgPool();
  let autoRaw = "false";
  if (pgPool) {
    const { rows } = await pgPool.query(
      "SELECT setting_value FROM platform_settings WHERE setting_key = 'auto_approve_personal' LIMIT 1"
    );
    if (rows[0]) autoRaw = String(rows[0].setting_value || "false");
  } else {
    const row = getSqliteDb()
      .prepare("SELECT setting_value FROM platform_settings WHERE setting_key = 'auto_approve_personal' LIMIT 1")
      .get();
    if (row) autoRaw = String(row.setting_value || "false");
  }
  return {
    auto_approve_personal: autoRaw === "true" || autoRaw === "1"
  };
}

async function setPlatformSetting(key, value) {
  const cleanKey = String(key || "").trim();
  if (cleanKey !== "auto_approve_personal") {
    throw new Error("지원하지 않는 설정 키입니다.");
  }
  const strVal = value === true || value === "true" || value === 1 || value === "1" ? "true" : "false";
  const nowIso = new Date().toISOString();

  const pgPool = getPgPool();
  if (pgPool) {
    await pgPool.query(
      `INSERT INTO platform_settings (setting_key, setting_value, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_at = NOW()`,
      [cleanKey, strVal]
    );
    return getPlatformSettings();
  }

  getSqliteDb()
    .prepare(
      `INSERT INTO platform_settings (setting_key, setting_value, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_at = excluded.updated_at`
    )
    .run(cleanKey, strVal, nowIso);
  return getPlatformSettings();
}

async function recordAuditLog({
  actorId = null,
  actorEmail = null,
  actorName = null,
  action,
  targetType = null,
  targetId = null,
  detail = ""
}) {
  const cleanAction = String(action || "").trim().slice(0, 60);
  if (!cleanAction) return;
  const cleanDetail = String(detail || "").trim().slice(0, 400);
  const nowIso = new Date().toISOString();

  try {
    const pgPool = getPgPool();
    if (pgPool) {
      await pgPool.query(
        `INSERT INTO audit_logs (actor_id, actor_email, actor_name, action, target_type, target_id, detail, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())`,
        [actorId, actorEmail, actorName, cleanAction, targetType, targetId, cleanDetail]
      );
      return;
    }
    getSqliteDb()
      .prepare(
        `INSERT INTO audit_logs (actor_id, actor_email, actor_name, action, target_type, target_id, detail, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(actorId, actorEmail, actorName, cleanAction, targetType, targetId, cleanDetail, nowIso);
  } catch (err) {
    console.warn("⚠️ [AuditLog] 기록 실패:", err.message);
  }
}

async function listAuditLogs(limit = 100) {
  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 100));
  const pgPool = getPgPool();
  if (pgPool) {
    const { rows } = await pgPool.query(
      `SELECT id, actor_id, actor_email, actor_name, action, target_type, target_id, detail, created_at
       FROM audit_logs
       ORDER BY id DESC
       LIMIT $1`,
      [safeLimit]
    );
    return rows.map((r) => ({
      ...r,
      id: Number(r.id),
      created_at: toIsoOrNull(r.created_at)
    }));
  }

  const rows = getSqliteDb()
    .prepare(
      `SELECT id, actor_id, actor_email, actor_name, action, target_type, target_id, detail, created_at
       FROM audit_logs
       ORDER BY id DESC
       LIMIT ?`
    )
    .all(safeLimit);
  return rows.map((r) => ({
    ...r,
    id: Number(r.id),
    created_at: toIsoOrNull(r.created_at)
  }));
}

async function recordAiUsage({ academyId = null, actorId = null, action }) {
  const cleanAction = String(action || "").trim().slice(0, 60);
  if (!cleanAction) return;
  const nowIso = new Date().toISOString();
  try {
    const pgPool = getPgPool();
    if (pgPool) {
      await pgPool.query(
        `INSERT INTO ai_usage_logs (academy_id, actor_id, action, created_at)
         VALUES ($1, $2, $3, NOW())`,
        [academyId || null, actorId || null, cleanAction]
      );
      return;
    }
    getSqliteDb()
      .prepare(
        `INSERT INTO ai_usage_logs (academy_id, actor_id, action, created_at)
         VALUES (?, ?, ?, ?)`
      )
      .run(academyId || null, actorId || null, cleanAction, nowIso);
  } catch (err) {
    console.warn("⚠️ [AiUsageLog] 기록 실패:", err.message);
  }
}

async function getAdminOverview() {
  const sevenDaysAgoIso = new Date(Date.now() - 7 * 86400000).toISOString();
  const monthStartIso = getKstMonthStartIso();

  const pgPool = getPgPool();
  let academies = [];
  let summary = null;

  if (pgPool) {
    const { rows } = await pgPool.query(
      `SELECT a.id, a.name, a.join_code, a.status, a.ai_generation_enabled, a.created_at, a.approved_at,
              (SELECT COUNT(*)::int FROM users u WHERE u.academy_id = a.id AND u.deleted_at IS NULL) AS student_count,
              (SELECT COUNT(*)::int FROM users u WHERE u.academy_id = a.id AND u.deleted_at IS NULL AND u.last_login_at >= $1::timestamptz) AS active_7d_students,
              (SELECT COUNT(*)::int FROM teachers t WHERE t.academy_id = a.id) AS teacher_count,
              (SELECT COUNT(*)::int FROM books b WHERE b.academy_id = a.id) AS book_count,
              (SELECT COUNT(*)::int FROM ai_usage_logs l WHERE l.academy_id = a.id AND l.created_at >= $2::timestamptz) AS ai_calls_this_month,
              (SELECT MAX(u.last_login_at) FROM users u WHERE u.academy_id = a.id AND u.deleted_at IS NULL) AS max_stu_login,
              (SELECT MAX(t.last_login_at) FROM teachers t WHERE t.academy_id = a.id) AS max_tch_login,
              (SELECT t.name FROM teachers t WHERE t.academy_id = a.id AND t.role = 'director' ORDER BY t.created_at ASC LIMIT 1) AS director_name,
              (SELECT t.email FROM teachers t WHERE t.academy_id = a.id AND t.role = 'director' ORDER BY t.created_at ASC LIMIT 1) AS director_email
       FROM academies a
       WHERE a.id <> 'acad_qa_sandbox'
       ORDER BY CASE WHEN a.status = 'pending' THEN 0 WHEN a.id = $3 THEN 1 WHEN a.status = 'active' THEN 2 ELSE 3 END, a.created_at DESC`,
      [sevenDaysAgoIso, monthStartIso, DEFAULT_ACADEMY_ID]
    );
    academies = rows.map((r) => ({
      id: r.id,
      name: r.name || "",
      join_code: r.join_code || null,
      status: r.status || "pending",
      ai_generation_enabled: Boolean(r.ai_generation_enabled),
      created_at: toIsoOrNull(r.created_at),
      approved_at: toIsoOrNull(r.approved_at),
      student_count: Number(r.student_count) || 0,
      teacher_count: Number(r.teacher_count) || 0,
      active_7d_students: Number(r.active_7d_students) || 0,
      last_active_at: maxIsoDate(r.max_stu_login, r.max_tch_login),
      book_count: Number(r.book_count) || 0,
      ai_calls_this_month: Number(r.ai_calls_this_month) || 0,
      is_master: r.id === DEFAULT_ACADEMY_ID,
      director_name: r.director_name || "",
      director_email: r.director_email || ""
    }));

    const sRes = await pgPool.query(
      `SELECT
         (SELECT COUNT(*)::int FROM academies WHERE status = 'active' AND id <> 'acad_qa_sandbox') AS active_academies,
         (SELECT COUNT(*)::int FROM academies WHERE status = 'pending' AND id <> 'acad_qa_sandbox') AS pending_academies,
         (SELECT COUNT(*)::int FROM users WHERE deleted_at IS NULL AND account_type = 'academy' AND id NOT LIKE 'stu_qa_%') AS total_academy_students,
         (SELECT COUNT(*)::int FROM users WHERE deleted_at IS NULL AND account_type = 'personal' AND id NOT LIKE 'stu_qa_%') AS total_personal_users,
         (SELECT COUNT(*)::int FROM users WHERE deleted_at IS NULL AND account_type = 'personal' AND status = 'pending' AND id NOT LIKE 'stu_qa_%') AS pending_personal_users,
         (SELECT COUNT(*)::int FROM users WHERE deleted_at IS NULL AND status = 'active' AND id NOT LIKE 'stu_qa_%' AND last_login_at >= $1::timestamptz) AS active_7d_learners,
         (SELECT COUNT(*)::int FROM ai_usage_logs WHERE created_at >= $2::timestamptz) AS ai_calls_this_month`,
      [sevenDaysAgoIso, monthStartIso]
    );
    const s = sRes.rows[0];
    summary = {
      active_academies: Number(s.active_academies) || 0,
      pending_academies: Number(s.pending_academies) || 0,
      total_academy_students: Number(s.total_academy_students) || 0,
      total_personal_users: Number(s.total_personal_users) || 0,
      pending_personal_users: Number(s.pending_personal_users) || 0,
      active_7d_learners: Number(s.active_7d_learners) || 0,
      ai_calls_this_month: Number(s.ai_calls_this_month) || 0
    };
  } else {
    const sqliteDb = getSqliteDb();
    const rows = sqliteDb
      .prepare(
        `SELECT a.id, a.name, a.join_code, a.status, a.ai_generation_enabled, a.created_at, a.approved_at,
                (SELECT COUNT(*) FROM users u WHERE u.academy_id = a.id AND u.deleted_at IS NULL) AS student_count,
                (SELECT COUNT(*) FROM users u WHERE u.academy_id = a.id AND u.deleted_at IS NULL AND u.last_login_at >= ?) AS active_7d_students,
                (SELECT COUNT(*) FROM teachers t WHERE t.academy_id = a.id) AS teacher_count,
                (SELECT COUNT(*) FROM books b WHERE b.academy_id = a.id) AS book_count,
                (SELECT COUNT(*) FROM ai_usage_logs l WHERE l.academy_id = a.id AND l.created_at >= ?) AS ai_calls_this_month,
                (SELECT MAX(u.last_login_at) FROM users u WHERE u.academy_id = a.id AND u.deleted_at IS NULL) AS max_stu_login,
                (SELECT MAX(t.last_login_at) FROM teachers t WHERE t.academy_id = a.id) AS max_tch_login,
                (SELECT t.name FROM teachers t WHERE t.academy_id = a.id AND t.role = 'director' ORDER BY t.created_at ASC LIMIT 1) AS director_name,
                (SELECT t.email FROM teachers t WHERE t.academy_id = a.id AND t.role = 'director' ORDER BY t.created_at ASC LIMIT 1) AS director_email
         FROM academies a
         WHERE a.id <> 'acad_qa_sandbox'
         ORDER BY CASE WHEN a.status = 'pending' THEN 0 WHEN a.id = ? THEN 1 WHEN a.status = 'active' THEN 2 ELSE 3 END, a.created_at DESC`
      )
      .all(sevenDaysAgoIso, monthStartIso, DEFAULT_ACADEMY_ID);

    academies = rows.map((r) => ({
      id: r.id,
      name: r.name || "",
      join_code: r.join_code || null,
      status: r.status || "pending",
      ai_generation_enabled: Boolean(r.ai_generation_enabled),
      created_at: toIsoOrNull(r.created_at),
      approved_at: toIsoOrNull(r.approved_at),
      student_count: Number(r.student_count) || 0,
      teacher_count: Number(r.teacher_count) || 0,
      active_7d_students: Number(r.active_7d_students) || 0,
      last_active_at: maxIsoDate(r.max_stu_login, r.max_tch_login),
      book_count: Number(r.book_count) || 0,
      ai_calls_this_month: Number(r.ai_calls_this_month) || 0,
      is_master: r.id === DEFAULT_ACADEMY_ID,
      director_name: r.director_name || "",
      director_email: r.director_email || ""
    }));

    const s = sqliteDb
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM academies WHERE status = 'active' AND id <> 'acad_qa_sandbox') AS active_academies,
           (SELECT COUNT(*) FROM academies WHERE status = 'pending' AND id <> 'acad_qa_sandbox') AS pending_academies,
           (SELECT COUNT(*) FROM users WHERE deleted_at IS NULL AND account_type = 'academy' AND id NOT LIKE 'stu_qa_%') AS total_academy_students,
           (SELECT COUNT(*) FROM users WHERE deleted_at IS NULL AND account_type = 'personal' AND id NOT LIKE 'stu_qa_%') AS total_personal_users,
           (SELECT COUNT(*) FROM users WHERE deleted_at IS NULL AND account_type = 'personal' AND status = 'pending' AND id NOT LIKE 'stu_qa_%') AS pending_personal_users,
           (SELECT COUNT(*) FROM users WHERE deleted_at IS NULL AND status = 'active' AND id NOT LIKE 'stu_qa_%' AND last_login_at >= ?) AS active_7d_learners,
           (SELECT COUNT(*) FROM ai_usage_logs WHERE created_at >= ?) AS ai_calls_this_month`
      )
      .get(sevenDaysAgoIso, monthStartIso);

    summary = {
      active_academies: Number(s.active_academies) || 0,
      pending_academies: Number(s.pending_academies) || 0,
      total_academy_students: Number(s.total_academy_students) || 0,
      total_personal_users: Number(s.total_personal_users) || 0,
      pending_personal_users: Number(s.pending_personal_users) || 0,
      active_7d_learners: Number(s.active_7d_learners) || 0,
      ai_calls_this_month: Number(s.ai_calls_this_month) || 0
    };
  }

  const [vocabVisibility, platformSettings] = await Promise.all([
    listContentVisibility(),
    getPlatformSettings()
  ]);

  return { summary, academies, vocabVisibility, platformSettings };
}

async function listPersonalUsersForAdmin() {
  const pgPool = getPgPool();
  if (pgPool) {
    const { rows } = await pgPool.query(
      `SELECT u.id, u.name, u.email, u.grade_label, u.level, u.status, u.last_login_at, u.created_at,
              (f.id IS NOT NULL) AS is_family_owner,
              COALESCE((SELECT COUNT(*) FROM users ch WHERE ch.family_id = f.id AND ch.id != u.id AND ch.deleted_at IS NULL), 0) AS child_count
       FROM users u
       LEFT JOIN families f ON f.owner_user_id = u.id
       WHERE u.account_type = 'personal' AND u.deleted_at IS NULL AND u.id NOT LIKE 'stu_qa_%' AND (u.family_id IS NULL OR f.id IS NOT NULL)
       ORDER BY CASE WHEN u.status = 'pending' THEN 0 WHEN u.status = 'active' THEN 1 ELSE 2 END,
                u.created_at DESC NULLS LAST, u.id DESC`
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      email: r.email || null,
      grade_label: r.grade_label || "",
      level: r.level || "Level 1",
      status: r.status || "active",
      is_family_owner: Boolean(r.is_family_owner),
      child_count: Number(r.child_count) || 0,
      last_login_at: toIsoOrNull(r.last_login_at),
      created_at: toIsoOrNull(r.created_at)
    }));
  }

  const rows = getSqliteDb()
    .prepare(
      `SELECT u.id, u.name, u.email, u.grade_label, u.level, u.status, u.last_login_at, u.created_at,
              (f.id IS NOT NULL) AS is_family_owner,
              COALESCE((SELECT COUNT(*) FROM users ch WHERE ch.family_id = f.id AND ch.id != u.id AND ch.deleted_at IS NULL), 0) AS child_count
       FROM users u
       LEFT JOIN families f ON f.owner_user_id = u.id
       WHERE u.account_type = 'personal' AND u.deleted_at IS NULL AND u.id NOT LIKE 'stu_qa_%' AND (u.family_id IS NULL OR f.id IS NOT NULL)
       ORDER BY CASE WHEN u.status = 'pending' THEN 0 WHEN u.status = 'active' THEN 1 ELSE 2 END,
                u.created_at DESC, u.id DESC`
    )
    .all();
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    email: r.email || null,
    grade_label: r.grade_label || "",
    level: r.level || "Level 1",
    status: r.status || "active",
    is_family_owner: Boolean(r.is_family_owner),
    child_count: Number(r.child_count) || 0,
    last_login_at: toIsoOrNull(r.last_login_at),
    created_at: toIsoOrNull(r.created_at)
  }));
}

async function updatePersonalUserStatus(userId, rawStatus) {
  const cleanUid = String(userId || "").trim();
  const nextStatus = String(rawStatus || "").trim();
  if (!cleanUid) throw new Error("사용자 ID가 필요합니다.");
  if (!VALID_PERSONAL_STATUSES.has(nextStatus)) {
    throw new Error("유효하지 않은 회원 상태입니다.");
  }

  const pgPool = getPgPool();
  if (pgPool) {
    const r = await pgPool.query(
      `UPDATE users SET status = $1
       WHERE id = $2 AND account_type = 'personal' AND deleted_at IS NULL
       RETURNING id, name, email, grade_label, level, status, last_login_at, created_at`,
      [nextStatus, cleanUid]
    );
    if (r.rows.length === 0) throw new Error("개인 회원을 찾을 수 없습니다.");
    if (nextStatus !== "active") {
      await pgPool.query("DELETE FROM auth_sessions WHERE actor_type = 'student' AND actor_id = $1", [cleanUid]);
    }
    const row = r.rows[0];
    return {
      id: row.id,
      name: row.name,
      email: row.email || null,
      grade_label: row.grade_label || "",
      level: row.level || "Level 1",
      status: row.status || "active",
      last_login_at: toIsoOrNull(row.last_login_at),
      created_at: toIsoOrNull(row.created_at)
    };
  }

  const sqliteDb = getSqliteDb();
  const existing = sqliteDb
    .prepare("SELECT id FROM users WHERE id = ? AND account_type = 'personal' AND deleted_at IS NULL LIMIT 1")
    .get(cleanUid);
  if (!existing) throw new Error("개인 회원을 찾을 수 없습니다.");
  sqliteDb.prepare("UPDATE users SET status = ? WHERE id = ?").run(nextStatus, cleanUid);
  if (nextStatus !== "active") {
    sqliteDb.prepare("DELETE FROM auth_sessions WHERE actor_type = 'student' AND actor_id = ?").run(cleanUid);
  }
  const row = sqliteDb
    .prepare("SELECT id, name, email, grade_label, level, status, last_login_at, created_at FROM users WHERE id = ?")
    .get(cleanUid);
  return {
    id: row.id,
    name: row.name,
    email: row.email || null,
    grade_label: row.grade_label || "",
    level: row.level || "Level 1",
    status: row.status || "active",
    last_login_at: toIsoOrNull(row.last_login_at),
    created_at: toIsoOrNull(row.created_at)
  };
}

async function deletePersonalUserByAdmin(userId) {
  const cleanUid = String(userId || "").trim();
  if (!cleanUid) throw new Error("삭제할 사용자 ID가 필요합니다.");

  const pgPool = getPgPool();
  if (pgPool) {
    const r = await pgPool.query(
      "SELECT id, name, email FROM users WHERE id = $1 AND account_type = 'personal' AND deleted_at IS NULL LIMIT 1",
      [cleanUid]
    );
    if (r.rows.length === 0) throw new Error("개인 회원을 찾을 수 없습니다.");
    const target = r.rows[0];
    const fam = (await pgPool.query("SELECT id FROM families WHERE owner_user_id = $1 LIMIT 1", [cleanUid])).rows[0];
    if (fam) {
      const pChildren = (
        await pgPool.query(
          "SELECT id FROM users WHERE family_id = $1 AND id != $2 AND account_type = 'personal'",
          [fam.id, cleanUid]
        )
      ).rows;
      for (const ch of pChildren) {
        await pgPool.query("DELETE FROM academy_join_requests WHERE user_id = $1", [ch.id]);
        await pgPool.query("DELETE FROM auth_sessions WHERE actor_type = 'student' AND actor_id = $1", [ch.id]);
        await pgPool.query("UPDATE auth_sessions SET active_profile_user_id = NULL WHERE active_profile_user_id = $1", [ch.id]);
        await pgPool.query("DELETE FROM users WHERE id = $1", [ch.id]);
      }
      await pgPool.query(
        "UPDATE users SET family_id = NULL WHERE family_id = $1 AND account_type = 'academy'",
        [fam.id]
      );
      await pgPool.query("DELETE FROM families WHERE id = $1", [fam.id]);
    }
    await pgPool.query("DELETE FROM academy_join_requests WHERE user_id = $1", [cleanUid]);
    await pgPool.query("DELETE FROM auth_sessions WHERE actor_type = 'student' AND actor_id = $1", [cleanUid]);
    await pgPool.query("UPDATE auth_sessions SET active_profile_user_id = NULL WHERE active_profile_user_id = $1", [cleanUid]);
    await pgPool.query("DELETE FROM users WHERE id = $1", [cleanUid]);
    return { deletedId: cleanUid, name: target.name, email: target.email || "" };
  }

  const sqliteDb = getSqliteDb();
  const target = sqliteDb
    .prepare("SELECT id, name, email FROM users WHERE id = ? AND account_type = 'personal' AND deleted_at IS NULL LIMIT 1")
    .get(cleanUid);
  if (!target) throw new Error("개인 회원을 찾을 수 없습니다.");
  const fam = sqliteDb.prepare("SELECT id FROM families WHERE owner_user_id = ? LIMIT 1").get(cleanUid);
  if (fam) {
    const pChildren = sqliteDb
      .prepare("SELECT id FROM users WHERE family_id = ? AND id != ? AND account_type = 'personal'")
      .all(fam.id, cleanUid);
    for (const ch of pChildren) {
      sqliteDb.prepare("DELETE FROM academy_join_requests WHERE user_id = ?").run(ch.id);
      sqliteDb.prepare("DELETE FROM auth_sessions WHERE actor_type = 'student' AND actor_id = ?").run(ch.id);
      sqliteDb.prepare("UPDATE auth_sessions SET active_profile_user_id = NULL WHERE active_profile_user_id = ?").run(ch.id);
      sqliteDb.prepare("DELETE FROM users WHERE id = ?").run(ch.id);
    }
    sqliteDb
      .prepare("UPDATE users SET family_id = NULL WHERE family_id = ? AND account_type = 'academy'")
      .run(fam.id);
    sqliteDb.prepare("DELETE FROM families WHERE id = ?").run(fam.id);
  }
  sqliteDb.prepare("DELETE FROM academy_join_requests WHERE user_id = ?").run(cleanUid);
  sqliteDb.prepare("DELETE FROM auth_sessions WHERE actor_type = 'student' AND actor_id = ?").run(cleanUid);
  sqliteDb.prepare("UPDATE auth_sessions SET active_profile_user_id = NULL WHERE active_profile_user_id = ?").run(cleanUid);
  sqliteDb.prepare("DELETE FROM users WHERE id = ?").run(cleanUid);
  return { deletedId: cleanUid, name: target.name, email: target.email || "" };
}

async function listStudentsDirectoryForAdmin({ academyId = "ALL" } = {}) {
  const filter = String(academyId || "ALL").trim() || "ALL";
  const pgPool = getPgPool();
  if (pgPool) {
    let where = "u.deleted_at IS NULL AND u.id NOT LIKE 'stu_qa_%'";
    const params = [];
    if (filter === "personal") {
      where += " AND u.account_type = 'personal'";
    } else if (filter !== "ALL") {
      params.push(filter);
      where += ` AND u.account_type = 'academy' AND u.academy_id = $${params.length}`;
    }
    const { rows } = await pgPool.query(
      `SELECT u.id, u.name, u.grade_label, u.level, u.account_type, u.academy_id,
              a.name AS academy_name, u.email, u.login_id, u.family_id, u.status, u.last_login_at
       FROM users u
       LEFT JOIN academies a ON a.id = u.academy_id
       WHERE ${where}
       ORDER BY COALESCE(a.name, ''), u.name ASC`,
      params
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      grade_label: r.grade_label || "",
      level: r.level || "Level 1",
      account_type: r.account_type || "academy",
      academy_id: r.account_type === "personal" ? null : (r.academy_id || DEFAULT_ACADEMY_ID),
      academy_name: r.account_type === "personal" ? null : (r.academy_name || "소속 학원"),
      email: r.email || null,
      login_id: r.login_id || null,
      family_id: r.family_id || null,
      is_child_profile: Boolean(r.family_id && !r.email),
      status: r.status || "active",
      last_login_at: toIsoOrNull(r.last_login_at)
    }));
  }

  const sqliteDb = getSqliteDb();
  let where = "u.deleted_at IS NULL AND u.id NOT LIKE 'stu_qa_%'";
  const params = [];
  if (filter === "personal") {
    where += " AND u.account_type = 'personal'";
  } else if (filter !== "ALL") {
    where += " AND u.account_type = 'academy' AND u.academy_id = ?";
    params.push(filter);
  }
  const rows = sqliteDb
    .prepare(
      `SELECT u.id, u.name, u.grade_label, u.level, u.account_type, u.academy_id,
              a.name AS academy_name, u.email, u.login_id, u.family_id, u.status, u.last_login_at
       FROM users u
       LEFT JOIN academies a ON a.id = u.academy_id
       WHERE ${where}
       ORDER BY COALESCE(a.name, ''), u.name ASC`
    )
    .all(...params);
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    grade_label: r.grade_label || "",
    level: r.level || "Level 1",
    account_type: r.account_type || "academy",
    academy_id: r.account_type === "personal" ? null : (r.academy_id || DEFAULT_ACADEMY_ID),
    academy_name: r.account_type === "personal" ? null : (r.academy_name || "소속 학원"),
    email: r.email || null,
    login_id: r.login_id || null,
    family_id: r.family_id || null,
    is_child_profile: Boolean(r.family_id && !r.email),
    status: r.status || "active",
    last_login_at: toIsoOrNull(r.last_login_at)
  }));
}

async function resolveTransferLoginId(targetAcademyId, u) {
  const existing = String(u.login_id || "").trim();
  if (existing) {
    try {
      return await allocateLoginIdIfNeeded(targetAcademyId, u.name, existing, u.id);
    } catch (_) {
      // login_id collision in target academy
    }
  }
  const auto = await allocateLoginIdIfNeeded(targetAcademyId, u.name, undefined, u.id);
  if (auto) return auto;
  if (existing) {
    for (let i = 0; i < 20; i += 1) {
      const cand = `s${1000 + (crypto.randomBytes(2).readUInt16BE(0) % 9000)}`;
      try {
        return await allocateLoginIdIfNeeded(targetAcademyId, u.name, cand, u.id);
      } catch (_) {
        // retry another suffix
      }
    }
  }
  return null;
}

async function transferStudentsByAdmin({ userIds, targetAcademyId, reason }) {
  if (!Array.isArray(userIds) || userIds.length === 0) {
    throw new Error("이동할 학생을 선택해 주세요.");
  }
  const uniqueIds = Array.from(
    new Set(userIds.map((id) => String(id || "").trim()).filter(Boolean))
  ).slice(0, 200);
  if (uniqueIds.length === 0) {
    throw new Error("이동할 학생을 선택해 주세요.");
  }
  const cleanReason = String(reason || "").trim().slice(0, 300);
  if (cleanReason.length < 2) {
    throw new Error("이동 사유를 2자 이상 입력해 주세요.");
  }

  const rawTarget = String(targetAcademyId || "").trim();
  const toPersonal = !rawTarget || rawTarget === "personal";
  const pgPool = getPgPool();
  const sqliteDb = getSqliteDb();

  let targetTeacherId = null;
  let targetLabel = "개인 회원";

  if (!toPersonal) {
    if (pgPool) {
      const aRes = await pgPool.query("SELECT id, name, status FROM academies WHERE id = $1 LIMIT 1", [rawTarget]);
      const acad = aRes.rows[0];
      if (!acad || acad.status !== "active") {
        throw new Error("활성 상태의 이동 대상 학원을 찾을 수 없습니다.");
      }
      targetLabel = acad.name;
      const tRes = await pgPool.query(
        "SELECT id FROM teachers WHERE academy_id = $1 ORDER BY CASE WHEN role = 'director' THEN 0 ELSE 1 END, created_at ASC LIMIT 1",
        [rawTarget]
      );
      targetTeacherId = tRes.rows[0]?.id || null;
    } else {
      const acad = sqliteDb
        .prepare("SELECT id, name, status FROM academies WHERE id = ? LIMIT 1")
        .get(rawTarget);
      if (!acad || acad.status !== "active") {
        throw new Error("활성 상태의 이동 대상 학원을 찾을 수 없습니다.");
      }
      targetLabel = acad.name;
      const tRow = sqliteDb
        .prepare(
          "SELECT id FROM teachers WHERE academy_id = ? ORDER BY CASE WHEN role = 'director' THEN 0 ELSE 1 END, created_at ASC LIMIT 1"
        )
        .get(rawTarget);
      targetTeacherId = tRow?.id || null;
    }
  }

  const moved = [];
  let missingEmailCount = 0;

  for (const uid of uniqueIds) {
    const u = pgPool
      ? (await pgPool.query("SELECT * FROM users WHERE id = $1 AND deleted_at IS NULL LIMIT 1", [uid])).rows[0]
      : sqliteDb.prepare("SELECT * FROM users WHERE id = ? AND deleted_at IS NULL LIMIT 1").get(uid);
    if (!u) continue;

    const curType = u.account_type || "academy";
    if (toPersonal && curType === "personal") continue;
    if (!toPersonal && curType === "academy" && u.academy_id === rawTarget) continue;

    let nextBookId = u.current_book_id || "";
    if (nextBookId) {
      const book = pgPool
        ? (await pgPool.query("SELECT id, academy_id, visibility FROM books WHERE id = $1 LIMIT 1", [nextBookId])).rows[0]
        : sqliteDb.prepare("SELECT id, academy_id, visibility FROM books WHERE id = ? LIMIT 1").get(nextBookId);
      if (!book) {
        nextBookId = "";
      } else if (toPersonal) {
        if (book.visibility !== "public") nextBookId = "";
      } else {
        const accessible =
          book.visibility === "public" ||
          book.visibility === "all_academies" ||
          book.academy_id === rawTarget;
        if (!accessible) nextBookId = "";
      }
    }

    let nextLoginId = null;
    if (toPersonal) {
      if (!u.email) missingEmailCount += 1;
      if (pgPool) {
        await pgPool.query(
          `UPDATE users
           SET account_type = 'personal', academy_id = NULL, teacher_id = NULL, login_id = NULL,
               status = 'active', current_book_id = $1
           WHERE id = $2`,
          [nextBookId, uid]
        );
      } else {
        sqliteDb
          .prepare(
            `UPDATE users
             SET account_type = 'personal', academy_id = NULL, teacher_id = NULL, login_id = NULL,
                 status = 'active', current_book_id = ?
             WHERE id = ?`
          )
          .run(nextBookId, uid);
      }
    } else {
      nextLoginId = await resolveTransferLoginId(rawTarget, u);
      if (pgPool) {
        await pgPool.query(
          `UPDATE users
           SET account_type = 'academy', academy_id = $1, teacher_id = $2, login_id = $3,
               status = 'active', current_book_id = $4
           WHERE id = $5`,
          [rawTarget, targetTeacherId, nextLoginId, nextBookId, uid]
        );
        await pgPool.query(
          "DELETE FROM academy_join_requests WHERE user_id = $1 AND status = 'pending'",
          [uid]
        );
      } else {
        sqliteDb
          .prepare(
            `UPDATE users
             SET account_type = 'academy', academy_id = ?, teacher_id = ?, login_id = ?,
                 status = 'active', current_book_id = ?
             WHERE id = ?`
          )
          .run(rawTarget, targetTeacherId, nextLoginId, nextBookId, uid);
        sqliteDb
          .prepare("DELETE FROM academy_join_requests WHERE user_id = ? AND status = 'pending'")
          .run(uid);
      }
    }

    if (pgPool) {
      await pgPool.query("DELETE FROM auth_sessions WHERE actor_type = 'student' AND actor_id = $1", [uid]);
    } else {
      sqliteDb.prepare("DELETE FROM auth_sessions WHERE actor_type = 'student' AND actor_id = ?").run(uid);
    }

    moved.push({
      id: uid,
      name: u.name,
      from: curType === "personal" ? "personal" : (u.academy_id || DEFAULT_ACADEMY_ID),
      loginId: nextLoginId
    });
  }

  return {
    movedCount: moved.length,
    moved,
    targetLabel,
    missingEmailCount
  };
}

async function createActiveAcademyByAdmin({
  academyName,
  directorName,
  email,
  password,
  aiGenerationEnabled = false
}) {
  const { academyId } = await applyAcademy({ academyName, directorName, email, password });
  let academy = await updateAcademyStatus(academyId, "active");
  if (aiGenerationEnabled) {
    academy = await updateAcademyAiEnabled(academyId, true);
  }
  return { academy, academyId };
}

module.exports = {
  getPlatformSettings,
  setPlatformSetting,
  recordAuditLog,
  listAuditLogs,
  recordAiUsage,
  getAdminOverview,
  listPersonalUsersForAdmin,
  updatePersonalUserStatus,
  deletePersonalUserByAdmin,
  listStudentsDirectoryForAdmin,
  resolveTransferLoginId,
  transferStudentsByAdmin,
  createActiveAcademyByAdmin
};
