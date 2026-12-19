import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Award, Check, RotateCcw, Volume2, X } from "lucide-react";
import type {
  Book,
  StudentAlphabetProgress,
  StudentGrammarState,
  StudentPhonicsState,
  StudentUser,
  StudentVocabState
} from "../../types";
import {
  buildStorybookMiniQuiz,
  type BookQuizPersonalContext,
  type BookQuizQuestion
} from "../../utils/bookQuizBuilder";
import { playSoftTone, speakEnglish, speakPhonemeSound } from "../../utils/speech";

interface StorybookMiniQuizProps {
  book: Book;
  weekNum: 1 | 2 | 3 | 4;
  student?: StudentUser | null;
  userId?: string;
  onFinishToMap: () => void;
  onOpenPhonicsTest?: () => void;
}

export const StorybookMiniQuiz: React.FC<StorybookMiniQuizProps> = ({
  book,
  weekNum,
  student,
  userId,
  onFinishToMap,
  onOpenPhonicsTest
}) => {
  const effectiveUserId = userId || student?.id || "";

  const [personalCtx, setPersonalCtx] = useState<BookQuizPersonalContext>({});
  const [loadingCtx, setLoadingCtx] = useState(Boolean(effectiveUserId));

  useEffect(() => {
    let active = true;
    const loadPersonalContext = async () => {
      if (!effectiveUserId) {
        setLoadingCtx(false);
        return;
      }
      try {
        const [phRes, vcRes, grRes, alRes] = await Promise.allSettled([
          fetch(`/api/phonics/state?userId=${encodeURIComponent(effectiveUserId)}`),
          fetch(`/api/vocab/state?userId=${encodeURIComponent(effectiveUserId)}`),
          fetch(
            `/api/grammar/state?userId=${encodeURIComponent(
              effectiveUserId
            )}&bookId=${encodeURIComponent(book.id)}`
          ),
          student?.alphabet_enabled
            ? fetch(`/api/alphabet/progress?userId=${encodeURIComponent(effectiveUserId)}`)
            : Promise.resolve(null)
        ]);

        const nextCtx: BookQuizPersonalContext = {};

        if (phRes.status === "fulfilled" && phRes.value.ok) {
          const d = await phRes.value.json();
          if (d?.ok) {
            const { ok: _ok, ...rest } = d;
            nextCtx.phonicsState = rest as StudentPhonicsState;
          }
        }

        if (grRes.status === "fulfilled" && grRes.value.ok) {
          const d = await grRes.value.json();
          if (d?.ok) {
            nextCtx.grammarState = {
              progress: d.progress,
              todayKst: d.todayKst,
              warmupDoneToday: d.warmupDoneToday,
              lessonDoneToday: d.lessonDoneToday,
              stageBossReady: Boolean(d.stageBossReady),
              currentUnitDay: Number(d.currentUnitDay || 1) as 1 | 2 | 3,
              bookGrammar: d.bookGrammar
            } as StudentGrammarState;
          }
        }

        if (alRes.status === "fulfilled" && alRes.value && alRes.value.ok) {
          const d = await alRes.value.json();
          if (d?.ok && d.progress) {
            nextCtx.alphaProg = d.progress as StudentAlphabetProgress;
          }
        }

        if (vcRes.status === "fulfilled" && vcRes.value.ok) {
          const d = await vcRes.value.json();
          if (d?.ok) {
            const { ok: _ok, ...rest } = d;
            const vcState = rest as StudentVocabState;
            const tier = vcState.effectiveTier || vcState.progress?.vocab_tier || "all";
            const unitKey = vcState.progress?.current_unit_key || "A";
            if (vcState.progress?.current_stage === 1) {
              try {
                const uRes = await fetch(
                  `/api/vocab/unit?tier=${encodeURIComponent(tier)}&stage=1&unitKey=${encodeURIComponent(unitKey)}`
                );
                if (uRes.ok) {
                  const uData = await uRes.json();
                  const words = Array.isArray(uData.words) ? uData.words : [];
                  nextCtx.vocabWords = words
                    .map((w: any) => ({
                      word: String(w.display_word || w.word || "").trim(),
                      meaning_kr: String(w.meaning_kr || "").trim()
                    }))
                    .filter((w: { word: string; meaning_kr: string }) => w.word && w.meaning_kr);
                }
              } catch {
                // ignore optional unit fetch error
              }
            }
          }
        }

        if (active) setPersonalCtx(nextCtx);
      } finally {
        if (active) setLoadingCtx(false);
      }
    };
    void loadPersonalContext();
    return () => {
      active = false;
    };
  }, [effectiveUserId, book.id, student?.alphabet_enabled]);

  const initialQuestions = useMemo(
    () =>
      buildStorybookMiniQuiz({
        book,
        weekNum,
        student,
        personalContext: personalCtx
      }),
    [book, weekNum, student, personalCtx]
  );

  const [activeList, setActiveList] = useState<BookQuizQuestion[]>([]);
  const [isRetryRound, setIsRetryRound] = useState(false);
  const [qIdx, setQIdx] = useState(0);
  const [answered, setAnswered] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [pickedTiles, setPickedTiles] = useState<number[]>([]);
  const [results, setResults] = useState<
    Array<{ question: BookQuizQuestion; correct: boolean }>
  >([]);
  const [quizDone, setQuizDone] = useState(false);
  const loggedRef = useRef(false);

  useEffect(() => {
    if (loadingCtx) return;
    setActiveList(initialQuestions);
    setQIdx(0);
    setAnswered(false);
    setIsCorrect(false);
    setSelectedChoice(null);
    setSelectedIdx(null);
    setPickedTiles([]);
    setResults([]);
    setQuizDone(false);
    setIsRetryRound(false);
  }, [loadingCtx, initialQuestions]);

  const currentQ = activeList[qIdx];

  const playQuestionAudio = (q: BookQuizQuestion) => {
    if (q.phonemeSymbol) {
      speakPhonemeSound(q.phonemeSymbol);
      return;
    }
    if (q.audioText) {
      speakEnglish(q.audioText, weekNum === 1 ? 0.78 : 0.86, 1.04);
    }
  };

  // Auto-play audio on sound/word/letter tap questions
  useEffect(() => {
    if (loadingCtx || quizDone || !currentQ) return;
    if (
      currentQ.phonemeSymbol ||
      currentQ.type === "tap_letter" ||
      currentQ.type === "tap_word" ||
      currentQ.categoryLabel === "원서 단어" ||
      currentQ.categoryLabel === "표현 이해"
    ) {
      playQuestionAudio(currentQ);
    }
  }, [loadingCtx, quizDone, currentQ?.id, weekNum]);

  const lockAnswer = (correct: boolean, chosen: string, chosenIndex: number | null = null) => {
    if (answered || !currentQ) return;
    setAnswered(true);
    setIsCorrect(correct);
    setSelectedChoice(chosen);
    setSelectedIdx(chosenIndex);
    setResults((prev) => [...prev, { question: currentQ, correct }]);
    if (correct) {
      playSoftTone(820, 0.16);
    } else {
      playSoftTone(330, 0.15);
      window.setTimeout(() => playQuestionAudio(currentQ), 240);
    }
  };

  const handleCheckOrder = () => {
    if (!currentQ || !currentQ.tiles || !currentQ.correctOrder) return;
    const built = pickedTiles.map((idx) => currentQ.tiles![idx]);
    const ok = built.join(" ").trim() === currentQ.correctOrder.join(" ").trim();
    lockAnswer(ok, built.join(" "));
  };

  const handleNext = async () => {
    if (qIdx < activeList.length - 1) {
      setQIdx((prev) => prev + 1);
      setAnswered(false);
      setIsCorrect(false);
      setSelectedChoice(null);
      setSelectedIdx(null);
      setPickedTiles([]);
      return;
    }

    setQuizDone(true);

    if (!isRetryRound && effectiveUserId && !loggedRef.current) {
      loggedRef.current = true;
      const totalCount = results.length;
      const correctCount = results.filter((r) => r.correct).length;
      const scorePct = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 100;
      const weakItems = results
        .filter((r) => !r.correct && r.question.weakTag)
        .map((r) => r.question.weakTag!);
      try {
        await fetch("/api/books/quiz-complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: effectiveUserId,
            bookId: book.id,
            weekNum,
            correctCount,
            totalCount,
            scorePct,
            weakItems
          })
        });
      } catch {
        // non-fatal
      }
    }
  };

  const handleRetryMissed = () => {
    const missed = results.filter((r) => !r.correct).map((r) => r.question);
    if (missed.length === 0) return;
    setIsRetryRound(true);
    setActiveList(missed);
    setQIdx(0);
    setAnswered(false);
    setIsCorrect(false);
    setSelectedChoice(null);
    setSelectedIdx(null);
    setPickedTiles([]);
    setResults([]);
    setQuizDone(false);
  };

  if (loadingCtx) {
    return (
      <div className="min-h-[380px] flex flex-col items-center justify-center gap-3 bg-[#fdfaf2] border border-[#e5dcc9] rounded-2xl p-8">
        <div className="w-8 h-8 rounded-full border-2 border-[#e5dcc9] border-t-[#0284c7] animate-spin" />
        <p className="text-sm font-bold text-slate-600">퀴즈 준비 중...</p>
      </div>
    );
  }

  if (quizDone) {
    const total = results.length;
    const correctCount = results.filter((r) => r.correct).length;
    const missedItems = results.filter((r) => !r.correct);
    return (
      <div className="max-w-xl mx-auto bg-[#fdfaf2] border border-[#e5dcc9] rounded-2xl p-6 md:p-7 space-y-5 shadow-sm">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center px-3 py-1 rounded-full bg-[#f0f7f6] border border-[#b8d8d3] text-[#2b6960] text-xs font-extrabold">
            {weekNum}주차 퀴즈 완료
          </div>
          <h2 className="text-2xl font-black text-slate-900">
            {total}문제 중 {correctCount}개 정답!
          </h2>
        </div>

        {missedItems.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-extrabold text-slate-600">다시 볼 것</div>
            {missedItems.map(({ question }) => (
              <div
                key={question.id}
                className="bg-white border border-[#e5dcc9] rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-sm"
              >
                <span className="font-extrabold text-slate-900">{question.correctAnswerDisplay}</span>
                {(question.audioText || question.phonemeSymbol) && (
                  <button
                    type="button"
                    onClick={() => playQuestionAudio(question)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-800 text-xs font-bold shrink-0 cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-[#0284c7]" />
                    듣기
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          {missedItems.length > 0 && (
            <button
              type="button"
              onClick={handleRetryMissed}
              className="inline-flex items-center gap-1.5 px-5 py-3 rounded-full bg-white border border-[#d8ceb8] hover:bg-[#f2ece1] text-slate-800 text-sm font-bold cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              틀린 문제 다시
            </button>
          )}
          {onOpenPhonicsTest ? (
            <>
              <button
                type="button"
                onClick={onOpenPhonicsTest}
                className="inline-flex items-center gap-1.5 px-6 py-3 rounded-full bg-amber-500 hover:bg-amber-600 text-white text-sm font-extrabold cursor-pointer"
              >
                <Award className="w-4 h-4" />
                스텝 테스트 도전
              </button>
              <button
                type="button"
                onClick={onFinishToMap}
                className="px-5 py-3 rounded-full bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-800 text-sm font-bold cursor-pointer"
              >
                탐험 맵으로
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onFinishToMap}
              className="inline-flex items-center gap-1.5 px-7 py-3 rounded-full btn-water-glass text-sm font-extrabold cursor-pointer"
            >
              탐험 맵으로
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!currentQ) {
    return (
      <div className="max-w-md mx-auto bg-[#fdfaf2] border border-[#e5dcc9] rounded-2xl p-6 text-center space-y-4">
        <button
          type="button"
          onClick={onFinishToMap}
          className="px-6 py-2.5 rounded-full btn-water-glass text-sm font-bold cursor-pointer"
        >
          탐험 맵으로
        </button>
      </div>
    );
  }

  const isLast = qIdx >= activeList.length - 1;

  return (
    <div className="max-w-2xl mx-auto bg-[#fdfaf2] border border-[#e5dcc9] rounded-2xl p-5 md:p-7 space-y-5 shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#e5dcc9]">
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-1 rounded-full bg-sky-50 border border-sky-200 text-sky-800 text-xs font-extrabold">
            {currentQ.categoryLabel}
          </span>
          {isRetryRound && (
            <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
              다시 풀기
            </span>
          )}
        </div>
        <span className="text-xs font-extrabold text-slate-600">
          {qIdx + 1} / {activeList.length}
        </span>
      </div>

      {/* Short Prompt */}
      <div className="space-y-2.5 text-center py-1">
        <h3 className="text-lg md:text-xl font-black text-slate-900 leading-snug">
          {currentQ.promptKr}
        </h3>

        {currentQ.promptEn && (
          <div className="book-serif text-2xl font-bold text-slate-900 bg-white border border-[#e5dcc9] rounded-xl px-4 py-2.5 inline-block max-w-full">
            {currentQ.promptEn}
          </div>
        )}

        {currentQ.contextHintKr && (
          <div>
            <span className="text-sm font-bold text-slate-700 bg-[#f4efe5] rounded-xl px-3.5 py-1.5 inline-block">
              {currentQ.contextHintKr}
            </span>
          </div>
        )}

        {(currentQ.audioText || currentQ.phonemeSymbol) && (
          <div className="flex items-center justify-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => playQuestionAudio(currentQ)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-[#d8ceb8] hover:bg-[#f2ece1] text-slate-800 text-xs font-bold cursor-pointer"
            >
              <Volume2 className="w-4 h-4 text-[#0284c7]" />
              {currentQ.phonemeSymbol ? "소리 듣기" : "듣기"}
            </button>
            {currentQ.phonemeSymbol && currentQ.audioText && (
              <button
                type="button"
                onClick={() => speakEnglish(currentQ.audioText!, 0.8, 1.04)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700 text-xs font-bold cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5 text-slate-600" />
                단어 듣기
              </button>
            )}
          </div>
        )}
      </div>

      {/* TYPE 1: Tap the letter/digraph inside a word from this book */}
      {currentQ.type === "tap_letter" && currentQ.letterTiles && (
        <div className="flex flex-wrap items-center justify-center gap-2.5 py-2">
          {currentQ.letterTiles.map((tile, idx) => {
            const isTarget = Boolean(currentQ.targetTileIndices?.includes(idx));
            const isPicked = selectedIdx === idx;
            let cls = "bg-white border-[#d8ceb8] hover:border-[#0284c7] text-slate-900";
            if (answered) {
              if (isTarget) {
                cls = "bg-[#f0f7f6] border-[#2b6960] text-[#2b6960] ring-2 ring-[#2b6960]/25";
              } else if (isPicked) {
                cls = "bg-danger-50 border-danger-500 text-danger-800";
              } else {
                cls = "bg-white/60 border-[#e5dcc9] text-slate-300";
              }
            }
            return (
              <button
                key={`${tile}-${idx}`}
                type="button"
                disabled={answered}
                onClick={() => lockAnswer(isTarget, tile, idx)}
                className={`min-w-[56px] h-16 px-3 rounded-2xl border-2 book-serif text-3xl font-black transition ${
                  answered ? "cursor-default" : "cursor-pointer active:scale-95"
                } ${cls}`}
              >
                {tile}
              </button>
            );
          })}
        </div>
      )}

      {/* TYPE 2: Tap the target word inside an actual sentence from this book */}
      {currentQ.type === "tap_word" && currentQ.wordTokens && (
        <div className="flex flex-wrap items-center justify-center gap-2.5 py-2 bg-white border border-[#e5dcc9] rounded-2xl p-4">
          {currentQ.wordTokens.map((tok, idx) => {
            const isTarget = Boolean(currentQ.targetWordIndices?.includes(idx));
            const isPicked = selectedIdx === idx;
            let cls = "bg-[#fbf8f2] border-[#d8ceb8] hover:border-[#0284c7] text-slate-900";
            if (answered) {
              if (isTarget) {
                cls = "bg-[#f0f7f6] border-[#2b6960] text-[#2b6960] ring-2 ring-[#2b6960]/25";
              } else if (isPicked) {
                cls = "bg-danger-50 border-danger-500 text-danger-800";
              } else {
                cls = "bg-slate-50 border-slate-200 text-slate-400";
              }
            }
            return (
              <button
                key={`${tok}-${idx}`}
                type="button"
                disabled={answered}
                onClick={() => lockAnswer(isTarget, tok, idx)}
                className={`px-4 py-2.5 rounded-xl border-2 book-serif text-lg md:text-xl font-extrabold transition inline-flex items-center gap-1.5 ${
                  answered ? "cursor-default" : "cursor-pointer active:scale-95"
                } ${cls}`}
              >
                <span>{tok}</span>
                {answered && isTarget && <Check className="w-4 h-4 text-[#2b6960]" />}
                {answered && isPicked && !isTarget && <X className="w-4 h-4 text-danger-600" />}
              </button>
            );
          })}
        </div>
      )}

      {/* TYPE 3: Multiple Choice */}
      {currentQ.type === "choice" && currentQ.options && (
        <div className="space-y-2.5">
          {currentQ.options.map((opt) => {
            const isPicked = selectedChoice === opt;
            const isRightOpt = opt === currentQ.correctOption;
            let cardCls = "bg-white border-[#e5dcc9] hover:border-[#0284c7] text-slate-900";
            if (answered) {
              if (isRightOpt) {
                cardCls = "bg-[#f0f7f6] border-[#2b6960] text-[#1f4d46]";
              } else if (isPicked) {
                cardCls = "bg-danger-50 border-danger-500 text-danger-800";
              } else {
                cardCls = "bg-white/60 border-[#e5dcc9] text-slate-400";
              }
            }
            return (
              <button
                key={opt}
                type="button"
                disabled={answered}
                onClick={() => lockAnswer(isRightOpt, opt)}
                className={`w-full text-left px-4 py-3.5 rounded-xl border-2 font-bold text-base transition flex items-center justify-between gap-3 ${
                  answered ? "cursor-default" : "cursor-pointer"
                } ${cardCls}`}
              >
                <span>{opt}</span>
                {answered && isRightOpt && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#2b6960] text-white text-[11px] font-extrabold shrink-0">
                    <Check className="w-3 h-3" />
                    정답
                  </span>
                )}
                {answered && isPicked && !isRightOpt && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-danger-600 text-white text-[11px] font-extrabold shrink-0">
                    <X className="w-3 h-3" />
                    내가 고른 답
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* TYPE 4: O / X */}
      {currentQ.type === "ox" && (
        <div className="grid grid-cols-2 gap-3">
          {(["O", "X"] as const).map((mark) => {
            const isPicked = selectedChoice === mark;
            const isRightMark = mark === currentQ.oxAnswer;
            let cls = "bg-white border-[#e5dcc9] hover:border-[#0284c7] text-slate-900";
            if (answered) {
              if (isRightMark) {
                cls = "bg-[#f0f7f6] border-[#2b6960] text-[#2b6960]";
              } else if (isPicked) {
                cls = "bg-danger-50 border-danger-500 text-danger-700";
              } else {
                cls = "bg-white/60 border-[#e5dcc9] text-slate-400";
              }
            }
            return (
              <button
                key={mark}
                type="button"
                disabled={answered}
                onClick={() => lockAnswer(isRightMark, mark)}
                className={`py-6 rounded-2xl border-2 text-center transition space-y-1 ${
                  answered ? "cursor-default" : "cursor-pointer"
                } ${cls}`}
              >
                <div className="text-4xl font-black">{mark}</div>
                <div className="text-xs font-bold">
                  {mark === "O" ? "맞아요" : "아니에요"}
                  {answered && isRightMark ? " · 정답" : ""}
                  {answered && isPicked && !isRightMark ? " · 내가 고른 답" : ""}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* TYPE 5: Sentence Ordering */}
      {currentQ.type === "order" && currentQ.tiles && (
        <div className="space-y-3">
          <div className="min-h-[60px] rounded-xl bg-white border-2 border-dashed border-[#cbd5e1] p-3 flex flex-wrap items-center justify-center gap-2">
            {pickedTiles.length === 0 ? (
              <span className="text-xs font-semibold text-slate-400">조각 누르기</span>
            ) : (
              pickedTiles.map((tileIdx, pos) => (
                <button
                  key={`${tileIdx}-${pos}`}
                  type="button"
                  disabled={answered}
                  onClick={() =>
                    setPickedTiles((prev) => prev.filter((_, i) => i !== pos))
                  }
                  className={`px-3.5 py-2 rounded-lg text-sm font-bold border transition ${
                    answered
                      ? isCorrect
                        ? "bg-[#f0f7f6] border-[#2b6960] text-[#2b6960]"
                        : "bg-danger-50 border-danger-400 text-danger-800"
                      : "bg-sky-50 border-sky-400 text-sky-900 cursor-pointer hover:bg-sky-100"
                  }`}
                >
                  {currentQ.tiles![tileIdx]}
                </button>
              ))
            )}
          </div>

          {!answered && (
            <>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {currentQ.tiles.map((tile, idx) => {
                  const used = pickedTiles.includes(idx);
                  return (
                    <button
                      key={`${tile}-${idx}`}
                      type="button"
                      disabled={used}
                      onClick={() => setPickedTiles((prev) => [...prev, idx])}
                      className={`px-3.5 py-2.5 rounded-xl border text-sm font-bold transition ${
                        used
                          ? "bg-slate-100 border-slate-200 text-slate-300 cursor-default"
                          : "bg-white border-[#d8ceb8] hover:border-[#0284c7] text-slate-900 cursor-pointer"
                      }`}
                    >
                      {tile}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPickedTiles([])}
                  disabled={pickedTiles.length === 0}
                  className="px-4 py-2.5 rounded-full bg-[#f2ece1] hover:bg-[#e8dfd1] disabled:opacity-40 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  다시
                </button>
                <button
                  type="button"
                  onClick={handleCheckOrder}
                  disabled={pickedTiles.length !== currentQ.tiles.length}
                  className="px-6 py-2.5 rounded-full btn-water-glass disabled:opacity-40 text-sm font-extrabold cursor-pointer"
                >
                  확인
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Short Feedback Card (NEVER auto-advances) */}
      {answered && (
        <div
          className={`rounded-2xl border p-4 space-y-2.5 ${
            isCorrect
              ? "bg-[#f0f7f6] border-[#9ec5bf]"
              : "bg-danger-50 border-danger-300"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-base font-black ${
                isCorrect ? "text-[#2b6960]" : "text-danger-800"
              }`}
            >
              {isCorrect ? "정답!" : "아쉬워요! 정답 확인"}
            </span>
            {(currentQ.audioText || currentQ.phonemeSymbol) && (
              <button
                type="button"
                onClick={() => playQuestionAudio(currentQ)}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border border-[#d8ceb8] text-slate-800 text-xs font-bold cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5 text-[#0284c7]" />
                듣기
              </button>
            )}
          </div>
          {!isCorrect && (
            <div className="text-sm font-extrabold text-slate-900 bg-white rounded-xl px-3 py-2 border border-danger-200">
              정답: {currentQ.correctAnswerDisplay}
            </div>
          )}
          <div className="text-xs font-bold text-slate-700">{currentQ.explanationKr}</div>
          <button
            type="button"
            onClick={() => void handleNext()}
            className={`w-full py-3 rounded-xl text-sm font-extrabold cursor-pointer transition ${
              isCorrect
                ? "bg-[#2b6960] hover:bg-[#23564e] text-white"
                : "bg-[#0284c7] hover:bg-[#0369a1] text-white"
            }`}
          >
            {isLast ? "결과 보기" : isCorrect ? "다음" : "확인! 다음"}
          </button>
        </div>
      )}
    </div>
  );
};
