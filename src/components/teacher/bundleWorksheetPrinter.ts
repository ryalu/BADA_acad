import type {
  Book,
  BookWorksheets,
  ExtendedVocabTier,
  PageIllustration,
  PrintBundleLayoutMode,
  PrintBundlePeriodDays
} from "../../types";
import { GRAMMAR_UNITS, getUnitById, getUnitsByStage } from "../../data/grammarCurriculum";
import { UNIT_EXTRA_ROUNDS } from "../../data/grammarPracticePools";
import {
  getPhonicsBookByStepIdx,
  getPhonicsStep,
  getSightWordMeta
} from "../../data/phonicsKindergarten";
import { getPhonemeMouthMeta } from "../../data/phonicsMouths";
import { buildBookletImpositionHtml } from "./worksheetBooklet";
import {
  extractBookBundleParts,
  type WorksheetNameMode
} from "./worksheetPrinter";
import {
  CALIBRATION_SCRIPT_SNIPPET,
  escHtml,
  renderRuledSvgBlock
} from "./worksheetRuledSvg";
import { getWorksheetTheme } from "./worksheetThemes";
import { seededShuffle, type PrintableVocabItem } from "./vocabWorksheetHelpers";
import {
  ALPHABET_DAILY_BLOCK_CSS,
  renderAlphabetDailyBlockHtml
} from "./alphabetWorksheetPrinter";
import {
  GRAMMAR_PRINT_CSS,
  renderGrammarConceptCardHtml,
  renderGrammarRoundHtml
} from "./grammarWorksheetPrinter";

export interface BundlePrintInput {
  bundleTitle: string;
  academyName?: string;
  studentName?: string;
  nameMode?: WorksheetNameMode;
  periodDays: PrintBundlePeriodDays;
  layoutMode: PrintBundleLayoutMode;
  bindingMargin?: boolean;
  includeAnswerKey?: boolean;
  shuffleSeed?: number;
  assetOrigin?: string;
  preOpenedWindow?: Window | null;

  // Book module
  includeBook: boolean;
  includeBookStoryFront: boolean;
  targetBook?: Book | null;
  bookWorksheets?: BookWorksheets | null;
  pageIllustrations?: PageIllustration[];
  bookStartWeek?: 1 | 2 | 3 | 4;

  // Vocab module
  includeVocab: boolean;
  vocabTier?: ExtendedVocabTier;
  vocabStage?: 1 | 2 | 3;
  vocabLabel?: string;
  vocabItems?: PrintableVocabItem[];

  // Alphabet module
  includeAlphabet: boolean;
  alphabetLetters?: string[];

  // Phonics module
  includePhonics: boolean;
  phonicsStep?: 1 | 2 | 3 | 4;
  phonicsBookIdx?: 1 | 2 | 3;

  // Grammar module
  includeGrammar: boolean;
  grammarStage?: number;
  grammarStartUnitId?: string;
}

export interface BundleBuildResult {
  html: string;
  totalPages: number;
  physicalSheets: number;
  tocEntries: Array<{ label: string; startPage: number; endPage: number }>;
}

interface DayAnswerBucket {
  day: number;
  items: Array<{ moduleKr: string; line: string }>;
}

const BUNDLE_THEME = getWorksheetTheme({
  id: "bada_level2_ocean_friends",
  title: "BADA Bundle",
  full_text: "ocean popo"
});

function resolveAssetUrl(url: string | null | undefined, origin: string): string {
  const raw = String(url || "").trim();
  if (!raw) return "";
  if (raw.startsWith("http://") || raw.startsWith("https://") || raw.startsWith("data:")) {
    return raw;
  }
  const cleanOrigin = origin.replace(/\/+$/, "");
  if (!cleanOrigin) return raw;
  return `${cleanOrigin}${raw.startsWith("/") ? raw : `/${raw}`}`;
}

export function estimateBundlePageCount(opts: {
  periodDays: PrintBundlePeriodDays;
  layoutMode: PrintBundleLayoutMode;
  includeBook: boolean;
  includeBookStoryFront: boolean;
  estimatedStoryPages: number;
  hasBookWorksheets: boolean;
  includeVocab: boolean;
  vocabCount: number;
  includeAlphabet: boolean;
  includePhonics: boolean;
  includeGrammar: boolean;
  includeAnswerKey: boolean;
}): { logicalPages: number; physicalSheets: number } {
  let pages = 2; // Cover + TOC/Tracker
  if (opts.includeBook && opts.includeBookStoryFront) {
    pages += Math.max(1, opts.estimatedStoryPages || 4);
  }
  const days = opts.periodDays || 20;
  let dailyPerDay = 0;
  if (opts.includeBook && opts.hasBookWorksheets) dailyPerDay += 1;
  if (opts.includeVocab && opts.vocabCount > 0) dailyPerDay += 1;
  if (opts.includeAlphabet) dailyPerDay += 1;
  if (opts.includePhonics) dailyPerDay += 1;
  if (opts.includeGrammar) dailyPerDay += 1;
  pages += days * dailyPerDay;
  if (opts.includeAnswerKey && (opts.includeVocab || opts.includeAlphabet || opts.includePhonics || opts.includeGrammar)) {
    pages += Math.max(1, Math.ceil(days / 6));
  }
  const physicalSheets =
    opts.layoutMode === "booklet_a5"
      ? Math.max(4, Math.ceil(pages / 4) * 4) / 2
      : pages;
  return { logicalPages: pages, physicalSheets };
}

function wrapDaySheet(
  dayNum: number,
  moduleBadge: string,
  subtitleKr: string,
  bodyHtml: string,
  footerHint: string,
  studentName: string,
  nameMode: WorksheetNameMode
): string {
  const nameVal =
    nameMode === "student" && studentName.trim()
      ? escHtml(studentName.trim())
      : nameMode === "blank"
        ? "____________"
        : "";
  const nameHtml = nameMode === "none" ? "" : `<span>이름: <strong>${nameVal}</strong></span>`;
  return `
    <section class="sheet-page bd-day-page">
      <header class="bd-sheet-head">
        <div class="bd-head-left">
          <span class="bd-day-pill">DAY ${dayNum}</span>
          <div>
            <div class="bd-head-mod">${escHtml(moduleBadge)}</div>
            <div class="bd-head-sub">${escHtml(subtitleKr)}</div>
          </div>
        </div>
        <div class="bd-head-meta">
          ${nameHtml}
          <span>날짜: ___ / ___</span>
        </div>
      </header>
      <main class="bd-sheet-body">${bodyHtml}</main>
      <footer class="bd-sheet-foot">
        <span>${escHtml(footerHint)}</span>
        <span>BADA English Daily Workbook</span>
      </footer>
    </section>
  `;
}

function renderBookDailyPageWithTag(rawSheetHtml: string, dayNum: number): string {
  const tag = `<div class="bd-book-day-banner"><span>DAY ${dayNum} · 오늘의 원서 활동</span><span>매일 앞쪽 원서 본문을 먼저 소리 내어 읽고 풀어 보세요</span></div>`;
  return rawSheetHtml.replace(/<section([^>]*)>/, `<section$1>${tag}`);
}

function buildDailyVocabSection(
  dayNum: number,
  totalDays: number,
  vocabItems: PrintableVocabItem[],
  seed: number
): { html: string; subtitleKr: string; answerLines: string[] } {
  const perDay = Math.max(4, Math.min(6, Math.ceil(vocabItems.length / Math.max(1, totalDays))));
  const isWeeklyReview = dayNum % 5 === 0;

  if (isWeeklyReview) {
    // Review words strictly covered in Days (dayNum - 4 .. dayNum - 1), all words per day
    const weekWords: PrintableVocabItem[] = [];
    const seen = new Set<string>();
    const weekStartDay = Math.max(1, dayNum - 4);
    const weekEndDay = Math.max(weekStartDay, dayNum - 1);
    for (let dd = weekStartDay; dd <= weekEndDay; dd += 1) {
      const offset = ((dd - 1) * perDay) % vocabItems.length;
      for (let k = 0; k < Math.min(perDay, vocabItems.length); k += 1) {
        const it = vocabItems[(offset + k) % vocabItems.length];
        if (it && !seen.has(it.word.toLowerCase())) {
          seen.add(it.word.toLowerCase());
          weekWords.push(it);
        }
        if (weekWords.length >= 16) break;
      }
      if (weekWords.length >= 16) break;
    }
    const reviewList = seededShuffle(weekWords, seed + dayNum * 19).slice(0, 14);
    const answerLines: string[] = [];

    const rowsHtml = reviewList
      .map((it, idx) => {
        const askSpelling = idx % 2 === 1;
        answerLines.push(
          `${idx + 1}. ${it.word} — ${it.meaningKr}`
        );
        return `
          <tr>
            <td class="bd-vt-num">${idx + 1}</td>
            <td class="bd-vt-word">${askSpelling ? "" : escHtml(it.displayWord || it.word)}</td>
            <td class="bd-vt-kr">${askSpelling ? escHtml(it.meaningKr) : ""}</td>
          </tr>
        `;
      })
      .join("");

    const weekNum = Math.ceil(dayNum / 5);
    return {
      subtitleKr: `${weekNum}주차 어휘 주간 점검 (${reviewList.length}단어)`,
      answerLines,
      html: `
        <div class="bd-voc-wrap">
          <div class="bd-callout">이번 주에 익힌 단어들입니다. 영단어 칸과 뜻 칸의 빈 곳을 채워 확인해 보세요.</div>
          <table class="bd-vt-table">
            <thead>
              <tr>
                <th style="width:42px;">번호</th>
                <th style="width:46%;">영단어 (Word)</th>
                <th>우리말 뜻 (Meaning)</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      `
    };
  }

  // Regular learning day: pick 4~6 words
  const startIdx = ((dayNum - 1) * perDay) % vocabItems.length;
  const dayWords: PrintableVocabItem[] = [];
  for (let i = 0; i < Math.min(perDay, vocabItems.length); i += 1) {
    dayWords.push(vocabItems[(startIdx + i) % vocabItems.length]);
  }
  const matchShuffled = (() => {
    const out = seededShuffle(dayWords, seed + dayNum * 23);
    if (out.length >= 2 && out.every((w, i) => w.word === dayWords[i].word)) {
      return [...out.slice(1), out[0]];
    }
    return out;
  })();

  const traceRows = dayWords
    .map(
      (it, idx) => `
      <div class="bd-voc-card">
        <div class="bd-voc-left">
          <span class="bd-voc-num">${idx + 1}</span>
          <div>
            <div class="bd-voc-en">${escHtml(it.displayWord || it.word)}</div>
            <div class="bd-voc-kr">${escHtml(it.meaningKr)}</div>
          </div>
        </div>
        <div class="bd-voc-write">
          ${renderRuledSvgBlock({
            text: it.word,
            showShadow: true,
            fontSize: 28,
            maxChars: 18,
            minLines: 1,
            svgWidth: 230,
            theme: BUNDLE_THEME
          })}
        </div>
      </div>
    `
    )
    .join("");

  const matchHtml = `
    <div class="bd-voc-match">
      <div class="bd-subhead">뜻과 영단어 선으로 이어 보기</div>
      <div class="bd-voc-match-grid">
        <div class="bd-voc-match-col">
          ${dayWords
            .map(
              (w) => `<div class="bd-voc-m-item"><span class="bd-m-en">${escHtml(w.word)}</span><span class="bd-m-dot"></span></div>`
            )
            .join("")}
        </div>
        <div class="bd-voc-match-col">
          ${matchShuffled
            .map(
              (m) => `<div class="bd-voc-m-item bd-voc-m-right"><span class="bd-m-dot"></span><span class="bd-m-kr">${escHtml(m.meaningKr)}</span></div>`
            )
            .join("")}
        </div>
      </div>
    </div>
  `;

  return {
    subtitleKr: `오늘의 영단어 익히기 (${dayWords.length}단어)`,
    answerLines: dayWords.map((w, i) => `${i + 1}. ${w.word} (${w.meaningKr})`),
    html: `<div class="bd-voc-wrap">${traceRows}${matchHtml}</div>`
  };
}

function buildDailyPhonicsSection(
  dayNum: number,
  stepNum: 1 | 2 | 3 | 4,
  bookIdx: 1 | 2 | 3,
  seed: number,
  origin: string
): { html: string; subtitleKr: string; answerLines: string[] } {
  const stepSpec = getPhonicsStep(stepNum);
  const bookSpec = getPhonicsBookByStepIdx(stepNum, bookIdx);
  const phonemes = stepSpec.phonemes;
  const blends = bookSpec.blend_words;
  const sightWords = bookSpec.sight_words;

  const isReviewDay = dayNum % 5 === 0;

  if (isReviewDay) {
    const checkWords = seededShuffle(blends, seed + dayNum * 13).slice(0, 6);
    const shuffledKr = seededShuffle(checkWords, seed + dayNum * 37);
    const answerLines = checkWords.map((w, i) => `${i + 1}. ${w.word} (${w.meaningKr})`);
    const html = `
      <div class="bd-ph-wrap">
        <div class="bd-callout">이번 주 파닉스(${escHtml(stepSpec.titleKr)} · ${escHtml(bookSpec.title)}) 소리·단어 점검</div>
        <div class="bd-ph-grid2">
          ${checkWords
            .map(
              (w, idx) => `
            <div class="bd-ph-blend-card">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                <span style="font-size:12px;font-weight:800;color:#0369a1;">${idx + 1}. 소리 합쳐 쓰기</span>
                <span style="font-size:12px;font-weight:700;color:#475569;">${escHtml(w.meaningKr)}</span>
              </div>
              <div class="bd-tile-row">
                ${w.tiles.map((lt) => `<span class="bd-tile">${escHtml(lt)}</span>`).join("")}
              </div>
              ${renderRuledSvgBlock({
                text: "",
                showShadow: false,
                fontSize: 20,
                minLines: 1,
                svgWidth: 260,
                theme: BUNDLE_THEME
              })}
            </div>
          `
            )
            .join("")}
        </div>
        <div class="bd-voc-match">
          <div class="bd-subhead">파닉스 단어와 우리말 뜻 연결하기</div>
          <div class="bd-voc-match-grid">
            <div class="bd-voc-match-col">
              ${checkWords
                .map(
                  (w) => `<div class="bd-voc-m-item"><span class="bd-m-en">${escHtml(w.word)}</span><span class="bd-m-dot"></span></div>`
                )
                .join("")}
            </div>
            <div class="bd-voc-match-col">
              ${shuffledKr
                .map(
                  (m) => `<div class="bd-voc-m-item bd-voc-m-right"><span class="bd-m-dot"></span><span class="bd-m-kr">${escHtml(m.meaningKr)}</span></div>`
                )
                .join("")}
            </div>
          </div>
        </div>
      </div>
    `;
    return {
      subtitleKr: `파닉스 주간 점검 · ${bookSpec.title}`,
      answerLines,
      html
    };
  }

  // Regular daily phonics: advance by learning-day index (skipping weekly review days)
  const learningDayIdx = Math.max(0, dayNum - 1 - Math.floor((dayNum - 1) / 5));
  const pCount = Math.min(2, phonemes.length);
  const dayPhonemes = Array.from(
    { length: pCount },
    (_, i) => phonemes[(learningDayIdx * 2 + i) % phonemes.length]
  );
  const dayBlends = Array.from(
    { length: Math.min(2, blends.length) },
    (_, i) => blends[(learningDayIdx * 2 + i) % blends.length]
  );
  const daySights = Array.from(
    { length: Math.min(2, sightWords.length) },
    (_, i) => sightWords[(learningDayIdx * 2 + i) % sightWords.length]
  );

  const phHtml = dayPhonemes
    .map((ph) => {
      const mouthMeta = getPhonemeMouthMeta(ph.symbol);
      const mouthUrl = resolveAssetUrl(mouthMeta.imageUrl, origin);
      return `
        <div class="bd-ph-sound-card">
          <div style="display:flex;align-items:center;gap:8px;">
            ${mouthUrl ? `<img src="${escHtml(mouthUrl)}" alt="${escHtml(ph.symbol)}" class="bd-mouth-img" />` : ""}
            <div>
              <div style="font-family:'Andika',sans-serif;font-size:24px;font-weight:700;color:#0c4a6e;">${escHtml(ph.symbol)}</div>
              <div style="font-size:11.5px;font-weight:700;color:#475569;">${escHtml(ph.soundLabelKr)} · 예: ${escHtml(ph.exampleWord)}</div>
            </div>
          </div>
          ${renderRuledSvgBlock({
            text: ph.exampleWord,
            showShadow: true,
            fontSize: 28,
            minLines: 1,
            svgWidth: 165,
            theme: BUNDLE_THEME
          })}
        </div>
      `;
    })
    .join("");

  const blendHtml = dayBlends
    .map(
      (b) => `
      <div class="bd-ph-blend-card">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <div class="bd-tile-row">${b.tiles.map((lt) => `<span class="bd-tile">${escHtml(lt)}</span>`).join("")}</div>
          <span style="font-size:12px;font-weight:700;color:#475569;">${escHtml(b.meaningKr)}</span>
        </div>
        ${renderRuledSvgBlock({
          text: b.word,
          showShadow: true,
          fontSize: 28,
          minLines: 1,
          svgWidth: 165,
          theme: BUNDLE_THEME
        })}
      </div>
    `
    )
    .join("");

  const sightHtml = daySights
    .map((sw) => {
      const meta = getSightWordMeta(sw);
      return `
        <div class="bd-ph-sight-card">
          <div style="display:flex;align-items:baseline;gap:8px;">
            <span style="font-family:'Andika',sans-serif;font-size:21px;font-weight:700;color:#0f172a;">${escHtml(sw)}</span>
            <span style="font-size:12px;font-weight:700;color:#0369a1;">${escHtml(meta?.meaningKr || "")}</span>
          </div>
          <div style="font-family:'Andika',sans-serif;font-size:13px;color:#334155;">${escHtml(meta?.exampleEn || "")}</div>
          ${renderRuledSvgBlock({
            text: sw,
            showShadow: true,
            fontSize: 28,
            minLines: 1,
            svgWidth: 165,
            theme: BUNDLE_THEME
          })}
        </div>
      `;
    })
    .join("");

  return {
    subtitleKr: `${stepSpec.titleKr} · ${bookSpec.title}`,
    answerLines: [
      `음가: ${dayPhonemes.map((p) => `${p.symbol}(${p.soundLabelKr})`).join(", ")}`,
      `단어: ${dayBlends.map((b) => `${b.word}(${b.meaningKr})`).join(", ")}`
    ],
    html: `
      <div class="bd-ph-wrap">
        <div class="bd-subhead">1. 오늘의 소리 따라쓰기</div>
        <div class="bd-ph-grid2">${phHtml}</div>
        <div class="bd-subhead">2. 글자 소리 합쳐 쓰기</div>
        <div class="bd-ph-grid2">${blendHtml}</div>
        <div class="bd-subhead">3. 사이트워드 익히기</div>
        <div class="bd-ph-grid2">${sightHtml}</div>
      </div>
    `
  };
}

function buildDailyGrammarSection(
  dayNum: number,
  grammarStage: number,
  grammarStartUnitId: string,
  seed: number,
  origin: string
): { html: string; subtitleKr: string; answerLines: string[] } {
  const readyUnits = GRAMMAR_UNITS;
  let startIdx = readyUnits.findIndex((u) => u.id === grammarStartUnitId);
  if (startIdx < 0) {
    const firstInStage = getUnitsByStage(grammarStage)[0];
    startIdx = firstInStage ? readyUnits.findIndex((u) => u.id === firstInStage.id) : 0;
  }
  if (startIdx < 0) startIdx = 0;

  const unitOffset = Math.floor((dayNum - 1) / 3);
  const dayInUnit = ((dayNum - 1) % 3) + 1; // 1: Concept, 2: Core practice, 3: Extra review
  const unit = readyUnits[(startIdx + unitOffset) % readyUnits.length];

  if (dayInUnit === 1) {
    return {
      subtitleKr: `Stage ${unit.stage}-${unit.order} ${unit.titleKr} · 개념 정리`,
      answerLines: [`개념 핵심: ${unit.discovery.tipOneLine}`],
      html: renderGrammarConceptCardHtml(unit, origin)
    };
  }

  const roundsPool =
    dayInUnit === 2
      ? unit.games.slice(0, 3)
      : (UNIT_EXTRA_ROUNDS[unit.id] || unit.games).slice(0, 3);
  const answers: string[] = [];
  const roundsHtml = roundsPool
    .map((r, rIdx) => {
      const rendered = renderGrammarRoundHtml(r, rIdx + 1, seed + dayNum * 17, origin);
      answers.push(`${rIdx + 1}번: ${rendered.answerText}`);
      return rendered.html;
    })
    .join("");

  return {
    subtitleKr: `Stage ${unit.stage}-${unit.order} ${unit.titleKr} · ${dayInUnit === 2 ? "핵심 문제" : "복습 문제"}`,
    answerLines: answers,
    html: `<div style="display:flex;flex-direction:column;gap:10px;">${roundsHtml}</div>`
  };
}

export function buildDailyBundleHtml(input: BundlePrintInput): BundleBuildResult {
  const origin =
    input.assetOrigin ?? (typeof window !== "undefined" ? window.location.origin : "");
  const nameMode: WorksheetNameMode = input.nameMode || "blank";
  const studentName = String(input.studentName || "");
  const seed = Number(input.shuffleSeed || 1);
  const totalDays: PrintBundlePeriodDays =
    input.periodDays === 5 || input.periodDays === 10 ? input.periodDays : 20;
  const isBooklet = input.layoutMode === "booklet_a5";
  const useBindingMargin = !isBooklet && Boolean(input.bindingMargin);

  const bookParts =
    input.includeBook && input.targetBook
      ? extractBookBundleParts({
          targetBook: input.targetBook,
          worksheets: input.bookWorksheets || {},
          pageIllustrations:
            input.pageIllustrations || input.targetBook.page_illustrations || [],
          studentName,
          nameMode,
          assetOrigin: origin
        })
      : null;

  const hasBookActivities = Boolean(
    bookParts &&
      (bookParts.weekPages[1].length > 0 ||
        bookParts.weekPages[2].length > 0 ||
        bookParts.weekPages[3].length > 0 ||
        bookParts.weekPages[4].length > 0)
  );

  const startWeek = input.bookStartWeek || 1;
  const orderedBookActivityPages: string[] = [];
  if (bookParts && hasBookActivities) {
    const weekOrder: Array<1 | 2 | 3 | 4> = [startWeek];
    for (let offset = 1; offset < 4; offset += 1) {
      weekOrder.push((((startWeek - 1 + offset) % 4) + 1) as 1 | 2 | 3 | 4);
    }
    for (const wk of weekOrder) {
      orderedBookActivityPages.push(...(bookParts.weekPages[wk] || []));
    }
  }

  const storyPages =
    bookParts && input.includeBookStoryFront ? bookParts.storyPages : [];

  const vocabItems = Array.isArray(input.vocabItems) ? input.vocabItems : [];
  const alphabetLetters = (input.alphabetLetters || [])
    .map((c) => String(c || "").trim().slice(0, 1).toUpperCase())
    .filter((c) => /^[A-Z]$/.test(c));

  const tocEntries: Array<{ label: string; startPage: number; endPage: number }> = [];
  const pagesAfterToc: string[] = [];
  const answerBuckets: DayAnswerBucket[] = [];

  // Cursor starts after Cover (p.1) + TOC (p.2)
  let pageCursor = 3;

  // 1. Front Storybook pages (daily read-aloud section)
  if (storyPages.length > 0) {
    const startP = pageCursor;
    storyPages.forEach((sp) => {
      pagesAfterToc.push(sp);
      pageCursor += 1;
    });
    tocEntries.push({
      label: `원서 본문 전체 (매일 읽기 · ${input.targetBook?.title || ""})`,
      startPage: startP,
      endPage: pageCursor - 1
    });
  }

  // 2. Day 1..N mixed daily sheets
  const dayStartPageMap: Array<{ day: number; startPage: number; summary: string }> = [];

  for (let day = 1; day <= totalDays; day += 1) {
    const dayStartP = pageCursor;
    const dayBucket: DayAnswerBucket = { day, items: [] };
    const modulesDone: string[] = [];

    // 2a. Daily Book Activity
    if (orderedBookActivityPages.length > 0) {
      const bookPg =
        orderedBookActivityPages[(day - 1) % orderedBookActivityPages.length];
      if (bookPg) {
        pagesAfterToc.push(renderBookDailyPageWithTag(bookPg, day));
        pageCursor += 1;
        modulesDone.push("원서 활동");
      }
    }

    // 2b. Daily Vocab
    if (input.includeVocab && vocabItems.length > 0) {
      const vocSec = buildDailyVocabSection(day, totalDays, vocabItems, seed);
      pagesAfterToc.push(
        wrapDaySheet(
          day,
          `영단어 · ${input.vocabLabel || "어휘"}`,
          vocSec.subtitleKr,
          vocSec.html,
          "소리 내어 읽으며 철자와 뜻을 함께 익혀 보세요.",
          studentName,
          nameMode
        )
      );
      pageCursor += 1;
      modulesDone.push("영단어");
      vocSec.answerLines.forEach((line) => {
        dayBucket.items.push({ moduleKr: "영단어", line });
      });
    }

    // 2c. Daily Alphabet +/or Phonics
    if (input.includeAlphabet && alphabetLetters.length > 0) {
      const perDayAlpha = alphabetLetters.length > totalDays ? 2 : 1;
      const startA = ((day - 1) * perDayAlpha) % alphabetLetters.length;
      const dayLetters = Array.from(
        { length: Math.min(perDayAlpha, alphabetLetters.length) },
        (_, i) => alphabetLetters[(startA + i) % alphabetLetters.length]
      );
      const ab = renderAlphabetDailyBlockHtml(dayLetters, seed + day * 11);
      pagesAfterToc.push(
        wrapDaySheet(
          day,
          "알파벳 획순 · 순서",
          `오늘의 알파벳: ${dayLetters.join(", ")}`,
          ab.html,
          "번호 순서대로 천천히 따라 쓰고 짝을 찾아 보세요.",
          studentName,
          nameMode
        )
      );
      pageCursor += 1;
      modulesDone.push(`알파벳(${dayLetters.join(",")})`);
      dayBucket.items.push({ moduleKr: "알파벳", line: ab.answerText });
    }

    if (input.includePhonics) {
      const stepNum = (input.phonicsStep || 1) as 1 | 2 | 3 | 4;
      const bkIdx = (input.phonicsBookIdx || 1) as 1 | 2 | 3;
      const phSec = buildDailyPhonicsSection(day, stepNum, bkIdx, seed, origin);
      pagesAfterToc.push(
        wrapDaySheet(
          day,
          `파닉스 Step ${stepNum}`,
          phSec.subtitleKr,
          phSec.html,
          "입 모양을 보며 소리를 하나씩 합쳐 읽어 보세요.",
          studentName,
          nameMode
        )
      );
      pageCursor += 1;
      modulesDone.push("파닉스");
      phSec.answerLines.forEach((line) => {
        dayBucket.items.push({ moduleKr: "파닉스", line });
      });
    }

    // 2d. Daily Grammar
    if (input.includeGrammar) {
      const grSec = buildDailyGrammarSection(
        day,
        input.grammarStage || 1,
        input.grammarStartUnitId || "s1_u1",
        seed,
        origin
      );
      pagesAfterToc.push(
        wrapDaySheet(
          day,
          "스토리 문법",
          grSec.subtitleKr,
          grSec.html,
          "원서 속 문장 구조와 연결을 생각하며 풀어 보세요.",
          studentName,
          nameMode
        )
      );
      pageCursor += 1;
      modulesDone.push("문법");
      grSec.answerLines.forEach((line) => {
        dayBucket.items.push({ moduleKr: "문법", line });
      });
    }

    dayStartPageMap.push({
      day,
      startPage: dayStartP,
      summary: modulesDone.join(" · ") || "자율 복습"
    });
    if (dayBucket.items.length > 0) {
      answerBuckets.push(dayBucket);
    }
  }

  if (dayStartPageMap.length > 0) {
    tocEntries.push({
      label: `일별 혼합 학습 (DAY 1 ~ DAY ${totalDays})`,
      startPage: dayStartPageMap[0].startPage,
      endPage: pageCursor - 1
    });
  }

  // 3. Answer Key pages (paginate by actual line budget so days are never clipped)
  if (input.includeAnswerKey && answerBuckets.length > 0) {
    const ansStart = pageCursor;
    const ansPages: typeof answerBuckets[] = [];
    let currentSlice: typeof answerBuckets = [];
    let currentLines = 0;
    const MAX_LINES_PER_PAGE = 32;
    for (const bucket of answerBuckets) {
      const weight = Math.max(2, bucket.items.length + 1);
      if (currentSlice.length > 0 && (currentLines + weight > MAX_LINES_PER_PAGE || currentSlice.length >= 6)) {
        ansPages.push(currentSlice);
        currentSlice = [];
        currentLines = 0;
      }
      currentSlice.push(bucket);
      currentLines += weight;
    }
    if (currentSlice.length > 0) ansPages.push(currentSlice);

    for (const slice of ansPages) {
      const ansBody = `
        <div class="bd-ans-grid">
          ${slice
            .map(
              (b) => `
            <div class="bd-ans-card">
              <div class="bd-ans-day">DAY ${b.day}</div>
              <div class="bd-ans-list">
                ${b.items
                  .map(
                    (it) => `<div class="bd-ans-line"><span class="bd-ans-mod">[${escHtml(it.moduleKr)}]</span> ${escHtml(it.line)}</div>`
                  )
                  .join("")}
              </div>
            </div>
          `
            )
            .join("")}
        </div>
      `;
      pagesAfterToc.push(
        `
        <section class="sheet-page bd-day-page">
          <header class="bd-sheet-head">
            <div class="bd-head-left">
              <span class="bd-day-pill" style="background:#0f172a;">정답지</span>
              <div>
                <div class="bd-head-mod">통합 학습지 정답 확인</div>
                <div class="bd-head-sub">DAY ${slice[0].day} ~ DAY ${slice[slice.length - 1].day}</div>
              </div>
            </div>
          </header>
          <main class="bd-sheet-body">${ansBody}</main>
          <footer class="bd-sheet-foot">
            <span>선생님 · 학부모님 확인용</span>
            <span>BADA English Answer Key</span>
          </footer>
        </section>
      `
      );
      pageCursor += 1;
    }
    tocEntries.push({
      label: "통합 정답지",
      startPage: ansStart,
      endPage: pageCursor - 1
    });
  }

  // Build Page 1 Cover + Page 2 TOC
  const periodLabel =
    totalDays === 5 ? "1주(5일)" : totalDays === 10 ? "2주(10일)" : "1개월(20일)";
  const includedBadges: string[] = [];
  if (input.includeBook && input.targetBook) includedBadges.push(`원서: ${input.targetBook.title}`);
  if (input.includeVocab && vocabItems.length > 0) includedBadges.push(`영단어: ${input.vocabLabel || "어휘"}`);
  if (input.includeAlphabet && alphabetLetters.length > 0) includedBadges.push(`알파벳: ${alphabetLetters.join(",")}`);
  if (input.includePhonics) includedBadges.push(`파닉스 Step ${input.phonicsStep || 1}`);
  if (input.includeGrammar) includedBadges.push(`문법 Stage ${input.grammarStage || 1}`);

  const nameLineVal =
    nameMode === "student" && studentName.trim()
      ? escHtml(studentName.trim())
      : nameMode === "blank"
        ? "_________________________"
        : "";

  const coverPageHtml = `
    <section class="sheet-page bd-cover-page">
      <div class="bd-cover-top">
        <div class="bd-cover-brand">${escHtml(input.academyName || "BADA English")}</div>
        <span class="bd-cover-badge">${escHtml(periodLabel)} 맞춤 통합 교재</span>
      </div>

      <div class="bd-cover-center">
        <div class="bd-cover-kicker">매일 하루치 혼합 학습지 묶음</div>
        <h1 class="bd-cover-title">${escHtml(input.bundleTitle)}</h1>
        ${
          bookParts?.coverUrl
            ? `<div class="bd-cover-art-wrap"><img src="${escHtml(bookParts.coverUrl)}" alt="Cover" class="bd-cover-art" /></div>`
            : `<div class="bd-cover-frame-empty">BADA DAILY WORKBOOK</div>`
        }
        <div class="bd-cover-pills">
          ${includedBadges.map((b) => `<span class="bd-cover-pill">${escHtml(b)}</span>`).join("")}
        </div>
      </div>

      <div class="bd-cover-bottom">
        ${
          nameMode === "none"
            ? `<div class="bd-cover-meta-line">기간: _____ . ___ . ___ ~ _____ . ___ . ___</div>`
            : `<div class="bd-cover-nameplate">
                <div class="bd-cover-name-lbl">이름 / NAME</div>
                <div class="bd-cover-name-val">${nameLineVal}</div>
              </div>`
        }
      </div>
    </section>
  `;

  const tocPageHtml = `
    <section class="sheet-page bd-day-page">
      <header class="bd-sheet-head">
        <div class="bd-head-left">
          <span class="bd-day-pill" style="background:#0369a1;">목차</span>
          <div>
            <div class="bd-head-mod">교재 구성 및 매일 학습 체크표</div>
            <div class="bd-head-sub">${escHtml(periodLabel)} · 총 ${pageCursor - 1}쪽</div>
          </div>
        </div>
      </header>

      <main class="bd-sheet-body" style="justify-content:flex-start;gap:12px;">
        <div class="bd-toc-box">
          ${tocEntries
            .map(
              (entry) => `
            <div class="bd-toc-row">
              <span class="bd-toc-lbl">${escHtml(entry.label)}</span>
              <span class="bd-toc-pg">p.${entry.startPage} ~ p.${entry.endPage}</span>
            </div>`
            )
            .join("")}
        </div>

        <table class="bd-tracker-table">
          <thead>
            <tr>
              <th style="width:62px;">일차</th>
              <th style="width:52px;">시작쪽</th>
              <th>오늘 할 영역</th>
              <th style="width:74px;">학습 날짜</th>
              <th style="width:64px;">완료</th>
            </tr>
          </thead>
          <tbody>
            ${dayStartPageMap
              .map(
                (d) => `
              <tr>
                <td style="font-weight:800;text-align:center;">DAY ${d.day}</td>
                <td style="text-align:center;color:#0369a1;font-weight:700;">p.${d.startPage}</td>
                <td>${escHtml(d.summary)}</td>
                <td></td>
                <td style="text-align:center;">□</td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </main>

      <footer class="bd-sheet-foot">
        <span>원서 본문은 책 맨 앞쪽에서 매일 소리 내어 읽어 주세요.</span>
        <span>BADA English</span>
      </footer>
    </section>
  `;

  const allLogicalPages = [coverPageHtml, tocPageHtml, ...pagesAfterToc];

  const numberedPages = allLogicalPages.map((pgHtml, idx) => {
    const pageNo = idx + 1;
    const parityClass = useBindingMargin
      ? pageNo % 2 === 1
        ? "bd-bind-odd"
        : "bd-bind-even"
      : "";
    let out = pgHtml;
    if (parityClass) {
      out = out.replace(/class="sheet-page([^"]*)"/, `class="sheet-page$1 ${parityClass}"`);
    }
    if (!out.includes("footer-page") && !out.includes("bd-cover-page")) {
      out = out.replace(
        /<\/footer>/,
        `<span style="font-family:'Fredoka',sans-serif;font-weight:700;color:#0369a1;">p.${pageNo} / ${allLogicalPages.length}</span></footer>`
      );
    }
    return out;
  });

  const totalPages = numberedPages.length;
  const contentHtml = isBooklet
    ? buildBookletImpositionHtml(
        numberedPages,
        (num) => `
          <section class="sheet-page bd-day-page">
            <div style="flex:1;border:2px dashed #cbd5e1;border-radius:16px;padding:18px;display:flex;flex-direction:column;justify-content:space-between;">
              <div style="font-family:'Fredoka',sans-serif;font-size:16px;font-weight:700;color:#0369a1;">My Study Notes</div>
              <div style="font-size:12px;color:#94a3b8;text-align:right;">p.${num}</div>
            </div>
          </section>`
      )
    : numberedPages.join("\n");

  const physicalSheets = isBooklet
    ? Math.max(4, Math.ceil(totalPages / 4) * 4) / 2
    : totalPages;

  const toolbarTip = isBooklet
    ? `반접기 A5 소책자 미리보기 (총 ${totalPages}쪽 · 용지 ${physicalSheets}매 · 양면 짧은 쪽 넘기기)`
    : useBindingMargin
      ? `맞춤 통합 학습지 미리보기 (총 ${totalPages}쪽 · 양면 제본 안쪽 여백 적용)`
      : `맞춤 통합 학습지 미리보기 (총 ${totalPages}쪽 · A4 세로 인쇄 또는 PDF 저장)`;

  const bundleCss = `
    ${bookParts?.bookCss || ""}
    ${!bookParts ? `
      @page {
        size: ${isBooklet ? "A4 landscape" : "A4 portrait"};
        margin: ${isBooklet ? "6mm" : "7mm"};
      }
      * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      body { margin: 0; padding: 0; font-family: "Gowun Dodum", "Malgun Gothic", sans-serif; color: #0f172a; background: #e2e8f0; }
      .print-toolbar { position: sticky; top: 0; z-index: 50; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 18px; background: #0f172a; color: #f8fafc; font-size: 13px; font-weight: 700; }
      .print-btn { padding: 8px 18px; border: none; border-radius: 999px; background: #0284c7; color: #ffffff; font-size: 13px; font-weight: 800; cursor: pointer; }
      .sheet-page { width: 194mm; height: 280mm; margin: 12px auto; padding: 6mm 7mm; background: #ffffff; border-radius: 8px; box-shadow: 0 4px 18px rgba(15, 23, 42, 0.12); display: flex; flex-direction: column; justify-content: flex-start; overflow: hidden; page-break-after: always; }
      .booklet-sheet { width: 280mm; height: 192mm; margin: 12px auto; background: #ffffff; box-shadow: 0 4px 18px rgba(15, 23, 42, 0.14); display: grid; grid-template-columns: 1fr 1px 1fr; align-items: stretch; overflow: hidden; page-break-after: always; }
      .booklet-half { position: relative; width: 139mm; height: 192mm; padding: 1mm 3.5mm; overflow: hidden; }
      .booklet-scale { width: 194mm; height: 280mm; transform: scale(0.68); transform-origin: top left; }
      .booklet-scale .sheet-page { margin: 0; border-radius: 0; box-shadow: none; page-break-after: auto; }
      .booklet-fold-guide { border-left: 1px dashed #cbd5e1; height: 100%; }
      svg.ruled-svg { display: block; width: 100%; height: auto; overflow: visible; }
      svg.ruled-svg text.trace-svg-text { font-family: "Andika", sans-serif; font-weight: 400; fill: rgba(71, 85, 105, 0.36); }
      @media print {
        body { background: #ffffff; }
        .no-print { display: none !important; }
        .sheet-page { margin: 0; box-shadow: none; border-radius: 0; width: 100%; height: 280mm; }
        .booklet-sheet { margin: 0; box-shadow: none; width: 280mm; height: 192mm; }
        .sheet-page:last-child, .booklet-sheet:last-child { page-break-after: auto; }
      }
    ` : ""}

    ${isBooklet ? `
      @page { size: A4 landscape; margin: 8mm; }
    ` : ""}

    .sheet-page.bd-bind-odd:not(.bd-cover-page) { padding-left: 14mm; padding-right: 6mm; }
    .sheet-page.bd-bind-even:not(.bd-cover-page) { padding-left: 6mm; padding-right: 14mm; }

    .bd-book-day-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 3px 10px;
      margin-bottom: 5px;
      border-radius: 8px;
      background: #0f172a;
      color: #f8fafc;
      font-size: 11px;
      font-weight: 800;
      flex-shrink: 0;
    }

    /* Bundle Cover Page */
    .bd-cover-page {
      padding: 14mm 14mm;
      background: #fdfaf2;
      border: 3px solid #cbd5e1;
      justify-content: space-between;
    }
    .bd-cover-top { display: flex; align-items: center; justify-content: space-between; }
    .bd-cover-brand { font-family: "Fredoka", "Jua", sans-serif; font-size: 17px; font-weight: 700; color: #0f172a; }
    .bd-cover-badge { padding: 4px 14px; border-radius: 999px; background: #0284c7; color: #ffffff; font-size: 13px; font-weight: 800; }
    .bd-cover-center { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 14px; }
    .bd-cover-kicker { font-size: 14px; font-weight: 800; color: #0369a1; letter-spacing: 0.04em; }
    .bd-cover-title { font-family: "Fredoka", "Jua", sans-serif; font-size: 32px; line-height: 1.25; color: #0f172a; margin: 0; }
    .bd-cover-art-wrap {
      width: 96mm;
      height: 96mm;
      border-radius: 22px;
      border: 2.5px solid #cbd5e1;
      overflow: hidden;
      background: #ffffff;
      box-shadow: 0 8px 24px rgba(15, 23, 42, 0.1);
    }
    .bd-cover-art { width: 100%; height: 100%; object-fit: cover; }
    .bd-cover-frame-empty {
      width: 96mm;
      height: 68mm;
      border-radius: 20px;
      border: 2.5px dashed #0284c7;
      background: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: "Fredoka", sans-serif;
      font-size: 22px;
      font-weight: 700;
      color: #0369a1;
    }
    .bd-cover-pills { display: flex; flex-wrap: wrap; justify-content: center; gap: 7px; max-width: 150mm; }
    .bd-cover-pill { padding: 4px 12px; border-radius: 999px; background: #ffffff; border: 1.5px solid #cbd5e1; font-size: 12px; font-weight: 800; color: #334155; }
    .bd-cover-bottom { display: flex; justify-content: center; }
    .bd-cover-nameplate {
      width: 120mm;
      border: 2.5px dashed #0284c7;
      border-radius: 18px;
      background: #ffffff;
      padding: 10px 18px;
      text-align: center;
    }
    .bd-cover-name-lbl { font-size: 12px; font-weight: 800; color: #0369a1; }
    .bd-cover-name-val { font-family: "Jua", sans-serif; font-size: 24px; font-weight: 700; color: #0f172a; margin-top: 4px; min-height: 28px; }
    .bd-cover-meta-line { font-size: 14px; font-weight: 700; color: #475569; }

    /* Daily Sheet Chrome */
    .bd-sheet-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding-bottom: 6px;
      border-bottom: 2px solid #0284c7;
      margin-bottom: 8px;
      flex-shrink: 0;
    }
    .bd-head-left { display: flex; align-items: center; gap: 9px; }
    .bd-day-pill {
      padding: 4px 11px;
      border-radius: 999px;
      background: #0284c7;
      color: #ffffff;
      font-family: "Fredoka", sans-serif;
      font-size: 13px;
      font-weight: 700;
      flex-shrink: 0;
    }
    .bd-head-mod { font-size: 15px; font-weight: 800; color: #0f172a; }
    .bd-head-sub { font-size: 11.5px; font-weight: 700; color: #0369a1; }
    .bd-head-meta { display: flex; gap: 10px; font-size: 11.5px; font-weight: 700; color: #334155; flex-shrink: 0; }
    .bd-sheet-body { flex: 1; display: flex; flex-direction: column; justify-content: space-between; gap: 8px; overflow: hidden; }
    .bd-sheet-foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-top: 6px;
      border-top: 1px dashed #cbd5e1;
      font-size: 11px;
      color: #64748b;
      flex-shrink: 0;
    }

    /* TOC & Daily Tracker */
    .bd-toc-box { border: 1.8px solid #cbd5e1; border-radius: 12px; background: #fdfaf2; padding: 8px 12px; display: flex; flex-direction: column; gap: 4px; }
    .bd-toc-row { display: flex; justify-content: space-between; font-size: 12px; font-weight: 700; color: #1e293b; }
    .bd-toc-pg { color: #0369a1; font-family: "Fredoka", sans-serif; }
    .bd-tracker-table { width: 100%; border-collapse: collapse; font-size: 11px; }
    .bd-tracker-table th, .bd-tracker-table td { border: 1px solid #cbd5e1; padding: 3.5px 6px; }
    .bd-tracker-table th { background: #f1f5f9; font-weight: 800; color: #0f172a; }

    /* Daily Vocab Styles */
    .bd-voc-wrap { display: flex; flex-direction: column; gap: 7px; }
    .bd-callout { padding: 6px 10px; border-radius: 9px; background: #f0f9ff; border: 1.2px solid #bae6fd; font-size: 12px; font-weight: 700; color: #0c4a6e; }
    .bd-voc-card {
      display: grid;
      grid-template-columns: 1fr 1.45fr;
      align-items: center;
      gap: 10px;
      padding: 6px 10px;
      border: 1.5px solid #cbd5e1;
      border-radius: 11px;
      background: #fdfaf2;
    }
    .bd-voc-left { display: flex; align-items: center; gap: 8px; }
    .bd-voc-num {
      width: 22px;
      height: 22px;
      border-radius: 999px;
      background: #0284c7;
      color: #ffffff;
      font-family: "Fredoka", sans-serif;
      font-size: 12px;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .bd-voc-en { font-family: "Andika", sans-serif; font-size: 18px; font-weight: 700; color: #0f172a; }
    .bd-voc-kr { font-size: 12px; font-weight: 700; color: #475569; }
    .bd-subhead { font-size: 12px; font-weight: 800; color: #0369a1; margin-top: 2px; }
    .bd-voc-match { border: 1.5px solid #e5dcc9; border-radius: 11px; background: #ffffff; padding: 7px 10px; display: flex; flex-direction: column; gap: 5px; }
    .bd-voc-match-grid { display: grid; grid-template-columns: 1fr 1fr; column-gap: 78px; row-gap: 8px; }
    .bd-voc-match-col { display: flex; flex-direction: column; gap: 8px; }
    .bd-voc-m-item { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 13px; font-weight: 700; padding: 6px 10px; border: 1.3px solid #cbd5e1; border-radius: 9px; background: #fdfaf2; min-height: 36px; }
    .bd-voc-m-right { justify-content: flex-start; }
    .bd-m-dot { width: 10px; height: 10px; border-radius: 999px; border: 2px solid #0284c7; background: #ffffff; flex-shrink: 0; }
    .bd-m-en { font-family: "Andika", sans-serif; color: #0f172a; }
    .bd-m-kr { color: #334155; }
    .bd-vt-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .bd-vt-table th, .bd-vt-table td { border: 1.2px solid #cbd5e1; padding: 6px 8px; height: 42px; vertical-align: middle; }
    .bd-vt-table th { background: #f8fafc; font-weight: 800; color: #0f172a; }
    .bd-vt-num { text-align: center; font-weight: 800; color: #475569; }
    .bd-vt-word { font-family: "Andika", sans-serif; font-weight: 700; font-size: 15px; }

    /* Daily Phonics Styles */
    .bd-ph-wrap { display: flex; flex-direction: column; gap: 7px; }
    .bd-ph-grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .bd-ph-grid3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .bd-ph-sound-card, .bd-ph-blend-card, .bd-ph-sight-card {
      border: 1.5px solid #cbd5e1;
      border-radius: 11px;
      background: #fdfaf2;
      padding: 7px 9px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .bd-mouth-img { width: 40px; height: 40px; object-fit: cover; border-radius: 8px; border: 1px solid #cbd5e1; background: #ffffff; flex-shrink: 0; }
    .bd-tile-row { display: flex; gap: 4px; flex-wrap: wrap; }
    .bd-tile {
      padding: 2px 7px;
      border-radius: 6px;
      border: 1.3px solid #7dd3fc;
      background: #ffffff;
      font-family: "Andika", sans-serif;
      font-size: 14px;
      font-weight: 700;
      color: #0c4a6e;
    }

    /* Answer Key Grid */
    .bd-ans-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 9px; }
    .bd-ans-card { border: 1.4px solid #cbd5e1; border-radius: 10px; background: #fdfaf2; padding: 7px 10px; }
    .bd-ans-day { font-family: "Fredoka", sans-serif; font-size: 13px; font-weight: 700; color: #0369a1; margin-bottom: 4px; }
    .bd-ans-list { display: flex; flex-direction: column; gap: 3px; }
    .bd-ans-line { font-size: 11.5px; line-height: 1.35; color: #1e293b; }
    .bd-ans-mod { font-weight: 800; color: #0f172a; }

    ${ALPHABET_DAILY_BLOCK_CSS}
    ${GRAMMAR_PRINT_CSS}
  `;

  const html = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<title>${escHtml(input.bundleTitle)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Andika:wght@400;700&family=Fredoka:wght@500;600;700&family=Gowun+Dodum&family=Jua&display=swap" rel="stylesheet" />
<style>
${bundleCss}
</style>
</head>
<body>
  <div class="no-print print-toolbar">
    <span>${escHtml(toolbarTip)}</span>
    <button type="button" class="print-btn" onclick="window.print()">인쇄 / PDF 저장</button>
  </div>
  ${contentHtml}
  <script>
    ${CALIBRATION_SCRIPT_SNIPPET}
    async function readyAndPrint() {
      try {
        if (document.fonts && document.fonts.ready) {
          await document.fonts.ready;
        }
      } catch (e) {}
      calibrateRuledLines();
      var imgs = Array.prototype.slice.call(document.images || []);
      await Promise.race([
        Promise.all(imgs.map(function (img) {
          if (img.complete) return Promise.resolve();
          return new Promise(function (resolve) {
            img.addEventListener('load', resolve, { once: true });
            img.addEventListener('error', resolve, { once: true });
          });
        })),
        new Promise(function (resolve) { setTimeout(resolve, 2600); })
      ]);
      calibrateRuledLines();
      setTimeout(function () { window.print(); }, 220);
    }
    window.addEventListener('load', function () { void readyAndPrint(); });
  </script>
</body>
</html>`;

  return {
    html,
    totalPages,
    physicalSheets,
    tocEntries
  };
}

export function printDailyBundleHtml(input: BundlePrintInput): BundleBuildResult {
  const result = buildDailyBundleHtml(input);
  const win =
    input.preOpenedWindow || window.open("", "_blank", "width=1060,height=920");
  if (!win) return result;
  win.document.open();
  win.document.write(result.html);
  win.document.close();
  return result;
}
