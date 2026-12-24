import QRCode from "qrcode";
import {
  getCalendarMonthKit,
  LIFE_BASICS_CALENDAR_MONTHS,
  type CalendarKitCard,
  type CalendarMonthKit
} from "../../data/lifeBasicsCalendarKit";
import type { PositionKey, ShapeKey } from "../../data/lifeBasicsCurriculum";
import { escHtml } from "./worksheetRuledSvg";

export type LifeBasicsCalendarBoardMode = "both" | "guided" | "challenge";

export interface PrintLifeBasicsCalendarOptions {
  months: number[];
  boardMode: LifeBasicsCalendarBoardMode;
  includeCutoutCards: boolean;
  includeQrAudio: boolean;
  includeCoverAndGuide?: boolean;
  academyName?: string;
  assetOrigin?: string;
  preOpenedWindow?: Window | null;
}

function renderShapeInlineSvg(shape: ShapeKey, size = 34): string {
  const fill = "#0284c7";
  if (shape === "circle") {
    return `<svg width="${size}" height="${size}" viewBox="0 0 100 100"><circle cx="50" cy="50" r="38" fill="${fill}"/></svg>`;
  }
  if (shape === "square") {
    return `<svg width="${size}" height="${size}" viewBox="0 0 100 100"><rect x="16" y="16" width="68" height="68" rx="6" fill="${fill}"/></svg>`;
  }
  if (shape === "triangle") {
    return `<svg width="${size}" height="${size}" viewBox="0 0 100 100"><polygon points="50,14 88,84 12,84" fill="${fill}"/></svg>`;
  }
  if (shape === "rectangle") {
    return `<svg width="${size}" height="${size}" viewBox="0 0 100 100"><rect x="10" y="26" width="80" height="48" rx="6" fill="${fill}"/></svg>`;
  }
  if (shape === "star") {
    return `<svg width="${size}" height="${size}" viewBox="0 0 100 100"><polygon points="50,10 61,36 90,38 68,57 75,85 50,70 25,85 32,57 10,38 39,36" fill="${fill}"/></svg>`;
  }
  if (shape === "heart") {
    return `<svg width="${size}" height="${size}" viewBox="0 0 100 100"><path d="M50 86 C20 66 10 48 10 33 C10 20 20 12 31 12 C40 12 46 18 50 25 C54 18 60 12 69 12 C80 12 90 20 90 33 C90 48 80 66 50 86 Z" fill="${fill}"/></svg>`;
  }
  if (shape === "oval") {
    return `<svg width="${size}" height="${size}" viewBox="0 0 100 100"><ellipse cx="50" cy="50" rx="42" ry="28" fill="${fill}"/></svg>`;
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100"><polygon points="50,10 86,50 50,90 14,50" fill="${fill}"/></svg>`;
}

function renderWeatherInlineSvg(id: string, size = 34): string {
  if (id === "sunny") {
    return `<svg width="${size}" height="${size}" viewBox="0 0 48 48"><circle cx="24" cy="24" r="10" fill="#eab308"/><g stroke="#d97706" stroke-width="3" stroke-linecap="round"><line x1="24" y1="5" x2="24" y2="10"/><line x1="24" y1="38" x2="24" y2="43"/><line x1="5" y1="24" x2="10" y2="24"/><line x1="38" y1="24" x2="43" y2="24"/><line x1="11" y1="11" x2="14" y2="14"/><line x1="34" y1="34" x2="37" y2="37"/><line x1="37" y1="11" x2="34" y2="14"/><line x1="14" y1="34" x2="11" y2="37"/></g></svg>`;
  }
  if (id === "cloudy") {
    return `<svg width="${size}" height="${size}" viewBox="0 0 48 48"><path d="M14 34h21a8 8 0 0 0 1-15.9A10 10 0 0 0 16.4 16 7 7 0 0 0 14 34Z" fill="#94a3b8"/></svg>`;
  }
  if (id === "rainy") {
    return `<svg width="${size}" height="${size}" viewBox="0 0 48 48"><path d="M14 27h21a7 7 0 0 0 1-13.9A9 9 0 0 0 17 11a6 6 0 0 0-3 16Z" fill="#64748b"/><g stroke="#0284c7" stroke-width="3" stroke-linecap="round"><line x1="16" y1="33" x2="14" y2="40"/><line x1="24" y1="33" x2="22" y2="40"/><line x1="32" y1="33" x2="30" y2="40"/></g></svg>`;
  }
  if (id === "snowy") {
    return `<svg width="${size}" height="${size}" viewBox="0 0 48 48"><path d="M14 27h21a7 7 0 0 0 1-13.9A9 9 0 0 0 17 11a6 6 0 0 0-3 16Z" fill="#94a3b8"/><g fill="#38bdf8"><circle cx="16" cy="35" r="2.8"/><circle cx="24" cy="39" r="2.8"/><circle cx="32" cy="35" r="2.8"/></g></svg>`;
  }
  if (id === "windy") {
    return `<svg width="${size}" height="${size}" viewBox="0 0 48 48" fill="none" stroke="#0d9488" stroke-width="3.2" stroke-linecap="round"><path d="M6 19h25a5 5 0 1 0-5-5"/><path d="M6 27h30a4 4 0 1 1-4 4"/><path d="M10 35h14"/></svg>`;
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 48 48"><rect x="19" y="8" width="10" height="22" rx="5" fill="#e2e8f0" stroke="#475569" stroke-width="2.5"/><circle cx="24" cy="34" r="8" fill="${id === "cold" ? "#0284c7" : "#dc4a3a"}"/><rect x="22" y="${id === "hot" ? 13 : id === "warm" ? 19 : 24}" width="4" height="${id === "hot" ? 17 : id === "warm" ? 11 : 6}" fill="${id === "cold" ? "#0284c7" : "#dc4a3a"}"/></svg>`;
}

function renderPositionInlineSvg(position: PositionKey, size = 48): string {
  const ground = `<line x1="8" y1="86" x2="112" y2="86" stroke="#cbd5e1" stroke-width="2.5" stroke-linecap="round"/>`;
  let body = "";
  if (position === "in") {
    body = `<rect x="34" y="42" width="52" height="44" rx="5" fill="#f5ebd6" stroke="#b49b72" stroke-width="2.5"/><circle cx="60" cy="46" r="13" fill="#0284c7"/><rect x="34" y="54" width="52" height="32" rx="4" fill="#f5ebd6" stroke="#b49b72" stroke-width="2.5"/>`;
  } else if (position === "on") {
    body = `<rect x="34" y="46" width="52" height="40" rx="5" fill="#f5ebd6" stroke="#b49b72" stroke-width="2.5"/><circle cx="60" cy="31" r="13" fill="#0284c7"/>`;
  } else if (position === "under") {
    body = `<rect x="26" y="24" width="68" height="12" rx="3" fill="#f5ebd6" stroke="#b49b72" stroke-width="2.5"/><line x1="32" y1="36" x2="32" y2="86" stroke="#b49b72" stroke-width="4"/><line x1="88" y1="36" x2="88" y2="86" stroke="#b49b72" stroke-width="4"/><circle cx="60" cy="71" r="13" fill="#0284c7"/>`;
  } else if (position === "next_to") {
    body = `<rect x="20" y="44" width="44" height="42" rx="5" fill="#f5ebd6" stroke="#b49b72" stroke-width="2.5"/><circle cx="84" cy="71" r="13" fill="#0284c7"/>`;
  } else if (position === "between") {
    body = `<rect x="12" y="46" width="28" height="40" rx="4" fill="#f5ebd6" stroke="#b49b72" stroke-width="2.5"/><rect x="80" y="46" width="28" height="40" rx="4" fill="#f5ebd6" stroke="#b49b72" stroke-width="2.5"/><circle cx="60" cy="71" r="13" fill="#0284c7"/>`;
  } else if (position === "behind") {
    body = `<circle cx="76" cy="40" r="13" fill="#0284c7"/><rect x="34" y="42" width="52" height="44" rx="5" fill="#f5ebd6" stroke="#b49b72" stroke-width="2.5"/>`;
  } else {
    body = `<rect x="34" y="34" width="52" height="44" rx="5" fill="#f5ebd6" stroke="#b49b72" stroke-width="2.5"/><circle cx="48" cy="72" r="13" fill="#0284c7"/>`;
  }
  return `<svg width="${size}" height="${Math.round((size * 5) / 6)}" viewBox="0 0 120 100">${ground}${body}</svg>`;
}

function renderDirectionInlineSvg(dir: string, size = 28): string {
  const pathMap: Record<string, string> = {
    left: "M38 24H12M12 24l10-10M12 24l10 10",
    right: "M10 24h26M36 24L26 14M36 24L26 34",
    up: "M24 38V12M24 12L14 22M24 12l10 10",
    down: "M24 10v26M24 36L14 26M24 36l10-10",
    turn_left: "M32 38V24a8 8 0 0 0-8-8H12M12 16l8-8M12 16l8 8",
    turn_right: "M16 38V24a8 8 0 0 1 8-8h12M36 16l-8-8M36 16l-8 8"
  };
  return `<svg width="${size}" height="${size}" viewBox="0 0 48 48" fill="none" stroke="#0369a1" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="${pathMap[dir] || pathMap.right}"/></svg>`;
}

function renderClockFaceInlineSvg(hour: number | null, minute: number | null, size = 56): string {
  const nums = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
    .map((n, idx) => {
      const ang = ((idx * 30 - 90) * Math.PI) / 180;
      const x = (100 + Math.cos(ang) * 68).toFixed(1);
      const y = (100 + Math.sin(ang) * 68 + 6).toFixed(1);
      return `<text x="${x}" y="${y}" text-anchor="middle" font-size="16" font-weight="800" fill="#334155">${n}</text>`;
    })
    .join("");
  let hands = "";
  if (hour !== null && minute !== null) {
    const hAngle = ((hour % 12) + minute / 60) * 30;
    const mAngle = minute * 6;
    hands = `
      <line x1="100" y1="100" x2="100" y2="54" stroke="#0f172a" stroke-width="6.5" stroke-linecap="round" transform="rotate(${hAngle} 100 100)"/>
      <line x1="100" y1="100" x2="100" y2="34" stroke="#0284c7" stroke-width="4.5" stroke-linecap="round" transform="rotate(${mAngle} 100 100)"/>
    `;
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 200 200">
    <circle cx="100" cy="100" r="92" fill="#fdfaf2" stroke="#cbd5e1" stroke-width="6"/>
    <circle cx="100" cy="100" r="85" fill="#ffffff"/>
    ${nums}
    ${hands}
    <circle cx="100" cy="100" r="6" fill="#0369a1"/>
  </svg>`;
}

function renderCardVisual(card: CalendarKitCard, compact = false): string {
  if (card.colorHex) {
    const sz = compact ? 26 : 36;
    const border = card.colorLight ? "border:1.5px solid #94a3b8;" : "";
    return `<div style="width:${sz}px;height:${sz}px;border-radius:10px;background:${card.colorHex};${border}margin:0 auto;"></div>`;
  }
  if (card.shapeKey) return renderShapeInlineSvg(card.shapeKey, compact ? 28 : 38);
  if (card.weatherId) return renderWeatherInlineSvg(card.weatherId, compact ? 28 : 38);
  if (card.positionKey) return renderPositionInlineSvg(card.positionKey, compact ? 42 : 54);
  if (card.arrowDir) return renderDirectionInlineSvg(card.arrowDir, compact ? 24 : 30);
  if (card.clockHour !== undefined && card.clockMinute !== undefined) {
    return renderClockFaceInlineSvg(card.clockHour, card.clockMinute, compact ? 44 : 58);
  }
  if (card.symbol) {
    return `<div class="card-symbol">${escHtml(card.symbol)}</div>`;
  }
  return "";
}

function pickGridCols(cardCount: number): number {
  if (cardCount <= 8) return 4;
  if (cardCount <= 12) return 4;
  if (cardCount <= 18) return 6;
  if (cardCount <= 24) return 6;
  return 7;
}

function renderCoverGuidePage(academyName: string): string {
  const tocRows = LIFE_BASICS_CALENDAR_MONTHS.map(
    (m) => `
      <div class="toc-item">
        <span class="toc-num">Month ${m.monthNum}</span>
        <div class="toc-body">
          <div class="toc-title">${escHtml(m.titleKr)}</div>
          <div class="toc-sub">${escHtml(m.titleEn)}</div>
        </div>
      </div>
    `
  ).join("");

  return `
    <section class="page cover-page">
      <div class="cover-top">
        <div>
          <div class="brand-kicker">BADA ENGLISH · 12-MONTH OFFLINE WALL KIT</div>
          <h1 class="cover-title">생활 기초 영어 12개월 벽걸이 달력 교구</h1>
          <p class="cover-sub">${escHtml(academyName || "바다영어")} · 학원·가정 겸용 / A4 가로 출력 (확대 인쇄 시 A3·B3 규격 호환)</p>
        </div>
      </div>

      <div class="guide-grid">
        <div class="guide-box">
          <div class="guide-step">1~2주차 · 앞면</div>
          <div class="guide-heading">익히기판으로 눈·귀에 담기</div>
          <p class="guide-desc">그림·한글 뜻과 흐린 영어 글자 위에 단어 카드를 겹쳐 붙이며 매일 10초씩 소리 내어 읽습니다.</p>
        </div>
        <div class="guide-box">
          <div class="guide-step">3~4주차 · 뒷면</div>
          <div class="guide-heading">챌린지판으로 기억 확인</div>
          <p class="guide-desc">영어 글자가 비워진 빈칸에 단어 카드를 직접 찾아 붙이며 스스로 말할 수 있는지 확인합니다.</p>
        </div>
        <div class="guide-box">
          <div class="guide-step">코팅 · 벨크로</div>
          <div class="guide-heading">오래 쓰는 교구 제작 팁</div>
          <p class="guide-desc">무광 코팅 후 달력판 빈칸과 카드 뒷면에 벨크로 도트(까슬이/보슬이)를 붙이면 1년 내내 재사용할 수 있습니다.</p>
        </div>
        <div class="guide-box">
          <div class="guide-step">QR 오디오</div>
          <div class="guide-heading">로그인 없이 발음 바로 듣기</div>
          <p class="guide-desc">우측 상단 QR 코드를 스마트폰으로 찍으면 해당 달 표현을 바로 눌러 듣는 오디오 페이지가 열립니다.</p>
        </div>
      </div>

      <div class="toc-section">
        <div class="toc-label">12개월 커리큘럼 한눈에 보기 (시작 월에 상관없이 Month 1부터 사용)</div>
        <div class="toc-grid">${tocRows}</div>
      </div>
    </section>
  `;
}

function renderBoardPage(
  kit: CalendarMonthKit,
  mode: "guided" | "challenge",
  qrSvg: string,
  includeQrAudio: boolean
): string {
  const allCards = kit.sections.flatMap((s) => s.cards);
  const cols = pickGridCols(allCards.length);
  const isChallenge = mode === "challenge";
  const hasOppositePairs = allCards.some((c) => Boolean(c.oppositeEn));

  const slotHtml = kit.sentenceFrame
    ? `
      <div class="sentence-bar">
        <span class="sentence-label">${escHtml(kit.sentenceFrame.labelKr)}</span>
        <div class="sentence-slots">
          ${kit.sentenceFrame.slots
            .map((sl) =>
              sl.includes("카드")
                ? `<span class="slot-blank">${escHtml(sl)}</span>`
                : `<span class="slot-word">${escHtml(sl)}</span>`
            )
            .join("")}
        </div>
      </div>
    `
    : "";

  const sectionsHtml = kit.sections
    .map((sec) => {
      const secCols = hasOppositePairs ? 5 : Math.min(cols, Math.max(4, sec.cards.length >= 6 ? 6 : sec.cards.length));
      const cardsHtml = sec.cards
        .map((card) => {
          const visual = renderCardVisual(card, allCards.length > 20);
          if (card.oppositeEn) {
            return `
              <div class="board-card opp-card">
                <div class="opp-pair">
                  <div class="opp-left">
                    <div class="card-en">${escHtml(card.en)}</div>
                    <div class="card-kr">${escHtml(card.kr)}</div>
                  </div>
                  <span class="opp-arrow">↔</span>
                  <div class="opp-right ${isChallenge ? "blank-slot" : "guided-slot"}">
                    ${
                      isChallenge
                        ? `<div class="velcro-dot"></div><div class="slot-hint">반대말 붙이기</div>`
                        : `<div class="card-en-guide">${escHtml(card.oppositeEn)}</div><div class="card-kr-sub">${escHtml(card.oppositeKr || "")}</div>`
                    }
                  </div>
                </div>
              </div>
            `;
          }

          return `
            <div class="board-card">
              ${visual ? `<div class="card-visual">${visual}</div>` : ""}
              <div class="card-kr">${escHtml(card.kr)}</div>
              ${
                isChallenge
                  ? `<div class="challenge-slot"><span class="velcro-dot"></span></div>`
                  : `<div class="guided-slot-box"><span class="card-en-guide">${escHtml(card.en)}</span></div>`
              }
            </div>
          `;
        })
        .join("");

      return `
        <div class="board-section">
          <div class="section-title">${escHtml(sec.titleKr)}</div>
          <div class="card-grid" style="grid-template-columns:repeat(${secCols}, minmax(0, 1fr));">
            ${cardsHtml}
          </div>
        </div>
      `;
    })
    .join("");

  return `
    <section class="page board-page">
      <header class="board-header">
        <div class="header-left">
          <div class="month-tag">MONTH ${kit.monthNum} · ${isChallenge ? "3~4주차 챌린지판 (빈칸)" : "1~2주차 익히기판"}</div>
          <h2 class="board-title">${escHtml(kit.titleKr)} <span class="board-title-en">${escHtml(kit.titleEn)}</span></h2>
          <div class="routine-line">매일 10초: <strong>${escHtml(kit.dailyRoutineEn)}</strong> · ${escHtml(kit.dailyRoutineKr)}</div>
        </div>
        ${
          includeQrAudio && qrSvg
            ? `<div class="qr-box"><div class="qr-svg-wrap">${qrSvg}</div><div class="qr-label">QR 발음 듣기</div></div>`
            : ""
        }
      </header>

      ${slotHtml}

      <div class="board-body">
        ${sectionsHtml}
      </div>

      <footer class="board-footer">
        <span>BADA English · 생활영어 12개월 교구 (Month ${kit.monthNum})</span>
        <span>${escHtml(kit.velcroTipKr)}</span>
      </footer>
    </section>
  `;
}

function renderCutoutPage(kit: CalendarMonthKit): string {
  const allCards = kit.sections.flatMap((s) => s.cards);
  const cutouts = allCards.map((c) => {
    const labelEn = c.oppositeEn || c.en;
    const labelSub = c.oppositeKr ? c.oppositeKr : c.symbol && !c.colorHex ? c.symbol : "";
    return `
      <div class="cut-card">
        ${labelSub ? `<div class="cut-sub">${escHtml(labelSub)}</div>` : ""}
        <div class="cut-en">${escHtml(labelEn)}</div>
        <div class="velcro-dot-sm"></div>
      </div>
    `;
  });

  const specialHtml =
    kit.specialCutout === "clock_hands"
      ? `
        <div class="special-box">
          <div class="special-title">함께 오려 쓰는 돌림 시계 판 & 바늘 (할핀·자석 고정)</div>
          <div class="special-clock-row">
            ${renderClockFaceInlineSvg(null, null, 138)}
            <div class="clock-hands-wrap">
              <div class="hand-cutout hand-hour"><span>짧은 바늘 (시침)</span><span class="pin-dot"></span></div>
              <div class="hand-cutout hand-minute"><span>긴 바늘 (분침)</span><span class="pin-dot"></span></div>
              <div class="special-tip">중앙 점에 할핀을 꽂아 "It's three thirty!"에 맞춰 직접 돌려 보세요.</div>
            </div>
          </div>
        </div>
      `
      : kit.specialCutout === "position_tokens"
        ? `
          <div class="special-box">
            <div class="special-title">함께 오려 쓰는 위치 놀이 상자 & 마커 토큰</div>
            <div class="special-pos-row">
              <svg width="160" height="84" viewBox="0 0 180 96">
                <line x1="10" y1="84" x2="170" y2="84" stroke="#cbd5e1" stroke-width="3"/>
                <rect x="64" y="34" width="52" height="50" rx="6" fill="#f5ebd6" stroke="#b49b72" stroke-width="3"/>
                <text x="90" y="64" text-anchor="middle" font-size="14" font-weight="800" fill="#78716c">BOX</text>
              </svg>
              <div class="token-row">
                <div class="pos-token">POPO</div>
                <div class="pos-token alt">BALL</div>
              </div>
              <div class="special-tip">점선을 따라 오려 상자 앞·뒤·위·아래·옆으로 직접 옮겨 보세요.</div>
            </div>
          </div>
        `
        : "";

  return `
    <section class="page cutout-page">
      <header class="cutout-header">
        <div>
          <div class="month-tag">MONTH ${kit.monthNum} · 오려 쓰는 벨크로/자석 단어 카드</div>
          <h2 class="board-title">${escHtml(kit.titleKr)} 카드 시트</h2>
        </div>
        <span class="cut-guide-pill">점선을 따라 오려 뒷면에 벨크로를 붙이세요</span>
      </header>

      <div class="cut-grid">${cutouts.join("")}</div>
      ${specialHtml}

      <footer class="board-footer">
        <span>BADA English · Month ${kit.monthNum} 단어 카드 시트</span>
        <span>보관 팁: 달력 하단 지퍼 파우치나 투명 봉투에 넣어 두면 조각을 잃어버리지 않아요.</span>
      </footer>
    </section>
  `;
}

export async function printLifeBasicsCalendarKitHtml(
  options: PrintLifeBasicsCalendarOptions
): Promise<void> {
  const {
    months,
    boardMode,
    includeCutoutCards,
    includeQrAudio,
    includeCoverAndGuide = false,
    academyName = "바다영어",
    assetOrigin = window.location.origin,
    preOpenedWindow
  } = options;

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
            width: 72,
            color: { dark: "#0f172a", light: "#ffffff" }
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
    pages.push(renderCoverGuidePage(academyName));
  }
  for (const kit of kits) {
    const qrSvg = qrMap.get(kit.monthNum) || "";
    if (boardMode === "both" || boardMode === "guided") {
      pages.push(renderBoardPage(kit, "guided", qrSvg, includeQrAudio));
    }
    if (boardMode === "both" || boardMode === "challenge") {
      pages.push(renderBoardPage(kit, "challenge", qrSvg, includeQrAudio));
    }
    if (includeCutoutCards) {
      pages.push(renderCutoutPage(kit));
    }
  }

  const html = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<title>생활 기초 영어 12개월 벽걸이 달력 교구</title>
<style>
  @page { size: A4 landscape; margin: 9mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; font-family: "Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif; background: #f1f5f9; color: #0f172a; }
  .toolbar { position: sticky; top: 0; z-index: 10; background: #0f172a; color: #fff; padding: 10px 16px; display: flex; align-items: center; justify-content: space-between; font-size: 13px; }
  .toolbar button { background: #0284c7; color: #fff; border: none; border-radius: 8px; padding: 8px 16px; font-weight: 700; cursor: pointer; }
  .page { width: 279mm; height: 192mm; margin: 12px auto; background: #fdfaf2; border: 1px solid #d8ceb8; border-radius: 12px; padding: 10mm 11mm 8mm; display: flex; flex-direction: column; justify-content: space-between; page-break-after: always; break-after: page; overflow: hidden; }
  .page:last-child { page-break-after: auto; break-after: auto; }
  .brand-kicker { font-size: 10px; font-weight: 800; letter-spacing: 0.08em; color: #0369a1; }
  .cover-title { font-size: 28px; font-weight: 900; margin: 4px 0; color: #0f172a; }
  .cover-sub { font-size: 12px; color: #475569; margin: 0; }
  .guide-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-top: 10px; }
  .guide-box { background: #fff; border: 1.5px solid #e5dcc9; border-radius: 10px; padding: 12px; }
  .guide-step { font-size: 10px; font-weight: 800; color: #0284c7; }
  .guide-heading { font-size: 14px; font-weight: 800; margin: 4px 0 6px; color: #0f172a; }
  .guide-desc { font-size: 11px; line-height: 1.45; color: #475569; margin: 0; }
  .toc-section { background: #fff; border: 1.5px solid #e5dcc9; border-radius: 12px; padding: 12px 14px; }
  .toc-label { font-size: 12px; font-weight: 800; color: #334155; margin-bottom: 10px; }
  .toc-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
  .toc-item { display: flex; align-items: center; gap: 8px; padding: 7px 9px; border-radius: 8px; background: #fdfaf2; border: 1px solid #e5dcc9; }
  .toc-num { font-size: 10px; font-weight: 800; color: #0369a1; background: #e0f2fe; padding: 3px 6px; border-radius: 6px; white-space: nowrap; }
  .toc-title { font-size: 11.5px; font-weight: 800; color: #0f172a; }
  .toc-sub { font-size: 9.5px; color: #64748b; }
  .board-header, .cutout-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; border-bottom: 2px solid #e5dcc9; padding-bottom: 6px; }
  .month-tag { font-size: 10px; font-weight: 800; color: #0369a1; letter-spacing: 0.04em; }
  .board-title { font-size: 20px; font-weight: 900; margin: 2px 0; color: #0f172a; }
  .board-title-en { font-size: 13px; font-weight: 700; color: #64748b; margin-left: 6px; }
  .routine-line { font-size: 11px; color: #334155; margin-top: 2px; }
  .qr-box { background: #fff; border: 1.5px solid #cbd5e1; border-radius: 8px; padding: 4px 6px; text-align: center; shrink: 0; }
  .qr-svg-wrap svg { width: 58px; height: 58px; display: block; margin: 0 auto; }
  .qr-label { font-size: 8.5px; font-weight: 800; color: #334155; margin-top: 2px; }
  .sentence-bar { background: #e0f2fe; border: 1.5px solid #bae6fd; border-radius: 10px; padding: 6px 10px; display: flex; align-items: center; gap: 10px; margin-top: 6px; }
  .sentence-label { font-size: 10.5px; font-weight: 800; color: #0369a1; white-space: nowrap; }
  .sentence-slots { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .slot-word { font-size: 13px; font-weight: 900; color: #0f172a; }
  .slot-blank { display: inline-flex; align-items: center; justify-content: center; min-width: 72px; padding: 3px 10px; border: 1.5px dashed #0284c7; background: #fff; border-radius: 6px; font-size: 10px; font-weight: 700; color: #0369a1; }
  .board-body { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 8px; padding: 6px 0; min-height: 0; }
  .board-section { display: flex; flex-direction: column; gap: 4px; }
  .section-title { font-size: 10.5px; font-weight: 800; color: #475569; }
  .card-grid { display: grid; gap: 6px; }
  .board-card { background: #fff; border: 1.5px solid #e5dcc9; border-radius: 9px; padding: 6px 5px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 3px; min-height: 54px; }
  .card-visual { display: flex; align-items: center; justify-content: center; min-height: 30px; }
  .card-symbol { font-size: 18px; font-weight: 900; color: #0369a1; }
  .card-kr { font-size: 10px; font-weight: 800; color: #334155; line-height: 1.2; }
  .guided-slot-box { width: 100%; padding: 3px 4px; border: 1.2px dashed #94a3b8; border-radius: 6px; background: #f8fafc; }
  .card-en-guide { font-size: 10.5px; font-weight: 800; color: #64748b; }
  .challenge-slot { width: 100%; min-height: 22px; border: 1.4px dashed #0284c7; border-radius: 6px; background: #f0f9ff; display: flex; align-items: center; justify-content: center; }
  .velcro-dot { width: 11px; height: 11px; border-radius: 999px; border: 1.2px dotted #0284c7; background: #fff; display: inline-block; }
  .velcro-dot-sm { width: 9px; height: 9px; border-radius: 999px; border: 1px dotted #94a3b8; position: absolute; right: 5px; bottom: 5px; }
  .opp-pair { width: 100%; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 4px; }
  .opp-left, .opp-right { padding: 4px; border-radius: 6px; text-align: center; }
  .opp-right.blank-slot { border: 1.4px dashed #0284c7; background: #f0f9ff; min-height: 38px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; }
  .opp-right.guided-slot { border: 1.2px dashed #94a3b8; background: #f8fafc; }
  .opp-arrow { font-size: 11px; color: #0284c7; font-weight: 900; }
  .card-en { font-size: 11px; font-weight: 900; color: #0f172a; }
  .card-kr-sub { font-size: 8.5px; color: #64748b; }
  .slot-hint { font-size: 7.5px; color: #0369a1; font-weight: 700; }
  .board-footer { display: flex; justify-content: space-between; font-size: 9px; color: #64748b; border-top: 1px solid #e5dcc9; padding-top: 5px; gap: 12px; }
  .cut-guide-pill { font-size: 10px; font-weight: 800; color: #0369a1; background: #e0f2fe; border: 1px solid #bae6fd; padding: 4px 10px; border-radius: 999px; }
  .cut-grid { flex: 1; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 7px; align-content: start; padding: 8px 0; }
  .cut-card { position: relative; background: #fff; border: 1.8px dashed #475569; border-radius: 9px; padding: 10px 8px; text-align: center; min-height: 46px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; }
  .cut-sub { font-size: 9px; font-weight: 700; color: #0369a1; }
  .cut-en { font-size: 12px; font-weight: 900; color: #0f172a; line-height: 1.2; }
  .special-box { background: #fff; border: 1.5px solid #e5dcc9; border-radius: 10px; padding: 8px 12px; margin-bottom: 6px; }
  .special-title { font-size: 10.5px; font-weight: 800; color: #0369a1; margin-bottom: 6px; }
  .special-clock-row, .special-pos-row { display: flex; align-items: center; gap: 18px; }
  .clock-hands-wrap { display: flex; flex-direction: column; gap: 8px; }
  .hand-cutout { position: relative; border: 1.8px dashed #0f172a; border-radius: 999px; padding: 6px 14px; font-size: 11px; font-weight: 800; background: #fdfaf2; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .hand-hour { width: 145px; }
  .hand-minute { width: 205px; border-color: #0284c7; color: #0369a1; }
  .pin-dot { width: 10px; height: 10px; border-radius: 999px; background: #0f172a; }
  .token-row { display: flex; gap: 10px; }
  .pos-token { width: 64px; height: 64px; border-radius: 999px; border: 2px dashed #0284c7; background: #e0f2fe; color: #0369a1; font-size: 12px; font-weight: 900; display: flex; align-items: center; justify-content: center; }
  .pos-token.alt { border-color: #475569; background: #f1f5f9; color: #334155; }
  .special-tip { font-size: 10.5px; color: #475569; max-width: 240px; line-height: 1.4; }
  @media print {
    body { background: #fff; }
    .toolbar { display: none; }
    .page { margin: 0; border: none; border-radius: 0; width: 100%; height: 100vh; }
  }
</style>
</head>
<body>
  <div class="toolbar">
    <span>생활 기초 영어 12개월 벽걸이 달력 교구 · 총 ${pages.length}쪽 (A4 가로 권장 / A3 확대 가능)</span>
    <button onclick="window.print()">PDF 저장 / 인쇄하기</button>
  </div>
  ${pages.join("")}
</body>
</html>`;

  const win = preOpenedWindow && !preOpenedWindow.closed
    ? preOpenedWindow
    : window.open("", "_blank", "width=1160,height=860");
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}
