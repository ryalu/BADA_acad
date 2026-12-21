import {
  ALL_ALPHABET_LETTERS,
  ALPHABET_GLYPHS,
  GUIDE_Y,
  pointsToSvgPath,
  type AlphabetGlyphSpec,
  type AlphabetStroke
} from "../../data/alphabetCurriculum";
import type { WorksheetNameMode } from "./worksheetPrinter";
import { escHtml } from "./worksheetRuledSvg";

export interface PrintAlphabetWorksheetOptions {
  letters: string[];
  rangeLabel: string;
  includeTracing: boolean;
  includeMatching: boolean;
  includeSequencing: boolean;
  studentName?: string;
  nameMode?: WorksheetNameMode;
  assetOrigin?: string;
  preOpenedWindow?: Window | null;
}

const STROKE_COLORS = ["#0284c7", "#0d9488", "#475569", "#b45309"] as const;

function deterministicShuffle<T>(items: T[], seedInput: number): T[] {
  const arr = [...items];
  let seed = (seedInput * 2654435761) >>> 0;
  for (let i = arr.length - 1; i > 0; i -= 1) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  // Ensure order differs from input when length >= 2
  if (arr.length >= 2 && arr.every((v, idx) => v === items[idx])) {
    const first = arr.shift()!;
    arr.push(first);
  }
  return arr;
}

function layoutStartBadges(strokes: AlphabetStroke[]): Array<{ x: number; y: number }> {
  const pos = strokes.map((s) => ({
    x: s.points[0]?.x ?? 50,
    y: s.points[0]?.y ?? 50
  }));

  for (let i = 0; i < pos.length; i += 1) {
    for (let j = i + 1; j < pos.length; j += 1) {
      const dist = Math.hypot(pos[j].x - pos[i].x, pos[j].y - pos[i].y);
      if (dist < 13) {
        pos[i].x -= 5.5;
        pos[i].y -= 5.0;
        pos[j].x += 5.5;
        pos[j].y -= 5.0;
      }
    }
  }

  return pos.map((p) => ({
    x: Math.min(93, Math.max(7, p.x)),
    y: Math.min(93, Math.max(7, p.y))
  }));
}

function renderRuledGuidesSvg(): string {
  return `
    <line x1="6" y1="${GUIDE_Y.top}" x2="94" y2="${GUIDE_Y.top}" stroke="#cbd5e1" stroke-width="1" />
    <line x1="6" y1="${GUIDE_Y.mid}" x2="94" y2="${GUIDE_Y.mid}" stroke="#f87171" stroke-width="1" stroke-dasharray="3 2.5" />
    <line x1="6" y1="${GUIDE_Y.base}" x2="94" y2="${GUIDE_Y.base}" stroke="#64748b" stroke-width="1.2" />
    <line x1="6" y1="${GUIDE_Y.desc}" x2="94" y2="${GUIDE_Y.desc}" stroke="#cbd5e1" stroke-width="0.9" stroke-dasharray="2 2" />
  `;
}

function renderGlyphBoxSvg(
  spec: AlphabetGlyphSpec,
  mode: "model" | "trace" | "blank"
): string {
  if (mode === "blank") {
    return `<svg viewBox="0 0 100 100" class="glyph-svg">${renderRuledGuidesSvg()}</svg>`;
  }

  if (mode === "trace") {
    const dashedPaths = spec.strokes
      .map(
        (s) =>
          `<path d="${pointsToSvgPath(s.points)}" fill="none" stroke="#cbd5e1" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="4 3" />`
      )
      .join("");
    const firstPt = spec.strokes[0]?.points[0];
    const startDot = firstPt
      ? `<circle cx="${firstPt.x}" cy="${firstPt.y}" r="3.4" fill="${
          spec.strokes[0]?.isMagicC ? "#fb923c" : "#94a3b8"
        }" />`
      : "";
    return `<svg viewBox="0 0 100 100" class="glyph-svg">${renderRuledGuidesSvg()}${dashedPaths}${startDot}</svg>`;
  }

  // "model" mode: numbered starts, arrowheads, Magic C accent
  const badges = layoutStartBadges(spec.strokes);
  const pathsAndArrows = spec.strokes
    .map((s, idx) => {
      const color = s.isMagicC ? "#ea580c" : STROKE_COLORS[idx % STROKE_COLORS.length];
      const d = pointsToSvgPath(s.points);
      const end = s.points[s.points.length - 1];
      const prev = s.points[Math.max(0, s.points.length - 2)];
      const angle = (Math.atan2(end.y - prev.y, end.x - prev.x) * 180) / Math.PI;
      return `
        <path d="${d}" fill="none" stroke="${color}" stroke-width="5.6" stroke-linecap="round" stroke-linejoin="round" />
        <g transform="translate(${end.x},${end.y}) rotate(${angle})">
          <polygon points="-4.5,-3.2 3.2,0 -4.5,3.2" fill="${color}" />
        </g>
      `;
    })
    .join("");

  const badgeSvg = spec.strokes
    .map((s, idx) => {
      const color = s.isMagicC ? "#ea580c" : STROKE_COLORS[idx % STROKE_COLORS.length];
      const b = badges[idx];
      return `
        <circle cx="${b.x}" cy="${b.y}" r="6.0" fill="${color}" stroke="#ffffff" stroke-width="1.3" />
        <text x="${b.x}" y="${b.y + 2.4}" text-anchor="middle" font-size="7" font-weight="800" fill="#ffffff">${idx + 1}</text>
      `;
    })
    .join("");

  return `<svg viewBox="0 0 100 100" class="glyph-svg">${renderRuledGuidesSvg()}${pathsAndArrows}${badgeSvg}</svg>`;
}

function buildSheetHeader(
  titleText: string,
  subtitleRight: string,
  studentName: string,
  nameMode: WorksheetNameMode
): string {
  const nameVal =
    nameMode === "student" && studentName.trim()
      ? escHtml(studentName.trim())
      : "_______________";
  const nameHtml =
    nameMode === "none" ? "" : `<span>이름: <strong>${nameVal}</strong></span>`;
  return `
    <header class="sheet-header">
      <div>
        <div class="sheet-brand">BADA 영어 · ${escHtml(titleText)}</div>
        <div class="sheet-sub">${escHtml(subtitleRight)}</div>
      </div>
      <div class="sheet-meta">
        ${nameHtml}
        <span>날짜: _____ . ___ . ___</span>
      </div>
    </header>
  `;
}

function buildTracingSection(
  title: string,
  cueText: string,
  spec: AlphabetGlyphSpec
): string {
  const rows: Array<Array<"model" | "trace" | "blank">> = [
    ["model", "trace", "trace", "trace", "trace"],
    ["trace", "trace", "blank", "blank", "blank"],
    ["blank", "blank", "blank", "blank", "blank"]
  ];

  const rowsHtml = rows
    .map(
      (modes) => `
      <div class="trace-row">
        ${modes.map((m) => `<div class="trace-cell">${renderGlyphBoxSvg(spec, m)}</div>`).join("")}
      </div>
    `
    )
    .join("");

  return `
    <section class="trace-section">
      <div class="section-bar">
        <span class="section-title">${escHtml(title)}</span>
        ${cueText ? `<span class="cue-pill">${escHtml(cueText)}</span>` : ""}
      </div>
      <div class="trace-rows">${rowsHtml}</div>
    </section>
  `;
}

function buildTracingPageHtml(
  upper: string,
  studentName: string,
  nameMode: WorksheetNameMode
): string {
  const upperSpec = ALPHABET_GLYPHS[upper];
  const lowerSpec = ALPHABET_GLYPHS[upper.toLowerCase()];
  if (!upperSpec || !lowerSpec) return "";

  const upperCue = upperSpec.isMagicCGroup ? "Magic C ↺" : "";
  const lowerCue = lowerSpec.bdHint
    ? lowerSpec.bdHint
    : lowerSpec.isMagicCGroup
      ? "Magic c ↺"
      : "";

  return `
    <article class="sheet-page">
      ${buildSheetHeader(`알파벳 ${upper} ${upper.toLowerCase()}`, "획순 따라쓰기", studentName, nameMode)}
      <div class="trace-body">
        ${buildTracingSection(`대문자 ${upper}`, upperCue, upperSpec)}
        ${buildTracingSection(`소문자 ${upper.toLowerCase()}`, lowerCue, lowerSpec)}
      </div>
      <footer class="sheet-footer">
        <span>번호 순서대로 천천히 따라 써 보세요.</span>
        <span>BADA English Alphabet</span>
      </footer>
    </article>
  `;
}

function chunkMatchingGroups(letters: string[]): string[][] {
  if (letters.length <= 6) return [letters];
  const groups: string[][] = [];
  for (let i = 0; i < letters.length; i += 5) {
    groups.push(letters.slice(i, i + 5));
  }
  if (groups.length >= 2 && groups[groups.length - 1].length === 1) {
    const last = groups.pop()!;
    groups[groups.length - 1].push(...last);
  }
  return groups;
}

function buildMatchingPageHtml(
  group: string[],
  pageIdx: number,
  studentName: string,
  nameMode: WorksheetNameMode
): string {
  const shuffledLower = deterministicShuffle(
    group.map((ch) => ch.toLowerCase()),
    group.join("").charCodeAt(0) + pageIdx * 17
  );

  const rowsHtml = group
    .map((upper, idx) => {
      const lower = shuffledLower[idx];
      return `
        <div class="match-row">
          <div class="match-left">
            <span class="match-tile">${escHtml(upper)}</span>
            <span class="match-dot"></span>
          </div>
          <div class="match-space"></div>
          <div class="match-right">
            <span class="match-dot"></span>
            <span class="match-tile">${escHtml(lower)}</span>
          </div>
        </div>
      `;
    })
    .join("");

  return `
    <article class="sheet-page">
      ${buildSheetHeader(
        `대문자·소문자 연결하기 (${group[0]}–${group[group.length - 1]})`,
        "알파벳 짝꿍 찾기",
        studentName,
        nameMode
      )}
      <div class="match-body">${rowsHtml}</div>
      <footer class="sheet-footer">
        <span>같은 알파벳끼리 점과 점을 선으로 연결해 보세요.</span>
        <span>BADA English Alphabet</span>
      </footer>
    </article>
  `;
}

function renderSequencingSlotHtml(ch: string | null): string {
  const fontSize = ch && ch === ch.toLowerCase() ? 50 : 52;
  return `
    <div class="seq-slot ${ch ? "seq-slot-filled" : "seq-slot-blank"}">
      <svg viewBox="0 0 100 100" class="seq-guide-svg">
        <line x1="6" y1="${GUIDE_Y.top}" x2="94" y2="${GUIDE_Y.top}" stroke="#cbd5e1" stroke-width="1" />
        <line x1="6" y1="${GUIDE_Y.mid}" x2="94" y2="${GUIDE_Y.mid}" stroke="#f87171" stroke-width="1" stroke-dasharray="3 2.5" />
        <line x1="6" y1="${GUIDE_Y.base}" x2="94" y2="${GUIDE_Y.base}" stroke="#64748b" stroke-width="1.2" />
        <line x1="6" y1="${GUIDE_Y.desc}" x2="94" y2="${GUIDE_Y.desc}" stroke="#cbd5e1" stroke-width="0.9" stroke-dasharray="2 2" />
        ${
          ch
            ? `<text x="50" y="${GUIDE_Y.base}" text-anchor="middle" dominant-baseline="alphabetic" font-family="Andika, sans-serif" font-size="${fontSize}" font-weight="700" fill="#0f172a">${escHtml(ch)}</text>`
            : ""
        }
      </svg>
    </div>
  `;
}

function pickDeterministicBlankIndices(len: number, count: number, seed: number): Set<number> {
  const safeCount = Math.min(Math.max(1, count), Math.max(1, len - 1));
  const indices = Array.from({ length: len }, (_, i) => i);
  const shuffled = deterministicShuffle(indices, seed);
  return new Set(shuffled.slice(0, safeCount));
}

function buildRangeSequencingPageHtml(
  letters: string[],
  rangeLabel: string,
  studentName: string,
  nameMode: WorksheetNameMode
): string {
  const effectiveLetters = (() => {
    if (letters.length >= 3) return letters;
    const anchor = letters[0]?.charCodeAt(0) ?? 65;
    const start = Math.max(65, Math.min(86, anchor - 1));
    return Array.from({ length: 5 }, (_, i) => String.fromCharCode(start + i));
  })();
  const selectedSet = new Set(effectiveLetters);
  const refStrip = ALL_ALPHABET_LETTERS.map(
    (ch) =>
      `<span class="ref-chip ${selectedSet.has(ch) ? "ref-chip-on" : ""}">${escHtml(ch)}</span>`
  ).join("");
  const slotWrapClass = effectiveLetters.length > 7 ? "seq-row-slots seq-row-slots-grid" : "seq-row-slots";

  const upperRows = [1, 2, 3].map((blankTarget, rowIdx) => {
    const blanks = pickDeterministicBlankIndices(effectiveLetters.length, blankTarget, 31 + rowIdx * 13);
    return `
      <div class="seq-row-block">
        <div class="seq-row-label">${rowIdx + 1}단계 · 빈칸 채우기</div>
        <div class="${slotWrapClass}">
          ${effectiveLetters.map((ch, idx) => renderSequencingSlotHtml(blanks.has(idx) ? null : ch)).join("")}
        </div>
      </div>
    `;
  });

  const lowerBlanks = pickDeterministicBlankIndices(effectiveLetters.length, 2, 97);
  const lowerRow = `
    <div class="seq-row-block">
      <div class="seq-row-label">4단계 · 소문자 순서 채우기</div>
      <div class="${slotWrapClass}">
        ${effectiveLetters
          .map((ch, idx) => renderSequencingSlotHtml(lowerBlanks.has(idx) ? null : ch.toLowerCase()))
          .join("")}
      </div>
    </div>
  `;

  return `
    <article class="sheet-page">
      ${buildSheetHeader(
        `알파벳 순서 채우기 (${rangeLabel})`,
        "순서 익히기",
        studentName,
        nameMode
      )}
      <div class="seq-body">
        <div class="ref-strip">${refStrip}</div>
        ${upperRows.join("")}
        ${lowerRow}
      </div>
      <footer class="sheet-footer">
        <span>4선 안내선에 맞추어 빈칸의 알파벳을 순서대로 써 보세요.</span>
        <span>BADA English Alphabet</span>
      </footer>
    </article>
  `;
}

function buildFullAlphabetSequencingPagesHtml(
  studentName: string,
  nameMode: WorksheetNameMode
): string[] {
  const upperBlanks = new Set([1, 3, 6, 8, 11, 14, 17, 19, 22, 24]);
  const lowerBlanks = new Set([0, 2, 5, 7, 10, 13, 16, 20, 23, 25]);

  const buildPage = (isLower: boolean, blanks: Set<number>, seed: number): string => {
    const seq = isLower
      ? ALL_ALPHABET_LETTERS.map((ch) => ch.toLowerCase())
      : ALL_ALPHABET_LETTERS;
    const missingBank = deterministicShuffle(
      seq.filter((_, idx) => blanks.has(idx)),
      seed
    );

    const gridCells = seq
      .map((ch, idx) => {
        const isBlank = blanks.has(idx);
        return `
          <div class="az-cell">
            <span class="az-num">${idx + 1}</span>
            ${renderSequencingSlotHtml(isBlank ? null : ch)}
          </div>
        `;
      })
      .join("");

    const bankChips = missingBank
      .map((ch) => `<span class="bank-chip">${escHtml(ch)}</span>`)
      .join("");

    return `
      <article class="sheet-page">
        ${buildSheetHeader(
          `전체 A–Z 순서 채우기 (${isLower ? "소문자" : "대문자"})`,
          "순서 채우기",
          studentName,
          nameMode
        )}
        <div class="az-body">
          <div class="az-grid">${gridCells}</div>
          <div class="bank-box">
            <div class="bank-title">들어갈 알파벳 보기</div>
            <div class="bank-chips">${bankChips}</div>
          </div>
        </div>
        <footer class="sheet-footer">
          <span>보기에서 알맞은 알파벳을 골라 번호 순서대로 채워 보세요.</span>
          <span>BADA English Alphabet</span>
        </footer>
      </article>
    `;
  };

  return [buildPage(false, upperBlanks, 103), buildPage(true, lowerBlanks, 211)];
}

function wrapAlphabetPrintDocument(
  docTitle: string,
  pagesHtml: string,
  totalPages: number
): string {
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<title>${escHtml(docTitle)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Andika:wght@400;700&family=Noto+Sans+KR:wght@500;700;800&display=swap" rel="stylesheet">
<style>
  @page { size: A4 portrait; margin: 7mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body {
    margin: 0;
    padding: 0;
    font-family: "Noto Sans KR", "Malgun Gothic", sans-serif;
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
    border-bottom: 2.2px solid #0284c7;
    flex-shrink: 0;
  }
  .sheet-brand { font-size: 15px; font-weight: 800; color: #0f172a; }
  .sheet-sub { font-size: 11px; font-weight: 700; color: #0369a1; margin-top: 2px; }
  .sheet-meta { display: flex; gap: 12px; font-size: 11.5px; color: #334155; font-weight: 600; }
  .sheet-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-top: 5px;
    border-top: 1px solid #e2e8f0;
    font-size: 10px;
    font-weight: 700;
    color: #64748b;
    flex-shrink: 0;
  }

  /* Tracing page */
  .trace-body {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: space-evenly;
    gap: 4mm;
    padding: 2mm 0;
  }
  .trace-section { display: flex; flex-direction: column; gap: 2mm; }
  .section-bar { display: flex; align-items: center; justify-content: space-between; }
  .section-title { font-size: 13px; font-weight: 800; color: #0f172a; }
  .cue-pill {
    font-size: 11px;
    font-weight: 800;
    color: #c2410c;
    background: #fff7ed;
    border: 1px solid #fed7aa;
    border-radius: 999px;
    padding: 1.5px 9px;
  }
  .trace-rows { display: flex; flex-direction: column; gap: 2.5mm; }
  .trace-row { display: grid; grid-template-columns: repeat(5, 1fr); gap: 2.5mm; }
  .trace-cell {
    height: 30mm;
    border: 1.2px solid #e5dcc9;
    border-radius: 7px;
    background: #fdfaf2;
    overflow: hidden;
  }
  .glyph-svg { width: 100%; height: 100%; display: block; }

  /* Matching page */
  .match-body {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: space-evenly;
    padding: 6mm 8mm;
  }
  .match-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .match-left, .match-right {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .match-tile {
    width: 28mm;
    height: 28mm;
    border-radius: 14px;
    border: 2px solid #e5dcc9;
    background: #fdfaf2;
    font-family: "Andika", sans-serif;
    font-size: 38px;
    font-weight: 700;
    color: #0f172a;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .match-dot {
    width: 11px;
    height: 11px;
    border-radius: 999px;
    border: 2.2px solid #0284c7;
    background: #ffffff;
  }
  .match-space { flex: 1; }

  /* Sequencing pages */
  .seq-body {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: space-evenly;
    padding: 2mm 0;
  }
  .ref-strip {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 3px;
    padding: 5px 6px;
    border-radius: 8px;
    background: #f8fafc;
    border: 1px solid #e2e8f0;
  }
  .ref-chip {
    width: 19px;
    height: 21px;
    border-radius: 5px;
    font-family: "Andika", sans-serif;
    font-size: 11px;
    font-weight: 700;
    color: #94a3b8;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .ref-chip-on {
    background: #e0f2fe;
    color: #0369a1;
    border: 1px solid #bae6fd;
  }
  .seq-row-block { display: flex; flex-direction: column; gap: 5px; }
  .seq-row-label { font-size: 11.5px; font-weight: 800; color: #334155; }
  .seq-row-slots { display: flex; flex-wrap: nowrap; gap: 6px; }
  .seq-row-slots-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; }
  .seq-slot {
    position: relative;
    flex: 1;
    height: 29mm;
    border: 1.4px solid #e5dcc9;
    border-radius: 8px;
    background: #fdfaf2;
    overflow: hidden;
  }
  .seq-slot-blank { background: #ffffff; border-style: dashed; border-color: #94a3b8; }
  .seq-guide-svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .seq-letter {
    position: relative;
    z-index: 2;
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: "Andika", sans-serif;
    font-size: 36px;
    font-weight: 700;
    color: #0f172a;
    padding-bottom: 3px;
  }

  /* Full 26-letter sequencing */
  .az-body {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    padding: 3mm 0;
    gap: 14px;
  }
  .az-grid {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: 3mm;
  }
  .az-cell { display: flex; flex-direction: column; gap: 2px; }
  .az-num { font-size: 9px; font-weight: 800; color: #64748b; text-align: center; }
  .az-cell .seq-slot { height: 32mm; }
  .az-cell .seq-letter { font-size: 28px; }
  .bank-box {
    border: 1.5px solid #e5dcc9;
    border-radius: 10px;
    background: #fdfaf2;
    padding: 6px 10px;
  }
  .bank-title { font-size: 11px; font-weight: 800; color: #475569; margin-bottom: 5px; }
  .bank-chips { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; }
  .bank-chip {
    min-width: 28px;
    height: 28px;
    padding: 0 8px;
    border-radius: 7px;
    border: 1.2px solid #cbd5e1;
    background: #ffffff;
    font-family: "Andika", sans-serif;
    font-size: 17px;
    font-weight: 700;
    color: #0f172a;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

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
    <span>BADA 알파벳 학습지 미리보기 (총 ${totalPages}페이지 · A4 세로 인쇄 또는 PDF 저장)</span>
    <button type="button" class="print-btn" onclick="window.print()">인쇄 / PDF 저장</button>
  </div>
  ${pagesHtml}
  <script>
    async function readyAndPrint() {
      try {
        if (document.fonts && document.fonts.ready) {
          await document.fonts.ready;
        }
      } catch (e) {}
      setTimeout(function () { window.print(); }, 220);
    }
    window.addEventListener('load', function () { void readyAndPrint(); });
  </script>
</body>
</html>`;
}

export const ALPHABET_DAILY_BLOCK_CSS = `
  .ab-daily-wrap { display: flex; flex-direction: column; gap: 10px; }
  .ab-daily-card {
    border: 1.6px solid #e5dcc9;
    border-radius: 12px;
    background: #fdfaf2;
    padding: 8px 10px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .ab-daily-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .ab-daily-title { font-family: "Fredoka", "Jua", sans-serif; font-size: 15px; font-weight: 700; color: #0f172a; }
  .ab-daily-cue {
    font-size: 11px;
    font-weight: 800;
    color: #c2410c;
    background: #fff7ed;
    border: 1px solid #fed7aa;
    border-radius: 999px;
    padding: 1.5px 9px;
  }
  .ab-daily-row { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; }
  .ab-daily-cell {
    aspect-ratio: 1 / 1;
    border: 1.2px solid #e5dcc9;
    border-radius: 8px;
    background: #ffffff;
    overflow: hidden;
  }
  .ab-daily-cell .glyph-svg { width: 100%; height: 100%; display: block; }
  .ab-daily-quiz {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .ab-mini-panel {
    border: 1.4px solid #cbd5e1;
    border-radius: 10px;
    background: #ffffff;
    padding: 7px 10px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .ab-mini-lbl { font-size: 11.5px; font-weight: 800; color: #0369a1; }
  .ab-pair-row { display: flex; align-items: center; justify-content: space-between; font-family: "Andika", sans-serif; font-size: 17px; font-weight: 700; }
  .ab-seq-strip { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }
  .ab-seq-pill {
    min-width: 28px;
    height: 28px;
    border-radius: 7px;
    border: 1.4px solid #e5dcc9;
    background: #fdfaf2;
    font-family: "Andika", sans-serif;
    font-size: 16px;
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0 5px;
  }
  .ab-seq-pill.is-blank { background: #ffffff; border-style: dashed; border-color: #64748b; color: transparent; }
`;

export function renderAlphabetDailyBlockHtml(
  letters: string[],
  seed: number
): { html: string; answerText: string } {
  const clean = letters
    .map((ch) => String(ch || "").trim().slice(0, 1).toUpperCase())
    .filter((ch) => /^[A-Z]$/.test(ch))
    .slice(0, 2);
  const activeLetters = clean.length > 0 ? clean : ["A"];

  const traceBlocks = activeLetters
    .map((upper) => {
      const uSpec = ALPHABET_GLYPHS[upper];
      const lSpec = ALPHABET_GLYPHS[upper.toLowerCase()];
      if (!uSpec || !lSpec) return "";
      const cue = lSpec.bdHint
        ? lSpec.bdHint
        : uSpec.isMagicCGroup || lSpec.isMagicCGroup
          ? "Magic C"
          : `${upper}${upper.toLowerCase()} 획순`;
      const cells = [
        renderGlyphBoxSvg(uSpec, "model"),
        renderGlyphBoxSvg(uSpec, "trace"),
        renderGlyphBoxSvg(uSpec, "blank"),
        renderGlyphBoxSvg(lSpec, "model"),
        renderGlyphBoxSvg(lSpec, "trace"),
        renderGlyphBoxSvg(lSpec, "blank")
      ]
        .map((svg) => `<div class="ab-daily-cell">${svg}</div>`)
        .join("");
      return `
        <div class="ab-daily-card">
          <div class="ab-daily-head">
            <span class="ab-daily-title">${escHtml(upper)} ${escHtml(upper.toLowerCase())} 따라쓰기</span>
            <span class="ab-daily-cue">${escHtml(cue)}</span>
          </div>
          <div class="ab-daily-row">${cells}</div>
        </div>
      `;
    })
    .join("");

  // Mini matching + sequence check around the day's letter
  const anchorCode = activeLetters[0].charCodeAt(0);
  const seqStart = Math.max(65, Math.min(86, anchorCode - 1));
  const seqLetters = Array.from({ length: 5 }, (_, i) => String.fromCharCode(seqStart + i));
  const blankIdx = (seed % 3) + 1;
  const seqAnswer = seqLetters[blankIdx];

  const pairPool = Array.from(new Set([
    ...activeLetters,
    seqLetters[0],
    seqLetters[seqLetters.length - 1]
  ])).slice(0, 4);
  const lowerShuffled = deterministicShuffle(
    pairPool.map((c) => c.toLowerCase()),
    seed + 31
  );

  const html = `
    <div class="ab-daily-wrap">
      ${traceBlocks}
      <div class="ab-daily-quiz">
        <div class="ab-mini-panel">
          <div class="ab-mini-lbl">대문자 · 소문자 선으로 잇기</div>
          ${pairPool
            .map(
              (u, i) => `
              <div class="ab-pair-row">
                <span>${escHtml(u)}</span>
                <span style="flex:1;margin:0 12px;display:flex;align-items:center;justify-content:space-between;color:#64748b;font-size:13px;"><span>○</span><span>○</span></span>
                <span>${escHtml(lowerShuffled[i] || u.toLowerCase())}</span>
              </div>`
            )
            .join("")}
        </div>
        <div class="ab-mini-panel">
          <div class="ab-mini-lbl">빈칸에 알맞은 알파벳 쓰기</div>
          <div class="ab-seq-strip">
            ${seqLetters
              .map((ch, idx) =>
                idx === blankIdx
                  ? `<span class="ab-seq-pill is-blank">?</span>`
                  : `<span class="ab-seq-pill">${escHtml(ch)}</span>`
              )
              .join("")}
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:4px;">
            <div style="height:36px;border:1.4px dashed #94a3b8;border-radius:8px;background:#fdfaf2;padding:2px 6px;font-size:10px;color:#64748b;">대문자</div>
            <div style="height:36px;border:1.4px dashed #94a3b8;border-radius:8px;background:#fdfaf2;padding:2px 6px;font-size:10px;color:#64748b;">소문자</div>
          </div>
        </div>
      </div>
    </div>
  `;

  return {
    html,
    answerText: `알파벳 순서 빈칸: ${seqAnswer} (${seqAnswer.toLowerCase()})`
  };
}

export function buildAlphabetWorksheetHtml(options: PrintAlphabetWorksheetOptions): string {
  const letters = Array.from(
    new Set(
      (options.letters || [])
        .map((ch) => String(ch || "").trim().slice(0, 1).toUpperCase())
        .filter((ch) => /^[A-Z]$/.test(ch))
    )
  ).sort((a, b) => a.charCodeAt(0) - b.charCodeAt(0));

  const safeLetters = letters.length > 0 ? letters : ["A", "B", "C", "D", "E"];
  const studentName = String(options.studentName || "");
  const nameMode: WorksheetNameMode = options.nameMode || "blank";

  const pages: string[] = [];

  if (options.includeTracing) {
    for (const upper of safeLetters) {
      const p = buildTracingPageHtml(upper, studentName, nameMode);
      if (p) pages.push(p);
    }
  }

  if (options.includeMatching) {
    const groups = chunkMatchingGroups(safeLetters);
    groups.forEach((group, idx) => {
      pages.push(buildMatchingPageHtml(group, idx, studentName, nameMode));
    });
  }

  if (options.includeSequencing) {
    if (safeLetters.length === 26) {
      pages.push(...buildFullAlphabetSequencingPagesHtml(studentName, nameMode));
    } else {
      pages.push(
        buildRangeSequencingPageHtml(safeLetters, options.rangeLabel || "선택 알파벳", studentName, nameMode)
      );
    }
  }

  return wrapAlphabetPrintDocument(
    `BADA 알파벳 학습지 · ${options.rangeLabel || "A–Z"}`,
    pages.join("\n"),
    pages.length
  );
}

export function printAlphabetWorksheetHtml(options: PrintAlphabetWorksheetOptions): void {
  const html = buildAlphabetWorksheetHtml(options);
  const win =
    options.preOpenedWindow || window.open("", "_blank", "width=1060,height=920");
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}
