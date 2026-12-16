/**
 * Academy registry, join codes, join requests, and content visibility controls
 * (PostgreSQL Primary + SQLite Auto-Fallback).
 */

const {
  DEFAULT_ACADEMY_ID,
  VOCAB_TIER_KEYS,
  generateJoinCode,
  getPgPool,
  getSqliteDb
} = require("./connection");

const VALID_ACADEMY_STATUSES = new Set(["active", "suspended", "rejected"]);
const VALID_VISIBILITIES = new Set(["academy_only", "all_academies", "public"]);

function formatAcademyRow(r) {
  if (!r) return null;
  return {
    id: r.id,
    name: r.name || "",
    join_code: r.join_code || null,
    status: r.status || "pending",
    ai_generation_enabled: Boolean(r.ai_generation_enabled),
    created_at: r.created_at || null,
    approved_at: r.approved_at || null
  };
}

async function allocateUniqueJoinCode() {
  const pgPool = getPgPool();
  if (pgPool) {
    for (let i = 0; i < 25; i += 1) {
      const candidate = generateJoinCode();
      const res = await pgPool.query("SELECT 1 FROM academies WHERE join_code = $1 LIMIT 1", [candidate]);
      if (res.rows.length === 0) return candidate;
    }
    throw new Error("학원 코드 생성에 실패했습니다. 다시 시도해 주세요.");
  }

  const sqliteDb = getSqliteDb();
  const stmt = sqliteDb.prepare("SELECT 1 FROM academies WHERE join_code = ? LIMIT 1");
  for (let i = 0; i < 25; i += 1) {
    const candidate = generateJoinCode();
    if (!stmt.get(candidate)) return candidate;
  }
  throw new Error("학원 코드 생성에 실패했습니다. 다시 시도해 주세요.");
}

async function getAcademyById(academyId) {
  const cleanId = String(academyId || "").trim();
  if (!cleanId) return null;
  const pgPool = getPgPool();
  if (pgPool) {
    const { rows } = await pgPool.query("SELECT * FROM academies WHERE id = $1 LIMIT 1", [cleanId]);
    return formatAcademyRow(rows[0]);
  }
  const row = getSqliteDb().prepare("SELECT * FROM academies WHERE id = ? LIMIT 1").get(cleanId);
  return formatAcademyRow(row);
}

async function getAcademyRowByJoinCode(rawCode) {
  const cleanCode = String(rawCode || "").trim().toUpperCase();
  if (!cleanCode) return null;
  const pgPool = getPgPool();
  if (pgPool) {
    const { rows } = await pgPool.query("SELECT * FROM academies WHERE UPPER(join_code) = $1 LIMIT 1", [cleanCode]);
    return formatAcademyRow(rows[0]);
  }
  const row = getSqliteDb()
    .prepare("SELECT * FROM academies WHERE UPPER(join_code) = ? LIMIT 1")
    .get(cleanCode);
  return formatAcademyRow(row);
}

async function getAcademyByJoinCode(rawCode) {
  const acad = await getAcademyRowByJoinCode(rawCode);
  if (!acad || acad.status !== "active") return null;
  return acad;
}

async function listAllAcademies() {
  const pgPool = getPgPool();
  if (pgPool) {
    const { rows } = await pgPool.query(`
      SELECT a.*,
             (SELECT COUNT(*)::int FROM users u WHERE u.academy_id = a.id AND u.deleted_at IS NULL) AS student_count,
             (SELECT COUNT(*)::int FROM teachers t WHERE t.academy_id = a.id) AS teacher_count,
             (SELECT t.name FROM teachers t WHERE t.academy_id = a.id AND t.role = 'director' ORDER BY t.created_at ASC LIMIT 1) AS director_name,
             (SELECT t.email FROM teachers t WHERE t.academy_id = a.id AND t.role = 'director' ORDER BY t.created_at ASC LIMIT 1) AS director_email
      FROM academies a
      ORDER BY CASE WHEN a.status = 'pending' THEN 0 WHEN a.status = 'active' THEN 1 ELSE 2 END, a.created_at DESC
    `);
    return rows.map((r) => ({
      ...formatAcademyRow(r),
      student_count: Number(r.student_count) || 0,
      teacher_count: Number(r.teacher_count) || 0,
      director_name: r.director_name || "",
      director_email: r.director_email || ""
    }));
  }

  const rows = getSqliteDb()
    .prepare(`
      SELECT a.*,
             (SELECT COUNT(*) FROM users u WHERE u.academy_id = a.id AND u.deleted_at IS NULL) AS student_count,
             (SELECT COUNT(*) FROM teachers t WHERE t.academy_id = a.id) AS teacher_count,
             (SELECT t.name FROM teachers t WHERE t.academy_id = a.id AND t.role = 'director' ORDER BY t.created_at ASC LIMIT 1) AS director_name,
             (SELECT t.email FROM teachers t WHERE t.academy_id = a.id AND t.role = 'director' ORDER BY t.created_at ASC LIMIT 1) AS director_email
      FROM academies a
      ORDER BY CASE WHEN a.status = 'pending' THEN 0 WHEN a.status = 'active' THEN 1 ELSE 2 END, a.created_at DESC
    `)
    .all();
  return rows.map((r) => ({
    ...formatAcademyRow(r),
    student_count: Number(r.student_count) || 0,
    teacher_count: Number(r.teacher_count) || 0,
    director_name: r.director_name || "",
    director_email: r.director_email || ""
  }));
}

async function updateAcademyStatus(academyId, rawStatus) {
  const cleanId = String(academyId || "").trim();
  const nextStatus = String(rawStatus || "").trim();
  if (!cleanId) throw new Error("학원 ID가 필요합니다.");
  if (cleanId === DEFAULT_ACADEMY_ID) {
    throw new Error("기본 운영 학원 상태는 변경할 수 없습니다.");
  }
  if (!VALID_ACADEMY_STATUSES.has(nextStatus)) {
    throw new Error("유효하지 않은 학원 상태입니다.");
  }

  const existing = await getAcademyById(cleanId);
  if (!existing) throw new Error("학원을 찾을 수 없습니다.");

  const nextCode =
    nextStatus === "active"
      ? existing.join_code || (await allocateUniqueJoinCode())
      : existing.join_code;
  const nowIso = new Date().toISOString();
  const nextApprovedAt = nextStatus === "active" ? existing.approved_at || nowIso : existing.approved_at;

  const pgPool = getPgPool();
  if (pgPool) {
    await pgPool.query(
      `UPDATE academies SET status = $1, join_code = $2, approved_at = $3 WHERE id = $4`,
      [nextStatus, nextCode, nextApprovedAt, cleanId]
    );
    if (nextStatus !== "active") {
      await pgPool.query("DELETE FROM auth_sessions WHERE academy_id = $1", [cleanId]);
    }
    return getAcademyById(cleanId);
  }

  const sqliteDb = getSqliteDb();
  sqliteDb
    .prepare("UPDATE academies SET status = ?, join_code = ?, approved_at = ? WHERE id = ?")
    .run(nextStatus, nextCode, nextApprovedAt, cleanId);
  if (nextStatus !== "active") {
    sqliteDb.prepare("DELETE FROM auth_sessions WHERE academy_id = ?").run(cleanId);
  }
  return getAcademyById(cleanId);
}

async function updateAcademyAiEnabled(academyId, enabled) {
  const cleanId = String(academyId || "").trim();
  if (!cleanId) throw new Error("학원 ID가 필요합니다.");
  const flag = Boolean(enabled);
  const pgPool = getPgPool();
  if (pgPool) {
    const res = await pgPool.query("UPDATE academies SET ai_generation_enabled = $1 WHERE id = $2", [
      flag,
      cleanId
    ]);
    if (res.rowCount === 0) throw new Error("학원을 찾을 수 없습니다.");
    return getAcademyById(cleanId);
  }

  const info = getSqliteDb()
    .prepare("UPDATE academies SET ai_generation_enabled = ? WHERE id = ?")
    .run(flag ? 1 : 0, cleanId);
  if (info.changes === 0) throw new Error("학원을 찾을 수 없습니다.");
  return getAcademyById(cleanId);
}

async function regenerateAcademyJoinCode(academyId) {
  const cleanId = String(academyId || "").trim();
  if (!cleanId) throw new Error("학원 ID가 필요합니다.");
  const existing = await getAcademyById(cleanId);
  if (!existing) throw new Error("학원을 찾을 수 없습니다.");
  if (existing.status !== "active") {
    throw new Error("승인된 활성 학원만 코드를 재발급할 수 있습니다.");
  }
  const nextCode = await allocateUniqueJoinCode();
  const pgPool = getPgPool();
  if (pgPool) {
    await pgPool.query("UPDATE academies SET join_code = $1 WHERE id = $2", [nextCode, cleanId]);
    return getAcademyById(cleanId);
  }
  getSqliteDb().prepare("UPDATE academies SET join_code = ? WHERE id = ?").run(nextCode, cleanId);
  return getAcademyById(cleanId);
}

async function listContentVisibility() {
  const map = {};
  for (const key of VOCAB_TIER_KEYS) {
    map[key] = "academy_only";
  }

  const pgPool = getPgPool();
  if (pgPool) {
    const { rows } = await pgPool.query(
      "SELECT content_key, visibility FROM content_visibility WHERE content_key LIKE 'vocab_tier:%'"
    );
    for (const r of rows) {
      const k = String(r.content_key || "").replace(/^vocab_tier:/, "");
      if (VOCAB_TIER_KEYS.includes(k) && VALID_VISIBILITIES.has(r.visibility)) {
        map[k] = r.visibility;
      }
    }
    return map;
  }

  const rows = getSqliteDb()
    .prepare("SELECT content_key, visibility FROM content_visibility WHERE content_key LIKE 'vocab_tier:%'")
    .all();
  for (const r of rows) {
    const k = String(r.content_key || "").replace(/^vocab_tier:/, "");
    if (VOCAB_TIER_KEYS.includes(k) && VALID_VISIBILITIES.has(r.visibility)) {
      map[k] = r.visibility;
    }
  }
  return map;
}

async function setContentVisibility(tierKey, visibility) {
  const cleanKey = String(tierKey || "").trim();
  const cleanVis = String(visibility || "").trim();
  if (!VOCAB_TIER_KEYS.includes(cleanKey)) {
    throw new Error("유효하지 않은 어휘 과정 키입니다.");
  }
  if (!VALID_VISIBILITIES.has(cleanVis)) {
    throw new Error("유효하지 않은 공개 범위입니다.");
  }

  const contentKey = `vocab_tier:${cleanKey}`;
  const nowIso = new Date().toISOString();
  const pgPool = getPgPool();
  if (pgPool) {
    await pgPool.query(
      `INSERT INTO content_visibility (content_key, academy_id, visibility, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (content_key) DO UPDATE SET visibility = EXCLUDED.visibility, updated_at = NOW()`,
      [contentKey, DEFAULT_ACADEMY_ID, cleanVis]
    );
    return listContentVisibility();
  }

  getSqliteDb()
    .prepare(
      `INSERT INTO content_visibility (content_key, academy_id, visibility, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(content_key) DO UPDATE SET visibility = excluded.visibility, updated_at = excluded.updated_at`
    )
    .run(contentKey, DEFAULT_ACADEMY_ID, cleanVis, nowIso);
  return listContentVisibility();
}

async function getAllowedVocabTiers(academyId, isSuperAdmin = false) {
  if (isSuperAdmin) return [...VOCAB_TIER_KEYS];
  const pgPool = getPgPool();
  const rows = pgPool
    ? (
        await pgPool.query(
          "SELECT content_key, academy_id, visibility FROM content_visibility WHERE content_key LIKE 'vocab_tier:%'"
        )
      ).rows
    : getSqliteDb()
        .prepare("SELECT content_key, academy_id, visibility FROM content_visibility WHERE content_key LIKE 'vocab_tier:%'")
        .all();

  const rowMap = new Map();
  for (const r of rows) {
    rowMap.set(String(r.content_key || "").replace(/^vocab_tier:/, ""), r);
  }

  const allowed = [];
  for (const key of VOCAB_TIER_KEYS) {
    const r = rowMap.get(key);
    const ownerAcademyId = r?.academy_id || DEFAULT_ACADEMY_ID;
    const vis = r?.visibility || "academy_only";
    if (
      vis === "public" ||
      (vis === "all_academies" && Boolean(academyId)) ||
      (academyId && ownerAcademyId === academyId)
    ) {
      allowed.push(key);
    }
  }
  return allowed;
}

async function setBookVisibility(bookId, visibility) {
  const cleanId = String(bookId || "").trim();
  const cleanVis = String(visibility || "").trim();
  if (!cleanId) throw new Error("교재 ID가 필요합니다.");
  if (!VALID_VISIBILITIES.has(cleanVis)) throw new Error("유효하지 않은 공개 범위입니다.");

  const pgPool = getPgPool();
  if (pgPool) {
    const res = await pgPool.query(
      "UPDATE books SET visibility = $1 WHERE id = $2 RETURNING id, visibility",
      [cleanVis, cleanId]
    );
    if (res.rows.length === 0) throw new Error("교재를 찾을 수 없습니다.");
    return res.rows[0];
  }

  const sqliteDb = getSqliteDb();
  const info = sqliteDb.prepare("UPDATE books SET visibility = ? WHERE id = ?").run(cleanVis, cleanId);
  if (info.changes === 0) throw new Error("교재를 찾을 수 없습니다.");
  return { id: cleanId, visibility: cleanVis };
}

async function setSongVisibility(songId, visibility) {
  const cleanId = String(songId || "").trim();
  const cleanVis = String(visibility || "").trim();
  if (!cleanId) throw new Error("시즌송 ID가 필요합니다.");
  if (!VALID_VISIBILITIES.has(cleanVis)) throw new Error("유효하지 않은 공개 범위입니다.");

  const pgPool = getPgPool();
  if (pgPool) {
    const res = await pgPool.query(
      "UPDATE seasonal_songs SET visibility = $1, updated_at = NOW() WHERE id = $2 RETURNING id, visibility",
      [cleanVis, cleanId]
    );
    if (res.rows.length === 0) throw new Error("시즌송을 찾을 수 없습니다.");
    return res.rows[0];
  }

  const info = getSqliteDb()
    .prepare("UPDATE seasonal_songs SET visibility = ?, updated_at = ? WHERE id = ?")
    .run(cleanVis, new Date().toISOString(), cleanId);
  if (info.changes === 0) throw new Error("시즌송을 찾을 수 없습니다.");
  return { id: cleanId, visibility: cleanVis };
}

async function getPendingJoinRequestForUser(userId) {
  const cleanUid = String(userId || "").trim();
  if (!cleanUid) return null;
  const pgPool = getPgPool();
  if (pgPool) {
    const { rows } = await pgPool.query(
      `SELECT r.id, r.academy_id, a.name AS academy_name, a.join_code, r.requested_at
       FROM academy_join_requests r
       JOIN academies a ON a.id = r.academy_id
       WHERE r.user_id = $1 AND r.status = 'pending'
       ORDER BY r.requested_at DESC LIMIT 1`,
      [cleanUid]
    );
    return rows[0] || null;
  }

  const row = getSqliteDb()
    .prepare(
      `SELECT r.id, r.academy_id, a.name AS academy_name, a.join_code, r.requested_at
       FROM academy_join_requests r
       JOIN academies a ON a.id = r.academy_id
       WHERE r.user_id = ? AND r.status = 'pending'
       ORDER BY r.requested_at DESC LIMIT 1`
    )
    .get(cleanUid);
  return row || null;
}

async function createJoinRequest(userId, rawJoinCode) {
  const cleanUid = String(userId || "").trim();
  const acad = await getAcademyByJoinCode(rawJoinCode);
  if (!cleanUid) throw new Error("사용자 ID가 필요합니다.");
  if (!acad) throw new Error("유효한 학원 코드를 찾을 수 없습니다.");

  const pgPool = getPgPool();
  if (pgPool) {
    const uRes = await pgPool.query(
      "SELECT id, account_type FROM users WHERE id = $1 AND deleted_at IS NULL LIMIT 1",
      [cleanUid]
    );
    const u = uRes.rows[0];
    if (!u) throw new Error("사용자 정보를 찾을 수 없습니다.");
    if ((u.account_type || "academy") !== "personal") {
      throw new Error("이미 학원에 소속된 계정입니다.");
    }
    const pendingRes = await pgPool.query(
      "SELECT id FROM academy_join_requests WHERE user_id = $1 AND status = 'pending' LIMIT 1",
      [cleanUid]
    );
    if (pendingRes.rows.length > 0) {
      throw new Error("이미 승인 대기 중인 학원 가입 요청이 있습니다.");
    }
    const reqId = `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    await pgPool.query(
      `INSERT INTO academy_join_requests (id, user_id, academy_id, status) VALUES ($1, $2, $3, 'pending')`,
      [reqId, cleanUid, acad.id]
    );
    return getPendingJoinRequestForUser(cleanUid);
  }

  const sqliteDb = getSqliteDb();
  const u = sqliteDb
    .prepare("SELECT id, account_type FROM users WHERE id = ? AND deleted_at IS NULL LIMIT 1")
    .get(cleanUid);
  if (!u) throw new Error("사용자 정보를 찾을 수 없습니다.");
  if ((u.account_type || "academy") !== "personal") {
    throw new Error("이미 학원에 소속된 계정입니다.");
  }
  const existingReq = sqliteDb
    .prepare("SELECT id FROM academy_join_requests WHERE user_id = ? AND status = 'pending' LIMIT 1")
    .get(cleanUid);
  if (existingReq) {
    throw new Error("이미 승인 대기 중인 학원 가입 요청이 있습니다.");
  }
  const reqId = `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  sqliteDb
    .prepare(
      "INSERT INTO academy_join_requests (id, user_id, academy_id, status, requested_at) VALUES (?, ?, ?, 'pending', ?)"
    )
    .run(reqId, cleanUid, acad.id, new Date().toISOString());
  return getPendingJoinRequestForUser(cleanUid);
}

async function cancelJoinRequest(userId) {
  const cleanUid = String(userId || "").trim();
  if (!cleanUid) return;
  const pgPool = getPgPool();
  if (pgPool) {
    await pgPool.query("DELETE FROM academy_join_requests WHERE user_id = $1 AND status = 'pending'", [cleanUid]);
    return;
  }
  getSqliteDb()
    .prepare("DELETE FROM academy_join_requests WHERE user_id = ? AND status = 'pending'")
    .run(cleanUid);
}

async function listJoinRequestsForAcademy(academyId) {
  const cleanAid = String(academyId || "").trim();
  if (!cleanAid) return [];
  const pgPool = getPgPool();
  if (pgPool) {
    const { rows } = await pgPool.query(
      `SELECT r.id, r.user_id, r.academy_id, r.status, r.requested_at,
              u.name AS student_name, u.grade_label, u.email, u.level
       FROM academy_join_requests r
       JOIN users u ON u.id = r.user_id
       WHERE r.academy_id = $1 AND r.status = 'pending' AND u.deleted_at IS NULL
       ORDER BY r.requested_at ASC`,
      [cleanAid]
    );
    return rows;
  }

  return getSqliteDb()
    .prepare(
      `SELECT r.id, r.user_id, r.academy_id, r.status, r.requested_at,
              u.name AS student_name, u.grade_label, u.email, u.level
       FROM academy_join_requests r
       JOIN users u ON u.id = r.user_id
       WHERE r.academy_id = ? AND r.status = 'pending' AND u.deleted_at IS NULL
       ORDER BY r.requested_at ASC`
    )
    .all(cleanAid);
}

async function resolveJoinRequest(requestId, academyId, teacherId, decision) {
  const cleanReqId = String(requestId || "").trim();
  const cleanAid = String(academyId || "").trim();
  const cleanTid = String(teacherId || "").trim();
  if (!cleanReqId || !cleanAid) throw new Error("가입 요청 정보가 부족합니다.");
  if (decision !== "approve" && decision !== "reject") {
    throw new Error("유효하지 않은 처리 유형입니다.");
  }

  const nextStatus = decision === "approve" ? "approved" : "rejected";
  const nowIso = new Date().toISOString();
  const pgPool = getPgPool();

  if (pgPool) {
    const rRes = await pgPool.query(
      "SELECT * FROM academy_join_requests WHERE id = $1 AND academy_id = $2 LIMIT 1",
      [cleanReqId, cleanAid]
    );
    const reqRow = rRes.rows[0];
    if (!reqRow || reqRow.status !== "pending") {
      throw new Error("대기 중인 가입 요청을 찾을 수 없습니다.");
    }
    const uRes = await pgPool.query(
      "SELECT id, account_type FROM users WHERE id = $1 AND deleted_at IS NULL LIMIT 1",
      [reqRow.user_id]
    );
    const u = uRes.rows[0];
    if (!u) throw new Error("해당 학생 계정을 찾을 수 없습니다.");

    await pgPool.query(
      `UPDATE academy_join_requests
       SET status = $1, resolved_at = NOW(), resolved_by_teacher_id = $2
       WHERE id = $3`,
      [nextStatus, cleanTid || null, cleanReqId]
    );
    if (decision === "approve") {
      await pgPool.query(
        `UPDATE users
         SET account_type = 'academy', academy_id = $1, teacher_id = $2
         WHERE id = $3 AND deleted_at IS NULL`,
        [cleanAid, cleanTid || null, reqRow.user_id]
      );
    }
    return { requestId: cleanReqId, userId: reqRow.user_id, status: nextStatus };
  }

  const sqliteDb = getSqliteDb();
  const reqRow = sqliteDb
    .prepare("SELECT * FROM academy_join_requests WHERE id = ? AND academy_id = ? LIMIT 1")
    .get(cleanReqId, cleanAid);
  if (!reqRow || reqRow.status !== "pending") {
    throw new Error("대기 중인 가입 요청을 찾을 수 없습니다.");
  }
  const u = sqliteDb
    .prepare("SELECT id, account_type FROM users WHERE id = ? AND deleted_at IS NULL LIMIT 1")
    .get(reqRow.user_id);
  if (!u) throw new Error("해당 학생 계정을 찾을 수 없습니다.");

  sqliteDb
    .prepare(
      `UPDATE academy_join_requests
       SET status = ?, resolved_at = ?, resolved_by_teacher_id = ?
       WHERE id = ?`
    )
    .run(nextStatus, nowIso, cleanTid || null, cleanReqId);
  if (decision === "approve") {
    sqliteDb
      .prepare(
        `UPDATE users SET account_type = 'academy', academy_id = ?, teacher_id = ? WHERE id = ? AND deleted_at IS NULL`
      )
      .run(cleanAid, cleanTid || null, reqRow.user_id);
  }
  return { requestId: cleanReqId, userId: reqRow.user_id, status: nextStatus };
}

module.exports = {
  VALID_VISIBILITIES,
  formatAcademyRow,
  allocateUniqueJoinCode,
  getAcademyById,
  getAcademyRowByJoinCode,
  getAcademyByJoinCode,
  listAllAcademies,
  updateAcademyStatus,
  updateAcademyAiEnabled,
  regenerateAcademyJoinCode,
  listContentVisibility,
  setContentVisibility,
  getAllowedVocabTiers,
  setBookVisibility,
  setSongVisibility,
  getPendingJoinRequestForUser,
  createJoinRequest,
  cancelJoinRequest,
  listJoinRequestsForAcademy,
  resolveJoinRequest
};
