/**
 * Student & Teacher authentication, assignment management, and KST daily-limited weekly progress.
 */

const crypto = require("node:crypto");
const {
  DEFAULT_ACADEMY_ID,
  getPgPool,
  getSqliteDb,
  parseJsonField,
  hashPassword,
  getKstTodayDateString
} = require("./connection");
const { mapGradeLabelToGroupAndAge, mapLevelToDefaultClasscard } = require("./seeds");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function isEmailTakenAcrossAccounts(email, { excludeTeacherId = "", excludeUserId = "" } = {}) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanEmail) return false;
  const pgPool = getPgPool();
  if (pgPool) {
    const tRes = await pgPool.query("SELECT id FROM teachers WHERE LOWER(email) = $1 LIMIT 1", [cleanEmail]);
    if (tRes.rows.length > 0 && tRes.rows[0].id !== excludeTeacherId) return true;
    const uRes = await pgPool.query(
      "SELECT id FROM users WHERE LOWER(email) = $1 AND deleted_at IS NULL LIMIT 1",
      [cleanEmail]
    );
    if (uRes.rows.length > 0 && uRes.rows[0].id !== excludeUserId) return true;
    return false;
  }
  const sqliteDb = getSqliteDb();
  const t = sqliteDb.prepare("SELECT id FROM teachers WHERE LOWER(email) = ? LIMIT 1").get(cleanEmail);
  if (t && t.id !== excludeTeacherId) return true;
  const u = sqliteDb
    .prepare("SELECT id FROM users WHERE LOWER(email) = ? AND deleted_at IS NULL LIMIT 1")
    .get(cleanEmail);
  if (u && u.id !== excludeUserId) return true;
  return false;
}

function formatTeacherRow(t) {
  if (!t) return null;
  return {
    id: t.id,
    name: t.name,
    role: t.role === "director" ? "director" : "teacher",
    title_label: t.title_label,
    email: t.email,
    academy_id: t.academy_id || DEFAULT_ACADEMY_ID,
    is_super_admin: Boolean(t.is_super_admin),
    created_at: t.created_at
  };
}

function resolveAlphabetEnabled(u) {
  if (
    u?.alphabet_enabled === true ||
    u?.alphabet_enabled === 1 ||
    u?.alphabet_enabled === "1" ||
    u?.alphabet_enabled === "true"
  ) {
    return true;
  }
  if (
    u?.alphabet_enabled === false ||
    u?.alphabet_enabled === 0 ||
    u?.alphabet_enabled === "0" ||
    u?.alphabet_enabled === "false"
  ) {
    return false;
  }
  const age = Number(u?.age);
  const grade = String(u?.grade_label || "");
  const level = String(u?.level || "");
  return (
    (Number.isFinite(age) && age > 0 && age <= 7) ||
    /유치|5세|6세|7세|미취학|Pre-Level/i.test(`${grade} ${level}`)
  );
}

function formatUserRow(u, { includeSecrets = false } = {}) {
  const {
    password_hash: _pwHash,
    provider_uid: _pUid,
    pin_code: rawPin,
    deleted_at: _deletedAt,
    ...safeRest
  } = u;
  const accountType = u.account_type || "academy";
  const rawCompleted = parseJsonField(u.completed_books_json, []);
  const completedSet = new Set(Array.isArray(rawCompleted) ? rawCompleted : []);
  if (Number(u.progress_w4) >= 100 && u.current_book_id) {
    completedSet.add(u.current_book_id);
  }
  const out = {
    ...safeRest,
    account_type: accountType,
    academy_id: accountType === "personal" ? null : (u.academy_id || DEFAULT_ACADEMY_ID),
    teacher_id: accountType === "personal" ? null : (u.teacher_id || null),
    email: u.email || null,
    login_id: u.login_id || null,
    auth_provider: u.auth_provider || "local",
    family_id: u.family_id || null,
    is_child_profile: Boolean(u.family_id && !u.email),
    status: u.status || "active",
    last_login_at: u.last_login_at || null,
    created_at: u.created_at || null,
    classcard_level: Number(u.classcard_level) || mapLevelToDefaultClasscard(u.level),
    classcard_mode: u.classcard_mode || "both",
    alphabet_enabled: resolveAlphabetEnabled(u),
    completed_books: Array.from(completedSet),
    daily_study_dates: parseJsonField(u.daily_study_dates_json, {}),
    strengths: parseJsonField(u.strengths_json, []),
    weaknesses: parseJsonField(u.weaknesses_json, [])
  };
  if (includeSecrets && accountType !== "personal") {
    out.pin_code = rawPin || "1234";
  }
  return out;
}

async function getUserRawById(userId) {
  const cleanId = String(userId || "").trim();
  if (!cleanId) return null;
  const pgPool = getPgPool();
  if (pgPool) {
    const { rows } = await pgPool.query(
      "SELECT * FROM users WHERE id = $1 AND deleted_at IS NULL LIMIT 1",
      [cleanId]
    );
    return rows[0] || null;
  }
  return (
    getSqliteDb()
      .prepare("SELECT * FROM users WHERE id = ? AND deleted_at IS NULL LIMIT 1")
      .get(cleanId) || null
  );
}

async function verifyStudentPin(userId, pinCode) {
  const cleanPin = String(pinCode || "").trim();
  const pgPool = getPgPool();
  if (pgPool) {
    const { rows } = await pgPool.query("SELECT * FROM users WHERE id = $1", [userId]);
    if (rows.length === 0) return { ok: false, error: "등록된 학생을 찾을 수 없습니다." };
    const student = formatUserRow(rows[0]);
    if (student.pin_code !== cleanPin) {
      return { ok: false, error: "출석 PIN 번호 4자리가 일치하지 않습니다. (기본값: 1234)" };
    }
    return { ok: true, user: student };
  }

  const row = getSqliteDb().prepare("SELECT * FROM users WHERE id = ?").get(userId);
  if (!row) return { ok: false, error: "등록된 학생을 찾을 수 없습니다." };
  const student = formatUserRow(row);
  if (student.pin_code !== cleanPin) {
    return { ok: false, error: "출석 PIN 번호 4자리가 일치하지 않습니다. (기본값: 1234)" };
  }
  return { ok: true, user: student };
}

async function verifyTeacherLogin(teacherId, password) {
  const inputHash = hashPassword(password);
  const pgPool = getPgPool();
  if (pgPool) {
    const { rows } = await pgPool.query("SELECT * FROM teachers WHERE id = $1", [teacherId]);
    if (rows.length === 0) return { ok: false, error: "선생님 계정을 찾을 수 없습니다." };
    const t = rows[0];
    if (t.password_hash !== inputHash) {
      return { ok: false, error: "비밀번호가 올바르지 않습니다." };
    }
    return {
      ok: true,
      teacher: {
        id: t.id,
        name: t.name,
        role: t.role,
        title_label: t.title_label,
        email: t.email
      }
    };
  }

  const t = getSqliteDb().prepare("SELECT * FROM teachers WHERE id = ?").get(teacherId);
  if (!t) return { ok: false, error: "선생님 계정을 찾을 수 없습니다." };
  if (t.password_hash !== inputHash) {
    return { ok: false, error: "비밀번호가 올바르지 않습니다." };
  }
  return {
    ok: true,
    teacher: {
      id: t.id,
      name: t.name,
      role: t.role,
      title_label: t.title_label,
      email: t.email
    }
  };
}

const VALID_GRADE_LABELS = new Set([
  "유치부 (5세)",
  "유치부 (6세)",
  "유치부 (7세)",
  "초등 1학년",
  "초등 2학년",
  "초등 3학년",
  "초등 4학년",
  "초등 5학년",
  "초등 6학년",
  "중등 1학년",
  "중등 2학년",
  "중등 3학년",
  "고등",
  "성인·일반"
]);

const SURNAME_INITIAL_OVERRIDES = {
  김: "k", 강: "k", 고: "k", 곽: "k", 구: "k", 권: "k", 길: "k", 금: "k",
  박: "p", 배: "p", 백: "p", 변: "p", 방: "p", 봉: "p", 빈: "p",
  이: "l", 임: "l",
  윤: "y", 유: "y", 양: "y", 염: "y", 여: "y", 연: "y", 예: "y", 용: "y", 육: "y",
  오: "o", 안: "a", 엄: "e", 어: "e", 은: "e", 우: "w", 원: "w", 왕: "w", 인: "i",
  류: "r", 라: "r", 로: "r", 도: "d", 동: "d", 두: "d", 태: "t", 탁: "t"
};

const HANGUL_CHO_INITIALS = [
  "g", "k", "n", "d", "t", "r", "m", "b", "p", "s", "s", "", "j", "j", "c", "k", "t", "p", "h"
];

function ieungInitialByJung(jung) {
  if (jung === 0 || jung === 1) return "a";
  if (jung === 2 || jung === 3 || jung === 6 || jung === 7 || jung === 12 || jung === 17) return "y";
  if (jung === 4 || jung === 5 || jung === 18 || jung === 19) return "e";
  if (jung === 8 || jung === 11) return "o";
  if (jung === 9 || jung === 10 || jung === 13 || jung === 14 || jung === 15 || jung === 16) return "w";
  if (jung === 20) return "i";
  return "y";
}

function generateEnglishInitialsFromName(rawName) {
  const clean = String(rawName || "").normalize("NFC").trim();
  if (!clean) return "stu";

  const hangulChars = [];
  for (const ch of clean) {
    const code = ch.codePointAt(0) || 0;
    if (code >= 0xac00 && code <= 0xd7a3) {
      hangulChars.push(ch);
      if (hangulChars.length >= 6) break;
    }
  }

  let out = "";
  if (hangulChars.length > 0) {
    out = hangulChars
      .map((ch, idx) => {
        if (idx === 0 && SURNAME_INITIAL_OVERRIDES[ch]) {
          return SURNAME_INITIAL_OVERRIDES[ch];
        }
        const offset = (ch.codePointAt(0) || 0) - 0xac00;
        const cho = Math.floor(offset / 588);
        const jung = Math.floor((offset % 588) / 28);
        if (cho === 11) return ieungInitialByJung(jung);
        return HANGUL_CHO_INITIALS[cho] || "";
      })
      .join("");
  } else {
    const tokens = clean
      .toLowerCase()
      .split(/[\s._-]+/)
      .map((t) => t.replace(/[^a-z0-9]/g, ""))
      .filter(Boolean);
    if (tokens.length >= 2) {
      out = tokens.map((t) => t[0]).join("");
    } else if (tokens.length === 1) {
      out = tokens[0].slice(0, 12);
    }
  }

  const normalized = out.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 20);
  return normalized || "stu";
}

function normalizeGradeLabel(raw) {
  const s = String(raw || "").normalize("NFC").trim();
  if (!s) return "초등 2학년";
  if (VALID_GRADE_LABELS.has(s)) return s;
  if (/5세|유치.*5|유\s*5/.test(s)) return "유치부 (5세)";
  if (/6세|유치.*6|유\s*6/.test(s)) return "유치부 (6세)";
  if (/7세|유치|유\s*7|미취학/.test(s)) return "유치부 (7세)";

  const midMatch = s.match(/중(?:등|학교)?\s*([1-3])/) || s.match(/^m\s*([1-3])$/i);
  if (midMatch) return `중등 ${midMatch[1]}학년`;
  if (/중등|중학/.test(s)) return "중등 1학년";

  if (/고등|고등학교|^고\s*[1-3]?$|^h\s*[1-3]?$/i.test(s)) return "고등";
  if (/성인|일반|adult/i.test(s)) return "성인·일반";

  const elemMatch =
    s.match(/(?:초등?|e|elem)\s*([1-6])/i) ||
    s.match(/^([1-6])\s*(?:학년)?$/);
  if (elemMatch) return `초등 ${elemMatch[1]}학년`;

  return "초등 2학년";
}

function normalizeLevel(raw, gradeLabel) {
  const s = String(raw || "").trim().toLowerCase();
  if (!s) {
    return String(gradeLabel || "").includes("유치부") ? "Pre-Level" : "Level 2";
  }
  if (/^(pre|pre-?level|프리|파닉스|0)$/.test(s)) return "Pre-Level";
  const m = s.match(/^(?:level|lv|l)?\s*([1-8])$/i);
  if (m) return `Level ${m[1]}`;
  return String(gradeLabel || "").includes("유치부") ? "Pre-Level" : "Level 2";
}

const WEAK_STUDENT_PINS = new Set([
  "0000", "1111", "2222", "3333", "4444", "5555", "6666", "7777", "8888", "9999",
  "1234", "2345", "3456", "4567", "5678", "6789", "9876", "8765", "7654", "6543",
  "5432", "4321", "3210", "0123", "1004", "0001"
]);

function generateRandomStudentPin() {
  for (let i = 0; i < 30; i += 1) {
    const cand = String(crypto.randomInt(0, 10000)).padStart(4, "0");
    if (!WEAK_STUDENT_PINS.has(cand)) return cand;
  }
  return "4829";
}

async function allocateLoginIdIfNeeded(academyId, name, requestedLoginId, excludeUserId = "") {
  const sanitized =
    requestedLoginId !== undefined
      ? String(requestedLoginId || "")
          .trim()
          .replace(/[^a-zA-Z0-9._-]/g, "")
          .slice(0, 30) || null
      : undefined;

  const pgPool = getPgPool();
  const isLoginIdTaken = async (cand) => {
    if (!cand) return false;
    if (pgPool) {
      const r = await pgPool.query(
        "SELECT id FROM users WHERE academy_id = $1 AND deleted_at IS NULL AND LOWER(login_id) = LOWER($2) LIMIT 1",
        [academyId, cand]
      );
      return r.rows.length > 0 && r.rows[0].id !== excludeUserId;
    }
    const r = getSqliteDb()
      .prepare("SELECT id FROM users WHERE academy_id = ? AND deleted_at IS NULL AND LOWER(login_id) = LOWER(?) LIMIT 1")
      .get(academyId, cand);
    return Boolean(r && r.id !== excludeUserId);
  };

  if (sanitized !== undefined) {
    if (sanitized && (await isLoginIdTaken(sanitized))) {
      throw new Error("이미 사용 중인 로그인 아이디입니다.");
    }
    return sanitized;
  }

  // On student creation without explicit login_id: auto-assign one if a duplicate name exists
  let hasDuplicateName = false;
  if (pgPool) {
    const r = await pgPool.query(
      "SELECT id FROM users WHERE academy_id = $1 AND deleted_at IS NULL AND TRIM(name) = TRIM($2) LIMIT 1",
      [academyId, name]
    );
    hasDuplicateName = r.rows.length > 0 && r.rows[0].id !== excludeUserId;
  } else {
    const r = getSqliteDb()
      .prepare("SELECT id FROM users WHERE academy_id = ? AND deleted_at IS NULL AND TRIM(name) = TRIM(?) LIMIT 1")
      .get(academyId, name);
    hasDuplicateName = Boolean(r && r.id !== excludeUserId);
  }
  if (!hasDuplicateName) return null;

  for (let i = 0; i < 20; i += 1) {
    const num = 1000 + (crypto.randomBytes(2).readUInt16BE(0) % 9000);
    const cand = `s${num}`;
    if (!(await isLoginIdTaken(cand))) return cand;
  }
  return `s${Date.now().toString(36).slice(-4)}`;
}

async function createStudent(payload, options = {}) {
  const academyId = String(options.academyId || payload.academy_id || DEFAULT_ACADEMY_ID).trim();
  const fallbackTeacherId = options.fallbackTeacherId ? String(options.fallbackTeacherId).trim() : null;
  const name = String(payload.name || "").trim().slice(0, 30);
  if (!name) throw new Error("학생 이름을 입력해 주세요.");

  const grade_label = String(payload.grade_label || "초등 2학년").trim().slice(0, 30);
  const { grade_group, age } = mapGradeLabelToGroupAndAge(grade_label);
  const level = String(payload.level || "Level 2").trim().slice(0, 30);
  const current_book_id = String(payload.current_book_id || "").trim();
  const pin_code = String(payload.pin_code || "1234").replace(/[^0-9]/g, "").slice(0, 4) || "1234";
  const teacher_id = payload.teacher_id ? String(payload.teacher_id).trim() : (fallbackTeacherId || null);
  const classcard_level = Math.min(26, Math.max(1, Number(payload.classcard_level) || mapLevelToDefaultClasscard(level)));
  const classcard_mode = ["both", "phonics_only", "book_only"].includes(payload.classcard_mode)
    ? payload.classcard_mode
    : "both";
  const initialAlphabet =
    payload.alphabet_enabled === undefined || payload.alphabet_enabled === null
      ? null
      : Boolean(payload.alphabet_enabled);

  const login_id = await allocateLoginIdIfNeeded(academyId, name, payload.login_id);

  const pgPool = getPgPool();
  if (teacher_id) {
    const validTeacher = pgPool
      ? (await pgPool.query("SELECT id FROM teachers WHERE id = $1 AND academy_id = $2 LIMIT 1", [teacher_id, academyId])).rows[0]
      : getSqliteDb().prepare("SELECT id FROM teachers WHERE id = ? AND academy_id = ? LIMIT 1").get(teacher_id, academyId);
    if (!validTeacher) throw new Error("같은 학원 소속 선생님만 담당으로 지정할 수 있습니다.");
  }

  const id = `stu_${Date.now().toString(36)}_${crypto.randomBytes(2).toString("hex")}`;
  const defaultStrengths = [{ tag: "신규 배정 (1주차 문장 쉐도잉 시작)", count: 1, type: "chunk" }];
  const defaultWeaknesses = [{ tag: "첫 1주차 원서 발화 데이터 수집 대기 중", count: 1, type: "fluency" }];
  const audioW1 = `storage://bada-audio/${id}/week1_word_hesitant.wav`;
  const audioW4 = `storage://bada-audio/${id}/week4_full_fluent.wav`;
  const nowIso = new Date().toISOString();

  if (pgPool) {
    await pgPool.query(
      `INSERT INTO users (
         id, name, grade_label, grade_group, age, level, current_book_id,
         pin_code, teacher_id, classcard_level, classcard_mode, alphabet_enabled,
         progress_w1, progress_w2, progress_w3, progress_w4,
         audio_w1_url, audio_w4_url, w1_wpm, w4_wpm, w1_accuracy, w4_accuracy,
         strengths_json, weaknesses_json, daily_study_dates_json,
         account_type, academy_id, login_id, status, created_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, 0,0,0,0, $13,$14, 36,90,65,95, $15::jsonb,$16::jsonb, '{}'::jsonb, 'academy', $17, $18, 'active', NOW())`,
      [
        id, name, grade_label, grade_group, age, level, current_book_id,
        pin_code, teacher_id, classcard_level, classcard_mode, initialAlphabet,
        audioW1, audioW4,
        JSON.stringify(defaultStrengths), JSON.stringify(defaultWeaknesses),
        academyId, login_id
      ]
    );
    const { rows } = await pgPool.query("SELECT * FROM users WHERE id = $1", [id]);
    return formatUserRow(rows[0], { includeSecrets: true });
  }

  const sqliteDb = getSqliteDb();
  sqliteDb.prepare(`
    INSERT INTO users (
      id, name, grade_label, grade_group, age, level, current_book_id,
      pin_code, teacher_id, classcard_level, classcard_mode, alphabet_enabled,
      progress_w1, progress_w2, progress_w3, progress_w4,
      audio_w1_url, audio_w4_url, w1_wpm, w4_wpm, w1_accuracy, w4_accuracy,
      strengths_json, weaknesses_json, daily_study_dates_json,
      account_type, academy_id, login_id, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 0, ?, ?, 36, 90, 65, 95, ?, ?, '{}', 'academy', ?, ?, 'active', ?)
  `).run(
    id, name, grade_label, grade_group, age, level, current_book_id,
    pin_code, teacher_id, classcard_level, classcard_mode, initialAlphabet === null ? null : initialAlphabet ? 1 : 0,
    audioW1, audioW4,
    JSON.stringify(defaultStrengths), JSON.stringify(defaultWeaknesses),
    academyId, login_id, nowIso
  );

  const created = sqliteDb.prepare("SELECT * FROM users WHERE id = ?").get(id);
  return formatUserRow(created, { includeSecrets: true });
}

async function bulkCreateStudents(rows, options = {}) {
  const academyId = String(options.academyId || DEFAULT_ACADEMY_ID).trim();
  const fallbackTeacherId = options.fallbackTeacherId ? String(options.fallbackTeacherId).trim() : null;
  const emptyPinMode = options.emptyPinMode === "fixed" ? "fixed" : "random";
  const rawDefaultPin = String(options.defaultPin || "").trim();

  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error("등록할 학생 행이 없습니다.");
  }
  if (rows.length > 200) {
    throw new Error("한 번에 최대 200명까지 일괄 등록할 수 있습니다.");
  }
  if (emptyPinMode === "fixed" && !/^\d{4}$/.test(rawDefaultPin)) {
    throw new Error("일괄 적용할 초기 PIN은 숫자 4자리로 입력해 주세요.");
  }

  const pgPool = getPgPool();
  const sqliteDb = getSqliteDb();

  let existingLoginRows = [];
  let teacherRows = [];
  if (pgPool) {
    existingLoginRows = (
      await pgPool.query(
        "SELECT LOWER(login_id) AS lid FROM users WHERE academy_id = $1 AND deleted_at IS NULL AND login_id IS NOT NULL",
        [academyId]
      )
    ).rows;
    teacherRows = (
      await pgPool.query("SELECT id, name, email FROM teachers WHERE academy_id = $1", [academyId])
    ).rows;
  } else {
    existingLoginRows = sqliteDb
      .prepare(
        "SELECT LOWER(login_id) AS lid FROM users WHERE academy_id = ? AND deleted_at IS NULL AND login_id IS NOT NULL"
      )
      .all(academyId);
    teacherRows = sqliteDb
      .prepare("SELECT id, name, email FROM teachers WHERE academy_id = ?")
      .all(academyId);
  }

  const usedLoginIds = new Set(existingLoginRows.map((r) => r.lid).filter(Boolean));
  const teacherById = new Map();
  const teacherByNameLower = new Map();
  const teacherByEmailLower = new Map();
  for (const t of teacherRows) {
    teacherById.set(t.id, t);
    if (t.name) teacherByNameLower.set(String(t.name).normalize("NFC").trim().toLowerCase(), t);
    if (t.email) teacherByEmailLower.set(String(t.email).trim().toLowerCase(), t);
  }
  const fallbackTeacher = fallbackTeacherId ? teacherById.get(fallbackTeacherId) || null : null;

  const prepared = [];
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  for (let idx = 0; idx < rows.length; idx += 1) {
    const r = rows[idx] || {};
    const rowNum = Number(r.rowNumber) || idx + 1;
    const name = String(r.name || "").normalize("NFC").trim().slice(0, 30);
    if (!name) {
      throw new Error(`${rowNum}번째 행: 학생 이름이 비어 있습니다.`);
    }

    const grade_label = normalizeGradeLabel(r.grade_label);
    const { grade_group, age } = mapGradeLabelToGroupAndAge(grade_label);
    const level = normalizeLevel(r.level, grade_label);
    const classcard_level = mapLevelToDefaultClasscard(level);
    const classcard_mode = ["both", "phonics_only", "book_only"].includes(r.classcard_mode)
      ? r.classcard_mode
      : "both";
    const initialAlphabet =
      r.alphabet_enabled === undefined || r.alphabet_enabled === null
        ? null
        : Boolean(r.alphabet_enabled);

    let login_id = "";
    const rawExplicitLid = r.login_id !== undefined && r.login_id !== null ? String(r.login_id).trim() : "";
    if (rawExplicitLid) {
      const sanitized = rawExplicitLid.replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 30);
      if (!sanitized) {
        throw new Error(`${rowNum}번째 행(${name}): 로그인 아이디는 영문·숫자만 사용할 수 있습니다.`);
      }
      if (usedLoginIds.has(sanitized.toLowerCase())) {
        throw new Error(`${rowNum}번째 행(${name}): 로그인 아이디 '${sanitized}'가 중복됩니다.`);
      }
      login_id = sanitized;
    } else {
      const base = generateEnglishInitialsFromName(name);
      let cand = base;
      let suffix = 2;
      while (usedLoginIds.has(cand.toLowerCase())) {
        const suffixStr = String(suffix);
        cand = `${base.slice(0, Math.max(1, 20 - suffixStr.length))}${suffixStr}`;
        suffix += 1;
      }
      login_id = cand;
    }
    usedLoginIds.add(login_id.toLowerCase());

    let pin_code = "";
    const rawPin = r.pin_code !== undefined && r.pin_code !== null ? String(r.pin_code).trim() : "";
    if (rawPin) {
      if (/^\d{4}$/.test(rawPin)) {
        pin_code = rawPin;
      } else if (/^\d{3}$/.test(rawPin)) {
        pin_code = rawPin.padStart(4, "0");
      } else {
        throw new Error(`${rowNum}번째 행(${name}): PIN은 숫자 4자리로 입력하거나 비워 두세요.`);
      }
    } else {
      pin_code = emptyPinMode === "fixed" ? rawDefaultPin : generateRandomStudentPin();
    }

    let resolvedTeacher = null;
    if (r.teacher_id && teacherById.has(String(r.teacher_id).trim())) {
      resolvedTeacher = teacherById.get(String(r.teacher_id).trim());
    } else if (r.teacher_name) {
      const cleanT = String(r.teacher_name).normalize("NFC").trim().toLowerCase();
      resolvedTeacher = teacherByNameLower.get(cleanT) || teacherByEmailLower.get(cleanT) || null;
    }
    if (!resolvedTeacher) {
      resolvedTeacher = fallbackTeacher;
    }

    const current_book_id = String(r.current_book_id || "").trim();
    const id = `stu_${(nowMs + idx).toString(36)}_${crypto.randomBytes(2).toString("hex")}`;

    prepared.push({
      id,
      name,
      grade_label,
      grade_group,
      age,
      level,
      current_book_id,
      pin_code,
      teacher_id: resolvedTeacher ? resolvedTeacher.id : null,
      teacher_name: resolvedTeacher ? resolvedTeacher.name : "",
      login_id,
      classcard_level,
      classcard_mode,
      initialAlphabet,
      audioW1: `storage://bada-audio/${id}/week1_word_hesitant.wav`,
      audioW4: `storage://bada-audio/${id}/week4_full_fluent.wav`,
      defaultStrengths: [{ tag: "신규 배정 (1주차 문장 쉐도잉 시작)", count: 1, type: "chunk" }],
      defaultWeaknesses: [{ tag: "첫 1주차 원서 발화 데이터 수집 대기 중", count: 1, type: "fluency" }]
    });
  }

  const created = [];
  if (pgPool) {
    const client = await pgPool.connect();
    try {
      await client.query("BEGIN");
      for (const p of prepared) {
        await client.query(
          `INSERT INTO users (
             id, name, grade_label, grade_group, age, level, current_book_id,
             pin_code, teacher_id, classcard_level, classcard_mode, alphabet_enabled,
             progress_w1, progress_w2, progress_w3, progress_w4,
             audio_w1_url, audio_w4_url, w1_wpm, w4_wpm, w1_accuracy, w4_accuracy,
             strengths_json, weaknesses_json, daily_study_dates_json,
             account_type, academy_id, login_id, status, created_at
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, 0,0,0,0, $13,$14, 36,90,65,95, $15::jsonb,$16::jsonb, '{}'::jsonb, 'academy', $17, $18, 'active', NOW())`,
          [
            p.id, p.name, p.grade_label, p.grade_group, p.age, p.level, p.current_book_id,
            p.pin_code, p.teacher_id, p.classcard_level, p.classcard_mode, p.initialAlphabet,
            p.audioW1, p.audioW4,
            JSON.stringify(p.defaultStrengths), JSON.stringify(p.defaultWeaknesses),
            academyId, p.login_id
          ]
        );
        const { rows: insRows } = await client.query("SELECT * FROM users WHERE id = $1", [p.id]);
        created.push({
          ...formatUserRow(insRows[0], { includeSecrets: true }),
          teacher_name: p.teacher_name
        });
      }
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
    return { created, count: created.length };
  }

  sqliteDb.exec("BEGIN IMMEDIATE");
  try {
    const insStmt = sqliteDb.prepare(`
      INSERT INTO users (
        id, name, grade_label, grade_group, age, level, current_book_id,
        pin_code, teacher_id, classcard_level, classcard_mode, alphabet_enabled,
        progress_w1, progress_w2, progress_w3, progress_w4,
        audio_w1_url, audio_w4_url, w1_wpm, w4_wpm, w1_accuracy, w4_accuracy,
        strengths_json, weaknesses_json, daily_study_dates_json,
        account_type, academy_id, login_id, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 0, ?, ?, 36, 90, 65, 95, ?, ?, '{}', 'academy', ?, ?, 'active', ?)
    `);
    const selStmt = sqliteDb.prepare("SELECT * FROM users WHERE id = ?");
    for (const p of prepared) {
      insStmt.run(
        p.id, p.name, p.grade_label, p.grade_group, p.age, p.level, p.current_book_id,
        p.pin_code, p.teacher_id, p.classcard_level, p.classcard_mode,
        p.initialAlphabet === null ? null : p.initialAlphabet ? 1 : 0,
        p.audioW1, p.audioW4,
        JSON.stringify(p.defaultStrengths), JSON.stringify(p.defaultWeaknesses),
        academyId, p.login_id, nowIso
      );
      const insRow = selStmt.get(p.id);
      created.push({
        ...formatUserRow(insRow, { includeSecrets: true }),
        teacher_name: p.teacher_name
      });
    }
    sqliteDb.exec("COMMIT");
  } catch (err) {
    try {
      sqliteDb.exec("ROLLBACK");
    } catch (_) {}
    throw err;
  }
  return { created, count: created.length };
}

/**
 * Updates student level, grade, assigned book, classcard level, teacher, or PIN.
 * Resets weekly progress & daily credit dates to 0 when assigning a new book or when resetProgress=true.
 */
async function updateStudentAssignment(payload, options = {}) {
  const userId = String(payload.userId || "").trim();
  if (!userId) throw new Error("학생 ID가 필요합니다.");
  const scopeAcademyId = options.academyId ? String(options.academyId).trim() : null;
  const isSuperAdmin = Boolean(options.isSuperAdmin);

  const pgPool = getPgPool();
  if (pgPool) {
    const existingRes = await pgPool.query("SELECT * FROM users WHERE id = $1 AND deleted_at IS NULL", [userId]);
    if (existingRes.rows.length === 0) throw new Error("학생을 찾을 수 없습니다.");
    const prev = existingRes.rows[0];
    const targetAcademyId = prev.academy_id || DEFAULT_ACADEMY_ID;
    if (scopeAcademyId && !isSuperAdmin && prev.academy_id !== scopeAcademyId) {
      const err = new Error("소속 학원 학생 정보만 수정할 수 있습니다.");
      err.statusCode = 403;
      throw err;
    }

    const nextGradeLabel = payload.grade_label ? String(payload.grade_label).trim() : prev.grade_label;
    const { grade_group, age } = payload.grade_label
      ? mapGradeLabelToGroupAndAge(nextGradeLabel)
      : { grade_group: prev.grade_group, age: prev.age };
    const nextLevel = payload.level ? String(payload.level).trim() : prev.level;
    const nextBookId =
      payload.current_book_id !== undefined
        ? String(payload.current_book_id || "").trim()
        : prev.current_book_id || "";
    const nextPin = payload.pin_code
      ? String(payload.pin_code).replace(/[^0-9]/g, "").slice(0, 4) || prev.pin_code || "1234"
      : prev.pin_code || "1234";
    const nextTeacherId =
      payload.teacher_id !== undefined
        ? (String(payload.teacher_id || "").trim() || null)
        : (prev.teacher_id || null);
    if (nextTeacherId && nextTeacherId !== prev.teacher_id) {
      const validT = await pgPool.query(
        "SELECT id FROM teachers WHERE id = $1 AND academy_id = $2 LIMIT 1",
        [nextTeacherId, targetAcademyId]
      );
      if (validT.rows.length === 0) throw new Error("같은 학원 소속 선생님만 담당으로 지정할 수 있습니다.");
    }
    const nextLoginId =
      payload.login_id !== undefined
        ? await allocateLoginIdIfNeeded(targetAcademyId, prev.name, payload.login_id, userId)
        : prev.login_id || null;

    const nextClasscard = payload.classcard_level !== undefined
      ? Math.min(26, Math.max(1, Number(payload.classcard_level) || 1))
      : (prev.classcard_level || mapLevelToDefaultClasscard(nextLevel));
    const nextClasscardMode = ["both", "phonics_only", "book_only"].includes(payload.classcard_mode)
      ? payload.classcard_mode
      : (prev.classcard_mode || "both");
    const prevAlpha =
      prev.alphabet_enabled === undefined || prev.alphabet_enabled === null
        ? null
        : Boolean(prev.alphabet_enabled);
    const nextAlphabetEnabled =
      payload.alphabet_enabled === undefined || payload.alphabet_enabled === null
        ? prevAlpha
        : Boolean(payload.alphabet_enabled);

    const bookChanged = nextBookId !== (prev.current_book_id || "");
    const shouldResetWeek1 = bookChanged || Boolean(payload.resetProgress);

    const clampProg = (v, fallback) =>
      v !== undefined ? Math.min(100, Math.max(0, Number(v) || 0)) : fallback;

    const w1 = shouldResetWeek1 ? 0 : clampProg(payload.progress_w1, prev.progress_w1);
    const w2 = shouldResetWeek1 ? 0 : clampProg(payload.progress_w2, prev.progress_w2);
    const w3 = shouldResetWeek1 ? 0 : clampProg(payload.progress_w3, prev.progress_w3);
    const w4 = shouldResetWeek1 ? 0 : clampProg(payload.progress_w4, prev.progress_w4);

    const prevCompleted = parseJsonField(prev.completed_books_json, []);
    const nextCompletedSet = new Set(Array.isArray(prevCompleted) ? prevCompleted : []);
    if (Number(prev.progress_w4) >= 100 && prev.current_book_id) {
      nextCompletedSet.add(prev.current_book_id);
    }
    if (w4 >= 100 && nextBookId) {
      nextCompletedSet.add(nextBookId);
    }

    const nextDailyDates = shouldResetWeek1
      ? {}
      : parseJsonField(prev.daily_study_dates_json, {});

    await pgPool.query(
      `UPDATE users
       SET grade_label = $1, grade_group = $2, age = $3, level = $4, current_book_id = $5,
           pin_code = $6, teacher_id = $7, login_id = $8, classcard_level = $9, classcard_mode = $10,
           alphabet_enabled = $11,
           progress_w1 = $12, progress_w2 = $13, progress_w3 = $14, progress_w4 = $15,
           completed_books_json = $16::jsonb,
           daily_study_dates_json = $17::jsonb
       WHERE id = $18`,
      [
        nextGradeLabel, grade_group, age, nextLevel, nextBookId,
        nextPin, nextTeacherId, nextLoginId, nextClasscard, nextClasscardMode,
        nextAlphabetEnabled,
        w1, w2, w3, w4,
        JSON.stringify(Array.from(nextCompletedSet)),
        JSON.stringify(nextDailyDates),
        userId
      ]
    );

    const updatedRes = await pgPool.query("SELECT * FROM users WHERE id = $1", [userId]);
    return {
      user: formatUserRow(updatedRes.rows[0], { includeSecrets: true }),
      bookChanged,
      resetToWeek1: shouldResetWeek1
    };
  }

  const sqliteDb = getSqliteDb();
  const prev = sqliteDb.prepare("SELECT * FROM users WHERE id = ? AND deleted_at IS NULL").get(userId);
  if (!prev) throw new Error("학생을 찾을 수 없습니다.");
  const targetAcademyId = prev.academy_id || DEFAULT_ACADEMY_ID;
  if (scopeAcademyId && !isSuperAdmin && prev.academy_id !== scopeAcademyId) {
    const err = new Error("소속 학원 학생 정보만 수정할 수 있습니다.");
    err.statusCode = 403;
    throw err;
  }

  const nextGradeLabel = payload.grade_label ? String(payload.grade_label).trim() : prev.grade_label;
  const { grade_group, age } = payload.grade_label
    ? mapGradeLabelToGroupAndAge(nextGradeLabel)
    : { grade_group: prev.grade_group, age: prev.age };
  const nextLevel = payload.level ? String(payload.level).trim() : prev.level;
  const nextBookId =
    payload.current_book_id !== undefined
      ? String(payload.current_book_id || "").trim()
      : prev.current_book_id || "";
  const nextPin = payload.pin_code
    ? String(payload.pin_code).replace(/[^0-9]/g, "").slice(0, 4) || prev.pin_code || "1234"
    : prev.pin_code || "1234";
  const nextTeacherId =
    payload.teacher_id !== undefined
      ? (String(payload.teacher_id || "").trim() || null)
      : (prev.teacher_id || null);
  if (nextTeacherId && nextTeacherId !== prev.teacher_id) {
    const validT = sqliteDb
      .prepare("SELECT id FROM teachers WHERE id = ? AND academy_id = ? LIMIT 1")
      .get(nextTeacherId, targetAcademyId);
    if (!validT) throw new Error("같은 학원 소속 선생님만 담당으로 지정할 수 있습니다.");
  }
  const nextLoginId =
    payload.login_id !== undefined
      ? await allocateLoginIdIfNeeded(targetAcademyId, prev.name, payload.login_id, userId)
      : prev.login_id || null;

  const nextClasscard = payload.classcard_level !== undefined
    ? Math.min(26, Math.max(1, Number(payload.classcard_level) || 1))
    : (prev.classcard_level || mapLevelToDefaultClasscard(nextLevel));
  const nextClasscardMode = ["both", "phonics_only", "book_only"].includes(payload.classcard_mode)
    ? payload.classcard_mode
    : (prev.classcard_mode || "both");
  const prevAlphaSqlite =
    prev.alphabet_enabled === undefined || prev.alphabet_enabled === null
      ? null
      : Number(prev.alphabet_enabled) ? 1 : 0;
  const nextAlphabetSqlite =
    payload.alphabet_enabled === undefined || payload.alphabet_enabled === null
      ? prevAlphaSqlite
      : payload.alphabet_enabled ? 1 : 0;

  const bookChanged = nextBookId !== (prev.current_book_id || "");
  const shouldResetWeek1 = bookChanged || Boolean(payload.resetProgress);

  const clampProg = (v, fallback) =>
    v !== undefined ? Math.min(100, Math.max(0, Number(v) || 0)) : fallback;

  const w1 = shouldResetWeek1 ? 0 : clampProg(payload.progress_w1, prev.progress_w1);
  const w2 = shouldResetWeek1 ? 0 : clampProg(payload.progress_w2, prev.progress_w2);
  const w3 = shouldResetWeek1 ? 0 : clampProg(payload.progress_w3, prev.progress_w3);
  const w4 = shouldResetWeek1 ? 0 : clampProg(payload.progress_w4, prev.progress_w4);

  const prevCompleted = parseJsonField(prev.completed_books_json, []);
  const nextCompletedSet = new Set(Array.isArray(prevCompleted) ? prevCompleted : []);
  if (Number(prev.progress_w4) >= 100 && prev.current_book_id) {
    nextCompletedSet.add(prev.current_book_id);
  }
  if (w4 >= 100 && nextBookId) {
    nextCompletedSet.add(nextBookId);
  }

  const nextDailyDates = shouldResetWeek1
    ? {}
    : parseJsonField(prev.daily_study_dates_json, {});

  sqliteDb.prepare(`
    UPDATE users
    SET grade_label = ?, grade_group = ?, age = ?, level = ?, current_book_id = ?,
        pin_code = ?, teacher_id = ?, login_id = ?, classcard_level = ?, classcard_mode = ?,
        alphabet_enabled = ?,
        progress_w1 = ?, progress_w2 = ?, progress_w3 = ?, progress_w4 = ?,
        completed_books_json = ?,
        daily_study_dates_json = ?
    WHERE id = ?
  `).run(
    nextGradeLabel, grade_group, age, nextLevel, nextBookId,
    nextPin, nextTeacherId, nextLoginId, nextClasscard, nextClasscardMode,
    nextAlphabetSqlite,
    w1, w2, w3, w4,
    JSON.stringify(Array.from(nextCompletedSet)),
    JSON.stringify(nextDailyDates),
    userId
  );

  const updated = sqliteDb.prepare("SELECT * FROM users WHERE id = ?").get(userId);
  return {
    user: formatUserRow(updated, { includeSecrets: true }),
    bookChanged,
    resetToWeek1: shouldResetWeek1
  };
}

async function deleteStudent(userId, options = {}) {
  const cleanId = String(userId || "").trim();
  if (!cleanId) throw new Error("삭제할 학생 ID가 필요합니다.");
  const scopeAcademyId = options.academyId ? String(options.academyId).trim() : null;
  const isSuperAdmin = Boolean(options.isSuperAdmin);

  const pgPool = getPgPool();
  if (pgPool) {
    const r = await pgPool.query("SELECT id, academy_id FROM users WHERE id = $1 LIMIT 1", [cleanId]);
    if (r.rows.length === 0) throw new Error("학생을 찾을 수 없습니다.");
    if (scopeAcademyId && !isSuperAdmin && r.rows[0].academy_id !== scopeAcademyId) {
      const err = new Error("소속 학원 학생만 삭제할 수 있습니다.");
      err.statusCode = 403;
      throw err;
    }
    await pgPool.query("DELETE FROM academy_join_requests WHERE user_id = $1", [cleanId]);
    await pgPool.query("DELETE FROM auth_sessions WHERE actor_type = 'student' AND actor_id = $1", [cleanId]);
    await pgPool.query("UPDATE auth_sessions SET active_profile_user_id = NULL WHERE active_profile_user_id = $1", [cleanId]);
    await pgPool.query("DELETE FROM users WHERE id = $1", [cleanId]);
    return { deletedId: cleanId };
  }

  const sqliteDb = getSqliteDb();
  const row = sqliteDb.prepare("SELECT id, academy_id FROM users WHERE id = ? LIMIT 1").get(cleanId);
  if (!row) throw new Error("학생을 찾을 수 없습니다.");
  if (scopeAcademyId && !isSuperAdmin && row.academy_id !== scopeAcademyId) {
    const err = new Error("소속 학원 학생만 삭제할 수 있습니다.");
    err.statusCode = 403;
    throw err;
  }
  sqliteDb.prepare("DELETE FROM academy_join_requests WHERE user_id = ?").run(cleanId);
  sqliteDb.prepare("DELETE FROM auth_sessions WHERE actor_type = 'student' AND actor_id = ?").run(cleanId);
  sqliteDb.prepare("UPDATE auth_sessions SET active_profile_user_id = NULL WHERE active_profile_user_id = ?").run(cleanId);
  sqliteDb.prepare("DELETE FROM users WHERE id = ?").run(cleanId);
  return { deletedId: cleanId };
}

async function createTeacher(payload, options = {}) {
  const academyId = String(options.academyId || payload.academy_id || DEFAULT_ACADEMY_ID).trim();
  const name = String(payload.name || "").trim().slice(0, 40);
  if (!name) throw new Error("선생님 성함을 입력해 주세요.");
  const role = payload.role === "director" ? "director" : "teacher";
  const title_label = String(payload.title_label || "전담 코칭 강사").trim().slice(0, 40);
  const email = String(payload.email || "").trim().toLowerCase().slice(0, 120);
  if (!EMAIL_REGEX.test(email)) throw new Error("올바른 선생님 이메일을 입력해 주세요.");
  if (await isEmailTakenAcrossAccounts(email)) {
    throw new Error("이미 사용 중인 이메일입니다.");
  }

  const rawPassword = String(payload.password || "1234").trim();
  if (rawPassword.length < 4) throw new Error("비밀번호는 최소 4자리 이상이어야 합니다.");

  const id = `tch_${Date.now().toString(36)}_${crypto.randomBytes(2).toString("hex")}`;
  const password_hash = hashPassword(rawPassword);
  const now = new Date().toISOString();

  const pgPool = getPgPool();
  if (pgPool) {
    await pgPool.query(
      `INSERT INTO teachers (id, name, role, title_label, email, password_hash, academy_id, is_super_admin)
       VALUES ($1, $2, $3, $4, $5, $6, $7, FALSE)`,
      [id, name, role, title_label, email, password_hash, academyId]
    );
    const { rows } = await pgPool.query(
      "SELECT id, name, role, title_label, email, academy_id, is_super_admin, created_at FROM teachers WHERE id = $1",
      [id]
    );
    return formatTeacherRow(rows[0]);
  }

  const sqliteDb = getSqliteDb();
  sqliteDb.prepare(`
    INSERT INTO teachers (id, name, role, title_label, email, password_hash, academy_id, is_super_admin, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(id, name, role, title_label, email, password_hash, academyId, now);

  const row = sqliteDb
    .prepare("SELECT id, name, role, title_label, email, academy_id, is_super_admin, created_at FROM teachers WHERE id = ?")
    .get(id);
  return formatTeacherRow(row);
}

async function updateTeacher(payload, options = {}) {
  const teacherId = String(payload.teacherId || payload.id || "").trim();
  const name = String(payload.name || "").trim().slice(0, 40);
  const title_label = String(payload.title_label || "").trim().slice(0, 40);
  const email = String(payload.email || "").trim().toLowerCase().slice(0, 120);
  const newPassword = String(payload.password || "").trim();
  const scopeAcademyId = options.academyId ? String(options.academyId).trim() : null;
  const isSuperAdmin = Boolean(options.isSuperAdmin);

  if (!teacherId) throw new Error("수정할 계정 ID가 필요합니다.");
  if (!name) throw new Error("이름을 입력해 주세요.");
  if (!EMAIL_REGEX.test(email)) throw new Error("올바른 이메일을 입력해 주세요.");
  if (newPassword && newPassword.length < 4) {
    throw new Error("새 비밀번호는 최소 4자리 이상이어야 합니다.");
  }
  if (await isEmailTakenAcrossAccounts(email, { excludeTeacherId: teacherId })) {
    throw new Error("이미 사용 중인 이메일입니다.");
  }

  const pgPool = getPgPool();
  if (pgPool) {
    const existingRes = await pgPool.query("SELECT * FROM teachers WHERE id = $1 LIMIT 1", [teacherId]);
    if (existingRes.rows.length === 0) throw new Error("선생님 계정을 찾을 수 없습니다.");
    const existing = existingRes.rows[0];
    if (scopeAcademyId && !isSuperAdmin && (existing.academy_id || DEFAULT_ACADEMY_ID) !== scopeAcademyId) {
      const err = new Error("소속 학원 계정만 수정할 수 있습니다.");
      err.statusCode = 403;
      throw err;
    }

    if (newPassword) {
      await pgPool.query(
        `UPDATE teachers SET name = $1, title_label = $2, email = $3, password_hash = $4 WHERE id = $5`,
        [name, title_label || existing.title_label, email, hashPassword(newPassword), teacherId]
      );
    } else {
      await pgPool.query(
        `UPDATE teachers SET name = $1, title_label = $2, email = $3 WHERE id = $4`,
        [name, title_label || existing.title_label, email, teacherId]
      );
    }
    const { rows } = await pgPool.query(
      "SELECT id, name, role, title_label, email, academy_id, is_super_admin, created_at FROM teachers WHERE id = $1",
      [teacherId]
    );
    return formatTeacherRow(rows[0]);
  }

  const sqliteDb = getSqliteDb();
  const existing = sqliteDb.prepare("SELECT * FROM teachers WHERE id = ? LIMIT 1").get(teacherId);
  if (!existing) throw new Error("선생님 계정을 찾을 수 없습니다.");
  if (scopeAcademyId && !isSuperAdmin && (existing.academy_id || DEFAULT_ACADEMY_ID) !== scopeAcademyId) {
    const err = new Error("소속 학원 계정만 수정할 수 있습니다.");
    err.statusCode = 403;
    throw err;
  }

  if (newPassword) {
    sqliteDb
      .prepare(`UPDATE teachers SET name = ?, title_label = ?, email = ?, password_hash = ? WHERE id = ?`)
      .run(name, title_label || existing.title_label, email, hashPassword(newPassword), teacherId);
  } else {
    sqliteDb
      .prepare(`UPDATE teachers SET name = ?, title_label = ?, email = ? WHERE id = ?`)
      .run(name, title_label || existing.title_label, email, teacherId);
  }
  const row = sqliteDb
    .prepare("SELECT id, name, role, title_label, email, academy_id, is_super_admin, created_at FROM teachers WHERE id = ?")
    .get(teacherId);
  return formatTeacherRow(row);
}

async function deleteTeacher(teacherId, options = {}) {
  const cleanId = String(teacherId || "").trim();
  const scopeAcademyId = options.academyId ? String(options.academyId).trim() : null;
  const isSuperAdmin = Boolean(options.isSuperAdmin);
  const callerTeacherId = options.callerTeacherId ? String(options.callerTeacherId).trim() : null;
  if (!cleanId) throw new Error("삭제할 강사 ID가 필요합니다.");
  if (cleanId === "tch_director") {
    throw new Error("원장님(최고관리자) 기본 계정은 삭제할 수 없습니다.");
  }
  if (callerTeacherId && cleanId === callerTeacherId) {
    throw new Error("현재 로그인한 본인 계정은 삭제할 수 없습니다.");
  }

  const pgPool = getPgPool();
  if (pgPool) {
    const r = await pgPool.query("SELECT id, academy_id FROM teachers WHERE id = $1 LIMIT 1", [cleanId]);
    if (r.rows.length === 0) throw new Error("선생님 계정을 찾을 수 없습니다.");
    if (scopeAcademyId && !isSuperAdmin && (r.rows[0].academy_id || DEFAULT_ACADEMY_ID) !== scopeAcademyId) {
      const err = new Error("소속 학원 계정만 삭제할 수 있습니다.");
      err.statusCode = 403;
      throw err;
    }
    await pgPool.query("UPDATE users SET teacher_id = $1 WHERE teacher_id = $2", [callerTeacherId, cleanId]);
    await pgPool.query("DELETE FROM auth_sessions WHERE actor_type = 'teacher' AND actor_id = $1", [cleanId]);
    await pgPool.query("DELETE FROM teachers WHERE id = $1", [cleanId]);
    return { deletedId: cleanId };
  }

  const sqliteDb = getSqliteDb();
  const row = sqliteDb.prepare("SELECT id, academy_id FROM teachers WHERE id = ? LIMIT 1").get(cleanId);
  if (!row) throw new Error("선생님 계정을 찾을 수 없습니다.");
  if (scopeAcademyId && !isSuperAdmin && (row.academy_id || DEFAULT_ACADEMY_ID) !== scopeAcademyId) {
    const err = new Error("소속 학원 계정만 삭제할 수 있습니다.");
    err.statusCode = 403;
    throw err;
  }
  sqliteDb.prepare("UPDATE users SET teacher_id = ? WHERE teacher_id = ?").run(callerTeacherId, cleanId);
  sqliteDb.prepare("DELETE FROM auth_sessions WHERE actor_type = 'teacher' AND actor_id = ?").run(cleanId);
  sqliteDb.prepare("DELETE FROM teachers WHERE id = ?").run(cleanId);
  return { deletedId: cleanId };
}

/**
 * Updates weekly progress. When `options.enforceDailyLimit === true`, enforces once-per-KST-day
 * progression (+20% per day, 5 days = 100%) in `users.daily_study_dates_json`.
 */
async function updateUserProgress(userId, weekNumber, progressVal, audioUrl, options = {}) {
  const col = `progress_w${weekNumber}`;
  if (!["progress_w1", "progress_w2", "progress_w3", "progress_w4"].includes(col)) {
    throw new Error("Invalid week number");
  }

  const enforceDailyLimit = Boolean(options.enforceDailyLimit);
  const todayKst = getKstTodayDateString();
  const weekKey = `w${weekNumber}`;
  const pgPool = getPgPool();

  if (pgPool) {
    const existingRes = await pgPool.query("SELECT * FROM users WHERE id = $1", [userId]);
    if (existingRes.rows.length === 0) throw new Error("학생을 찾을 수 없습니다.");
    const prev = existingRes.rows[0];
    const curProg = Number(prev[col]) || 0;
    const dates = parseJsonField(prev.daily_study_dates_json, {});

    if (enforceDailyLimit) {
      if (dates[weekKey] === todayKst) {
        return {
          user: formatUserRow(prev),
          alreadyCreditedToday: true,
          progress: curProg
        };
      }
      const nextProg = Math.min(100, Math.floor(curProg / 20) * 20 + 20);
      dates[weekKey] = todayKst;
      await pgPool.query(
        `UPDATE users SET ${col} = $1, daily_study_dates_json = $2::jsonb WHERE id = $3`,
        [nextProg, JSON.stringify(dates), userId]
      );
      if (audioUrl && (weekNumber === 1 || weekNumber === 4)) {
        const audioCol = weekNumber === 1 ? "audio_w1_url" : "audio_w4_url";
        await pgPool.query(`UPDATE users SET ${audioCol} = $1 WHERE id = $2`, [audioUrl, userId]);
      }
      if (weekNumber === 4 && nextProg >= 100 && prev.current_book_id) {
        const list = parseJsonField(prev.completed_books_json, []);
        const set = new Set(Array.isArray(list) ? list : []);
        set.add(prev.current_book_id);
        await pgPool.query("UPDATE users SET completed_books_json = $1::jsonb WHERE id = $2", [
          JSON.stringify(Array.from(set)),
          userId
        ]);
      }
      const { rows } = await pgPool.query("SELECT * FROM users WHERE id = $1", [userId]);
      return {
        user: formatUserRow(rows[0]),
        alreadyCreditedToday: false,
        progress: nextProg
      };
    }

    const safeProg = Math.min(100, Math.max(0, Number(progressVal) || 100));
    await pgPool.query(`UPDATE users SET ${col} = $1 WHERE id = $2`, [safeProg, userId]);
    if (audioUrl && (weekNumber === 1 || weekNumber === 4)) {
      const audioCol = weekNumber === 1 ? "audio_w1_url" : "audio_w4_url";
      await pgPool.query(`UPDATE users SET ${audioCol} = $1 WHERE id = $2`, [audioUrl, userId]);
    }
    if (weekNumber === 4 && safeProg >= 100 && prev.current_book_id) {
      const list = parseJsonField(prev.completed_books_json, []);
      const set = new Set(Array.isArray(list) ? list : []);
      set.add(prev.current_book_id);
      await pgPool.query("UPDATE users SET completed_books_json = $1::jsonb WHERE id = $2", [
        JSON.stringify(Array.from(set)),
        userId
      ]);
    }
    const { rows } = await pgPool.query("SELECT * FROM users WHERE id = $1", [userId]);
    return {
      user: formatUserRow(rows[0]),
      alreadyCreditedToday: false,
      progress: safeProg
    };
  }

  const sqliteDb = getSqliteDb();
  const prev = sqliteDb.prepare("SELECT * FROM users WHERE id = ?").get(userId);
  if (!prev) throw new Error("학생을 찾을 수 없습니다.");
  const curProg = Number(prev[col]) || 0;
  const dates = parseJsonField(prev.daily_study_dates_json, {});

  if (enforceDailyLimit) {
    if (dates[weekKey] === todayKst) {
      return {
        user: formatUserRow(prev),
        alreadyCreditedToday: true,
        progress: curProg
      };
    }
    const nextProg = Math.min(100, Math.floor(curProg / 20) * 20 + 20);
    dates[weekKey] = todayKst;
    sqliteDb
      .prepare(`UPDATE users SET ${col} = ?, daily_study_dates_json = ? WHERE id = ?`)
      .run(nextProg, JSON.stringify(dates), userId);
    if (audioUrl && (weekNumber === 1 || weekNumber === 4)) {
      const audioCol = weekNumber === 1 ? "audio_w1_url" : "audio_w4_url";
      sqliteDb.prepare(`UPDATE users SET ${audioCol} = ? WHERE id = ?`).run(audioUrl, userId);
    }
    if (weekNumber === 4 && nextProg >= 100 && prev.current_book_id) {
      const list = parseJsonField(prev.completed_books_json, []);
      const set = new Set(Array.isArray(list) ? list : []);
      set.add(prev.current_book_id);
      sqliteDb.prepare("UPDATE users SET completed_books_json = ? WHERE id = ?").run(
        JSON.stringify(Array.from(set)),
        userId
      );
    }
    const updated = sqliteDb.prepare("SELECT * FROM users WHERE id = ?").get(userId);
    return {
      user: formatUserRow(updated),
      alreadyCreditedToday: false,
      progress: nextProg
    };
  }

  const safeProg = Math.min(100, Math.max(0, Number(progressVal) || 100));
  sqliteDb.prepare(`UPDATE users SET ${col} = ? WHERE id = ?`).run(safeProg, userId);
  if (audioUrl && (weekNumber === 1 || weekNumber === 4)) {
    const audioCol = weekNumber === 1 ? "audio_w1_url" : "audio_w4_url";
    sqliteDb.prepare(`UPDATE users SET ${audioCol} = ? WHERE id = ?`).run(audioUrl, userId);
  }
  if (weekNumber === 4 && safeProg >= 100 && prev.current_book_id) {
    const list = parseJsonField(prev.completed_books_json, []);
    const set = new Set(Array.isArray(list) ? list : []);
    set.add(prev.current_book_id);
    sqliteDb.prepare("UPDATE users SET completed_books_json = ? WHERE id = ?").run(
      JSON.stringify(Array.from(set)),
      userId
    );
  }
  const updated = sqliteDb.prepare("SELECT * FROM users WHERE id = ?").get(userId);
  return {
    user: formatUserRow(updated),
    alreadyCreditedToday: false,
    progress: safeProg
  };
}

/**
 * Records today's KST completion date for the 3rd mission (age-specific curriculum).
 */
async function markAgeTrackCompleteToday(userId) {
  const cleanUid = String(userId || "").trim();
  if (!cleanUid) throw new Error("학생 ID가 필요합니다.");
  const todayKst = getKstTodayDateString();
  const pgPool = getPgPool();

  if (pgPool) {
    const existingRes = await pgPool.query("SELECT * FROM users WHERE id = $1", [cleanUid]);
    if (existingRes.rows.length === 0) throw new Error("학생을 찾을 수 없습니다.");
    const dates = parseJsonField(existingRes.rows[0].daily_study_dates_json, {});
    dates.age_track = todayKst;
    await pgPool.query("UPDATE users SET daily_study_dates_json = $1::jsonb WHERE id = $2", [
      JSON.stringify(dates),
      cleanUid
    ]);
    const { rows } = await pgPool.query("SELECT * FROM users WHERE id = $1", [cleanUid]);
    return { user: formatUserRow(rows[0]), todayKst };
  }

  const sqliteDb = getSqliteDb();
  const prev = sqliteDb.prepare("SELECT * FROM users WHERE id = ?").get(cleanUid);
  if (!prev) throw new Error("학생을 찾을 수 없습니다.");
  const dates = parseJsonField(prev.daily_study_dates_json, {});
  dates.age_track = todayKst;
  sqliteDb
    .prepare("UPDATE users SET daily_study_dates_json = ? WHERE id = ?")
    .run(JSON.stringify(dates), cleanUid);
  const updated = sqliteDb.prepare("SELECT * FROM users WHERE id = ?").get(cleanUid);
  return { user: formatUserRow(updated), todayKst };
}

module.exports = {
  formatTeacherRow,
  formatUserRow,
  generateEnglishInitialsFromName,
  generateRandomStudentPin,
  normalizeGradeLabel,
  normalizeLevel,
  allocateLoginIdIfNeeded,
  getUserRawById,
  verifyStudentPin,
  verifyTeacherLogin,
  createStudent,
  bulkCreateStudents,
  updateStudentAssignment,
  deleteStudent,
  createTeacher,
  updateTeacher,
  deleteTeacher,
  updateUserProgress,
  markAgeTrackCompleteToday
};
