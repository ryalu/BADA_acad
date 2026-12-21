/**
 * BADA 영어 Database Layer Facade (PostgreSQL Primary + SQLite Auto-Fallback)
 * Re-exports modularized DB domains and serves scoped bootstrap payloads.
 */

const { analyzeTextWithLLM } = require("./ai-engine");
const connection = require("./db/connection");
const usersMod = require("./db/users");
const academiesMod = require("./db/academies");
const adminMod = require("./db/admin");
const adminQaMod = require("./db/adminQa");
const authMod = require("./db/auth");
const familyMod = require("./db/family");
const booksMod = require("./db/books");
const mediaMod = require("./db/media");
const vocabMod = require("./db/vocab");
const songsMod = require("./db/songs");
const grammarMod = require("./db/grammar");
const phonicsBooksMod = require("./db/phonicsBooks");
const phonicsMod = require("./db/phonics");
const alphabetMod = require("./db/alphabet");
const lifeBasicsMod = require("./db/lifeBasics");
const studyLogsMod = require("./db/studyLogs");
const printOrdersMod = require("./db/printOrders");
const reportsMod = require("./db/reports");
const sightWordsMod = require("./db/sightWords");

const {
  DEFAULT_ACADEMY_ID,
  getPgPool,
  getSqliteDb,
  getActiveDbEngine,
  initPostgresPoolIfConfigured,
  getDbEngineInfo,
  parseJsonField
} = connection;

async function getAllBootstrapData(scope = null) {
  const pgPool = getPgPool();
  const activeDbEngine = getActiveDbEngine();
  const actorType = scope?.actorType || null;
  const actorId = scope?.actorId || null;
  const isSuperAdmin = Boolean(scope?.isSuperAdmin);
  const scopeAcademyId = scope?.academyId
    ? String(scope.academyId).trim()
    : isSuperAdmin
      ? DEFAULT_ACADEMY_ID
      : null;

  if (pgPool) {
    let userRows = [];
    let teacherRows = [];
    if (actorType === "student" && actorId) {
      const usersRes = await pgPool.query(
        "SELECT * FROM users WHERE id = $1 AND deleted_at IS NULL LIMIT 1",
        [actorId]
      );
      userRows = usersRes.rows;
    } else if (actorType === "teacher" && scopeAcademyId) {
      const usersRes = await pgPool.query(
        "SELECT * FROM users WHERE academy_id = $1 AND deleted_at IS NULL ORDER BY age ASC, name ASC",
        [scopeAcademyId]
      );
      const teachersRes = await pgPool.query(
        `SELECT id, name, role, title_label, email, academy_id, is_super_admin, created_at
         FROM teachers
         WHERE academy_id = $1
         ORDER BY CASE WHEN role = 'director' THEN 0 ELSE 1 END, created_at ASC`,
        [scopeAcademyId]
      );
      userRows = usersRes.rows;
      teacherRows = teachersRes.rows;
    }

    const familyBookAcademies =
      actorType === "student" && scope?.family?.isUnlocked && Array.isArray(scope.familyAcademyIds)
        ? scope.familyAcademyIds.filter(Boolean)
        : [];
    const allowedBookAcademies = Array.from(
      new Set([...(scopeAcademyId ? [scopeAcademyId] : []), ...familyBookAcademies])
    );
    const booksRes = allowedBookAcademies.length
      ? await pgPool.query(
          "SELECT * FROM books WHERE visibility IN ('public', 'all_academies') OR academy_id = ANY($1::text[])",
          [allowedBookAcademies]
        )
      : await pgPool.query("SELECT * FROM books WHERE visibility = 'public'");

    const vcRes = await pgPool.query(
      `SELECT text_hash, book_id, vocab_json, chunks_json, core_expressions_json,
              sentence_translations_json, speaking_questions_json, lookup_count, extraction_source,
              last_hit_at,
              (jsonb_array_length(COALESCE(page_illustrations_json, '[]'::jsonb)) > 0) AS has_illustrations,
              (COALESCE(page_illustrations_json, '[]'::jsonb) @> '[{"is_cover":true}]'::jsonb
               OR COALESCE(page_illustrations_json, '[]'::jsonb) @> '[{"page_index":-1}]'::jsonb) AS has_custom_cover,
              (COALESCE(worksheets_json, '{}'::jsonb) ? 'week1') AS has_worksheets
       FROM vocab_chunks`
    );

    const vcMap = new Map(vcRes.rows.map((r) => [r.text_hash, r]));
    const includeSecrets = actorType === "teacher";
    const users = userRows.map((u) => usersMod.formatUserRow(u, { includeSecrets }));
    const teachers = teacherRows.map(usersMod.formatTeacherRow);

    const books = [];
    for (const b of booksRes.rows) {
      const vc = vcMap.get(b.text_hash);
      const learningGoal = b.learning_goal || "story_comprehension";
      const pagesBlueprint = parseJsonField(b.pages_json, []);
      const artDirection = parseJsonField(b.art_direction_json, {});
      const coverVersion = vc?.last_hit_at
        ? String(vc.last_hit_at instanceof Date ? vc.last_hit_at.getTime() : vc.last_hit_at)
        : b.text_hash || "1";
      const normalizedBookMeta = {
        ...b,
        academy_id: b.academy_id || DEFAULT_ACADEMY_ID,
        visibility: b.visibility || "academy_only"
      };

      if (!vc || booksMod.needsReanalysis(vc)) {
        const refreshed = analyzeTextWithLLM(b.full_text, b.level);
        await pgPool.query(
          `INSERT INTO vocab_chunks (
             text_hash, book_id, raw_text, vocab_json, chunks_json, core_expressions_json,
             sentence_translations_json, speaking_questions_json, lookup_count, extraction_source
           ) VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb, $7::jsonb, $8::jsonb, 1, 'AUTO_BACKFILL')
           ON CONFLICT (text_hash) DO UPDATE SET
             vocab_json = EXCLUDED.vocab_json,
             chunks_json = EXCLUDED.chunks_json,
             core_expressions_json = EXCLUDED.core_expressions_json,
             sentence_translations_json = CASE
               WHEN jsonb_array_length(vocab_chunks.sentence_translations_json) = 0 THEN EXCLUDED.sentence_translations_json
               ELSE vocab_chunks.sentence_translations_json
             END,
             speaking_questions_json = CASE
               WHEN jsonb_array_length(vocab_chunks.speaking_questions_json) = 0 THEN EXCLUDED.speaking_questions_json
               ELSE vocab_chunks.speaking_questions_json
             END`,
          [
            b.text_hash,
            b.id,
            b.full_text.trim(),
            JSON.stringify(refreshed.vocab),
            JSON.stringify(refreshed.chunks),
            JSON.stringify(refreshed.core_expressions),
            JSON.stringify(refreshed.sentence_translations),
            JSON.stringify(refreshed.speaking_questions)
          ]
        );
        const existingSt = vc ? parseJsonField(vc.sentence_translations_json, []) : [];
        const existingSq = vc ? parseJsonField(vc.speaking_questions_json, []) : [];
        books.push({
          ...normalizedBookMeta,
          learning_goal: learningGoal,
          pages: pagesBlueprint,
          art_direction: artDirection,
          cover_version: coverVersion,
          vocab: refreshed.vocab,
          chunks: refreshed.chunks,
          core_expressions: refreshed.core_expressions,
          sentence_translations: existingSt.length ? existingSt : refreshed.sentence_translations,
          speaking_questions: existingSq.length ? existingSq : refreshed.speaking_questions,
          has_illustrations: Boolean(vc?.has_illustrations),
          has_custom_cover: Boolean(vc?.has_custom_cover),
          has_worksheets: Boolean(vc?.has_worksheets),
          lookup_count: vc ? vc.lookup_count : 1
        });
      } else {
        books.push({
          ...normalizedBookMeta,
          learning_goal: learningGoal,
          pages: pagesBlueprint,
          art_direction: artDirection,
          cover_version: coverVersion,
          vocab: parseJsonField(vc.vocab_json),
          chunks: parseJsonField(vc.chunks_json),
          core_expressions: parseJsonField(vc.core_expressions_json),
          sentence_translations: parseJsonField(vc.sentence_translations_json),
          speaking_questions: parseJsonField(vc.speaking_questions_json),
          has_illustrations: Boolean(vc.has_illustrations),
          has_custom_cover: Boolean(vc.has_custom_cover),
          has_worksheets: Boolean(vc.has_worksheets),
          lookup_count: vc.lookup_count || 1
        });
      }
    }

    const phonicsRes = await pgPool.query("SELECT * FROM phonics_curriculum ORDER BY sort_order ASC");
    const phonicsCurriculum = phonicsRes.rows.map((r) => ({
      id: r.id,
      level_label: r.level_label,
      title_kr: r.title_kr,
      desc_kr: r.desc_kr,
      sort_order: Number(r.sort_order) || 1,
      phonics_words: parseJsonField(r.phonics_words_json, []),
      basic_words: parseJsonField(r.basic_words_json, [])
    }));

    const seasonalSongs = await songsMod
      .listSeasonalSongs({ academyId: scopeAcademyId, isSuperAdmin })
      .catch(() => []);
    return { users, teachers, books, phonicsCurriculum, seasonalSongs, dbEngine: activeDbEngine };
  }

  const sqliteDb = getSqliteDb();
  let userRows = [];
  let teacherRows = [];
  if (actorType === "student" && actorId) {
    userRows = sqliteDb
      .prepare("SELECT * FROM users WHERE id = ? AND deleted_at IS NULL LIMIT 1")
      .all(actorId);
  } else if (actorType === "teacher" && scopeAcademyId) {
    userRows = sqliteDb
      .prepare("SELECT * FROM users WHERE academy_id = ? AND deleted_at IS NULL ORDER BY age ASC, name ASC")
      .all(scopeAcademyId);
    teacherRows = sqliteDb
      .prepare(
        `SELECT id, name, role, title_label, email, academy_id, is_super_admin, created_at
         FROM teachers
         WHERE academy_id = ?
         ORDER BY CASE WHEN role = 'director' THEN 0 ELSE 1 END, created_at ASC`
      )
      .all(scopeAcademyId);
  }
  const includeSecrets = actorType === "teacher";
  const users = userRows.map((u) => usersMod.formatUserRow(u, { includeSecrets }));
  const teachers = teacherRows.map(usersMod.formatTeacherRow);

  const vcStmt = sqliteDb.prepare(
    `SELECT text_hash, book_id, vocab_json, chunks_json, core_expressions_json,
            sentence_translations_json, speaking_questions_json, lookup_count, extraction_source,
            last_hit_at,
            (length(COALESCE(page_illustrations_json, '')) > 10) AS has_illustrations,
            (instr(COALESCE(page_illustrations_json, ''), '"is_cover":true') > 0
             OR instr(COALESCE(page_illustrations_json, ''), '"is_cover": true') > 0
             OR instr(COALESCE(page_illustrations_json, ''), '"page_index":-1') > 0) AS has_custom_cover,
            (instr(COALESCE(worksheets_json, ''), '"week1"') > 0) AS has_worksheets
     FROM vocab_chunks WHERE text_hash = ?`
  );

  const familyBookAcademiesSqlite =
    actorType === "student" && scope?.family?.isUnlocked && Array.isArray(scope.familyAcademyIds)
      ? scope.familyAcademyIds.filter(Boolean)
      : [];
  const allowedBookAcademiesSqlite = Array.from(
    new Set([...(scopeAcademyId ? [scopeAcademyId] : []), ...familyBookAcademiesSqlite])
  );
  const bookRows = allowedBookAcademiesSqlite.length
    ? sqliteDb
        .prepare(
          `SELECT * FROM books WHERE visibility IN ('public', 'all_academies') OR academy_id IN (${allowedBookAcademiesSqlite
            .map(() => "?")
            .join(",")})`
        )
        .all(...allowedBookAcademiesSqlite)
    : sqliteDb.prepare("SELECT * FROM books WHERE visibility = 'public'").all();

  const books = bookRows.map((b) => {
    const vc = vcStmt.get(b.text_hash);
    const learningGoal = b.learning_goal || "story_comprehension";
    const pagesBlueprint = parseJsonField(b.pages_json, []);
    const artDirection = parseJsonField(b.art_direction_json, {});
    const coverVersion = vc?.last_hit_at ? String(vc.last_hit_at) : b.text_hash || "1";
    const normalizedBookMeta = {
      ...b,
      academy_id: b.academy_id || DEFAULT_ACADEMY_ID,
      visibility: b.visibility || "academy_only"
    };

    if (!vc || booksMod.needsReanalysis(vc)) {
      const upgraded = booksMod.getOrExtractVocabAndChunksSqlite(
        b.full_text,
        b.level,
        b.id,
        true,
        "",
        null,
        b.text_hash
      );
      return {
        ...normalizedBookMeta,
        learning_goal: learningGoal,
        pages: pagesBlueprint,
        art_direction: artDirection,
        cover_version: coverVersion,
        vocab: upgraded.vocab,
        chunks: upgraded.chunks,
        core_expressions: upgraded.core_expressions,
        sentence_translations: upgraded.sentence_translations,
        speaking_questions: upgraded.speaking_questions,
        has_illustrations: Boolean(vc?.has_illustrations),
        has_custom_cover: Boolean(vc?.has_custom_cover),
        has_worksheets: Boolean(vc?.has_worksheets),
        lookup_count: upgraded.lookup_count || 1
      };
    }
    return {
      ...normalizedBookMeta,
      learning_goal: learningGoal,
      pages: pagesBlueprint,
      art_direction: artDirection,
      cover_version: coverVersion,
      vocab: parseJsonField(vc.vocab_json),
      chunks: parseJsonField(vc.chunks_json),
      core_expressions: parseJsonField(vc.core_expressions_json),
      sentence_translations: parseJsonField(vc.sentence_translations_json),
      speaking_questions: parseJsonField(vc.speaking_questions_json),
      has_illustrations: Boolean(vc.has_illustrations),
      has_custom_cover: Boolean(vc.has_custom_cover),
      has_worksheets: Boolean(vc.has_worksheets),
      lookup_count: vc.lookup_count || 1
    };
  });

  const phonicsCurriculum = sqliteDb
    .prepare("SELECT * FROM phonics_curriculum ORDER BY sort_order ASC")
    .all()
    .map((r) => ({
      id: r.id,
      level_label: r.level_label,
      title_kr: r.title_kr,
      desc_kr: r.desc_kr,
      sort_order: Number(r.sort_order) || 1,
      phonics_words: parseJsonField(r.phonics_words_json, []),
      basic_words: parseJsonField(r.basic_words_json, [])
    }));

  const seasonalSongs = await songsMod
    .listSeasonalSongs({ academyId: scopeAcademyId, isSuperAdmin })
    .catch(() => []);
  return { users, teachers, books, phonicsCurriculum, seasonalSongs, dbEngine: activeDbEngine };
}

module.exports = {
  db: getSqliteDb(),
  DEFAULT_ACADEMY_ID,
  initPostgresPoolIfConfigured,
  getDbEngineInfo,
  parseJsonField,
  getAllBootstrapData,
  // Auth & sessions
  hashSessionToken: authMod.hashSessionToken,
  isEmailTaken: authMod.isEmailTaken,
  createSession: authMod.createSession,
  revokeSession: authMod.revokeSession,
  revokeSessionsForActor: authMod.revokeSessionsForActor,
  setSessionActiveProfile: authMod.setSessionActiveProfile,
  setSessionParentUnlocked: authMod.setSessionParentUnlocked,
  setSessionImpersonation: authMod.setSessionImpersonation,
  QA_ROLES: adminQaMod.QA_ROLES,
  ensureQaSandboxAccounts: adminQaMod.ensureQaSandboxAccounts,
  applyQaStateJump: adminQaMod.applyQaStateJump,
  resetQaSandboxData: adminQaMod.resetQaSandboxData,
  getSessionContext: authMod.getSessionContext,
  verifyEmailLogin: authMod.verifyEmailLogin,
  verifyAcademyStudentPinLogin: authMod.verifyAcademyStudentPinLogin,
  registerPersonalStudent: authMod.registerPersonalStudent,
  applyAcademy: authMod.applyAcademy,
  updatePersonalSelfSettings: authMod.updatePersonalSelfSettings,
  changeOwnPassword: authMod.changeOwnPassword,
  detachStudentFromAcademy: authMod.detachStudentFromAcademy,
  deletePersonalAccount: authMod.deletePersonalAccount,
  adminResetPassword: authMod.adminResetPassword,
  // Family Accounts & 1-Time 72h Transfer Codes
  listFamilyProfiles: familyMod.listFamilyProfiles,
  listFamilyPendingJoinRequests: familyMod.listFamilyPendingJoinRequests,
  setupFamilyForPersonalUser: familyMod.setupFamilyForPersonalUser,
  verifyParentUnlock: familyMod.verifyParentUnlock,
  updateFamilySettings: familyMod.updateFamilySettings,
  addFamilyChild: familyMod.addFamilyChild,
  updateFamilyChild: familyMod.updateFamilyChild,
  removeFamilyChild: familyMod.removeFamilyChild,
  issueStudentTransferCode: familyMod.issueStudentTransferCode,
  claimTransferCodeForAcademy: familyMod.claimTransferCodeForAcademy,
  claimTransferCodeForFamily: familyMod.claimTransferCodeForFamily,
  // Academies & visibility
  getAcademyById: academiesMod.getAcademyById,
  getAcademyByJoinCode: academiesMod.getAcademyByJoinCode,
  listAllAcademies: academiesMod.listAllAcademies,
  updateAcademyStatus: academiesMod.updateAcademyStatus,
  updateAcademyAiEnabled: academiesMod.updateAcademyAiEnabled,
  regenerateAcademyJoinCode: academiesMod.regenerateAcademyJoinCode,
  listContentVisibility: academiesMod.listContentVisibility,
  setContentVisibility: academiesMod.setContentVisibility,
  getAllowedVocabTiers: academiesMod.getAllowedVocabTiers,
  setBookVisibility: academiesMod.setBookVisibility,
  setSongVisibility: academiesMod.setSongVisibility,
  getPendingJoinRequestForUser: academiesMod.getPendingJoinRequestForUser,
  createJoinRequest: academiesMod.createJoinRequest,
  cancelJoinRequest: academiesMod.cancelJoinRequest,
  listJoinRequestsForAcademy: academiesMod.listJoinRequestsForAcademy,
  resolveJoinRequest: academiesMod.resolveJoinRequest,
  // Super-Admin monitoring, settings, moderation, transfer & audit
  getPlatformSettings: adminMod.getPlatformSettings,
  setPlatformSetting: adminMod.setPlatformSetting,
  recordAuditLog: adminMod.recordAuditLog,
  listAuditLogs: adminMod.listAuditLogs,
  recordAiUsage: adminMod.recordAiUsage,
  getAdminOverview: adminMod.getAdminOverview,
  listPersonalUsersForAdmin: adminMod.listPersonalUsersForAdmin,
  updatePersonalUserStatus: adminMod.updatePersonalUserStatus,
  deletePersonalUserByAdmin: adminMod.deletePersonalUserByAdmin,
  listStudentsDirectoryForAdmin: adminMod.listStudentsDirectoryForAdmin,
  transferStudentsByAdmin: adminMod.transferStudentsByAdmin,
  createActiveAcademyByAdmin: adminMod.createActiveAcademyByAdmin,
  // Users & teachers
  formatTeacherRow: usersMod.formatTeacherRow,
  formatUserRow: usersMod.formatUserRow,
  getUserRawById: usersMod.getUserRawById,
  getOrExtractVocabAndChunks: booksMod.getOrExtractVocabAndChunks,
  cleanupOrphanVocabChunks: booksMod.cleanupOrphanVocabChunks,
  updateUserProgress: usersMod.updateUserProgress,
  markAgeTrackCompleteToday: usersMod.markAgeTrackCompleteToday,
  verifyStudentPin: usersMod.verifyStudentPin,
  verifyTeacherLogin: usersMod.verifyTeacherLogin,
  createStudent: usersMod.createStudent,
  bulkCreateStudents: usersMod.bulkCreateStudents,
  updateStudentAssignment: usersMod.updateStudentAssignment,
  deleteStudent: usersMod.deleteStudent,
  createTeacher: usersMod.createTeacher,
  updateTeacher: usersMod.updateTeacher,
  deleteTeacher: usersMod.deleteTeacher,
  // Books
  getBookMetaById: booksMod.getBookMetaById,
  createBook: booksMod.createBook,
  updateBook: booksMod.updateBook,
  seedRawBooksFromDiskIfNeeded: booksMod.seedRawBooksFromDiskIfNeeded,
  getBookIllustrations: booksMod.getBookIllustrations,
  getBookCoverBuffer: booksMod.getBookCoverBuffer,
  ensureBookIllustrations: booksMod.ensureBookIllustrations,
  getIllustrationJobStatus: booksMod.getIllustrationJobStatus,
  reanalyzeAllBooksWithLLM: booksMod.reanalyzeAllBooksWithLLM,
  uploadBookIllustration: booksMod.uploadBookIllustration,
  regenerateSingleBookIllustration: booksMod.regenerateSingleBookIllustration,
  savePreparedBookIllustrations: booksMod.savePreparedBookIllustrations,
  getOrCreateBookWorksheets: booksMod.getOrCreateBookWorksheets,
  // Media & TTS cache
  saveStudentRecording: mediaMod.saveStudentRecording,
  listStudentRecordings: mediaMod.listStudentRecordings,
  getAcademyRecordingSummary: mediaMod.getAcademyRecordingSummary,
  markRecordingReviewed: mediaMod.markRecordingReviewed,
  getCachedTtsAudio: mediaMod.getCachedTtsAudio,
  saveCachedTtsAudio: mediaMod.saveCachedTtsAudio,
  // Vocabulary
  syncVocabMasterData: vocabMod.syncVocabMasterData,
  seedVocabIfEmpty: vocabMod.seedVocabIfEmpty,
  getOrInitStudentVocabProgress: vocabMod.getOrInitStudentVocabProgress,
  getStudentVocabState: vocabMod.getStudentVocabState,
  getPublicVocabCatalog: vocabMod.getPublicVocabCatalog,
  filterCatalogByTiers: vocabMod.filterCatalogByTiers,
  getVocabUnitContent: vocabMod.getVocabUnitContent,
  getSpecialVocabDeck: vocabMod.getSpecialVocabDeck,
  buildVocabQuiz: vocabMod.buildVocabQuiz,
  submitVocabAttempt: vocabMod.submitVocabAttempt,
  updateStudentVocabSettings: vocabMod.updateStudentVocabSettings,
  getPronunciationFocusForStudent: vocabMod.getPronunciationFocusForStudent,
  completePronunciationFocusToday: vocabMod.completePronunciationFocusToday,
  // Songs
  getSongMetaById: songsMod.getSongMetaById,
  seedSeasonalSongsIfEmpty: songsMod.seedSeasonalSongsIfEmpty,
  listSeasonalSongs: songsMod.listSeasonalSongs,
  getSeasonalSongAudio: songsMod.getSeasonalSongAudio,
  saveSeasonalSong: songsMod.saveSeasonalSong,
  toggleSeasonalSong: songsMod.toggleSeasonalSong,
  deleteSeasonalSong: songsMod.deleteSeasonalSong,
  listStudentSongProgress: songsMod.listStudentSongProgress,
  updateStudentSongProgress: songsMod.updateStudentSongProgress,
  // Grammar, Phonics & Alphabet
  getOrAnalyzeBookGrammar: grammarMod.getOrAnalyzeBookGrammar,
  getStudentGrammarState: grammarMod.getStudentGrammarState,
  completeGrammarWarmup: grammarMod.completeGrammarWarmup,
  completeGrammarUnit: grammarMod.completeGrammarUnit,
  completeGrammarStageBoss: grammarMod.completeGrammarStageBoss,
  updateStudentGrammarSettings: grammarMod.updateStudentGrammarSettings,
  seedPhonicsDecodableBooksIfNeeded: phonicsBooksMod.seedPhonicsDecodableBooksIfNeeded,
  inferDefaultPhonicsTrack: phonicsMod.inferDefaultPhonicsTrack,
  getOrInitStudentPhonicsProgress: phonicsMod.getOrInitStudentPhonicsProgress,
  getStudentPhonicsState: phonicsMod.getStudentPhonicsState,
  completePhonicsDailySession: phonicsMod.completePhonicsDailySession,
  recordSightWordReview: phonicsMod.recordSightWordReview,
  submitPhonicsStepTest: phonicsMod.submitPhonicsStepTest,
  updateStudentPhonicsSettings: phonicsMod.updateStudentPhonicsSettings,
  getSightWordSessionQueue: phonicsMod.getSightWordSessionQueue,
  completeSightWordDailySession: phonicsMod.completeSightWordDailySession,
  submitSightWordCategoryTest: phonicsMod.submitSightWordCategoryTest,
  getStudentAlphabetProgress: alphabetMod.getStudentAlphabetProgress,
  saveStudentAlphabetProgress: alphabetMod.saveStudentAlphabetProgress,
  getStudentLifeBasicsProgress: lifeBasicsMod.getStudentLifeBasicsProgress,
  recordLifeBasicsCompletion: lifeBasicsMod.recordLifeBasicsCompletion,
  recordLifeBasicsLesson: lifeBasicsMod.recordLifeBasicsLesson,
  // Daily study logs
  recordStudyLog: studyLogsMod.recordStudyLog,
  recordAlphabetTraceLog: studyLogsMod.recordAlphabetTraceLog,
  resolveVocabWordLabels: studyLogsMod.resolveVocabWordLabels,
  listStudentStudyLogs: studyLogsMod.listStudentStudyLogs,
  getAcademyStudyLogSummary: studyLogsMod.getAcademyStudyLogSummary,
  // Integrated bundle print & binding orders
  createPrintOrder: printOrdersMod.createPrintOrder,
  listPrintOrdersForScope: printOrdersMod.listPrintOrdersForScope,
  cancelPrintOrderByRequester: printOrdersMod.cancelPrintOrderByRequester,
  updatePrintOrderStatusAdmin: printOrdersMod.updatePrintOrderStatusAdmin,
  // Structured learning reports & parent mobile share links
  getStudentReport: reportsMod.getStudentReport,
  listStudentReportHistory: reportsMod.listStudentReportHistory,
  upsertStudentReport: reportsMod.upsertStudentReport,
  listAcademyReportStatuses: reportsMod.listAcademyReportStatuses,
  getPublicReportByToken: reportsMod.getPublicReportByToken,
  // Full 315 Dolch Sight Words master bank
  seedDolchSightWordsIfEmpty: sightWordsMod.seedDolchSightWordsIfEmpty,
  getDolchSightWordSummary: sightWordsMod.getDolchSightWordSummary,
  listDolchSightWords: sightWordsMod.listDolchSightWords
};
