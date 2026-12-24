import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Play, Square, Volume2 } from "lucide-react";
import {
  getAllCardsForMonth,
  getCalendarMonthKit,
  LIFE_BASICS_CALENDAR_MONTHS,
  type CalendarKitCard
} from "../../data/lifeBasicsCalendarKit";
import { speakEnglish, stopAllSpeech } from "../../utils/speech";
import { AnalogClock } from "./AnalogClock";
import { PositionDiagramSvg } from "./PositionDiagramSvg";
import { ShapeSvg } from "./ShapeSvg";
import { renderDirectionArrow } from "./LifeBasicsNewExplorePanels";

interface LifeBasicsKitAudioPageProps {
  initialMonth: number;
  onNavigateMonth: (month: number) => void;
}

export const LifeBasicsKitAudioPage: React.FC<LifeBasicsKitAudioPageProps> = ({
  initialMonth,
  onNavigateMonth
}) => {
  const [activeMonth, setActiveMonth] = useState<number>(initialMonth);
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [isPlayingAll, setIsPlayingAll] = useState(false);
  const playAllRef = useRef(false);
  const pauseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setActiveMonth(initialMonth);
  }, [initialMonth]);

  const stopPlayback = useCallback(() => {
    playAllRef.current = false;
    setIsPlayingAll(false);
    setActiveCardId(null);
    if (pauseTimerRef.current !== null) {
      window.clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
    stopAllSpeech();
  }, []);

  useEffect(() => {
    return () => stopPlayback();
  }, [stopPlayback]);

  const kit = useMemo(() => getCalendarMonthKit(activeMonth), [activeMonth]);
  const allCards = useMemo(() => getAllCardsForMonth(kit), [kit]);

  const handleSelectMonth = (m: number) => {
    stopPlayback();
    setActiveMonth(m);
    onNavigateMonth(m);
  };

  const handlePlayCard = (card: CalendarKitCard) => {
    stopPlayback();
    setActiveCardId(card.id);
    speakEnglish(card.speakText, 0.84, 1.0, () => {
      setActiveCardId((prev) => (prev === card.id ? null : prev));
    });
  };

  const handleTogglePlayAll = () => {
    if (isPlayingAll) {
      stopPlayback();
      return;
    }
    if (allCards.length === 0) return;

    playAllRef.current = true;
    setIsPlayingAll(true);

    const playAt = (idx: number) => {
      if (!playAllRef.current || idx >= allCards.length) {
        stopPlayback();
        return;
      }
      const card = allCards[idx];
      setActiveCardId(card.id);
      speakEnglish(card.speakText, 0.84, 1.0, () => {
        if (!playAllRef.current) return;
        pauseTimerRef.current = window.setTimeout(() => {
          playAt(idx + 1);
        }, 900);
      });
    };

    playAt(0);
  };

  return (
    <div className="min-h-screen px-4 py-6 sm:py-8">
      <div className="max-w-3xl mx-auto space-y-5">
        {/* Header */}
        <header className="bg-white/95 border border-[#e5dcc9] rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-center gap-3.5">
            <img
              src="/assets/popo-3d.jpg"
              alt="포포"
              className="w-12 h-12 rounded-full object-cover border-2 border-cyan-300 shrink-0"
            />
            <div>
              <p className="text-xs font-extrabold text-sky-700">
                생활영어 12개월 달력 오디오
              </p>
              <h1 className="text-lg sm:text-xl font-black text-slate-900">
                Month {kit.monthNum} · {kit.titleKr}
              </h1>
            </div>
          </div>

          <select
            aria-label="월 선택"
            value={activeMonth}
            onChange={(e) => handleSelectMonth(Number(e.target.value))}
            className="px-3.5 py-2.5 rounded-xl bg-[#fdfaf2] border border-[#d8ceb8] text-sm font-bold text-slate-800 cursor-pointer"
          >
            {LIFE_BASICS_CALENDAR_MONTHS.map((m) => (
              <option key={m.monthNum} value={m.monthNum}>
                {m.monthNum}달차 · {m.titleKr}
              </option>
            ))}
          </select>
        </header>

        {/* Daily Routine & Play All */}
        <section className="bg-white/95 border border-[#e5dcc9] rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <button
            type="button"
            onClick={() => {
              stopPlayback();
              speakEnglish(kit.dailyRoutineEn, 0.84, 1.0);
            }}
            className="text-left space-y-1 cursor-pointer min-w-0"
          >
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-sky-700">
              <Volume2 className="w-4 h-4" />
              <span>매일 10초 한 마디 (눌러서 듣기)</span>
            </div>
            <p className="text-base sm:text-lg font-black text-slate-900">
              {kit.dailyRoutineEn}
            </p>
            <p className="text-xs font-semibold text-slate-500">{kit.dailyRoutineKr}</p>
          </button>

          <button
            type="button"
            onClick={handleTogglePlayAll}
            className={`px-5 py-3 rounded-2xl text-sm font-extrabold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer shrink-0 ${
              isPlayingAll
                ? "bg-danger-600 hover:bg-danger-700 text-white"
                : "btn-water-glass"
            }`}
          >
            {isPlayingAll ? (
              <>
                <Square className="w-4 h-4" />
                <span>멈추기</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                <span>차례대로 전체 듣기</span>
              </>
            )}
          </button>
        </section>

        {/* Expression Sections */}
        {kit.sections.map((sec) => (
          <section key={sec.titleKr} className="space-y-3">
            <h2 className="text-sm font-black text-slate-700 px-1">{sec.titleKr}</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {sec.cards.map((card) => {
                const isActive = activeCardId === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => handlePlayCard(card)}
                    className={`rounded-2xl border-2 p-4 text-center flex flex-col items-center justify-center gap-2 transition cursor-pointer min-h-[112px] ${
                      isActive
                        ? "bg-sky-50 border-sky-500 shadow-sm"
                        : "bg-white/95 border-[#e5dcc9] hover:border-sky-300"
                    }`}
                  >
                    {card.colorHex && (
                      <span
                        className={`w-12 h-12 rounded-2xl block ${
                          card.colorLight ? "border-2 border-slate-300" : ""
                        }`}
                        style={{ backgroundColor: card.colorHex }}
                      />
                    )}
                    {card.shapeKey && <ShapeSvg shape={card.shapeKey} size={46} />}
                    {card.positionKey && <PositionDiagramSvg position={card.positionKey} size={76} />}
                    {card.arrowDir && (
                      <span className="text-sky-700">
                        {renderDirectionArrow(card.arrowDir, "w-7 h-7")}
                      </span>
                    )}
                    {card.clockHour !== undefined && card.clockMinute !== undefined && (
                      <AnalogClock hour={card.clockHour} minute={card.clockMinute} size={76} />
                    )}
                    {card.symbol && !card.colorHex && (
                      <span className="text-2xl font-black text-sky-900">{card.symbol}</span>
                    )}

                    <div className="space-y-0.5">
                      <div className="text-base font-black text-slate-900 leading-snug">
                        {card.oppositeEn ? `${card.en} ↔ ${card.oppositeEn}` : card.en}
                      </div>
                      <div className="text-xs font-bold text-slate-500">
                        {card.oppositeKr ? `${card.kr} ↔ ${card.oppositeKr}` : card.kr}
                      </div>
                    </div>

                    <Volume2
                      className={`w-4 h-4 ${isActive ? "text-sky-600" : "text-slate-400"}`}
                    />
                  </button>
                );
              })}
            </div>
          </section>
        ))}

        <footer className="text-center text-xs font-semibold text-slate-500 pt-2 pb-6">
          BADA English · 생활 기초 영어 12개월 교구 오디오
        </footer>
      </div>
    </div>
  );
};
