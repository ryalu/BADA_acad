import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  CheckSquare,
  Package,
  Printer,
  RefreshCw,
  RotateCcw,
  Square,
  Truck
} from "lucide-react";
import type {
  Book,
  BookWorksheets,
  ExtendedVocabTier,
  PageIllustration,
  PrintBundleConfig,
  PrintBundleLayoutMode,
  PrintBundlePeriodDays,
  PrintOrderBindingType,
  PrintOrderRecord,
  StudentGrammarState,
  StudentPhonicsState,
  StudentUser,
  StudentVocabState,
  VocabUnit
} from "../../types";
import { ALPHABET_ISLANDS } from "../../data/alphabetCurriculum";
import { GRAMMAR_STAGES, getUnitsByStage } from "../../data/grammarCurriculum";
import { PHONICS_STEPS, getPhonicsBookByStepIdx } from "../../data/phonicsKindergarten";
import { getStudentCurrentWeek, splitBookIntoContextPages } from "../../utils/bookHelpers";
import type { WorksheetNameMode } from "./worksheetPrinter";
import { normalizeVocabItems, type PrintableVocabItem } from "./vocabWorksheetHelpers";
import {
  estimateBundlePageCount,
  printDailyBundleHtml
} from "./bundleWorksheetPrinter";

interface TeacherBundleWorksheetStudioProps {
  users: StudentUser[];
  books: Book[];
  currentUser?: StudentUser;
  currentBook?: Book;
  academyName?: string;
  nameMode: WorksheetNameMode;
  canUseAi?: boolean;
  onSelectStudent: (userId: string) => void;
  onDataUpdated?: (payload: { books?: Book[] }) => void;
}

const ORDER_STATUS_META: Record<string, { label: string; cls: string }> = {
  requested: { label: "신청 접수", cls: "bg-sky-50 text-sky-800 border-sky-200" },
  producing: { label: "제작 중", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  shipped: { label: "발송 완료", cls: "bg-success-50 text-success-800 border-success-200" },
  completed: { label: "수령 완료", cls: "bg-slate-100 text-slate-700 border-slate-200" },
  cancelled: { label: "취소됨", cls: "bg-danger-50 text-danger-700 border-danger-200" }
};

const BINDING_LABELS: Record<PrintOrderBindingType, string> = {
  spring: "스프링 제본",
  wireless: "무선 책 제본",
  booklet_staple: "중철 반접기 소책자"
};

const VOCAB_TIER_OPTIONS: Array<{ id: ExtendedVocabTier; label: string }> = [
  { id: "elem_800", label: "초등 어휘 (800)" },
  { id: "mid_high", label: "중고등 기본 (1,800)" },
  { id: "all", label: "초등 + 중고등 혼합" },
  { id: "mid_advanced", label: "중등 심화 (DAY 01-40)" }
];

const READY_GRAMMAR_STAGES = GRAMMAR_STAGES.filter((s) => s.ready);

function formatDateTimeShort(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(d);
}

export const TeacherBundleWorksheetStudio: React.FC<
  TeacherBundleWorksheetStudioProps
> = ({
  users,
  books,
  currentUser,
  currentBook,
  academyName,
  nameMode,
  canUseAi = false,
  onSelectStudent,
  onDataUpdated
}) => {
  const activeStudent = currentUser || users[0];

  // Auto-detected live states
  const [syncingCurriculum, setSyncingCurriculum] = useState(false);
  const [vocabState, setVocabState] = useState<StudentVocabState | null>(null);
  const [catalogStage1, setCatalogStage1] = useState<Partial<Record<ExtendedVocabTier, VocabUnit[]>>>({});
  const [phonicsState, setPhonicsState] = useState<StudentPhonicsState | null>(null);
  const [grammarState, setGrammarState] = useState<StudentGrammarState | null>(null);
  const [alphaIslandNum, setAlphaIslandNum] = useState<number>(1);

  // Bundle configuration
  const [periodDays, setPeriodDays] = useState<PrintBundlePeriodDays>(20);
  const [layoutMode, setLayoutMode] = useState<PrintBundleLayoutMode>("single_a4");
  const [bindingMargin, setBindingMargin] = useState<boolean>(true);
  const [includeAnswerKey, setIncludeAnswerKey] = useState<boolean>(true);

  const [includeBook, setIncludeBook] = useState<boolean>(true);
  const [includeBookStoryFront, setIncludeBookStoryFront] = useState<boolean>(true);
  const [selectedBookId, setSelectedBookId] = useState<string>(
    currentBook?.id || activeStudent?.current_book_id || books[0]?.id || ""
  );
  const [bookStartWeek, setBookStartWeek] = useState<1 | 2 | 3 | 4>(
    activeStudent ? getStudentCurrentWeek(activeStudent) : 1
  );

  const [includeVocab, setIncludeVocab] = useState<boolean>(true);
  const [vocabTier, setVocabTier] = useState<ExtendedVocabTier>("elem_800");
  const [vocabStage, setVocabStage] = useState<1 | 2 | 3>(1);
  const [selectedVocabKeys, setSelectedVocabKeys] = useState<string[]>(["A"]);
  const [loadedVocabCount, setLoadedVocabCount] = useState<number>(20);
  const vocabCacheRef = useRef<Record<string, PrintableVocabItem[]>>({});

  const [includeAlphabet, setIncludeAlphabet] = useState<boolean>(false);
  const [alphabetLetters, setAlphabetLetters] = useState<string[]>(ALPHABET_ISLANDS[0].letters);

  const [includePhonics, setIncludePhonics] = useState<boolean>(false);
  const [phonicsStep, setPhonicsStep] = useState<1 | 2 | 3 | 4>(1);
  const [phonicsBookIdx, setPhonicsBookIdx] = useState<1 | 2 | 3>(1);

  const [includeGrammar, setIncludeGrammar] = useState<boolean>(true);
  const [grammarStage, setGrammarStage] = useState<number>(1);
  const [grammarStartUnitId, setGrammarStartUnitId] = useState<string>("s1_u1");

  const [printingBundle, setPrintingBundle] = useState<boolean>(false);
  const [bundleNotice, setBundleNotice] = useState<string>("");
  const [bundleError, setBundleError] = useState<string>("");

  // Order form & history state
  const [showOrderForm, setShowOrderForm] = useState<boolean>(false);
  const [bundleTitleInput, setBundleTitleInput] = useState<string>("");
  const [bindingType, setBindingType] = useState<PrintOrderBindingType>("spring");
  const [copies, setCopies] = useState<number>(1);
  const [recipientName, setRecipientName] = useState<string>("");
  const [recipientPhone, setRecipientPhone] = useState<string>("");
  const [postalCode, setPostalCode] = useState<string>("");
  const [addressLine1, setAddressLine1] = useState<string>("");
  const [addressLine2, setAddressLine2] = useState<string>("");
  const [deliveryMemo, setDeliveryMemo] = useState<string>("");
  const [submittingOrder, setSubmittingOrder] = useState<boolean>(false);
  const [orderMsg, setOrderMsg] = useState<string>("");
  const [orderErr, setOrderErr] = useState<string>("");

  const [orders, setOrders] = useState<PrintOrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState<boolean>(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const orderSectionRef = useRef<HTMLDivElement | null>(null);

  const selectedBook = useMemo(
    () => books.find((b) => b.id === selectedBookId) || currentBook || books[0],
    [books, selectedBookId, currentBook]
  );

  const vocabUnitList: VocabUnit[] = useMemo(() => {
    if (vocabStage === 1) {
      if (catalogStage1[vocabTier]?.length) return catalogStage1[vocabTier]!;
      if (vocabTier !== "mid_advanced") {
        return vocabState?.stage1ByTier?.[vocabTier] || vocabState?.units.stage1 || [];
      }
      return [];
    }
    if (vocabStage === 2) return vocabState?.units.stage2 || [];
    return vocabState?.units.stage3 || [];
  }, [vocabState, catalogStage1, vocabTier, vocabStage]);

  const grammarStageUnits = useMemo(
    () => getUnitsByStage(grammarStage),
    [grammarStage]
  );

  useEffect(() => {
    if (!grammarStageUnits.some((u) => u.id === grammarStartUnitId) && grammarStageUnits[0]) {
      setGrammarStartUnitId(grammarStageUnits[0].id);
    }
  }, [grammarStage, grammarStageUnits, grammarStartUnitId]);

  useEffect(() => {
    if (vocabTier === "mid_advanced" && vocabStage !== 1) {
      setVocabStage(1);
    }
  }, [vocabTier, vocabStage]);

  useEffect(() => {
    if (vocabUnitList.length === 0) return;
    const valid = vocabUnitList.map((u) => (vocabStage === 1 ? u.unit_key : u.id));
    const kept = selectedVocabKeys.filter((k) => valid.includes(k));
    if (kept.length === 0 && valid[0]) {
      setSelectedVocabKeys([valid[0]]);
    }
  }, [vocabUnitList, vocabStage]);

  const loadPrintOrders = async () => {
    setOrdersLoading(true);
    try {
      const res = await fetch("/api/print-orders");
      const data = await res.json();
      if (res.ok && data.ok && Array.isArray(data.orders)) {
        setOrders(data.orders);
      }
    } catch {
      // ignore transient error
    } finally {
      setOrdersLoading(false);
    }
  };

  useEffect(() => {
    void loadPrintOrders();
  }, []);

  // Load public vocab catalog once
  useEffect(() => {
    let active = true;
    const loadCatalog = async () => {
      try {
        const res = await fetch("/api/vocab/catalog");
        const data = await res.json();
        if (active && res.ok && data.ok && data.stage1ByTier) {
          setCatalogStage1(data.stage1ByTier);
        }
      } catch {
        // ignore network blip
      }
    };
    void loadCatalog();
    return () => {
      active = false;
    };
  }, []);

  const applyDetectedCurriculum = (opts: {
    stu?: StudentUser;
    vc?: StudentVocabState | null;
    ph?: StudentPhonicsState | null;
    gr?: StudentGrammarState | null;
    islandNum?: number;
  }) => {
    const stu = opts.stu;
    if (!stu) return;

    const stuBookExists = books.some((b) => b.id === stu.current_book_id);
    if (stuBookExists) {
      setSelectedBookId(stu.current_book_id);
      setIncludeBook(true);
    } else if (books[0]) {
      setSelectedBookId(books[0].id);
    }
    setBookStartWeek(getStudentCurrentWeek(stu));
    setIncludeBookStoryFront(true);

    if (opts.vc?.progress) {
      const pTier = ((opts.vc.effectiveTier || opts.vc.progress.vocab_tier || "elem_800") as ExtendedVocabTier);
      const pStage = (Number(opts.vc.progress.current_stage || 1) as 1 | 2 | 3);
      const pKey =
        pStage === 2
          ? String(opts.vc.progress.current_s2_unit || "A")
          : pStage === 3
            ? String(opts.vc.progress.current_s3_unit || "A")
            : String(opts.vc.progress.current_unit_key || "A");
      setVocabTier(pTier);
      setVocabStage(pTier === "mid_advanced" ? 1 : pStage);
      setSelectedVocabKeys([pKey]);
      setIncludeVocab(true);
    }

    const alphaOn = Boolean(stu.alphabet_enabled);
    setIncludeAlphabet(alphaOn);
    if (alphaOn) {
      const idx = Math.max(0, Math.min(ALPHABET_ISLANDS.length - 1, (opts.islandNum || 1) - 1));
      setAlphabetLetters(ALPHABET_ISLANDS[idx].letters);
    }

    if (opts.ph?.progress) {
      const isPhTrack = opts.ph.progress.track_mode === "phonics";
      setIncludePhonics(isPhTrack);
      setPhonicsStep((Number(opts.ph.progress.current_step || 1) as 1 | 2 | 3 | 4));
      setPhonicsBookIdx((Number(opts.ph.progress.current_book_idx || 1) as 1 | 2 | 3));
      setIncludeGrammar(!isPhTrack);
    }

    if (opts.gr?.progress) {
      const gStage = Number(opts.gr.progress.current_stage || 1);
      if (READY_GRAMMAR_STAGES.some((s) => s.stage === gStage)) {
        setGrammarStage(gStage);
        if (opts.gr.progress.current_unit_id) {
          setGrammarStartUnitId(opts.gr.progress.current_unit_id);
        }
      }
    }
  };

  // Fetch active student's live curriculum states
  useEffect(() => {
    let active = true;
    if (!activeStudent?.id) return;
    const syncAll = async () => {
      setSyncingCurriculum(true);
      try {
        const [vcRes, phRes, grRes, alRes] = await Promise.all([
          fetch(`/api/vocab/state?userId=${encodeURIComponent(activeStudent.id)}`),
          fetch(`/api/phonics/state?userId=${encodeURIComponent(activeStudent.id)}`),
          fetch(
            `/api/grammar/state?userId=${encodeURIComponent(
              activeStudent.id
            )}&bookId=${encodeURIComponent(activeStudent.current_book_id || "")}`
          ),
          activeStudent.alphabet_enabled
            ? fetch(`/api/alphabet/progress?userId=${encodeURIComponent(activeStudent.id)}`)
            : Promise.resolve(null)
        ]);
        if (!active) return;

        let nextVc: StudentVocabState | null = null;
        let nextPh: StudentPhonicsState | null = null;
        let nextGr: StudentGrammarState | null = null;
        let nextIsland = 1;

        if (vcRes.ok) {
          const d = await vcRes.json();
          if (active && d.ok) {
            const { ok: _ok, ...rest } = d;
            nextVc = rest as StudentVocabState;
            setVocabState(nextVc);
          }
        }
        if (phRes.ok) {
          const d = await phRes.json();
          if (active && d.ok) {
            const { ok: _ok, ...rest } = d;
            nextPh = rest as StudentPhonicsState;
            setPhonicsState(nextPh);
          }
        }
        if (grRes.ok) {
          const d = await grRes.json();
          if (active && d.ok) {
            nextGr = {
              progress: d.progress,
              todayKst: d.todayKst,
              warmupDoneToday: Boolean(d.warmupDoneToday),
              lessonDoneToday: Boolean(d.lessonDoneToday),
              stageBossReady: Boolean(d.stageBossReady),
              currentUnitDay: Number(d.currentUnitDay || 1) as 1 | 2 | 3,
              bookGrammar: d.bookGrammar
            };
            setGrammarState(nextGr);
          }
        }
        if (alRes && alRes.ok) {
          const d = await alRes.json();
          if (active && d.ok && d.progress) {
            nextIsland = Number(d.progress.current_island || 1);
            setAlphaIslandNum(nextIsland);
          }
        }

        if (active) {
          applyDetectedCurriculum({
            stu: activeStudent,
            vc: nextVc,
            ph: nextPh,
            gr: nextGr,
            islandNum: nextIsland
          });
        }
      } catch {
        // ignore network hiccup
      } finally {
        if (active) setSyncingCurriculum(false);
      }
    };
    void syncAll();
    return () => {
      active = false;
    };
  }, [activeStudent?.id]);

  // Keep estimate count updated for selected vocab units
  useEffect(() => {
    setLoadedVocabCount(Math.max(12, selectedVocabKeys.length * 20));
  }, [selectedVocabKeys]);

  // Auto-suggest bundle title when selection changes if user hasn't typed custom
  const autoBundleTitle = useMemo(() => {
    const periodTxt =
      periodDays === 5 ? "1주(5일)" : periodDays === 10 ? "2주(10일)" : "1개월(20일)";
    const stuPrefix = activeStudent?.name ? `${activeStudent.name} · ` : "";
    const bookPart = includeBook && selectedBook ? `《${selectedBook.title}》 ` : "";
    return `${stuPrefix}${bookPart}${periodTxt} 맞춤 학습 묶음`;
  }, [activeStudent?.name, includeBook, selectedBook?.title, periodDays]);

  useEffect(() => {
    setBundleTitleInput(autoBundleTitle);
  }, [autoBundleTitle]);

  const estimatedStoryPages = useMemo(() => {
    if (!selectedBook) return 0;
    try {
      return splitBookIntoContextPages(selectedBook).length;
    } catch {
      return 6;
    }
  }, [selectedBook]);

  const pageEstimate = useMemo(
    () =>
      estimateBundlePageCount({
        periodDays,
        layoutMode,
        includeBook: includeBook && Boolean(selectedBook),
        includeBookStoryFront,
        estimatedStoryPages,
        hasBookWorksheets: Boolean(selectedBook && (selectedBook.has_worksheets || canUseAi)),
        includeVocab,
        vocabCount: loadedVocabCount,
        includeAlphabet: includeAlphabet && alphabetLetters.length > 0,
        includePhonics,
        includeGrammar,
        includeAnswerKey
      }),
    [
      periodDays,
      layoutMode,
      includeBook,
      selectedBook,
      includeBookStoryFront,
      estimatedStoryPages,
      canUseAi,
      includeVocab,
      loadedVocabCount,
      includeAlphabet,
      alphabetLetters.length,
      includePhonics,
      includeGrammar,
      includeAnswerKey
    ]
  );

  const fetchVocabItemsForKeys = async (): Promise<PrintableVocabItem[]> => {
    if (!includeVocab || selectedVocabKeys.length === 0) return [];
    const merged: PrintableVocabItem[] = [];
    const seen = new Set<string>();
    for (const key of selectedVocabKeys) {
      const cacheKey = `${vocabTier}:${vocabStage}:${key}`;
      let items = vocabCacheRef.current[cacheKey];
      if (!items) {
        try {
          const res = await fetch(
            `/api/vocab/unit?tier=${encodeURIComponent(vocabTier)}&stage=${vocabStage}&unitKey=${encodeURIComponent(
              key
            )}`
          );
          const data = await res.json();
          if (res.ok && data.ok) {
            items = normalizeVocabItems(
              vocabStage,
              data.words || [],
              data.affixItems || []
            );
            vocabCacheRef.current[cacheKey] = items;
          }
        } catch {
          items = [];
        }
      }
      for (const it of items || []) {
        const k = it.word.toLowerCase();
        if (!seen.has(k)) {
          seen.add(k);
          merged.push(it);
        }
      }
    }
    return merged;
  };

  const handlePrintBundle = async () => {
    setBundleError("");
    setBundleNotice("");
    const anyModule =
      (includeBook && Boolean(selectedBook)) ||
      (includeVocab && selectedVocabKeys.length > 0) ||
      (includeAlphabet && alphabetLetters.length > 0) ||
      includePhonics ||
      includeGrammar;
    if (!anyModule) {
      setBundleError("최소 1개 이상의 학습 영역을 선택해 주세요.");
      return;
    }

    const preWin = window.open("", "_blank", "width=1060,height=920");
    if (preWin) {
      preWin.document.write(
        `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>맞춤 통합 학습지 준비 중...</title></head>` +
          `<body style="font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:90vh;color:#334155;">` +
          `<div style="text-align:center;"><div style="font-size:18px;font-weight:700;margin-bottom:6px;">맞춤 통합 학습지 묶음을 만들고 있습니다...</div>` +
          `<div style="font-size:13px;color:#64748b;">선택하신 ${periodDays}일 치 원서·단어·커리큘럼 데이터를 조합하는 중입니다.</div></div></body></html>`
      );
    }

    setPrintingBundle(true);
    try {
      let bookWorksheets: BookWorksheets | null = selectedBook?.worksheets || null;
      let pageIllustrations: PageIllustration[] = selectedBook?.page_illustrations || [];

      if (includeBook && selectedBook) {
        try {
          const res = await fetch("/api/books/worksheets", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ bookId: selectedBook.id, force: false })
          });
          const data = await res.json();
          if (res.ok && data.ok && data.worksheets) {
            bookWorksheets = data.worksheets;
            if (Array.isArray(data.page_illustrations)) {
              pageIllustrations = data.page_illustrations;
            }
            if (!selectedBook.has_worksheets && onDataUpdated) {
              onDataUpdated({
                books: books.map((b) =>
                  b.id === selectedBook.id ? { ...b, has_worksheets: true } : b
                )
              });
            }
          } else if (data?.error) {
            setBundleNotice(
              `참고: 《${selectedBook.title}》 일별 활동지는 아직 생성되지 않아 원서 본문과 다른 영역 중심으로 구성했습니다.`
            );
          }
        } catch {
          setBundleNotice("원서 활동지를 불러오지 못해 원서 본문과 다른 영역 중심으로 구성했습니다.");
        }
      }

      const vocabItems = await fetchVocabItemsForKeys();

      const vocabTierLabel =
        VOCAB_TIER_OPTIONS.find((t) => t.id === vocabTier)?.label || vocabTier;
      const vocabLabel =
        selectedVocabKeys.length > 0
          ? `${vocabTierLabel} (${selectedVocabKeys.join("·")})`
          : vocabTierLabel;

      printDailyBundleHtml({
        bundleTitle: bundleTitleInput.trim() || autoBundleTitle,
        academyName: academyName || "BADA English",
        studentName: activeStudent?.name || "학생",
        nameMode,
        periodDays,
        layoutMode,
        bindingMargin,
        includeAnswerKey,
        assetOrigin: window.location.origin,
        preOpenedWindow: preWin,
        includeBook: includeBook && Boolean(selectedBook),
        includeBookStoryFront,
        targetBook: selectedBook || null,
        bookWorksheets,
        pageIllustrations,
        bookStartWeek,
        includeVocab: includeVocab && vocabItems.length > 0,
        vocabTier,
        vocabStage,
        vocabLabel,
        vocabItems,
        includeAlphabet: includeAlphabet && alphabetLetters.length > 0,
        alphabetLetters,
        includePhonics,
        phonicsStep,
        phonicsBookIdx,
        includeGrammar,
        grammarStage,
        grammarStartUnitId
      });
    } catch {
      if (preWin && !preWin.closed) preWin.close();
      setBundleError("통합 학습지를 생성하는 중 오류가 발생했습니다.");
    } finally {
      setPrintingBundle(false);
    }
  };

  const handleOpenOrderForm = () => {
    setShowOrderForm(true);
    if (layoutMode === "booklet_a5") {
      setBindingType("booklet_staple");
    } else if (bindingType === "booklet_staple") {
      setBindingType("spring");
    }
    setTimeout(() => {
      orderSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setOrderMsg("");
    setOrderErr("");
    if (!activeStudent?.id) {
      setOrderErr("대상 학생을 먼저 선택해 주세요.");
      return;
    }
    if (!recipientName.trim() || !recipientPhone.trim() || !addressLine1.trim()) {
      setOrderErr("받는 분 성함, 연락처, 배송 주소를 모두 입력해 주세요.");
      return;
    }

    const bundleConfig: PrintBundleConfig = {
      periodDays,
      layoutMode,
      bindingMargin,
      includeAnswerKey,
      includeBook: includeBook && Boolean(selectedBook),
      includeBookStoryFront,
      bookId: selectedBook?.id || "",
      bookTitle: selectedBook?.title || "",
      bookStartWeek,
      includeVocab,
      vocabTier,
      vocabStage,
      vocabUnitKeys: selectedVocabKeys,
      includeAlphabet,
      alphabetLetters,
      includePhonics,
      phonicsStep,
      phonicsBookIdx,
      includeGrammar,
      grammarStage,
      grammarStartUnitId
    };

    setSubmittingOrder(true);
    try {
      const res = await fetch("/api/print-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: activeStudent.id,
          studentName: activeStudent.name,
          bundleTitle: bundleTitleInput.trim() || autoBundleTitle,
          periodDays,
          layoutMode,
          bindingType,
          copies,
          estimatedPages: pageEstimate.logicalPages,
          bundleConfig,
          recipientName: recipientName.trim(),
          recipientPhone: recipientPhone.trim(),
          postalCode: postalCode.trim() || null,
          addressLine1: addressLine1.trim(),
          addressLine2: addressLine2.trim() || null,
          deliveryMemo: deliveryMemo.trim() || null
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.order) {
        setOrderErr(data.error || "제본·택배 신청을 접수하지 못했습니다.");
        return;
      }
      setOrderMsg(
        `주문 번호 ${data.order.order_code} 로 본원 제본·택배 신청이 접수되었습니다.`
      );
      setShowOrderForm(false);
      await loadPrintOrders();
    } catch {
      setOrderErr("서버와 연결할 수 없습니다.");
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    if (!window.confirm("접수된 제본·택배 신청을 취소할까요?")) return;
    setCancellingId(orderId);
    setOrderErr("");
    try {
      const res = await fetch("/api/print-orders/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setOrderErr(data.error || "주문을 취소하지 못했습니다.");
        return;
      }
      await loadPrintOrders();
    } finally {
      setCancellingId(null);
    }
  };

  const toggleVocabKey = (key: string) => {
    setSelectedVocabKeys((prev) => {
      if (prev.includes(key)) {
        return prev.length > 1 ? prev.filter((k) => k !== key) : prev;
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), key];
      }
      return [...prev, key];
    });
  };

  return (
    <div className="space-y-6">
      {/* Main Configurator Card */}
      <div className="rounded-3xl bg-[#fdfaf2] border border-[#e5dcc9] p-5 md:p-6 space-y-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base md:text-lg font-black text-slate-900">
              맞춤형 통합 학습지 묶음 (매일 하루치 혼합)
            </h3>
            <p className="text-xs font-semibold text-slate-600 mt-0.5">
              학생의 현재 커리큘럼(원서·영단어·알파벳·파닉스·문법)을 자동으로 불러와 맨 앞 원서 본문 + 일차별 혼합 묶음으로 출력하거나 본원 제본·택배를 신청합니다.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {users.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-600">대상 학생</span>
                <select
                  value={activeStudent?.id || ""}
                  onChange={(e) => onSelectStudent(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-[#e5dcc9] bg-white text-xs font-bold text-slate-800 focus:outline-none focus:border-sky-500"
                >
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.grade_label} · {u.level})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              disabled={syncingCurriculum || !activeStudent}
              onClick={() =>
                applyDetectedCurriculum({
                  stu: activeStudent,
                  vc: vocabState,
                  ph: phonicsState,
                  gr: grammarState,
                  islandNum: alphaIslandNum
                })
              }
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-sky-50 border border-sky-200 text-sky-800 text-xs font-bold hover:bg-sky-100 transition disabled:opacity-50 cursor-pointer"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${syncingCurriculum ? "animate-spin" : ""}`} />
              학생 진도 다시 맞춤
            </button>
          </div>
        </div>

        {/* Auto-detected live curriculum strip */}
        {activeStudent && (
          <div className="rounded-2xl bg-white border border-[#e5dcc9] px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
            <span className="font-extrabold text-slate-700">자동 인식된 진도:</span>
            <span className="font-semibold text-slate-700">
              원서 <strong>{selectedBook?.title || "미배정"}</strong> ({bookStartWeek}주차)
            </span>
            <span className="text-slate-300">|</span>
            <span className="font-semibold text-slate-700">
              영단어 <strong>{VOCAB_TIER_OPTIONS.find((t) => t.id === vocabTier)?.label}</strong> ({vocabStage}단계 · {selectedVocabKeys.join(",")})
            </span>
            <span className="text-slate-300">|</span>
            <span className="font-semibold text-slate-700">
              {phonicsState?.progress.track_mode === "phonics"
                ? `파닉스 Step ${phonicsStep}`
                : `문법 Stage ${grammarStage}`}
              {activeStudent.alphabet_enabled ? ` · 알파벳 섬 ${alphaIslandNum}` : ""}
            </span>
          </div>
        )}

        {/* Step 1: Period, Format, Title */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-white border border-[#e5dcc9] p-4 space-y-2.5">
            <div className="text-xs font-extrabold text-slate-700">1. 묶음 기간 선택</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { days: 5 as PrintBundlePeriodDays, label: "1주 (5일)" },
                  { days: 10 as PrintBundlePeriodDays, label: "2주 (10일)" },
                  { days: 20 as PrintBundlePeriodDays, label: "1개월 (20일)" }
                ]
              ).map((p) => (
                <button
                  key={p.days}
                  type="button"
                  onClick={() => setPeriodDays(p.days)}
                  className={`py-2 px-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                    periodDays === p.days
                      ? "bg-sky-600 text-white border-sky-600"
                      : "bg-[#fbf8f2] text-slate-700 border-[#e5dcc9] hover:bg-[#f2ece1]"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <input
              type="text"
              maxLength={120}
              value={bundleTitleInput}
              onChange={(e) => setBundleTitleInput(e.target.value)}
              placeholder="표지 교재 제목"
              className="w-full px-3 py-1.5 rounded-xl border border-[#e5dcc9] bg-[#fbf8f2] text-xs font-bold text-slate-900 focus:outline-none focus:border-sky-500"
            />
          </div>

          <div className="rounded-2xl bg-white border border-[#e5dcc9] p-4 space-y-2.5">
            <div className="text-xs font-extrabold text-slate-700">2. 인쇄 판형 · 여백</div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setLayoutMode("single_a4")}
                className={`py-2 px-2.5 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                  layoutMode === "single_a4"
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-[#fbf8f2] text-slate-700 border-[#e5dcc9]"
                }`}
              >
                A4 1쪽씩
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode("booklet_a5")}
                className={`py-2 px-2.5 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                  layoutMode === "booklet_a5"
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-[#fbf8f2] text-slate-700 border-[#e5dcc9]"
                }`}
              >
                A5 반접기 소책자
              </button>
            </div>
            <div className="flex flex-wrap gap-3 text-xs font-semibold text-slate-700 pt-0.5">
              {layoutMode === "single_a4" && (
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bindingMargin}
                    onChange={(e) => setBindingMargin(e.target.checked)}
                    className="w-3.5 h-3.5 accent-sky-600"
                  />
                  양면 제본 안쪽 여백 적용
                </label>
              )}
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeAnswerKey}
                  onChange={(e) => setIncludeAnswerKey(e.target.checked)}
                  className="w-3.5 h-3.5 accent-sky-600"
                />
                정답지 포함
              </label>
            </div>
          </div>

          <div className="rounded-2xl bg-sky-50/80 border border-sky-200 p-4 flex flex-col justify-between space-y-2">
            <div>
              <div className="text-xs font-extrabold text-sky-900">구성 미리보기 (매일 혼합)</div>
              <p className="text-[11px] font-semibold text-sky-800 mt-1 leading-relaxed">
                표지 + 목차·체크표{includeBook && includeBookStoryFront ? " → 맨 앞 원서 본문" : ""} →{" "}
                <strong>DAY 1~{periodDays}</strong> 하루치씩 혼합
                {includeAnswerKey ? " → 통합 정답지" : ""}
              </p>
            </div>
            <div className="flex items-baseline justify-between pt-2 border-t border-sky-200/70">
              <span className="text-xs font-bold text-sky-900">총 예상 분량</span>
              <span className="text-base font-black text-sky-900">
                약 {pageEstimate.logicalPages}쪽{" "}
                <span className="text-[11px] font-bold text-sky-700">
                  ({layoutMode === "booklet_a5" ? `인쇄 용지 ${pageEstimate.physicalSheets}매` : "A4 기준"})
                </span>
              </span>
            </div>
          </div>
        </div>

        {/* Step 2: 5 Curriculum Module Cards */}
        <div className="space-y-2.5">
          <div className="text-xs font-extrabold text-slate-700">3. 매일 혼합 배치할 학습 영역 선택</div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* 1. Book */}
            <div
              className={`rounded-2xl border p-4 space-y-2.5 transition ${
                includeBook ? "bg-white border-sky-300" : "bg-[#fbf8f2] border-[#e5dcc9] opacity-75"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setIncludeBook((v) => !v)}
                  className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-900 cursor-pointer"
                >
                  {includeBook ? (
                    <CheckSquare className="w-4 h-4 text-sky-600" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400" />
                  )}
                  원서 읽기 · 활동지
                </button>
                <span className="text-[11px] font-bold text-slate-500">매일 본문 + 1일 1활동</span>
              </div>

              {includeBook && (
                <div className="space-y-2 pt-1">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={selectedBookId}
                      onChange={(e) => setSelectedBookId(e.target.value)}
                      className="sm:col-span-2 px-2.5 py-1.5 rounded-xl border border-[#e5dcc9] bg-[#fbf8f2] text-xs font-bold text-slate-800"
                    >
                      {books.map((b) => (
                        <option key={b.id} value={b.id}>
                          [{b.level}] {b.title}
                        </option>
                      ))}
                    </select>
                    <select
                      value={bookStartWeek}
                      onChange={(e) => setBookStartWeek(Number(e.target.value) as 1 | 2 | 3 | 4)}
                      className="px-2.5 py-1.5 rounded-xl border border-[#e5dcc9] bg-[#fbf8f2] text-xs font-bold text-slate-800"
                    >
                      {[1, 2, 3, 4].map((w) => (
                        <option key={w} value={w}>
                          {w}주차부터 시작
                        </option>
                      ))}
                    </select>
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeBookStoryFront}
                      onChange={(e) => setIncludeBookStoryFront(e.target.checked)}
                      className="w-3.5 h-3.5 accent-sky-600"
                    />
                    원서 본문 전체를 맨 앞에 배치 (매일 읽기용 · {estimatedStoryPages}쪽)
                  </label>
                </div>
              )}
            </div>

            {/* 2. Vocab */}
            <div
              className={`rounded-2xl border p-4 space-y-2.5 transition ${
                includeVocab ? "bg-white border-sky-300" : "bg-[#fbf8f2] border-[#e5dcc9] opacity-75"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setIncludeVocab((v) => !v)}
                  className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-900 cursor-pointer"
                >
                  {includeVocab ? (
                    <CheckSquare className="w-4 h-4 text-sky-600" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400" />
                  )}
                  영단어 매일 학습 · 주간 점검
                </button>
                <span className="text-[11px] font-bold text-slate-500">최대 4유닛 병합</span>
              </div>

              {includeVocab && (
                <div className="space-y-2 pt-1">
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={vocabTier}
                      onChange={(e) => setVocabTier(e.target.value as ExtendedVocabTier)}
                      className="px-2.5 py-1.5 rounded-xl border border-[#e5dcc9] bg-[#fbf8f2] text-xs font-bold text-slate-800"
                    >
                      {VOCAB_TIER_OPTIONS.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={vocabStage}
                      disabled={vocabTier === "mid_advanced"}
                      onChange={(e) => setVocabStage(Number(e.target.value) as 1 | 2 | 3)}
                      className="px-2.5 py-1.5 rounded-xl border border-[#e5dcc9] bg-[#fbf8f2] text-xs font-bold text-slate-800 disabled:opacity-50"
                    >
                      <option value={1}>1단계 (기본 알파벳·DAY)</option>
                      <option value={2}>2단계 (의미 확장)</option>
                      <option value={3}>3단계 (파생·접사)</option>
                    </select>
                  </div>

                  {vocabUnitList.length > 0 && (
                    <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto pt-0.5">
                      {vocabUnitList.slice(0, 40).map((u) => {
                        const key = vocabStage === 1 ? u.unit_key : u.id;
                        const active = selectedVocabKeys.includes(key);
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => toggleVocabKey(key)}
                            className={`px-2 py-0.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                              active
                                ? "bg-sky-600 text-white border-sky-600"
                                : "bg-[#fbf8f2] text-slate-700 border-[#e5dcc9]"
                            }`}
                          >
                            {vocabStage === 1 ? u.unit_key : u.title_kr || u.unit_key}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 3. Alphabet */}
            <div
              className={`rounded-2xl border p-4 space-y-2 transition ${
                includeAlphabet ? "bg-white border-sky-300" : "bg-[#fbf8f2] border-[#e5dcc9] opacity-75"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setIncludeAlphabet((v) => !v)}
                  className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-900 cursor-pointer"
                >
                  {includeAlphabet ? (
                    <CheckSquare className="w-4 h-4 text-sky-600" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400" />
                  )}
                  알파벳 획순 · 순서 (유치·초기)
                </button>
                <span className="text-[11px] font-bold text-slate-500">하루 1~2글자</span>
              </div>

              {includeAlphabet && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {ALPHABET_ISLANDS.map((isl) => {
                    const active =
                      isl.letters.length === alphabetLetters.length &&
                      isl.letters.every((c, i) => c === alphabetLetters[i]);
                    return (
                      <button
                        key={isl.id}
                        type="button"
                        onClick={() => setAlphabetLetters(isl.letters)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                          active
                            ? "bg-sky-600 text-white border-sky-600"
                            : "bg-[#fbf8f2] text-slate-700 border-[#e5dcc9]"
                        }`}
                      >
                        {isl.titleKr} ({isl.letters[0]}–{isl.letters[isl.letters.length - 1]})
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() =>
                      setAlphabetLetters(ALPHABET_ISLANDS.flatMap((i) => i.letters))
                    }
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                      alphabetLetters.length === 26
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-[#fbf8f2] text-slate-700 border-[#e5dcc9]"
                    }`}
                  >
                    전체 A–Z
                  </button>
                </div>
              )}
            </div>

            {/* 4. Phonics + Grammar */}
            <div className="rounded-2xl border border-[#e5dcc9] bg-white p-4 space-y-3">
              {/* Phonics */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setIncludePhonics((v) => !v)}
                    className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-900 cursor-pointer"
                  >
                    {includePhonics ? (
                      <CheckSquare className="w-4 h-4 text-sky-600" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-400" />
                    )}
                    파닉스 · 사이트워드
                  </button>
                  {includePhonics && (
                    <div className="flex items-center gap-1.5">
                      <select
                        value={phonicsStep}
                        onChange={(e) => setPhonicsStep(Number(e.target.value) as 1 | 2 | 3 | 4)}
                        className="px-2 py-1 rounded-lg border border-[#e5dcc9] bg-[#fbf8f2] text-[11px] font-bold"
                      >
                        {PHONICS_STEPS.map((st) => (
                          <option key={st.step} value={st.step}>
                            Step {st.step} · {st.titleKr}
                          </option>
                        ))}
                      </select>
                      <select
                        value={phonicsBookIdx}
                        onChange={(e) => setPhonicsBookIdx(Number(e.target.value) as 1 | 2 | 3)}
                        className="px-2 py-1 rounded-lg border border-[#e5dcc9] bg-[#fbf8f2] text-[11px] font-bold"
                      >
                        {[1, 2, 3].map((idx) => (
                          <option key={idx} value={idx}>
                            {idx}권 · {getPhonicsBookByStepIdx(phonicsStep, idx as 1 | 2 | 3).title}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>

              <div className="border-t border-[#e5dcc9]" />

              {/* Grammar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setIncludeGrammar((v) => !v)}
                    className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-900 cursor-pointer"
                  >
                    {includeGrammar ? (
                      <CheckSquare className="w-4 h-4 text-sky-600" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-400" />
                    )}
                    스토리 문법 (3일 1단원 순환)
                  </button>
                  {includeGrammar && (
                    <div className="flex items-center gap-1.5">
                      <select
                        value={grammarStage}
                        onChange={(e) => setGrammarStage(Number(e.target.value))}
                        className="px-2 py-1 rounded-lg border border-[#e5dcc9] bg-[#fbf8f2] text-[11px] font-bold"
                      >
                        {READY_GRAMMAR_STAGES.map((st) => (
                          <option key={st.stage} value={st.stage}>
                            Stage {st.stage} · {st.titleKr}
                          </option>
                        ))}
                      </select>
                      <select
                        value={grammarStartUnitId}
                        onChange={(e) => setGrammarStartUnitId(e.target.value)}
                        className="px-2 py-1 rounded-lg border border-[#e5dcc9] bg-[#fbf8f2] text-[11px] font-bold"
                      >
                        {grammarStageUnits.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.order}단원부터
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {bundleNotice && (
          <div className="px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
            {bundleNotice}
          </div>
        )}
        {bundleError && (
          <div className="px-4 py-2.5 rounded-xl bg-danger-50 border border-danger-200 text-xs font-semibold text-danger-700">
            {bundleError}
          </div>
        )}

        {/* Primary Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#e5dcc9]">
          <div className="text-xs text-slate-600 font-semibold">
            직접 출력하거나 본원에 제본·택배를 신청할 수 있습니다.
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleOpenOrderForm}
              className="px-4 py-2.5 rounded-full bg-white border border-slate-300 hover:bg-[#f2ece1] text-slate-900 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Package className="w-4 h-4 text-sky-700" />
              본원 제본 · 택배 신청
            </button>
            <button
              type="button"
              disabled={printingBundle}
              onClick={() => void handlePrintBundle()}
              className="btn-slate-glass px-5 py-2.5 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              {printingBundle
                ? "통합 PDF 준비 중..."
                : `통합 학습지 PDF 인쇄 (약 ${pageEstimate.logicalPages}쪽)`}
            </button>
          </div>
        </div>
      </div>

      {/* HQ Print & Binding Order Form */}
      {showOrderForm && (
        <div
          ref={orderSectionRef}
          className="rounded-3xl bg-white border border-sky-300 p-5 md:p-6 space-y-4 shadow-xs"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#e5dcc9]">
            <div className="flex items-center gap-2">
              <Truck className="w-5 h-5 text-sky-700" />
              <div>
                <h4 className="text-sm md:text-base font-black text-slate-900">
                  본원 제본 · 택배 신청서
                </h4>
                <p className="text-xs text-slate-500">
                  현재 설정된 {periodDays}일 맞춤 묶음 사양 그대로 본원에서 인쇄·제본하여 발송해 드립니다.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowOrderForm(false)}
              className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              닫기
            </button>
          </div>

          <form onSubmit={handleSubmitOrder} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">제본 방식</label>
                <select
                  value={bindingType}
                  onChange={(e) => setBindingType(e.target.value as PrintOrderBindingType)}
                  className="w-full px-3 py-2 rounded-xl border border-[#e5dcc9] bg-[#fbf8f2] text-xs font-bold text-slate-900"
                >
                  <option value="spring">스프링 제본 (펼쳐 쓰기 편함)</option>
                  <option value="wireless">무선 책 제본 (깔끔한 책등)</option>
                  <option value="booklet_staple">중철 반접기 소책자 (A5)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">신청 부수 (권)</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={copies}
                  onChange={(e) => setCopies(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                  className="w-full px-3 py-2 rounded-xl border border-[#e5dcc9] bg-white text-xs font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">예상 규격</label>
                <div className="px-3 py-2 rounded-xl border border-[#e5dcc9] bg-[#fbf8f2] text-xs font-bold text-slate-700">
                  {periodDays}일 · 약 {pageEstimate.logicalPages}쪽 ·{" "}
                  {layoutMode === "booklet_a5" ? "A5" : "A4"}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">받는 분 성함</label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="예: 김바다 원장 / 학부모 성함"
                  className="w-full px-3 py-2 rounded-xl border border-[#e5dcc9] bg-white text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">연락처</label>
                <input
                  type="text"
                  required
                  maxLength={30}
                  value={recipientPhone}
                  onChange={(e) => setRecipientPhone(e.target.value)}
                  placeholder="010-0000-0000"
                  className="w-full px-3 py-2 rounded-xl border border-[#e5dcc9] bg-white text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">우편번호 (선택)</label>
                <input
                  type="text"
                  maxLength={12}
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  placeholder="예: 06234"
                  className="w-full px-3 py-2 rounded-xl border border-[#e5dcc9] bg-white text-xs text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">기본 배송 주소</label>
                <input
                  type="text"
                  required
                  maxLength={180}
                  value={addressLine1}
                  onChange={(e) => setAddressLine1(e.target.value)}
                  placeholder="도로명 또는 지번 주소"
                  className="w-full px-3 py-2 rounded-xl border border-[#e5dcc9] bg-white text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">상세 주소 (선택)</label>
                <input
                  type="text"
                  maxLength={180}
                  value={addressLine2}
                  onChange={(e) => setAddressLine2(e.target.value)}
                  placeholder="층/호수, 학원명 등"
                  className="w-full px-3 py-2 rounded-xl border border-[#e5dcc9] bg-white text-xs text-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">요청 메모 (선택)</label>
              <input
                type="text"
                maxLength={300}
                value={deliveryMemo}
                onChange={(e) => setDeliveryMemo(e.target.value)}
                placeholder="표지 요청사항, 배송 시 유의사항 등"
                className="w-full px-3 py-2 rounded-xl border border-[#e5dcc9] bg-white text-xs text-slate-900"
              />
            </div>

            {orderErr && (
              <p className="text-xs font-semibold text-danger-600">{orderErr}</p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="submit"
                disabled={submittingOrder}
                className="px-5 py-2.5 rounded-full bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold disabled:opacity-50 cursor-pointer"
              >
                {submittingOrder ? "접수 중..." : "제본 · 택배 신청 확정"}
              </button>
            </div>
          </form>
        </div>
      )}

      {orderMsg && (
        <div className="px-4 py-3 rounded-2xl bg-success-50 border border-success-200 text-xs font-bold text-success-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{orderMsg}</span>
        </div>
      )}

      {/* My Orders History */}
      <div className="rounded-3xl bg-white border border-[#e5dcc9] p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-slate-700" />
            <h4 className="text-sm font-black text-slate-900">제본 · 택배 신청 내역</h4>
          </div>
          <button
            type="button"
            disabled={ordersLoading}
            onClick={() => void loadPrintOrders()}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#fbf8f2] border border-[#e5dcc9] text-xs font-bold text-slate-700 hover:bg-[#f2ece1] cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${ordersLoading ? "animate-spin" : ""}`} />
            새로고침
          </button>
        </div>

        {orders.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">
            아직 신청한 제본·택배 내역이 없습니다.
          </p>
        ) : (
          <div className="divide-y divide-[#e5dcc9]">
            {orders.map((ord) => {
              const stMeta = ORDER_STATUS_META[ord.status] || ORDER_STATUS_META.requested;
              return (
                <div
                  key={ord.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-slate-800">{ord.order_code}</span>
                      <span className={`px-2 py-0.5 rounded-full border text-[11px] font-bold ${stMeta.cls}`}>
                        {stMeta.label}
                      </span>
                      <span className="text-slate-500">{formatDateTimeShort(ord.created_at)}</span>
                    </div>
                    <div className="font-bold text-slate-900">
                      {ord.bundle_title} ·{" "}
                      <span className="font-semibold text-slate-600">
                        {ord.student_name} · {BINDING_LABELS[ord.binding_type] || ord.binding_type} · {ord.copies}권 ({ord.estimated_pages}쪽)
                      </span>
                    </div>
                    <div className="text-slate-500">
                      배송지: {ord.recipient_name} ({ord.recipient_phone}) · {ord.address_line1}{" "}
                      {ord.address_line2 || ""}
                    </div>
                    {(ord.tracking_carrier || ord.tracking_number) && (
                      <div className="font-bold text-sky-800">
                        송장 안내: {ord.tracking_carrier || "택배"} {ord.tracking_number || ""}
                      </div>
                    )}
                    {ord.admin_note && (
                      <div className="text-slate-600">본원 안내: {ord.admin_note}</div>
                    )}
                  </div>

                  {ord.status === "requested" && (
                    <button
                      type="button"
                      disabled={cancellingId === ord.id}
                      onClick={() => void handleCancelOrder(ord.id)}
                      className="px-3 py-1.5 rounded-full border border-danger-200 bg-danger-50 hover:bg-danger-100 text-danger-700 font-bold disabled:opacity-50 cursor-pointer"
                    >
                      {cancellingId === ord.id ? "취소 중..." : "신청 취소"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
