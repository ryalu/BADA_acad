import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  Printer,
  RefreshCw,
  RotateCcw,
  Volume2
} from "lucide-react";
import type {
  Academy,
  Book,
  SeasonalSong,
  StudentAlphabetProgress,
  StudentGrammarState,
  StudentPhonicsState,
  StudentRecording,
  StudentStudyLogsPayload,
  StudentUser,
  StudentVocabState,
  StudyLogDailySummary,
  StudyLogEntry,
  StudyLogWeakItem,
  TeacherAccount,
  TeacherQuestion
} from "../../types";
import type { TeacherTab } from "../TeacherDashboard";
import { ALPHABET_ISLANDS } from "../../data/alphabetCurriculum";
import { getStudentCurrentWeek } from "../../utils/bookHelpers";
import { playSoftTone } from "../../utils/speech";
import {
  formatKoreanDateShort,
  formatSimpleStageLabel,
  getMonthRangeForOffset,
  getRecentRange,
  getSessionTypeLabel,
  SESSION_TYPE_LABEL_KR,
  summarizeFocusRecommendations
} from "../../utils/teacherHelpers";
import { buildStructuredLearningReport } from "../../utils/reportBuilder";
import { printAlphabetWorksheetHtml } from "./alphabetWorksheetPrinter";
import { printPhonicsWorksheetHtml } from "./phonicsWorksheetPrinter";
import { TeacherGrammarPanel } from "./TeacherGrammarPanel";
import { TeacherPhonicsPanel } from "./TeacherPhonicsPanel";
import { TeacherVocabPanel } from "./TeacherVocabPanel";
import { TeacherWeeklyReportPanel } from "./TeacherWeeklyReportPanel";
import type { WorksheetSectionId } from "./TeacherWorksheetsTab";
import { printBookWorksheetHtml, type WorksheetPrintMode } from "./worksheetPrinter";

interface TeacherCoachingTabProps {
  users: StudentUser[];
  books: Book[];
  seasonalSongs?: SeasonalSong[];
  academy?: Academy | null;
  loggedTeacher?: TeacherAccount;
  currentUser: StudentUser;
  currentBook?: Book;
  canUseAi?: boolean;
  onSelectStudent: (userId: string) => void;
  onChangeTab: (tab: TeacherTab) => void;
  onOpenWorksheets?: (section: WorksheetSectionId) => void;
  onDataUpdated: (payload: { users?: StudentUser[]; books?: Book[] }) => void;
}

type CoachingSubTab = "overview" | "report" | "manage";

export const TeacherCoachingTab: React.FC<TeacherCoachingTabProps> = ({
  users,
  books,
  seasonalSongs = [],
  academy = null,
  loggedTeacher,
  currentUser,
  currentBook,
  canUseAi = true,
  onSelectStudent,
  onChangeTab,
  onOpenWorksheets,
  onDataUpdated
}) => {
  const [subTab, setSubTab] = useState<CoachingSubTab>("overview");
  const [showRawLogs, setShowRawLogs] = useState(false);
  const [reviewingRecId, setReviewingRecId] = useState<string | null>(null);
  const [periodDays, setPeriodDays] = useState<7 | 14 | 30>(7);
  const [sessionFilter, setSessionFilter] = useState<string>("ALL");

  const [recent7Stats, setRecent7Stats] = useState<{
    days: number;
    count: number;
    weakItems: StudyLogWeakItem[];
  }>({ days: 0, count: 0, weakItems: [] });

  const [logsLoading, setLogsLoading] = useState(false);
  const [logs, setLogs] = useState<StudyLogEntry[]>([]);
  const [dailySummary, setDailySummary] = useState<StudyLogDailySummary[]>([]);
  const [weakItemCounts, setWeakItemCounts] = useState<StudyLogWeakItem[]>([]);

  const [phonicsState, setPhonicsState] = useState<StudentPhonicsState | null>(null);
  const [vocabState, setVocabState] = useState<StudentVocabState | null>(null);
  const [grammarState, setGrammarState] = useState<StudentGrammarState | null>(null);
  const [alphaProg, setAlphaProg] = useState<StudentAlphabetProgress | null>(null);
  const [printingBookMode, setPrintingBookMode] = useState<string | null>(null);

  const [coachQuestions, setCoachQuestions] = useState<TeacherQuestion[]>([]);
  const [studentRecordings, setStudentRecordings] = useState<StudentRecording[]>([]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const fetchStudentRecordings = async (uid = currentUser.id) => {
    if (!uid) return;
    try {
      const r = await fetch(`/api/recordings?userId=${encodeURIComponent(uid)}`);
      if (!r.ok) return;
      const data = await r.json();
      if (data?.recordings) setStudentRecordings(data.recordings);
    } catch {
      // ignore transient network errors
    }
  };

  useEffect(() => {
    void fetchStudentRecordings(currentUser.id);
  }, [currentUser.id, users]);

  useEffect(() => {
    let active = true;
    const loadStates = async () => {
      const range7 = getRecentRange(7);
      try {
        const [phRes, vcRes, grRes, log7Res, alRes] = await Promise.all([
          fetch(`/api/phonics/state?userId=${encodeURIComponent(currentUser.id)}`),
          fetch(`/api/vocab/state?userId=${encodeURIComponent(currentUser.id)}`),
          fetch(
            `/api/grammar/state?userId=${encodeURIComponent(
              currentUser.id
            )}&bookId=${encodeURIComponent(currentBook?.id || "")}`
          ),
          fetch(
            `/api/students/study-logs?userId=${encodeURIComponent(
              currentUser.id
            )}&startDate=${encodeURIComponent(range7.startDate)}&endDate=${encodeURIComponent(
              range7.endDate
            )}&limit=100`
          ),
          currentUser.alphabet_enabled
            ? fetch(`/api/alphabet/progress?userId=${encodeURIComponent(currentUser.id)}`)
            : Promise.resolve(null)
        ]);

        if (!active) return;

        if (phRes.ok) {
          const d = await phRes.json();
          if (active && d.ok) {
            const { ok: _ok, ...rest } = d;
            setPhonicsState(rest as StudentPhonicsState);
          }
        }
        if (vcRes.ok) {
          const d = await vcRes.json();
          if (active && d.ok) {
            const { ok: _ok, ...rest } = d;
            setVocabState(rest as StudentVocabState);
          }
        }
        if (grRes.ok) {
          const d = await grRes.json();
          if (active && d.ok) {
            setGrammarState({
              progress: d.progress,
              todayKst: d.todayKst,
              warmupDoneToday: d.warmupDoneToday,
              lessonDoneToday: d.lessonDoneToday,
              stageBossReady: Boolean(d.stageBossReady),
              currentUnitDay: Number(d.currentUnitDay || 1) as 1 | 2 | 3,
              bookGrammar: d.bookGrammar
            });
          }
        }
        if (log7Res.ok) {
          const d = (await log7Res.json()) as Partial<StudentStudyLogsPayload> & { ok?: boolean };
          if (active && d.ok) {
            setRecent7Stats({
              days: Array.isArray(d.dailySummary) ? d.dailySummary.length : 0,
              count: Array.isArray(d.logs) ? d.logs.length : 0,
              weakItems: Array.isArray(d.weakItemCounts) ? d.weakItemCounts : []
            });
          }
        }
        if (alRes && alRes.ok) {
          const d = await alRes.json();
          if (active && d.ok && d.progress) {
            setAlphaProg(d.progress as StudentAlphabetProgress);
          }
        } else if (!currentUser.alphabet_enabled) {
          setAlphaProg(null);
        }
      } catch {
        // ignore transient network error
      }
    };
    void loadStates();
    return () => {
      active = false;
    };
  }, [currentUser.id, currentUser.alphabet_enabled, currentBook?.id]);

  useEffect(() => {
    let active = true;
    const loadPeriodLogs = async () => {
      const range = getRecentRange(periodDays);
      setLogsLoading(true);
      try {
        const res = await fetch(
          `/api/students/study-logs?userId=${encodeURIComponent(
            currentUser.id
          )}&startDate=${encodeURIComponent(range.startDate)}&endDate=${encodeURIComponent(
            range.endDate
          )}&limit=200`
        );
        if (!res.ok) return;
        const data = (await res.json()) as Partial<StudentStudyLogsPayload> & { ok?: boolean };
        if (!active || !data.ok) return;
        setLogs(Array.isArray(data.logs) ? data.logs : []);
        setDailySummary(Array.isArray(data.dailySummary) ? data.dailySummary : []);
        setWeakItemCounts(Array.isArray(data.weakItemCounts) ? data.weakItemCounts : []);
      } catch {
        // ignore transient network error
      } finally {
        if (active) setLogsLoading(false);
      }
    };
    void loadPeriodLogs();
    return () => {
      active = false;
    };
  }, [currentUser.id, periodDays]);

  const loadCoachingQuestions = async () => {
    if (!canUseAi || !currentBook) return;
    try {
      const res = await fetch("/api/teacher/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentName: currentUser.name,
          bookTitle: currentBook.title,
          weakPoints: currentUser.weaknesses,
          strongPoints: currentUser.strengths,
          coreExpressions: currentBook.core_expressions || []
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.questions) setCoachQuestions(data.questions);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (canUseAi && currentBook) {
      void loadCoachingQuestions();
    } else {
      setCoachQuestions([]);
    }
  }, [currentUser.id, currentBook?.id, canUseAi]);

  useEffect(() => {
    if (subTab !== "manage" || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "#0284c7";
    ctx.lineWidth = 8;
    ctx.strokeRect(18, 18, w - 36, h - 36);

    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 2;
    ctx.strokeRect(30, 30, w - 60, h - 60);

    ctx.fillStyle = "#0369a1";
    ctx.font = "bold 18px 'Noto Sans KR', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("BADA ENGLISH ACADEMY", w / 2, 78);

    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 34px 'Noto Sans KR', sans-serif";
    ctx.fillText("영어 원서 완독 수료증", w / 2, 130);

    ctx.fillStyle = "#475569";
    ctx.font = "16px 'Noto Sans KR', sans-serif";
    ctx.fillText("위 학생은 4주 원서 리딩 및 스피킹 과정을 성실히 수료하였습니다.", w / 2, 175);

    ctx.fillStyle = "#0284c7";
    ctx.font = "bold 36px 'Noto Sans KR', sans-serif";
    ctx.fillText(currentUser.name, w / 2, 240);

    ctx.fillStyle = "#334155";
    ctx.font = "16px 'Noto Sans KR', sans-serif";
    ctx.fillText(`${currentUser.grade_label} · ${currentUser.level}`, w / 2, 275);
    ctx.fillText(`수료 원서: ${currentBook ? currentBook.title : "BADA 자유 독서"}`, w / 2, 315);
    ctx.fillText(
      `유창성 성장: ${currentUser.w1_wpm} WPM → ${currentUser.w4_wpm} WPM`,
      w / 2,
      350
    );

    const todayStr = new Date().toLocaleDateString("ko-KR");
    ctx.fillStyle = "#64748b";
    ctx.font = "14px 'Noto Sans KR', sans-serif";
    ctx.fillText(`발급일: ${todayStr} · BADA English 원장`, w / 2, 445);
  }, [subTab, currentUser, currentBook]);

  const handleManualProgressChange = async (weekNum: 1 | 2 | 3 | 4, progressVal: number) => {
    const res = await fetch("/api/students/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: currentUser.id,
        [`progress_w${weekNum}`]: progressVal
      })
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      onDataUpdated({ users: data.users });
      playSoftTone(720, 0.12);
    }
  };

  const handlePrintBookQuick = async (mode: WorksheetPrintMode) => {
    if (!currentBook) return;
    const preWin = window.open("", "_blank", "width=1060,height=920");
    if (preWin) {
      preWin.document.write(
        `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>준비 중...</title></head>` +
          `<body style="font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:90vh;color:#334155;">` +
          `<div style="text-align:center;"><div style="font-size:18px;font-weight:700;margin-bottom:6px;">활동지를 준비하고 있습니다...</div>` +
          `<div style="font-size:13px;color:#64748b;">《${currentBook.title}》 데이터를 불러오는 중입니다.</div></div></body></html>`
      );
    }
    setPrintingBookMode(mode);
    try {
      const res = await fetch("/api/books/worksheets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookId: currentBook.id, force: false })
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.worksheets) {
        if (preWin && !preWin.closed) preWin.close();
        return;
      }
      printBookWorksheetHtml({
        weekKey: mode,
        targetBook: currentBook,
        worksheets: data.worksheets,
        pageIllustrations: Array.isArray(data.page_illustrations)
          ? data.page_illustrations
          : currentBook.page_illustrations || [],
        studentName: currentUser.name,
        nameMode: "student",
        preOpenedWindow: preWin
      });
    } catch {
      if (preWin && !preWin.closed) preWin.close();
    } finally {
      setPrintingBookMode(null);
    }
  };

  const handlePrintPhonicsQuick = (checkOnly: boolean) => {
    const step = phonicsState?.progress.current_step || 1;
    const bookIdx = phonicsState?.progress.current_book_idx || 1;
    const preOpenedWindow = window.open("", "_blank", "width=1060,height=920");
    printPhonicsWorksheetHtml({
      step,
      scope: "book",
      bookIdx,
      sightWordScope: "book",
      activities: checkOnly
        ? ["step_check"]
        : [
            "phoneme_trace",
            "sound_find",
            "blend_write",
            "word_match",
            "sight_words",
            "story_read"
          ],
      showMouthImages: true,
      includeAnswerKey: checkOnly,
      studentName: currentUser.name,
      nameMode: "student",
      assetOrigin: window.location.origin,
      preOpenedWindow
    });
  };

  const handlePrintAlphabetQuick = () => {
    const islIdx = Math.max(0, Math.min(4, (alphaProg?.current_island || 1) - 1));
    const island = ALPHABET_ISLANDS[islIdx] || ALPHABET_ISLANDS[0];
    const preOpenedWindow = window.open("", "_blank", "width=1060,height=920");
    printAlphabetWorksheetHtml({
      letters: island.letters,
      rangeLabel: island.titleKr,
      includeTracing: true,
      includeMatching: true,
      includeSequencing: true,
      studentName: currentUser.name,
      nameMode: "student",
      assetOrigin: window.location.origin,
      preOpenedWindow
    });
  };

  const activeWeek = getStudentCurrentWeek(currentUser);
  const activeWeekProg = Number(currentUser[`progress_w${activeWeek}` as keyof StudentUser] || 0);
  const activeTrackLabel =
    phonicsState?.progress.track_mode === "phonics"
      ? `파닉스 Step ${phonicsState.progress.current_step || 1}`
      : `문법 Stage ${grammarState?.progress.current_stage || 1}`;

  const vocabUnitText = vocabState
    ? vocabState.progress.current_stage === 1
      ? `1단계 · ${vocabState.progress.current_unit_key}`
      : vocabState.progress.current_stage === 2
        ? `2단계 · ${vocabState.progress.current_s2_unit}`
        : `3단계 · ${vocabState.progress.current_s3_unit}`
    : "불러오는 중";

  const filteredPeriodLogs = useMemo(
    () =>
      sessionFilter === "ALL"
        ? logs
        : logs.filter((lg) => lg.session_type === sessionFilter),
    [logs, sessionFilter]
  );

  const groupedPeriodLogs = useMemo(() => {
    const groups: Array<{ date: string; items: StudyLogEntry[] }> = [];
    const byDate = new Map<string, StudyLogEntry[]>();
    for (const lg of filteredPeriodLogs) {
      let arr = byDate.get(lg.study_date);
      if (!arr) {
        arr = [];
        byDate.set(lg.study_date, arr);
        groups.push({ date: lg.study_date, items: arr });
      }
      arr.push(lg);
    }
    return groups;
  }, [filteredPeriodLogs]);

  const availableSessionTypes = useMemo(
    () => Array.from(new Set(logs.map((lg) => lg.session_type))),
    [logs]
  );

  const handleToggleRecordingReviewed = async (rec: StudentRecording, reviewed: boolean) => {
    setReviewingRecId(rec.id);
    try {
      const res = await fetch("/api/recordings/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recordingId: rec.id, reviewed })
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        const nextReviewedAt = data.recording?.reviewed_at || null;
        setStudentRecordings((prev) =>
          prev.map((item) =>
            item.id === rec.id ? { ...item, reviewed_at: nextReviewedAt } : item
          )
        );
        playSoftTone(reviewed ? 780 : 540, 0.12);
      }
    } finally {
      setReviewingRecId(null);
    }
  };

  const overviewReport = useMemo(() => {
    const r = getRecentRange(periodDays);
    const curMonth = getMonthRangeForOffset(0);
    return buildStructuredLearningReport({
      periodType: periodDays >= 28 ? "monthly" : "weekly",
      periodKey: periodDays >= 28 ? curMonth.periodKey : r.startDate,
      periodLabelKr: `최근 ${periodDays}일`,
      shortRangeKr: `${r.startDate.slice(5)} ~ ${r.endDate.slice(5)}`,
      startDate: r.startDate,
      endDate: r.endDate,
      totalDays: periodDays,
      academyName: academy?.name || "BADA 영어",
      teacherName: loggedTeacher?.name || "담당 선생님",
      student: currentUser,
      book: currentBook,
      logs,
      prevLogs: [],
      vocabState,
      phonicsState,
      grammarState,
      alphaProg,
      recordings: studentRecordings
    });
  }, [
    periodDays,
    academy?.name,
    loggedTeacher?.name,
    currentUser,
    currentBook,
    logs,
    vocabState,
    phonicsState,
    grammarState,
    alphaProg,
    studentRecordings
  ]);

  const unreviewedRecCount = studentRecordings.filter(
    (r) => Boolean(r.audio_data_url) && !r.reviewed_at
  ).length;

  const focusRecommendations = useMemo(
    () => summarizeFocusRecommendations(weakItemCounts, dailySummary, logs),
    [weakItemCounts, dailySummary, logs]
  );

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#e5dcc9]">
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => onChangeTab("home")}
            className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            학생 목록으로
          </button>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-2xl font-bold text-slate-900">{currentUser.name}</h2>
            <span className="px-2.5 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-xs font-bold text-sky-800">
              {currentUser.grade_label} · {formatSimpleStageLabel(currentUser.level)}
            </span>
            <span className="text-xs font-semibold text-slate-600">
              {currentBook ? `《${currentBook.title}》` : "원서 미배정"}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="coachingStudentSelect" className="text-xs font-bold text-slate-600">
            학생 전환
          </label>
          <select
            id="coachingStudentSelect"
            value={currentUser.id}
            onChange={(e) => onSelectStudent(e.target.value)}
            className="px-3.5 py-2 rounded-xl bg-white border border-[#e5dcc9] focus:outline-none focus:border-sky-500 text-xs font-bold text-slate-900"
          >
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} ({formatSimpleStageLabel(u.level)})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 4-Card Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#e5dcc9] rounded-2xl p-3.5">
          <div className="text-[11px] font-bold text-slate-500">현재 단계</div>
          <div className="text-sm font-black text-slate-900 mt-1">
            {formatSimpleStageLabel(currentUser.level)}
          </div>
          <div className="text-[11px] font-semibold text-sky-700 mt-0.5">
            {activeTrackLabel}
            {currentUser.alphabet_enabled ? " · 알파벳 ON" : ""}
          </div>
        </div>

        <div className="bg-white border border-[#e5dcc9] rounded-2xl p-3.5">
          <div className="text-[11px] font-bold text-slate-500">배정 원서</div>
          <div className="text-sm font-black text-slate-900 mt-1 truncate">
            {currentBook ? currentBook.title : "미배정"}
          </div>
          <div className="text-[11px] font-semibold text-slate-600 mt-0.5">
            {currentBook
              ? `${activeWeek}주차 · ${Math.min(5, Math.floor(activeWeekProg / 20))}/5회`
              : "목록에서 배정 가능"}
          </div>
        </div>

        <div className="bg-white border border-[#e5dcc9] rounded-2xl p-3.5">
          <div className="text-[11px] font-bold text-slate-500">최근 7일 학습</div>
          <div className="text-sm font-black text-success-700 mt-1">
            {recent7Stats.days}일 · {recent7Stats.count}회
          </div>
          <div className="text-[11px] font-semibold text-slate-500 mt-0.5">
            {recent7Stats.count > 0 ? "자동 적재 기준" : "아직 기록 없음"}
          </div>
        </div>

        <div className="bg-white border border-[#e5dcc9] rounded-2xl p-3.5">
          <div className="text-[11px] font-bold text-slate-500">보강 포인트</div>
          <div className="text-xs font-extrabold text-danger-700 mt-1.5 line-clamp-2">
            {recent7Stats.weakItems.length > 0
              ? recent7Stats.weakItems
                  .slice(0, 3)
                  .map((w) => w.item)
                  .join(", ")
              : "없음"}
          </div>
        </div>
      </div>

      {/* 3 Action-First Sub-tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            {
              id: "overview",
              label:
                unreviewedRecCount > 0
                  ? `학습 결과 한눈에 (새 녹음 ${unreviewedRecCount})`
                  : "학습 결과 한눈에"
            },
            { id: "report", label: "학부모 리포트" },
            { id: "manage", label: "학습지 · 진도 관리" }
          ] as { id: CoachingSubTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`px-4 py-2 rounded-full text-xs font-extrabold transition cursor-pointer ${
              subTab === tab.id
                ? "btn-slate-glass"
                : "bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 1. Unified Student Result Overview (Default) */}
      {subTab === "overview" && (
        <div className="space-y-5">
          {/* Period selector */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center rounded-xl bg-[#f2ece1] p-1 border border-[#e5dcc9]">
              {([7, 14, 30] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setPeriodDays(d)}
                  className={`px-3 py-1 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                    periodDays === d
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  최근 {d}일
                </button>
              ))}
            </div>
            <div className="text-xs font-semibold text-slate-600">
              {overviewReport.summary.headlineKr}
            </div>
          </div>

          {/* 4 Domain Achievement Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {overviewReport.domains.map((d) => (
              <div
                key={d.id}
                className="bg-white border border-[#e5dcc9] rounded-2xl p-4 space-y-2"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-black text-slate-900">{d.titleKr}</span>
                  <span className="text-xs font-extrabold text-[#0284c7]">{d.primaryMetric}</span>
                </div>
                <div className="text-xs font-bold text-slate-700">{d.subtitleKr}</div>
                <div className="text-[11px] text-slate-500">
                  {d.statusText}
                  {d.secondaryMetric ? ` · ${d.secondaryMetric}` : ""}
                </div>
                {typeof d.progressPct === "number" && (
                  <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#2b6960]"
                      style={{ width: `${Math.max(4, Math.min(100, d.progressPct))}%` }}
                    />
                  </div>
                )}
                {d.weakItems.length > 0 ? (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {d.weakItems.map((w) => (
                      <span
                        key={w.label}
                        className="px-2 py-0.5 rounded-full bg-danger-50 border border-danger-200 text-danger-700 text-[11px] font-bold"
                      >
                        {w.label}
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="text-[11px] font-semibold text-success-700">
                    특이 보강 항목 없음
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* 2-Column Action Area: Inline Recent Recordings | Focus Checklist & Coaching */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            {/* Recent Recordings Inline */}
            <div className="bg-white border border-[#e5dcc9] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-sm font-black text-slate-900">
                  <Volume2 className="w-4 h-4 text-[#0284c7]" />
                  최근 발음 녹음 바로 듣기
                </div>
                <button
                  type="button"
                  onClick={() => void fetchStudentRecordings(currentUser.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700 text-[11px] font-bold cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  새로고침
                </button>
              </div>

              {studentRecordings.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center bg-[#fbf8f2] rounded-xl border border-[#e5dcc9]">
                  아직 제출된 발음 녹음이 없습니다.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                  {studentRecordings.slice(0, 6).map((rec) => {
                    const isSongRec = rec.book_id.startsWith("song:");
                    const recSong = isSongRec
                      ? seasonalSongs.find((s) => s.id === rec.book_id.slice(5))
                      : null;
                    const recBook = isSongRec ? null : books.find((b) => b.id === rec.book_id);
                    const isReviewed = Boolean(rec.reviewed_at);
                    return (
                      <div
                        key={rec.id}
                        className="p-3 rounded-xl bg-[#fbf8f2] border border-[#e5dcc9] space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="px-2 py-0.5 rounded-full btn-slate-glass text-[10px] font-bold shrink-0">
                              {rec.week_num}주차 · {rec.repeat_num}회차
                            </span>
                            <span className="font-bold text-slate-700 truncate max-w-[150px]">
                              {isSongRec
                                ? `시즌송 · ${recSong?.title || rec.book_id.slice(5)}`
                                : recBook?.title || rec.book_id}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {typeof rec.ai_feedback?.score === "number" && (
                              <span className="text-[11px] font-extrabold text-success-700">
                                {rec.ai_feedback.score}점
                              </span>
                            )}
                            {rec.audio_data_url && (
                              <button
                                type="button"
                                disabled={reviewingRecId === rec.id}
                                onClick={() => void handleToggleRecordingReviewed(rec, !isReviewed)}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer transition disabled:opacity-50 ${
                                  isReviewed
                                    ? "bg-[#f0f7f6] border border-[#b8d8d3] text-[#2b6960]"
                                    : "bg-[#0284c7] hover:bg-[#0369a1] text-white"
                                }`}
                              >
                                <Check className="w-3 h-3" />
                                {isReviewed ? "확인됨" : "확인 완료"}
                              </button>
                            )}
                          </div>
                        </div>
                        {rec.audio_data_url ? (
                          <audio controls src={rec.audio_data_url} className="w-full h-9" />
                        ) : (
                          <p className="text-[11px] text-slate-400">음성 파일 없이 발화 기록만 저장됨</p>
                        )}
                        {rec.ai_feedback?.pronunciation_tip_kr && (
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            {rec.ai_feedback.pronunciation_tip_kr}
                          </p>
                        )}
                        {rec.ai_feedback?.weak_words && rec.ai_feedback.weak_words.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {rec.ai_feedback.weak_words.slice(0, 4).map((w) => (
                              <span
                                key={w}
                                className="px-2 py-0.5 rounded-full bg-danger-50 border border-danger-200 text-danger-700 text-[10px] font-bold"
                              >
                                {w}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Focus Points & Next Lesson Checklist */}
            <div className="bg-[#fdfaf2] border border-[#e5dcc9] rounded-2xl p-4 space-y-3">
              <div className="text-sm font-black text-slate-900">
                보강 포인트 & 다음 수업 체크
              </div>
              {overviewReport.focusPlans.map((fp, i) => (
                <div
                  key={i}
                  className="rounded-xl bg-white border border-[#e5dcc9] p-3 text-xs space-y-1"
                >
                  <div className="font-extrabold text-slate-900">{fp.topic}</div>
                  <div className="text-slate-700 leading-relaxed">{fp.plan}</div>
                </div>
              ))}
              {weakItemCounts.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {weakItemCounts.slice(0, 10).map((w) => (
                    <span
                      key={w.item}
                      className="px-2.5 py-1 rounded-full bg-danger-50 border border-danger-200 text-danger-700 text-[11px] font-bold"
                    >
                      {w.item} · {w.count}회
                    </span>
                  ))}
                </div>
              )}
              {focusRecommendations.length > 0 && (
                <ul className="space-y-1 text-xs text-slate-600 list-disc pl-4">
                  {focusRecommendations.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              )}
              {canUseAi && currentBook && coachQuestions.length > 0 && (
                <div className="pt-2 border-t border-[#e5dcc9] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold text-sky-800">
                      수업 추천 질문
                    </span>
                    <button
                      type="button"
                      onClick={loadCoachingQuestions}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      새로고침
                    </button>
                  </div>
                  {coachQuestions.slice(0, 3).map((q, idx) => (
                    <div key={q.id || idx} className="text-xs text-slate-700">
                      <span className="font-bold text-slate-900">"{q.question_en}"</span>{" "}
                      <span className="text-[11px] text-slate-500">{q.coaching_tip_kr}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Collapsible Raw Daily Log Timeline */}
          <div className="bg-white border border-[#e5dcc9] rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowRawLogs((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between text-xs font-extrabold text-slate-700 hover:bg-[#fbf8f2] cursor-pointer"
            >
              <span>일자별 상세 활동 기록 펼쳐보기 ({logs.length}건)</span>
              {showRawLogs ? (
                <ChevronUp className="w-4 h-4 text-slate-500" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-500" />
              )}
            </button>

            {showRawLogs && (
              <div className="p-4 pt-2 border-t border-[#e5dcc9] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-600">영역 필터</span>
                    <select
                      value={sessionFilter}
                      onChange={(e) => setSessionFilter(e.target.value)}
                      className="px-3 py-1.5 rounded-xl bg-white border border-[#e5dcc9] text-xs font-bold text-slate-800 focus:outline-none focus:border-sky-500"
                    >
                      <option value="ALL">전체 영역 ({logs.length})</option>
                      {availableSessionTypes.map((st) => (
                        <option key={st} value={st}>
                          {SESSION_TYPE_LABEL_KR[st] || st}
                        </option>
                      ))}
                    </select>
                  </div>
                  {logsLoading && (
                    <span className="text-[11px] font-semibold text-slate-400">불러오는 중...</span>
                  )}
                </div>

                {!logsLoading && groupedPeriodLogs.length === 0 ? (
                  <div className="rounded-xl bg-[#fbf8f2] border border-[#e5dcc9] p-4 text-xs text-slate-500">
                    선택한 기간에 기록된 학습 활동이 없습니다.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {groupedPeriodLogs.map((group) => (
                      <div
                        key={group.date}
                        className="rounded-xl border border-[#e5dcc9] overflow-hidden"
                      >
                        <div className="bg-[#fbf8f2] px-3.5 py-2 border-b border-[#e5dcc9] flex items-center justify-between text-xs font-extrabold text-slate-800">
                          <span>{formatKoreanDateShort(group.date)}</span>
                          <span className="text-slate-500">{group.items.length}회 완료</span>
                        </div>
                        <div className="divide-y divide-[#e5dcc9]">
                          {group.items.map((lg) => (
                            <div
                              key={lg.id}
                              className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                            >
                              <div className="flex flex-wrap items-center gap-2 min-w-0">
                                <span className="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-800 font-bold shrink-0">
                                  {getSessionTypeLabel(lg.session_type)}
                                </span>
                                <span className="font-bold text-slate-900">
                                  {lg.target_label || lg.target_id || "학습 완료"}
                                </span>
                                {lg.weak_items.length > 0 && (
                                  <span className="text-[11px] font-semibold text-danger-700">
                                    보강: {lg.weak_items.join(", ")}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {lg.score_pct !== null && lg.score_pct !== undefined && (
                                  <span
                                    className={`font-extrabold ${
                                      lg.score_pct >= 80
                                        ? "text-success-700"
                                        : lg.score_pct < 70
                                          ? "text-danger-700"
                                          : "text-slate-800"
                                    }`}
                                  >
                                    {lg.score_pct}%
                                    {lg.correct_count !== null &&
                                    lg.total_count !== null &&
                                    lg.total_count > 0
                                      ? ` (${lg.correct_count}/${lg.total_count})`
                                      : ""}
                                  </span>
                                )}
                                {lg.progress_pct !== null && lg.progress_pct !== undefined && (
                                  <span className="text-[11px] font-semibold text-slate-500">
                                    진도 {lg.progress_pct}%
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. Weekly Report */}
      {subTab === "report" && (
        <TeacherWeeklyReportPanel
          student={currentUser}
          book={currentBook}
          academyName={academy?.name || "BADA 영어"}
          teacherName={loggedTeacher?.name || "담당 선생님"}
          canUseAi={canUseAi}
        />
      )}

      {/* 3. Merged Worksheets & Curriculum Progress Management */}
      {subTab === "manage" && (
        <div className="space-y-6">
          <div className="bg-sky-50/75 border border-sky-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-black text-slate-900">
                {currentUser.name} 학생 맞춤 통합 학습지 묶음 · 본원 제본 신청
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                원서 본문을 맨 앞에 두고 1주·2주·1개월 하루치 분량으로 섞어 PDF 출력하거나 본원 제본·택배를 신청합니다.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onOpenWorksheets ? onOpenWorksheets("bundle") : onChangeTab("worksheets")
              }
              className="btn-slate-glass px-4 py-2 rounded-full text-xs font-extrabold cursor-pointer"
            >
              통합 묶음 · 제본 신청 열기
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Storybook worksheets */}
          <div className="bg-white border border-[#e5dcc9] rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900">배정 원서 학습지</h3>
              <button
                type="button"
                onClick={() =>
                  onOpenWorksheets ? onOpenWorksheets("books") : onChangeTab("worksheets")
                }
                className="text-[11px] font-bold text-sky-700 hover:underline cursor-pointer"
              >
                전체 원서 학습지 →
              </button>
            </div>
            {currentBook ? (
              <>
                <p className="text-xs text-slate-600">
                  《{currentBook.title}》 · 현재 {activeWeek}주차 진행 중
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={printingBookMode !== null}
                    onClick={() => void handlePrintBookQuick(`week${activeWeek}` as WorksheetPrintMode)}
                    className="btn-water-glass px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    현재 {activeWeek}주차 인쇄
                  </button>
                  <button
                    type="button"
                    disabled={printingBookMode !== null}
                    onClick={() => void handlePrintBookQuick("book_single")}
                    className="px-3.5 py-2 rounded-xl bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-800 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    활동책 (단면)
                  </button>
                  <button
                    type="button"
                    disabled={printingBookMode !== null}
                    onClick={() => void handlePrintBookQuick("book_booklet")}
                    className="px-3.5 py-2 rounded-xl bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-800 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    소책자 인쇄
                  </button>
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-500">
                아직 배정된 원서가 없습니다. 학생 목록의 &lsquo;설정&rsquo;에서 원서를 배정해 주세요.
              </p>
            )}
          </div>

          {/* Vocab worksheets */}
          <div className="bg-white border border-[#e5dcc9] rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900">영단어 활동지 · 테스트지</h3>
              <button
                type="button"
                onClick={() =>
                  onOpenWorksheets ? onOpenWorksheets("vocab") : onChangeTab("worksheets")
                }
                className="text-[11px] font-bold text-sky-700 hover:underline cursor-pointer"
              >
                영단어 학습지 열기 →
              </button>
            </div>
            <p className="text-xs text-slate-600">
              현재 영단어 진도: <strong>{vocabUnitText}</strong>
            </p>
            <div>
              <button
                type="button"
                onClick={() =>
                  onOpenWorksheets ? onOpenWorksheets("vocab") : onChangeTab("worksheets")
                }
                className="px-3.5 py-2 rounded-xl btn-slate-glass text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                영단어 활동지 · 시험지 인쇄하기
              </button>
            </div>
          </div>

          {/* Phonics or Grammar status */}
          <div className="bg-white border border-[#e5dcc9] rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900">파닉스 · 문법 트랙</h3>
              <button
                type="button"
                onClick={() =>
                  onOpenWorksheets ? onOpenWorksheets("phonics") : onChangeTab("worksheets")
                }
                className="text-[11px] font-bold text-sky-700 hover:underline cursor-pointer"
              >
                파닉스 스튜디오 →
              </button>
            </div>
            {phonicsState?.progress.track_mode === "phonics" ? (
              <>
                <p className="text-xs text-slate-600">
                  현재 <strong>Step {phonicsState.progress.current_step} · {phonicsState.progress.current_book_idx}권</strong> 진행 중
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handlePrintPhonicsQuick(false)}
                    className="btn-water-glass px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Step {phonicsState.progress.current_step} · {phonicsState.progress.current_book_idx}권 인쇄
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePrintPhonicsQuick(true)}
                    className="px-3.5 py-2 rounded-xl bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-800 text-xs font-bold cursor-pointer"
                  >
                    확인 체크 + 정답지
                  </button>
                </div>
              </>
            ) : (
              <div className="space-y-2.5">
                <p className="text-xs text-slate-600">
                  현재 <strong>문법 Stage {grammarState?.progress.current_stage || 1}</strong> 진행 중입니다. (세부 설정에서 파닉스 트랙 전환 가능)
                </p>
                <button
                  type="button"
                  onClick={() =>
                    onOpenWorksheets ? onOpenWorksheets("grammar") : onChangeTab("worksheets")
                  }
                  className="btn-water-glass px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  문법 학습지 열기
                </button>
              </div>
            )}
          </div>

          {/* Alphabet quick print */}
          {currentUser.alphabet_enabled && (
            <div className="bg-white border border-[#e5dcc9] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-900">알파벳 기초 학습지</h3>
                <button
                  type="button"
                  onClick={() =>
                    onOpenWorksheets ? onOpenWorksheets("alphabet") : onChangeTab("worksheets")
                  }
                  className="text-[11px] font-bold text-sky-700 hover:underline cursor-pointer"
                >
                  알파벳 스튜디오 →
                </button>
              </div>
              <p className="text-xs text-slate-600">
                현재 섬 {alphaProg?.current_island || 1} ({ALPHABET_ISLANDS[Math.max(0, Math.min(4, (alphaProg?.current_island || 1) - 1))]?.titleKr})
              </p>
              <button
                type="button"
                onClick={handlePrintAlphabetQuick}
                className="btn-water-glass px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                현재 섬 학습지 인쇄
              </button>
            </div>
          )}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 pt-6 border-t border-[#e5dcc9]">
            <div className="space-y-4">
              <div className="flex items-baseline justify-between">
                <h3 className="text-base font-bold text-slate-900">주차별 진도 수동 조정</h3>
                <span className="text-[11px] text-slate-500">
                  수동 변경은 일별 로그에 남지 않습니다
                </span>
              </div>
              <div className="divide-y divide-[#e5dcc9] border-y border-[#e5dcc9]">
                {([1, 2, 3, 4] as const).map((wk) => {
                  const prog =
                    (currentUser[`progress_w${wk}` as keyof StudentUser] as number) || 0;
                  return (
                    <div key={wk} className="py-2.5 flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-700">{wk}주차 학습 진도</span>
                      <select
                        value={prog}
                        onChange={(e) =>
                          void handleManualProgressChange(wk, Number(e.target.value))
                        }
                        className="px-2.5 py-1 rounded-lg border border-[#e5dcc9] bg-[#fbf8f2]/80 focus:outline-none focus:border-slate-500 font-bold text-slate-800"
                      >
                        {[0, 20, 40, 60, 80, 100].map((v) => (
                          <option key={v} value={v}>
                            {v}% (반복 {Math.floor(v / 20)}/5회)
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:border-l lg:border-[#e5dcc9] lg:pl-8 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900">수업 추천 질문 3선</h3>
                {canUseAi && currentBook && (
                  <button
                    type="button"
                    onClick={loadCoachingQuestions}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#f2ece1] hover:bg-[#e8dfd1] text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    새로고침
                  </button>
                )}
              </div>
              {!canUseAi ? (
                <p className="text-xs text-slate-500">
                  이 학원은 AI 기능 사용 권한이 비활성화되어 있습니다.
                </p>
              ) : !currentBook ? (
                <p className="text-xs text-slate-500">
                  원서를 배정하면 수업 추천 질문이 생성됩니다.
                </p>
              ) : (
                <div className="divide-y divide-[#e5dcc9] border-y border-[#e5dcc9]">
                  {coachQuestions.map((q, idx) => (
                    <div key={q.id || idx} className="py-3 space-y-1">
                      <div className="text-[11px] font-bold text-sky-700">
                        질문 0{idx + 1} · {q.category}
                      </div>
                      <div className="storybook-font text-sm font-bold text-slate-900">
                        "{q.question_en}"
                      </div>
                      <div className="text-xs text-slate-600">{q.coaching_tip_kr}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <TeacherVocabPanel student={currentUser} />
          <TeacherPhonicsPanel
            student={currentUser}
            books={books}
            onUsersUpdated={(nextUsers) => onDataUpdated({ users: nextUsers })}
          />
          <TeacherGrammarPanel student={currentUser} />

          <div className="pt-6 border-t border-[#e5dcc9] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">BADA 탐험 수료증</h3>
              <button
                type="button"
                onClick={() => {
                  if (!canvasRef.current) return;
                  const link = document.createElement("a");
                  link.download = `BADA_수료증_${currentUser.name}.png`;
                  link.href = canvasRef.current.toDataURL("image/png");
                  link.click();
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#f2ece1] hover:bg-[#e8dfd1] text-xs font-bold text-slate-700 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                수료증 이미지 저장
              </button>
            </div>
            <canvas
              ref={canvasRef}
              width={760}
              height={500}
              className="w-full max-w-2xl h-auto rounded-xl border border-[#e5dcc9]"
            />
          </div>
        </div>
      )}
    </div>
  );
};
