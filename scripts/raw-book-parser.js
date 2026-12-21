/**
 * Shared parser & topological sorter for human-friendly `raw.md` / `raw.txt` / `book.txt` book files.
 * Kept standalone (only depends on `node:fs`, `node:path`, and `ai-engine`) so both `db/books.js`
 * and `scripts/import-book.js` can require it without circular dependencies.
 */

const fs = require("node:fs");
const path = require("node:path");
const { splitTextIntoSentences } = require("../ai-engine");

const RAW_BOOK_FILENAMES = ["raw.md", "raw.txt", "book.txt"];

const LEARNING_GOAL_MAP = {
  "이야기 독해": "story_comprehension",
  "독해": "story_comprehension",
  story_comprehension: "story_comprehension",
  "알파벳·파닉스": "alphabet_phonics",
  "알파벳": "alphabet_phonics",
  "파닉스": "alphabet_phonics",
  alphabet_phonics: "alphabet_phonics",
  "유창성": "sight_fluency",
  "사이트워드": "sight_fluency",
  sight_fluency: "sight_fluency",
  "문법·표현": "grammar_expression",
  "문법": "grammar_expression",
  "표현": "grammar_expression",
  grammar_expression: "grammar_expression"
};

const STYLE_PRESET_MAP = {
  "자동": "auto",
  auto: "auto",
  "3d": "3d_cgi",
  "3d 애니메이션": "3d_cgi",
  "3d_cgi": "3d_cgi",
  "2d": "cartoon_2d",
  "2d 카툰": "cartoon_2d",
  cartoon_2d: "cartoon_2d",
  "과슈": "gouache_graphic",
  gouache_graphic: "gouache_graphic",
  "수채화": "storybook_watercolor",
  storybook_watercolor: "storybook_watercolor",
  "클레이": "claymation",
  claymation: "claymation",
  "모험 코믹": "adventure_comic",
  "코믹": "adventure_comic",
  adventure_comic: "adventure_comic",
  "시네마틱": "cinematic_digital",
  cinematic_digital: "cinematic_digital",
  "세피아 잉크": "sepia_ink_spot",
  "세피아": "sepia_ink_spot",
  sepia_ink_spot: "sepia_ink_spot",
  "클래식 펜화": "classic_pen_ink",
  "펜화": "classic_pen_ink",
  "잉크": "classic_pen_ink",
  classic_pen_ink: "classic_pen_ink",
  "챕터 심볼": "chapter_ornament",
  "심볼": "chapter_ornament",
  chapter_ornament: "chapter_ornament"
};

const DENSITY_MAP = {
  "자동": "auto",
  auto: "auto",
  "매쪽": "every_page",
  "매 페이지": "every_page",
  every_page: "every_page",
  "챕터 스팟": "chapter_spot",
  "스팟": "chapter_spot",
  chapter_spot: "chapter_spot",
  "최소 잉크": "minimal_ink",
  "최소": "minimal_ink",
  minimal_ink: "minimal_ink",
  "표지만": "cover_only",
  cover_only: "cover_only"
};

function mapEnum(rawVal, table, fallback) {
  const clean = String(rawVal || "").trim();
  if (!clean) return fallback;
  const lower = clean.toLowerCase();
  if (table[clean]) return table[clean];
  if (table[lower]) return table[lower];
  return fallback;
}

function normalizeLevelLabel(rawVal) {
  const clean = String(rawVal || "").trim();
  if (!clean) return "Level 2";
  if (/pre/i.test(clean) || /유치|입문/.test(clean)) return "Pre-Level";
  const m = /(\d+)/.exec(clean);
  if (m) {
    const n = Math.min(8, Math.max(1, Number(m[1])));
    return `Level ${n}`;
  }
  return "Level 2";
}

function parseRawBookFile(rawText, folderName = "") {
  const text = String(rawText || "").replace(/\r\n?/g, "\n").trim();
  const headerFields = {};
  const lines = text.split("\n");
  let bodyStartIdx = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line || line.startsWith("#") || line.startsWith("```")) {
      continue;
    }
    if (/^---\s*\d+\s*쪽\s*---$/.test(line) || /^===\s*(원문|해석|본문)\s*===$/.test(line)) {
      bodyStartIdx = i;
      break;
    }
    const kv = /^([가-힣a-zA-Z0-9_·\s-]+)\s*:\s*(.*)$/.exec(line);
    if (kv) {
      const k = kv[1].trim().toLowerCase().replace(/\s+/g, "");
      headerFields[k] = kv[2].trim();
      bodyStartIdx = i + 1;
    } else if (Object.keys(headerFields).length > 0) {
      bodyStartIdx = i;
      break;
    }
  }

  const pickField = (...keys) => {
    for (const k of keys) {
      const norm = k.toLowerCase().replace(/\s+/g, "");
      if (headerFields[norm]) return headerFields[norm];
    }
    return "";
  };

  const title = pickField("제목", "title") || folderName;
  const subtitle_kr = pickField("부제", "subtitle_kr", "subtitle");
  const level = normalizeLevelLabel(pickField("레벨", "level"));
  const grade_recommended = pickField("추천학년", "grade_recommended", "학년") || "초등 1~3학년";
  const learning_goal = mapEnum(
    pickField("학습목적", "learning_goal", "목적"),
    LEARNING_GOAL_MAP,
    "story_comprehension"
  );
  const style_preset = mapEnum(pickField("화풍", "style_preset"), STYLE_PRESET_MAP, "auto");
  const illustration_density = mapEnum(
    pickField("삽화빈도", "illustration_density", "삽화수"),
    DENSITY_MAP,
    "auto"
  );
  const inherit_from_book_id = pickField("시리즈이전권", "inherit_from_book_id");
  const character_note = pickField("주인공·배경묘사", "주인공묘사", "character_note", "캐릭터묘사");
  const explicitId = pickField("id", "아이디");

  const bodyText = lines
    .slice(bodyStartIdx)
    .filter((l) => !l.trim().startsWith("```"))
    .join("\n")
    .trim();

  const pages = [];
  let koreanText = "";
  let fullText = "";

  // Mode 1: `--- 1쪽 ---` with `EN:` / `KR:` / `장면메모:`
  if (/^---\s*\d+\s*쪽\s*---$/m.test(bodyText)) {
    const sections = bodyText
      .split(/^---\s*\d+\s*쪽\s*---$/m)
      .map((s) => s.trim())
      .filter(Boolean);
    sections.forEach((sec, pIdx) => {
      const sentences = [];
      const kr = [];
      let sceneNote = "";
      for (const rawLine of sec.split("\n")) {
        const l = rawLine.trim();
        if (!l) continue;
        const enMatch = /^(?:EN|영어)\s*:\s*(.+)$/i.exec(l);
        const krMatch = /^(?:KR|한글|해석)\s*:\s*(.+)$/i.exec(l);
        const scMatch = /^(?:장면메모|장면|scene_note|scene)\s*:\s*(.+)$/i.exec(l);
        if (enMatch) {
          sentences.push(enMatch[1].trim());
        } else if (krMatch) {
          kr.push(krMatch[1].trim());
        } else if (scMatch) {
          sceneNote = scMatch[1].trim();
        } else {
          sentences.push(l);
        }
      }
      if (sentences.length > 0) {
        pages.push({
          page_index: pIdx,
          sentences,
          ...(kr.length > 0 ? { kr } : {}),
          ...(sceneNote ? { scene_note: sceneNote } : {})
        });
      }
    });
    fullText = pages.map((p) => p.sentences.join(" ")).join("\n---\n");
    koreanText = pages.flatMap((p) => p.kr || []).join("\n");
  } else {
    // Mode 2: `=== 원문 ===` / `=== 해석 ===`
    const enSecMatch = /===\s*(?:원문|본문)\s*===\s*\n([\s\S]*?)(?=\n===\s*해석\s*===|$)/.exec(bodyText);
    const krSecMatch = /===\s*해석\s*===\s*\n([\s\S]*)$/.exec(bodyText);
    const rawEn = (enSecMatch ? enSecMatch[1] : bodyText).trim();
    koreanText = krSecMatch ? krSecMatch[1].trim() : "";

    const rawBlocks = rawEn
      .split(/(?:^[ \t]*---+[ \t]*$|\n{2,})/m)
      .map((b) => splitTextIntoSentences(b))
      .filter((arr) => arr.length > 0);
    const krLines = koreanText
      .split(/\r?\n+/)
      .map((l) => l.trim())
      .filter(Boolean);
    let krCursor = 0;
    rawBlocks.forEach((sents, pIdx) => {
      const pageKr = krLines.length > 0 ? krLines.slice(krCursor, krCursor + sents.length) : [];
      krCursor += sents.length;
      pages.push({
        page_index: pIdx,
        sentences: sents,
        ...(pageKr.some(Boolean) ? { kr: pageKr } : {})
      });
    });
    fullText = rawBlocks.map((sents) => sents.join(" ")).join("\n---\n");
  }

  return {
    ...(explicitId ? { id: explicitId } : {}),
    title,
    subtitle_kr,
    level,
    grade_recommended,
    learning_goal,
    pages,
    full_text: fullText,
    korean_text: koreanText,
    art_direction: {
      style_preset,
      ...(illustration_density !== "auto" ? { illustration_density } : {}),
      ...(character_note ? { character_note } : {}),
      ...(inherit_from_book_id ? { inherit_from_book_id } : {})
    }
  };
}

function loadBookMetaFromDir(absDir) {
  const jsonPath = path.join(absDir, "book.json");
  if (fs.existsSync(jsonPath)) {
    return {
      sourceFile: jsonPath,
      meta: JSON.parse(fs.readFileSync(jsonPath, "utf8"))
    };
  }
  for (const filename of RAW_BOOK_FILENAMES) {
    const rawPath = path.join(absDir, filename);
    if (fs.existsSync(rawPath)) {
      const content = fs.readFileSync(rawPath, "utf8");
      return {
        sourceFile: rawPath,
        meta: parseRawBookFile(content, path.basename(absDir))
      };
    }
  }
  throw new Error(`book.json 또는 raw.md/raw.txt를 찾을 수 없습니다: ${absDir}`);
}

/**
 * Natural alphanumeric + topological sort by `art_direction.inherit_from_book_id`
 * (matches parent `id`, `title`, or folder name case-insensitively).
 */
function sortBookDirsTopologically(dirs) {
  const entries = dirs
    .map((dir) => {
      const absDir = path.resolve(dir);
      const folderName = path.basename(absDir);
      let meta = null;
      try {
        meta = loadBookMetaFromDir(absDir).meta;
      } catch {
        meta = null;
      }
      return { dir: absDir, folderName, meta };
    })
    .sort((a, b) => {
      const ta = String(a.meta?.title || a.folderName);
      const tb = String(b.meta?.title || b.folderName);
      return ta.localeCompare(tb, "en", { numeric: true, sensitivity: "base" });
    });

  const byKey = new Map();
  for (const e of entries) {
    if (e.meta?.id) byKey.set(String(e.meta.id).toLowerCase(), e);
    if (e.meta?.title) byKey.set(String(e.meta.title).trim().toLowerCase(), e);
    byKey.set(e.folderName.trim().toLowerCase(), e);
  }

  const visited = new Set();
  const visiting = new Set();
  const ordered = [];

  const visit = (entry) => {
    if (visited.has(entry.dir) || visiting.has(entry.dir)) return;
    visiting.add(entry.dir);
    const parentRef = String(entry.meta?.art_direction?.inherit_from_book_id || "")
      .trim()
      .toLowerCase();
    if (parentRef) {
      const parent = byKey.get(parentRef);
      if (parent && parent.dir !== entry.dir) {
        visit(parent);
      }
    }
    visiting.delete(entry.dir);
    visited.add(entry.dir);
    ordered.push(entry.dir);
  };

  for (const e of entries) {
    visit(e);
  }
  return ordered;
}

module.exports = {
  RAW_BOOK_FILENAMES,
  parseRawBookFile,
  loadBookMetaFromDir,
  sortBookDirsTopologically
};
