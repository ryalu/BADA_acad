import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  EyeOff,
  RotateCcw,
  Volume2
} from "lucide-react";
import type {
  ExtendedVocabTier,
  SpecialVocabCategory,
  SpecialVocabDeck,
  SpecialVocabDeckMeta,
  SpecialVocabFormItem,
  SpecialVocabWordItem,
  VocabTier,
  VocabUnit,
  VocabWord
} from "../../types";
import { playSoftTone, speakEnglish, stopAllSpeech } from "../../utils/speech";
import { OceanProgressGauge } from "./OceanProgressGauge";
import { PhonicsWordDisplay } from "./PhonicsWordDisplay";

type GradingTabKey = ExtendedVocabTier | "essential_forms";

interface GradingTabOption {
  id: GradingTabKey;
  labelKr: string;
  subKr: string;
}

const GRADING_TAB_OPTIONS: GradingTabOption[] = [
  { id: "elem_800", labelKr: "초등 어휘", subKr: "필수 800" },
  { id: "mid_high", labelKr: "중고등 기본", subKr: "핵심 1,800" },
  { id: "all", labelKr: "혼합", subKr: "초등 + 중고등" },
  { id: "mid_advanced", labelKr: "중등 심화", subKr: "DAY 01–40" },
  { id: "essential_forms", labelKr: "필수 변화·기초", subKr: "동사·대명사·비교·달/숫자" }
];

type Stage1ByTier = Record<ExtendedVocabTier, VocabUnit[]>;

function isFormItem(it: SpecialVocabFormItem | SpecialVocabWordItem): it is SpecialVocabFormItem {
  return Array.isArray((it as SpecialVocabFormItem).forms);
}

function getPromptSpeech(item: SpecialVocabFormItem): string {
  const firstCell = item.cell_tts?.[0] ?? item.forms?.[0] ?? item.prompt;
  return String(firstCell || "").trim() || item.tts_text;
}

function normalizeSpecialWordsToVocabWords(
  deckId: string,
  items: SpecialVocabWordItem[]
): VocabWord[] {
  return items.map((it) => ({
    id: it.id,
    word: it.word,
    display_word: it.display_word || it.word,
    meaning_kr: it.meaning_kr,
    tts_text: it.tts_text || it.word,
    initial_letter: (it.word.match(/[a-zA-Z]/)?.[0] || "A").toUpperCase(),
    is_elem_800: false,
    is_mid_high: false,
    elem_no: null,
    mh_no: null,
    elem_unit_key: deckId,
    mh_unit_key: null,
    image_url: null,
    is_abstract: false,
    phonics_spans: [],
    phonics_unit_ids: []
  }));
}

function responsivePhraseClass(word: string): string {
  const len = word.length;
  if (len >= 22) return "text-xl sm:text-3xl md:text-4xl";
  if (len >= 13) return "text-2xl sm:text-4xl md:text-5xl";
  return "text-3xl sm:text-5xl md:text-6xl";
}

const STORAGE_VOCAB_CHECK_ACADEMY_CODE = "bada_vocab_check_academy_code";

function readInitialVocabAcademyCode(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const paramCode = (params.get("code") || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (paramCode) {
      window.localStorage.setItem(STORAGE_VOCAB_CHECK_ACADEMY_CODE, paramCode);
      return paramCode;
    }
    return window.localStorage.getItem(STORAGE_VOCAB_CHECK_ACADEMY_CODE) || "";
  } catch {
    return "";
  }
}

export const VocabGradingPage: React.FC = () => {
  const [appliedAcademyCode, setAppliedAcademyCode] = useState<string>(() => readInitialVocabAcademyCode());
  const [codeInput, setCodeInput] = useState<string>(() => readInitialVocabAcademyCode());
  const [academyValid, setAcademyValid] = useState<boolean | null>(null);
  const [academyName, setAcademyName] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<GradingTabKey>("elem_800");
  const [catalog, setCatalog] = useState<Stage1ByTier | null>(null);
  const [specialCategories, setSpecialCategories] = useState<SpecialVocabCategory[]>([]);
  const [specialDecks, setSpecialDecks] = useState<SpecialVocabDeckMeta[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState("");

  // Selected unit (either alphabet/DAY key OR special deck ID)
  const [selectedUnitKey, setSelectedUnitKey] = useState<string | null>(null);
  const [selectedSpecialDeckId, setSelectedSpecialDeckId] = useState<string | null>(null);

  const [unitMeta, setUnitMeta] = useState<VocabUnit | null>(null);
  const [words, setWords] = useState<VocabWord[]>([]);
  const [formDeck, setFormDeck] = useState<SpecialVocabDeck | null>(null);
  const [loadingUnit, setLoadingUnit] = useState(false);
  const [unitError, setUnitError] = useState("");

  const [itemIdx, setItemIdx] = useState(0);
  const [autoShowAnswer, setAutoShowAnswer] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [showFullList, setShowFullList] = useState(false);
  const [unitCompleted, setUnitCompleted] = useState(false);

  const loadCatalog = useCallback(async (overrideCode?: string) => {
    const codeToUse = (overrideCode !== undefined ? overrideCode : appliedAcademyCode).trim().toUpperCase();
    setLoadingCatalog(true);
    setCatalogError("");
    try {
      const qs = codeToUse ? `?academyCode=${encodeURIComponent(codeToUse)}` : "";
      const res = await fetch(`/api/vocab/catalog${qs}`);
      const data = await res.json();
      if (!res.ok || !data.ok || !data.stage1ByTier) {
        setCatalogError(data.error || "어휘 목록을 불러오지 못했습니다.");
        return;
      }
      const nextCatalog = data.stage1ByTier as Stage1ByTier;
      const nextCats = Array.isArray(data.specialCategories) ? data.specialCategories : [];
      const nextDecks = Array.isArray(data.specialDecks) ? data.specialDecks : [];
      setCatalog(nextCatalog);
      setSpecialCategories(nextCats);
      setSpecialDecks(nextDecks);
      setAcademyValid(typeof data.academyValid === "boolean" ? data.academyValid : null);
      setAcademyName(typeof data.academyName === "string" ? data.academyName : null);

      const hasCurrent =
        activeTab === "essential_forms"
          ? nextDecks.length > 0
          : (nextCatalog[activeTab] || []).length > 0;
      if (!hasCurrent) {
        const order: GradingTabKey[] = ["elem_800", "mid_high", "all", "mid_advanced", "essential_forms"];
        const firstNonEmpty = order.find((k) =>
          k === "essential_forms" ? nextDecks.length > 0 : (nextCatalog[k] || []).length > 0
        );
        if (firstNonEmpty) setActiveTab(firstNonEmpty);
      }
    } catch {
      setCatalogError("서버와 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setLoadingCatalog(false);
    }
  }, [appliedAcademyCode, activeTab]);

  useEffect(() => {
    void loadCatalog();
    return () => {
      stopAllSpeech();
    };
  }, [loadCatalog]);

  const handleApplyAcademyCode = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = codeInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    try {
      if (clean) {
        window.localStorage.setItem(STORAGE_VOCAB_CHECK_ACADEMY_CODE, clean);
      } else {
        window.localStorage.removeItem(STORAGE_VOCAB_CHECK_ACADEMY_CODE);
      }
    } catch {
      // ignore storage errors
    }
    setCodeInput(clean);
    setSelectedUnitKey(null);
    setSelectedSpecialDeckId(null);
    setAppliedAcademyCode(clean);
  };

  const handleResetAcademyCode = () => {
    try {
      window.localStorage.removeItem(STORAGE_VOCAB_CHECK_ACADEMY_CODE);
    } catch {
      // ignore
    }
    setCodeInput("");
    setAcademyValid(null);
    setAcademyName(null);
    setSelectedUnitKey(null);
    setSelectedSpecialDeckId(null);
    setAppliedAcademyCode("");
  };

  // Fetch selected alphabet / DAY unit (for elem_800, mid_high, all, mid_advanced)
  useEffect(() => {
    if (!selectedUnitKey || activeTab === "essential_forms") return;
    let active = true;
    const loadUnit = async () => {
      setLoadingUnit(true);
      setUnitError("");
      setUnitCompleted(false);
      setFormDeck(null);
      setItemIdx(0);
      setShowFullList(false);
      try {
        const codeQs = appliedAcademyCode
          ? `&academyCode=${encodeURIComponent(appliedAcademyCode)}`
          : "";
        const res = await fetch(
          `/api/vocab/unit?stage=1&tier=${encodeURIComponent(activeTab)}&unitKey=${encodeURIComponent(
            selectedUnitKey
          )}${codeQs}`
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
        setItemIdx(0);
        setRevealed(autoShowAnswer);
        if (loadedWords[0]) {
          speakEnglish(loadedWords[0].tts_text || loadedWords[0].word, 0.85, 1.04);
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
  }, [activeTab, selectedUnitKey, appliedAcademyCode]);

  // Fetch selected special deck (for essential_forms)
  useEffect(() => {
    if (!selectedSpecialDeckId || activeTab !== "essential_forms") return;
    let active = true;
    const loadDeck = async () => {
      setLoadingUnit(true);
      setUnitError("");
      setUnitCompleted(false);
      setUnitMeta(null);
      setWords([]);
      setFormDeck(null);
      setItemIdx(0);
      setShowFullList(false);
      try {
        const codeQs = appliedAcademyCode
          ? `&academyCode=${encodeURIComponent(appliedAcademyCode)}`
          : "";
        const res = await fetch(
          `/api/vocab/special-deck?deckId=${encodeURIComponent(selectedSpecialDeckId)}${codeQs}`
        );
        const data = await res.json();
        if (!active) return;
        if (!res.ok || !data.ok || !data.deck) {
          setUnitError(data.error || "단원을 불러오지 못했습니다.");
          return;
        }
        const deck = data.deck as SpecialVocabDeck;
        setItemIdx(0);
        setRevealed(autoShowAnswer);

        if (deck.kind === "word_list") {
          const wordItems = (deck.items || []) as SpecialVocabWordItem[];
          const converted = normalizeSpecialWordsToVocabWords(deck.id, wordItems);
          setFormDeck(null);
          setWords(converted);
          setUnitMeta({
            id: deck.id,
            tier: "essential_forms",
            stage: 1,
            unit_key: deck.short_label_kr,
            title_kr: deck.title_kr,
            rule_summary_kr: "",
            word_count: converted.length,
            sort_order: 1
          });
          if (converted[0]) {
            speakEnglish(converted[0].tts_text || converted[0].word, 0.85, 1.04);
          }
        } else {
          setWords([]);
          setFormDeck(deck);
          const firstItem = (deck.items || []).find(isFormItem);
          if (firstItem) {
            const spoken = autoShowAnswer ? firstItem.tts_text : getPromptSpeech(firstItem);
            speakEnglish(spoken, 0.85, 1.04);
          }
        }
      } catch {
        if (active) setUnitError("단원을 불러오는 중 오류가 발생했습니다.");
      } finally {
        if (active) setLoadingUnit(false);
      }
    };
    void loadDeck();
    return () => {
      active = false;
    };
  }, [activeTab, selectedSpecialDeckId, appliedAcademyCode]);

  const formItems: SpecialVocabFormItem[] = useMemo(() => {
    if (!formDeck || formDeck.kind !== "forms") return [];
    return (formDeck.items || []).filter(isFormItem);
  }, [formDeck]);

  const isFormsMode = Boolean(formDeck && formDeck.kind === "forms");
  const isDetailOpen = Boolean(selectedUnitKey || selectedSpecialDeckId);
  const totalCount = isFormsMode ? formItems.length : words.length;
  const activeWord = !isFormsMode ? words[itemIdx] || words[0] : undefined;
  const activeFormItem = isFormsMode ? formItems[itemIdx] || formItems[0] : undefined;

  const clearSelectionState = useCallback(() => {
    stopAllSpeech();
    setSelectedUnitKey(null);
    setSelectedSpecialDeckId(null);
    setUnitMeta(null);
    setWords([]);
    setFormDeck(null);
    setUnitCompleted(false);
    setUnitError("");
  }, []);

  const handleSelectTab = (nextTab: GradingTabKey) => {
    clearSelectionState();
    setActiveTab(nextTab);
  };

  const handleSelectUnit = (unitKey: string) => {
    stopAllSpeech();
    setSelectedSpecialDeckId(null);
    setSelectedUnitKey(unitKey);
  };

  const handleSelectSpecialDeck = (deckId: string) => {
    stopAllSpeech();
    setSelectedUnitKey(null);
    setSelectedSpecialDeckId(deckId);
  };

  const revealAndSpeakCurrent = useCallback(() => {
    if (isFormsMode && activeFormItem) {
      setRevealed(true);
      speakEnglish(activeFormItem.tts_text, 0.85, 1.04);
      return;
    }
    if (activeWord) {
      setRevealed(true);
      speakEnglish(activeWord.tts_text || activeWord.word, 0.85, 1.04);
    }
  }, [isFormsMode, activeFormItem, activeWord]);

  const speakAtIndex = useCallback(
    (idx: number, forceReveal = false) => {
      const shouldShowFull = forceReveal || autoShowAnswer;
      if (isFormsMode) {
        const target = formItems[idx];
        if (!target) return;
        const spoken = shouldShowFull ? target.tts_text : getPromptSpeech(target);
        speakEnglish(spoken, 0.85, 1.04);
      } else {
        const target = words[idx];
        if (!target) return;
        speakEnglish(target.tts_text || target.word, 0.85, 1.04);
      }
    },
    [isFormsMode, formItems, words, autoShowAnswer]
  );

  const goPrev = useCallback(() => {
    if (totalCount === 0 || itemIdx <= 0) return;
    const prev = itemIdx - 1;
    setItemIdx(prev);
    setRevealed(autoShowAnswer);
    speakAtIndex(prev);
  }, [totalCount, itemIdx, autoShowAnswer, speakAtIndex]);

  const goNext = useCallback(() => {
    if (totalCount === 0) return;
    if (itemIdx + 1 >= totalCount) {
      setUnitCompleted(true);
      playSoftTone(880, 0.16);
      return;
    }
    const next = itemIdx + 1;
    setItemIdx(next);
    setRevealed(autoShowAnswer);
    speakAtIndex(next);
  }, [totalCount, itemIdx, autoShowAnswer, speakAtIndex]);

  const handleRestartFromFirst = () => {
    if (totalCount === 0) return;
    setUnitCompleted(false);
    setItemIdx(0);
    setRevealed(autoShowAnswer);
    speakAtIndex(0);
  };

  useEffect(() => {
    if (!isDetailOpen || loadingUnit || unitCompleted || totalCount === 0) return;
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
  }, [isDetailOpen, loadingUnit, unitCompleted, totalCount, revealAndSpeakCurrent, goNext, goPrev]);

  const tierUnits = activeTab !== "essential_forms" ? catalog?.[activeTab] || [] : [];
  const activeTabMeta = GRADING_TAB_OPTIONS.find((t) => t.id === activeTab);
  const answerVisible = autoShowAnswer || revealed;
  const mobilePct = totalCount > 0 ? Math.min(100, Math.round(((itemIdx + 1) / totalCount) * 100)) : 0;

  const backButtonLabel =
    activeTab === "mid_advanced"
      ? "DAY 목록"
      : activeTab === "essential_forms"
        ? "단원 목록"
        : "알파벳 목록";

  const detailHeading = isFormsMode
    ? formDeck?.title_kr || "필수 변화표 채점"
    : unitMeta?.title_kr || `${selectedUnitKey || ""} 단어 채점`;

  const completionTitle = isFormsMode
    ? `${formDeck?.title_kr || "필수 변화표"} 채점 끝!`
    : activeTab === "essential_forms"
      ? `${unitMeta?.title_kr || "단원"} 채점 끝!`
      : activeTab === "mid_advanced"
        ? `${selectedUnitKey || ""} 채점 끝!`
        : `알파벳 ${selectedUnitKey || ""} 채점 끝!`;

  const decksByCategory = useMemo(() => {
    const map = new Map<string, SpecialVocabDeckMeta[]>();
    for (const d of specialDecks) {
      const arr = map.get(d.category_id) || [];
      arr.push(d);
      map.set(d.category_id, arr);
    }
    return map;
  }, [specialDecks]);

  return (
    <div className="min-h-screen bg-transparent flex flex-col">
      {/* Strictly Isolated Responsive Header — ZERO navigation links to student/teacher/storybook features */}
      <header className="bg-[#fbf8f2]/85 backdrop-blur-md border-b border-[#e8dfd1] px-3 sm:px-5 md:px-8 py-2.5 sm:py-3 sticky top-0 z-40">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <button
            type="button"
            onClick={clearSelectionState}
            className="flex items-center gap-2.5 text-left cursor-pointer focus:outline-none shrink-0"
          >
            <img
              src="/assets/popo-3d.jpg"
              alt="BADA English"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover border-2 border-cyan-300 shadow-xs shrink-0"
            />
            <span className="text-sm sm:text-base font-extrabold text-slate-900 whitespace-nowrap">
              BADA 영단어 채점
            </span>
          </button>

          {/* Tier Selection Buttons (compact horizontal row on phones, zero wrapping) */}
          <div
            className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0"
            role="tablist"
            aria-label="어휘 과정 선택"
          >
            {GRADING_TAB_OPTIONS.map((opt) => {
              const isSelected = activeTab === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleSelectTab(opt.id)}
                  className={`px-3 sm:px-3.5 py-1.5 rounded-full text-xs font-extrabold transition cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                    isSelected
                      ? "btn-water-glass shadow-xs"
                      : "bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700"
                  }`}
                >
                  <span>{opt.labelKr}</span>
                  <span
                    className={`hidden md:inline text-[10px] font-bold ${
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

      <main className="flex-1 max-w-5xl w-full mx-auto px-3 sm:px-4 md:px-6 py-3 sm:py-5 space-y-4 sm:space-y-5">
        {!isDetailOpen && (
          <form
            onSubmit={handleApplyAcademyCode}
            className="flex flex-wrap items-center gap-2 bg-white/85 border border-[#e5dcc9] rounded-xl px-3.5 py-2.5"
          >
            <label htmlFor="vocabCheckAcadCode" className="text-xs font-bold text-slate-700 shrink-0">
              학원 코드
            </label>
            <input
              id="vocabCheckAcadCode"
              type="text"
              maxLength={6}
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
              placeholder="6자리 입력"
              className="w-28 px-2.5 py-1 rounded-lg bg-white border border-[#d8ceb8] text-xs font-bold uppercase text-slate-900 placeholder:normal-case placeholder:font-normal focus:outline-none focus:border-[#0284c7]"
            />
            <button
              type="submit"
              className="px-3 py-1 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-semibold cursor-pointer"
            >
              적용
            </button>
            {appliedAcademyCode && (
              <button
                type="button"
                onClick={handleResetAcademyCode}
                className="px-2.5 py-1 rounded-lg bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700 text-xs font-semibold cursor-pointer"
              >
                초기화
              </button>
            )}
            {appliedAcademyCode && academyValid === true && academyName && (
              <span className="text-xs font-semibold text-slate-700">{academyName}</span>
            )}
            {appliedAcademyCode && academyValid === false && (
              <span className="text-xs font-medium text-danger-600">유효하지 않은 학원 코드입니다.</span>
            )}
          </form>
        )}
        {!isDetailOpen ? (
          /* View A: Clean Unit / DAY / Essential Deck Picker (No word counts, no completion badges) */
          <div className="space-y-4 sm:space-y-5">
            <div className="pb-3 sm:pb-4 border-b border-[#e5dcc9]">
              <h1 className="text-lg sm:text-xl md:text-2xl font-extrabold text-slate-900">
                {activeTab === "mid_advanced"
                  ? "중등 심화 DAY 선택"
                  : activeTab === "essential_forms"
                    ? "필수 변화 · 기초 어휘 선택"
                    : `${activeTabMeta?.labelKr || "초등 어휘"} 알파벳 선택`}
              </h1>
              <p className="text-xs sm:text-sm font-medium text-slate-600 mt-1">
                {activeTab === "mid_advanced"
                  ? "시험 본 DAY를 누르면 시험지 순서대로 소리를 들으며 채점할 수 있어요."
                  : activeTab === "essential_forms"
                    ? "과거·과거분사, 인칭대명사, 비교급·최상급, 달·요일·숫자 단원을 선택해 소리를 들으며 확인하세요."
                    : "시험 본 알파벳을 누르면 시험지 순서대로 소리를 들으며 채점할 수 있어요."}
              </p>
            </div>

            {loadingCatalog ? (
              <div className="py-16 text-center text-sm font-bold text-slate-500">
                목록을 불러오는 중입니다...
              </div>
            ) : catalogError ? (
              <div className="py-12 text-center space-y-3">
                <p className="text-sm font-bold text-danger-700">{catalogError}</p>
                <button
                  type="button"
                  onClick={() => void loadCatalog()}
                  className="px-5 py-2 rounded-full btn-water-glass text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  다시 불러오기
                </button>
              </div>
            ) : !catalog ||
              ((catalog.elem_800?.length || 0) === 0 &&
                (catalog.mid_high?.length || 0) === 0 &&
                (catalog.all?.length || 0) === 0 &&
                (catalog.mid_advanced?.length || 0) === 0 &&
                specialDecks.length === 0) ? (
              <div className="py-12 text-center text-sm font-semibold text-slate-500">
                공개된 어휘가 없습니다. 학원 학생은 학원 코드를 입력해 주세요.
              </div>
            ) : activeTab === "essential_forms" ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
                {specialCategories.map((cat) => {
                  const catDecks = decksByCategory.get(cat.id) || [];
                  return (
                    <section
                      key={cat.id}
                      className="card-clear-glass rounded-2xl p-4 sm:p-5 space-y-3 flex flex-col justify-between"
                    >
                      <div>
                        <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                          {cat.title_kr}
                        </h2>
                        <p className="text-xs text-slate-600 mt-0.5">{cat.desc_kr}</p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {catDecks.map((deck) => (
                          <button
                            key={deck.id}
                            type="button"
                            onClick={() => handleSelectSpecialDeck(deck.id)}
                            className="btn-clear-glass hover:bg-white/80 active:scale-95 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-extrabold text-slate-800 whitespace-nowrap cursor-pointer transition"
                          >
                            {deck.short_label_kr}
                          </button>
                        ))}
                      </div>
                    </section>
                  );
                })}
              </div>
            ) : activeTab === "mid_advanced" ? (
              tierUnits.length === 0 ? (
                <div className="py-12 text-center text-sm font-semibold text-slate-500">
                  등록된 DAY 단원이 없습니다.
                </div>
              ) : (
                <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-8 gap-2 sm:gap-2.5">
                  {tierUnits.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => handleSelectUnit(u.unit_key)}
                      className="card-clear-glass hover:bg-white/75 active:scale-95 rounded-2xl py-3 sm:py-4 px-2 text-center transition cursor-pointer flex items-center justify-center"
                    >
                      <span className="storybook-font text-sm sm:text-base font-black text-slate-900 whitespace-nowrap">
                        {u.unit_key}
                      </span>
                    </button>
                  ))}
                </div>
              )
            ) : tierUnits.length === 0 ? (
              <div className="py-12 text-center text-sm font-semibold text-slate-500">
                등록된 알파벳 단원이 없습니다.
              </div>
            ) : (
              <div className="grid grid-cols-5 sm:grid-cols-6 md:grid-cols-7 gap-2 sm:gap-3">
                {tierUnits.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => handleSelectUnit(u.unit_key)}
                    className="card-clear-glass hover:bg-white/75 active:scale-95 rounded-2xl py-3 sm:py-5 px-2 text-center transition cursor-pointer flex items-center justify-center"
                  >
                    <span className="storybook-font text-2xl sm:text-3xl md:text-4xl font-black text-slate-900 leading-none">
                      {u.unit_key}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* View B: Sequential Audio Grading View (Word Card OR Form Table Card) */
          <div className="space-y-3 sm:space-y-5">
            {/* Compact Single-Row Sub-Bar */}
            <div className="pb-2.5 sm:pb-3.5 border-b border-[#e5dcc9] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                <button
                  type="button"
                  onClick={clearSelectionState}
                  className="inline-flex items-center gap-1 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-full bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-800 text-xs font-extrabold transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  {backButtonLabel}
                </button>
                <h2 className="text-sm sm:text-lg md:text-xl font-extrabold text-slate-900 truncate">
                  {detailHeading}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => {
                  const nextVal = !autoShowAnswer;
                  setAutoShowAnswer(nextVal);
                  setRevealed(nextVal);
                }}
                className={`inline-flex items-center gap-1 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-full text-xs font-extrabold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  autoShowAnswer
                    ? "btn-water-glass"
                    : "bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700"
                }`}
              >
                {autoShowAnswer ? (
                  <>
                    <Eye className="w-3.5 h-3.5" />
                    {isFormsMode ? "변화형 바로 보기" : "뜻 바로 보기"}
                  </>
                ) : (
                  <>
                    <EyeOff className="w-3.5 h-3.5" />
                    {isFormsMode ? "눌러서 변화형 확인" : "눌러서 뜻 확인"}
                  </>
                )}
              </button>
            </div>

            {loadingUnit ? (
              <div className="py-16 text-center text-sm font-bold text-slate-500">
                내용과 발음을 불러오는 중입니다...
              </div>
            ) : unitError ? (
              <div className="py-12 text-center space-y-3">
                <p className="text-sm font-bold text-danger-700">{unitError}</p>
                <button
                  type="button"
                  onClick={clearSelectionState}
                  className="px-5 py-2 rounded-full btn-water-glass text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  목록으로 돌아가기
                </button>
              </div>
            ) : unitCompleted ? (
              <div className="max-w-lg mx-auto card-clear-glass rounded-3xl p-6 sm:p-8 text-center space-y-5">
                <img
                  src="/assets/popo-3d.jpg"
                  alt="포포 완료"
                  className="w-20 h-20 sm:w-24 sm:h-24 rounded-full object-cover border-[3px] border-cyan-300 shadow-md mx-auto"
                />
                <div className="space-y-1.5">
                  <h3 className="text-lg sm:text-xl font-extrabold text-slate-900">
                    {completionTitle}
                  </h3>
                  <p className="text-xs sm:text-sm font-semibold text-slate-600">
                    총 {totalCount}개 항목을 모두 들었습니다. 다른 단원도 이어서 선택할 수 있어요.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 sm:gap-3 pt-1">
                  <button
                    type="button"
                    onClick={clearSelectionState}
                    className="w-full sm:w-auto px-5 py-2.5 sm:px-6 sm:py-3 rounded-2xl btn-water-glass text-sm font-extrabold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    다른 단원 선택하기
                  </button>
                  <button
                    type="button"
                    onClick={handleRestartFromFirst}
                    className="w-full sm:w-auto px-5 py-2.5 sm:px-6 sm:py-3 rounded-2xl btn-clear-glass text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    1번부터 다시 듣기
                  </button>
                </div>
              </div>
            ) : isFormsMode && activeFormItem && formDeck ? (
              /* View B2: Grammar Forms Card (Prompt + Meaning First -> Tap to Reveal & Speak Forms) */
              <div className="space-y-4 sm:space-y-6">
                <div className="max-w-4xl mx-auto flex flex-col md:flex-row items-center md:items-start justify-center gap-4 md:gap-6">
                  <div className="hidden md:block">
                    <OceanProgressGauge seenCount={itemIdx + 1} totalCount={totalCount} />
                  </div>

                  <div className="w-full max-w-2xl space-y-3 sm:space-y-4">
                    <div className="card-clear-glass rounded-3xl p-4 sm:p-6 md:p-8 text-center space-y-3.5 sm:space-y-5">
                      <div className="md:hidden w-full h-1.5 rounded-full bg-white/55 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-sky-500 transition-all duration-300"
                          style={{ width: `${mobilePct}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                        <span className="px-2.5 py-0.5 rounded-full bg-white/75 border border-white/90 text-slate-900 font-extrabold whitespace-nowrap">
                          {itemIdx + 1} / {totalCount}
                        </span>
                        <span className="text-[11px] font-bold text-slate-500 whitespace-nowrap">
                          {formDeck.short_label_kr}
                        </span>
                      </div>

                      {/* Always-Visible Prompt + Korean Meaning */}
                      <button
                        type="button"
                        onClick={revealAndSpeakCurrent}
                        className="w-full py-1 sm:py-2 focus:outline-none cursor-pointer space-y-1.5"
                      >
                        <div
                          className={`storybook-font font-black text-slate-900 tracking-tight break-words leading-tight ${responsivePhraseClass(
                            activeFormItem.prompt
                          )}`}
                        >
                          {activeFormItem.prompt}
                        </div>
                        <div className="text-base sm:text-xl font-extrabold text-sky-800">
                          {activeFormItem.meaning_kr}
                        </div>
                      </button>

                      {/* Tap-to-Reveal Forms Area */}
                      {!answerVisible ? (
                        <button
                          type="button"
                          onClick={revealAndSpeakCurrent}
                          className="w-full min-h-[78px] sm:min-h-[92px] flex items-center justify-center gap-2 rounded-2xl border border-dashed border-white/85 bg-white/35 hover:bg-white/55 px-4 py-3 backdrop-blur-md transition cursor-pointer"
                        >
                          <Eye className="w-4 h-4 text-slate-700 shrink-0" />
                          <span className="text-xs sm:text-sm font-extrabold text-slate-800 whitespace-nowrap">
                            눌러서 변화형 확인하기
                          </span>
                        </button>
                      ) : (
                        <div className="space-y-2">
                          <div
                            className={`grid gap-2 sm:gap-2.5 ${
                              (formDeck.columns?.length || 3) >= 5
                                ? "grid-cols-2 sm:grid-cols-5"
                                : "grid-cols-3"
                            }`}
                          >
                            {(formDeck.columns || []).map((colLabel, cIdx) => {
                              const formVal = activeFormItem.forms[cIdx] || "-";
                              const formMeaning = activeFormItem.form_meanings_kr?.[cIdx];
                              const cellSpoken =
                                activeFormItem.cell_tts?.[cIdx] ??
                                (formVal === "-" ? "" : formVal);
                              const isMissingForm = formVal === "-" || !cellSpoken;
                              const spanLastOnMobile =
                                (formDeck.columns?.length || 3) === 5 && cIdx === 4
                                  ? "col-span-2 sm:col-span-1"
                                  : "";

                              return (
                                <button
                                  key={`${colLabel}-${cIdx}`}
                                  type="button"
                                  disabled={isMissingForm}
                                  onClick={() => {
                                    if (cellSpoken) speakEnglish(cellSpoken, 0.85, 1.04);
                                  }}
                                  className={`rounded-2xl border px-2.5 py-2.5 sm:py-3 text-center transition ${spanLastOnMobile} ${
                                    isMissingForm
                                      ? "bg-white/30 border-white/60 text-slate-400 cursor-default"
                                      : "bg-white/75 hover:bg-white/95 active:scale-95 border-white/95 shadow-xs cursor-pointer"
                                  }`}
                                >
                                  <div className="text-[10px] sm:text-[11px] font-bold text-slate-500 leading-tight">
                                    {colLabel}
                                  </div>
                                  <div className="storybook-font text-sm sm:text-base md:text-lg font-black text-slate-900 mt-1 break-words leading-snug">
                                    {isMissingForm ? "—" : formVal}
                                  </div>
                                  {!isMissingForm && formMeaning && formMeaning !== "-" && (
                                    <div className="text-[11px] sm:text-xs font-bold text-sky-700 mt-1 break-keep leading-tight">
                                      {formMeaning}
                                    </div>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                          <p className="text-[11px] font-semibold text-slate-500">
                            각 칸을 누르면 해당 변화형만 따로 들을 수 있어요.
                          </p>
                        </div>
                      )}

                      {/* Responsive 3-column mobile button grid */}
                      <div className="grid grid-cols-3 gap-2 sm:flex sm:items-center sm:justify-center sm:gap-3 pt-0.5">
                        <button
                          type="button"
                          onClick={goPrev}
                          disabled={itemIdx <= 0}
                          className="btn-clear-glass inline-flex items-center justify-center gap-1 px-2.5 sm:px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4 shrink-0" />
                          이전
                        </button>
                        <button
                          type="button"
                          onClick={() => speakEnglish(activeFormItem.tts_text, 0.85, 1.04)}
                          className="btn-clear-glass inline-flex items-center justify-center gap-1 px-2.5 sm:px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer"
                        >
                          <Volume2 className="w-4 h-4 text-slate-700 shrink-0" />
                          전체 발음
                        </button>
                        <button
                          type="button"
                          onClick={goNext}
                          className="inline-flex items-center justify-center gap-1 px-2.5 sm:px-5 py-2.5 rounded-2xl btn-water-glass text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer"
                        >
                          {itemIdx + 1 >= totalCount ? "마치기" : "다음"}
                          <ChevronRight className="w-4 h-4 shrink-0" />
                        </button>
                      </div>

                      <p className="hidden sm:block text-[11px] font-semibold text-slate-500">
                        단축키: Space 전체 발음 · ←/→ 이전·다음 항목
                      </p>
                    </div>
                  </div>
                </div>

                {/* Collapsible Full Forms List */}
                <div className="max-w-4xl mx-auto card-clear-glass rounded-2xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowFullList((v) => !v)}
                    className="w-full px-4 sm:px-5 py-3 flex items-center justify-between text-xs sm:text-sm font-extrabold text-slate-800 hover:bg-white/30 transition cursor-pointer"
                  >
                    <span className="whitespace-nowrap">전체 표 모아보기 ({formItems.length})</span>
                    {showFullList ? (
                      <ChevronUp className="w-4 h-4 text-slate-600 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-600 shrink-0" />
                    )}
                  </button>

                  {showFullList && (
                    <div className="p-3 sm:p-4 pt-2 border-t border-white/60 space-y-2.5">
                      <p className="text-[11px] font-semibold text-slate-600">
                        항목을 누르면 해당 번호로 이동해 변화형 발음이 재생됩니다
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                        {formItems.map((it, origIdx) => (
                          <button
                            key={it.id}
                            type="button"
                            onClick={() => {
                              speakEnglish(it.tts_text, 0.85, 1.04);
                              setItemIdx(origIdx);
                              setRevealed(true);
                            }}
                            className={`p-2.5 sm:p-3 rounded-2xl text-left transition cursor-pointer ${
                              origIdx === itemIdx
                                ? "bg-white/75 border-2 border-slate-500 backdrop-blur-md shadow-sm"
                                : "btn-clear-glass"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 min-w-0">
                              <span className="storybook-font text-sm sm:text-base font-extrabold text-slate-900 truncate">
                                <span className="text-[11px] text-slate-400 mr-1.5">
                                  {origIdx + 1}.
                                </span>
                                {it.prompt}
                              </span>
                              <span className="text-xs font-semibold text-sky-800 truncate shrink-0">
                                {it.meaning_kr}
                              </span>
                            </div>
                            {autoShowAnswer && (
                              <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] font-bold text-slate-700 mt-1">
                                {it.forms.map((f, fIdx) => {
                                  if (!f || f === "-") return null;
                                  const fKr = it.form_meanings_kr?.[fIdx];
                                  return (
                                    <span key={`${it.id}-${fIdx}`}>
                                      {f}
                                      {fKr && fKr !== "-" && (
                                        <span className="text-sky-700 font-semibold">({fKr})</span>
                                      )}
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : activeWord ? (
              /* View B1: Word / DAY / Calendar-Number Sequential Grading */
              <div className="space-y-4 sm:space-y-6">
                <div className="max-w-4xl mx-auto flex flex-col md:flex-row items-center md:items-start justify-center gap-4 md:gap-6">
                  {/* Desktop/Tablet: Left Vertical Ocean Tube */}
                  <div className="hidden md:block">
                    <OceanProgressGauge seenCount={itemIdx + 1} totalCount={words.length} />
                  </div>

                  <div className="w-full max-w-xl space-y-3 sm:space-y-4">
                    <div className="card-clear-glass rounded-3xl p-4 sm:p-6 md:p-8 text-center space-y-3.5 sm:space-y-5">
                      {/* Mobile-only ultra-compact progress line */}
                      <div className="md:hidden w-full h-1.5 rounded-full bg-white/55 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-sky-500 transition-all duration-300"
                          style={{ width: `${mobilePct}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                        <span className="px-2.5 py-0.5 rounded-full bg-white/75 border border-white/90 text-slate-900 font-extrabold whitespace-nowrap">
                          {itemIdx + 1} / {words.length}
                        </span>
                        {activeWord.image_url && (
                          <span className="px-2.5 py-0.5 rounded-full bg-white/50 border border-white/80 text-slate-600 whitespace-nowrap">
                            {activeWord.is_abstract ? "상황 만화" : "그림 단어"}
                          </span>
                        )}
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
                            className="w-28 h-28 sm:w-44 sm:h-44 md:w-52 md:h-52 rounded-2xl object-cover border-2 border-white/85 shadow-md mx-auto bg-white/60"
                          />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={revealAndSpeakCurrent}
                        className="w-full py-1 sm:py-2 focus:outline-none cursor-pointer"
                      >
                        {activeTab !== "mid_advanced" &&
                        activeTab !== "essential_forms" &&
                        /^[a-zA-Z]+$/.test(activeWord.word) ? (
                          <PhonicsWordDisplay word={activeWord.word} mode="initial" size="lg" />
                        ) : (
                          <div
                            className={`storybook-font font-black text-slate-900 tracking-tight break-words leading-snug ${responsivePhraseClass(
                              activeWord.display_word || activeWord.word
                            )}`}
                          >
                            {activeWord.display_word || activeWord.word}
                          </div>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={revealAndSpeakCurrent}
                        className={`w-full min-h-[52px] sm:min-h-[64px] flex items-center justify-center gap-2 rounded-2xl border px-4 py-2.5 sm:py-3 backdrop-blur-md transition cursor-pointer ${
                          answerVisible
                            ? "bg-white/60 border-white/95 shadow-xs"
                            : "bg-white/35 hover:bg-white/52 border-dashed border-white/85"
                        }`}
                      >
                        {answerVisible ? (
                          <span className="text-base sm:text-xl font-extrabold text-slate-900 break-keep leading-snug">
                            {activeWord.meaning_kr}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-extrabold text-slate-800 whitespace-nowrap">
                            <Eye className="w-4 h-4 text-slate-700 shrink-0" />
                            눌러서 뜻 확인하기
                          </span>
                        )}
                      </button>

                      {/* Responsive 3-column mobile button grid so text NEVER wraps */}
                      <div className="grid grid-cols-3 gap-2 sm:flex sm:items-center sm:justify-center sm:gap-3 pt-0.5">
                        <button
                          type="button"
                          onClick={goPrev}
                          disabled={itemIdx <= 0}
                          className="btn-clear-glass inline-flex items-center justify-center gap-1 px-2.5 sm:px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4 shrink-0" />
                          이전
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            speakEnglish(activeWord.tts_text || activeWord.word, 0.85, 1.04)
                          }
                          className="btn-clear-glass inline-flex items-center justify-center gap-1 px-2.5 sm:px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer"
                        >
                          <Volume2 className="w-4 h-4 text-slate-700 shrink-0" />
                          소리 듣기
                        </button>
                        <button
                          type="button"
                          onClick={goNext}
                          className="inline-flex items-center justify-center gap-1 px-2.5 sm:px-5 py-2.5 rounded-2xl btn-water-glass text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer"
                        >
                          {itemIdx + 1 >= words.length ? "마치기" : "다음"}
                          <ChevronRight className="w-4 h-4 shrink-0" />
                        </button>
                      </div>

                      <p className="hidden sm:block text-[11px] font-semibold text-slate-500">
                        단축키: Space 소리 듣기 · ←/→ 이전·다음 단어
                      </p>
                    </div>
                  </div>
                </div>

                {/* Collapsible Whole Word List */}
                <div className="max-w-4xl mx-auto card-clear-glass rounded-2xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowFullList((v) => !v)}
                    className="w-full px-4 sm:px-5 py-3 flex items-center justify-between text-xs sm:text-sm font-extrabold text-slate-800 hover:bg-white/30 transition cursor-pointer"
                  >
                    <span className="whitespace-nowrap">전체 단어 모아보기 ({words.length})</span>
                    {showFullList ? (
                      <ChevronUp className="w-4 h-4 text-slate-600 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-600 shrink-0" />
                    )}
                  </button>

                  {showFullList && (
                    <div className="p-3 sm:p-4 pt-2 border-t border-white/60 space-y-2.5">
                      <p className="text-[11px] font-semibold text-slate-600">
                        단어를 누르면 해당 번호로 이동해 발음이 재생됩니다
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2 sm:gap-2.5">
                        {words.map((w, origIdx) => {
                          const useInitialSky =
                            activeTab !== "mid_advanced" &&
                            activeTab !== "essential_forms" &&
                            /^[a-zA-Z]+$/.test(w.word);
                          return (
                            <button
                              key={w.id}
                              type="button"
                              onClick={() => {
                                speakEnglish(w.tts_text || w.word, 0.85, 1.04);
                                setItemIdx(origIdx);
                                setRevealed(true);
                              }}
                              className={`p-2.5 sm:p-3 rounded-2xl text-left transition cursor-pointer ${
                                origIdx === itemIdx
                                  ? "bg-white/75 border-2 border-slate-500 backdrop-blur-md shadow-sm"
                                  : "btn-clear-glass"
                              }`}
                            >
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
                                <span className="storybook-font text-sm sm:text-base font-extrabold text-slate-900 truncate">
                                  {useInitialSky ? (
                                    <>
                                      <span className="text-sky-700">{w.word.slice(0, 1)}</span>
                                      {w.word.slice(1)}
                                    </>
                                  ) : (
                                    w.display_word || w.word
                                  )}
                                </span>
                              </div>
                              {autoShowAnswer && (
                                <div className="text-xs font-semibold text-slate-700 truncate mt-0.5">
                                  {w.meaning_kr}
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="py-10 text-center text-sm text-slate-500">
                이 단원에 등록된 내용이 없습니다.
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
