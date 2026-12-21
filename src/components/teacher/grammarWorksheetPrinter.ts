import {
  GRAMMAR_STAGES,
  getUnitById,
  getUnitsByStage,
  type GrammarGameRound,
  type GrammarUnitDef
} from "../../data/grammarCurriculum";
import { UNIT_EXTRA_ROUNDS } from "../../data/grammarPracticePools";
import type { WorksheetNameMode } from "./worksheetPrinter";
import {
  CALIBRATION_SCRIPT_SNIPPET,
  escHtml,
  renderRuledSvgBlock
} from "./worksheetRuledSvg";
import { getWorksheetTheme } from "./worksheetThemes";
import { seededShuffle } from "./vocabWorksheetHelpers";

export type GrammarWorksheetScope = "unit" | "stage";

export interface PrintGrammarWorksheetOptions {
  stage: number;
  scope: GrammarWorksheetScope;
  unitId?: string;
  includeConceptSheet?: boolean;
  includePracticeSheet?: boolean;
  includeReviewSheet?: boolean;
  includeAnswerKey?: boolean;
  shuffleSeed?: number;
  studentName?: string;
  nameMode?: WorksheetNameMode;
  assetOrigin?: string;
  preOpenedWindow?: Window | null;
}

interface GrammarAnswerEntry {
  num: number | string;
  prompt: string;
  answer: string;
}

interface GrammarAnswerSection {
  title: string;
  items: GrammarAnswerEntry[];
}

const GRAMMAR_THEME = getWorksheetTheme({
  id: "bada_grammar_ocean",
  title: "BADA Grammar",
  full_text: "ocean popo"
});

const CIRCLED_NUMS = ["①", "②", "③", "④", "⑤"];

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

function sanitizePaperPrompt(prompt: string): string {
  return String(prompt || "")
    .replace(/방울을\s*눌러\s*보세요/g, "알맞은 말에 동그라미(○) 하세요")
    .replace(/방울을\s*눌러/g, "알맞은 말에 ○ 표 해")
    .replace(/끌어다\s*놓아요/g, "빈칸에 써 넣으세요")
    .replace(/끌어다\s*놓으세요/g, "빈칸에 써 넣으세요")
    .replace(/눌러\s*보세요/g, "동그라미(○) 해 보세요");
}

function shuffleNotIdentical<T>(items: T[], seed: number): T[] {
  if (items.length <= 1) return [...items];
  const out = seededShuffle(items, seed);
  if (out.every((v, idx) => v === items[idx])) {
    const first = out.shift()!;
    out.push(first);
  }
  return out;
}

export const GRAMMAR_PRINT_CSS = `
  .gr-concept-box {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .gr-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 14px;
    border-radius: 14px;
    border: 2px solid #bae6fd;
    background: #f0f9ff;
  }
  .gr-banner-title {
    font-family: "Fredoka", "Jua", sans-serif;
    font-size: 18px;
    font-weight: 700;
    color: #0c4a6e;
  }
  .gr-banner-sub {
    font-size: 13px;
    font-weight: 700;
    color: #334155;
    margin-top: 2px;
  }
  .gr-hero-img {
    width: 78px;
    height: 78px;
    object-fit: contain;
    border-radius: 12px;
    background: #ffffff;
    border: 1.5px solid #e2e8f0;
    padding: 4px;
    flex-shrink: 0;
  }
  .gr-compare-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
  .gr-compare-card {
    border: 2px solid #e5dcc9;
    border-radius: 14px;
    background: #fdfaf2;
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .gr-compare-card.is-right {
    border-color: #7dd3fc;
    background: #f0f9ff;
  }
  .gr-compare-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .gr-compare-lbl {
    font-size: 11px;
    font-weight: 800;
    padding: 2px 9px;
    border-radius: 999px;
    background: #ffffff;
    border: 1px solid #cbd5e1;
    color: #334155;
  }
  .gr-compare-en {
    font-family: "Andika", sans-serif;
    font-size: 18px;
    font-weight: 700;
    color: #0f172a;
    line-height: 1.3;
  }
  .gr-compare-kr {
    font-size: 12.5px;
    font-weight: 700;
    color: #475569;
    line-height: 1.35;
  }
  .gr-compare-thumb {
    width: 52px;
    height: 52px;
    object-fit: contain;
    border-radius: 10px;
    background: #ffffff;
    border: 1px solid #e2e8f0;
    padding: 2px;
  }
  .gr-gallery-strip {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 7px;
  }
  .gr-gallery-chip {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 6px 8px;
    border-radius: 10px;
    border: 1.5px solid #cbd5e1;
    background: #ffffff;
  }
  .gr-gallery-thumb {
    width: 34px;
    height: 34px;
    object-fit: contain;
    border-radius: 6px;
    flex-shrink: 0;
  }
  .gr-tip-box {
    border: 2px solid #fde68a;
    border-radius: 12px;
    background: #fffbeb;
    padding: 9px 12px;
    font-size: 13px;
    font-weight: 700;
    color: #78350f;
    line-height: 1.45;
  }
  .gr-book-spot {
    border: 2px dashed #94a3b8;
    border-radius: 12px;
    background: #ffffff;
    padding: 9px 12px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .gr-book-spot-title {
    font-size: 12.5px;
    font-weight: 800;
    color: #0369a1;
  }
  .gr-round-card {
    border: 1.8px solid #cbd5e1;
    border-radius: 13px;
    background: #ffffff;
    padding: 9px 12px;
    display: flex;
    flex-direction: column;
    gap: 7px;
    break-inside: avoid;
  }
  .gr-round-head {
    display: flex;
    align-items: flex-start;
    gap: 8px;
  }
  .gr-round-num {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    border-radius: 999px;
    background: #0284c7;
    color: #ffffff;
    font-family: "Fredoka", sans-serif;
    font-size: 12.5px;
    font-weight: 700;
    flex-shrink: 0;
    margin-top: 1px;
  }
  .gr-round-prompt {
    font-size: 13.5px;
    font-weight: 800;
    color: #0f172a;
    line-height: 1.35;
  }
  .gr-round-body {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .gr-chip-row {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    align-items: center;
  }
  .gr-chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 3px 9px;
    border-radius: 8px;
    border: 1.4px solid #cbd5e1;
    background: #f8fafc;
    font-family: "Andika", sans-serif;
    font-size: 13.5px;
    font-weight: 700;
    color: #0f172a;
  }
  .gr-chip-thumb {
    width: 20px;
    height: 20px;
    object-fit: contain;
    border-radius: 4px;
  }
  .gr-bins-grid {
    display: grid;
    gap: 7px;
  }
  .gr-bin-box {
    border: 1.6px dashed #64748b;
    border-radius: 10px;
    background: #fdfaf2;
    padding: 7px 10px;
    min-height: 64px;
  }
  .gr-bin-label {
    font-size: 12px;
    font-weight: 800;
    color: #0f172a;
    margin-bottom: 5px;
  }
  .gr-bin-line {
    height: 28px;
    border-bottom: 1.2px solid #cbd5e1;
    margin-top: 3px;
  }
  .gr-train-row {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: stretch;
  }
  .gr-train-car {
    flex: 1;
    min-width: 78px;
    border: 1.6px solid #0284c7;
    border-radius: 9px;
    background: #f0f9ff;
    padding: 5px 7px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    min-height: 50px;
  }
  .gr-train-slot {
    font-size: 10.5px;
    font-weight: 800;
    color: #0369a1;
  }
  .gr-train-blank {
    height: 28px;
    border-bottom: 1.4px dashed #38bdf8;
  }
  .gr-scene-list {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
  }
  .gr-scene-item {
    border: 1.4px solid #cbd5e1;
    border-radius: 9px;
    padding: 7px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
    background: #fdfaf2;
  }
  .gr-scene-img {
    width: 44px;
    height: 44px;
    object-fit: contain;
  }
  .gr-scene-blank {
    width: 100%;
    height: 28px;
    border-bottom: 1.5px solid #475569;
  }
  .gr-choice-row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }
  .gr-choice-opt {
    padding: 4px 11px;
    border-radius: 999px;
    border: 1.5px solid #94a3b8;
    background: #ffffff;
    font-family: "Andika", sans-serif;
    font-size: 13.5px;
    font-weight: 700;
    color: #0f172a;
  }
  .gr-sentence-line {
    font-family: "Andika", sans-serif;
    font-size: 16px;
    font-weight: 700;
    color: #0f172a;
    padding: 5px 9px;
    border-radius: 8px;
    background: #f8fafc;
    border: 1px solid #e2e8f0;
  }
  .gr-broken-word {
    text-decoration: underline wavy #dc2626;
    color: #b91c1c;
    padding: 0 3px;
  }
  .gr-bubble-word {
    display: inline-block;
    padding: 3px 9px;
    border-radius: 999px;
    border: 1.5px solid #94a3b8;
    background: #ffffff;
    font-family: "Andika", sans-serif;
    font-size: 15px;
    font-weight: 700;
    color: #0f172a;
    margin-right: 4px;
  }
`;

export function renderGrammarConceptCardHtml(
  unit: GrammarUnitDef,
  origin = ""
): string {
  const heroUrl = resolveAssetUrl(unit.discovery.heroImage, origin);
  const leftUrl = resolveAssetUrl(unit.discovery.leftImage, origin);
  const rightUrl = resolveAssetUrl(unit.discovery.rightImage, origin);

  const galleryHtml =
    Array.isArray(unit.discovery.galleryItems) && unit.discovery.galleryItems.length > 0
      ? `<div class="gr-gallery-strip">
          ${unit.discovery.galleryItems
            .slice(0, 6)
            .map((g) => {
              const gImg = resolveAssetUrl(g.image, origin);
              return `<div class="gr-gallery-chip">
                ${gImg ? `<img src="${escHtml(gImg)}" alt="${escHtml(g.word)}" class="gr-gallery-thumb" />` : ""}
                <div>
                  <div style="font-family:'Andika',sans-serif;font-size:14px;font-weight:700;color:#0f172a;">${escHtml(g.word)}</div>
                  <div style="font-size:11px;font-weight:700;color:#475569;">${escHtml(g.kr)}</div>
                </div>
              </div>`;
            })
            .join("")}
        </div>`
      : "";

  return `
    <div class="gr-concept-box">
      <div class="gr-banner">
        <div>
          <div class="gr-banner-title">Stage ${unit.stage}-${unit.order}. ${escHtml(unit.titleKr)}</div>
          <div class="gr-banner-sub">${escHtml(unit.shortPromptKr)}</div>
        </div>
        ${heroUrl ? `<img src="${escHtml(heroUrl)}" alt="${escHtml(unit.titleKr)}" class="gr-hero-img" />` : ""}
      </div>

      <div class="gr-compare-grid">
        <div class="gr-compare-card">
          <div class="gr-compare-head">
            <span class="gr-compare-lbl">${escHtml(unit.discovery.leftLabel)}</span>
            ${leftUrl ? `<img src="${escHtml(leftUrl)}" alt="" class="gr-compare-thumb" />` : ""}
          </div>
          <div class="gr-compare-en">${escHtml(unit.discovery.leftEn)}</div>
          <div class="gr-compare-kr">${escHtml(unit.discovery.leftKr)}</div>
        </div>

        <div class="gr-compare-card is-right">
          <div class="gr-compare-head">
            <span class="gr-compare-lbl" style="border-color:#38bdf8;color:#0369a1;">${escHtml(unit.discovery.rightLabel)}</span>
            ${rightUrl ? `<img src="${escHtml(rightUrl)}" alt="" class="gr-compare-thumb" />` : ""}
          </div>
          <div class="gr-compare-en">${escHtml(unit.discovery.rightEn)}</div>
          <div class="gr-compare-kr">${escHtml(unit.discovery.rightKr)}</div>
        </div>
      </div>

      ${galleryHtml}

      <div class="gr-tip-box">
        핵심 규칙: ${escHtml(unit.discovery.tipOneLine)}
      </div>

      <div class="gr-book-spot">
        <div class="gr-book-spot-title">원서 문장 찾아 따라 쓰기 · ${escHtml(unit.storybookFocus.highlightTipKr)}</div>
        ${renderRuledSvgBlock({
          text: "",
          showShadow: false,
          fontSize: 28,
          minLines: 2,
          svgWidth: 430,
          theme: GRAMMAR_THEME
        })}
      </div>
    </div>
  `;
}

export function renderGrammarRoundHtml(
  round: GrammarGameRound,
  qNum: number,
  seed: number,
  origin = ""
): { html: string; answerText: string } {
  let bodyHtml = "";
  let answerText = "";

  if (round.type === "drag_sort") {
    const shuffledItems = shuffleNotIdentical(round.items, seed + qNum * 7);
    const cols = Math.min(3, Math.max(2, round.bins.length));
    const maxPerBin = Math.max(
      2,
      ...round.bins.map((b) => round.items.filter((it) => it.targetBinId === b.id).length)
    );
    const binLinesCount = Math.min(5, maxPerBin + 1);
    bodyHtml = `
      <div class="gr-chip-row">
        ${shuffledItems
          .map((it) => {
            const img = resolveAssetUrl(it.image, origin);
            return `<span class="gr-chip">${img ? `<img src="${escHtml(img)}" alt="" class="gr-chip-thumb" />` : ""}${escHtml(it.label)}</span>`;
          })
          .join("")}
      </div>
      <div class="gr-bins-grid" style="grid-template-columns:repeat(${cols}, 1fr);">
        ${round.bins
          .map(
            (b) => `<div class="gr-bin-box">
              <div class="gr-bin-label">${escHtml(b.labelKr)}</div>
              ${Array.from({ length: binLinesCount }).map(() => `<div class="gr-bin-line"></div>`).join("")}
            </div>`
          )
          .join("")}
      </div>
    `;
    answerText = round.bins
      .map((b) => {
        const matched = round.items
          .filter((it) => it.targetBinId === b.id)
          .map((it) => it.label)
          .join(", ");
        return `${b.labelKr}: ${matched}`;
      })
      .join(" / ");
  } else if (round.type === "drag_train") {
    const shuffledTokens = shuffleNotIdentical(round.answerTokens, seed + qNum * 11);
    const roundImg = resolveAssetUrl(round.image, origin);
    bodyHtml = `
      <div class="gr-chip-row">
        ${roundImg ? `<img src="${escHtml(roundImg)}" alt="" class="gr-compare-thumb" style="width:34px;height:34px;" />` : ""}
        <span style="font-size:12.5px;font-weight:700;color:#475569;">${escHtml(round.storyKr)}</span>
      </div>
      <div class="gr-chip-row">
        ${shuffledTokens.map((t) => `<span class="gr-chip">${escHtml(t)}</span>`).join("")}
      </div>
      <div class="gr-train-row">
        ${round.slots
          .map(
            (sl) => `<div class="gr-train-car">
              <span class="gr-train-slot">${escHtml(sl)}</span>
              <span class="gr-train-blank"></span>
            </div>`
          )
          .join("")}
      </div>
    `;
    answerText = round.answerTokens.join(" ");
  } else if (round.type === "drag_jump") {
    const helperTokens = round.helperChoices
      ? round.helperChoices
      : [];
    bodyHtml = `
      <div class="gr-sentence-line">
        ${round.sentenceTokens.map((t) => escHtml(t)).join(" ")}
      </div>
      ${
        round.mode === "drop_helper" && helperTokens.length > 0
          ? `<div class="gr-choice-row">
              ${helperTokens
                .map((c, idx) => `<span class="gr-choice-opt">${CIRCLED_NUMS[idx] || idx + 1} ${escHtml(c)}</span>`)
                .join("")}
              <span style="font-size:11.5px;font-weight:700;color:#0369a1;margin-left:auto;">알맞은 말을 골라 아래에 질문 문장을 다시 써 보세요.</span>
            </div>`
          : `<div style="font-size:12px;font-weight:700;color:#0369a1;">알맞은 단어를 맨 앞이나 빈자리에 옮겨 질문 문장을 써 보세요.</div>`
      }
      ${renderRuledSvgBlock({
        text: "",
        showShadow: false,
        fontSize: 28,
        minLines: 1,
        svgWidth: 430,
        theme: GRAMMAR_THEME
      })}
    `;
    answerText = round.resultTokens.join(" ");
  } else if (round.type === "drag_scene") {
    const shuffledStickers = shuffleNotIdentical(round.stickers, seed + qNum * 13);
    bodyHtml = `
      <div class="gr-chip-row">
        <span style="font-size:11.5px;font-weight:800;color:#475569;">보기:</span>
        ${shuffledStickers.map((st) => `<span class="gr-chip">${escHtml(st)}</span>`).join("")}
      </div>
      <div class="gr-scene-list">
        ${round.targets
          .map((t) => {
            const tImg = resolveAssetUrl(t.image, origin);
            return `<div class="gr-scene-item">
              ${tImg ? `<img src="${escHtml(tImg)}" alt="" class="gr-scene-img" />` : ""}
              ${t.captionKr ? `<div style="font-size:11px;font-weight:700;color:#475569;text-align:center;">${escHtml(t.captionKr)}</div>` : ""}
              <div class="gr-scene-blank"></div>
            </div>`;
          })
          .join("")}
      </div>
    `;
    answerText = round.targets.map((t) => t.answerSticker).join(", ");
  } else if (round.type === "bubble_tap") {
    if (round.mode === "find_target") {
      const targetWords = (round.targetIndices || [])
        .map((idx) => round.words[idx])
        .filter(Boolean);
      bodyHtml = `
        <div class="gr-chip-row">
          ${round.words.map((w) => `<span class="gr-bubble-word">${escHtml(w)}</span>`).join("")}
        </div>
      `;
      answerText = targetWords.join(", ");
    } else {
      const choices = round.fixChoices || [];
      const isDeleteFix = String(round.answer || "").includes("없애기");
      bodyHtml = `
        <div class="gr-sentence-line">
          ${round.words
            .map((w, idx) =>
              idx === round.brokenIdx && !/^_+$/.test(String(w || "").trim())
                ? `<span class="gr-broken-word">${escHtml(w)}</span>`
                : escHtml(w)
            )
            .join(" ")}
        </div>
        <div class="gr-choice-row">
          ${choices
            .map((c, idx) => `<span class="gr-choice-opt">${CIRCLED_NUMS[idx] || idx + 1} ${escHtml(c)}</span>`)
            .join("")}
          ${
            isDeleteFix
              ? `<span style="font-size:12px;font-weight:700;color:#475569;margin-left:auto;">지울 단어에 빗금(/) 긋기</span>`
              : `<span style="display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:#475569;margin-left:auto;">고친 말: <span style="display:inline-block;width:120px;height:28px;border-bottom:1.5px solid #475569;"></span></span>`
          }
        </div>
      `;
      answerText = String(round.answer || "");
    }
  } else {
    const img = resolveAssetUrl(round.image, origin);
    const shuffledOptions = seededShuffle(round.options || [], seed + qNum * 17);
    const ansIdx = shuffledOptions.findIndex(
      (o) => String(o.label || "").trim().toLowerCase() === String(round.answer || "").trim().toLowerCase()
    );
    bodyHtml = `
      <div class="gr-chip-row">
        ${img ? `<img src="${escHtml(img)}" alt="" class="gr-compare-thumb" style="width:40px;height:40px;" />` : ""}
        ${
          round.sentenceWithBlank
            ? `<span class="gr-sentence-line" style="flex:1;">${escHtml(round.sentenceWithBlank)}</span>`
            : ""
        }
      </div>
      <div class="gr-choice-row">
        ${shuffledOptions
          .map((o, idx) => `<span class="gr-choice-opt">${CIRCLED_NUMS[idx] || idx + 1} ${escHtml(o.label)}</span>`)
          .join("")}
      </div>
    `;
    answerText = ansIdx >= 0 ? `${CIRCLED_NUMS[ansIdx] || ansIdx + 1} ${round.answer}` : round.answer;
  }

  return {
    html: `
      <div class="gr-round-card">
        <div class="gr-round-head">
          <span class="gr-round-num">${qNum}</span>
          <div class="gr-round-prompt">${escHtml(sanitizePaperPrompt(round.promptKr))}</div>
        </div>
        <div class="gr-round-body">${bodyHtml}</div>
      </div>
    `,
    answerText
  };
}

function buildGrammarSheetHeader(
  titleText: string,
  badgeText: string,
  studentName: string,
  nameMode: WorksheetNameMode
): string {
  const nameVal =
    nameMode === "student" && studentName.trim()
      ? escHtml(studentName.trim())
      : nameMode === "blank"
        ? "_______________"
        : "";
  const nameSpan = nameMode === "none" ? "" : `<span>이름: <strong>${nameVal}</strong></span>`;
  return `
    <header class="sheet-header">
      <div>
        <div class="sheet-brand">BADA 영어 문법 · ${escHtml(titleText)}</div>
        <div class="sheet-sub">${escHtml(badgeText)}</div>
      </div>
      <div class="sheet-meta">
        ${nameSpan}
        <span>날짜: _____ . ___ . ___</span>
      </div>
    </header>
  `;
}

function resolveTargetUnits(options: PrintGrammarWorksheetOptions): GrammarUnitDef[] {
  const stageUnits = getUnitsByStage(options.stage);
  if (options.scope === "unit" && options.unitId) {
    const exact = getUnitById(options.unitId);
    if (exact) return [exact];
  }
  return stageUnits;
}

export function countGrammarWorksheetPages(options: PrintGrammarWorksheetOptions): number {
  const units = resolveTargetUnits(options);
  if (units.length === 0) return 0;
  let pagesPerUnit = 0;
  if (options.includeConceptSheet !== false) pagesPerUnit += 1;
  if (options.includePracticeSheet !== false) pagesPerUnit += 1;
  if (options.includeReviewSheet) pagesPerUnit += 1;
  if (pagesPerUnit === 0) return 0;
  let total = units.length * pagesPerUnit;
  if (options.includeAnswerKey && (options.includePracticeSheet !== false || options.includeReviewSheet)) {
    const sectionsPerUnit =
      (options.includePracticeSheet !== false ? 1 : 0) + (options.includeReviewSheet ? 1 : 0);
    total += Math.max(1, Math.ceil((units.length * sectionsPerUnit) / 2));
  }
  return total;
}

export function buildGrammarWorksheetHtml(options: PrintGrammarWorksheetOptions): string {
  const origin =
    options.assetOrigin ?? (typeof window !== "undefined" ? window.location.origin : "");
  const nameMode: WorksheetNameMode = options.nameMode || "blank";
  const studentName = String(options.studentName || "");
  const seed = Number(options.shuffleSeed || 1);
  const stageMeta = GRAMMAR_STAGES.find((s) => s.stage === options.stage) || GRAMMAR_STAGES[0];
  const units = resolveTargetUnits(options);
  const includeConcept = options.includeConceptSheet !== false;
  const includePractice = options.includePracticeSheet !== false;
  const includeReview = Boolean(options.includeReviewSheet);

  const pageBodies: Array<{ title: string; badge: string; bodyHtml: string; footer: string }> = [];
  const answerSections: GrammarAnswerSection[] = [];

  units.forEach((unit, uIdx) => {
    if (includeConcept) {
      pageBodies.push({
        title: `Stage ${unit.stage}. ${stageMeta?.titleKr || ""}`,
        badge: `${unit.order}단원 · 개념 정리`,
        bodyHtml: renderGrammarConceptCardHtml(unit, origin),
        footer: `${unit.titleKr} · 개념 카드 & 원서 문장 찾기`
      });
    }

    if (includePractice) {
      const rounds = unit.games.slice(0, 4);
      const ansItems: GrammarAnswerEntry[] = [];
      const roundsHtml = rounds
        .map((r, rIdx) => {
          const rendered = renderGrammarRoundHtml(r, rIdx + 1, seed + uIdx * 17, origin);
          ansItems.push({
            num: rIdx + 1,
            prompt: r.promptKr,
            answer: rendered.answerText
          });
          return rendered.html;
        })
        .join("");

      answerSections.push({
        title: `Stage ${unit.stage}-${unit.order} ${unit.titleKr} · 핵심 문제`,
        items: ansItems
      });

      pageBodies.push({
        title: `Stage ${unit.stage}. ${unit.titleKr}`,
        badge: `${unit.order}단원 · 핵심 문제`,
        bodyHtml: `<div style="display:flex;flex-direction:column;gap:9px;justify-content:space-between;flex:1;">${roundsHtml}</div>`,
        footer: `규칙을 떠올리며 차근차근 풀어 보세요.`
      });
    }

    if (includeReview) {
      const extraRounds = (UNIT_EXTRA_ROUNDS[unit.id] || unit.games).slice(0, 4);
      const ansItems: GrammarAnswerEntry[] = [];
      const roundsHtml = extraRounds
        .map((r, rIdx) => {
          const rendered = renderGrammarRoundHtml(r, rIdx + 1, seed + uIdx * 29 + 100, origin);
          ansItems.push({
            num: rIdx + 1,
            prompt: r.promptKr,
            answer: rendered.answerText
          });
          return rendered.html;
        })
        .join("");

      answerSections.push({
        title: `Stage ${unit.stage}-${unit.order} ${unit.titleKr} · 복습 문제`,
        items: ansItems
      });

      pageBodies.push({
        title: `Stage ${unit.stage}. ${unit.titleKr}`,
        badge: `${unit.order}단원 · 복습 문제`,
        bodyHtml: `<div style="display:flex;flex-direction:column;gap:9px;justify-content:space-between;flex:1;">${roundsHtml}</div>`,
        footer: `새 예문으로 한 번 더 다지기 연습`
      });
    }
  });

  if (options.includeAnswerKey && answerSections.length > 0) {
    for (let i = 0; i < answerSections.length; i += 2) {
      const chunk = answerSections.slice(i, i + 2);
      const bodyHtml = chunk
        .map(
          (sec) => `
          <div style="border:1.5px solid #cbd5e1;border-radius:12px;padding:10px 12px;background:#fdfaf2;margin-bottom:10px;">
            <div style="font-size:13.5px;font-weight:800;color:#0c4a6e;margin-bottom:6px;">${escHtml(sec.title)}</div>
            <div style="display:flex;flex-direction:column;gap:5px;">
              ${sec.items
                .map(
                  (it) => `<div style="font-size:12.5px;line-height:1.4;color:#1e293b;">
                    <strong>${escHtml(it.num)}번.</strong> <span style="color:#475569;">${escHtml(it.prompt)}</span>
                    → <strong style="color:#0369a1;">${escHtml(it.answer)}</strong>
                  </div>`
                )
                .join("")}
            </div>
          </div>
        `
        )
        .join("");

      pageBodies.push({
        title: `Stage ${options.stage} 정답지`,
        badge: "선생님 · 부모님 채점용",
        bodyHtml: `<div>${bodyHtml}</div>`,
        footer: "BADA 영어 문법 학습지 정답"
      });
    }
  }

  const totalPages = pageBodies.length;
  const pagesHtml = pageBodies
    .map(
      (pg, idx) => `
      <section class="sheet-page">
        ${buildGrammarSheetHeader(pg.title, pg.badge, studentName, nameMode)}
        <main class="sheet-body">${pg.bodyHtml}</main>
        <footer class="sheet-footer">
          <span>${escHtml(pg.footer)}</span>
          <span style="font-family:'Fredoka',sans-serif;font-weight:700;color:#0369a1;">${idx + 1} / ${totalPages}</span>
        </footer>
      </section>`
    )
    .join("\n");

  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<title>BADA 문법 학습지 · Stage ${options.stage}</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Andika:wght@400;700&family=Fredoka:wght@500;600;700&family=Gowun+Dodum&family=Jua&display=swap" rel="stylesheet" />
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
    padding-bottom: 6px;
    border-bottom: 2px solid #0284c7;
    margin-bottom: 8px;
    flex-shrink: 0;
  }
  .sheet-brand { font-family: "Fredoka", "Jua", sans-serif; font-size: 16px; font-weight: 700; color: #0f172a; }
  .sheet-sub { font-size: 12px; font-weight: 700; color: #0369a1; margin-top: 2px; }
  .sheet-meta { display: flex; gap: 12px; font-size: 12px; color: #334155; }
  .sheet-body {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    gap: 12px;
    overflow: hidden;
  }
  .sheet-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-top: 6px;
    border-top: 1px dashed #cbd5e1;
    font-size: 11px;
    color: #64748b;
    flex-shrink: 0;
  }
  .ruled-svg { width: 100%; height: auto; display: block; margin-top: 4px; }
  svg.ruled-svg text.trace-svg-text { font-family: "Andika", sans-serif; font-weight: 400; fill: rgba(71, 85, 105, 0.36); }
  ${GRAMMAR_PRINT_CSS}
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
    <span>BADA 문법 학습지 미리보기 (총 ${totalPages}쪽 · A4 세로 인쇄 또는 PDF 저장)</span>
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

export function printGrammarWorksheetHtml(options: PrintGrammarWorksheetOptions): void {
  const html = buildGrammarWorksheetHtml(options);
  const win =
    options.preOpenedWindow || window.open("", "_blank", "width=1060,height=920");
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}
