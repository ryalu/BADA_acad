import type {
  SpecialVocabDeck,
  SpecialVocabFormItem,
  SpecialVocabWordItem
} from "../../types";
import type { WorksheetNameMode } from "./worksheetPrinter";
import {
  CALIBRATION_SCRIPT_SNIPPET,
  escHtml,
  renderRuledSvgBlock
} from "./worksheetRuledSvg";
import { getWorksheetTheme } from "./worksheetThemes";
import {
  buildMissingLetterMask,
  buildQuizOptions,
  buildScrambledLetters,
  buildWordSearchGrid,
  chunkArray,
  createSeededRng,
  seededShuffle,
  type PrintableVocabItem,
  type WordSearchResult
} from "./vocabWorksheetHelpers";

export type VocabActivityId =
  | "atlas_trace"
  | "wave_match"
  | "word_search"
  | "missing_pearls"
  | "shell_scramble"
  | "word_hunt"
  | "popo_quiz"
  | "fold_check";

export type VocabTestType = "meaning" | "spelling" | "mixed";
export type VocabOrderMode = "sequential" | "shuffled";
export type VocabTestLineStyle = "ruled4" | "single";
export type VocabTestColumns = 1 | 2;
export type VocabTestDuplexMode = "none" | "same" | "reshuffle" | "swap_type";
export type SpecialFormBlankMode = "keep_first" | "random_blanks" | "all_blanks";

export interface PrintSpecialFormsOptions {
  deck: SpecialVocabDeck;
  categoryTitleKr: string;
  orderMode: VocabOrderMode;
  shuffleSeed: number;
  blankMode: SpecialFormBlankMode;
  wordTestType?: VocabTestType;
  testColumns?: VocabTestColumns;
  duplexMode?: VocabTestDuplexMode;
  includeAnswerKey: boolean;
  studentName?: string;
  nameMode?: WorksheetNameMode;
  assetOrigin?: string;
  preOpenedWindow?: Window | null;
}

export interface PrintVocabWorksheetOptions {
  documentMode: "activity" | "test";
  unitTitleKr: string;
  stageLabelKr?: string;
  tierLabelKr?: string;
  setLabelKr?: string;
  stage: 1 | 2 | 3;
  items: PrintableVocabItem[];
  allUnitPool?: PrintableVocabItem[];
  activities?: VocabActivityId[];
  showPictures?: boolean;
  testType?: VocabTestType;
  orderMode?: VocabOrderMode;
  shuffleSeed?: number;
  lineStyle?: VocabTestLineStyle;
  testColumns?: VocabTestColumns;
  duplexMode?: VocabTestDuplexMode;
  includeAnswerKey?: boolean;
  studentName?: string;
  nameMode?: WorksheetNameMode;
  assetOrigin?: string;
  preOpenedWindow?: Window | null;
}

const BADA_THEME = getWorksheetTheme({
  id: "bada_level2_ocean_friends",
  title: "BADA Ocean Vocabulary",
  full_text: "ocean popo"
});

const WAVE_DIVIDER_SVG = `<svg viewBox="0 0 120 14" width="90" height="11"><path d="M0 7 Q15 2 30 7 T60 7 T90 7 T120 7" fill="none" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round"/></svg>`;
const SEASHELL_SVG = `<svg viewBox="0 0 24 24" width="15" height="15"><path d="M12 4C6.5 4 3 8 3 13c0 2.6 1.7 4.7 4.2 5.4L8.5 20h7l1.3-1.6C19.3 17.7 21 15.6 21 13c0-5-3.5-9-9-9z" fill="#f0f9ff" stroke="#0284c7" stroke-width="1.6"/><path d="M12 4v15M8 6l2.2 13M16 6l-2.2 13" stroke="#7dd3fc" stroke-width="1.2"/></svg>`;
const PEARL_DOT_SVG = `<svg viewBox="0 0 18 18" width="14" height="14"><circle cx="9" cy="9" r="7" fill="#ffffff" stroke="#0284c7" stroke-width="1.7"/><circle cx="6.8" cy="6.8" r="1.8" fill="#bae6fd"/></svg>`;
const CHEST_SVG = `<svg viewBox="0 0 28 24" width="22" height="19"><rect x="3" y="8" width="22" height="13" rx="3" fill="#fef3c7" stroke="#d97706" stroke-width="1.8"/><path d="M3 10c0-4 4-6 11-6s11 2 11 6" fill="#fde68a" stroke="#d97706" stroke-width="1.8"/><rect x="12" y="10" width="4" height="5" rx="1" fill="#ffffff" stroke="#b45309" stroke-width="1.4"/></svg>`;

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

function renderThumbImg(
  url: string | null | undefined,
  alt: string,
  origin: string,
  sizePx: number
): string {
  const abs = resolveAssetUrl(url, origin);
  if (!abs) return "";
  return `<img class="v-thumb" src="${escHtml(abs)}" alt="${escHtml(alt)}" style="width:${sizePx}px;height:${sizePx}px;" />`;
}

function renderPhonicsStyledWord(item: PrintableVocabItem): string {
  const baseWord = item.word || item.displayWord;
  const display = item.displayWord || item.word;
  const w =
    typeof item.phonicsStart === "number" &&
    typeof item.phonicsEnd === "number" &&
    item.phonicsEnd > item.phonicsStart &&
    item.phonicsEnd <= baseWord.length &&
    display.toLowerCase() === baseWord.toLowerCase()
      ? display
      : baseWord;
  if (
    typeof item.phonicsStart === "number" &&
    typeof item.phonicsEnd === "number" &&
    item.phonicsEnd > item.phonicsStart &&
    item.phonicsEnd <= w.length
  ) {
    const pre = w.slice(0, item.phonicsStart);
    const mid = w.slice(item.phonicsStart, item.phonicsEnd);
    const post = w.slice(item.phonicsEnd);
    return `${escHtml(pre)}<span class="phonics-hl">${escHtml(mid)}</span>${escHtml(post)}`;
  }
  return escHtml(display);
}

interface SheetHeaderMetaOptions {
  unitTitleKr: string;
  setLabelKr?: string;
  studentName?: string;
  nameMode?: WorksheetNameMode;
  itemCount: number;
}

function renderNameAndScoreMeta(
  opts: SheetHeaderMetaOptions,
  isTest: boolean,
  totalCount: number
): string {
  const nameMode = opts.nameMode || "blank";
  const nameVal =
    nameMode === "student"
      ? `<span class="meta-val">${escHtml(opts.studentName || "학생")}</span>`
      : nameMode === "blank"
        ? `<span class="meta-blank"></span>`
        : "";
  const nameField =
    nameMode === "none"
      ? ""
      : `<div class="meta-chip"><span class="meta-lbl">이름</span>${nameVal}</div>`;
  const dateField = `<div class="meta-chip"><span class="meta-lbl">날짜</span><span class="meta-blank meta-date"></span></div>`;
  const scoreField = isTest
    ? `<div class="score-pill">점수 <span class="score-line"></span> / ${totalCount} &nbsp;|&nbsp; PASS / RETEST</div>`
    : "";

  return `<div class="header-meta-wrap">${nameField}${dateField}${scoreField}</div>`;
}

interface PageDraft {
  badgeText: string;
  subtitleKr: string;
  bodyHtml: string;
  isTest?: boolean;
  testTotal?: number;
  isBlankBack?: boolean;
}

interface BuiltAnswerEntry {
  sectionTitle: string;
  kind: "pairs" | "wordsearch" | "test_table";
  rows?: Array<{ num: number; prompt: string; answer: string }>;
  wsResult?: WordSearchResult;
  testPages?: PageDraft[];
}

function wrapSheetPage(
  draft: PageDraft,
  pageIdx: number,
  totalPages: number,
  opts: SheetHeaderMetaOptions,
  origin: string
): string {
  if (draft.isBlankBack) {
    return `<section class="sheet-page sheet-page-blank"><div class="no-print blank-back-note">양면 인쇄 시 정답지가 시험지 뒷면에 찍히지 않도록 삽입된 빈 페이지입니다.</div></section>`;
  }
  const popoUrl = resolveAssetUrl("/assets/popo-3d.jpg", origin);
  const headerTitle = [opts.unitTitleKr, opts.setLabelKr].filter(Boolean).join(" · ");
  const isAnswerKey = draft.badgeText.includes("정답지");

  return `
    <section class="sheet-page">
      <header class="sheet-header">
        <div class="header-left">
          <img class="popo-emblem" src="${escHtml(popoUrl)}" alt="BADA Popo" />
          <div>
            <div class="brand-line">BADA ENGLISH</div>
            <div class="header-title">${escHtml(headerTitle)}</div>
          </div>
        </div>
        <div class="header-right">
          <span class="mission-pill">${escHtml(draft.badgeText)}</span>
          ${isAnswerKey ? "" : renderNameAndScoreMeta(opts, Boolean(draft.isTest), draft.testTotal || opts.itemCount)}
        </div>
      </header>

      <div class="prompt-banner">
        <span class="prompt-wave">${WAVE_DIVIDER_SVG}</span>
        <span class="prompt-text">${escHtml(draft.subtitleKr)}</span>
      </div>

      <main class="sheet-body">
        ${draft.bodyHtml}
      </main>

      <footer class="sheet-footer">
        <div class="footer-left">${isAnswerKey ? "BADA 영어 학원 · 교사용 정답지" : "BADA 영어 학원 · 바다 단어 탐험"}</div>
        <div class="footer-center">
          ${isAnswerKey ? "" : `<span class="check-label">복습 체크</span>${SEASHELL_SVG}${SEASHELL_SVG}${SEASHELL_SVG}`}
        </div>
        <div class="footer-page">${pageIdx + 1} / ${totalPages}</div>
      </footer>
    </section>
  `;
}

// ============================================================================
// 8 BADA ACTIVITY RENDERERS
// ============================================================================

function renderAtlasTracePages(
  items: PrintableVocabItem[],
  showPictures: boolean,
  origin: string
): PageDraft[] {
  const pages = chunkArray(items, 5);
  return pages.map((slice, pIdx) => {
    const rowsHtml = slice
      .map((item, i) => {
        const num = pIdx * 5 + i + 1;
        const thumb = showPictures ? renderThumbImg(item.imageUrl, item.word, origin, 56) : "";
        const isSuffix = item.affixInfo?.affixType === "suffix";
        const meaningDisplay = item.affixInfo
          ? isSuffix
            ? `${item.affixInfo.rootWord} (${item.affixInfo.rootMeaningKr}) + ${item.affixInfo.affix} (${item.affixInfo.affixMeaningKr}) → ${item.meaningKr}`
            : `${item.affixInfo.affix} (${item.affixInfo.affixMeaningKr}) + ${item.affixInfo.rootWord} (${item.affixInfo.rootMeaningKr}) → ${item.meaningKr}`
          : item.meaningKr;

        return `
          <div class="atlas-card">
            <div class="atlas-top">
              <div class="atlas-word-wrap">
                <span class="num-badge">${num}</span>
                ${thumb}
                <div class="atlas-text-col">
                  <div class="atlas-en">${renderPhonicsStyledWord(item)}</div>
                  <div class="atlas-kr">${escHtml(meaningDisplay)}</div>
                </div>
              </div>
              <div class="shell-checks" title="소리 내어 읽고 색칠해요">
                <span class="check-mini">소리 읽기</span>
                ${SEASHELL_SVG}${SEASHELL_SVG}${SEASHELL_SVG}
              </div>
            </div>
            <div class="atlas-lines">
              <div class="ruled-col">
                ${renderRuledSvgBlock({
                  text: item.word,
                  showShadow: true,
                  fontSize: 27,
                  maxChars: 18,
                  minLines: 1,
                  svgWidth: 225,
                  theme: BADA_THEME
                })}
              </div>
              <div class="ruled-col">
                ${renderRuledSvgBlock({
                  text: "",
                  showShadow: false,
                  fontSize: 27,
                  maxChars: 18,
                  minLines: 1,
                  svgWidth: 225,
                  theme: BADA_THEME
                })}
              </div>
            </div>
          </div>
        `;
      })
      .join("");

    return {
      badgeText: "활동 1 · 바다 단어 도감",
      subtitleKr: "그림과 뜻을 보며 3번 소리 내어 읽고, 4선 위에 따라 쓴 뒤 혼자 한 번 더 써 보세요.",
      bodyHtml: `<div class="stack-5">${rowsHtml}</div>`
    };
  });
}

function renderWaveMatchPages(
  items: PrintableVocabItem[],
  showPictures: boolean,
  origin: string,
  answers: BuiltAnswerEntry[]
): PageDraft[] {
  const pages = chunkArray(items, 8);
  const answerRows: Array<{ num: number; prompt: string; answer: string }> = [];

  const drafts = pages.map((slice, pIdx) => {
    let shuffledRight = seededShuffle(slice, 101 + pIdx * 17);
    if (
      slice.length > 1 &&
      shuffledRight.every((it, idx) => it.id === slice[idx].id)
    ) {
      shuffledRight = [...shuffledRight.slice(1), shuffledRight[0]];
    }

    const leftCards = slice
      .map((item, i) => {
        const num = pIdx * 8 + i + 1;
        const rightIdx = shuffledRight.findIndex((r) => r.id === item.id);
        const letter = String.fromCharCode(65 + Math.max(0, rightIdx));
        answerRows.push({
          num,
          prompt: item.displayWord,
          answer: `${letter} · ${item.meaningKr}`
        });
        const thumb = showPictures ? renderThumbImg(item.imageUrl, item.word, origin, 36) : "";
        return `
          <div class="match-card">
            <div class="match-left">
              <span class="num-badge-sm">${num}</span>
              ${thumb}
              <span class="match-en">${escHtml(item.displayWord)}</span>
            </div>
            <span class="conn-dot"></span>
          </div>
        `;
      })
      .join("");

    const rightCards = shuffledRight
      .map((item, idx) => {
        const letter = String.fromCharCode(65 + idx);
        return `
          <div class="match-card match-card-right">
            <span class="conn-dot"></span>
            <span class="letter-pill">${letter}</span>
            <span class="match-kr">${escHtml(item.meaningKr)}</span>
          </div>
        `;
      })
      .join("");

    return {
      badgeText: "활동 2 · 물결 선 잇기",
      subtitleKr: "왼쪽 영단어와 오른쪽 한글 뜻의 점 사이를 연필로 예쁘게 물결 선으로 연결하세요.",
      bodyHtml: `
        <div class="match-grid">
          <div class="match-col">${leftCards}</div>
          <div class="match-col">${rightCards}</div>
        </div>
      `
    };
  });

  if (answerRows.length > 0) {
    answers.push({ sectionTitle: "활동 2 · 물결 선 잇기 정답", kind: "pairs", rows: answerRows });
  }
  return drafts;
}

function renderWordSearchPages(
  items: PrintableVocabItem[],
  answers: BuiltAnswerEntry[]
): PageDraft[] {
  const chunks = chunkArray(items, 12);
  return chunks.map((slice, idx) => {
    const wsResult = buildWordSearchGrid(slice, 307 + idx * 43);
    answers.push({
      sectionTitle:
        chunks.length > 1 ? `활동 3 · 워드서치 정답 (${idx + 1})` : "활동 3 · 워드서치 정답",
      kind: "wordsearch",
      wsResult
    });

    const cellPx = wsResult.size >= 12 ? 32 : wsResult.size >= 11 ? 35 : 38;
    const gridRows = wsResult.grid
      .map(
        (row) =>
          `<tr>${row
            .map((ch) => `<td style="width:${cellPx}px;height:${cellPx}px;">${escHtml(ch)}</td>`)
            .join("")}</tr>`
      )
      .join("");

    const wordBankHtml = wsResult.placedItems
      .map(
        (p) => `
        <div class="wb-item">
          <span class="wb-box"></span>
          <span class="wb-en">${escHtml(p.displayWord)}</span>
          <span class="wb-kr">${escHtml(p.meaningKr)}</span>
        </div>`
      )
      .join("");

    return {
      badgeText: "활동 3 · 보물섬 워드서치",
      subtitleKr: "알파벳 바다 속에서 가로(→) 또는 세로(↓)로 숨은 영단어를 찾아 동그라미하세요.",
      bodyHtml: `
        <div class="ws-wrap">
          <div class="ws-board">
            <table class="ws-table">
              ${gridRows}
            </table>
          </div>
          <div class="wb-box-outer">
            <div class="wb-title">보물 단어 체크리스트 (${wsResult.placedItems.length}개)</div>
            <div class="wb-grid">${wordBankHtml}</div>
          </div>
        </div>
      `
    };
  });
}

function renderMissingPearlsPages(
  items: PrintableVocabItem[],
  showPictures: boolean,
  origin: string,
  answers: BuiltAnswerEntry[]
): PageDraft[] {
  const pages = chunkArray(items, 8);
  const answerRows: Array<{ num: number; prompt: string; answer: string }> = [];

  const drafts = pages.map((slice, pIdx) => {
    const rowsHtml = slice
      .map((item, i) => {
        const num = pIdx * 8 + i + 1;
        const { masked, missingChars } = buildMissingLetterMask(item, 503 + num * 7);
        const formattedMissing = missingChars.split("").join(", ");
        answerRows.push({
          num,
          prompt: `${masked} (${item.meaningKr})`,
          answer: `${item.word} (${formattedMissing})`
        });
        const thumb = showPictures ? renderThumbImg(item.imageUrl, item.word, origin, 42) : "";
        const charCells = masked
          .split("")
          .map((ch) =>
            ch === "_"
              ? `<span class="pearl-blank"></span>`
              : ch === " "
                ? `<span class="pearl-space"></span>`
                : `<span class="pearl-char">${escHtml(ch)}</span>`
          )
          .join("");

        return `
          <div class="pearl-row">
            <div class="pearl-left">
              <span class="num-badge-sm">${num}</span>
              ${thumb}
              <div>
                <div class="pearl-cells">${charCells}</div>
                <div class="pearl-kr">${escHtml(item.meaningKr)}</div>
              </div>
            </div>
            <div class="pearl-write">
              ${renderRuledSvgBlock({
                text: "",
                showShadow: false,
                fontSize: 26,
                maxChars: 16,
                minLines: 1,
                svgWidth: 215,
                theme: BADA_THEME
              })}
            </div>
          </div>
        `;
      })
      .join("");

    return {
      badgeText: "활동 4 · 진주알 빈칸 채우기",
      subtitleKr: "진주알 빈칸에 알맞은 알파벳을 채우고, 오른쪽 4선 칸에 완성된 단어를 직접 써 보세요.",
      bodyHtml: `<div class="stack-8">${rowsHtml}</div>`
    };
  });

  if (answerRows.length > 0) {
    answers.push({ sectionTitle: "활동 4 · 진주알 빈칸 정답", kind: "pairs", rows: answerRows });
  }
  return drafts;
}

function renderShellScramblePages(
  items: PrintableVocabItem[],
  showPictures: boolean,
  origin: string,
  answers: BuiltAnswerEntry[]
): PageDraft[] {
  const pages = chunkArray(items, 6);
  const answerRows: Array<{ num: number; prompt: string; answer: string }> = [];

  const drafts = pages.map((slice, pIdx) => {
    const cardsHtml = slice
      .map((item, i) => {
        const num = pIdx * 6 + i + 1;
        const letters = buildScrambledLetters(item.word, 709 + num * 11);
        answerRows.push({
          num,
          prompt: `${letters.join(" ")} (${item.meaningKr})`,
          answer: item.word
        });
        const thumb = showPictures ? renderThumbImg(item.imageUrl, item.word, origin, 48) : "";
        const chipsHtml = letters
          .map((ch) => `<span class="shell-chip">${escHtml(ch)}</span>`)
          .join("");

        return `
          <div class="scramble-card">
            <div class="scramble-left">
              <div class="scramble-head">
                <span class="num-badge-sm">${num}</span>
                ${thumb}
                <span class="scramble-kr">${escHtml(item.meaningKr)}</span>
              </div>
              <div class="shell-row">${chipsHtml}</div>
            </div>
            <div class="scramble-right">
              ${renderRuledSvgBlock({
                text: "",
                showShadow: false,
                fontSize: 26,
                maxChars: 16,
                minLines: 1,
                svgWidth: 215,
                theme: BADA_THEME
              })}
            </div>
          </div>
        `;
      })
      .join("");

    return {
      badgeText: "활동 5 · 조개껍질 글자 섞기",
      subtitleKr: "뒤섞인 알파벳 조개들을 바른 순서로 조합해 오른쪽 4선 칸에 단어를 완성하세요.",
      bodyHtml: `<div class="stack-6">${cardsHtml}</div>`
    };
  });

  if (answerRows.length > 0) {
    answers.push({ sectionTitle: "활동 5 · 글자 섞기 정답", kind: "pairs", rows: answerRows });
  }
  return drafts;
}

function renderWordHuntPages(
  stage: 1 | 2 | 3,
  items: PrintableVocabItem[],
  answers: BuiltAnswerEntry[]
): PageDraft[] {
  if (stage === 3) {
    const pages = chunkArray(items, 6);
    const answerRows: Array<{ num: number; prompt: string; answer: string }> = [];
    const drafts = pages.map((slice, pIdx) => {
      const cardsHtml = slice
        .map((item, i) => {
          const num = pIdx * 6 + i + 1;
          const af = item.affixInfo;
          const isSuffix = af?.affixType === "suffix";
          const eqPrompt = af
            ? isSuffix
              ? `${af.rootWord} (${af.rootMeaningKr}) + ${af.affix} (${af.affixMeaningKr})`
              : `${af.affix} (${af.affixMeaningKr}) + ${af.rootWord} (${af.rootMeaningKr})`
            : item.meaningKr;
          answerRows.push({
            num,
            prompt: eqPrompt,
            answer: `${item.word} (${item.meaningKr})`
          });
          const eqHtml = isSuffix
            ? `
                <span class="root-pill">${escHtml(af?.rootWord || item.word)}</span>
                <span class="affix-sub">(${escHtml(af?.rootMeaningKr || "")})</span>
                <span class="affix-op">+</span>
                <span class="affix-pill">${escHtml(af?.affix || "")}</span>
                <span class="affix-sub">(${escHtml(af?.affixMeaningKr || "")})</span>`
            : `
                <span class="affix-pill">${escHtml(af?.affix || "")}</span>
                <span class="affix-sub">(${escHtml(af?.affixMeaningKr || "")})</span>
                <span class="affix-op">+</span>
                <span class="root-pill">${escHtml(af?.rootWord || item.word)}</span>
                <span class="affix-sub">(${escHtml(af?.rootMeaningKr || "")})</span>`;
          return `
            <div class="affix-card">
              <div class="affix-eq">
                <span class="num-badge-sm">${num}</span>
                ${eqHtml}
                <span class="affix-op">=</span>
                <span class="affix-meaning">${escHtml(item.meaningKr)}</span>
              </div>
              <div class="affix-write">
                ${renderRuledSvgBlock({
                  text: "",
                  showShadow: false,
                  fontSize: 26,
                  maxChars: 22,
                  minLines: 1,
                  svgWidth: 340,
                  theme: BADA_THEME
                })}
              </div>
            </div>
          `;
        })
        .join("");

      return {
        badgeText: "활동 6 · 접두·접미사 합체 실험실",
        subtitleKr: "어근과 접두·접미사를 합쳐 새로운 파생 영단어를 4선 칸에 완성해 보세요.",
        bodyHtml: `<div class="stack-6">${cardsHtml}</div>`
      };
    });

    if (answerRows.length > 0) {
      answers.push({ sectionTitle: "활동 6 · 합체 실험실 정답", kind: "pairs", rows: answerRows });
    }
    return drafts;
  }

  // Stage 1 / Stage 2: Treasure Chest Length Sorting + ABC Quest (up to 12/page)
  const pages = chunkArray(items, 12);
  const answerRows: Array<{ num: number; prompt: string; answer: string }> = [];
  const drafts = pages.map((slice, pIdx) => {
    const cleanLen = (w: string) => String(w || "").replace(/[^a-zA-Z]/g, "").length;
    const small = slice.filter((it) => cleanLen(it.word) <= 4);
    const medium = slice.filter((it) => cleanLen(it.word) >= 5 && cleanLen(it.word) <= 6);
    const large = slice.filter((it) => cleanLen(it.word) >= 7);
    const sortedByLen = [...slice].sort((a, b) => cleanLen(a.word) - cleanLen(b.word));
    const minLen = sortedByLen[0] ? cleanLen(sortedByLen[0].word) : 0;
    const maxLen = sortedByLen[sortedByLen.length - 1]
      ? cleanLen(sortedByLen[sortedByLen.length - 1].word)
      : 0;
    const shortest = slice.filter((it) => cleanLen(it.word) === minLen).map((it) => it.displayWord);
    const longest = slice.filter((it) => cleanLen(it.word) === maxLen).map((it) => it.displayWord);
    const firstAlpha = [...slice]
      .sort((a, b) => a.word.localeCompare(b.word))[0]?.displayWord || "";
    const prefix = pages.length > 1 ? `[${pIdx + 1}쪽] ` : "";
    answerRows.push({
      num: pIdx * 4 + 1,
      prompt: `${prefix}1~4글자 / 5~6글자 / 7글자+`,
      answer: `${small.map((x) => x.displayWord).join(", ") || "-"} | ${medium.map((x) => x.displayWord).join(", ") || "-"} | ${large.map((x) => x.displayWord).join(", ") || "-"}`
    });
    answerRows.push({
      num: pIdx * 4 + 2,
      prompt: `${prefix}가장 짧은 / 긴 / ABC 첫 번째`,
      answer: `${shortest.join(", ")} / ${longest.join(", ")} / ${firstAlpha}`
    });

    const bankChips = slice
      .map((it) => `<span class="bank-chip">${escHtml(it.displayWord)}</span>`)
      .join("");

    const makeChest = (title: string, desc: string, lineCount: number) => `
      <div class="chest-card">
        <div class="chest-head">
          ${CHEST_SVG}
          <div>
            <div class="chest-title">${escHtml(title)}</div>
            <div class="chest-desc">${escHtml(desc)}</div>
          </div>
        </div>
        <div class="chest-lines">
          ${Array.from({ length: Math.max(4, lineCount) }).map(() => `<div class="chest-line"></div>`).join("")}
        </div>
      </div>
    `;

    return {
      badgeText: "활동 6 · 보물 상자 단어 분류",
      subtitleKr: "아래 단어들을 글자 수에 따라 알맞은 보물 상자에 분류해 써 보고 보너스 미션을 풀어 보세요.",
      bodyHtml: `
        <div class="hunt-wrap">
          <div class="hunt-bank">${bankChips}</div>
          <div class="chest-grid">
            ${makeChest("작은 상자 (1~4글자)", "짧은 단어들을 모아요", small.length + 1)}
            ${makeChest("중간 상자 (5~6글자)", "중간 길이 단어들을 모아요", medium.length + 1)}
            ${makeChest("큰 상자 (7글자 이상)", "긴 단어들을 모아요", large.length + 1)}
          </div>
          <div class="bonus-quest">
            <div class="bonus-row"><span>1. 가장 글자가 짧은 단어:</span><span class="bonus-blank"></span></div>
            <div class="bonus-row"><span>2. 가장 글자가 긴 단어:</span><span class="bonus-blank"></span></div>
            <div class="bonus-row"><span>3. A-B-C 알파벳 순서 첫 번째 단어:</span><span class="bonus-blank"></span></div>
          </div>
        </div>
      `
    };
  });

  if (answerRows.length > 0) {
    answers.push({ sectionTitle: "활동 6 · 보물 상자 분류 정답", kind: "pairs", rows: answerRows });
  }
  return drafts;
}

function renderPopoQuizPages(
  items: PrintableVocabItem[],
  pool: PrintableVocabItem[],
  showPictures: boolean,
  origin: string,
  answers: BuiltAnswerEntry[]
): PageDraft[] {
  const pages = chunkArray(items, 6);
  const answerRows: Array<{ num: number; prompt: string; answer: string }> = [];

  const drafts = pages.map((slice, pIdx) => {
    const cardsHtml = slice
      .map((item, i) => {
        const num = pIdx * 6 + i + 1;
        const options = buildQuizOptions(item, pool, 911 + num * 19);
        const ansIdx = options.findIndex(
          (o) => o.toLowerCase() === (item.displayWord || item.word).toLowerCase()
        );
        const ansNum = ["①", "②", "③", "④"][Math.max(0, ansIdx)];
        answerRows.push({
          num,
          prompt: item.meaningKr,
          answer: `${ansNum} ${item.displayWord}`
        });
        const thumb = showPictures ? renderThumbImg(item.imageUrl, item.word, origin, 54) : "";
        const optHtml = options
          .map((opt, oIdx) => {
            const sym = ["①", "②", "③", "④"][oIdx] || String(oIdx + 1);
            return `<div class="quiz-opt"><span class="quiz-sym">${sym}</span><span class="quiz-en">${escHtml(opt)}</span></div>`;
          })
          .join("");

        return `
          <div class="quiz-card">
            <div class="quiz-top">
              <span class="num-badge-sm">${num}</span>
              ${thumb}
              <div class="quiz-kr">${escHtml(item.meaningKr)}</div>
            </div>
            <div class="quiz-opts">${optHtml}</div>
          </div>
        `;
      })
      .join("");

    return {
      badgeText: "활동 7 · 포포 스피드 퀴즈",
      subtitleKr: "그림과 한글 뜻을 보고 알맞은 영단어 번호에 크게 동그라미하세요.",
      bodyHtml: `<div class="quiz-grid">${cardsHtml}</div>`
    };
  });

  if (answerRows.length > 0) {
    answers.push({ sectionTitle: "활동 7 · 스피드 퀴즈 정답", kind: "pairs", rows: answerRows });
  }
  return drafts;
}

function renderFoldCheckPages(items: PrintableVocabItem[]): PageDraft[] {
  const pages = chunkArray(items, 10);
  return pages.map((slice, pIdx) => {
    const rowsHtml = slice
      .map((item, i) => {
        const num = pIdx * 10 + i + 1;
        return `
          <tr>
            <td class="fc-num">${num}</td>
            <td class="fc-en">${escHtml(item.displayWord)}</td>
            <td class="fc-kr">${escHtml(item.meaningKr)}</td>
            <td class="fc-fold"></td>
            <td class="fc-write">
              ${renderRuledSvgBlock({
                text: "",
                showShadow: false,
                fontSize: 24,
                maxChars: 14,
                minLines: 1,
                svgWidth: 165,
                theme: BADA_THEME
              })}
            </td>
            <td class="fc-checks">${PEARL_DOT_SVG}${PEARL_DOT_SVG}${PEARL_DOT_SVG}</td>
          </tr>
        `;
      })
      .join("");

    return {
      badgeText: "활동 8 · 접어 외우는 암기장",
      subtitleKr: "점선을 뒤로 접어 영단어를 가린 뒤, 뜻만 보고 4선 칸에 스스로 써 보고 진주알 3개를 채우세요.",
      bodyHtml: `
        <div class="fold-wrap">
          <table class="fold-table">
            <thead>
              <tr>
                <th style="width:28px;">No</th>
                <th style="width:24%;">영단어</th>
                <th style="width:24%;">한글 뜻</th>
                <th class="fc-fold-th">접는 선</th>
                <th style="width:36%;">가리고 직접 쓰기</th>
                <th style="width:62px;">3회 체크</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      `
    };
  });
}

// ============================================================================
// VOCAB TEST RENDERER
// ============================================================================

function renderTestPages(
  opts: PrintVocabWorksheetOptions,
  origin: string,
  answers: BuiltAnswerEntry[],
  extra?: {
    roundTag?: string;
    answerSubtitleSuffix?: string;
    invertMixed?: boolean;
  }
): PageDraft[] {
  const testType = opts.testType || "meaning";
  const orderMode = opts.orderMode || "sequential";
  const seed = opts.shuffleSeed || 1;
  const cols = opts.testColumns || 2;
  const showPictures = Boolean(opts.showPictures);

  const orderedItems =
    orderMode === "shuffled" ? seededShuffle(opts.items, seed * 97 + 13) : [...opts.items];

  const typeLabel =
    testType === "meaning"
      ? "뜻 테스트"
      : testType === "spelling"
        ? "스펠링 테스트"
        : "뜻 · 스펠링 혼합 테스트";
  const orderTag =
    orderMode === "shuffled" ? `셔플 #${seed}` : "순서대로";
  const roundPrefix = extra?.roundTag ? `${extra.roundTag} · ` : "";
  const ansSubtitle = `${roundPrefix}${typeLabel} (${orderTag}) 채점 정답지${
    extra?.answerSubtitleSuffix ? ` · ${extra.answerSubtitleSuffix}` : ""
  }`;
  const lineStyle: VocabTestLineStyle = opts.lineStyle || "single";
  const isRuled4 = lineStyle === "ruled4";
  const perPage = isRuled4 ? (cols === 2 ? 24 : 14) : (cols === 2 ? 32 : 18);
  const pages = chunkArray(orderedItems, perPage);
  const answerDrafts: PageDraft[] = [];

  const promptColLabel =
    testType === "meaning"
      ? "영단어"
      : testType === "spelling"
        ? "한글 뜻"
        : "제시어";
  const ansColLabel =
    testType === "meaning"
      ? "한글 뜻"
      : testType === "spelling"
        ? "영단어"
        : "정답";

  const renderTable = (
    rowsSlice: PrintableVocabItem[],
    firstNum: number,
    compact: boolean,
    showAnswers: boolean
  ): string => {
    const tbodyHtml = rowsSlice
      .map((item, i) => {
        const num = firstNum + i;
        const askSpelling =
          testType === "spelling" ||
          (testType === "mixed" && (extra?.invertMixed ? num % 2 === 1 : num % 2 === 0));
        const promptText = askSpelling ? item.meaningKr : item.displayWord;
        const answerText = askSpelling ? item.word : item.meaningKr;
        const thumb =
          !showAnswers && askSpelling && showPictures
            ? renderThumbImg(item.imageUrl, item.word, origin, compact ? 22 : 26)
            : "";

        return `
          <tr>
            <td class="tt-no">${num}</td>
            <td class="tt-prompt">
              <div class="tt-prompt-inner">
                ${thumb}
                <span class="${askSpelling ? "tt-kr" : "tt-en"}">${escHtml(promptText)}</span>
              </div>
            </td>
            <td class="tt-ans">${
              showAnswers
                ? `<span class="${askSpelling ? "tt-ans-en" : "tt-ans-kr"}">${escHtml(answerText)}</span>`
                : isRuled4 && askSpelling
                  ? renderRuledSvgBlock({
                      text: "",
                      showShadow: false,
                      fontSize: compact ? 22 : 26,
                      maxChars: 18,
                      minLines: 1,
                      svgWidth: compact ? 155 : 230,
                      theme: BADA_THEME
                    })
                  : ""
            }</td>
          </tr>
        `;
      })
      .join("");

    return `
      <table class="test-table ${compact ? "test-table-compact" : ""} ${
        showAnswers ? "test-table-answer" : ""
      }">
        <thead>
          <tr>
            <th class="tt-no">No</th>
            <th class="tt-prompt">${promptColLabel}</th>
            <th class="tt-ans">${ansColLabel}</th>
          </tr>
        </thead>
        <tbody>${tbodyHtml}</tbody>
      </table>
    `;
  };

  const buildBody = (
    slice: PrintableVocabItem[],
    startNum: number,
    showAnswers: boolean
  ): string => {
    if (cols === 2) {
      const half = Math.ceil(slice.length / 2);
      const leftSlice = slice.slice(0, half);
      const rightSlice = slice.slice(half);
      const leftHtml = renderTable(leftSlice, startNum + 1, true, showAnswers);
      const rightHtml =
        rightSlice.length > 0
          ? renderTable(rightSlice, startNum + half + 1, true, showAnswers)
          : "";
      return `<div class="test-table-two-col">${leftHtml}${rightHtml}</div>`;
    }
    return `<div class="test-table-one-col">${renderTable(
      slice,
      startNum + 1,
      false,
      showAnswers
    )}</div>`;
  };

  const drafts = pages.map((slice, pIdx) => {
    const startNum = pIdx * perPage;
    const bodyHtml = buildBody(slice, startNum, false);

    answerDrafts.push({
      badgeText: "선생님 채점 정답지",
      subtitleKr: ansSubtitle,
      bodyHtml: buildBody(slice, startNum, true)
    });

    return {
      badgeText: `${roundPrefix}${typeLabel} · ${orderTag}`,
      subtitleKr:
        testType === "meaning"
          ? "영어 단어를 보고 알맞은 한글 뜻을 빈칸에 또박또박 적으세요."
          : testType === "spelling"
            ? "한글 뜻을 보고 알맞은 영어 스펠링을 빈칸에 적으세요."
            : "한글 뜻이 나온 문제는 영어로, 영어 단어가 나온 문제는 한글 뜻을 적으세요.",
      bodyHtml,
      isTest: true,
      testTotal: orderedItems.length
    };
  });

  if (answerDrafts.length > 0) {
    answers.push({
      sectionTitle: ansSubtitle,
      kind: "test_table",
      testPages: answerDrafts
    });
  }
  return drafts;
}

// ============================================================================
// TEACHER ANSWER KEY PAGES
// ============================================================================

function renderAnswerKeyPages(answers: BuiltAnswerEntry[]): PageDraft[] {
  if (answers.length === 0) return [];
  const drafts: PageDraft[] = [];

  for (const entry of answers) {
    if (entry.kind === "wordsearch" && entry.wsResult) {
      const ws = entry.wsResult;
      const cellPx = ws.size >= 12 ? 28 : 31;
      const rowsHtml = ws.grid
        .map((row, rIdx) => {
          const cells = row
            .map((ch, cIdx) => {
              const hit = ws.answerCellKeys.has(`${rIdx},${cIdx}`);
              return `<td class="${hit ? "ws-ans-hit" : ""}" style="width:${cellPx}px;height:${cellPx}px;">${escHtml(ch)}</td>`;
            })
            .join("");
          return `<tr>${cells}</tr>`;
        })
        .join("");
      const listHtml = ws.placedItems
        .map((p) => `<span>${escHtml(p.displayWord)} (${escHtml(p.meaningKr)})</span>`)
        .join(" · ");
      drafts.push({
        badgeText: "선생님 채점 정답지",
        subtitleKr: entry.sectionTitle,
        bodyHtml: `
          <div class="ws-wrap">
            <div class="ws-board"><table class="ws-table">${rowsHtml}</table></div>
            <div class="wb-box-outer"><div class="ws-ans-list">${listHtml}</div></div>
          </div>
        `
      });
    } else if (entry.kind === "test_table" && entry.testPages && entry.testPages.length > 0) {
      drafts.push(...entry.testPages);
    } else if (entry.rows && entry.rows.length > 0) {
      const chunks = chunkArray(entry.rows, 36);
      chunks.forEach((slice) => {
        const itemsHtml = slice
          .map(
            (r) => `
            <div class="ans-cell">
              <span class="ans-num">${r.num}.</span>
              <span class="ans-prompt">${escHtml(r.prompt)}</span>
              <span class="ans-arrow">→</span>
              <span class="ans-val">${escHtml(r.answer)}</span>
            </div>`
          )
          .join("");
        drafts.push({
          badgeText: "선생님 채점 정답지",
          subtitleKr: entry.sectionTitle,
          bodyHtml: `<div class="ans-grid">${itemsHtml}</div>`
        });
      });
    }
  }
  return drafts;
}

// ============================================================================
// MAIN DOCUMENT BUILDER & PRINT LAUNCHER
// ============================================================================

export function buildVocabWorksheetHtml(options: PrintVocabWorksheetOptions): string {
  const origin =
    options.assetOrigin ??
    (typeof window !== "undefined" && window.location ? window.location.origin : "");
  const items = (options.items || []).filter((i) => Boolean(i.word || i.displayWord));
  const pool = options.allUnitPool && options.allUnitPool.length > 0 ? options.allUnitPool : items;
  const showPictures = Boolean(options.showPictures);
  const answers: BuiltAnswerEntry[] = [];
  const drafts: PageDraft[] = [];

  const duplexMode: VocabTestDuplexMode = options.duplexMode || "none";
  const cols = options.testColumns || 2;
  const lineStyle: VocabTestLineStyle = options.lineStyle || "single";
  const perPage = lineStyle === "ruled4" ? (cols === 2 ? 24 : 14) : (cols === 2 ? 32 : 18);
  const isSinglePageTest = items.length > 0 && items.length <= perPage;
  const hasDuplexBack = options.documentMode === "test" && duplexMode !== "none" && isSinglePageTest;

  if (options.documentMode === "test") {
    if (duplexMode === "none" || !isSinglePageTest) {
      drafts.push(...renderTestPages(options, origin, answers));
    } else if (duplexMode === "same") {
      drafts.push(
        ...renderTestPages(options, origin, answers, {
          roundTag: "1차 (앞면)",
          answerSubtitleSuffix: "1·2차 공통"
        })
      );
      const ignoredBackAnswers: BuiltAnswerEntry[] = [];
      drafts.push(
        ...renderTestPages(options, origin, ignoredBackAnswers, {
          roundTag: "2차 (뒷면)"
        })
      );
    } else if (duplexMode === "reshuffle") {
      drafts.push(
        ...renderTestPages(options, origin, answers, {
          roundTag: "1차 (앞면)"
        })
      );
      drafts.push(
        ...renderTestPages(
          {
            ...options,
            orderMode: "shuffled",
            shuffleSeed: (options.shuffleSeed || 1) + 1
          },
          origin,
          answers,
          { roundTag: "2차 (뒷면)" }
        )
      );
    } else {
      const frontType = options.testType || "meaning";
      const backType: VocabTestType =
        frontType === "meaning"
          ? "spelling"
          : frontType === "spelling"
            ? "meaning"
            : "mixed";
      drafts.push(
        ...renderTestPages(options, origin, answers, {
          roundTag: "1차 (앞면)"
        })
      );
      drafts.push(
        ...renderTestPages(
          {
            ...options,
            testType: backType
          },
          origin,
          answers,
          {
            roundTag: "2차 (뒷면)",
            invertMixed: frontType === "mixed"
          }
        )
      );
    }
  } else {
    const selected = options.activities && options.activities.length > 0
      ? options.activities
      : (["atlas_trace", "wave_match"] as VocabActivityId[]);

    for (const act of selected) {
      if (act === "atlas_trace") {
        drafts.push(...renderAtlasTracePages(items, showPictures, origin));
      } else if (act === "wave_match") {
        drafts.push(...renderWaveMatchPages(items, showPictures, origin, answers));
      } else if (act === "word_search") {
        drafts.push(...renderWordSearchPages(items, answers));
      } else if (act === "missing_pearls") {
        drafts.push(...renderMissingPearlsPages(items, showPictures, origin, answers));
      } else if (act === "shell_scramble") {
        drafts.push(...renderShellScramblePages(items, showPictures, origin, answers));
      } else if (act === "word_hunt") {
        drafts.push(...renderWordHuntPages(options.stage, items, answers));
      } else if (act === "popo_quiz") {
        drafts.push(...renderPopoQuizPages(items, pool, showPictures, origin, answers));
      } else if (act === "fold_check") {
        drafts.push(...renderFoldCheckPages(items));
      }
    }
  }

  if (
    options.documentMode === "test" &&
    duplexMode !== "none" &&
    isSinglePageTest &&
    options.includeAnswerKey &&
    drafts.length % 2 === 1
  ) {
    drafts.push({
      badgeText: "",
      subtitleKr: "",
      bodyHtml: "",
      isBlankBack: true
    });
  }

  if (options.includeAnswerKey) {
    drafts.push(...renderAnswerKeyPages(answers));
  }

  const totalPages = Math.max(1, drafts.length);
  const metaOpts: SheetHeaderMetaOptions = {
    unitTitleKr: options.unitTitleKr,
    setLabelKr: options.setLabelKr,
    studentName: options.studentName,
    nameMode: options.nameMode,
    itemCount: options.items.length
  };
  const pagesHtml = drafts
    .map((d, idx) => wrapSheetPage(d, idx, totalPages, metaOpts, origin))
    .join("\n");

  const titlePrefix = [options.unitTitleKr, options.setLabelKr].filter(Boolean).join(" · ");
  const docTitle = `${titlePrefix} - BADA 영단어 ${options.documentMode === "test" ? "테스트지" : "활동지"}`;

  return wrapFullPrintDocument(docTitle, pagesHtml, totalPages, hasDuplexBack);
}

function isSpecialFormItem(
  it: SpecialVocabFormItem | SpecialVocabWordItem
): it is SpecialVocabFormItem {
  return Array.isArray((it as SpecialVocabFormItem).forms);
}

export function buildSpecialFormsTestHtml(options: PrintSpecialFormsOptions): string {
  const { deck, categoryTitleKr, orderMode, shuffleSeed, blankMode, includeAnswerKey } = options;

  if (deck.kind === "word_list") {
    const wordItems: PrintableVocabItem[] = (deck.items as SpecialVocabWordItem[]).map((it) => ({
      id: it.id,
      word: it.word,
      displayWord: it.display_word || it.word,
      meaningKr: it.meaning_kr,
      imageUrl: null
    }));
    return buildVocabWorksheetHtml({
      documentMode: "test",
      unitTitleKr: `${categoryTitleKr} · ${deck.short_label_kr}`,
      stage: 1,
      items: wordItems,
      allUnitPool: wordItems,
      showPictures: false,
      testType: options.wordTestType || "spelling",
      orderMode,
      shuffleSeed,
      testColumns: options.testColumns || 2,
      duplexMode: options.duplexMode,
      includeAnswerKey,
      studentName: options.studentName,
      nameMode: options.nameMode,
      assetOrigin: options.assetOrigin,
      preOpenedWindow: options.preOpenedWindow
    });
  }

  const origin =
    options.assetOrigin ??
    (typeof window !== "undefined" && window.location ? window.location.origin : "");

  const rawItems = (deck.items || []).filter(isSpecialFormItem);
  const ordered =
    orderMode === "shuffled" ? seededShuffle(rawItems, shuffleSeed * 97 + 13) : [...rawItems];

  const columns = deck.columns && deck.columns.length > 0 ? deck.columns : ["원형", "과거", "과거분사"];
  const isFiveCol = columns.length >= 5;
  const perPage = isFiveCol ? 10 : 20;
  const orderTag = orderMode === "shuffled" ? `셔플 #${shuffleSeed}` : "순서대로";
  const blankTag =
    blankMode === "all_blanks"
      ? "전체 쓰기"
      : blankMode === "random_blanks"
        ? "랜덤 빈칸"
        : "원형 제시";

  const pages = chunkArray(ordered, perPage);
  const drafts: PageDraft[] = [];

  pages.forEach((slice, pIdx) => {
    const startNum = pIdx * perPage;
    const isDense = !isFiveCol && slice.length > 16;
    const rowsHtml = slice
      .map((row, rIdx) => {
        const globalIdx = startNum + rIdx;
        const num = globalIdx + 1;
        let clueCol = -1;
        if (blankMode === "keep_first") {
          clueCol = typeof deck.prompt_col_index === "number" ? deck.prompt_col_index : 0;
        } else if (blankMode === "random_blanks") {
          const validCols = row.forms
            .map((val, idx) => (val && val !== "-" ? idx : -1))
            .filter((idx) => idx >= 0);
          if (validCols.length > 0) {
            const rng = createSeededRng(shuffleSeed * 131 + globalIdx * 17 + 7);
            clueCol = validCols[Math.floor(rng() * validCols.length)];
          }
        }

        const cellsHtml = columns
          .map((_, cIdx) => {
            const val = row.forms[cIdx] || "-";
            if (val === "-") {
              return `<td class="forms-na">—</td>`;
            }
            if (cIdx === clueCol) {
              const cellKr = row.form_meanings_kr?.[cIdx];
              return `<td class="forms-clue"><div>${escHtml(val)}</div>${
                cellKr && cellKr !== "-" ? `<div class="forms-sub-kr">${escHtml(cellKr)}</div>` : ""
              }</td>`;
            }
            return `<td class="forms-blank"></td>`;
          })
          .join("");

        return `
          <tr>
            <td class="forms-no">${num}</td>
            <td class="forms-kr">${escHtml(row.meaning_kr)}</td>
            ${cellsHtml}
          </tr>
        `;
      })
      .join("");

    const colHeadersHtml = columns
      .map((c) => `<th class="forms-col-th">${escHtml(c)}</th>`)
      .join("");

    drafts.push({
      badgeText: `${blankTag} · ${orderTag}`,
      subtitleKr:
        blankMode === "all_blanks"
          ? "제시된 뜻을 보고 모든 변화형을 빈칸에 알맞게 적으세요."
          : "뜻과 제시어를 확인하고 빈칸에 알맞은 변화형을 적으세요.",
      bodyHtml: `
        <table class="forms-table ${isFiveCol ? "forms-table-5col" : ""} ${isDense ? "forms-table-dense" : ""}">
          <thead>
            <tr>
              <th class="forms-no">No</th>
              <th class="forms-kr-th">${isFiveCol ? "구분 · 뜻" : "한글 뜻"}</th>
              ${colHeadersHtml}
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      `,
      isTest: true,
      testTotal: ordered.length
    });
  });

  if (includeAnswerKey && ordered.length > 0) {
    pages.forEach((slice, pIdx) => {
      const startNum = pIdx * perPage;
      const isDense = !isFiveCol && slice.length > 16;
      const rowsHtml = slice
        .map((row, rIdx) => {
          const num = startNum + rIdx + 1;
          const cellsHtml = columns
            .map((_, cIdx) => {
              const val = row.forms[cIdx] || "-";
              if (val === "-") return `<td class="forms-na">—</td>`;
              const cellKr = row.form_meanings_kr?.[cIdx];
              return `<td class="forms-ans-cell"><div>${escHtml(val)}</div>${
                cellKr && cellKr !== "-" ? `<div class="forms-ans-kr">${escHtml(cellKr)}</div>` : ""
              }</td>`;
            })
            .join("");
          return `
            <tr>
              <td class="forms-no">${num}</td>
              <td class="forms-kr">${escHtml(row.meaning_kr)}</td>
              ${cellsHtml}
            </tr>
          `;
        })
        .join("");
      const colHeadersHtml = columns
        .map((c) => `<th class="forms-col-th">${escHtml(c)}</th>`)
        .join("");
      drafts.push({
        badgeText: "선생님 채점 정답지",
        subtitleKr: `${deck.title_kr} (${orderTag}) 채점 정답지`,
        bodyHtml: `
          <table class="forms-table ${isFiveCol ? "forms-table-5col" : ""} ${isDense ? "forms-table-dense" : ""}">
            <thead>
              <tr>
                <th class="forms-no">No</th>
                <th class="forms-kr-th">${isFiveCol ? "구분 · 뜻" : "한글 뜻"}</th>
                ${colHeadersHtml}
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        `
      });
    });
  }

  if (
    options.duplexMode &&
    options.duplexMode !== "none" &&
    options.includeAnswerKey
  ) {
    const answerPagesCount = pages.length;
    const frontPageCount = Math.max(0, drafts.length - answerPagesCount);
    if (frontPageCount % 2 === 1) {
      drafts.splice(frontPageCount, 0, {
        badgeText: "",
        subtitleKr: "",
        bodyHtml: "",
        isBlankBack: true
      });
    }
  }

  const totalPages = Math.max(1, drafts.length);
  const metaOpts: SheetHeaderMetaOptions = {
    unitTitleKr: `${categoryTitleKr} · ${deck.short_label_kr}`,
    studentName: options.studentName,
    nameMode: options.nameMode,
    itemCount: ordered.length
  };
  const pagesHtml = drafts
    .map((d, idx) => wrapSheetPage(d, idx, totalPages, metaOpts, origin))
    .join("\n");

  return wrapFullPrintDocument(
    `${categoryTitleKr} (${deck.short_label_kr}) - BADA 변화표 테스트지`,
    pagesHtml,
    totalPages
  );
}

export function printSpecialFormsTestHtml(options: PrintSpecialFormsOptions): void {
  const html = buildSpecialFormsTestHtml(options);
  const win =
    options.preOpenedWindow || window.open("", "_blank", "width=1060,height=920");
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}

function wrapFullPrintDocument(
  docTitle: string,
  pagesHtml: string,
  totalPages: number,
  duplexHint = false
): string {
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<title>${escHtml(docTitle)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Andika:wght@400;700&family=Fredoka:wght@600;700&family=Gowun+Dodum&family=Jua&display=swap" rel="stylesheet">
<style>
  @page { size: A4 portrait; margin: 7mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body {
    margin: 0;
    padding: 0;
    font-family: "Gowun Dodum", "Malgun Gothic", sans-serif;
    color: #0f172a;
    background: #e2e8f0;
  }
  .print-toolbar {
    position: sticky;
    top: 0;
    z-index: 50;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 18px;
    background: #0f172a;
    color: #f8fafc;
    font-size: 13px;
    font-weight: 700;
  }
  .print-btn {
    padding: 8px 18px;
    border: none;
    border-radius: 999px;
    background: #0284c7;
    color: #ffffff;
    font-size: 13px;
    font-weight: 800;
    cursor: pointer;
  }
  .sheet-page {
    width: 194mm;
    height: 280mm;
    margin: 12px auto;
    padding: 6mm 7mm;
    background: #ffffff;
    border-radius: 8px;
    box-shadow: 0 4px 18px rgba(15, 23, 42, 0.12);
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    overflow: hidden;
    page-break-after: always;
  }
  .sheet-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding-bottom: 7px;
    border-bottom: 2.5px solid #0284c7;
    margin-bottom: 7px;
    flex-shrink: 0;
  }
  .header-left { display: flex; align-items: center; gap: 9px; min-width: 0; }
  .popo-emblem {
    width: 40px;
    height: 40px;
    border-radius: 999px;
    object-fit: cover;
    border: 2px solid #38bdf8;
    flex-shrink: 0;
  }
  .brand-line {
    font-family: "Fredoka", sans-serif;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.06em;
    color: #0369a1;
  }
  .header-title {
    font-family: "Jua", "Gowun Dodum", sans-serif;
    font-size: 18px;
    font-weight: 700;
    color: #0f172a;
    margin-top: 1px;
  }
  .header-right {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 4px;
    flex-shrink: 0;
  }
  .mission-pill {
    padding: 3px 11px;
    border-radius: 999px;
    background: #e0f2fe;
    border: 1.5px solid #7dd3fc;
    color: #0369a1;
    font-size: 12px;
    font-weight: 800;
  }
  .header-meta-wrap { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
  .meta-chip { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; font-weight: 700; color: #334155; }
  .meta-val { font-size: 13px; font-weight: 800; color: #0f172a; padding: 0 4px; border-bottom: 1.5px solid #64748b; }
  .meta-blank { display: inline-block; width: 64px; border-bottom: 1.5px solid #94a3b8; height: 14px; }
  .meta-date { width: 54px; }
  .score-pill {
    padding: 2px 9px;
    border-radius: 8px;
    border: 1.5px solid #0284c7;
    background: #f0f9ff;
    font-size: 11.5px;
    font-weight: 800;
    color: #0369a1;
  }
  .score-line { display: inline-block; width: 26px; border-bottom: 1.5px solid #0369a1; }

  .prompt-banner {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 11px;
    border-radius: 12px;
    background: #f0f9ff;
    border: 1.4px solid #bae6fd;
    margin-bottom: 8px;
    flex-shrink: 0;
  }
  .prompt-wave { display: inline-flex; align-items: center; flex-shrink: 0; }
  .prompt-text { font-size: 14px; font-weight: 800; color: #0c4a6e; }

  .sheet-body { flex: 1; display: flex; flex-direction: column; justify-content: flex-start; overflow: hidden; padding: 2px 0; }

  .sheet-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-top: 6px;
    border-top: 1.5px dashed #bae6fd;
    margin-top: 6px;
    flex-shrink: 0;
  }
  .footer-left { font-size: 11.5px; font-weight: 700; color: #0369a1; }
  .footer-center { display: inline-flex; align-items: center; gap: 5px; }
  .check-label { font-size: 11px; font-weight: 700; color: #64748b; margin-right: 2px; }
  .footer-page { font-family: "Fredoka", sans-serif; font-size: 12.5px; font-weight: 700; color: #0369a1; }

  .v-thumb { object-fit: contain; border-radius: 10px; background: #fffdf2; border: 1px solid #e2e8f0; flex-shrink: 0; padding: 2px; }
  .num-badge {
    display: inline-flex; align-items: center; justify-content: center;
    width: 26px; height: 26px; border-radius: 999px; background: #0284c7; color: #fff;
    font-family: "Fredoka", sans-serif; font-size: 14px; font-weight: 700; flex-shrink: 0;
  }
  .num-badge-sm {
    display: inline-flex; align-items: center; justify-content: center;
    width: 22px; height: 22px; border-radius: 999px; background: #0284c7; color: #fff;
    font-family: "Fredoka", sans-serif; font-size: 12.5px; font-weight: 700; flex-shrink: 0;
  }
  .num-badge-xs {
    display: inline-flex; align-items: center; justify-content: center;
    width: 20px; height: 20px; border-radius: 999px; background: #e0f2fe; border: 1.3px solid #7dd3fc; color: #0369a1;
    font-family: "Fredoka", sans-serif; font-size: 11.5px; font-weight: 700; flex-shrink: 0;
  }
  .phonics-hl { color: #e11d48; text-decoration: underline; text-decoration-color: #fda4af; }

  svg.ruled-svg { display: block; width: 100%; height: auto; overflow: visible; }
  svg.ruled-svg text.trace-svg-text {
    font-family: "Andika", sans-serif; font-weight: 400; fill: rgba(71, 85, 105, 0.36); letter-spacing: 0.015em;
  }

  /* 1. Atlas Trace */
  .stack-5 { flex: 1; display: flex; flex-direction: column; justify-content: flex-start; gap: 10px; }
  .atlas-card {
    border: 1.6px solid #bae6fd; border-radius: 14px; padding: 8px 12px; background: #f8fafc;
    display: flex; flex-direction: column; gap: 5px;
  }
  .atlas-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .atlas-word-wrap { display: flex; align-items: center; gap: 10px; }
  .atlas-text-col { display: flex; flex-direction: column; }
  .atlas-en { font-family: "Andika", sans-serif; font-size: 23px; font-weight: 700; color: #0f172a; line-height: 1.15; }
  .atlas-kr { font-size: 14.5px; font-weight: 700; color: #334155; margin-top: 2px; }
  .shell-checks { display: inline-flex; align-items: center; gap: 4px; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 999px; padding: 3px 8px; }
  .check-mini { font-size: 11px; font-weight: 700; color: #475569; margin-right: 2px; }
  .atlas-lines { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }

  /* 2. Wave Match */
  .match-grid { flex: 1; display: grid; grid-template-columns: 1fr 1fr; column-gap: 82px; align-content: flex-start; align-items: start; }
  .match-col { display: flex; flex-direction: column; justify-content: flex-start; gap: 14px; }
  .match-card {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    padding: 8px 12px; border: 1.8px solid #bae6fd; border-radius: 14px; background: #ffffff; min-height: 64px;
  }
  .match-card-right { justify-content: flex-start; border-color: #cbd5e1; }
  .match-left { display: flex; align-items: center; gap: 8px; }
  .match-en { font-family: "Andika", sans-serif; font-size: 20px; font-weight: 700; color: #0f172a; }
  .match-kr { font-size: 15.5px; font-weight: 700; color: #1e293b; }
  .letter-pill {
    display: inline-flex; align-items: center; justify-content: center;
    width: 22px; height: 22px; border-radius: 7px; background: #f1f5f9;
    font-family: "Fredoka", sans-serif; font-size: 12.5px; font-weight: 700; color: #475569; flex-shrink: 0;
  }
  .conn-dot { width: 12px; height: 12px; border-radius: 999px; border: 2.2px solid #0284c7; background: #ffffff; flex-shrink: 0; }

  /* 3. Word Search */
  .ws-wrap { flex: 1; display: flex; flex-direction: column; justify-content: flex-start; align-items: center; gap: 16px; }
  .ws-board { padding: 10px; border-radius: 18px; border: 2.2px solid #7dd3fc; background: #f0f9ff; }
  .ws-table { border-collapse: separate; border-spacing: 3px; }
  .ws-table td {
    text-align: center; vertical-align: middle; font-family: "Fredoka", "Andika", sans-serif;
    font-size: 17px; font-weight: 700; color: #0f172a; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 6px;
  }
  .ws-table td.ws-ans-hit { background: #fef08a; border-color: #eab308; color: #854d0e; }
  .wb-box-outer { width: 100%; border: 1.8px solid #bae6fd; border-radius: 14px; padding: 10px 14px; background: #f8fafc; }
  .wb-title { font-size: 13.5px; font-weight: 800; color: #0369a1; margin-bottom: 8px; }
  .wb-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 7px 12px; }
  .wb-item { display: flex; align-items: center; gap: 6px; font-size: 13px; }
  .wb-box { width: 13px; height: 13px; border: 1.6px solid #0284c7; border-radius: 3px; background: #ffffff; flex-shrink: 0; }
  .wb-en { font-family: "Andika", sans-serif; font-weight: 700; color: #0f172a; }
  .wb-kr { font-size: 12px; color: #475569; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ws-ans-list { font-size: 13px; font-weight: 700; color: #334155; line-height: 1.7; }

  /* 4. Missing Pearls */
  .stack-8 { flex: 1; display: flex; flex-direction: column; justify-content: flex-start; gap: 10px; }
  .pearl-row {
    display: grid; grid-template-columns: 1.15fr 1fr; align-items: center; gap: 12px;
    padding: 7px 12px; border: 1.6px solid #cbd5e1; border-radius: 14px; background: #ffffff;
  }
  .pearl-left { display: flex; align-items: center; gap: 10px; }
  .pearl-cells { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
  .pearl-char { font-family: "Andika", sans-serif; font-size: 21px; font-weight: 700; color: #0f172a; line-height: 1; }
  .pearl-blank { display: inline-block; width: 29px; height: 31px; border-radius: 8px; border: 2px solid #0284c7; background: #f0f9ff; }
  .pearl-space { display: inline-block; width: 9px; }
  .pearl-kr { font-size: 13.5px; font-weight: 700; color: #475569; margin-top: 3px; }

  /* 5. Shell Scramble */
  .stack-6 { flex: 1; display: flex; flex-direction: column; justify-content: flex-start; gap: 12px; }
  .scramble-card {
    display: grid; grid-template-columns: 1.15fr 1fr; align-items: center; gap: 14px;
    padding: 10px 14px; border: 1.6px solid #bae6fd; border-radius: 16px; background: #f8fafc;
  }
  .scramble-head { display: flex; align-items: center; gap: 8px; margin-bottom: 7px; }
  .scramble-kr { font-size: 16px; font-weight: 800; color: #0f172a; }
  .shell-row { display: flex; flex-wrap: wrap; gap: 5px; }
  .shell-chip {
    display: inline-flex; align-items: center; justify-content: center;
    min-width: 28px; height: 30px; padding: 0 7px; border-radius: 10px;
    border: 1.6px solid #38bdf8; background: #ffffff;
    font-family: "Andika", sans-serif; font-size: 18px; font-weight: 700; color: #0369a1;
  }

  /* 6. Word Hunt & Affix Lab */
  .hunt-wrap { flex: 1; display: flex; flex-direction: column; justify-content: flex-start; gap: 14px; }
  .hunt-bank {
    display: flex; flex-wrap: wrap; gap: 7px; padding: 12px;
    border: 1.8px solid #bae6fd; border-radius: 16px; background: #f0f9ff; justify-content: center;
  }
  .bank-chip {
    padding: 5px 12px; border-radius: 999px; background: #ffffff; border: 1.4px solid #7dd3fc;
    font-family: "Andika", sans-serif; font-size: 16px; font-weight: 700; color: #0f172a;
  }
  .chest-grid { flex: 1; display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  .chest-card {
    border: 1.8px solid #fde68a; border-radius: 16px; background: #fffbeb; padding: 10px;
    display: flex; flex-direction: column; justify-content: space-between;
  }
  .chest-head { display: flex; align-items: center; gap: 7px; margin-bottom: 8px; }
  .chest-title { font-size: 13.5px; font-weight: 800; color: #92400e; }
  .chest-desc { font-size: 11px; font-weight: 700; color: #b45309; }
  .chest-lines { flex: 1; display: flex; flex-direction: column; justify-content: space-evenly; }
  .chest-line { height: 30px; border-bottom: 1.5px dashed #cbd5e1; }
  .bonus-quest {
    border: 1.6px solid #cbd5e1; border-radius: 14px; padding: 10px 14px; background: #ffffff;
    display: flex; flex-direction: column; gap: 8px;
  }
  .bonus-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 14px; font-weight: 700; color: #1e293b; }
  .bonus-blank { flex: 1; max-width: 240px; border-bottom: 1.6px solid #64748b; height: 18px; }

  .affix-card {
    border: 1.6px solid #bae6fd; border-radius: 14px; padding: 10px 14px; background: #f8fafc;
    display: flex; flex-direction: column; gap: 6px;
  }
  .affix-eq { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .affix-pill { padding: 3px 10px; border-radius: 999px; background: #ffe4e6; border: 1.4px solid #fda4af; font-family: "Andika", sans-serif; font-size: 16px; font-weight: 700; color: #be123c; }
  .root-pill { padding: 3px 10px; border-radius: 999px; background: #e0f2fe; border: 1.4px solid #7dd3fc; font-family: "Andika", sans-serif; font-size: 16px; font-weight: 700; color: #0369a1; }
  .affix-sub { font-size: 12.5px; font-weight: 700; color: #475569; }
  .affix-op { font-size: 16px; font-weight: 800; color: #64748b; }
  .affix-meaning { font-size: 15px; font-weight: 800; color: #0f172a; }

  /* 7. Popo Quiz */
  .quiz-grid { flex: 1; display: grid; grid-template-columns: 1fr 1fr; gap: 12px; align-content: flex-start; align-items: start; }
  .quiz-card {
    border: 1.8px solid #bae6fd; border-radius: 16px; padding: 12px; background: #ffffff; min-height: 165px;
    display: flex; flex-direction: column; justify-content: space-between; gap: 10px;
  }
  .quiz-top { display: flex; align-items: center; gap: 9px; }
  .quiz-kr { font-size: 16px; font-weight: 800; color: #0f172a; line-height: 1.3; }
  .quiz-opts { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
  .quiz-opt {
    display: flex; align-items: center; gap: 6px; padding: 7px 9px;
    border-radius: 10px; border: 1.3px solid #cbd5e1; background: #f8fafc;
  }
  .quiz-sym { font-size: 14px; font-weight: 800; color: #0284c7; }
  .quiz-en { font-family: "Andika", sans-serif; font-size: 15.5px; font-weight: 700; color: #0f172a; }

  /* 8. Fold & Check */
  .fold-wrap { flex: 1; display: flex; flex-direction: column; }
  .fold-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  .fold-table th {
    padding: 6px; border-bottom: 2px solid #0284c7; font-size: 12px; font-weight: 800; color: #0369a1; text-align: left;
  }
  .fold-table th.fc-fold-th { width: 14px; text-align: center; font-size: 10px; color: #64748b; padding: 0; }
  .fold-table td { padding: 4px 6px; border-bottom: 1px solid #e2e8f0; vertical-align: middle; }
  .fold-table tbody td { height: 68px; }
  .fc-num { font-family: "Fredoka", sans-serif; font-size: 12.5px; font-weight: 700; color: #64748b; }
  .fc-en { font-family: "Andika", sans-serif; font-size: 17.5px; font-weight: 700; color: #0f172a; }
  .fc-kr { font-size: 13.5px; font-weight: 700; color: #334155; }
  .fc-fold { border-left: 2px dashed #94a3b8; width: 8px; }
  .fc-checks { text-align: center; white-space: nowrap; }

  /* Test Sheets (Clean Table Format) */
  .test-table-one-col { width: 100%; }
  .test-table-two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; align-items: start; width: 100%; }
  .test-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  .test-table th {
    background: #f0f9ff; color: #0369a1; border: 1.2px solid #94a3b8;
    font-size: 12px; font-weight: 800; padding: 5px 6px; text-align: center;
  }
  .test-table td {
    border: 1px solid #94a3b8; padding: 4px 8px; vertical-align: middle; height: 46px; background: #ffffff;
  }
  .test-table tbody tr:nth-child(even) td { background: #fafcff; }
  .test-table-compact td { height: 42px; padding: 3px 7px; }
  .test-table .tt-no {
    width: 38px; text-align: center; font-family: "Fredoka", sans-serif;
    font-size: 12.5px; font-weight: 700; color: #475569;
  }
  .test-table-compact .tt-no { width: 28px; font-size: 11.5px; }
  .test-table .tt-prompt { width: 46%; }
  .test-table .tt-ans { width: auto; }
  .tt-prompt-inner { display: flex; align-items: center; gap: 6px; min-width: 0; }
  .tt-en { font-family: "Andika", sans-serif; font-size: 15.5px; font-weight: 700; color: #0f172a; line-height: 1.15; word-break: break-word; }
  .tt-kr { font-size: 13.5px; font-weight: 700; color: #0f172a; line-height: 1.2; word-break: keep-all; }
  .test-table-compact .tt-en { font-size: 13.5px; }
  .test-table-compact .tt-kr { font-size: 11.5px; }
  .tt-ans-en { font-family: "Andika", sans-serif; font-size: 14.5px; font-weight: 700; color: #0369a1; line-height: 1.15; word-break: break-word; }
  .tt-ans-kr { font-size: 13px; font-weight: 700; color: #0369a1; line-height: 1.15; word-break: keep-all; }
  .test-table-compact .tt-ans-en { font-size: 13px; }
  .test-table-compact .tt-ans-kr { font-size: 11px; line-height: 1.12; }

  /* Grammar Forms Test Table */
  .forms-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  .forms-table th {
    background: #f0f9ff; color: #0369a1; border: 1.3px solid #94a3b8;
    font-size: 12px; font-weight: 800; padding: 6px 5px; text-align: center;
  }
  .forms-table td {
    border: 1px solid #94a3b8; padding: 5px 7px; vertical-align: middle; height: 48px; background: #ffffff;
  }
  .forms-table tbody tr:nth-child(even) td { background: #fafcff; }
  .forms-table-dense td { height: 42px; padding: 4px 6px; }
  .forms-table-5col th { font-size: 11px; padding: 6px 4px; }
  .forms-table-5col td { height: 58px; padding: 5px 6px; }
  .forms-table .forms-no {
    width: 34px; text-align: center; font-family: "Fredoka", sans-serif;
    font-size: 12px; font-weight: 700; color: #475569;
  }
  .forms-table .forms-kr-th,
  .forms-table .forms-kr { width: 23%; }
  .forms-table-5col .forms-kr-th,
  .forms-table-5col .forms-kr { width: 19%; }
  .forms-table .forms-kr {
    font-size: 12px; font-weight: 700; color: #1e293b; word-break: keep-all; line-height: 1.2;
  }
  .forms-table-dense .forms-kr { font-size: 11.5px; }
  .forms-table .forms-clue {
    font-family: "Andika", sans-serif; font-size: 14.5px; font-weight: 700;
    color: #0f172a; text-align: center; word-break: break-word;
  }
  .forms-table-dense .forms-clue { font-size: 13.5px; }
  .forms-table .forms-blank { background: #ffffff; }
  .forms-table .forms-na {
    text-align: center; color: #94a3b8; font-weight: 700; background: #f8fafc !important;
  }
  .forms-table .forms-ans-cell {
    font-family: "Andika", sans-serif; font-size: 13.5px; font-weight: 700;
    color: #0369a1; text-align: center; word-break: break-word;
  }
  .forms-table-dense .forms-ans-cell { font-size: 12.5px; }
  .forms-sub-kr {
    font-family: "Gowun Dodum", "Noto Sans KR", sans-serif;
    font-size: 9.5px; font-weight: 700; color: #475569; line-height: 1.15; margin-top: 2px; word-break: keep-all;
  }
  .forms-ans-kr {
    font-family: "Gowun Dodum", "Noto Sans KR", sans-serif;
    font-size: 9.5px; font-weight: 700; color: #0284c7; line-height: 1.15; margin-top: 2px; word-break: keep-all;
  }

  /* Teacher Answer Key */
  .ans-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px 16px; align-content: flex-start; }
  .ans-cell {
    display: flex; align-items: center; gap: 6px; padding: 5px 9px; border-radius: 9px;
    background: #f8fafc; border: 1px solid #e2e8f0; font-size: 13px;
  }
  .ans-num { font-family: "Fredoka", sans-serif; font-weight: 700; color: #0284c7; min-width: 24px; }
  .ans-prompt { color: #475569; font-weight: 600; }
  .ans-arrow { color: #94a3b8; font-weight: 700; }
  .ans-val { font-family: "Andika", "Gowun Dodum", sans-serif; font-weight: 700; color: #0f172a; }

  .sheet-page-blank { justify-content: center; align-items: center; }
  .blank-back-note { font-size: 13px; font-weight: 700; color: #94a3b8; }

  @media print {
    body { background: #ffffff; }
    .no-print { display: none !important; }
    .sheet-page { margin: 0; box-shadow: none; border-radius: 0; width: 100%; height: 280mm; }
    .sheet-page:last-child { page-break-after: auto; }
  }
</style>
</head>
<body>
  <div class="no-print print-toolbar">
    <span>BADA 영단어 학습지 미리보기 (총 ${totalPages}페이지 · A4 세로 인쇄 또는 PDF 저장${
      duplexHint ? " · 양면 인쇄(긴 쪽 넘김) 권장" : ""
    })</span>
    <button type="button" class="print-btn" onclick="window.print()">인쇄 / PDF 저장</button>
  </div>
  ${pagesHtml}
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
}

export function printVocabWorksheetHtml(options: PrintVocabWorksheetOptions): void {
  const html = buildVocabWorksheetHtml(options);
  const win =
    options.preOpenedWindow || window.open("", "_blank", "width=1060,height=920");
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}
