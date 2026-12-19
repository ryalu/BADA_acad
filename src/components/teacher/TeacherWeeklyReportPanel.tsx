import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  ExternalLink,
  Link2,
  Printer,
  RotateCcw,
  Save,
  Volume2
} from "lucide-react";
import type {
  Book,
  ReportPeriodType,
  SavedLearningReport,
  StructuredLearningReport,
  StudentAlphabetProgress,
  StudentGrammarState,
  StudentPhonicsState,
  StudentRecording,
  StudentStudyLogsPayload,
  StudentUser,
  StudentVocabState,
  StudyLogEntry
} from "../../types";
import { playSoftTone } from "../../utils/speech";
import {
  buildKakaoShareMessage,
  buildStructuredLearningReport
} from "../../utils/reportBuilder";
import {
  formatKoreanDateShort,
  getMonthRangeForOffset,
  getSessionTypeLabel,
  getWeekRangeForOffset
} from "../../utils/teacherHelpers";
import { printStructuredReportsHtml } from "./reportPrinter";

interface TeacherWeeklyReportPanelProps {
  student: StudentUser;
  book?: Book;
  academyName: string;
  teacherName: string;
  canUseAi?: boolean;
  periodType?: ReportPeriodType;
  onChangePeriodType?: (type: ReportPeriodType) => void;
  periodOffset?: number;
  onChangePeriodOffset?: (offset: number) => void;
  // Backwards-compatible aliases
  weekOffset?: number;
  onChangeWeekOffset?: (offset: number) => void;
  onReportSaved?: (report: SavedLearningReport) => void;
}

export const TeacherWeeklyReportPanel: React.FC<TeacherWeeklyReportPanelProps> = ({
  student,
  book,
  academyName,
  teacherName,
  periodType: controlledPeriodType,
  onChangePeriodType,
  periodOffset: controlledPeriodOffset,
  onChangePeriodOffset,
  weekOffset,
  onChangeWeekOffset,
  onReportSaved
}) => {
  const [localPeriodType, setLocalPeriodType] = useState<ReportPeriodType>("weekly");
  const [localPeriodOffset, setLocalPeriodOffset] = useState(0);

  const periodType = controlledPeriodType ?? localPeriodType;
  const setPeriodType = onChangePeriodType ?? setLocalPeriodType;
  const periodOffset = controlledPeriodOffset ?? weekOffset ?? localPeriodOffset;
  const setPeriodOffset = onChangePeriodOffset ?? onChangeWeekOffset ?? setLocalPeriodOffset;

  const periodRange = useMemo(
    () =>
      periodType === "monthly"
        ? getMonthRangeForOffset(periodOffset)
        : getWeekRangeForOffset(periodOffset),
    [periodType, periodOffset]
  );

  const [loading, setLoading] = useState(false);
  const [logs, setLogs] = useState<StudyLogEntry[]>([]);
  const [prevLogs, setPrevLogs] = useState<StudyLogEntry[]>([]);
  const [vocabState, setVocabState] = useState<StudentVocabState | null>(null);
  const [phonicsState, setPhonicsState] = useState<StudentPhonicsState | null>(null);
  const [grammarState, setGrammarState] = useState<StudentGrammarState | null>(null);
  const [alphaProg, setAlphaProg] = useState<StudentAlphabetProgress | null>(null);
  const [recordings, setRecordings] = useState<StudentRecording[]>([]);

  const [savedReport, setSavedReport] = useState<SavedLearningReport | null>(null);
  const [reportHistory, setReportHistory] = useState<SavedLearningReport[]>([]);
  const [teacherComment, setTeacherComment] = useState("");
  const [homeTip, setHomeTip] = useState("");
  const [includeRecording, setIncludeRecording] = useState(false);
  const [commentDirty, setCommentDirty] = useState(false);

  const [saving, setSaving] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [copiedKey, setCopiedKey] = useState<"" | "link" | "kakao">("");
  const [notice, setNotice] = useState("");
  const [showRawLogs, setShowRawLogs] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const loadAllData = useCallback(async () => {
    setLoading(true);
    setNotice("");
    try {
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
            )}&bookId=${encodeURIComponent(book?.id || "")}`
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

      let nextLogs: StudyLogEntry[] = [];
      let nextPrevLogs: StudyLogEntry[] = [];
      let nextVc: StudentVocabState | null = null;
      let nextPh: StudentPhonicsState | null = null;
      let nextGr: StudentGrammarState | null = null;
      let nextAl: StudentAlphabetProgress | null = null;
      let nextRecs: StudentRecording[] = [];
      let nextSaved: SavedLearningReport | null = null;
      let nextHist: SavedLearningReport[] = [];

      if (curLogRes.ok) {
        const d = (await curLogRes.json()) as Partial<StudentStudyLogsPayload> & { ok?: boolean };
        if (d.ok && Array.isArray(d.logs)) nextLogs = d.logs;
      }
      if (prevLogRes.ok) {
        const d = (await prevLogRes.json()) as Partial<StudentStudyLogsPayload> & { ok?: boolean };
        if (d.ok && Array.isArray(d.logs)) nextPrevLogs = d.logs;
      }
      if (vcRes.ok) {
        const d = await vcRes.json();
        if (d.ok) {
          const { ok: _ok, ...rest } = d;
          nextVc = rest as StudentVocabState;
        }
      }
      if (phRes.ok) {
        const d = await phRes.json();
        if (d.ok) {
          const { ok: _ok, ...rest } = d;
          nextPh = rest as StudentPhonicsState;
        }
      }
      if (grRes.ok) {
        const d = await grRes.json();
        if (d.ok) {
          nextGr = {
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
        if (d.ok && d.progress) nextAl = d.progress as StudentAlphabetProgress;
      }
      if (recRes.ok) {
        const d = await recRes.json();
        if (d.ok && Array.isArray(d.recordings)) nextRecs = d.recordings;
      }
      if (rptRes.ok) {
        const d = await rptRes.json();
        if (d.ok) {
          nextSaved = d.report || null;
          nextHist = Array.isArray(d.history) ? d.history : [];
        }
      }

      setLogs(nextLogs);
      setPrevLogs(nextPrevLogs);
      setVocabState(nextVc);
      setPhonicsState(nextPh);
      setGrammarState(nextGr);
      setAlphaProg(nextAl);
      setRecordings(nextRecs);
      setSavedReport(nextSaved);
      setReportHistory(nextHist);

      const built = buildStructuredLearningReport({
        periodType,
        periodKey: periodRange.periodKey,
        periodLabelKr: periodRange.labelKr,
        shortRangeKr: periodRange.shortRangeKr,
        startDate: periodRange.startDate,
        endDate: periodRange.endDate,
        totalDays: periodRange.totalDays,
        academyName,
        teacherName,
        student,
        book,
        logs: nextLogs,
        prevLogs: nextPrevLogs,
        vocabState: nextVc,
        phonicsState: nextPh,
        grammarState: nextGr,
        alphaProg: nextAl,
        recordings: nextRecs
      });

      if (nextSaved && nextSaved.teacher_comment.trim()) {
        setTeacherComment(nextSaved.teacher_comment);
        setHomeTip(nextSaved.home_tip || built.defaultHomeTip);
        setIncludeRecording(Boolean(nextSaved.include_recording));
      } else {
        setTeacherComment(built.defaultTeacherComment);
        setHomeTip(built.defaultHomeTip);
        setIncludeRecording(Boolean(nextSaved?.include_recording));
      }
      setCommentDirty(false);
    } catch {
      setNotice("리포트 데이터를 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }, [
    student,
    book,
    academyName,
    teacherName,
    periodType,
    periodRange.periodKey,
    periodRange.labelKr,
    periodRange.shortRangeKr,
    periodRange.startDate,
    periodRange.endDate,
    periodRange.prevStartDate,
    periodRange.prevEndDate,
    periodRange.totalDays
  ]);

  useEffect(() => {
    void loadAllData();
  }, [loadAllData]);

  const report: StructuredLearningReport = useMemo(
    () =>
      buildStructuredLearningReport({
        periodType,
        periodKey: periodRange.periodKey,
        periodLabelKr: periodRange.labelKr,
        shortRangeKr: periodRange.shortRangeKr,
        startDate: periodRange.startDate,
        endDate: periodRange.endDate,
        totalDays: periodRange.totalDays,
        academyName,
        teacherName,
        student,
        book,
        logs,
        prevLogs,
        vocabState,
        phonicsState,
        grammarState,
        alphaProg,
        recordings
      }),
    [
      periodType,
      periodRange,
      academyName,
      teacherName,
      student,
      book,
      logs,
      prevLogs,
      vocabState,
      phonicsState,
      grammarState,
      alphaProg,
      recordings
    ]
  );

  const shareUrl = savedReport?.share_token
    ? `${window.location.origin}/r/${savedReport.share_token}`
    : "";

  const persistReport = async (markShared: boolean): Promise<SavedLearningReport | null> => {
    const res = await fetch("/api/reports/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: student.id,
        periodType,
        periodKey: periodRange.periodKey,
        startDate: periodRange.startDate,
        endDate: periodRange.endDate,
        teacherComment: teacherComment.trim() || report.defaultTeacherComment,
        homeTip: homeTip.trim() || report.defaultHomeTip,
        includeRecording: Boolean(includeRecording && report.sharedRecordingId),
        snapshot: report,
        markShared
      })
    });
    const data = await res.json();
    if (!res.ok || !data.ok || !data.report) {
      throw new Error(data.error || "리포트 저장에 실패했습니다.");
    }
    const saved = data.report as SavedLearningReport;
    setSavedReport(saved);
    setCommentDirty(false);
    setReportHistory((prev) => {
      const rest = prev.filter((item) => item.id !== saved.id);
      return [saved, ...rest].slice(0, 12);
    });
    onReportSaved?.(saved);
    return saved;
  };

  const handleSaveComment = async () => {
    if (saving) return;
    setSaving(true);
    setNotice("");
    try {
      await persistReport(false);
      setNotice("리포트 내용과 선생님 한마디를 저장했습니다.");
      playSoftTone(760, 0.14);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "저장에 실패했습니다.");
    } finally {
      setSaving(false);
    }
  };

  const handleCopyShareLink = async () => {
    if (sharing) return;
    setSharing(true);
    setNotice("");
    try {
      const saved = await persistReport(true);
      if (!saved?.share_token) return;
      const url = `${window.location.origin}/r/${saved.share_token}`;
      try {
        await navigator.clipboard?.writeText(url);
        setCopiedKey("link");
        window.setTimeout(() => setCopiedKey(""), 2200);
        setNotice("모바일 공유 링크가 생성되어 클립보드에 복사되었습니다.");
      } catch {
        setNotice(`공유 링크: ${url}`);
      }
      playSoftTone(820, 0.16);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "링크 생성에 실패했습니다.");
    } finally {
      setSharing(false);
    }
  };

  const handleCopyKakaoText = async () => {
    const text = buildKakaoShareMessage(report, {
      teacherComment,
      homeTip,
      shareUrl: shareUrl || null
    });
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedKey("kakao");
      window.setTimeout(() => setCopiedKey(""), 2200);
      setNotice(
        shareUrl
          ? "카톡 공유 문구(모바일 링크 포함)를 복사했습니다."
          : "카톡 공유 문구를 복사했습니다. 링크까지 넣으려면 먼저 '모바일 링크 복사'를 눌러 주세요."
      );
      playSoftTone(780, 0.12);
    } catch {
      setNotice("복사 권한이 없습니다. 직접 선택해 복사해 주세요.");
    }
  };

  const handlePrintPdf = () => {
    printStructuredReportsHtml([
      {
        report,
        teacherComment: teacherComment.trim() || report.defaultTeacherComment,
        homeTip: homeTip.trim() || report.defaultHomeTip
      }
    ]);
  };

  const isMonthly = periodType === "monthly";
  const prevLabel = isMonthly ? "지난 달" : "지난 주";
  const { summary } = report;
  const statusPill =
    summary.statusLevel === "excellent"
      ? { label: "매우 우수", cls: "bg-[#f0f7f6] border-[#b8d8d3] text-[#2b6960]" }
      : summary.statusLevel === "attention"
        ? { label: "관심 점검", cls: "bg-amber-50 border-amber-300 text-amber-900" }
        : { label: "안정 진행", cls: "bg-sky-50 border-sky-200 text-sky-800" };

  return (
    <div className="space-y-4">
      {/* Top Toolbar (Period Switcher when standalone) */}
      {!controlledPeriodType && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#e5dcc9] rounded-2xl px-4 py-3">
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
              주간 리포트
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
              월간 종합
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPeriodOffset(periodOffset - 1)}
              className="p-1.5 rounded-lg border border-[#e5dcc9] bg-[#fbf8f2] hover:bg-[#f2ece1] text-slate-700 cursor-pointer"
              aria-label="이전 기간"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-extrabold text-slate-800 min-w-[140px] text-center">
              {periodRange.labelKr}
            </span>
            <button
              type="button"
              disabled={periodOffset >= 0}
              onClick={() => setPeriodOffset(Math.min(0, periodOffset + 1))}
              className="p-1.5 rounded-lg border border-[#e5dcc9] bg-[#fbf8f2] hover:bg-[#f2ece1] text-slate-700 disabled:opacity-40 cursor-pointer"
              aria-label="다음 기간"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#fbf8f2] border border-[#e5dcc9] rounded-2xl px-4 py-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {savedReport?.shared_at ? (
            <span className="px-2.5 py-1 rounded-full bg-[#f0f7f6] border border-[#b8d8d3] text-[#2b6960] font-bold">
              공유됨
            </span>
          ) : savedReport ? (
            <span className="px-2.5 py-1 rounded-full bg-sky-50 border border-sky-200 text-sky-800 font-bold">
              작성됨
            </span>
          ) : (
            <span className="px-2.5 py-1 rounded-full bg-white border border-[#e5dcc9] text-slate-600 font-bold">
              초안
            </span>
          )}
          {shareUrl && (
            <a
              href={shareUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-sky-700 font-bold hover:underline"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              학부모 화면 열기
            </a>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={sharing || loading}
            onClick={() => void handleCopyShareLink()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-bold disabled:opacity-50 cursor-pointer transition"
          >
            {copiedKey === "link" ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <Link2 className="w-3.5 h-3.5" />
            )}
            {sharing ? "생성 중..." : copiedKey === "link" ? "링크 복사됨" : "모바일 링크 복사"}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleCopyKakaoText()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-[#e5dcc9] hover:bg-[#f2ece1] text-slate-800 text-xs font-bold disabled:opacity-50 cursor-pointer transition"
          >
            {copiedKey === "kakao" ? (
              <Check className="w-3.5 h-3.5 text-success-700" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copiedKey === "kakao" ? "문구 복사됨" : "카톡 문구 복사"}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full btn-slate-glass text-xs font-bold disabled:opacity-50 cursor-pointer transition"
          >
            <Printer className="w-3.5 h-3.5" />
            A4 1장 PDF 인쇄
          </button>
        </div>
      </div>

      {notice && (
        <div className="text-xs font-semibold text-sky-900 bg-sky-50 border border-sky-200 rounded-xl px-3.5 py-2">
          {notice}
        </div>
      )}

      {/* Live Parent-View Preview */}
      <div className="bg-white border border-[#e5dcc9] rounded-2xl p-5 space-y-5">
        {loading ? (
          <div className="py-12 text-center text-xs font-semibold text-slate-500">
            학습 데이터를 정리하고 있습니다...
          </div>
        ) : (
          <>
            {/* Preview Header */}
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#efe7d7]">
              <div>
                <div className="text-[11px] font-extrabold text-[#0284c7]">
                  {report.academyName} · {isMonthly ? "월간 종합 학습 리포트" : "주간 학습 리포트"}
                </div>
                <h3 className="text-lg font-black text-slate-900 mt-0.5">
                  {report.studentName}{" "}
                  <span className="text-xs font-bold text-slate-500">
                    {report.studentGrade} · {report.stageLabel}
                  </span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {report.periodLabelKr} ({report.shortRangeKr}) · 배정 원서:{" "}
                  <strong className="text-slate-700">{report.bookTitle}</strong>
                </p>
              </div>
              <span className={`px-2.5 py-1 rounded-full border text-[11px] font-extrabold ${statusPill.cls}`}>
                {statusPill.label}
              </span>
            </div>

            {/* Headline + KPIs */}
            <p className="text-sm font-bold text-slate-800 pl-3 border-l-[3px] border-[#0284c7]">
              {summary.headlineKr}
            </p>

            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-[#fbf8f2] border border-[#e5dcc9] p-3">
                <div className="text-[11px] font-bold text-slate-500">학습 참여일</div>
                <div className="text-xl font-black text-slate-900 mt-0.5">
                  {summary.studyDays}
                  <span className="text-xs font-bold text-slate-500 ml-0.5">일</span>
                </div>
                <div
                  className={`text-[11px] font-semibold ${
                    summary.studyDaysDelta > 0 ? "text-success-700" : "text-slate-500"
                  }`}
                >
                  {summary.prevStudyDays > 0 || summary.studyDaysDelta !== 0
                    ? `${prevLabel} 대비 ${summary.studyDaysDelta >= 0 ? "+" : ""}${summary.studyDaysDelta}일`
                    : `${summary.totalDays}일 중`}
                </div>
              </div>

              <div className="rounded-xl bg-[#fbf8f2] border border-[#e5dcc9] p-3">
                <div className="text-[11px] font-bold text-slate-500">완료 활동</div>
                <div className="text-xl font-black text-slate-900 mt-0.5">
                  {summary.totalActivities}
                  <span className="text-xs font-bold text-slate-500 ml-0.5">회</span>
                </div>
                <div className="text-[11px] font-semibold text-slate-500">
                  {isMonthly ? "한 달 누적" : "한 주 누적"}
                </div>
              </div>

              <div className="rounded-xl bg-[#fbf8f2] border border-[#e5dcc9] p-3">
                <div className="text-[11px] font-bold text-slate-500">평균 성취도</div>
                <div
                  className={`text-xl font-black mt-0.5 ${
                    summary.avgScorePct !== null && summary.avgScorePct >= 85
                      ? "text-success-700"
                      : summary.avgScorePct !== null && summary.avgScorePct < 70
                        ? "text-danger-700"
                        : "text-slate-900"
                  }`}
                >
                  {summary.avgScorePct !== null ? `${summary.avgScorePct}%` : "—"}
                </div>
                <div
                  className={`text-[11px] font-semibold ${
                    summary.scoreDelta !== null && summary.scoreDelta > 0
                      ? "text-success-700"
                      : "text-slate-500"
                  }`}
                >
                  {summary.scoreDelta !== null
                    ? `${prevLabel} 대비 ${summary.scoreDelta >= 0 ? "+" : ""}${summary.scoreDelta}%`
                    : "활동 기준"}
                </div>
              </div>
            </div>

            {/* Rhythm Visual */}
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-slate-700">
                {isMonthly ? "주차별 학습 리듬" : "요일별 학습 리듬"}
              </div>
              <div
                className="grid gap-1.5"
                style={{
                  gridTemplateColumns: `repeat(${Math.max(1, summary.rhythmItems.length)}, minmax(0, 1fr))`
                }}
              >
                {summary.rhythmItems.map((r) => (
                  <div
                    key={r.key}
                    className={`rounded-lg border py-2 px-1 text-center ${
                      r.active ? "bg-[#f2f8f7] border-[#9ec5bf]" : "bg-slate-50 border-slate-200"
                    }`}
                  >
                    <div className="text-[10px] font-extrabold text-slate-700">{r.label}</div>
                    <div className="text-[9px] text-slate-400">{r.subLabel}</div>
                    <div className="my-1 flex justify-center">
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${
                          r.active ? "bg-[#2b6960]" : "bg-slate-300"
                        }`}
                      />
                    </div>
                    <div
                      className={`text-[10px] font-bold ${
                        r.active ? "text-[#2b6960]" : "text-slate-400"
                      }`}
                    >
                      {r.active ? (isMonthly ? `${r.count}일` : `${r.count}회`) : "—"}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Domain Cards */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-700">영역별 학습 성취</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {report.domains.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-xl border border-[#e5dcc9] bg-[#fdfaf2]/60 p-3.5 space-y-1.5"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-black text-slate-900">{d.titleKr}</span>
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
                            className="px-2 py-0.5 rounded-full bg-danger-50 border border-danger-200 text-danger-700 text-[10px] font-bold"
                          >
                            {w.label}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[10px] font-semibold text-success-700">
                        특이 보강 항목 없음
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Highlights & Plans */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-xl bg-[#f2f8f7] border border-[#c5ded9] p-3.5 space-y-1.5">
                <div className="text-xs font-black text-[#2b6960]">
                  {isMonthly ? "이번 달 잘한 점" : "이번 주 잘한 점"}
                </div>
                <ul className="list-disc pl-4 space-y-1 text-xs text-slate-800 leading-relaxed">
                  {report.highlights.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl bg-[#fdfaf2] border border-[#e5dcc9] p-3.5 space-y-1.5">
                <div className="text-xs font-black text-amber-900">
                  보강 포인트 · 학원 지도 계획
                </div>
                <div className="space-y-1.5 text-xs">
                  {report.focusPlans.map((f, i) => (
                    <div key={i}>
                      <div className="font-extrabold text-slate-900">{f.topic}</div>
                      <div className="text-slate-700 leading-relaxed">{f.plan}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Teacher Comment Editor */}
            <div className="rounded-xl border border-[#d8ceb8] bg-[#fbf8f2] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-black text-slate-900">
                  선생님 한마디 (학부모 리포트에 표시 · 저장)
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTeacherComment(report.defaultTeacherComment);
                      setHomeTip(report.defaultHomeTip);
                      setCommentDirty(true);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    초안 다시 채우기
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveComment()}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full btn-slate-glass text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="w-3 h-3" />
                    {saving ? "저장 중..." : commentDirty ? "변경사항 저장" : "저장"}
                  </button>
                </div>
              </div>

              <textarea
                rows={4}
                value={teacherComment}
                onChange={(e) => {
                  setTeacherComment(e.target.value);
                  setCommentDirty(true);
                }}
                placeholder="성장 포인트 -> 구체적 근거 -> 다음 계획 순서로 편하게 다듬어 주세요."
                className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#e5dcc9] text-xs text-slate-900 leading-relaxed focus:outline-none focus:border-[#0284c7]"
              />

              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-700">
                  가정 응원 팁 (1줄)
                </label>
                <input
                  type="text"
                  value={homeTip}
                  onChange={(e) => {
                    setHomeTip(e.target.value);
                    setCommentDirty(true);
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#e5dcc9] text-xs text-slate-900 focus:outline-none focus:border-[#0284c7]"
                />
              </div>

              {report.sharedRecordingId && (
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer select-none pt-1">
                  <input
                    type="checkbox"
                    checked={includeRecording}
                    onChange={(e) => {
                      setIncludeRecording(e.target.checked);
                      setCommentDirty(true);
                    }}
                    className="w-4 h-4 accent-[#0284c7]"
                  />
                  <Volume2 className="w-3.5 h-3.5 text-[#0284c7]" />
                  <span>
                    모바일 공유 링크에 최근 낭독 녹음 함께 담기 ({report.sharedRecordingLabel})
                  </span>
                </label>
              )}
            </div>

            {/* Collapsible Past Comments & Raw Activity Logs */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {reportHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowHistory((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  {showHistory ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  지난 리포트 코멘트 ({reportHistory.length}건)
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowRawLogs((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                {showRawLogs ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                원본 활동 기록 확인 ({logs.length}건)
              </button>
            </div>

            {showHistory && (
              <div className="divide-y divide-[#e5dcc9] border border-[#e5dcc9] rounded-xl bg-[#fbf8f2]/70 max-h-[260px] overflow-y-auto">
                {reportHistory.map((h) => (
                  <div key={h.id} className="p-3 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-slate-800">
                        {h.period_type === "monthly" ? "월간" : "주간"} · {h.start_date} ~ {h.end_date}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {h.shared_at ? "공유됨" : "저장됨"} · {h.teacher_name}
                      </span>
                    </div>
                    <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                      {h.teacher_comment || "(코멘트 없음)"}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {showRawLogs && (
              <div className="border border-[#e5dcc9] rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#fbf8f2] border-b border-[#e5dcc9] text-[11px] font-bold text-slate-500">
                      <th className="py-2 px-3">날짜</th>
                      <th className="py-2 px-3">영역</th>
                      <th className="py-2 px-3">활동</th>
                      <th className="py-2 px-3">점수/진도</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5dcc9]">
                    {logs.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-5 text-center text-slate-500">
                          기록된 활동이 없습니다.
                        </td>
                      </tr>
                    ) : (
                      logs.map((lg) => (
                        <tr key={lg.id}>
                          <td className="py-2 px-3 whitespace-nowrap text-slate-600">
                            {formatKoreanDateShort(lg.study_date)}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap font-bold text-sky-800">
                            {getSessionTypeLabel(lg.session_type)}
                          </td>
                          <td className="py-2 px-3 text-slate-800">
                            {lg.target_label || lg.target_id || "-"}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap font-semibold text-slate-700">
                            {lg.score_pct !== null && lg.score_pct !== undefined
                              ? `${lg.score_pct}%`
                              : lg.progress_pct !== null && lg.progress_pct !== undefined
                                ? `진도 ${lg.progress_pct}%`
                                : "완료"}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
