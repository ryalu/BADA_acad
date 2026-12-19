import React, { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Printer, Search } from "lucide-react";
import type {
  Academy,
  AcademyReportStatusMap,
  AcademyStudySummaryMap,
  Book,
  ReportPeriodType,
  SavedLearningReport,
  StudentAlphabetProgress,
  StudentGrammarState,
  StudentPhonicsState,
  StudentRecording,
  StudentStudyLogsPayload,
  StudentUser,
  StudentVocabState,
  StudyLogEntry,
  TeacherAccount
} from "../../types";
import {
  STAGE_BANDS,
  formatSimpleStageLabel,
  getMonthRangeForOffset,
  getStageBandForLevel,
  getWeekRangeForOffset,
  type StageBandId
} from "../../utils/teacherHelpers";
import { buildStructuredLearningReport } from "../../utils/reportBuilder";
import {
  printStructuredReportsHtml,
  type PrintableReportItem
} from "./reportPrinter";
import { TeacherWeeklyReportPanel } from "./TeacherWeeklyReportPanel";

interface TeacherReportsTabProps {
  users: StudentUser[];
  books: Book[];
  academy?: Academy | null;
  loggedTeacher: TeacherAccount;
  selectedUserId: string;
  canUseAi: boolean;
  onSelectStudent: (userId: string) => void;
}

export const TeacherReportsTab: React.FC<TeacherReportsTabProps> = ({
  users,
  books,
  academy = null,
  loggedTeacher,
  selectedUserId,
  canUseAi,
  onSelectStudent
}) => {
  const isDirectorOrAdmin =
    loggedTeacher.role === "director" || Boolean(loggedTeacher.is_super_admin);

  const [periodType, setPeriodType] = useState<ReportPeriodType>("weekly");
  const [periodOffset, setPeriodOffset] = useState(0);
  const [teacherFilter, setTeacherFilter] = useState<string>(
    isDirectorOrAdmin ? "ALL" : loggedTeacher.id
  );
  const [stageBandFilter, setStageBandFilter] = useState<"ALL" | StageBandId>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [summaryMap, setSummaryMap] = useState<AcademyStudySummaryMap>({});
  const [statusMap, setStatusMap] = useState<AcademyReportStatusMap>({});
  const [loadingSummary, setLoadingSummary] = useState(false);

  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [batchPrinting, setBatchPrinting] = useState(false);
  const [batchNotice, setBatchNotice] = useState("");

  const periodRange = useMemo(
    () =>
      periodType === "monthly"
        ? getMonthRangeForOffset(periodOffset)
        : getWeekRangeForOffset(periodOffset),
    [periodType, periodOffset]
  );

  useEffect(() => {
    let active = true;
    const loadRosterMeta = async () => {
      setLoadingSummary(true);
      try {
        const [sumRes, stRes] = await Promise.all([
          fetch(
            `/api/students/study-logs/summary?startDate=${encodeURIComponent(
              periodRange.startDate
            )}&endDate=${encodeURIComponent(periodRange.endDate)}`
          ),
          fetch(
            `/api/reports/status?periodType=${encodeURIComponent(
              periodType
            )}&periodKey=${encodeURIComponent(periodRange.periodKey)}`
          )
        ]);
        if (!active) return;
        if (sumRes.ok) {
          const data = await sumRes.json();
          if (active && data.ok && data.summaries) {
            setSummaryMap(data.summaries as AcademyStudySummaryMap);
          }
        }
        if (stRes.ok) {
          const data = await stRes.json();
          if (active && data.ok && data.statuses) {
            setStatusMap(data.statuses as AcademyReportStatusMap);
          }
        }
      } catch {
        // ignore network hiccup
      } finally {
        if (active) setLoadingSummary(false);
      }
    };
    void loadRosterMeta();
    return () => {
      active = false;
    };
  }, [periodType, periodRange.periodKey, periodRange.startDate, periodRange.endDate]);

  const teacherUsers = useMemo(
    () =>
      teacherFilter === "ALL"
        ? users
        : users.filter((u) => u.teacher_id === teacherFilter),
    [users, teacherFilter]
  );

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return teacherUsers
      .filter(
        (u) =>
          stageBandFilter === "ALL" ||
          getStageBandForLevel(u.level).id === stageBandFilter
      )
      .filter((u) => {
        if (!q) return true;
        return (
          u.name.toLowerCase().includes(q) ||
          (u.login_id ? u.login_id.toLowerCase().includes(q) : false)
        );
      });
  }, [teacherUsers, stageBandFilter, searchQuery]);

  const activeStudent = useMemo(
    () =>
      filteredUsers.find((u) => u.id === selectedUserId) ||
      filteredUsers[0] ||
      users.find((u) => u.id === selectedUserId) ||
      users[0],
    [filteredUsers, users, selectedUserId]
  );

  const activeBook = useMemo(
    () =>
      activeStudent?.current_book_id
        ? books.find((b) => b.id === activeStudent.current_book_id)
        : undefined,
    [books, activeStudent]
  );

  const overviewStats = useMemo(() => {
    let activeCount = 0;
    let totalDays = 0;
    let sharedCount = 0;
    let writtenCount = 0;
    for (const u of teacherUsers) {
      const s = summaryMap[u.id];
      if (s && s.log_count > 0) {
        activeCount += 1;
        totalDays += s.study_days;
      }
      const st = statusMap[u.id];
      if (st?.sharedAt) sharedCount += 1;
      else if (st?.hasComment) writtenCount += 1;
    }
    const avgDays = activeCount > 0 ? (totalDays / activeCount).toFixed(1) : "0.0";
    return { activeCount, avgDays, sharedCount, writtenCount };
  }, [teacherUsers, summaryMap, statusMap]);

  const allFilteredChecked =
    filteredUsers.length > 0 && filteredUsers.every((u) => checkedIds.has(u.id));

  const toggleCheck = (uid: string) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (allFilteredChecked) {
      setCheckedIds((prev) => {
        const next = new Set(prev);
        for (const u of filteredUsers) next.delete(u.id);
        return next;
      });
    } else {
      setCheckedIds((prev) => {
        const next = new Set(prev);
        for (const u of filteredUsers) next.add(u.id);
        return next;
      });
    }
  };

  const fetchPrintableItemForStudent = async (
    student: StudentUser
  ): Promise<PrintableReportItem> => {
    const stuBook = student.current_book_id
      ? books.find((b) => b.id === student.current_book_id)
      : undefined;
    const [curLogRes, prevLogRes, vcRes, phRes, grRes, alRes, recRes, rptRes] =
      await Promise.all([
        fetch(
          `/api/students/study-logs?userId=${encodeURIComponent(
            student.id
          )}&startDate=${encodeURIComponent(
            periodRange.startDate
          )}&endDate=${encodeURIComponent(periodRange.endDate)}&limit=300`
        ),
        fetch(
          `/api/students/study-logs?userId=${encodeURIComponent(
            student.id
          )}&startDate=${encodeURIComponent(
            periodRange.prevStartDate
          )}&endDate=${encodeURIComponent(periodRange.prevEndDate)}&limit=300`
        ),
        fetch(`/api/vocab/state?userId=${encodeURIComponent(student.id)}`),
        fetch(`/api/phonics/state?userId=${encodeURIComponent(student.id)}`),
        fetch(
          `/api/grammar/state?userId=${encodeURIComponent(
            student.id
          )}&bookId=${encodeURIComponent(stuBook?.id || "")}`
        ),
        student.alphabet_enabled
          ? fetch(`/api/alphabet/progress?userId=${encodeURIComponent(student.id)}`)
          : Promise.resolve(null),
        fetch(`/api/recordings?userId=${encodeURIComponent(student.id)}`),
        fetch(
          `/api/reports/detail?userId=${encodeURIComponent(
            student.id
          )}&periodType=${encodeURIComponent(periodType)}&periodKey=${encodeURIComponent(
            periodRange.periodKey
          )}`
        )
      ]);

    let logs: StudyLogEntry[] = [];
    let prevLogs: StudyLogEntry[] = [];
    let vocabState: StudentVocabState | null = null;
    let phonicsState: StudentPhonicsState | null = null;
    let grammarState: StudentGrammarState | null = null;
    let alphaProg: StudentAlphabetProgress | null = null;
    let recordings: StudentRecording[] = [];
    let saved: SavedLearningReport | null = null;

    if (curLogRes.ok) {
      const d = (await curLogRes.json()) as Partial<StudentStudyLogsPayload> & { ok?: boolean };
      if (d.ok && Array.isArray(d.logs)) logs = d.logs;
    }
    if (prevLogRes.ok) {
      const d = (await prevLogRes.json()) as Partial<StudentStudyLogsPayload> & { ok?: boolean };
      if (d.ok && Array.isArray(d.logs)) prevLogs = d.logs;
    }
    if (vcRes.ok) {
      const d = await vcRes.json();
      if (d.ok) {
        const { ok: _ok, ...rest } = d;
        vocabState = rest as StudentVocabState;
      }
    }
    if (phRes.ok) {
      const d = await phRes.json();
      if (d.ok) {
        const { ok: _ok, ...rest } = d;
        phonicsState = rest as StudentPhonicsState;
      }
    }
    if (grRes.ok) {
      const d = await grRes.json();
      if (d.ok) {
        grammarState = {
          progress: d.progress,
          todayKst: d.todayKst,
          warmupDoneToday: d.warmupDoneToday,
          lessonDoneToday: d.lessonDoneToday,
          stageBossReady: Boolean(d.stageBossReady),
          currentUnitDay: Number(d.currentUnitDay || 1) as 1 | 2 | 3,
          bookGrammar: d.bookGrammar
        };
      }
    }
    if (alRes && alRes.ok) {
      const d = await alRes.json();
      if (d.ok && d.progress) alphaProg = d.progress as StudentAlphabetProgress;
    }
    if (recRes.ok) {
      const d = await recRes.json();
      if (d.ok && Array.isArray(d.recordings)) recordings = d.recordings;
    }
    if (rptRes.ok) {
      const d = await rptRes.json();
      if (d.ok) saved = d.report || null;
    }

    const report = buildStructuredLearningReport({
      periodType,
      periodKey: periodRange.periodKey,
      periodLabelKr: periodRange.labelKr,
      shortRangeKr: periodRange.shortRangeKr,
      startDate: periodRange.startDate,
      endDate: periodRange.endDate,
      totalDays: periodRange.totalDays,
      academyName: academy?.name || "BADA 영어",
      teacherName: loggedTeacher.name,
      student,
      book: stuBook,
      logs,
      prevLogs,
      vocabState,
      phonicsState,
      grammarState,
      alphaProg,
      recordings
    });

    return {
      report,
      teacherComment: saved?.teacher_comment || report.defaultTeacherComment,
      homeTip: saved?.home_tip || report.defaultHomeTip
    };
  };

  const handleBatchPrint = async () => {
    const targets = users.filter((u) => checkedIds.has(u.id));
    if (targets.length === 0 || batchPrinting) return;

    const preWin = window.open("", "_blank", "width=1020,height=920");
    if (preWin) {
      preWin.document.write(
        `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>일괄 리포트 준비 중...</title></head>` +
          `<body style="font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:90vh;color:#334155;">` +
          `<div style="text-align:center;"><div style="font-size:17px;font-weight:700;margin-bottom:6px;">학습 리포트를 모으고 있습니다...</div>` +
          `<div style="font-size:13px;color:#64748b;">선택한 ${targets.length}명의 데이터를 정리 중입니다.</div></div></body></html>`
      );
    }

    setBatchPrinting(true);
    setBatchNotice("");
    try {
      const results: PrintableReportItem[] = [];
      const BATCH_SIZE = 4;
      for (let i = 0; i < targets.length; i += BATCH_SIZE) {
        const slice = targets.slice(i, i + BATCH_SIZE);
        const batchItems = await Promise.all(slice.map((u) => fetchPrintableItemForStudent(u)));
        results.push(...batchItems);
      }
      printStructuredReportsHtml(results, preWin);
      setBatchNotice(`${results.length}명의 ${periodType === "monthly" ? "월간" : "주간"} 리포트 인쇄 창을 열었습니다.`);
    } catch {
      if (preWin && !preWin.closed) preWin.close();
      setBatchNotice("일괄 인쇄 데이터를 불러오는 중 오류가 발생했습니다.");
    } finally {
      setBatchPrinting(false);
    }
  };

  if (users.length === 0) {
    return (
      <div className="max-w-lg bg-white border border-[#e5dcc9] rounded-2xl p-6 text-sm font-semibold text-slate-700">
        등록된 학생이 없습니다. 먼저 &lsquo;내 학생&rsquo; 메뉴에서 학생을 등록해 주세요.
      </div>
    );
  }

  const isMonthly = periodType === "monthly";

  return (
    <div className="space-y-5 max-w-6xl">
      {/* Header + Shared Weekly/Monthly & Period Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#e5dcc9]">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">학습 리포트</h2>
          <p className="text-xs text-slate-600 mt-1">
            주간·월간 리포트를 미리 보고 모바일 공유 링크, 카톡 문구, A4 1장 일괄 인쇄로 전달할 수 있습니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl bg-[#f2ece1] p-1 border border-[#e5dcc9]">
            <button
              type="button"
              onClick={() => {
                setPeriodType("weekly");
                setPeriodOffset(0);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition ${
                !isMonthly ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600"
              }`}
            >
              주간
            </button>
            <button
              type="button"
              onClick={() => {
                setPeriodType("monthly");
                setPeriodOffset(0);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition ${
                isMonthly ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600"
              }`}
            >
              월간
            </button>
          </div>

          <div className="inline-flex items-center gap-1 rounded-xl bg-white border border-[#e5dcc9] p-1">
            <button
              type="button"
              onClick={() => setPeriodOffset((w) => w - 1)}
              className="p-1.5 rounded-lg hover:bg-[#fbf8f2] text-slate-700 cursor-pointer"
              title="이전 기간"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 text-xs font-extrabold text-slate-900 min-w-[126px] text-center">
              {periodRange.labelKr}
            </span>
            <button
              type="button"
              disabled={periodOffset >= 0}
              onClick={() => setPeriodOffset((w) => Math.min(0, w + 1))}
              className="p-1.5 rounded-lg hover:bg-[#fbf8f2] text-slate-700 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
              title="다음 기간"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Top 3 Academy Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-[#e5dcc9] rounded-2xl p-4">
          <div className="text-xs font-bold text-slate-500">
            {isMonthly ? "월간 학습 참여 학생" : "주간 학습 참여 학생"}
          </div>
          <div className="text-xl font-black text-slate-900 mt-1">
            {overviewStats.activeCount} / {teacherUsers.length}명
          </div>
        </div>
        <div className="bg-white border border-[#e5dcc9] rounded-2xl p-4">
          <div className="text-xs font-bold text-slate-500">참여 학생 평균 학습일</div>
          <div className="text-xl font-black text-success-700 mt-1">
            {isMonthly ? `월 ${overviewStats.avgDays}일` : `주 ${overviewStats.avgDays}일`}
          </div>
        </div>
        <div className="bg-white border border-[#e5dcc9] rounded-2xl p-4">
          <div className="text-xs font-bold text-slate-500">리포트 작성 · 공유 현황</div>
          <div className="text-xl font-black text-[#0284c7] mt-1">
            공유 {overviewStats.sharedCount}명
            <span className="text-xs font-bold text-slate-500 ml-2">
              작성 {overviewStats.writtenCount}명
            </span>
          </div>
        </div>
      </div>

      {/* Filter Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTeacherFilter(loggedTeacher.id)}
            className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
              teacherFilter === loggedTeacher.id
                ? "bg-[#0284c7] text-white"
                : "bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700"
            }`}
          >
            내 담당
          </button>
          <button
            type="button"
            onClick={() => setTeacherFilter("ALL")}
            className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
              teacherFilter === "ALL"
                ? "bg-[#0284c7] text-white"
                : "bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700"
            }`}
          >
            전체 ({users.length})
          </button>

          <span className="h-4 w-px bg-[#e5dcc9] mx-1" />

          <button
            type="button"
            onClick={() => setStageBandFilter("ALL")}
            className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
              stageBandFilter === "ALL"
                ? "btn-slate-glass"
                : "bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700"
            }`}
          >
            전체 단계
          </button>
          {STAGE_BANDS.map((band) => {
            const cnt = teacherUsers.filter(
              (u) => getStageBandForLevel(u.level).id === band.id
            ).length;
            if (cnt === 0) return null;
            return (
              <button
                key={band.id}
                type="button"
                onClick={() => setStageBandFilter(band.id)}
                className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                  stageBandFilter === band.id
                    ? "btn-slate-glass"
                    : "bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700"
                }`}
              >
                {band.titleKr} ({cnt})
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-52">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="학생 이름 검색..."
            className="w-full pl-8 pr-3 py-1.5 rounded-full bg-white border border-[#e5dcc9] text-xs focus:outline-none focus:border-sky-500"
          />
        </div>
      </div>

      {batchNotice && (
        <div className="text-xs font-semibold text-sky-900 bg-sky-50 border border-sky-200 rounded-xl px-3.5 py-2">
          {batchNotice}
        </div>
      )}

      {/* 2-Column Roster (with Batch Print) + Selected Student Structured Report */}
      <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-5 items-start">
        <div className="bg-white border border-[#e5dcc9] rounded-2xl overflow-hidden">
          <div className="px-3.5 py-2.5 bg-[#fbf8f2] border-b border-[#e5dcc9] space-y-2">
            <div className="flex items-center justify-between text-xs font-extrabold text-slate-700">
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={allFilteredChecked}
                  onChange={toggleSelectAll}
                  className="w-4 h-4 accent-[#0284c7]"
                />
                <span>전체 선택 ({filteredUsers.length}명)</span>
              </label>
              {loadingSummary && (
                <span className="text-[11px] font-semibold text-slate-400">갱신 중...</span>
              )}
            </div>
            {checkedIds.size > 0 && (
              <button
                type="button"
                disabled={batchPrinting}
                onClick={() => void handleBatchPrint()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl btn-slate-glass text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                {batchPrinting ? "인쇄 준비 중..." : `선택한 ${checkedIds.size}명 일괄 인쇄`}
              </button>
            )}
          </div>

          <div className="divide-y divide-[#e5dcc9] max-h-[680px] overflow-y-auto">
            {filteredUsers.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                조건에 맞는 학생이 없습니다.
              </div>
            ) : (
              filteredUsers.map((u) => {
                const s = summaryMap[u.id];
                const st = statusMap[u.id];
                const isSelected = activeStudent?.id === u.id;
                const isChecked = checkedIds.has(u.id);
                const hasStudy = Boolean(s && s.log_count > 0);
                return (
                  <div
                    key={u.id}
                    className={`flex items-center gap-2.5 px-3.5 py-3 transition ${
                      isSelected
                        ? "bg-sky-50 border-l-4 border-l-sky-600"
                        : "hover:bg-[#fbf8f2]"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleCheck(u.id)}
                      className="w-4 h-4 accent-[#0284c7] shrink-0 cursor-pointer"
                      aria-label={`${u.name} 일괄 인쇄 선택`}
                    />
                    <button
                      type="button"
                      onClick={() => onSelectStudent(u.id)}
                      className="flex-1 min-w-0 flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold text-slate-900 truncate">
                            {u.name}
                          </span>
                          {st?.sharedAt ? (
                            <span className="px-1.5 py-0.5 rounded-full bg-[#f0f7f6] border border-[#b8d8d3] text-[#2b6960] text-[10px] font-bold shrink-0">
                              공유됨
                            </span>
                          ) : st?.hasComment ? (
                            <span className="px-1.5 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-800 text-[10px] font-bold shrink-0">
                              작성됨
                            </span>
                          ) : !hasStudy ? (
                            <span className="px-1.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold shrink-0">
                              미학습
                            </span>
                          ) : null}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">
                          {formatSimpleStageLabel(u.level)} · {u.grade_label}
                        </div>
                      </div>
                      <div className="text-right shrink-0 space-y-0.5">
                        <div
                          className={`text-xs font-extrabold ${
                            hasStudy ? "text-success-700" : "text-slate-400"
                          }`}
                        >
                          {hasStudy ? `${s.study_days}일` : "—"}
                        </div>
                        <div className="text-[11px] font-semibold text-slate-500">
                          {s?.avg_score_pct !== null && s?.avg_score_pct !== undefined
                            ? `${s.avg_score_pct}%`
                            : ""}
                        </div>
                      </div>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="min-w-0">
          {activeStudent ? (
            <TeacherWeeklyReportPanel
              student={activeStudent}
              book={activeBook}
              academyName={academy?.name || "BADA 영어"}
              teacherName={loggedTeacher.name}
              canUseAi={canUseAi}
              periodType={periodType}
              onChangePeriodType={(t) => {
                setPeriodType(t);
                setPeriodOffset(0);
              }}
              periodOffset={periodOffset}
              onChangePeriodOffset={setPeriodOffset}
              onReportSaved={(saved) => {
                setStatusMap((prev) => ({
                  ...prev,
                  [saved.user_id]: {
                    hasComment: Boolean(saved.teacher_comment?.trim()),
                    sharedAt: saved.shared_at,
                    shareToken: saved.share_token,
                    updatedAt: saved.updated_at
                  }
                }));
              }}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
};
