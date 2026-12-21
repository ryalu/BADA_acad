import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Heart,
  RotateCcw,
  Volume2
} from "lucide-react";
import type {
  DailySightWordItem,
  DolchCategoryKey,
  SightWordCategoryTestResult,
  StudentPhonicsState,
  StudentUser
} from "../../types";
import { playSoftTone, speakEnglish } from "../../utils/speech";
import { HeartWordText, pickSightWordDistractors } from "./HeartWordText";
import { MemoryFlipGame, type MemoryFlipPair } from "./MemoryFlipGame";
import { MissingLetterGame, type MissingLetterItem } from "./MissingLetterGame";

interface SightWordMasteryStudioProps {
  user: StudentUser;
  phonicsState: StudentPhonicsState;
  onStateUpdated: (next: StudentPhonicsState) => void;
  onUserUpdated?: (next: StudentUser) => void;
  onOpenDeck: () => void;
  onOpenPhonicsReview?: () => void;
  onOpenGrammarAfterGraduate?: () => void;
  onBack: () => void;
}

type StudioMode = "hub" | "daily" | "test" | "memory_only";
type DailyPhase = "cards" | "memory" | "missing" | "snap_context" | "done";

interface SightQuizItem {
  id: string;
  kind: "snap" | "sentence" | "meaning";
  target: DailySightWordItem;
  choices: DailySightWordItem[];
  sentenceTokens?: string[];
  targetTokenIndices?: number[];
}

interface SightResultEntry {
  word: string;
  ok: boolean;
  responseMs?: number;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function tokenizeSentence(sentence: string): string[] {
  return String(sentence || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function cleanTokenForMatch(token: string): string {
  return token.replace(/^[^A-Za-z0-9']+|[^A-Za-z0-9']+$/g, "").toLowerCase();
}

function findMatchingTokenIndices(tokens: string[], targetWord: string): number[] {
  const t = targetWord.trim().toLowerCase();
  const hits: number[] = [];
  tokens.forEach((tok, idx) => {
    if (cleanTokenForMatch(tok) === t) hits.push(idx);
  });
  return hits;
}

function renderSentenceWithUnderline(sentence: string, targetWord: string) {
  const tokens = tokenizeSentence(sentence);
  const hits = new Set(findMatchingTokenIndices(tokens, targetWord));
  return tokens.map((tok, idx) => {
    const isHit = hits.has(idx);
    return (
      <React.Fragment key={`${tok}_${idx}`}>
        {idx > 0 ? " " : ""}
        {isHit ? (
          <span className="border-b-2 border-sky-600 text-sky-900 font-bold pb-[1px]">
            {tok}
          </span>
        ) : (
          <span>{tok}</span>
        )}
      </React.Fragment>
    );
  });
}

function buildContextQuestion(
  target: DailySightWordItem,
  pool: DailySightWordItem[],
  forceMeaning: boolean
): SightQuizItem {
  const tokens = tokenizeSentence(target.exampleEn);
  const hits = findMatchingTokenIndices(tokens, target.word);
  if (!forceMeaning && tokens.length >= 2 && hits.length > 0) {
    return {
      id: `ctx_sent_${target.word}`,
      kind: "sentence",
      target,
      choices: [],
      sentenceTokens: tokens,
      targetTokenIndices: hits
    };
  }
  const dist = pickSightWordDistractors(target, pool, 3);
  return {
    id: `ctx_mean_${target.word}`,
    kind: "meaning",
    target,
    choices: shuffle([target, ...dist])
  };
}

function buildCategoryTestQuestions(
  categoryWords: DailySightWordItem[],
  allPool: DailySightWordItem[]
): SightQuizItem[] {
  if (categoryWords.length === 0) return [];
  const prioritized = [...categoryWords].sort((a, b) => {
    if ((a.box || 0) !== (b.box || 0)) return (a.box || 0) - (b.box || 0);
    if ((a.wrong || 0) !== (b.wrong || 0)) return (b.wrong || 0) - (a.wrong || 0);
    return Math.random() - 0.5;
  });
  const targets = shuffle(prioritized.slice(0, Math.min(10, prioritized.length)));
  const pool = allPool.length >= 8 ? allPool : categoryWords;

  return targets.map((target, idx) => {
    const mod = idx % 3;
    if (mod === 0) {
      const dist = pickSightWordDistractors(target, pool, 3);
      return {
        id: `test_snap_${idx}_${target.word}`,
        kind: "snap",
        target,
        choices: shuffle([target, ...dist])
      };
    }
    if (mod === 1) {
      return buildContextQuestion(target, pool, false);
    }
    return buildContextQuestion(target, pool, true);
  });
}

export const SightWordMasteryStudio: React.FC<SightWordMasteryStudioProps> = ({
  user,
  phonicsState,
  onStateUpdated,
  onUserUpdated,
  onOpenDeck,
  onOpenPhonicsReview,
  onOpenGrammarAfterGraduate,
  onBack
}) => {
  const dolchSummary = phonicsState.dolchSummary;
  const categories = dolchSummary?.categories || [];
  const defaultCat: DolchCategoryKey = dolchSummary?.currentCategory || "pre_k";

  const [mode, setMode] = useState<StudioMode>("hub");
  const [selectedCat, setSelectedCat] = useState<DolchCategoryKey>(defaultCat);
  const [queueWords, setQueueWords] = useState<DailySightWordItem[]>(
    phonicsState.dailySightWordQueue || []
  );
  const [categoryPool, setCategoryPool] = useState<DailySightWordItem[]>(
    phonicsState.dailySightWordQueue || []
  );
  const [loadingQueue, setLoadingQueue] = useState(false);

  // Daily session state
  const [dailyPhase, setDailyPhase] = useState<DailyPhase>("cards");
  const [cardIdx, setCardIdx] = useState(0);
  const [snapQuestions, setSnapQuestions] = useState<SightQuizItem[]>([]);
  const [contextQuestions, setContextQuestions] = useState<SightQuizItem[]>([]);
  const [memoryPairs, setMemoryPairs] = useState<MemoryFlipPair[]>([]);
  const [missingItems, setMissingItems] = useState<MissingLetterItem[]>([]);
  const [standaloneMemoryPairs, setStandaloneMemoryPairs] = useState<MemoryFlipPair[]>([]);
  const [standaloneMemoryDone, setStandaloneMemoryDone] = useState(false);
  const [quizIdx, setQuizIdx] = useState(0);
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const [pickedIsCorrect, setPickedIsCorrect] = useState<boolean | null>(null);
  const [snapTimerActive, setSnapTimerActive] = useState(false);
  const [sessionResults, setSessionResults] = useState<SightResultEntry[]>([]);
  const [dailyGraduated, setDailyGraduated] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  // Category test state
  const [testQuestions, setTestQuestions] = useState<SightQuizItem[]>([]);
  const [testIdx, setTestIdx] = useState(0);
  const [testResults, setTestResults] = useState<SightResultEntry[]>([]);
  const [testResult, setTestResult] = useState<SightWordCategoryTestResult | null>(null);

  const shownAtRef = useRef<number>(0);
  const autoAdvanceRef = useRef<number | null>(null);

  const clearAutoAdvance = () => {
    if (autoAdvanceRef.current !== null) {
      window.clearTimeout(autoAdvanceRef.current);
      autoAdvanceRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearAutoAdvance();
  }, []);

  useEffect(() => {
    if (dolchSummary?.currentCategory && mode === "hub") {
      setSelectedCat(dolchSummary.currentCategory);
    }
  }, [dolchSummary?.currentCategory, mode]);

  const loadCategoryQueue = useCallback(
    async (catKey: DolchCategoryKey) => {
      setLoadingQueue(true);
      setSaveError("");
      try {
        const res = await fetch(
          `/api/phonics/sight-queue?userId=${encodeURIComponent(user.id)}&category=${encodeURIComponent(catKey)}`
        );
        if (!res.ok) throw new Error("단어 목록을 불러오지 못했습니다.");
        const data = await res.json();
        if (data.ok) {
          const q = Array.isArray(data.queue) ? (data.queue as DailySightWordItem[]) : [];
          const pool = Array.isArray(data.categoryWords)
            ? (data.categoryWords as DailySightWordItem[])
            : q;
          setQueueWords(q);
          setCategoryPool(pool);
          return { q, pool };
        }
      } catch (err) {
        setSaveError(err instanceof Error ? err.message : "네트워크 오류가 발생했습니다.");
      } finally {
        setLoadingQueue(false);
      }
      return {
        q: phonicsState.dailySightWordQueue || [],
        pool: phonicsState.dailySightWordQueue || []
      };
    },
    [user.id, phonicsState.dailySightWordQueue]
  );

  useEffect(() => {
    void loadCategoryQueue(selectedCat);
  }, [selectedCat, loadCategoryQueue]);

  const activeCategoryMeta = useMemo(
    () => categories.find((c) => c.key === selectedCat) || categories[0],
    [categories, selectedCat]
  );

  const highestUnlockedIdx = useMemo(() => {
    const firstUnpassed = categories.findIndex((c) => !c.passed);
    if (firstUnpassed < 0) return Math.max(0, categories.length - 1);
    return firstUnpassed;
  }, [categories]);

  // Auto-speak audio on question/card entry
  const currentCard = dailyPhase === "cards" ? queueWords[cardIdx] : null;
  const currentQuiz =
    mode === "daily" && dailyPhase === "snap_context"
      ? contextQuestions[quizIdx]
      : mode === "test" && !testResult
        ? testQuestions[testIdx]
        : null;

  useEffect(() => {
    if (mode !== "daily" || dailyPhase !== "cards" || !currentCard) return;
    const id = window.setTimeout(() => {
      speakEnglish(currentCard.word, 0.82, 1.02);
    }, 180);
    return () => window.clearTimeout(id);
  }, [mode, dailyPhase, cardIdx, currentCard]);

  useEffect(() => {
    if (!currentQuiz) return;
    setPickedKey(null);
    setPickedIsCorrect(null);
    setSnapTimerActive(false);
    shownAtRef.current = performance.now();

    const timerStart = window.setTimeout(() => {
      if (currentQuiz.kind === "snap") {
        setSnapTimerActive(true);
        speakEnglish(currentQuiz.target.word, 0.84, 1.02);
      } else if (currentQuiz.kind === "sentence") {
        speakEnglish(currentQuiz.target.exampleEn, 0.82, 1.0);
      } else {
        speakEnglish(currentQuiz.target.word, 0.82, 1.02);
      }
    }, 160);
    return () => window.clearTimeout(timerStart);
  }, [currentQuiz?.id]);

  const startDailySession = async () => {
    clearAutoAdvance();
    const { q, pool } = await loadCategoryQueue(selectedCat);
    const activeQ = q.length > 0 ? q : pool.slice(0, 8);
    if (activeQ.length === 0) return;

    const fullPool = pool.length >= 4 ? pool : activeQ;
    const prioritizedForGames = [...activeQ].sort((a, b) => {
      const aPri = a.queueRole === "weak" ? 0 : a.queueRole === "new" ? 1 : 2;
      const bPri = b.queueRole === "weak" ? 0 : b.queueRole === "new" ? 1 : 2;
      if (aPri !== bPri) return aPri - bPri;
      return (a.box || 0) - (b.box || 0);
    });

    const memPairs: MemoryFlipPair[] = prioritizedForGames.slice(0, 4).map((w) => ({
      id: w.word,
      word: w.word,
      meaningKr: w.shortMeaningKr || w.meaningKr,
      imageUrl: w.imageUrl,
      isHeartWord: w.isHeartWord,
      heartPart: w.heartPart
    }));

    const missCandidates = [...activeQ]
      .filter((w) => w.word.trim().length >= 2)
      .sort((a, b) => (a.isHeartWord === b.isHeartWord ? 0 : a.isHeartWord ? -1 : 1));
    const missItems: MissingLetterItem[] = missCandidates.slice(0, 4).map((w) => ({
      word: w.word,
      meaningKr: w.meaningKr,
      imageUrl: w.imageUrl,
      isHeartWord: w.isHeartWord,
      heartPart: w.heartPart,
      heartTipKr: w.heartTipKr,
      speakMode: "word" as const
    }));

    const snapSample = shuffle(activeQ).slice(0, 2).map((target, idx) => ({
      id: `snap_${idx}_${target.word}`,
      kind: "snap" as const,
      target,
      choices: shuffle([target, ...pickSightWordDistractors(target, fullPool, 3)])
    }));
    const ctxSample = shuffle(activeQ)
      .slice(0, 2)
      .map((target, idx) => buildContextQuestion(target, fullPool, idx % 2 === 1));
    const mixedRounds = shuffle([...snapSample, ...ctxSample]);

    setQueueWords(activeQ);
    setMemoryPairs(memPairs);
    setMissingItems(missItems);
    setSnapQuestions(snapSample);
    setContextQuestions(mixedRounds);
    setCardIdx(0);
    setQuizIdx(0);
    setSessionResults([]);
    setDailyGraduated(false);
    setPickedKey(null);
    setPickedIsCorrect(null);
    setSaveError("");
    setDailyPhase("cards");
    setMode("daily");
  };

  const startStandaloneMemory = async () => {
    clearAutoAdvance();
    const { q, pool } = await loadCategoryQueue(selectedCat);
    const source = pool.length >= 4 ? shuffle(pool) : q;
    const pairs = source.slice(0, 4).map((w) => ({
      id: w.word,
      word: w.word,
      meaningKr: w.shortMeaningKr || w.meaningKr,
      imageUrl: w.imageUrl,
      isHeartWord: w.isHeartWord,
      heartPart: w.heartPart
    }));
    if (pairs.length < 2) return;
    setStandaloneMemoryPairs(pairs);
    setStandaloneMemoryDone(false);
    setMode("memory_only");
  };

  const startCategoryTest = async () => {
    clearAutoAdvance();
    setTestResult(null);
    setTestResults([]);
    setTestIdx(0);
    setPickedKey(null);
    setPickedIsCorrect(null);
    setSaveError("");

    const { q, pool } = await loadCategoryQueue(selectedCat);
    const source = pool.length > 0 ? pool : q;
    const questions = buildCategoryTestQuestions(source, pool);
    if (questions.length === 0) return;
    setTestQuestions(questions);
    setMode("test");
  };

  const finalizeDailySession = async (allResults: SightResultEntry[]) => {
    setSaving(true);
    setSaveError("");
    try {
      const res = await fetch("/api/phonics/sight-session-complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          category: selectedCat,
          results: allResults
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "학습 결과를 저장하지 못했습니다.");
      }
      if (data.state) onStateUpdated(data.state as StudentPhonicsState);
      if (data.user && onUserUpdated) onUserUpdated(data.user as StudentUser);
      setDailyGraduated(Boolean(data.graduatedToGrammar));
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "저장 중 오류가 발생했습니다.");
    } finally {
      setSaving(false);
    }
  };

  const finalizeCategoryTest = async (allResults: SightResultEntry[]) => {
    setSaving(true);
    setSaveError("");
    try {
      const totalCount = allResults.length;
      const correctCount = allResults.filter((r) => r.ok).length;
      const res = await fetch("/api/phonics/sight-category-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          category: selectedCat,
          correctCount,
          totalCount,
          results: allResults
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "테스트 결과를 저장하지 못했습니다.");
      }
      const typed = data as SightWordCategoryTestResult & { ok: boolean };
      setTestResult(typed);
      if (typed.state) onStateUpdated(typed.state);
      if (typed.user && onUserUpdated) onUserUpdated(typed.user);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "저장 중 오류가 발생했습니다.");
    } finally {
      setSaving(false);
    }
  };

  const advanceAfterQuestion = (
    nextResults?: SightResultEntry[]
  ) => {
    clearAutoAdvance();
    setPickedKey(null);
    setPickedIsCorrect(null);

    if (mode === "daily") {
      if (dailyPhase === "snap_context") {
        if (quizIdx + 1 < contextQuestions.length) {
          setQuizIdx((v) => v + 1);
        } else {
          setDailyPhase("done");
          void finalizeDailySession(nextResults || sessionResults);
        }
      }
    } else if (mode === "test") {
      if (testIdx + 1 < testQuestions.length) {
        setTestIdx((v) => v + 1);
      } else {
        void finalizeCategoryTest(nextResults || testResults);
      }
    }
  };

  const handleAnswerPick = (key: string, isCorrect: boolean) => {
    if (!currentQuiz || pickedKey !== null || saving) return;
    clearAutoAdvance();
    const responseMs = Math.max(0, Math.round(performance.now() - shownAtRef.current));
    setPickedKey(key);
    setPickedIsCorrect(isCorrect);
    setSnapTimerActive(false);

    const entry: SightResultEntry = {
      word: currentQuiz.target.word,
      ok: isCorrect,
      responseMs
    };

    let updated: SightResultEntry[];
    if (mode === "daily") {
      updated = [...sessionResults, entry];
      setSessionResults(updated);
    } else {
      updated = [...testResults, entry];
      setTestResults(updated);
    }

    if (isCorrect) {
      playSoftTone(780, 0.12);
      autoAdvanceRef.current = window.setTimeout(() => {
        advanceAfterQuestion(updated);
      }, 950);
    } else {
      playSoftTone(260, 0.16);
      window.setTimeout(() => {
        speakEnglish(currentQuiz.target.word, 0.78, 1.0);
      }, 260);
      // Wrong answers NEVER auto-skip: wait for student to press Next button.
    }
  };

  const dailyStats = useMemo(() => {
    const total = sessionResults.length;
    const correct = sessionResults.filter((r) => r.ok).length;
    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
    const missedWords = Array.from(
      new Set(sessionResults.filter((r) => !r.ok).map((r) => r.word))
    );
    return { total, correct, pct, missedWords };
  }, [sessionResults]);

  const totalDolch = dolchSummary?.total || 315;
  const masteredDolch = dolchSummary?.masteredCount || 0;
  const passedCats = dolchSummary?.passedCategoryCount || 0;
  const overallPct = Math.min(100, Math.round((masteredDolch / Math.max(1, totalDolch)) * 100));

  // Shared top bar
  const renderTopBar = (title: string, onBackAction: () => void, backLabel: string) => (
    <div className="flex items-center justify-between gap-3">
      <button
        type="button"
        onClick={onBackAction}
        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/80 hover:bg-white border border-[#e5dcc9] text-sm font-bold text-slate-700 transition cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        {backLabel}
      </button>
      <div className="text-sm sm:text-base font-extrabold text-slate-800 truncate">
        {title}
      </div>
      <div className="flex items-center gap-3">
        {mode === "hub" && onOpenPhonicsReview && (
          <button
            type="button"
            onClick={onOpenPhonicsReview}
            className="text-xs sm:text-sm font-bold text-slate-600 hover:text-sky-800 transition cursor-pointer whitespace-nowrap"
          >
            파닉스 복습
          </button>
        )}
        {mode === "hub" && (
          <button
            type="button"
            onClick={onOpenDeck}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-sky-800 hover:text-sky-950 transition cursor-pointer whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4" />
            단어 도감
          </button>
        )}
        {mode !== "hub" && <span className="w-16" />}
      </div>
    </div>
  );

  // =========================================================================
  // HUB VIEW
  // =========================================================================
  if (mode === "hub") {
    return (
      <div className="max-w-4xl mx-auto space-y-6 pb-8">
        {renderTopBar("사이트워드 마스터", onBack, "홈으로")}

        {/* Overall road to Grammar */}
        <div className="card-clear-glass rounded-3xl p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                문장·문법으로 가는 사이트워드 6단계
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                6단계를 모두 통과하면 문장·문법 탐험이 자동으로 열립니다.
              </p>
            </div>
            <div className="text-right">
              <div className="text-sm font-extrabold text-sky-900 tabular-nums">
                {masteredDolch} / {totalDolch} 단어
              </div>
              <div className="text-xs text-slate-500 tabular-nums">
                {passedCats} / {categories.length || 6} 단계 완료
              </div>
            </div>
          </div>

          <div className="h-2.5 rounded-full bg-slate-200/80 overflow-hidden">
            <div
              className="h-full rounded-full bg-sky-600 transition-all duration-500"
              style={{ width: `${overallPct}%` }}
            />
          </div>

          {/* 6-Stage selector strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {categories.map((cat, idx) => {
              const isSelected = cat.key === selectedCat;
              const isUnlocked = idx <= highestUnlockedIdx || cat.passed;
              return (
                <button
                  key={cat.key}
                  type="button"
                  disabled={!isUnlocked}
                  onClick={() => setSelectedCat(cat.key)}
                  className={`rounded-2xl p-3 text-left border transition ${
                    isSelected
                      ? "bg-white border-sky-500 ring-2 ring-sky-200 shadow-sm cursor-pointer"
                      : isUnlocked
                        ? "bg-white/75 border-[#e5dcc9] hover:bg-white hover:border-sky-300 cursor-pointer"
                        : "bg-slate-100/60 border-slate-200/80 text-slate-400 cursor-not-allowed"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-extrabold text-slate-800">
                      {cat.shortLabelKr}
                    </span>
                    {cat.passed && (
                      <Check className="w-3.5 h-3.5 text-success-700 shrink-0" />
                    )}
                  </div>
                  <div className="text-[11px] font-semibold text-slate-600 truncate mt-0.5">
                    {cat.labelKr.replace(/^.*?·\s*/, "")}
                  </div>
                  <div className="text-[11px] font-bold text-slate-500 tabular-nums mt-2">
                    {cat.masteredCount}/{cat.total}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Stage Focus Card */}
        <div className="bg-white/92 border border-[#e5dcc9] rounded-3xl p-6 sm:p-9 shadow-sm text-center space-y-6">
          <div className="space-y-2">
            <div className="text-xs font-bold text-sky-800">
              {activeCategoryMeta?.labelKr || "1단계 · 기초"}
            </div>
            <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              {activeCategoryMeta?.passed
                ? "이 단계를 통과했어요. 다시 복습할 수 있어요."
                : "오늘의 사이트워드 연습"}
            </h3>
            <p className="text-sm text-slate-600">
              보고 듣기 → 카드 짝맞추기 → 빈칸 알파벳 → 듣고 문장 찾기 순서로 {Math.min(8, Math.max(1, queueWords.length || 8))}개 단어를 익힙니다.
            </p>
          </div>

          {saveError && (
            <p className="text-sm font-semibold text-danger-700">{saveError}</p>
          )}

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
            <button
              type="button"
              disabled={loadingQueue}
              onClick={() => void startDailySession()}
              className="w-full sm:w-auto px-8 py-4 rounded-2xl btn-water-glass text-base font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {phonicsState.dailyDoneToday ? "한 번 더 연습하기" : "오늘의 사이트워드 시작하기"}
              <ArrowRight className="w-5 h-5" />
            </button>

            <button
              type="button"
              disabled={loadingQueue}
              onClick={() => void startCategoryTest()}
              className="w-full sm:w-auto px-6 py-4 rounded-2xl bg-[#fdfaf2] hover:bg-sky-50 border border-[#d6ccb6] text-base font-bold text-slate-800 inline-flex items-center justify-center gap-2 transition cursor-pointer"
            >
              단계 통과 테스트
            </button>
          </div>

          <div className="pt-1">
            <button
              type="button"
              disabled={loadingQueue}
              onClick={() => void startStandaloneMemory()}
              className="text-sm font-bold text-slate-600 hover:text-sky-800 underline underline-offset-4 cursor-pointer"
            >
              카드 짝맞추기만 하기
            </button>
          </div>

          {dolchSummary?.allMastered && onOpenGrammarAfterGraduate && (
            <div className="pt-2 border-t border-[#e5dcc9]">
              <button
                type="button"
                onClick={onOpenGrammarAfterGraduate}
                className="text-sm font-extrabold text-sky-800 hover:text-sky-950 inline-flex items-center gap-1.5 cursor-pointer"
              >
                문장·문법 Stage 1으로 이동하기
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // STANDALONE MEMORY FLIP PRACTICE
  // =========================================================================
  if (mode === "memory_only") {
    return (
      <div className="max-w-3xl mx-auto space-y-5 pb-10">
        {renderTopBar("카드 짝맞추기", () => setMode("hub"), "단계 목록")}
        {standaloneMemoryDone ? (
          <div className="bg-white/95 border border-[#e5dcc9] rounded-3xl p-8 text-center space-y-5 shadow-sm">
            <h3 className="text-2xl font-extrabold text-slate-900">짝맞추기 완료</h3>
            <p className="text-sm text-slate-600">새 카드로 한 번 더 해볼까요?</p>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => void startStandaloneMemory()}
                className="px-7 py-3.5 rounded-2xl btn-water-glass text-base font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                한 번 더 하기
              </button>
              <button
                type="button"
                onClick={() => setMode("hub")}
                className="px-6 py-3.5 rounded-2xl bg-[#fdfaf2] hover:bg-slate-100 border border-[#d6ccb6] text-base font-bold text-slate-800 cursor-pointer"
              >
                단계 목록
              </button>
            </div>
          </div>
        ) : (
          <MemoryFlipGame
            pairs={standaloneMemoryPairs}
            title="카드 뒤집어 짝 맞추기"
            subtitle="영어 단어와 알맞은 뜻 카드를 찾아 보세요"
            nextLabel="결과 보기"
            onComplete={async (results) => {
              setStandaloneMemoryDone(true);
              try {
                const res = await fetch("/api/phonics/sight-review", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ userId: user.id, results })
                });
                const data = await res.json();
                if (res.ok && data.ok && data.state) {
                  onStateUpdated(data.state as StudentPhonicsState);
                }
              } catch {
                // ignore
              }
            }}
          />
        )}
      </div>
    );
  }

  // =========================================================================
  // DAILY 4-BEAT SESSION
  // =========================================================================
  if (mode === "daily") {
    const phaseLabel =
      dailyPhase === "cards"
        ? "1. 보고 듣기"
        : dailyPhase === "memory"
          ? "2. 카드 짝맞추기"
          : dailyPhase === "missing"
            ? "3. 빈칸 알파벳"
            : dailyPhase === "snap_context"
              ? "4. 듣고 문장 찾기"
              : "완료";
    const totalInPhase =
      dailyPhase === "cards"
        ? queueWords.length
        : dailyPhase === "snap_context"
          ? contextQuestions.length
          : 1;
    const currentStepNum =
      dailyPhase === "cards" ? cardIdx + 1 : quizIdx + 1;
    const showLinearProgress = dailyPhase === "cards" || dailyPhase === "snap_context";
    const phasePct =
      dailyPhase === "done"
        ? 100
        : Math.round((currentStepNum / Math.max(1, totalInPhase)) * 100);

    return (
      <div className="max-w-3xl mx-auto space-y-5 pb-10">
        {renderTopBar(
          phaseLabel,
          () => {
            clearAutoAdvance();
            setMode("hub");
          },
          "단계 목록"
        )}

        {showLinearProgress && (
          <div className="flex items-center gap-3">
            <div className="flex-1 h-2 rounded-full bg-slate-200/80 overflow-hidden">
              <div
                className="h-full rounded-full bg-sky-600 transition-all duration-300"
                style={{ width: `${phasePct}%` }}
              />
            </div>
            <span className="text-xs font-bold text-slate-600 tabular-nums">
              {currentStepNum} / {totalInPhase}
            </span>
          </div>
        )}

        {/* BEAT 1: Heart Word Intro Cards */}
        {dailyPhase === "cards" && currentCard && (
          <div className="bg-white/95 border border-[#e5dcc9] rounded-3xl p-6 sm:p-10 shadow-sm text-center space-y-6">
            {currentCard.imageUrl && (
              <div className="mx-auto w-28 h-28 sm:w-32 sm:h-32 rounded-2xl bg-[#fdfaf2] border border-[#e5dcc9] p-2 flex items-center justify-center overflow-hidden">
                <img
                  src={currentCard.imageUrl}
                  alt={currentCard.word}
                  className="w-full h-full object-contain"
                />
              </div>
            )}

            <div className="space-y-2">
              <div className="storybook-font text-6xl sm:text-7xl font-black text-slate-900 tracking-tight leading-none">
                <HeartWordText
                  word={currentCard.word}
                  heartPart={currentCard.heartPart}
                  isHeartWord={currentCard.isHeartWord}
                />
              </div>
              <div className="text-xl sm:text-2xl font-extrabold text-sky-900 pt-1">
                {currentCard.meaningKr}
              </div>
            </div>

            {currentCard.isHeartWord && currentCard.heartTipKr && (
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#8f384c] bg-[#fdf5f7] border border-[#f0d5dc] rounded-2xl px-4 py-2">
                <Heart className="w-4 h-4 text-[#e87a90] fill-[#e87a90] shrink-0" />
                <span>{currentCard.heartTipKr}</span>
              </div>
            )}

            {currentCard.exampleEn && (
              <div className="rounded-2xl bg-[#fdfaf2] border border-[#e5dcc9] px-5 py-4 space-y-1.5 max-w-lg mx-auto">
                <p className="storybook-font text-lg sm:text-xl font-bold text-slate-800">
                  {renderSentenceWithUnderline(currentCard.exampleEn, currentCard.word)}
                </p>
                {currentCard.exampleKr && (
                  <p className="text-sm text-slate-600">{currentCard.exampleKr}</p>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => speakEnglish(currentCard.word, 0.8, 1.02)}
                className="px-6 py-3.5 rounded-2xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-base font-bold text-sky-900 inline-flex items-center gap-2 cursor-pointer"
              >
                <Volume2 className="w-5 h-5" />
                소리 듣기
              </button>
              <button
                type="button"
                onClick={() => {
                  if (cardIdx + 1 < queueWords.length) {
                    setCardIdx((v) => v + 1);
                  } else {
                    if (memoryPairs.length >= 2) {
                      setDailyPhase("memory");
                    } else if (missingItems.length > 0) {
                      setDailyPhase("missing");
                    } else {
                      setDailyPhase("snap_context");
                      setQuizIdx(0);
                    }
                  }
                }}
                className="px-8 py-3.5 rounded-2xl btn-water-glass text-base font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                {cardIdx + 1 < queueWords.length ? "다음 단어" : "카드 짝맞추기 시작"}
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}

        {/* BEAT 2: Memory Flip Matching Game */}
        {dailyPhase === "memory" && memoryPairs.length >= 2 && (
          <MemoryFlipGame
            pairs={memoryPairs}
            title="카드 뒤집어 짝 맞추기"
            subtitle="방금 본 단어와 알맞은 뜻 카드를 찾아 보세요"
            nextLabel={missingItems.length > 0 ? "빈칸 알파벳 시작" : "듣고 문장 찾기 시작"}
            onComplete={(results) => {
              setSessionResults((prev) => [...prev, ...results]);
              if (missingItems.length > 0) {
                setDailyPhase("missing");
              } else {
                setDailyPhase("snap_context");
                setQuizIdx(0);
              }
            }}
          />
        )}

        {/* BEAT 3: Missing Letter Fill-in Game */}
        {dailyPhase === "missing" && missingItems.length > 0 && (
          <MissingLetterGame
            items={missingItems}
            title="빈칸 알파벳 채우기"
            onComplete={(results) => {
              setSessionResults((prev) => [...prev, ...results]);
              if (contextQuestions.length > 0) {
                setDailyPhase("snap_context");
                setQuizIdx(0);
              } else {
                setDailyPhase("done");
                void finalizeDailySession([...sessionResults, ...results]);
              }
            }}
          />
        )}

        {/* BEAT 4: Listen & Snap + Sentence Tap */}
        {dailyPhase === "snap_context" && currentQuiz && (
          <QuizCardView
            question={currentQuiz}
            pickedKey={pickedKey}
            pickedIsCorrect={pickedIsCorrect}
            snapTimerActive={snapTimerActive}
            onPick={handleAnswerPick}
            onNext={() => advanceAfterQuestion()}
          />
        )}

        {/* BEAT 4: Daily Complete */}
        {dailyPhase === "done" && (
          <div className="bg-white/95 border border-[#e5dcc9] rounded-3xl p-7 sm:p-10 shadow-sm text-center space-y-6">
            <img
              src="/assets/popo-3d.jpg"
              alt="포포"
              className="mx-auto w-24 h-24 rounded-full object-cover border-4 border-white shadow-md"
            />
            <div className="space-y-2">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                {dailyGraduated
                  ? "모든 사이트워드를 마쳤어요. 이제 문법 탐험이 열렸어요."
                  : "오늘의 사이트워드 연습을 마쳤어요"}
              </h2>
              <p className="text-base font-semibold text-slate-600 tabular-nums">
                정답 {dailyStats.correct} / {dailyStats.total} ({dailyStats.pct}%)
              </p>
              {saveError && (
                <p className="text-sm font-semibold text-danger-700">{saveError}</p>
              )}
            </div>

            {dailyStats.missedWords.length > 0 && (
              <div className="max-w-md mx-auto rounded-2xl bg-[#fdfaf2] border border-[#e5dcc9] p-4 space-y-2 text-left">
                <div className="text-xs font-bold text-slate-600">
                  다시 들어볼 단어
                </div>
                <div className="flex flex-wrap gap-2">
                  {dailyStats.missedWords.map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => speakEnglish(w, 0.78, 1.0)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#e5dcc9] text-sm font-bold text-slate-800 hover:bg-sky-50 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-sky-700" />
                      {w}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              {dailyGraduated && onOpenGrammarAfterGraduate ? (
                <button
                  type="button"
                  onClick={onOpenGrammarAfterGraduate}
                  className="px-8 py-4 rounded-2xl btn-water-glass text-base font-extrabold inline-flex items-center gap-2 cursor-pointer"
                >
                  문장·문법 Stage 1 시작하기
                  <ArrowRight className="w-5 h-5" />
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void startCategoryTest()}
                    className="px-7 py-3.5 rounded-2xl btn-water-glass text-base font-extrabold inline-flex items-center gap-2 cursor-pointer"
                  >
                    단계 통과 테스트 도전
                    <ArrowRight className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={onBack}
                    className="px-6 py-3.5 rounded-2xl bg-[#fdfaf2] hover:bg-slate-100 border border-[#d6ccb6] text-base font-bold text-slate-800 cursor-pointer"
                  >
                    홈으로
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // CATEGORY PASS TEST
  // =========================================================================
  if (testResult) {
    const missedWords = Array.from(
      new Set(testResults.filter((r) => !r.ok).map((r) => r.word))
    );
    const isGrad = testResult.outcome === "graduated_grammar";
    const isNextCat = testResult.outcome === "next_category";

    return (
      <div className="max-w-2xl mx-auto space-y-6 pb-10">
        {renderTopBar("단계 통과 테스트 결과", () => setMode("hub"), "단계 목록")}

        <div className="bg-white/95 border border-[#e5dcc9] rounded-3xl p-7 sm:p-10 shadow-sm text-center space-y-6">
          <img
            src="/assets/popo-3d.jpg"
            alt="포포"
            className="mx-auto w-24 h-24 rounded-full object-cover border-4 border-white shadow-md"
          />

          <div className="space-y-2">
            <div
              className={`text-sm font-extrabold ${
                testResult.passed ? "text-success-700" : "text-danger-700"
              }`}
            >
              {testResult.passed ? "통과" : "조금 더 연습해요"} · {testResult.scorePct}%
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 leading-snug">
              {isGrad && "사이트워드 6단계를 모두 통과했어요. 문장·문법이 열렸어요."}
              {isNextCat && "다음 사이트워드 단계가 열렸어요."}
              {!testResult.passed && "헷갈린 단어를 한 번 더 듣고 다시 도전해 보세요."}
            </h2>
          </div>

          {missedWords.length > 0 && (
            <div className="max-w-md mx-auto rounded-2xl bg-[#fdfaf2] border border-[#e5dcc9] p-4 space-y-2 text-left">
              <div className="text-xs font-bold text-slate-600">틀린 단어 (눌러서 듣기)</div>
              <div className="flex flex-wrap gap-2">
                {missedWords.map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => speakEnglish(w, 0.78, 1.0)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#e5dcc9] text-sm font-bold text-slate-800 hover:bg-sky-50 cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-sky-700" />
                    {w}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {isGrad && onOpenGrammarAfterGraduate ? (
              <button
                type="button"
                onClick={onOpenGrammarAfterGraduate}
                className="px-8 py-4 rounded-2xl btn-water-glass text-base font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                문장·문법 Stage 1 시작하기
                <ArrowRight className="w-5 h-5" />
              </button>
            ) : isNextCat ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedCat(testResult.nextCategory);
                  setTestResult(null);
                  setMode("hub");
                }}
                className="px-8 py-4 rounded-2xl btn-water-glass text-base font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                다음 단계로 가기
                <ArrowRight className="w-5 h-5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startDailySession()}
                className="px-7 py-3.5 rounded-2xl btn-water-glass text-base font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                다시 연습하기
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-10">
      {renderTopBar(
        `${activeCategoryMeta?.shortLabelKr || ""} 통과 테스트`,
        () => {
          clearAutoAdvance();
          setMode("hub");
        },
        "그만하기"
      )}

      <div className="flex items-center gap-3">
        <div className="flex-1 h-2 rounded-full bg-slate-200/80 overflow-hidden">
          <div
            className="h-full rounded-full bg-sky-600 transition-all duration-300"
            style={{
              width: `${Math.round(((testIdx + 1) / Math.max(1, testQuestions.length)) * 100)}%`
            }}
          />
        </div>
        <span className="text-xs font-bold text-slate-600 tabular-nums">
          {testIdx + 1} / {testQuestions.length}
        </span>
      </div>

      {currentQuiz && (
        <QuizCardView
          question={currentQuiz}
          pickedKey={pickedKey}
          pickedIsCorrect={pickedIsCorrect}
          snapTimerActive={snapTimerActive}
          onPick={handleAnswerPick}
          onNext={() => advanceAfterQuestion()}
        />
      )}
    </div>
  );
};

interface QuizCardViewProps {
  question: SightQuizItem;
  pickedKey: string | null;
  pickedIsCorrect: boolean | null;
  snapTimerActive: boolean;
  onPick: (key: string, isCorrect: boolean) => void;
  onNext: () => void;
}

const QuizCardView: React.FC<QuizCardViewProps> = ({
  question,
  pickedKey,
  pickedIsCorrect,
  snapTimerActive,
  onPick,
  onNext
}) => {
  const answered = pickedKey !== null;

  return (
    <div className="relative bg-white/95 border border-[#e5dcc9] rounded-3xl overflow-hidden shadow-sm">
      {/* Subtle 3.5s focus line for Listen & Snap (non-stressful visual cue) */}
      {question.kind === "snap" && (
        <div className="h-1 bg-slate-100 w-full">
          <div
            className="h-full bg-sky-500 transition-[width] ease-linear"
            style={{
              width: snapTimerActive ? "0%" : "100%",
              transitionDuration: snapTimerActive ? "3500ms" : "0ms"
            }}
          />
        </div>
      )}

      <div className="p-6 sm:p-9 space-y-6 text-center">
        {question.kind === "snap" && (
          <>
            <div className="space-y-4">
              <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                소리를 듣고 알맞은 단어를 눌러 보세요
              </h3>
              <button
                type="button"
                onClick={() => speakEnglish(question.target.word, 0.82, 1.02)}
                className="mx-auto w-20 h-20 rounded-full btn-water-glass flex items-center justify-center shadow-md hover:scale-105 transition cursor-pointer"
                aria-label="다시 듣기"
              >
                <Volume2 className="w-8 h-8 text-sky-900" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3.5 sm:gap-4 max-w-xl mx-auto">
              {question.choices.map((ch) => {
                const isTarget = ch.word.toLowerCase() === question.target.word.toLowerCase();
                const isPicked = pickedKey === ch.word.toLowerCase();
                let cls =
                  "bg-[#fdfaf2] border border-[#e5dcc9] text-slate-900 hover:bg-sky-50 hover:border-sky-300";
                if (answered) {
                  if (isTarget) {
                    cls = "bg-success-50 border-2 border-success-600 text-success-900";
                  } else if (isPicked) {
                    cls = "bg-danger-50 border-2 border-danger-500 text-danger-900";
                  } else {
                    cls = "bg-slate-50 border border-slate-200 text-slate-400";
                  }
                }
                return (
                  <button
                    key={ch.word}
                    type="button"
                    disabled={answered}
                    onClick={() => onPick(ch.word.toLowerCase(), isTarget)}
                    className={`rounded-2xl p-5 min-h-[104px] flex flex-col items-center justify-center gap-1 transition cursor-pointer ${cls}`}
                  >
                    <span className="storybook-font text-3xl sm:text-4xl font-black">
                      {answered && isTarget ? (
                        <HeartWordText
                          word={ch.word}
                          heartPart={ch.heartPart}
                          isHeartWord={ch.isHeartWord}
                        />
                      ) : (
                        ch.word
                      )}
                    </span>
                    {answered && (
                      <span className="text-xs font-bold">{ch.shortMeaningKr}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </>
        )}

        {question.kind === "sentence" && (
          <>
            <div className="space-y-2.5">
              <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                문장에서 &lsquo;{question.target.shortMeaningKr}&rsquo; 뜻의 단어를 눌러 보세요
              </h3>
              {question.target.exampleKr && (
                <p className="text-sm text-slate-600">{question.target.exampleKr}</p>
              )}
              <button
                type="button"
                onClick={() => speakEnglish(question.target.exampleEn, 0.82, 1.0)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sm font-bold text-sky-900 cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                문장 듣기
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 pt-2 max-w-2xl mx-auto">
              {(question.sentenceTokens || []).map((tok, idx) => {
                const isTarget = (question.targetTokenIndices || []).includes(idx);
                const key = `tok_${idx}`;
                const isPicked = pickedKey === key;
                let cls =
                  "bg-[#fdfaf2] border border-[#e5dcc9] text-slate-900 hover:bg-sky-50 hover:border-sky-300";
                if (answered) {
                  if (isTarget) {
                    cls = "bg-success-50 border-2 border-success-600 text-success-900";
                  } else if (isPicked) {
                    cls = "bg-danger-50 border-2 border-danger-500 text-danger-900";
                  } else {
                    cls = "bg-white border border-slate-200 text-slate-400";
                  }
                }
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={answered}
                    onClick={() => onPick(key, isTarget)}
                    className={`px-4 py-3 sm:px-5 sm:py-3.5 rounded-2xl storybook-font text-2xl sm:text-3xl font-bold transition cursor-pointer ${cls}`}
                  >
                    {tok}
                  </button>
                );
              })}
            </div>
          </>
        )}

        {question.kind === "meaning" && (
          <>
            <div className="space-y-3">
              <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                아래 단어의 뜻을 골라 보세요
              </h3>
              <div className="storybook-font text-5xl sm:text-6xl font-black text-slate-900">
                <HeartWordText
                  word={question.target.word}
                  heartPart={question.target.heartPart}
                  isHeartWord={question.target.isHeartWord}
                />
              </div>
              <button
                type="button"
                onClick={() => speakEnglish(question.target.word, 0.8, 1.02)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sm font-bold text-sky-900 cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                소리 듣기
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3.5 sm:gap-4 max-w-xl mx-auto">
              {question.choices.map((ch) => {
                const isTarget = ch.word.toLowerCase() === question.target.word.toLowerCase();
                const isPicked = pickedKey === ch.word.toLowerCase();
                let cls =
                  "bg-[#fdfaf2] border border-[#e5dcc9] text-slate-900 hover:bg-sky-50 hover:border-sky-300";
                if (answered) {
                  if (isTarget) {
                    cls = "bg-success-50 border-2 border-success-600 text-success-900";
                  } else if (isPicked) {
                    cls = "bg-danger-50 border-2 border-danger-500 text-danger-900";
                  } else {
                    cls = "bg-slate-50 border border-slate-200 text-slate-400";
                  }
                }
                return (
                  <button
                    key={ch.word}
                    type="button"
                    disabled={answered}
                    onClick={() => onPick(ch.word.toLowerCase(), isTarget)}
                    className={`rounded-2xl p-5 min-h-[96px] flex flex-col items-center justify-center gap-1 transition cursor-pointer ${cls}`}
                  >
                    <span className="text-lg sm:text-xl font-extrabold">{ch.meaningKr}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {/* Wrong-answer explicit confirmation + Next button (never auto-skip!) */}
        {answered && pickedIsCorrect === false && (
          <div className="pt-2 space-y-3 border-t border-[#e5dcc9]">
            <div className="text-sm sm:text-base font-bold text-danger-800">
              정답은 &lsquo;{question.target.word}&rsquo; ({question.target.meaningKr}) 입니다.
            </div>
            {question.target.isHeartWord && question.target.heartTipKr && (
              <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#8f384c]">
                <Heart className="w-3.5 h-3.5 text-[#e87a90] fill-[#e87a90]" />
                {question.target.heartTipKr}
              </div>
            )}
            <div>
              <button
                type="button"
                onClick={onNext}
                className="px-8 py-3 rounded-2xl btn-water-glass text-base font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                다음
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
