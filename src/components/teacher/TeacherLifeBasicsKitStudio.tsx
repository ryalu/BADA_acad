import React, { useMemo, useState } from "react";
import { Calendar, ExternalLink, Printer, Volume2 } from "lucide-react";
import {
  getAllCardsForMonth,
  getCalendarMonthKit,
  LIFE_BASICS_CALENDAR_MONTHS
} from "../../data/lifeBasicsCalendarKit";
import { speakEnglish } from "../../utils/speech";
import {
  printLifeBasicsCalendarKitHtml,
  type LifeBasicsCalendarBoardMode,
  type LifeBasicsCalendarKitVariant,
  type LifeBasicsCalendarPaperSize
} from "./lifeBasicsCalendarPrinter";

interface TeacherLifeBasicsKitStudioProps {
  academyName?: string;
}

export const TeacherLifeBasicsKitStudio: React.FC<TeacherLifeBasicsKitStudioProps> = ({
  academyName
}) => {
  const [selectedMonth, setSelectedMonth] = useState<number>(1);
  const [kitVariant, setKitVariant] = useState<LifeBasicsCalendarKitVariant>("velcro");
  const [boardMode, setBoardMode] = useState<LifeBasicsCalendarBoardMode>("both");
  const [paperSize, setPaperSize] = useState<LifeBasicsCalendarPaperSize>("B3");
  const [includeCutoutCards, setIncludeCutoutCards] = useState(true);
  const [packCutoutSheets, setPackCutoutSheets] = useState(true);
  const [includeQrAudio, setIncludeQrAudio] = useState(true);
  const [printingKey, setPrintingKey] = useState<string | null>(null);

  const activeKit = useMemo(() => getCalendarMonthKit(selectedMonth), [selectedMonth]);
  const activeCards = useMemo(() => getAllCardsForMonth(activeKit), [activeKit]);

  const handlePrint = async (months: number[], key: string, includeCoverAndGuide: boolean) => {
    const preWin = window.open("", "_blank", "width=900,height=1080");
    if (preWin) {
      preWin.document.write(
        `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>교구 준비 중...</title></head>` +
          `<body style="font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:90vh;color:#334155;">` +
          `<div style="text-align:center;"><div style="font-size:18px;font-weight:700;margin-bottom:6px;">생활영어 12개월 달력 교구를 준비하고 있습니다...</div>` +
          `<div style="font-size:13px;color:#64748b;">QR 코드와 인쇄 페이지를 생성하는 중입니다.</div></div></body></html>`
      );
    }

    setPrintingKey(key);
    try {
      await printLifeBasicsCalendarKitHtml({
        months,
        kitVariant,
        boardMode,
        paperSize,
        includeCutoutCards: kitVariant === "velcro" && includeCutoutCards,
        packCutoutSheets,
        includeQrAudio,
        includeCoverAndGuide,
        academyName,
        preOpenedWindow: preWin
      });
    } catch {
      if (preWin && !preWin.closed) preWin.close();
    } finally {
      setPrintingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Control Toolbar */}
      <div className="bg-[#fdfaf2] border border-[#e5dcc9] rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-[#f2ece1] p-1 border border-[#e5dcc9]">
              {(
                [
                  { id: "velcro" as const, label: "카드 부착형 (벨크로)" },
                  { id: "poster" as const, label: "보기용 포스터 달력 (12장)" }
                ]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setKitVariant(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    kitVariant === opt.id
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {kitVariant === "velcro" && (
              <div className="inline-flex rounded-xl bg-[#f2ece1] p-1 border border-[#e5dcc9]">
                {(
                  [
                    { id: "both" as const, label: "앞·뒷면 모두" },
                    { id: "guided" as const, label: "익히기판만" },
                    { id: "challenge" as const, label: "챌린지판만" }
                  ]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBoardMode(opt.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      boardMode === opt.id
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            <div className="inline-flex rounded-xl bg-[#f2ece1] p-1 border border-[#e5dcc9]">
              {(
                [
                  { id: "B3" as const, label: "B3 벽걸이 (추천)" },
                  { id: "A3" as const, label: "A3 학원 복합기" },
                  { id: "A4" as const, label: "A4 가정용" }
                ]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPaperSize(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    paperSize === opt.id
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-700">
            {kitVariant === "velcro" && (
              <>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeCutoutCards}
                    onChange={(e) => setIncludeCutoutCards(e.target.checked)}
                    className="accent-sky-600 w-4 h-4 rounded"
                  />
                  <span>오려 쓰는 단어 카드 포함</span>
                </label>
                {includeCutoutCards && (
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={packCutoutSheets}
                      onChange={(e) => setPackCutoutSheets(e.target.checked)}
                      className="accent-sky-600 w-4 h-4 rounded"
                    />
                    <span>1:1 카드 시트 모아찍기 (12달 종이 절약)</span>
                  </label>
                )}
              </>
            )}
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeQrAudio}
                onChange={(e) => setIncludeQrAudio(e.target.checked)}
                className="accent-sky-600 w-4 h-4 rounded"
              />
              <span>QR 오디오 코드 포함</span>
            </label>
            <span className="text-[11px] font-bold text-sky-700">
              {kitVariant === "poster"
                ? "표지 + 12개월 보기용 벽걸이 포스터 (총 13쪽 · 오리기 없음)"
                : "B3 벽걸이 추천 (A3/A4 선택 가능 · 전 사이즈 1:1 카드 일치)"}
            </span>
          </div>
        </div>

        <button
          type="button"
          disabled={printingKey !== null}
          onClick={() =>
            void handlePrint(
              LIFE_BASICS_CALENDAR_MONTHS.map((m) => m.monthNum),
              "all",
              true
            )
          }
          className="btn-water-glass px-5 py-3 rounded-2xl text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shrink-0"
        >
          <Printer className="w-4 h-4" />
          <span>
            {printingKey === "all"
              ? "생성 중..."
              : kitVariant === "poster"
                ? "12개월 포스터 달력 인쇄"
                : "12개월 전체 세트 인쇄"}
          </span>
        </button>
      </div>

      {/* 12-Month Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {LIFE_BASICS_CALENDAR_MONTHS.map((kit) => {
          const isSelected = kit.monthNum === selectedMonth;
          const cardCount = getAllCardsForMonth(kit).length;
          return (
            <div
              key={kit.monthNum}
              role="button"
              tabIndex={0}
              onClick={() => setSelectedMonth(kit.monthNum)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") setSelectedMonth(kit.monthNum);
              }}
              className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition cursor-pointer ${
                isSelected
                  ? "bg-sky-50/70 border-sky-400 shadow-xs"
                  : "bg-white border-[#e5dcc9] hover:border-sky-300"
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-sky-800">
                    <Calendar className="w-3.5 h-3.5" />
                    Month {kit.monthNum}
                  </span>
                  <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                    {cardCount}개 표현
                  </span>
                </div>
                <h3 className="text-base font-black text-slate-900">{kit.titleKr}</h3>
                <p className="text-xs font-semibold text-slate-500">{kit.titleEn}</p>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={printingKey !== null}
                  onClick={(e) => {
                    e.stopPropagation();
                    void handlePrint([kit.monthNum], `m_${kit.monthNum}`, false);
                  }}
                  className="flex-1 py-2 px-3 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{printingKey === `m_${kit.monthNum}` ? "준비 중" : "이 달 인쇄"}</span>
                </button>
                <a
                  href={`/life-kit/${kit.monthNum}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="py-2 px-3 rounded-xl bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>QR 오디오</span>
                </a>
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected Month Preview & Audio Check */}
      <section className="bg-white border border-[#e5dcc9] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#ece4d3] pb-3">
          <div>
            <p className="text-xs font-extrabold text-sky-700">
              Month {activeKit.monthNum} 미리보기
            </p>
            <h3 className="text-lg font-black text-slate-900">
              {activeKit.titleKr}{" "}
              <span className="text-sm font-bold text-slate-500">{activeKit.titleEn}</span>
            </h3>
            <p className="text-xs text-slate-600 mt-1">{activeKit.velcroTipKr}</p>
          </div>
          <button
            type="button"
            onClick={() => speakEnglish(activeKit.dailyRoutineEn, 0.84, 1.0)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 text-xs font-extrabold cursor-pointer"
          >
            <Volume2 className="w-4 h-4" />
            <span>{activeKit.dailyRoutineEn}</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {activeCards.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={() => speakEnglish(card.speakText, 0.84, 1.0)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#fdfaf2] hover:bg-sky-50 border border-[#e5dcc9] text-xs font-bold text-slate-800 cursor-pointer transition"
            >
              <Volume2 className="w-3.5 h-3.5 text-sky-700 shrink-0" />
              <span>{card.oppositeEn ? `${card.en} ↔ ${card.oppositeEn}` : card.en}</span>
              <span className="text-slate-500 font-semibold">{card.kr}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
