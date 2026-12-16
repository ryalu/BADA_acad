/**
 * Family Accounts (Netflix-style profiles + PIN-locked parent console)
 * and 1-Time 72-Hour Student Transfer Codes (PostgreSQL + SQLite dual-engine).
 */

const crypto = require("node:crypto");
const {
  generateJoinCode,
  getPgPool,
  getSqliteDb,
  hashPassword,
  verifyPassword,
  parseJsonField
} = require("./connection");
const { mapGradeLabelToGroupAndAge, mapLevelToDefaultClasscard } = require("./seeds");
const { formatUserRow } = require("./users");
const { inferPersonalInitialLevel, revokeSessionsForActor } = require("./auth");
const { resolveTransferLoginId } = require("./admin");

const VALID_LEVELS = new Set([
  "Pre-Level",
  "Level 1",
  "Level 2",
  "Level 3",
  "Level 4",
  "Level 5",
  "Level 6",
  "Level 7",
  "Level 8"
]);
const VALID_CLASSCARD_MODES = new Set(["both", "phonics_only", "book_only"]);
const PARENT_UNLOCK_TTL_MS = 30 * 60 * 1000;
const TRANSFER_CODE_TTL_MS = 72 * 60 * 60 * 1000;
const MAX_FAMILY_PROFILES = 10;

function toIsoOrNull(val) {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? String(val) : d.toISOString();
}

function makeHttpError(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function normalizeNameCompare(str) {
  return String(str || "").normalize("NFC").trim().toLowerCase();
}

function mapFamilyProfileSummary(row, includeProgress = false) {
  const accountType = row.account_type || "academy";
  const isOwner = Boolean(row.owner_user_id && row.id === row.owner_user_id);
  const academyActive = accountType === "academy" && row.academy_status === "active";
  const alphabetEnabled =
    row.alphabet_enabled !== null && row.alphabet_enabled !== undefined
      ? Boolean(row.alphabet_enabled)
      : Number(row.age || 0) <= 7;

  const base = {
    id: row.id,
    name: row.name,
    grade_label: row.grade_label || "",
    level: row.level || "Level 1",
    classcard_level: Number(row.classcard_level) || mapLevelToDefaultClasscard(row.level),
    classcard_mode: row.classcard_mode || "both",
    alphabet_enabled: alphabetEnabled,
    current_book_id: row.current_book_id || "",
    account_type: accountType,
    academy_id: accountType === "personal" ? null : (row.academy_id || null),
    academy_name: accountType === "personal" ? null : (row.academy_name || null),
    academy_active: academyActive,
    status: row.status || "active",
    is_owner: isOwner,
    is_child_profile: !isOwner,
    last_login_at: toIsoOrNull(row.last_login_at)
  };

  if (!includeProgress) return base;

  return {
    ...base,
    progress_w1: Number(row.progress_w1) || 0,
    progress_w2: Number(row.progress_w2) || 0,
    progress_w3: Number(row.progress_w3) || 0,
    progress_w4: Number(row.progress_w4) || 0,
    w1_wpm: Number(row.w1_wpm) || 0,
    w4_wpm: Number(row.w4_wpm) || 0,
    w1_accuracy: Number(row.w1_accuracy) || 0,
    w4_accuracy: Number(row.w4_accuracy) || 0,
    completed_books: parseJsonField(row.completed_books_json, []),
    daily_study_dates: parseJsonField(row.daily_study_dates_json, {}),
    audio_w1_url: row.audio_w1_url || "",
    audio_w4_url: row.audio_w4_url || ""
  };
}

async function listFamilyProfiles(familyId, { includeProgress = false } = {}) {
  const cleanFamId = String(familyId || "").trim();
  if (!cleanFamId) return [];

  const pgPool = getPgPool();
  if (pgPool) {
    const { rows } = await pgPool.query(
      `SELECT u.id, u.name, u.grade_label, u.age, u.level, u.classcard_level, u.classcard_mode,
              u.alphabet_enabled, u.current_book_id, u.account_type, u.academy_id, u.status,
              u.last_login_at, u.progress_w1, u.progress_w2, u.progress_w3, u.progress_w4,
              u.w1_wpm, u.w4_wpm, u.w1_accuracy, u.w4_accuracy,
              u.completed_books_json, u.daily_study_dates_json, u.audio_w1_url, u.audio_w4_url,
              f.owner_user_id, a.name AS academy_name, a.status AS academy_status
       FROM users u
       JOIN families f ON f.id = u.family_id
       LEFT JOIN academies a ON a.id = u.academy_id
       WHERE u.family_id = $1 AND u.deleted_at IS NULL
       ORDER BY CASE WHEN f.owner_user_id = u.id THEN 0 ELSE 1 END,
                u.created_at ASC NULLS LAST, u.id ASC`,
      [cleanFamId]
    );
    return rows.map((r) => mapFamilyProfileSummary(r, includeProgress));
  }

  const rows = getSqliteDb()
    .prepare(
      `SELECT u.id, u.name, u.grade_label, u.age, u.level, u.classcard_level, u.classcard_mode,
              u.alphabet_enabled, u.current_book_id, u.account_type, u.academy_id, u.status,
              u.last_login_at, u.progress_w1, u.progress_w2, u.progress_w3, u.progress_w4,
              u.w1_wpm, u.w4_wpm, u.w1_accuracy, u.w4_accuracy,
              u.completed_books_json, u.daily_study_dates_json, u.audio_w1_url, u.audio_w4_url,
              f.owner_user_id, a.name AS academy_name, a.status AS academy_status
       FROM users u
       JOIN families f ON f.id = u.family_id
       LEFT JOIN academies a ON a.id = u.academy_id
       WHERE u.family_id = ? AND u.deleted_at IS NULL
       ORDER BY CASE WHEN f.owner_user_id = u.id THEN 0 ELSE 1 END,
                u.created_at ASC, u.id ASC`
    )
    .all(cleanFamId);
  return rows.map((r) => mapFamilyProfileSummary(r, includeProgress));
}

async function listFamilyPendingJoinRequests(familyId) {
  const cleanFamId = String(familyId || "").trim();
  if (!cleanFamId) return [];
  const pgPool = getPgPool();
  if (pgPool) {
    const { rows } = await pgPool.query(
      `SELECT r.id, r.user_id, r.academy_id, r.status, r.requested_at, a.name AS academy_name
       FROM academy_join_requests r
       JOIN users u ON u.id = r.user_id
       LEFT JOIN academies a ON a.id = r.academy_id
       WHERE u.family_id = $1 AND u.deleted_at IS NULL AND r.status = 'pending'
       ORDER BY r.requested_at DESC`,
      [cleanFamId]
    );
    return rows.map((r) => ({
      id: r.id,
      user_id: r.user_id,
      academy_id: r.academy_id,
      academy_name: r.academy_name || r.academy_id,
      status: r.status,
      requested_at: toIsoOrNull(r.requested_at)
    }));
  }

  const rows = getSqliteDb()
    .prepare(
      `SELECT r.id, r.user_id, r.academy_id, r.status, r.requested_at, a.name AS academy_name
       FROM academy_join_requests r
       JOIN users u ON u.id = r.user_id
       LEFT JOIN academies a ON a.id = r.academy_id
       WHERE u.family_id = ? AND u.deleted_at IS NULL AND r.status = 'pending'
       ORDER BY r.requested_at DESC`
    )
    .all(cleanFamId);
  return rows.map((r) => ({
    id: r.id,
    user_id: r.user_id,
    academy_id: r.academy_id,
    academy_name: r.academy_name || r.academy_id,
    status: r.status,
    requested_at: toIsoOrNull(r.requested_at)
  }));
}

async function setupFamilyForPersonalUser(ownerUserId, { parentPin, familyName, childName, childGradeLabel }) {
  const cleanUid = String(ownerUserId || "").trim();
  const cleanPin = String(parentPin || "").trim();
  const cleanFamilyName = String(familyName || "").trim().slice(0, 80);
  const cleanChildName = String(childName || "").trim().slice(0, 30);
  const cleanChildGrade = String(childGradeLabel || "초등 2학년").trim().slice(0, 40);

  if (!cleanUid) throw makeHttpError("사용자 ID가 필요합니다.");
  if (!/^\d{4}$/.test(cleanPin)) {
    throw makeHttpError("보호자 PIN은 숫자 4자리로 입력해 주세요.");
  }

  const pinHash = hashPassword(cleanPin);
  const familyId = `fam_${Date.now().toString(36)}_${crypto.randomBytes(2).toString("hex")}`;
  const nowIso = new Date().toISOString();

  const childMeta = cleanChildName
    ? (() => {
        const cg = mapGradeLabelToGroupAndAge(cleanChildGrade);
        const cLevel = inferPersonalInitialLevel(cg.age);
        return {
          id: `stu_${Date.now().toString(36)}_${crypto.randomBytes(2).toString("hex")}`,
          name: cleanChildName,
          gradeLabel: cleanChildGrade,
          grade_group: cg.grade_group,
          age: cg.age,
          level: cLevel,
          classcard_level: mapLevelToDefaultClasscard(cLevel),
          alphabetEnabled: cg.age <= 7
        };
      })()
    : null;

  const pgPool = getPgPool();
  if (pgPool) {
    const client = await pgPool.connect();
    try {
      await client.query("BEGIN");
      const uRes = await client.query(
        "SELECT * FROM users WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
        [cleanUid]
      );
      const owner = uRes.rows[0];
      if (!owner) throw makeHttpError("사용자를 찾을 수 없습니다.", 404);
      if ((owner.account_type || "academy") !== "personal" || !owner.email) {
        throw makeHttpError("개인 이메일 회원만 가족 계정으로 전환할 수 있습니다.");
      }
      if (owner.family_id) {
        throw makeHttpError("이미 가족 계정에 연결되어 있습니다.");
      }
      const existingFam = await client.query(
        "SELECT id FROM families WHERE owner_user_id = $1 LIMIT 1",
        [cleanUid]
      );
      if (existingFam.rows.length > 0) {
        throw makeHttpError("이미 가족 계정이 설정되어 있습니다.");
      }

      const resolvedName = cleanFamilyName || `${owner.name} 가족`;
      await client.query(
        `INSERT INTO families (id, owner_user_id, parent_pin_hash, family_name, created_at, updated_at)
         VALUES ($1, $2, $3, $4, NOW(), NOW())`,
        [familyId, cleanUid, pinHash, resolvedName]
      );
      await client.query("UPDATE users SET family_id = $1 WHERE id = $2", [familyId, cleanUid]);

      if (childMeta) {
        const pubRes = await client.query("SELECT id FROM books WHERE visibility = 'public' LIMIT 1");
        const firstBookId = pubRes.rows[0]?.id || "";
        await client.query(
          `INSERT INTO users (
             id, name, grade_label, grade_group, age, level, current_book_id,
             pin_code, teacher_id, classcard_level, alphabet_enabled,
             progress_w1, progress_w2, progress_w3, progress_w4,
             audio_w1_url, audio_w4_url, w1_wpm, w4_wpm, w1_accuracy, w4_accuracy,
             strengths_json, weaknesses_json, daily_study_dates_json,
             account_type, academy_id, email, password_hash, auth_provider,
             family_id, status, created_at
           ) VALUES (
             $1,$2,$3,$4,$5,$6,$7,
             '0000',NULL,$8,$9,
             0,0,0,0,
             '','',36,90,65,95,
             '[]'::jsonb,'[]'::jsonb,'{}'::jsonb,
             'personal',NULL,NULL,NULL,'local',
             $10,'active', NOW()
           )`,
          [
            childMeta.id,
            childMeta.name,
            childMeta.gradeLabel,
            childMeta.grade_group,
            childMeta.age,
            childMeta.level,
            firstBookId,
            childMeta.classcard_level,
            childMeta.alphabetEnabled,
            familyId
          ]
        );
      }
      await client.query("COMMIT");
      return { familyId, familyName: resolvedName, ownerUserId: cleanUid, childId: childMeta?.id || null };
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  const sqliteDb = getSqliteDb();
  sqliteDb.exec("BEGIN IMMEDIATE");
  try {
    const owner = sqliteDb
      .prepare("SELECT * FROM users WHERE id = ? AND deleted_at IS NULL LIMIT 1")
      .get(cleanUid);
    if (!owner) throw makeHttpError("사용자를 찾을 수 없습니다.", 404);
    if ((owner.account_type || "academy") !== "personal" || !owner.email) {
      throw makeHttpError("개인 이메일 회원만 가족 계정으로 전환할 수 있습니다.");
    }
    if (owner.family_id) {
      throw makeHttpError("이미 가족 계정에 연결되어 있습니다.");
    }
    const existingFam = sqliteDb
      .prepare("SELECT id FROM families WHERE owner_user_id = ? LIMIT 1")
      .get(cleanUid);
    if (existingFam) {
      throw makeHttpError("이미 가족 계정이 설정되어 있습니다.");
    }

    const resolvedName = cleanFamilyName || `${owner.name} 가족`;
    sqliteDb
      .prepare(
        `INSERT INTO families (id, owner_user_id, parent_pin_hash, family_name, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(familyId, cleanUid, pinHash, resolvedName, nowIso, nowIso);
    sqliteDb.prepare("UPDATE users SET family_id = ? WHERE id = ?").run(familyId, cleanUid);

    if (childMeta) {
      const pubBook = sqliteDb.prepare("SELECT id FROM books WHERE visibility = 'public' LIMIT 1").get();
      const firstBookId = pubBook?.id || "";
      sqliteDb
        .prepare(
          `INSERT INTO users (
             id, name, grade_label, grade_group, age, level, current_book_id,
             pin_code, teacher_id, classcard_level, alphabet_enabled,
             progress_w1, progress_w2, progress_w3, progress_w4,
             audio_w1_url, audio_w4_url, w1_wpm, w4_wpm, w1_accuracy, w4_accuracy,
             strengths_json, weaknesses_json, daily_study_dates_json,
             account_type, academy_id, email, password_hash, auth_provider,
             family_id, status, created_at
           ) VALUES (
             ?, ?, ?, ?, ?, ?, ?,
             '0000', NULL, ?, ?,
             0, 0, 0, 0,
             '', '', 36, 90, 65, 95,
             '[]', '[]', '{}',
             'personal', NULL, NULL, NULL, 'local',
             ?, 'active', ?
           )`
        )
        .run(
          childMeta.id,
          childMeta.name,
          childMeta.gradeLabel,
          childMeta.grade_group,
          childMeta.age,
          childMeta.level,
          firstBookId,
          childMeta.classcard_level,
          childMeta.alphabetEnabled ? 1 : 0,
          familyId,
          nowIso
        );
    }
    sqliteDb.exec("COMMIT");
    return { familyId, familyName: resolvedName, ownerUserId: cleanUid, childId: childMeta?.id || null };
  } catch (err) {
    try {
      sqliteDb.exec("ROLLBACK");
    } catch (_) {}
    throw err;
  }
}

async function verifyParentUnlock(ownerUserId, { parentPin, password }) {
  const cleanUid = String(ownerUserId || "").trim();
  const cleanPin = String(parentPin || "").trim();
  const rawPw = String(password || "").trim();
  if (!cleanPin && !rawPw) {
    throw makeHttpError("보호자 PIN 4자리 또는 계정 비밀번호를 입력해 주세요.", 400);
  }

  const pgPool = getPgPool();
  let fam = null;
  let owner = null;
  if (pgPool) {
    fam = (await pgPool.query("SELECT * FROM families WHERE owner_user_id = $1 LIMIT 1", [cleanUid])).rows[0];
    owner = (
      await pgPool.query("SELECT id, password_hash FROM users WHERE id = $1 AND deleted_at IS NULL LIMIT 1", [cleanUid])
    ).rows[0];
  } else {
    const sqliteDb = getSqliteDb();
    fam = sqliteDb.prepare("SELECT * FROM families WHERE owner_user_id = ? LIMIT 1").get(cleanUid);
    owner = sqliteDb
      .prepare("SELECT id, password_hash FROM users WHERE id = ? AND deleted_at IS NULL LIMIT 1")
      .get(cleanUid);
  }
  if (!fam || !owner) throw makeHttpError("가족 계정을 찾을 수 없습니다.", 404);

  let verified = false;
  if (cleanPin && fam.parent_pin_hash) {
    const chk = verifyPassword(cleanPin, fam.parent_pin_hash);
    if (chk.ok) verified = true;
  }
  if (!verified && rawPw && owner.password_hash) {
    const chk = verifyPassword(rawPw, owner.password_hash);
    if (chk.ok) verified = true;
  }
  if (!verified) {
    throw makeHttpError("보호자 PIN 또는 계정 비밀번호가 일치하지 않습니다.", 401);
  }

  return {
    ok: true,
    familyId: fam.id,
    unlockedUntil: new Date(Date.now() + PARENT_UNLOCK_TTL_MS).toISOString()
  };
}

async function updateFamilySettings(familyId, ownerUserId, { familyName, currentParentPin, currentPassword, newParentPin }) {
  const cleanFamId = String(familyId || "").trim();
  const cleanUid = String(ownerUserId || "").trim();
  const pgPool = getPgPool();

  const fam = pgPool
    ? (await pgPool.query("SELECT * FROM families WHERE id = $1 AND owner_user_id = $2 LIMIT 1", [cleanFamId, cleanUid])).rows[0]
    : getSqliteDb()
        .prepare("SELECT * FROM families WHERE id = ? AND owner_user_id = ? LIMIT 1")
        .get(cleanFamId, cleanUid);
  if (!fam) throw makeHttpError("가족 계정을 찾을 수 없습니다.", 404);

  let nextName = fam.family_name || "";
  if (familyName !== undefined) {
    const cleaned = String(familyName || "").trim().slice(0, 80);
    if (!cleaned) throw makeHttpError("가족 이름을 입력해 주세요.");
    nextName = cleaned;
  }

  let nextPinHash = fam.parent_pin_hash;
  if (newParentPin !== undefined && String(newParentPin).trim() !== "") {
    const nextPin = String(newParentPin).trim();
    if (!/^\d{4}$/.test(nextPin)) {
      throw makeHttpError("새 보호자 PIN은 숫자 4자리여야 합니다.");
    }
    const curPin = String(currentParentPin || "").trim();
    const curPw = String(currentPassword || "").trim();
    const owner = pgPool
      ? (await pgPool.query("SELECT password_hash FROM users WHERE id = $1 LIMIT 1", [cleanUid])).rows[0]
      : getSqliteDb().prepare("SELECT password_hash FROM users WHERE id = ? LIMIT 1").get(cleanUid);
    const pinOk = curPin && fam.parent_pin_hash && verifyPassword(curPin, fam.parent_pin_hash).ok;
    const pwOk = curPw && owner?.password_hash && verifyPassword(curPw, owner.password_hash).ok;
    if (!pinOk && !pwOk) {
      throw makeHttpError("현재 보호자 PIN 또는 계정 비밀번호를 확인해 주세요.", 401);
    }
    nextPinHash = hashPassword(nextPin);
  }

  const nowIso = new Date().toISOString();
  if (pgPool) {
    await pgPool.query(
      "UPDATE families SET family_name = $1, parent_pin_hash = $2, updated_at = NOW() WHERE id = $3",
      [nextName, nextPinHash, cleanFamId]
    );
  } else {
    getSqliteDb()
      .prepare("UPDATE families SET family_name = ?, parent_pin_hash = ?, updated_at = ? WHERE id = ?")
      .run(nextName, nextPinHash, nowIso, cleanFamId);
  }

  return { id: cleanFamId, familyName: nextName };
}

async function addFamilyChild(familyId, { name, grade_label, level }) {
  const cleanFamId = String(familyId || "").trim();
  const cleanName = String(name || "").trim().slice(0, 30);
  const cleanGrade = String(grade_label || "초등 2학년").trim().slice(0, 40);
  if (!cleanFamId) throw makeHttpError("가족 ID가 필요합니다.");
  if (!cleanName) throw makeHttpError("자녀 이름을 입력해 주세요.");

  const { grade_group, age } = mapGradeLabelToGroupAndAge(cleanGrade);
  const resolvedLevel = level && VALID_LEVELS.has(String(level).trim())
    ? String(level).trim()
    : inferPersonalInitialLevel(age);
  const classcardLevel = mapLevelToDefaultClasscard(resolvedLevel);
  const alphabetEnabled = age <= 7;
  const childId = `stu_${Date.now().toString(36)}_${crypto.randomBytes(2).toString("hex")}`;
  const nowIso = new Date().toISOString();

  const pgPool = getPgPool();
  if (pgPool) {
    const cntRes = await pgPool.query(
      "SELECT COUNT(*)::int AS cnt FROM users WHERE family_id = $1 AND deleted_at IS NULL",
      [cleanFamId]
    );
    if ((cntRes.rows[0]?.cnt || 0) >= MAX_FAMILY_PROFILES) {
      throw makeHttpError(`가족 프로필은 최대 ${MAX_FAMILY_PROFILES}명까지 등록할 수 있습니다.`);
    }
    const pubRes = await pgPool.query("SELECT id FROM books WHERE visibility = 'public' LIMIT 1");
    const firstBookId = pubRes.rows[0]?.id || "";
    await pgPool.query(
      `INSERT INTO users (
         id, name, grade_label, grade_group, age, level, current_book_id,
         pin_code, teacher_id, classcard_level, alphabet_enabled,
         progress_w1, progress_w2, progress_w3, progress_w4,
         audio_w1_url, audio_w4_url, w1_wpm, w4_wpm, w1_accuracy, w4_accuracy,
         strengths_json, weaknesses_json, daily_study_dates_json,
         account_type, academy_id, email, password_hash, auth_provider,
         family_id, status, created_at
       ) VALUES (
         $1,$2,$3,$4,$5,$6,$7,
         '0000',NULL,$8,$9,
         0,0,0,0,
         '','',36,90,65,95,
         '[]'::jsonb,'[]'::jsonb,'{}'::jsonb,
         'personal',NULL,NULL,NULL,'local',
         $10,'active', NOW()
       )`,
      [
        childId,
        cleanName,
        cleanGrade,
        grade_group,
        age,
        resolvedLevel,
        firstBookId,
        classcardLevel,
        alphabetEnabled,
        cleanFamId
      ]
    );
    const { rows } = await pgPool.query("SELECT * FROM users WHERE id = $1", [childId]);
    return formatUserRow(rows[0], { includeSecrets: false });
  }

  const sqliteDb = getSqliteDb();
  const cntRow = sqliteDb
    .prepare("SELECT COUNT(*) AS cnt FROM users WHERE family_id = ? AND deleted_at IS NULL")
    .get(cleanFamId);
  if ((cntRow?.cnt || 0) >= MAX_FAMILY_PROFILES) {
    throw makeHttpError(`가족 프로필은 최대 ${MAX_FAMILY_PROFILES}명까지 등록할 수 있습니다.`);
  }
  const pubBook = sqliteDb.prepare("SELECT id FROM books WHERE visibility = 'public' LIMIT 1").get();
  const firstBookId = pubBook?.id || "";
  sqliteDb
    .prepare(
      `INSERT INTO users (
         id, name, grade_label, grade_group, age, level, current_book_id,
         pin_code, teacher_id, classcard_level, alphabet_enabled,
         progress_w1, progress_w2, progress_w3, progress_w4,
         audio_w1_url, audio_w4_url, w1_wpm, w4_wpm, w1_accuracy, w4_accuracy,
         strengths_json, weaknesses_json, daily_study_dates_json,
         account_type, academy_id, email, password_hash, auth_provider,
         family_id, status, created_at
       ) VALUES (
         ?, ?, ?, ?, ?, ?, ?,
         '0000', NULL, ?, ?,
         0, 0, 0, 0,
         '', '', 36, 90, 65, 95,
         '[]', '[]', '{}',
         'personal', NULL, NULL, NULL, 'local',
         ?, 'active', ?
       )`
    )
    .run(
      childId,
      cleanName,
      cleanGrade,
      grade_group,
      age,
      resolvedLevel,
      firstBookId,
      classcardLevel,
      alphabetEnabled ? 1 : 0,
      cleanFamId,
      nowIso
    );
  const created = sqliteDb.prepare("SELECT * FROM users WHERE id = ?").get(childId);
  return formatUserRow(created, { includeSecrets: false });
}

async function updateFamilyChild(familyId, ownerUserId, childId, payload = {}) {
  const cleanFamId = String(familyId || "").trim();
  const cleanChildId = String(childId || "").trim();
  if (!cleanFamId || !cleanChildId) throw makeHttpError("대상 프로필 ID가 필요합니다.");

  const pgPool = getPgPool();
  const sqliteDb = getSqliteDb();
  const prev = pgPool
    ? (
        await pgPool.query(
          "SELECT * FROM users WHERE id = $1 AND family_id = $2 AND deleted_at IS NULL LIMIT 1",
          [cleanChildId, cleanFamId]
        )
      ).rows[0]
    : sqliteDb
        .prepare("SELECT * FROM users WHERE id = ? AND family_id = ? AND deleted_at IS NULL LIMIT 1")
        .get(cleanChildId, cleanFamId);

  if (!prev) throw makeHttpError("가족 구성원을 찾을 수 없습니다.", 404);

  const isAcademyChild = cleanChildId !== ownerUserId && (prev.account_type || "academy") === "academy";
  if (isAcademyChild) {
    if (
      payload.level !== undefined ||
      payload.current_book_id !== undefined ||
      payload.classcard_mode !== undefined ||
      payload.name !== undefined ||
      payload.grade_label !== undefined
    ) {
      throw makeHttpError(
        "학원 소속 자녀의 이름·학년·교재·레벨은 소속 학원에서 관리합니다. 알파벳 학습 여부만 가정에서 변경할 수 있습니다.",
        403
      );
    }
    const nextAlphabet =
      payload.alphabet_enabled !== undefined
        ? Boolean(payload.alphabet_enabled)
        : Boolean(prev.alphabet_enabled);
    if (pgPool) {
      await pgPool.query("UPDATE users SET alphabet_enabled = $1 WHERE id = $2", [nextAlphabet, cleanChildId]);
      const { rows } = await pgPool.query("SELECT * FROM users WHERE id = $1", [cleanChildId]);
      return formatUserRow(rows[0], { includeSecrets: false });
    }
    sqliteDb
      .prepare("UPDATE users SET alphabet_enabled = ? WHERE id = ?")
      .run(nextAlphabet ? 1 : 0, cleanChildId);
    const updated = sqliteDb.prepare("SELECT * FROM users WHERE id = ?").get(cleanChildId);
    return formatUserRow(updated, { includeSecrets: false });
  }

  const nextName = payload.name !== undefined ? String(payload.name || "").trim().slice(0, 30) : prev.name;
  if (!nextName) throw makeHttpError("이름을 입력해 주세요.");

  const nextGrade =
    payload.grade_label !== undefined
      ? String(payload.grade_label || "").trim().slice(0, 40)
      : prev.grade_label;
  const { grade_group, age } =
    payload.grade_label !== undefined
      ? mapGradeLabelToGroupAndAge(nextGrade)
      : { grade_group: prev.grade_group, age: prev.age };

  let nextLevel = prev.level || "Level 1";
  let nextClasscardLevel = Number(prev.classcard_level) || mapLevelToDefaultClasscard(nextLevel);
  if (payload.level !== undefined) {
    const reqLevel = String(payload.level || "").trim();
    if (!VALID_LEVELS.has(reqLevel)) throw makeHttpError("유효하지 않은 레벨입니다.");
    nextLevel = reqLevel;
    nextClasscardLevel = mapLevelToDefaultClasscard(reqLevel);
  }

  const nextClasscardMode =
    payload.classcard_mode !== undefined && VALID_CLASSCARD_MODES.has(payload.classcard_mode)
      ? payload.classcard_mode
      : prev.classcard_mode || "both";

  const nextAlphabet =
    payload.alphabet_enabled !== undefined
      ? Boolean(payload.alphabet_enabled)
      : Boolean(prev.alphabet_enabled);

  let nextBookId = prev.current_book_id || "";
  if (payload.current_book_id !== undefined) {
    const requestedBook = String(payload.current_book_id || "").trim();
    if (requestedBook) {
      const bRow = pgPool
        ? (await pgPool.query("SELECT id FROM books WHERE id = $1 AND visibility = 'public' LIMIT 1", [requestedBook])).rows[0]
        : sqliteDb
            .prepare("SELECT id FROM books WHERE id = ? AND visibility = 'public' LIMIT 1")
            .get(requestedBook);
      if (!bRow) throw makeHttpError("공개된 원서만 선택할 수 있습니다.");
      nextBookId = requestedBook;
    } else {
      nextBookId = "";
    }
  }

  if (pgPool) {
    await pgPool.query(
      `UPDATE users
       SET name = $1, grade_label = $2, grade_group = $3, age = $4,
           level = $5, classcard_level = $6, classcard_mode = $7,
           alphabet_enabled = $8, current_book_id = $9
       WHERE id = $10`,
      [
        nextName,
        nextGrade,
        grade_group,
        age,
        nextLevel,
        nextClasscardLevel,
        nextClasscardMode,
        nextAlphabet,
        nextBookId,
        cleanChildId
      ]
    );
    const { rows } = await pgPool.query("SELECT * FROM users WHERE id = $1", [cleanChildId]);
    return formatUserRow(rows[0], { includeSecrets: false });
  }

  sqliteDb
    .prepare(
      `UPDATE users
       SET name = ?, grade_label = ?, grade_group = ?, age = ?,
           level = ?, classcard_level = ?, classcard_mode = ?,
           alphabet_enabled = ?, current_book_id = ?
       WHERE id = ?`
    )
    .run(
      nextName,
      nextGrade,
      grade_group,
      age,
      nextLevel,
      nextClasscardLevel,
      nextClasscardMode,
      nextAlphabet ? 1 : 0,
      nextBookId,
      cleanChildId
    );
  const updated = sqliteDb.prepare("SELECT * FROM users WHERE id = ?").get(cleanChildId);
  return formatUserRow(updated, { includeSecrets: false });
}

async function removeFamilyChild(familyId, ownerUserId, childId) {
  const cleanFamId = String(familyId || "").trim();
  const cleanChildId = String(childId || "").trim();
  if (!cleanFamId || !cleanChildId) throw makeHttpError("대상 프로필 ID가 필요합니다.");
  if (cleanChildId === ownerUserId) {
    throw makeHttpError("보호자 본인 프로필은 가족 탈퇴 설정에서 관리해 주세요.");
  }

  const pgPool = getPgPool();
  const sqliteDb = getSqliteDb();
  const nowIso = new Date().toISOString();

  if (pgPool) {
    const r = await pgPool.query(
      "SELECT id, name, account_type FROM users WHERE id = $1 AND family_id = $2 AND deleted_at IS NULL LIMIT 1",
      [cleanChildId, cleanFamId]
    );
    const child = r.rows[0];
    if (!child) throw makeHttpError("가족 구성원을 찾을 수 없습니다.", 404);

    await pgPool.query(
      "UPDATE auth_sessions SET active_profile_user_id = NULL WHERE active_profile_user_id = $1",
      [cleanChildId]
    );

    if ((child.account_type || "academy") === "academy") {
      await pgPool.query("UPDATE users SET family_id = NULL WHERE id = $1", [cleanChildId]);
      return { mode: "unlinked", childId: cleanChildId, name: child.name };
    }

    await pgPool.query(
      `UPDATE users
       SET deleted_at = NOW(), email = NULL, password_hash = NULL, login_id = NULL,
           provider_uid = NULL, name = '탈퇴한 회원', pin_code = '0000',
           academy_id = NULL, teacher_id = NULL, family_id = NULL
       WHERE id = $1`,
      [cleanChildId]
    );
    await pgPool.query("DELETE FROM academy_join_requests WHERE user_id = $1", [cleanChildId]);
    await revokeSessionsForActor("student", cleanChildId);
    return { mode: "deleted", childId: cleanChildId, name: child.name };
  }

  const child = sqliteDb
    .prepare("SELECT id, name, account_type FROM users WHERE id = ? AND family_id = ? AND deleted_at IS NULL LIMIT 1")
    .get(cleanChildId, cleanFamId);
  if (!child) throw makeHttpError("가족 구성원을 찾을 수 없습니다.", 404);

  sqliteDb
    .prepare("UPDATE auth_sessions SET active_profile_user_id = NULL WHERE active_profile_user_id = ?")
    .run(cleanChildId);

  if ((child.account_type || "academy") === "academy") {
    sqliteDb.prepare("UPDATE users SET family_id = NULL WHERE id = ?").run(cleanChildId);
    return { mode: "unlinked", childId: cleanChildId, name: child.name };
  }

  sqliteDb
    .prepare(
      `UPDATE users
       SET deleted_at = ?, email = NULL, password_hash = NULL, login_id = NULL,
           provider_uid = NULL, name = '탈퇴한 회원', pin_code = '0000',
           academy_id = NULL, teacher_id = NULL, family_id = NULL
       WHERE id = ?`
    )
    .run(nowIso, cleanChildId);
  sqliteDb.prepare("DELETE FROM academy_join_requests WHERE user_id = ?").run(cleanChildId);
  await revokeSessionsForActor("student", cleanChildId);
  return { mode: "deleted", childId: cleanChildId, name: child.name };
}

async function issueStudentTransferCode({ studentId, actorAcademyId, isSuperAdmin = false, issuedByTeacherId = null }) {
  const cleanUid = String(studentId || "").trim();
  if (!cleanUid) throw makeHttpError("대상 학생 ID가 필요합니다.");

  const pgPool = getPgPool();
  const sqliteDb = getSqliteDb();
  const stu = pgPool
    ? (
        await pgPool.query(
          "SELECT id, name, account_type, academy_id, status FROM users WHERE id = $1 AND deleted_at IS NULL LIMIT 1",
          [cleanUid]
        )
      ).rows[0]
    : sqliteDb
        .prepare("SELECT id, name, account_type, academy_id, status FROM users WHERE id = ? AND deleted_at IS NULL LIMIT 1")
        .get(cleanUid);

  if (!stu) throw makeHttpError("학생을 찾을 수 없습니다.", 404);
  if ((stu.account_type || "academy") !== "academy" || !stu.academy_id) {
    throw makeHttpError("학원 소속 학생에 대해서만 이동 코드를 발급할 수 있습니다.");
  }
  if (!isSuperAdmin && stu.academy_id !== actorAcademyId) {
    throw makeHttpError("소속 학원 학생의 이동 코드만 발급할 수 있습니다.", 403);
  }

  let code = "";
  for (let i = 0; i < 10; i += 1) {
    const candidate = generateJoinCode(8);
    const exists = pgPool
      ? (await pgPool.query("SELECT code FROM student_transfer_codes WHERE code = $1 LIMIT 1", [candidate])).rows[0]
      : sqliteDb.prepare("SELECT code FROM student_transfer_codes WHERE code = ? LIMIT 1").get(candidate);
    if (!exists) {
      code = candidate;
      break;
    }
  }
  if (!code) throw new Error("이동 코드 생성에 실패했습니다. 다시 시도해 주세요.");

  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + TRANSFER_CODE_TTL_MS).toISOString();

  if (pgPool) {
    await pgPool.query(
      "UPDATE student_transfer_codes SET used_at = NOW(), used_mode = 'superseded' WHERE student_id = $1 AND used_at IS NULL",
      [cleanUid]
    );
    await pgPool.query(
      `INSERT INTO student_transfer_codes
         (code, student_id, source_academy_id, created_by_teacher_id, expires_at, created_at)
       VALUES ($1, $2, $3, $4, $5, NOW())`,
      [code, cleanUid, stu.academy_id, issuedByTeacherId, expiresAt]
    );
  } else {
    sqliteDb
      .prepare(
        "UPDATE student_transfer_codes SET used_at = ?, used_mode = 'superseded' WHERE student_id = ? AND used_at IS NULL"
      )
      .run(nowIso, cleanUid);
    sqliteDb
      .prepare(
        `INSERT INTO student_transfer_codes
           (code, student_id, source_academy_id, created_by_teacher_id, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(code, cleanUid, stu.academy_id, issuedByTeacherId, expiresAt, nowIso);
  }

  return {
    code,
    studentId: stu.id,
    studentName: stu.name,
    sourceAcademyId: stu.academy_id,
    expiresAt
  };
}

async function validateTransferCodeRecord(codeRow, studentRow, rawStudentName) {
  if (!codeRow) {
    throw makeHttpError("유효하지 않은 이동 코드입니다.");
  }
  if (codeRow.used_at) {
    throw makeHttpError("이미 사용되었거나 만료된 이동 코드입니다.");
  }
  const expMs = new Date(codeRow.expires_at).getTime();
  if (!Number.isFinite(expMs) || expMs <= Date.now()) {
    throw makeHttpError("유효기간(72시간)이 만료된 이동 코드입니다.");
  }
  if (!studentRow) {
    throw makeHttpError("대상 학생 계정을 찾을 수 없습니다.", 404);
  }
  if (normalizeNameCompare(studentRow.name) !== normalizeNameCompare(rawStudentName)) {
    throw makeHttpError("학생 이름이 이동 코드와 일치하지 않습니다.");
  }
}

async function claimTransferCodeForAcademy({ code, studentName, targetAcademyId, claimedByTeacherId = null }) {
  const cleanCode = String(code || "").trim().toUpperCase();
  const cleanName = String(studentName || "").trim();
  const cleanTargetAcademy = String(targetAcademyId || "").trim();

  if (!cleanCode || cleanCode.length < 4) throw makeHttpError("이동 코드를 입력해 주세요.");
  if (!cleanName) throw makeHttpError("학생 이름을 입력해 주세요.");
  if (!cleanTargetAcademy) throw makeHttpError("대상 학원 정보가 필요합니다.");

  const pgPool = getPgPool();
  const sqliteDb = getSqliteDb();

  if (pgPool) {
    const acad = (
      await pgPool.query("SELECT id, name, status FROM academies WHERE id = $1 LIMIT 1", [cleanTargetAcademy])
    ).rows[0];
    if (!acad || acad.status !== "active") {
      throw makeHttpError("활성 상태의 학원만 학생을 전입받을 수 있습니다.", 403);
    }
    let resolvedTeacherId = claimedByTeacherId || null;
    if (resolvedTeacherId) {
      const tValid = (
        await pgPool.query("SELECT id FROM teachers WHERE id = $1 AND academy_id = $2 LIMIT 1", [
          resolvedTeacherId,
          cleanTargetAcademy
        ])
      ).rows[0];
      if (!tValid) resolvedTeacherId = null;
    }
    if (!resolvedTeacherId) {
      const tDir = (
        await pgPool.query(
          "SELECT id FROM teachers WHERE academy_id = $1 ORDER BY CASE WHEN role = 'director' THEN 0 ELSE 1 END, created_at ASC LIMIT 1",
          [cleanTargetAcademy]
        )
      ).rows[0];
      resolvedTeacherId = tDir?.id || null;
    }

    const client = await pgPool.connect();
    try {
      await client.query("BEGIN");
      const codeRow = (
        await client.query("SELECT * FROM student_transfer_codes WHERE code = $1 FOR UPDATE", [cleanCode])
      ).rows[0];
      const stu = codeRow
        ? (
            await client.query(
              "SELECT * FROM users WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
              [codeRow.student_id]
            )
          ).rows[0]
        : null;
      await validateTransferCodeRecord(codeRow, stu, cleanName);

      if ((stu.account_type || "academy") === "academy" && stu.academy_id === cleanTargetAcademy) {
        throw makeHttpError("이미 현재 학원에 소속된 학생입니다.");
      }

      let nextBookId = stu.current_book_id || "";
      if (nextBookId) {
        const bRow = (
          await client.query("SELECT id, academy_id, visibility FROM books WHERE id = $1 LIMIT 1", [nextBookId])
        ).rows[0];
        const accessible =
          bRow &&
          (bRow.visibility === "public" ||
            bRow.visibility === "all_academies" ||
            bRow.academy_id === cleanTargetAcademy);
        if (!accessible) nextBookId = "";
      }

      const nextLoginId = await resolveTransferLoginId(cleanTargetAcademy, stu);

      const useRes = await client.query(
        `UPDATE student_transfer_codes
         SET used_at = NOW(), used_by_actor_id = $1, used_mode = 'academy_transfer'
         WHERE code = $2 AND used_at IS NULL`,
        [claimedByTeacherId || cleanTargetAcademy, cleanCode]
      );
      if (useRes.rowCount !== 1) {
        throw makeHttpError("이미 사용된 이동 코드입니다.");
      }

      await client.query(
        `UPDATE users
         SET account_type = 'academy', academy_id = $1, teacher_id = $2, login_id = $3,
             status = 'active', current_book_id = $4
         WHERE id = $5`,
        [cleanTargetAcademy, resolvedTeacherId, nextLoginId, nextBookId, stu.id]
      );
      await client.query(
        "DELETE FROM academy_join_requests WHERE user_id = $1 AND status = 'pending'",
        [stu.id]
      );
      await client.query("DELETE FROM auth_sessions WHERE actor_type = 'student' AND actor_id = $1", [stu.id]);
      await client.query("COMMIT");

      return {
        studentId: stu.id,
        studentName: stu.name,
        sourceAcademyId: codeRow.source_academy_id || stu.academy_id || null,
        targetAcademyId: cleanTargetAcademy,
        targetAcademyName: acad.name,
        loginId: nextLoginId
      };
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  const acad = sqliteDb
    .prepare("SELECT id, name, status FROM academies WHERE id = ? LIMIT 1")
    .get(cleanTargetAcademy);
  if (!acad || acad.status !== "active") {
    throw makeHttpError("활성 상태의 학원만 학생을 전입받을 수 있습니다.", 403);
  }
  let resolvedTeacherId = claimedByTeacherId || null;
  if (resolvedTeacherId) {
    const tValid = sqliteDb
      .prepare("SELECT id FROM teachers WHERE id = ? AND academy_id = ? LIMIT 1")
      .get(resolvedTeacherId, cleanTargetAcademy);
    if (!tValid) resolvedTeacherId = null;
  }
  if (!resolvedTeacherId) {
    const tDir = sqliteDb
      .prepare(
        "SELECT id FROM teachers WHERE academy_id = ? ORDER BY CASE WHEN role = 'director' THEN 0 ELSE 1 END, created_at ASC LIMIT 1"
      )
      .get(cleanTargetAcademy);
    resolvedTeacherId = tDir?.id || null;
  }

  const nowIso = new Date().toISOString();
  sqliteDb.exec("BEGIN IMMEDIATE");
  try {
    const codeRow = sqliteDb
      .prepare("SELECT * FROM student_transfer_codes WHERE code = ? LIMIT 1")
      .get(cleanCode);
    const stu = codeRow
      ? sqliteDb.prepare("SELECT * FROM users WHERE id = ? AND deleted_at IS NULL LIMIT 1").get(codeRow.student_id)
      : null;
    await validateTransferCodeRecord(codeRow, stu, cleanName);

    if ((stu.account_type || "academy") === "academy" && stu.academy_id === cleanTargetAcademy) {
      throw makeHttpError("이미 현재 학원에 소속된 학생입니다.");
    }

    let nextBookId = stu.current_book_id || "";
    if (nextBookId) {
      const bRow = sqliteDb
        .prepare("SELECT id, academy_id, visibility FROM books WHERE id = ? LIMIT 1")
        .get(nextBookId);
      const accessible =
        bRow &&
        (bRow.visibility === "public" ||
          bRow.visibility === "all_academies" ||
          bRow.academy_id === cleanTargetAcademy);
      if (!accessible) nextBookId = "";
    }

    const nextLoginId = await resolveTransferLoginId(cleanTargetAcademy, stu);

    const useRes = sqliteDb
      .prepare(
        `UPDATE student_transfer_codes
         SET used_at = ?, used_by_actor_id = ?, used_mode = 'academy_transfer'
         WHERE code = ? AND used_at IS NULL`
      )
      .run(nowIso, claimedByTeacherId || cleanTargetAcademy, cleanCode);
    if (useRes.changes !== 1) {
      throw makeHttpError("이미 사용된 이동 코드입니다.");
    }

    sqliteDb
      .prepare(
        `UPDATE users
         SET account_type = 'academy', academy_id = ?, teacher_id = ?, login_id = ?,
             status = 'active', current_book_id = ?
         WHERE id = ?`
      )
      .run(cleanTargetAcademy, resolvedTeacherId, nextLoginId, nextBookId, stu.id);
    sqliteDb
      .prepare("DELETE FROM academy_join_requests WHERE user_id = ? AND status = 'pending'")
      .run(stu.id);
    sqliteDb
      .prepare("DELETE FROM auth_sessions WHERE actor_type = 'student' AND actor_id = ?")
      .run(stu.id);
    sqliteDb.exec("COMMIT");

    return {
      studentId: stu.id,
      studentName: stu.name,
      sourceAcademyId: codeRow.source_academy_id || stu.academy_id || null,
      targetAcademyId: cleanTargetAcademy,
      targetAcademyName: acad.name,
      loginId: nextLoginId
    };
  } catch (err) {
    try {
      sqliteDb.exec("ROLLBACK");
    } catch (_) {}
    throw err;
  }
}

async function claimTransferCodeForFamily({ code, studentName, familyId, ownerUserId }) {
  const cleanCode = String(code || "").trim().toUpperCase();
  const cleanName = String(studentName || "").trim();
  const cleanFamId = String(familyId || "").trim();
  const cleanOwner = String(ownerUserId || "").trim();

  if (!cleanCode || cleanCode.length < 4) throw makeHttpError("이동 코드를 입력해 주세요.");
  if (!cleanName) throw makeHttpError("학생 이름을 입력해 주세요.");
  if (!cleanFamId || !cleanOwner) throw makeHttpError("가족 계정 정보가 필요합니다.");

  const pgPool = getPgPool();
  const sqliteDb = getSqliteDb();
  const nowIso = new Date().toISOString();

  if (pgPool) {
    const client = await pgPool.connect();
    try {
      await client.query("BEGIN");
      const fam = (
        await client.query("SELECT id FROM families WHERE id = $1 AND owner_user_id = $2 LIMIT 1", [
          cleanFamId,
          cleanOwner
        ])
      ).rows[0];
      if (!fam) throw makeHttpError("가족 계정을 찾을 수 없습니다.", 404);

      const cntRes = await client.query(
        "SELECT COUNT(*)::int AS cnt FROM users WHERE family_id = $1 AND deleted_at IS NULL",
        [cleanFamId]
      );
      if ((cntRes.rows[0]?.cnt || 0) >= MAX_FAMILY_PROFILES) {
        throw makeHttpError(`가족 프로필은 최대 ${MAX_FAMILY_PROFILES}명까지 연결할 수 있습니다.`);
      }

      const codeRow = (
        await client.query("SELECT * FROM student_transfer_codes WHERE code = $1 FOR UPDATE", [cleanCode])
      ).rows[0];
      const stu = codeRow
        ? (
            await client.query(
              "SELECT * FROM users WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
              [codeRow.student_id]
            )
          ).rows[0]
        : null;
      await validateTransferCodeRecord(codeRow, stu, cleanName);

      if ((stu.account_type || "academy") !== "academy" || !stu.academy_id) {
        throw makeHttpError("학원 소속 학생만 가족 계정으로 연결할 수 있습니다.");
      }
      if (stu.family_id === cleanFamId) {
        throw makeHttpError("이미 우리 가족 계정에 연결된 학생입니다.");
      }
      if (stu.family_id) {
        throw makeHttpError("이미 다른 가족 계정에 연결된 학생입니다. 기존 가족에서 연결 해제 후 시도해 주세요.");
      }

      const useRes = await client.query(
        `UPDATE student_transfer_codes
         SET used_at = NOW(), used_by_actor_id = $1, used_mode = 'family_link'
         WHERE code = $2 AND used_at IS NULL`,
        [cleanOwner, cleanCode]
      );
      if (useRes.rowCount !== 1) {
        throw makeHttpError("이미 사용된 이동 코드입니다.");
      }

      await client.query("UPDATE users SET family_id = $1 WHERE id = $2", [cleanFamId, stu.id]);
      const updated = (await client.query("SELECT * FROM users WHERE id = $1", [stu.id])).rows[0];
      await client.query("COMMIT");

      return {
        student: formatUserRow(updated, { includeSecrets: false }),
        sourceAcademyId: stu.academy_id
      };
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  sqliteDb.exec("BEGIN IMMEDIATE");
  try {
    const fam = sqliteDb
      .prepare("SELECT id FROM families WHERE id = ? AND owner_user_id = ? LIMIT 1")
      .get(cleanFamId, cleanOwner);
    if (!fam) throw makeHttpError("가족 계정을 찾을 수 없습니다.", 404);

    const cntRow = sqliteDb
      .prepare("SELECT COUNT(*) AS cnt FROM users WHERE family_id = ? AND deleted_at IS NULL")
      .get(cleanFamId);
    if ((cntRow?.cnt || 0) >= MAX_FAMILY_PROFILES) {
      throw makeHttpError(`가족 프로필은 최대 ${MAX_FAMILY_PROFILES}명까지 연결할 수 있습니다.`);
    }

    const codeRow = sqliteDb
      .prepare("SELECT * FROM student_transfer_codes WHERE code = ? LIMIT 1")
      .get(cleanCode);
    const stu = codeRow
      ? sqliteDb.prepare("SELECT * FROM users WHERE id = ? AND deleted_at IS NULL LIMIT 1").get(codeRow.student_id)
      : null;
    await validateTransferCodeRecord(codeRow, stu, cleanName);

    if ((stu.account_type || "academy") !== "academy" || !stu.academy_id) {
      throw makeHttpError("학원 소속 학생만 가족 계정으로 연결할 수 있습니다.");
    }
    if (stu.family_id === cleanFamId) {
      throw makeHttpError("이미 우리 가족 계정에 연결된 학생입니다.");
    }
    if (stu.family_id) {
      throw makeHttpError("이미 다른 가족 계정에 연결된 학생입니다. 기존 가족에서 연결 해제 후 시도해 주세요.");
    }

    const useRes = sqliteDb
      .prepare(
        `UPDATE student_transfer_codes
         SET used_at = ?, used_by_actor_id = ?, used_mode = 'family_link'
         WHERE code = ? AND used_at IS NULL`
      )
      .run(nowIso, cleanOwner, cleanCode);
    if (useRes.changes !== 1) {
      throw makeHttpError("이미 사용된 이동 코드입니다.");
    }

    sqliteDb.prepare("UPDATE users SET family_id = ? WHERE id = ?").run(cleanFamId, stu.id);
    const updated = sqliteDb.prepare("SELECT * FROM users WHERE id = ?").get(stu.id);
    sqliteDb.exec("COMMIT");

    return {
      student: formatUserRow(updated, { includeSecrets: false }),
      sourceAcademyId: stu.academy_id
    };
  } catch (err) {
    try {
      sqliteDb.exec("ROLLBACK");
    } catch (_) {}
    throw err;
  }
}

module.exports = {
  listFamilyProfiles,
  listFamilyPendingJoinRequests,
  setupFamilyForPersonalUser,
  verifyParentUnlock,
  updateFamilySettings,
  addFamilyChild,
  updateFamilyChild,
  removeFamilyChild,
  issueStudentTransferCode,
  claimTransferCodeForAcademy,
  claimTransferCodeForFamily
};
