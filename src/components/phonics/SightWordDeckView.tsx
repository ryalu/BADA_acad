import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  HelpCircle,
  RotateCcw,
  Sparkles,
  Volume2
} from "lucide-react";
import type { StudentPhonicsState } from "../../types";
import {
  PHONICS_SIGHT_WORDS_47,
  type PhonicsSightWordSpec
} from "../../data/phonicsKindergarten";
import { playSoftTone, speakEnglish } from "../../utils/speech";

interface SightWordDeckViewProps {
  studentId: string;
  phonicsState: StudentPhonicsState;
  onStateUpdated: (next: StudentPhonicsState) => void;
  onBack: () => void;
}

type FilterTab = "all" | "1" | "2" | "3" | "4" | "weak";

interface MiniQuizQuestion {
  target: PhonicsSightWordSpec;
  mode: "listen_to_word" | "word_to_meaning";
  choices: PhonicsSightWordSpec[];
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const SightWordDeckView: React.FC<SightWordDeckViewProps> = ({
  studentId,
  phonicsState,
  onStateUpdated,
  onBack
}) => {
  const { progress, summary } = phonicsState;
  const [filterTab, setFilterTab] = useState<FilterTab>("all");
  const [selectedWord, setSelectedWord] = useState<PhonicsSightWordSpec | null>(null);
  const [quizQuestions, setQuizQuestions] = useState<MiniQuizQuestion[] | null>(null);
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizChoice, setQuizChoice] = useState<string | null>(null);
  const [quizResults, setQuizResults] = useState<{ word: string; ok: boolean }[]>([]);
  const [savingQuiz, setSavingQuiz] = useState(false);

  const weakSet = useMemo(
    () => new Set((progress.weak_sight_words || []).map((w) => w.toLowerCase())),
    [progress.weak_sight_words]
  );

  const getMasteryInfo = (word: string) => {
    const rec =
      progress.sight_word_mastery?.[word] ||
      progress.sight_word_mastery?.[word.toLowerCase()];
    const box = Number(rec?.box) || 0;
    const seen = Number(rec?.seen) || 0;
    const isWeak = weakSet.has(word.toLowerCase());
    if (isWeak) return { box: 0, label: "다시 복습", tone: "bg-danger-50 border-danger-200 text-danger-700" };
    if (box >= 2) return { box, label: "완전 마스터", tone: "bg-success-50 border-success-200 text-success-700" };
    if (box === 1) return { box, label: "복습 중", tone: "bg-sky-50 border-sky-200 text-sky-700" };
    if (seen > 0) return { box, label: "연습 중", tone: "bg-amber-50 border-amber-200 text-amber-800" };
    return { box: 0, label: "새 단어", tone: "bg-white/70 border-slate-200 text-slate-500" };
  };

  const filteredWords = useMemo(() => {
    return PHONICS_SIGHT_WORDS_47.filter((w) => {
      if (filterTab === "weak") {
        const info = getMasteryInfo(w.word);
        return weakSet.has(w.word.toLowerCase()) || info.box < 2;
      }
      if (filterTab !== "all") return w.step === Number(filterTab);
      return true;
    });
  }, [filterTab, weakSet, progress.sight_word_mastery]);

  const startReviewQuiz = () => {
    const eligible = PHONICS_SIGHT_WORDS_47.filter((w) => w.step <= Math.max(1, progress.current_step));
    const poolBase = eligible.length >= 4 ? eligible : PHONICS_SIGHT_WORDS_47;
    const prioritized = [...poolBase].sort((a, b) => {
      const aWeak = weakSet.has(a.word.toLowerCase()) ? 0 : 1;
      const bWeak = weakSet.has(b.word.toLowerCase()) ? 0 : 1;
      if (aWeak !== bWeak) return aWeak - bWeak;
      const aBox = getMasteryInfo(a.word).box;
      const bBox = getMasteryInfo(b.word).box;
      return aBox - bBox;
    });

    const targets = prioritized.slice(0, Math.min(5, prioritized.length));
    const qs: MiniQuizQuestion[] = targets.map((target, i) => {
      const distractors = shuffle(
        PHONICS_SIGHT_WORDS_47.filter((x) => x.word.toLowerCase() !== target.word.toLowerCase())
      ).slice(0, 3);
      return {
        target,
        mode: i % 2 === 0 ? "listen_to_word" : "word_to_meaning",
        choices: shuffle([target, ...distractors])
      };
    });
    setQuizQuestions(qs);
    setQuizIdx(0);
    setQuizChoice(null);
    setQuizResults([]);
    if (qs[0]) {
      speakEnglish(qs[0].target.word, 0.78, 1.06);
    }
  };

  const handleAnswerQuiz = async (pickedWord: string) => {
    if (!quizQuestions || quizChoice) return;
    const q = quizQuestions[quizIdx];
    const ok = pickedWord.toLowerCase() === q.target.word.toLowerCase();
    setQuizChoice(pickedWord);
    playSoftTone(ok ? 840 : 320, ok ? 0.16 : 0.22);
    const nextResults = [...quizResults, { word: q.target.word, ok }];
    setQuizResults(nextResults);

    window.setTimeout(async () => {
      if (quizIdx + 1 < quizQuestions.length) {
        const nextIdx = quizIdx + 1;
        setQuizIdx(nextIdx);
        setQuizChoice(null);
        speakEnglish(quizQuestions[nextIdx].target.word, 0.78, 1.06);
      } else {
        setSavingQuiz(true);
        try {
          const res = await fetch("/api/phonics/sight-review", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ userId: studentId, results: nextResults })
          });
          const data = await res.json();
          if (res.ok && data.ok && data.state) {
            onStateUpdated(data.state);
          }
        } finally {
          setSavingQuiz(false);
        }
      }
    }, 950);
  };

  if (quizQuestions) {
    const isFinished =
      quizResults.length === quizQuestions.length && quizChoice !== null && !savingQuiz;
    const q = quizQuestions[quizIdx];
    const correctCount = quizResults.filter((r) => r.ok).length;

    if (isFinished) {
      return (
        <div className="card-clear-glass rounded-3xl p-6 sm:p-8 max-w-2xl mx-auto text-center space-y-5">
          <img
            src="/assets/pearl-badge-3d.jpg"
            alt="진주 보상"
            className="w-20 h-20 rounded-full object-cover mx-auto border-2 border-cyan-300 shadow-md"
          />
          <div className="space-y-1">
            <h3 className="text-2xl font-black text-slate-900">
              사이트워드 복습 퀴즈 완료! ({correctCount}/{quizQuestions.length})
            </h3>
            <p className="text-sm text-slate-600">
              틀렸던 단어와 복습 단어가 자동으로 누적 복습 상자에 기록되었어요.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {quizResults.map((r, i) => (
              <span
                key={`${r.word}_${i}`}
                className={`px-3 py-1.5 rounded-full text-xs font-extrabold border ${
                  r.ok
                    ? "bg-success-50 border-success-200 text-success-700"
                    : "bg-danger-50 border-danger-200 text-danger-700"
                }`}
              >
                {r.word} · {r.ok ? "정답" : "한 번 더"}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={startReviewQuiz}
              className="px-5 py-3 rounded-2xl btn-water-glass text-sm font-extrabold inline-flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              5문제 한 번 더 풀기
            </button>
            <button
              type="button"
              onClick={() => setQuizQuestions(null)}
              className="px-5 py-3 rounded-2xl bg-white/80 hover:bg-white border border-slate-200 text-slate-800 text-sm font-bold"
            >
              도감으로 돌아가기
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="card-clear-glass rounded-3xl p-6 sm:p-8 max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setQuizQuestions(null)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/75 text-xs font-bold text-slate-700 hover:bg-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            도감으로
          </button>
          <span className="px-3 py-1 rounded-full bg-sky-100 text-sky-900 text-xs font-extrabold">
            사이트워드 복습 {quizIdx + 1} / {quizQuestions.length}
          </span>
        </div>

        <div className="text-center space-y-3">
          {q.mode === "listen_to_word" ? (
            <>
              <p className="text-sm font-extrabold text-cyan-800">
                소리를 듣고 알맞은 사이트워드를 눌러 보세요!
              </p>
              <button
                type="button"
                onClick={() => speakEnglish(q.target.word, 0.75, 1.06)}
                className="mx-auto w-24 h-24 rounded-full btn-water-glass flex flex-col items-center justify-center gap-1 shadow-lg hover:scale-105 transition"
              >
                <Volume2 className="w-9 h-9 text-sky-900" />
                <span className="text-[11px] font-extrabold text-sky-900">다시 듣기</span>
              </button>
            </>
          ) : (
            <>
              <p className="text-sm font-extrabold text-cyan-800">
                아래 영어 단어의 알맞은 뜻을 눌러 보세요!
              </p>
              <div className="inline-flex flex-col items-center gap-2 px-7 py-5 rounded-3xl bg-white/85 border-2 border-sky-200 shadow-sm">
                <span className="storybook-font text-5xl font-black text-slate-900">
                  {q.target.word}
                </span>
                <button
                  type="button"
                  onClick={() => speakEnglish(q.target.word, 0.78, 1.06)}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-sky-50 text-sky-800 text-xs font-bold hover:bg-sky-100"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  발음 듣기
                </button>
              </div>
            </>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3.5">
          {q.choices.map((ch) => {
            const isTarget = ch.word.toLowerCase() === q.target.word.toLowerCase();
            const isPicked = quizChoice?.toLowerCase() === ch.word.toLowerCase();
            let cardCls =
              "bg-white/85 hover:bg-sky-50 border-2 border-white hover:border-sky-300 text-slate-900";
            if (quizChoice) {
              if (isTarget) {
                cardCls = "bg-success-100 border-2 border-success-500 text-success-950 scale-[1.02]";
              } else if (isPicked) {
                cardCls = "bg-danger-100 border-2 border-danger-400 text-danger-900 opacity-90";
              } else {
                cardCls = "bg-white/50 border-2 border-white text-slate-400";
              }
            }
            return (
              <button
                key={ch.word}
                type="button"
                disabled={Boolean(quizChoice)}
                onClick={() => void handleAnswerQuiz(ch.word)}
                className={`rounded-3xl p-5 min-h-[104px] flex flex-col items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer ${cardCls}`}
              >
                {q.mode === "listen_to_word" ? (
                  <>
                    <span className="storybook-font text-3xl font-black">{ch.word}</span>
                    {quizChoice && (
                      <span className="text-xs font-bold opacity-85">{ch.shortMeaningKr}</span>
                    )}
                  </>
                ) : (
                  <span className="text-lg sm:text-xl font-black leading-snug">
                    {ch.meaningKr}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="card-clear-glass rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/80 hover:bg-white text-slate-800 text-xs font-extrabold shadow-xs"
            >
              <ArrowLeft className="w-4 h-4" />
              파닉스 홈으로
            </button>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900">
                Dolch 핵심 사이트워드 도감 ({summary.masteredCount}/{summary.totalSightWords} 마스터)
              </h2>
              <p className="text-xs text-slate-600">
                카드를 누르면 원어민 발음과 뜻, 예문이 바로 들려요. (원서 핵심 22 + Pre-K 40 통합 47개)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={startReviewQuiz}
            className="px-4 py-2.5 rounded-2xl btn-water-glass text-sm font-extrabold inline-flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4" />
            5문제 사이트워드 복습 퀴즈
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { key: "all" as const, label: "전체 47개" },
            { key: "1" as const, label: "Step 1 (12)" },
            { key: "2" as const, label: "Step 2 (12)" },
            { key: "3" as const, label: "Step 3 (12)" },
            { key: "4" as const, label: "Step 4 (11)" },
            { key: "weak" as const, label: "복습 · 연습 필요" }
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setFilterTab(t.key)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold transition ${
                filterTab === t.key
                  ? "btn-water-glass"
                  : "bg-white/65 hover:bg-white text-slate-700 border border-white/80"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {selectedWord && (
        <div className="card-clear-glass rounded-3xl p-5 border-2 border-sky-300/80 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {selectedWord.imageUrl ? (
              <img
                src={selectedWord.imageUrl}
                alt={selectedWord.word}
                className="w-20 h-20 rounded-2xl object-cover border border-white shadow-sm shrink-0 bg-white"
              />
            ) : (
              <div className="w-20 h-20 rounded-2xl surface-water-glass border border-sky-200 flex items-center justify-center shrink-0">
                <span className="storybook-font text-2xl font-black text-sky-900">
                  {selectedWord.badgeText || selectedWord.word}
                </span>
              </div>
            )}
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="storybook-font text-3xl font-black text-slate-900">
                  {selectedWord.word}
                </span>
                <span className="text-lg font-extrabold text-sky-900">
                  {selectedWord.meaningKr}
                </span>
                {selectedWord.isBookCore && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-black">
                    원서 필수
                  </span>
                )}
              </div>
              <p className="text-sm font-bold text-slate-700">{selectedWord.exampleEn}</p>
              <p className="text-xs text-slate-500">{selectedWord.exampleKr}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => speakEnglish(selectedWord.word, 0.78, 1.06)}
              className="px-4 py-2.5 rounded-2xl btn-water-glass text-xs font-extrabold inline-flex items-center gap-1.5"
            >
              <Volume2 className="w-4 h-4" />
              단어 듣기
            </button>
            <button
              type="button"
              onClick={() => speakEnglish(selectedWord.exampleEn, 0.85, 1.04)}
              className="px-4 py-2.5 rounded-2xl bg-white/85 hover:bg-white border border-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <HelpCircle className="w-4 h-4 text-sky-700" />
              예문 듣기
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
        {filteredWords.map((sw) => {
          const info = getMasteryInfo(sw.word);
          const isSelected = selectedWord?.word === sw.word;
          return (
            <button
              key={sw.word}
              type="button"
              onClick={() => {
                setSelectedWord(sw);
                speakEnglish(sw.word, 0.78, 1.06);
              }}
              className={`rounded-2xl p-3.5 text-center flex flex-col items-center justify-between gap-2 transition cursor-pointer shadow-xs ${
                isSelected
                  ? "bg-sky-100/95 border-2 border-sky-500 scale-[1.03]"
                  : "bg-white/75 hover:bg-white border border-white/90 hover:border-sky-300"
              }`}
            >
              <div className="w-full flex items-center justify-between gap-1 text-[10px]">
                <span className="font-black text-slate-500">S{sw.step}</span>
                {sw.isBookCore && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 font-black">
                    필수
                  </span>
                )}
              </div>

              {sw.imageUrl ? (
                <img
                  src={sw.imageUrl}
                  alt={sw.word}
                  className="w-14 h-14 rounded-xl object-cover border border-slate-100 bg-white"
                />
              ) : (
                <div className="w-14 h-14 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center">
                  <span className="storybook-font text-lg font-black text-sky-800">
                    {sw.badgeText || sw.word}
                  </span>
                </div>
              )}

              <div>
                <div className="storybook-font text-xl font-black text-slate-900 leading-tight">
                  {sw.word}
                </div>
                <div className="text-[11px] font-bold text-slate-600 mt-0.5 line-clamp-1">
                  {sw.shortMeaningKr}
                </div>
              </div>

              <span
                className={`w-full py-0.5 px-2 rounded-full border text-[10px] font-extrabold inline-flex items-center justify-center gap-1 ${info.tone}`}
              >
                {info.box >= 2 && <CheckCircle2 className="w-3 h-3" />}
                {info.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
