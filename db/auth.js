/**
 * Authentication, DB-backed sessions, personal member signup, academy applications,
 * student PIN lookup, password resets, academy detach, and self-service deletion.
 */

const crypto = require("node:crypto");
const {
  DEFAULT_ACADEMY_ID,
  getPgPool,
  getSqliteDb,
  hashPassword,
  verifyPassword
} = require("./connection");
const { mapGradeLabelToGroupAndAge, mapLevelToDefaultClasscard } = require("./seeds");
const { getAcademyById, getAcademyRowByJoinCode } = require("./academies");
const { formatUserRow, formatTeacherRow } = require("./users");

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function hashSessionToken(rawToken) {
  return crypto.createHash("sha256").update(String(rawToken || "")).digest("hex");
}

function inferPersonalInitialLevel(age) {
  if (age <= 7) return "Pre-Level";
  if (age <= 9) return "Level 1";
  if (age <= 11) return "Level 3";
  if (age <= 13) return "Level 5";
  return "Level 7";
}

async function isEmailTaken(email, { excludeTeacherId = "", excludeUserId = "" } = {}) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanEmail) return false;
  const pgPool = getPgPool();
  if (pgPool) {
    const tRes = await pgPool.query(
      "SELECT id FROM teachers WHERE LOWER(email) = $1 LIMIT 1",
      [cleanEmail]
    );
    if (tRes.rows.length > 0 && tRes.rows[0].id !== excludeTeacherId) {
      return true;
    }
    const uRes = await pgPool.query(
      "SELECT id FROM users WHERE LOWER(email) = $1 AND deleted_at IS NULL LIMIT 1",
      [cleanEmail]
    );
    if (uRes.rows.length > 0 && uRes.rows[0].id !== excludeUserId) {
      return true;
    }
    return false;
  }

  const sqliteDb = getSqliteDb();
  const t = sqliteDb
    .prepare("SELECT id FROM teachers WHERE LOWER(email) = ? LIMIT 1")
    .get(cleanEmail);
  if (t && t.id !== excludeTeacherId) return true;
  const u = sqliteDb
    .prepare("SELECT id FROM users WHERE LOWER(email) = ? AND deleted_at IS NULL LIMIT 1")
    .get(cleanEmail);
  if (u && u.id !== excludeUserId) return true;
  return false;
}

async function touchLastLogin(actorType, actorId) {
  const cleanId = String(actorId || "").trim();
  if (!cleanId) return;
  const table = actorType === "teacher" ? "teachers" : "users";
  const nowIso = new Date().toISOString();
  try {
    const pgPool = getPgPool();
    if (pgPool) {
      await pgPool.query(`UPDATE ${table} SET last_login_at = NOW() WHERE id = $1`, [cleanId]);
      return;
    }
    getSqliteDb().prepare(`UPDATE ${table} SET last_login_at = ? WHERE id = ?`).run(nowIso, cleanId);
  } catch (_) {
    // non-fatal activity timestamp update
  }
}

async function createSession(actorType, actorId, academyId = null) {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashSessionToken(rawToken);
  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  const cleanAcademyId = academyId ? String(academyId).trim() : null;

  const pgPool = getPgPool();
  if (pgPool) {
    await pgPool.query(
      `INSERT INTO auth_sessions (token_hash, actor_type, actor_id, academy_id, expires_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [tokenHash, actorType, actorId, cleanAcademyId, expiresAt]
    );
    return { token: rawToken, expiresAt };
  }

  getSqliteDb()
    .prepare(
      `INSERT INTO auth_sessions (token_hash, actor_type, actor_id, academy_id, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(tokenHash, actorType, actorId, cleanAcademyId, expiresAt, nowIso);
  return { token: rawToken, expiresAt };
}

async function revokeSession(rawToken) {
  if (!rawToken) return;
  const tokenHash = hashSessionToken(rawToken);
  const pgPool = getPgPool();
  if (pgPool) {
    await pgPool.query("DELETE FROM auth_sessions WHERE token_hash = $1", [tokenHash]);
    return;
  }
  getSqliteDb().prepare("DELETE FROM auth_sessions WHERE token_hash = ?").run(tokenHash);
}

async function revokeSessionsForActor(actorType, actorId) {
  const cleanId = String(actorId || "").trim();
  if (!cleanId) return;
  const pgPool = getPgPool();
  if (pgPool) {
    await pgPool.query(
      "DELETE FROM auth_sessions WHERE actor_type = $1 AND actor_id = $2",
      [actorType, cleanId]
    );
    return;
  }
  getSqliteDb()
    .prepare("DELETE FROM auth_sessions WHERE actor_type = ? AND actor_id = ?")
    .run(actorType, cleanId);
}

async function setSessionActiveProfile(tokenHash, activeProfileUserId) {
  const cleanHash = String(tokenHash || "").trim();
  if (!cleanHash) return;
  const nextProfile = activeProfileUserId ? String(activeProfileUserId).trim() : null;
  const pgPool = getPgPool();
  if (pgPool) {
    await pgPool.query(
      "UPDATE auth_sessions SET active_profile_user_id = $1, parent_unlocked_until = NULL WHERE token_hash = $2",
      [nextProfile, cleanHash]
    );
    return;
  }
  getSqliteDb()
    .prepare("UPDATE auth_sessions SET active_profile_user_id = ?, parent_unlocked_until = NULL WHERE token_hash = ?")
    .run(nextProfile, cleanHash);
}

async function setSessionParentUnlocked(tokenHash, unlockedUntilIsoOrNull) {
  const cleanHash = String(tokenHash || "").trim();
  if (!cleanHash) return;
  const untilVal = unlockedUntilIsoOrNull ? String(unlockedUntilIsoOrNull) : null;
  const pgPool = getPgPool();
  if (pgPool) {
    await pgPool.query(
      "UPDATE auth_sessions SET parent_unlocked_until = $1 WHERE token_hash = $2",
      [untilVal, cleanHash]
    );
    return;
  }
  getSqliteDb()
    .prepare("UPDATE auth_sessions SET parent_unlocked_until = ? WHERE token_hash = ?")
    .run(untilVal, cleanHash);
}

async function setSessionImpersonation(tokenHash, actorTypeOrNull, actorIdOrNull) {
  const cleanHash = String(tokenHash || "").trim();
  if (!cleanHash) return;
  const nextType =
    actorTypeOrNull === "teacher" || actorTypeOrNull === "student" ? actorTypeOrNull : null;
  const nextId = nextType && actorIdOrNull ? String(actorIdOrNull).trim() : null;
  const pgPool = getPgPool();
  if (pgPool) {
    await pgPool.query(
      `UPDATE auth_sessions
       SET impersonate_actor_type = $1,
           impersonate_actor_id = $2,
           active_profile_user_id = NULL,
           parent_unlocked_until = NULL
       WHERE token_hash = $3`,
      [nextType, nextId, cleanHash]
    );
    return;
  }
  getSqliteDb()
    .prepare(
      `UPDATE auth_sessions
       SET impersonate_actor_type = ?,
           impersonate_actor_id = ?,
           active_profile_user_id = NULL,
           parent_unlocked_until = NULL
       WHERE token_hash = ?`
    )
    .run(nextType, nextId, cleanHash);
}

async function resolveTeacherContextById(pgPool, tokenHash, teacherId) {
  const tRow = pgPool
    ? (await pgPool.query("SELECT * FROM teachers WHERE id = $1 LIMIT 1", [teacherId])).rows[0]
    : getSqliteDb().prepare("SELECT * FROM teachers WHERE id = ? LIMIT 1").get(teacherId);
  if (!tRow) return null;

  const teacher = formatTeacherRow(tRow);
  const academy = await getAcademyById(teacher.academy_id || DEFAULT_ACADEMY_ID);
  if (!teacher.is_super_admin && (!academy || academy.status !== "active")) {
    return null;
  }
  return {
    tokenHash,
    actorType: "teacher",
    actorId: teacher.id,
    academyId: academy?.id || teacher.academy_id || DEFAULT_ACADEMY_ID,
    academy,
    isSuperAdmin: teacher.is_super_admin,
    teacher
  };
}

async function resolveStudentContextById(pgPool, tokenHash, sessionRow, studentId) {
  const baseUserRow = pgPool
    ? (
        await pgPool.query(
          "SELECT * FROM users WHERE id = $1 AND deleted_at IS NULL LIMIT 1",
          [studentId]
        )
      ).rows[0]
    : getSqliteDb()
        .prepare("SELECT * FROM users WHERE id = ? AND deleted_at IS NULL LIMIT 1")
        .get(studentId);
  if (!baseUserRow) return null;
  if ((baseUserRow.status || "active") !== "active") {
    return null;
  }

  const familyRow = pgPool
    ? (
        await pgPool.query(
          "SELECT * FROM families WHERE owner_user_id = $1 LIMIT 1",
          [baseUserRow.id]
        )
      ).rows[0]
    : getSqliteDb()
        .prepare("SELECT * FROM families WHERE owner_user_id = ? LIMIT 1")
        .get(baseUserRow.id);

  if (!familyRow) {
    const accountType = baseUserRow.account_type || "academy";
    let academy = null;
    if (accountType === "academy") {
      academy = baseUserRow.academy_id ? await getAcademyById(baseUserRow.academy_id) : null;
      if (!academy || academy.status !== "active") {
        return null;
      }
    }
    return {
      tokenHash,
      actorType: "student",
      sessionActorId: baseUserRow.id,
      sessionActorEmail: baseUserRow.email || null,
      sessionActorName: baseUserRow.name || null,
      actorId: baseUserRow.id,
      academyId: academy ? academy.id : null,
      academy,
      isSuperAdmin: false,
      family: null,
      familyAcademyIds: [],
      user: formatUserRow(baseUserRow, { includeSecrets: false })
    };
  }

  let effectiveUserRow = baseUserRow;
  const requestedProfileId = sessionRow.active_profile_user_id
    ? String(sessionRow.active_profile_user_id).trim()
    : "";
  if (requestedProfileId && requestedProfileId !== baseUserRow.id) {
    const childRow = pgPool
      ? (
          await pgPool.query(
            "SELECT * FROM users WHERE id = $1 AND family_id = $2 AND deleted_at IS NULL LIMIT 1",
            [requestedProfileId, familyRow.id]
          )
        ).rows[0]
      : getSqliteDb()
          .prepare("SELECT * FROM users WHERE id = ? AND family_id = ? AND deleted_at IS NULL LIMIT 1")
          .get(requestedProfileId, familyRow.id);
    if (childRow && (childRow.status || "active") === "active") {
      effectiveUserRow = childRow;
    }
  }

  let academy = null;
  if ((effectiveUserRow.account_type || "academy") === "academy" && effectiveUserRow.academy_id) {
    const candAcademy = await getAcademyById(effectiveUserRow.academy_id);
    if (candAcademy && candAcademy.status === "active") {
      academy = candAcademy;
    }
  }

  const unlockMs = sessionRow.parent_unlocked_until
    ? new Date(sessionRow.parent_unlocked_until).getTime()
    : 0;
  const isUnlocked = Number.isFinite(unlockMs) && unlockMs > Date.now();

  let familyAcademyIds = [];
  if (isUnlocked) {
    if (pgPool) {
      const faRes = await pgPool.query(
        `SELECT DISTINCT u.academy_id
         FROM users u
         JOIN academies a ON a.id = u.academy_id
         WHERE u.family_id = $1 AND u.account_type = 'academy' AND u.deleted_at IS NULL AND a.status = 'active'`,
        [familyRow.id]
      );
      familyAcademyIds = faRes.rows.map((r) => r.academy_id).filter(Boolean);
    } else {
      const faRows = getSqliteDb()
        .prepare(
          `SELECT DISTINCT u.academy_id
           FROM users u
           JOIN academies a ON a.id = u.academy_id
           WHERE u.family_id = ? AND u.account_type = 'academy' AND u.deleted_at IS NULL AND a.status = 'active'`
        )
        .all(familyRow.id);
      familyAcademyIds = faRows.map((r) => r.academy_id).filter(Boolean);
    }
  }

  return {
    tokenHash,
    actorType: "student",
    sessionActorId: baseUserRow.id,
    sessionActorEmail: baseUserRow.email || null,
    sessionActorName: baseUserRow.name || null,
    actorId: effectiveUserRow.id,
    academyId: academy ? academy.id : null,
    academy,
    isSuperAdmin: false,
    family: {
      id: familyRow.id,
      ownerUserId: familyRow.owner_user_id,
      familyName: familyRow.family_name || `${baseUserRow.name} 가족`,
      activeProfileUserId: effectiveUserRow.id,
      isOwnerSession: true,
      isOwnerProfile: effectiveUserRow.id === familyRow.owner_user_id,
      isUnlocked,
      unlockedUntil: isUnlocked ? new Date(unlockMs).toISOString() : null
    },
    familyAcademyIds,
    user: formatUserRow(effectiveUserRow, { includeSecrets: false })
  };
}

async function getSessionContext(rawToken) {
  const cleanToken = String(rawToken || "").trim();
  if (!cleanToken) return null;
  const tokenHash = hashSessionToken(cleanToken);
  const pgPool = getPgPool();

  let sessionRow = null;
  if (pgPool) {
    const res = await pgPool.query("SELECT * FROM auth_sessions WHERE token_hash = $1 LIMIT 1", [tokenHash]);
    sessionRow = res.rows[0] || null;
  } else {
    sessionRow =
      getSqliteDb().prepare("SELECT * FROM auth_sessions WHERE token_hash = ? LIMIT 1").get(tokenHash) || null;
  }
  if (!sessionRow) return null;

  const expiresMs = new Date(sessionRow.expires_at).getTime();
  if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
    await revokeSession(cleanToken).catch(() => {});
    return null;
  }

  if (sessionRow.actor_type === "teacher") {
    const baseCtx = await resolveTeacherContextById(pgPool, tokenHash, sessionRow.actor_id);
    if (!baseCtx) return null;

    if (
      baseCtx.isSuperAdmin &&
      (sessionRow.impersonate_actor_type === "teacher" || sessionRow.impersonate_actor_type === "student") &&
      sessionRow.impersonate_actor_id
    ) {
      const impType = sessionRow.impersonate_actor_type;
      const impId = String(sessionRow.impersonate_actor_id).trim();
      const targetCtx =
        impType === "teacher"
          ? await resolveTeacherContextById(pgPool, tokenHash, impId)
          : await resolveStudentContextById(pgPool, tokenHash, sessionRow, impId);

      if (targetCtx) {
        const targetLabel =
          impType === "teacher"
            ? `${targetCtx.teacher?.name || "선생님"} (${targetCtx.academy?.name || "체험 학원"})`
            : targetCtx.family
              ? `${targetCtx.family.familyName} (활성: ${targetCtx.user?.name || "프로필"})`
              : `${targetCtx.user?.name || "체험 학생"}`;
        return {
          ...targetCtx,
          isSuperAdmin: false,
          impersonation: {
            active: true,
            realAdminId: baseCtx.teacher.id,
            realAdminName: baseCtx.teacher.name,
            realAdminEmail: baseCtx.teacher.email || null,
            targetType: impType,
            targetId: impId,
            targetLabel
          }
        };
      }
      // Fallback: clear stale impersonation pointer
      await setSessionImpersonation(tokenHash, null, null).catch(() => {});
    }

    return {
      ...baseCtx,
      impersonation: null
    };
  }

  if (sessionRow.actor_type === "student") {
    const stuCtx = await resolveStudentContextById(pgPool, tokenHash, sessionRow, sessionRow.actor_id);
    if (!stuCtx) return null;
    return {
      ...stuCtx,
      impersonation: null
    };
  }

  return null;
}

async function verifyEmailLogin(email, password) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  const rawPw = String(password || "").trim();
  if (!cleanEmail || !rawPw) {
    return { ok: false, error: "이메일과 비밀번호를 입력해 주세요." };
  }

  const pgPool = getPgPool();
  const tRow = pgPool
    ? (await pgPool.query("SELECT * FROM teachers WHERE LOWER(email) = $1 LIMIT 1", [cleanEmail])).rows[0]
    : getSqliteDb().prepare("SELECT * FROM teachers WHERE LOWER(email) = ? LIMIT 1").get(cleanEmail);

  if (tRow) {
    const check = verifyPassword(rawPw, tRow.password_hash);
    if (!check.ok) {
      return { ok: false, error: "이메일 또는 비밀번호가 올바르지 않습니다." };
    }
    if (check.needsUpgrade) {
      const upgraded = hashPassword(rawPw);
      if (pgPool) {
        await pgPool.query("UPDATE teachers SET password_hash = $1 WHERE id = $2", [upgraded, tRow.id]);
      } else {
        getSqliteDb().prepare("UPDATE teachers SET password_hash = ? WHERE id = ?").run(upgraded, tRow.id);
      }
    }
    const teacher = formatTeacherRow(tRow);
    const academy = await getAcademyById(teacher.academy_id || DEFAULT_ACADEMY_ID);
    if (!teacher.is_super_admin) {
      if (!academy || academy.status === "pending") {
        return { ok: false, error: "학원 개설 승인 대기 중입니다." };
      }
      if (academy.status !== "active") {
        return { ok: false, error: "이용이 중지된 학원입니다." };
      }
    }
    await touchLastLogin("teacher", tRow.id);
    return {
      ok: true,
      actorType: "teacher",
      academyId: academy?.id || teacher.academy_id || DEFAULT_ACADEMY_ID,
      teacher
    };
  }

  const uRow = pgPool
    ? (
        await pgPool.query(
          "SELECT * FROM users WHERE LOWER(email) = $1 AND deleted_at IS NULL AND password_hash IS NOT NULL LIMIT 1",
          [cleanEmail]
        )
      ).rows[0]
    : getSqliteDb()
        .prepare("SELECT * FROM users WHERE LOWER(email) = ? AND deleted_at IS NULL AND password_hash IS NOT NULL LIMIT 1")
        .get(cleanEmail);

  if (!uRow) {
    return { ok: false, error: "이메일 또는 비밀번호가 올바르지 않습니다." };
  }

  const uCheck = verifyPassword(rawPw, uRow.password_hash);
  if (!uCheck.ok) {
    return { ok: false, error: "이메일 또는 비밀번호가 올바르지 않습니다." };
  }
  if (uCheck.needsUpgrade) {
    const upgraded = hashPassword(rawPw);
    if (pgPool) {
      await pgPool.query("UPDATE users SET password_hash = $1 WHERE id = $2", [upgraded, uRow.id]);
    } else {
      getSqliteDb().prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(upgraded, uRow.id);
    }
  }

  const studentStatus = uRow.status || "active";
  if (studentStatus === "pending") {
    return { ok: false, error: "관리자 승인 대기 중입니다." };
  }
  if (studentStatus === "suspended") {
    return { ok: false, error: "이용이 정지된 계정입니다." };
  }
  if (studentStatus !== "active") {
    return { ok: false, error: "가입이 반려된 계정입니다." };
  }

  const accountType = uRow.account_type || "academy";
  if (accountType === "academy") {
    const academy = uRow.academy_id ? await getAcademyById(uRow.academy_id) : null;
    if (!academy || academy.status !== "active") {
      return { ok: false, error: "소속 학원이 현재 이용할 수 없는 상태입니다." };
    }
  }

  await touchLastLogin("student", uRow.id);
  return {
    ok: true,
    actorType: "student",
    academyId: accountType === "academy" ? uRow.academy_id : null,
    user: formatUserRow(uRow, { includeSecrets: false })
  };
}

async function verifyAcademyStudentPinLogin(academyCode, identifier, pinCode) {
  const code = String(academyCode || "").trim().toUpperCase();
  const ident = String(identifier || "").trim();
  const pin = String(pinCode || "").trim();
  if (!code || !ident || !pin) {
    return { ok: false, error: "학원 코드, 이름(또는 아이디), 출석번호를 모두 입력해 주세요." };
  }

  const acad = await getAcademyRowByJoinCode(code);
  if (!acad) {
    return { ok: false, error: "학원 코드를 다시 확인해 주세요." };
  }
  if (acad.status !== "active") {
    return { ok: false, error: "현재 이용할 수 없는 학원입니다." };
  }

  const pgPool = getPgPool();
  let matchedRows = [];
  if (pgPool) {
    const byLoginId = await pgPool.query(
      "SELECT * FROM users WHERE academy_id = $1 AND deleted_at IS NULL AND LOWER(login_id) = LOWER($2)",
      [acad.id, ident]
    );
    matchedRows = byLoginId.rows;
    if (matchedRows.length === 0) {
      const byName = await pgPool.query(
        "SELECT * FROM users WHERE academy_id = $1 AND deleted_at IS NULL AND TRIM(name) = TRIM($2)",
        [acad.id, ident]
      );
      matchedRows = byName.rows;
    }
  } else {
    const sqliteDb = getSqliteDb();
    matchedRows = sqliteDb
      .prepare("SELECT * FROM users WHERE academy_id = ? AND deleted_at IS NULL AND LOWER(login_id) = LOWER(?)")
      .all(acad.id, ident);
    if (matchedRows.length === 0) {
      matchedRows = sqliteDb
        .prepare("SELECT * FROM users WHERE academy_id = ? AND deleted_at IS NULL AND TRIM(name) = TRIM(?)")
        .all(acad.id, ident);
    }
  }

  if (matchedRows.length === 0) {
    return { ok: false, error: "등록된 학생을 찾을 수 없습니다. 이름 또는 로그인 아이디를 확인해 주세요." };
  }
  if (matchedRows.length > 1) {
    return { ok: false, error: "동명이인이 있습니다. 선생님이 알려준 로그인 아이디를 입력해 주세요." };
  }

  const studentRow = matchedRows[0];
  if ((studentRow.status || "active") !== "active") {
    return { ok: false, error: "이용이 정지되었거나 대기 중인 계정입니다." };
  }
  if (String(studentRow.pin_code || "").trim() !== pin) {
    return { ok: false, error: "출석번호 4자리가 일치하지 않습니다." };
  }

  await touchLastLogin("student", studentRow.id);
  return {
    ok: true,
    actorType: "student",
    academyId: acad.id,
    user: formatUserRow(studentRow, { includeSecrets: false })
  };
}

async function registerPersonalStudent(
  { name, email, password, grade_label, isFamily = false, parentPin, familyName, childName, childGradeLabel },
  options = {}
) {
  const autoApprove = options.autoApprove !== undefined ? Boolean(options.autoApprove) : false;
  const initialStatus = autoApprove ? "active" : "pending";
  const nowIso = new Date().toISOString();
  const cleanName = String(name || "").trim().slice(0, 30);
  const cleanEmail = String(email || "").trim().toLowerCase().slice(0, 140);
  const rawPw = String(password || "").trim();
  const gradeLabel = String(grade_label || "초등 2학년").trim().slice(0, 40);
  const createFamily = Boolean(isFamily);
  const cleanPin = String(parentPin || "").trim();
  const cleanFamilyName = String(familyName || "").trim().slice(0, 80);
  const cleanChildName = String(childName || "").trim().slice(0, 30);
  const cleanChildGrade = String(childGradeLabel || "초등 2학년").trim().slice(0, 40);

  if (!cleanName) throw new Error("이름을 입력해 주세요.");
  if (!EMAIL_REGEX.test(cleanEmail)) throw new Error("올바른 이메일 주소를 입력해 주세요.");
  if (rawPw.length < 6) throw new Error("비밀번호는 최소 6자 이상이어야 합니다.");
  if (createFamily && !/^\d{4}$/.test(cleanPin)) {
    throw new Error("보호자 PIN은 숫자 4자리로 입력해 주세요.");
  }
  if (await isEmailTaken(cleanEmail)) {
    throw new Error("이미 사용 중인 이메일입니다.");
  }

  const { grade_group, age } = mapGradeLabelToGroupAndAge(gradeLabel);
  const level = inferPersonalInitialLevel(age);
  const classcard_level = mapLevelToDefaultClasscard(level);
  const alphabetEnabled = age <= 7;
  const pwHash = hashPassword(rawPw);
  const id = `stu_${Date.now().toString(36)}_${crypto.randomBytes(2).toString("hex")}`;
  const familyId = createFamily
    ? `fam_${Date.now().toString(36)}_${crypto.randomBytes(2).toString("hex")}`
    : null;
  const pinHash = createFamily ? hashPassword(cleanPin) : null;
  const resolvedFamilyName = cleanFamilyName || `${cleanName} 가족`;

  const childMeta = createFamily && cleanChildName ? (() => {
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
  })() : null;

  const pgPool = getPgPool();
  if (pgPool) {
    const pubBookRes = await pgPool.query("SELECT id FROM books WHERE visibility = 'public' LIMIT 1");
    const firstPublicBookId = pubBookRes.rows[0]?.id || "";
    const client = await pgPool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `INSERT INTO users (
           id, name, grade_label, grade_group, age, level, current_book_id,
           pin_code, teacher_id, classcard_level, alphabet_enabled,
           progress_w1, progress_w2, progress_w3, progress_w4,
           audio_w1_url, audio_w4_url, w1_wpm, w4_wpm, w1_accuracy, w4_accuracy,
           strengths_json, weaknesses_json, daily_study_dates_json,
           account_type, academy_id, email, password_hash, auth_provider,
           family_id, status, created_at, last_login_at
         ) VALUES (
           $1,$2,$3,$4,$5,$6,$7,
           '0000',NULL,$8,$9,
           0,0,0,0,
           '','',36,90,65,95,
           '[]'::jsonb,'[]'::jsonb,'{}'::jsonb,
           'personal',NULL,$10,$11,'local',
           $12,$13, NOW(), $14
         )`,
        [
          id,
          cleanName,
          gradeLabel,
          grade_group,
          age,
          level,
          firstPublicBookId,
          classcard_level,
          alphabetEnabled,
          cleanEmail,
          pwHash,
          familyId,
          initialStatus,
          autoApprove ? nowIso : null
        ]
      );
      if (familyId) {
        await client.query(
          `INSERT INTO families (id, owner_user_id, parent_pin_hash, family_name, created_at, updated_at)
           VALUES ($1, $2, $3, $4, NOW(), NOW())`,
          [familyId, id, pinHash, resolvedFamilyName]
        );
        if (childMeta) {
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
              firstPublicBookId,
              childMeta.classcard_level,
              childMeta.alphabetEnabled,
              familyId
            ]
          );
        }
      }
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
    const { rows } = await pgPool.query("SELECT * FROM users WHERE id = $1", [id]);
    return formatUserRow(rows[0], { includeSecrets: false });
  }

  const sqliteDb = getSqliteDb();
  const pubBook = sqliteDb.prepare("SELECT id FROM books WHERE visibility = 'public' LIMIT 1").get();
  const firstPublicBookId = pubBook?.id || "";
  sqliteDb.exec("BEGIN");
  try {
    sqliteDb
      .prepare(
        `INSERT INTO users (
           id, name, grade_label, grade_group, age, level, current_book_id,
           pin_code, teacher_id, classcard_level, alphabet_enabled,
           progress_w1, progress_w2, progress_w3, progress_w4,
           audio_w1_url, audio_w4_url, w1_wpm, w4_wpm, w1_accuracy, w4_accuracy,
           strengths_json, weaknesses_json, daily_study_dates_json,
           account_type, academy_id, email, password_hash, auth_provider,
           family_id, status, created_at, last_login_at
         ) VALUES (
           ?, ?, ?, ?, ?, ?, ?,
           '0000', NULL, ?, ?,
           0, 0, 0, 0,
           '', '', 36, 90, 65, 95,
           '[]', '[]', '{}',
           'personal', NULL, ?, ?, 'local',
           ?, ?, ?, ?
         )`
      )
      .run(
        id,
        cleanName,
        gradeLabel,
        grade_group,
        age,
        level,
        firstPublicBookId,
        classcard_level,
        alphabetEnabled ? 1 : 0,
        cleanEmail,
        pwHash,
        familyId,
        initialStatus,
        nowIso,
        autoApprove ? nowIso : null
      );
    if (familyId) {
      sqliteDb
        .prepare(
          `INSERT INTO families (id, owner_user_id, parent_pin_hash, family_name, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(familyId, id, pinHash, resolvedFamilyName, nowIso, nowIso);
      if (childMeta) {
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
            firstPublicBookId,
            childMeta.classcard_level,
            childMeta.alphabetEnabled ? 1 : 0,
            familyId,
            nowIso
          );
      }
    }
    sqliteDb.exec("COMMIT");
  } catch (err) {
    try {
      sqliteDb.exec("ROLLBACK");
    } catch (_) {}
    throw err;
  }
  const created = sqliteDb.prepare("SELECT * FROM users WHERE id = ?").get(id);
  return formatUserRow(created, { includeSecrets: false });
}

async function applyAcademy({ academyName, directorName, email, password }) {
  const cleanAcademyName = String(academyName || "").trim().slice(0, 80);
  const cleanDirectorName = String(directorName || "").trim().slice(0, 40);
  const cleanEmail = String(email || "").trim().toLowerCase().slice(0, 140);
  const rawPw = String(password || "").trim();

  if (!cleanAcademyName) throw new Error("학원명을 입력해 주세요.");
  if (!cleanDirectorName) throw new Error("원장님 성함을 입력해 주세요.");
  if (!EMAIL_REGEX.test(cleanEmail)) throw new Error("올바른 이메일 주소를 입력해 주세요.");
  if (rawPw.length < 6) throw new Error("비밀번호는 최소 6자 이상이어야 합니다.");
  if (await isEmailTaken(cleanEmail)) {
    throw new Error("이미 사용 중인 이메일입니다.");
  }

  const academyId = `acad_${Date.now().toString(36)}_${crypto.randomBytes(2).toString("hex")}`;
  const teacherId = `tch_${Date.now().toString(36)}_${crypto.randomBytes(2).toString("hex")}`;
  const pwHash = hashPassword(rawPw);
  const nowIso = new Date().toISOString();

  const pgPool = getPgPool();
  if (pgPool) {
    const client = await pgPool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `INSERT INTO academies (id, name, join_code, status, ai_generation_enabled, created_at)
         VALUES ($1, $2, NULL, 'pending', FALSE, NOW())`,
        [academyId, cleanAcademyName]
      );
      await client.query(
        `INSERT INTO teachers (id, name, role, title_label, email, password_hash, academy_id, is_super_admin)
         VALUES ($1, $2, 'director', '원장', $3, $4, $5, FALSE)`,
        [teacherId, cleanDirectorName, cleanEmail, pwHash, academyId]
      );
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
    return { academyId, status: "pending" };
  }

  const sqliteDb = getSqliteDb();
  sqliteDb.exec("BEGIN");
  try {
    sqliteDb
      .prepare(
        `INSERT INTO academies (id, name, join_code, status, ai_generation_enabled, created_at)
         VALUES (?, ?, NULL, 'pending', 0, ?)`
      )
      .run(academyId, cleanAcademyName, nowIso);
    sqliteDb
      .prepare(
        `INSERT INTO teachers (id, name, role, title_label, email, password_hash, academy_id, is_super_admin, created_at)
         VALUES (?, ?, 'director', '원장', ?, ?, ?, 0, ?)`
      )
      .run(teacherId, cleanDirectorName, cleanEmail, pwHash, academyId, nowIso);
    sqliteDb.exec("COMMIT");
  } catch (err) {
    sqliteDb.exec("ROLLBACK");
    throw err;
  }
  return { academyId, status: "pending" };
}

async function updatePersonalSelfSettings(userId, payload = {}) {
  const cleanUid = String(userId || "").trim();
  if (!cleanUid) throw new Error("사용자 ID가 필요합니다.");

  const pgPool = getPgPool();
  if (pgPool) {
    const uRes = await pgPool.query(
      "SELECT * FROM users WHERE id = $1 AND deleted_at IS NULL LIMIT 1",
      [cleanUid]
    );
    const prev = uRes.rows[0];
    if (!prev) throw new Error("사용자를 찾을 수 없습니다.");
    if ((prev.account_type || "academy") !== "personal") {
      throw new Error("개인 회원만 직접 설정을 변경할 수 있습니다.");
    }

    const nextName = payload.name !== undefined ? String(payload.name || "").trim().slice(0, 30) : prev.name;
    if (!nextName) throw new Error("이름을 입력해 주세요.");

    const nextGrade =
      payload.grade_label !== undefined
        ? String(payload.grade_label || "").trim().slice(0, 40)
        : prev.grade_label;
    const { grade_group, age } =
      payload.grade_label !== undefined
        ? mapGradeLabelToGroupAndAge(nextGrade)
        : { grade_group: prev.grade_group, age: prev.age };

    const nextAlphabet =
      payload.alphabet_enabled !== undefined
        ? Boolean(payload.alphabet_enabled)
        : Boolean(prev.alphabet_enabled);

    let nextBookId = prev.current_book_id || "";
    if (payload.current_book_id !== undefined) {
      const requestedBook = String(payload.current_book_id || "").trim();
      if (requestedBook) {
        const bRes = await pgPool.query(
          "SELECT id FROM books WHERE id = $1 AND visibility = 'public' LIMIT 1",
          [requestedBook]
        );
        if (bRes.rows.length === 0) {
          throw new Error("공개된 원서만 선택할 수 있습니다.");
        }
        nextBookId = requestedBook;
      } else {
        nextBookId = "";
      }
    }

    await pgPool.query(
      `UPDATE users
       SET name = $1, grade_label = $2, grade_group = $3, age = $4,
           alphabet_enabled = $5, current_book_id = $6
       WHERE id = $7`,
      [nextName, nextGrade, grade_group, age, nextAlphabet, nextBookId, cleanUid]
    );
    const { rows } = await pgPool.query("SELECT * FROM users WHERE id = $1", [cleanUid]);
    return formatUserRow(rows[0], { includeSecrets: false });
  }

  const sqliteDb = getSqliteDb();
  const prev = sqliteDb
    .prepare("SELECT * FROM users WHERE id = ? AND deleted_at IS NULL LIMIT 1")
    .get(cleanUid);
  if (!prev) throw new Error("사용자를 찾을 수 없습니다.");
  if ((prev.account_type || "academy") !== "personal") {
    throw new Error("개인 회원만 직접 설정을 변경할 수 있습니다.");
  }

  const nextName = payload.name !== undefined ? String(payload.name || "").trim().slice(0, 30) : prev.name;
  if (!nextName) throw new Error("이름을 입력해 주세요.");

  const nextGrade =
    payload.grade_label !== undefined
      ? String(payload.grade_label || "").trim().slice(0, 40)
      : prev.grade_label;
  const { grade_group, age } =
    payload.grade_label !== undefined
      ? mapGradeLabelToGroupAndAge(nextGrade)
      : { grade_group: prev.grade_group, age: prev.age };

  const nextAlphabetInt =
    payload.alphabet_enabled !== undefined
      ? (payload.alphabet_enabled ? 1 : 0)
      : (prev.alphabet_enabled ? 1 : 0);

  let nextBookId = prev.current_book_id || "";
  if (payload.current_book_id !== undefined) {
    const requestedBook = String(payload.current_book_id || "").trim();
    if (requestedBook) {
      const b = sqliteDb
        .prepare("SELECT id FROM books WHERE id = ? AND visibility = 'public' LIMIT 1")
        .get(requestedBook);
      if (!b) throw new Error("공개된 원서만 선택할 수 있습니다.");
      nextBookId = requestedBook;
    } else {
      nextBookId = "";
    }
  }

  sqliteDb
    .prepare(
      `UPDATE users
       SET name = ?, grade_label = ?, grade_group = ?, age = ?,
           alphabet_enabled = ?, current_book_id = ?
       WHERE id = ?`
    )
    .run(nextName, nextGrade, grade_group, age, nextAlphabetInt, nextBookId, cleanUid);
  const updated = sqliteDb.prepare("SELECT * FROM users WHERE id = ?").get(cleanUid);
  return formatUserRow(updated, { includeSecrets: false });
}

async function changeOwnPassword(actorType, actorId, currentPassword, newPassword) {
  const curPw = String(currentPassword || "").trim();
  const nextPw = String(newPassword || "").trim();
  if (!curPw) throw new Error("현재 비밀번호를 입력해 주세요.");
  if (nextPw.length < 6) throw new Error("새 비밀번호는 최소 6자 이상이어야 합니다.");

  const pgPool = getPgPool();
  const table = actorType === "teacher" ? "teachers" : "users";
  const row = pgPool
    ? (
        await pgPool.query(
          actorType === "teacher"
            ? "SELECT * FROM teachers WHERE id = $1 LIMIT 1"
            : "SELECT * FROM users WHERE id = $1 AND deleted_at IS NULL LIMIT 1",
          [actorId]
        )
      ).rows[0]
    : getSqliteDb()
        .prepare(
          actorType === "teacher"
            ? "SELECT * FROM teachers WHERE id = ? LIMIT 1"
            : "SELECT * FROM users WHERE id = ? AND deleted_at IS NULL LIMIT 1"
        )
        .get(actorId);

  if (!row || !row.password_hash) {
    throw new Error("비밀번호를 변경할 수 없는 계정입니다.");
  }
  const check = verifyPassword(curPw, row.password_hash);
  if (!check.ok) {
    throw new Error("현재 비밀번호가 일치하지 않습니다.");
  }
  const nextHash = hashPassword(nextPw);
  if (pgPool) {
    await pgPool.query(`UPDATE ${table} SET password_hash = $1 WHERE id = $2`, [nextHash, actorId]);
  } else {
    getSqliteDb().prepare(`UPDATE ${table} SET password_hash = ? WHERE id = ?`).run(nextHash, actorId);
  }
}

async function detachStudentFromAcademy(userId, academyId, { isSuperAdmin = false } = {}) {
  const cleanUid = String(userId || "").trim();
  if (!cleanUid) throw new Error("학생 ID가 필요합니다.");
  const pgPool = getPgPool();

  if (pgPool) {
    const r = await pgPool.query(
      "SELECT id, academy_id, account_type, current_book_id FROM users WHERE id = $1 AND deleted_at IS NULL LIMIT 1",
      [cleanUid]
    );
    const prev = r.rows[0];
    if (!prev) throw new Error("학생을 찾을 수 없습니다.");
    if (!isSuperAdmin && prev.academy_id !== academyId) {
      const err = new Error("소속 학원 학생만 퇴원 처리할 수 있습니다.");
      err.statusCode = 403;
      throw err;
    }
    let nextBookId = prev.current_book_id || "";
    if (nextBookId) {
      const bRes = await pgPool.query("SELECT visibility FROM books WHERE id = $1 LIMIT 1", [nextBookId]);
      if (!bRes.rows[0] || bRes.rows[0].visibility !== "public") {
        nextBookId = "";
      }
    }
    await pgPool.query(
      `UPDATE users
       SET account_type = 'personal', academy_id = NULL, teacher_id = NULL, login_id = NULL, current_book_id = $1
       WHERE id = $2`,
      [nextBookId, cleanUid]
    );
    await revokeSessionsForActor("student", cleanUid);
    return { detachedId: cleanUid };
  }

  const sqliteDb = getSqliteDb();
  const prev = sqliteDb
    .prepare("SELECT id, academy_id, account_type, current_book_id FROM users WHERE id = ? AND deleted_at IS NULL LIMIT 1")
    .get(cleanUid);
  if (!prev) throw new Error("학생을 찾을 수 없습니다.");
  if (!isSuperAdmin && prev.academy_id !== academyId) {
    const err = new Error("소속 학원 학생만 퇴원 처리할 수 있습니다.");
    err.statusCode = 403;
    throw err;
  }
  let nextBookId = prev.current_book_id || "";
  if (nextBookId) {
    const bRow = sqliteDb.prepare("SELECT visibility FROM books WHERE id = ? LIMIT 1").get(nextBookId);
    if (!bRow || bRow.visibility !== "public") {
      nextBookId = "";
    }
  }
  sqliteDb
    .prepare(
      `UPDATE users
       SET account_type = 'personal', academy_id = NULL, teacher_id = NULL, login_id = NULL, current_book_id = ?
       WHERE id = ?`
    )
    .run(nextBookId, cleanUid);
  await revokeSessionsForActor("student", cleanUid);
  return { detachedId: cleanUid };
}

async function deletePersonalAccount(userId, password) {
  const cleanUid = String(userId || "").trim();
  const rawPw = String(password || "").trim();
  if (!cleanUid) throw new Error("사용자 ID가 필요합니다.");

  const pgPool = getPgPool();
  const row = pgPool
    ? (
        await pgPool.query(
          "SELECT * FROM users WHERE id = $1 AND deleted_at IS NULL LIMIT 1",
          [cleanUid]
        )
      ).rows[0]
    : getSqliteDb()
        .prepare("SELECT * FROM users WHERE id = ? AND deleted_at IS NULL LIMIT 1")
        .get(cleanUid);

  if (!row) throw new Error("계정을 찾을 수 없습니다.");
  if ((row.account_type || "academy") !== "personal") {
    throw new Error("개인 회원만 직접 탈퇴할 수 있습니다. 학원 원생은 선생님에게 문의해 주세요.");
  }
  if (row.password_hash) {
    const check = verifyPassword(rawPw, row.password_hash);
    if (!check.ok) {
      throw new Error("비밀번호가 일치하지 않습니다.");
    }
  }

  const nowIso = new Date().toISOString();
  if (pgPool) {
    const fam = (await pgPool.query("SELECT id FROM families WHERE owner_user_id = $1 LIMIT 1", [cleanUid])).rows[0];
    if (fam) {
      const pChildren = (
        await pgPool.query(
          "SELECT id FROM users WHERE family_id = $1 AND id != $2 AND account_type = 'personal' AND deleted_at IS NULL",
          [fam.id, cleanUid]
        )
      ).rows;
      for (const ch of pChildren) {
        await pgPool.query(
          `UPDATE users
           SET deleted_at = NOW(), email = NULL, password_hash = NULL, login_id = NULL,
               provider_uid = NULL, name = '탈퇴한 회원', pin_code = '0000',
               academy_id = NULL, teacher_id = NULL, family_id = NULL
           WHERE id = $1`,
          [ch.id]
        );
        await pgPool.query("DELETE FROM academy_join_requests WHERE user_id = $1", [ch.id]);
        await revokeSessionsForActor("student", ch.id);
      }
      await pgPool.query(
        "UPDATE users SET family_id = NULL WHERE family_id = $1 AND account_type = 'academy' AND deleted_at IS NULL",
        [fam.id]
      );
      await pgPool.query("DELETE FROM families WHERE id = $1", [fam.id]);
    }
    await pgPool.query(
      `UPDATE users
       SET deleted_at = NOW(), email = NULL, password_hash = NULL, login_id = NULL,
           provider_uid = NULL, name = '탈퇴한 회원', pin_code = '0000',
           academy_id = NULL, teacher_id = NULL, family_id = NULL
       WHERE id = $1`,
      [cleanUid]
    );
    await pgPool.query("DELETE FROM academy_join_requests WHERE user_id = $1", [cleanUid]);
    await revokeSessionsForActor("student", cleanUid);
    return { deletedId: cleanUid };
  }

  const sqliteDb = getSqliteDb();
  const fam = sqliteDb.prepare("SELECT id FROM families WHERE owner_user_id = ? LIMIT 1").get(cleanUid);
  if (fam) {
    const pChildren = sqliteDb
      .prepare("SELECT id FROM users WHERE family_id = ? AND id != ? AND account_type = 'personal' AND deleted_at IS NULL")
      .all(fam.id, cleanUid);
    for (const ch of pChildren) {
      sqliteDb
        .prepare(
          `UPDATE users
           SET deleted_at = ?, email = NULL, password_hash = NULL, login_id = NULL,
               provider_uid = NULL, name = '탈퇴한 회원', pin_code = '0000',
               academy_id = NULL, teacher_id = NULL, family_id = NULL
           WHERE id = ?`
        )
        .run(nowIso, ch.id);
      sqliteDb.prepare("DELETE FROM academy_join_requests WHERE user_id = ?").run(ch.id);
      await revokeSessionsForActor("student", ch.id);
    }
    sqliteDb
      .prepare("UPDATE users SET family_id = NULL WHERE family_id = ? AND account_type = 'academy' AND deleted_at IS NULL")
      .run(fam.id);
    sqliteDb.prepare("DELETE FROM families WHERE id = ?").run(fam.id);
  }
  sqliteDb
    .prepare(
      `UPDATE users
       SET deleted_at = ?, email = NULL, password_hash = NULL, login_id = NULL,
           provider_uid = NULL, name = '탈퇴한 회원', pin_code = '0000',
           academy_id = NULL, teacher_id = NULL, family_id = NULL
       WHERE id = ?`
    )
    .run(nowIso, cleanUid);
  sqliteDb.prepare("DELETE FROM academy_join_requests WHERE user_id = ?").run(cleanUid);
  await revokeSessionsForActor("student", cleanUid);
  return { deletedId: cleanUid };
}

async function adminResetPassword({ targetType = "teacher", email, tempPassword }) {
  const cleanType = targetType === "student" ? "student" : "teacher";
  const cleanEmail = String(email || "").trim().toLowerCase();
  const rawPw = String(tempPassword || "").trim();
  if (!cleanEmail) throw new Error("대상 계정의 이메일을 입력해 주세요.");
  if (rawPw.length < 6) throw new Error("임시 비밀번호는 최소 6자 이상이어야 합니다.");

  const nextHash = hashPassword(rawPw);
  const pgPool = getPgPool();

  if (cleanType === "teacher") {
    if (pgPool) {
      const res = await pgPool.query(
        "UPDATE teachers SET password_hash = $1 WHERE LOWER(email) = $2 RETURNING id",
        [nextHash, cleanEmail]
      );
      if (res.rows.length === 0) throw new Error("해당 이메일의 선생님 계정을 찾을 수 없습니다.");
      await revokeSessionsForActor("teacher", res.rows[0].id);
      return { ok: true, actorType: "teacher", actorId: res.rows[0].id };
    }
    const sqliteDb = getSqliteDb();
    const row = sqliteDb.prepare("SELECT id FROM teachers WHERE LOWER(email) = ? LIMIT 1").get(cleanEmail);
    if (!row) throw new Error("해당 이메일의 선생님 계정을 찾을 수 없습니다.");
    sqliteDb.prepare("UPDATE teachers SET password_hash = ? WHERE id = ?").run(nextHash, row.id);
    await revokeSessionsForActor("teacher", row.id);
    return { ok: true, actorType: "teacher", actorId: row.id };
  }

  if (pgPool) {
    const res = await pgPool.query(
      "UPDATE users SET password_hash = $1 WHERE LOWER(email) = $2 AND deleted_at IS NULL RETURNING id",
      [nextHash, cleanEmail]
    );
    if (res.rows.length === 0) throw new Error("해당 이메일의 학생/개인 회원을 찾을 수 없습니다.");
    await revokeSessionsForActor("student", res.rows[0].id);
    return { ok: true, actorType: "student", actorId: res.rows[0].id };
  }
  const sqliteDb = getSqliteDb();
  const row = sqliteDb
    .prepare("SELECT id FROM users WHERE LOWER(email) = ? AND deleted_at IS NULL LIMIT 1")
    .get(cleanEmail);
  if (!row) throw new Error("해당 이메일의 학생/개인 회원을 찾을 수 없습니다.");
  sqliteDb.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(nextHash, row.id);
  await revokeSessionsForActor("student", row.id);
  return { ok: true, actorType: "student", actorId: row.id };
}

module.exports = {
  hashSessionToken,
  inferPersonalInitialLevel,
  isEmailTaken,
  createSession,
  revokeSession,
  revokeSessionsForActor,
  setSessionActiveProfile,
  setSessionParentUnlocked,
  setSessionImpersonation,
  getSessionContext,
  verifyEmailLogin,
  verifyAcademyStudentPinLogin,
  registerPersonalStudent,
  applyAcademy,
  updatePersonalSelfSettings,
  changeOwnPassword,
  detachStudentFromAcademy,
  deletePersonalAccount,
  adminResetPassword
};
