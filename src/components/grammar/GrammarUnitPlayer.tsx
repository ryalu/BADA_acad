import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, BookOpen, Eye, Volume2 } from "lucide-react";
import type { Book, BookGrammarData, StudentGrammarState, StudentUser } from "../../types";
import { type GrammarUnitDef } from "../../data/grammarCurriculum";
import { buildUnitDayRounds } from "../../data/grammarPracticePools";
import { DiscoveryVisualCard, getPosChipStyle } from "./GrammarVisuals";
import { GrammarGameRoundView } from "./GrammarGameRoundView";
import { playSoftTone, speakEnglish, speakPopoKorean } from "../../utils/speech";

interface GrammarUnitPlayerProps {
  userId: string;
  unit: GrammarUnitDef;
  dayNum: 1 | 2 | 3;
  book?: Book;
  bookGrammar?: BookGrammarData;
  onUnitCompleted: (payload: { state: StudentGrammarState; user?: StudentUser }) => void;
  onBackHome: () => void;
}

type CompletionOutcome =
  | "day_completed"
  | "unit_mastered"
  | "unit_mastered_boss_unlocked"
  | "day3_retry_tomorrow"
  | "already_done_today";

const DAY_LABELS: Record<1 | 2 | 3, string> = {
  1: "1일차 · 만나기",
  2: "2일차 · 익히기",
  3: "3일차 · 통과 챌린지"
};

/**
 * 3-Day Mastery Unit Player (1 session per KST day, ZERO emojis):
 * - Day 1: Visual Discovery -> Storybook Hover Play -> 4 Foundational Games
 * - Day 2: Storybook Refresh (+ optional picture peek) -> 5 Fresh Games
 * - Day 3: Direct 5-Round Challenge (80%+ first-try accuracy masters the unit)
 */
export const GrammarUnitPlayer: React.FC<GrammarUnitPlayerProps> = ({
  userId,
  unit,
  dayNum,
  book,
  bookGrammar,
  onUnitCompleted,
  onBackHome
}) => {
  const initialStep: 1 | 2 | 3 = dayNum === 1 ? 1 : dayNum === 2 ? 2 : 3;
  const [step, setStep] = useState<1 | 2 | 3>(initialStep);
  const [activeWordKey, setActiveWordKey] = useState<string | null>(null);
  const [hoveredWordKey, setHoveredWordKey] = useState<string | null>(null);
  const [foldBrackets, setFoldBrackets] = useState<boolean>(
    Boolean(unit.storybookFocus.showBrackets)
  );
  const [gameIdx, setGameIdx] = useState(0);
  const [firstTryCorrect, setFirstTryCorrect] = useState(0);
  const [missedTags, setMissedTags] = useState<string[]>([]);
  const [finished, setFinished] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resultMeta, setResultMeta] = useState<{
    outcome: CompletionOutcome;
    completedDay: number;
    finalCorrect: number;
  }>({
    outcome: "day_completed",
    completedDay: dayNum,
    finalCorrect: 0
  });

  useEffect(() => {
    const closePopover = () => setActiveWordKey(null);
    window.addEventListener("click", closePopover);
    return () => window.removeEventListener("click", closePopover);
  }, []);

  const rounds = useMemo(
    () => buildUnitDayRounds(unit, dayNum, bookGrammar),
    [unit, dayNum, bookGrammar]
  );

  const showcaseSentences = useMemo(() => {
    const sents = bookGrammar?.sentences || [];
    return sents.slice(0, 3);
  }, [bookGrammar]);

  const handlePassRound = async (missedOnce: boolean, weakTag: string) => {
    const nextCorrect = missedOnce ? firstTryCorrect : firstTryCorrect + 1;
    const nextWeak = missedOnce && weakTag ? [...missedTags, weakTag] : missedTags;
    if (!missedOnce) setFirstTryCorrect(nextCorrect);
    if (missedOnce && weakTag) setMissedTags(nextWeak);

    if (gameIdx + 1 < rounds.length) {
      setGameIdx(gameIdx + 1);
      return;
    }

    setFinished(true);
    setSaving(true);
    playSoftTone(940, 0.24);
    try {
      const res = await fetch("/api/grammar/unit-complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId,
          unitId: unit.id,
          firstTryCorrect: nextCorrect,
          totalRounds: rounds.length,
          weakTags: nextWeak,
          earnedStars: dayNum === 3 ? 15 : 10
        })
      });
      const data = await res.json();
      const outcome: CompletionOutcome = data.outcome || "day_completed";
      const completedDay = Number(data.completedDay) || dayNum;
      setResultMeta({
        outcome,
        completedDay,
        finalCorrect: nextCorrect
      });

      if (outcome === "unit_mastered" || outcome === "unit_mastered_boss_unlocked") {
        void speakPopoKorean(`${unit.titleKr} 단계를 완벽하게 통과했어요! 정말 멋져요!`);
      } else if (outcome === "day3_retry_tomorrow") {
        void speakPopoKorean("끝까지 잘 풀었어요! 내일 한 번 더 도전해 보자!");
      } else {
        void speakPopoKorean(`${completedDay}일차 놀이를 멋지게 끝냈어요! 내일 또 만나요!`);
      }

      if (res.ok && data.ok && data.state) {
        onUnitCompleted({ state: data.state, user: data.user });
      }
    } finally {
      setSaving(false);
    }
  };

  if (finished) {
    const { outcome, completedDay, finalCorrect } = resultMeta;
    let stampText = `${completedDay}일차 완료`;
    let headline = `${unit.titleKr} · ${completedDay}일차 완료`;
    let subline = `내일 ${completedDay + 1}일차 놀이로 이어서 해봐요.`;

    if (outcome === "unit_mastered") {
      stampText = "단계 마스터";
      headline = `${unit.titleKr} 통과!`;
      subline = `한 번에 맞힌 문제 ${finalCorrect} / ${rounds.length} · 내일부터 다음 단계가 열려요.`;
    } else if (outcome === "unit_mastered_boss_unlocked") {
      stampText = `Stage ${unit.stage} 완료`;
      headline = `Stage ${unit.stage} 유닛을 모두 마스터했어요!`;
      subline = `한 번에 맞힌 문제 ${finalCorrect} / ${rounds.length} · 내일 Stage ${unit.stage} 종합 챌린지에 도전해요.`;
    } else if (outcome === "day3_retry_tomorrow") {
      stampText = "멋진 도전";
      headline = `오늘도 끝까지 잘 풀었어요 (${finalCorrect} / ${rounds.length})`;
      subline = "내일 한 번 더 도전해서 이 단계를 통과해 봐요.";
    } else if (outcome === "already_done_today") {
      stampText = "오늘 완료";
      headline = "오늘의 문법 탐험을 이미 마쳤어요";
      subline = "내일 이어서 다음 회차를 진행해 봐요.";
    }

    return (
      <div className="card-clear-glass rounded-3xl p-8 text-center space-y-5 max-w-2xl mx-auto">
        <div className="animate-popo-stamp w-36 h-36 mx-auto rounded-full border-4 border-double border-sky-600 bg-white/85 flex flex-col items-center justify-center gap-1.5 shadow-lg">
          <img
            src="/assets/popo-3d.jpg"
            alt="포포 도장"
            className="w-16 h-16 rounded-full object-cover border-2 border-sky-400"
          />
          <span className="text-sm font-black text-sky-900">{stampText}</span>
        </div>

        <div className="space-y-1.5">
          <h2 className="text-2xl font-black text-slate-900">{headline}</h2>
          <p className="text-sm font-bold text-slate-600">{subline}</p>
        </div>

        <div className="flex justify-center pt-1">
          <button
            type="button"
            disabled={saving}
            onClick={onBackHome}
            className="px-7 py-3.5 rounded-2xl btn-water-glass text-base font-extrabold"
          >
            {saving ? "저장 중..." : "학습 맵으로 돌아가기"}
          </button>
        </div>
      </div>
    );
  }

  const showBracketToggle =
    unit.stage >= 4 ||
    Boolean(unit.storybookFocus.showBrackets) ||
    showcaseSentences.some((s) => (s.modifier_spans?.length || 0) > 0);

  const stepTabs =
    dayNum === 1
      ? [
          { num: 1 as const, label: "1 그림 보기" },
          { num: 2 as const, label: "2 책에서 찾기" },
          { num: 3 as const, label: "3 놀이하기" }
        ]
      : dayNum === 2
        ? [
            { num: 2 as const, label: "1 책에서 찾기" },
            { num: 3 as const, label: "2 놀이하기" }
          ]
        : [];

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      {/* Clean Top Stage Title + Minimal Day Indicator */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="text-xs font-extrabold text-sky-800">{DAY_LABELS[dayNum]}</div>
          <div className="text-base font-black text-slate-900">
            Stage {unit.stage} · {unit.titleKr}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {dayNum === 2 && step !== 1 && (
            <button
              type="button"
              onClick={() => setStep(1)}
              className="px-3 py-1.5 rounded-full bg-white/75 border border-white text-xs font-extrabold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1"
            >
              <Eye className="w-3.5 h-3.5" />
              그림 다시 보기
            </button>
          )}
          {stepTabs.map((item) => (
            <button
              key={item.num}
              type="button"
              onClick={() => setStep(item.num)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold transition ${
                step === item.num
                  ? "btn-water-glass"
                  : step > item.num
                    ? "surface-water-glass text-sky-900"
                    : "bg-white/65 border border-white text-slate-500"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* STEP 1: VISUAL DISCOVERY */}
      {step === 1 && (
        <div className="card-clear-glass rounded-3xl p-5 md:p-7 space-y-6">
          <DiscoveryVisualCard unit={unit} />
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="px-7 py-3.5 rounded-2xl btn-water-glass text-base font-extrabold inline-flex items-center gap-2"
            >
              원서 문장으로 보기
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: INTERACTIVE STORYBOOK SENTENCES WITH HOVER/TAP POPOVER */}
      {step === 2 && (
        <div className="card-clear-glass rounded-3xl p-5 md:p-7 space-y-5 overflow-visible">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-black text-sky-800">
                <BookOpen className="w-4 h-4" />
                {book?.title || "오늘의 원서"}
              </div>
              <h3 className="text-xl md:text-2xl font-black text-slate-900 mt-0.5">
                {unit.storybookFocus.highlightTipKr}
              </h3>
            </div>

            {showBracketToggle && (
              <button
                type="button"
                onClick={() => setFoldBrackets((v) => !v)}
                className={`px-3.5 py-2 rounded-full text-xs font-extrabold border transition ${
                  foldBrackets
                    ? "bg-amber-100 border-amber-400 text-amber-950"
                    : "bg-white/80 border-white text-slate-700"
                }`}
              >
                {foldBrackets ? "장소 말 괄호 펴기" : "장소 말 괄호 접기"}
              </button>
            )}
          </div>

          <div className="space-y-4 overflow-visible">
            {showcaseSentences.length === 0 ? (
              <div className="rounded-2xl bg-white/80 p-5 text-center text-sm font-bold text-slate-600">
                아래 놀이하기 버튼을 눌러 재미있는 게임을 시작해 보세요.
              </div>
            ) : (
              showcaseSentences.map((sent) => (
                <div
                  key={sent.index}
                  className="rounded-2xl bg-white/80 border border-white p-4 md:p-5 space-y-3 overflow-visible"
                >
                  <div className="flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => speakEnglish(sent.en, 0.88, 1.04)}
                      className="px-3 py-1 rounded-full bg-sky-50 border border-sky-200 text-xs font-extrabold text-sky-800 inline-flex items-center gap-1"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      문장 듣기
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 overflow-visible pt-1">
                    {sent.tokens.map((tok, ti) => {
                      const posInfo = getPosChipStyle(tok.pos);
                      const inMod = tok.mod_group !== null;
                      const prevInMod =
                        ti > 0 && sent.tokens[ti - 1].mod_group === tok.mod_group && inMod;
                      const nextInMod =
                        ti + 1 < sent.tokens.length &&
                        sent.tokens[ti + 1].mod_group === tok.mod_group &&
                        inMod;
                      const isEmphasized =
                        !unit.storybookFocus.posTargets ||
                        unit.storybookFocus.posTargets.includes(tok.pos);
                      const wordKey = `${sent.index}-${ti}`;
                      const isOpen = hoveredWordKey === wordKey || activeWordKey === wordKey;

                      return (
                        <div
                          key={`${tok.word}-${ti}`}
                          className="relative inline-block"
                          onMouseEnter={() => setHoveredWordKey(wordKey)}
                          onMouseLeave={() =>
                            setHoveredWordKey((k) => (k === wordKey ? null : k))
                          }
                        >
                          {isOpen && (
                            <div
                              role="tooltip"
                              className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2.5 z-30 w-52 pointer-events-none rounded-2xl bg-slate-900/95 text-white px-3.5 py-2.5 shadow-xl text-left space-y-1"
                            >
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`w-2.5 h-2.5 rounded-full ${posInfo.dotClass} shrink-0`}
                                />
                                <span className="text-xs font-black">{posInfo.titleKr}</span>
                                <span className="text-[10px] font-semibold text-slate-300 ml-auto">
                                  {posInfo.termKr}
                                </span>
                              </div>
                              <div className="text-[11px] font-medium text-slate-200 leading-snug">
                                {posInfo.kidTipKr}
                              </div>
                              <div className="w-2.5 h-2.5 bg-slate-900/95 rotate-45 absolute left-1/2 -translate-x-1/2 -bottom-1" />
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              speakEnglish(tok.word, 0.84, 1.05);
                              setActiveWordKey((prev) => (prev === wordKey ? null : wordKey));
                            }}
                            className={`px-3.5 py-2 rounded-2xl border-2 storybook-font text-lg md:text-xl font-black transition ${
                              posInfo.chipClass
                            } ${foldBrackets && inMod ? "opacity-65 scale-95 border-dashed" : ""} ${
                              isEmphasized ? "shadow-xs" : "opacity-85"
                            } ${isOpen ? "ring-2 ring-sky-400 scale-[1.03]" : ""}`}
                          >
                            {foldBrackets && inMod && !prevInMod ? "(" : ""}
                            {tok.word}
                            {foldBrackets && inMod && !nextInMod ? ")" : ""}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  <div className="text-sm font-bold text-slate-600">{sent.kr}</div>
                </div>
              ))
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-slate-700">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-500" /> 이름 말
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-danger-500" /> 움직임 말
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-success-500" /> 꾸며주는 말
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" /> 위치 말
              </span>
            </div>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="px-7 py-3.5 rounded-2xl btn-water-glass text-base font-extrabold inline-flex items-center gap-2"
            >
              놀이 시작하기
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: INTERACTIVE MINI GAMES */}
      {step === 3 && rounds[gameIdx] && (
        <GrammarGameRoundView
          round={rounds[gameIdx]}
          roundNum={gameIdx + 1}
          totalRounds={rounds.length}
          onPassRound={handlePassRound}
        />
      )}
    </div>
  );
};
