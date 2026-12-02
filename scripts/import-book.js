/**
 * Developer Storybook Package Importer (`npm run books:import -- <dir> [--skip-ai-images] [--worksheets]`)
 *
 * Imports one folder (`book.json` + optional `cover.{jpg,png,webp}` & `page_01.{jpg,png,webp}`...)
 * or `--all` non-underscore folders under `data/books/`.
 * Prepared illustrations are stored as `source: "prepared"` and never overwritten by AI startup jobs.
 * Missing illustrations are optionally filled by the AI Art Director (or skipped with `--skip-ai-images`).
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
  const jsonPath = path.join(absDir, "book.json");
  if (!fs.existsSync(jsonPath)) {
    throw new Error(`book.json을 찾을 수 없습니다: ${jsonPath}`);
  }

  const meta = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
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
    throw new Error(`book.json에 title과 full_text(또는 pages)가 필요합니다: ${jsonPath}`);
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

  if (flags.dryRun) {
    console.log(
      `[DRY-RUN] ${meta.title} (${meta.level || "Level 2"}) | goal=${meta.learning_goal || "story_comprehension"} | pages=${pagesInput.length} | preparedArt=${preparedEntries.length}`
    );
    return;
  }

  const artDir = {
    ...(meta.art_direction && typeof meta.art_direction === "object" ? meta.art_direction : {}),
    ...(preparedEntries.length > 0 ? { has_prepared_art: true } : {})
  };

  const created = await createBook({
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
  });

  const bookId = created.book.id;
  console.log(`📚 등록 완료: [${bookId}] ${created.book.title} (${created.book.learning_goal})`);

  if (preparedEntries.length > 0) {
    await savePreparedBookIllustrations(bookId, preparedEntries, artDir);
    console.log(`   🖼️ 준비된 삽화/표지 ${preparedEntries.length}장 저장 완료`);
  }

  const expectedSlots = 1 + (pagesInput.length || 1);
  if (!flags.skipAiImages && (flags.forceAiImages || preparedEntries.length < expectedSlots)) {
    const aiRes = await ensureBookIllustrations(bookId, {
      force: Boolean(flags.forceAiImages || preparedEntries.length > 0),
      onlyIllustrations: true,
      overwritePrepared: false
    });
    console.log(`   🎨 AI 삽화 보충 결과:`, aiRes);
  }

  if (flags.worksheets) {
    await getOrCreateBookWorksheets(bookId, true);
    console.log(`   📝 목적(${created.book.learning_goal}) 맞춤 학습지 생성 완료`);
  }
}

async function main() {
  const rawArgs = process.argv.slice(2);
  const flags = {
    all: rawArgs.includes("--all"),
    skipAiImages: rawArgs.includes("--skip-ai-images"),
    forceAiImages: rawArgs.includes("--force-ai-images"),
    worksheets: rawArgs.includes("--worksheets"),
    dryRun: rawArgs.includes("--dry-run")
  };
  const targets = rawArgs.filter((a) => !a.startsWith("--"));

  if (flags.all) {
    const baseDir = path.resolve(__dirname, "..", "data", "books");
    if (fs.existsSync(baseDir)) {
      for (const entry of fs.readdirSync(baseDir, { withFileTypes: true })) {
        if (entry.isDirectory() && !entry.name.startsWith("_")) {
          targets.push(path.join(baseDir, entry.name));
        }
      }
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
    console.log(`🌊 [BADA Book Importer] DB Engine: ${info.engine.toUpperCase()}`);
  }

  for (const dir of targets) {
    await importSingleBookDir(dir, flags);
  }

  process.exit(0);
}

main().catch((err) => {
  console.error("❌ [BADA Book Importer] 오류:", err.message || err);
  process.exit(1);
});
