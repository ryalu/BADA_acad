import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Mic,
  RotateCcw,
  Sparkles,
  Star,
  Volume2,
  XCircle
} from "lucide-react";
import type {
  DailySightWordItem,
  PhonicsStepTestResult,
  StudentPhonicsState,
  StudentUser
} from "../../types";
import {
  getPhonicsBookByStepIdx,
  getPhonicsStep,
  getPhonemesUpToStep,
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
  speakPhonicsBlend
} from "../../utils/speech";
import { PhonicsStepTestPlayer } from "./PhonicsStepTestPlayer";
import { SightWordDeckView } from "./SightWordDeckView";

interface PhonicsKindergartenStudioProps {
  user: StudentUser;
  initialMode?: "daily" | "test" | "sight_deck";
  onUserUpdated?: (user: StudentUser) => void;
  onOpenBookReader: () => void;
  onOpenGrammarTrack?: () => void;
  onBackHome: () => void;
}

type StudioViewMode = "daily" | "test" | "sight_deck";
type DailyBeat =
  | "intro"
  | "phoneme_quiz"
  | "blend_game"
  | "sight_cards"
  | "sight_listen"
  | "sight_meaning"
  | "celebrate";

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const PhonicsKindergartenStudio: React.FC<PhonicsKindergartenStudioProps> = ({
  user,
  initialMode = "daily",
  onUserUpdated,
  onOpenBookReader,
  onOpenGrammarTrack,
  onBackHome
}) => {
  const [phonicsState, setPhonicsState] = useState<StudentPhonicsState | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<StudioViewMode>(initialMode);
  const [practiceAnyway, setPracticeAnyway] = useState(false);

  // Daily interactive beats
  const [beat, setBeat] = useState<DailyBeat>("intro");
  const [activeIntroSym, setActiveIntroSym] = useState<string>("");

  // Beat 1: Phoneme Quiz (4 rounds)
  const [phonemeQuizIdx, setPhonemeQuizIdx] = useState(0);
  const [phonemePicked, setPhonemePicked] = useState<string | null>(null);

  // Beat 2: Word Blending (4 rounds)
  const [blendRoundIdx, setBlendRoundIdx] = useState(0);
  const [blendPickedIndices, setBlendPickedIndices] = useState<number[]>([]);
  const [blendLocked, setBlendLocked] = useState<"idle" | "correct" | "wrong">("idle");

  // Beat 3A: Sight Word Cards (up to 3 words)
  const [cardIdx, setCardIdx] = useState(0);
  const [cardSpeakingStatus, setCardSpeakingStatus] = useState<string>("");
  const [micActive, setMicActive] = useState(false);

  // Beat 3B & 3C: Sight Word Listen & Meaning (4 rounds each)
  const [sightListenIdx, setSightListenIdx] = useState(0);
  const [sightListenPicked, setSightListenPicked] = useState<string | null>(null);
  const [sightMeaningIdx, setSightMeaningIdx] = useState(0);
  const [sightMeaningPicked, setSightMeaningPicked] = useState<string | null>(null);

  // Results collectors
  const phonemeResultsRef = useRef<{ symbol: string; ok: boolean }[]>([]);
  const sightResultsRef = useRef<{ word: string; ok: boolean }[]>([]);
  const [savingSession, setSavingSession] = useState(false);
  const [sessionSavedMsg, setSessionSavedMsg] = useState("");
  const [roundSeed, setRoundSeed] = useState(1);

  useEffect(() => {
    setViewMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    let active = true;
    const loadState = async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/phonics/state?userId=${encodeURIComponent(user.id)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (active && data.ok) {
          const { ok: _ok, ...rest } = data;
          setPhonicsState(rest as StudentPhonicsState);
          const firstSym = getPhonicsStep(rest.progress.current_step).phonemes[0]?.symbol || "s";
          setActiveIntroSym(firstSym);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadState();
    return () => {
      active = false;
    };
  }, [user.id]);

  const currentStep = phonicsState?.progress.current_step || 1;
  const currentBookIdx = phonicsState?.progress.current_book_idx || 1;
  const stepSpec = useMemo(() => getPhonicsStep(currentStep), [currentStep]);
  const curBook = useMemo(
    () => getPhonicsBookByStepIdx(currentStep, currentBookIdx),
    [currentStep, currentBookIdx]
  );

  // Build Beat 1 Rounds (4 rounds)
  const phonemeRounds = useMemo(() => {
    const weakSet = new Set(
      (phonicsState?.progress.weak_phonemes || []).map((p) => p.toLowerCase())
    );
    const ordered = [
      ...stepSpec.phonemes.filter((p) => weakSet.has(p.symbol.toLowerCase())),
      ...shuffle(stepSpec.phonemes.filter((p) => !weakSet.has(p.symbol.toLowerCase())))
    ];
    const targets: PhonicsPhonemeSpec[] = ordered.slice(0, 4);
    const poolAll = getPhonemesUpToStep(4);
    return targets.map((target) => {
      const dist = shuffle(
        (stepSpec.phonemes.length >= 4 ? stepSpec.phonemes : poolAll).filter(
          (x) => x.symbol !== target.symbol
        )
      ).slice(0, 3);
      return { target, choices: shuffle([target, ...dist]) };
    });
  }, [stepSpec, phonicsState?.progress.weak_phonemes, roundSeed]);

  // Build Beat 2 Rounds (4 Blend Words from paired book)
  const blendRounds = useMemo(() => {
    const cleanWords: PhonicsBlendWordSpec[] = (curBook.blend_words || []).filter(
      (bw) => Array.isArray(bw.tiles) && bw.tiles.length >= 2 && bw.tiles.length <= 4
    );
    const chosen = shuffle(cleanWords).slice(0, 4);
    const stepSymbols = stepSpec.phonemes.map((p) => p.symbol.toLowerCase());
    return chosen.map((wSpec) => {
      const lowerTiles = wSpec.tiles.map((t) => t.toLowerCase());
      const distractors = shuffle(stepSymbols.filter((s) => !lowerTiles.includes(s))).slice(0, 2);
      return {
        wordSpec: wSpec,
        bankTiles: shuffle([...lowerTiles, ...distractors])
      };
    });
  }, [curBook, stepSpec, roundSeed]);

  // Build Beat 3 Cards & Quizzes from Leitner Queue
  const sightCards: DailySightWordItem[] = useMemo(() => {
    const q = phonicsState?.dailySightWordQueue || [];
    const priority = q.filter((w) => w.queueRole === "weak" || w.queueRole === "new" || w.queueRole === "review");
    const list = (priority.length > 0 ? priority : q).slice(0, 3);
    if (list.length > 0) return list;
    return getSightWordsUpToStep(currentStep)
      .slice(0, 3)
      .map((w) => ({
        ...w,
        box: 0,
        seen: 0,
        correct: 0,
        wrong: 0,
        streak: 0,
        queueRole: "new" as const
      }));
  }, [phonicsState?.dailySightWordQueue, currentStep, roundSeed]);

  const sightQuizPool = useMemo(() => {
    const q = phonicsState?.dailySightWordQueue || [];
    const stepWords = getSightWordsUpToStep(currentStep);
    const distractorBase = stepWords.length >= 6 ? stepWords : PHONICS_SIGHT_WORDS_47;
    const targets: PhonicsSightWordSpec[] = shuffle(q.length >= 4 ? q : distractorBase).slice(0, 4);

    const listenQs = targets.map((t) => {
      const dist = shuffle(
        distractorBase.filter((x) => x.word.toLowerCase() !== t.word.toLowerCase())
      ).slice(0, 3);
      return { target: t, choices: shuffle([t, ...dist]) };
    });

    const meaningTargets = shuffle(targets.length >= 4 ? targets : distractorBase).slice(0, 4);
    const meaningQs = meaningTargets.map((t) => {
      const dist = shuffle(
        distractorBase.filter((x) => x.word.toLowerCase() !== t.word.toLowerCase())
      ).slice(0, 3);
      return { target: t, choices: shuffle([t, ...dist]) };
    });

    return { listenQs, meaningQs };
  }, [phonicsState?.dailySightWordQueue, currentStep, roundSeed]);

  const resetAndStartDaily = () => {
    phonemeResultsRef.current = [];
    sightResultsRef.current = [];
    setPhonemeQuizIdx(0);
    setPhonemePicked(null);
    setBlendRoundIdx(0);
    setBlendPickedIndices([]);
    setBlendLocked("idle");
    setCardIdx(0);
    setCardSpeakingStatus("");
    setSightListenIdx(0);
    setSightListenPicked(null);
    setSightMeaningIdx(0);
    setSightMeaningPicked(null);
    setSessionSavedMsg("");
    setPracticeAnyway(true);
    setRoundSeed((s) => s + 1);
    setBeat("intro");
  };

  // Auto-play sound cues on round transitions
  useEffect(() => {
    if (viewMode !== "daily") return;
    if (phonicsState?.dailyDoneToday && !practiceAnyway) return;

    const t = window.setTimeout(() => {
      if (beat === "phoneme_quiz" && phonemeRounds[phonemeQuizIdx]) {
        speakPhonemeSound(phonemeRounds[phonemeQuizIdx].target.symbol);
      } else if (beat === "blend_game" && blendRounds[blendRoundIdx]) {
        speakEnglish(blendRounds[blendRoundIdx].wordSpec.word, 0.78, 1.06);
      } else if (beat === "sight_cards" && sightCards[cardIdx]) {
        speakEnglish(sightCards[cardIdx].word, 0.78, 1.06);
      } else if (beat === "sight_listen" && sightQuizPool.listenQs[sightListenIdx]) {
        speakEnglish(sightQuizPool.listenQs[sightListenIdx].target.word, 0.78, 1.06);
      } else if (beat === "sight_meaning" && sightQuizPool.meaningQs[sightMeaningIdx]) {
        speakEnglish(sightQuizPool.meaningQs[sightMeaningIdx].target.word, 0.78, 1.06);
      }
    }, 220);

    return () => window.clearTimeout(t);
  }, [
    viewMode,
    beat,
    phonemeQuizIdx,
    blendRoundIdx,
    cardIdx,
    sightListenIdx,
    sightMeaningIdx,
    practiceAnyway,
    phonicsState?.dailyDoneToday
  ]);

  const finishDailySession = async () => {
    setBeat("celebrate");
    setSavingSession(true);
    try {
      const res = await fetch("/api/phonics/session-complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          phonemeResults: phonemeResultsRef.current,
          sightWordResults: sightResultsRef.current,
          earnedStars: 12
        })
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        if (data.state) setPhonicsState(data.state);
        if (data.user && onUserUpdated) onUserUpdated(data.user);
        setSessionSavedMsg(
          data.alreadyDoneToday
            ? "복습 기록이 누적 복습 상자에 추가로 저장되었어요!"
            : "오늘의 파닉스 + 사이트워드 미션 완료! 별 12개를 받았어요!"
        );
        playSoftTone(880, 0.24);
      }
    } finally {
      setSavingSession(false);
    }
  };

  if (loading || !phonicsState) {
    return (
      <div className="py-12 text-center space-y-3">
        <img
          src="/assets/popo-3d.jpg"
          alt="포포"
          className="w-16 h-16 rounded-full object-cover mx-auto animate-popo-swim border-2 border-cyan-300"
        />
        <p className="text-sm font-bold text-slate-700">포포와 함께할 파닉스 놀이를 준비하고 있어요...</p>
      </div>
    );
  }

  // ===========================================================================
  // TOP HEADER BAR (Always accessible across Daily / Sight Deck / Step Test)
  // ===========================================================================
  const renderTopHeader = () => (
    <div className="card-clear-glass rounded-3xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-3.5 min-w-0">
        <img
          src={`/assets/phonics-books/${curBook.id}_cover.webp`}
          alt={curBook.title}
          className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover border-2 border-white shadow-sm shrink-0 bg-sky-50"
        />
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="px-2.5 py-0.5 rounded-full bg-sky-100 border border-sky-200 text-[11px] font-black text-sky-900">
              Step {currentStep} · Book {currentBookIdx}/3
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-black text-emerald-800">
              사이트워드 {phonicsState.summary.masteredCount}/{phonicsState.summary.totalSightWords} 마스터
            </span>
          </div>
          <h2 className="text-base sm:text-lg font-black text-slate-900 truncate">
            {stepSpec.titleKr} · 《{curBook.title}》
          </h2>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onOpenBookReader}
          className="px-3.5 py-2 rounded-2xl bg-white/85 hover:bg-white border border-sky-200 text-sky-900 text-xs font-extrabold inline-flex items-center gap-1.5 shadow-2xs"
        >
          <BookOpen className="w-3.5 h-3.5 text-sky-700" />
          짝꿍 원서 읽기
        </button>

        <button
          type="button"
          onClick={() => setViewMode(viewMode === "sight_deck" ? "daily" : "sight_deck")}
          className={`px-3.5 py-2 rounded-2xl text-xs font-extrabold inline-flex items-center gap-1.5 transition ${
            viewMode === "sight_deck"
              ? "btn-water-glass"
              : "bg-white/85 hover:bg-white border border-white text-slate-800"
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-600" />
          {viewMode === "sight_deck" ? "오늘의 놀이로" : "사이트워드 도감"}
        </button>

        <button
          type="button"
          onClick={() => setViewMode(viewMode === "test" ? "daily" : "test")}
          className={`px-3.5 py-2 rounded-2xl text-xs font-extrabold inline-flex items-center gap-1.5 transition ${
            viewMode === "test"
              ? "btn-water-glass"
              : "bg-amber-100/95 hover:bg-amber-200 border border-amber-300 text-amber-950"
          }`}
        >
          <Award className="w-3.5 h-3.5 text-amber-700" />
          {viewMode === "test" ? "오늘의 놀이로" : `Step ${currentStep} 통과 테스트`}
        </button>
      </div>
    </div>
  );

  // ===========================================================================
  // SUBVIEW: STEP TEST
  // ===========================================================================
  if (viewMode === "test") {
    return (
      <div className="space-y-5">
        {renderTopHeader()}
        <PhonicsStepTestPlayer
          studentId={user.id}
          phonicsState={phonicsState}
          onUserUpdated={onUserUpdated}
          onOpenBookReader={onOpenBookReader}
          onOpenGrammarAfterGraduate={onOpenGrammarTrack}
          onOpenSightDeck={() => setViewMode("sight_deck")}
          onTestCompleted={(res: PhonicsStepTestResult) => {
            if (res.state) setPhonicsState(res.state);
          }}
          onBack={() => setViewMode("daily")}
          onBackHome={onBackHome}
        />
      </div>
    );
  }

  // ===========================================================================
  // SUBVIEW: SIGHT WORD VAULT (47 WORDS)
  // ===========================================================================
  if (viewMode === "sight_deck") {
    return (
      <div className="space-y-5">
        {renderTopHeader()}
        <SightWordDeckView
          studentId={user.id}
          phonicsState={phonicsState}
          onStateUpdated={setPhonicsState}
          onBack={() => setViewMode("daily")}
        />
      </div>
    );
  }

  // ===========================================================================
  // SUBVIEW: ALREADY DONE TODAY (Gentle Stamp Card + Never Dead-Ends)
  // ===========================================================================
  if (phonicsState.dailyDoneToday && !practiceAnyway) {
    return (
      <div className="space-y-5">
        {renderTopHeader()}
        <div className="card-clear-glass rounded-3xl p-8 max-w-xl mx-auto text-center space-y-5">
          <div className="animate-popo-stamp w-36 h-36 mx-auto rounded-full border-4 border-double border-sky-600 bg-white/85 flex flex-col items-center justify-center gap-1.5 shadow-lg">
            <img
              src="/assets/popo-3d.jpg"
              alt="포포 도장"
              className="w-16 h-16 rounded-full object-cover border-2 border-sky-400"
            />
            <span className="text-sm font-black text-sky-900 leading-none">오늘 파닉스 완료!</span>
            <span className="text-[10px] font-extrabold text-sky-700 tracking-wider">
              STEP {currentStep} · BOOK {currentBookIdx}
            </span>
          </div>

          <div className="space-y-1.5">
            <h3 className="text-xl font-black text-slate-900">
              {user.name} 대원, 오늘 파닉스·사이트워드 탐험을 마쳤어요!
            </h3>
            <p className="text-sm text-slate-600">
              짝꿍 원서 《{curBook.title}》를 읽었나요? 책을 다 읽었다면 Step {currentStep} 통과 테스트에도 도전해 보세요!
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenBookReader}
              className="py-3.5 px-4 rounded-2xl btn-water-glass text-sm font-extrabold inline-flex items-center justify-center gap-2"
            >
              <BookOpen className="w-4 h-4" />
              짝꿍 원서 읽으러 가기
            </button>

            <button
              type="button"
              onClick={() => setViewMode("test")}
              className="py-3.5 px-4 rounded-2xl bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 text-sm font-extrabold inline-flex items-center justify-center gap-2"
            >
              <Award className="w-4 h-4" />
              Step {currentStep} 통과 테스트 도전!
            </button>

            <button
              type="button"
              onClick={() => setViewMode("sight_deck")}
              className="py-3 px-4 rounded-2xl bg-white/85 hover:bg-white border border-slate-200 text-slate-800 text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
            >
              <Sparkles className="w-4 h-4 text-sky-700" />
              사이트워드 도감 ({phonicsState.summary.masteredCount}/{phonicsState.summary.totalSightWords})
            </button>

            <button
              type="button"
              onClick={resetAndStartDaily}
              className="py-3 px-4 rounded-2xl bg-white/85 hover:bg-white border border-slate-200 text-slate-800 text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4 text-emerald-700" />
              파닉스 놀이 한 번 더 연습
            </button>
          </div>

          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 pt-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            학습 맵으로 돌아가기
          </button>
        </div>
      </div>
    );
  }

  // ===========================================================================
  // BEAT 0: INTRODUCE STEP PHONEMES (CLICKABLE SOUND SHOWCASE)
  // ===========================================================================
  if (beat === "intro") {
    const activePhoneme =
      stepSpec.phonemes.find((p) => p.symbol === activeIntroSym) || stepSpec.phonemes[0];

    return (
      <div className="space-y-5">
        {renderTopHeader()}

        <div className="card-clear-glass rounded-3xl p-6 sm:p-8 max-w-4xl mx-auto space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="px-3 py-1 rounded-full bg-cyan-100 text-cyan-900 text-xs font-black">
                1교시 · 오늘의 음가 방울 만나기
              </span>
              <h3 className="text-xl sm:text-2xl font-black text-slate-900 mt-2">
                동그란 글자 방울을 하나씩 눌러 소리를 들어보세요!
              </h3>
            </div>
            <span className="text-xs font-bold text-slate-600">{stepSpec.subtitleKr}</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7 flex flex-wrap justify-center gap-3.5">
              {stepSpec.phonemes.map((ph) => {
                const isSel = activePhoneme?.symbol === ph.symbol;
                return (
                  <button
                    key={ph.symbol}
                    type="button"
                    onClick={() => {
                      setActiveIntroSym(ph.symbol);
                      speakPhonemeSound(ph.symbol);
                    }}
                    className={`w-24 h-24 sm:w-28 sm:h-28 rounded-full flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                      isSel
                        ? "btn-water-glass scale-110 ring-4 ring-sky-200 shadow-lg"
                        : "surface-water-glass hover:scale-105"
                    }`}
                  >
                    <span className="storybook-font text-4xl font-black text-slate-900 leading-none">
                      {ph.symbol}
                    </span>
                    <span className="text-[11px] font-extrabold text-sky-900">
                      {ph.soundLabelKr.split(" ")[0]}
                    </span>
                  </button>
                );
              })}
            </div>

            {activePhoneme && (
              <div className="lg:col-span-5 rounded-3xl bg-white/85 border-2 border-white p-5 space-y-3.5 shadow-sm text-center">
                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-sky-100 text-sky-950">
                  <span className="storybook-font text-2xl font-black">{activePhoneme.symbol}</span>
                  <span className="text-sm font-black">{activePhoneme.soundLabelKr}</span>
                </div>
                <p className="text-sm font-semibold text-slate-700 leading-relaxed">
                  {activePhoneme.mouthTipKr}
                </p>
                <div className="rounded-2xl bg-sky-50/90 border border-sky-100 p-3 flex items-center justify-between gap-2">
                  <div className="text-left">
                    <div className="text-[10px] font-black text-sky-700">대표 단어</div>
                    <div className="storybook-font text-xl font-black text-slate-900">
                      {activePhoneme.exampleWord}{" "}
                      <span className="text-xs font-bold text-slate-600">
                        ({activePhoneme.exampleMeaningKr})
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => speakEnglish(activePhoneme.exampleWord, 0.78, 1.06)}
                    className="px-3 py-2 rounded-xl btn-water-glass text-xs font-extrabold inline-flex items-center gap-1 shrink-0"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    듣기
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/70">
            <p className="text-xs font-bold text-slate-600">
              소리를 다 들어봤나요? 이제 소리 듣고 버블 터뜨리기 놀이를 해볼까요!
            </p>
            <button
              type="button"
              onClick={() => {
                setPhonemeQuizIdx(0);
                setPhonemePicked(null);
                setBeat("phoneme_quiz");
              }}
              className="px-6 py-3.5 rounded-2xl btn-water-glass text-sm font-extrabold inline-flex items-center gap-2"
            >
              음가 버블 톡톡 시작!
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ===========================================================================
  // BEAT 1: PHONEME BUBBLE POP QUIZ
  // ===========================================================================
  if (beat === "phoneme_quiz" && phonemeRounds[phonemeQuizIdx]) {
    const q = phonemeRounds[phonemeQuizIdx];

    const handlePick = (sym: string) => {
      if (phonemePicked) return;
      const ok = sym === q.target.symbol;
      setPhonemePicked(sym);
      phonemeResultsRef.current.push({ symbol: q.target.symbol, ok });
      playSoftTone(ok ? 860 : 320, ok ? 0.16 : 0.22);

      window.setTimeout(() => {
        if (phonemeQuizIdx + 1 < phonemeRounds.length) {
          setPhonemeQuizIdx((i) => i + 1);
          setPhonemePicked(null);
        } else {
          setBlendRoundIdx(0);
          setBlendPickedIndices([]);
          setBlendLocked("idle");
          setBeat("blend_game");
        }
      }, 950);
    };

    return (
      <div className="space-y-5">
        {renderTopHeader()}
        <div className="card-clear-glass rounded-3xl p-6 sm:p-8 max-w-3xl mx-auto text-center space-y-6">
          <div className="flex items-center justify-between">
            <span className="px-3 py-1 rounded-full bg-cyan-100 text-cyan-900 text-xs font-black">
              1교시 · 음가 버블 톡톡
            </span>
            <span className="px-3 py-1 rounded-full bg-white/80 text-sky-900 text-xs font-black">
              {phonemeQuizIdx + 1} / {phonemeRounds.length}
            </span>
          </div>

          <div className="space-y-2">
            <h3 className="text-xl sm:text-2xl font-black text-slate-900">
              어떤 글자의 소리일까요? 동그란 버블을 눌러 보세요!
            </h3>
            <button
              type="button"
              onClick={() => speakPhonemeSound(q.target.symbol)}
              className="mx-auto w-24 h-24 rounded-full btn-water-glass flex flex-col items-center justify-center gap-1 shadow-lg hover:scale-105 transition"
            >
              <Volume2 className="w-9 h-9 text-sky-900" />
              <span className="text-[11px] font-black text-sky-900">다시 듣기</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {q.choices.map((ch) => {
              const isTarget = ch.symbol === q.target.symbol;
              const isPicked = phonemePicked === ch.symbol;
              let cls =
                "surface-water-glass border-2 border-white hover:scale-105 text-slate-900";
              if (phonemePicked) {
                if (isTarget) cls = "bg-emerald-100 border-2 border-emerald-500 text-emerald-950 scale-105";
                else if (isPicked) cls = "bg-rose-100 border-2 border-rose-400 text-rose-900";
                else cls = "bg-white/50 border-2 border-white text-slate-400 opacity-60";
              }
              return (
                <button
                  key={ch.symbol}
                  type="button"
                  disabled={Boolean(phonemePicked)}
                  onClick={() => handlePick(ch.symbol)}
                  className={`h-32 rounded-full flex flex-col items-center justify-center gap-1 shadow-md transition cursor-pointer ${cls}`}
                >
                  <span className="storybook-font text-5xl font-black leading-none">
                    {ch.symbol}
                  </span>
                  {phonemePicked && (
                    <span className="text-xs font-extrabold">{ch.soundLabelKr.split(" ")[0]}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ===========================================================================
  // BEAT 2: CLICK-TO-BLEND MAGNETS (CURRICULUM BOOK WORDS)
  // ===========================================================================
  if (beat === "blend_game" && blendRounds[blendRoundIdx]) {
    const q = blendRounds[blendRoundIdx];

    const handleMagnetClick = (bIdx: number) => {
      if (blendLocked !== "idle") return;
      if (blendPickedIndices.includes(bIdx)) return;

      const tile = q.bankTiles[bIdx];
      speakPhonemeSound(tile);
      const nextPicked = [...blendPickedIndices, bIdx];
      setBlendPickedIndices(nextPicked);

      if (nextPicked.length === q.wordSpec.tiles.length) {
        const assembled = nextPicked.map((i) => q.bankTiles[i].toLowerCase());
        const expected = q.wordSpec.tiles.map((t) => t.toLowerCase());
        const ok = assembled.every((v, i) => v === expected[i]);
        setBlendLocked(ok ? "correct" : "wrong");

        for (const sym of expected) {
          phonemeResultsRef.current.push({ symbol: sym, ok });
        }

        if (ok) {
          playSoftTone(880, 0.18);
          window.setTimeout(() => {
            speakPhonicsBlend(q.wordSpec.onset, q.wordSpec.rime, q.wordSpec.word);
          }, 200);
        } else {
          playSoftTone(320, 0.22);
          window.setTimeout(() => {
            speakPhonicsBlend(q.wordSpec.onset, q.wordSpec.rime, q.wordSpec.word);
          }, 220);
        }

        window.setTimeout(() => {
          if (blendRoundIdx + 1 < blendRounds.length) {
            setBlendRoundIdx((i) => i + 1);
            setBlendPickedIndices([]);
            setBlendLocked("idle");
          } else {
            setCardIdx(0);
            setCardSpeakingStatus("");
            setBeat("sight_cards");
          }
        }, 1500);
      }
    };

    return (
      <div className="space-y-5">
        {renderTopHeader()}
        <div className="card-clear-glass rounded-3xl p-6 sm:p-8 max-w-3xl mx-auto text-center space-y-6">
          <div className="flex items-center justify-between">
            <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-black">
              2교시 · 《{curBook.title}》 음가 자석 합치기
            </span>
            <span className="px-3 py-1 rounded-full bg-white/80 text-sky-900 text-xs font-black">
              {blendRoundIdx + 1} / {blendRounds.length}
            </span>
          </div>

          <div className="space-y-2">
            <h3 className="text-xl sm:text-2xl font-black text-slate-900">
              소리 순서대로 글자 자석을 콕콕 눌러 단어를 만들어요!
            </h3>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => speakEnglish(q.wordSpec.word, 0.78, 1.06)}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl btn-water-glass text-sm font-extrabold"
              >
                <Volume2 className="w-5 h-5" />
                단어 소리 듣기
              </button>
              <span className="px-4 py-2.5 rounded-2xl bg-white/85 border border-sky-200 text-base font-black text-sky-900">
                뜻: {q.wordSpec.meaningKr}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-center gap-3 py-2">
            {q.wordSpec.tiles.map((_exp, sIdx) => {
              const bankIdx = blendPickedIndices[sIdx];
              const letter = bankIdx !== undefined ? q.bankTiles[bankIdx] : "";
              let slotCls = "bg-white/75 border-2 border-dashed border-sky-300 text-slate-400";
              if (letter) {
                if (blendLocked === "correct") {
                  slotCls = "bg-emerald-100 border-2 border-emerald-500 text-emerald-950 scale-105";
                } else if (blendLocked === "wrong") {
                  slotCls = "bg-rose-100 border-2 border-rose-400 text-rose-900";
                } else {
                  slotCls = "bg-sky-100 border-2 border-sky-500 text-sky-950";
                }
              }
              return (
                <button
                  key={`b_slot_${sIdx}`}
                  type="button"
                  disabled={!letter || blendLocked !== "idle"}
                  onClick={() => {
                    if (blendLocked !== "idle" || bankIdx === undefined) return;
                    setBlendPickedIndices((prev) => prev.filter((_, i) => i !== sIdx));
                  }}
                  className={`w-20 h-24 rounded-2xl storybook-font text-4xl font-black flex items-center justify-center transition ${slotCls}`}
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
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-rose-100 text-rose-800"
              }`}
            >
              {blendLocked === "correct" ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  와! &ldquo;{q.wordSpec.word}&rdquo; ({q.wordSpec.meaningKr}) 완성!
                </>
              ) : (
                <>
                  <XCircle className="w-4 h-4" />
                  합치기 힌트: {q.wordSpec.tiles.join(" + ")} &rarr; {q.wordSpec.word}
                </>
              )}
            </div>
          )}

          <div className="flex flex-wrap justify-center gap-3">
            {q.bankTiles.map((tile, bIdx) => {
              const used = blendPickedIndices.includes(bIdx);
              return (
                <button
                  key={`b_tile_${bIdx}_${tile}`}
                  type="button"
                  disabled={used || blendLocked !== "idle"}
                  onClick={() => handleMagnetClick(bIdx)}
                  className={`min-w-[76px] h-20 px-4 rounded-2xl storybook-font text-3xl font-black transition shadow-sm ${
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
      </div>
    );
  }

  // ===========================================================================
  // BEAT 3A: SIGHT WORD LEARN & SPEAK CARDS
  // ===========================================================================
  if (beat === "sight_cards" && sightCards[cardIdx]) {
    const sw = sightCards[cardIdx];

    const handleNextCard = () => {
      if (cardIdx + 1 < sightCards.length) {
        setCardIdx((i) => i + 1);
        setCardSpeakingStatus("");
      } else {
        setSightListenIdx(0);
        setSightListenPicked(null);
        setBeat("sight_listen");
      }
    };

    const handleSpeakCheck = () => {
      const SpeechRec =
        (window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any })
          .SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: any }).webkitSpeechRecognition;

      if (!SpeechRec) {
        setCardSpeakingStatus(`잘 말했어요! "${sw.word}" 기억 완료!`);
        playSoftTone(820, 0.16);
        window.setTimeout(handleNextCard, 700);
        return;
      }

      try {
        setMicActive(true);
        setCardSpeakingStatus(`지금 "${sw.word}"라고 크게 말해 보세요...`);
        const rec = new SpeechRec();
        rec.lang = "en-US";
        rec.interimResults = false;
        let done = false;
        const finish = (msg: string) => {
          if (done) return;
          done = true;
          setMicActive(false);
          setCardSpeakingStatus(msg);
          playSoftTone(860, 0.18);
          window.setTimeout(handleNextCard, 750);
        };
        rec.onresult = (ev: any) => {
          const said = ev?.results?.[0]?.[0]?.transcript || sw.word;
          finish(`들렸어요 ("${said}")! 아주 잘했어요!`);
        };
        rec.onerror = () => finish(`멋진 목소리예요! "${sw.word}" 완료!`);
        rec.onend = () => finish(`좋아요! "${sw.word}" 연습 완료!`);
        rec.start();
        window.setTimeout(() => {
          try {
            rec.stop();
          } catch {
            // ignore
          }
          finish(`"${sw.word}" 말하기 확인 완료!`);
        }, 3500);
      } catch {
        setMicActive(false);
        setCardSpeakingStatus(`잘 말했어요! "${sw.word}" 완료!`);
        window.setTimeout(handleNextCard, 650);
      }
    };

    return (
      <div className="space-y-5">
        {renderTopHeader()}
        <div className="card-clear-glass rounded-3xl p-6 sm:p-8 max-w-2xl mx-auto text-center space-y-6">
          <div className="flex items-center justify-between">
            <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-900 text-xs font-black">
              3교시 · 오늘의 사이트워드 보고·말하기 ({sw.queueRole === "weak" ? "복습 단어" : "핵심 단어"})
            </span>
            <span className="px-3 py-1 rounded-full bg-white/80 text-sky-900 text-xs font-black">
              {cardIdx + 1} / {sightCards.length}
            </span>
          </div>

          <div className="rounded-3xl bg-white/90 border-2 border-white p-6 sm:p-8 shadow-sm space-y-4">
            {sw.imageUrl ? (
              <img
                src={sw.imageUrl}
                alt={sw.word}
                className="w-28 h-28 rounded-2xl object-cover mx-auto border border-sky-100 shadow-xs bg-white"
              />
            ) : (
              <div className="w-24 h-24 rounded-2xl surface-water-glass border border-sky-200 mx-auto flex items-center justify-center">
                <span className="storybook-font text-4xl font-black text-sky-900">
                  {sw.badgeText || sw.word}
                </span>
              </div>
            )}

            <div className="space-y-1">
              <div className="storybook-font text-6xl font-black text-slate-900 leading-none">
                {sw.word}
              </div>
              <div className="text-2xl font-black text-sky-900 pt-1">{sw.meaningKr}</div>
            </div>

            <div className="rounded-2xl bg-sky-50/90 border border-sky-100 px-4 py-3 text-sm">
              <div className="font-bold text-slate-900">{sw.exampleEn}</div>
              <div className="text-xs text-slate-600 mt-0.5">{sw.exampleKr}</div>
            </div>

            <div className="flex flex-wrap justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => speakEnglish(sw.word, 0.78, 1.06)}
                className="px-4 py-2.5 rounded-2xl btn-water-glass text-xs font-extrabold inline-flex items-center gap-1.5"
              >
                <Volume2 className="w-4 h-4" />
                단어 소리 듣기
              </button>
              <button
                type="button"
                onClick={() => speakEnglish(sw.exampleEn, 0.85, 1.04)}
                className="px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-extrabold inline-flex items-center gap-1.5"
              >
                <Volume2 className="w-4 h-4 text-sky-700" />
                문장 함께 듣기
              </button>
            </div>
          </div>

          {cardSpeakingStatus && (
            <div className="px-4 py-2 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-black text-emerald-800 inline-block">
              {cardSpeakingStatus}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={micActive}
              onClick={handleSpeakCheck}
              className="px-5 py-3.5 rounded-2xl bg-white/90 hover:bg-white border-2 border-sky-300 text-sky-900 text-sm font-extrabold inline-flex items-center gap-2 shadow-xs"
            >
              <Mic className="w-4 h-4 text-sky-700" />
              {micActive ? "목소리 듣는 중..." : "마이크로 따라 말하기"}
            </button>

            <button
              type="button"
              disabled={micActive}
              onClick={() => {
                playSoftTone(820, 0.14);
                handleNextCard();
              }}
              className="px-6 py-3.5 rounded-2xl btn-water-glass text-sm font-extrabold inline-flex items-center gap-2"
            >
              보고 크게 말했어요!
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ===========================================================================
  // BEAT 3B: LISTEN & FIND PEARL (SIGHT WORDS)
  // ===========================================================================
  if (beat === "sight_listen" && sightQuizPool.listenQs[sightListenIdx]) {
    const q = sightQuizPool.listenQs[sightListenIdx];

    const handlePick = (w: string) => {
      if (sightListenPicked) return;
      const ok = w.toLowerCase() === q.target.word.toLowerCase();
      setSightListenPicked(w);
      sightResultsRef.current.push({ word: q.target.word, ok });
      playSoftTone(ok ? 860 : 320, ok ? 0.16 : 0.22);

      window.setTimeout(() => {
        if (sightListenIdx + 1 < sightQuizPool.listenQs.length) {
          setSightListenIdx((i) => i + 1);
          setSightListenPicked(null);
        } else {
          setSightMeaningIdx(0);
          setSightMeaningPicked(null);
          setBeat("sight_meaning");
        }
      }, 950);
    };

    return (
      <div className="space-y-5">
        {renderTopHeader()}
        <div className="card-clear-glass rounded-3xl p-6 sm:p-8 max-w-2xl mx-auto text-center space-y-6">
          <div className="flex items-center justify-between">
            <span className="px-3 py-1 rounded-full bg-sky-100 text-sky-900 text-xs font-black">
              3교시 · 소리 듣고 사이트워드 진주 찾기
            </span>
            <span className="px-3 py-1 rounded-full bg-white/80 text-sky-900 text-xs font-black">
              {sightListenIdx + 1} / {sightQuizPool.listenQs.length}
            </span>
          </div>

          <div className="space-y-2">
            <h3 className="text-xl sm:text-2xl font-black text-slate-900">
              소리를 듣고 알맞은 사이트워드를 눌러 보세요!
            </h3>
            <button
              type="button"
              onClick={() => speakEnglish(q.target.word, 0.78, 1.06)}
              className="mx-auto w-24 h-24 rounded-full btn-water-glass flex flex-col items-center justify-center gap-1 shadow-lg hover:scale-105 transition"
            >
              <Volume2 className="w-9 h-9 text-sky-900" />
              <span className="text-[11px] font-black text-sky-900">다시 듣기</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4">
            {q.choices.map((ch) => {
              const isTarget = ch.word.toLowerCase() === q.target.word.toLowerCase();
              const isPicked = sightListenPicked?.toLowerCase() === ch.word.toLowerCase();
              let cls =
                "bg-white/85 hover:bg-sky-50 border-2 border-white hover:border-sky-300 text-slate-900";
              if (sightListenPicked) {
                if (isTarget) cls = "bg-emerald-100 border-2 border-emerald-500 text-emerald-950 scale-[1.03]";
                else if (isPicked) cls = "bg-rose-100 border-2 border-rose-400 text-rose-900";
                else cls = "bg-white/50 border-2 border-white text-slate-400";
              }
              return (
                <button
                  key={ch.word}
                  type="button"
                  disabled={Boolean(sightListenPicked)}
                  onClick={() => handlePick(ch.word)}
                  className={`rounded-3xl p-5 min-h-[112px] flex flex-col items-center justify-center gap-1 shadow-sm transition cursor-pointer ${cls}`}
                >
                  <span className="storybook-font text-4xl font-black">{ch.word}</span>
                  {sightListenPicked && (
                    <span className="text-xs font-extrabold">{ch.shortMeaningKr}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ===========================================================================
  // BEAT 3C: SEE WORD & MATCH MEANING (SIGHT WORDS)
  // ===========================================================================
  if (beat === "sight_meaning" && sightQuizPool.meaningQs[sightMeaningIdx]) {
    const q = sightQuizPool.meaningQs[sightMeaningIdx];

    const handlePick = (w: string) => {
      if (sightMeaningPicked) return;
      const ok = w.toLowerCase() === q.target.word.toLowerCase();
      setSightMeaningPicked(w);
      sightResultsRef.current.push({ word: q.target.word, ok });
      playSoftTone(ok ? 860 : 320, ok ? 0.16 : 0.22);

      window.setTimeout(() => {
        if (sightMeaningIdx + 1 < sightQuizPool.meaningQs.length) {
          setSightMeaningIdx((i) => i + 1);
          setSightMeaningPicked(null);
        } else {
          void finishDailySession();
        }
      }, 950);
    };

    return (
      <div className="space-y-5">
        {renderTopHeader()}
        <div className="card-clear-glass rounded-3xl p-6 sm:p-8 max-w-2xl mx-auto text-center space-y-6">
          <div className="flex items-center justify-between">
            <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-900 text-xs font-black">
              3교시 · 사이트워드 뜻 찾기 퀴즈
            </span>
            <span className="px-3 py-1 rounded-full bg-white/80 text-sky-900 text-xs font-black">
              {sightMeaningIdx + 1} / {sightQuizPool.meaningQs.length}
            </span>
          </div>

          <div className="space-y-2">
            <h3 className="text-xl sm:text-2xl font-black text-slate-900">
              아래 단어를 보고 알맞은 뜻을 눌러 보세요!
            </h3>
            <div className="inline-flex flex-col items-center gap-2 px-8 py-5 rounded-3xl bg-white/90 border-2 border-sky-200 shadow-sm">
              <span className="storybook-font text-5xl font-black text-slate-900">
                {q.target.word}
              </span>
              <button
                type="button"
                onClick={() => speakEnglish(q.target.word, 0.78, 1.06)}
                className="inline-flex items-center gap-1 px-3.5 py-1 rounded-full bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-extrabold"
              >
                <Volume2 className="w-3.5 h-3.5" />
                발음 듣기
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            {q.choices.map((ch) => {
              const isTarget = ch.word.toLowerCase() === q.target.word.toLowerCase();
              const isPicked = sightMeaningPicked?.toLowerCase() === ch.word.toLowerCase();
              let cls =
                "bg-white/85 hover:bg-sky-50 border-2 border-white hover:border-sky-300 text-slate-900";
              if (sightMeaningPicked) {
                if (isTarget) cls = "bg-emerald-100 border-2 border-emerald-500 text-emerald-950 scale-[1.03]";
                else if (isPicked) cls = "bg-rose-100 border-2 border-rose-400 text-rose-900";
                else cls = "bg-white/50 border-2 border-white text-slate-400";
              }
              return (
                <button
                  key={ch.word}
                  type="button"
                  disabled={Boolean(sightMeaningPicked)}
                  onClick={() => handlePick(ch.word)}
                  className={`rounded-3xl p-5 min-h-[108px] flex flex-col items-center justify-center gap-1 shadow-sm transition cursor-pointer ${cls}`}
                >
                  <span className="text-lg sm:text-xl font-black">{ch.meaningKr}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ===========================================================================
  // BEAT 4: DAILY CELEBRATION
  // ===========================================================================
  return (
    <div className="space-y-5">
      {renderTopHeader()}
      <div className="card-clear-glass rounded-3xl p-8 max-w-xl mx-auto text-center space-y-6">
        <div className="relative mx-auto w-28 h-28 rounded-full border-4 border-white shadow-xl overflow-hidden bg-sky-50">
          <img src="/assets/popo-3d.jpg" alt="포포" className="w-full h-full object-cover" />
        </div>

        <div className="space-y-2">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-amber-100 border border-amber-300 text-amber-950 text-xs font-black">
            <Star className="w-4 h-4 text-amber-600" />
            별 12개 획득!
          </span>
          <h3 className="text-2xl font-black text-slate-900">
            참 잘했어요, {user.name} 대원!
          </h3>
          <p className="text-sm text-slate-600">
            {savingSession
              ? "오늘 학습한 음가와 사이트워드 기록을 저장하고 있어요..."
              : sessionSavedMsg || "오늘의 파닉스·사이트워드 놀이를 완료했어요!"}
          </p>
        </div>

        <div className="rounded-2xl bg-white/80 border border-sky-200 p-4 flex items-center gap-4 text-left">
          <img
            src={`/assets/phonics-books/${curBook.id}_cover.webp`}
            alt={curBook.title}
            className="w-16 h-16 rounded-xl object-cover border border-white shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-black text-sky-800">
              짝꿍 원서 · Step {currentStep} Book {currentBookIdx}
            </div>
            <div className="storybook-font text-base font-black text-slate-900 truncate">
              {curBook.title}
            </div>
            <div className="text-xs text-slate-600">
              방금 배운 소리가 책 속에 나와요! 펼쳐서 읽어볼까요?
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onOpenBookReader}
            className="py-3.5 px-4 rounded-2xl btn-water-glass text-sm font-extrabold inline-flex items-center justify-center gap-2"
          >
            <BookOpen className="w-4 h-4" />
            짝꿍 원서 읽으러 가기
          </button>

          <button
            type="button"
            onClick={() => setViewMode("test")}
            className="py-3.5 px-4 rounded-2xl bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 text-sm font-extrabold inline-flex items-center justify-center gap-2"
          >
            <Award className="w-4 h-4" />
            Step {currentStep} 통과 테스트 도전!
          </button>
        </div>

        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          학습 맵으로 돌아가기
        </button>
      </div>
    </div>
  );
};
