import QRCode from "qrcode";
import {
  getCalendarMonthKit,
  LIFE_BASICS_CALENDAR_MONTHS,
  type CalendarKitCard,
  type CalendarMonthKit
} from "../../data/lifeBasicsCalendarKit";
import { renderClockHandsCutoutSvg } from "./lifeBasicsKitArt";
import { escHtml } from "./worksheetRuledSvg";

export type LifeBasicsCalendarBoardMode = "both" | "guided" | "challenge";
export type LifeBasicsCalendarPaperSize = "B3" | "A3" | "A4";
export type LifeBasicsCalendarKitVariant = "velcro" | "poster";

export interface PrintLifeBasicsCalendarOptions {
  months: number[];
  boardMode: LifeBasicsCalendarBoardMode;
  kitVariant?: LifeBasicsCalendarKitVariant;
  paperSize?: LifeBasicsCalendarPaperSize;
  includeCutoutCards: boolean;
  packCutoutSheets?: boolean;
  includeQrAudio: boolean;
  includeCoverAndGuide?: boolean;
  academyName?: string;
  assetOrigin?: string;
  preOpenedWindow?: Window | null;
}

/**
 * Shared physical mm size tokens on B3 native canvas (364 × 515mm, printable 340 × 491mm).
 * Used identically on BOTH board slots (.slot-<token>) AND scissor-cut cards (.cut-<token>),
 * guaranteeing 1:1 physical fit at B3 (100%), A3 (81.4%), and A4 (57.6%).
 *
 * ALL word cards share ONE uniform giant font size (23pt bold) with clean line wrapping so
 * text fills each card boldly without ever overflowing or shrinking unevenly.
 */
export type CardSizeToken =
  | "chip-sq"   // 22mm × 22mm   (punctuation sentence stamps . ? ! , ' — 32pt)
  | "chip-sm"   // 44mm × 19mm   (M1 dates/months/days, M9 directions & compass, M12 symbols & digits)
  | "card-sm"   // 56mm × 19mm   (M5 senses, M7 numbers/ordinals, M8 time-of-day)
  | "card-md"   // 72mm × 22mm   (M3 colors/shapes, M4 seasons/weather, M6/M11 opposites, M8 spoken times, M9 positions, M12 money)
  | "card-body" // 82mm × 20mm   (M5 singular body parts)
  | "card-lg"   // 96mm × 26mm   (M2 feelings, M12 equations)
  | "card-xl";  // 116mm × 28mm  (M10 classroom & manner full sentences + speech bubbles)

export const CARD_SIZE_MM: Record<CardSizeToken, { w: number; h: number; label: string }> = {
  "chip-sq": { w: 22, h: 22, label: "22×22mm" },
  "chip-sm": { w: 44, h: 19, label: "44×19mm" },
  "card-sm": { w: 56, h: 19, label: "56×19mm" },
  "card-md": { w: 72, h: 22, label: "72×22mm" },
  "card-body": { w: 82, h: 20, label: "82×20mm" },
  "card-lg": { w: 96, h: 26, label: "96×26mm" },
  "card-xl": { w: 116, h: 28, label: "116×28mm" }
};

const PAPER_SPECS: Record<
  LifeBasicsCalendarPaperSize,
  { pageCss: string; marginMm: number; zoom: number; labelKr: string }
> = {
  B3: { pageCss: "364mm 515mm", marginMm: 12, zoom: 1, labelKr: "B3 벽걸이" },
  A3: { pageCss: "A3 portrait", marginMm: 10, zoom: 0.814, labelKr: "A3 학원 복합기" },
  A4: { pageCss: "A4 portrait", marginMm: 7, zoom: 0.576, labelKr: "A4 가정용" }
};

function getSectionSizeToken(monthNum: number, sectionIdx: number): CardSizeToken {
  switch (monthNum) {
    case 1: return "chip-sm";
    case 2: return "card-lg";
    case 3: return "card-md";
    case 4: return "card-md";
    case 5: return sectionIdx === 0 ? "card-sm" : "card-body";
    case 6: return "card-md";
    case 7: return "card-sm";
    case 8: return sectionIdx === 0 ? "card-md" : "card-sm";
    case 9: return sectionIdx === 0 ? "card-md" : "chip-sm";
    case 10: return "card-xl";
    case 11: return sectionIdx === 2 ? "chip-sq" : "card-md";
    case 12:
      if (sectionIdx === 0 || sectionIdx === 3) return "chip-sm";
      if (sectionIdx === 2) return "card-md";
      return "card-lg";
    default: return "card-md";
  }
}

function getSentenceSlotToken(monthNum: number, slotLabel: string): CardSizeToken {
  if (monthNum === 1) return "chip-sm";
  if (monthNum === 2) return "card-lg";
  if (monthNum === 5) return "card-body";
  if (monthNum === 8) return "card-sm";
  return "card-md";
}

function escCardHtml(text: string): string {
  return escHtml(text).replace(/\n/g, "<br/>");
}

// Muted warm picture-book editorial palette (no neon, no fluorescent, no purple/violet/indigo)
interface MonthPalette {
  ink: string;
  wash: string;
  line: string;
}

const MONTH_PALETTES: Record<number, MonthPalette> = {
  1: { ink: "#3b6982", wash: "rgba(59, 105, 130, 0.10)", line: "rgba(59, 105, 130, 0.28)" },
  2: { ink: "#9e7835", wash: "rgba(158, 120, 53, 0.10)", line: "rgba(158, 120, 53, 0.28)" },
  3: { ink: "#a95c68", wash: "rgba(169, 92, 104, 0.10)", line: "rgba(169, 92, 104, 0.28)" },
  4: { ink: "#51785d", wash: "rgba(81, 120, 93, 0.10)", line: "rgba(81, 120, 93, 0.28)" },
  5: { ink: "#3d7673", wash: "rgba(61, 118, 115, 0.10)", line: "rgba(61, 118, 115, 0.28)" },
  6: { ink: "#b5654d", wash: "rgba(181, 101, 77, 0.10)", line: "rgba(181, 101, 77, 0.28)" },
  7: { ink: "#3b6982", wash: "rgba(59, 105, 130, 0.10)", line: "rgba(59, 105, 130, 0.28)" },
  8: { ink: "#9e7835", wash: "rgba(158, 120, 53, 0.10)", line: "rgba(158, 120, 53, 0.28)" },
  9: { ink: "#51785d", wash: "rgba(81, 120, 93, 0.10)", line: "rgba(81, 120, 93, 0.28)" },
  10: { ink: "#b5654d", wash: "rgba(181, 101, 77, 0.10)", line: "rgba(181, 101, 77, 0.28)" },
  11: { ink: "#a95c68", wash: "rgba(169, 92, 104, 0.10)", line: "rgba(169, 92, 104, 0.28)" },
  12: { ink: "#3d7673", wash: "rgba(61, 118, 115, 0.10)", line: "rgba(61, 118, 115, 0.28)" }
};

function getPalette(monthNum: number): MonthPalette {
  return MONTH_PALETTES[monthNum] || MONTH_PALETTES[1];
}

function kitImg(assetOrigin: string, file: string): string {
  return `${escHtml(assetOrigin)}/assets/life-kit/${escHtml(file)}`;
}

function vocabImg(assetOrigin: string, word: string): string {
  const key = word.trim().toLowerCase();
  if (key === "difficult") return kitImg(assetOrigin, "opp-difficult.png");
  if (key === "dangerous") return kitImg(assetOrigin, "opp-dangerous.png");
  return `${escHtml(assetOrigin)}/vocab-images/vb_${escHtml(key)}.webp`;
}

function renderSpiralHoles(): string {
  return `<div class="spiral-bar" aria-hidden="true">${Array.from({ length: 10 })
    .map(() => `<span class="spiral-hole"></span>`)
    .join("")}</div>`;
}

function renderBoardHeader(
  kit: CalendarMonthKit,
  qrSvg: string,
  includeQrAudio: boolean,
  assetOrigin: string
): string {
  const pal = getPalette(kit.monthNum);
  const popoUrl = `${assetOrigin}/assets/popo-3d.jpg`;

  return `
    <header class="board-header" style="border-bottom-color:${pal.line};">
      <div class="header-left">
        <img src="${escHtml(popoUrl)}" alt="포포" class="popo-mini" />
        <div class="header-text">
          <div class="header-kicker-row">
            <span class="header-month" style="color:${pal.ink};">MONTH ${String(kit.monthNum).padStart(2, "0")}</span>
          </div>
          <h2 class="board-title">${escHtml(kit.titleKr)} <span class="board-title-en">${escHtml(kit.titleEn)}</span></h2>
          <p class="header-routine">
            <strong style="color:${pal.ink};">${escHtml(kit.dailyRoutineEn)}</strong>
            <span class="header-routine-kr">${escHtml(kit.dailyRoutineKr)}</span>
          </p>
        </div>
      </div>
      ${includeQrAudio && qrSvg
      ? `<div class="qr-mini"><div class="qr-svg-wrap">${qrSvg}</div><span class="qr-label">듣기 QR</span></div>`
      : ""
    }
    </header>
  `;
}

function renderSentenceStrip(kit: CalendarMonthKit): string {
  if (!kit.sentenceFrame) return "";
  const pal = getPalette(kit.monthNum);
  return `
    <div class="sentence-strip" style="background:${pal.wash};border-bottom-color:${pal.line};">
      <span class="sentence-label" style="color:${pal.ink};">${escHtml(kit.sentenceFrame.labelKr)}</span>
      <div class="sentence-slots">
        ${kit.sentenceFrame.slots
      .map((sl) => {
        if (!sl.includes("카드")) return `<span class="slot-word">${escHtml(sl)}</span>`;
        const tok = getSentenceSlotToken(kit.monthNum, sl);
        return `<span class="slot-box slot-${tok} sentence-blank">${escHtml(sl)}</span>`;
      })
      .join("")}
      </div>
    </div>
  `;
}

function renderSlotBox(en: string, isChallenge: boolean, token: CardSizeToken, isPoster = false): string {
  if (isPoster) {
    return `<div class="poster-word poster-${token}"><span class="poster-en">${escCardHtml(en)}</span></div>`;
  }
  if (isChallenge) {
    return `<div class="slot-box slot-${token} challenge-slot"><span class="velcro-dot"></span></div>`;
  }
  return `<div class="slot-box slot-${token} guided-slot-box"><span class="card-en-guide">${escCardHtml(en)}</span></div>`;
}

// =============================================================================
// MONTH-SPECIFIC B3 EDITORIAL AI-ART BOARD RENDERERS
// =============================================================================

function renderMonth1Calendar(kit: CalendarMonthKit, isChallenge: boolean, assetOrigin: string, isPoster = false): string {
  const days = kit.sections[0]?.cards || [];
  const months = kit.sections[1]?.cards || [];
  const keyOrdinalSet = new Set([1, 2, 3, 5, 10, 15, 20, 25, 31]);
  const ordinalWordMap: Record<number, string> = {
    1: "1st", 2: "2nd", 3: "3rd", 5: "5th", 10: "10th",
    15: "15th", 20: "20th", 25: "25th", 31: "31st"
  };

  const seasonStrips = [
    { label: "Spring", items: months.slice(2, 5), tint: "rgba(181, 101, 77, 0.08)", ink: "#9a5043" },
    { label: "Summer", items: months.slice(5, 8), tint: "rgba(59, 105, 130, 0.08)", ink: "#346078" },
    { label: "Fall", items: months.slice(8, 11), tint: "rgba(158, 120, 53, 0.09)", ink: "#826229" },
    { label: "Winter", items: [months[11], months[0], months[1]].filter(Boolean), tint: "rgba(88, 104, 118, 0.08)", ink: "#4b5d6c" }
  ];

  const seasonHtml = seasonStrips
    .map(
      (g) => `
      <div class="m1-season-strip" style="background:${g.tint};">
        <span class="m1-season-name" style="color:${g.ink};">${g.label}</span>
        <div class="m1-season-months">
          ${g.items
          .map(
            (m) => `
              <div class="m1-mon-item">
                <span class="m1-mon-kr">${escHtml(m.kr)}</span>
                ${renderSlotBox(m.en, isChallenge, "chip-sm", isPoster)}
              </div>
            `
          )
          .join("")}
        </div>
      </div>
    `
    )
    .join("");

  const dayHeaders = days
    .map((d, i) => {
      const cls = i === 0 ? "sun" : i === 6 ? "sat" : "";
      return `
        <div class="m1-day-head ${cls}">
          <span class="m1-day-kr">${escHtml(d.kr.replace("요일", ""))}</span>
          ${renderSlotBox(d.subEn || d.en, isChallenge, "chip-sm", isPoster)}
        </div>
      `;
    })
    .join("");

  const cells: string[] = [`<div class="m1-cell empty"></div>`];
  for (let d = 1; d <= 31; d += 1) {
    const col = d % 7;
    const isSun = col === 0;
    const isSat = col === 6;
    const isKey = keyOrdinalSet.has(d);
    cells.push(`
      <div class="m1-cell ${isSun ? "sun" : isSat ? "sat" : ""} ${isKey ? "key" : ""}">
        <span class="m1-num">${d}</span>
        ${isKey
        ? renderSlotBox(ordinalWordMap[d], isChallenge, "chip-sm", isPoster)
        : `<span class="m1-spacer"></span>`
      }
      </div>
    `);
  }

  return `
    <div class="m1-wrap">
      <div class="m1-top-split">
        <div class="m1-banner-wrap">
          <img src="${kitImg(assetOrigin, "m1-seasons-banner.png")}" alt="사계절 풍경과 포포" class="m1-banner-img" />
        </div>
        <div class="m1-seasons-col">${seasonHtml}</div>
      </div>
      <div class="m1-cal-sheet">
        <div class="m1-cal-row">${dayHeaders}</div>
        <div class="m1-cal-row m1-cal-body">${cells.join("")}</div>
      </div>
    </div>
  `;
}

function renderMonth2Feelings(kit: CalendarMonthKit, isChallenge: boolean, assetOrigin: string, isPoster = false): string {
  const cards = kit.sections[0]?.cards || [];
  return `
    <div class="m2-grid">
      ${cards
      .map((c) => {
        const feelId = c.id.replace(/^m2_feel_/, "");
        return `
            <div class="m2-item">
              <img src="${kitImg(assetOrigin, `feel-${feelId}.png`)}" alt="${escHtml(c.kr)}" class="m2-img" />
              <div class="ed-kr-lg">${escHtml(c.kr)}</div>
              ${renderSlotBox(c.en, isChallenge, "card-lg", isPoster)}
            </div>
          `;
      })
      .join("")}
    </div>
  `;
}

function renderMonth3ColorsShapes(kit: CalendarMonthKit, isChallenge: boolean, assetOrigin: string, isPoster = false): string {
  const colors = kit.sections[0]?.cards || [];
  const shapes = kit.sections[1]?.cards || [];
  const byId = new Map(colors.map((c) => [c.id.replace(/^m3_color_/, ""), c]));

  const colorSlot = (id: string) => {
    const c = byId.get(id);
    if (!c) return "";
    return `
      <div class="m3-c-item">
        <div class="m3-c-label">
          <span class="m3-dot" style="background:${c.colorHex};${c.colorLight ? "border:1px solid #9c9284;" : ""}"></span>
          <span class="ed-kr">${escHtml(c.kr)}</span>
        </div>
        ${renderSlotBox(c.en, isChallenge, "card-md", isPoster)}
      </div>
    `;
  };

  return `
    <div class="m3-wrap">
      <div class="ed-sec-title">포포의 나무 물감 팔레트 · Colors</div>
      <div class="m3-palette-orbit">
        <div class="m3-orbit-top">
          ${colorSlot("red")}
          ${colorSlot("orange")}
          ${colorSlot("yellow")}
        </div>
        <div class="m3-orbit-mid">
          <div class="m3-orbit-side left">
            ${colorSlot("white")}
            ${colorSlot("gray")}
          </div>
          <div class="m3-palette-center">
            <img src="${kitImg(assetOrigin, "m3-wooden-palette.png")}" alt="나무 물감 팔레트와 포포" class="m3-palette-img" />
          </div>
          <div class="m3-orbit-side right">
            ${colorSlot("green")}
            ${colorSlot("blue")}
            ${colorSlot("navy")}
          </div>
        </div>
        <div class="m3-orbit-bot">
          ${colorSlot("black")}
          ${colorSlot("brown")}
          ${colorSlot("pink")}
        </div>
      </div>

      <div class="ed-hairline-divider"></div>
      <div class="ed-sec-title">원목 모양 블록 · Shapes</div>
      <div class="m3-shapes-grid">
        ${shapes
      .map(
        (s) => `
            <div class="m3-shape-item">
              <img src="${kitImg(assetOrigin, `shape-${s.shapeKey}.png`)}" alt="${escHtml(s.kr)}" class="m3-shape-img" />
              <div class="ed-kr">${escHtml(s.kr)}</div>
              ${renderSlotBox(s.en, isChallenge, "card-md", isPoster)}
            </div>
          `
      )
      .join("")}
      </div>
    </div>
  `;
}

function renderMonth4SeasonsWeather(kit: CalendarMonthKit, isChallenge: boolean, assetOrigin: string, isPoster = false): string {
  const seasons = kit.sections[0]?.cards || [];
  const weathers = kit.sections[1]?.cards || [];
  return `
    <div class="m4-wrap">
      <div class="ed-sec-title">포포와 함께 만나는 사계절 · Seasons</div>
      <div class="m4-seasons-grid">
        ${seasons
      .map((s) => {
        const sid = s.id.replace(/^m4_season_/, "");
        return `
              <div class="m4-season-item">
                <img src="${kitImg(assetOrigin, `season-${sid}.png`)}" alt="${escHtml(s.kr)}" class="m4-season-img" />
                <div class="m4-season-caption">
                  <span class="ed-kr-lg">${escHtml(s.kr)}</span>
                  <span class="m4-months">${escHtml(s.subEn || "")}</span>
                </div>
                ${renderSlotBox(s.en, isChallenge, "card-md", isPoster)}
              </div>
            `;
      })
      .join("")}
      </div>

      <div class="ed-hairline-divider"></div>
      <div class="ed-sec-title">오늘의 날씨 · Weather</div>
      <div class="m4-weather-grid">
        ${weathers
      .map(
        (w) => `
            <div class="m4-weather-item">
              <img src="${kitImg(assetOrigin, `weather-${w.weatherId}.png`)}" alt="${escHtml(w.kr)}" class="m4-weather-img" />
              <div class="ed-kr-lg">${escHtml(w.kr)}</div>
              ${renderSlotBox(w.en, isChallenge, "card-md", isPoster)}
            </div>
          `
      )
      .join("")}
      </div>
    </div>
  `;
}

function renderMonth5BodySenses(kit: CalendarMonthKit, isChallenge: boolean, assetOrigin: string, isPoster = false): string {
  const senses = kit.sections[0]?.cards || [];
  const body = kit.sections[1]?.cards || [];
  const byId = new Map(body.map((b) => [b.id.replace(/^m5_body_/, ""), b]));

  // Exact singular anatomical callouts scaled to B3 stage (320mm × 220mm)
  // Child img: left 89mm, top 4mm, width 142mm, height 212mm (exact 669:1000 ratio, 0% crop)
  const callouts: Array<{
    id: string;
    side: "left" | "right";
    topMm: number;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  }> = [
      { id: "head", side: "left", topMm: 8, x1: 83.0, y1: 21.0, x2: 147.2, y2: 25.2 },
      { id: "eye", side: "left", topMm: 43, x1: 83.0, y1: 56.0, x2: 154.3, y2: 49.6 },
      { id: "mouth", side: "left", topMm: 80, x1: 83.0, y1: 93.0, x2: 160.0, y2: 62.3 },
      { id: "hand", side: "left", topMm: 124, x1: 83.0, y1: 137.0, x2: 110.3, y2: 124.8 },
      { id: "foot", side: "left", topMm: 180, x1: 83.0, y1: 193.0, x2: 145.8, y2: 196.9 },
      { id: "ear", side: "right", topMm: 22, x1: 237.0, y1: 35.0, x2: 189.3, y2: 53.4 },
      { id: "nose", side: "right", topMm: 57, x1: 237.0, y1: 70.0, x2: 166.2, y2: 56.2 },
      { id: "arm", side: "right", topMm: 95, x1: 237.0, y1: 108.0, x2: 195.5, y2: 103.0 },
      { id: "leg", side: "right", topMm: 134, x1: 237.0, y1: 147.0, x2: 180.4, y2: 147.1 },
      { id: "knee", side: "right", topMm: 173, x1: 237.0, y1: 186.0, x2: 178.6, y2: 166.6 }
    ];

  const senseOrgans: Record<string, { kr: string; en: string }> = {
    see: { kr: "눈", en: "eye" },
    hear: { kr: "귀", en: "ear" },
    smell: { kr: "코", en: "nose" },
    taste: { kr: "혀", en: "tongue" },
    touch: { kr: "손", en: "hand" }
  };

  const leaderSvg = `
    <svg class="m5-leader-svg" viewBox="0 0 320 220" preserveAspectRatio="none" aria-hidden="true">
      ${callouts
      .map(
        (pt) => `
          <line x1="${pt.x1}" y1="${pt.y1}" x2="${pt.x2}" y2="${pt.y2}" stroke="#3d7673" stroke-width="0.9" stroke-dasharray="2.4 1.8" />
          <circle cx="${pt.x1}" cy="${pt.y1}" r="1.5" fill="#3d7673" />
          <circle cx="${pt.x2}" cy="${pt.y2}" r="2.3" fill="#fffdf8" stroke="#3d7673" stroke-width="0.95" />
        `
      )
      .join("")}
    </svg>
  `;

  const labelsHtml = callouts
    .map((pt) => {
      const item = byId.get(pt.id);
      if (!item) return "";
      const leftPos = pt.side === "left" ? "0mm" : "238mm";
      return `
        <div class="m5-abs-label ${pt.side}" style="left:${leftPos};top:${pt.topMm}mm;">
          <span class="ed-kr">${escHtml(item.kr)}</span>
          ${renderSlotBox(item.en, isChallenge, "card-body", isPoster)}
        </div>
      `;
    })
    .join("");

  return `
    <div class="m5-wrap">
      <div class="m5-stage">
        <img src="${kitImg(assetOrigin, "m5-child-fullbody.png")}" alt="어린이 전신과 포포 인형" class="m5-child-img" />
        ${leaderSvg}
        ${labelsHtml}
      </div>

      <div class="m5-senses-band">
        <div class="ed-sec-title" style="margin-bottom:6px;">다섯 가지 감각 · Five Senses</div>
        <div class="m5-senses-grid">
          ${senses
      .map((s) => {
        const sid = s.id.replace(/^m5_sense_/, "");
        const organ = senseOrgans[sid] || { kr: "", en: "" };
        const verbKr = s.kr.split(" (")[0];
        return `
                <div class="m5-sense-item">
                  <img src="${vocabImg(assetOrigin, sid)}" alt="${escHtml(s.kr)}" class="m5-sense-img" />
                  <span class="m5-sense-pair"><strong>${escHtml(organ.kr)}</strong> · ${escHtml(verbKr)}</span>
                  <span class="m5-sense-en-hint">with my ${escHtml(organ.en)}</span>
                  ${renderSlotBox(s.en, isChallenge, "card-sm", isPoster)}
                </div>
              `;
      })
      .join("")}
        </div>
      </div>
    </div>
  `;
}

function renderOppositeRows(
  cards: CalendarKitCard[],
  isChallenge: boolean,
  assetOrigin: string,
  large: boolean,
  isPoster = false
): string {
  const imgCls = large ? "opp-img-lg" : "opp-img-sm";
  const cells = cards
    .map(
      (c) => `
      <div class="opp-row ${large ? "lg" : "sm"}">
        <div class="opp-left-col">
          <div class="opp-left-top">
            <img src="${vocabImg(assetOrigin, c.en)}" alt="${escHtml(c.kr)}" class="${imgCls}" />
            <span class="opp-kr opp-right-kr">${escHtml(c.kr)}</span>
          </div>
          <span class="opp-en">${escHtml(c.en)}</span>
        </div>
        <span class="opp-arrow" aria-hidden="true">↔</span>
        <div class="opp-right-col">
          <div class="opp-right-top">
            <img src="${vocabImg(assetOrigin, c.oppositeEn || "")}" alt="${escHtml(c.oppositeKr || "")}" class="${imgCls}" />
            <span class="opp-kr opp-right-kr">${escHtml(c.oppositeKr || "")}</span>
          </div>
          ${renderSlotBox(c.oppositeEn || "", isChallenge, "card-md", isPoster)}
        </div>
      </div>
    `
    )
    .join("");

  if (large && cards.length % 2 === 1) {
    return `
      <div class="opp-grid lg">
        ${cells}
        <div class="opp-row lg opp-popo-note">
          <img src="${escHtml(assetOrigin)}/assets/popo-3d.jpg" alt="포포" class="opp-popo-img" />
          <div class="opp-note-text">
            <strong>짝을 지어 말해 보세요</strong>
            <span>Big and small! Hot and cold!</span>
          </div>
        </div>
      </div>
    `;
  }
  return `<div class="opp-grid ${large ? "lg" : "sm"}">${cells}</div>`;
}

function renderMonth6Opposites(kit: CalendarMonthKit, isChallenge: boolean, assetOrigin: string, isPoster = false): string {
  const cards = kit.sections[0]?.cards || [];
  return `<div class="m6-wrap">${renderOppositeRows(cards, isChallenge, assetOrigin, true, isPoster)}</div>`;
}

function renderMonth7Numbers(kit: CalendarMonthKit, isChallenge: boolean, assetOrigin: string, isPoster = false): string {
  const basic = kit.sections[0]?.cards || [];
  const big = kit.sections[1]?.cards || [];
  const ordinals = kit.sections[2]?.cards || [];
  const raceFirst5 = ordinals.slice(0, 5);
  const raceNext5 = ordinals.slice(5, 10);

  // Runner callouts scaled to 248mm × 139.5mm exact 16:9 race frame
  const runnerCallouts: Array<{
    idx: number;
    leftMm: number;
    topMm: number;
    sx: number;
    sy: number;
    tx: number;
    ty: number;
  }> = [
      { idx: 4, leftMm: 2, topMm: 2, sx: 30.0, sy: 21.0, tx: 24.8, ty: 55.8 },  // 5th
      { idx: 2, leftMm: 60, topMm: 2, sx: 88.0, sy: 21.0, tx: 73.2, ty: 58.6 },  // 3rd
      { idx: 0, leftMm: 118, topMm: 2, sx: 146.0, sy: 21.0, tx: 130.2, ty: 55.8 },  // 1st
      { idx: 3, leftMm: 19, topMm: 119, sx: 47.0, sy: 119.0, tx: 47.1, ty: 101.1 }, // 4th
      { idx: 1, leftMm: 82, topMm: 119, sx: 110.0, sy: 119.0, tx: 100.4, ty: 107.4 }  // 2nd
    ];

  const raceSvg = `
    <svg class="m7-race-svg" viewBox="0 0 248 139.5" preserveAspectRatio="none" aria-hidden="true">
      ${runnerCallouts
      .map(
        (rc) => `
          <line x1="${rc.sx}" y1="${rc.sy}" x2="${rc.tx}" y2="${rc.ty}" stroke="#3b6982" stroke-width="0.95" stroke-dasharray="2.4 1.8" />
          <circle cx="${rc.tx}" cy="${rc.ty}" r="2.4" fill="#fffdf8" stroke="#3b6982" stroke-width="1" />
        `
      )
      .join("")}
    </svg>
  `;

  return `
    <div class="m7-wrap">
      <div class="m7-section">
        <div class="ed-sec-title">조개 속 진주 세기 · 1 ~ 10</div>
        <div class="m7-clam-grid">
          ${basic
      .map((c, idx) => `
              <div class="m7-clam-item">
                <img src="${kitImg(assetOrigin, `m7-clam-${idx + 1}.png`)}" alt="진주 ${idx + 1}개" class="m7-clam-img" />
                ${renderSlotBox(c.en, isChallenge, "card-sm", isPoster)}
              </div>
            `)
      .join("")}
        </div>
      </div>

      <div class="m7-section">
        <div class="ed-sec-title">큰 숫자 · 11 ~ 100</div>
        <div class="m7-grid-5">
          ${big
      .map(
        (c) => `
              <div class="m7-big-chip">
                <span class="m7-num">${escHtml(c.symbol || "")}</span>
                ${renderSlotBox(c.en, isChallenge, "card-sm", isPoster)}
              </div>
            `
      )
      .join("")}
        </div>
      </div>

      <div class="m7-section">
        <div class="ed-sec-title">달리기 순서 · 1st ~ 10th</div>
        <div class="m7-race-frame">
          <img src="${kitImg(assetOrigin, "m7-kids-race.png")}" alt="달리기와 시상대" class="m7-race-img" />
          ${raceSvg}
          ${runnerCallouts
      .map((rc) => {
        const card = raceFirst5[rc.idx];
        if (!card) return "";
        return `
                <div class="m7-runner-slot" style="left:${rc.leftMm}mm;top:${rc.topMm}mm;">
                  ${renderSlotBox(card.en, isChallenge, "card-sm", isPoster)}
                </div>
              `;
      })
      .join("")}
        </div>
        <div class="m7-grid-5" style="margin-top:6px;">
          ${raceNext5
      .map(
        (c) => `
              <div class="m7-ord-chip">
                <span class="m7-rank-row"><strong>${escHtml(c.symbol || "")}</strong><span>${escHtml(c.kr.split(" (")[0])}</span></span>
                ${renderSlotBox(c.en, isChallenge, "card-sm", isPoster)}
              </div>
            `
      )
      .join("")}
        </div>
      </div>
    </div>
  `;
}

function renderMiniClockOverlay(hour: number, minute: number, assetOrigin: string): string {
  const hourDeg = ((hour % 12) + minute / 60) * 30;
  const minDeg = minute * 6;
  return `
    <div class="m8-mini-clock">
      <img src="${kitImg(assetOrigin, "m8-popo-clock.png")}" alt="${hour}:${String(minute).padStart(2, "0")}" class="m8-mini-clock-img" />
      <span class="m8-hand m8-hour" style="transform:translate(-50%, -100%) rotate(${hourDeg}deg);"></span>
      <span class="m8-hand m8-min" style="transform:translate(-50%, -100%) rotate(${minDeg}deg);"></span>
      <span class="m8-pin"></span>
    </div>
  `;
}

function renderMonth8Clock(kit: CalendarMonthKit, isChallenge: boolean, assetOrigin: string, isPoster = false): string {
  const clocks = kit.sections[0]?.cards || [];
  const first4 = clocks.slice(0, 4);
  const next4 = clocks.slice(4, 8);
  const dayParts = kit.sections[1]?.cards || [];

  const renderClockCard = (c: CalendarKitCard) => `
    <div class="m8-clock-card">
      ${c.clockHour !== undefined && c.clockMinute !== undefined ? renderMiniClockOverlay(c.clockHour, c.clockMinute, assetOrigin) : ""}
      <span class="m8-clock-sub"><strong class="m8-dig">${escHtml(c.subEn || "")}</strong> · ${escHtml(c.kr)}</span>
      ${renderSlotBox(c.en, isChallenge, "card-md", isPoster)}
    </div>
  `;

  return `
    <div class="m8-wrap">
      <div class="m8-band-top">
        <div class="m8-big-clock-col">
          ${isPoster
      ? `<div class="m8-big-clock-poster">
                <img src="${kitImg(assetOrigin, "m8-popo-clock.png")}" alt="포포 시계판" class="m8-big-clock-img poster" />
                <span class="m8-big-hand m8-big-hour" style="transform:translate(-50%, -100%) rotate(305deg);"></span>
                <span class="m8-big-hand m8-big-min" style="transform:translate(-50%, -100%) rotate(60deg);"></span>
                <span class="m8-big-pin"></span>
              </div>`
      : `<img src="${kitImg(assetOrigin, "m8-popo-clock.png")}" alt="포포 시계판" class="m8-big-clock-img" />
              <div class="m8-live-builder">
                <span class="m8-live-label">It is</span>
                ${renderSlotBox("시", true, "card-sm")}
                ${renderSlotBox("분", true, "card-sm")}
              </div>`
    }
        </div>
        <div class="m8-grid-2x2">
          ${first4.map(renderClockCard).join("")}
        </div>
      </div>

      <div class="m8-grid-4">
        ${next4.map(renderClockCard).join("")}
      </div>

      <div class="m8-sky-section">
        <div class="ed-sec-title">아침부터 밤까지 하루 하늘 · Time of Day</div>
        <div class="m8-sky-frame">
          <img src="${kitImg(assetOrigin, "m8-day-sky.png")}" alt="하루 하늘 변화" class="m8-sky-img" />
        </div>
        <div class="m8-tod-row">
          ${dayParts
      .map(
        (t) => `
              <div class="m8-tod-item">
                <span class="ed-kr-sm">${escHtml(t.kr.split(" (")[0])}</span>
                ${renderSlotBox(t.en, isChallenge, "card-sm", isPoster)}
              </div>
            `
      )
      .join("")}
        </div>
      </div>
    </div>
  `;
}

function renderMonth9PositionsRoad(kit: CalendarMonthKit, isChallenge: boolean, assetOrigin: string, isPoster = false): string {
  const positions = kit.sections[0]?.cards || [];
  const row1 = positions.slice(0, 4);
  const row2 = positions.slice(4, 7);

  const dirItems = [
    { img: "dir-go_straight.png", kr: "앞으로 직진", en: "go straight" },
    { img: "dir-turn_left.png", kr: "왼쪽으로 돌기", en: "turn left" },
    { img: "dir-turn_right.png", kr: "오른쪽으로 돌기", en: "turn right" },
    { img: "dir-left.png", kr: "왼쪽", en: "left" },
    { img: "dir-right.png", kr: "오른쪽", en: "right" }
  ];

  const renderPosCard = (p: CalendarKitCard) => `
    <div class="m9-pos-item">
      <img src="${kitImg(assetOrigin, `pos-${p.positionKey}.png`)}" alt="${escHtml(p.kr)}" class="m9-pos-img" />
      <span class="ed-kr">${escHtml(p.kr)}</span>
      ${renderSlotBox(p.en, isChallenge, "card-md", isPoster)}
    </div>
  `;

  const renderDirCard = (d: (typeof dirItems)[number]) => `
    <div class="m9-dir-card">
      <img src="${kitImg(assetOrigin, d.img)}" alt="${escHtml(d.kr)}" class="m9-dir-img" />
      <span class="ed-kr-sm">${escHtml(d.kr)}</span>
      ${renderSlotBox(d.en, isChallenge, "chip-sm", isPoster)}
    </div>
  `;

  return `
    <div class="m9-wrap">
      <div class="ed-sec-title">상자와 포포의 위치 · Positions</div>
      <div class="m9-pos-rows">
        <div class="m9-pos-row-4">${row1.map(renderPosCard).join("")}</div>
        <div class="m9-pos-row-3">${row2.map(renderPosCard).join("")}</div>
      </div>

      <div class="ed-hairline-divider"></div>
      <div class="m9-bottom-split">
        <div class="m9-dir-panel">
          <div class="ed-sec-title">포포와 방향 익히기 · Directions</div>
          <div class="m9-dir-row-3">${dirItems.slice(0, 3).map(renderDirCard).join("")}</div>
          <div class="m9-dir-row-2">${dirItems.slice(3, 5).map(renderDirCard).join("")}</div>

          ${isPoster
      ? ""
      : `<div class="m9-listen-box">
                <div class="m9-listen-title">선생님 말 듣고 순서대로 붙이기</div>
                <div class="m9-listen-track">
                  <div class="m9-track-step"><span class="m9-step-badge">1</span>${renderSlotBox("", true, "chip-sm")}</div>
                  <span class="m9-track-arrow">→</span>
                  <div class="m9-track-step"><span class="m9-step-badge">2</span>${renderSlotBox("", true, "chip-sm")}</div>
                  <span class="m9-track-arrow">→</span>
                  <div class="m9-track-step"><span class="m9-step-badge">3</span>${renderSlotBox("", true, "chip-sm")}</div>
                  <span class="m9-track-arrow">→</span>
                  <div class="m9-track-step"><span class="m9-step-badge">4</span>${renderSlotBox("", true, "chip-sm")}</div>
                </div>
              </div>`
    }
        </div>

        <aside class="m9-compass-panel">
          <div class="m9-compass-title">동서남북 나침반 · Compass</div>
          <div class="m9-compass-cross">
            <div class="m9-cp-cell">
              <span class="ed-kr-sm">북쪽</span>
              ${renderSlotBox("north", isChallenge, "chip-sm", isPoster)}
            </div>
            <div class="m9-cp-mid">
              <div class="m9-cp-cell">
                <span class="ed-kr-sm">서쪽</span>
                ${renderSlotBox("west", isChallenge, "chip-sm", isPoster)}
              </div>
              <img src="${kitImg(assetOrigin, "pos-compass.png")}" alt="나침반" class="m9-compass-img" />
              <div class="m9-cp-cell">
                <span class="ed-kr-sm">동쪽</span>
                ${renderSlotBox("east", isChallenge, "chip-sm", isPoster)}
              </div>
            </div>
            <div class="m9-cp-cell">
              <span class="ed-kr-sm">남쪽</span>
              ${renderSlotBox("south", isChallenge, "chip-sm", isPoster)}
            </div>
          </div>
        </aside>
      </div>
    </div>
  `;
}

function renderMonth10Classroom(kit: CalendarMonthKit, isChallenge: boolean, assetOrigin: string, isPoster = false): string {
  const cls = kit.sections[0]?.cards || [];
  const mnr = kit.sections[1]?.cards || [];

  const renderPhraseRow = (c: CalendarKitCard) => `
    <div class="m10-phrase-row">
      <span class="m10-phrase-kr">${escHtml(c.kr)}</span>
      ${renderSlotBox(c.en, isChallenge, "card-xl", isPoster)}
    </div>
  `;

  return `
    <div class="m10-wrap">
      <div class="m10-list-block">
        <div class="ed-sec-title">교실 영어 · Classroom Phrases</div>
        <div class="m10-phrase-grid">${cls.map(renderPhraseRow).join("")}</div>
      </div>

      <div class="m10-list-block">
        <div class="ed-sec-title">기본 예절 인사 · Manners</div>
        <div class="m10-phrase-grid">${mnr.map(renderPhraseRow).join("")}</div>
      </div>

      <div class="m10-scene-wrap">
        <img src="${kitImg(assetOrigin, "m10-classroom-scene.png")}" alt="교실 선생님과 학생들" class="m10-scene-img" />
        <div class="m10-bubble m10-b-teacher">
          <span class="m10-bubble-who">선생님</span>
          ${renderSlotBox("Open your book to page ten.", isChallenge, "card-xl", isPoster)}
          <span class="m10-tail left"></span>
        </div>
        <div class="m10-bubble m10-b-hand">
          <span class="m10-bubble-who">손 든 학생</span>
          ${renderSlotBox("May I go to the restroom?", isChallenge, "card-xl", isPoster)}
          <span class="m10-tail down"></span>
        </div>
        <div class="m10-bubble m10-b-student">
          <span class="m10-bubble-who">질문하는 학생</span>
          ${renderSlotBox("Can you help me?", isChallenge, "card-xl", isPoster)}
          <span class="m10-tail down-left"></span>
        </div>
      </div>
    </div>
  `;
}

function renderMonth11OppositesPunct(kit: CalendarMonthKit, isChallenge: boolean, assetOrigin: string, isPoster = false): string {
  const opps = kit.sections[0]?.cards || [];
  const marks = kit.sections[1]?.cards || [];
  const sentences = kit.sections[2]?.cards || [];

  const renderSentItem = (s: CalendarKitCard) => {
    const parts = s.en.split(" ___");
    const before = parts[0] || "";
    const after = (parts[1] || "").trim();
    if (isPoster) {
      const mark = s.subEn || "";
      const needsSpaceAfter = Boolean(after) && mark !== "'";
      return `
        <div class="m11-sent-row poster">
          <span class="m11-sent-en">${escHtml(before)}<span class="m11-poster-mark">${escHtml(mark)}</span>${needsSpaceAfter ? " " : ""}${after ? escHtml(after) : ""}</span>
        </div>
      `;
    }
    const stampHtml = `<span class="slot-box slot-chip-sq m11-stamp">${isChallenge ? "?" : escHtml(s.subEn || "")}</span>`;
    return `
      <div class="m11-sent-row">
        <span class="m11-sent-en">${escHtml(before)}</span>
        ${stampHtml}
        ${after ? `<span class="m11-sent-en">${escHtml(after)}</span>` : ""}
      </div>
    `;
  };

  return `
    <div class="m11-wrap">
      <div class="ed-sec-title">확장 반대말 짝꿍 · Extended Opposites</div>
      ${renderOppositeRows(opps, isChallenge, assetOrigin, false, isPoster)}

      <div class="ed-hairline-divider"></div>
      <div class="ed-sec-title">문장 부호 이름 · Punctuation Marks</div>
      <div class="m11-punct-grid">
        ${marks
      .map(
        (m) => `
            <div class="m11-punct-item">
              <div class="m11-punct-head">
                <span class="m11-sym">${escHtml(m.symbol || "")}</span>
                <span class="ed-kr">${escHtml(m.kr)}</span>
              </div>
              ${renderSlotBox(m.en, isChallenge, "card-md", isPoster)}
            </div>
          `
      )
      .join("")}
      </div>

      <div class="ed-hairline-divider"></div>
      <div class="ed-sec-title">${isPoster ? "문장 부호 예문 · Punctuation in Sentences" : "문장 부호 도장 붙이기 · Punctuation Stamps"}</div>
      <div class="m11-sent-grid-2">
        ${sentences.map(renderSentItem).join("")}
      </div>
    </div>
  `;
}

function renderMoneyToken(id: string, display: string): string {
  if (id === "penny") return `<span class="coin-disc copper">${escHtml(display)}</span>`;
  if (id === "nickel" || id === "dime" || id === "quarter") {
    return `<span class="coin-disc silver ${id === "quarter" ? "lg" : id === "dime" ? "sm" : ""}">${escHtml(display)}</span>`;
  }
  return `<span class="price-tag">${escHtml(display)}</span>`;
}

function renderMonth12MathMoney(kit: CalendarMonthKit, isChallenge: boolean, assetOrigin: string, isPoster = false): string {
  const symbols = kit.sections[0]?.cards || [];
  const eqs = kit.sections[1]?.cards || [];
  const money = kit.sections[2]?.cards || [];
  const digits = kit.sections[3]?.cards || [];

  return `
    <div class="m12-wrap">
      <div class="m12-top-split">
        <div class="m12-hero-wrap">
          <img src="${kitImg(assetOrigin, "m12-ocean-mart.png")}" alt="포포의 바다 마트" class="m12-hero-img" />
        </div>
        <div class="m12-sym-panel">
          <div class="ed-sec-title">산수 기호 · Math Symbols</div>
          <div class="m12-sym-grid">
            ${symbols
      .map(
        (s) => `
                <div class="m12-sym-item">
                  <span class="m12-sym">${escHtml(s.symbol || "")}</span>
                  <span class="ed-kr-sm">${escHtml(s.kr)}</span>
                  ${renderSlotBox(s.en, isChallenge, "chip-sm", isPoster)}
                </div>
              `
      )
      .join("")}
          </div>
        </div>
      </div>

      <div class="m12-eq-block">
        <div class="ed-sec-title">수식 · 소수 · 분수 읽기</div>
        <div class="m12-eq-grid">
          ${eqs
      .map(
        (e) => `
              <div class="m12-eq-item">
                <span class="m12-eq-disp">${escHtml(e.symbol || "")}</span>
                ${renderSlotBox(e.en, isChallenge, "card-lg", isPoster)}
              </div>
            `
      )
      .join("")}
        </div>
      </div>

      <div class="ed-hairline-divider"></div>
      <div class="ed-sec-title">미국 동전과 가격표 · Money</div>
      <div class="m12-mart-grid">
        ${money
      .map((m) => {
        const mid = m.id.replace(/^m12_mny_/, "");
        return `
              <div class="m12-mart-item">
                ${renderMoneyToken(mid, m.symbol || "")}
                <span class="ed-kr-sm">${escHtml(m.kr)}</span>
                ${renderSlotBox(m.en, isChallenge, "card-md", isPoster)}
              </div>
            `;
      })
      .join("")}
      </div>

      <div class="ed-hairline-divider"></div>
      <div class="ed-sec-title">나만의 전화번호 키패드 · My Phone Number</div>
      <div class="m12-phone-grid-split">
        <div class="m12-dialer">
          ${[
      { sym: "1", en: "one" }, { sym: "2", en: "two" }, { sym: "3", en: "three" },
      { sym: "4", en: "four" }, { sym: "5", en: "five" }, { sym: "6", en: "six" },
      { sym: "7", en: "seven" }, { sym: "8", en: "eight" }, { sym: "9", en: "nine" },
      { sym: "*", en: "star" }, { sym: "0", en: digits[0]?.en || "oh", zero: true }, { sym: "#", en: "sharp" }
    ]
      .map(
        (k) => `
              <div class="m12-dial-btn ${k.zero ? "zero" : ""}">
                <span class="m12-dial-num">${escHtml(k.sym)}</span>
                <span class="m12-dial-en">${escHtml(k.en)}</span>
              </div>
            `
      )
      .join("")}
        </div>
        <div class="m12-dial-practice">
          <div class="m12-lcd-box">
            <div class="m12-lcd-title">My Phone Number</div>
            <div class="m12-lcd-row">
              <span class="m12-lcd-prefix">010</span>
              <span class="m12-dash">—</span>
              <div class="m12-builder-slots">
                ${renderSlotBox("oh", isChallenge, "chip-sm", isPoster)}
                ${renderSlotBox("two", isChallenge, "chip-sm", isPoster)}
                ${renderSlotBox("three", isChallenge, "chip-sm", isPoster)}
                ${renderSlotBox("four", isChallenge, "chip-sm", isPoster)}
              </div>
            </div>
          </div>
          <div class="m12-emg-row">
            <span class="m12-builder-label">긴급 119</span>
            <div class="m12-builder-slots">
              ${renderSlotBox("one", isChallenge, "chip-sm", isPoster)}
              ${renderSlotBox("one", isChallenge, "chip-sm", isPoster)}
              ${renderSlotBox("nine", isChallenge, "chip-sm", isPoster)}
            </div>
          </div>
          <div class="m12-oh-note">0은 전화번호에서 <strong>oh</strong>(오우)로 읽어요 · 010 → oh-one-oh</div>
        </div>
      </div>
    </div>
  `;
}

function renderMonthBody(kit: CalendarMonthKit, isChallenge: boolean, assetOrigin: string, isPoster = false): string {
  switch (kit.monthNum) {
    case 1: return renderMonth1Calendar(kit, isChallenge, assetOrigin, isPoster);
    case 2: return renderMonth2Feelings(kit, isChallenge, assetOrigin, isPoster);
    case 3: return renderMonth3ColorsShapes(kit, isChallenge, assetOrigin, isPoster);
    case 4: return renderMonth4SeasonsWeather(kit, isChallenge, assetOrigin, isPoster);
    case 5: return renderMonth5BodySenses(kit, isChallenge, assetOrigin, isPoster);
    case 6: return renderMonth6Opposites(kit, isChallenge, assetOrigin, isPoster);
    case 7: return renderMonth7Numbers(kit, isChallenge, assetOrigin, isPoster);
    case 8: return renderMonth8Clock(kit, isChallenge, assetOrigin, isPoster);
    case 9: return renderMonth9PositionsRoad(kit, isChallenge, assetOrigin, isPoster);
    case 10: return renderMonth10Classroom(kit, isChallenge, assetOrigin, isPoster);
    case 11: return renderMonth11OppositesPunct(kit, isChallenge, assetOrigin, isPoster);
    default: return renderMonth12MathMoney(kit, isChallenge, assetOrigin, isPoster);
  }
}

function renderCoverGuidePage(
  academyName: string,
  assetOrigin: string,
  paperSize: LifeBasicsCalendarPaperSize,
  kitVariant: LifeBasicsCalendarKitVariant = "velcro"
): string {
  const isPoster = kitVariant === "poster";
  const spec = PAPER_SPECS[paperSize];
  const tocItems = LIFE_BASICS_CALENDAR_MONTHS.map((m) => {
    const pal = getPalette(m.monthNum);
    return `
      <div class="cov-toc-row">
        <span class="cov-toc-num" style="color:${pal.ink};">${String(m.monthNum).padStart(2, "0")}</span>
        <span class="cov-toc-kr">${escHtml(m.titleKr)}</span>
        <span class="cov-toc-en">${escHtml(m.titleEn)}</span>
      </div>
    `;
  }).join("");

  return `
    <section class="page cover-page">
      ${renderSpiralHoles()}
      <div class="cov-masthead">
        <span class="cov-brand">BADA ENGLISH</span>
        <span class="cov-edition">${isPoster ? "12-MONTH WALL POSTER CALENDAR" : "12-MONTH WALL CALENDAR KIT"} · ${escHtml(paperSize)} PORTRAIT</span>
      </div>

      <div class="cov-title-block">
        <h1 class="cov-title">포포와 함께하는<br/>생활 기초 영어 달력</h1>
        <p class="cov-sub">${escHtml(academyName || "바다영어")} · ${isPoster ? "매달 한 장씩 넘겨 보며 읽고 말하는 12개월 생활영어 벽걸이 달력" : "매달 한 장씩 걸고, 떼고, 붙이며 익히는 1년 영어 습관"}</p>
      </div>

      <div class="cov-hero-wrap">
        <img src="${kitImg(assetOrigin, "cover-hero.png")}" alt="포포와 벽걸이 달력" class="cov-hero-img" />
      </div>

      <div class="cov-toc-wrap">
        <div class="cov-toc-heading">CONTENTS · 12개월 구성</div>
        <div class="cov-toc-grid">${tocItems}</div>
      </div>

      <div class="cov-colophon">
        <span>바르게 다지는 영어 기초</span>
        <span>${escHtml(spec.labelKr)} · ${isPoster ? "보기용 벽걸이 포스터" : "보드/카드 1:1 정사이즈"}</span>
      </div>
    </section>
  `;
}

function renderBoardPage(
  kit: CalendarMonthKit,
  mode: "guided" | "challenge",
  qrSvg: string,
  includeQrAudio: boolean,
  assetOrigin: string,
  isPoster = false
): string {
  const isChallenge = mode === "challenge";
  return `
    <section class="page board-page${isPoster ? " poster-mode" : ""}">
      ${renderSpiralHoles()}
      ${renderBoardHeader(kit, qrSvg, includeQrAudio, assetOrigin)}
      ${isPoster ? "" : renderSentenceStrip(kit)}
      <div class="board-body">
        ${renderMonthBody(kit, isChallenge, assetOrigin, isPoster)}
      </div>
    </section>
  `;
}

// =============================================================================
// 1:1 CUTOUT CARD SHEET HELPERS (B3 NATIVE + PACKED PAPER-SAVING MODE)
// =============================================================================

function buildMonthCutoutBlocks(
  kit: CalendarMonthKit,
  assetOrigin: string,
  showMonthTag: boolean
): Array<{ html: string; heightMm: number }> {
  const pal = getPalette(kit.monthNum);
  const usableW = 320; // B3 inner width (mm)
  const gap = 4; // mm
  const mTag = showMonthTag ? `<span class="cut-m-tag" style="color:${pal.ink};">M${kit.monthNum}</span>` : "";

  const blocks: Array<{ html: string; heightMm: number }> = [];

  kit.sections.forEach((sec, secIdx) => {
    const token = getSectionSizeToken(kit.monthNum, secIdx);
    const spec = CARD_SIZE_MM[token];
    const itemsPerRow = Math.max(1, Math.floor((usableW + gap) / (spec.w + gap)));

    // Month 9 Directions: 2 sets of 5 PLAIN-ENGLISH movement cards + 1 set of 4 compass cards = 14 cards (NO arrows!)
    if (kit.monthNum === 9 && secIdx === 1) {
      const movementCards = sec.cards.filter((c) => !["north", "south", "east", "west"].includes(c.en));
      const compassCards = sec.cards.filter((c) => ["north", "south", "east", "west"].includes(c.en));
      const allDirCards = [...movementCards, ...movementCards, ...compassCards];
      const rows = Math.ceil(allDirCards.length / itemsPerRow);
      const heightMm = 12 + rows * (spec.h + gap) + 4;
      const cardsHtml = allDirCards
        .map(
          (c) => `
            <div class="cut-card cut-${token}" style="border-color:${pal.line};">
              ${mTag}<span class="cut-en">${escCardHtml(c.en)}</span>
              <span class="velcro-dot-sm"></span>
            </div>
          `
        )
        .join("");

      blocks.push({
        heightMm,
        html: `
          <div class="cut-section">
            <div class="cut-sec-title" style="border-left-color:${pal.ink};">방향 · 동서남북 단어 카드 (이동 2세트 + 동서남북)</div>
            <div class="cut-flex-wrap">${cardsHtml}</div>
          </div>
        `
      });
      return;
    }

    // Month 11 Punctuation Stamps: 2 full sets of (. ? ! , ') = 10 cards for all 8 sentences!
    if (kit.monthNum === 11 && secIdx === 2) {
      const stamps = [".", "?", "!", ",", "'", ".", "?", "!", ",", "'"];
      const rows = Math.ceil(stamps.length / itemsPerRow);
      const heightMm = 12 + rows * (spec.h + gap) + 4;
      blocks.push({
        heightMm,
        html: `
          <div class="cut-section">
            <div class="cut-sec-title" style="border-left-color:${pal.ink};">문장 부호 도장 (2세트 · 10장)</div>
            <div class="cut-flex-wrap">
              ${stamps
            .map(
              (sym) => `
                  <div class="cut-card cut-${token}" style="border-color:${pal.ink};">
                    ${mTag}<span class="cut-sym-lg" style="color:${pal.ink};">${escHtml(sym)}</span>
                  </div>
                `
            )
            .join("")}
            </div>
          </div>
        `
      });
      return;
    }

    // Month 12 Phone Digits: 2 full sets of (0=oh ~ 9=nine) = 20 cards for repeated digits!
    if (kit.monthNum === 12 && secIdx === 3) {
      const digitCards = [...sec.cards, ...sec.cards];
      const rows = Math.ceil(digitCards.length / itemsPerRow);
      const heightMm = 12 + rows * (spec.h + gap) + 4;
      const cardsHtml = digitCards
        .map((c) => `
          <div class="cut-card cut-${token}" style="border-color:${pal.line};">
            ${mTag}<span class="cut-en">${escCardHtml(c.en)}</span>
            <span class="velcro-dot-sm"></span>
          </div>
        `)
        .join("");

      blocks.push({
        heightMm,
        html: `
          <div class="cut-section">
            <div class="cut-sec-title" style="border-left-color:${pal.ink};">전화번호 숫자 카드 (0=oh ~ 9 · 2세트)</div>
            <div class="cut-flex-wrap">${cardsHtml}</div>
          </div>
        `
      });
      return;
    }

    const rows = Math.ceil(sec.cards.length / itemsPerRow);
    const heightMm = 12 + rows * (spec.h + gap) + 4;
    const cardsHtml = sec.cards
      .map((c) => {
        const label =
          kit.monthNum === 1 && secIdx === 0 && c.subEn
            ? c.subEn
            : c.oppositeEn || c.en;
        return `
          <div class="cut-card cut-${token}" style="border-color:${pal.line};">
            ${mTag}<span class="cut-en">${escCardHtml(label)}</span>
            <span class="velcro-dot-sm"></span>
          </div>
        `;
      })
      .join("");

    blocks.push({
      heightMm,
      html: `
        <div class="cut-section">
          <div class="cut-sec-title" style="border-left-color:${pal.ink};">${escHtml(sec.titleKr)}</div>
          <div class="cut-flex-wrap">${cardsHtml}</div>
        </div>
      `
    });
  });

  // Month 8 extra modular time-builder cards: hours 1-12 + o'clock / fifteen / thirty / forty-five (16 card-sm)
  if (kit.monthNum === 8) {
    const builderSpec = CARD_SIZE_MM["card-sm"];
    const builderPerRow = Math.max(1, Math.floor((usableW + gap) / (builderSpec.w + gap)));
    const builderWords = [
      "one", "two", "three", "four", "five", "six",
      "seven", "eight", "nine", "ten", "eleven", "twelve",
      "o'clock", "fifteen", "thirty", "forty-five"
    ];
    const bRows = Math.ceil(builderWords.length / builderPerRow);
    blocks.push({
      heightMm: 12 + bRows * (builderSpec.h + gap) + 4,
      html: `
        <div class="cut-section">
          <div class="cut-sec-title" style="border-left-color:${pal.ink};">시간 조합 카드 (시 1~12 · o'clock / fifteen / thirty / forty-five)</div>
          <div class="cut-flex-wrap">
            ${builderWords
          .map(
            (w) => `
                <div class="cut-card cut-card-sm" style="border-color:${pal.line};">
                  ${mTag}<span class="cut-en">${escCardHtml(w)}</span>
                  <span class="velcro-dot-sm"></span>
                </div>
              `
          )
          .join("")}
          </div>
        </div>
      `
    });
  }

  if (kit.monthNum === 1) {
    blocks.push({
      heightMm: 42,
      html: `
        <div class="cut-bonus" style="background:${pal.wash};border-color:${pal.line};">
          <div class="cut-bonus-title" style="color:${pal.ink};">포포 TODAY 마커</div>
          <div class="bonus-row">
            <div class="marker-cutout-today"><img src="${escHtml(assetOrigin)}/assets/popo-3d.jpg" alt="포포" class="marker-popo" /><span>TODAY</span></div>
          </div>
        </div>
      `
    });
  } else if (kit.monthNum === 2) {
    blocks.push({
      heightMm: 42,
      html: `
        <div class="cut-bonus" style="background:${pal.wash};border-color:${pal.line};">
          <div class="cut-bonus-title" style="color:${pal.ink};">포포 MY MOOD 마커</div>
          <div class="bonus-row">
            <div class="marker-cutout"><img src="${escHtml(assetOrigin)}/assets/popo-3d.jpg" alt="포포" class="marker-popo lg" /><span>MY MOOD</span></div>
          </div>
        </div>
      `
    });
  } else if (kit.specialCutout === "clock_hands") {
    blocks.push({
      heightMm: 46,
      html: `
        <div class="cut-bonus" style="background:${pal.wash};border-color:${pal.line};">
          <div class="cut-bonus-title" style="color:${pal.ink};">Month 8 시계 바늘</div>
          ${renderClockHandsCutoutSvg()}
        </div>
      `
    });
  } else if (kit.specialCutout === "position_tokens") {
    blocks.push({
      heightMm: 48,
      html: `
        <div class="cut-bonus" style="background:${pal.wash};border-color:${pal.line};">
          <div class="cut-bonus-title" style="color:${pal.ink};">포포 · 공 이동 마커</div>
          <div class="bonus-row">
            <div class="pos-token-28"><img src="${escHtml(assetOrigin)}/assets/popo-3d.jpg" alt="포포" class="token-fill-img" /></div>
            <div class="pos-token-28 ball"><img src="${kitImg(assetOrigin, "m9-real-ball.png")}" alt="공" class="token-fill-img" /></div>
          </div>
        </div>
      `
    });
  }

  return blocks;
}

function renderCutoutPage(kit: CalendarMonthKit, assetOrigin: string): string {
  const pal = getPalette(kit.monthNum);
  const blocks = buildMonthCutoutBlocks(kit, assetOrigin, false);
  return `
    <section class="page cutout-page">
      ${renderSpiralHoles()}
      <header class="cutout-header" style="border-bottom-color:${pal.line};">
        <div>
          <div class="header-month" style="color:${pal.ink};">MONTH ${String(kit.monthNum).padStart(2, "0")} · 1:1 카드 시트</div>
          <h2 class="board-title" style="margin-top:2px;">${escHtml(kit.titleKr)} 단어 카드</h2>
        </div>
        <span class="cut-scale-note">보드와 동일 배율(100%) 인쇄</span>
      </header>
      <div class="cut-body">${blocks.map((b) => b.html).join("")}</div>
      <div class="cut-colophon">BADA English · Month ${kit.monthNum} 카드 시트</div>
    </section>
  `;
}

function renderPackedCutoutPages(kits: CalendarMonthKit[], assetOrigin: string): string[] {
  const MAX_BODY_H = 414; // conservative mm budget inside 491mm B3 page
  const pagesData: Array<{ months: Set<number>; items: string[] }> = [];

  let curPage: { months: Set<number>; items: string[]; usedH: number } = {
    months: new Set(),
    items: [],
    usedH: 0
  };

  const flush = () => {
    if (curPage.items.length > 0) {
      pagesData.push({ months: curPage.months, items: curPage.items });
    }
    curPage = { months: new Set(), items: [], usedH: 0 };
  };

  for (const kit of kits) {
    const pal = getPalette(kit.monthNum);
    const blocks = buildMonthCutoutBlocks(kit, assetOrigin, true);
    const monthBannerHtml = `<div class="cut-month-banner" style="color:${pal.ink};border-bottom-color:${pal.line};">M${String(kit.monthNum).padStart(2, "0")} · ${escHtml(kit.titleKr)}</div>`;
    const bannerH = 14;

    let bannerPlacedForMonth = false;

    for (const blk of blocks) {
      const needed = (bannerPlacedForMonth ? 0 : bannerH) + blk.heightMm;
      if (curPage.items.length > 0 && curPage.usedH + needed > MAX_BODY_H) {
        flush();
        bannerPlacedForMonth = false;
      }
      if (!bannerPlacedForMonth) {
        curPage.items.push(monthBannerHtml);
        curPage.usedH += bannerH;
        bannerPlacedForMonth = true;
      }
      curPage.months.add(kit.monthNum);
      curPage.items.push(blk.html);
      curPage.usedH += blk.heightMm;
    }
  }
  flush();

  return pagesData.map((pd, idx) => {
    const monthList = Array.from(pd.months).sort((a, b) => a - b);
    const rangeLabel =
      monthList.length === 1
        ? `M${monthList[0]}`
        : `M${monthList[0]}–M${monthList[monthList.length - 1]}`;
    return `
      <section class="page cutout-page packed-cutout">
        ${renderSpiralHoles()}
        <header class="cutout-header">
          <div>
            <div class="header-month" style="color:#3b6982;">1:1 카드 시트 모아찍기 (${idx + 1}/${pagesData.length})</div>
            <h2 class="board-title" style="margin-top:2px;font-size:21pt;">${rangeLabel} 오려 쓰는 단어 카드</h2>
          </div>
          <span class="cut-scale-note">보드와 동일 배율(100%) 인쇄</span>
        </header>
        <div class="cut-body packed">${pd.items.join("")}</div>
        <div class="cut-colophon">BADA English · 종이 절약 1:1 모아찍기 (${idx + 1}/${pagesData.length})</div>
      </section>
    `;
  });
}

export async function printLifeBasicsCalendarKitHtml(
  options: PrintLifeBasicsCalendarOptions
): Promise<void> {
  const {
    months,
    boardMode,
    kitVariant = "velcro",
    paperSize = "B3",
    includeCutoutCards,
    packCutoutSheets = true,
    includeQrAudio,
    includeCoverAndGuide = false,
    academyName = "바다영어",
    assetOrigin = window.location.origin,
    preOpenedWindow
  } = options;

  const isPoster = kitVariant === "poster";
  const spec = PAPER_SPECS[paperSize] || PAPER_SPECS.B3;

  const uniqueMonths = Array.from(
    new Set(months.map((m) => Math.min(12, Math.max(1, Math.round(Number(m) || 1)))))
  ).sort((a, b) => a - b);

  const kits = uniqueMonths.map((m) => getCalendarMonthKit(m));
  const qrMap = new Map<number, string>();

  if (includeQrAudio) {
    await Promise.all(
      kits.map(async (kit) => {
        try {
          const url = `${assetOrigin}/life-kit/${kit.monthNum}`;
          const svg = await QRCode.toString(url, {
            type: "svg",
            margin: 1,
            width: 80,
            color: { dark: "#2b2723", light: "#fffdf8" }
          });
          qrMap.set(kit.monthNum, svg);
        } catch {
          qrMap.set(kit.monthNum, "");
        }
      })
    );
  }

  const pages: string[] = [];
  if (includeCoverAndGuide) {
    pages.push(renderCoverGuidePage(academyName, assetOrigin, paperSize, kitVariant));
  }
  const usePackedCutouts = !isPoster && includeCutoutCards && packCutoutSheets && kits.length > 1;
  for (const kit of kits) {
    const qrSvg = qrMap.get(kit.monthNum) || "";
    if (isPoster) {
      pages.push(renderBoardPage(kit, "guided", qrSvg, includeQrAudio, assetOrigin, true));
    } else {
      if (boardMode === "both" || boardMode === "guided") {
        pages.push(renderBoardPage(kit, "guided", qrSvg, includeQrAudio, assetOrigin));
      }
      if (boardMode === "both" || boardMode === "challenge") {
        pages.push(renderBoardPage(kit, "challenge", qrSvg, includeQrAudio, assetOrigin));
      }
      if (includeCutoutCards && !usePackedCutouts) {
        pages.push(renderCutoutPage(kit, assetOrigin));
      }
    }
  }
  if (usePackedCutouts) {
    pages.push(...renderPackedCutoutPages(kits, assetOrigin));
  }

  const oceanBgUrl = `${assetOrigin}/assets/ocean-bg-3d.jpg`;
  const docLabel = isPoster ? "벽걸이 포스터 달력" : "벽걸이 달력";

  const html = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<title>포포와 함께하는 생활영어 12개월 ${docLabel} (${escHtml(paperSize)})</title>
<style>
  @page { size: ${spec.pageCss}; margin: ${spec.marginMm}mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; font-family: "Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif; background: #e8e2d5; color: #2b2723; }
  .toolbar { position: sticky; top: 0; z-index: 20; background: #2b2723; color: #fcfaf5; padding: 12px 18px; display: flex; align-items: center; justify-content: space-between; font-size: 13px; }
  .toolbar button { background: #3b6982; color: #fff; border: none; border-radius: 8px; padding: 9px 18px; font-weight: 700; cursor: pointer; }
  .preview-scaler { zoom: 0.62; }

  /* B3 Native Wall Calendar Page (340 × 491mm printable area, 320mm inner width) */
  .page { width: 340mm; height: 491mm; margin: 18px auto; border-radius: 14px; padding: 8mm 10mm 8.5mm; display: flex; flex-direction: column; justify-content: flex-start; page-break-after: always; break-after: page; overflow: hidden; box-shadow: 0 6px 26px rgba(43, 39, 35, 0.14); }
  .page:last-child { page-break-after: auto; break-after: auto; }
  .board-page, .cover-page {
    background: linear-gradient(rgba(253, 250, 243, 0.72), rgba(253, 250, 243, 0.82)), url('${escHtml(oceanBgUrl)}') center / cover no-repeat;
  }
  .cutout-page { background: #fcfaf5; }

  .spiral-bar { display: flex; justify-content: space-evenly; align-items: center; padding-bottom: 4mm; flex-shrink: 0; }
  .spiral-hole { width: 11px; height: 11px; border-radius: 999px; background: rgba(255, 253, 248, 0.82); border: 1.4px solid rgba(110, 96, 78, 0.34); }

  /* === SHARED 1:1 PHYSICAL MM SIZE TOKENS + UNIFORM GIANT 23PT CARD FONT === */
  .slot-box, .cut-card {
    box-sizing: border-box;
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    text-align: center;
    overflow: hidden;
    border-radius: 7px;
    font-size: 23pt;
    font-weight: 900;
    line-height: 1.06;
    letter-spacing: -0.02em;
    padding: 1px 2px;
  }
  .slot-chip-sq, .cut-chip-sq { width: 22mm; height: 22mm; font-size: 32pt; }
  .slot-chip-sm, .cut-chip-sm { width: 44mm; height: 19mm; }
  .slot-card-sm, .cut-card-sm { width: 56mm; height: 19mm; }
  .slot-card-md, .cut-card-md { width: 72mm; height: 22mm; }
  .slot-card-body, .cut-card-body { width: 82mm; height: 20mm; }
  .slot-card-lg, .cut-card-lg { width: 96mm; height: 26mm; }
  .slot-card-xl, .cut-card-xl { width: 116mm; height: 28mm; }

  /* === CLEAN POSTER EDITION WORD LABELS (NO BORDERS / NO DASHES / NO VELCRO DOTS) === */
  .poster-word {
    box-sizing: border-box;
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    text-align: center;
    overflow: hidden;
    border-radius: 8px;
    background: rgba(255, 253, 248, 0.78);
    font-size: 23pt;
    font-weight: 900;
    line-height: 1.06;
    letter-spacing: -0.02em;
    padding: 1px 2px;
  }
  .poster-chip-sq { width: 22mm; height: 22mm; font-size: 32pt; }
  .poster-chip-sm { width: 44mm; height: 19mm; }
  .poster-card-sm { width: 56mm; height: 19mm; }
  .poster-card-md { width: 72mm; height: 22mm; }
  .poster-card-body { width: 82mm; height: 20mm; }
  .poster-card-lg { width: 96mm; height: 26mm; }
  .poster-card-xl { width: 116mm; height: 28mm; }
  .poster-en { font-weight: 900; color: #2b2723; line-height: 1.06; white-space: normal; word-break: keep-all; overflow-wrap: break-word; }

  .poster-mode .opp-en { width: 72mm; height: 22mm; background: rgba(255, 253, 248, 0.78); border-radius: 8px; }
  .poster-mode .m9-dir-panel { justify-content: center; gap: 12px; }
  .poster-mode .m9-dir-img { height: 42mm; max-width: 58mm; }
  .poster-mode .m10-bubble .poster-word { background: transparent; }
  .m8-big-clock-poster { position: relative; width: 124mm; height: 124mm; flex-shrink: 0; }
  .m8-big-clock-img.poster { width: 124mm; height: 124mm; object-fit: contain; display: block; }
  .m8-big-hand { position: absolute; left: 50%; top: 50%; transform-origin: 50% 100%; border-radius: 99px; }
  .m8-big-hour { width: 8px; height: 31mm; background: #2b2723; }
  .m8-big-min { width: 5.5px; height: 44mm; background: #3b6982; }
  .m8-big-pin { position: absolute; left: 50%; top: 50%; width: 14px; height: 14px; border-radius: 999px; background: #2b2723; transform: translate(-50%, -50%); }
  .m11-sent-row.poster { min-height: 18mm; padding: 8px 4px; }
  .m11-sent-row.poster .m11-sent-en { font-size: 17.5pt; }
  .m11-poster-mark { color: #a95c68; font-weight: 900; font-size: 20pt; }

  .guided-slot-box { border: 1.3px dashed rgba(110, 96, 78, 0.44); background: rgba(255, 253, 248, 0.82); }
  .challenge-slot { border: 1.5px dashed rgba(59, 105, 130, 0.58); background: rgba(255, 253, 248, 0.90); }
  .sentence-blank { border: 1.5px dashed rgba(59, 105, 130, 0.58); background: rgba(255, 253, 248, 0.90); font-weight: 800; color: #3b6982; font-size: 16pt; }
  .card-en-guide { font-weight: 900; color: #2b2723; line-height: 1.06; white-space: normal; word-break: keep-all; overflow-wrap: break-word; }
  .velcro-dot { width: 10px; height: 10px; border-radius: 999px; border: 1.4px dotted rgba(59, 105, 130, 0.65); background: rgba(255, 253, 248, 0.9); display: inline-block; }
  .velcro-dot-sm { width: 8px; height: 8px; border-radius: 999px; border: 1.2px dotted rgba(110, 96, 78, 0.55); position: absolute; right: 4px; bottom: 4px; }

  /* Editorial Header (no week badge!) */
  .board-header, .cutout-header { display: flex; align-items: center; justify-content: space-between; gap: 16px; border-bottom: 1.1px solid rgba(110, 96, 78, 0.25); padding-bottom: 7px; flex-shrink: 0; }
  .header-left { display: flex; align-items: center; gap: 14px; min-width: 0; flex: 1; }
  .popo-mini { width: 68px; height: 68px; border-radius: 999px; object-fit: cover; flex-shrink: 0; box-shadow: 0 3px 10px rgba(43, 39, 35, 0.14); }
  .header-text { min-width: 0; flex: 1; }
  .header-kicker-row { display: flex; align-items: center; margin-bottom: 2px; }
  .header-month { font-size: 12pt; font-weight: 900; letter-spacing: 0.14em; }
  .board-title { font-size: 27pt; font-weight: 900; margin: 0; color: #2b2723; line-height: 1.14; letter-spacing: -0.015em; }
  .board-title-en { font-size: 15pt; font-weight: 600; color: #6b6359; margin-left: 8px; }
  .header-routine { margin: 4px 0 0; font-size: 13.5pt; line-height: 1.25; }
  .header-routine-kr { color: #6b6359; margin-left: 8px; font-weight: 500; }
  .qr-mini { text-align: center; flex-shrink: 0; background: rgba(255, 253, 248, 0.88); padding: 4px 7px; border-radius: 9px; }
  .qr-svg-wrap svg { width: 68px; height: 68px; display: block; margin: 0 auto; }
  .qr-label { font-size: 9.5pt; font-weight: 700; color: #6b6359; display: block; margin-top: 2px; }

  .sentence-strip { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 6px 14px; border-bottom: 0.9px solid rgba(110, 96, 78, 0.18); flex-shrink: 0; }
  .sentence-label { font-size: 13pt; font-weight: 800; white-space: nowrap; }
  .sentence-slots { display: flex; align-items: center; gap: 8px; flex-wrap: nowrap; }
  .slot-word { font-size: 15pt; font-weight: 800; color: #2b2723; white-space: nowrap; }

  .board-body { flex: 1; display: flex; flex-direction: column; justify-content: center; padding: 6px 0 0; min-height: 0; }
  .ed-sec-title { font-size: 13.5pt; font-weight: 800; letter-spacing: 0.03em; color: #4f4840; margin: 0 0 5px; }
  .ed-hairline-divider { height: 0; border-top: 1px solid rgba(110, 96, 78, 0.22); margin: 8px 0; }
  .ed-kr { font-size: 13pt; font-weight: 700; color: #3d3730; line-height: 1.15; }
  .ed-kr-lg { font-size: 14.5pt; font-weight: 800; color: #2b2723; line-height: 1.15; }
  .ed-kr-sm { font-size: 11.5pt; font-weight: 700; color: #4f4840; line-height: 1.15; }

  /* === COVER PAGE === */
  .cover-page { justify-content: space-between; padding: 9mm 15mm 12mm; }
  .cov-masthead { display: flex; justify-content: space-between; align-items: center; border-bottom: 1.2px solid rgba(43, 39, 35, 0.24); padding-bottom: 7px; }
  .cov-brand { font-size: 16pt; font-weight: 900; letter-spacing: 0.16em; color: #2b2723; }
  .cov-edition { font-size: 11.5pt; font-weight: 600; letter-spacing: 0.12em; color: #6b6359; }
  .cov-title-block { text-align: center; margin: 10mm 0 5mm; }
  .cov-title { font-size: 46pt; font-weight: 900; line-height: 1.22; letter-spacing: -0.025em; color: #2b2723; margin: 0; }
  .cov-sub { font-size: 16pt; color: #5c544a; margin: 10px 0 0; font-weight: 500; }
  .cov-hero-wrap { display: flex; justify-content: center; align-items: center; flex: 1; min-height: 0; padding: 4mm 0; }
  .cov-hero-img { max-height: 205mm; width: auto; max-width: 100%; border-radius: 24px; object-fit: contain; box-shadow: 0 12px 38px rgba(43, 39, 35, 0.12); }
  .cov-toc-wrap { padding-top: 5mm; }
  .cov-toc-heading { font-size: 12.5pt; font-weight: 800; letter-spacing: 0.16em; color: #6b6359; margin-bottom: 8px; }
  .cov-toc-grid { display: grid; grid-template-columns: repeat(2, 1fr); column-gap: 16mm; }
  .cov-toc-row { display: flex; align-items: baseline; gap: 10px; padding: 8px 0; border-bottom: 0.9px solid rgba(110, 96, 78, 0.22); }
  .cov-toc-num { font-size: 13.5pt; font-weight: 900; letter-spacing: 0.06em; width: 30px; flex-shrink: 0; }
  .cov-toc-kr { font-size: 15pt; font-weight: 800; color: #2b2723; white-space: nowrap; }
  .cov-toc-en { font-size: 11.5pt; color: #786f64; margin-left: auto; text-align: right; white-space: nowrap; }
  .cov-colophon { display: flex; justify-content: space-between; font-size: 11.5pt; color: #786f64; padding-top: 10px; margin-top: 10px; border-top: 0.9px solid rgba(110, 96, 78, 0.2); }

  /* === MONTH 1 (English season labels + exact 16:9 banner + big B3 calendar) === */
  .m1-wrap { display: flex; flex-direction: column; gap: 8px; width: 100%; height: 100%; justify-content: space-between; }
  .m1-top-split { display: flex; align-items: stretch; justify-content: space-between; gap: 6mm; flex-shrink: 0; }
  .m1-banner-wrap { width: 144mm; height: 81mm; border-radius: 16px; overflow: hidden; flex-shrink: 0; }
  .m1-banner-img { width: 144mm; height: 81mm; object-fit: cover; display: block; }
  .m1-seasons-col { flex: 1; display: flex; flex-direction: column; justify-content: space-between; gap: 2mm; min-width: 0; }
  .m1-season-strip { border-radius: 11px; padding: 2.5px 8px; display: flex; align-items: center; justify-content: space-between; gap: 4px; }
  .m1-season-name { font-size: 13pt; font-weight: 900; white-space: nowrap; width: 26mm; text-align: left; }
  .m1-season-months { display: flex; gap: 2.5mm; align-items: center; }
  .m1-mon-item { display: flex; flex-direction: column; align-items: center; gap: 1px; }
  .m1-mon-kr { font-size: 9pt; font-weight: 700; color: #5c544a; line-height: 1; }
  .m1-cal-sheet { background: rgba(255, 253, 248, 0.72); border-radius: 18px; padding: 8px 4px; flex: 1; display: flex; flex-direction: column; justify-content: space-between; }
  .m1-cal-row { display: grid; grid-template-columns: repeat(7, 44.5mm); justify-content: center; gap: 1.4mm; }
  .m1-cal-body { flex: 1; align-content: space-evenly; }
  .m1-day-head { display: flex; flex-direction: column; align-items: center; gap: 3px; padding-bottom: 5px; border-bottom: 1.1px solid rgba(110, 96, 78, 0.25); }
  .m1-day-head.sun .m1-day-kr { color: #b55748; }
  .m1-day-head.sat .m1-day-kr { color: #3b6982; }
  .m1-day-kr { font-size: 12.5pt; font-weight: 800; color: #4f4840; }
  .m1-cell { height: 39mm; border-bottom: 0.9px solid rgba(110, 96, 78, 0.16); padding: 3px 1px; display: flex; flex-direction: column; align-items: center; justify-content: space-between; }
  .m1-cell.empty { border-bottom-color: transparent; }
  .m1-cell.sun .m1-num { color: #b55748; }
  .m1-cell.sat .m1-num { color: #3b6982; }
  .m1-cell.key { background: rgba(59, 105, 130, 0.08); border-radius: 10px; border-bottom-color: rgba(59, 105, 130, 0.28); }
  .m1-num { font-size: 18pt; font-weight: 800; color: #3d3730; line-height: 1.05; }
  .m1-spacer { height: 19mm; }

  /* === MONTH 2: Feelings === */
  .m2-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px 10px; width: 100%; height: 100%; align-content: space-evenly; }
  .m2-item { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; text-align: center; }
  .m2-img { height: 52mm; max-width: 100%; width: auto; object-fit: contain; display: block; }

  /* === MONTH 3: Real Wooden Palette + Shapes === */
  .m3-wrap { display: flex; flex-direction: column; width: 100%; height: 100%; justify-content: space-between; }
  .m3-palette-orbit { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 2px 0; }
  .m3-orbit-top, .m3-orbit-bot { display: flex; justify-content: center; gap: 10px; }
  .m3-orbit-mid { display: flex; align-items: center; justify-content: space-between; width: 100%; gap: 4px; }
  .m3-orbit-side { display: flex; flex-direction: column; gap: 8px; width: 76mm; }
  .m3-orbit-side.left { align-items: flex-start; }
  .m3-orbit-side.right { align-items: flex-end; }
  .m3-palette-center { flex: 1; display: flex; justify-content: center; align-items: center; }
  .m3-palette-img { width: 148mm; max-width: 100%; height: auto; object-fit: contain; display: block; }
  .m3-c-item { display: flex; flex-direction: column; align-items: center; gap: 2px; }
  .m3-c-label { display: inline-flex; align-items: center; gap: 6px; }
  .m3-dot { width: 13px; height: 13px; border-radius: 999px; display: inline-block; flex-shrink: 0; }
  .m3-shapes-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px 8px; padding-top: 3px; }
  .m3-shape-item { display: flex; flex-direction: column; align-items: center; gap: 3px; }
  .m3-shape-img { height: 35mm; max-width: 54mm; width: auto; object-fit: contain; display: block; }

  /* === MONTH 4: Seasons + Weather === */
  .m4-wrap { display: flex; flex-direction: column; width: 100%; height: 100%; justify-content: space-between; }
  .m4-seasons-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px 16px; }
  .m4-season-item { display: flex; flex-direction: column; align-items: center; gap: 4px; }
  .m4-season-img { height: 66mm; width: auto; max-width: 100%; border-radius: 22px; object-fit: contain; display: block; }
  .m4-season-caption { display: flex; align-items: baseline; gap: 8px; }
  .m4-months { font-size: 12pt; font-weight: 600; color: #6b6359; }
  .m4-weather-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px 8px; }
  .m4-weather-item { display: flex; flex-direction: column; align-items: center; gap: 3px; }
  .m4-weather-img { height: 38mm; max-width: 54mm; width: auto; object-fit: contain; display: block; }

  /* === MONTH 5: Singular Body Parts + Leader Lines + 5 Senses === */
  .m5-wrap { display: flex; flex-direction: column; width: 100%; height: 100%; justify-content: space-evenly; gap: 10px; }
  .m5-stage { position: relative; width: 320mm; height: 220mm; flex-shrink: 0; margin: 0 auto; }
  .m5-child-img { position: absolute; left: 89mm; top: 4mm; width: 142mm; height: 212mm; object-fit: contain; display: block; }
  .m5-leader-svg { position: absolute; inset: 0; width: 320mm; height: 220mm; pointer-events: none; }
  .m5-abs-label { position: absolute; width: 82mm; display: flex; flex-direction: column; align-items: center; gap: 2px; }
  .m5-senses-band { border-top: 1.1px solid rgba(110, 96, 78, 0.24); padding-top: 10px; flex-shrink: 0; }
  .m5-senses-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; }
  .m5-sense-item { display: flex; flex-direction: column; align-items: center; gap: 3px; text-align: center; }
  .m5-sense-img { width: 36mm; height: 36mm; border-radius: 14px; object-fit: cover; display: block; }
  .m5-sense-pair { font-size: 12.5pt; color: #3d3730; line-height: 1.15; }
  .m5-sense-pair strong { color: #3d7673; font-weight: 900; }
  .m5-sense-en-hint { font-size: 10.5pt; color: #786f64; font-weight: 600; line-height: 1; }

  /* === MONTH 6 & 11: B3 Overflow-Proof Stacked Opposites === */
  .m6-wrap { width: 100%; height: 100%; display: flex; flex-direction: column; justify-content: center; }
  .opp-grid { display: grid; grid-template-columns: repeat(2, 1fr); column-gap: 8mm; width: 100%; }
  .opp-grid.lg { height: 100%; align-content: stretch; }
  .opp-row { display: flex; align-items: center; justify-content: space-between; gap: 2mm; border-bottom: 1px solid rgba(110, 96, 78, 0.22); min-width: 0; overflow: hidden; }
  .opp-row.lg { padding: 4px 0; }
  .opp-row.sm { padding: 3px 0; }
  .opp-left-col { width: 74mm; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2.5px; flex-shrink: 0; text-align: center; }
  .opp-left-top { display: flex; align-items: center; justify-content: center; gap: 5mm; width: 100%; }
  .opp-right-col { width: 74mm; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2.5px; flex-shrink: 0; }
  .opp-right-top { display: flex; align-items: center; justify-content: center; gap: 5mm; width: 100%; }
  .opp-img-lg { width: 24mm; height: 24mm; border-radius: 11px; object-fit: cover; flex-shrink: 0; }
  .opp-img-sm { width: 18mm; height: 18mm; border-radius: 8px; object-fit: cover; flex-shrink: 0; }
  .opp-en { font-size: 23pt; font-weight: 900; color: #2b2723; line-height: 1.06; letter-spacing: -0.02em; min-height: 22mm; display: inline-flex; align-items: center; justify-content: center; text-align: center; }
  .opp-kr { font-size: 12pt; font-weight: 600; color: #6b6359; }
  .opp-right-kr { font-size: 12.5pt; font-weight: 700; color: #3d3730; white-space: nowrap; }
  .opp-arrow { font-size: 14pt; font-weight: 700; color: #9c9284; flex-shrink: 0; width: 6mm; text-align: center; }
  .opp-popo-note { justify-content: center; gap: 16px; border-bottom: none; }
  .opp-popo-img { width: 32mm; height: 32mm; border-radius: 999px; object-fit: cover; }
  .opp-note-text { display: flex; flex-direction: column; gap: 4px; font-size: 14.5pt; color: #4f4840; }
  .opp-note-text span { font-size: 13pt; color: #786f64; }

  /* === MONTH 7: Clamshell Pearls + Direct Runner Labels === */
  .m7-wrap { display: flex; flex-direction: column; justify-content: space-between; width: 100%; height: 100%; gap: 7px; }
  .m7-section { display: flex; flex-direction: column; gap: 4px; }
  .m7-clam-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px 6px; }
  .m7-clam-item { display: flex; flex-direction: column; align-items: center; gap: 2px; }
  .m7-clam-img { height: 34mm; width: auto; max-width: 100%; object-fit: contain; display: block; }
  .m7-grid-5 { display: grid; grid-template-columns: repeat(5, 1fr); gap: 5px 6px; }
  .m7-big-chip { background: rgba(158, 120, 53, 0.08); border-radius: 12px; padding: 3px 3px 4px; display: flex; flex-direction: column; align-items: center; gap: 2px; }
  .m7-ord-chip { background: rgba(59, 105, 130, 0.07); border-radius: 12px; padding: 3px 3px 4px; display: flex; flex-direction: column; align-items: center; gap: 2px; }
  .m7-num { font-size: 17pt; font-weight: 900; color: #2b2723; line-height: 1; }
  .m7-rank-row { display: inline-flex; align-items: baseline; gap: 6px; font-size: 12pt; color: #5c544a; }
  .m7-rank-row strong { font-size: 15.5pt; font-weight: 900; color: #2b2723; }
  .m7-race-frame { position: relative; width: 248mm; height: 139.5mm; margin: 0 auto; border-radius: 18px; overflow: hidden; }
  .m7-race-img { width: 248mm; height: 139.5mm; object-fit: contain; display: block; }
  .m7-race-svg { position: absolute; inset: 0; width: 248mm; height: 139.5mm; pointer-events: none; }
  .m7-runner-slot { position: absolute; }

  /* === MONTH 8: GIANT 124mm Clock + 36mm Mini Clocks + Large Day Sky === */
  .m8-wrap { display: flex; flex-direction: column; justify-content: space-between; width: 100%; height: 100%; gap: 6px; }
  .m8-band-top { display: flex; align-items: center; justify-content: space-between; gap: 8mm; }
  .m8-big-clock-col { width: 126mm; flex-shrink: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; }
  .m8-big-clock-img { width: 116mm; height: 116mm; object-fit: contain; display: block; }
  .m8-live-builder { display: flex; align-items: center; justify-content: center; gap: 3px; width: 100%; }
  .m8-live-label { font-size: 13pt; font-weight: 900; color: #2b2723; white-space: nowrap; }
  .m8-grid-2x2 { flex: 1; display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px 6px; }
  .m8-grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px 6px; }
  .m8-clock-card { display: flex; flex-direction: column; align-items: center; gap: 2px; text-align: center; border-bottom: 0.9px solid rgba(110, 96, 78, 0.18); padding-bottom: 3px; }
  .m8-clock-sub { font-size: 12.5pt; color: #4f4840; font-weight: 700; line-height: 1.1; white-space: nowrap; }
  .m8-dig { color: #9e7835; font-weight: 900; }
  .m8-mini-clock { position: relative; width: 36mm; height: 36mm; flex-shrink: 0; }
  .m8-mini-clock-img { width: 36mm; height: 36mm; object-fit: contain; display: block; }
  .m8-hand { position: absolute; left: 50%; top: 50%; transform-origin: 50% 100%; border-radius: 99px; }
  .m8-hour { width: 3.8px; height: 9.3mm; background: #2b2723; }
  .m8-min { width: 2.6px; height: 13.1mm; background: #3b6982; }
  .m8-pin { position: absolute; left: 50%; top: 50%; width: 7px; height: 7px; border-radius: 999px; background: #2b2723; transform: translate(-50%, -50%); }
  .m8-sky-section { flex-shrink: 0; }
  .m8-sky-frame { width: 224mm; height: 126mm; margin: 0 auto; border-radius: 18px; overflow: hidden; }
  .m8-sky-img { width: 224mm; height: 126mm; object-fit: contain; display: block; }
  .m8-tod-row { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; margin-top: 5px; }
  .m8-tod-item { display: flex; flex-direction: column; align-items: center; gap: 2px; text-align: center; }

  /* === MONTH 9: 7 Positions + Intuitive Popo Direction Board + Listening Track + Compass === */
  .m9-wrap { display: flex; flex-direction: column; justify-content: space-between; width: 100%; height: 100%; gap: 7px; }
  .m9-pos-rows { display: flex; flex-direction: column; gap: 8px; }
  .m9-pos-row-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
  .m9-pos-row-3 { display: flex; justify-content: center; gap: 14mm; }
  .m9-pos-item { display: flex; flex-direction: column; align-items: center; gap: 3px; text-align: center; }
  .m9-pos-img { height: 42mm; max-width: 56mm; width: auto; object-fit: contain; display: block; }
  .m9-bottom-split { display: flex; align-items: stretch; justify-content: space-between; gap: 8mm; }
  .m9-dir-panel { width: 196mm; flex-shrink: 0; display: flex; flex-direction: column; gap: 6px; }
  .m9-dir-row-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
  .m9-dir-row-2 { display: flex; justify-content: center; gap: 16mm; }
  .m9-dir-card { display: flex; flex-direction: column; align-items: center; gap: 2.5px; text-align: center; }
  .m9-dir-img { height: 32mm; max-width: 48mm; width: auto; object-fit: contain; display: block; }
  .m9-listen-box { margin-top: 3px; background: rgba(81, 120, 93, 0.09); border-radius: 14px; padding: 7px 6px; display: flex; flex-direction: column; gap: 6px; }
  .m9-listen-title { font-size: 12pt; font-weight: 900; color: #3f6149; text-align: center; }
  .m9-listen-track { display: flex; align-items: center; justify-content: center; gap: 2.2mm; }
  .m9-track-step { position: relative; display: inline-flex; align-items: center; }
  .m9-step-badge { position: absolute; left: -2.2mm; top: -2.2mm; width: 6mm; height: 6mm; border-radius: 999px; background: #51785d; color: #fff; font-size: 9pt; font-weight: 900; display: inline-flex; align-items: center; justify-content: center; z-index: 2; }
  .m9-track-arrow { font-size: 14pt; font-weight: 900; color: #51785d; flex-shrink: 0; line-height: 1; }
  .m9-compass-panel { width: 116mm; flex-shrink: 0; display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 10px; border-left: 1px solid rgba(110, 96, 78, 0.22); padding-left: 4mm; }
  .m9-compass-title { font-size: 13.5pt; font-weight: 800; color: #51785d; text-align: center; }
  .m9-compass-cross { display: flex; flex-direction: column; align-items: center; gap: 8px; width: 100%; }
  .m9-cp-cell { display: flex; flex-direction: column; align-items: center; gap: 3px; }
  .m9-cp-mid { display: flex; align-items: center; justify-content: center; gap: 1mm; width: 100%; }
  .m9-compass-img { width: 22mm; height: 22mm; object-fit: contain; flex-shrink: 0; }

  /* === MONTH 10: Classroom + Interactive Speech-Bubble Scene === */
  .m10-wrap { display: flex; flex-direction: column; justify-content: space-between; width: 100%; height: 100%; gap: 4px; }
  .m10-list-block { display: flex; flex-direction: column; gap: 2px; }
  .m10-phrase-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 2px 6mm; }
  .m10-phrase-row { display: flex; align-items: center; justify-content: space-between; gap: 3px; border-bottom: 0.8px solid rgba(110, 96, 78, 0.16); padding: 1px 0; }
  .m10-phrase-kr { font-size: 10pt; font-weight: 700; color: #4f4840; line-height: 1.12; flex: 1; min-width: 0; }
  .m10-scene-wrap { position: relative; width: 249mm; height: 140mm; margin: 0 auto; border-radius: 18px; overflow: hidden; flex-shrink: 0; }
  .m10-scene-img { width: 249mm; height: 140mm; object-fit: cover; display: block; }
  .m10-bubble { position: absolute; background: rgba(255, 253, 248, 0.95); border-radius: 16px; padding: 2px 4px 4px; display: flex; flex-direction: column; align-items: center; gap: 1px; box-shadow: 0 4px 14px rgba(43, 39, 35, 0.16); }
  .m10-bubble-who { font-size: 9.5pt; font-weight: 800; color: #b5654d; letter-spacing: 0.04em; line-height: 1; }
  .m10-b-teacher { left: 6mm; top: 2mm; }
  .m10-b-hand { left: 127mm; top: 2mm; }
  .m10-b-student { left: 127mm; top: 39mm; }
  .m10-tail { position: absolute; width: 0; height: 0; }
  .m10-tail.left { left: 38mm; bottom: -11px; border-left: 8px solid transparent; border-right: 8px solid transparent; border-top: 12px solid rgba(255, 253, 248, 0.95); }
  .m10-tail.down { bottom: -11px; left: 48mm; border-left: 8px solid transparent; border-right: 8px solid transparent; border-top: 12px solid rgba(255, 253, 248, 0.95); }
  .m10-tail.down-left { bottom: -11px; left: 30mm; border-left: 8px solid transparent; border-right: 8px solid transparent; border-top: 12px solid rgba(255, 253, 248, 0.95); }

  /* === MONTH 11: Extended Opposites + Punctuation (ALL 8 clean sentences, NO hint text) === */
  .m11-wrap { display: flex; flex-direction: column; justify-content: space-between; width: 100%; height: 100%; }
  .m11-punct-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 9px 12px; }
  .m11-punct-item { display: flex; flex-direction: column; align-items: center; gap: 3px; border-bottom: 0.9px solid rgba(110, 96, 78, 0.16); padding-bottom: 6px; }
  .m11-punct-head { display: inline-flex; align-items: baseline; gap: 10px; }
  .m11-sym { font-size: 26pt; font-weight: 900; color: #a95c68; line-height: 1; }
  .m11-sent-grid-2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px 12mm; }
  .m11-sent-row { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; border-bottom: 1px solid rgba(110, 96, 78, 0.22); padding: 6px 2px; min-height: 26mm; }
  .m11-sent-en { font-size: 15pt; font-weight: 800; color: #2b2723; line-height: 1.2; }
  .m11-stamp { border: 1.6px dashed #a95c68; background: rgba(255, 253, 248, 0.9); font-weight: 900; color: #a95c68; }

  /* === MONTH 12: Ocean Mart + Math + Money + Interactive Phone Keypad === */
  .m12-wrap { display: flex; flex-direction: column; justify-content: space-between; width: 100%; height: 100%; gap: 6px; }
  .m12-top-split { display: flex; align-items: center; justify-content: space-between; gap: 8mm; }
  .m12-hero-wrap { width: 144mm; height: 81mm; border-radius: 16px; overflow: hidden; flex-shrink: 0; }
  .m12-hero-img { width: 144mm; height: 81mm; object-fit: cover; display: block; }
  .m12-sym-panel { flex: 1; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
  .m12-sym-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px 4px; }
  .m12-sym-item { display: flex; flex-direction: column; align-items: center; gap: 3px; }
  .m12-sym { font-size: 24pt; font-weight: 900; color: #3d7673; line-height: 1; }
  .m12-eq-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px 8px; margin-top: 3px; }
  .m12-eq-item { display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 5px 0; border-bottom: 0.9px solid rgba(110, 96, 78, 0.16); }
  .m12-eq-disp { font-size: 18pt; font-weight: 900; color: #2b2723; }
  .m12-mart-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px 8px; }
  .m12-mart-item { display: flex; flex-direction: column; align-items: center; gap: 4px; }
  .coin-disc { width: 19mm; height: 19mm; border-radius: 999px; display: inline-flex; align-items: center; justify-content: center; font-size: 13pt; font-weight: 900; color: #fff; box-shadow: inset 0 -3px 0 rgba(0, 0, 0, 0.15); }
  .coin-disc.copper { background: #b5654d; }
  .coin-disc.silver { background: #7f8b94; }
  .coin-disc.silver.sm { width: 16mm; height: 16mm; font-size: 11.5pt; }
  .coin-disc.silver.lg { width: 21mm; height: 21mm; font-size: 13.5pt; }
  .price-tag { background: #f2e8d5; border: 1.2px solid #c7b89c; border-radius: 8px; padding: 4px 14px; font-size: 15.5pt; font-weight: 900; color: #3d3730; }
  .m12-phone-grid-split { display: flex; align-items: center; justify-content: space-between; gap: 8mm; width: 100%; }
  .m12-dialer { width: 96mm; flex-shrink: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: 3mm; background: rgba(255, 253, 248, 0.86); border: 1.2px solid rgba(61, 118, 115, 0.30); border-radius: 16px; padding: 4mm; }
  .m12-dial-btn { background: #fdfaf2; border: 1px solid rgba(110, 96, 78, 0.22); border-radius: 11px; padding: 3px 2px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.5px; height: 18mm; }
  .m12-dial-btn.zero { background: rgba(61, 118, 115, 0.16); border: 1.8px solid #3d7673; }
  .m12-dial-num { font-size: 19pt; font-weight: 900; color: #2b2723; line-height: 1; }
  .m12-dial-en { font-size: 10.5pt; font-weight: 800; color: #3d7673; line-height: 1.05; }
  .m12-dial-practice { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: center; gap: 6mm; }
  .m12-lcd-box { background: rgba(255, 253, 248, 0.9); border: 1.3px solid rgba(61, 118, 115, 0.34); border-radius: 16px; padding: 6mm 6mm; display: flex; flex-direction: column; gap: 4mm; }
  .m12-lcd-title { font-size: 13pt; font-weight: 900; color: #3d7673; letter-spacing: 0.04em; }
  .m12-lcd-row { display: flex; align-items: center; gap: 2.5mm; flex-wrap: nowrap; }
  .m12-lcd-prefix { font-size: 22pt; font-weight: 900; color: #2b2723; white-space: nowrap; }
  .m12-emg-row { display: flex; align-items: center; gap: 4mm; flex-wrap: nowrap; }
  .m12-builder-label { font-size: 15pt; font-weight: 900; color: #2b2723; white-space: nowrap; }
  .m12-dash { font-size: 18pt; font-weight: 900; color: #786f64; }
  .m12-builder-slots { display: flex; align-items: center; gap: 2mm; flex-shrink: 0; }
  .m12-oh-note { font-size: 12pt; color: #3d7673; font-weight: 700; background: rgba(61, 118, 115, 0.10); padding: 4px 12px; border-radius: 10px; }

  /* === 1:1 CUTOUT CARD SHEET (B3 NATIVE SINGLE & PACKED) === */
  .cut-scale-note { font-size: 12pt; font-weight: 700; color: #6b6359; white-space: nowrap; }
  .cut-body { flex: 1; display: flex; flex-direction: column; justify-content: flex-start; gap: 12px; padding: 10px 0; overflow: hidden; }
  .cut-body.packed { gap: 7px; padding: 6px 0; }
  .cut-month-banner { font-size: 13.5pt; font-weight: 900; letter-spacing: 0.04em; border-bottom: 1.5px solid rgba(110, 96, 78, 0.25); padding-bottom: 3px; margin-top: 4px; }
  .cut-section { display: flex; flex-direction: column; gap: 5px; }
  .cut-sec-title { font-size: 12.5pt; font-weight: 800; color: #3d3730; padding-left: 8px; border-left: 4px solid #3b6982; line-height: 1.2; }
  .cut-dim { font-weight: 600; color: #6b6359; font-size: 10.5pt; margin-left: 6px; }
  .cut-flex-wrap { display: flex; flex-wrap: wrap; gap: 4mm; align-items: flex-start; }
  .cut-card { position: relative; background: #ffffff; border: 1.6px dashed #6b6359; }
  .cut-m-tag { position: absolute; left: 3px; top: 1.5px; font-size: 7.2pt; font-weight: 800; opacity: 0.7; line-height: 1; pointer-events: none; }
  .cut-en { font-weight: 800; color: #2b2723; line-height: 1.1; white-space: normal; word-break: keep-all; overflow-wrap: break-word; }
  .cut-sym-lg { font-size: 32pt; font-weight: 900; }
  .cut-bonus { border: 1.6px dashed rgba(110, 96, 78, 0.36); border-radius: 14px; padding: 8px 14px; }
  .cut-bonus-title { font-size: 12.5pt; font-weight: 800; margin-bottom: 6px; }
  .bonus-row { display: flex; align-items: center; gap: 18px; flex-wrap: wrap; }
  .marker-cutout-today { width: 38mm; height: 22mm; border-radius: 11px; border: 1.8px dashed #3b6982; background: #fff; display: inline-flex; align-items: center; justify-content: center; gap: 4px; font-size: 12pt; font-weight: 900; color: #3b6982; }
  .marker-cutout { display: inline-flex; align-items: center; gap: 10px; padding: 6px 18px; border-radius: 999px; border: 1.8px dashed #9e7835; background: #fff; font-size: 14pt; font-weight: 900; color: #9e7835; }
  .marker-popo { width: 30px; height: 30px; border-radius: 999px; object-fit: cover; }
  .marker-popo.lg { width: 42px; height: 42px; }
  .clock-hands-1to1 { display: flex; flex-wrap: wrap; align-items: center; gap: 22px; }
  .clock-hand-item { display: flex; flex-direction: column; gap: 5px; }
  .hand-dim-label { font-size: 12pt; font-weight: 700; color: #4f4840; }
  .pos-token-28 { width: 28mm; height: 28mm; border-radius: 999px; border: 1.8px dashed #51785d; background: #fff; display: inline-flex; align-items: center; justify-content: center; overflow: hidden; padding: 2px; }
  .pos-token-28.ball { border-color: #b5654d; }
  .token-fill-img { width: 100%; height: 100%; object-fit: cover; border-radius: 999px; display: block; }
  .cut-colophon { font-size: 11pt; color: #8b8277; border-top: 0.9px solid rgba(110, 96, 78, 0.2); padding-top: 5px; text-align: right; flex-shrink: 0; }

  @media print {
    body { background: #fff; }
    .toolbar { display: none; }
    .preview-scaler { zoom: ${spec.zoom}; }
    .page { margin: 0; border-radius: 0; box-shadow: none; width: 340mm; height: 491mm; }
  }
</style>
</head>
<body>
  <div class="toolbar">
    <span>포포와 함께하는 생활영어 12개월 ${docLabel} · ${escHtml(spec.labelKr)} · 총 ${pages.length}쪽</span>
    <button onclick="window.print()">PDF 저장 / 인쇄하기</button>
  </div>
  <div class="preview-scaler">${pages.join("")}</div>
</body>
</html>`;

  const win = preOpenedWindow && !preOpenedWindow.closed
    ? preOpenedWindow
    : window.open("", "_blank", "width=960,height=1080");
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}

export {
  renderCoverGuidePage as _renderCoverGuidePage,
  renderBoardPage as _renderBoardPage,
  renderCutoutPage as _renderCutoutPage,
  renderPackedCutoutPages as _renderPackedCutoutPages,
  PAPER_SPECS as _PAPER_SPECS
};
