import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Play, Square, Volume2 } from "lucide-react";
import {
  getAllCardsForMonth,
  getCalendarMonthKit,
  LIFE_BASICS_CALENDAR_MONTHS,
  type CalendarKitCard
} from "../../data/lifeBasicsCalendarKit";
import { speakEnglish, stopAllSpeech } from "../../utils/speech";
import { renderDirectionArrow } from "./LifeBasicsNewExplorePanels";

interface LifeBasicsKitAudioPageProps {
  initialMonth: number;
  onNavigateMonth: (month: number) => void;
}

const MONTH_HERO_MAP: Record<number, { src: string; alt: string; contain?: boolean }> = {
  1: { src: "/assets/life-kit/m1-seasons-banner.png", alt: "사계절과 포포" },
  3: { src: "/assets/life-kit/m3-wooden-palette.png", alt: "나무 물감 팔레트와 포포", contain: true },
  5: { src: "/assets/life-kit/m5-child-fullbody.png", alt: "어린이 전신과 포포 인형", contain: true },
  7: { src: "/assets/life-kit/m7-kids-race.png", alt: "달리기와 시상대" },
  8: { src: "/assets/life-kit/m8-day-sky.png", alt: "하루 하늘 변화" },
  10: { src: "/assets/life-kit/m10-classroom-scene.png", alt: "교실 선생님과 학생들" },
  12: { src: "/assets/life-kit/m12-ocean-mart.png", alt: "포포의 바다 마트" }
};

function getVocabImgUrl(word: string): string {
  const key = word.trim().toLowerCase();
  if (key === "difficult") return "/assets/life-kit/opp-difficult.png";
  if (key === "dangerous") return "/assets/life-kit/opp-dangerous.png";
  return `/vocab-images/vb_${key}.webp`;
}

function getCardImageSrc(card: CalendarKitCard): { src: string; rounded?: boolean } | null {
  if (card.id.startsWith("m2_feel_")) {
    return { src: `/assets/life-kit/feel-${card.id.replace(/^m2_feel_/, "")}.png` };
  }
  if (card.shapeKey) {
    return { src: `/assets/life-kit/shape-${card.shapeKey}.png` };
  }
  if (card.id.startsWith("m4_season_")) {
    return { src: `/assets/life-kit/season-${card.id.replace(/^m4_season_/, "")}.png`, rounded: true };
  }
  if (card.weatherId) {
    return { src: `/assets/life-kit/weather-${card.weatherId}.png` };
  }
  if (card.id.startsWith("m5_sense_")) {
    return { src: getVocabImgUrl(card.id.replace(/^m5_sense_/, "")), rounded: true };
  }
  if (/^m7_c_([1-9]|10)$/.test(card.id)) {
    const n = card.id.replace(/^m7_c_/, "");
    return { src: `/assets/life-kit/m7-clam-${n}.png` };
  }
  if (card.positionKey) {
    return { src: `/assets/life-kit/pos-${card.positionKey}.png` };
  }
  if (card.id.startsWith("m9_dir_")) {
    const dirKey = card.id.replace(/^m9_dir_/, "");
    if (dirKey === "straight") return { src: "/assets/life-kit/dir-go_straight.png" };
    if (["left", "right", "turn_left", "turn_right"].includes(dirKey)) {
      return { src: `/assets/life-kit/dir-${dirKey}.png` };
    }
    return { src: "/assets/life-kit/pos-compass.png" };
  }
  if (card.oppositeEn) {
    return { src: getVocabImgUrl(card.en), rounded: true };
  }
  return null;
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
  const heroBanner = MONTH_HERO_MAP[kit.monthNum] || null;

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
    <div
      className="min-h-screen px-4 py-6 sm:py-8"
      style={{
        backgroundImage:
          "linear-gradient(rgba(253, 250, 243, 0.78), rgba(253, 250, 243, 0.88)), url('/assets/ocean-bg-3d.jpg')",
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundAttachment: "fixed"
      }}
    >
      <div className="max-w-3xl mx-auto space-y-5">
        {/* Header */}
        <header className="bg-[#fffdf8]/90 border-b border-[#d8ceb8] rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-center gap-3.5">
            <img
              src="/assets/popo-3d.jpg"
              alt="포포"
              className="w-12 h-12 rounded-full object-cover shrink-0 shadow-xs"
            />
            <div>
              <p className="text-xs font-extrabold tracking-wide text-[#3b6982]">
                생활영어 12개월 달력 오디오
              </p>
              <h1 className="text-lg sm:text-xl font-black text-[#2b2723]">
                Month {kit.monthNum} · {kit.titleKr}
              </h1>
            </div>
          </div>

          <select
            aria-label="월 선택"
            value={activeMonth}
            onChange={(e) => handleSelectMonth(Number(e.target.value))}
            className="px-3.5 py-2.5 rounded-xl bg-[#fdfaf2] border border-[#d8ceb8] text-sm font-bold text-[#2b2723] cursor-pointer"
          >
            {LIFE_BASICS_CALENDAR_MONTHS.map((m) => (
              <option key={m.monthNum} value={m.monthNum}>
                {m.monthNum}달차 · {m.titleKr}
              </option>
            ))}
          </select>
        </header>

        {/* Month Hero Illustration */}
        {heroBanner && (
          <div className="rounded-3xl overflow-hidden bg-[#fffdf8]/75 p-2 shadow-xs">
            <img
              src={heroBanner.src}
              alt={heroBanner.alt}
              className={`w-full rounded-2xl ${heroBanner.contain ? "max-h-64 object-contain mx-auto py-2" : "max-h-56 object-cover"
                }`}
            />
          </div>
        )}

        {/* Daily Routine & Play All */}
        <section className="bg-[#fffdf8]/90 border-b border-[#d8ceb8] rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <button
            type="button"
            onClick={() => {
              stopPlayback();
              speakEnglish(kit.dailyRoutineEn, 0.84, 1.0);
            }}
            className="text-left space-y-1 cursor-pointer min-w-0"
          >
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#3b6982]">
              <Volume2 className="w-4 h-4" />
              <span>매일 10초 한 마디 (눌러서 듣기)</span>
            </div>
            <p className="text-base sm:text-lg font-black text-[#2b2723]">
              {kit.dailyRoutineEn}
            </p>
            <p className="text-xs font-semibold text-[#6b6359]">{kit.dailyRoutineKr}</p>
          </button>

          <button
            type="button"
            onClick={handleTogglePlayAll}
            className={`px-5 py-3 rounded-2xl text-sm font-extrabold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer shrink-0 transition ${isPlayingAll
              ? "bg-[#b5654d] hover:bg-[#9c523c] text-white"
              : "bg-[#3b6982] hover:bg-[#2f5569] text-white"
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
            <h2 className="text-sm font-black text-[#4f4840] px-1">{sec.titleKr}</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {sec.cards.map((card) => {
                const isActive = activeCardId === card.id;
                const imgMeta = getCardImageSrc(card);
                const hourDeg =
                  card.clockHour !== undefined && card.clockMinute !== undefined
                    ? ((card.clockHour % 12) + card.clockMinute / 60) * 30
                    : 0;
                const minDeg = card.clockMinute !== undefined ? card.clockMinute * 6 : 0;

                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => handlePlayCard(card)}
                    className={`rounded-2xl p-3.5 text-center flex flex-col items-center justify-center gap-2 transition cursor-pointer min-h-[120px] border-b ${isActive
                      ? "bg-[#fffdf8] border-[#3b6982] ring-2 ring-[#3b6982]/40 shadow-sm"
                      : "bg-[#fffdf8]/85 border-[#d8ceb8]/80 hover:bg-[#fffdf8]"
                      }`}
                  >
                    {card.colorHex && (
                      <span
                        className={`w-12 h-12 rounded-full block shadow-xs ${card.colorLight ? "border border-[#b9afa0]" : ""
                          }`}
                        style={{ backgroundColor: card.colorHex }}
                      />
                    )}

                    {card.oppositeEn ? (
                      <div className="flex items-center justify-center gap-2">
                        <img
                          src={getVocabImgUrl(card.en)}
                          alt={card.kr}
                          className="w-14 h-14 rounded-xl object-cover"
                        />
                        <span className="text-xs font-bold text-[#9c9284]">↔</span>
                        <img
                          src={getVocabImgUrl(card.oppositeEn)}
                          alt={card.oppositeKr || card.oppositeEn}
                          className="w-14 h-14 rounded-xl object-cover"
                        />
                      </div>
                    ) : imgMeta ? (
                      <img
                        src={imgMeta.src}
                        alt={card.kr}
                        className={`h-16 w-auto max-w-full ${imgMeta.rounded ? "w-16 rounded-xl object-cover" : "object-contain"
                          }`}
                      />
                    ) : null}

                    {card.arrowDir && !card.id.startsWith("m9_dir_") && (
                      <span className="text-[#51785d]">
                        {renderDirectionArrow(card.arrowDir, "w-7 h-7")}
                      </span>
                    )}

                    {card.clockHour !== undefined && card.clockMinute !== undefined && (
                      <div className="relative w-16 h-16 shrink-0">
                        <img
                          src="/assets/life-kit/m8-popo-clock.png"
                          alt={card.en}
                          className="w-16 h-16 object-contain block"
                        />
                        <span
                          className="absolute left-1/2 top-1/2 w-[2.5px] h-4 bg-[#2b2723] rounded-full origin-bottom"
                          style={{ transform: `translate(-50%, -100%) rotate(${hourDeg}deg)` }}
                        />
                        <span
                          className="absolute left-1/2 top-1/2 w-[1.8px] h-5.5 bg-[#3b6982] rounded-full origin-bottom"
                          style={{ transform: `translate(-50%, -100%) rotate(${minDeg}deg)` }}
                        />
                        <span className="absolute left-1/2 top-1/2 w-1.5 h-1.5 bg-[#2b2723] rounded-full -translate-x-1/2 -translate-y-1/2" />
                      </div>
                    )}

                    {card.symbol && !card.colorHex && !/^m7_c_([1-9]|10)$/.test(card.id) && (
                      <span className="text-2xl font-black text-[#3b6982]">{card.symbol}</span>
                    )}

                    <div className="space-y-0.5">
                      <div className="text-base font-black text-[#2b2723] leading-snug">
                        {card.oppositeEn
                          ? `${card.en} ↔ ${card.oppositeEn}`
                          : card.en.replace(/\n/g, " ")}
                      </div>
                      {(card.clockHour !== undefined && card.subEn) || card.oppositeKr || card.kr ? (
                        <div className="text-xs font-bold text-[#6b6359]">
                          {card.clockHour !== undefined && card.subEn
                            ? `${card.subEn} · ${card.kr}`
                            : card.oppositeKr
                              ? `${card.kr} ↔ ${card.oppositeKr}`
                              : card.kr}
                        </div>
                      ) : null}
                    </div>

                    <Volume2
                      className={`w-4 h-4 ${isActive ? "text-[#3b6982]" : "text-[#9c9284]"}`}
                    />
                  </button>
                );
              })}
            </div>
          </section>
        ))}

        <footer className="text-center text-xs font-semibold text-[#6b6359] pt-2 pb-6">
          BADA English · 생활 기초 영어 12개월 교구 오디오
        </footer>
      </div>
    </div>
  );
};
