import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Star, Volume2 } from "lucide-react";
import type { StudentAlphabetProgress, StudentUser } from "../../types";
import {
  ALL_ALPHABET_LETTERS,
  ALPHABET_GLYPHS,
  ALPHABET_ISLANDS,
  CONFUSABLE_LOWERCASE,
  type AlphabetIslandSpec
} from "../../data/alphabetCurriculum";
import { playSoftTone, speakAlphabetLetterName, stopAllSpeech } from "../../utils/speech";
import { AlphabetPointerButton } from "./AlphabetPointerButton";
import { AlphabetTraceCanvas } from "./AlphabetTraceCanvas";

interface AlphabetStudioProps {
  user: StudentUser;
  onBackHome: () => void;
}

type StudioView =
  | { mode: "map" }
  | { mode: "island"; islandId: number; step: 1 | 2 | 3 | 4 | "done" }
  | { mode: "final"; part: 1 | 2 | "done" };

const FINAL_BLANK_INDICES = [1, 4, 7, 10, 14, 18, 21, 24] as const;

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function buildLetterChoices(targetUpper: string, displayCase: "upper" | "lower"): string[] {
  const target = displayCase === "upper" ? targetUpper.toUpperCase() : targetUpper.toLowerCase();
  const pool: string[] = [];

  if (displayCase === "lower") {
    const conf = CONFUSABLE_LOWERCASE[target] || [];
    for (const c of conf) {
      if (c !== target && !pool.includes(c)) pool.push(c);
    }
    const extra = shuffleArray(ALL_ALPHABET_LETTERS.map((l) => l.toLowerCase()));
    for (const e of extra) {
      if (pool.length >= 3) break;
      if (e !== target && !pool.includes(e)) pool.push(e);
    }
  } else {
    const extra = shuffleArray(ALL_ALPHABET_LETTERS);
    for (const e of extra) {
      if (pool.length >= 3) break;
      if (e !== target && !pool.includes(e)) pool.push(e);
    }
  }

  return shuffleArray([target, ...pool.slice(0, 3)]);
}

export const AlphabetStudio: React.FC<AlphabetStudioProps> = ({ user, onBackHome }) => {
  const [progress, setProgress] = useState<StudentAlphabetProgress | null>(null);
  const [view, setView] = useState<StudioView>({ mode: "map" });

  // Island Step 1 (See & Hear)
  const [step1Idx, setStep1Idx] = useState(0);
  const [step1Ready, setStep1Ready] = useState(false);

  // Island Step 2 (Trace pairs: A, a, B, b, ...)
  const [step2Idx, setStep2Idx] = useState(0);

  // Island Step 3 (Match Upper -> Lower)
  const [step3Order, setStep3Order] = useState<string[]>([]);
  const [step3Idx, setStep3Idx] = useState(0);
  const [step3Choices, setStep3Choices] = useState<string[]>([]);
  const [step3Hit, setStep3Hit] = useState<string | null>(null);
  const [step3Wrong, setStep3Wrong] = useState<string | null>(null);
  const [step3Mistakes, setStep3Mistakes] = useState(0);

  // Island Step 4 (Sequence Order)
  const [step4Tiles, setStep4Tiles] = useState<string[]>([]);
  const [step4Placed, setStep4Placed] = useState<string[]>([]);
  const [step4Wrong, setStep4Wrong] = useState<string | null>(null);
  const [step4Mistakes, setStep4Mistakes] = useState(0);
  const [lastEarnedStars, setLastEarnedStars] = useState(3);

  // Final A-Z Challenge
  const [finalTargets, setFinalTargets] = useState<string[]>([]);
  const [finalPart1Idx, setFinalPart1Idx] = useState(0);
  const [finalPart1Choices, setFinalPart1Choices] = useState<string[]>([]);
  const [finalPart1Correct, setFinalPart1Correct] = useState(0);
  const [finalPart1WrongFlag, setFinalPart1WrongFlag] = useState(false);
  const [finalPart1Hit, setFinalPart1Hit] = useState<string | null>(null);
  const [finalPart1Shake, setFinalPart1Shake] = useState<string | null>(null);

  const [finalFilled, setFinalFilled] = useState<Record<number, string>>({});
  const [finalBank, setFinalBank] = useState<string[]>([]);
  const [finalPart2Correct, setFinalPart2Correct] = useState(0);
  const [finalBlankWrongFlag, setFinalBlankWrongFlag] = useState(false);
  const [finalBankShake, setFinalBankShake] = useState<string | null>(null);
  const [finalResultScore, setFinalResultScore] = useState(0);

  const timerRef = useRef<number | null>(null);

  const clearPendingTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    const loadProgress = async () => {
      try {
        const res = await fetch(`/api/alphabet/progress?userId=${encodeURIComponent(user.id)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (active && data.ok && data.progress) {
          setProgress(data.progress as StudentAlphabetProgress);
        }
      } catch {
        // ignore transient fetch failure
      }
    };
    void loadProgress();
    return () => {
      active = false;
      clearPendingTimer();
      stopAllSpeech();
    };
  }, [user.id, clearPendingTimer]);

  const saveProgress = useCallback(
    async (patch: Record<string, unknown>) => {
      try {
        const res = await fetch("/api/alphabet/progress", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: user.id, ...patch })
        });
        if (!res.ok) return;
        const data = await res.json();
        if (data.ok && data.progress) {
          setProgress(data.progress as StudentAlphabetProgress);
        }
      } catch {
        // ignore network hiccup
      }
    },
    [user.id]
  );

  const currentIsland: AlphabetIslandSpec | null = useMemo(() => {
    if (view.mode !== "island") return null;
    return ALPHABET_ISLANDS.find((isl) => isl.id === view.islandId) || ALPHABET_ISLANDS[0];
  }, [view]);

  const step2Pairs = useMemo(() => {
    if (!currentIsland) return [];
    return currentIsland.letters.flatMap((L) => [
      { letter: L, caseType: "upper" as const, glyph: ALPHABET_GLYPHS[L] },
      { letter: L, caseType: "lower" as const, glyph: ALPHABET_GLYPHS[L.toLowerCase()] }
    ]);
  }, [currentIsland]);

  const initStep3 = useCallback((island: AlphabetIslandSpec) => {
    const order = shuffleArray(island.letters);
    setStep3Order(order);
    setStep3Idx(0);
    setStep3Hit(null);
    setStep3Wrong(null);
    setStep3Mistakes(0);
    if (order[0]) {
      setStep3Choices(buildLetterChoices(order[0], "lower"));
    }
  }, []);

  const initStep4 = useCallback((island: AlphabetIslandSpec) => {
    setStep4Tiles(shuffleArray(island.letters));
    setStep4Placed([]);
    setStep4Wrong(null);
    setStep4Mistakes(0);
  }, []);

  const startIsland = useCallback(
    (islandId: number) => {
      clearPendingTimer();
      stopAllSpeech();
      setStep1Idx(0);
      setStep1Ready(false);
      setStep2Idx(0);
      setView({ mode: "island", islandId, step: 1 });
    },
    [clearPendingTimer]
  );

  const startFinalChallenge = useCallback(() => {
    clearPendingTimer();
    stopAllSpeech();
    const targets = shuffleArray(ALL_ALPHABET_LETTERS).slice(0, 10);
    setFinalTargets(targets);
    setFinalPart1Idx(0);
    setFinalPart1Correct(0);
    setFinalPart1WrongFlag(false);
    setFinalPart1Hit(null);
    setFinalPart1Shake(null);
    if (targets[0]) {
      setFinalPart1Choices(buildLetterChoices(targets[0], "upper"));
    }
    const missingLetters = FINAL_BLANK_INDICES.map((idx) => ALL_ALPHABET_LETTERS[idx]);
    setFinalFilled({});
    setFinalBank(shuffleArray(missingLetters));
    setFinalPart2Correct(0);
    setFinalBlankWrongFlag(false);
    setFinalBankShake(null);
    setFinalResultScore(0);
    setView({ mode: "final", part: 1 });
  }, [clearPendingTimer]);

  // Step 1 audio auto-play + unlock next button
  useEffect(() => {
    if (view.mode !== "island" || view.step !== 1 || !currentIsland) return;
    const letter = currentIsland.letters[step1Idx];
    if (!letter) return;
    setStep1Ready(false);
    let done = false;
    const markReady = () => {
      if (done) return;
      done = true;
      setStep1Ready(true);
    };
    const fallback = window.setTimeout(markReady, 700);
    speakAlphabetLetterName(letter, markReady);
    return () => {
      window.clearTimeout(fallback);
    };
  }, [view, currentIsland, step1Idx]);

  // Step 2 audio cue on glyph change
  useEffect(() => {
    if (view.mode !== "island" || view.step !== 2) return;
    const pair = step2Pairs[step2Idx];
    if (!pair) return;
    speakAlphabetLetterName(pair.letter);
  }, [view, step2Idx, step2Pairs]);

  // Step 3 audio cue on round change
  useEffect(() => {
    if (view.mode !== "island" || view.step !== 3) return;
    const target = step3Order[step3Idx];
    if (!target) return;
    speakAlphabetLetterName(target);
  }, [view, step3Idx, step3Order]);

  // Final Part 1 audio cue on round change
  useEffect(() => {
    if (view.mode !== "final" || view.part !== 1) return;
    const target = finalTargets[finalPart1Idx];
    if (!target) return;
    speakAlphabetLetterName(target);
  }, [view, finalPart1Idx, finalTargets]);

  const goMap = () => {
    clearPendingTimer();
    stopAllSpeech();
    setView({ mode: "map" });
  };

  // Recommended next target on the Map
  const recommendedTarget = useMemo(() => {
    const starsMap = progress?.island_stars || {};
    const nextIsl = ALPHABET_ISLANDS.find((isl) => Number(starsMap[String(isl.id)] || 0) < 3);
    if (nextIsl) return `island-${nextIsl.id}`;
    return "final";
  }, [progress]);

  const step1Letters = currentIsland?.letters || [];
  const step1Letter = step1Letters[step1Idx] || "A";
  const step2Item = step2Pairs[step2Idx] || null;

  const activeBlankPos = useMemo(() => {
    for (const idx of FINAL_BLANK_INDICES) {
      if (!finalFilled[idx]) return idx;
    }
    return null;
  }, [finalFilled]);

  const handleTraceDone = () => {
    if (!currentIsland || !step2Item) return;
    void saveProgress({
      masteredLetter: step2Item.letter,
      caseType: step2Item.caseType
    });
    if (step2Idx + 1 < step2Pairs.length) {
      setStep2Idx((prev) => prev + 1);
    } else {
      initStep3(currentIsland);
      setView({ mode: "island", islandId: currentIsland.id, step: 3 });
    }
  };

  const handleStep3Pick = (choiceLower: string) => {
    if (!currentIsland || step3Hit) return;
    const targetUpper = step3Order[step3Idx];
    if (!targetUpper) return;
    const expectedLower = targetUpper.toLowerCase();

    if (choiceLower === expectedLower) {
      setStep3Hit(choiceLower);
      playSoftTone(820, 0.12);
      speakAlphabetLetterName(targetUpper);
      clearPendingTimer();
      timerRef.current = window.setTimeout(() => {
        if (step3Idx + 1 < step3Order.length) {
          const nextIdx = step3Idx + 1;
          setStep3Idx(nextIdx);
          setStep3Hit(null);
          setStep3Wrong(null);
          setStep3Choices(buildLetterChoices(step3Order[nextIdx], "lower"));
        } else {
          initStep4(currentIsland);
          setView({ mode: "island", islandId: currentIsland.id, step: 4 });
        }
      }, 750);
    } else {
      setStep3Wrong(choiceLower);
      setStep3Mistakes((m) => m + 1);
      playSoftTone(240, 0.08);
      clearPendingTimer();
      timerRef.current = window.setTimeout(() => setStep3Wrong(null), 380);
    }
  };

  const handleStep4Pick = (tileLetter: string) => {
    if (!currentIsland) return;
    const expected = currentIsland.letters[step4Placed.length];
    if (!expected) return;

    if (tileLetter === expected) {
      const nextPlaced = [...step4Placed, tileLetter];
      setStep4Placed(nextPlaced);
      setStep4Tiles((prev) => prev.filter((l) => l !== tileLetter));
      playSoftTone(760, 0.09);
      speakAlphabetLetterName(tileLetter);

      if (nextPlaced.length >= currentIsland.letters.length) {
        const earned = step3Mistakes + step4Mistakes <= 2 ? 3 : 2;
        setLastEarnedStars(earned);
        void saveProgress({
          completedIsland: currentIsland.id,
          stars: earned
        });
        clearPendingTimer();
        timerRef.current = window.setTimeout(() => {
          playSoftTone(920, 0.16);
          setView({ mode: "island", islandId: currentIsland.id, step: "done" });
        }, 650);
      }
    } else {
      setStep4Wrong(tileLetter);
      setStep4Mistakes((m) => m + 1);
      playSoftTone(240, 0.08);
      clearPendingTimer();
      timerRef.current = window.setTimeout(() => setStep4Wrong(null), 380);
    }
  };

  const handleFinalPart1Pick = (choice: string) => {
    if (finalPart1Hit) return;
    const targetUpper = finalTargets[finalPart1Idx];
    if (!targetUpper) return;
    const displayCase = finalPart1Idx % 2 === 0 ? "upper" : "lower";
    const expected = displayCase === "upper" ? targetUpper.toUpperCase() : targetUpper.toLowerCase();

    if (choice === expected) {
      setFinalPart1Hit(choice);
      const nextCorrect = finalPart1WrongFlag ? finalPart1Correct : finalPart1Correct + 1;
      setFinalPart1Correct(nextCorrect);
      playSoftTone(820, 0.12);
      speakAlphabetLetterName(targetUpper);

      clearPendingTimer();
      timerRef.current = window.setTimeout(() => {
        if (finalPart1Idx + 1 < finalTargets.length) {
          const nextIdx = finalPart1Idx + 1;
          const nextCase = nextIdx % 2 === 0 ? "upper" : "lower";
          setFinalPart1Idx(nextIdx);
          setFinalPart1Hit(null);
          setFinalPart1WrongFlag(false);
          setFinalPart1Choices(buildLetterChoices(finalTargets[nextIdx], nextCase));
        } else {
          setView({ mode: "final", part: 2 });
        }
      }, 750);
    } else {
      setFinalPart1WrongFlag(true);
      setFinalPart1Shake(choice);
      playSoftTone(240, 0.08);
      clearPendingTimer();
      timerRef.current = window.setTimeout(() => setFinalPart1Shake(null), 380);
    }
  };

  const handleFinalBankPick = (letter: string) => {
    if (activeBlankPos === null) return;
    const expected = ALL_ALPHABET_LETTERS[activeBlankPos];

    if (letter === expected) {
      const nextFilled = { ...finalFilled, [activeBlankPos]: letter };
      setFinalFilled(nextFilled);
      setFinalBank((prev) => prev.filter((item) => item !== letter));
      const nextPart2Correct = finalBlankWrongFlag ? finalPart2Correct : finalPart2Correct + 1;
      setFinalPart2Correct(nextPart2Correct);
      setFinalBlankWrongFlag(false);
      playSoftTone(780, 0.09);
      speakAlphabetLetterName(letter);

      if (Object.keys(nextFilled).length >= FINAL_BLANK_INDICES.length) {
        const score = Math.round(((finalPart1Correct + nextPart2Correct) / 18) * 100);
        const passed = score >= 80;
        setFinalResultScore(score);
        void saveProgress({
          finalScore: score,
          finalChallengePassed: passed
        });
        clearPendingTimer();
        timerRef.current = window.setTimeout(() => {
          playSoftTone(passed ? 920 : 620, 0.15);
          setView({ mode: "final", part: "done" });
        }, 650);
      }
    } else {
      setFinalBlankWrongFlag(true);
      setFinalBankShake(letter);
      playSoftTone(240, 0.08);
      clearPendingTimer();
      timerRef.current = window.setTimeout(() => setFinalBankShake(null), 380);
    }
  };

  const totalStars = progress?.total_stars ?? 0;

  return (
    <div className="max-w-4xl mx-auto py-3 space-y-5">
      {/* Minimal Top Bar */}
      <div className="card-clear-glass rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={view.mode === "map" ? onBackHome : goMap}
          className="btn-clear-glass px-3.5 py-2 rounded-full text-xs md:text-sm font-extrabold text-slate-800 inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          {view.mode === "map" ? "홈" : "지도"}
        </button>

        <div className="flex flex-col items-center gap-1">
          <h1 className="text-base md:text-lg font-black text-slate-900 tracking-tight">
            {view.mode === "map"
              ? "알파벳 A–Z"
              : view.mode === "final"
                ? "A–Z 도전"
                : currentIsland?.titleKr || "알파벳"}
          </h1>
          {view.mode === "island" && view.step !== "done" && (
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {[1, 2, 3, 4].map((sNum) => (
                <span
                  key={sNum}
                  className={`h-2 rounded-full transition-all ${
                    view.step === sNum
                      ? "w-6 bg-sky-600"
                      : Number(view.step) > sNum
                        ? "w-2 bg-sky-400"
                        : "w-2 bg-slate-300"
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#fdfaf2] border border-[#e5dcc9] text-xs font-extrabold text-amber-700">
            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
            <span>{totalStars}</span>
          </div>
          <img
            src="/assets/popo-3d.jpg"
            alt="포포"
            className="w-9 h-9 rounded-full object-cover border-2 border-amber-200 shadow-2xs"
          />
        </div>
      </div>

      {/* MAP VIEW */}
      {view.mode === "map" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
          {ALPHABET_ISLANDS.map((isl) => {
            const stars = Number(progress?.island_stars?.[String(isl.id)] || 0);
            const isRecommended = recommendedTarget === `island-${isl.id}`;
            return (
              <div
                key={isl.id}
                onClick={() => startIsland(isl.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") startIsland(isl.id);
                }}
                className="card-clear-glass rounded-3xl p-5 flex flex-col items-center justify-between gap-4 cursor-pointer hover:brightness-[1.02] transition text-center min-h-[210px]"
              >
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3].map((n) => (
                    <Star
                      key={n}
                      className={`w-5 h-5 ${
                        stars >= n
                          ? "fill-amber-400 text-amber-500"
                          : "fill-white/60 text-slate-300"
                      }`}
                    />
                  ))}
                </div>

                <div className="space-y-2.5">
                  <div
                    className="alphabet-font text-4xl font-bold tracking-tight text-slate-900"
                    style={{ color: isl.accentHex }}
                  >
                    {isl.rangeLabel}
                  </div>
                  <div className="flex items-center justify-center gap-1.5">
                    {isl.letters.map((ch) => {
                      const m = progress?.mastered_letters?.[ch];
                      const done = Boolean(m?.upper && m?.lower);
                      return (
                        <span
                          key={ch}
                          className={`w-6 h-6 rounded-full text-xs font-extrabold inline-flex items-center justify-center border ${
                            done
                              ? "bg-sky-600 text-white border-sky-600"
                              : "bg-[#fdfaf2] text-slate-600 border-[#e5dcc9]"
                          }`}
                        >
                          {ch}
                        </span>
                      );
                    })}
                  </div>
                </div>

                {isRecommended ? (
                  <div onClick={(e) => e.stopPropagation()}>
                    <AlphabetPointerButton
                      label="시작하기"
                      onClick={() => startIsland(isl.id)}
                      icon={<ArrowRight className="w-5 h-5" />}
                    />
                  </div>
                ) : (
                  <span className="btn-clear-glass px-5 py-2.5 rounded-full text-sm font-extrabold text-slate-700 inline-flex items-center gap-1.5">
                    {stars > 0 ? "다시 하기" : "열기"}
                    <ArrowRight className="w-4 h-4" />
                  </span>
                )}
              </div>
            );
          })}

          {/* 6th Card: Final A-Z Challenge */}
          <div
            onClick={startFinalChallenge}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") startFinalChallenge();
            }}
            className="card-clear-glass rounded-3xl p-5 flex flex-col items-center justify-between gap-4 cursor-pointer hover:brightness-[1.02] transition text-center min-h-[210px] border-2 border-amber-200/80"
          >
            <div className="flex items-center gap-1.5">
              {[1, 2, 3].map((n) => (
                <Star
                  key={n}
                  className={`w-5 h-5 ${
                    progress?.final_challenge_passed
                      ? "fill-amber-400 text-amber-500"
                      : "fill-white/60 text-slate-300"
                  }`}
                />
              ))}
            </div>

            <div className="space-y-1.5">
              <div className="alphabet-font text-4xl font-bold tracking-tight text-amber-600">
                A–Z
              </div>
              <div className="text-sm font-extrabold text-slate-800">
                {progress?.final_best_score ? `${progress.final_best_score}점` : "전체 도전"}
              </div>
            </div>

            {recommendedTarget === "final" ? (
              <div onClick={(e) => e.stopPropagation()}>
                <AlphabetPointerButton
                  label="A–Z 도전"
                  onClick={startFinalChallenge}
                  icon={<ArrowRight className="w-5 h-5" />}
                />
              </div>
            ) : (
              <span className="btn-clear-glass px-5 py-2.5 rounded-full text-sm font-extrabold text-slate-700 inline-flex items-center gap-1.5">
                도전하기
                <ArrowRight className="w-4 h-4" />
              </span>
            )}
          </div>
        </div>
      )}

      {/* ISLAND STEP 1: SEE & HEAR */}
      {view.mode === "island" && view.step === 1 && currentIsland && (
        <div className="card-clear-glass rounded-3xl p-6 md:p-8 flex flex-col items-center gap-6">
          <div className="flex items-center justify-center gap-2">
            {currentIsland.letters.map((ch, idx) => (
              <span
                key={ch}
                className={`w-8 h-8 rounded-full text-sm font-extrabold inline-flex items-center justify-center border ${
                  idx === step1Idx
                    ? "bg-sky-600 text-white border-sky-600 scale-110"
                    : idx < step1Idx
                      ? "bg-sky-100 text-sky-800 border-sky-300"
                      : "bg-[#fdfaf2] text-slate-500 border-[#e5dcc9]"
                }`}
              >
                {ch}
              </span>
            ))}
          </div>

          <button
            type="button"
            onClick={() => speakAlphabetLetterName(step1Letter)}
            className="w-full max-w-[340px] bg-[#fdfaf2] border-2 border-[#e5dcc9] rounded-3xl py-10 px-6 flex flex-col items-center justify-center gap-4 shadow-inner hover:brightness-[0.99] active:scale-[0.99] transition cursor-pointer"
          >
            <div className="alphabet-font text-7xl sm:text-8xl font-bold text-slate-900 tracking-wide leading-none">
              {step1Letter} {step1Letter.toLowerCase()}
            </div>
            <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-sky-50 border border-sky-200 text-sky-700 text-sm font-extrabold">
              <Volume2 className="w-4 h-4" />
              소리 듣기
            </span>
          </button>

          <AlphabetPointerButton
            label={step1Idx + 1 < step1Letters.length ? "다음" : "쓰기 시작"}
            disabled={!step1Ready}
            showPointer={step1Ready}
            onClick={() => {
              if (step1Idx + 1 < step1Letters.length) {
                setStep1Idx((i) => i + 1);
              } else {
                setStep2Idx(0);
                setView({ mode: "island", islandId: currentIsland.id, step: 2 });
              }
            }}
            icon={<ArrowRight className="w-5 h-5" />}
          />
        </div>
      )}

      {/* ISLAND STEP 2: TRACE UPPER & LOWER */}
      {view.mode === "island" && view.step === 2 && currentIsland && step2Item && (
        <div className="card-clear-glass rounded-3xl p-5 md:p-7 flex flex-col items-center gap-4">
          <div className="flex flex-wrap items-center justify-center gap-2 w-full">
            {currentIsland.letters.map((ch, idx) => {
              const upperSlot = idx * 2;
              const lowerSlot = idx * 2 + 1;
              const isCurrent = step2Idx === upperSlot || step2Idx === lowerSlot;
              const isDone = step2Idx > lowerSlot;
              return (
                <span
                  key={ch}
                  className={`px-3 py-1 rounded-full text-sm font-extrabold border inline-flex items-center gap-1 ${
                    isCurrent
                      ? "bg-sky-600 text-white border-sky-600"
                      : isDone
                        ? "bg-sky-100 text-sky-800 border-sky-300"
                        : "bg-[#fdfaf2] text-slate-500 border-[#e5dcc9]"
                  }`}
                >
                  {isDone && <Check className="w-3.5 h-3.5" />}
                  {ch}
                </span>
              );
            })}
            <button
              type="button"
              onClick={() => speakAlphabetLetterName(step2Item.letter)}
              className="ml-2 px-3 py-1.5 rounded-full bg-[#fdfaf2] border border-[#e5dcc9] text-sky-700 text-sm font-extrabold inline-flex items-center gap-1.5 hover:bg-sky-50"
            >
              <Volume2 className="w-4 h-4" />
              <span className="alphabet-font text-base font-bold">
                {step2Item.caseType === "upper"
                  ? step2Item.letter
                  : step2Item.letter.toLowerCase()}
              </span>
            </button>
          </div>

          <AlphabetTraceCanvas
            key={step2Item.glyph.key}
            glyph={step2Item.glyph}
            onComplete={handleTraceDone}
          />
        </div>
      )}

      {/* ISLAND STEP 3: MATCH UPPER -> LOWER */}
      {view.mode === "island" && view.step === 3 && currentIsland && (
        <div className="card-clear-glass rounded-3xl p-6 md:p-8 flex flex-col items-center gap-6">
          <div className="text-xs font-extrabold text-slate-600">
            {step3Idx + 1} / {step3Order.length}
          </div>

          <button
            type="button"
            onClick={() => {
              if (step3Order[step3Idx]) speakAlphabetLetterName(step3Order[step3Idx]);
            }}
            className="w-36 h-36 rounded-3xl bg-[#fdfaf2] border-2 border-[#e5dcc9] flex flex-col items-center justify-center gap-1 shadow-inner hover:brightness-[0.99] cursor-pointer"
          >
            <span className="alphabet-font text-6xl font-bold text-slate-900 leading-none">
              {step3Order[step3Idx]}
            </span>
            <Volume2 className="w-4 h-4 text-sky-600" />
          </button>

          <div className="grid grid-cols-2 gap-4 w-full max-w-sm">
            {step3Choices.map((ch) => {
              const isHit = step3Hit === ch;
              const isWrong = step3Wrong === ch;
              return (
                <button
                  key={ch}
                  type="button"
                  onClick={() => handleStep3Pick(ch)}
                  className={`alphabet-font min-h-[84px] rounded-2xl border-2 text-4xl font-bold transition cursor-pointer ${
                    isHit
                      ? "bg-success-500 text-white border-success-600 scale-[1.03]"
                      : isWrong
                        ? "animate-gentle-shake bg-danger-50 text-danger-700 border-danger-300"
                        : "bg-[#fdfaf2] hover:bg-sky-50 text-slate-900 border-[#e5dcc9]"
                  }`}
                >
                  {ch}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ISLAND STEP 4: TAP IN ORDER */}
      {view.mode === "island" && view.step === 4 && currentIsland && (
        <div className="card-clear-glass rounded-3xl p-6 md:p-8 flex flex-col items-center gap-6">
          <div className="flex flex-wrap items-center justify-center gap-3">
            {currentIsland.letters.map((_, idx) => {
              const filled = step4Placed[idx];
              const isNext = idx === step4Placed.length;
              return (
                <div
                  key={idx}
                  className={`w-16 h-16 rounded-2xl border-2 flex items-center justify-center transition ${
                    filled
                      ? "bg-sky-600 text-white border-sky-700"
                      : isNext
                        ? "bg-sky-50 border-sky-400 ring-4 ring-sky-200 text-sky-700"
                        : "bg-[#fdfaf2] border-[#e5dcc9] text-slate-400"
                  }`}
                >
                  {filled ? (
                    <span className="alphabet-font text-3xl font-bold">{filled}</span>
                  ) : (
                    <span className="text-sm font-extrabold">{idx + 1}</span>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3.5 max-w-md">
            {step4Tiles.map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => handleStep4Pick(ch)}
                className={`alphabet-font w-20 h-20 rounded-2xl border-2 text-4xl font-bold transition cursor-pointer ${
                  step4Wrong === ch
                    ? "animate-gentle-shake bg-danger-50 text-danger-700 border-danger-300"
                    : "bg-[#fdfaf2] hover:bg-sky-50 text-slate-900 border-[#e5dcc9] shadow-sm"
                }`}
              >
                {ch}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ISLAND COMPLETE CARD */}
      {view.mode === "island" && view.step === "done" && currentIsland && (
        <div className="card-clear-glass rounded-3xl p-8 flex flex-col items-center gap-5 text-center">
          <img
            src="/assets/popo-3d.jpg"
            alt="포포"
            className="w-24 h-24 rounded-full object-cover border-4 border-amber-200 shadow-md"
          />
          <div className="flex items-center gap-2">
            {[1, 2, 3].map((n) => (
              <Star
                key={n}
                className={`w-8 h-8 ${
                  lastEarnedStars >= n
                    ? "fill-amber-400 text-amber-500"
                    : "fill-white text-slate-300"
                }`}
              />
            ))}
          </div>
          <h2 className="alphabet-font text-3xl font-bold text-slate-900">
            {currentIsland.rangeLabel} 완료!
          </h2>
          <AlphabetPointerButton
            label={currentIsland.id < 5 ? "다음 섬으로" : "A–Z 도전"}
            onClick={() => {
              if (currentIsland.id < 5) {
                startIsland(currentIsland.id + 1);
              } else {
                startFinalChallenge();
              }
            }}
            icon={<ArrowRight className="w-5 h-5" />}
          />
          <button
            type="button"
            onClick={goMap}
            className="btn-clear-glass px-5 py-2 rounded-full text-xs font-extrabold text-slate-700"
          >
            지도로 가기
          </button>
        </div>
      )}

      {/* FINAL CHALLENGE PART 1: LISTEN & CHOOSE */}
      {view.mode === "final" && view.part === 1 && (
        <div className="card-clear-glass rounded-3xl p-6 md:p-8 flex flex-col items-center gap-6">
          <div className="text-xs font-extrabold text-slate-600">
            {finalPart1Idx + 1} / {finalTargets.length}
          </div>

          <button
            type="button"
            onClick={() => {
              const t = finalTargets[finalPart1Idx];
              if (t) speakAlphabetLetterName(t);
            }}
            className="w-28 h-28 rounded-full btn-water-glass flex flex-col items-center justify-center gap-1 shadow-md cursor-pointer"
          >
            <Volume2 className="w-10 h-10" />
            <span className="text-xs font-extrabold">다시 듣기</span>
          </button>

          <div className="grid grid-cols-2 gap-4 w-full max-w-sm">
            {finalPart1Choices.map((ch) => {
              const isHit = finalPart1Hit === ch;
              const isShake = finalPart1Shake === ch;
              return (
                <button
                  key={ch}
                  type="button"
                  onClick={() => handleFinalPart1Pick(ch)}
                  className={`alphabet-font min-h-[84px] rounded-2xl border-2 text-4xl font-bold transition cursor-pointer ${
                    isHit
                      ? "bg-success-500 text-white border-success-600 scale-[1.03]"
                      : isShake
                        ? "animate-gentle-shake bg-danger-50 text-danger-700 border-danger-300"
                        : "bg-[#fdfaf2] hover:bg-sky-50 text-slate-900 border-[#e5dcc9]"
                  }`}
                >
                  {ch}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* FINAL CHALLENGE PART 2: A-Z FILL BLANKS */}
      {view.mode === "final" && view.part === 2 && (
        <div className="card-clear-glass rounded-3xl p-5 md:p-7 flex flex-col items-center gap-6">
          <div className="grid grid-cols-6 sm:grid-cols-7 md:grid-cols-9 gap-2 w-full">
            {ALL_ALPHABET_LETTERS.map((ch, idx) => {
              const isBlankSlot = FINAL_BLANK_INDICES.includes(
                idx as (typeof FINAL_BLANK_INDICES)[number]
              );
              const filledLetter = finalFilled[idx];
              const isActiveBlank = activeBlankPos === idx;

              if (!isBlankSlot) {
                return (
                  <div
                    key={ch}
                    className="alphabet-font h-12 rounded-xl bg-[#fdfaf2] border border-[#e5dcc9] flex items-center justify-center text-xl font-bold text-slate-800"
                  >
                    {ch}
                  </div>
                );
              }

              return (
                <div
                  key={ch}
                  className={`alphabet-font h-12 rounded-xl border-2 flex items-center justify-center text-xl font-bold transition ${
                    filledLetter
                      ? "bg-sky-600 text-white border-sky-700"
                      : isActiveBlank
                        ? "bg-sky-50 border-sky-500 ring-4 ring-sky-200 text-sky-700"
                        : "bg-white/75 border-dashed border-slate-300 text-slate-300"
                  }`}
                >
                  {filledLetter || "?"}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            {finalBank.map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => handleFinalBankPick(ch)}
                className={`alphabet-font w-16 h-16 rounded-2xl border-2 text-3xl font-bold transition cursor-pointer ${
                  finalBankShake === ch
                    ? "animate-gentle-shake bg-danger-50 text-danger-700 border-danger-300"
                    : "bg-[#fdfaf2] hover:bg-sky-50 text-slate-900 border-[#e5dcc9] shadow-sm"
                }`}
              >
                {ch}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* FINAL CHALLENGE RESULT */}
      {view.mode === "final" && view.part === "done" && (
        <div className="card-clear-glass rounded-3xl p-8 flex flex-col items-center gap-5 text-center">
          <img
            src="/assets/popo-3d.jpg"
            alt="포포"
            className="w-24 h-24 rounded-full object-cover border-4 border-amber-200 shadow-md"
          />
          <div className="flex items-center gap-2">
            {[1, 2, 3].map((n) => (
              <Star
                key={n}
                className={`w-8 h-8 ${
                  finalResultScore >= 80 || n === 1
                    ? "fill-amber-400 text-amber-500"
                    : "fill-white text-slate-300"
                }`}
              />
            ))}
          </div>
          <div className="alphabet-font text-4xl font-bold text-slate-900">
            {finalResultScore}점
          </div>
          {finalResultScore >= 80 ? (
            <AlphabetPointerButton label="지도로 가기" onClick={goMap} />
          ) : (
            <>
              <AlphabetPointerButton label="다시 도전" onClick={startFinalChallenge} />
              <button
                type="button"
                onClick={goMap}
                className="btn-clear-glass px-5 py-2 rounded-full text-xs font-extrabold text-slate-700"
              >
                지도로 가기
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};
