import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  EyeOff,
  RotateCcw,
  Volume2
} from "lucide-react";
import type { VocabTier, VocabUnit, VocabWord } from "../../types";
import { playSoftTone, speakEnglish, stopAllSpeech } from "../../utils/speech";
import { OceanProgressGauge } from "./OceanProgressGauge";
import { PhonicsWordDisplay } from "./PhonicsWordDisplay";

type GradingTierKey = VocabTier | "mid_advanced";

interface GradingTierOption {
  id: GradingTierKey;
  labelKr: string;
  subKr: string;
  comingSoon?: boolean;
}

const GRADING_TIER_OPTIONS: GradingTierOption[] = [
  { id: "elem_800", labelKr: "초등 어휘", subKr: "필수 800" },
  { id: "mid_high", labelKr: "중고등 기본", subKr: "핵심 1,800" },
  { id: "all", labelKr: "혼합", subKr: "초등 + 중고등" },
  { id: "mid_advanced", labelKr: "중등 심화", subKr: "추가 예정", comingSoon: true }
];

type Stage1ByTier = Record<VocabTier, VocabUnit[]>;

export const VocabGradingPage: React.FC = () => {
  const [activeTier, setActiveTier] = useState<VocabTier>("elem_800");
  const [catalog, setCatalog] = useState<Stage1ByTier | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState("");

  const [selectedUnitKey, setSelectedUnitKey] = useState<string | null>(null);
  const [unitMeta, setUnitMeta] = useState<VocabUnit | null>(null);
  const [words, setWords] = useState<VocabWord[]>([]);
  const [loadingUnit, setLoadingUnit] = useState(false);
  const [unitError, setUnitError] = useState("");

  const [wordIdx, setWordIdx] = useState(0);
  const [autoShowMeaning, setAutoShowMeaning] = useState(true);
  const [revealed, setRevealed] = useState(true);
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [showWordList, setShowWordList] = useState(false);
  const [listFilter, setListFilter] = useState<"all" | "unchecked">("all");
  const [unitCompleted, setUnitCompleted] = useState(false);

  const [completedUnitsByTier, setCompletedUnitsByTier] = useState<Record<VocabTier, string[]>>({
    elem_800: [],
    mid_high: [],
    all: []
  });

  const loadCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    setCatalogError("");
    try {
      const res = await fetch("/api/vocab/catalog");
      const data = await res.json();
      if (!res.ok || !data.ok || !data.stage1ByTier) {
        setCatalogError(data.error || "어휘 목록을 불러오지 못했습니다.");
        return;
      }
      setCatalog(data.stage1ByTier as Stage1ByTier);
    } catch {
      setCatalogError("서버와 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
    return () => {
      stopAllSpeech();
    };
  }, [loadCatalog]);

  // Fetch selected alphabet unit words (stateless, public read-only)
  useEffect(() => {
    if (!selectedUnitKey) return;
    let active = true;
    const loadUnit = async () => {
      setLoadingUnit(true);
      setUnitError("");
      setUnitCompleted(false);
      setWordIdx(0);
      setCheckedIds([]);
      setShowWordList(false);
      setListFilter("all");
      try {
        const res = await fetch(
          `/api/vocab/unit?stage=1&tier=${encodeURIComponent(activeTier)}&unitKey=${encodeURIComponent(
            selectedUnitKey
          )}`
        );
        const data = await res.json();
        if (!active) return;
        if (!res.ok || !data.ok) {
          setUnitError(data.error || "단어장을 불러오지 못했습니다.");
          return;
        }
        const loadedWords: VocabWord[] = Array.isArray(data.words) ? data.words : [];
        setUnitMeta(data.unit || null);
        setWords(loadedWords);
        setWordIdx(0);
        setRevealed(autoShowMeaning);
        if (loadedWords[0]) {
          setCheckedIds([loadedWords[0].id]);
          speakEnglish(loadedWords[0].word, 0.85, 1.04);
        }
      } catch {
        if (active) setUnitError("단어를 불러오는 중 오류가 발생했습니다.");
      } finally {
        if (active) setLoadingUnit(false);
      }
    };
    void loadUnit();
    return () => {
      active = false;
    };
  }, [activeTier, selectedUnitKey]);

  const activeWord = words[wordIdx] || words[0];
  const checkedSet = new Set(checkedIds);
  const validCheckedCount = words.filter((w) => checkedSet.has(w.id)).length;
  const uncheckedWords = words.filter((w) => !checkedSet.has(w.id));
  const visibleGridWords = listFilter === "unchecked" ? uncheckedWords : words;

  const markWordChecked = useCallback((wordId: string) => {
    setCheckedIds((prev) => (prev.includes(wordId) ? prev : [...prev, wordId]));
  }, []);

  const markUnitFinished = useCallback(() => {
    if (!selectedUnitKey) return;
    setUnitCompleted(true);
    setCompletedUnitsByTier((prev) => {
      const existing = prev[activeTier] || [];
      if (existing.includes(selectedUnitKey)) return prev;
      return {
        ...prev,
        [activeTier]: [...existing, selectedUnitKey]
      };
    });
    playSoftTone(880, 0.16);
  }, [activeTier, selectedUnitKey]);

  const handleSelectTier = (nextTier: VocabTier) => {
    stopAllSpeech();
    setActiveTier(nextTier);
    setSelectedUnitKey(null);
    setUnitMeta(null);
    setWords([]);
    setUnitCompleted(false);
    setUnitError("");
  };

  const handleReturnToAlphabetList = useCallback(() => {
    stopAllSpeech();
    setSelectedUnitKey(null);
    setUnitMeta(null);
    setWords([]);
    setUnitCompleted(false);
    setUnitError("");
  }, []);

  const handleSelectAlphabet = (unitKey: string) => {
    stopAllSpeech();
    setSelectedUnitKey(unitKey);
  };

  const revealAndSpeakCurrent = useCallback(() => {
    if (!activeWord) return;
    setRevealed(true);
    markWordChecked(activeWord.id);
    speakEnglish(activeWord.word, 0.85, 1.04);
  }, [activeWord, markWordChecked]);

  const goPrev = useCallback(() => {
    if (words.length === 0 || wordIdx <= 0) return;
    const prev = wordIdx - 1;
    setWordIdx(prev);
    setRevealed(autoShowMeaning);
    markWordChecked(words[prev].id);
    speakEnglish(words[prev].word, 0.85, 1.04);
  }, [wordIdx, words, autoShowMeaning, markWordChecked]);

  const goNext = useCallback(() => {
    if (words.length === 0) return;
    if (activeWord) markWordChecked(activeWord.id);
    if (wordIdx + 1 >= words.length) {
      markUnitFinished();
      return;
    }
    const next = wordIdx + 1;
    setWordIdx(next);
    setRevealed(autoShowMeaning);
    markWordChecked(words[next].id);
    speakEnglish(words[next].word, 0.85, 1.04);
  }, [words, activeWord, wordIdx, autoShowMeaning, markWordChecked, markUnitFinished]);

  const jumpToFirstUnchecked = () => {
    const idx = words.findIndex((w) => !checkedSet.has(w.id));
    if (idx >= 0) {
      setWordIdx(idx);
      setRevealed(autoShowMeaning);
      markWordChecked(words[idx].id);
      speakEnglish(words[idx].word, 0.85, 1.04);
    }
  };

  const handleRestartFromFirst = () => {
    if (words.length === 0) return;
    setUnitCompleted(false);
    setWordIdx(0);
    setRevealed(autoShowMeaning);
    setCheckedIds([words[0].id]);
    speakEnglish(words[0].word, 0.85, 1.04);
  };

  useEffect(() => {
    if (!selectedUnitKey || loadingUnit || unitCompleted || !activeWord) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "Space") {
        e.preventDefault();
        revealAndSpeakCurrent();
      } else if (e.code === "ArrowRight") {
        e.preventDefault();
        goNext();
      } else if (e.code === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedUnitKey, loadingUnit, unitCompleted, activeWord, revealAndSpeakCurrent, goNext, goPrev]);

  const tierUnits = catalog?.[activeTier] || [];
  const completedInTier = completedUnitsByTier[activeTier] || [];
  const activeTierMeta = GRADING_TIER_OPTIONS.find((t) => t.id === activeTier);
  const meaningVisible = autoShowMeaning || revealed;

  return (
    <div className="min-h-screen bg-transparent flex flex-col">
      {/* Strictly Isolated Grading Header — ZERO navigation links to student/teacher/storybook features */}
      <header className="bg-[#fbf8f2]/85 backdrop-blur-md border-b border-[#e8dfd1] px-4 md:px-8 py-3 sticky top-0 z-40">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleReturnToAlphabetList}
            className="flex items-center gap-3 text-left cursor-pointer focus:outline-none"
          >
            <img
              src="/assets/popo-3d.jpg"
              alt="BADA English"
              className="w-9 h-9 rounded-full object-cover border-2 border-cyan-300 shadow-xs shrink-0"
            />
            <div>
              <div className="text-sm font-extrabold text-slate-900">BADA 영단어 채점</div>
              <div className="text-[11px] font-semibold text-sky-800">
                오프라인 시험지 확인 · 소리 듣기 전용
              </div>
            </div>
          </button>

          {/* Tier Selection Buttons */}
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="어휘 과정 선택">
            {GRADING_TIER_OPTIONS.map((opt) => {
              const isSelected = activeTier === opt.id;
              if (opt.comingSoon) {
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled
                    title="추후 중등 심화 단어가 추가될 예정입니다"
                    className="px-3 py-1.5 rounded-full text-xs font-bold bg-[#f2ece1]/70 text-slate-400 border border-[#e5dcc9] cursor-not-allowed inline-flex items-center gap-1.5"
                  >
                    <span>{opt.labelKr}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/70 text-slate-500">
                      {opt.subKr}
                    </span>
                  </button>
                );
              }
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleSelectTier(opt.id as VocabTier)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold transition cursor-pointer inline-flex items-center gap-1.5 ${
                    isSelected
                      ? "btn-water-glass shadow-xs"
                      : "bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700"
                  }`}
                >
                  <span>{opt.labelKr}</span>
                  <span
                    className={`text-[10px] font-bold ${
                      isSelected ? "text-slate-700" : "text-slate-500"
                    }`}
                  >
                    {opt.subKr}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 md:px-6 py-5 space-y-5">
        {!selectedUnitKey ? (
          /* View A: Alphabet Selection Grid */
          <div className="space-y-5">
            <div className="pb-4 border-b border-[#e5dcc9] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl md:text-2xl font-extrabold text-slate-900">
                  {activeTierMeta?.labelKr || "초등 어휘"} 알파벳 선택
                </h1>
                <p className="text-xs md:text-sm font-medium text-slate-600 mt-1">
                  시험 본 알파벳을 누르면 단어 시험지 순서대로 소리와 뜻을 들으며 채점할 수 있어요.
                </p>
              </div>

              {completedInTier.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-extrabold text-emerald-800">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    오늘 채점 완료: {completedInTier.join(", ")} ({completedInTier.length}개)
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setCompletedUnitsByTier((prev) => ({ ...prev, [activeTier]: [] }))
                    }
                    className="px-3 py-1.5 rounded-full bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-600 text-[11px] font-bold transition cursor-pointer"
                  >
                    완료 표시 지우기
                  </button>
                </div>
              )}
            </div>

            {loadingCatalog ? (
              <div className="py-16 text-center text-sm font-bold text-slate-500">
                알파벳 목록을 불러오는 중입니다...
              </div>
            ) : catalogError ? (
              <div className="py-12 text-center space-y-3">
                <p className="text-sm font-bold text-rose-700">{catalogError}</p>
                <button
                  type="button"
                  onClick={() => void loadCatalog()}
                  className="px-5 py-2 rounded-full btn-water-glass text-xs font-bold"
                >
                  다시 불러오기
                </button>
              </div>
            ) : tierUnits.length === 0 ? (
              <div className="py-12 text-center text-sm font-semibold text-slate-500">
                등록된 알파벳 단원이 없습니다.
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-7 gap-3">
                {tierUnits.map((u) => {
                  const isDone = completedInTier.includes(u.unit_key);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => handleSelectAlphabet(u.unit_key)}
                      className={`relative rounded-2xl p-4 text-center transition cursor-pointer flex flex-col items-center justify-center gap-1.5 ${
                        isDone
                          ? "bg-emerald-50/75 hover:bg-emerald-50 border-2 border-emerald-300 shadow-xs"
                          : "card-clear-glass hover:bg-white/75 hover:scale-[1.02]"
                      }`}
                    >
                      {isDone && (
                        <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold">
                          <Check className="w-2.5 h-2.5" />
                          완료
                        </span>
                      )}
                      <span className="storybook-font text-3xl md:text-4xl font-black text-slate-900 leading-none">
                        {u.unit_key}
                      </span>
                      <span className="text-xs font-bold text-slate-600">
                        {u.word_count}단어
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* View B: Sequential Audio Grading Study View (Matches Stage1UnitView) */
          <div className="space-y-5">
            {/* Unit Bar: Back to Alphabet List + Unit Title + Instant Meaning Toggle */}
            <div className="pb-3.5 border-b border-[#e5dcc9] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleReturnToAlphabetList}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-800 text-xs font-extrabold transition cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  알파벳 목록
                </button>
                <div>
                  <h2 className="text-lg md:text-xl font-extrabold text-slate-900">
                    {unitMeta?.title_kr || `${selectedUnitKey} 단어 채점`}
                  </h2>
                  <p className="text-xs font-semibold text-slate-600">
                    {activeTierMeta?.labelKr} · 총 {words.length}단어 (시험지 번호순)
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  const nextVal = !autoShowMeaning;
                  setAutoShowMeaning(nextVal);
                  setRevealed(nextVal);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold transition cursor-pointer ${
                  autoShowMeaning
                    ? "btn-water-glass"
                    : "bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700"
                }`}
              >
                {autoShowMeaning ? (
                  <>
                    <Eye className="w-3.5 h-3.5" />
                    뜻 바로 보기
                  </>
                ) : (
                  <>
                    <EyeOff className="w-3.5 h-3.5" />
                    눌러서 뜻 확인
                  </>
                )}
              </button>
            </div>

            {loadingUnit ? (
              <div className="py-16 text-center text-sm font-bold text-slate-500">
                단어와 발음을 불러오는 중입니다...
              </div>
            ) : unitError ? (
              <div className="py-12 text-center space-y-3">
                <p className="text-sm font-bold text-rose-700">{unitError}</p>
                <button
                  type="button"
                  onClick={handleReturnToAlphabetList}
                  className="px-5 py-2 rounded-full btn-water-glass text-xs font-bold"
                >
                  알파벳 목록으로 돌아가기
                </button>
              </div>
            ) : unitCompleted ? (
              /* Unit Complete Gate -> Quickly pick next alphabet or review again */
              <div className="max-w-lg mx-auto card-clear-glass rounded-3xl p-7 md:p-8 text-center space-y-5">
                <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-xl font-extrabold text-slate-900">
                    알파벳 {selectedUnitKey} 채점 완료!
                  </h3>
                  <p className="text-sm font-semibold text-slate-600">
                    총 {words.length}개 단어를 모두 확인했습니다. 다른 알파벳 시험지도 이어서 채점할 수 있어요.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={handleReturnToAlphabetList}
                    className="w-full sm:w-auto px-6 py-3 rounded-2xl btn-water-glass text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    다른 알파벳 선택하기
                  </button>
                  <button
                    type="button"
                    onClick={handleRestartFromFirst}
                    className="w-full sm:w-auto px-5 py-3 rounded-2xl btn-clear-glass text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    1번부터 다시 듣기
                  </button>
                </div>
              </div>
            ) : activeWord ? (
              <div className="space-y-6">
                <div className="max-w-4xl mx-auto flex flex-col md:flex-row items-center md:items-start justify-center gap-6">
                  <OceanProgressGauge
                    seenCount={validCheckedCount}
                    totalCount={words.length}
                    onJumpUnseen={jumpToFirstUnchecked}
                  />

                  <div className="w-full max-w-xl space-y-4">
                    <div className="card-clear-glass rounded-3xl p-6 md:p-8 text-center space-y-5">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                        <span className="px-2.5 py-1 rounded-full bg-white/70 border border-white/90 text-slate-900 font-extrabold">
                          {wordIdx + 1}번 / {words.length}단어
                        </span>
                        <div className="flex items-center gap-1.5">
                          {activeWord.image_url && (
                            <span className="px-2.5 py-0.5 rounded-full bg-white/50 border border-white/80 text-slate-600">
                              {activeWord.is_abstract ? "상황 만화" : "그림 단어"}
                            </span>
                          )}
                          {checkedSet.has(activeWord.id) ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100/70 border border-emerald-300/70 text-emerald-800">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              확인 완료
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded-full bg-white/50 border border-white/80 text-slate-600">
                              미확인
                            </span>
                          )}
                        </div>
                      </div>

                      {activeWord.image_url && (
                        <button
                          type="button"
                          onClick={revealAndSpeakCurrent}
                          className="block mx-auto focus:outline-none cursor-pointer"
                        >
                          <img
                            src={activeWord.image_url}
                            alt={activeWord.word}
                            className="w-44 h-44 sm:w-52 sm:h-52 rounded-2xl object-cover border-2 border-white/85 shadow-md mx-auto bg-white/60"
                          />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={revealAndSpeakCurrent}
                        className="w-full py-2 focus:outline-none cursor-pointer"
                      >
                        <PhonicsWordDisplay word={activeWord.word} mode="initial" size="lg" />
                      </button>

                      <button
                        type="button"
                        onClick={revealAndSpeakCurrent}
                        className={`w-full min-h-[64px] flex items-center justify-center gap-2 rounded-2xl border px-4 py-3 backdrop-blur-md transition cursor-pointer ${
                          meaningVisible
                            ? "bg-white/60 border-white/95 shadow-xs"
                            : "bg-white/35 hover:bg-white/52 border-dashed border-white/85"
                        }`}
                      >
                        {meaningVisible ? (
                          <span className="text-xl font-extrabold text-slate-900">
                            {activeWord.meaning_kr}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-2 text-sm font-extrabold text-slate-800">
                            <Eye className="w-4 h-4 text-slate-700" />
                            눌러서 뜻 확인하기
                          </span>
                        )}
                      </button>

                      <div className="flex items-center justify-center gap-3">
                        <button
                          type="button"
                          onClick={goPrev}
                          disabled={wordIdx <= 0}
                          className="btn-clear-glass inline-flex items-center gap-1 px-4 py-2.5 rounded-2xl text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4" />
                          이전
                        </button>
                        <button
                          type="button"
                          onClick={() => speakEnglish(activeWord.word, 0.85, 1.04)}
                          className="btn-clear-glass inline-flex items-center gap-1.5 px-5 py-2.5 rounded-2xl text-sm font-bold cursor-pointer"
                        >
                          <Volume2 className="w-4 h-4 text-slate-700" />
                          소리 듣기
                        </button>
                        <button
                          type="button"
                          onClick={goNext}
                          className="inline-flex items-center gap-1 px-5 py-2.5 rounded-2xl btn-water-glass text-sm font-bold cursor-pointer"
                        >
                          {wordIdx + 1 >= words.length ? "채점 완료" : "다음"}
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>

                      <p className="text-[11px] font-semibold text-slate-500">
                        단축키: Space 소리 듣기 · ←/→ 이전·다음 단어
                      </p>
                    </div>
                  </div>
                </div>

                {/* Collapsible Whole Word List (Exact Sequential Test Numbering) */}
                <div className="max-w-4xl mx-auto card-clear-glass rounded-2xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowWordList((v) => !v)}
                    className="w-full px-5 py-3.5 flex items-center justify-between text-sm font-extrabold text-slate-800 hover:bg-white/30 transition cursor-pointer"
                  >
                    <span>
                      전체 단어 모아보기 (확인 {validCheckedCount} / {words.length})
                    </span>
                    {showWordList ? (
                      <ChevronUp className="w-4 h-4 text-slate-600" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-600" />
                    )}
                  </button>

                  {showWordList && (
                    <div className="p-4 pt-2 border-t border-white/60 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setListFilter("all")}
                            className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer ${
                              listFilter === "all"
                                ? "btn-clear-glass font-extrabold"
                                : "bg-white/30 hover:bg-white/50 text-slate-700"
                            }`}
                          >
                            전체 ({words.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setListFilter("unchecked")}
                            className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer ${
                              listFilter === "unchecked"
                                ? "btn-clear-glass font-extrabold"
                                : "bg-white/30 hover:bg-white/50 text-slate-700"
                            }`}
                          >
                            미확인 ({uncheckedWords.length})
                          </button>
                        </div>
                        <span className="text-[11px] font-semibold text-slate-600">
                          단어를 누르면 해당 번호로 이동해 발음이 재생됩니다
                        </span>
                      </div>

                      {visibleGridWords.length === 0 ? (
                        <div className="py-6 text-center text-xs font-bold text-emerald-700">
                          모든 단어를 다 확인했어요!
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5">
                          {visibleGridWords.map((w) => {
                            const isChecked = checkedSet.has(w.id);
                            const origIdx = words.findIndex((x) => x.id === w.id);
                            return (
                              <button
                                key={w.id}
                                type="button"
                                onClick={() => {
                                  markWordChecked(w.id);
                                  speakEnglish(w.word, 0.85, 1.04);
                                  if (origIdx >= 0) {
                                    setWordIdx(origIdx);
                                    setRevealed(true);
                                  }
                                }}
                                className={`p-3 rounded-2xl text-left transition cursor-pointer ${
                                  origIdx === wordIdx
                                    ? "bg-white/70 border-2 border-slate-500 backdrop-blur-md shadow-sm"
                                    : isChecked
                                      ? "bg-emerald-50/55 border border-emerald-300/80 backdrop-blur-md"
                                      : "btn-clear-glass"
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1.5">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="text-[11px] font-extrabold text-slate-400 shrink-0">
                                      {origIdx + 1}.
                                    </span>
                                    {w.image_url && (
                                      <img
                                        src={w.image_url}
                                        alt=""
                                        className="w-7 h-7 rounded-lg object-cover border border-white/80 shrink-0"
                                      />
                                    )}
                                    <span className="storybook-font text-base font-extrabold text-slate-900 truncate">
                                      <span className="text-sky-700">{w.word.slice(0, 1)}</span>
                                      {w.word.slice(1)}
                                    </span>
                                  </div>
                                  {isChecked && (
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  )}
                                </div>
                                <div className="text-xs font-semibold truncate mt-0.5">
                                  {autoShowMeaning || isChecked ? (
                                    <span className="text-slate-700">{w.meaning_kr}</span>
                                  ) : (
                                    <span className="text-slate-500">눌러서 뜻 보기</span>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="py-10 text-center text-sm text-slate-500">
                이 알파벳에 등록된 단어가 없습니다.
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
