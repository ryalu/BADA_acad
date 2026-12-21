import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Heart, RotateCcw, Search, Volume2 } from "lucide-react";
import type { DolchCategoryKey, SightWordCatalogItem, StudentPhonicsState } from "../../types";
import { PHONICS_SIGHT_WORDS_47 } from "../../data/phonicsKindergarten";
import { playSoftTone, speakEnglish } from "../../utils/speech";
import { HeartWordText, pickSightWordDistractors } from "./HeartWordText";

interface SightWordDeckViewProps {
  studentId: string;
  phonicsState: StudentPhonicsState;
  onStateUpdated: (next: StudentPhonicsState) => void;
  onBack: () => void;
}

type FilterTab = "all" | DolchCategoryKey | "weak";

const CATEGORY_TABS: Array<{ key: FilterTab; label: string }> = [
  { key: "all", label: "전체" },
  { key: "pre_k", label: "1단계" },
  { key: "kindergarten", label: "2단계" },
  { key: "grade_1", label: "3단계" },
  { key: "grade_2", label: "4단계" },
  { key: "grade_3", label: "5단계" },
  { key: "nouns", label: "6단계" },
  { key: "weak", label: "복습" }
];

interface MiniQuizQuestion {
  target: SightWordCatalogItem;
  mode: "listen_to_word" | "word_to_meaning";
  choices: SightWordCatalogItem[];
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildFallbackCatalog(): SightWordCatalogItem[] {
  return PHONICS_SIGHT_WORDS_47.map((w, idx) => ({
    id: `fallback_${idx}_${w.word.toLowerCase()}`,
    word: w.word,
    word_lower: w.word.toLowerCase(),
    category: "pre_k" as DolchCategoryKey,
    category_label_kr: w.dolchGroup || "1단계 · 기초",
    tier_order: 1,
    sort_order: idx + 1,
    meaning_kr: w.meaningKr,
    short_meaning_kr: w.shortMeaningKr,
    is_heart_word: false,
    heart_part: "",
    heart_tip_kr: "",
    example_en: w.exampleEn,
    example_kr: w.exampleKr,
    phonics_step: w.step,
    image_url: w.imageUrl
  }));
}

export const SightWordDeckView: React.FC<SightWordDeckViewProps> = ({
  studentId,
  phonicsState,
  onStateUpdated,
  onBack
}) => {
  const { progress } = phonicsState;
  const [catalog, setCatalog] = useState<SightWordCatalogItem[]>(() => buildFallbackCatalog());
  const [loading, setLoading] = useState(true);
  const [filterTab, setFilterTab] = useState<FilterTab>("all");
  const [search, setSearch] = useState("");
  const [selectedWord, setSelectedWord] = useState<SightWordCatalogItem | null>(null);

  // Quick 5-word review quiz
  const [quizQuestions, setQuizQuestions] = useState<MiniQuizQuestion[] | null>(null);
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizChoice, setQuizChoice] = useState<string | null>(null);
  const [quizCorrect, setQuizCorrect] = useState<boolean | null>(null);
  const [quizResults, setQuizResults] = useState<{ word: string; ok: boolean }[]>([]);
  const [quizFinished, setQuizFinished] = useState(false);
  const [savingQuiz, setSavingQuiz] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch("/api/sight-words/catalog");
        if (!res.ok) return;
        const data = await res.json();
        if (active && data.ok && Array.isArray(data.words) && data.words.length > 0) {
          setCatalog(data.words as SightWordCatalogItem[]);
        }
      } catch {
        // Keep fallback silently
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const weakSet = useMemo(
    () => new Set((progress.weak_sight_words || []).map((w) => w.toLowerCase())),
    [progress.weak_sight_words]
  );

  const getMasteryBox = (word: string) => {
    const rec =
      progress.sight_word_mastery?.[word] ||
      progress.sight_word_mastery?.[word.toLowerCase()];
    const box = Number(rec?.box) || 0;
    const seen = Number(rec?.seen) || 0;
    const isWeak = weakSet.has(word.toLowerCase());
    return { box, seen, isWeak };
  };

  const masteredTotal = useMemo(
    () => catalog.filter((w) => getMasteryBox(w.word).box >= 2).length,
    [catalog, progress.sight_word_mastery, weakSet]
  );

  const filteredWords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((w) => {
      if (filterTab === "weak") {
        const info = getMasteryBox(w.word);
        if (!info.isWeak && !(info.seen > 0 && info.box < 2)) return false;
      } else if (filterTab !== "all" && w.category !== filterTab) {
        return false;
      }
      if (q) {
        return (
          w.word_lower.includes(q) ||
          w.meaning_kr.toLowerCase().includes(q) ||
          w.short_meaning_kr.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [catalog, filterTab, search, progress.sight_word_mastery, weakSet]);

  const startReviewQuiz = () => {
    const source = filteredWords.length >= 4 ? filteredWords : catalog;
    const prioritized = [...source].sort((a, b) => {
      const ma = getMasteryBox(a.word);
      const mb = getMasteryBox(b.word);
      if (ma.isWeak !== mb.isWeak) return ma.isWeak ? -1 : 1;
      if (ma.box !== mb.box) return ma.box - mb.box;
      return Math.random() - 0.5;
    });
    const targets = prioritized.slice(0, Math.min(5, prioritized.length));
    const qs: MiniQuizQuestion[] = targets.map((target, idx) => {
      const dist = pickSightWordDistractors(target, catalog, 3);
      return {
        target,
        mode: idx % 2 === 0 ? "listen_to_word" : "word_to_meaning",
        choices: shuffle([target, ...dist])
      };
    });
    setQuizQuestions(qs);
    setQuizIdx(0);
    setQuizChoice(null);
    setQuizCorrect(null);
    setQuizResults([]);
    setQuizFinished(false);
    if (qs[0]) {
      window.setTimeout(() => speakEnglish(qs[0].target.word, 0.8, 1.02), 180);
    }
  };

  const advanceQuiz = async (latestResults: { word: string; ok: boolean }[]) => {
    if (!quizQuestions) return;
    if (quizIdx + 1 < quizQuestions.length) {
      const nextIdx = quizIdx + 1;
      setQuizIdx(nextIdx);
      setQuizChoice(null);
      setQuizCorrect(null);
      window.setTimeout(() => speakEnglish(quizQuestions[nextIdx].target.word, 0.8, 1.02), 160);
    } else {
      setQuizFinished(true);
      setSavingQuiz(true);
      try {
        const res = await fetch("/api/phonics/sight-review", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: studentId, results: latestResults })
        });
        const data = await res.json();
        if (res.ok && data.ok && data.state) {
          onStateUpdated(data.state);
        }
      } finally {
        setSavingQuiz(false);
      }
    }
  };

  const handleAnswerQuiz = (pickedWord: string) => {
    if (!quizQuestions || quizChoice) return;
    const q = quizQuestions[quizIdx];
    const ok = pickedWord.toLowerCase() === q.target.word.toLowerCase();
    setQuizChoice(pickedWord);
    setQuizCorrect(ok);
    playSoftTone(ok ? 800 : 280, ok ? 0.14 : 0.18);
    const nextResults = [...quizResults, { word: q.target.word, ok }];
    setQuizResults(nextResults);

    if (ok) {
      window.setTimeout(() => {
        void advanceQuiz(nextResults);
      }, 900);
    } else {
      window.setTimeout(() => speakEnglish(q.target.word, 0.78, 1.0), 260);
      // Explicit Next button wait on wrong answers
    }
  };

  // =========================================================================
  // QUICK REVIEW QUIZ VIEW
  // =========================================================================
  if (quizQuestions) {
    const correctCount = quizResults.filter((r) => r.ok).length;

    if (quizFinished) {
      return (
        <div className="bg-white/95 border border-[#e5dcc9] rounded-3xl p-7 sm:p-10 max-w-2xl mx-auto text-center space-y-6 shadow-sm">
          <img
            src="/assets/popo-3d.jpg"
            alt="포포"
            className="w-20 h-20 rounded-full object-cover mx-auto border-4 border-white shadow-md"
          />
          <div className="space-y-1.5">
            <h3 className="text-2xl font-extrabold text-slate-900">
              복습 퀴즈 완료 ({correctCount} / {quizQuestions.length})
            </h3>
            <p className="text-sm text-slate-600">
              {savingQuiz ? "결과를 저장하고 있어요..." : "연습 기록이 저장되었습니다."}
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {quizResults.map((r, i) => (
              <button
                key={`${r.word}_${i}`}
                type="button"
                onClick={() => speakEnglish(r.word, 0.78, 1.0)}
                className={`px-3.5 py-2 rounded-xl text-sm font-bold border inline-flex items-center gap-1.5 cursor-pointer ${
                  r.ok
                    ? "bg-success-50 border-success-200 text-success-800"
                    : "bg-danger-50 border-danger-200 text-danger-800"
                }`}
              >
                <Volume2 className="w-3.5 h-3.5" />
                {r.word}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={startReviewQuiz}
              className="px-6 py-3 rounded-2xl btn-water-glass text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              5문제 다시 풀기
            </button>
            <button
              type="button"
              onClick={() => setQuizQuestions(null)}
              className="px-6 py-3 rounded-2xl bg-[#fdfaf2] hover:bg-slate-100 border border-[#d6ccb6] text-slate-800 text-sm font-bold cursor-pointer"
            >
              도감으로
            </button>
          </div>
        </div>
      );
    }

    const q = quizQuestions[quizIdx];
    return (
      <div className="bg-white/95 border border-[#e5dcc9] rounded-3xl p-6 sm:p-9 max-w-2xl mx-auto space-y-6 shadow-sm">
        <div className="flex items-center justify-between text-xs font-bold text-slate-600">
          <button
            type="button"
            onClick={() => setQuizQuestions(null)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#fdfaf2] border border-[#e5dcc9] text-slate-700 hover:bg-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            도감으로
          </button>
          <span className="tabular-nums">
            {quizIdx + 1} / {quizQuestions.length}
          </span>
        </div>

        <div className="text-center space-y-3">
          {q.mode === "listen_to_word" ? (
            <>
              <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                소리를 듣고 알맞은 단어를 눌러 보세요
              </h3>
              <button
                type="button"
                onClick={() => speakEnglish(q.target.word, 0.78, 1.02)}
                className="mx-auto w-20 h-20 rounded-full btn-water-glass flex items-center justify-center shadow-md cursor-pointer"
                aria-label="다시 듣기"
              >
                <Volume2 className="w-8 h-8 text-sky-900" />
              </button>
            </>
          ) : (
            <>
              <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                아래 단어의 알맞은 뜻을 눌러 보세요
              </h3>
              <div className="storybook-font text-5xl font-black text-slate-900">
                <HeartWordText
                  word={q.target.word}
                  heartPart={q.target.heart_part}
                  isHeartWord={q.target.is_heart_word}
                />
              </div>
              <button
                type="button"
                onClick={() => speakEnglish(q.target.word, 0.78, 1.02)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-sky-50 border border-sky-200 text-sky-900 text-xs font-bold cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
                발음 듣기
              </button>
            </>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3.5">
          {q.choices.map((ch) => {
            const isTarget = ch.word.toLowerCase() === q.target.word.toLowerCase();
            const isPicked = quizChoice?.toLowerCase() === ch.word.toLowerCase();
            let cardCls =
              "bg-[#fdfaf2] border border-[#e5dcc9] text-slate-900 hover:bg-sky-50 hover:border-sky-300";
            if (quizChoice) {
              if (isTarget) {
                cardCls = "bg-success-50 border-2 border-success-600 text-success-900";
              } else if (isPicked) {
                cardCls = "bg-danger-50 border-2 border-danger-500 text-danger-900";
              } else {
                cardCls = "bg-slate-50 border border-slate-200 text-slate-400";
              }
            }
            return (
              <button
                key={ch.word}
                type="button"
                disabled={Boolean(quizChoice)}
                onClick={() => handleAnswerQuiz(ch.word)}
                className={`rounded-2xl p-5 min-h-[100px] flex flex-col items-center justify-center gap-1 transition cursor-pointer ${cardCls}`}
              >
                {q.mode === "listen_to_word" ? (
                  <>
                    <span className="storybook-font text-3xl font-black">{ch.word}</span>
                    {quizChoice && (
                      <span className="text-xs font-bold">{ch.short_meaning_kr}</span>
                    )}
                  </>
                ) : (
                  <span className="text-lg font-extrabold">{ch.meaning_kr}</span>
                )}
              </button>
            );
          })}
        </div>

        {quizChoice && quizCorrect === false && (
          <div className="pt-3 border-t border-[#e5dcc9] text-center space-y-3">
            <div className="text-sm font-bold text-danger-800">
              정답은 &lsquo;{q.target.word}&rsquo; ({q.target.meaning_kr}) 입니다.
            </div>
            <button
              type="button"
              onClick={() => void advanceQuiz(quizResults)}
              className="px-7 py-2.5 rounded-2xl btn-water-glass text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              다음
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // CATALOG DECK VIEW (315 DOLCH WORDS)
  // =========================================================================
  return (
    <div className="max-w-5xl mx-auto space-y-5 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/85 hover:bg-white border border-[#e5dcc9] text-sm font-bold text-slate-700 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          돌아가기
        </button>

        <div className="text-center">
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
            사이트워드 도감
          </h2>
          <p className="text-xs font-semibold text-slate-600 tabular-nums">
            {masteredTotal} / {catalog.length} 단어 완료
          </p>
        </div>

        <button
          type="button"
          onClick={startReviewQuiz}
          className="px-4 py-2 rounded-full btn-water-glass text-xs sm:text-sm font-extrabold cursor-pointer"
        >
          5문제 복습하기
        </button>
      </div>

      {/* Category tabs + search */}
      <div className="bg-white/90 border border-[#e5dcc9] rounded-3xl p-4 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {CATEGORY_TABS.map((tab) => {
            const active = filterTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilterTab(tab.key)}
                className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                  active
                    ? "bg-sky-700 text-white"
                    : "bg-[#fdfaf2] text-slate-700 border border-[#e5dcc9] hover:bg-sky-50"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="영어 단어 또는 뜻 검색"
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-[#fdfaf2] border border-[#e5dcc9] text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-sky-500"
          />
        </div>
      </div>

      {/* Selected word preview panel */}
      {selectedWord && (
        <div className="bg-white/95 border border-sky-200 rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row items-center gap-5 shadow-sm">
          {selectedWord.image_url && (
            <img
              src={selectedWord.image_url}
              alt={selectedWord.word}
              className="w-24 h-24 rounded-2xl object-contain bg-[#fdfaf2] border border-[#e5dcc9] p-1.5 shrink-0"
            />
          )}
          <div className="flex-1 text-center sm:text-left space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
              <span className="storybook-font text-4xl font-black text-slate-900">
                <HeartWordText
                  word={selectedWord.word}
                  heartPart={selectedWord.heart_part}
                  isHeartWord={selectedWord.is_heart_word}
                />
              </span>
              <span className="text-lg font-extrabold text-sky-900">
                {selectedWord.meaning_kr}
              </span>
            </div>
            {selectedWord.is_heart_word && selectedWord.heart_tip_kr && (
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8f384c]">
                <Heart className="w-3.5 h-3.5 text-[#e87a90] fill-[#e87a90]" />
                {selectedWord.heart_tip_kr}
              </div>
            )}
            {selectedWord.example_en && (
              <div className="text-sm text-slate-700">
                <span className="storybook-font font-bold">{selectedWord.example_en}</span>
                {selectedWord.example_kr && (
                  <span className="text-xs text-slate-500 ml-2">{selectedWord.example_kr}</span>
                )}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => speakEnglish(selectedWord.word, 0.8, 1.02)}
            className="px-5 py-3 rounded-2xl btn-water-glass text-sm font-extrabold inline-flex items-center gap-2 shrink-0 cursor-pointer"
          >
            <Volume2 className="w-4 h-4" />
            듣기
          </button>
        </div>
      )}

      {/* Word grid */}
      {loading && catalog.length <= 47 ? (
        <div className="py-10 text-center text-sm text-slate-600">단어 목록을 불러오고 있어요...</div>
      ) : filteredWords.length === 0 ? (
        <div className="py-12 text-center bg-white/85 border border-[#e5dcc9] rounded-3xl text-sm text-slate-600">
          조건에 맞는 단어가 없습니다.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5">
          {filteredWords.map((w) => {
            const info = getMasteryBox(w.word);
            const isSelected = selectedWord?.id === w.id;
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => {
                  setSelectedWord(w);
                  speakEnglish(w.word, 0.8, 1.02);
                }}
                className={`rounded-2xl p-3.5 text-left border transition cursor-pointer ${
                  isSelected
                    ? "bg-white border-sky-500 ring-2 ring-sky-200 shadow-sm"
                    : "bg-white/85 border-[#e5dcc9] hover:bg-white hover:border-sky-300"
                }`}
              >
                <div className="flex items-start justify-between gap-1">
                  <span className="storybook-font text-xl font-black text-slate-900 truncate">
                    <HeartWordText
                      word={w.word}
                      heartPart={w.heart_part}
                      isHeartWord={w.is_heart_word}
                    />
                  </span>
                  {w.is_heart_word && (
                    <Heart className="w-3.5 h-3.5 text-[#e87a90] fill-[#e87a90] shrink-0 mt-1" />
                  )}
                </div>
                <div className="text-xs font-semibold text-slate-600 truncate mt-1">
                  {w.short_meaning_kr}
                </div>
                {/* Quiet 3-dot Leitner mastery indicator */}
                <div className="flex items-center gap-1 mt-2.5">
                  {[1, 2, 3].map((dot) => (
                    <span
                      key={dot}
                      className={`w-1.5 h-1.5 rounded-full ${
                        info.isWeak
                          ? dot === 1
                            ? "bg-danger-400"
                            : "bg-slate-200"
                          : info.box >= dot
                            ? "bg-success-600"
                            : "bg-slate-200"
                      }`}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
