/**
 * BADA 영어 Web Service Server (Production & Security Hardened)
 * Serves the 3D Kid-Friendly Student App (/student), Teacher SaaS Backoffice (/teacher),
 * and PostgreSQL/SQLite Dual-Engine REST APIs.
 */

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const {
  initPostgresPoolIfConfigured,
  getDbEngineInfo,
  getAllBootstrapData,
  cleanupOrphanVocabChunks,
  updateUserProgress,
  markAgeTrackCompleteToday,
  verifyStudentPin,
  verifyTeacherLogin,
  createStudent,
  updateStudentAssignment,
  deleteStudent,
  createTeacher,
  updateTeacher,
  deleteTeacher,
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
  getCachedTtsAudio,
  saveCachedTtsAudio,
  getOrCreateBookWorksheets,
  seedVocabIfEmpty,
  getStudentVocabState,
  getPublicVocabCatalog,
  getVocabUnitContent,
  getSpecialVocabDeck,
  buildVocabQuiz,
  submitVocabAttempt,
  updateStudentVocabSettings,
  getPronunciationFocusForStudent,
  completePronunciationFocusToday,
  seedSeasonalSongsIfEmpty,
  listSeasonalSongs,
  getSeasonalSongAudio,
  saveSeasonalSong,
  toggleSeasonalSong,
  deleteSeasonalSong,
  listStudentSongProgress,
  updateStudentSongProgress,
  getStudentGrammarState,
  completeGrammarWarmup,
  completeGrammarUnit,
  completeGrammarStageBoss,
  updateStudentGrammarSettings,
  seedPhonicsDecodableBooksIfNeeded,
  getStudentPhonicsState,
  completePhonicsDailySession,
  recordSightWordReview,
  submitPhonicsStepTest,
  updateStudentPhonicsSettings,
  getStudentAlphabetProgress,
  saveStudentAlphabetProgress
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

// Security Headers applied to every response
const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "microphone=(self), camera=(), geolocation=()"
};

// Lightweight per-IP rate limiter for write/compute endpoints (60 POST requests / minute)
const rateLimitMap = new Map();
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_POST = 60;

function checkRateLimit(req) {
  const forwarded = req.headers["x-forwarded-for"];
  const ip = (typeof forwarded === "string" ? forwarded.split(",")[0].trim() : req.socket.remoteAddress) || "unknown";
  const now = Date.now();
  const entry = rateLimitMap.get(ip);
  if (!entry || now - entry.start > RATE_LIMIT_WINDOW_MS) {
    rateLimitMap.set(ip, { start: now, count: 1 });
    return true;
  }
  entry.count += 1;
  return entry.count <= RATE_LIMIT_MAX_POST;
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const allowedOrigin = process.env.ALLOWED_ORIGIN || "*";
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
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
      } catch (err) {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === "OPTIONS") {
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === "POST" && !checkRateLimit(req)) {
      return sendJson(res, 429, { error: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요." });
    }

    const urlObj = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    let pathname = "/";
    try {
      pathname = decodeURIComponent(urlObj.pathname);
    } catch (_) {
      return sendJson(res, 400, { error: "Bad Request" });
    }

    // 0. Health check endpoint for cloud deployment (Railway / Render / Docker)
    if (pathname === "/api/health" && req.method === "GET") {
      return sendJson(res, 200, {
        status: "ok",
        service: "bada-english-platform",
        ...getDbEngineInfo(),
        timestamp: new Date().toISOString()
      });
    }

    // 1. Bootstrap endpoint (lightweight; page illustrations & worksheets loaded on demand)
    if (pathname === "/api/bootstrap" && req.method === "GET") {
      const data = await getAllBootstrapData();
      return sendJson(res, 200, data);
    }

    // 1-A. Student PIN Authentication
    if (pathname === "/api/auth/student" && req.method === "POST") {
      const body = await parseJsonBody(req);
      const userId = String(body.userId || "").trim();
      const pinCode = String(body.pinCode || "").trim();
      const authRes = await verifyStudentPin(userId, pinCode);
      if (!authRes.ok) {
        return sendJson(res, 401, { ok: false, error: authRes.error });
      }
      return sendJson(res, 200, { ok: true, user: authRes.user });
    }

    // 1-B. Teacher / Director Password Authentication
    if (pathname === "/api/auth/teacher" && req.method === "POST") {
      const body = await parseJsonBody(req);
      const teacherId = String(body.teacherId || "").trim();
      const password = String(body.password || "").trim();
      const authRes = await verifyTeacherLogin(teacherId, password);
      if (!authRes.ok) {
        return sendJson(res, 401, { ok: false, error: authRes.error });
      }
      return sendJson(res, 200, { ok: true, teacher: authRes.teacher });
    }

    // 1-C. Student Registration & Assignment CRUD
    if (pathname === "/api/students/create" && req.method === "POST") {
      const body = await parseJsonBody(req);
      try {
        const student = await createStudent(body);
        const bootstrap = await getAllBootstrapData();
        return sendJson(res, 200, { ok: true, student, users: bootstrap.users });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/students/update" && req.method === "POST") {
      const body = await parseJsonBody(req);
      try {
        const result = await updateStudentAssignment(body);
        const bootstrap = await getAllBootstrapData();
        return sendJson(res, 200, {
          ok: true,
          ...result,
          users: bootstrap.users
        });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/students/delete" && req.method === "POST") {
      const body = await parseJsonBody(req);
      try {
        await deleteStudent(body.userId);
        const bootstrap = await getAllBootstrapData();
        return sendJson(res, 200, { ok: true, users: bootstrap.users });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    // 1-D. Director Teacher Registration & Management CRUD
    if (pathname === "/api/teachers/create" && req.method === "POST") {
      const body = await parseJsonBody(req);
      try {
        const teacher = await createTeacher(body);
        const bootstrap = await getAllBootstrapData();
        return sendJson(res, 200, { ok: true, teacher, teachers: bootstrap.teachers });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/teachers/update" && req.method === "POST") {
      const body = await parseJsonBody(req);
      try {
        const teacher = await updateTeacher(body);
        const bootstrap = await getAllBootstrapData();
        return sendJson(res, 200, { ok: true, teacher, teachers: bootstrap.teachers });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/teachers/delete" && req.method === "POST") {
      const body = await parseJsonBody(req);
      try {
        await deleteTeacher(body.teacherId);
        const bootstrap = await getAllBootstrapData();
        return sendJson(res, 200, { ok: true, teachers: bootstrap.teachers });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    // 2. Lazy-load page illustrations for a single book
    if (pathname === "/api/books/illustrations" && req.method === "GET") {
      const bookId = String(urlObj.searchParams.get("bookId") || "").trim();
      if (!bookId) {
        return sendJson(res, 400, { ok: false, error: "bookId is required." });
      }
      const page_illustrations = await getBookIllustrations(bookId);
      return sendJson(
        res,
        200,
        { ok: true, bookId, page_illustrations },
        { "Cache-Control": "private, max-age=60" }
      );
    }

    if (pathname === "/api/books/cover" && req.method === "GET") {
      const bookId = String(urlObj.searchParams.get("bookId") || "").trim();
      if (!bookId) {
        return sendJson(res, 400, { ok: false, error: "bookId is required." });
      }
      const cover = await getBookCoverBuffer(bookId);
      if (!cover) {
        return sendJson(res, 404, { ok: false, error: "Custom cover not found." });
      }
      res.writeHead(200, {
        "Content-Type": cover.mimeType,
        "Content-Length": cover.buffer.length,
        "Cache-Control": "public, max-age=3600"
      });
      res.end(cover.buffer);
      return;
    }

    if (pathname === "/api/books/illustrations/regenerate" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const bookId = String(body.bookId || "").trim();
        if (!bookId) throw new Error("bookId is required.");
        const onlyIllustrations = body.fullReanalyze ? false : true;
        if (body.async) {
          ensureBookIllustrations(bookId, { force: true, onlyIllustrations })
            .then(() => {
              if (body.fullReanalyze) {
                return getOrCreateBookWorksheets(bookId, true).catch(() => {});
              }
            })
            .catch(() => {});
          return sendJson(res, 200, { ok: true, status: "started", bookId });
        }
        const result = await ensureBookIllustrations(bookId, { force: true, onlyIllustrations });
        if (body.fullReanalyze) {
          await getOrCreateBookWorksheets(bookId, true).catch(() => {});
          const updatedBootstrap = await getAllBootstrapData();
          return sendJson(res, 200, {
            ok: true,
            bookId,
            ...result,
            books: updatedBootstrap.books
          });
        }
        return sendJson(res, 200, { ok: true, bookId, ...result });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/books/illustrations/status" && req.method === "GET") {
      const bookId = String(urlObj.searchParams.get("bookId") || "").trim();
      if (!bookId) {
        return sendJson(res, 400, { ok: false, error: "bookId is required." });
      }
      const status = await getIllustrationJobStatus(bookId);
      return sendJson(res, 200, { ok: true, ...status });
    }

    if (pathname === "/api/books/illustrations/upload" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req, 6 * 1024 * 1024);
        const result = await uploadBookIllustration(body);
        const updatedBootstrap = await getAllBootstrapData();
        return sendJson(res, 200, {
          ok: true,
          bookId: body.bookId,
          ...result,
          books: updatedBootstrap.books
        });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/books/illustrations/regenerate-page" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const result = await regenerateSingleBookIllustration(body);
        const updatedBootstrap = await getAllBootstrapData();
        return sendJson(res, 200, {
          ok: true,
          bookId: body.bookId,
          ...result,
          books: updatedBootstrap.books
        });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/books/plan-pages" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const pages = await planBookPagesWithLLM(body);
        return sendJson(res, 200, { ok: true, pages });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    // 2-B. Register New Book into DB (so it appears in Student Assignment Dropdown)
    if (pathname === "/api/books/create" && req.method === "POST") {
      const body = await parseJsonBody(req);
      try {
        const created = await createBook(body);
        const updatedBootstrap = await getAllBootstrapData();
        if (!body.skipAutoIllustrations) {
          ensureBookIllustrations(created.book.id, { onlyIllustrations: true }).catch(() => {});
        }
        getOrCreateBookWorksheets(created.book.id, false).catch(() => {});
        return sendJson(res, 200, {
          ok: true,
          book: created.book,
          analysis: created.analysis,
          books: updatedBootstrap.books
        });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    // 2.55 Update existing storybook
    if (pathname === "/api/books/update" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const updated = await updateBook(body);
        const updatedBootstrap = await getAllBootstrapData();
        if (!body.skipAutoIllustrations) {
          ensureBookIllustrations(updated.book.id).catch(() => {});
        }
        getOrCreateBookWorksheets(updated.book.id, true).catch(() => {});
        return sendJson(res, 200, {
          ok: true,
          book: updated.book,
          analysis: updated.analysis,
          books: updatedBootstrap.books
        });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    // 2.7 Generate or fetch cached offline printable worksheets for a storybook (O(1) single-book payload)
    if (pathname === "/api/books/worksheets" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const cleanBookId = String(body.bookId || "").trim();
        const [worksheets, page_illustrations] = await Promise.all([
          getOrCreateBookWorksheets(cleanBookId, Boolean(body.force)),
          getBookIllustrations(cleanBookId).catch(() => [])
        ]);
        return sendJson(res, 200, {
          ok: true,
          bookId: cleanBookId,
          has_worksheets: true,
          worksheets,
          page_illustrations
        });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    // 3. Week 3 Popo Speaking Feedback endpoint
    if (pathname === "/api/popo/feedback" && req.method === "POST") {
      const body = await parseJsonBody(req);
      const feedback = evaluatePopoSpeech({
        transcript: String(body.transcript || "").slice(0, 300),
        bookId: String(body.bookId || "").slice(0, 80),
        targetChunk: String(body.targetChunk || "").slice(0, 120),
        popoQuestion: String(body.popoQuestion || "").slice(0, 300)
      });
      return sendJson(res, 200, feedback);
    }

    // 4. Student weekly progress & audio URL update endpoint
    if (pathname === "/api/users/progress" && req.method === "POST") {
      const body = await parseJsonBody(req);
      const safeUserId = String(body.userId || "stu_hajun").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 60);
      const safeWeek = Math.min(4, Math.max(1, Number(body.week) || 1));
      const safeProgress = Math.min(100, Math.max(0, Number(body.progress) || 100));
      let safeAudioUrl = null;
      if (typeof body.audioUrl === "string" && /^(storage:\/\/bada-audio\/|https:\/\/)[a-zA-Z0-9/_.-]+$/.test(body.audioUrl)) {
        safeAudioUrl = body.audioUrl.slice(0, 250);
      }
      const result = await updateUserProgress(safeUserId, safeWeek, safeProgress, safeAudioUrl, {
        enforceDailyLimit: Boolean(body.enforceDailyLimit)
      });
      return sendJson(res, 200, { ok: true, ...result });
    }

    if (pathname === "/api/users/age-track-complete" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const safeUserId = String(body.userId || "stu_hajun").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 60);
        const result = await markAgeTrackCompleteToday(safeUserId);
        return sendJson(res, 200, { ok: true, ...result });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    // 4-B. 3-Stage Vocabulary Learning APIs
    if (pathname === "/api/vocab/state" && req.method === "GET") {
      try {
        const userId = String(urlObj.searchParams.get("userId") || "stu_hajun").trim();
        const state = await getStudentVocabState(userId);
        return sendJson(res, 200, { ok: true, ...state });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/vocab/catalog" && req.method === "GET") {
      try {
        const catalog = await getPublicVocabCatalog();
        return sendJson(
          res,
          200,
          { ok: true, ...catalog },
          { "Cache-Control": "public, max-age=300" }
        );
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/vocab/unit" && req.method === "GET") {
      try {
        const tier = String(urlObj.searchParams.get("tier") || "all").trim();
        const stage = Number(urlObj.searchParams.get("stage")) || 1;
        const unitKey = String(urlObj.searchParams.get("unitKey") || "A").trim();
        const content = await getVocabUnitContent({ tier, stage, unitKey });
        return sendJson(
          res,
          200,
          { ok: true, ...content },
          stage === 1 ? { "Cache-Control": "public, max-age=300" } : {}
        );
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/vocab/special-deck" && req.method === "GET") {
      try {
        const deckId = String(urlObj.searchParams.get("deckId") || "").trim();
        const payload = getSpecialVocabDeck(deckId);
        return sendJson(
          res,
          200,
          { ok: true, ...payload },
          { "Cache-Control": "public, max-age=300" }
        );
      } catch (err) {
        return sendJson(res, 404, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/vocab/quiz" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const quiz = await buildVocabQuiz({
          userId: String(body.userId || "").trim(),
          tier: body.tier ? String(body.tier).trim() : undefined,
          stage: Number(body.stage) || 1,
          unitKey: String(body.unitKey || "A").trim(),
          attemptType: body.attemptType === "final_test" ? "final_test" : "daily_quiz",
          quizMode: body.quizMode ? String(body.quizMode).trim() : undefined
        });
        return sendJson(res, 200, { ok: true, ...quiz });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/vocab/attempt" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const result = await submitVocabAttempt({
          userId: String(body.userId || "").trim(),
          tier: body.tier ? String(body.tier).trim() : undefined,
          stage: Number(body.stage) || 1,
          unitKey: String(body.unitKey || "A").trim(),
          attemptType: body.attemptType === "final_test" ? "final_test" : "daily_quiz",
          totalCount: Number(body.totalCount) || 0,
          correctCount: Number(body.correctCount) || 0,
          wrongWordIds: Array.isArray(body.wrongWordIds) ? body.wrongWordIds : []
        });
        return sendJson(res, 200, { ok: true, ...result });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/vocab/settings" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const state = await updateStudentVocabSettings(body);
        return sendJson(res, 200, { ok: true, ...state });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/vocab/pronunciation-focus" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const focus = await getPronunciationFocusForStudent({
          userId: String(body.userId || "").trim(),
          stage: Number(body.stage) || 1,
          unitKey: String(body.unitKey || "A").trim(),
          tier: body.tier ? String(body.tier).trim() : undefined,
          forceMode: body.forceMode ? String(body.forceMode).trim() : undefined,
          quizWordIds: Array.isArray(body.quizWordIds) ? body.quizWordIds : [],
          wrongWordIds: Array.isArray(body.wrongWordIds) ? body.wrongWordIds : []
        });
        return sendJson(res, 200, { ok: true, ...focus });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/vocab/pronunciation-eval" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req, 4 * 1024 * 1024);
        const result = await evaluateWordPronunciationWithAI({
          targetWord: String(body.targetWord || "").trim(),
          phonicsLabel: String(body.phonicsLabel || "").trim(),
          mouthTipKr: String(body.mouthTipKr || "").trim(),
          audioDataUrl: String(body.audioDataUrl || ""),
          attemptNumber: Number(body.attemptNumber) || 1
        });
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/vocab/pronunciation-complete" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const state = await completePronunciationFocusToday({
          userId: String(body.userId || "").trim(),
          completedMode: body.completedMode ? String(body.completedMode).trim() : "day1_listen",
          stage: body.stage ? Number(body.stage) : undefined,
          unitKey: body.unitKey ? String(body.unitKey).trim() : undefined,
          tier: body.tier ? String(body.tier).trim() : undefined,
          words: Array.isArray(body.words) ? body.words : []
        });
        return sendJson(res, 200, { ok: true, ...state });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    // 4-C. Seasonal Bonus Songs APIs (Christmas Carols / Pop Songs + HTTP Range Audio Streaming)
    if (pathname === "/api/songs" && req.method === "GET") {
      try {
        const activeOnly = urlObj.searchParams.get("activeOnly") === "1";
        const songs = await listSeasonalSongs({ activeOnly });
        return sendJson(res, 200, { ok: true, songs });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/songs/audio" && req.method === "GET") {
      try {
        const songId = String(urlObj.searchParams.get("songId") || "").trim();
        const audio = await getSeasonalSongAudio(songId);
        if (!audio || !audio.buffer || audio.buffer.length === 0) {
          return sendJson(res, 404, { ok: false, error: "Audio not found" });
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
              "Content-Range": `bytes */${total}`
            });
            res.end();
            return;
          }
          const chunk = audio.buffer.subarray(start, end + 1);
          res.writeHead(206, {
            ...SECURITY_HEADERS,
            "Content-Type": audio.mimeType || "audio/mpeg",
            "Content-Range": `bytes ${start}-${end}/${total}`,
            "Accept-Ranges": "bytes",
            "Content-Length": chunk.length,
            "Cache-Control": "public, max-age=3600"
          });
          res.end(chunk);
          return;
        }
        res.writeHead(200, {
          ...SECURITY_HEADERS,
          "Content-Type": audio.mimeType || "audio/mpeg",
          "Content-Length": total,
          "Accept-Ranges": "bytes",
          "Cache-Control": "public, max-age=3600"
        });
        res.end(audio.buffer);
        return;
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/songs/analyze" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const analysis = await analyzeSongLyricsWithLLM({
          title: String(body.title || "").trim(),
          rawLyrics: String(body.rawLyrics || body.raw_lyrics || "").trim(),
          track: body.track === "senior" ? "senior" : "junior"
        });
        return sendJson(res, 200, { ok: true, ...analysis });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/songs/save" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req, 18 * 1024 * 1024);
        const song = await saveSeasonalSong(body);
        const songs = await listSeasonalSongs();
        return sendJson(res, 200, { ok: true, song, songs });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/songs/toggle" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const songs = await toggleSeasonalSong({
          songId: body.songId || "",
          isActive: body.isActive,
          seasonKey: body.seasonKey || ""
        });
        return sendJson(res, 200, { ok: true, songs });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/songs/delete" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const songs = await deleteSeasonalSong(body.songId);
        return sendJson(res, 200, { ok: true, songs });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/songs/progress" && req.method === "GET") {
      try {
        const userId = urlObj.searchParams.get("userId") || null;
        const progress = await listStudentSongProgress(userId);
        return sendJson(res, 200, { ok: true, progress });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/songs/progress" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const resData = await updateStudentSongProgress({
          userId: body.userId,
          songId: body.songId,
          week1Done: Boolean(body.week1Done),
          week2Done: Boolean(body.week2Done),
          week3Done: Boolean(body.week3Done),
          week4Done: Boolean(body.week4Done),
          quizScore: Number(body.quizScore) || 0,
          recordingId: body.recordingId || ""
        });
        return sendJson(res, 200, { ok: true, ...resData });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    // 4-D. 10-Stage Storybook Grammar & Daily 5-Minute Gym APIs
    if (pathname === "/api/grammar/state" && req.method === "GET") {
      try {
        const userId = String(urlObj.searchParams.get("userId") || "stu_hajun").trim();
        const bookId = String(urlObj.searchParams.get("bookId") || "").trim();
        const state = await getStudentGrammarState(userId, bookId);
        return sendJson(res, 200, { ok: true, ...state });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/grammar/warmup-complete" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const state = await completeGrammarWarmup({
          userId: String(body.userId || "").trim(),
          weakTags: Array.isArray(body.weakTags) ? body.weakTags : [],
          cleanTags: Array.isArray(body.cleanTags) ? body.cleanTags : [],
          earnedStars: Number(body.earnedStars) || 5
        });
        return sendJson(res, 200, { ok: true, ...state });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/grammar/unit-complete" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const result = await completeGrammarUnit({
          userId: String(body.userId || "").trim(),
          unitId: String(body.unitId || "").trim(),
          firstTryCorrect:
            body.firstTryCorrect !== undefined && body.firstTryCorrect !== null
              ? Number(body.firstTryCorrect)
              : null,
          totalRounds:
            body.totalRounds !== undefined && body.totalRounds !== null
              ? Number(body.totalRounds)
              : null,
          weakTags: Array.isArray(body.weakTags) ? body.weakTags : [],
          earnedStars: Number(body.earnedStars) || 10
        });
        return sendJson(res, 200, { ok: true, ...result });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/grammar/stage-boss-complete" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const result = await completeGrammarStageBoss({
          userId: String(body.userId || "").trim(),
          stage: Number(body.stage) || 1,
          firstTryCorrect: Number(body.firstTryCorrect) || 0,
          totalRounds: Number(body.totalRounds) || 8,
          weakTags: Array.isArray(body.weakTags) ? body.weakTags : [],
          earnedStars: Number(body.earnedStars) || 20
        });
        return sendJson(res, 200, { ok: true, ...result });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/grammar/settings" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const state = await updateStudentGrammarSettings({
          userId: String(body.userId || "").trim(),
          currentStage: Number(body.currentStage) || 1,
          currentUnitId: String(body.currentUnitId || "").trim(),
          resetWeakTags: Boolean(body.resetWeakTags),
          resetTodayLesson: Boolean(body.resetTodayLesson),
          resetCurrentUnitDay: Boolean(body.resetCurrentUnitDay),
          markCurrentUnitMastered: Boolean(body.markCurrentUnitMastered)
        });
        return sendJson(res, 200, { ok: true, ...state });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    // 4-E. Kindergarten Pre-Grammar Phonics & Dolch Sight Words APIs
    if (pathname === "/api/phonics/state" && req.method === "GET") {
      try {
        const userId = String(urlObj.searchParams.get("userId") || "stu_hajun").trim();
        const state = await getStudentPhonicsState(userId);
        return sendJson(res, 200, { ok: true, ...state });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/phonics/session-complete" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const result = await completePhonicsDailySession({
          userId: String(body.userId || "").trim(),
          phonemeResults: Array.isArray(body.phonemeResults) ? body.phonemeResults : [],
          sightWordResults: Array.isArray(body.sightWordResults) ? body.sightWordResults : [],
          earnedStars: Number(body.earnedStars) || 10
        });
        return sendJson(res, 200, { ok: true, ...result });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/phonics/sight-review" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const result = await recordSightWordReview({
          userId: String(body.userId || "").trim(),
          results: Array.isArray(body.results) ? body.results : []
        });
        return sendJson(res, 200, { ok: true, ...result });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/phonics/step-test-submit" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const result = await submitPhonicsStepTest({
          userId: String(body.userId || "").trim(),
          step: body.step !== undefined ? Number(body.step) : undefined,
          bookIdx: body.bookIdx !== undefined ? Number(body.bookIdx) : undefined,
          correctCount: Number(body.correctCount) || 0,
          totalCount: Number(body.totalCount) || 10,
          missedPhonemes: Array.isArray(body.missedPhonemes) ? body.missedPhonemes : [],
          cleanPhonemes: Array.isArray(body.cleanPhonemes) ? body.cleanPhonemes : [],
          missedSightWords: Array.isArray(body.missedSightWords) ? body.missedSightWords : [],
          cleanSightWords: Array.isArray(body.cleanSightWords) ? body.cleanSightWords : []
        });
        return sendJson(res, 200, { ok: true, ...result });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/phonics/settings" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const result = await updateStudentPhonicsSettings({
          userId: String(body.userId || "").trim(),
          trackMode: body.trackMode,
          currentStep: body.currentStep !== undefined ? Number(body.currentStep) : undefined,
          currentBookIdx: body.currentBookIdx !== undefined ? Number(body.currentBookIdx) : undefined,
          syncBook: body.syncBook !== undefined ? Boolean(body.syncBook) : true,
          resetTodayDone: Boolean(body.resetTodayDone),
          resetWeakItems: Boolean(body.resetWeakItems)
        });
        return sendJson(res, 200, { ok: true, ...result });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    // 4-F. Standalone Alphabet A-Z Session Progress APIs
    if (pathname === "/api/alphabet/progress" && req.method === "GET") {
      try {
        const userId = String(urlObj.searchParams.get("userId") || "").trim();
        if (!userId) return sendJson(res, 400, { ok: false, error: "학생 ID가 필요합니다." });
        const progress = await getStudentAlphabetProgress(userId);
        return sendJson(res, 200, { ok: true, progress });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/api/alphabet/progress" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req);
        const progress = await saveStudentAlphabetProgress(body || {});
        return sendJson(res, 200, { ok: true, progress });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    // 5. Teacher SaaS 4th-Week AI Recommended Questions endpoint
    if (pathname === "/api/teacher/questions" && req.method === "POST") {
      const body = await parseJsonBody(req);
      const questions = generateTeacherQuestions({
        studentName: String(body.studentName || "김하준").slice(0, 40),
        bookTitle: String(body.bookTitle || "Popo and the Ocean Friends").slice(0, 120),
        weakPoints: Array.isArray(body.weakPoints) ? body.weakPoints.slice(0, 10) : [],
        strongPoints: Array.isArray(body.strongPoints) ? body.strongPoints.slice(0, 10) : [],
        coreExpressions: Array.isArray(body.coreExpressions) ? body.coreExpressions.slice(0, 8) : []
      });
      return sendJson(res, 200, { questions });
    }

    // 5.2 AI Parent Feedback Message Generator
    if (pathname === "/api/teacher/parent-feedback" && req.method === "POST") {
      const body = await parseJsonBody(req);
      const userId = String(body.userId || "").trim();
      const recs = userId ? await listStudentRecordings(userId) : [];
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
      return sendJson(res, 200, { ok: true, message });
    }

    // 5.5 Student Voice Recordings (list & upload with AI pronunciation feedback)
    if (pathname === "/api/recordings" && req.method === "GET") {
      const userId = urlObj.searchParams.get("userId") || "";
      const recordings = await listStudentRecordings(userId || null);
      return sendJson(res, 200, { ok: true, recordings });
    }

    if (pathname === "/api/recordings" && req.method === "POST") {
      try {
        const body = await parseJsonBody(req, 8 * 1024 * 1024);
        const userId = String(body.userId || "").trim();
        const bookId = String(body.bookId || "").trim();
        const rawAudio = String(body.audioDataUrl || "");
        const audioDataUrl =
          rawAudio.startsWith("data:audio/") || rawAudio.startsWith("data:video/")
            ? rawAudio
            : "";
        if (!userId || !bookId) {
          return sendJson(res, 400, { ok: false, error: "userId and bookId are required." });
        }
        const saved = await saveStudentRecording({
          userId,
          bookId,
          weekNum: Number(body.weekNum) || 1,
          repeatNum: Number(body.repeatNum) || 1,
          transcript: String(body.transcript || ""),
          audioDataUrl,
          expectedText: String(body.expectedText || ""),
          level: String(body.level || "Level 2")
        });
        return sendJson(res, 200, { ok: true, recording: saved });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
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

    // 6. Natural Storyteller TTS endpoint (OpenAI gpt-4o-mini-tts / tts-1-hd when OPENAI_API_KEY is set; 204 otherwise)
    if (pathname === "/api/tts" && req.method === "POST") {
      const apiKey = process.env.OPENAI_API_KEY;
      if (!apiKey) {
        res.writeHead(204, SECURITY_HEADERS);
        res.end();
        return;
      }
      const body = await parseJsonBody(req);
      const rawInputText = String(body.text || "").trim().slice(0, 1500);
      if (!rawInputText) {
        return sendJson(res, 400, { error: "text is required" });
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
      const rawSpeed = Number(body.speed) || (isPopoKo ? 1.02 : 0.90);
      const speed = isPopoKo
        ? Math.min(1.15, Math.max(0.85, rawSpeed))
        : isPhonemeShortA
          ? Math.min(1.0, Math.max(0.75, rawSpeed || 0.82))
          : isSingleWord
            ? 0.85
            : rawSpeed < 0.85
              ? 0.80
              : 0.90;
      const voice = isPopoKo
        ? String(body.voice || "coral")
        : String(body.voice || process.env.OPENAI_TTS_VOICE || "shimmer");
      const crypto = require("node:crypto");
      const rawKey = isPopoKo
        ? `v4_popo_ko|${voice}|${speed.toFixed(2)}|${text}`
        : isPhonemeShortA
          ? `v5_phoneme_short_a|${voice}|${speed.toFixed(2)}`
          : `v4|${voice}|${speed.toFixed(2)}|${text}`;
      const cacheKey = crypto.createHash("sha256").update(rawKey).digest("hex");
      if (!global.__badaTtsCache) global.__badaTtsCache = new Map();
      const cache = global.__badaTtsCache;

      if (cache.has(cacheKey)) {
        res.writeHead(200, {
          ...SECURITY_HEADERS,
          "Content-Type": "audio/mpeg",
          "Cache-Control": "public, max-age=86400"
        });
        res.end(cache.get(cacheKey));
        return;
      }

      // Check permanent PostgreSQL / SQLite TTS cache before calling OpenAI
      const dbAudio = await getCachedTtsAudio(cacheKey);
      if (dbAudio) {
        if (cache.size >= 1200) cache.delete(cache.keys().next().value);
        cache.set(cacheKey, dbAudio);
        res.writeHead(200, {
          ...SECURITY_HEADERS,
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

      let ttsRes = await fetch("https://api.openai.com/v1/audio/speech", {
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

      if (!ttsRes.ok) {
        ttsRes = await fetch("https://api.openai.com/v1/audio/speech", {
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
      }

      if (!ttsRes.ok) {
        res.writeHead(204, SECURITY_HEADERS);
        res.end();
        return;
      }

      const audioBuf = Buffer.from(await ttsRes.arrayBuffer());
      if (cache.size >= 1200) {
        const oldestKey = cache.keys().next().value;
        cache.delete(oldestKey);
      }
      cache.set(cacheKey, audioBuf);
      saveCachedTtsAudio(cacheKey, audioBuf).catch(() => {});

      res.writeHead(200, {
        ...SECURITY_HEADERS,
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

    // Do not serve SPA index.html for missing static assets/API files (prevents CSS/JS MIME errors)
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

    // Fallback to index.html for SPA routes (/student, /student/learn, /student/curriculum, /teacher/*)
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
    sendJson(res, 500, { error: "Internal Server Error" });
  }
});

async function startServer() {
  await initPostgresPoolIfConfigured();
  await cleanupOrphanVocabChunks().catch(() => {});
  const vocabSeedRes = await seedVocabIfEmpty().catch((err) => {
    console.warn("⚠️ [BADA Vocab] 초기 어휘 시드 적재 오류:", err.message);
    return null;
  });
  if (vocabSeedRes) {
    console.log(
      vocabSeedRes.skipped
        ? `📚 [BADA Vocab] 어휘 DB 준비 완료 (기존 시드 유지: ${vocabSeedRes.count ?? "ok"})`
        : `📚 [BADA Vocab] 어휘 DB 자동 시드 완료: ${vocabSeedRes.words}개 단어 / ${vocabSeedRes.units}개 유닛 / ${vocabSeedRes.affixItems}개 접사 (${vocabSeedRes.engine})`
    );
  }
  const songSeedRes = await seedSeasonalSongsIfEmpty().catch((err) => {
    console.warn("⚠️ [BADA Song] 시즌송 시드 적재 오류:", err.message);
    return null;
  });
  if (songSeedRes) {
    console.log(
      songSeedRes.skipped
        ? `🎵 [BADA Song] 시즌송 DB 준비 완료 (기존 곡 유지: ${songSeedRes.count ?? "ok"})`
        : `🎵 [BADA Song] 크리스마스 시즌송 2곡 시드 완료 (${songSeedRes.engine})`
    );
  }
  const phonicsBookSeedRes = await seedPhonicsDecodableBooksIfNeeded().catch((err) => {
    console.warn("⚠️ [BADA Phonics] 파닉스 원서 시드 오류:", err.message);
    return null;
  });
  if (phonicsBookSeedRes) {
    console.log(
      `📖 [BADA Phonics] 파닉스 Decodable Book ${phonicsBookSeedRes.count}권 준비 완료 (${phonicsBookSeedRes.engine})`
    );
  }
  const info = getDbEngineInfo();
  server.listen(PORT, HOST, () => {
    console.log(`🌊 BADA 영어 웹 서비스가 실행되었습니다: http://localhost:${PORT} (DB Engine: ${info.engine.toUpperCase()})`);
  });

  // Automatically upgrade any un-analyzed / fallback-analyzed books in DB using configured external LLM
  // Guarded so booting/redeploying never auto-generates illustrations without explicit opt-in.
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
