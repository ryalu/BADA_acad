/**
 * BADA 영어 Web Service Server (Production, Multi-Academy Auth & Security Hardened)
 * Serves the Student App (/student), Teacher SaaS Backoffice (/teacher),
 * Isolated Vocab Grading (/vocab-check), and PostgreSQL/SQLite Dual-Engine REST APIs.
 */

const http = require("node:http");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const {
  DEFAULT_ACADEMY_ID,
  initPostgresPoolIfConfigured,
  getDbEngineInfo,
  getAllBootstrapData,
  cleanupOrphanVocabChunks,
  // Auth & sessions
  createSession,
  revokeSession,
  setSessionActiveProfile,
  setSessionParentUnlocked,
  setSessionImpersonation,
  QA_ROLES,
  ensureQaSandboxAccounts,
  applyQaStateJump,
  resetQaSandboxData,
  getSessionContext,
  verifyEmailLogin,
  verifyAcademyStudentPinLogin,
  registerPersonalStudent,
  applyAcademy,
  updatePersonalSelfSettings,
  changeOwnPassword,
  detachStudentFromAcademy,
  deletePersonalAccount,
  adminResetPassword,
  // Family Accounts & 1-Time 72h Transfer Codes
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
  claimTransferCodeForFamily,
  // Academies & visibility
  getAcademyById,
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
  resolveJoinRequest,
  // Admin monitoring & settings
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
  transferStudentsByAdmin,
  createActiveAcademyByAdmin,
  // Users & teachers
  getUserRawById,
  updateUserProgress,
  markAgeTrackCompleteToday,
  createStudent,
  bulkCreateStudents,
  updateStudentAssignment,
  deleteStudent,
  createTeacher,
  updateTeacher,
  deleteTeacher,
  // Books & media
  getBookMetaById,
  createBook,
  updateBook,
  getBookIllustrations,
  getBookCoverBuffer,
  ensureBookIllustrations,
  getIllustrationJobStatus,
  reanalyzeAllBooksWithLLM,
  uploadBookIllustration,
  regenerateSingleBookIllustration,
  saveStudentRecording,
  listStudentRecordings,
  getAcademyRecordingSummary,
  markRecordingReviewed,
  getCachedTtsAudio,
  saveCachedTtsAudio,
  getOrCreateBookWorksheets,
  // Vocabulary
  seedVocabIfEmpty,
  getStudentVocabState,
  getPublicVocabCatalog,
  filterCatalogByTiers,
  getVocabUnitContent,
  getSpecialVocabDeck,
  buildVocabQuiz,
  submitVocabAttempt,
  updateStudentVocabSettings,
  getPronunciationFocusForStudent,
  completePronunciationFocusToday,
  // Songs
  getSongMetaById,
  seedSeasonalSongsIfEmpty,
  listSeasonalSongs,
  getSeasonalSongAudio,
  saveSeasonalSong,
  toggleSeasonalSong,
  deleteSeasonalSong,
  listStudentSongProgress,
  updateStudentSongProgress,
  // Grammar, Phonics & Alphabet
  getStudentGrammarState,
  completeGrammarWarmup,
  completeGrammarUnit,
  completeGrammarStageBoss,
  updateStudentGrammarSettings,
  seedPhonicsDecodableBooksIfNeeded,
  seedRawBooksFromDiskIfNeeded,
  getStudentPhonicsState,
  completePhonicsDailySession,
  recordSightWordReview,
  submitPhonicsStepTest,
  updateStudentPhonicsSettings,
  getSightWordSessionQueue,
  completeSightWordDailySession,
  submitSightWordCategoryTest,
  getStudentAlphabetProgress,
  saveStudentAlphabetProgress,
  getStudentLifeBasicsProgress,
  recordLifeBasicsCompletion,
  recordLifeBasicsLesson,
  recordStudyLog,
  recordAlphabetTraceLog,
  resolveVocabWordLabels,
  listStudentStudyLogs,
  getAcademyStudyLogSummary,
  createPrintOrder,
  listPrintOrdersForScope,
  cancelPrintOrderByRequester,
  updatePrintOrderStatusAdmin,
  getStudentReport,
  listStudentReportHistory,
  upsertStudentReport,
  listAcademyReportStatuses,
  getPublicReportByToken,
  seedDolchSightWordsIfEmpty,
  getDolchSightWordSummary,
  listDolchSightWords
} = require("./db");
const {
  planBookPagesWithLLM,
  evaluatePopoSpeech,
  evaluateWordPronunciationWithAI,
  generateTeacherQuestions,
  generateParentFeedbackMessage,
  analyzeSongLyricsWithLLM
} = require("./ai-engine");

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "0.0.0.0";
const DIST_DIR = path.resolve(__dirname, "dist");
const PUBLIC_DIR = path.resolve(__dirname, "public");
const SERVE_DIR = fs.existsSync(path.join(DIST_DIR, "index.html")) ? DIST_DIR : PUBLIC_DIR;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2"
};

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "microphone=(self), camera=(), geolocation=()"
};

// Lightweight write/compute rate limiter keyed by authenticated actor or IP
const rateLimitMap = new Map();
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_ANON = 60;
const RATE_LIMIT_MAX_AUTH = 180;
const TTS_RATE_LIMIT_MAX_ANON = 360;
const TTS_RATE_LIMIT_MAX_AUTH = 480;

// Failed login brute-force protection: 10 attempts per 5 minutes per IP + identifier
const failedLoginMap = new Map();
const LOGIN_FAIL_WINDOW_MS = 5 * 60 * 1000;
const LOGIN_FAIL_MAX = 10;

function getClientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  return (typeof forwarded === "string" ? forwarded.split(",")[0].trim() : req.socket?.remoteAddress) || "unknown";
}

function checkRateLimit(req, auth, bucket = "default") {
  const actorKey = auth ? `${auth.actorType}:${auth.actorId}` : getClientIp(req);
  const isTts = bucket === "tts";
  const key = isTts ? `tts:${actorKey}` : actorKey;
  const limit = isTts
    ? auth
      ? TTS_RATE_LIMIT_MAX_AUTH
      : TTS_RATE_LIMIT_MAX_ANON
    : auth
      ? RATE_LIMIT_MAX_AUTH
      : RATE_LIMIT_MAX_ANON;
  const now = Date.now();
  const entry = rateLimitMap.get(key);
  if (!entry || now - entry.start > RATE_LIMIT_WINDOW_MS) {
    rateLimitMap.set(key, { start: now, count: 1 });
    return true;
  }
  entry.count += 1;
  return entry.count <= limit;
}

function isLoginThrottled(req, identifier) {
  const key = `${getClientIp(req)}:${String(identifier || "").trim().toLowerCase()}`;
  const entry = failedLoginMap.get(key);
  if (!entry) return false;
  if (Date.now() - entry.start > LOGIN_FAIL_WINDOW_MS) {
    failedLoginMap.delete(key);
    return false;
  }
  return entry.count >= LOGIN_FAIL_MAX;
}

function recordLoginFailure(req, identifier) {
  const key = `${getClientIp(req)}:${String(identifier || "").trim().toLowerCase()}`;
  const now = Date.now();
  const entry = failedLoginMap.get(key);
  if (!entry || now - entry.start > LOGIN_FAIL_WINDOW_MS) {
    failedLoginMap.set(key, { start: now, count: 1 });
  } else {
    entry.count += 1;
  }
}

function clearLoginFailure(req, identifier) {
  const key = `${getClientIp(req)}:${String(identifier || "").trim().toLowerCase()}`;
  failedLoginMap.delete(key);
}

function getCorsHeaders(req) {
  const rawAllowed = String(process.env.ALLOWED_ORIGIN || "").trim();
  const reqOrigin = String(req?.headers?.origin || "").trim();
  const host = String(req?.headers?.host || "").trim();

  if (rawAllowed && rawAllowed !== "*") {
    const allowedList = rawAllowed.split(",").map((s) => s.trim()).filter(Boolean);
    if (reqOrigin && allowedList.includes(reqOrigin)) {
      return {
        "Access-Control-Allow-Origin": reqOrigin,
        "Access-Control-Allow-Credentials": "true",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        Vary: "Origin"
      };
    }
    return {
      "Access-Control-Allow-Origin": allowedList[0] || "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization"
    };
  }

  if (reqOrigin && host && (reqOrigin === `http://${host}` || reqOrigin === `https://${host}`)) {
    return {
      "Access-Control-Allow-Origin": reqOrigin,
      "Access-Control-Allow-Credentials": "true",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      Vary: "Origin"
    };
  }

  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization"
  };
}

function sendJson(res, statusCode, payload, extraHeaders = {}, req = null) {
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    ...getCorsHeaders(req),
    "Content-Type": "application/json; charset=utf-8",
    ...extraHeaders
  });
  res.end(JSON.stringify(payload, null, 2));
}

function parseJsonBody(req, maxBytes = 100 * 1024) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > maxBytes) {
        req.destroy();
        reject(new Error("Payload too large"));
      }
    });
    req.on("end", () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (_) {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

function parseCookies(req) {
  const header = req?.headers?.cookie;
  const out = {};
  if (!header) return out;
  for (const part of String(header).split(";")) {
    const eqIdx = part.indexOf("=");
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch (_) {
      out[key] = val;
    }
  }
  return out;
}

function extractBearerOrCookieToken(req) {
  const authHeader = String(req?.headers?.authorization || "").trim();
  if (/^Bearer\s+/i.test(authHeader)) {
    return authHeader.replace(/^Bearer\s+/i, "").trim();
  }
  const cookies = parseCookies(req);
  return cookies.bada_session ? String(cookies.bada_session).trim() : "";
}

function isHttpsRequest(req) {
  return (
    String(req?.headers?.["x-forwarded-proto"] || "").toLowerCase().includes("https") ||
    Boolean(req?.socket?.encrypted)
  );
}

function buildSessionCookie(req, token, maxAgeSec = 30 * 24 * 60 * 60) {
  const parts = [
    `bada_session=${encodeURIComponent(token || "")}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${Math.max(0, Number(maxAgeSec) || 0)}`
  ];
  if (isHttpsRequest(req)) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

function canUseAiGeneration(auth) {
  return Boolean(auth?.isSuperAdmin || auth?.academy?.ai_generation_enabled);
}

function canAccessPrintOrders(auth) {
  if (!auth) return { ok: false, error: "로그인이 필요합니다." };
  if (auth.actorType === "teacher") {
    return {
      ok: true,
      requesterType: "teacher",
      requesterId: auth.actorId,
      requesterName: auth.teacher?.name || "선생님",
      requesterEmail: auth.teacher?.email || null,
      academyId: auth.academyId || null,
      academyName: auth.academy?.name || null
    };
  }
  if (auth.actorType === "student" && auth.family?.isOwnerSession && auth.family.isUnlocked) {
    return {
      ok: true,
      requesterType: "family",
      requesterId: auth.sessionActorId || auth.actorId,
      requesterName: auth.sessionActorName || auth.user?.name || "보호자",
      requesterEmail: auth.sessionActorEmail || null,
      academyId: null,
      academyName: auth.family.familyName || "가족 계정"
    };
  }
  if (auth.actorType === "student" && (auth.user?.account_type || "academy") === "personal" && !auth.family) {
    return {
      ok: true,
      requesterType: "personal",
      requesterId: auth.sessionActorId || auth.actorId,
      requesterName: auth.user?.name || "개인 회원",
      requesterEmail: auth.user?.email || null,
      academyId: null,
      academyName: "개인 회원"
    };
  }
  return { ok: false, error: "학습지 제본·택배 신청 권한이 없습니다." };
}

function canAccessBook(bookMeta, auth) {
  if (!bookMeta) return false;
  if (bookMeta.visibility === "public") return true;
  if (!auth) return false;
  if (auth.isSuperAdmin) return true;
  const hasAnyAcademy = Boolean(
    auth.academyId ||
      (auth.family?.isUnlocked && Array.isArray(auth.familyAcademyIds) && auth.familyAcademyIds.length > 0)
  );
  if (bookMeta.visibility === "all_academies" && hasAnyAcademy) return true;
  if (auth.academyId && bookMeta.academy_id === auth.academyId) return true;
  if (
    auth.family?.isUnlocked &&
    Array.isArray(auth.familyAcademyIds) &&
    auth.familyAcademyIds.includes(bookMeta.academy_id)
  ) {
    return true;
  }
  return false;
}

function canEditBook(bookMeta, auth) {
  if (!bookMeta || !auth || auth.actorType !== "teacher") return false;
  if (auth.isSuperAdmin) return true;
  return bookMeta.academy_id === auth.academyId;
}

function canAccessSong(songMeta, auth) {
  if (!songMeta) return false;
  if (songMeta.visibility === "public") return true;
  if (!auth) return false;
  if (auth.isSuperAdmin) return true;
  if (songMeta.visibility === "all_academies" && Boolean(auth.academyId)) return true;
  return Boolean(auth.academyId && songMeta.academy_id === auth.academyId);
}

function isSuperAdminOrImpersonating(auth) {
  return Boolean(auth && (auth.isSuperAdmin || auth.impersonation?.active));
}

function audit(auth, action, targetType, targetId, detail = "") {
  if (!auth) return;
  recordAuditLog({
    actorId: auth.sessionActorId || auth.actorId,
    actorEmail: auth.teacher?.email || auth.sessionActorEmail || auth.user?.email || null,
    actorName: auth.teacher?.name || auth.sessionActorName || auth.user?.name || null,
    action,
    targetType,
    targetId: targetId || null,
    detail
  }).catch(() => {});
}

function resolveLogAcademyId(auth, resolved) {
  if (resolved?.targetRow) return resolved.targetRow.academy_id || null;
  if (auth?.actorType === "student") return auth.academyId || null;
  return null;
}

function resolveLogSource(auth) {
  return auth?.actorType === "teacher" ? "teacher" : "student";
}

function logStudy(entry) {
  return recordStudyLog(entry).catch(() => null);
}

async function resolveTargetStudentId(auth, requestedUserId, { allowUnlockedFamily = false } = {}) {
  if (!auth) {
    return { error: { status: 401, message: "로그인이 필요합니다." } };
  }
  const reqUid = String(requestedUserId || "").trim();
  if (auth.actorType === "student") {
    if (!reqUid || reqUid === auth.actorId) {
      return { userId: auth.actorId };
    }
    if (allowUnlockedFamily && auth.family?.isOwnerSession && auth.family.isUnlocked) {
      const target = await getUserRawById(reqUid);
      if (target && target.family_id === auth.family.id && (target.status || "active") === "active") {
        return { userId: target.id, targetRow: target };
      }
    }
    return { error: { status: 403, message: "본인 학습 정보만 이용할 수 있습니다." } };
  }
  if (auth.actorType === "teacher") {
    if (!reqUid) {
      return { error: { status: 400, message: "학생 ID가 필요합니다." } };
    }
    const target = await getUserRawById(reqUid);
    if (!target) {
      return { error: { status: 404, message: "학생을 찾을 수 없습니다." } };
    }
    if ((target.account_type || "academy") !== "academy" || target.academy_id !== auth.academyId) {
      return { error: { status: 403, message: "소속 학원 학생 정보만 접근할 수 있습니다." } };
    }
    return { userId: target.id, targetRow: target };
  }
  return { error: { status: 403, message: "접근 권한이 없습니다." } };
}

async function resolveVocabReadScope(urlObj, auth) {
  const rawCode = String(urlObj.searchParams.get("academyCode") || "").trim().toUpperCase();
  if (rawCode) {
    const acad = await getAcademyByJoinCode(rawCode);
    const allowedTiers = await getAllowedVocabTiers(acad ? acad.id : null, false);
    return {
      academyCodeApplied: rawCode,
      academyValid: Boolean(acad),
      academyName: acad ? acad.name : null,
      allowedTiers
    };
  }
  const allowedTiers = await getAllowedVocabTiers(auth?.academyId || null, Boolean(auth?.isSuperAdmin));
  return {
    academyCodeApplied: "",
    academyValid: null,
    academyName: auth?.academy?.name || null,
    allowedTiers
  };
}

function isVocabTierAllowed(allowedTiers, tier, stage = 1) {
  const allowedSet = new Set(Array.isArray(allowedTiers) ? allowedTiers : []);
  const numStage = Number(stage) || 1;
  if (numStage === 2 || numStage === 3) {
    return ["elem_800", "mid_high", "all"].some((t) => allowedSet.has(t));
  }
  const cleanTier = String(tier || "all").trim();
  if (cleanTier === "mid_advanced") return allowedSet.has("mid_advanced");
  if (cleanTier === "essential_forms") return allowedSet.has("essential_forms");
  const normalized = ["elem_800", "mid_high", "all"].includes(cleanTier) ? cleanTier : "all";
  return allowedSet.has(normalized);
}

const SERVER_TTS_SPELLING_ACRONYMS = new Set([
  "OK", "TV", "ID", "AI", "AM", "PM", "CD", "DVD", "PC", "USA", "UK", "EU", "UN",
  "VIP", "DJ", "BBQ", "SNS", "DIY", "GPS", "PDF", "URL", "USB", "UFO", "SOS",
  "ABC", "XYZ", "UVWXYZ", "VWXYZ", "WXYZ", "ABCD", "EFG", "HIJK", "LMNOP", "QRS", "TUV", "WXY"
]);
const SERVER_TTS_HONORIFIC_MAP = { MR: "Mr", MRS: "Mrs", MS: "Ms", DR: "Dr", ST: "St" };

function normalizeTextForTtsServer(rawText) {
  const trimmed = String(rawText || "").trim();
  if (!trimmed) return "";
  return trimmed.replace(/\b([A-Z]{2,}(?:'[A-Z]+)?|I'[A-Z]+)\b/g, (tok) => {
    if (/^I'[A-Z]+$/.test(tok)) {
      return `I${tok.slice(1).toLowerCase()}`;
    }
    const base = tok.replace(/'[A-Z]+$/, "");
    if (SERVER_TTS_HONORIFIC_MAP[base]) {
      return SERVER_TTS_HONORIFIC_MAP[base];
    }
    if (SERVER_TTS_SPELLING_ACRONYMS.has(tok) || !/[AEIOUY]/.test(base)) {
      return tok;
    }
    return tok.toLowerCase();
  });
}

const server = http.createServer(async (req, res) => {
  const reply = (statusCode, payload, extraHeaders = {}) =>
    sendJson(res, statusCode, payload, extraHeaders, req);

  const requireAuth = (auth) => {
    if (!auth) {
      reply(401, { ok: false, error: "로그인이 필요합니다." });
      return false;
    }
    return true;
  };

  const requireTeacher = (auth) => {
    if (!requireAuth(auth)) return false;
    if (auth.actorType !== "teacher") {
      reply(403, { ok: false, error: "선생님 권한이 필요합니다." });
      return false;
    }
    return true;
  };

  const requireDirector = (auth) => {
    if (!requireTeacher(auth)) return false;
    if (auth.teacher.role !== "director" && !auth.isSuperAdmin) {
      reply(403, { ok: false, error: "원장님 권한이 필요합니다." });
      return false;
    }
    return true;
  };

  const requireSuperAdmin = (auth) => {
    if (!requireTeacher(auth)) return false;
    if (!auth.isSuperAdmin) {
      reply(403, { ok: false, error: "최고 관리자 권한이 필요합니다." });
      return false;
    }
    return true;
  };

  const requireFamilyOwnerSession = (auth) => {
    if (!requireAuth(auth)) return false;
    if (auth.actorType !== "student" || !auth.family?.isOwnerSession || !auth.family?.id) {
      reply(403, { ok: false, error: "가족 계정의 보호자 세션에서만 이용할 수 있습니다." });
      return false;
    }
    return true;
  };

  const requireParentUnlocked = (auth) => {
    if (!requireFamilyOwnerSession(auth)) return false;
    if (!auth.family.isUnlocked) {
      reply(403, { ok: false, locked: true, error: "보호자 잠금을 먼저 해제해 주세요." });
      return false;
    }
    return true;
  };

  const requireNotLockedFamily = (auth) => {
    if (!requireAuth(auth)) return false;
    if (auth.actorType === "student") {
      if (auth.family?.isOwnerSession) {
        if (!auth.family.isUnlocked) {
          reply(403, { ok: false, locked: true, error: "보호자 잠금 해제 후 이용할 수 있습니다." });
          return false;
        }
      } else if (auth.user?.is_child_profile) {
        reply(403, { ok: false, error: "자녀 프로필에서는 보호자 설정을 변경할 수 없습니다." });
        return false;
      }
    }
    return true;
  };

  try {
    if (req.method === "OPTIONS") {
      return reply(200, { ok: true });
    }

    const urlObj = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    let pathname = "/";
    try {
      pathname = decodeURIComponent(urlObj.pathname);
    } catch (_) {
      return reply(400, { error: "Bad Request" });
    }

    const auth = pathname.startsWith("/api/")
      ? await getSessionContext(extractBearerOrCookieToken(req))
      : null;

    if (req.method === "POST" && !checkRateLimit(req, auth, pathname === "/api/tts" ? "tts" : "default")) {
      return reply(429, { error: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요." });
    }

    // 0. Health check
    if (pathname === "/api/health" && req.method === "GET") {
      return reply(200, {
        status: "ok",
        service: "bada-english-platform",
        ...getDbEngineInfo(),
        timestamp: new Date().toISOString()
      });
    }

    // 0-B. Public Parent Mobile Learning Report (token-scoped, zero PII)
    const publicReportMatch = pathname.match(/^\/api\/public\/report\/([A-Za-z0-9_-]{8,48})$/);
    if (publicReportMatch && req.method === "GET") {
      try {
        const report = await getPublicReportByToken(publicReportMatch[1]);
        if (!report) {
          return reply(404, { ok: false, error: "리포트를 찾을 수 없거나 만료되었습니다." });
        }
        return reply(200, { ok: true, report }, { "Cache-Control": "no-store" });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    // 1. Scoped Bootstrap endpoint
    if (pathname === "/api/bootstrap" && req.method === "GET") {
      if (!auth) {
        return reply(
          200,
          { authenticated: false, ...getDbEngineInfo() },
          { "Cache-Control": "no-store" }
        );
      }
      const data = await getAllBootstrapData(auth);
      if (auth.actorType === "teacher") {
        const joinRequests = await listJoinRequestsForAcademy(auth.academyId);
        const [vocabVisibility, platformSettings] = auth.isSuperAdmin
          ? await Promise.all([listContentVisibility(), getPlatformSettings()])
          : [undefined, undefined];
        return reply(
          200,
          {
            authenticated: true,
            actorType: "teacher",
            academy: auth.academy,
            loggedTeacher: auth.teacher,
            joinRequests,
            impersonation: auth.impersonation || null,
            ...(vocabVisibility ? { vocabVisibility } : {}),
            ...(platformSettings ? { platformSettings } : {}),
            ...data
          },
          { "Cache-Control": "no-store" }
        );
      }

      const pendingJoinRequest =
        auth.user.account_type === "personal"
          ? await getPendingJoinRequestForUser(auth.actorId)
          : null;
      const familyProfiles = auth.family?.isOwnerSession && auth.family?.id
        ? await listFamilyProfiles(auth.family.id, { includeProgress: false })
        : [];
      return reply(
        200,
        {
          authenticated: true,
          actorType: "student",
          academy: auth.academy,
          currentUser: auth.user,
          pendingJoinRequest,
          family: auth.family || null,
          familyProfiles,
          impersonation: auth.impersonation || null,
          ...data
        },
        { "Cache-Control": "no-store" }
      );
    }

    // 1-A. Deprecated insecure dropdown endpoints
    if (
      (pathname === "/api/auth/student" || pathname === "/api/auth/teacher") &&
      req.method === "POST"
    ) {
      return reply(410, {
        ok: false,
        error: "이 로그인 방식은 더 이상 지원되지 않습니다. 새로고침 후 다시 로그인해 주세요."
      });
    }

    // 1-B. Unified Email + Password Login (personal / middle-school / teacher / director)
    if (pathname === "/api/auth/login" && req.method === "POST") {
      const body = await parseJsonBody(req);
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "").trim();
      if (isLoginThrottled(req, `email:${email}`)) {
        return reply(429, { ok: false, error: "로그인 시도가 너무 많습니다. 5분 뒤 다시 시도해 주세요." });
      }
      const authRes = await verifyEmailLogin(email, password);
      if (!authRes.ok) {
        recordLoginFailure(req, `email:${email}`);
        return reply(401, { ok: false, error: authRes.error });
      }
      clearLoginFailure(req, `email:${email}`);
      const actorId = authRes.actorType === "teacher" ? authRes.teacher.id : authRes.user.id;
      const { token } = await createSession(authRes.actorType, actorId, authRes.academyId || null);
      return reply(
        200,
        {
          ok: true,
          token,
          actorType: authRes.actorType,
          ...(authRes.teacher ? { teacher: authRes.teacher } : { user: authRes.user })
        },
        { "Set-Cookie": buildSessionCookie(req, token) }
      );
    }

    // 1-C. Academy Student Login (6-char Academy Code + Name/login_id + 4-digit PIN)
    if (pathname === "/api/auth/student-pin" && req.method === "POST") {
      const body = await parseJsonBody(req);
      const academyCode = String(body.academyCode || "").trim().toUpperCase();
      const identifier = String(body.identifier || "").trim();
      const pinCode = String(body.pinCode || "").trim();
      const throttleKey = `pin:${academyCode}:${identifier}`;
      if (isLoginThrottled(req, throttleKey)) {
        return reply(429, { ok: false, error: "로그인 시도가 너무 많습니다. 5분 뒤 다시 시도해 주세요." });
      }
      const authRes = await verifyAcademyStudentPinLogin(academyCode, identifier, pinCode);
      if (!authRes.ok) {
        recordLoginFailure(req, throttleKey);
        return reply(401, { ok: false, error: authRes.error });
      }
      clearLoginFailure(req, throttleKey);
      const { token } = await createSession("student", authRes.user.id, authRes.academyId);
      return reply(
        200,
        { ok: true, token, actorType: "student", user: authRes.user },
        { "Set-Cookie": buildSessionCookie(req, token) }
      );
    }

    // 1-D. Personal Member Signup
    if (pathname === "/api/auth/register-personal" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const { auto_approve_personal } = await getPlatformSettings();
        const user = await registerPersonalStudent(body, { autoApprove: auto_approve_personal });
        if (user.status === "pending") {
          return reply(200, { ok: true, pendingApproval: true, user });
        }
        const { token } = await createSession("student", user.id, null);
        return reply(
          200,
          { ok: true, pendingApproval: false, token, actorType: "student", user },
          { "Set-Cookie": buildSessionCookie(req, token) }
        );
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    // 1-E. External Academy Application (Pending until super_admin approves)
    if (pathname === "/api/auth/academy-apply" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const result = await applyAcademy(body);
        return reply(200, { ok: true, ...result });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    // 1-F. Logout
    if (pathname === "/api/auth/logout" && req.method === "POST") {
      const token = extractBearerOrCookieToken(req);
      if (token) {
        await revokeSession(token).catch(() => {});
      }
      return reply(200, { ok: true }, { "Set-Cookie": buildSessionCookie(req, "", 0) });
    }

    // 1-G. Personal Account Self Settings, Password Change, Deletion & Join Requests
    if (pathname === "/api/account/self-update" && req.method === "POST") {
      if (!requireNotLockedFamily(auth)) return;
      if (auth.actorType !== "student") {
        return reply(403, { ok: false, error: "학생/개인 회원만 이용할 수 있습니다." });
      }
      try {
        const body = await parseJsonBody(req);
        const ownerId = auth.sessionActorId || auth.actorId;
        const user = await updatePersonalSelfSettings(ownerId, body);
        return reply(200, { ok: true, user });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/account/change-password" && req.method === "POST") {
      if (!requireNotLockedFamily(auth)) return;
      try {
        const body = await parseJsonBody(req);
        const targetActorId = auth.actorType === "student" ? (auth.sessionActorId || auth.actorId) : auth.actorId;
        await changeOwnPassword(auth.actorType, targetActorId, body.currentPassword, body.newPassword);
        return reply(200, { ok: true });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/account/delete" && req.method === "POST") {
      if (!requireNotLockedFamily(auth)) return;
      if (auth.actorType !== "student") {
        return reply(403, { ok: false, error: "학생/개인 회원만 직접 탈퇴할 수 있습니다." });
      }
      try {
        const body = await parseJsonBody(req);
        await deletePersonalAccount(auth.sessionActorId || auth.actorId, body.password);
        return reply(200, { ok: true }, { "Set-Cookie": buildSessionCookie(req, "", 0) });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/academy/join-request" && req.method === "POST") {
      if (!requireNotLockedFamily(auth)) return;
      if (auth.actorType !== "student") {
        return reply(403, { ok: false, error: "개인 회원만 학원 가입 요청을 보낼 수 있습니다." });
      }
      try {
        const body = await parseJsonBody(req);
        let targetUserId = auth.sessionActorId || auth.actorId;
        const requestedUid = String(body.userId || "").trim();
        if (requestedUid && requestedUid !== targetUserId) {
          if (!auth.family?.isUnlocked) {
            return reply(403, { ok: false, error: "자녀 학원 가입 요청 권한이 없습니다." });
          }
          const childRow = await getUserRawById(requestedUid);
          if (!childRow || childRow.family_id !== auth.family.id) {
            return reply(403, { ok: false, error: "우리 가족 프로필에 대해서만 요청할 수 있습니다." });
          }
          targetUserId = childRow.id;
        }
        const pendingJoinRequest = await createJoinRequest(targetUserId, body.academyCode);
        return reply(200, { ok: true, pendingJoinRequest });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/academy/join-request/cancel" && req.method === "POST") {
      if (!requireNotLockedFamily(auth)) return;
      if (auth.actorType !== "student") {
        return reply(403, { ok: false, error: "권한이 없습니다." });
      }
      try {
        const body = await parseJsonBody(req);
        let targetUserId = auth.sessionActorId || auth.actorId;
        const requestedUid = String(body?.userId || "").trim();
        if (requestedUid && requestedUid !== targetUserId) {
          if (!auth.family?.isUnlocked) {
            return reply(403, { ok: false, error: "권한이 없습니다." });
          }
          const childRow = await getUserRawById(requestedUid);
          if (!childRow || childRow.family_id !== auth.family.id) {
            return reply(403, { ok: false, error: "권한이 없습니다." });
          }
          targetUserId = childRow.id;
        }
        await cancelJoinRequest(targetUserId);
        return reply(200, { ok: true });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/academy/join-requests/resolve" && req.method === "POST") {
      if (!requireTeacher(auth)) return;
      try {
        const body = await parseJsonBody(req);
        await resolveJoinRequest(body.requestId, auth.academyId, auth.actorId, body.decision);
        const [bootstrap, joinRequests] = await Promise.all([
          getAllBootstrapData(auth),
          listJoinRequestsForAcademy(auth.academyId)
        ]);
        return reply(200, { ok: true, users: bootstrap.users, joinRequests });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/academy/regenerate-code" && req.method === "POST") {
      if (!requireDirector(auth)) return;
      try {
        const body = await parseJsonBody(req);
        const targetId =
          auth.isSuperAdmin && body.academyId
            ? String(body.academyId).trim()
            : auth.academyId;
        const academy = await regenerateAcademyJoinCode(targetId);
        if (auth.isSuperAdmin) {
          audit(auth, "academy_code_regenerate", "academy", targetId, `${academy.name} 코드 재발급`);
        }
        return reply(200, { ok: true, academy });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    // 1-G2. Family Account Profiles, PIN Gate, Children Management & Transfer Link
    if (pathname === "/api/family/profiles" && req.method === "GET") {
      if (!requireFamilyOwnerSession(auth)) return;
      try {
        const profiles = await listFamilyProfiles(auth.family.id, { includeProgress: false });
        return reply(200, { ok: true, family: auth.family, profiles });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/family/setup" && req.method === "POST") {
      if (!requireAuth(auth)) return;
      if (auth.actorType !== "student" || auth.user?.account_type !== "personal" || auth.user?.is_child_profile) {
        return reply(403, { ok: false, error: "개인 이메일 회원만 가족 계정을 시작할 수 있습니다." });
      }
      try {
        const body = await parseJsonBody(req);
        const result = await setupFamilyForPersonalUser(auth.sessionActorId || auth.actorId, body);
        audit(auth, "family_setup", "family", result.familyId, `${result.familyName}`);
        return reply(200, { ok: true, ...result });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/family/select-profile" && req.method === "POST") {
      if (!requireFamilyOwnerSession(auth)) return;
      try {
        const body = await parseJsonBody(req);
        const targetId = String(body.profileUserId || "").trim();
        if (!targetId) {
          return reply(400, { ok: false, error: "선택할 프로필을 지정해 주세요." });
        }
        const profiles = await listFamilyProfiles(auth.family.id, { includeProgress: false });
        const matched = profiles.find((p) => p.id === targetId && p.status === "active");
        if (!matched) {
          return reply(404, { ok: false, error: "선택할 수 있는 가족 프로필을 찾을 수 없습니다." });
        }
        await setSessionActiveProfile(auth.tokenHash, matched.id);
        return reply(200, { ok: true, activeProfileUserId: matched.id });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/family/unlock" && req.method === "POST") {
      if (!requireFamilyOwnerSession(auth)) return;
      const throttleKey = `family_unlock:${auth.sessionActorId}`;
      if (isLoginThrottled(req, throttleKey)) {
        return reply(429, { ok: false, error: "잠금 해제 시도가 너무 많습니다. 5분 뒤 다시 시도해 주세요." });
      }
      try {
        const body = await parseJsonBody(req);
        const result = await verifyParentUnlock(auth.sessionActorId, body);
        clearLoginFailure(req, throttleKey);
        await setSessionParentUnlocked(auth.tokenHash, result.unlockedUntil);
        return reply(200, { ok: true, unlockedUntil: result.unlockedUntil });
      } catch (err) {
        if ((err.statusCode || 400) === 401) {
          recordLoginFailure(req, throttleKey);
        }
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/family/lock" && req.method === "POST") {
      if (!requireFamilyOwnerSession(auth)) return;
      await setSessionParentUnlocked(auth.tokenHash, null);
      return reply(200, { ok: true });
    }

    if (pathname === "/api/family/overview" && req.method === "GET") {
      if (!requireParentUnlocked(auth)) return;
      try {
        const [profiles, pendingJoinRequests] = await Promise.all([
          listFamilyProfiles(auth.family.id, { includeProgress: true }),
          listFamilyPendingJoinRequests(auth.family.id)
        ]);
        return reply(
          200,
          { ok: true, family: auth.family, profiles, pendingJoinRequests },
          { "Cache-Control": "no-store" }
        );
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/family/settings" && req.method === "POST") {
      if (!requireParentUnlocked(auth)) return;
      try {
        const body = await parseJsonBody(req);
        const result = await updateFamilySettings(auth.family.id, auth.sessionActorId, body);
        audit(auth, "family_settings_update", "family", auth.family.id, result.familyName || "");
        return reply(200, { ok: true, ...result });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/family/children/add" && req.method === "POST") {
      if (!requireParentUnlocked(auth)) return;
      try {
        const body = await parseJsonBody(req);
        const child = await addFamilyChild(auth.family.id, body);
        audit(auth, "family_child_add", "user", child.id, `${child.name} (${child.grade_label})`);
        const profiles = await listFamilyProfiles(auth.family.id, { includeProgress: true });
        return reply(200, { ok: true, child, profiles });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/family/children/update" && req.method === "POST") {
      if (!requireParentUnlocked(auth)) return;
      try {
        const body = await parseJsonBody(req);
        const child = await updateFamilyChild(auth.family.id, auth.sessionActorId, body.childId, body);
        const profiles = await listFamilyProfiles(auth.family.id, { includeProgress: true });
        return reply(200, { ok: true, child, profiles });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/family/children/remove" && req.method === "POST") {
      if (!requireParentUnlocked(auth)) return;
      try {
        const body = await parseJsonBody(req);
        const result = await removeFamilyChild(auth.family.id, auth.sessionActorId, body.childId);
        audit(
          auth,
          "family_child_remove",
          "user",
          result.childId,
          `${result.name} (${result.mode === "unlinked" ? "가족 연결 해제" : "프로필 삭제"})`
        );
        const profiles = await listFamilyProfiles(auth.family.id, { includeProgress: true });
        return reply(200, { ok: true, ...result, profiles });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/family/claim-transfer-code" && req.method === "POST") {
      if (!requireParentUnlocked(auth)) return;
      const throttleKey = `transfer_claim:${auth.sessionActorId}`;
      if (isLoginThrottled(req, throttleKey)) {
        return reply(429, { ok: false, error: "코드 입력 시도가 너무 많습니다. 5분 뒤 다시 시도해 주세요." });
      }
      try {
        const body = await parseJsonBody(req);
        const result = await claimTransferCodeForFamily({
          code: body.code,
          studentName: body.studentName,
          familyId: auth.family.id,
          ownerUserId: auth.sessionActorId
        });
        clearLoginFailure(req, throttleKey);
        audit(
          auth,
          "transfer_code_claim_family",
          "user",
          result.student.id,
          `${result.student.name} (학원: ${result.sourceAcademyId || "-"})`
        );
        const profiles = await listFamilyProfiles(auth.family.id, { includeProgress: true });
        return reply(200, { ok: true, ...result, profiles });
      } catch (err) {
        recordLoginFailure(req, throttleKey);
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    // 1-H. Super Admin Platform Management APIs
    if (pathname === "/api/admin/academies" && req.method === "GET") {
      if (!requireSuperAdmin(auth)) return;
      try {
        const overview = await getAdminOverview();
        return reply(200, { ok: true, ...overview });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/admin/academies/create" && req.method === "POST") {
      if (!requireSuperAdmin(auth)) return;
      try {
        const body = await parseJsonBody(req);
        const created = await createActiveAcademyByAdmin(body);
        audit(
          auth,
          "academy_create",
          "academy",
          created.academyId,
          `${created.academy.name} (코드: ${created.academy.join_code || "-"})`
        );
        const overview = await getAdminOverview();
        return reply(200, { ok: true, academy: created.academy, ...overview });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/admin/academies/status" && req.method === "POST") {
      if (!requireSuperAdmin(auth)) return;
      try {
        const body = await parseJsonBody(req);
        const academy = await updateAcademyStatus(body.academyId, body.status);
        audit(auth, "academy_status", "academy", academy.id, `${academy.name} -> ${academy.status}`);
        const overview = await getAdminOverview();
        return reply(200, { ok: true, academy, ...overview });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/admin/academies/ai-toggle" && req.method === "POST") {
      if (!requireSuperAdmin(auth)) return;
      try {
        const body = await parseJsonBody(req);
        const academy = await updateAcademyAiEnabled(body.academyId, body.enabled);
        audit(
          auth,
          "academy_ai_toggle",
          "academy",
          academy.id,
          `${academy.name} AI: ${academy.ai_generation_enabled ? "ON" : "OFF"}`
        );
        const overview = await getAdminOverview();
        return reply(200, { ok: true, academy, ...overview });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/admin/settings" && req.method === "POST") {
      if (!requireSuperAdmin(auth)) return;
      try {
        const body = await parseJsonBody(req);
        const platformSettings = await setPlatformSetting(body.key, body.value);
        audit(
          auth,
          "platform_setting",
          "setting",
          String(body.key || ""),
          `auto_approve_personal=${platformSettings.auto_approve_personal}`
        );
        return reply(200, { ok: true, platformSettings });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/admin/personal-users" && req.method === "GET") {
      if (!requireSuperAdmin(auth)) return;
      try {
        const [usersList, platformSettings] = await Promise.all([
          listPersonalUsersForAdmin(),
          getPlatformSettings()
        ]);
        return reply(200, { ok: true, users: usersList, platformSettings });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/admin/personal-users/status" && req.method === "POST") {
      if (!requireSuperAdmin(auth)) return;
      try {
        const body = await parseJsonBody(req);
        const user = await updatePersonalUserStatus(body.userId, body.status);
        audit(
          auth,
          "personal_user_status",
          "user",
          user.id,
          `${user.name} (${user.email || "-"}) -> ${user.status}`
        );
        const usersList = await listPersonalUsersForAdmin();
        return reply(200, { ok: true, user, users: usersList });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/admin/personal-users/delete" && req.method === "POST") {
      if (!requireSuperAdmin(auth)) return;
      try {
        const body = await parseJsonBody(req);
        const deleted = await deletePersonalUserByAdmin(body.userId);
        audit(
          auth,
          "personal_user_delete",
          "user",
          deleted.deletedId,
          `${deleted.name} (${deleted.email || "-"})`
        );
        const usersList = await listPersonalUsersForAdmin();
        return reply(200, { ok: true, users: usersList });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/admin/students-directory" && req.method === "GET") {
      if (!requireSuperAdmin(auth)) return;
      try {
        const academyId = urlObj.searchParams.get("academyId") || "ALL";
        const students = await listStudentsDirectoryForAdmin({ academyId });
        return reply(200, { ok: true, students });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/admin/students/transfer" && req.method === "POST") {
      if (!requireSuperAdmin(auth)) return;
      try {
        const body = await parseJsonBody(req);
        const result = await transferStudentsByAdmin(body);
        const sampleNames = result.moved
          .slice(0, 5)
          .map((m) => m.name)
          .join(", ");
        const cleanReason = String(body.reason || "").trim().slice(0, 200);
        audit(
          auth,
          "student_transfer",
          "academy",
          String(body.targetAcademyId || "personal"),
          `${result.movedCount}명 -> ${result.targetLabel} | 사유: ${cleanReason}${sampleNames ? ` (${sampleNames})` : ""}`
        );
        return reply(200, { ok: true, ...result });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/admin/audit-logs" && req.method === "GET") {
      if (!requireSuperAdmin(auth)) return;
      try {
        const limit = Number(urlObj.searchParams.get("limit")) || 100;
        const logs = await listAuditLogs(limit);
        return reply(200, { ok: true, logs });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/admin/content-visibility" && req.method === "POST") {
      if (!requireSuperAdmin(auth)) return;
      try {
        const body = await parseJsonBody(req);
        const vocabVisibility = await setContentVisibility(body.tierKey, body.visibility);
        audit(
          auth,
          "vocab_visibility",
          "vocab_tier",
          String(body.tierKey || ""),
          `${body.tierKey} -> ${body.visibility}`
        );
        return reply(200, { ok: true, vocabVisibility });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/admin/books/visibility" && req.method === "POST") {
      if (!requireSuperAdmin(auth)) return;
      try {
        const body = await parseJsonBody(req);
        const updated = await setBookVisibility(body.bookId, body.visibility);
        audit(auth, "book_visibility", "book", updated.id, `visibility -> ${updated.visibility}`);
        const bootstrap = await getAllBootstrapData(auth);
        return reply(200, { ok: true, updated, books: bootstrap.books });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/admin/songs/visibility" && req.method === "POST") {
      if (!requireSuperAdmin(auth)) return;
      try {
        const body = await parseJsonBody(req);
        const updated = await setSongVisibility(body.songId, body.visibility);
        audit(auth, "song_visibility", "song", updated.id, `visibility -> ${updated.visibility}`);
        const songs = await listSeasonalSongs({ academyId: auth.academyId, isSuperAdmin: auth.isSuperAdmin });
        return reply(200, { ok: true, updated, songs });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/admin/reset-password" && req.method === "POST") {
      if (!requireSuperAdmin(auth)) return;
      try {
        const body = await parseJsonBody(req);
        const result = await adminResetPassword(body);
        audit(
          auth,
          "admin_reset_password",
          result.actorType,
          result.actorId,
          `email: ${String(body.email || "").trim().toLowerCase()}`
        );
        return reply(200, result);
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/admin/print-orders" && req.method === "GET") {
      if (!requireSuperAdmin(auth)) return;
      try {
        const statusFilter = String(urlObj.searchParams.get("status") || "ALL").trim();
        const result = await listPrintOrdersForScope({
          isSuperAdmin: true,
          status: statusFilter
        });
        return reply(200, { ok: true, ...result });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/admin/print-orders/status" && req.method === "POST") {
      if (!requireSuperAdmin(auth)) return;
      try {
        const body = await parseJsonBody(req);
        const order = await updatePrintOrderStatusAdmin({
          orderId: body.orderId,
          status: body.status,
          trackingCarrier: body.trackingCarrier,
          trackingNumber: body.trackingNumber,
          adminNote: body.adminNote
        });
        audit(
          auth,
          "print_order_status",
          "print_order",
          order.id,
          `${order.order_code} -> ${order.status}`
        );
        return reply(200, { ok: true, order });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    // 1-H2. Super-Admin QA Preview / Impersonation Mode
    if (pathname === "/api/admin/qa/start" && req.method === "POST") {
      if (!isSuperAdminOrImpersonating(auth)) {
        return reply(403, { ok: false, error: "슈퍼 관리자만 기능 테스트 모드를 사용할 수 있습니다." });
      }
      try {
        const body = await parseJsonBody(req);
        const roleKey = String(body.roleKey || "").trim();
        const role = QA_ROLES[roleKey];
        if (!role) {
          return reply(400, { ok: false, error: "유효하지 않은 체험 역할입니다." });
        }
        await ensureQaSandboxAccounts();
        await setSessionImpersonation(auth.tokenHash, role.actorType, role.actorId);
        recordAuditLog({
          actorId: auth.impersonation?.realAdminId || auth.actorId,
          actorEmail: auth.impersonation?.realAdminEmail || auth.teacher?.email || null,
          actorName: auth.impersonation?.realAdminName || auth.teacher?.name || "관리자",
          action: "admin_qa_preview",
          targetType: role.actorType,
          targetId: role.actorId,
          detail: role.label
        });
        return reply(200, { ok: true, roleKey, targetPath: role.targetPath, label: role.label });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/admin/qa/stop" && req.method === "POST") {
      if (!isSuperAdminOrImpersonating(auth)) {
        return reply(403, { ok: false, error: "슈퍼 관리자만 사용할 수 있습니다." });
      }
      try {
        await setSessionImpersonation(auth.tokenHash, null, null);
        return reply(200, { ok: true, targetPath: "/admin/qa" });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/admin/qa/jump" && req.method === "POST") {
      if (!isSuperAdminOrImpersonating(auth)) {
        return reply(403, { ok: false, error: "슈퍼 관리자만 사용할 수 있습니다." });
      }
      try {
        const body = await parseJsonBody(req);
        const preset = String(body.preset || "").trim();
        const fallbackUid =
          auth.actorType === "student" && String(auth.actorId || "").startsWith("stu_qa_")
            ? auth.actorId
            : "stu_qa_elem";
        const targetUserId = String(body.targetUserId || fallbackUid).trim();
        const result = await applyQaStateJump({ targetUserId, preset });
        return reply(200, result);
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/admin/qa/reset" && req.method === "POST") {
      if (!isSuperAdminOrImpersonating(auth)) {
        return reply(403, { ok: false, error: "슈퍼 관리자만 사용할 수 있습니다." });
      }
      try {
        const result = await resetQaSandboxData();
        recordAuditLog({
          actorId: auth.impersonation?.realAdminId || auth.actorId,
          actorEmail: auth.impersonation?.realAdminEmail || auth.teacher?.email || null,
          actorName: auth.impersonation?.realAdminName || auth.teacher?.name || "관리자",
          action: "admin_qa_preview",
          targetType: "sandbox",
          targetId: "acad_qa_sandbox",
          detail: "QA 체험 데이터 전체 초기화"
        });
        return reply(200, result);
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    // 1-I. Student Registration & Assignment CRUD (Teacher Scoped)
    if (pathname === "/api/students/create" && req.method === "POST") {
      if (!requireTeacher(auth)) return;
      const body = await parseJsonBody(req);
      try {
        if (body.current_book_id) {
          const bookMeta = await getBookMetaById(body.current_book_id);
          if (!canAccessBook(bookMeta, auth)) {
            return reply(403, { ok: false, error: "접근 권한이 없는 원서입니다." });
          }
        }
        const student = await createStudent(body, {
          academyId: auth.academyId,
          fallbackTeacherId: auth.actorId
        });
        const bootstrap = await getAllBootstrapData(auth);
        return reply(200, { ok: true, student, users: bootstrap.users });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/students/bulk-create" && req.method === "POST") {
      if (!requireTeacher(auth)) return;
      const body = await parseJsonBody(req, 512 * 1024);
      try {
        const rawRows = Array.isArray(body.rows) ? body.rows : [];
        let titleMap = null;
        const normalizedRows = [];
        for (let i = 0; i < rawRows.length; i += 1) {
          const row = rawRows[i] || {};
          let resolvedBookId = String(row.current_book_id || "").trim();
          if (!resolvedBookId && row.book_title) {
            if (!titleMap) {
              const bootForBooks = await getAllBootstrapData(auth);
              titleMap = new Map(
                (bootForBooks.books || []).map((b) => [String(b.title || "").trim().toLowerCase(), b.id])
              );
            }
            resolvedBookId = titleMap.get(String(row.book_title || "").trim().toLowerCase()) || "";
          }
          if (resolvedBookId) {
            const bookMeta = await getBookMetaById(resolvedBookId);
            if (!bookMeta) {
              return reply(400, { ok: false, error: `${i + 1}번째 행: 존재하지 않는 원서입니다.` });
            }
            if (!canAccessBook(bookMeta, auth)) {
              return reply(403, { ok: false, error: "접근 권한이 없는 원서입니다." });
            }
          }
          normalizedRows.push({ ...row, current_book_id: resolvedBookId });
        }

        const result = await bulkCreateStudents(normalizedRows, {
          academyId: auth.academyId,
          fallbackTeacherId: auth.actorId,
          emptyPinMode: body.emptyPinMode,
          defaultPin: body.defaultPin
        });
        audit(auth, "student_bulk_create", "academy", auth.academyId, `${result.count}명 일괄 등록`);
        const bootstrap = await getAllBootstrapData(auth);
        return reply(200, {
          ok: true,
          created: result.created,
          count: result.count,
          users: bootstrap.users
        });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/students/update" && req.method === "POST") {
      if (!requireTeacher(auth)) return;
      const body = await parseJsonBody(req);
      try {
        if (body.current_book_id) {
          const bookMeta = await getBookMetaById(body.current_book_id);
          if (!canAccessBook(bookMeta, auth)) {
            return reply(403, { ok: false, error: "접근 권한이 없는 원서입니다." });
          }
        }
        const result = await updateStudentAssignment(body, {
          academyId: auth.academyId,
          isSuperAdmin: auth.isSuperAdmin
        });
        const bootstrap = await getAllBootstrapData(auth);
        return reply(200, {
          ok: true,
          ...result,
          users: bootstrap.users
        });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/students/detach" && req.method === "POST") {
      if (!requireTeacher(auth)) return;
      const body = await parseJsonBody(req);
      try {
        await detachStudentFromAcademy(body.userId, auth.academyId);
        const bootstrap = await getAllBootstrapData(auth);
        return reply(200, { ok: true, users: bootstrap.users });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/students/delete" && req.method === "POST") {
      if (!requireTeacher(auth)) return;
      const body = await parseJsonBody(req);
      try {
        await deleteStudent(body.userId, {
          academyId: auth.academyId,
          isSuperAdmin: auth.isSuperAdmin
        });
        const bootstrap = await getAllBootstrapData(auth);
        return reply(200, { ok: true, users: bootstrap.users });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/students/transfer-code" && req.method === "POST") {
      if (!requireTeacher(auth)) return;
      const body = await parseJsonBody(req);
      try {
        const result = await issueStudentTransferCode({
          studentId: body.userId,
          actorAcademyId: auth.academyId,
          isSuperAdmin: auth.isSuperAdmin,
          issuedByTeacherId: auth.actorId
        });
        audit(
          auth,
          "transfer_code_issue",
          "user",
          result.studentId,
          `${result.studentName} (${result.sourceAcademyId || "-"}) 72시간 코드 발급`
        );
        return reply(200, { ok: true, ...result });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/students/claim-transfer-code" && req.method === "POST") {
      if (!requireTeacher(auth)) return;
      const throttleKey = `transfer_claim:${auth.academyId}`;
      if (isLoginThrottled(req, throttleKey)) {
        return reply(429, { ok: false, error: "코드 입력 시도가 너무 많습니다. 5분 뒤 다시 시도해 주세요." });
      }
      const body = await parseJsonBody(req);
      try {
        const result = await claimTransferCodeForAcademy({
          code: body.code,
          studentName: body.studentName,
          targetAcademyId: auth.academyId,
          claimedByTeacherId: auth.actorId
        });
        clearLoginFailure(req, throttleKey);
        audit(
          auth,
          "transfer_code_claim_academy",
          "user",
          result.studentId,
          `${result.studentName}: ${result.sourceAcademyId || "-"} -> ${result.targetAcademyId} (ID: ${result.loginId || "-"})`
        );
        const bootstrap = await getAllBootstrapData(auth);
        return reply(200, { ok: true, ...result, users: bootstrap.users });
      } catch (err) {
        recordLoginFailure(req, throttleKey);
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    // 1-J. Director Teacher Registration & Management CRUD (Academy Scoped)
    if (pathname === "/api/teachers/create" && req.method === "POST") {
      if (!requireDirector(auth)) return;
      const body = await parseJsonBody(req);
      try {
        const teacher = await createTeacher(body, { academyId: auth.academyId });
        const bootstrap = await getAllBootstrapData(auth);
        return reply(200, { ok: true, teacher, teachers: bootstrap.teachers });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/teachers/update" && req.method === "POST") {
      if (!requireTeacher(auth)) return;
      const body = await parseJsonBody(req);
      const targetTid = String(body.teacherId || body.id || "").trim();
      const isSelfUpdate = targetTid && targetTid === auth.actorId;
      const isDirectorOrAdmin = auth.teacher.role === "director" || auth.isSuperAdmin;
      if (!isSelfUpdate && !isDirectorOrAdmin) {
        return reply(403, { ok: false, error: "본인 계정 또는 원장님 권한만 수정할 수 있습니다." });
      }
      try {
        const teacher = await updateTeacher(body, {
          academyId: auth.academyId,
          isSuperAdmin: auth.isSuperAdmin
        });
        const bootstrap = await getAllBootstrapData(auth);
        return reply(200, { ok: true, teacher, teachers: bootstrap.teachers });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/teachers/delete" && req.method === "POST") {
      if (!requireDirector(auth)) return;
      const body = await parseJsonBody(req);
      try {
        await deleteTeacher(body.teacherId, {
          academyId: auth.academyId,
          isSuperAdmin: auth.isSuperAdmin,
          callerTeacherId: auth.actorId
        });
        const bootstrap = await getAllBootstrapData(auth);
        return reply(200, { ok: true, teachers: bootstrap.teachers });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    // 2. Book Illustrations & Media (Tenant + Public Visibility Guarded)
    if (pathname === "/api/books/illustrations" && req.method === "GET") {
      const bookId = String(urlObj.searchParams.get("bookId") || "").trim();
      if (!bookId) return reply(400, { ok: false, error: "bookId is required." });
      const meta = await getBookMetaById(bookId);
      if (!meta) return reply(404, { ok: false, error: "Book not found." });
      if (!canAccessBook(meta, auth)) {
        return reply(auth ? 403 : 401, { ok: false, error: "원서 접근 권한이 없습니다." });
      }
      const page_illustrations = await getBookIllustrations(bookId);
      return reply(
        200,
        { ok: true, bookId, page_illustrations },
        { "Cache-Control": "private, max-age=60" }
      );
    }

    if (pathname === "/api/books/cover" && req.method === "GET") {
      const bookId = String(urlObj.searchParams.get("bookId") || "").trim();
      if (!bookId) return reply(400, { ok: false, error: "bookId is required." });
      const meta = await getBookMetaById(bookId);
      if (!meta) return reply(404, { ok: false, error: "Book not found." });
      if (!canAccessBook(meta, auth)) {
        return reply(auth ? 403 : 401, { ok: false, error: "표지 접근 권한이 없습니다." });
      }
      const cover = await getBookCoverBuffer(bookId);
      if (!cover) {
        return reply(404, { ok: false, error: "Custom cover not found." });
      }
      res.writeHead(200, {
        ...SECURITY_HEADERS,
        ...getCorsHeaders(req),
        "Content-Type": cover.mimeType,
        "Content-Length": cover.buffer.length,
        "Cache-Control": "private, max-age=3600"
      });
      res.end(cover.buffer);
      return;
    }

    if (pathname === "/api/books/illustrations/regenerate" && req.method === "POST") {
      if (!requireTeacher(auth)) return;
      try {
        const body = await parseJsonBody(req);
        const bookId = String(body.bookId || "").trim();
        if (!bookId) throw new Error("bookId is required.");
        const meta = await getBookMetaById(bookId);
        if (!meta) return reply(404, { ok: false, error: "교재를 찾을 수 없습니다." });
        if (!canEditBook(meta, auth)) {
          return reply(403, { ok: false, error: "소속 학원 교재만 수정할 수 있습니다." });
        }
        if (!canUseAiGeneration(auth)) {
          return reply(403, { ok: false, error: "이 학원은 AI 삽화 생성 기능이 비활성화되어 있습니다." });
        }
        recordAiUsage({ academyId: auth.academyId, actorId: auth.actorId, action: "book_regenerate" });

        const onlyIllustrations = body.fullReanalyze ? false : true;
        if (body.async) {
          ensureBookIllustrations(bookId, { force: true, onlyIllustrations })
            .then(() => {
              if (body.fullReanalyze) {
                return getOrCreateBookWorksheets(bookId, true, { allowAiGeneration: true }).catch(() => {});
              }
            })
            .catch(() => {});
          return reply(200, { ok: true, status: "started", bookId });
        }
        const result = await ensureBookIllustrations(bookId, { force: true, onlyIllustrations });
        if (body.fullReanalyze) {
          await getOrCreateBookWorksheets(bookId, true, { allowAiGeneration: true }).catch(() => {});
          const updatedBootstrap = await getAllBootstrapData(auth);
          return reply(200, {
            ok: true,
            bookId,
            ...result,
            books: updatedBootstrap.books
          });
        }
        return reply(200, { ok: true, bookId, ...result });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/books/illustrations/status" && req.method === "GET") {
      if (!requireAuth(auth)) return;
      const bookId = String(urlObj.searchParams.get("bookId") || "").trim();
      if (!bookId) return reply(400, { ok: false, error: "bookId is required." });
      const meta = await getBookMetaById(bookId);
      if (!meta) return reply(404, { ok: false, error: "Book not found." });
      if (!canAccessBook(meta, auth)) {
        return reply(403, { ok: false, error: "접근 권한이 없습니다." });
      }
      const status = await getIllustrationJobStatus(bookId);
      return reply(200, { ok: true, ...status });
    }

    if (pathname === "/api/books/illustrations/upload" && req.method === "POST") {
      if (!requireTeacher(auth)) return;
      try {
        const body = await parseJsonBody(req, 6 * 1024 * 1024);
        const meta = await getBookMetaById(body.bookId);
        if (!meta) return reply(404, { ok: false, error: "교재를 찾을 수 없습니다." });
        if (!canEditBook(meta, auth)) {
          return reply(403, { ok: false, error: "소속 학원 교재에만 삽화를 업로드할 수 있습니다." });
        }
        const result = await uploadBookIllustration(body);
        const updatedBootstrap = await getAllBootstrapData(auth);
        return reply(200, {
          ok: true,
          bookId: body.bookId,
          ...result,
          books: updatedBootstrap.books
        });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/books/illustrations/regenerate-page" && req.method === "POST") {
      if (!requireTeacher(auth)) return;
      try {
        const body = await parseJsonBody(req);
        const meta = await getBookMetaById(body.bookId);
        if (!meta) return reply(404, { ok: false, error: "교재를 찾을 수 없습니다." });
        if (!canEditBook(meta, auth)) {
          return reply(403, { ok: false, error: "소속 학원 교재만 수정할 수 있습니다." });
        }
        if (!canUseAiGeneration(auth)) {
          return reply(403, { ok: false, error: "이 학원은 AI 삽화 생성 기능이 비활성화되어 있습니다." });
        }
        recordAiUsage({ academyId: auth.academyId, actorId: auth.actorId, action: "book_regenerate_page" });
        const result = await regenerateSingleBookIllustration(body);
        const updatedBootstrap = await getAllBootstrapData(auth);
        return reply(200, {
          ok: true,
          bookId: body.bookId,
          ...result,
          books: updatedBootstrap.books
        });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/books/plan-pages" && req.method === "POST") {
      if (!requireTeacher(auth)) return;
      if (!canUseAiGeneration(auth)) {
        return reply(403, { ok: false, error: "이 학원은 AI 페이지 분할 기능이 비활성화되어 있습니다." });
      }
      recordAiUsage({ academyId: auth.academyId, actorId: auth.actorId, action: "book_plan_pages" });
      try {
        const body = await parseJsonBody(req);
        const pages = await planBookPagesWithLLM(body);
        return reply(200, { ok: true, pages });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/books/create" && req.method === "POST") {
      if (!requireTeacher(auth)) return;
      const body = await parseJsonBody(req);
      const allowAi = canUseAiGeneration(auth);
      try {
        const created = await createBook(body, {
          academyId: auth.academyId,
          isSuperAdmin: auth.isSuperAdmin,
          allowExternalLlm: allowAi
        });
        const updatedBootstrap = await getAllBootstrapData(auth);
        if (allowAi && !body.skipAutoIllustrations) {
          ensureBookIllustrations(created.book.id, { onlyIllustrations: true }).catch(() => {});
        }
        if (allowAi) {
          getOrCreateBookWorksheets(created.book.id, false, { allowAiGeneration: true }).catch(() => {});
        }
        return reply(200, {
          ok: true,
          book: created.book,
          analysis: created.analysis,
          books: updatedBootstrap.books
        });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/books/update" && req.method === "POST") {
      if (!requireTeacher(auth)) return;
      const body = await parseJsonBody(req);
      const allowAi = canUseAiGeneration(auth);
      try {
        const meta = await getBookMetaById(body.id);
        if (!meta) return reply(404, { ok: false, error: "교재를 찾을 수 없습니다." });
        if (!canEditBook(meta, auth)) {
          return reply(403, { ok: false, error: "소속 학원 교재만 수정할 수 있습니다." });
        }
        const updated = await updateBook(body, {
          academyId: auth.academyId,
          isSuperAdmin: auth.isSuperAdmin,
          allowExternalLlm: allowAi
        });
        const updatedBootstrap = await getAllBootstrapData(auth);
        if (allowAi && !body.skipAutoIllustrations) {
          ensureBookIllustrations(updated.book.id).catch(() => {});
        }
        if (allowAi) {
          getOrCreateBookWorksheets(updated.book.id, true, { allowAiGeneration: true }).catch(() => {});
        }
        return reply(200, {
          ok: true,
          book: updated.book,
          analysis: updated.analysis,
          books: updatedBootstrap.books
        });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/books/worksheets" && req.method === "POST") {
      if (!requireAuth(auth)) return;
      const isTeacherActor = auth.actorType === "teacher";
      const isUnlockedParent =
        auth.actorType === "student" && Boolean(auth.family?.isOwnerSession && auth.family.isUnlocked);
      const isSoloPersonal =
        auth.actorType === "student" &&
        (auth.user?.account_type || "academy") === "personal" &&
        !auth.family;
      if (!isTeacherActor && !isUnlockedParent && !isSoloPersonal) {
        return reply(403, { ok: false, error: "학습지 출력 권한이 없습니다." });
      }
      try {
        const body = await parseJsonBody(req);
        const cleanBookId = String(body.bookId || "").trim();
        const meta = await getBookMetaById(cleanBookId);
        if (!meta) return reply(404, { ok: false, error: "해당 원서를 찾을 수 없습니다." });
        if (!canAccessBook(meta, auth)) {
          return reply(403, { ok: false, error: "원서 접근 권한이 없습니다." });
        }
        if ((isUnlockedParent || isSoloPersonal) && body.force) {
          return reply(403, { ok: false, error: "이미 생성된 학습지만 출력할 수 있습니다." });
        }
        const allowAi = isTeacherActor && canUseAiGeneration(auth);
        if (body.force && !allowAi) {
          return reply(403, { ok: false, error: "이 학원은 AI 학습지 생성 기능이 비활성화되어 있습니다." });
        }
        if (body.force && allowAi) {
          recordAiUsage({ academyId: auth.academyId, actorId: auth.actorId, action: "book_worksheets" });
        }
        const [worksheets, page_illustrations] = await Promise.all([
          getOrCreateBookWorksheets(cleanBookId, Boolean(body.force && isTeacherActor), { allowAiGeneration: allowAi }),
          getBookIllustrations(cleanBookId).catch(() => [])
        ]);
        return reply(200, {
          ok: true,
          bookId: cleanBookId,
          has_worksheets: true,
          worksheets,
          page_illustrations
        });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/print-orders" && req.method === "GET") {
      if (!requireAuth(auth)) return;
      const scope = canAccessPrintOrders(auth);
      if (!scope.ok) return reply(403, { ok: false, error: scope.error });
      try {
        const result = await listPrintOrdersForScope({
          actorType: auth.actorType,
          requesterId: scope.requesterId,
          academyId: auth.academyId || null,
          isSuperAdmin: Boolean(auth.isSuperAdmin)
        });
        return reply(200, { ok: true, orders: result.orders || [] });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/print-orders" && req.method === "POST") {
      if (!requireAuth(auth)) return;
      const scope = canAccessPrintOrders(auth);
      if (!scope.ok) return reply(403, { ok: false, error: scope.error });
      try {
        const body = await parseJsonBody(req);
        const resolved = await resolveTargetStudentId(auth, body.studentId, {
          allowUnlockedFamily: true
        });
        if (resolved.error) {
          return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        }
        const targetStudent =
          resolved.targetRow ||
          (resolved.userId === auth.actorId ? auth.user : await getUserRawById(resolved.userId));
        const order = await createPrintOrder({
          requesterType: scope.requesterType,
          requesterId: scope.requesterId,
          requesterName: scope.requesterName,
          requesterEmail: scope.requesterEmail,
          academyId: scope.academyId,
          academyName: scope.academyName,
          studentId: resolved.userId,
          studentName: targetStudent?.name || String(body.studentName || "학생"),
          bundleTitle: body.bundleTitle,
          periodDays: body.periodDays,
          layoutMode: body.layoutMode,
          bindingType: body.bindingType,
          copies: body.copies,
          estimatedPages: body.estimatedPages,
          bundleConfig: body.bundleConfig,
          recipientName: body.recipientName,
          recipientPhone: body.recipientPhone,
          postalCode: body.postalCode,
          addressLine1: body.addressLine1,
          addressLine2: body.addressLine2,
          deliveryMemo: body.deliveryMemo
        });
        audit(
          auth,
          "print_order_create",
          "print_order",
          order.id,
          `${order.order_code} (${order.student_name}, ${order.copies}권)`
        );
        return reply(201, { ok: true, order });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/print-orders/cancel" && req.method === "POST") {
      if (!requireAuth(auth)) return;
      const scope = canAccessPrintOrders(auth);
      if (!scope.ok) return reply(403, { ok: false, error: scope.error });
      try {
        const body = await parseJsonBody(req);
        const order = await cancelPrintOrderByRequester({
          orderId: body.orderId,
          actorType: auth.actorType,
          requesterId: scope.requesterId,
          academyId: auth.academyId || null,
          isSuperAdmin: Boolean(auth.isSuperAdmin)
        });
        audit(auth, "print_order_cancel", "print_order", order.id, order.order_code);
        return reply(200, { ok: true, order });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    // 3. Week 3 Popo Speaking Feedback endpoint
    if (pathname === "/api/popo/feedback" && req.method === "POST") {
      if (!requireAuth(auth)) return;
      const body = await parseJsonBody(req);
      const feedback = evaluatePopoSpeech({
        transcript: String(body.transcript || "").slice(0, 300),
        bookId: String(body.bookId || "").slice(0, 80),
        targetChunk: String(body.targetChunk || "").slice(0, 120),
        popoQuestion: String(body.popoQuestion || "").slice(0, 300)
      });
      return reply(200, feedback);
    }

    // 4. Student weekly progress & daily track endpoints
    if (pathname === "/api/users/progress" && req.method === "POST") {
      const body = await parseJsonBody(req);
      const resolved = await resolveTargetStudentId(auth, body.userId);
      if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
      const safeWeek = Math.min(4, Math.max(1, Number(body.week) || 1));
      const safeProgress = Math.min(100, Math.max(0, Number(body.progress) || 100));
      let safeAudioUrl = null;
      if (typeof body.audioUrl === "string" && /^(storage:\/\/bada-audio\/|https:\/\/)[a-zA-Z0-9/_.-]+$/.test(body.audioUrl)) {
        safeAudioUrl = body.audioUrl.slice(0, 250);
      }
      const result = await updateUserProgress(resolved.userId, safeWeek, safeProgress, safeAudioUrl, {
        enforceDailyLimit: Boolean(body.enforceDailyLimit)
      });
      if (!result.alreadyCreditedToday && !(auth.actorType === "teacher" && !body.enforceDailyLimit)) {
        const bookId = result.user?.current_book_id || null;
        const bookMeta = bookId ? await getBookMetaById(bookId).catch(() => null) : null;
        await logStudy({
          userId: resolved.userId,
          academyId: resolveLogAcademyId(auth, resolved),
          sessionType: "book_week",
          targetId: bookId || "book",
          targetLabel: bookMeta?.title ? `${bookMeta.title} · ${safeWeek}주차` : `원서 ${safeWeek}주차`,
          progressPct: result.progress,
          meta: {
            week: safeWeek,
            bookId,
            enforceDailyLimit: Boolean(body.enforceDailyLimit),
            source: resolveLogSource(auth)
          }
        });
      }
      return reply(200, { ok: true, ...result });
    }

    if (pathname === "/api/books/quiz-complete" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const resolved = await resolveTargetStudentId(auth, body.userId);
        if (resolved.error) {
          return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        }
        const bookId = String(body.bookId || "").trim();
        const safeWeek = Math.min(4, Math.max(1, Number(body.weekNum) || 1));
        const totalCount = Math.max(0, Math.min(50, Math.round(Number(body.totalCount) || 0)));
        const correctCount = Math.max(0, Math.min(totalCount, Math.round(Number(body.correctCount) || 0)));
        const scorePct =
          body.scorePct !== undefined && body.scorePct !== null
            ? Math.max(0, Math.min(100, Math.round(Number(body.scorePct) || 0)))
            : totalCount > 0
              ? Math.round((correctCount / totalCount) * 100)
              : null;
        const weakItems = Array.isArray(body.weakItems) ? body.weakItems : [];
        const bookMeta = bookId ? await getBookMetaById(bookId).catch(() => null) : null;
        const title = bookMeta?.title || "원서";
        await logStudy({
          userId: resolved.userId,
          academyId: resolveLogAcademyId(auth, resolved),
          sessionType: "book_quiz",
          targetId: bookId || "book",
          targetLabel: `${title} · ${safeWeek}주차 이해 퀴즈`,
          scorePct,
          correctCount: totalCount > 0 ? correctCount : null,
          totalCount: totalCount > 0 ? totalCount : null,
          progressPct: 100,
          weakItems,
          meta: {
            week: safeWeek,
            bookId,
            source: resolveLogSource(auth)
          }
        });
        return reply(200, { ok: true });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/users/age-track-complete" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const resolved = await resolveTargetStudentId(auth, body.userId);
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const result = await markAgeTrackCompleteToday(resolved.userId);
        await logStudy({
          userId: resolved.userId,
          academyId: resolveLogAcademyId(auth, resolved),
          studyDate: result.todayKst,
          sessionType: "age_track",
          targetId: "age_track",
          targetLabel: "오늘의 맞춤 학습",
          progressPct: 100,
          dedupeDaily: true,
          meta: { source: resolveLogSource(auth) }
        });
        return reply(200, { ok: true, ...result });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/students/study-logs" && req.method === "GET") {
      try {
        const resolved = await resolveTargetStudentId(auth, urlObj.searchParams.get("userId"), {
          allowUnlockedFamily: true
        });
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const data = await listStudentStudyLogs({
          userId: resolved.userId,
          startDate: urlObj.searchParams.get("startDate") || undefined,
          endDate: urlObj.searchParams.get("endDate") || undefined,
          sessionType: urlObj.searchParams.get("sessionType") || undefined,
          limit: urlObj.searchParams.get("limit") || 100
        });
        return reply(
          200,
          { ok: true, userId: resolved.userId, ...data },
          { "Cache-Control": "private, no-store" }
        );
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/students/study-logs/summary" && req.method === "GET") {
      if (!requireTeacher(auth)) return;
      try {
        const startDate = urlObj.searchParams.get("startDate") || undefined;
        const endDate = urlObj.searchParams.get("endDate") || undefined;
        const data = await getAcademyStudyLogSummary({
          academyId: auth.academyId,
          startDate,
          endDate
        });
        return reply(
          200,
          { ok: true, startDate: startDate || null, endDate: endDate || null, ...data },
          { "Cache-Control": "private, no-store" }
        );
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    // 4-B. 3-Stage Vocabulary Learning & Public Offline Grading APIs
    if (pathname === "/api/vocab/state" && req.method === "GET") {
      try {
        const resolved = await resolveTargetStudentId(auth, urlObj.searchParams.get("userId"), {
          allowUnlockedFamily: true
        });
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const allowedTiers = await getAllowedVocabTiers(auth.academyId, auth.isSuperAdmin);
        const state = await getStudentVocabState(resolved.userId, { allowedTiers });
        return reply(200, { ok: true, ...state });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/sight-words/catalog" && req.method === "GET") {
      try {
        const category = urlObj.searchParams.get("category") || "all";
        const search = urlObj.searchParams.get("q") || "";
        const heartOnly = urlObj.searchParams.get("heartOnly") === "1" || urlObj.searchParams.get("heartOnly") === "true";
        const [summary, words] = await Promise.all([
          getDolchSightWordSummary(),
          listDolchSightWords({ category, search, heartOnly })
        ]);
        return reply(200, { ok: true, summary, words });
      } catch (err) {
        return reply(500, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/vocab/catalog" && req.method === "GET") {
      try {
        const scope = await resolveVocabReadScope(urlObj, auth);
        const rawCatalog = await getPublicVocabCatalog();
        const filtered = filterCatalogByTiers(rawCatalog, scope.allowedTiers);
        return reply(
          200,
          {
            ok: true,
            academyValid: scope.academyValid,
            academyName: scope.academyName,
            ...filtered
          },
          { "Cache-Control": "private, no-store" }
        );
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/vocab/unit" && req.method === "GET") {
      try {
        const tier = String(urlObj.searchParams.get("tier") || "all").trim();
        const stage = Number(urlObj.searchParams.get("stage")) || 1;
        const unitKey = String(urlObj.searchParams.get("unitKey") || "A").trim();
        const scope = await resolveVocabReadScope(urlObj, auth);
        if (!isVocabTierAllowed(scope.allowedTiers, tier, stage)) {
          return reply(403, { ok: false, error: "공개되지 않은 어휘 과정입니다. 학원 코드를 입력해 주세요." });
        }
        const content = await getVocabUnitContent({ tier, stage, unitKey });
        return reply(
          200,
          { ok: true, ...content },
          stage === 1 ? { "Cache-Control": "private, max-age=120" } : {}
        );
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/vocab/special-deck" && req.method === "GET") {
      try {
        const deckId = String(urlObj.searchParams.get("deckId") || "").trim();
        const scope = await resolveVocabReadScope(urlObj, auth);
        if (!isVocabTierAllowed(scope.allowedTiers, "essential_forms", 1)) {
          return reply(403, { ok: false, error: "공개되지 않은 어휘 과정입니다. 학원 코드를 입력해 주세요." });
        }
        const payload = getSpecialVocabDeck(deckId);
        return reply(
          200,
          { ok: true, ...payload },
          { "Cache-Control": "private, max-age=120" }
        );
      } catch (err) {
        return reply(404, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/vocab/quiz" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const resolved = await resolveTargetStudentId(auth, body.userId);
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const allowedTiers = await getAllowedVocabTiers(auth.academyId, auth.isSuperAdmin);
        const stage = Number(body.stage) || 1;
        if (body.tier && !isVocabTierAllowed(allowedTiers, body.tier, stage)) {
          return reply(403, { ok: false, error: "이용 권한이 없는 어휘 과정입니다." });
        }
        if (stage > 1 && !isVocabTierAllowed(allowedTiers, "all", stage)) {
          return reply(403, { ok: false, error: "이용 권한이 없는 어휘 단계입니다." });
        }
        const quiz = await buildVocabQuiz({
          userId: resolved.userId,
          tier: body.tier ? String(body.tier).trim() : undefined,
          stage,
          unitKey: String(body.unitKey || "A").trim(),
          attemptType: body.attemptType === "final_test" ? "final_test" : "daily_quiz",
          quizMode: body.quizMode ? String(body.quizMode).trim() : undefined,
          allowedTiers
        });
        return reply(200, { ok: true, ...quiz });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/vocab/attempt" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const resolved = await resolveTargetStudentId(auth, body.userId);
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const allowedTiers = await getAllowedVocabTiers(auth.academyId, auth.isSuperAdmin);
        const stage = Number(body.stage) || 1;
        if (body.tier && !isVocabTierAllowed(allowedTiers, body.tier, stage)) {
          return reply(403, { ok: false, error: "이용 권한이 없는 어휘 과정입니다." });
        }
        const attemptType = body.attemptType === "final_test" ? "final_test" : "daily_quiz";
        const unitKey = String(body.unitKey || "A").trim();
        const wrongIds = Array.isArray(body.wrongWordIds) ? body.wrongWordIds : [];
        const result = await submitVocabAttempt({
          userId: resolved.userId,
          tier: body.tier ? String(body.tier).trim() : undefined,
          stage,
          unitKey,
          attemptType,
          totalCount: Number(body.totalCount) || 0,
          correctCount: Number(body.correctCount) || 0,
          wrongWordIds: wrongIds,
          allowedTiers
        });
        const logTier = body.tier
          ? String(body.tier).trim()
          : result.state?.progress?.vocab_tier || "all";
        const weakItems = wrongIds.length > 0 ? await resolveVocabWordLabels(wrongIds) : [];
        await logStudy({
          userId: resolved.userId,
          academyId: resolveLogAcademyId(auth, resolved),
          sessionType: attemptType === "final_test" ? "vocab_test" : "vocab_quiz",
          targetId: `s${stage}:${logTier}:${unitKey}`,
          targetLabel:
            stage === 1
              ? `영단어 ${unitKey} (${attemptType === "final_test" ? "단원 평가" : "데일리 퀴즈"})`
              : `영단어 ${stage}단계 · ${unitKey}`,
          scorePct: result.attempt?.score_pct,
          correctCount: result.attempt?.correct_count,
          totalCount: result.attempt?.total_count,
          weakItems,
          meta: {
            attemptId: result.attempt?.id || null,
            attemptType,
            tier: logTier,
            stage,
            unitKey,
            passed: Boolean(result.attempt?.passed),
            advancedToUnit: result.attempt?.advancedToUnit || null,
            advancedToStage: result.attempt?.advancedToStage || null,
            needsExtraMonth: Boolean(result.attempt?.needsExtraMonth),
            source: resolveLogSource(auth)
          }
        });
        return reply(200, { ok: true, ...result });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/vocab/settings" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const resolved = await resolveTargetStudentId(auth, body.userId);
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const allowedTiers = await getAllowedVocabTiers(auth.academyId, auth.isSuperAdmin);
        if (body.vocab_tier && !isVocabTierAllowed(allowedTiers, body.vocab_tier, 1)) {
          return reply(403, { ok: false, error: "공개되지 않은 어휘 과정입니다." });
        }
        const state = await updateStudentVocabSettings(
          { ...body, userId: resolved.userId },
          { allowedTiers }
        );
        return reply(200, { ok: true, ...state });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/vocab/pronunciation-focus" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const resolved = await resolveTargetStudentId(auth, body.userId);
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const allowedTiers = await getAllowedVocabTiers(auth.academyId, auth.isSuperAdmin);
        const focus = await getPronunciationFocusForStudent({
          userId: resolved.userId,
          stage: Number(body.stage) || 1,
          unitKey: String(body.unitKey || "A").trim(),
          tier: body.tier ? String(body.tier).trim() : undefined,
          forceMode: body.forceMode ? String(body.forceMode).trim() : undefined,
          quizWordIds: Array.isArray(body.quizWordIds) ? body.quizWordIds : [],
          wrongWordIds: Array.isArray(body.wrongWordIds) ? body.wrongWordIds : [],
          allowedTiers
        });
        return reply(200, { ok: true, ...focus });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/vocab/pronunciation-eval" && req.method === "POST") {
      if (!requireAuth(auth)) return;
      try {
        const body = await parseJsonBody(req, 4 * 1024 * 1024);
        const result = await evaluateWordPronunciationWithAI({
          targetWord: String(body.targetWord || "").trim(),
          phonicsLabel: String(body.phonicsLabel || "").trim(),
          mouthTipKr: String(body.mouthTipKr || "").trim(),
          audioDataUrl: String(body.audioDataUrl || ""),
          attemptNumber: Number(body.attemptNumber) || 1
        });
        return reply(200, result);
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/vocab/pronunciation-complete" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const resolved = await resolveTargetStudentId(auth, body.userId);
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const allowedTiers = await getAllowedVocabTiers(auth.academyId, auth.isSuperAdmin);
        const completedMode = body.completedMode === "day2_speak" ? "day2_speak" : "day1_listen";
        const wordsList = Array.isArray(body.words) ? body.words : [];
        const state = await completePronunciationFocusToday(
          {
            userId: resolved.userId,
            completedMode,
            stage: body.stage ? Number(body.stage) : undefined,
            unitKey: body.unitKey ? String(body.unitKey).trim() : undefined,
            tier: body.tier ? String(body.tier).trim() : undefined,
            words: wordsList
          },
          { allowedTiers }
        );
        const pStage = Number(body.stage) || state?.progress?.current_stage || 1;
        const pUnit = String(body.unitKey || state?.progress?.current_unit_key || "A").trim();
        const pTier = String(body.tier || state?.progress?.vocab_tier || "all").trim();
        await logStudy({
          userId: resolved.userId,
          academyId: resolveLogAcademyId(auth, resolved),
          sessionType: "vocab_pronunciation",
          targetId: `s${pStage}:${pUnit}:${completedMode}`,
          targetLabel: `발음 연습 ${pUnit} (${completedMode === "day2_speak" ? "2일차 말하기" : "1일차 듣기"})`,
          totalCount: wordsList.length > 0 ? wordsList.length : null,
          progressPct: 100,
          meta: {
            completedMode,
            stage: pStage,
            unitKey: pUnit,
            tier: pTier,
            source: resolveLogSource(auth)
          }
        });
        return reply(200, { ok: true, ...state });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    // 4-C. Seasonal Bonus Songs APIs (Tenant + Public Visibility Scoped)
    if (pathname === "/api/songs" && req.method === "GET") {
      try {
        const activeOnly = urlObj.searchParams.get("activeOnly") === "1";
        const songs = await listSeasonalSongs({
          activeOnly,
          academyId: auth?.academyId || null,
          isSuperAdmin: Boolean(auth?.isSuperAdmin)
        });
        return reply(200, { ok: true, songs }, { "Cache-Control": "private, no-store" });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/songs/audio" && req.method === "GET") {
      try {
        const songId = String(urlObj.searchParams.get("songId") || "").trim();
        const meta = await getSongMetaById(songId);
        if (!meta) return reply(404, { ok: false, error: "Audio not found" });
        if (!canAccessSong(meta, auth)) {
          return reply(auth ? 403 : 401, { ok: false, error: "음원 접근 권한이 없습니다." });
        }
        const audio = await getSeasonalSongAudio(songId);
        if (!audio || !audio.buffer || audio.buffer.length === 0) {
          return reply(404, { ok: false, error: "Audio not found" });
        }
        const total = audio.buffer.length;
        const rangeHeader = req.headers.range;
        if (rangeHeader && /^bytes=\d*-\d*$/i.test(rangeHeader.trim())) {
          const m = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
          const start = m[1] ? Math.min(total - 1, Number(m[1])) : 0;
          const end = m[2] ? Math.min(total - 1, Number(m[2])) : total - 1;
          if (start > end || start >= total) {
            res.writeHead(416, {
              ...SECURITY_HEADERS,
              ...getCorsHeaders(req),
              "Content-Range": `bytes */${total}`
            });
            res.end();
            return;
          }
          const chunk = audio.buffer.subarray(start, end + 1);
          res.writeHead(206, {
            ...SECURITY_HEADERS,
            ...getCorsHeaders(req),
            "Content-Type": audio.mimeType || "audio/mpeg",
            "Content-Range": `bytes ${start}-${end}/${total}`,
            "Accept-Ranges": "bytes",
            "Content-Length": chunk.length,
            "Cache-Control": "private, max-age=3600"
          });
          res.end(chunk);
          return;
        }
        res.writeHead(200, {
          ...SECURITY_HEADERS,
          ...getCorsHeaders(req),
          "Content-Type": audio.mimeType || "audio/mpeg",
          "Content-Length": total,
          "Accept-Ranges": "bytes",
          "Cache-Control": "private, max-age=3600"
        });
        res.end(audio.buffer);
        return;
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/songs/analyze" && req.method === "POST") {
      if (!requireTeacher(auth)) return;
      if (!canUseAiGeneration(auth)) {
        return reply(403, { ok: false, error: "이 학원은 AI 가사 분석 기능이 비활성화되어 있습니다." });
      }
      recordAiUsage({ academyId: auth.academyId, actorId: auth.actorId, action: "song_analyze" });
      try {
        const body = await parseJsonBody(req);
        const analysis = await analyzeSongLyricsWithLLM({
          title: String(body.title || "").trim(),
          rawLyrics: String(body.rawLyrics || body.raw_lyrics || "").trim(),
          track: body.track === "senior" ? "senior" : "junior"
        });
        return reply(200, { ok: true, ...analysis });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/songs/save" && req.method === "POST") {
      if (!requireTeacher(auth)) return;
      try {
        const body = await parseJsonBody(req, 18 * 1024 * 1024);
        const song = await saveSeasonalSong(body, {
          academyId: auth.academyId,
          isSuperAdmin: auth.isSuperAdmin,
          allowAiGeneration: canUseAiGeneration(auth)
        });
        const songs = await listSeasonalSongs({
          academyId: auth.academyId,
          isSuperAdmin: auth.isSuperAdmin
        });
        return reply(200, { ok: true, song, songs });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/songs/toggle" && req.method === "POST") {
      if (!requireTeacher(auth)) return;
      try {
        const body = await parseJsonBody(req);
        const songs = await toggleSeasonalSong(
          {
            songId: body.songId || "",
            isActive: body.isActive,
            seasonKey: body.seasonKey || ""
          },
          { academyId: auth.academyId, isSuperAdmin: auth.isSuperAdmin }
        );
        return reply(200, { ok: true, songs });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/songs/delete" && req.method === "POST") {
      if (!requireTeacher(auth)) return;
      try {
        const body = await parseJsonBody(req);
        const songs = await deleteSeasonalSong(body.songId, {
          academyId: auth.academyId,
          isSuperAdmin: auth.isSuperAdmin
        });
        return reply(200, { ok: true, songs });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/songs/progress" && req.method === "GET") {
      try {
        const requestedUid = urlObj.searchParams.get("userId");
        if (requestedUid) {
          const resolved = await resolveTargetStudentId(auth, requestedUid);
          if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
          const progress = await listStudentSongProgress(resolved.userId);
          return reply(200, { ok: true, progress });
        }
        if (!requireTeacher(auth)) return;
        const progress = await listStudentSongProgress(null, { academyId: auth.academyId });
        return reply(200, { ok: true, progress });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/songs/progress" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const resolved = await resolveTargetStudentId(auth, body.userId);
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const songMeta = await getSongMetaById(body.songId);
        if (!songMeta) return reply(404, { ok: false, error: "시즌송을 찾을 수 없습니다." });
        if (!canAccessSong(songMeta, auth)) {
          return reply(403, { ok: false, error: "시즌송 접근 권한이 없습니다." });
        }
        const resData = await updateStudentSongProgress({
          userId: resolved.userId,
          songId: body.songId,
          week1Done: Boolean(body.week1Done),
          week2Done: Boolean(body.week2Done),
          week3Done: Boolean(body.week3Done),
          week4Done: Boolean(body.week4Done),
          quizScore: Number(body.quizScore) || 0,
          recordingId: body.recordingId || ""
        });
        const doneWeeks = [1, 2, 3, 4].filter((w) => Boolean(body[`week${w}Done`]));
        const rawQuizScore = Number(body.quizScore) || 0;
        const hasRec = Boolean(body.recordingId);
        if (doneWeeks.length > 0 || rawQuizScore > 0 || hasRec) {
          const completedCount = resData?.item
            ? [
                resData.item.week1_done,
                resData.item.week2_done,
                resData.item.week3_done,
                resData.item.week4_done
              ].filter(Boolean).length
            : doneWeeks.length;
          await logStudy({
            userId: resolved.userId,
            academyId: resolveLogAcademyId(auth, resolved),
            sessionType: "song",
            targetId: songMeta.id,
            targetLabel: songMeta.title || songMeta.id,
            scorePct: rawQuizScore > 0 ? Math.min(100, Math.round(rawQuizScore)) : null,
            progressPct: Math.round((completedCount / 4) * 100),
            meta: {
              weeksMarked: doneWeeks,
              recordingId: hasRec ? String(body.recordingId).slice(0, 80) : null,
              source: resolveLogSource(auth)
            }
          });
        }
        return reply(200, { ok: true, ...resData });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    // 4-D. 10-Stage Storybook Grammar & Daily 5-Minute Gym APIs
    if (pathname === "/api/grammar/state" && req.method === "GET") {
      try {
        const resolved = await resolveTargetStudentId(auth, urlObj.searchParams.get("userId"), {
          allowUnlockedFamily: true
        });
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const bookId = String(urlObj.searchParams.get("bookId") || "").trim();
        if (bookId) {
          const meta = await getBookMetaById(bookId);
          if (meta && !canAccessBook(meta, auth)) {
            return reply(403, { ok: false, error: "원서 접근 권한이 없습니다." });
          }
        }
        const state = await getStudentGrammarState(resolved.userId, bookId);
        return reply(200, { ok: true, ...state });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/grammar/warmup-complete" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const resolved = await resolveTargetStudentId(auth, body.userId);
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const weakTags = Array.isArray(body.weakTags) ? body.weakTags : [];
        const cleanTags = Array.isArray(body.cleanTags) ? body.cleanTags : [];
        const state = await completeGrammarWarmup({
          userId: resolved.userId,
          weakTags,
          cleanTags,
          earnedStars: Number(body.earnedStars) || 5
        });
        const total = weakTags.length + cleanTags.length;
        await logStudy({
          userId: resolved.userId,
          academyId: resolveLogAcademyId(auth, resolved),
          sessionType: "grammar_warmup",
          targetId: "warmup",
          targetLabel: "매일 5분 문법 워밍업",
          scorePct: total > 0 ? Math.round((cleanTags.length / total) * 100) : null,
          correctCount: total > 0 ? cleanTags.length : null,
          totalCount: total > 0 ? total : null,
          progressPct: 100,
          weakItems: weakTags,
          meta: {
            stage: state?.progress?.current_stage || null,
            source: resolveLogSource(auth)
          }
        });
        return reply(200, { ok: true, ...state });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/grammar/unit-complete" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const resolved = await resolveTargetStudentId(auth, body.userId);
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const unitId = String(body.unitId || "").trim();
        const weakTags = Array.isArray(body.weakTags) ? body.weakTags : [];
        const result = await completeGrammarUnit({
          userId: resolved.userId,
          unitId,
          firstTryCorrect:
            body.firstTryCorrect !== undefined && body.firstTryCorrect !== null
              ? Number(body.firstTryCorrect)
              : null,
          totalRounds:
            body.totalRounds !== undefined && body.totalRounds !== null
              ? Number(body.totalRounds)
              : null,
          weakTags,
          earnedStars: Number(body.earnedStars) || 10
        });
        if (!result.alreadyDoneToday) {
          const hasCounts =
            body.totalRounds !== undefined &&
            body.totalRounds !== null &&
            Number(body.totalRounds) > 0 &&
            body.firstTryCorrect !== undefined &&
            body.firstTryCorrect !== null;
          await logStudy({
            userId: resolved.userId,
            academyId: resolveLogAcademyId(auth, resolved),
            sessionType: "grammar_unit",
            targetId: unitId,
            targetLabel: `문법 ${unitId} (${result.completedDay || 1}일차)`,
            scorePct: hasCounts ? result.accuracy : null,
            correctCount: hasCounts ? Number(body.firstTryCorrect) : null,
            totalCount: hasCounts ? Number(body.totalRounds) : null,
            progressPct: Math.min(100, Math.round(((result.completedDay || 1) / 3) * 100)),
            weakItems: weakTags,
            meta: {
              outcome: result.outcome,
              completedDay: result.completedDay || null,
              stage: result.state?.progress?.current_stage || null,
              source: resolveLogSource(auth)
            }
          });
        }
        return reply(200, { ok: true, ...result });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/grammar/stage-boss-complete" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const resolved = await resolveTargetStudentId(auth, body.userId);
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const weakTags = Array.isArray(body.weakTags) ? body.weakTags : [];
        const result = await completeGrammarStageBoss({
          userId: resolved.userId,
          stage: Number(body.stage) || 1,
          firstTryCorrect: Number(body.firstTryCorrect) || 0,
          totalRounds: Number(body.totalRounds) || 8,
          weakTags,
          earnedStars: Number(body.earnedStars) || 20
        });
        if (!result.alreadyDoneToday) {
          const stageNum = Math.max(1, Math.min(4, Number(body.stage) || 1));
          const rounds = Math.max(1, Number(body.totalRounds) || 8);
          const correct = Math.min(rounds, Math.max(0, Number(body.firstTryCorrect) || 0));
          await logStudy({
            userId: resolved.userId,
            academyId: resolveLogAcademyId(auth, resolved),
            sessionType: "grammar_boss",
            targetId: `stage_${stageNum}`,
            targetLabel: `문법 Stage ${stageNum} 종합 도전`,
            scorePct: result.accuracy,
            correctCount: correct,
            totalCount: rounds,
            weakItems: weakTags,
            meta: {
              stage: stageNum,
              passed: Boolean(result.passed),
              nextStage: result.nextStage,
              source: resolveLogSource(auth)
            }
          });
        }
        return reply(200, { ok: true, ...result });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/grammar/settings" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const resolved = await resolveTargetStudentId(auth, body.userId);
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const state = await updateStudentGrammarSettings({
          userId: resolved.userId,
          currentStage: Number(body.currentStage) || 1,
          currentUnitId: String(body.currentUnitId || "").trim(),
          resetWeakTags: Boolean(body.resetWeakTags),
          resetTodayLesson: Boolean(body.resetTodayLesson),
          resetCurrentUnitDay: Boolean(body.resetCurrentUnitDay),
          markCurrentUnitMastered: Boolean(body.markCurrentUnitMastered)
        });
        return reply(200, { ok: true, ...state });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    // 4-E. Kindergarten Pre-Grammar Phonics & Dolch Sight Words APIs
    if (pathname === "/api/phonics/state" && req.method === "GET") {
      try {
        const resolved = await resolveTargetStudentId(auth, urlObj.searchParams.get("userId"), {
          allowUnlockedFamily: true
        });
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const state = await getStudentPhonicsState(resolved.userId);
        return reply(200, { ok: true, ...state });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/phonics/session-complete" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const resolved = await resolveTargetStudentId(auth, body.userId);
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const pRes = Array.isArray(body.phonemeResults) ? body.phonemeResults : [];
        const sRes = Array.isArray(body.sightWordResults) ? body.sightWordResults : [];
        const result = await completePhonicsDailySession({
          userId: resolved.userId,
          phonemeResults: pRes,
          sightWordResults: sRes,
          earnedStars: Number(body.earnedStars) || 10
        });
        if (!(pRes.length === 0 && sRes.length === 0 && result.alreadyDoneToday)) {
          const allItems = [...pRes, ...sRes];
          const total = allItems.length;
          const correct = allItems.filter((it) => (it?.ok !== undefined ? Boolean(it.ok) : true)).length;
          const weakItems = [
            ...pRes.filter((it) => it?.ok === false).map((it) => String(it?.symbol || "").trim()),
            ...sRes.filter((it) => it?.ok === false).map((it) => String(it?.word || "").trim())
          ].filter(Boolean);
          const curStep = result.state?.progress?.current_step || 1;
          const curBookIdx = result.state?.progress?.current_book_idx || 1;
          await logStudy({
            userId: resolved.userId,
            academyId: resolveLogAcademyId(auth, resolved),
            sessionType: "phonics_session",
            targetId: `step_${curStep}_book_${curBookIdx}`,
            targetLabel: `파닉스 Step ${curStep} · 책 ${curBookIdx}`,
            scorePct: total > 0 ? Math.round((correct / total) * 100) : null,
            correctCount: total > 0 ? correct : null,
            totalCount: total > 0 ? total : null,
            progressPct: 100,
            weakItems,
            meta: {
              step: curStep,
              bookIdx: curBookIdx,
              alreadyDoneToday: Boolean(result.alreadyDoneToday),
              source: resolveLogSource(auth)
            }
          });
        }
        return reply(200, { ok: true, ...result });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/phonics/sight-review" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const resolved = await resolveTargetStudentId(auth, body.userId);
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const items = Array.isArray(body.results) ? body.results : [];
        const result = await recordSightWordReview({
          userId: resolved.userId,
          results: items
        });
        if (items.length > 0) {
          const correct = items.filter((it) => (it?.ok !== undefined ? Boolean(it.ok) : true)).length;
          const weakItems = items
            .filter((it) => it?.ok === false)
            .map((it) => String(it?.word || "").trim())
            .filter(Boolean);
          await logStudy({
            userId: resolved.userId,
            academyId: resolveLogAcademyId(auth, resolved),
            sessionType: "phonics_sight_review",
            targetId: "sight_words",
            targetLabel: "사이트 워드 복습",
            scorePct: Math.round((correct / items.length) * 100),
            correctCount: correct,
            totalCount: items.length,
            progressPct: 100,
            weakItems,
            meta: { source: resolveLogSource(auth) }
          });
        }
        return reply(200, { ok: true, ...result });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/phonics/step-test-submit" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const resolved = await resolveTargetStudentId(auth, body.userId);
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const total = Math.max(1, Number(body.totalCount) || 10);
        const correct = Math.min(total, Math.max(0, Number(body.correctCount) || 0));
        const result = await submitPhonicsStepTest({
          userId: resolved.userId,
          step: body.step !== undefined ? Number(body.step) : undefined,
          bookIdx: body.bookIdx !== undefined ? Number(body.bookIdx) : undefined,
          correctCount: Number(body.correctCount) || 0,
          totalCount: Number(body.totalCount) || 10,
          missedPhonemes: Array.isArray(body.missedPhonemes) ? body.missedPhonemes : [],
          cleanPhonemes: Array.isArray(body.cleanPhonemes) ? body.cleanPhonemes : [],
          missedSightWords: Array.isArray(body.missedSightWords) ? body.missedSightWords : [],
          cleanSightWords: Array.isArray(body.cleanSightWords) ? body.cleanSightWords : []
        });
        await logStudy({
          userId: resolved.userId,
          academyId: resolveLogAcademyId(auth, resolved),
          sessionType: "phonics_step_test",
          targetId: `step_${result.testedStep}_book_${result.testedBookIdx}`,
          targetLabel: `파닉스 Step ${result.testedStep} 평가 (책 ${result.testedBookIdx})`,
          scorePct: result.scorePct,
          correctCount: correct,
          totalCount: total,
          weakItems: [...(result.missedPhonemes || []), ...(result.missedSightWords || [])],
          meta: {
            testedStep: result.testedStep,
            testedBookIdx: result.testedBookIdx,
            passed: Boolean(result.passed),
            outcome: result.outcome,
            nextStep: result.nextStep,
            nextBookIdx: result.nextBookIdx,
            source: resolveLogSource(auth)
          }
        });
        return reply(200, { ok: true, ...result });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/phonics/settings" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const resolved = await resolveTargetStudentId(auth, body.userId);
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const result = await updateStudentPhonicsSettings({
          userId: resolved.userId,
          trackMode: body.trackMode,
          currentStep: body.currentStep !== undefined ? Number(body.currentStep) : undefined,
          currentBookIdx: body.currentBookIdx !== undefined ? Number(body.currentBookIdx) : undefined,
          currentSightCategory:
            typeof body.currentSightCategory === "string" ? body.currentSightCategory : undefined,
          syncBook: body.syncBook !== undefined ? Boolean(body.syncBook) : true,
          resetTodayDone: Boolean(body.resetTodayDone),
          resetWeakItems: Boolean(body.resetWeakItems)
        });
        return reply(200, { ok: true, ...result });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/phonics/sight-queue" && req.method === "GET") {
      try {
        const resolved = await resolveTargetStudentId(auth, urlObj.searchParams.get("userId"), {
          allowUnlockedFamily: true
        });
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const category = String(urlObj.searchParams.get("category") || "").trim();
        const data = await getSightWordSessionQueue(resolved.userId, category);
        return reply(200, { ok: true, ...data });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/phonics/sight-session-complete" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const resolved = await resolveTargetStudentId(auth, body.userId);
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const items = Array.isArray(body.results) ? body.results : [];
        const category = String(body.category || "").trim();
        const result = await completeSightWordDailySession({
          userId: resolved.userId,
          results: items,
          category
        });
        if (items.length > 0) {
          const correct = items.filter((it) => (it?.ok !== undefined ? Boolean(it.ok) : true)).length;
          const weakItems = items
            .filter((it) => it?.ok === false)
            .map((it) => String(it?.word || "").trim())
            .filter(Boolean);
          await logStudy({
            userId: resolved.userId,
            academyId: resolveLogAcademyId(auth, resolved),
            sessionType: "phonics_sight_review",
            targetId: category ? `dolch_${category}` : "dolch_sight_words",
            targetLabel: `사이트워드 연습${category ? ` (${category})` : ""}`,
            scorePct: Math.round((correct / items.length) * 100),
            correctCount: correct,
            totalCount: items.length,
            progressPct: 100,
            weakItems,
            meta: {
              category,
              graduatedToGrammar: Boolean(result.graduatedToGrammar),
              source: resolveLogSource(auth)
            }
          });
        }
        return reply(200, { ok: true, ...result });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/phonics/sight-category-test" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const resolved = await resolveTargetStudentId(auth, body.userId);
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const items = Array.isArray(body.results) ? body.results : [];
        const total = Math.max(1, Number(body.totalCount) || items.length || 10);
        const correct = Math.min(total, Math.max(0, Number(body.correctCount) || 0));
        const category = String(body.category || "").trim();
        const result = await submitSightWordCategoryTest({
          userId: resolved.userId,
          category,
          correctCount: correct,
          totalCount: total,
          results: items
        });
        await logStudy({
          userId: resolved.userId,
          academyId: resolveLogAcademyId(auth, resolved),
          sessionType: "phonics_step_test",
          targetId: `dolch_${result.category}`,
          targetLabel: `사이트워드 단계 평가 (${result.category})`,
          scorePct: result.scorePct,
          correctCount: correct,
          totalCount: total,
          weakItems: items
            .filter((it) => it?.ok === false)
            .map((it) => String(it?.word || "").trim())
            .filter(Boolean),
          meta: {
            category: result.category,
            passed: Boolean(result.passed),
            outcome: result.outcome,
            nextCategory: result.nextCategory,
            graduatedToGrammar: Boolean(result.graduatedToGrammar),
            source: resolveLogSource(auth)
          }
        });
        return reply(200, { ok: true, ...result });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    // 4-F. Standalone Alphabet A-Z Session Progress APIs
    if (pathname === "/api/alphabet/progress" && req.method === "GET") {
      try {
        const resolved = await resolveTargetStudentId(auth, urlObj.searchParams.get("userId"), {
          allowUnlockedFamily: true
        });
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const progress = await getStudentAlphabetProgress(resolved.userId);
        return reply(200, { ok: true, progress });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/alphabet/progress" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const resolved = await resolveTargetStudentId(auth, body?.userId);
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const progress = await saveStudentAlphabetProgress({ ...(body || {}), userId: resolved.userId });
        if (!body?.resetProgress) {
          const masteredObj = progress?.mastered_letters || {};
          const fullyMasteredCount = Object.values(masteredObj).filter(
            (v) => v && v.upper && v.lower
          ).length;
          const halfUnits = Object.values(masteredObj).reduce(
            (acc, v) => acc + (v?.upper ? 1 : 0) + (v?.lower ? 1 : 0),
            0
          );
          const alphaProgressPct = Math.min(100, Math.round((halfUnits / 52) * 100));
          const islandRanges = { 1: "A-E", 2: "F-J", 3: "K-O", 4: "P-T", 5: "U-Z" };
          const logSource = resolveLogSource(auth);
          const logAcademyId = resolveLogAcademyId(auth, resolved);

          if (body?.completedIsland !== undefined) {
            const isl = Math.min(5, Math.max(1, Number(body.completedIsland) || 1));
            const stars = Math.min(3, Math.max(1, Number(body.stars) || 3));
            await logStudy({
              userId: resolved.userId,
              academyId: logAcademyId,
              sessionType: "alphabet",
              targetId: `island_${isl}`,
              targetLabel: `알파벳 섬 ${isl} (${islandRanges[isl]})`,
              scorePct: Math.round((stars / 3) * 100),
              progressPct: alphaProgressPct,
              meta: { kind: "island", island: isl, stars, fullyMasteredCount, source: logSource }
            });
          } else if (body?.finalScore !== undefined || body?.finalChallengePassed !== undefined) {
            const fScore =
              body?.finalScore !== undefined
                ? Math.min(100, Math.max(0, Math.round(Number(body.finalScore) || 0)))
                : null;
            const passed = Boolean(body?.finalChallengePassed);
            await logStudy({
              userId: resolved.userId,
              academyId: logAcademyId,
              sessionType: "alphabet",
              targetId: "final",
              targetLabel: "알파벳 종합 도전",
              scorePct: fScore,
              progressPct: passed ? 100 : alphaProgressPct,
              meta: { kind: "final", passed, fullyMasteredCount, source: logSource }
            });
          } else if (
            body?.masteredLetter ||
            (Array.isArray(body?.masteredEntries) && body.masteredEntries.length > 0)
          ) {
            const letters = [
              ...(body.masteredLetter ? [body.masteredLetter] : []),
              ...(Array.isArray(body.masteredEntries) ? body.masteredEntries.map((e) => e?.letter) : [])
            ];
            await recordAlphabetTraceLog({
              userId: resolved.userId,
              academyId: logAcademyId,
              letters,
              progressPct: alphaProgressPct,
              source: logSource
            }).catch(() => null);
          }
        }
        return reply(200, { ok: true, progress });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    // 4-G. Standalone Life Basics Session Progress APIs (5 Themes)
    if (pathname === "/api/life-basics/progress" && req.method === "GET") {
      try {
        const resolved = await resolveTargetStudentId(auth, urlObj.searchParams.get("userId"), {
          allowUnlockedFamily: true
        });
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const progress = await getStudentLifeBasicsProgress(resolved.userId);
        return reply(200, { ok: true, progress });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/life-basics/complete" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const resolved = await resolveTargetStudentId(auth, body?.userId);
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const themeId = String(body?.themeId || "").trim().toLowerCase();
        const total = Math.max(1, Number(body?.totalCount) || 1);
        const correct = Math.min(total, Math.max(0, Number(body?.correctCount) || 0));
        const progress = await recordLifeBasicsCompletion({
          userId: resolved.userId,
          themeId,
          correctCount: correct,
          totalCount: total
        });
        const labelMap = {
          everyday: "색 · 모양 · 계절 · 날씨",
          feelings: "기분 · 상태 · 오감",
          opposites: "반대말 짝꿍",
          numbers: "숫자 · 순서",
          positions: "위치 · 방향 말하기",
          calendar: "요일 · 달 · 날짜 · 연도",
          clock: "시계 읽기",
          classroom: "교실 영어 · 기본 예절",
          punctuation: "문장 부호 · 기호",
          math_money: "산수 기호 · 돈 · 실전 숫자"
        };
        await logStudy({
          userId: resolved.userId,
          academyId: resolveLogAcademyId(auth, resolved),
          sessionType: "life_basics",
          targetId: `life_${themeId}`,
          targetLabel: `생활 기초 · ${labelMap[themeId] || themeId}`,
          scorePct: Math.round((correct / total) * 100),
          correctCount: correct,
          totalCount: total,
          progressPct: Math.round((progress.mastered_theme_count / 10) * 100),
          meta: {
            themeId,
            masteredThemeCount: progress.mastered_theme_count,
            completedThemeCount: progress.completed_theme_count,
            source: resolveLogSource(auth)
          }
        });
        return reply(200, { ok: true, progress });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/life-basics/lesson-complete" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const resolved = await resolveTargetStudentId(auth, body?.userId);
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const rawResults = Array.isArray(body?.results) ? body.results : [];
        if (rawResults.length === 0) {
          return reply(400, { ok: false, error: "학습 결과 데이터가 필요합니다." });
        }
        const progress = await recordLifeBasicsLesson({
          userId: resolved.userId,
          results: rawResults
        });
        const total = rawResults.length;
        const correct = rawResults.filter((r) => Boolean(r && r.ok)).length;
        await logStudy({
          userId: resolved.userId,
          academyId: resolveLogAcademyId(auth, resolved),
          sessionType: "life_basics",
          targetId: "life_micro_lesson",
          targetLabel: "생활 기초 · 마이크로 레슨",
          scorePct: Math.round((correct / Math.max(1, total)) * 100),
          correctCount: correct,
          totalCount: total,
          progressPct: Math.min(100, Math.round(((progress.mastered_item_count || 0) / 140) * 100)),
          meta: {
            mode: "micro_lesson",
            masteredItemCount: progress.mastered_item_count || 0,
            seenItemCount: progress.seen_item_count || 0,
            source: resolveLogSource(auth)
          }
        });
        return reply(200, { ok: true, progress });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    // 5. Teacher SaaS 4th-Week AI Recommended Questions & Parent Feedback (AI Guarded)
    if (pathname === "/api/teacher/questions" && req.method === "POST") {
      if (!requireTeacher(auth)) return;
      if (!canUseAiGeneration(auth)) {
        return reply(403, { ok: false, error: "이 학원은 AI 코칭 질문 생성 기능이 비활성화되어 있습니다." });
      }
      recordAiUsage({ academyId: auth.academyId, actorId: auth.actorId, action: "teacher_questions" });
      const body = await parseJsonBody(req);
      const questions = generateTeacherQuestions({
        studentName: String(body.studentName || "김하준").slice(0, 40),
        bookTitle: String(body.bookTitle || "Popo and the Ocean Friends").slice(0, 120),
        weakPoints: Array.isArray(body.weakPoints) ? body.weakPoints.slice(0, 10) : [],
        strongPoints: Array.isArray(body.strongPoints) ? body.strongPoints.slice(0, 10) : [],
        coreExpressions: Array.isArray(body.coreExpressions) ? body.coreExpressions.slice(0, 8) : []
      });
      return reply(200, { questions });
    }

    if (pathname === "/api/teacher/parent-feedback" && req.method === "POST") {
      if (!requireTeacher(auth)) return;
      if (!canUseAiGeneration(auth)) {
        return reply(403, { ok: false, error: "이 학원은 AI 학부모 피드백 생성 기능이 비활성화되어 있습니다." });
      }
      recordAiUsage({ academyId: auth.academyId, actorId: auth.actorId, action: "parent_feedback" });
      const body = await parseJsonBody(req);
      let resolvedUid = "";
      if (body.userId) {
        const resolved = await resolveTargetStudentId(auth, body.userId);
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        resolvedUid = resolved.userId;
      }
      const recs = resolvedUid ? await listStudentRecordings(resolvedUid) : [];
      const message = await generateParentFeedbackMessage({
        studentName: String(body.studentName || "학생").slice(0, 40),
        level: String(body.level || "Level 2").slice(0, 40),
        bookTitle: String(body.bookTitle || "").slice(0, 120),
        weeklyProgress: body.weeklyProgress || {},
        recordingsSummary: recs.slice(0, 5).map((r) => ({
          week_num: r.week_num,
          weak_words: r.ai_feedback?.weak_words || [],
          pronunciation_tip_kr: r.ai_feedback?.pronunciation_tip_kr || ""
        }))
      });
      return reply(200, { ok: true, message });
    }

    // 5.5 Student Voice Recordings (Tenant + Self Scoped + Unlocked Family)
    if (pathname === "/api/recordings/summary" && req.method === "GET") {
      if (!requireTeacher(auth)) return;
      try {
        const data = await getAcademyRecordingSummary(auth.academyId);
        return reply(200, { ok: true, ...data }, { "Cache-Control": "private, no-store" });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/recordings/review" && req.method === "POST") {
      if (!requireTeacher(auth)) return;
      try {
        const body = await parseJsonBody(req);
        const updated = await markRecordingReviewed({
          recordingId: body.recordingId,
          academyId: auth.academyId,
          isSuperAdmin: Boolean(auth.isSuperAdmin),
          reviewed: body.reviewed !== false
        });
        return reply(200, { ok: true, recording: updated });
      } catch (err) {
        return reply(err.statusCode || 400, { ok: false, error: err.message });
      }
    }

    // 5.6 Structured Learning Reports (Weekly & Monthly + Share Links)
    if (pathname === "/api/reports/status" && req.method === "GET") {
      if (!requireTeacher(auth)) return;
      try {
        const periodType = urlObj.searchParams.get("periodType") === "monthly" ? "monthly" : "weekly";
        const periodKey = String(urlObj.searchParams.get("periodKey") || "").trim();
        const data = await listAcademyReportStatuses({
          academyId: auth.academyId,
          periodType,
          periodKey
        });
        return reply(200, { ok: true, ...data }, { "Cache-Control": "private, no-store" });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/reports/detail" && req.method === "GET") {
      if (!requireTeacher(auth)) return;
      try {
        const resolved = await resolveTargetStudentId(auth, urlObj.searchParams.get("userId"));
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const periodType = urlObj.searchParams.get("periodType") === "monthly" ? "monthly" : "weekly";
        const periodKey = String(urlObj.searchParams.get("periodKey") || "").trim();
        const [report, history] = await Promise.all([
          periodKey
            ? getStudentReport({ userId: resolved.userId, periodType, periodKey })
            : Promise.resolve(null),
          listStudentReportHistory({ userId: resolved.userId, limit: 12 })
        ]);
        return reply(200, { ok: true, report, history }, { "Cache-Control": "private, no-store" });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/reports/save" && req.method === "POST") {
      if (!requireTeacher(auth)) return;
      try {
        const body = await parseJsonBody(req, 512 * 1024);
        const resolved = await resolveTargetStudentId(auth, body.userId);
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const saved = await upsertStudentReport({
          userId: resolved.userId,
          academyId: resolveLogAcademyId(auth, resolved),
          periodType: body.periodType === "monthly" ? "monthly" : "weekly",
          periodKey: body.periodKey,
          startDate: body.startDate,
          endDate: body.endDate,
          teacherId: auth.teacher?.id || auth.actorId,
          teacherName: auth.teacher?.name || "담당 선생님",
          teacherComment: body.teacherComment,
          homeTip: body.homeTip,
          includeRecording: Boolean(body.includeRecording),
          snapshot: body.snapshot,
          markShared: Boolean(body.markShared)
        });
        return reply(200, { ok: true, report: saved });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/recordings" && req.method === "GET") {
      const requestedUid = urlObj.searchParams.get("userId");
      if (requestedUid) {
        const resolved = await resolveTargetStudentId(auth, requestedUid, { allowUnlockedFamily: true });
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const recordings = await listStudentRecordings(resolved.userId);
        return reply(200, { ok: true, recordings });
      }
      if (!requireTeacher(auth)) return;
      const recordings = await listStudentRecordings(null, { academyId: auth.academyId });
      return reply(200, { ok: true, recordings });
    }

    if (pathname === "/api/recordings" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req, 8 * 1024 * 1024);
        const resolved = await resolveTargetStudentId(auth, body.userId);
        if (resolved.error) return reply(resolved.error.status, { ok: false, error: resolved.error.message });
        const bookId = String(body.bookId || "").trim();
        if (!bookId) {
          return reply(400, { ok: false, error: "bookId is required." });
        }
        let mediaTitle = bookId;
        if (bookId.startsWith("song:")) {
          const songMeta = await getSongMetaById(bookId.slice(5));
          if (!songMeta || !canAccessSong(songMeta, auth)) {
            return reply(403, { ok: false, error: "시즌송 접근 권한이 없습니다." });
          }
          mediaTitle = songMeta.title || bookId;
        } else {
          const bookMeta = await getBookMetaById(bookId);
          if (!bookMeta || !canAccessBook(bookMeta, auth)) {
            return reply(403, { ok: false, error: "원서 접근 권한이 없습니다." });
          }
          mediaTitle = bookMeta.title || bookId;
        }
        const rawAudio = String(body.audioDataUrl || "");
        const audioDataUrl =
          rawAudio.startsWith("data:audio/") || rawAudio.startsWith("data:video/")
            ? rawAudio
            : "";
        const saved = await saveStudentRecording({
          userId: resolved.userId,
          bookId,
          weekNum: Number(body.weekNum) || 1,
          repeatNum: Number(body.repeatNum) || 1,
          transcript: String(body.transcript || ""),
          audioDataUrl,
          expectedText: String(body.expectedText || ""),
          level: String(body.level || "Level 2")
        });
        await logStudy({
          userId: resolved.userId,
          academyId: resolveLogAcademyId(auth, resolved),
          sessionType: "recording",
          targetId: bookId,
          targetLabel: `${mediaTitle} · ${saved.week_num}주차 녹음`,
          scorePct:
            typeof saved.ai_feedback?.score === "number"
              ? Math.min(100, Math.max(0, Math.round(saved.ai_feedback.score)))
              : null,
          weakItems: Array.isArray(saved.ai_feedback?.weak_words)
            ? saved.ai_feedback.weak_words
            : [],
          meta: {
            recordingId: saved.id,
            bookId,
            weekNum: saved.week_num,
            repeatNum: saved.repeat_num,
            hasAudio: Boolean(audioDataUrl),
            source: resolveLogSource(auth)
          }
        });
        return reply(200, { ok: true, recording: saved });
      } catch (err) {
        return reply(400, { ok: false, error: err.message });
      }
    }

    // 6. Natural Storyteller TTS endpoint (Public + Shared Audio Cache so /vocab-check works without login)
    if (pathname === "/api/tts" && req.method === "POST") {
      const apiKey = process.env.OPENAI_API_KEY;
      if (!apiKey) {
        res.writeHead(204, { ...SECURITY_HEADERS, ...getCorsHeaders(req) });
        res.end();
        return;
      }
      const body = await parseJsonBody(req);
      const rawInputText = String(body.text || "").trim().slice(0, 1500);
      if (!rawInputText) {
        return reply(400, { error: "text is required" });
      }
      const persona = String(body.persona || "default").trim();
      const isPopoKo = persona === "popo_ko";
      const isPhonemeShortA = persona === "phoneme_short_a";
      const text = isPopoKo
        ? rawInputText
        : isPhonemeShortA
          ? "aeh"
          : normalizeTextForTtsServer(rawInputText);
      const isSingleWord = !isPopoKo && !isPhonemeShortA && !/\s/.test(text);
      const rawSpeed = Number(body.speed) || (isPopoKo ? 1.02 : 0.9);
      const speed = isPopoKo
        ? Math.min(1.15, Math.max(0.85, rawSpeed))
        : isPhonemeShortA
          ? Math.min(1.0, Math.max(0.75, rawSpeed || 0.82))
          : isSingleWord
            ? 0.85
            : rawSpeed < 0.85
              ? 0.8
              : 0.9;
      const voice = isPopoKo
        ? String(body.voice || "coral")
        : String(body.voice || process.env.OPENAI_TTS_VOICE || "shimmer");
      const rawKey = isPopoKo
        ? `v4_popo_ko|${voice}|${speed.toFixed(2)}|${text}`
        : isPhonemeShortA
          ? `v5_phoneme_short_a|${voice}|${speed.toFixed(2)}`
          : `v4|${voice}|${speed.toFixed(2)}|${text}`;
      const cacheKey = crypto.createHash("sha256").update(rawKey).digest("hex");
      const minValidBytes = isPhonemeShortA ? 4000 : text.length <= 2 ? 7000 : 12000;
      if (!global.__badaTtsCache) global.__badaTtsCache = new Map();
      const cache = global.__badaTtsCache;

      const memAudio = cache.get(cacheKey);
      if (memAudio && memAudio.length >= minValidBytes) {
        res.writeHead(200, {
          ...SECURITY_HEADERS,
          ...getCorsHeaders(req),
          "Content-Type": "audio/mpeg",
          "Cache-Control": "public, max-age=86400"
        });
        res.end(memAudio);
        return;
      }
      if (memAudio) {
        cache.delete(cacheKey);
      }

      const dbAudio = await getCachedTtsAudio(cacheKey);
      if (dbAudio && dbAudio.length >= minValidBytes) {
        if (cache.size >= 1200) cache.delete(cache.keys().next().value);
        cache.set(cacheKey, dbAudio);
        res.writeHead(200, {
          ...SECURITY_HEADERS,
          ...getCorsHeaders(req),
          "Content-Type": "audio/mpeg",
          "Cache-Control": "public, max-age=86400"
        });
        res.end(dbAudio);
        return;
      }

      const instructions = isPopoKo
        ? "You are Popo, an adorable, cheerful baby sea whale mascot talking in Korean to a 7-year-old child. Speak naturally with a bright, cute, warm cartoon-character voice, gentle playful intonation, and friendly energy—never stiff, formal, or robotic."
        : isPhonemeShortA
          ? "You are a friendly American English phonics teacher. Pronounce ONLY the single isolated short-a vowel phoneme /æ/, exactly like the vowel sound in the words 'apple', 'ant', 'cat', and 'tap' (matching Korean '애' with the mouth opened wide). Do NOT say 'ah' (/ɑː/ as in 'father' or 'hot'), do NOT say the letter name 'ay' (/eɪ/), do NOT say 'uh' (/ə/), and do NOT say 'eh' or spell out any letters. Output ONLY that single crisp short /æ/ sound once."
          : isSingleWord
            ? "Speak with a bright, sweet, youthful voice like a friendly young older-sister or teen storyteller. Pronounce this single English word clearly, crisply, and at a cheerful, confident volume so elementary phonics beginners can hear every sound distinctly. Always pronounce the word naturally as a spoken English word—never spell it out letter by letter unless the input is a single alphabet letter."
            : "Read aloud with a bright, sweet, youthful voice like a friendly young storyteller reading a picture book to kids. Use lively natural melody, gentle pauses at commas, warm enthusiasm, and crisp articulation.";

      const ttsRes = await fetch("https://api.openai.com/v1/audio/speech", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: "gpt-4o-mini-tts",
          voice,
          input: text,
          speed,
          instructions
        })
      });

      let audioBuf = ttsRes.ok ? Buffer.from(await ttsRes.arrayBuffer()) : Buffer.alloc(0);

      if (!ttsRes.ok || audioBuf.length < minValidBytes) {
        const fallbackRes = await fetch("https://api.openai.com/v1/audio/speech", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`
          },
          body: JSON.stringify({
            model: "tts-1-hd",
            voice: "nova",
            input: text,
            speed
          })
        });
        if (fallbackRes.ok) {
          const fallbackBuf = Buffer.from(await fallbackRes.arrayBuffer());
          if (fallbackBuf.length > audioBuf.length) {
            audioBuf = fallbackBuf;
          }
        }
      }

      if (audioBuf.length === 0) {
        res.writeHead(204, { ...SECURITY_HEADERS, ...getCorsHeaders(req) });
        res.end();
        return;
      }

      if (audioBuf.length >= Math.min(minValidBytes, 6000)) {
        if (cache.size >= 1200) {
          const oldestKey = cache.keys().next().value;
          cache.delete(oldestKey);
        }
        cache.set(cacheKey, audioBuf);
        saveCachedTtsAudio(cacheKey, audioBuf).catch(() => {});
      }

      res.writeHead(200, {
        ...SECURITY_HEADERS,
        ...getCorsHeaders(req),
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=86400"
      });
      res.end(audioBuf);
      return;
    }

    // Static file serving with strict directory boundary enforcement
    const relTarget = pathname === "/" ? "index.html" : pathname.replace(/^[/\\]+/, "");
    const absPath = path.resolve(SERVE_DIR, relTarget);

    if (!absPath.startsWith(SERVE_DIR + path.sep) && absPath !== path.join(SERVE_DIR, "index.html")) {
      res.writeHead(403, { ...SECURITY_HEADERS, "Content-Type": "text/plain; charset=utf-8" });
      res.end("Forbidden");
      return;
    }

    if (fs.existsSync(absPath) && fs.statSync(absPath).isFile()) {
      const ext = path.extname(absPath).toLowerCase();
      const contentType = MIME_TYPES[ext] || "application/octet-stream";
      const headers = { ...SECURITY_HEADERS, "Content-Type": contentType };
      if (absPath === path.join(SERVE_DIR, "index.html")) {
        headers["Cache-Control"] = "no-cache, no-store, must-revalidate";
      } else if ([".jpg", ".jpeg", ".png", ".webp", ".svg", ".woff2"].includes(ext)) {
        headers["Cache-Control"] = "public, max-age=86400";
      }
      res.writeHead(200, headers);
      fs.createReadStream(absPath).pipe(res);
      return;
    }

    if (
      pathname.startsWith("/assets/") ||
      pathname.startsWith("/vocab-images/") ||
      pathname.startsWith("/api/") ||
      /\.(css|js|mjs|map|png|jpg|jpeg|webp|svg|ico|woff|woff2|json|mp3|wav)$/i.test(pathname)
    ) {
      res.writeHead(404, { ...SECURITY_HEADERS, "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not Found");
      return;
    }

    // Fallback to index.html for SPA routes
    const indexPath = path.join(SERVE_DIR, "index.html");
    if (fs.existsSync(indexPath)) {
      res.writeHead(200, {
        ...SECURITY_HEADERS,
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-cache, no-store, must-revalidate"
      });
      fs.createReadStream(indexPath).pipe(res);
      return;
    }

    res.writeHead(404, { ...SECURITY_HEADERS, "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not Found");
  } catch (err) {
    console.error("Server error:", err);
    reply(500, { error: "Internal Server Error" });
  }
});

async function startServer() {
  await initPostgresPoolIfConfigured();
  const [
    _cleanup,
    vocabSeedRes,
    songSeedRes,
    phonicsBookSeedRes,
    rawBookSeedRes,
    dolchSeedRes
  ] = await Promise.all([
    cleanupOrphanVocabChunks().catch(() => null),
    seedVocabIfEmpty().catch((err) => {
      console.warn("⚠️ [BADA Vocab] 초기 어휘 시드 적재 오류:", err.message);
      return null;
    }),
    seedSeasonalSongsIfEmpty().catch((err) => {
      console.warn("⚠️ [BADA Song] 시즌송 시드 적재 오류:", err.message);
      return null;
    }),
    seedPhonicsDecodableBooksIfNeeded().catch((err) => {
      console.warn("⚠️ [BADA Phonics] 파닉스 원서 시드 오류:", err.message);
      return null;
    }),
    seedRawBooksFromDiskIfNeeded().catch((err) => {
      console.warn("[BADA RawBooks] 원서 파일 동기화 오류:", err.message);
      return null;
    }),
    seedDolchSightWordsIfEmpty().catch((err) => {
      console.warn("[BADA SightWords] Dolch 315 시드 오류:", err.message);
      return null;
    })
  ]);

  if (vocabSeedRes) {
    console.log(
      vocabSeedRes.skipped
        ? `📚 [BADA Vocab] 어휘 DB 준비 완료 (기존 시드 유지: ${vocabSeedRes.count ?? "ok"})`
        : `📚 [BADA Vocab] 어휘 DB 자동 시드 완료: ${vocabSeedRes.words}개 단어 / ${vocabSeedRes.units}개 유닛 / ${vocabSeedRes.affixItems}개 접사 (${vocabSeedRes.engine})`
    );
  }
  if (songSeedRes) {
    console.log(
      songSeedRes.skipped
        ? `🎵 [BADA Song] 시즌송 DB 준비 완료 (기존 곡 유지: ${songSeedRes.count ?? "ok"})`
        : `🎵 [BADA Song] 크리스마스 시즌송 2곡 시드 완료 (${songSeedRes.engine})`
    );
  }
  if (phonicsBookSeedRes) {
    console.log(
      `📖 [BADA Phonics] 파닉스 Decodable Book ${phonicsBookSeedRes.count}권 준비 완료 (${phonicsBookSeedRes.engine})`
    );
  }
  if (rawBookSeedRes && rawBookSeedRes.imported > 0) {
    console.log(
      `[BADA RawBooks] data/books 신규 원서 ${rawBookSeedRes.imported}권 등록 완료 (기존 유지: ${rawBookSeedRes.skipped}권, ${rawBookSeedRes.engine})`
    );
  } else if (rawBookSeedRes) {
    console.log(
      `[BADA RawBooks] data/books 원서 ${rawBookSeedRes.total}권 준비 완료 (기존 유지: ${rawBookSeedRes.skipped}권, ${rawBookSeedRes.engine})`
    );
  }
  if (dolchSeedRes) {
    console.log(
      dolchSeedRes.skipped
        ? `[BADA SightWords] Dolch 사이트워드 ${dolchSeedRes.total}개 준비 완료 (기존 시드 유지, ${dolchSeedRes.engine})`
        : `[BADA SightWords] Dolch 사이트워드 ${dolchSeedRes.total}개 준비 완료 (하트워드 ${dolchSeedRes.summary?.heartTotal ?? 0}개, 그림 연동 ${dolchSeedRes.summary?.imageTotal ?? 0}개, ${dolchSeedRes.engine})`
    );
  }
  const info = getDbEngineInfo();
  server.listen(PORT, HOST, () => {
    console.log(`🌊 BADA 영어 웹 서비스가 실행되었습니다: http://localhost:${PORT} (DB Engine: ${info.engine.toUpperCase()})`);
  });

  if (process.env.AUTO_ILLUSTRATE_ON_BOOT === "true") {
    reanalyzeAllBooksWithLLM({ force: false })
      .then((res) => {
        if (res.updated > 0) {
          console.log(`✨ [BADA LLM] 기존 원서 ${res.updated}권 외부 LLM 재분석 및 DB 저장 완료`);
        }
      })
      .catch((err) => {
        console.warn("⚠️ [BADA LLM] 시작 시 원서 재분석 중 오류:", err.message);
      });
  } else {
    console.log("🛡️ [BADA Boot] 자동 삽화/LLM 재분석 비활성화 상태 (AUTO_ILLUSTRATE_ON_BOOT !== 'true')");
  }
}

startServer();
