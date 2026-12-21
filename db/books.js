/**
 * Books, LLM vocab/chunk extraction caching, lazy illustrations, offline worksheets, and orphan cleanup.
 */

const fs = require("node:fs");
const path = require("node:path");
const {
  splitTextIntoSentences,
  splitSentencesIntoPages,
  resolveLevelIllustrationPlan,
  analyzeTextWithLLM,
  analyzeTextWithLLMAsync,
  generatePageIllustrationsWithLLM,
  regenerateSinglePageIllustrationWithLLM,
  generateBookWorksheetsWithLLM
} = require("../ai-engine");
const { DEFAULT_ACADEMY_ID, getPgPool, getSqliteDb, parseJsonField, hashText } = require("./connection");

async function getBookMetaById(bookId) {
  const cleanId = String(bookId || "").trim();
  if (!cleanId) return null;
  const pgPool = getPgPool();
  const row = pgPool
    ? (
        await pgPool.query(
          "SELECT id, title, level, full_text, text_hash, academy_id, visibility FROM books WHERE id = $1 LIMIT 1",
          [cleanId]
        )
      ).rows[0]
    : getSqliteDb()
        .prepare("SELECT id, title, level, full_text, text_hash, academy_id, visibility FROM books WHERE id = ? LIMIT 1")
        .get(cleanId);
  if (!row) return null;
  return {
    ...row,
    academy_id: row.academy_id || DEFAULT_ACADEMY_ID,
    visibility: row.visibility || "academy_only"
  };
}

function needsReanalysis(vcRow) {
  if (!vcRow) return true;
  const st = parseJsonField(vcRow.sentence_translations_json, []);
  const sq = parseJsonField(vcRow.speaking_questions_json, []);
  if (st.length === 0 || sq.length === 0) return true;
  const vocabStr = typeof vcRow.vocab_json === "string" ? vcRow.vocab_json : JSON.stringify(vcRow.vocab_json || []);
  const chunksStr = typeof vcRow.chunks_json === "string" ? vcRow.chunks_json : JSON.stringify(vcRow.chunks_json || []);
  if (vocabStr.includes("문맥 핵심 어휘") || chunksStr.includes("원어민 호흡 단위로 부드럽게")) {
    return true;
  }
  return false;
}

function getOrExtractVocabAndChunksSqlite(
  rawText,
  level = "Level 2",
  bookId = null,
  isSeed = false,
  customKoreanText = "",
  preExtracted = null,
  textHashOverride = null,
  explicitSentenceTranslations = null
) {
  const sqliteDb = getSqliteDb();
  const tHash = textHashOverride || hashText(rawText);
  const now = new Date().toISOString();
  const hasExplicitSt =
    Array.isArray(explicitSentenceTranslations) &&
    explicitSentenceTranslations.some((item) => String(item?.kr || "").trim());

  const existing = sqliteDb.prepare("SELECT * FROM vocab_chunks WHERE text_hash = ?").get(tHash);
  if (existing) {
    const hasCustomKr = Boolean(String(customKoreanText || "").trim());
    if (!needsReanalysis(existing) && (hasExplicitSt || hasCustomKr)) {
      const updatedSt = hasExplicitSt
        ? explicitSentenceTranslations
        : (() => {
            const customLines = String(customKoreanText).split(/\r?\n+/).map((l) => l.trim()).filter(Boolean);
            const existingSt = parseJsonField(existing.sentence_translations_json, []);
            return existingSt.map((st, idx) => ({
              ...st,
              kr: customLines[idx] || st.kr
            }));
          })();
      const nextCount = Number(existing.lookup_count || 1) + 1;
      sqliteDb
        .prepare("UPDATE vocab_chunks SET sentence_translations_json = ?, lookup_count = ?, last_hit_at = ? WHERE text_hash = ?")
        .run(JSON.stringify(updatedSt), nextCount, now, tHash);
      return {
        cache_status: hasExplicitSt ? "EXPLICIT_ST_FAST_UPDATED" : "CUSTOM_KR_FAST_UPDATED",
        llm_called: false,
        text_hash: tHash,
        lookup_count: nextCount,
        book_id: bookId || existing.book_id,
        vocab: parseJsonField(existing.vocab_json),
        chunks: parseJsonField(existing.chunks_json),
        core_expressions: parseJsonField(existing.core_expressions_json),
        sentence_translations: updatedSt,
        speaking_questions: parseJsonField(existing.speaking_questions_json),
        page_illustrations: parseJsonField(existing.page_illustrations_json),
        last_hit_at: now
      };
    }

    if (needsReanalysis(existing) || preExtracted) {
      const refreshed = preExtracted || analyzeTextWithLLM(rawText, level, customKoreanText);
      const finalSt = hasExplicitSt ? explicitSentenceTranslations : refreshed.sentence_translations;
      const nextCount = Number(existing.lookup_count || 1) + 1;
      sqliteDb.prepare(`
        UPDATE vocab_chunks
        SET vocab_json = ?, chunks_json = ?, core_expressions_json = ?,
            sentence_translations_json = ?, speaking_questions_json = ?,
            lookup_count = ?, last_hit_at = ?
        WHERE text_hash = ?
      `).run(
        JSON.stringify(refreshed.vocab),
        JSON.stringify(refreshed.chunks),
        JSON.stringify(refreshed.core_expressions),
        JSON.stringify(finalSt),
        JSON.stringify(refreshed.speaking_questions),
        nextCount,
        now,
        tHash
      );
      return {
        cache_status: customKoreanText || hasExplicitSt ? "CUSTOM_KR_UPDATED" : "DB_CACHE_UPGRADED",
        llm_called: true,
        text_hash: tHash,
        lookup_count: nextCount,
        book_id: bookId || existing.book_id,
        vocab: refreshed.vocab,
        chunks: refreshed.chunks,
        core_expressions: refreshed.core_expressions,
        sentence_translations: finalSt,
        speaking_questions: refreshed.speaking_questions,
        page_illustrations: parseJsonField(existing.page_illustrations_json),
        last_hit_at: now
      };
    }

    sqliteDb.prepare("UPDATE vocab_chunks SET lookup_count = lookup_count + 1, last_hit_at = ? WHERE text_hash = ?").run(now, tHash);
    return {
      cache_status: "DB_CACHE_HIT",
      llm_called: false,
      text_hash: tHash,
      lookup_count: existing.lookup_count + 1,
      book_id: existing.book_id,
      vocab: parseJsonField(existing.vocab_json),
      chunks: parseJsonField(existing.chunks_json),
      core_expressions: parseJsonField(existing.core_expressions_json),
      sentence_translations: parseJsonField(existing.sentence_translations_json),
      speaking_questions: parseJsonField(existing.speaking_questions_json),
      page_illustrations: parseJsonField(existing.page_illustrations_json),
      last_hit_at: now
    };
  }

  const extracted = preExtracted || analyzeTextWithLLM(rawText, level, customKoreanText);
  const finalSt = hasExplicitSt ? explicitSentenceTranslations : extracted.sentence_translations;
  sqliteDb.prepare(`
    INSERT INTO vocab_chunks (
      text_hash, book_id, raw_text, vocab_json, chunks_json, core_expressions_json,
      sentence_translations_json, speaking_questions_json,
      lookup_count, extraction_source, created_at, last_hit_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
  `).run(
    tHash,
    bookId || `custom_${tHash.slice(0, 8)}`,
    rawText.trim(),
    JSON.stringify(extracted.vocab),
    JSON.stringify(extracted.chunks),
    JSON.stringify(extracted.core_expressions),
    JSON.stringify(finalSt),
    JSON.stringify(extracted.speaking_questions),
    isSeed ? "SEED_LLM_EXTRACTED" : "LIVE_LLM_EXTRACTED",
    now,
    now
  );

  return {
    cache_status: "CACHE_MISS_LLM_SAVED",
    llm_called: true,
    text_hash: tHash,
    lookup_count: 1,
    book_id: bookId || `custom_${tHash.slice(0, 8)}`,
    vocab: extracted.vocab,
    chunks: extracted.chunks,
    core_expressions: extracted.core_expressions,
    sentence_translations: finalSt,
    speaking_questions: extracted.speaking_questions,
    last_hit_at: now
  };
}

async function getOrExtractVocabAndChunks(
  rawText,
  level = "Level 2",
  bookId = null,
  isSeed = false,
  customKoreanText = "",
  options = {}
) {
  const opts = options && typeof options === "object" ? options : {};
  const allowExternalLlm = opts.allowExternalLlm !== undefined ? Boolean(opts.allowExternalLlm) : true;
  const explicitSentenceTranslations = Array.isArray(opts.explicitSentenceTranslations)
    ? opts.explicitSentenceTranslations
    : null;
  const hasExplicitSt =
    Boolean(explicitSentenceTranslations) &&
    explicitSentenceTranslations.some((item) => String(item?.kr || "").trim());
  const tHash = opts.textHash || hashText(rawText);
  const pgPool = getPgPool();
  if (pgPool) {
    const now = new Date().toISOString();
    const existingRes = await pgPool.query("SELECT * FROM vocab_chunks WHERE text_hash = $1", [tHash]);

    if (existingRes.rows.length > 0) {
      const existing = existingRes.rows[0];
      const hasCustomKr = Boolean(String(customKoreanText || "").trim());
      if (!needsReanalysis(existing) && (hasExplicitSt || hasCustomKr)) {
        const updatedSt = hasExplicitSt
          ? explicitSentenceTranslations
          : (() => {
              const customLines = String(customKoreanText).split(/\r?\n+/).map((l) => l.trim()).filter(Boolean);
              const existingSt = parseJsonField(existing.sentence_translations_json, []);
              return existingSt.map((st, idx) => ({
                ...st,
                kr: customLines[idx] || st.kr
              }));
            })();
        const nextCount = Number(existing.lookup_count || 1) + 1;
        await pgPool.query(
          "UPDATE vocab_chunks SET sentence_translations_json = $1::jsonb, lookup_count = $2, last_hit_at = NOW() WHERE text_hash = $3",
          [JSON.stringify(updatedSt), nextCount, tHash]
        );
        return {
          cache_status: hasExplicitSt ? "EXPLICIT_ST_FAST_UPDATED" : "CUSTOM_KR_FAST_UPDATED",
          llm_called: false,
          text_hash: tHash,
          lookup_count: nextCount,
          book_id: bookId || existing.book_id,
          vocab: parseJsonField(existing.vocab_json),
          chunks: parseJsonField(existing.chunks_json),
          core_expressions: parseJsonField(existing.core_expressions_json),
          sentence_translations: updatedSt,
          speaking_questions: parseJsonField(existing.speaking_questions_json),
          page_illustrations: parseJsonField(existing.page_illustrations_json),
          last_hit_at: now
        };
      }

      if (needsReanalysis(existing)) {
        const refreshed =
          isSeed || !allowExternalLlm
            ? analyzeTextWithLLM(rawText, level, customKoreanText)
            : await analyzeTextWithLLMAsync(rawText, level, customKoreanText, "", { skipIllustrations: true });
        const finalSt = hasExplicitSt ? explicitSentenceTranslations : refreshed.sentence_translations;
        const nextCount = Number(existing.lookup_count || 1) + 1;
        await pgPool.query(
          `UPDATE vocab_chunks
           SET vocab_json = $1::jsonb, chunks_json = $2::jsonb, core_expressions_json = $3::jsonb,
               sentence_translations_json = $4::jsonb, speaking_questions_json = $5::jsonb,
               lookup_count = $6, last_hit_at = NOW()
           WHERE text_hash = $7`,
          [
            JSON.stringify(refreshed.vocab),
            JSON.stringify(refreshed.chunks),
            JSON.stringify(refreshed.core_expressions),
            JSON.stringify(finalSt),
            JSON.stringify(refreshed.speaking_questions),
            nextCount,
            tHash
          ]
        );
        return {
          cache_status: customKoreanText || hasExplicitSt ? "CUSTOM_KR_UPDATED" : "DB_CACHE_UPGRADED",
          llm_called: true,
          text_hash: tHash,
          lookup_count: nextCount,
          book_id: bookId || existing.book_id,
          vocab: refreshed.vocab,
          chunks: refreshed.chunks,
          core_expressions: refreshed.core_expressions,
          sentence_translations: finalSt,
          speaking_questions: refreshed.speaking_questions,
          page_illustrations: parseJsonField(existing.page_illustrations_json),
          last_hit_at: now
        };
      }

      const nextCount = Number(existing.lookup_count || 1) + 1;
      await pgPool.query(
        "UPDATE vocab_chunks SET lookup_count = $1, last_hit_at = NOW() WHERE text_hash = $2",
        [nextCount, tHash]
      );

      return {
        cache_status: "DB_CACHE_HIT",
        llm_called: false,
        text_hash: tHash,
        lookup_count: nextCount,
        book_id: existing.book_id,
        vocab: parseJsonField(existing.vocab_json),
        chunks: parseJsonField(existing.chunks_json),
        core_expressions: parseJsonField(existing.core_expressions_json),
        sentence_translations: parseJsonField(existing.sentence_translations_json),
        speaking_questions: parseJsonField(existing.speaking_questions_json),
        page_illustrations: parseJsonField(existing.page_illustrations_json),
        last_hit_at: now
      };
    }

    const extracted =
      isSeed || !allowExternalLlm
        ? analyzeTextWithLLM(rawText, level, customKoreanText)
        : await analyzeTextWithLLMAsync(rawText, level, customKoreanText, "", { skipIllustrations: true });
    const finalSt = hasExplicitSt ? explicitSentenceTranslations : extracted.sentence_translations;
    const bId = bookId || `custom_${tHash.slice(0, 8)}`;
    await pgPool.query(
      `INSERT INTO vocab_chunks (
         text_hash, book_id, raw_text, vocab_json, chunks_json, core_expressions_json,
         sentence_translations_json, speaking_questions_json, page_illustrations_json,
         lookup_count, extraction_source
       ) VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb, 1, $10)`,
      [
        tHash,
        bId,
        rawText.trim(),
        JSON.stringify(extracted.vocab),
        JSON.stringify(extracted.chunks),
        JSON.stringify(extracted.core_expressions),
        JSON.stringify(finalSt),
        JSON.stringify(extracted.speaking_questions),
        JSON.stringify(extracted.page_illustrations || []),
        isSeed ? "SEED_LLM_EXTRACTED" : "LIVE_LLM_EXTRACTED"
      ]
    );

    return {
      cache_status: "CACHE_MISS_LLM_SAVED",
      llm_called: true,
      text_hash: tHash,
      lookup_count: 1,
      book_id: bId,
      vocab: extracted.vocab,
      chunks: extracted.chunks,
      core_expressions: extracted.core_expressions,
      sentence_translations: finalSt,
      speaking_questions: extracted.speaking_questions,
      last_hit_at: now
    };
  }

  let preExtracted = null;
  if (!isSeed && allowExternalLlm) {
    const existing = getSqliteDb().prepare("SELECT * FROM vocab_chunks WHERE text_hash = ?").get(tHash);
    if (!existing || needsReanalysis(existing)) {
      preExtracted = await analyzeTextWithLLMAsync(rawText, level, customKoreanText, "", { skipIllustrations: true });
    }
  }
  return getOrExtractVocabAndChunksSqlite(
    rawText,
    level,
    bookId,
    isSeed,
    customKoreanText,
    preExtracted,
    tHash,
    explicitSentenceTranslations
  );
}

async function cleanupOrphanVocabChunks() {
  const pgPool = getPgPool();
  if (pgPool) {
    const res = await pgPool.query(
      "DELETE FROM vocab_chunks WHERE text_hash NOT IN (SELECT text_hash FROM books)"
    );
    return { deleted: res.rowCount || 0, engine: "postgresql" };
  }
  const info = getSqliteDb()
    .prepare("DELETE FROM vocab_chunks WHERE text_hash NOT IN (SELECT text_hash FROM books)")
    .run();
  return { deleted: info.changes || 0, engine: "sqlite" };
}

const VALID_LEARNING_GOALS = new Set([
  "story_comprehension",
  "alphabet_phonics",
  "sight_fluency",
  "grammar_expression"
]);

const VALID_STYLE_PRESETS = new Set([
  "auto",
  "3d_cgi",
  "cartoon_2d",
  "gouache_graphic",
  "storybook_watercolor",
  "claymation",
  "adventure_comic",
  "cinematic_digital",
  "sepia_ink_spot",
  "classic_pen_ink",
  "chapter_ornament"
]);

const VALID_ILLUSTRATION_DENSITIES = new Set([
  "auto",
  "every_page",
  "chapter_spot",
  "minimal_ink",
  "cover_only"
]);

function normalizeLearningGoal(goal) {
  const clean = String(goal || "story_comprehension").trim();
  return VALID_LEARNING_GOALS.has(clean) ? clean : "story_comprehension";
}

function normalizePagesBlueprint(rawPages) {
  if (!Array.isArray(rawPages)) return [];
  return rawPages
    .map((p, idx) => {
      const sentences = Array.isArray(p?.sentences)
        ? p.sentences.map((s) => String(s || "").trim()).filter(Boolean)
        : splitTextIntoSentences(p?.text || "");
      if (sentences.length === 0) return null;
      const kr = Array.isArray(p?.kr)
        ? p.kr.map((k) => String(k || "").trim())
        : undefined;
      const scene_note = String(p?.scene_note || "").trim();
      return {
        page_index: idx,
        sentences,
        ...(kr && kr.some(Boolean) ? { kr } : {}),
        ...(scene_note ? { scene_note } : {})
      };
    })
    .filter(Boolean);
}

function cleanArtString(val, maxLen = 2000) {
  if (val == null) return "";
  const s = String(val).trim();
  if (!s || /^\[object\s+object\]$/i.test(s)) return "";
  return s.slice(0, maxLen);
}

function normalizeArtDirection(rawAd, existingAd = {}) {
  const base = existingAd && typeof existingAd === "object" ? { ...existingAd } : {};
  if (!rawAd || typeof rawAd !== "object") {
    return Object.keys(base).length ? base : {};
  }
  const nextPreset = VALID_STYLE_PRESETS.has(String(rawAd.style_preset || "").trim())
    ? String(rawAd.style_preset).trim()
    : base.style_preset || "auto";
  const nextCharNote =
    rawAd.character_note !== undefined
      ? cleanArtString(rawAd.character_note, 1500)
      : cleanArtString(base.character_note, 1500);
  const nextInheritId =
    rawAd.inherit_from_book_id !== undefined
      ? cleanArtString(rawAd.inherit_from_book_id, 120)
      : cleanArtString(base.inherit_from_book_id, 120);
  const rawDensity = String(rawAd.illustration_density || "").trim();
  const nextDensity = VALID_ILLUSTRATION_DENSITIES.has(rawDensity)
    ? rawDensity
    : VALID_ILLUSTRATION_DENSITIES.has(String(base.illustration_density || "").trim())
      ? String(base.illustration_density).trim()
      : "auto";

  // Clear cached style bible / character sheet when teacher explicitly edits style preset, character note, or parent series link
  const presetChanged = rawAd.style_preset !== undefined && nextPreset !== (base.style_preset || "auto");
  const noteChanged =
    rawAd.character_note !== undefined && nextCharNote !== cleanArtString(base.character_note, 1500);
  const inheritChanged =
    rawAd.inherit_from_book_id !== undefined &&
    nextInheritId !== cleanArtString(base.inherit_from_book_id, 120);

  const out = {
    style_preset: nextPreset
  };
  if (nextCharNote) out.character_note = nextCharNote;
  if (nextInheritId) out.inherit_from_book_id = nextInheritId;
  if (nextDensity !== "auto") out.illustration_density = nextDensity;

  const bible =
    rawAd.art_style_bible !== undefined
      ? cleanArtString(rawAd.art_style_bible, 2000)
      : presetChanged || inheritChanged
        ? ""
        : cleanArtString(base.art_style_bible, 2000);
  if (bible) out.art_style_bible = bible;

  const sheet =
    rawAd.character_sheet !== undefined
      ? cleanArtString(rawAd.character_sheet, 2000)
      : presetChanged || noteChanged || inheritChanged
        ? ""
        : cleanArtString(base.character_sheet, 2000);
  if (sheet) out.character_sheet = sheet;

  if (rawAd.has_prepared_art !== undefined) {
    out.has_prepared_art = Boolean(rawAd.has_prepared_art);
  } else if (base.has_prepared_art) {
    out.has_prepared_art = true;
  }
  return out;
}

async function resolveInheritedArtDirection(artDirection, selfBookId = "") {
  const ad = artDirection && typeof artDirection === "object" ? { ...artDirection } : {};
  const cleanedSelfBible = cleanArtString(ad.art_style_bible, 2000);
  const cleanedSelfSheet = cleanArtString(ad.character_sheet, 2000);
  if (cleanedSelfBible) ad.art_style_bible = cleanedSelfBible;
  else delete ad.art_style_bible;
  if (cleanedSelfSheet) ad.character_sheet = cleanedSelfSheet;
  else delete ad.character_sheet;

  const parentRef = cleanArtString(ad.inherit_from_book_id, 120);
  if (!parentRef || parentRef === selfBookId) return ad;

  const pgPool = getPgPool();
  let parentRow = null;
  if (pgPool) {
    const r = await pgPool.query(
      "SELECT id, art_direction_json FROM books WHERE id = $1 OR LOWER(title) = LOWER($1) LIMIT 1",
      [parentRef]
    );
    parentRow = r.rows[0] || null;
  } else {
    parentRow =
      getSqliteDb()
        .prepare("SELECT id, art_direction_json FROM books WHERE id = ? OR LOWER(title) = LOWER(?) LIMIT 1")
        .get(parentRef, parentRef) || null;
  }
  if (!parentRow || parentRow.id === selfBookId) return ad;

  const parentAd = parseJsonField(parentRow.art_direction_json, {});
  const parentBible = cleanArtString(parentAd.art_style_bible, 2000);
  const parentSheet = cleanArtString(parentAd.character_sheet, 2000);
  const next = {
    ...ad,
    inherit_from_book_id: parentRow.id,
    style_preset:
      ad.style_preset && ad.style_preset !== "auto"
        ? ad.style_preset
        : parentAd.style_preset || "auto"
  };
  if (ad.character_note || parentAd.character_note) {
    next.character_note = cleanArtString(ad.character_note || parentAd.character_note, 1500);
  }
  if (parentBible) {
    next.art_style_bible = parentBible;
  }
  if (parentSheet) {
    next.character_sheet = parentSheet;
  }
  return next;
}

async function createBook(payload, options = {}) {
  const academyId = String(options.academyId || DEFAULT_ACADEMY_ID).trim() || DEFAULT_ACADEMY_ID;
  const isSuperAdmin = Boolean(options.isSuperAdmin);
  const allowExternalLlm = options.allowExternalLlm !== undefined ? Boolean(options.allowExternalLlm) : true;
  const visibility =
    isSuperAdmin && ["public", "all_academies", "academy_only"].includes(payload.visibility)
      ? payload.visibility
      : "academy_only";

  const title = String(payload.title || "").trim().slice(0, 120);
  const subtitle_kr = String(payload.subtitle_kr || "신규 등록 영어 원서").trim().slice(0, 120);
  const level = String(payload.level || "Level 2").trim().slice(0, 40);
  const grade_recommended = String(payload.grade_recommended || "초등 전학년").trim().slice(0, 60);
  const learning_goal = normalizeLearningGoal(payload.learning_goal);
  const pages = normalizePagesBlueprint(payload.pages);
  let full_text = String(payload.full_text || "").trim().slice(0, 8000);
  if (!full_text && pages.length > 0) {
    full_text = pages.map((p) => p.sentences.join(" ")).join("\n---\n").slice(0, 8000);
  }
  let korean_text = String(payload.korean_text || "").trim().slice(0, 8000);
  if (!korean_text && pages.length > 0) {
    const krLines = pages.flatMap((p) => p.kr || []).filter(Boolean);
    if (krLines.length > 0) korean_text = krLines.join("\n").slice(0, 8000);
  }
  const cover_theme = ["aqua", "coral", "mint"].includes(payload.cover_theme) ? payload.cover_theme : "aqua";

  if (!title || !full_text) {
    throw new Error("원서 제목과 본문 텍스트를 모두 입력해 주세요.");
  }

  const tHash =
    academyId === DEFAULT_ACADEMY_ID ? hashText(full_text) : hashText(`${academyId}::${full_text}`);
  const customSlug = String(payload.id || "").trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 110);
  const levelSlug = level.toLowerCase().replace(/[^a-z0-9]/g, "") || "lvl";

  const pgPool = getPgPool();
  let resolvedId =
    customSlug ||
    (academyId === DEFAULT_ACADEMY_ID
      ? `bada_${levelSlug}_${tHash.slice(0, 6)}`
      : `acad_${academyId.replace(/[^a-z0-9]/gi, "").slice(-6)}_${levelSlug}_${tHash.slice(0, 6)}`);

  if (!customSlug) {
    const existingByTitle = pgPool
      ? (
          await pgPool.query(
            "SELECT id, academy_id, visibility FROM books WHERE LOWER(title) = LOWER($1) AND academy_id = $2 LIMIT 1",
            [title, academyId]
          )
        ).rows[0]
      : getSqliteDb()
          .prepare("SELECT id, academy_id, visibility FROM books WHERE LOWER(title) = LOWER(?) AND academy_id = ? LIMIT 1")
          .get(title, academyId);
    if (existingByTitle?.id) {
      resolvedId = existingByTitle.id;
    }
  }
  const id = resolvedId;

  const existingConflict = pgPool
    ? (await pgPool.query("SELECT id, academy_id, visibility FROM books WHERE id = $1 LIMIT 1", [id])).rows[0]
    : getSqliteDb().prepare("SELECT id, academy_id, visibility FROM books WHERE id = ? LIMIT 1").get(id);

  if (existingConflict) {
    const ownerAcad = existingConflict.academy_id || DEFAULT_ACADEMY_ID;
    if (!isSuperAdmin && ownerAcad !== academyId) {
      throw new Error("이미 사용 중인 교재 ID입니다.");
    }
  }

  const art_direction = await resolveInheritedArtDirection(normalizeArtDirection(payload.art_direction), id);
  const pagesJsonStr = JSON.stringify(pages);
  const artDirJsonStr = JSON.stringify(art_direction);
  const effectiveAcademyId = existingConflict ? existingConflict.academy_id || DEFAULT_ACADEMY_ID : academyId;
  const effectiveVisibility = existingConflict ? existingConflict.visibility || visibility : visibility;

  const explicitSentenceTranslations = pages.flatMap((p) => {
    const sents = Array.isArray(p?.sentences) ? p.sentences : [];
    const krs = Array.isArray(p?.kr) ? p.kr : [];
    if (sents.length === 0 || krs.length === 0) return [];
    return sents.map((en, i) => ({
      en: String(en || "").trim(),
      kr: String(krs[i] || "").trim()
    }));
  });
  const hasExplicitPageKr =
    explicitSentenceTranslations.length > 0 &&
    explicitSentenceTranslations.every((item) => item.en && item.kr);

  if (pgPool) {
    await pgPool.query(
      `INSERT INTO books (id, title, subtitle_kr, level, grade_recommended, full_text, text_hash, cover_theme, learning_goal, pages_json, art_direction_json, academy_id, visibility)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::jsonb, $12, $13)
       ON CONFLICT (id) DO UPDATE SET
         title = EXCLUDED.title,
         subtitle_kr = EXCLUDED.subtitle_kr,
         level = EXCLUDED.level,
         grade_recommended = EXCLUDED.grade_recommended,
         full_text = EXCLUDED.full_text,
         text_hash = EXCLUDED.text_hash,
         learning_goal = EXCLUDED.learning_goal,
         pages_json = EXCLUDED.pages_json,
         art_direction_json = EXCLUDED.art_direction_json`,
      [id, title, subtitle_kr, level, grade_recommended, full_text, tHash, cover_theme, learning_goal, pagesJsonStr, artDirJsonStr, effectiveAcademyId, effectiveVisibility]
    );
  } else {
    getSqliteDb().prepare(`
      INSERT INTO books (id, title, subtitle_kr, level, grade_recommended, full_text, text_hash, cover_theme, learning_goal, pages_json, art_direction_json, academy_id, visibility)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title,
        subtitle_kr = excluded.subtitle_kr,
        level = excluded.level,
        grade_recommended = excluded.grade_recommended,
        full_text = excluded.full_text,
        text_hash = excluded.text_hash,
        learning_goal = excluded.learning_goal,
        pages_json = excluded.pages_json,
        art_direction_json = excluded.art_direction_json
    `).run(id, title, subtitle_kr, level, grade_recommended, full_text, tHash, cover_theme, learning_goal, pagesJsonStr, artDirJsonStr, effectiveAcademyId, effectiveVisibility);
  }

  const analysis = await getOrExtractVocabAndChunks(full_text, level, id, false, korean_text, {
    allowExternalLlm,
    textHash: tHash,
    explicitSentenceTranslations: hasExplicitPageKr ? explicitSentenceTranslations : null
  });
  return {
    book: {
      id,
      title,
      subtitle_kr,
      level,
      grade_recommended,
      full_text,
      text_hash: tHash,
      cover_theme,
      learning_goal,
      pages,
      art_direction,
      academy_id: effectiveAcademyId,
      visibility: effectiveVisibility,
      vocab: analysis.vocab,
      chunks: analysis.chunks,
      core_expressions: analysis.core_expressions,
      sentence_translations: analysis.sentence_translations,
      speaking_questions: analysis.speaking_questions
    },
    analysis
  };
}

async function updateBook(payload, options = {}) {
  const academyId = String(options.academyId || DEFAULT_ACADEMY_ID).trim() || DEFAULT_ACADEMY_ID;
  const isSuperAdmin = Boolean(options.isSuperAdmin);
  const allowExternalLlm = options.allowExternalLlm !== undefined ? Boolean(options.allowExternalLlm) : true;

  const id = String(payload.id || "").trim();
  const title = String(payload.title || "").trim();
  const subtitle_kr = String(payload.subtitle_kr || "").trim() || "원서 스토리북";
  const level = String(payload.level || "Level 2").trim();
  const grade_recommended = String(payload.grade_recommended || "초등 1~3학년").trim();
  let full_text = String(payload.full_text || "").trim().slice(0, 8000);
  let korean_text = String(payload.korean_text || "").trim().slice(0, 8000);

  if (!id || !title) {
    throw new Error("교재 ID와 제목은 필수입니다.");
  }

  const pgPool = getPgPool();
  let existingRow = null;
  if (pgPool) {
    const r = await pgPool.query("SELECT * FROM books WHERE id = $1 LIMIT 1", [id]);
    existingRow = r.rows[0] || null;
  } else {
    existingRow = getSqliteDb().prepare("SELECT * FROM books WHERE id = ? LIMIT 1").get(id) || null;
  }
  if (!existingRow) {
    throw new Error("해당 원서를 찾을 수 없습니다.");
  }
  const ownerAcademyId = existingRow.academy_id || DEFAULT_ACADEMY_ID;
  if (!isSuperAdmin && ownerAcademyId !== academyId) {
    const err = new Error("수정 권한이 없는 원서입니다.");
    err.statusCode = 403;
    throw err;
  }

  const learning_goal =
    payload.learning_goal !== undefined
      ? normalizeLearningGoal(payload.learning_goal)
      : normalizeLearningGoal(existingRow?.learning_goal);
  const existingPages = parseJsonField(existingRow?.pages_json, []);
  const pages =
    payload.pages !== undefined
      ? normalizePagesBlueprint(payload.pages)
      : existingPages;
  const existingAd = parseJsonField(existingRow?.art_direction_json, {});
  const normalizedAd =
    payload.art_direction !== undefined
      ? normalizeArtDirection(payload.art_direction, existingAd)
      : existingAd;
  const art_direction = await resolveInheritedArtDirection(normalizedAd, id);

  if (!full_text && pages.length > 0) {
    full_text = pages.map((p) => p.sentences.join(" ")).join("\n---\n").slice(0, 8000);
  }
  if (!full_text) {
    throw new Error("영어 원문은 필수입니다.");
  }
  if (!korean_text && pages.length > 0) {
    const krLines = pages.flatMap((p) => p.kr || []).filter(Boolean);
    if (krLines.length > 0) korean_text = krLines.join("\n").slice(0, 8000);
  }

  const tHash =
    ownerAcademyId === DEFAULT_ACADEMY_ID ? hashText(full_text) : hashText(`${ownerAcademyId}::${full_text}`);
  const oldHash = existingRow?.text_hash || "";
  const pagesJsonStr = JSON.stringify(pages);
  const artDirJsonStr = JSON.stringify(art_direction);

  // If full_text changed, copy any existing prepared/uploaded illustrations under old hash over so teacher's uploaded art isn't silently lost
  let migratedIllus = null;
  if (oldHash && oldHash !== tHash) {
    if (pgPool) {
      const vcOld = await pgPool.query(
        "SELECT page_illustrations_json FROM vocab_chunks WHERE text_hash = $1 LIMIT 1",
        [oldHash]
      );
      const oldIllus = parseJsonField(vcOld.rows[0]?.page_illustrations_json, []);
      if (oldIllus.some((p) => p && (p.source === "uploaded" || p.source === "prepared") && p.image_url)) {
        migratedIllus = oldIllus;
      }
      await pgPool.query(
        `UPDATE books
         SET title = $1, subtitle_kr = $2, level = $3, grade_recommended = $4, full_text = $5, text_hash = $6,
             learning_goal = $7, pages_json = $8::jsonb, art_direction_json = $9::jsonb
         WHERE id = $10`,
        [title, subtitle_kr, level, grade_recommended, full_text, tHash, learning_goal, pagesJsonStr, artDirJsonStr, id]
      );
    } else {
      const vcOld = getSqliteDb()
        .prepare("SELECT page_illustrations_json FROM vocab_chunks WHERE text_hash = ? LIMIT 1")
        .get(oldHash);
      const oldIllus = parseJsonField(vcOld?.page_illustrations_json, []);
      if (oldIllus.some((p) => p && (p.source === "uploaded" || p.source === "prepared") && p.image_url)) {
        migratedIllus = oldIllus;
      }
      getSqliteDb()
        .prepare(
          `UPDATE books
           SET title = ?, subtitle_kr = ?, level = ?, grade_recommended = ?, full_text = ?, text_hash = ?,
               learning_goal = ?, pages_json = ?, art_direction_json = ?
           WHERE id = ?`
        )
        .run(title, subtitle_kr, level, grade_recommended, full_text, tHash, learning_goal, pagesJsonStr, artDirJsonStr, id);
    }
  } else if (pgPool) {
    await pgPool.query(
      `UPDATE books
       SET title = $1, subtitle_kr = $2, level = $3, grade_recommended = $4, full_text = $5, text_hash = $6,
           learning_goal = $7, pages_json = $8::jsonb, art_direction_json = $9::jsonb
       WHERE id = $10`,
      [title, subtitle_kr, level, grade_recommended, full_text, tHash, learning_goal, pagesJsonStr, artDirJsonStr, id]
    );
  } else {
    getSqliteDb()
      .prepare(
        `UPDATE books
         SET title = ?, subtitle_kr = ?, level = ?, grade_recommended = ?, full_text = ?, text_hash = ?,
             learning_goal = ?, pages_json = ?, art_direction_json = ?
         WHERE id = ?`
      )
      .run(title, subtitle_kr, level, grade_recommended, full_text, tHash, learning_goal, pagesJsonStr, artDirJsonStr, id);
  }

  const analysis = await getOrExtractVocabAndChunks(full_text, level, id, false, korean_text, {
    allowExternalLlm,
    textHash: tHash
  });
  // Clear cached worksheets synchronously so stale pre-edit translations are never served before regeneration finishes
  if (pgPool) {
    await pgPool.query("UPDATE vocab_chunks SET worksheets_json = '{}'::jsonb WHERE text_hash = $1", [tHash]);
    if (oldHash && oldHash !== tHash) {
      await pgPool.query("UPDATE vocab_chunks SET worksheets_json = '{}'::jsonb WHERE text_hash = $1", [oldHash]);
    }
  } else {
    const clearNow = new Date().toISOString();
    getSqliteDb()
      .prepare("UPDATE vocab_chunks SET worksheets_json = '{}', last_hit_at = ? WHERE text_hash = ?")
      .run(clearNow, tHash);
    if (oldHash && oldHash !== tHash) {
      getSqliteDb()
        .prepare("UPDATE vocab_chunks SET worksheets_json = '{}', last_hit_at = ? WHERE text_hash = ?")
        .run(clearNow, oldHash);
    }
  }
  if (migratedIllus && migratedIllus.length > 0) {
    if (pgPool) {
      await pgPool.query(
        "UPDATE vocab_chunks SET page_illustrations_json = $1::jsonb, last_hit_at = NOW() WHERE text_hash = $2 AND jsonb_array_length(COALESCE(page_illustrations_json, '[]'::jsonb)) = 0",
        [JSON.stringify(migratedIllus), tHash]
      );
    } else {
      getSqliteDb()
        .prepare("UPDATE vocab_chunks SET page_illustrations_json = ?, last_hit_at = ? WHERE text_hash = ? AND length(COALESCE(page_illustrations_json, '')) <= 4")
        .run(JSON.stringify(migratedIllus), new Date().toISOString(), tHash);
    }
  }
  await cleanupOrphanVocabChunks().catch(() => { });

  return {
    book: {
      id,
      title,
      subtitle_kr,
      level,
      grade_recommended,
      full_text,
      text_hash: tHash,
      learning_goal,
      pages,
      art_direction,
      academy_id: ownerAcademyId,
      visibility: existingRow.visibility || "academy_only",
      vocab: analysis.vocab,
      chunks: analysis.chunks,
      core_expressions: analysis.core_expressions,
      sentence_translations: analysis.sentence_translations,
      speaking_questions: analysis.speaking_questions
    },
    analysis
  };
}

async function getBookIllustrations(bookId) {
  const cleanId = String(bookId || "").trim();
  if (!cleanId) return [];

  const pgPool = getPgPool();
  if (pgPool) {
    const bookRes = await pgPool.query("SELECT text_hash FROM books WHERE id = $1 LIMIT 1", [cleanId]);
    if (bookRes.rows.length === 0) return [];
    const tHash = bookRes.rows[0].text_hash;
    const vcRes = await pgPool.query(
      "SELECT page_illustrations_json FROM vocab_chunks WHERE text_hash = $1 LIMIT 1",
      [tHash]
    );
    return parseJsonField(vcRes.rows[0]?.page_illustrations_json, []);
  }

  const sqliteDb = getSqliteDb();
  const bookRow = sqliteDb.prepare("SELECT text_hash FROM books WHERE id = ? LIMIT 1").get(cleanId);
  if (!bookRow) return [];
  const vcRow = sqliteDb
    .prepare("SELECT page_illustrations_json FROM vocab_chunks WHERE text_hash = ? LIMIT 1")
    .get(bookRow.text_hash);
  return parseJsonField(vcRow?.page_illustrations_json, []);
}

const inFlightIllustrationJobs = new Map();
const illustrationJobErrors = new Map();

function sortIllustrationEntries(entries) {
  const story = [];
  let cover = null;
  for (const item of entries || []) {
    if (!item) continue;
    if (item.is_cover || Number(item.page_index) === -1) {
      cover = { ...item, page_index: -1, is_cover: true };
    } else {
      story.push({ ...item, page_index: Number(item.page_index) });
    }
  }
  story.sort((a, b) => a.page_index - b.page_index);
  if (cover) story.push(cover);
  return story;
}

function mergeIllustrationsWithPrepared(existingIllus, generatedIllus, overwritePrepared = false) {
  const byIdx = new Map();
  for (const ex of existingIllus || []) {
    if (!ex || !ex.image_url) continue;
    const isPrep = ex.source === "uploaded" || ex.source === "prepared";
    if (!overwritePrepared && isPrep) {
      byIdx.set(Number(ex.page_index), ex);
    }
  }
  for (const gen of generatedIllus || []) {
    if (!gen) continue;
    const idx = Number(gen.page_index);
    if (!byIdx.has(idx) && gen.image_url) {
      byIdx.set(idx, gen);
    }
  }
  return sortIllustrationEntries(Array.from(byIdx.values()));
}

async function persistBookArtDirection(bookId, nextArtDirection) {
  const pgPool = getPgPool();
  const payload = JSON.stringify(nextArtDirection || {});
  if (pgPool) {
    await pgPool.query("UPDATE books SET art_direction_json = $1::jsonb WHERE id = $2", [payload, bookId]);
  } else {
    getSqliteDb().prepare("UPDATE books SET art_direction_json = ? WHERE id = ?").run(payload, bookId);
  }
}

async function persistVocabChunksIllustrations(tHash, bookId, nextIllus, extractionSource = null) {
  const sorted = sortIllustrationEntries(nextIllus);
  const pgPool = getPgPool();
  if (pgPool) {
    if (extractionSource) {
      await pgPool.query(
        `UPDATE vocab_chunks
         SET page_illustrations_json = $1::jsonb, extraction_source = $2, last_hit_at = NOW()
         WHERE text_hash = $3`,
        [JSON.stringify(sorted), extractionSource, tHash]
      );
    } else {
      await pgPool.query(
        `UPDATE vocab_chunks
         SET page_illustrations_json = $1::jsonb, last_hit_at = NOW()
         WHERE text_hash = $2`,
        [JSON.stringify(sorted), tHash]
      );
    }
    return sorted;
  }

  const now = new Date().toISOString();
  if (extractionSource) {
    getSqliteDb()
      .prepare(
        `UPDATE vocab_chunks
         SET page_illustrations_json = ?, extraction_source = ?, last_hit_at = ?
         WHERE text_hash = ?`
      )
      .run(JSON.stringify(sorted), extractionSource, now, tHash);
  } else {
    getSqliteDb()
      .prepare(
        `UPDATE vocab_chunks
         SET page_illustrations_json = ?, last_hit_at = ?
         WHERE text_hash = ?`
      )
      .run(JSON.stringify(sorted), now, tHash);
  }
  return sorted;
}

async function runEnsureBookIllustrations(cleanId, options = {}) {
  const { force = false, onlyIllustrations = false, overwritePrepared = false } = options;
  const hasExternalKey = Boolean(process.env.OPENAI_API_KEY || process.env.GEMINI_API_KEY);
  if (!hasExternalKey) {
    return { updated: 0, skipped: 0, reason: "no_external_llm_key" };
  }

  const pgPool = getPgPool();
  let b = null;
  let existingRow = null;

  if (pgPool) {
    const { rows: bRows } = await pgPool.query("SELECT * FROM books WHERE id = $1 LIMIT 1", [cleanId]);
    if (bRows.length === 0) return { updated: 0, skipped: 0, reason: "not_found" };
    b = bRows[0];
  } else {
    b = getSqliteDb().prepare("SELECT * FROM books WHERE id = ? LIMIT 1").get(cleanId);
    if (!b) return { updated: 0, skipped: 0, reason: "not_found" };
  }

  const tHash = b.text_hash || hashText(b.full_text);
  const explicitPages = parseJsonField(b.pages_json, []);
  const rawArtDirection = parseJsonField(b.art_direction_json, {});
  const artDirection = await resolveInheritedArtDirection(rawArtDirection, b.id);
  const expectedPages = splitSentencesIntoPages(b.full_text, explicitPages);
  const illusPlan = resolveLevelIllustrationPlan(b.level, expectedPages.length, artDirection);
  const plannedIndices = illusPlan.targetPageIndices;
  const expectedPageCount = plannedIndices.length;

  if (pgPool) {
    const existingRes = await pgPool.query(
      "SELECT extraction_source, page_illustrations_json FROM vocab_chunks WHERE text_hash = $1 LIMIT 1",
      [tHash]
    );
    existingRow = existingRes.rows[0] || null;
  } else {
    existingRow =
      getSqliteDb()
        .prepare("SELECT extraction_source, page_illustrations_json FROM vocab_chunks WHERE text_hash = ? LIMIT 1")
        .get(tHash) || null;
  }

  const src = existingRow?.extraction_source || "";
  const existingIllus = parseJsonField(existingRow?.page_illustrations_json, []);
  const existingStoryPages = existingIllus.filter(
    (p) => p && !p.is_cover && Number(p.page_index) >= 0 && p.image_url
  );
  const hasCover = existingIllus.some((p) => Boolean(p?.is_cover) && Boolean(p?.image_url));

  if (!force && artDirection.has_prepared_art && (existingStoryPages.length > 0 || hasCover)) {
    return { updated: 0, skipped: 1, reason: "prepared_art", engine: pgPool ? "postgresql" : "sqlite" };
  }
  if (
    !force &&
    src.startsWith("EXTERNAL_LLM_") &&
    hasCover &&
    existingStoryPages.length >= expectedPageCount
  ) {
    return { updated: 0, skipped: 1, engine: pgPool ? "postgresql" : "sqlite" };
  }

  const preparedIndices = new Set(
    overwritePrepared
      ? []
      : existingIllus
          .filter((p) => p && (p.source === "uploaded" || p.source === "prepared") && p.image_url)
          .map((p) => Number(p.page_index))
  );
  const targetMissing =
    preparedIndices.size > 0
      ? [-1, ...plannedIndices.map((idx) => Number(idx))].filter((idx) => !preparedIndices.has(idx))
      : null;

  // Ensure baseline vocab_chunks row exists before streaming incremental illustrations
  if (!existingRow) {
    await getOrExtractVocabAndChunks(b.full_text, b.level, b.id, true, "", null).catch(() => {});
  }

  let liveIllus = [...existingIllus];
  let persistQueue = Promise.resolve();
  let savedMetaOnce = false;
  const handleImageGenerated = (entry, meta) => {
    persistQueue = persistQueue.then(async () => {
      if (!entry || !entry.image_url) return;
      const idx = Number(entry.page_index);
      if (!overwritePrepared && preparedIndices.has(idx)) return;
      liveIllus = sortIllustrationEntries([
        ...liveIllus.filter((p) => Number(p?.page_index) !== idx),
        entry
      ]);
      await persistVocabChunksIllustrations(tHash, b.id, liveIllus, "EXTERNAL_LLM_OPENAI");
      if (!savedMetaOnce && (meta?.art_style_bible || meta?.character_sheet)) {
        savedMetaOnce = true;
        await persistBookArtDirection(b.id, {
          ...artDirection,
          ...(artDirection.art_style_bible
            ? {}
            : meta.art_style_bible
              ? { art_style_bible: meta.art_style_bible }
              : {}),
          ...(artDirection.character_sheet
            ? {}
            : meta.character_sheet
              ? { character_sheet: meta.character_sheet }
              : {})
        }).catch(() => {});
      }
    });
    return persistQueue;
  };

  if (onlyIllustrations) {
    if (targetMissing && targetMissing.length === 0) {
      return { updated: 0, skipped: 1, reason: "all_prepared", engine: pgPool ? "postgresql" : "sqlite" };
    }
    const genRes = await generatePageIllustrationsWithLLM({
      title: b.title,
      fullText: b.full_text,
      level: b.level,
      pages: expectedPages,
      artDirection,
      onlyMissingPageIndices: targetMissing,
      onImageGenerated: handleImageGenerated,
      returnMeta: true
    });
    await persistQueue;
    const nextIllus = mergeIllustrationsWithPrepared(existingIllus, genRes.illustrations, overwritePrepared);
    if (!Array.isArray(nextIllus) || !nextIllus.some((p) => !p.is_cover && p.image_url)) {
      throw new Error("삽화 이미지를 생성하지 못했습니다.");
    }
    await persistVocabChunksIllustrations(tHash, b.id, nextIllus, "EXTERNAL_LLM_OPENAI");
    if (!artDirection.art_style_bible || !artDirection.character_sheet) {
      await persistBookArtDirection(b.id, {
        ...artDirection,
        ...(genRes.art_style_bible && !artDirection.art_style_bible
          ? { art_style_bible: genRes.art_style_bible }
          : {}),
        ...(genRes.character_sheet && !artDirection.character_sheet
          ? { character_sheet: genRes.character_sheet }
          : {})
      }).catch(() => {});
    }
    return {
      updated: 1,
      skipped: 0,
      engine: pgPool ? "postgresql" : "sqlite",
      pageCount: nextIllus.filter((p) => !p.is_cover && p.image_url).length,
      hasCover: nextIllus.some((p) => Boolean(p.is_cover) && Boolean(p.image_url))
    };
  }

  const extracted = await analyzeTextWithLLMAsync(b.full_text, b.level, "", b.title, {
    pages: expectedPages,
    artDirection,
    onlyMissingPageIndices: targetMissing,
    skipIllustrations: Boolean(targetMissing && targetMissing.length === 0),
    onImageGenerated: handleImageGenerated
  });
  await persistQueue;
  const finalIllus = mergeIllustrationsWithPrepared(
    existingIllus,
    extracted.page_illustrations || [],
    overwritePrepared
  );
  const providerTag =
    extracted.llm_provider && extracted.llm_provider !== "local_deterministic"
      ? `EXTERNAL_LLM_${String(extracted.llm_provider).toUpperCase()}`
      : "LIVE_LLM_EXTRACTED";

  if (pgPool) {
    await pgPool.query(
      `INSERT INTO vocab_chunks (
         text_hash, book_id, raw_text, vocab_json, chunks_json, core_expressions_json,
         sentence_translations_json, speaking_questions_json, page_illustrations_json,
         lookup_count, extraction_source, last_hit_at
       ) VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb, 1, $10, NOW())
       ON CONFLICT (text_hash) DO UPDATE SET
         book_id = EXCLUDED.book_id,
         vocab_json = EXCLUDED.vocab_json,
         chunks_json = EXCLUDED.chunks_json,
         core_expressions_json = EXCLUDED.core_expressions_json,
         sentence_translations_json = EXCLUDED.sentence_translations_json,
         speaking_questions_json = EXCLUDED.speaking_questions_json,
         page_illustrations_json = EXCLUDED.page_illustrations_json,
         extraction_source = EXCLUDED.extraction_source,
         last_hit_at = NOW()`,
      [
        tHash,
        b.id,
        b.full_text.trim(),
        JSON.stringify(extracted.vocab),
        JSON.stringify(extracted.chunks),
        JSON.stringify(extracted.core_expressions),
        JSON.stringify(extracted.sentence_translations),
        JSON.stringify(extracted.speaking_questions),
        JSON.stringify(finalIllus),
        providerTag
      ]
    );
  } else {
    const now = new Date().toISOString();
    getSqliteDb()
      .prepare(
        `INSERT INTO vocab_chunks (
           text_hash, book_id, raw_text, vocab_json, chunks_json, core_expressions_json,
           sentence_translations_json, speaking_questions_json, page_illustrations_json,
           lookup_count, extraction_source, created_at, last_hit_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
         ON CONFLICT(text_hash) DO UPDATE SET
           book_id = excluded.book_id,
           vocab_json = excluded.vocab_json,
           chunks_json = excluded.chunks_json,
           core_expressions_json = excluded.core_expressions_json,
           sentence_translations_json = excluded.sentence_translations_json,
           speaking_questions_json = excluded.speaking_questions_json,
           page_illustrations_json = excluded.page_illustrations_json,
           extraction_source = excluded.extraction_source,
           last_hit_at = excluded.last_hit_at`
      )
      .run(
        tHash,
        b.id,
        b.full_text.trim(),
        JSON.stringify(extracted.vocab),
        JSON.stringify(extracted.chunks),
        JSON.stringify(extracted.core_expressions),
        JSON.stringify(extracted.sentence_translations),
        JSON.stringify(extracted.speaking_questions),
        JSON.stringify(finalIllus),
        providerTag,
        now,
        now
      );
  }

  if (extracted.art_direction_meta && (extracted.art_direction_meta.art_style_bible || extracted.art_direction_meta.character_sheet)) {
    await persistBookArtDirection(b.id, {
      ...artDirection,
      ...(artDirection.art_style_bible
        ? { art_style_bible: artDirection.art_style_bible }
        : extracted.art_direction_meta.art_style_bible
          ? { art_style_bible: extracted.art_direction_meta.art_style_bible }
          : {}),
      ...(artDirection.character_sheet
        ? { character_sheet: artDirection.character_sheet }
        : extracted.art_direction_meta.character_sheet
          ? { character_sheet: extracted.art_direction_meta.character_sheet }
          : {})
    }).catch(() => {});
  }
  return {
    updated: 1,
    skipped: 0,
    engine: pgPool ? "postgresql" : "sqlite",
    pageCount: finalIllus.filter((p) => !p.is_cover && p.image_url).length,
    hasCover: finalIllus.some((p) => Boolean(p.is_cover) && Boolean(p.image_url))
  };
}

async function ensureBookIllustrations(bookId, options = {}) {
  const cleanId = String(bookId || "").trim();
  if (!cleanId) return { updated: 0, skipped: 0, reason: "missing_book_id" };
  if (inFlightIllustrationJobs.has(cleanId)) {
    return inFlightIllustrationJobs.get(cleanId);
  }
  illustrationJobErrors.set(cleanId, null);
  const job = runEnsureBookIllustrations(cleanId, options)
    .catch((err) => {
      illustrationJobErrors.set(cleanId, err?.message || "illustration_failed");
      throw err;
    })
    .finally(() => {
      inFlightIllustrationJobs.delete(cleanId);
    });
  inFlightIllustrationJobs.set(cleanId, job);
  return job;
}

async function uploadBookIllustration({ bookId, pageIndex, imageDataUrl, sceneCaptionKr = "" }) {
  const cleanId = String(bookId || "").trim();
  const targetIdx = Number(pageIndex);
  const cleanUrl = String(imageDataUrl || "").trim();
  if (!cleanId || !Number.isInteger(targetIdx) || targetIdx < -1) {
    throw new Error("유효한 교재 ID와 페이지 번호가 필요합니다.");
  }
  const validDataUrl = /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(cleanUrl);
  const validPath = cleanUrl.startsWith("/assets/") || cleanUrl.startsWith("/book-assets/");
  if (!validDataUrl && !validPath) {
    throw new Error("지원되는 이미지 형식(JPG/PNG/WebP data URI 또는 정적 경로)만 업로드할 수 있습니다.");
  }

  const pgPool = getPgPool();
  let b = null;
  if (pgPool) {
    const r = await pgPool.query("SELECT * FROM books WHERE id = $1 LIMIT 1", [cleanId]);
    b = r.rows[0] || null;
  } else {
    b = getSqliteDb().prepare("SELECT * FROM books WHERE id = ? LIMIT 1").get(cleanId) || null;
  }
  if (!b) throw new Error("해당 원서를 찾을 수 없습니다.");

  const tHash = b.text_hash || hashText(b.full_text);
  let existingIllus = await getBookIllustrations(cleanId);
  if (pgPool) {
    const vcCheck = await pgPool.query("SELECT 1 FROM vocab_chunks WHERE text_hash = $1 LIMIT 1", [tHash]);
    if (vcCheck.rows.length === 0) {
      await getOrExtractVocabAndChunks(b.full_text, b.level, cleanId, false, "");
    }
  } else {
    const vcCheck = getSqliteDb().prepare("SELECT 1 FROM vocab_chunks WHERE text_hash = ? LIMIT 1").get(tHash);
    if (!vcCheck) {
      await getOrExtractVocabAndChunks(b.full_text, b.level, cleanId, false, "");
    }
  }

  const isCover = targetIdx === -1;
  const prevMatch = existingIllus.find((p) => Number(p?.page_index) === targetIdx);
  const nextEntry = {
    page_index: targetIdx,
    ...(isCover ? { is_cover: true } : {}),
    scene_caption_kr:
      String(sceneCaptionKr || "").trim() ||
      prevMatch?.scene_caption_kr ||
      (isCover ? "직접 등록 표지" : `Page ${targetIdx + 1} 삽화`),
    key_objects: prevMatch?.key_objects || [],
    image_url: cleanUrl,
    source: "uploaded"
  };

  const merged = sortIllustrationEntries([
    ...existingIllus.filter((p) => Number(p?.page_index) !== targetIdx),
    nextEntry
  ]);
  const saved = await persistVocabChunksIllustrations(tHash, cleanId, merged);

  const curAd = parseJsonField(b.art_direction_json, {});
  await persistBookArtDirection(cleanId, { ...curAd, has_prepared_art: true }).catch(() => {});

  return { page_illustrations: saved, entry: nextEntry };
}

async function savePreparedBookIllustrations(bookId, entries = [], artDirectionPatch = {}) {
  const cleanId = String(bookId || "").trim();
  if (!cleanId) throw new Error("교재 ID가 필요합니다.");
  const pgPool = getPgPool();
  let b = null;
  if (pgPool) {
    const r = await pgPool.query("SELECT * FROM books WHERE id = $1 LIMIT 1", [cleanId]);
    b = r.rows[0] || null;
  } else {
    b = getSqliteDb().prepare("SELECT * FROM books WHERE id = ? LIMIT 1").get(cleanId) || null;
  }
  if (!b) throw new Error("해당 원서를 찾을 수 없습니다.");

  const tHash = b.text_hash || hashText(b.full_text);
  const normalized = sortIllustrationEntries(
    (entries || [])
      .filter((e) => e && e.image_url)
      .map((e) => ({
        page_index: Number(e.page_index),
        ...(e.is_cover || Number(e.page_index) === -1 ? { is_cover: true } : {}),
        scene_caption_kr: String(e.scene_caption_kr || ""),
        key_objects: Array.isArray(e.key_objects) ? e.key_objects : [],
        image_url: String(e.image_url),
        source: e.source || "prepared"
      }))
  );

  const existingIllus = await getBookIllustrations(cleanId);
  const replaced = mergeIllustrationsWithPrepared(normalized, existingIllus, false);
  const saved = await persistVocabChunksIllustrations(tHash, cleanId, replaced, "PREPARED_ART_IMPORTED");

  const curAd = parseJsonField(b.art_direction_json, {});
  await persistBookArtDirection(cleanId, {
    ...curAd,
    ...artDirectionPatch,
    has_prepared_art: true
  }).catch(() => {});

  return { page_illustrations: saved };
}

async function regenerateSingleBookIllustration({
  bookId,
  pageIndex,
  customPromptHint = "",
  artDirectionOverride = null
}) {
  const cleanId = String(bookId || "").trim();
  const targetIdx = Number(pageIndex);
  if (!cleanId || !Number.isInteger(targetIdx) || targetIdx < -1) {
    throw new Error("유효한 교재 ID와 페이지 번호가 필요합니다.");
  }

  const pgPool = getPgPool();
  let b = null;
  if (pgPool) {
    const r = await pgPool.query("SELECT * FROM books WHERE id = $1 LIMIT 1", [cleanId]);
    b = r.rows[0] || null;
  } else {
    b = getSqliteDb().prepare("SELECT * FROM books WHERE id = ? LIMIT 1").get(cleanId) || null;
  }
  if (!b) throw new Error("해당 원서를 찾을 수 없습니다.");

  const tHash = b.text_hash || hashText(b.full_text);
  const explicitPages = parseJsonField(b.pages_json, []);
  const savedAd = parseJsonField(b.art_direction_json, {});
  const baseMergedAd = artDirectionOverride
    ? normalizeArtDirection(artDirectionOverride, savedAd)
    : savedAd;
  const mergedAd = await resolveInheritedArtDirection(baseMergedAd, cleanId);

  const genRes = await regenerateSinglePageIllustrationWithLLM({
    title: b.title,
    level: b.level,
    fullText: b.full_text,
    pages: explicitPages,
    pageIndex: targetIdx,
    customPromptHint,
    artDirection: mergedAd
  });

  const existingIllus = await getBookIllustrations(cleanId);
  const updatedList = sortIllustrationEntries([
    ...existingIllus.filter((p) => Number(p?.page_index) !== targetIdx),
    genRes.entry
  ]);
  const saved = await persistVocabChunksIllustrations(tHash, cleanId, updatedList, "EXTERNAL_LLM_OPENAI");

  await persistBookArtDirection(cleanId, {
    ...mergedAd,
    ...(genRes.art_style_bible ? { art_style_bible: genRes.art_style_bible } : {}),
    ...(genRes.character_sheet ? { character_sheet: genRes.character_sheet } : {})
  }).catch(() => {});

  return { page_illustrations: saved, entry: genRes.entry };
}

async function getBookCoverBuffer(bookId) {
  const illus = await getBookIllustrations(bookId);
  const cover = illus.find((p) => p && (p.is_cover || Number(p.page_index) === -1) && p.image_url);
  if (!cover || !cover.image_url) return null;
  const imgUrl = String(cover.image_url).trim();
  const m = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(imgUrl);
  if (m) {
    return {
      mimeType: m[1],
      buffer: Buffer.from(m[2], "base64")
    };
  }
  if (imgUrl.startsWith("/assets/") || imgUrl.startsWith("/book-assets/")) {
    const rel = imgUrl.replace(/^\/+/, "");
    for (const root of [path.resolve(__dirname, "..", "public"), path.resolve(__dirname, "..", "dist")]) {
      const candidate = path.resolve(root, rel);
      if (candidate.startsWith(root + path.sep) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        const ext = path.extname(candidate).toLowerCase();
        const mimeType =
          ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
        return { mimeType, buffer: fs.readFileSync(candidate) };
      }
    }
  }
  return null;
}

async function getIllustrationJobStatus(bookId) {
  const cleanId = String(bookId || "").trim();
  const illus = await getBookIllustrations(cleanId);
  const storyPages = illus.filter((p) => p && !p.is_cover && Number(p.page_index) >= 0 && p.image_url);
  const hasCover = illus.some((p) => p && (p.is_cover || Number(p.page_index) === -1) && p.image_url);

  let expectedPageCount = 0;
  try {
    const pgPool = getPgPool();
    let b = null;
    if (pgPool) {
      const r = await pgPool.query("SELECT full_text, pages_json FROM books WHERE id = $1 LIMIT 1", [cleanId]);
      b = r.rows[0] || null;
    } else {
      b = getSqliteDb().prepare("SELECT full_text, pages_json FROM books WHERE id = ? LIMIT 1").get(cleanId) || null;
    }
    if (b) {
      expectedPageCount = splitSentencesIntoPages(b.full_text, parseJsonField(b.pages_json, [])).length;
    }
  } catch (_) {
    // ignore metadata read hiccup
  }

  return {
    bookId: cleanId,
    running: inFlightIllustrationJobs.has(cleanId),
    lastError: illustrationJobErrors.get(cleanId) || null,
    hasCover,
    pageCount: storyPages.length,
    expectedPageCount
  };
}

async function reanalyzeAllBooksWithLLM({ force = false } = {}) {
  const hasExternalKey = Boolean(process.env.OPENAI_API_KEY || process.env.GEMINI_API_KEY);
  if (!hasExternalKey && !force) {
    return { updated: 0, skipped: 0, reason: "no_external_llm_key" };
  }

  let updated = 0;
  let skipped = 0;
  const pgPool = getPgPool();

  if (pgPool) {
    if (force) {
      await pgPool.query("UPDATE vocab_chunks SET page_illustrations_json = '[]'::jsonb");
    }
    const { rows: books } = await pgPool.query("SELECT id FROM books ORDER BY id");
    for (const b of books) {
      const res = await ensureBookIllustrations(b.id);
      updated += res.updated || 0;
      skipped += res.skipped || 0;
    }
    return { updated, skipped, engine: "postgresql" };
  }

  const sqliteDb = getSqliteDb();
  if (force) {
    sqliteDb.exec("UPDATE vocab_chunks SET page_illustrations_json = '[]'");
  }
  const books = sqliteDb.prepare("SELECT id FROM books ORDER BY id").all();
  for (const b of books) {
    const res = await ensureBookIllustrations(b.id);
    updated += res.updated || 0;
    skipped += res.skipped || 0;
  }
  return { updated, skipped, engine: "sqlite" };
}

let cachedVocabImageMap = null;

const CONCRETE_SWAP_GALLERY = [
  { word: "dog", meaning_kr: "강아지" },
  { word: "cat", meaning_kr: "고양이" },
  { word: "bear", meaning_kr: "곰" },
  { word: "bird", meaning_kr: "새" },
  { word: "star", meaning_kr: "별" },
  { word: "sun", meaning_kr: "태양" },
  { word: "moon", meaning_kr: "달" },
  { word: "cake", meaning_kr: "케이크" },
  { word: "apple", meaning_kr: "사과" },
  { word: "flower", meaning_kr: "꽃" },
  { word: "tree", meaning_kr: "나무" },
  { word: "boat", meaning_kr: "배" },
  { word: "car", meaning_kr: "자동차" },
  { word: "book", meaning_kr: "책" },
  { word: "ball", meaning_kr: "공" },
  { word: "hat", meaning_kr: "모자" },
  { word: "house", meaning_kr: "집" },
  { word: "duck", meaning_kr: "오리" },
  { word: "lion", meaning_kr: "사자" },
  { word: "rainbow", meaning_kr: "무지개" },
  { word: "dolphin", meaning_kr: "돌고래" },
  { word: "ship", meaning_kr: "큰 배" }
];

function getVocabIllustrationLookup() {
  if (cachedVocabImageMap) return cachedVocabImageMap;
  const fs = require("node:fs");
  const path = require("node:path");
  const map = new Map();
  try {
    const masterPath = path.resolve(__dirname, "..", "data", "vocab_master.json");
    if (fs.existsSync(masterPath)) {
      const master = JSON.parse(fs.readFileSync(masterPath, "utf8"));
      for (const w of master.words || []) {
        if (w.word && w.image_url) {
          map.set(String(w.word).trim().toLowerCase(), String(w.image_url));
        }
      }
    }
  } catch (err) {
    console.warn("⚠️ [BADA Worksheet] vocab_master 이미지 로드 실패:", err.message);
  }
  cachedVocabImageMap = map;
  return map;
}

function findVocabImage(rawWord) {
  const map = getVocabIllustrationLookup();
  const clean = String(rawWord || "").toLowerCase().replace(/[^a-z]/g, "");
  if (!clean) return null;
  if (map.has(clean)) return map.get(clean);

  const candidates = [];
  if (clean.endsWith("ies") && clean.length > 4) candidates.push(`${clean.slice(0, -3)}y`);
  if (clean.endsWith("es") && clean.length > 3) candidates.push(clean.slice(0, -2));
  if (clean.endsWith("s") && clean.length > 2) candidates.push(clean.slice(0, -1));
  if (clean.endsWith("ing") && clean.length > 5) {
    const base = clean.slice(0, -3);
    candidates.push(base, `${base}e`);
    if (base.length > 2 && base[base.length - 1] === base[base.length - 2]) {
      candidates.push(base.slice(0, -1));
    }
  }
  if (clean.endsWith("ed") && clean.length > 4) {
    const base = clean.slice(0, -2);
    candidates.push(base, `${base}e`);
  }

  for (const cand of candidates) {
    if (map.has(cand)) return map.get(cand);
  }
  return null;
}

function repairMissingWordBlank(word, existingMissing, existingAnswer) {
  const clean = String(word || "").trim();
  if (
    clean &&
    typeof existingMissing === "string" &&
    existingMissing.length === clean.length &&
    existingMissing.includes("_") &&
    existingAnswer
  ) {
    return { missing_word: existingMissing, missing_answer: existingAnswer };
  }
  const letters = clean.split("");
  const alphaIndices = [];
  for (let i = 0; i < letters.length; i += 1) {
    if (/[a-zA-Z]/.test(letters[i])) alphaIndices.push(i);
  }
  const middleVowel = alphaIndices.find(
    (idx, pos) => pos > 0 && pos < alphaIndices.length - 1 && /[aeiouAEIOU]/.test(letters[idx])
  );
  const pickIdx =
    middleVowel !== undefined
      ? middleVowel
      : alphaIndices[Math.floor(alphaIndices.length / 2)] ?? 0;
  return {
    missing_word: letters.map((ch, i) => (i === pickIdx ? "_" : ch)).join(""),
    missing_answer: letters[pickIdx] || clean[0] || ""
  };
}

function enrichWorksheetsWithVocabImages(worksheets) {
  if (!worksheets || typeof worksheets !== "object") return worksheets;

  const vocabItems = Array.isArray(worksheets.vocab_items)
    ? worksheets.vocab_items.map((v) => {
      const repaired = repairMissingWordBlank(v.word, v.missing_word, v.missing_answer);
      return {
        ...v,
        ...repaired,
        image_url: v.image_url || findVocabImage(v.word) || null
      };
    })
    : [];

  const patternSwaps = Array.isArray(worksheets.pattern_swaps)
    ? worksheets.pattern_swaps.map((p, idx) => {
      const rawOpts = Array.isArray(p.swap_options) ? p.swap_options : [];
      const withImgs = rawOpts
        .map((o) => ({
          word: o.word,
          meaning_kr: o.meaning_kr,
          image_url: o.image_url || findVocabImage(o.word) || null
        }))
        .filter((o) => Boolean(o.image_url));

      const seen = new Set(withImgs.map((o) => o.word.toLowerCase()));
      const galleryStart = (idx * 4) % CONCRETE_SWAP_GALLERY.length;
      for (let k = 0; k < CONCRETE_SWAP_GALLERY.length && withImgs.length < 4; k += 1) {
        const item = CONCRETE_SWAP_GALLERY[(galleryStart + k) % CONCRETE_SWAP_GALLERY.length];
        if (seen.has(item.word)) continue;
        const img = findVocabImage(item.word);
        if (!img) continue;
        seen.add(item.word);
        withImgs.push({ word: item.word, meaning_kr: item.meaning_kr, image_url: img });
      }

      return {
        ...p,
        swap_options: withImgs.slice(0, 4)
      };
    })
    : [];

  return {
    ...worksheets,
    vocab_items: vocabItems,
    pattern_swaps: patternSwaps
  };
}

const inFlightWorksheetJobs = new Map();

async function runGetOrCreateBookWorksheets(cleanId, force = false, options = {}) {
  const allowAiGeneration = options?.allowAiGeneration !== undefined ? Boolean(options.allowAiGeneration) : true;
  const pgPool = getPgPool();
  let bookRow = null;
  let vcRow = null;

  if (pgPool) {
    const { rows: bRows } = await pgPool.query("SELECT * FROM books WHERE id = $1 LIMIT 1", [cleanId]);
    bookRow = bRows[0] || null;
    if (!bookRow) throw new Error("해당 원서를 찾을 수 없습니다.");
    const tHash = bookRow.text_hash || hashText(bookRow.full_text);
    const { rows: vcRows } = await pgPool.query(
      `SELECT vocab_json, chunks_json, sentence_translations_json, worksheets_json
       FROM vocab_chunks WHERE text_hash = $1 LIMIT 1`,
      [tHash]
    );
    vcRow = vcRows[0] || null;
  } else {
    const sqliteDb = getSqliteDb();
    bookRow = sqliteDb.prepare("SELECT * FROM books WHERE id = ? LIMIT 1").get(cleanId) || null;
    if (!bookRow) throw new Error("해당 원서를 찾을 수 없습니다.");
    const tHash = bookRow.text_hash || hashText(bookRow.full_text);
    vcRow =
      sqliteDb
        .prepare(
          `SELECT vocab_json, chunks_json, sentence_translations_json, worksheets_json
           FROM vocab_chunks WHERE text_hash = ? LIMIT 1`
        )
        .get(tHash) || null;
  }

  const currentGoal = normalizeLearningGoal(bookRow.learning_goal);
  const existingWs = parseJsonField(vcRow?.worksheets_json, {});
  const goalMatches =
    (!existingWs.learning_goal && currentGoal === "story_comprehension") ||
    existingWs.learning_goal === currentGoal;
  if (
    !force &&
    goalMatches &&
    existingWs &&
    Number(existingWs.version) >= 2 &&
    Array.isArray(existingWs.vocab_items) &&
    Array.isArray(existingWs.chunk_items) &&
    Array.isArray(existingWs.sentence_items)
  ) {
    return enrichWorksheetsWithVocabImages(existingWs);
  }

  if (!allowAiGeneration) {
    const err = new Error("이 학원은 AI 학습지 생성 기능이 비활성화되어 있습니다.");
    err.statusCode = 403;
    throw err;
  }

  const hydratedBook = {
    ...bookRow,
    learning_goal: currentGoal,
    vocab: parseJsonField(vcRow?.vocab_json, []),
    chunks: parseJsonField(vcRow?.chunks_json, []),
    sentence_translations: parseJsonField(vcRow?.sentence_translations_json, [])
  };

  const rawWorksheets = await generateBookWorksheetsWithLLM(hydratedBook);
  const worksheets = {
    ...enrichWorksheetsWithVocabImages(rawWorksheets),
    learning_goal: currentGoal
  };
  const tHash = bookRow.text_hash || hashText(bookRow.full_text);

  if (pgPool) {
    await pgPool.query(
      "UPDATE vocab_chunks SET worksheets_json = $1::jsonb WHERE text_hash = $2",
      [JSON.stringify(worksheets), tHash]
    );
  } else {
    getSqliteDb()
      .prepare("UPDATE vocab_chunks SET worksheets_json = ? WHERE text_hash = ?")
      .run(JSON.stringify(worksheets), tHash);
  }

  return worksheets;
}

async function getOrCreateBookWorksheets(bookId, force = false, options = {}) {
  const cleanId = String(bookId || "").trim();
  if (!cleanId) throw new Error("교재 ID가 필요합니다.");

  const existing = inFlightWorksheetJobs.get(cleanId);
  if (existing) {
    if (!force || existing.force) {
      return existing.promise;
    }
    await existing.promise.catch(() => {});
  }

  const promise = runGetOrCreateBookWorksheets(cleanId, force, options).finally(() => {
    const cur = inFlightWorksheetJobs.get(cleanId);
    if (cur && cur.promise === promise) {
      inFlightWorksheetJobs.delete(cleanId);
    }
  });
  inFlightWorksheetJobs.set(cleanId, { promise, force: Boolean(force) });
  return promise;
}

async function seedRawBooksFromDiskIfNeeded() {
  const { loadBookMetaFromDir, sortBookDirsTopologically } = require("../scripts/raw-book-parser");
  const baseDir = path.resolve(__dirname, "..", "data", "books");
  if (!fs.existsSync(baseDir)) {
    return { imported: 0, skipped: 0, total: 0 };
  }

  const rawDirs = fs
    .readdirSync(baseDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("_"))
    .map((entry) => path.join(baseDir, entry.name));

  if (rawDirs.length === 0) {
    return { imported: 0, skipped: 0, total: 0 };
  }

  const orderedDirs = sortBookDirsTopologically(rawDirs);
  const pgPool = getPgPool();
  const existingRows = pgPool
    ? (await pgPool.query("SELECT id, title FROM books WHERE academy_id = $1", [DEFAULT_ACADEMY_ID])).rows
    : getSqliteDb().prepare("SELECT id, title FROM books WHERE academy_id = ?").all(DEFAULT_ACADEMY_ID);
  const existingTitleToId = new Map();
  for (const row of existingRows) {
    if (row?.title) {
      existingTitleToId.set(String(row.title).trim().toLowerCase(), row.id);
    }
  }

  let imported = 0;
  let skipped = 0;

  for (const absDir of orderedDirs) {
    let meta = null;
    try {
      meta = loadBookMetaFromDir(absDir).meta;
    } catch (_) {
      continue;
    }
    const cleanTitle = String(meta?.title || "").trim();
    const fullText =
      String(meta?.full_text || "").trim() ||
      (Array.isArray(meta?.pages)
        ? meta.pages
            .map((p) => (Array.isArray(p?.sentences) ? p.sentences.join(" ") : ""))
            .filter(Boolean)
            .join("\n---\n")
        : "");
    if (!cleanTitle || !fullText) continue;

    const titleKey = cleanTitle.toLowerCase();
    if (existingTitleToId.has(titleKey)) {
      skipped += 1;
      continue;
    }

    const artDir = meta.art_direction && typeof meta.art_direction === "object" ? { ...meta.art_direction } : {};
    if (artDir.inherit_from_book_id) {
      const mapped = existingTitleToId.get(String(artDir.inherit_from_book_id).trim().toLowerCase());
      if (mapped) artDir.inherit_from_book_id = mapped;
    }

    const created = await createBook(
      {
        id: meta.id,
        title: cleanTitle,
        subtitle_kr: meta.subtitle_kr,
        level: meta.level || "Level 2",
        grade_recommended: meta.grade_recommended || "초등 1~3학년",
        cover_theme: meta.cover_theme || "aqua",
        learning_goal: meta.learning_goal || "story_comprehension",
        pages: Array.isArray(meta.pages) ? meta.pages : [],
        art_direction: artDir,
        full_text: fullText,
        korean_text: meta.korean_text || ""
      },
      { academyId: DEFAULT_ACADEMY_ID, allowExternalLlm: false }
    );
    existingTitleToId.set(titleKey, created.book.id);
    imported += 1;
  }

  return {
    imported,
    skipped,
    total: orderedDirs.length,
    engine: pgPool ? "postgresql" : "sqlite"
  };
}

module.exports = {
  getBookMetaById,
  needsReanalysis,
  getOrExtractVocabAndChunksSqlite,
  getOrExtractVocabAndChunks,
  cleanupOrphanVocabChunks,
  createBook,
  updateBook,
  seedRawBooksFromDiskIfNeeded,
  getBookIllustrations,
  getBookCoverBuffer,
  ensureBookIllustrations,
  getIllustrationJobStatus,
  reanalyzeAllBooksWithLLM,
  uploadBookIllustration,
  savePreparedBookIllustrations,
  regenerateSingleBookIllustration,
  getOrCreateBookWorksheets,
  findVocabImage,
  enrichWorksheetsWithVocabImages
};
