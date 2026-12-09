import React, { useEffect, useMemo, useState } from "react";
import {
  CheckSquare,
  FileText,
  Layers,
  Printer,
  RefreshCw,
  Shuffle,
  Sparkles,
  Square,
  Table2
} from "lucide-react";
import type {
  ExtendedVocabTier,
  SpecialVocabCategory,
  SpecialVocabDeck,
  SpecialVocabDeckMeta,
  SpecialVocabFormItem,
  SpecialVocabWordItem,
  StudentUser,
  StudentVocabState,
  VocabUnit
} from "../../types";
import type { WorksheetNameMode } from "./worksheetPrinter";
import {
  chunkArray,
  normalizeVocabItems,
  seededShuffle,
  type PrintableVocabItem
} from "./vocabWorksheetHelpers";
import {
  printSpecialFormsTestHtml,
  printVocabWorksheetHtml,
  type SpecialFormBlankMode,
  type VocabActivityId,
  type VocabOrderMode,
  type VocabTestColumns,
  type VocabTestType
} from "./vocabWorksheetPrinter";

interface TeacherVocabWorksheetStudioProps {
  users: StudentUser[];
  currentUser?: StudentUser;
  nameMode: WorksheetNameMode;
  onSelectStudent: (userId: string) => void;
}

const ACTIVITY_DEFS: Array<{
  id: VocabActivityId;
  titleKr: string;
  descKr: string;
  perPageNote: string;
}> = [
  {
    id: "atlas_trace",
    titleKr: "바다 단어 도감 & 4선 쓰기",
    descKr: "그림·파닉스 색표시와 함께 3번 소리 내어 읽고 4선 따라쓰기",
    perPageNote: "5단어/쪽"
  },
  {
    id: "wave_match",
    titleKr: "물결 선 잇기 (단어 · 뜻)",
    descKr: "영단어와 뒤섞인 한글 뜻을 물결 선으로 짝짓기",
    perPageNote: "8단어/쪽"
  },
  {
    id: "word_search",
    titleKr: "보물섬 워드서치",
    descKr: "가로·세로 알파벳 바다 속에서 숨은 영단어 찾기 퍼즐",
    perPageNote: "12단어/판"
  },
  {
    id: "missing_pearls",
    titleKr: "진주알 빈칸 채우기",
    descKr: "빠진 모음·파닉스 글자를 진주 칸에 채우고 전체 단어 쓰기",
    perPageNote: "8단어/쪽"
  },
  {
    id: "shell_scramble",
    titleKr: "조개껍질 글자 섞기",
    descKr: "뒤섞인 알파벳 조개를 바른 스펠링 순서로 조립해 쓰기",
    perPageNote: "6단어/쪽"
  },
  {
    id: "word_hunt",
    titleKr: "보물 상자 분류 / 접사 실험실",
    descKr: "글자 수별 보물 상자 분류 (3단계는 접두·접미사 합체 식)",
    perPageNote: "12단어/쪽"
  },
  {
    id: "popo_quiz",
    titleKr: "포포 스피드 퀴즈",
    descKr: "그림과 한글 뜻을 보고 4개 보기 중 맞는 영단어 고르기",
    perPageNote: "6문항/쪽"
  },
  {
    id: "fold_check",
    titleKr: "접어 외우는 3회 암기장",
    descKr: "세로 점선을 접어 가리고 뜻만 보고 3회 반복 자가 테스트",
    perPageNote: "10단어/쪽"
  }
];

const PRESETS: Array<{
  id: string;
  labelKr: string;
  activities: VocabActivityId[];
  showPictures: boolean;
}> = [
  {
    id: "junior",
    labelKr: "유치 · 저학년 패키지",
    activities: ["atlas_trace", "wave_match", "popo_quiz"],
    showPictures: true
  },
  {
    id: "master",
    labelKr: "초등 반복 마스터 (추천)",
    activities: ["atlas_trace", "wave_match", "word_search", "missing_pearls", "fold_check"],
    showPictures: true
  },
  {
    id: "spelling",
    labelKr: "스펠링 집중 훈련",
    activities: ["missing_pearls", "shell_scramble", "word_search", "fold_check"],
    showPictures: false
  },
  {
    id: "all8",
    labelKr: "전체 8종 모두 선택",
    activities: [
      "atlas_trace",
      "wave_match",
      "word_search",
      "missing_pearls",
      "shell_scramble",
      "word_hunt",
      "popo_quiz",
      "fold_check"
    ],
    showPictures: true
  }
];

function isFormRow(it: SpecialVocabFormItem | SpecialVocabWordItem): it is SpecialVocabFormItem {
  return Array.isArray((it as SpecialVocabFormItem).forms);
}

export const TeacherVocabWorksheetStudio: React.FC<TeacherVocabWorksheetStudioProps> = ({
  users,
  currentUser,
  nameMode,
  onSelectStudent
}) => {
  const [vocabState, setVocabState] = useState<StudentVocabState | null>(null);
  const [catalogStage1, setCatalogStage1] = useState<Partial<Record<ExtendedVocabTier, VocabUnit[]>>>(
    {}
  );
  const [specialCategories, setSpecialCategories] = useState<SpecialVocabCategory[]>([]);
  const [specialDecks, setSpecialDecks] = useState<SpecialVocabDeckMeta[]>([]);

  const [tier, setTier] = useState<ExtendedVocabTier>("elem_800");
  const [stage, setStage] = useState<1 | 2 | 3>(1);
  const [unitKey, setUnitKey] = useState<string>("A");
  const [loadingUnit, setLoadingUnit] = useState(false);

  const [allItems, setAllItems] = useState<PrintableVocabItem[]>([]);
  const [chunkSize, setChunkSize] = useState<number>(10); // 0 = all
  const [selectedSetIdx, setSelectedSetIdx] = useState<number>(0);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showWordGrid, setShowWordGrid] = useState<boolean>(false);

  const [documentMode, setDocumentMode] = useState<"activity" | "test" | "special">("activity");
  const [activities, setActivities] = useState<VocabActivityId[]>([
    "atlas_trace",
    "wave_match",
    "word_search",
    "missing_pearls",
    "fold_check"
  ]);
  const [showPictures, setShowPictures] = useState<boolean>(true);
  const [includeAnswerKey, setIncludeAnswerKey] = useState<boolean>(true);

  const [testType, setTestType] = useState<VocabTestType>("spelling");
  const [orderMode, setOrderMode] = useState<VocabOrderMode>("shuffled");
  const [shuffleSeed, setShuffleSeed] = useState<number>(1);
  const [testColumns, setTestColumns] = useState<VocabTestColumns>(2);

  // Special forms / calendar & numbers state
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("irregular_verbs");
  const [selectedSpecialDeckId, setSelectedSpecialDeckId] = useState<string>("iv_aaa_aba");
  const [loadedSpecialDeck, setLoadedSpecialDeck] = useState<SpecialVocabDeck | null>(null);
  const [loadingSpecialDeck, setLoadingSpecialDeck] = useState<boolean>(false);
  const [specialBlankMode, setSpecialBlankMode] = useState<SpecialFormBlankMode>("keep_first");

  // Load public catalog (includes mid_advanced DAY 01-40 + specialCategories/specialDecks)
  useEffect(() => {
    let active = true;
    const loadCatalog = async () => {
      try {
        const res = await fetch("/api/vocab/catalog");
        const data = await res.json();
        if (!active || !res.ok || !data.ok) return;
        if (data.stage1ByTier) setCatalogStage1(data.stage1ByTier);
        if (Array.isArray(data.specialCategories)) setSpecialCategories(data.specialCategories);
        if (Array.isArray(data.specialDecks)) setSpecialDecks(data.specialDecks);
      } catch {
        // ignore network hiccup
      }
    };
    void loadCatalog();
    return () => {
      active = false;
    };
  }, []);

  // Load unit catalog for the active student
  const activeStudentId = currentUser?.id || users[0]?.id || "stu_hajun";
  useEffect(() => {
    let active = true;
    const loadState = async () => {
      try {
        const res = await fetch(
          `/api/vocab/state?userId=${encodeURIComponent(activeStudentId)}`
        );
        const data = await res.json();
        if (active && res.ok && data.ok) {
          const { ok: _ok, ...rest } = data;
          setVocabState(rest as StudentVocabState);
        }
      } catch {
        // ignore network hiccup
      }
    };
    void loadState();
    return () => {
      active = false;
    };
  }, [activeStudentId]);

  // Keep stage locked to 1 for mid_advanced
  useEffect(() => {
    if (tier === "mid_advanced" && stage !== 1) {
      setStage(1);
    }
  }, [tier, stage]);

  const unitList: VocabUnit[] = useMemo(() => {
    if (stage === 1) {
      if (catalogStage1[tier]?.length) return catalogStage1[tier]!;
      if (tier !== "mid_advanced") {
        return vocabState?.stage1ByTier?.[tier] || vocabState?.units.stage1 || [];
      }
      return [];
    }
    if (stage === 2) return vocabState?.units.stage2 || [];
    return vocabState?.units.stage3 || [];
  }, [vocabState, catalogStage1, tier, stage]);

  // Keep unitKey aligned with current tier + stage units
  useEffect(() => {
    if (unitList.length === 0) return;
    const matches = unitList.some(
      (u) => (stage === 1 ? u.unit_key : u.id) === unitKey
    );
    if (!matches) {
      const first = unitList[0];
      setUnitKey(stage === 1 ? first.unit_key : first.id);
    }
  }, [stage, unitList, unitKey]);

  // Fetch words/affixes for selected tier + stage + unitKey
  useEffect(() => {
    if (documentMode === "special") return;
    let active = true;
    const loadUnit = async () => {
      if (!unitKey) return;
      setLoadingUnit(true);
      try {
        const res = await fetch(
          `/api/vocab/unit?tier=${encodeURIComponent(tier)}&stage=${stage}&unitKey=${encodeURIComponent(
            unitKey
          )}`
        );
        const data = await res.json();
        if (!active || !res.ok || !data.ok) return;
        const normalized = normalizeVocabItems(
          stage,
          data.words || [],
          data.affixItems || []
        );
        setAllItems(normalized);
        setSelectedSetIdx(0);
      } finally {
        if (active) setLoadingUnit(false);
      }
    };
    void loadUnit();
    return () => {
      active = false;
    };
  }, [documentMode, tier, stage, unitKey]);

  // Fetch special deck details
  useEffect(() => {
    if (!selectedSpecialDeckId) return;
    let active = true;
    const loadSpecial = async () => {
      setLoadingSpecialDeck(true);
      try {
        const res = await fetch(
          `/api/vocab/special-deck?deckId=${encodeURIComponent(selectedSpecialDeckId)}`
        );
        const data = await res.json();
        if (active && res.ok && data.ok && data.deck) {
          setLoadedSpecialDeck(data.deck as SpecialVocabDeck);
        }
      } finally {
        if (active) setLoadingSpecialDeck(false);
      }
    };
    void loadSpecial();
    return () => {
      active = false;
    };
  }, [selectedSpecialDeckId]);

  const categoryDecks = useMemo(
    () => specialDecks.filter((d) => d.category_id === selectedCategoryId),
    [specialDecks, selectedCategoryId]
  );

  const handleSelectCategory = (catId: string) => {
    setSelectedCategoryId(catId);
    const firstDeck = specialDecks.find((d) => d.category_id === catId);
    if (firstDeck) setSelectedSpecialDeckId(firstDeck.id);
  };

  const itemSets = useMemo(() => {
    if (allItems.length === 0) return [];
    if (chunkSize <= 0) return [allItems];
    return chunkArray(allItems, chunkSize);
  }, [allItems, chunkSize]);

  const currentSetItems = itemSets[selectedSetIdx] || itemSets[0] || allItems;

  useEffect(() => {
    setSelectedIds(new Set(currentSetItems.map((it) => it.id)));
  }, [currentSetItems]);

  const selectedItems = useMemo(
    () => currentSetItems.filter((it) => selectedIds.has(it.id)),
    [currentSetItems, selectedIds]
  );

  const previewTestItems = useMemo(() => {
    if (orderMode === "shuffled") {
      return seededShuffle(allItems, shuffleSeed * 97 + 13);
    }
    return allItems;
  }, [allItems, orderMode, shuffleSeed]);

  const previewSpecialItems = useMemo(() => {
    const raw = loadedSpecialDeck?.items || [];
    if (orderMode === "shuffled") {
      return seededShuffle(raw, shuffleSeed * 97 + 13);
    }
    return raw;
  }, [loadedSpecialDeck, orderMode, shuffleSeed]);

  const handleSyncStudentProgress = () => {
    if (!vocabState) return;
    const p = vocabState.progress;
    setTier(p.vocab_tier);
    setStage(p.current_stage);
    if (p.current_stage === 1) setUnitKey(p.current_unit_key);
    else if (p.current_stage === 2) setUnitKey(p.current_s2_unit);
    else setUnitKey(p.current_s3_unit);
  };

  const toggleActivity = (id: VocabActivityId) => {
    setActivities((prev) =>
      prev.includes(id) ? prev.filter((a) => a !== id) : [...prev, id]
    );
  };

  const toggleWordId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handlePrint = () => {
    if (documentMode === "special") {
      if (!loadedSpecialDeck || loadedSpecialDeck.items.length === 0) return;
      const catMeta = specialCategories.find((c) => c.id === loadedSpecialDeck.category_id);
      printSpecialFormsTestHtml({
        deck: loadedSpecialDeck,
        categoryTitleKr: catMeta?.title_kr || "필수 변화 · 기초",
        orderMode,
        shuffleSeed,
        blankMode: specialBlankMode,
        wordTestType: testType,
        testColumns,
        includeAnswerKey,
        studentName: currentUser?.name || "학생",
        nameMode
      });
      return;
    }

    const printItems = documentMode === "test" ? allItems : selectedItems;
    if (printItems.length === 0) return;
    if (documentMode === "activity" && activities.length === 0) return;

    const activeUnitMeta = unitList.find(
      (u) => (stage === 1 ? u.unit_key : u.id) === unitKey
    );
    const unitTitleKr =
      tier === "mid_advanced"
        ? `중등 심화 · ${unitKey}`
        : stage === 1
          ? `Alphabet ${unitKey}`
          : activeUnitMeta?.title_kr || unitKey;
    const setLabelKr =
      documentMode === "activity" && chunkSize > 0
        ? `Set ${selectedSetIdx + 1}`
        : undefined;

    printVocabWorksheetHtml({
      documentMode,
      unitTitleKr,
      setLabelKr,
      stage,
      items: printItems,
      allUnitPool: allItems,
      activities,
      showPictures: showPictures && tier !== "mid_high" && tier !== "mid_advanced" && stage !== 3,
      testType,
      orderMode,
      shuffleSeed,
      testColumns,
      includeAnswerKey,
      studentName: currentUser?.name || "학생",
      nameMode
    });
  };

  const picturesSupported = tier !== "mid_high" && tier !== "mid_advanced" && stage !== 3;
  const printDisabled =
    documentMode === "special"
      ? loadingSpecialDeck || !loadedSpecialDeck || loadedSpecialDeck.items.length === 0
      : loadingUnit ||
        (documentMode === "test"
          ? allItems.length === 0
          : selectedItems.length === 0 || activities.length === 0);

  return (
    <div className="space-y-5">
      {/* Top Document Mode Switcher + Quick Print */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e5dcc9] bg-[#fbf8f2]/95 px-5 py-3.5">
        <div className="inline-flex flex-wrap rounded-xl bg-[#f2ece1] p-1 border border-[#e5dcc9] gap-1">
          <button
            type="button"
            onClick={() => setDocumentMode("activity")}
            className={`px-3.5 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
              documentMode === "activity"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-sky-600" />
            BADA 바다 활동지 (8종)
          </button>
          <button
            type="button"
            onClick={() => setDocumentMode("test")}
            className={`px-3.5 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
              documentMode === "test"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <FileText className="w-3.5 h-3.5 text-emerald-700" />
            단어 테스트지 (뜻 / 스펠링)
          </button>
          <button
            type="button"
            onClick={() => setDocumentMode("special")}
            className={`px-3.5 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
              documentMode === "special"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Table2 className="w-3.5 h-3.5 text-indigo-600" />
            필수 변화표 · 기초 테스트지
          </button>
        </div>

        <button
          type="button"
          disabled={printDisabled}
          onClick={handlePrint}
          className="px-6 py-2.5 rounded-full btn-slate-glass text-sm font-extrabold inline-flex items-center gap-2 disabled:opacity-45 cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          {documentMode === "special"
            ? `변화표 테스트지 인쇄 / PDF (${loadedSpecialDeck?.items.length || 0}문항)`
            : documentMode === "activity"
              ? `활동지 인쇄 / PDF (${activities.length}종 선택)`
              : `단어 테스트지 인쇄 / PDF (${allItems.length}단어)`}
        </button>
      </div>

      {documentMode === "special" ? (
        /* SPECIAL MODE: Irregular Verbs / Pronouns / Comparatives / Calendar & Numbers */
        <>
          <div className="rounded-2xl border border-[#e5dcc9] bg-[#fbf8f2]/85 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Table2 className="w-4 h-4 text-indigo-700" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    1. 필수 변화표 · 기초 어휘 단원 선택
                  </h3>
                  <p className="text-xs text-slate-500">
                    불규칙 동사 3단 변화, 인칭대명사 5단 격변화, 비교급·최상급, 달·요일·숫자 시험지를 인쇄합니다.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              {specialCategories.map((cat) => {
                const active = selectedCategoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleSelectCategory(cat.id)}
                    className={`rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                      active
                        ? "bg-indigo-50/90 border-indigo-400 shadow-2xs"
                        : "bg-white border-[#e5dcc9] hover:border-slate-300"
                    }`}
                  >
                    <div className="text-sm font-extrabold text-slate-900">{cat.title_kr}</div>
                    <div className="text-[11px] text-slate-600 mt-1 line-clamp-2">{cat.desc_kr}</div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-xs font-bold text-slate-500 mr-1">세부 단원:</span>
              {categoryDecks.map((d) => {
                const active = selectedSpecialDeckId === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setSelectedSpecialDeckId(d.id)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold transition cursor-pointer ${
                      active
                        ? "btn-slate-glass"
                        : "bg-white hover:bg-slate-50 border border-[#e5dcc9] text-slate-700"
                    }`}
                  >
                    {d.short_label_kr} ({d.item_count})
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-[#e5dcc9] bg-[#fbf8f2]/85 p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e5dcc9] pb-3.5">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-indigo-700" />
                <h3 className="text-base font-bold text-slate-900">
                  2. {loadedSpecialDeck?.title_kr || "테스트지"} 출제 옵션
                </h3>
              </div>

              <button
                type="button"
                disabled={printDisabled}
                onClick={handlePrint}
                className="px-6 py-2.5 rounded-full btn-slate-glass text-sm font-extrabold inline-flex items-center gap-2 disabled:opacity-45 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                변화표 테스트지 인쇄 / PDF ({loadedSpecialDeck?.items.length || 0}문항)
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {loadedSpecialDeck?.kind === "forms" ? (
                <label className="space-y-1 text-xs sm:col-span-2">
                  <span className="font-bold text-slate-600 block">빈칸 출제 방식</span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setSpecialBlankMode("keep_first")}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                        specialBlankMode === "keep_first"
                          ? "bg-indigo-50 border-indigo-400 text-indigo-950"
                          : "bg-white border-[#e5dcc9] text-slate-600"
                      }`}
                    >
                      원형·뜻 제시 → 나머지 쓰기 (추천)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSpecialBlankMode("random_blanks")}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                        specialBlankMode === "random_blanks"
                          ? "bg-indigo-50 border-indigo-400 text-indigo-950"
                          : "bg-white border-[#e5dcc9] text-slate-600"
                      }`}
                    >
                      무작위 1칸 제시 → 빈칸 채우기
                    </button>
                    <button
                      type="button"
                      onClick={() => setSpecialBlankMode("all_blanks")}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                        specialBlankMode === "all_blanks"
                          ? "bg-indigo-50 border-indigo-400 text-indigo-950"
                          : "bg-white border-[#e5dcc9] text-slate-600"
                      }`}
                    >
                      한글 뜻만 제시 → 전체 쓰기
                    </button>
                  </div>
                </label>
              ) : (
                <>
                  <label className="space-y-1 text-xs">
                    <span className="font-bold text-slate-600 block">시험 유형</span>
                    <select
                      value={testType}
                      onChange={(e) => setTestType(e.target.value as VocabTestType)}
                      className="w-full px-3 py-2 rounded-xl border border-[#e5dcc9] bg-white font-bold text-slate-800"
                    >
                      <option value="spelling">스펠링 쓰기 (한글 뜻 → 영어)</option>
                      <option value="meaning">뜻 쓰기 (영어 → 한글 뜻)</option>
                      <option value="mixed">뜻 · 스펠링 혼합</option>
                    </select>
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="font-bold text-slate-600 block">시험지 칸 구성</span>
                    <select
                      value={testColumns}
                      onChange={(e) => setTestColumns(Number(e.target.value) as VocabTestColumns)}
                      className="w-full px-3 py-2 rounded-xl border border-[#e5dcc9] bg-white font-bold text-slate-800"
                    >
                      <option value={2}>2단 테이블 (40문항/쪽)</option>
                      <option value={1}>1단 테이블 (20문항/쪽)</option>
                    </select>
                  </label>
                </>
              )}

              <div className="space-y-1 text-xs">
                <span className="font-bold text-slate-600 block">출제 배열 순서</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setOrderMode("sequential")}
                    className={`flex-1 py-2 px-2.5 rounded-xl border font-bold transition cursor-pointer ${
                      orderMode === "sequential"
                        ? "bg-sky-50 border-sky-400 text-sky-900"
                        : "bg-white border-[#e5dcc9] text-slate-600"
                    }`}
                  >
                    순서대로
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrderMode("shuffled")}
                    className={`flex-1 py-2 px-2.5 rounded-xl border font-bold transition cursor-pointer ${
                      orderMode === "shuffled"
                        ? "bg-sky-50 border-sky-400 text-sky-900"
                        : "bg-white border-[#e5dcc9] text-slate-600"
                    }`}
                  >
                    셔플
                  </button>
                  {orderMode === "shuffled" && (
                    <button
                      type="button"
                      title="순서 다시 섞기"
                      onClick={() => setShuffleSeed((s) => s + 1)}
                      className="py-2 px-2.5 rounded-xl bg-white border border-[#e5dcc9] hover:bg-slate-50 text-slate-700 cursor-pointer"
                    >
                      <Shuffle className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeAnswerKey}
                  onChange={(e) => setIncludeAnswerKey(e.target.checked)}
                  className="rounded border-slate-300"
                />
                선생님 채점용 정답지 함께 출력
              </label>
              <span className="text-xs font-semibold text-slate-500">
                총 {previewSpecialItems.length}문항 ({orderMode === "shuffled" ? `셔플 #${shuffleSeed}` : "순서대로"})
              </span>
            </div>

            {/* Live Compact Preview Table */}
            {!loadingSpecialDeck && loadedSpecialDeck && previewSpecialItems.length > 0 && (
              <div className="rounded-xl bg-white border border-[#e5dcc9] overflow-x-auto max-h-64">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-slate-50 border-b border-[#e5dcc9] sticky top-0">
                    {loadedSpecialDeck.kind === "forms" ? (
                      <tr>
                        <th className="px-3 py-2 font-bold text-slate-500 w-10 text-center">No</th>
                        <th className="px-3 py-2 font-bold text-slate-600">한글 뜻</th>
                        {(loadedSpecialDeck.columns || []).map((col) => (
                          <th key={col} className="px-3 py-2 font-bold text-slate-700">
                            {col}
                          </th>
                        ))}
                      </tr>
                    ) : (
                      <tr>
                        <th className="px-3 py-2 font-bold text-slate-500 w-10 text-center">No</th>
                        <th className="px-3 py-2 font-bold text-slate-700">영어</th>
                        <th className="px-3 py-2 font-bold text-slate-700">한글 뜻</th>
                      </tr>
                    )}
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {previewSpecialItems.slice(0, 12).map((row, idx) =>
                      isFormRow(row) ? (
                        <tr key={row.id}>
                          <td className="px-3 py-1.5 text-center font-bold text-slate-400">
                            {idx + 1}
                          </td>
                          <td className="px-3 py-1.5 font-semibold text-slate-700">
                            {row.meaning_kr}
                          </td>
                          {row.forms.map((f, fIdx) => (
                            <td key={fIdx} className="px-3 py-1.5 font-extrabold text-slate-900">
                              {f}
                            </td>
                          ))}
                        </tr>
                      ) : (
                        <tr key={row.id}>
                          <td className="px-3 py-1.5 text-center font-bold text-slate-400">
                            {idx + 1}
                          </td>
                          <td className="px-3 py-1.5 font-extrabold text-slate-900">
                            {row.display_word || row.word}
                          </td>
                          <td className="px-3 py-1.5 font-semibold text-slate-700">
                            {row.meaning_kr}
                          </td>
                        </tr>
                      )
                    )}
                  </tbody>
                </table>
                {previewSpecialItems.length > 12 && (
                  <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-500 bg-slate-50 border-t border-slate-100 text-center">
                    외 {previewSpecialItems.length - 12}개 문항이 함께 인쇄됩니다.
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      ) : (
        /* STANDARD VOCABULARY WORKSHEET & TEST MODE (Elem 800, Mid-High 1800, All, Mid Advanced DAY 01-40) */
        <>
          {/* Section 1: Vocabulary Range, Student Sync & Set Chunking */}
          <div className="rounded-2xl border border-[#e5dcc9] bg-[#fbf8f2]/85 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-sky-700" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {documentMode === "test"
                      ? "1. 출제할 단원 · DAY 선택"
                      : "1. 인쇄할 단어 범위 및 세트 선택"}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {documentMode === "test"
                      ? "선택한 알파벳, DAY 또는 유닛의 전체 단어로 깔끔한 표 형식 테스트지를 생성합니다."
                      : "BADA 영단어 DB(초등·중고등·중등 심화 DAY 01–40)에서 원하는 묶음만 골라 활동지를 만듭니다."}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={activeStudentId}
                  onChange={(e) => onSelectStudent(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-[#e5dcc9] bg-white text-xs font-bold text-slate-800"
                >
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.level})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleSyncStudentProgress}
                  disabled={!vocabState}
                  className="px-3.5 py-1.5 rounded-full bg-sky-50 hover:bg-sky-100 border border-sky-200 text-xs font-bold text-sky-900 inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  학생 현재 진도 불러오기
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="space-y-1 text-xs">
                <span className="font-bold text-slate-600 block">단어장 범위</span>
                <select
                  value={tier}
                  onChange={(e) => setTier(e.target.value as ExtendedVocabTier)}
                  className="w-full px-3 py-2 rounded-xl border border-[#e5dcc9] bg-white font-bold text-slate-800"
                >
                  <option value="elem_800">초등 필수 800단어 (그림 포함)</option>
                  <option value="mid_high">중 · 고등 필수 1,800단어</option>
                  <option value="all">초 · 중등 전체 통합 (2,483단어)</option>
                  <option value="mid_advanced">중등 심화 · 보카클리어 (DAY 01–40 · 1,000단어)</option>
                </select>
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-bold text-slate-600 block">단계 선택</span>
                {tier === "mid_advanced" ? (
                  <div className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-100 font-bold text-slate-600">
                    DAY 01–40 전용 (25단어/DAY)
                  </div>
                ) : (
                  <select
                    value={stage}
                    onChange={(e) => setStage(Number(e.target.value) as 1 | 2 | 3)}
                    className="w-full px-3 py-2 rounded-xl border border-[#e5dcc9] bg-white font-bold text-slate-800"
                  >
                    <option value={1}>1단계 · A–Z 알파벳 단어</option>
                    <option value={2}>2단계 · 파닉스 규칙 단어</option>
                    <option value={3}>3단계 · 접두 · 접미사 파생어</option>
                  </select>
                )}
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-bold text-slate-600 block">유닛 · DAY 선택</span>
                <select
                  value={unitKey}
                  onChange={(e) => setUnitKey(e.target.value)}
                  disabled={unitList.length === 0}
                  className="w-full px-3 py-2 rounded-xl border border-[#e5dcc9] bg-white font-bold text-slate-800"
                >
                  {unitList.map((u) => {
                    const val = stage === 1 ? u.unit_key : u.id;
                    return (
                      <option key={u.id} value={val}>
                        {stage === 1
                          ? `${u.unit_key} (${u.word_count}단어)`
                          : `${u.title_kr} (${u.word_count})`}
                      </option>
                    );
                  })}
                </select>
              </label>

              {documentMode === "activity" ? (
                <label className="space-y-1 text-xs">
                  <span className="font-bold text-slate-600 block">한 번에 인쇄할 단어 수</span>
                  <select
                    value={chunkSize}
                    onChange={(e) => {
                      setChunkSize(Number(e.target.value));
                      setSelectedSetIdx(0);
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-[#e5dcc9] bg-white font-bold text-slate-800"
                  >
                    <option value={10}>10개씩 나누기 (저학년 추천)</option>
                    <option value={12}>12개씩 나누기 (워드서치 맞춤)</option>
                    <option value={15}>15개씩 나누기 (1쪽 구성)</option>
                    <option value={20}>20개씩 나누기</option>
                    <option value={0}>유닛 전체 ({allItems.length}단어)</option>
                  </select>
                </label>
              ) : (
                <div className="space-y-1 text-xs">
                  <span className="font-bold text-slate-600 block">출제 범위</span>
                  <div className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50/70 font-extrabold text-emerald-900 truncate">
                    {loadingUnit
                      ? "단어 불러오는 중..."
                      : tier === "mid_advanced"
                        ? `중등 심화 ${unitKey} 전체 ${allItems.length}단어`
                        : stage === 1
                          ? `알파벳 ${unitKey} 전체 ${allItems.length}단어`
                          : `선택 유닛 전체 ${allItems.length}단어`}
                  </div>
                </div>
              )}
            </div>

            {/* Set Selector Pills + Word Picker Toggle (Activity Mode Only) */}
            {documentMode === "activity" && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {loadingUnit ? (
                      <span className="text-xs font-bold text-slate-500">단어를 불러오는 중...</span>
                    ) : itemSets.length === 0 ? (
                      <span className="text-xs font-bold text-slate-500">해당 유닛에 단어가 없습니다.</span>
                    ) : (
                      itemSets.map((setSlice, sIdx) => {
                        const startNum = (chunkSize > 0 ? sIdx * chunkSize : 0) + 1;
                        const endNum = startNum + setSlice.length - 1;
                        return (
                          <button
                            key={sIdx}
                            type="button"
                            onClick={() => setSelectedSetIdx(sIdx)}
                            className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                              selectedSetIdx === sIdx
                                ? "btn-slate-glass"
                                : "bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700"
                            }`}
                          >
                            {itemSets.length > 1
                              ? `Set ${sIdx + 1} (${startNum}~${endNum})`
                              : `전체 ${allItems.length}단어`}
                          </button>
                        );
                      })
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold text-sky-900 bg-sky-50 border border-sky-200 px-3 py-1 rounded-full">
                      선택됨: {selectedItems.length} / {currentSetItems.length}단어
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowWordGrid((v) => !v)}
                      className="px-3 py-1 rounded-full bg-white border border-[#e5dcc9] hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      {showWordGrid ? "단어 목록 접기" : "개별 단어 고르기"}
                    </button>
                  </div>
                </div>

                {showWordGrid && currentSetItems.length > 0 && (
                  <div className="rounded-xl bg-white border border-[#e5dcc9] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-600">
                        체크한 단어만 활동지에 포함됩니다.
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedIds(new Set(currentSetItems.map((i) => i.id)))}
                          className="font-bold text-sky-700 hover:underline cursor-pointer"
                        >
                          모두 선택
                        </button>
                        <span className="text-slate-300">|</span>
                        <button
                          type="button"
                          onClick={() => setSelectedIds(new Set())}
                          className="font-bold text-slate-500 hover:underline cursor-pointer"
                        >
                          모두 해제
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
                      {currentSetItems.map((it) => {
                        const checked = selectedIds.has(it.id);
                        return (
                          <button
                            key={it.id}
                            type="button"
                            onClick={() => toggleWordId(it.id)}
                            className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-left transition cursor-pointer ${
                              checked
                                ? "bg-sky-50/70 border-sky-300 text-slate-900"
                                : "bg-slate-50 border-slate-200 text-slate-400 opacity-70"
                            }`}
                          >
                            {checked ? (
                              <CheckSquare className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                            ) : (
                              <Square className="w-3.5 h-3.5 shrink-0" />
                            )}
                            {it.imageUrl && picturesSupported && (
                              <img
                                src={it.imageUrl}
                                alt=""
                                className="w-6 h-6 rounded object-contain bg-[#fffdf2] shrink-0"
                              />
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold truncate">{it.displayWord}</div>
                              <div className="text-[10px] truncate">{it.meaningKr}</div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Section 2: Activity Sheet vs Test Sheet Configurator */}
          <div className="rounded-2xl border border-[#e5dcc9] bg-[#fbf8f2]/85 p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e5dcc9] pb-3.5">
              <div className="flex items-center gap-2">
                {documentMode === "activity" ? (
                  <Sparkles className="w-4 h-4 text-sky-600" />
                ) : (
                  <FileText className="w-4 h-4 text-emerald-700" />
                )}
                <h3 className="text-base font-bold text-slate-900">
                  {documentMode === "activity"
                    ? "2. BADA 바다 활동지 구성 (8종)"
                    : "2. 단어 테스트지 테이블 구성"}
                </h3>
              </div>

              <button
                type="button"
                disabled={printDisabled}
                onClick={handlePrint}
                className="px-6 py-2.5 rounded-full btn-slate-glass text-sm font-extrabold inline-flex items-center gap-2 disabled:opacity-45 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                {documentMode === "activity"
                  ? `활동지 인쇄 / PDF (${activities.length}종 선택)`
                  : `단어 테스트지 인쇄 / PDF (${allItems.length}단어)`}
              </button>
            </div>

            {/* Mode A: BADA Ocean Activity Worksheets */}
            {documentMode === "activity" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-500 mr-1">빠른 조합:</span>
                    {PRESETS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setActivities(p.activities);
                          setShowPictures(p.showPictures);
                        }}
                        className="px-3 py-1 rounded-full bg-white hover:bg-sky-50 border border-[#e5dcc9] text-xs font-bold text-slate-700 transition cursor-pointer"
                      >
                        {p.labelKr}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-slate-700">
                    {picturesSupported && (
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={showPictures}
                          onChange={(e) => setShowPictures(e.target.checked)}
                          className="rounded border-slate-300"
                        />
                        영단어 수채화 그림 포함
                      </label>
                    )}
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeAnswerKey}
                        onChange={(e) => setIncludeAnswerKey(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      선생님 채점용 정답지 포함
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {ACTIVITY_DEFS.map((act) => {
                    const active = activities.includes(act.id);
                    const title =
                      act.id === "word_hunt" && stage === 3
                        ? "접두·접미사 합체 실험실"
                        : act.titleKr;
                    return (
                      <button
                        key={act.id}
                        type="button"
                        onClick={() => toggleActivity(act.id)}
                        className={`rounded-2xl border p-3.5 text-left transition flex flex-col justify-between gap-2 cursor-pointer ${
                          active
                            ? "bg-sky-50/85 border-sky-400 shadow-2xs"
                            : "bg-white border-[#e5dcc9] hover:border-slate-300 opacity-80"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-extrabold text-slate-900">{title}</span>
                          {active ? (
                            <CheckSquare className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                          )}
                        </div>
                        <p className="text-[11px] text-slate-600 leading-relaxed">{act.descKr}</p>
                        <span className="text-[10px] font-bold text-sky-800 bg-white/90 border border-sky-200 px-2 py-0.5 rounded-full self-start">
                          {act.perPageNote}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Mode B: Clean Vocabulary Tests (Table Format) */}
            {documentMode === "test" && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="space-y-1 text-xs">
                    <span className="font-bold text-slate-600 block">시험 유형</span>
                    <select
                      value={testType}
                      onChange={(e) => setTestType(e.target.value as VocabTestType)}
                      className="w-full px-3 py-2 rounded-xl border border-[#e5dcc9] bg-white font-bold text-slate-800"
                    >
                      <option value="meaning">뜻 쓰기 (영단어 → 한글 뜻)</option>
                      <option value="spelling">스펠링 쓰기 (한글 뜻 → 영단어)</option>
                      <option value="mixed">뜻 · 스펠링 혼합 (번갈아 출제)</option>
                    </select>
                  </label>

                  <div className="space-y-1 text-xs">
                    <span className="font-bold text-slate-600 block">단어 배열 순서</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setOrderMode("sequential")}
                        className={`flex-1 py-2 px-2.5 rounded-xl border font-bold transition cursor-pointer ${
                          orderMode === "sequential"
                            ? "bg-sky-50 border-sky-400 text-sky-900"
                            : "bg-white border-[#e5dcc9] text-slate-600"
                        }`}
                      >
                        순서대로
                      </button>
                      <button
                        type="button"
                        onClick={() => setOrderMode("shuffled")}
                        className={`flex-1 py-2 px-2.5 rounded-xl border font-bold transition cursor-pointer ${
                          orderMode === "shuffled"
                            ? "bg-sky-50 border-sky-400 text-sky-900"
                            : "bg-white border-[#e5dcc9] text-slate-600"
                        }`}
                      >
                        셔플
                      </button>
                      {orderMode === "shuffled" && (
                        <button
                          type="button"
                          title="순서 다시 섞기"
                          onClick={() => setShuffleSeed((s) => s + 1)}
                          className="py-2 px-2.5 rounded-xl bg-white border border-[#e5dcc9] hover:bg-slate-50 text-slate-700 cursor-pointer"
                        >
                          <Shuffle className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <label className="space-y-1 text-xs">
                    <span className="font-bold text-slate-600 block">시험지 칸 구성</span>
                    <select
                      value={testColumns}
                      onChange={(e) => setTestColumns(Number(e.target.value) as VocabTestColumns)}
                      className="w-full px-3 py-2 rounded-xl border border-[#e5dcc9] bg-white font-bold text-slate-800"
                    >
                      <option value={2}>2단 테이블 (40단어/쪽)</option>
                      <option value={1}>1단 테이블 (20단어/쪽)</option>
                    </select>
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-4 text-xs font-bold text-slate-700">
                    {picturesSupported && (
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={showPictures}
                          onChange={(e) => setShowPictures(e.target.checked)}
                          className="rounded border-slate-300"
                        />
                        스펠링 문제에 그림 힌트 표시
                      </label>
                    )}
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeAnswerKey}
                        onChange={(e) => setIncludeAnswerKey(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      선생님 채점용 정답지 함께 출력
                    </label>
                  </div>

                  <div className="text-xs font-semibold text-slate-500">
                    총 {previewTestItems.length}단어 ({orderMode === "shuffled" ? `셔플 #${shuffleSeed}` : "순서대로"}):{" "}
                    <span className="font-extrabold text-slate-800">
                      {previewTestItems
                        .slice(0, 5)
                        .map((i) => i.displayWord)
                        .join(", ")}
                      {previewTestItems.length > 5 ? ` 외 ${previewTestItems.length - 5}개` : ""}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
