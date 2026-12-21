import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  RotateCcw,
  Sparkles,
  Volume2,
  XCircle
} from "lucide-react";
import type { PhonicsStepTestResult, StudentPhonicsState, StudentUser } from "../../types";
import {
  getPhonicsBookByStepIdx,
  getPhonicsStep,
  getPhonemesUpToStep,
  getSightWordMeta,
  getSightWordsUpToStep,
  PHONICS_SIGHT_WORDS_47,
  type PhonicsBlendWordSpec,
  type PhonicsPhonemeSpec,
  type PhonicsSightWordSpec
} from "../../data/phonicsKindergarten";
import {
  playSoftTone,
  speakEnglish,
  speakPhonemeSound,
  speakPhonicsTilesBlend,
  stopAllSpeech,
  type PhonicsTileBlendStep
} from "../../utils/speech";

interface PhonicsStepTestPlayerProps {
  studentId: string;
  phonicsState: StudentPhonicsState;
  onTestCompleted: (result: PhonicsStepTestResult) => void;
  onUserUpdated?: (user: StudentUser) => void;
  onOpenBookReader: () => void;
  onOpenGrammarAfterGraduate?: () => void;
  onOpenSightDeck?: () => void;
  onBack: () => void;
  onBackHome: () => void;
}

type TestQuestion =
  | {
      id: string;
      kind: "phoneme_listen";
      target: PhonicsPhonemeSpec;
      choices: PhonicsPhonemeSpec[];
    }
  | {
      id: string;
      kind: "blend_build";
      wordSpec: PhonicsBlendWordSpec;
      bankTiles: string[];
    }
  | {
      id: string;
      kind: "word_listen";
      target: PhonicsBlendWordSpec;
      choices: PhonicsBlendWordSpec[];
    }
  | {
      id: string;
      kind: "sight_listen";
      target: PhonicsSightWordSpec;
      choices: PhonicsSightWordSpec[];
    }
  | {
      id: string;
      kind: "sight_meaning";
      target: PhonicsSightWordSpec;
      choices: PhonicsSightWordSpec[];
    };

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildStepTestQuestions(phonicsState: StudentPhonicsState): TestQuestion[] {
  const step = phonicsState.progress.current_step || 1;
  const bookIdx = phonicsState.progress.current_book_idx || 1;
  const stepSpec = getPhonicsStep(step);
  const curBook = getPhonicsBookByStepIdx(step, bookIdx);

  const weakPhonemeSet = new Set(
    (phonicsState.progress.weak_phonemes || []).map((x) => x.toLowerCase())
  );
  const weakSightSet = new Set(
    (phonicsState.progress.weak_sight_words || []).map((x) => x.toLowerCase())
  );

  // Q1-Q3: Phoneme Sound Recognition (prioritize weak + current step phonemes)
  const stepPhonemes = [...stepSpec.phonemes].sort((a, b) => {
    const aw = weakPhonemeSet.has(a.symbol.toLowerCase()) ? 0 : 1;
    const bw = weakPhonemeSet.has(b.symbol.toLowerCase()) ? 0 : 1;
    return aw - bw;
  });
  const allPhonemesPool = getPhonemesUpToStep(4);
  const chosenPhonemes = stepPhonemes.slice(0, 3);
  const phonemeQuestions: TestQuestion[] = chosenPhonemes.map((target, idx) => {
    const sameStepDistractors = stepSpec.phonemes.filter((p) => p.symbol !== target.symbol);
    const fallbackDistractors = allPhonemesPool.filter((p) => p.symbol !== target.symbol);
    const dist = shuffle(
      sameStepDistractors.length >= 3 ? sameStepDistractors : fallbackDistractors
    ).slice(0, 3);
    return {
      id: `q_ph_${idx}`,
      kind: "phoneme_listen",
      target,
      choices: shuffle([target, ...dist])
    };
  });

  // Q4-Q5: Click-to-Blend CVC/Decodable Words from the current book (2-4 tiles)
  const blendCandidates = (curBook.blend_words || []).filter(
    (b) => Array.isArray(b.tiles) && b.tiles.length >= 2 && b.tiles.length <= 4
  );
  const pickedBlends = shuffle(blendCandidates).slice(0, 2);
  const extraSymbols = stepSpec.phonemes.map((p) => p.symbol.toLowerCase());
  const blendQuestions: TestQuestion[] = pickedBlends.map((wSpec, idx) => {
    const lowerTiles = wSpec.tiles.map((t) => t.toLowerCase());
    const distractors = shuffle(
      extraSymbols.filter((sym) => !lowerTiles.includes(sym))
    ).slice(0, 2);
    return {
      id: `q_blend_${idx}`,
      kind: "blend_build",
      wordSpec: wSpec,
      bankTiles: shuffle([...lowerTiles, ...distractors])
    };
  });

  // Q6: Word Listen & Pick Card from current book
  const wordListenTarget = pickedBlends[0] || blendCandidates[0] || curBook.blend_words[0];
  const wordDist = shuffle(
    (curBook.blend_words || []).filter((w) => w.word !== wordListenTarget.word)
  ).slice(0, 2);
  const wordListenQuestion: TestQuestion = {
    id: "q_word_listen",
    kind: "word_listen",
    target: wordListenTarget,
    choices: shuffle([wordListenTarget, ...wordDist])
  };

  // Q7-Q10: Dolch Sight Words (prioritize weak + Book-Locked Core + Step Sight Words)
  const bookCoreSpecs = stepSpec.bookCoreSightWords
    .map((w) => getSightWordMeta(w))
    .filter(Boolean) as PhonicsSightWordSpec[];
  const stepAllSpecs = getSightWordsUpToStep(step);
  const prioritizedSight = Array.from(
    new Map(
      [
        ...stepAllSpecs.filter((w) => weakSightSet.has(w.word.toLowerCase())),
        ...bookCoreSpecs,
        ...stepAllSpecs.filter((w) => w.step === step),
        ...stepAllSpecs
      ].map((item) => [item.word.toLowerCase(), item])
    ).values()
  );

  const sightTargets = prioritizedSight.slice(0, 4);
  const sightPoolAll =
    stepAllSpecs.length >= 6 ? stepAllSpecs : PHONICS_SIGHT_WORDS_47;

  const sightQuestions: TestQuestion[] = sightTargets.map((target, idx) => {
    const dist = shuffle(
      sightPoolAll.filter((x) => x.word.toLowerCase() !== target.word.toLowerCase())
    ).slice(0, 3);
    return {
      id: `q_sight_${idx}`,
      kind: idx < 2 ? "sight_listen" : "sight_meaning",
      target,
      choices: shuffle([target, ...dist])
    };
  });

  return [
    ...phonemeQuestions,
    ...blendQuestions,
    wordListenQuestion,
    ...sightQuestions
  ];
}

export const PhonicsStepTestPlayer: React.FC<PhonicsStepTestPlayerProps> = ({
  studentId,
  phonicsState,
  onTestCompleted,
  onUserUpdated,
  onOpenBookReader,
  onOpenGrammarAfterGraduate,
  onOpenSightDeck,
  onBack,
  onBackHome
}) => {
  const step = phonicsState.progress.current_step || 1;
  const bookIdx = phonicsState.progress.current_book_idx || 1;
  const stepSpec = getPhonicsStep(step);
  const curBook = getPhonicsBookByStepIdx(step, bookIdx);

  const questions = useMemo(() => buildStepTestQuestions(phonicsState), [
    phonicsState.progress.user_id,
    step,
    bookIdx
  ]);

  const [qIdx, setQIdx] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [blendPickedIndices, setBlendPickedIndices] = useState<number[]>([]);
  const [blendLocked, setBlendLocked] = useState<"idle" | "correct" | "wrong">("idle");
  const [blendAudioStep, setBlendAudioStep] = useState<PhonicsTileBlendStep | null>(null);
  const blendTimersRef = useRef<number[]>([]);

  const clearBlendTimers = useCallback(() => {
    blendTimersRef.current.forEach((id) => window.clearTimeout(id));
    blendTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearBlendTimers();
      stopAllSpeech();
    };
  }, [clearBlendTimers]);

  const [correctCount, setCorrectCount] = useState(0);
  const missedPhonemesRef = useRef<Set<string>>(new Set());
  const cleanPhonemesRef = useRef<Set<string>>(new Set());
  const missedSightRef = useRef<Set<string>>(new Set());
  const cleanSightRef = useRef<Set<string>>(new Set());

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [result, setResult] = useState<PhonicsStepTestResult | null>(null);

  const currentQ = questions[qIdx];

  const playCurrentPromptAudio = (q: TestQuestion | undefined) => {
    if (!q) return;
    if (q.kind === "phoneme_listen") {
      speakPhonemeSound(q.target.symbol);
    } else if (q.kind === "blend_build") {
      speakPhonicsTilesBlend(q.wordSpec.tiles, q.wordSpec.word, (st) => {
        setBlendAudioStep(st.kind === "done" ? null : st);
      });
    } else if (q.kind === "word_listen") {
      speakEnglish(q.target.word, 0.78, 1.06);
    } else {
      speakEnglish(q.target.word, 0.78, 1.06);
    }
  };

  useEffect(() => {
    if (!result && currentQ) {
      const timer = window.setTimeout(() => {
        playCurrentPromptAudio(currentQ);
      }, 240);
      return () => {
        window.clearTimeout(timer);
        setBlendAudioStep(null);
      };
    }
  }, [qIdx, result, currentQ?.id]);

  const advanceOrSubmit = async (nextCorrectTotal: number) => {
    clearBlendTimers();
    setBlendAudioStep(null);
    if (qIdx + 1 < questions.length) {
      setQIdx((prev) => prev + 1);
      setSelectedChoice(null);
      setBlendPickedIndices([]);
      setBlendLocked("idle");
      return;
    }

    setSubmitting(true);
    setSubmitError("");
    try {
      const res = await fetch("/api/phonics/step-test-submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: studentId,
          step,
          bookIdx,
          correctCount: nextCorrectTotal,
          totalCount: questions.length,
          missedPhonemes: Array.from(missedPhonemesRef.current),
          cleanPhonemes: Array.from(cleanPhonemesRef.current).filter(
            (s) => !missedPhonemesRef.current.has(s)
          ),
          missedSightWords: Array.from(missedSightRef.current),
          cleanSightWords: Array.from(cleanSightRef.current).filter(
            (w) => !missedSightRef.current.has(w)
          )
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setSubmitError(data.error || "테스트 결과를 저장하지 못했어요.");
        return;
      }
      const finalRes: PhonicsStepTestResult = {
        outcome: data.outcome,
        passed: Boolean(data.passed),
        scorePct: Number(data.scorePct) || 0,
        testedStep: Number(data.testedStep) || step,
        testedBookIdx: Number(data.testedBookIdx) || bookIdx,
        nextStep: Number(data.nextStep) || step,
        nextBookIdx: Number(data.nextBookIdx) || bookIdx,
        nextBookId: data.nextBookId || null,
        missedPhonemes: Array.isArray(data.missedPhonemes) ? data.missedPhonemes : [],
        missedSightWords: Array.isArray(data.missedSightWords) ? data.missedSightWords : [],
        state: data.state,
        user: data.user
      };
      setResult(finalRes);
      if (finalRes.user && onUserUpdated) {
        onUserUpdated(finalRes.user);
      }
      onTestCompleted(finalRes);
      playSoftTone(finalRes.passed ? 880 : 620, 0.22);
    } catch {
      setSubmitError("네트워크 연결을 확인하고 다시 시도해 주세요.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleChoicePick = (key: string) => {
    if (!currentQ || currentQ.kind === "blend_build" || selectedChoice) return;
    setSelectedChoice(key);

    let ok = false;
    if (currentQ.kind === "phoneme_listen") {
      const sym = currentQ.target.symbol.toLowerCase();
      ok = key.toLowerCase() === sym;
      if (ok) cleanPhonemesRef.current.add(sym);
      else missedPhonemesRef.current.add(sym);
    } else if (currentQ.kind === "word_listen") {
      ok = key.toLowerCase() === currentQ.target.word.toLowerCase();
      const firstSym = currentQ.target.tiles[0]?.toLowerCase();
      if (firstSym) {
        if (ok) cleanPhonemesRef.current.add(firstSym);
        else missedPhonemesRef.current.add(firstSym);
      }
    } else {
      const w = currentQ.target.word;
      ok = key.toLowerCase() === w.toLowerCase();
      if (ok) cleanSightRef.current.add(w);
      else missedSightRef.current.add(w);
    }

    const nextCorrect = correctCount + (ok ? 1 : 0);
    if (ok) setCorrectCount(nextCorrect);
    playSoftTone(ok ? 860 : 320, ok ? 0.16 : 0.22);

    window.setTimeout(() => {
      void advanceOrSubmit(nextCorrect);
    }, 950);
  };

  const handleBlendTileClick = (bankIdx: number) => {
    if (!currentQ || currentQ.kind !== "blend_build" || blendLocked !== "idle") return;
    if (blendPickedIndices.includes(bankIdx)) return;

    setBlendAudioStep(null);
    const tile = currentQ.bankTiles[bankIdx];
    speakPhonemeSound(tile);

    const nextPicked = [...blendPickedIndices, bankIdx];
    setBlendPickedIndices(nextPicked);

    if (nextPicked.length === currentQ.wordSpec.tiles.length) {
      const assembled = nextPicked.map((i) => currentQ.bankTiles[i].toLowerCase());
      const expected = currentQ.wordSpec.tiles.map((t) => t.toLowerCase());
      const ok = assembled.every((v, i) => v === expected[i]);
      setBlendLocked(ok ? "correct" : "wrong");

      for (const t of expected) {
        if (ok) cleanPhonemesRef.current.add(t);
        else missedPhonemesRef.current.add(t);
      }

      const nextCorrect = correctCount + (ok ? 1 : 0);
      if (ok) {
        setCorrectCount(nextCorrect);
        playSoftTone(880, 0.18);
      } else {
        playSoftTone(320, 0.22);
      }

      let advanced = false;
      const advanceNow = () => {
        if (advanced) return;
        advanced = true;
        clearBlendTimers();
        setBlendAudioStep(null);
        void advanceOrSubmit(nextCorrect);
      };

      clearBlendTimers();
      const targetSpec = currentQ.wordSpec;
      const startId = window.setTimeout(() => {
        speakPhonicsTilesBlend(
          targetSpec.tiles,
          targetSpec.word,
          (st) => setBlendAudioStep(st.kind === "done" ? null : st),
          () => {
            blendTimersRef.current.push(window.setTimeout(advanceNow, 450));
          }
        );
      }, 450);
      const fallbackId = window.setTimeout(advanceNow, 5500);
      blendTimersRef.current.push(startId, fallbackId);
    }
  };

  // =========================================================================
  // OUTCOME RESULT SCREEN
  // =========================================================================
  if (result) {
    const nextBook =
      result.nextBookId ? getPhonicsBookByStepIdx(result.nextStep, result.nextBookIdx) : null;
    const isGrad = result.outcome === "graduated_grammar";
    const isEnterSight = result.outcome === "enter_sight_words";
    const isNextStep = result.outcome === "next_step";
    const isSameStepNext = result.outcome === "same_step_next_book";

    return (
      <div className="card-clear-glass rounded-3xl p-6 sm:p-10 max-w-2xl mx-auto text-center space-y-6">
        <div className="relative mx-auto w-32 h-32 rounded-full border-4 border-white shadow-xl bg-sky-50 flex items-center justify-center overflow-hidden">
          <img
            src="/assets/popo-3d.jpg"
            alt="포포"
            className="w-full h-full object-cover"
          />
        </div>

        <div className="space-y-2">
          <span
            className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-black border ${
              result.passed
                ? "bg-success-100 border-success-300 text-success-900"
                : "bg-amber-100 border-amber-300 text-amber-900"
            }`}
          >
            {result.passed ? (
              <>
                <CheckCircle2 className="w-4 h-4" />
                Step {result.testedStep} 테스트 통과! ({result.scorePct}%)
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                잘 도전했어요! ({result.scorePct}% · 80% 이상 통과)
              </>
            )}
          </span>

          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 leading-tight">
            {isGrad && "파닉스 Step 1~4 완전 정복! 이제 문장·문법 탐험이 열렸어요."}
            {isEnterSight && "파닉스 Step 1~4를 모두 마쳤어요. 이제 사이트워드 마스터로 넘어가요."}
            {isNextStep &&
              `축하해요! Step ${result.nextStep}의 첫 번째 책 《${nextBook?.title}》이 열렸어요.`}
            {isSameStepNext &&
              `이번엔 같은 Step ${result.nextStep}의 새 책 《${nextBook?.title}》으로 함께 복습해요.`}
            {result.outcome === "retry_review" &&
              `Step ${result.testedStep} 마지막 책까지 완주했어요. 헷갈린 소리만 한 번 더 익혀볼까요?`}
          </h2>

          <p className="text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
            {isGrad &&
              "알파벳 모든 음가와 필수 사이트워드를 훌륭하게 익혔어요. 이제 BADA 문법 Stage 1 첫 수업을 시작할 준비가 끝났어요."}
            {isEnterSight &&
              "필수 사이트워드 6단계를 모두 통과하면 문장·문법 탐험이 자동으로 열립니다."}
            {isNextStep &&
              `새로운 짝꿍 원서 《${nextBook?.title}(${nextBook?.subtitle_kr})》가 '오늘의 원서'에 자동으로 배정되었어요.`}
            {isSameStepNext &&
              `아직 헷갈린 음가·사이트워드를 내일 놀이에서 다시 챙겨주며 새 이야기 《${nextBook?.title}》로 즐겁게 다져요.`}
            {result.outcome === "retry_review" &&
              "아래에서 헷갈렸던 음가와 사이트워드를 한 번씩 눌러 들어보고 다시 테스트에 도전해 보세요."}
          </p>
        </div>

        {nextBook && !isGrad && !isEnterSight && (
          <div className="rounded-2xl bg-white/80 border border-sky-200 p-4 flex items-center gap-4 text-left max-w-md mx-auto shadow-xs">
            <img
              src={`/assets/phonics-books/${nextBook.id}_cover.webp`}
              alt={nextBook.title}
              className="w-16 h-16 rounded-xl object-cover border border-white shadow-xs shrink-0"
            />
            <div className="min-w-0">
              <div className="text-[11px] font-black text-sky-700">
                자동 배정된 짝꿍 원서 · Step {nextBook.step} Book {nextBook.book_idx}
              </div>
              <div className="storybook-font text-base font-black text-slate-900 truncate">
                {nextBook.title}
              </div>
              <div className="text-xs font-bold text-slate-600 truncate">
                {nextBook.subtitle_kr}
              </div>
            </div>
          </div>
        )}

        {(result.missedPhonemes.length > 0 || result.missedSightWords.length > 0) && (
          <div className="rounded-2xl bg-amber-50/90 border border-amber-200 p-4 space-y-2.5 text-left max-w-lg mx-auto">
            <div className="text-xs font-black text-amber-900">
              포포가 내일 다시 복습해 줄 음가 · 사이트워드 (눌러서 들어보세요!)
            </div>
            <div className="flex flex-wrap gap-2">
              {result.missedPhonemes.map((ph) => (
                <button
                  key={`miss_ph_${ph}`}
                  type="button"
                  onClick={() => speakPhonemeSound(ph)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-amber-300 text-xs font-black text-amber-950 hover:bg-amber-100"
                >
                  <Volume2 className="w-3.5 h-3.5 text-amber-700" />
                  음가 [{ph}]
                </button>
              ))}
              {result.missedSightWords.map((sw) => {
                const meta = getSightWordMeta(sw);
                return (
                  <button
                    key={`miss_sw_${sw}`}
                    type="button"
                    onClick={() => speakEnglish(sw, 0.78, 1.06)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-danger-200 text-xs font-black text-danger-900 hover:bg-danger-50"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-danger-600" />
                    {sw} {meta ? `(${meta.shortMeaningKr})` : ""}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {isGrad && onOpenGrammarAfterGraduate ? (
            <button
              type="button"
              onClick={onOpenGrammarAfterGraduate}
              className="px-6 py-3.5 rounded-2xl btn-water-glass text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              <Award className="w-4 h-4" />
              문장·문법 Stage 1 시작하기
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : isEnterSight ? (
            <button
              type="button"
              onClick={onBack}
              className="px-7 py-3.5 rounded-2xl btn-water-glass text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              사이트워드 학습 시작하기
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenBookReader}
              className="px-6 py-3.5 rounded-2xl btn-water-glass text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              새 짝꿍 원서 펼치기
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          {onOpenSightDeck && result.outcome === "retry_review" && (
            <button
              type="button"
              onClick={onOpenSightDeck}
              className="px-5 py-3.5 rounded-2xl bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 text-sm font-extrabold inline-flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              사이트워드 집중 복습
            </button>
          )}

          <button
            type="button"
            onClick={onBackHome}
            className="px-5 py-3.5 rounded-2xl bg-white/80 hover:bg-white border border-slate-200 text-slate-800 text-sm font-bold"
          >
            학습 맵으로
          </button>
        </div>
      </div>
    );
  }

  if (!currentQ) return null;

  const pctProgress = Math.round((qIdx / questions.length) * 100);

  return (
    <div className="card-clear-glass rounded-3xl p-6 sm:p-8 max-w-3xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/70">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/80 hover:bg-white text-slate-700 text-xs font-extrabold"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          나가기
        </button>

        <div className="text-center">
          <div className="text-[11px] font-black text-sky-800">
            Step {step} Book {bookIdx} 통과 보스 테스트
          </div>
          <div className="text-sm font-black text-slate-900">
            《{curBook.title}》 · {stepSpec.titleKr}
          </div>
        </div>

        <span className="px-3.5 py-1.5 rounded-full bg-sky-100 text-sky-900 text-xs font-black">
          {qIdx + 1} / {questions.length}
        </span>
      </div>

      {/* Progress Bar */}
      <div className="w-full h-3 rounded-full bg-white/70 border border-white overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-sky-400 to-cyan-500 transition-all duration-300"
          style={{ width: `${Math.max(8, pctProgress)}%` }}
        />
      </div>

      {submitError && (
        <div className="rounded-2xl bg-danger-50 border border-danger-200 p-3 text-xs font-bold text-danger-700 flex items-center justify-between">
          <span>{submitError}</span>
          <button
            type="button"
            onClick={() => void advanceOrSubmit(correctCount)}
            className="px-3 py-1 rounded-full bg-danger-600 text-white"
          >
            다시 저장
          </button>
        </div>
      )}

      {/* Question Card */}
      {currentQ.kind === "phoneme_listen" && (
        <div className="space-y-6 text-center">
          <div className="space-y-2">
            <span className="px-3 py-1 rounded-full bg-cyan-100/90 text-cyan-900 text-xs font-black">
              음가 귀 쫑긋 퀴즈
            </span>
            <h3 className="text-xl sm:text-2xl font-black text-slate-900">
              소리를 듣고 알맞은 글자 방울을 눌러 보세요!
            </h3>
            <button
              type="button"
              onClick={() => speakPhonemeSound(currentQ.target.symbol)}
              className="mx-auto w-24 h-24 rounded-full btn-water-glass flex flex-col items-center justify-center gap-1 shadow-lg hover:scale-105 transition"
            >
              <Volume2 className="w-9 h-9 text-sky-900" />
              <span className="text-[11px] font-black text-sky-900">소리 듣기</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {currentQ.choices.map((ch) => {
              const isTarget = ch.symbol === currentQ.target.symbol;
              const isPicked = selectedChoice === ch.symbol;
              let cls =
                "surface-water-glass border-2 border-white hover:scale-105 text-slate-900";
              if (selectedChoice) {
                if (isTarget) {
                  cls = "bg-success-100 border-2 border-success-500 text-success-950 scale-105";
                } else if (isPicked) {
                  cls = "bg-danger-100 border-2 border-danger-400 text-danger-900";
                } else {
                  cls = "bg-white/50 border-2 border-white text-slate-400 opacity-65";
                }
              }
              return (
                <button
                  key={ch.symbol}
                  type="button"
                  disabled={Boolean(selectedChoice) || submitting}
                  onClick={() => handleChoicePick(ch.symbol)}
                  className={`h-32 rounded-3xl flex flex-col items-center justify-center gap-1 shadow-md transition-all cursor-pointer ${cls}`}
                >
                  <span className="storybook-font text-5xl font-black leading-none">
                    {ch.symbol}
                  </span>
                  {selectedChoice && (
                    <span className="text-xs font-extrabold">{ch.soundLabelKr}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {currentQ.kind === "blend_build" && (
        <div className="space-y-6 text-center">
          <div className="space-y-2">
            <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-black">
              음가 자석 합치기
            </span>
            <h3 className="text-xl sm:text-2xl font-black text-slate-900">
              단어 소리를 듣고 글자 자석을 순서대로 눌러 단어를 완성해요!
            </h3>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => playCurrentPromptAudio(currentQ)}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl btn-water-glass text-sm font-extrabold"
              >
                <Volume2 className="w-5 h-5" />
                단어 소리 듣기
              </button>
              <span className="px-4 py-2.5 rounded-2xl bg-white/85 border border-sky-200 text-base font-black text-sky-900">
                뜻: {currentQ.wordSpec.meaningKr}
              </span>
            </div>
          </div>

          {/* Target Slots */}
          <div className="flex items-center justify-center gap-3 py-2">
            {currentQ.wordSpec.tiles.map((_expected, slotIdx) => {
              const bankIdx = blendPickedIndices[slotIdx];
              const letter = bankIdx !== undefined ? currentQ.bankTiles[bankIdx] : "";
              const isAudioActive =
                blendAudioStep?.kind === "word" ||
                (blendAudioStep?.kind === "tile" && blendAudioStep.index === slotIdx);
              let slotCls =
                "bg-white/75 border-2 border-dashed border-sky-300 text-slate-400";
              if (letter) {
                if (blendLocked === "correct") {
                  slotCls = "bg-success-100 border-2 border-success-500 text-success-950 scale-105";
                } else if (blendLocked === "wrong") {
                  slotCls = "bg-danger-100 border-2 border-danger-400 text-danger-900";
                } else {
                  slotCls = "bg-sky-100 border-2 border-sky-500 text-sky-950 shadow-sm";
                }
              }
              return (
                <button
                  key={`slot_${slotIdx}`}
                  type="button"
                  disabled={!letter || blendLocked !== "idle"}
                  onClick={() => {
                    if (blendLocked !== "idle" || bankIdx === undefined) return;
                    setBlendPickedIndices((prev) => prev.filter((_, i) => i !== slotIdx));
                  }}
                  className={`w-20 h-24 rounded-2xl storybook-font text-4xl font-black flex items-center justify-center transition ${slotCls} ${
                    isAudioActive ? "ring-4 ring-amber-300 scale-105" : ""
                  }`}
                >
                  {letter || "?"}
                </button>
              );
            })}
          </div>

          {blendLocked !== "idle" && (
            <div
              className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-black ${
                blendLocked === "correct"
                  ? "bg-success-100 text-success-800"
                  : "bg-danger-100 text-danger-800"
              }`}
            >
              {blendLocked === "correct" ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  완벽해요! &ldquo;{currentQ.wordSpec.word}&rdquo;
                </>
              ) : (
                <>
                  <XCircle className="w-4 h-4" />
                  정답: {currentQ.wordSpec.tiles.join(" + ")} &rarr; {currentQ.wordSpec.word}
                </>
              )}
            </div>
          )}

          {/* Clickable Tile Bank */}
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            {currentQ.bankTiles.map((tile, bIdx) => {
              const used = blendPickedIndices.includes(bIdx);
              return (
                <button
                  key={`bank_${bIdx}_${tile}`}
                  type="button"
                  disabled={used || blendLocked !== "idle" || submitting}
                  onClick={() => handleBlendTileClick(bIdx)}
                  className={`min-w-[74px] h-20 px-4 rounded-2xl storybook-font text-3xl font-black transition shadow-sm ${
                    used
                      ? "bg-slate-200/60 text-slate-400 scale-95 cursor-not-allowed"
                      : "btn-water-glass hover:scale-105 cursor-pointer"
                  }`}
                >
                  {tile}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {currentQ.kind === "word_listen" && (
        <div className="space-y-6 text-center">
          <div className="space-y-2">
            <span className="px-3 py-1 rounded-full bg-sky-100 text-sky-900 text-xs font-black">
              원서 단어 듣고 고르기
            </span>
            <h3 className="text-xl sm:text-2xl font-black text-slate-900">
              소리를 듣고 알맞은 영어 단어를 눌러 보세요!
            </h3>
            <button
              type="button"
              onClick={() => speakEnglish(currentQ.target.word, 0.78, 1.06)}
              className="mx-auto w-24 h-24 rounded-full btn-water-glass flex flex-col items-center justify-center gap-1 shadow-lg hover:scale-105 transition"
            >
              <Volume2 className="w-9 h-9 text-sky-900" />
              <span className="text-[11px] font-black text-sky-900">다시 듣기</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {currentQ.choices.map((ch) => {
              const isTarget = ch.word.toLowerCase() === currentQ.target.word.toLowerCase();
              const isPicked = selectedChoice?.toLowerCase() === ch.word.toLowerCase();
              let cls =
                "bg-white/85 hover:bg-sky-50 border-2 border-white hover:border-sky-300 text-slate-900";
              if (selectedChoice) {
                if (isTarget) cls = "bg-success-100 border-2 border-success-500 text-success-950 scale-105";
                else if (isPicked) cls = "bg-danger-100 border-2 border-danger-400 text-danger-900";
                else cls = "bg-white/50 border-2 border-white text-slate-400";
              }
              return (
                <button
                  key={ch.word}
                  type="button"
                  disabled={Boolean(selectedChoice) || submitting}
                  onClick={() => handleChoicePick(ch.word)}
                  className={`rounded-3xl p-6 min-h-[112px] flex flex-col items-center justify-center gap-1.5 shadow-sm transition cursor-pointer ${cls}`}
                >
                  <span className="storybook-font text-4xl font-black">{ch.word}</span>
                  {selectedChoice && (
                    <span className="text-xs font-extrabold">{ch.meaningKr}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {(currentQ.kind === "sight_listen" || currentQ.kind === "sight_meaning") && (
        <div className="space-y-6 text-center">
          <div className="space-y-2">
            <span className="px-3 py-1 rounded-full bg-success-100 text-success-900 text-xs font-black">
              사이트워드 챌린지
            </span>
            {currentQ.kind === "sight_listen" ? (
              <>
                <h3 className="text-xl sm:text-2xl font-black text-slate-900">
                  소리를 듣고 알맞은 사이트워드 진주를 눌러 보세요!
                </h3>
                <button
                  type="button"
                  onClick={() => speakEnglish(currentQ.target.word, 0.78, 1.06)}
                  className="mx-auto w-24 h-24 rounded-full btn-water-glass flex flex-col items-center justify-center gap-1 shadow-lg hover:scale-105 transition"
                >
                  <Volume2 className="w-9 h-9 text-sky-900" />
                  <span className="text-[11px] font-black text-sky-900">소리 듣기</span>
                </button>
              </>
            ) : (
              <>
                <h3 className="text-xl sm:text-2xl font-black text-slate-900">
                  아래 사이트워드의 뜻을 찾아 눌러 보세요!
                </h3>
                <div className="inline-flex flex-col items-center gap-2 px-8 py-5 rounded-3xl bg-white/90 border-2 border-sky-200 shadow-sm">
                  <span className="storybook-font text-5xl font-black text-slate-900">
                    {currentQ.target.word}
                  </span>
                  <button
                    type="button"
                    onClick={() => speakEnglish(currentQ.target.word, 0.78, 1.06)}
                    className="inline-flex items-center gap-1 px-3.5 py-1 rounded-full bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-extrabold"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    발음 듣기
                  </button>
                </div>
              </>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            {currentQ.choices.map((ch) => {
              const isTarget = ch.word.toLowerCase() === currentQ.target.word.toLowerCase();
              const isPicked = selectedChoice?.toLowerCase() === ch.word.toLowerCase();
              let cls =
                "bg-white/85 hover:bg-sky-50 border-2 border-white hover:border-sky-300 text-slate-900";
              if (selectedChoice) {
                if (isTarget) cls = "bg-success-100 border-2 border-success-500 text-success-950 scale-[1.02]";
                else if (isPicked) cls = "bg-danger-100 border-2 border-danger-400 text-danger-900";
                else cls = "bg-white/50 border-2 border-white text-slate-400";
              }
              return (
                <button
                  key={ch.word}
                  type="button"
                  disabled={Boolean(selectedChoice) || submitting}
                  onClick={() => handleChoicePick(ch.word)}
                  className={`rounded-3xl p-5 min-h-[108px] flex flex-col items-center justify-center gap-1.5 shadow-sm transition cursor-pointer ${cls}`}
                >
                  {currentQ.kind === "sight_listen" ? (
                    <>
                      <span className="storybook-font text-3xl font-black">{ch.word}</span>
                      {selectedChoice && (
                        <span className="text-xs font-extrabold">{ch.shortMeaningKr}</span>
                      )}
                    </>
                  ) : (
                    <span className="text-lg sm:text-xl font-black">{ch.meaningKr}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
