/**
 * Kindergarten Pre-Grammar Phonics (Steps 1~4), 47 Dolch Core/Pre-K Sight Words
 * with Leitner Spaced Repetition, and Adaptive End-of-Book Step Mastery Progression.
 * Dual-engine: PostgreSQL primary + SQLite auto-fallback.
 */

const fs = require("node:fs");
const path = require("node:path");
const {
  getPgPool,
  getSqliteDb,
  parseJsonField,
  getKstTodayDateString
} = require("./connection");
const usersMod = require("./users");
const sightWordsMod = require("./sightWords");

const DATA_PATH = path.join(__dirname, "..", "data", "phonics_decodable_books.json");

let cachedCurriculum = null;
function getCurriculumData() {
  if (!cachedCurriculum) {
    cachedCurriculum = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
  }
  return cachedCurriculum;
}

let cachedCanonicalMap = null;
function getCanonicalSightMap() {
  if (!cachedCanonicalMap) {
    cachedCanonicalMap = new Map();
    for (const w of getCurriculumData().sight_words || []) {
      const clean = String(w.word || "").trim();
      if (clean) cachedCanonicalMap.set(clean.toLowerCase(), clean);
    }
    try {
      const master = sightWordsMod.loadDolchMaster();
      for (const w of master.words || []) {
        const clean = String(w.word || "").trim();
        if (clean) cachedCanonicalMap.set(clean.toLowerCase(), clean);
      }
    } catch (_) {
      // ignore
    }
  }
  return cachedCanonicalMap;
}

function canonicalSightKey(rawWord) {
  const clean = String(rawWord || "").trim();
  if (!clean) return "";
  const lower = clean.toLowerCase();
  return getCanonicalSightMap().get(lower) || lower;
}

function normalizeTrackMode(rawMode) {
  if (rawMode === "phonics" || rawMode === "sight_words" || rawMode === "grammar") {
    return rawMode;
  }
  return "grammar";
}

function getPairedBookId(step, bookIdx) {
  const s = Math.min(4, Math.max(1, Number(step) || 1));
  const b = Math.min(3, Math.max(1, Number(bookIdx) || 1));
  return `ph_s${s}_b${b}`;
}

function inferDefaultPhonicsTrack(user) {
  const bookId = String(user?.current_book_id || "").trim();
  const m = /^ph_s([1-4])_b([1-3])$/.exec(bookId);
  if (m) {
    return {
      trackMode: "phonics",
      step: Number(m[1]),
      bookIdx: Number(m[2])
    };
  }
  const age = Number(user?.age) || 8;
  const grade = String(user?.grade_label || "");
  const level = String(user?.level || "");
  if (
    age <= 7 ||
    /유치|7세|6세|미취학/.test(grade) ||
    /^Pre/i.test(level)
  ) {
    return { trackMode: "phonics", step: 1, bookIdx: 1 };
  }
  return { trackMode: "grammar", step: 1, bookIdx: 1 };
}

function formatPhonicsProgressRow(row) {
  if (!row) return null;
  return {
    user_id: row.user_id,
    track_mode: normalizeTrackMode(row.track_mode),
    current_step: Math.min(4, Math.max(1, Number(row.current_step) || 1)),
    current_book_idx: Math.min(3, Math.max(1, Number(row.current_book_idx) || 1)),
    completed_books: parseJsonField(row.completed_books_json, []),
    phoneme_mastery: parseJsonField(row.phoneme_mastery_json, {}),
    sight_word_mastery: parseJsonField(row.sight_word_mastery_json, {}),
    daily_session_count: Number(row.daily_session_count) || 0,
    daily_done_date: row.daily_done_date || null,
    weak_phonemes: parseJsonField(row.weak_phonemes_json, []),
    weak_sight_words: parseJsonField(row.weak_sight_words_json, []),
    step_test_history: parseJsonField(row.step_test_history_json, []),
    step_passed: parseJsonField(row.step_passed_json, {}),
    graduated_to_grammar: Boolean(row.graduated_to_grammar),
    total_stars: Number(row.total_stars) || 0,
    updated_at: row.updated_at
  };
}

function daysBetweenKst(dateA, dateB) {
  if (!dateA || !dateB) return 999;
  const parseYmd = (s) => {
    const [y, m, d] = String(s).split("-").map(Number);
    if (!y || !m || !d) return NaN;
    return Date.UTC(y, m - 1, d);
  };
  const msA = parseYmd(dateA);
  const msB = parseYmd(dateB);
  if (!Number.isFinite(msA) || !Number.isFinite(msB)) return 999;
  return Math.max(0, Math.floor((msB - msA) / 86400000));
}

function computeDolchSummary(allDolchWords, mastery, stepPassed) {
  const m = mastery || {};
  const sp = stepPassed || {};
  const catOrder = sightWordsMod.DOLCH_CATEGORY_ORDER;
  const byCat = new Map();
  for (const w of allDolchWords || []) {
    const key = w.category;
    if (!byCat.has(key)) byCat.set(key, []);
    byCat.get(key).push(w);
  }

  let total = 0;
  let masteredCount = 0;
  let practicingCount = 0;
  let passedCategoryCount = 0;

  const categories = catOrder.map((cat) => {
    const list = byCat.get(cat.key) || [];
    let cMastered = 0;
    let cPracticing = 0;
    let cSeen = 0;
    for (const w of list) {
      const rec = m[w.word] || m[w.word_lower];
      const box = Number(rec?.box) || 0;
      const seen = Number(rec?.seen) || 0;
      if (seen > 0) cSeen += 1;
      if (box >= 2) cMastered += 1;
      else if (seen > 0) cPracticing += 1;
    }
    const recPass = sp[`dolch_${cat.key}`];
    const passed = Boolean(recPass?.passed) || (list.length > 0 && cMastered >= list.length);
    if (passed) passedCategoryCount += 1;
    total += list.length;
    masteredCount += cMastered;
    practicingCount += cPracticing;

    return {
      key: cat.key,
      labelKr: cat.labelKr,
      shortLabelKr: cat.shortLabelKr,
      tierOrder: cat.tierOrder,
      total: list.length,
      masteredCount: cMastered,
      practicingCount: cPracticing,
      seenCount: cSeen,
      unseenCount: Math.max(0, list.length - cMastered - cPracticing),
      passed,
      bestScore: Number(recPass?.best_score) || 0,
      passedAt: recPass?.passed_at || null
    };
  });

  const firstUnpassed = categories.find((c) => !c.passed);
  const overrideCat = typeof sp._sight_current_category === "string" ? sp._sight_current_category : "";
  const validOverride = categories.find((c) => c.key === overrideCat && !c.passed);
  const currentCategory = validOverride
    ? validOverride.key
    : firstUnpassed
      ? firstUnpassed.key
      : "nouns";
  const allMastered = categories.length > 0 && categories.every((c) => c.passed);

  return {
    total,
    masteredCount,
    practicingCount,
    unseenCount: Math.max(0, total - masteredCount - practicingCount),
    masteredPct: Math.round((masteredCount / Math.max(1, total)) * 100),
    passedCategoryCount,
    totalCategories: categories.length,
    currentCategory,
    allMastered,
    categories
  };
}

function buildDolchCategoryQueue(progress, todayKst, allDolchWords, dolchSummary, categoryOverride = "") {
  const catOrder = sightWordsMod.DOLCH_CATEGORY_ORDER;
  const activeCatKey = categoryOverride || dolchSummary.currentCategory || "pre_k";
  const activeIdx = Math.max(
    0,
    catOrder.findIndex((c) => c.key === activeCatKey)
  );
  const activeWords = allDolchWords.filter((w) => w.category === activeCatKey);
  const unlockedKeys = new Set(catOrder.slice(0, activeIdx + 1).map((c) => c.key));
  const unlockedWords = allDolchWords.filter((w) => unlockedKeys.has(w.category));

  const mastery = progress?.sight_word_mastery || {};
  const weakSet = new Set(
    (progress?.weak_sight_words || []).map((w) => String(w).toLowerCase())
  );

  const picked = [];
  const seenLower = new Set();

  const pushDolchWord = (w, queueRole) => {
    const lower = String(w.word || "").toLowerCase();
    if (!lower || seenLower.has(lower)) return;
    seenLower.add(lower);
    const rec = mastery[w.word] || mastery[lower] || {
      box: 0,
      seen: 0,
      correct: 0,
      wrong: 0,
      streak: 0,
      fast_hits: 0,
      last_date: null
    };
    picked.push({
      id: w.id,
      word: w.word,
      step: w.phonics_step || 0,
      isBookCore: Boolean(w.phonics_step),
      dolchGroup: w.category_label_kr,
      category: w.category,
      categoryLabelKr: w.category_label_kr,
      meaningKr: w.meaning_kr,
      shortMeaningKr: w.short_meaning_kr,
      isHeartWord: Boolean(w.is_heart_word),
      heartPart: w.heart_part || "",
      heartTipKr: w.heart_tip_kr || "",
      exampleEn: w.example_en || "",
      exampleKr: w.example_kr || "",
      imageUrl: w.image_url || null,
      box: Number(rec.box) || 0,
      seen: Number(rec.seen) || 0,
      correct: Number(rec.correct) || 0,
      wrong: Number(rec.wrong) || 0,
      streak: Number(rec.streak) || 0,
      fast_hits: Number(rec.fast_hits) || 0,
      last_date: rec.last_date || null,
      queueRole
    });
  };

  // Priority 1: Weak words in unlocked categories (up to 3)
  for (const w of unlockedWords) {
    if (picked.length >= 3) break;
    const rec = mastery[w.word] || mastery[w.word_lower];
    if (weakSet.has(w.word_lower) || (rec && Number(rec.seen) > 0 && Number(rec.box) === 0)) {
      pushDolchWord(w, "weak");
    }
  }

  // Priority 2: Leitner due review words in active category (up to 3)
  for (const w of activeWords) {
    if (picked.length >= 5) break;
    const rec = mastery[w.word] || mastery[w.word_lower];
    if (!rec || Number(rec.seen) <= 0) continue;
    const box = Number(rec.box) || 0;
    const ageDays = daysBetweenKst(rec.last_date, todayKst);
    const due =
      (box === 1 && ageDays >= 1) ||
      (box === 2 && ageDays >= 3) ||
      (box >= 3 && ageDays >= 7);
    if (due) {
      pushDolchWord(w, "review");
    }
  }

  // Priority 3: Unseen words in active category (up to 4 new per session)
  let newAdded = 0;
  for (const w of activeWords) {
    if (picked.length >= 8 || newAdded >= 4) break;
    const rec = mastery[w.word] || mastery[w.word_lower];
    if (!rec || Number(rec.seen) <= 0) {
      pushDolchWord(w, "new");
      newAdded += 1;
    }
  }

  // Priority 4: Fill to 8 from active category (lowest box, oldest last_date)
  if (picked.length < 8) {
    const restSorted = [...activeWords].sort((a, b) => {
      const recA = mastery[a.word] || mastery[a.word_lower] || {};
      const recB = mastery[b.word] || mastery[b.word_lower] || {};
      if ((Number(recA.box) || 0) !== (Number(recB.box) || 0)) {
        return (Number(recA.box) || 0) - (Number(recB.box) || 0);
      }
      return String(recA.last_date || "").localeCompare(String(recB.last_date || ""));
    });
    for (const w of restSorted) {
      if (picked.length >= 8) break;
      pushDolchWord(w, "practice");
    }
  }

  return picked;
}

function buildDailySightWordQueue(progress, todayKst, allDolchWords = [], dolchSummary = null, categoryOverride = "") {
  if (progress?.track_mode === "sight_words" || categoryOverride) {
    if (allDolchWords.length > 0 && dolchSummary) {
      return buildDolchCategoryQueue(progress, todayKst, allDolchWords, dolchSummary, categoryOverride);
    }
  }

  const data = getCurriculumData();
  const currentStep = Math.min(4, Math.max(1, Number(progress?.current_step) || 1));
  const mastery = progress?.sight_word_mastery || {};
  const weakSet = new Set(
    (progress?.weak_sight_words || []).map((w) => String(w).toLowerCase())
  );
  const dolchByLower = new Map();
  for (const dw of allDolchWords || []) {
    dolchByLower.set(String(dw.word || "").toLowerCase(), dw);
  }

  const eligible = data.sight_words.filter((w) => w.step <= currentStep);
  const picked = [];
  const seenLower = new Set();

  const pushWord = (meta, queueRole) => {
    const lower = meta.word.toLowerCase();
    if (seenLower.has(lower)) return;
    seenLower.add(lower);
    const dw = dolchByLower.get(lower);
    const rec = mastery[meta.word] || mastery[lower] || {
      box: 0,
      seen: 0,
      correct: 0,
      wrong: 0,
      streak: 0,
      fast_hits: 0,
      last_date: null
    };
    picked.push({
      ...meta,
      id: dw?.id,
      category: dw?.category,
      categoryLabelKr: dw?.category_label_kr,
      isHeartWord: Boolean(dw?.is_heart_word),
      heartPart: dw?.heart_part || "",
      heartTipKr: dw?.heart_tip_kr || "",
      imageUrl: meta.imageUrl || dw?.image_url || null,
      box: Number(rec.box) || 0,
      seen: Number(rec.seen) || 0,
      correct: Number(rec.correct) || 0,
      wrong: Number(rec.wrong) || 0,
      streak: Number(rec.streak) || 0,
      fast_hits: Number(rec.fast_hits) || 0,
      last_date: rec.last_date || null,
      queueRole
    });
  };

  // Priority 1: Weak sight words or missed (box === 0 and already seen)
  for (const w of eligible) {
    if (picked.length >= 4) break;
    const rec = mastery[w.word] || mastery[w.word.toLowerCase()];
    if (weakSet.has(w.word.toLowerCase()) || (rec && Number(rec.seen) > 0 && Number(rec.box) === 0)) {
      pushWord(w, "weak");
    }
  }

  // Priority 2: Due Leitner review items (box 1: 1d+, box 2: 3d+, box 3: 7d+)
  for (const w of eligible) {
    if (picked.length >= 6) break;
    const rec = mastery[w.word] || mastery[w.word.toLowerCase()];
    if (!rec || Number(rec.seen) <= 0) continue;
    const box = Number(rec.box) || 0;
    const ageDays = daysBetweenKst(rec.last_date, todayKst);
    const due =
      (box === 1 && ageDays >= 1) ||
      (box === 2 && ageDays >= 3) ||
      (box >= 3 && ageDays >= 7);
    if (due) {
      pushWord(w, "review");
    }
  }

  // Priority 3: Unseen words (up to 3 new words/day; Book-locked core words STRICTLY first!)
  const unseenSorted = eligible
    .filter((w) => {
      const rec = mastery[w.word] || mastery[w.word.toLowerCase()];
      return !rec || Number(rec.seen) <= 0;
    })
    .sort((a, b) => {
      if (a.isBookCore !== b.isBookCore) return a.isBookCore ? -1 : 1;
      if (a.step !== b.step) return b.step - a.step; // focus current step core first
      return 0;
    });

  let newAdded = 0;
  for (const w of unseenSorted) {
    if (picked.length >= 8 || newAdded >= 3) break;
    pushWord(w, "new");
    newAdded += 1;
  }

  // Priority 4: Cumulative review fill so the daily session always has 5-7 fun words
  if (picked.length < 5) {
    const restSorted = [...eligible].sort((a, b) => {
      const recA = mastery[a.word] || mastery[a.word.toLowerCase()] || {};
      const recB = mastery[b.word] || mastery[b.word.toLowerCase()] || {};
      if ((Number(recA.box) || 0) !== (Number(recB.box) || 0)) {
        return (Number(recA.box) || 0) - (Number(recB.box) || 0);
      }
      if (a.isBookCore !== b.isBookCore) return a.isBookCore ? -1 : 1;
      return String(recA.last_date || "").localeCompare(String(recB.last_date || ""));
    });
    for (const w of restSorted) {
      if (picked.length >= 6) break;
      pushWord(w, "practice");
    }
  }

  return picked;
}

async function getUserRowById(userId) {
  const pgPool = getPgPool();
  if (pgPool) {
    const { rows } = await pgPool.query("SELECT * FROM users WHERE id = $1 LIMIT 1", [userId]);
    return rows[0] || null;
  }
  return getSqliteDb().prepare("SELECT * FROM users WHERE id = ? LIMIT 1").get(userId) || null;
}

async function getOrInitStudentPhonicsProgress(userId) {
  const cleanUid = String(userId || "").trim();
  if (!cleanUid) throw new Error("userId is required.");

  const pgPool = getPgPool();
  if (pgPool) {
    const ex = await pgPool.query(
      "SELECT * FROM student_phonics_progress WHERE user_id = $1 LIMIT 1",
      [cleanUid]
    );
    if (ex.rows.length > 0) {
      return formatPhonicsProgressRow(ex.rows[0]);
    }
    const uRow = await getUserRowById(cleanUid);
    if (!uRow) throw new Error("학생을 찾을 수 없습니다.");
    const def = inferDefaultPhonicsTrack(uRow);
    await pgPool.query(
      `INSERT INTO student_phonics_progress (
         user_id, track_mode, current_step, current_book_idx,
         completed_books_json, phoneme_mastery_json, sight_word_mastery_json,
         daily_session_count, weak_phonemes_json, weak_sight_words_json,
         step_test_history_json, step_passed_json, graduated_to_grammar, total_stars
       ) VALUES ($1, $2, $3, $4, '[]'::jsonb, '{}'::jsonb, '{}'::jsonb, 0, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, '{}'::jsonb, FALSE, 0)
       ON CONFLICT (user_id) DO NOTHING`,
      [cleanUid, def.trackMode, def.step, def.bookIdx]
    );
    const { rows } = await pgPool.query(
      "SELECT * FROM student_phonics_progress WHERE user_id = $1 LIMIT 1",
      [cleanUid]
    );
    return formatPhonicsProgressRow(rows[0]);
  }

  const sqliteDb = getSqliteDb();
  const ex = sqliteDb
    .prepare("SELECT * FROM student_phonics_progress WHERE user_id = ? LIMIT 1")
    .get(cleanUid);
  if (ex) {
    return formatPhonicsProgressRow(ex);
  }
  const uRow = await getUserRowById(cleanUid);
  if (!uRow) throw new Error("학생을 찾을 수 없습니다.");
  const def = inferDefaultPhonicsTrack(uRow);
  const now = new Date().toISOString();
  sqliteDb
    .prepare(
      `INSERT OR IGNORE INTO student_phonics_progress (
         user_id, track_mode, current_step, current_book_idx,
         completed_books_json, phoneme_mastery_json, sight_word_mastery_json,
         daily_session_count, daily_done_date, weak_phonemes_json, weak_sight_words_json,
         step_test_history_json, step_passed_json, graduated_to_grammar, total_stars, updated_at
       ) VALUES (?, ?, ?, ?, '[]', '{}', '{}', 0, NULL, '[]', '[]', '[]', '{}', 0, 0, ?)`
    )
    .run(cleanUid, def.trackMode, def.step, def.bookIdx, now);

  const created = sqliteDb
    .prepare("SELECT * FROM student_phonics_progress WHERE user_id = ? LIMIT 1")
    .get(cleanUid);
  return formatPhonicsProgressRow(created);
}

async function getStudentPhonicsState(userId) {
  const cleanUid = String(userId || "").trim();
  const progress = await getOrInitStudentPhonicsProgress(cleanUid);
  const uRow = await getUserRowById(cleanUid);
  const formattedUser = uRow ? usersMod.formatUserRow(uRow) : null;
  const todayKst = getKstTodayDateString();
  const data = getCurriculumData();

  const mastery = progress.sight_word_mastery || {};
  let masteredCount = 0;
  let practicingCount = 0;
  for (const sw of data.sight_words) {
    const rec = mastery[sw.word] || mastery[sw.word.toLowerCase()];
    const box = Number(rec?.box) || 0;
    const seen = Number(rec?.seen) || 0;
    if (box >= 2) masteredCount += 1;
    else if (seen > 0) practicingCount += 1;
  }

  const pairedBookId = getPairedBookId(progress.current_step, progress.current_book_idx);
  const totalSightWords = data.sight_words.length;
  const allDolchWords = await sightWordsMod.getAllDolchWordsCached();
  const dolchSummary = computeDolchSummary(allDolchWords, mastery, progress.step_passed);
  const dailySightWordQueue = buildDailySightWordQueue(progress, todayKst, allDolchWords, dolchSummary);

  let pairedBookProgressPct = 0;
  let pairedBookCompleted = progress.completed_books.includes(pairedBookId);
  if (formattedUser) {
    if (formattedUser.completed_books.includes(pairedBookId)) {
      pairedBookProgressPct = 100;
      pairedBookCompleted = true;
    } else if (formattedUser.current_book_id === pairedBookId) {
      const avg =
        ((formattedUser.progress_w1 || 0) +
          (formattedUser.progress_w2 || 0) +
          (formattedUser.progress_w3 || 0) +
          (formattedUser.progress_w4 || 0)) /
        4;
      pairedBookProgressPct = Math.round(avg);
    }
  }

  return {
    progress,
    todayKst,
    dailyDoneToday: progress.daily_done_date === todayKst,
    dailySightWordQueue,
    pairedBookId,
    pairedBookProgressPct,
    pairedBookCompleted,
    summary: {
      masteredCount,
      practicingCount,
      unseenCount: Math.max(0, totalSightWords - masteredCount - practicingCount),
      totalSightWords,
      masteredPct: Math.round((masteredCount / Math.max(1, totalSightWords)) * 100)
    },
    dolchSummary
  };
}

function applyMasteryBatch(prev, { phonemeResults = [], sightWordResults = [], todayKst }) {
  const nextPhonemeMastery = { ...(prev.phoneme_mastery || {}) };
  const weakPhonemeSet = new Set(
    (prev.weak_phonemes || []).map((p) => String(p).trim().toLowerCase()).filter(Boolean)
  );

  for (const item of Array.isArray(phonemeResults) ? phonemeResults : []) {
    const sym = String(item?.symbol || item || "").trim().toLowerCase();
    if (!sym) continue;
    const ok = item?.ok !== undefined ? Boolean(item.ok) : true;
    const cur = nextPhonemeMastery[sym] || { seen: 0, correct: 0, wrong: 0 };
    const seen = Number(cur.seen || 0) + 1;
    const correct = Number(cur.correct || 0) + (ok ? 1 : 0);
    const wrong = Number(cur.wrong || 0) + (ok ? 0 : 1);
    nextPhonemeMastery[sym] = {
      seen,
      correct,
      wrong,
      mastery_pct: Math.round((correct / seen) * 100),
      last_date: todayKst
    };
    if (ok) weakPhonemeSet.delete(sym);
    else weakPhonemeSet.add(sym);
  }

  const nextSightMastery = { ...(prev.sight_word_mastery || {}) };
  const weakSightSet = new Set(
    (prev.weak_sight_words || []).map(canonicalSightKey).filter(Boolean)
  );

  for (const item of Array.isArray(sightWordResults) ? sightWordResults : []) {
    const key = canonicalSightKey(item?.word || item);
    if (!key) continue;
    const ok = item?.ok !== undefined ? Boolean(item.ok) : true;
    const responseMs = item?.responseMs !== undefined ? Number(item.responseMs) : 0;
    const hasTiming = Number.isFinite(responseMs) && responseMs > 0;
    const isFast = ok && hasTiming && responseMs <= 3500;
    const cur = nextSightMastery[key] ||
      nextSightMastery[key.toLowerCase()] || {
        box: 0,
        seen: 0,
        correct: 0,
        wrong: 0,
        streak: 0,
        fast_hits: 0,
        last_date: null
      };
    const seen = Number(cur.seen || 0) + 1;
    const correct = Number(cur.correct || 0) + (ok ? 1 : 0);
    const wrong = Number(cur.wrong || 0) + (ok ? 0 : 1);
    const streak = ok ? Number(cur.streak || 0) + 1 : 0;
    const fastHits = Number(cur.fast_hits || 0) + (isFast ? 1 : 0);
    const curBox = Number(cur.box) || 0;
    let box = 0;
    if (ok) {
      if (hasTiming && responseMs > 3500 && streak < 2) {
        box = Math.min(2, curBox + 1);
      } else {
        box = Math.min(3, curBox + 1);
      }
    }

    delete nextSightMastery[key.toLowerCase()];
    nextSightMastery[key] = {
      box,
      seen,
      correct,
      wrong,
      streak,
      fast_hits: fastHits,
      last_date: todayKst
    };

    if (ok) {
      if (box >= 1) weakSightSet.delete(key);
    } else {
      weakSightSet.add(key);
    }
  }

  return {
    phonemeMastery: nextPhonemeMastery,
    sightWordMastery: nextSightMastery,
    weakPhonemes: Array.from(weakPhonemeSet),
    weakSightWords: Array.from(weakSightSet)
  };
}

async function savePhonicsFields(userId, fields) {
  const pgPool = getPgPool();
  if (pgPool) {
    await pgPool.query(
      `UPDATE student_phonics_progress
       SET track_mode = $1,
           current_step = $2,
           current_book_idx = $3,
           completed_books_json = $4::jsonb,
           phoneme_mastery_json = $5::jsonb,
           sight_word_mastery_json = $6::jsonb,
           daily_session_count = $7,
           daily_done_date = $8,
           weak_phonemes_json = $9::jsonb,
           weak_sight_words_json = $10::jsonb,
           step_test_history_json = $11::jsonb,
           step_passed_json = $12::jsonb,
           graduated_to_grammar = $13,
           total_stars = $14,
           updated_at = NOW()
       WHERE user_id = $15`,
      [
        fields.trackMode,
        fields.currentStep,
        fields.currentBookIdx,
        JSON.stringify(fields.completedBooks),
        JSON.stringify(fields.phonemeMastery),
        JSON.stringify(fields.sightWordMastery),
        fields.dailySessionCount,
        fields.dailyDoneDate,
        JSON.stringify(fields.weakPhonemes),
        JSON.stringify(fields.weakSightWords),
        JSON.stringify(fields.stepTestHistory),
        JSON.stringify(fields.stepPassed),
        Boolean(fields.graduatedToGrammar),
        fields.totalStars,
        userId
      ]
    );
    return;
  }

  getSqliteDb()
    .prepare(
      `UPDATE student_phonics_progress
       SET track_mode = ?,
           current_step = ?,
           current_book_idx = ?,
           completed_books_json = ?,
           phoneme_mastery_json = ?,
           sight_word_mastery_json = ?,
           daily_session_count = ?,
           daily_done_date = ?,
           weak_phonemes_json = ?,
           weak_sight_words_json = ?,
           step_test_history_json = ?,
           step_passed_json = ?,
           graduated_to_grammar = ?,
           total_stars = ?,
           updated_at = ?
       WHERE user_id = ?`
    )
    .run(
      fields.trackMode,
      fields.currentStep,
      fields.currentBookIdx,
      JSON.stringify(fields.completedBooks),
      JSON.stringify(fields.phonemeMastery),
      JSON.stringify(fields.sightWordMastery),
      fields.dailySessionCount,
      fields.dailyDoneDate,
      JSON.stringify(fields.weakPhonemes),
      JSON.stringify(fields.weakSightWords),
      JSON.stringify(fields.stepTestHistory),
      JSON.stringify(fields.stepPassed),
      fields.graduatedToGrammar ? 1 : 0,
      fields.totalStars,
      new Date().toISOString(),
      userId
    );
}

/**
 * Syncs student's assigned `current_book_id`, marks `completedBookId` (if provided) as completed,
 * resets book weekly progress w1..w4 cleanly when changing books, while PRESERVING `daily_study_dates.age_track`.
 */
async function syncStudentAssignedBook(userId, nextBookId, completedBookId = "") {
  const cleanUid = String(userId || "").trim();
  const cleanNext = String(nextBookId || "").trim();
  const pgPool = getPgPool();

  if (pgPool) {
    const { rows } = await pgPool.query("SELECT * FROM users WHERE id = $1 LIMIT 1", [cleanUid]);
    if (!rows[0]) return null;
    const prev = rows[0];
    const completedSet = new Set(parseJsonField(prev.completed_books_json, []));
    if (completedBookId) completedSet.add(completedBookId);

    const bookChanged = Boolean(cleanNext) && cleanNext !== prev.current_book_id;
    const prevDates = parseJsonField(prev.daily_study_dates_json, {});
    const nextDates = { ...prevDates };
    if (bookChanged) {
      delete nextDates.w1;
      delete nextDates.w2;
      delete nextDates.w3;
      delete nextDates.w4;
    }

    await pgPool.query(
      `UPDATE users
       SET current_book_id = $1,
           completed_books_json = $2::jsonb,
           daily_study_dates_json = $3::jsonb,
           progress_w1 = $4,
           progress_w2 = $5,
           progress_w3 = $6,
           progress_w4 = $7
       WHERE id = $8`,
      [
        cleanNext || prev.current_book_id,
        JSON.stringify(Array.from(completedSet)),
        JSON.stringify(nextDates),
        bookChanged ? 0 : prev.progress_w1,
        bookChanged ? 0 : prev.progress_w2,
        bookChanged ? 0 : prev.progress_w3,
        bookChanged ? 0 : prev.progress_w4,
        cleanUid
      ]
    );
    const updatedRes = await pgPool.query("SELECT * FROM users WHERE id = $1 LIMIT 1", [cleanUid]);
    return usersMod.formatUserRow(updatedRes.rows[0]);
  }

  const sqliteDb = getSqliteDb();
  const prev = sqliteDb.prepare("SELECT * FROM users WHERE id = ? LIMIT 1").get(cleanUid);
  if (!prev) return null;
  const completedSet = new Set(parseJsonField(prev.completed_books_json, []));
  if (completedBookId) completedSet.add(completedBookId);

  const bookChanged = Boolean(cleanNext) && cleanNext !== prev.current_book_id;
  const prevDates = parseJsonField(prev.daily_study_dates_json, {});
  const nextDates = { ...prevDates };
  if (bookChanged) {
    delete nextDates.w1;
    delete nextDates.w2;
    delete nextDates.w3;
    delete nextDates.w4;
  }

  sqliteDb
    .prepare(
      `UPDATE users
       SET current_book_id = ?,
           completed_books_json = ?,
           daily_study_dates_json = ?,
           progress_w1 = ?,
           progress_w2 = ?,
           progress_w3 = ?,
           progress_w4 = ?
       WHERE id = ?`
    )
    .run(
      cleanNext || prev.current_book_id,
      JSON.stringify(Array.from(completedSet)),
      JSON.stringify(nextDates),
      bookChanged ? 0 : prev.progress_w1,
      bookChanged ? 0 : prev.progress_w2,
      bookChanged ? 0 : prev.progress_w3,
      bookChanged ? 0 : prev.progress_w4,
      cleanUid
    );

  const updated = sqliteDb.prepare("SELECT * FROM users WHERE id = ? LIMIT 1").get(cleanUid);
  return usersMod.formatUserRow(updated);
}

async function ensureStudentGrammarInitializedStage1(userId) {
  const cleanUid = String(userId || "").trim();
  const pgPool = getPgPool();
  if (pgPool) {
    await pgPool.query(
      `INSERT INTO student_grammar_progress (
         user_id, current_stage, current_unit_id, completed_units_json,
         weak_tags_json, weak_streaks_json, unit_mastery_json, stage_boss_json, total_stars
       ) VALUES ($1, 1, 's1_u1', '[]'::jsonb, '{}'::jsonb, '{}'::jsonb, '{}'::jsonb, '{}'::jsonb, 0)
       ON CONFLICT (user_id) DO NOTHING`,
      [cleanUid]
    );
    return;
  }
  const now = new Date().toISOString();
  getSqliteDb()
    .prepare(
      `INSERT OR IGNORE INTO student_grammar_progress (
         user_id, current_stage, current_unit_id, completed_units_json,
         warmup_done_date, lesson_done_date, weak_tags_json, weak_streaks_json,
         unit_mastery_json, stage_boss_json, total_stars, updated_at
       ) VALUES (?, 1, 's1_u1', '[]', NULL, NULL, '{}', '{}', '{}', '{}', 0, ?)`
    )
    .run(cleanUid, now);
}

async function completePhonicsDailySession({
  userId,
  phonemeResults = [],
  sightWordResults = [],
  earnedStars = 10
}) {
  const cleanUid = String(userId || "").trim();
  if (!cleanUid) throw new Error("userId is required.");
  const prev = await getOrInitStudentPhonicsProgress(cleanUid);
  const todayKst = getKstTodayDateString();
  const alreadyDoneToday = prev.daily_done_date === todayKst;

  const batch = applyMasteryBatch(prev, { phonemeResults, sightWordResults, todayKst });
  await savePhonicsFields(cleanUid, {
    trackMode: prev.track_mode,
    currentStep: prev.current_step,
    currentBookIdx: prev.current_book_idx,
    completedBooks: prev.completed_books,
    phonemeMastery: batch.phonemeMastery,
    sightWordMastery: batch.sightWordMastery,
    dailySessionCount: prev.daily_session_count + (alreadyDoneToday ? 0 : 1),
    dailyDoneDate: todayKst,
    weakPhonemes: batch.weakPhonemes,
    weakSightWords: batch.weakSightWords,
    stepTestHistory: prev.step_test_history,
    stepPassed: prev.step_passed,
    graduatedToGrammar: prev.graduated_to_grammar,
    totalStars: prev.total_stars + Math.max(0, Number(earnedStars) || 10)
  });

  const ageRes = await usersMod.markAgeTrackCompleteToday(cleanUid);
  const state = await getStudentPhonicsState(cleanUid);
  return {
    state,
    user: ageRes.user,
    alreadyDoneToday
  };
}

async function recordSightWordReview({ userId, results = [] }) {
  const cleanUid = String(userId || "").trim();
  if (!cleanUid) throw new Error("userId is required.");
  const prev = await getOrInitStudentPhonicsProgress(cleanUid);
  const todayKst = getKstTodayDateString();

  const batch = applyMasteryBatch(prev, { sightWordResults: results, todayKst });
  await savePhonicsFields(cleanUid, {
    trackMode: prev.track_mode,
    currentStep: prev.current_step,
    currentBookIdx: prev.current_book_idx,
    completedBooks: prev.completed_books,
    phonemeMastery: prev.phoneme_mastery,
    sightWordMastery: batch.sightWordMastery,
    dailySessionCount: prev.daily_session_count,
    dailyDoneDate: prev.daily_done_date,
    weakPhonemes: prev.weak_phonemes,
    weakSightWords: batch.weakSightWords,
    stepTestHistory: prev.step_test_history,
    stepPassed: prev.step_passed,
    graduatedToGrammar: prev.graduated_to_grammar,
    totalStars: prev.total_stars + 3
  });

  const state = await getStudentPhonicsState(cleanUid);
  return { state };
}

async function submitPhonicsStepTest({
  userId,
  step,
  bookIdx,
  correctCount = 0,
  totalCount = 10,
  missedPhonemes = [],
  cleanPhonemes = [],
  missedSightWords = [],
  cleanSightWords = []
}) {
  const cleanUid = String(userId || "").trim();
  if (!cleanUid) throw new Error("userId is required.");
  const prev = await getOrInitStudentPhonicsProgress(cleanUid);
  const todayKst = getKstTodayDateString();

  const testedStep = Math.min(4, Math.max(1, Number(step) || prev.current_step));
  const testedBookIdx = Math.min(3, Math.max(1, Number(bookIdx) || prev.current_book_idx));
  const total = Math.max(1, Number(totalCount) || 10);
  const correct = Math.min(total, Math.max(0, Number(correctCount) || 0));
  const scorePct = Math.round((correct / total) * 100);
  const passed = scorePct >= 80;

  const phonemeResults = [
    ...(Array.isArray(missedPhonemes) ? missedPhonemes.map((s) => ({ symbol: s, ok: false })) : []),
    ...(Array.isArray(cleanPhonemes) ? cleanPhonemes.map((s) => ({ symbol: s, ok: true })) : [])
  ];
  const sightWordResults = [
    ...(Array.isArray(missedSightWords) ? missedSightWords.map((w) => ({ word: w, ok: false })) : []),
    ...(Array.isArray(cleanSightWords) ? cleanSightWords.map((w) => ({ word: w, ok: true })) : [])
  ];
  const batch = applyMasteryBatch(prev, { phonemeResults, sightWordResults, todayKst });

  const curBookId = getPairedBookId(testedStep, testedBookIdx);
  const completedSet = new Set(Array.isArray(prev.completed_books) ? prev.completed_books : []);
  completedSet.add(curBookId);

  const nextStepPassed = { ...(prev.step_passed || {}) };
  let nextTrackMode = prev.track_mode;
  let nextStep = testedStep;
  let nextBookIdx = testedBookIdx;
  let nextGraduated = prev.graduated_to_grammar;
  let outcome = "retry_review";

  if (passed) {
    const prevBest = Number(nextStepPassed[String(testedStep)]?.best_score) || 0;
    nextStepPassed[String(testedStep)] = {
      passed: true,
      best_score: Math.max(prevBest, scorePct),
      passed_at: new Date().toISOString(),
      book_id: curBookId
    };
    if (testedStep < 4) {
      nextStep = testedStep + 1;
      nextBookIdx = 1;
      nextTrackMode = "phonics";
      outcome = "next_step";
    } else {
      nextStep = 4;
      nextBookIdx = testedBookIdx;
      const allDolchWords = await sightWordsMod.getAllDolchWordsCached();
      const postDolchSummary = computeDolchSummary(
        allDolchWords,
        batch.sightWordMastery,
        nextStepPassed
      );
      if (postDolchSummary.allMastered) {
        nextGraduated = true;
        nextTrackMode = "grammar";
        outcome = "graduated_grammar";
        await ensureStudentGrammarInitializedStage1(cleanUid);
      } else {
        nextGraduated = false;
        nextTrackMode = "sight_words";
        nextStepPassed._sight_current_category = postDolchSummary.currentCategory;
        outcome = "enter_sight_words";
      }
    }
  } else {
    nextTrackMode = "phonics";
    if (testedBookIdx < 3) {
      nextStep = testedStep;
      nextBookIdx = testedBookIdx + 1;
      outcome = "same_step_next_book";
    } else {
      nextStep = testedStep;
      nextBookIdx = 3;
      outcome = "retry_review";
    }
  }

  const nextBookId =
    outcome === "graduated_grammar" || outcome === "enter_sight_words"
      ? null
      : getPairedBookId(nextStep, nextBookIdx);

  const historyEntry = {
    step: testedStep,
    book_idx: testedBookIdx,
    book_id: curBookId,
    score_pct: scorePct,
    passed,
    outcome,
    missed_phonemes: Array.from(new Set((missedPhonemes || []).map((x) => String(x).toLowerCase()))),
    missed_sight_words: Array.from(new Set((missedSightWords || []).map(canonicalSightKey).filter(Boolean))),
    tested_at: new Date().toISOString()
  };
  const nextHistory = [historyEntry, ...(prev.step_test_history || [])].slice(0, 30);

  await savePhonicsFields(cleanUid, {
    trackMode: nextTrackMode,
    currentStep: nextStep,
    currentBookIdx: nextBookIdx,
    completedBooks: Array.from(completedSet),
    phonemeMastery: batch.phonemeMastery,
    sightWordMastery: batch.sightWordMastery,
    dailySessionCount: prev.daily_session_count,
    dailyDoneDate: prev.daily_done_date,
    weakPhonemes: batch.weakPhonemes,
    weakSightWords: batch.weakSightWords,
    stepTestHistory: nextHistory,
    stepPassed: nextStepPassed,
    graduatedToGrammar: nextGraduated,
    totalStars: prev.total_stars + (passed ? 20 : 8)
  });

  const updatedUser = await syncStudentAssignedBook(cleanUid, nextBookId || "", curBookId);
  const state = await getStudentPhonicsState(cleanUid);

  return {
    outcome,
    passed,
    scorePct,
    testedStep,
    testedBookIdx,
    nextStep,
    nextBookIdx,
    nextBookId,
    missedPhonemes: historyEntry.missed_phonemes,
    missedSightWords: historyEntry.missed_sight_words,
    state,
    user: updatedUser
  };
}

async function updateStudentPhonicsSettings({
  userId,
  trackMode,
  currentStep,
  currentBookIdx,
  currentSightCategory,
  syncBook = true,
  resetTodayDone = false,
  resetWeakItems = false
}) {
  const cleanUid = String(userId || "").trim();
  if (!cleanUid) throw new Error("userId is required.");
  const prev = await getOrInitStudentPhonicsProgress(cleanUid);

  const nextTrackMode =
    trackMode === "phonics" || trackMode === "sight_words" || trackMode === "grammar"
      ? trackMode
      : prev.track_mode;
  const nextStep =
    currentStep !== undefined
      ? Math.min(4, Math.max(1, Number(currentStep) || 1))
      : prev.current_step;
  const nextBookIdx =
    currentBookIdx !== undefined
      ? Math.min(3, Math.max(1, Number(currentBookIdx) || 1))
      : prev.current_book_idx;

  const nextStepPassed = { ...(prev.step_passed || {}) };
  const validCatKeys = new Set(sightWordsMod.DOLCH_CATEGORY_ORDER.map((c) => c.key));
  if (typeof currentSightCategory === "string" && validCatKeys.has(currentSightCategory)) {
    nextStepPassed._sight_current_category = currentSightCategory;
  }

  const nextWeakPhonemes = resetWeakItems ? [] : prev.weak_phonemes;
  const nextWeakSightWords = resetWeakItems ? [] : prev.weak_sight_words;
  const nextDailyDoneDate = resetTodayDone ? null : prev.daily_done_date;

  if (nextTrackMode === "grammar") {
    await ensureStudentGrammarInitializedStage1(cleanUid);
  }

  await savePhonicsFields(cleanUid, {
    trackMode: nextTrackMode,
    currentStep: nextStep,
    currentBookIdx: nextBookIdx,
    completedBooks: prev.completed_books,
    phonemeMastery: prev.phoneme_mastery,
    sightWordMastery: prev.sight_word_mastery,
    dailySessionCount: prev.daily_session_count,
    dailyDoneDate: nextDailyDoneDate,
    weakPhonemes: nextWeakPhonemes,
    weakSightWords: nextWeakSightWords,
    stepTestHistory: prev.step_test_history,
    stepPassed: nextStepPassed,
    graduatedToGrammar: nextTrackMode === "grammar" ? prev.graduated_to_grammar : false,
    totalStars: prev.total_stars
  });

  if (resetTodayDone) {
    const pgPool = getPgPool();
    if (pgPool) {
      const { rows } = await pgPool.query("SELECT daily_study_dates_json FROM users WHERE id = $1 LIMIT 1", [cleanUid]);
      if (rows[0]) {
        const dates = parseJsonField(rows[0].daily_study_dates_json, {});
        delete dates.age_track;
        await pgPool.query("UPDATE users SET daily_study_dates_json = $1::jsonb WHERE id = $2", [
          JSON.stringify(dates),
          cleanUid
        ]);
      }
    } else {
      const sqliteDb = getSqliteDb();
      const u = sqliteDb.prepare("SELECT daily_study_dates_json FROM users WHERE id = ? LIMIT 1").get(cleanUid);
      if (u) {
        const dates = parseJsonField(u.daily_study_dates_json, {});
        delete dates.age_track;
        sqliteDb.prepare("UPDATE users SET daily_study_dates_json = ? WHERE id = ?").run(
          JSON.stringify(dates),
          cleanUid
        );
      }
    }
  }

  let updatedUser = null;
  if (syncBook && nextTrackMode === "phonics") {
    const targetBookId = getPairedBookId(nextStep, nextBookIdx);
    updatedUser = await syncStudentAssignedBook(cleanUid, targetBookId, "");
  } else {
    const uRow = await getUserRowById(cleanUid);
    updatedUser = uRow ? usersMod.formatUserRow(uRow) : null;
  }

  let allUsers = [];
  const pgPool = getPgPool();
  if (pgPool) {
    const { rows } = await pgPool.query("SELECT * FROM users ORDER BY age ASC, name ASC");
    allUsers = rows.map(usersMod.formatUserRow);
  } else {
    allUsers = getSqliteDb()
      .prepare("SELECT * FROM users ORDER BY age ASC, name ASC")
      .all()
      .map(usersMod.formatUserRow);
  }

  const state = await getStudentPhonicsState(cleanUid);
  return { state, user: updatedUser, users: allUsers };
}

async function getSightWordSessionQueue(userId, category = "") {
  const cleanUid = String(userId || "").trim();
  if (!cleanUid) throw new Error("userId is required.");
  const progress = await getOrInitStudentPhonicsProgress(cleanUid);
  const todayKst = getKstTodayDateString();
  const allDolchWords = await sightWordsMod.getAllDolchWordsCached();
  const dolchSummary = computeDolchSummary(allDolchWords, progress.sight_word_mastery, progress.step_passed);
  const validCatKeys = new Set(sightWordsMod.DOLCH_CATEGORY_ORDER.map((c) => c.key));
  const cleanCat = validCatKeys.has(category) ? category : dolchSummary.currentCategory;
  const queue = buildDolchCategoryQueue(progress, todayKst, allDolchWords, dolchSummary, cleanCat);
  const categoryWords = allDolchWords
    .filter((w) => w.category === cleanCat)
    .map((w) => {
      const rec = progress.sight_word_mastery[w.word] || progress.sight_word_mastery[w.word_lower] || {};
      return {
        id: w.id,
        word: w.word,
        step: w.phonics_step || 0,
        isBookCore: Boolean(w.phonics_step),
        dolchGroup: w.category_label_kr,
        category: w.category,
        categoryLabelKr: w.category_label_kr,
        meaningKr: w.meaning_kr,
        shortMeaningKr: w.short_meaning_kr,
        isHeartWord: Boolean(w.is_heart_word),
        heartPart: w.heart_part || "",
        heartTipKr: w.heart_tip_kr || "",
        exampleEn: w.example_en || "",
        exampleKr: w.example_kr || "",
        imageUrl: w.image_url || null,
        box: Number(rec.box) || 0,
        seen: Number(rec.seen) || 0,
        correct: Number(rec.correct) || 0,
        wrong: Number(rec.wrong) || 0,
        streak: Number(rec.streak) || 0,
        fast_hits: Number(rec.fast_hits) || 0,
        last_date: rec.last_date || null,
        queueRole: "practice"
      };
    });
  return { category: cleanCat, queue, categoryWords, dolchSummary };
}

async function completeSightWordDailySession({ userId, results = [], category = "" }) {
  const cleanUid = String(userId || "").trim();
  if (!cleanUid) throw new Error("userId is required.");
  const prev = await getOrInitStudentPhonicsProgress(cleanUid);
  const todayKst = getKstTodayDateString();
  const alreadyDoneToday = prev.daily_done_date === todayKst;

  const batch = applyMasteryBatch(prev, { sightWordResults: results, todayKst });
  const nextStepPassed = { ...(prev.step_passed || {}) };
  const validCatKeys = new Set(sightWordsMod.DOLCH_CATEGORY_ORDER.map((c) => c.key));
  if (typeof category === "string" && validCatKeys.has(category)) {
    nextStepPassed._sight_current_category = category;
  }

  const allDolchWords = await sightWordsMod.getAllDolchWordsCached();
  const dolchSummary = computeDolchSummary(allDolchWords, batch.sightWordMastery, nextStepPassed);

  let nextTrackMode = prev.track_mode;
  let nextGraduated = prev.graduated_to_grammar;
  let graduatedNow = false;
  if (prev.track_mode === "sight_words" && dolchSummary.allMastered) {
    nextTrackMode = "grammar";
    nextGraduated = true;
    graduatedNow = true;
    await ensureStudentGrammarInitializedStage1(cleanUid);
  }

  const nextDailySessionCount = prev.daily_session_count + (alreadyDoneToday ? 0 : 1);
  const nextTotalStars = prev.total_stars + 10;

  await savePhonicsFields(cleanUid, {
    trackMode: nextTrackMode,
    currentStep: prev.current_step,
    currentBookIdx: prev.current_book_idx,
    completedBooks: prev.completed_books,
    phonemeMastery: prev.phoneme_mastery,
    sightWordMastery: batch.sightWordMastery,
    dailySessionCount: nextDailySessionCount,
    dailyDoneDate: todayKst,
    weakPhonemes: prev.weak_phonemes,
    weakSightWords: batch.weakSightWords,
    stepTestHistory: prev.step_test_history,
    stepPassed: nextStepPassed,
    graduatedToGrammar: nextGraduated,
    totalStars: nextTotalStars
  });

  await sightWordsMod.upsertStudentSightWordProgress(cleanUid, {
    currentCategory: dolchSummary.currentCategory,
    mastery: batch.sightWordMastery,
    weakWords: batch.weakSightWords,
    dailyDoneDate: todayKst,
    dailySessionCount: nextDailySessionCount,
    totalStars: nextTotalStars
  });

  const ageRes = await usersMod.markAgeTrackCompleteToday(cleanUid);
  const state = await getStudentPhonicsState(cleanUid);
  return {
    state,
    user: ageRes.user,
    alreadyDoneToday,
    graduatedToGrammar: graduatedNow
  };
}

async function submitSightWordCategoryTest({
  userId,
  category,
  correctCount = 0,
  totalCount = 10,
  results = []
}) {
  const cleanUid = String(userId || "").trim();
  if (!cleanUid) throw new Error("userId is required.");
  const catOrder = sightWordsMod.DOLCH_CATEGORY_ORDER;
  const validCat = catOrder.find((c) => c.key === category);
  if (!validCat) throw new Error("유효하지 않은 사이트워드 단계입니다.");

  const prev = await getOrInitStudentPhonicsProgress(cleanUid);
  const todayKst = getKstTodayDateString();
  const total = Math.max(1, Number(totalCount) || 10);
  const correct = Math.min(total, Math.max(0, Number(correctCount) || 0));
  const scorePct = Math.round((correct / total) * 100);
  const passed = scorePct >= 80;

  const batch = applyMasteryBatch(prev, { sightWordResults: results, todayKst });
  const nextSightMastery = { ...batch.sightWordMastery };
  const nextStepPassed = { ...(prev.step_passed || {}) };

  if (passed) {
    for (const item of Array.isArray(results) ? results : []) {
      if (item?.ok === false) continue;
      const key = canonicalSightKey(item?.word || item);
      if (key && nextSightMastery[key] && (Number(nextSightMastery[key].box) || 0) < 2) {
        nextSightMastery[key] = { ...nextSightMastery[key], box: 2 };
      }
    }
    const passKey = `dolch_${validCat.key}`;
    const prevBest = Number(nextStepPassed[passKey]?.best_score) || 0;
    nextStepPassed[passKey] = {
      passed: true,
      best_score: Math.max(prevBest, scorePct),
      passed_at: new Date().toISOString()
    };
    delete nextStepPassed._sight_current_category;
  } else {
    nextStepPassed._sight_current_category = validCat.key;
  }

  const allDolchWords = await sightWordsMod.getAllDolchWordsCached();
  const dolchSummary = computeDolchSummary(allDolchWords, nextSightMastery, nextStepPassed);

  let nextTrackMode = prev.track_mode;
  let nextGraduated = prev.graduated_to_grammar;
  let outcome = "retry_category";
  let graduatedToGrammar = false;

  if (passed) {
    if (dolchSummary.allMastered) {
      nextTrackMode = "grammar";
      nextGraduated = true;
      graduatedToGrammar = true;
      outcome = "graduated_grammar";
      await ensureStudentGrammarInitializedStage1(cleanUid);
    } else {
      if (prev.track_mode === "sight_words") {
        nextTrackMode = "sight_words";
      }
      nextStepPassed._sight_current_category = dolchSummary.currentCategory;
      outcome = "next_category";
    }
  }

  const nextTotalStars = prev.total_stars + (passed ? 20 : 6);
  const nextDailySessionCount = prev.daily_session_count + (prev.daily_done_date === todayKst ? 0 : 1);

  await savePhonicsFields(cleanUid, {
    trackMode: nextTrackMode,
    currentStep: prev.current_step,
    currentBookIdx: prev.current_book_idx,
    completedBooks: prev.completed_books,
    phonemeMastery: prev.phoneme_mastery,
    sightWordMastery: nextSightMastery,
    dailySessionCount: nextDailySessionCount,
    dailyDoneDate: todayKst,
    weakPhonemes: prev.weak_phonemes,
    weakSightWords: batch.weakSightWords,
    stepTestHistory: prev.step_test_history,
    stepPassed: nextStepPassed,
    graduatedToGrammar: nextGraduated,
    totalStars: nextTotalStars
  });

  await sightWordsMod.upsertStudentSightWordProgress(cleanUid, {
    currentCategory: dolchSummary.currentCategory,
    mastery: nextSightMastery,
    weakWords: batch.weakSightWords,
    dailyDoneDate: todayKst,
    dailySessionCount: nextDailySessionCount,
    totalStars: nextTotalStars
  });

  const ageRes = await usersMod.markAgeTrackCompleteToday(cleanUid);
  const state = await getStudentPhonicsState(cleanUid);

  return {
    outcome,
    passed,
    scorePct,
    category: validCat.key,
    nextCategory: dolchSummary.currentCategory,
    graduatedToGrammar,
    state,
    user: ageRes.user
  };
}

module.exports = {
  inferDefaultPhonicsTrack,
  getOrInitStudentPhonicsProgress,
  getStudentPhonicsState,
  completePhonicsDailySession,
  recordSightWordReview,
  submitPhonicsStepTest,
  updateStudentPhonicsSettings,
  getSightWordSessionQueue,
  completeSightWordDailySession,
  submitSightWordCategoryTest
};
