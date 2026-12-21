/**
 * Developer Storybook Package Importer (`npm run books:import -- <dir> [--skip-ai-images] [--worksheets] [--dry-run]`)
 *
 * Supports EITHER:
 * - `book.json` (structured developer package)
 * - `raw.md` / `raw.txt` / `book.txt` (human-friendly Korean template from `data/books/_원서_입력_양식.md`)
 *
 * Prepared illustrations (`cover.{jpg,png,webp}`, `page_01.{jpg,png,webp}`...) are stored as
 * `source: "prepared"` and never overwritten by AI startup jobs.
 * Missing illustrations follow the level-tiered illustration policy (`resolveLevelIllustrationPlan`).
 */

const fs = require("node:fs");
const path = require("node:path");
const {
  initPostgresPoolIfConfigured,
  getDbEngineInfo,
  createBook,
  ensureBookIllustrations,
  savePreparedBookIllustrations,
  getOrCreateBookWorksheets
} = require("../db");
const { resolveLevelIllustrationPlan } = require("../ai-engine");
const { parseRawBookFile, loadBookMetaFromDir, sortBookDirsTopologically } = require("./raw-book-parser");

const IMAGE_EXTS = [".jpg", ".jpeg", ".png", ".webp"];

function encodeImageFileToDataUrl(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mime = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
  const b64 = fs.readFileSync(filePath).toString("base64");
  return `data:${mime};base64,${b64}`;
}

function resolvePreparedImageUrl(bookDir, explicitRef, fallbackStems = []) {
  if (explicitRef) {
    const clean = String(explicitRef).trim();
    if (/^(https?:|data:|\/assets\/|\/book-assets\/)/i.test(clean)) {
      return clean;
    }
    const resolved = path.resolve(bookDir, clean);
    if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
      return encodeImageFileToDataUrl(resolved);
    }
  }
  for (const stem of fallbackStems) {
    for (const ext of IMAGE_EXTS) {
      const candidate = path.join(bookDir, `${stem}${ext}`);
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return encodeImageFileToDataUrl(candidate);
      }
    }
  }
  return "";
}

async function importSingleBookDir(bookDir, flags) {
  const absDir = path.resolve(bookDir);
  const { sourceFile, meta } = loadBookMetaFromDir(absDir);
  const pagesInput = Array.isArray(meta.pages) ? meta.pages : [];
  const fullText =
    String(meta.full_text || "").trim() ||
    pagesInput
      .map((p) =>
        Array.isArray(p.sentences) ? p.sentences.map((s) => String(s || "").trim()).filter(Boolean).join(" ") : String(p.text || "").trim()
      )
      .filter(Boolean)
      .join("\n---\n");

  if (!meta.title || !fullText) {
    throw new Error(`title과 full_text(또는 pages)가 필요합니다: ${sourceFile}`);
  }

  const preparedEntries = [];
  const coverUrl = resolvePreparedImageUrl(absDir, meta.cover_image, ["cover"]);
  if (coverUrl) {
    preparedEntries.push({
      page_index: -1,
      is_cover: true,
      scene_caption_kr: meta.cover_caption_kr || meta.subtitle_kr || "표지 일러스트",
      image_url: coverUrl,
      source: "prepared"
    });
  }

  for (let i = 0; i < pagesInput.length; i += 1) {
    const p = pagesInput[i] || {};
    const twoDigit = String(i + 1).padStart(2, "0");
    const pageUrl = resolvePreparedImageUrl(absDir, p.image, [
      `page_${twoDigit}`,
      `page_${i + 1}`,
      `page_${i}`
    ]);
    if (pageUrl) {
      preparedEntries.push({
        page_index: i,
        scene_caption_kr: p.scene_caption_kr || p.scene_note || `Page ${i + 1}`,
        image_url: pageUrl,
        source: "prepared"
      });
    }
  }

  const artDir = {
    ...(meta.art_direction && typeof meta.art_direction === "object" ? meta.art_direction : {}),
    ...(preparedEntries.length > 0 ? { has_prepared_art: true } : {})
  };
  if (artDir.inherit_from_book_id && flags.titleToIdMap) {
    const mapped = flags.titleToIdMap.get(String(artDir.inherit_from_book_id).trim().toLowerCase());
    if (mapped) artDir.inherit_from_book_id = mapped;
  }
  const illusPlan = resolveLevelIllustrationPlan(meta.level || "Level 2", pagesInput.length || 1, artDir);

  if (flags.dryRun) {
    console.log(
      `[DRY-RUN] ${meta.title} (${meta.level || "Level 2"}) | goal=${meta.learning_goal || "story_comprehension"} | pages=${pagesInput.length} | illusTier=${illusPlan.tier} (targets: ${illusPlan.targetPageIndices.join(",") || "cover_only"}, style: ${artDir.style_preset === "auto" || !artDir.style_preset ? illusPlan.defaultInteriorPreset : artDir.style_preset}) | preparedArt=${preparedEntries.length}`
    );
    return;
  }

  const created = await createBook(
    {
      id: meta.id,
      title: meta.title,
      subtitle_kr: meta.subtitle_kr,
      level: meta.level || "Level 2",
      grade_recommended: meta.grade_recommended || "초등 1~3학년",
      cover_theme: meta.cover_theme || "aqua",
      learning_goal: meta.learning_goal || "story_comprehension",
      pages: pagesInput,
      art_direction: artDir,
      full_text: fullText,
      korean_text: meta.korean_text || ""
    },
    { allowExternalLlm: !flags.noLlm }
  );

  const bookId = created.book.id;
  if (flags.titleToIdMap && created.book.title) {
    flags.titleToIdMap.set(String(created.book.title).trim().toLowerCase(), bookId);
  }
  const inheritedLabel = created.book.art_direction?.inherit_from_book_id
    ? ` | parent=${created.book.art_direction.inherit_from_book_id}`
    : "";
  console.log(`등록 완료: [${bookId}] ${created.book.title} (${created.book.level}, ${created.book.learning_goal}${inheritedLabel})`);

  if (preparedEntries.length > 0) {
    await savePreparedBookIllustrations(bookId, preparedEntries, artDir);
    console.log(`   준비된 삽화/표지 ${preparedEntries.length}장 저장 완료`);
  }

  const expectedSlots = 1 + illusPlan.targetPageIndices.length;
  if (!flags.skipAiImages && (flags.forceAiImages || preparedEntries.length < expectedSlots)) {
    const aiRes = await ensureBookIllustrations(bookId, {
      force: Boolean(flags.forceAiImages || preparedEntries.length > 0),
      onlyIllustrations: true,
      overwritePrepared: false
    });
    console.log(`   AI 삽화 보충 결과:`, aiRes);
  }

  if (flags.worksheets) {
    await getOrCreateBookWorksheets(bookId, true);
    console.log(`   목적(${created.book.learning_goal}) 맞춤 학습지 생성 완료`);
  }
}

async function main() {
  const rawArgs = process.argv.slice(2);
  const flags = {
    all: rawArgs.includes("--all"),
    skipAiImages: rawArgs.includes("--skip-ai-images"),
    forceAiImages: rawArgs.includes("--force-ai-images"),
    noLlm: rawArgs.includes("--no-llm"),
    worksheets: rawArgs.includes("--worksheets"),
    dryRun: rawArgs.includes("--dry-run"),
    titleToIdMap: new Map()
  };
  const targets = rawArgs.filter((a) => !a.startsWith("--"));

  if (flags.all) {
    const baseDir = path.resolve(__dirname, "..", "data", "books");
    if (fs.existsSync(baseDir)) {
      const discovered = [];
      for (const entry of fs.readdirSync(baseDir, { withFileTypes: true })) {
        if (entry.isDirectory() && !entry.name.startsWith("_")) {
          discovered.push(path.join(baseDir, entry.name));
        }
      }
      targets.push(...sortBookDirsTopologically(discovered));
    }
  }

  if (targets.length === 0) {
    console.log("사용법: npm run books:import -- <폴더경로> [--skip-ai-images] [--worksheets] [--dry-run]");
    console.log("   또는: npm run books:import -- --all [--worksheets]");
    process.exit(0);
  }

  if (!flags.dryRun) {
    await initPostgresPoolIfConfigured();
    const info = getDbEngineInfo();
    console.log(`[BADA Book Importer] DB Engine: ${info.engine.toUpperCase()}`);
  }

  for (const dir of targets) {
    await importSingleBookDir(dir, flags);
  }

  process.exit(0);
}

if (require.main === module) {
  main().catch((err) => {
    console.error("[BADA Book Importer] 오류:", err.message || err);
    process.exit(1);
  });
}

module.exports = { parseRawBookFile };
