/**
 * Idempotent Seeder for the 12 Original BADA Popo Phonics Decodable Books (Step 1~4)
 * Works identically on PostgreSQL (primary) and SQLite (fallback).
 */

const fs = require("node:fs");
const path = require("node:path");
const { getPgPool, getSqliteDb, parseJsonField, hashText } = require("./connection");

const DATA_PATH = path.join(__dirname, "..", "data", "phonics_decodable_books.json");

const EXTRA_STORY_WORD_MEANINGS = {
  popo: "아기 고래 포포",
  pip: "꼬마 물고기 핍",
  nat: "아기 거북이 냇",
  kim: "탐험가 킴",
  red: "빨간 암탉 레드",
  ben: "모험 친구 벤",
  meg: "개구리 메그",
  jen: "친구 젠",
  max: "친구 맥스",
  chips: "감자칩",
  shells: "조개껍데기",
  hops: "폴짝 뛰어오르다",
  runs: "달려가다",
  gets: "얻다, 되다",
  digs: "파다",
  nods: "고개를 끄덕이다",
  taps: "톡 두드리다",
  nips: "살짝 물다",
  pats: "토닥이다",
  sips: "홀짝 마시다",
  naps: "낮잠을 자다",
  tips: "기울이다",
  sits: "앉다",
  dips: "풍덩 들어가다",
  packs: "짐을 챙기다",
  kicks: "발로 차다",
  pops: "뿅 나타나다",
  jumps: "뛰어오르다",
  zips: "지퍼를 올리다",
  splash: "첨벙! 물보라",
  rock: "커다란 바위",
  bush: "덤불",
  crash: "쿵! (나타나는 소리)",
  best: "최고의",
  trip: "여행, 탐험",
  munch: "오독오독 먹다",
  rest: "쉬다",
  do: "하다",
  check: "확인하다",
  soft: "폭신한, 부드러운",
  off: "떨어져, 떼어",
  has: "가지고 있다",
  had: "가졌다"
};

function loadPhonicsData() {
  const raw = fs.readFileSync(DATA_PATH, "utf8");
  return JSON.parse(raw);
}

function buildBookPayloads(data) {
  const sightMap = new Map(
    (data.sight_words || []).map((sw) => [String(sw.word || "").toLowerCase(), sw])
  );
  const artBible = data.series_art_bible || "";
  const charSheet = data.character_sheet || {};

  return (data.books || []).map((book) => {
    const pages = (book.pages || []).map((p, idx) => ({
      page_index: idx,
      sentences: [String(p.en || "").trim()],
      kr: [String(p.kr || "").trim()],
      scene_note: String(p.scene_kr || "").trim()
    }));

    const fullText = pages.map((p) => p.sentences[0]).join("\n\n");
    const textHash = hashText(fullText);

    const charDescriptions = (book.characters || [])
      .map((c) => charSheet[c])
      .filter(Boolean)
      .join(" ");

    const artDirection = {
      style_preset: "3d_cgi",
      art_style_bible: artBible,
      character_sheet: charDescriptions,
      character_note: (book.characters || []).join(", "),
      has_prepared_art: true
    };

    const vocabList = [];
    const seenVocab = new Set();

    for (const bw of book.blend_words || []) {
      const clean = String(bw.word || "").toLowerCase().replace(/[^a-z]/g, "");
      if (!clean || seenVocab.has(clean)) continue;
      seenVocab.add(clean);
      const tileStr = Array.isArray(bw.tiles) ? bw.tiles.join(" + ") : bw.word;
      vocabList.push({
        word: bw.word,
        meaning_kr: bw.meaningKr,
        phonetic: "",
        pos: "파닉스 조합어",
        popo_tip: `[${tileStr}] 음가를 순서대로 이어 읽어 보세요.`
      });
    }

    for (const swWord of book.sight_words || []) {
      const clean = String(swWord || "").toLowerCase().replace(/[^a-z]/g, "");
      if (!clean || seenVocab.has(clean)) continue;
      const meta = sightMap.get(clean);
      if (!meta) continue;
      seenVocab.add(clean);
      vocabList.push({
        word: meta.word,
        meaning_kr: meta.meaningKr,
        phonetic: "",
        pos: "사이트워드",
        popo_tip: `소리 내지 않고 눈으로 한 번에 쏙 기억하는 Dolch 핵심 단어예요.`
      });
    }

    const tokenRegex = /[a-zA-Z]+/g;
    for (const p of book.pages || []) {
      const matches = String(p.en || "").match(tokenRegex) || [];
      for (const rawTok of matches) {
        const clean = rawTok.toLowerCase();
        if (!clean || seenVocab.has(clean)) continue;
        const swMeta = sightMap.get(clean);
        const extraKr = EXTRA_STORY_WORD_MEANINGS[clean];
        if (swMeta) {
          seenVocab.add(clean);
          vocabList.push({
            word: swMeta.word,
            meaning_kr: swMeta.meaningKr,
            phonetic: "",
            pos: "사이트워드",
            popo_tip: `동화 속에서 자주 만나는 Dolch 사이트워드예요.`
          });
        } else if (extraKr) {
          seenVocab.add(clean);
          vocabList.push({
            word: rawTok,
            meaning_kr: extraKr,
            phonetic: "",
            pos: "스토리 단어",
            popo_tip: `${extraKr}을(를) 뜻하는 이야기 속 단어예요.`
          });
        }
      }
    }

    const chunks = (book.pages || []).map((p, idx) => ({
      id: `${book.id}_c${idx}`,
      sentence_index: idx,
      text: p.en,
      meaning_kr: p.kr
    }));

    const coreExpressions = (book.blend_words || []).slice(0, 4).map((bw, idx) => ({
      rank: idx + 1,
      expression: bw.word,
      meaning_kr: bw.meaningKr,
      pattern_note: Array.isArray(bw.tiles)
        ? `음가 조합: ${bw.tiles.join(" - ")}`
        : "파닉스 핵심 단어"
    }));

    const sentenceTranslations = (book.pages || []).map((p, idx) => ({
      index: idx,
      en: p.en,
      kr: p.kr
    }));

    const firstBlend = (book.blend_words || [])[0];
    const firstPage = (book.pages || [])[0];
    const speakingQuestions = [
      {
        en: firstPage?.en || book.title,
        kr: `"${firstPage?.kr || book.subtitle_kr}" 문장을 포포처럼 또렷하게 읽어볼까요?`,
        target: firstPage?.en || book.title,
        expression: book.title
      },
      {
        en: firstBlend
          ? `Can you read the sound "${firstBlend.word}"?`
          : `What happened in "${book.title}"?`,
        kr: firstBlend
          ? `이번 책의 대표 파닉스 단어 '${firstBlend.word}(${firstBlend.meaningKr})'을(를) 소리 내어 말해 보세요!`
          : `이 책에서 가장 기억에 남는 장면을 영어로 말해 보세요!`,
        target: firstBlend?.word || book.title,
        expression: firstBlend?.word || book.title
      }
    ];

    const preparedIllustrations = [
      ...(book.pages || []).map((p, idx) => ({
        page_index: idx,
        scene_caption_kr: p.scene_kr,
        key_objects: [],
        image_url: `/assets/phonics-books/${book.id}_p${idx}.webp`,
        source: "prepared"
      })),
      {
        page_index: -1,
        is_cover: true,
        scene_caption_kr: book.cover_scene_kr,
        key_objects: [],
        image_url: `/assets/phonics-books/${book.id}_cover.webp`,
        source: "prepared"
      }
    ];

    const coverTheme = ["aqua", "coral", "mint"].includes(book.cover_theme)
      ? book.cover_theme
      : book.step % 2 === 1
        ? "aqua"
        : "mint";

    return {
      id: book.id,
      title: book.title,
      subtitle_kr: book.subtitle_kr,
      level: "Pre-Level",
      grade_recommended: `유치부 7세 · 파닉스 Step ${book.step} (${book.book_idx}권)`,
      full_text: fullText,
      text_hash: textHash,
      cover_theme: coverTheme,
      learning_goal: "alphabet_phonics",
      pages,
      art_direction: artDirection,
      vocab: vocabList,
      chunks,
      core_expressions: coreExpressions,
      sentence_translations: sentenceTranslations,
      speaking_questions: speakingQuestions,
      prepared_illustrations: preparedIllustrations
    };
  });
}

function mergePreparedPreservingUploaded(prepared, existing) {
  const byIdx = new Map();
  for (const item of prepared || []) {
    if (!item || !item.image_url) continue;
    byIdx.set(Number(item.page_index), item);
  }
  for (const ex of existing || []) {
    if (!ex || !ex.image_url) continue;
    if (ex.source === "uploaded") {
      byIdx.set(Number(ex.page_index), ex);
    }
  }
  const values = Array.from(byIdx.values());
  const story = values.filter((x) => !x.is_cover && Number(x.page_index) >= 0);
  story.sort((a, b) => Number(a.page_index) - Number(b.page_index));
  const cover = values.find((x) => x.is_cover || Number(x.page_index) === -1);
  if (cover) story.push({ ...cover, page_index: -1, is_cover: true });
  return story;
}

async function seedPhonicsDecodableBooksIfNeeded() {
  const data = loadPhonicsData();
  const payloads = buildBookPayloads(data);
  const pgPool = getPgPool();

  if (pgPool) {
    let seededCount = 0;
    for (const item of payloads) {
      await pgPool.query(
        `INSERT INTO books (
           id, title, subtitle_kr, level, grade_recommended, full_text, text_hash,
           cover_theme, learning_goal, pages_json, art_direction_json
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::jsonb)
         ON CONFLICT (id) DO UPDATE SET
           title = EXCLUDED.title,
           subtitle_kr = EXCLUDED.subtitle_kr,
           level = EXCLUDED.level,
           grade_recommended = EXCLUDED.grade_recommended,
           full_text = EXCLUDED.full_text,
           text_hash = EXCLUDED.text_hash,
           cover_theme = EXCLUDED.cover_theme,
           learning_goal = EXCLUDED.learning_goal,
           pages_json = EXCLUDED.pages_json,
           art_direction_json = EXCLUDED.art_direction_json`,
        [
          item.id,
          item.title,
          item.subtitle_kr,
          item.level,
          item.grade_recommended,
          item.full_text,
          item.text_hash,
          item.cover_theme,
          item.learning_goal,
          JSON.stringify(item.pages),
          JSON.stringify(item.art_direction)
        ]
      );

      const exVc = await pgPool.query(
        "SELECT page_illustrations_json FROM vocab_chunks WHERE text_hash = $1 LIMIT 1",
        [item.text_hash]
      );
      const existingIllus = parseJsonField(exVc.rows[0]?.page_illustrations_json, []);
      const mergedIllus = mergePreparedPreservingUploaded(item.prepared_illustrations, existingIllus);

      await pgPool.query(
        `INSERT INTO vocab_chunks (
           text_hash, book_id, raw_text, vocab_json, chunks_json, core_expressions_json,
           sentence_translations_json, speaking_questions_json, page_illustrations_json,
           lookup_count, extraction_source, last_hit_at
         ) VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb, 1, 'PHONICS_BOOK_SEED', NOW())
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
          item.text_hash,
          item.id,
          item.full_text,
          JSON.stringify(item.vocab),
          JSON.stringify(item.chunks),
          JSON.stringify(item.core_expressions),
          JSON.stringify(item.sentence_translations),
          JSON.stringify(item.speaking_questions),
          JSON.stringify(mergedIllus)
        ]
      );
      seededCount += 1;
    }
    return { count: seededCount, engine: "postgresql" };
  }

  const sqliteDb = getSqliteDb();
  const now = new Date().toISOString();
  const upsertBook = sqliteDb.prepare(`
    INSERT INTO books (
      id, title, subtitle_kr, level, grade_recommended, full_text, text_hash,
      cover_theme, learning_goal, pages_json, art_direction_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      subtitle_kr = excluded.subtitle_kr,
      level = excluded.level,
      grade_recommended = excluded.grade_recommended,
      full_text = excluded.full_text,
      text_hash = excluded.text_hash,
      cover_theme = excluded.cover_theme,
      learning_goal = excluded.learning_goal,
      pages_json = excluded.pages_json,
      art_direction_json = excluded.art_direction_json
  `);
  const getVc = sqliteDb.prepare("SELECT page_illustrations_json FROM vocab_chunks WHERE text_hash = ? LIMIT 1");
  const upsertVc = sqliteDb.prepare(`
    INSERT INTO vocab_chunks (
      text_hash, book_id, raw_text, vocab_json, chunks_json, core_expressions_json,
      sentence_translations_json, speaking_questions_json, page_illustrations_json,
      lookup_count, extraction_source, created_at, last_hit_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'PHONICS_BOOK_SEED', ?, ?)
    ON CONFLICT(text_hash) DO UPDATE SET
      book_id = excluded.book_id,
      vocab_json = excluded.vocab_json,
      chunks_json = excluded.chunks_json,
      core_expressions_json = excluded.core_expressions_json,
      sentence_translations_json = excluded.sentence_translations_json,
      speaking_questions_json = excluded.speaking_questions_json,
      page_illustrations_json = excluded.page_illustrations_json,
      extraction_source = excluded.extraction_source,
      last_hit_at = excluded.last_hit_at
  `);

  let seededCount = 0;
  for (const item of payloads) {
    upsertBook.run(
      item.id,
      item.title,
      item.subtitle_kr,
      item.level,
      item.grade_recommended,
      item.full_text,
      item.text_hash,
      item.cover_theme,
      item.learning_goal,
      JSON.stringify(item.pages),
      JSON.stringify(item.art_direction)
    );

    const ex = getVc.get(item.text_hash);
    const existingIllus = parseJsonField(ex?.page_illustrations_json, []);
    const mergedIllus = mergePreparedPreservingUploaded(item.prepared_illustrations, existingIllus);

    upsertVc.run(
      item.text_hash,
      item.id,
      item.full_text,
      JSON.stringify(item.vocab),
      JSON.stringify(item.chunks),
      JSON.stringify(item.core_expressions),
      JSON.stringify(item.sentence_translations),
      JSON.stringify(item.speaking_questions),
      JSON.stringify(mergedIllus),
      now,
      now
    );
    seededCount += 1;
  }

  return { count: seededCount, engine: "sqlite" };
}

module.exports = {
  seedPhonicsDecodableBooksIfNeeded
};
