import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Printer,
  RefreshCw,
  Sparkles
} from "lucide-react";
import type {
  Book,
  StudentStudyLogsPayload,
  StudentUser,
  StudyLogDailySummary,
  StudyLogEntry,
  StudyLogWeakItem
} from "../../types";
import {
  buildWeeklyParentReportText,
  formatKoreanDateShort,
  formatSimpleStageLabel,
  getSessionTypeLabel,
  getWeekRangeForOffset,
  summarizeFocusRecommendations
} from "../../utils/teacherHelpers";
import { playSoftTone } from "../../utils/speech";
import { printWeeklyReportHtml } from "./weeklyReportPrinter";

interface TeacherWeeklyReportPanelProps {
  student: StudentUser;
  book?: Book;
  academyName: string;
  teacherName: string;
  canUseAi: boolean;
  weekOffset?: number;
  onChangeWeekOffset?: (nextOffset: number) => void;
}

const WEEKDAY_LABELS = ["월", "화", "수", "목", "금", "토", "일"];

export const TeacherWeeklyReportPanel: React.FC<
  TeacherWeeklyReportPanelProps
> = ({
  student,
  book,
  academyName,
  teacherName,
  canUseAi,
  weekOffset: controlledOffset,
  onChangeWeekOffset
}) => {
  const [internalOffset, setInternalOffset] = useState(0);
  const activeOffset =
    controlledOffset !== undefined ? controlledOffset : internalOffset;
  const setWeekOffset = (next: number) => {
    if (onChangeWeekOffset) onChangeWeekOffset(next);
    else setInternalOffset(next);
  };

  const weekRange = useMemo(
    () => getWeekRangeForOffset(activeOffset),
    [activeOffset]
  );

  const [loading, setLoading] = useState(false);
  const [logs, setLogs] = useState<StudyLogEntry[]>([]);
  const [dailySummary, setDailySummary] = useState<StudyLogDailySummary[]>([]);
  const [weakItemCounts, setWeakItemCounts] = useState<StudyLogWeakItem[]>([]);

  const [teacherNote, setTeacherNote] = useState("");
  const [parentText, setParentText] = useState("");
  const parentDirtyRef = useRef(false);
  const [copied, setCopied] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);

  useEffect(() => {
    parentDirtyRef.current = false;
    setTeacherNote("");
    setCopied(false);
  }, [student.id, weekRange.startDate]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/students/study-logs?userId=${encodeURIComponent(
            student.id
          )}&startDate=${encodeURIComponent(
            weekRange.startDate
          )}&endDate=${encodeURIComponent(weekRange.endDate)}&limit=200`
        );
        if (!res.ok) return;
        const data = (await res.json()) as Partial<StudentStudyLogsPayload> & {
          ok?: boolean;
        };
        if (!active || !data.ok) return;
        setLogs(Array.isArray(data.logs) ? data.logs : []);
        setDailySummary(
          Array.isArray(data.dailySummary) ? data.dailySummary : []
        );
        setWeakItemCounts(
          Array.isArray(data.weakItemCounts) ? data.weakItemCounts : []
        );
      } catch {
        // ignore transient network error
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [student.id, weekRange.startDate, weekRange.endDate]);

  useEffect(() => {
    if (parentDirtyRef.current) return;
    setParentText(
      buildWeeklyParentReportText({
        student,
        bookTitle: book?.title,
        academyName,
        weekLabelKr: weekRange.labelKr,
        logs,
        dailySummary,
        weakItemCounts,
        teacherNote
      })
    );
  }, [
    student,
    book?.title,
    academyName,
    weekRange.labelKr,
    logs,
    dailySummary,
    weakItemCounts,
    teacherNote
  ]);

  const dailyMap = useMemo(
    () => new Map(dailySummary.map((d) => [d.study_date, d])),
    [dailySummary]
  );

  const groupedLogs = useMemo(() => {
    const groups: Array<{ date: string; items: StudyLogEntry[] }> = [];
    const byDate = new Map<string, StudyLogEntry[]>();
    for (const lg of logs) {
      let arr = byDate.get(lg.study_date);
      if (!arr) {
        arr = [];
        byDate.set(lg.study_date, arr);
        groups.push({ date: lg.study_date, items: arr });
      }
      arr.push(lg);
    }
    return groups;
  }, [logs]);

  const scoredLogs = useMemo(
    () =>
      logs.filter((lg) => lg.score_pct !== null && lg.score_pct !== undefined),
    [logs]
  );

  const avgScore = useMemo(() => {
    if (scoredLogs.length === 0) return null;
    return Math.round(
      scoredLogs.reduce((acc, lg) => acc + Number(lg.score_pct), 0) /
        scoredLogs.length
    );
  }, [scoredLogs]);

  const focusNotes = useMemo(
    () => summarizeFocusRecommendations(weakItemCounts, dailySummary, logs),
    [weakItemCounts, dailySummary, logs]
  );

  const handleRegenerateText = () => {
    parentDirtyRef.current = false;
    setParentText(
      buildWeeklyParentReportText({
        student,
        bookTitle: book?.title,
        academyName,
        weekLabelKr: weekRange.labelKr,
        logs,
        dailySummary,
        weakItemCounts,
        teacherNote
      })
    );
    playSoftTone(760, 0.12);
  };

  const handleGenerateAiText = async () => {
    if (!canUseAi || !book) return;
    setAiLoading(true);
    setCopied(false);
    try {
      const res = await fetch("/api/teacher/parent-feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: student.id,
          studentName: student.name,
          level: student.level,
          bookTitle: book.title,
          weeklyProgress: {
            w1: student.progress_w1,
            w2: student.progress_w2,
            w3: student.progress_w3,
            w4: student.progress_w4
          }
        })
      });
      const data = await res.json();
      if (res.ok && data.ok && data.message) {
        parentDirtyRef.current = true;
        setParentText(data.message);
        playSoftTone(780, 0.14);
      }
    } finally {
      setAiLoading(false);
    }
  };

  const handleCopyParentText = async () => {
    if (!parentText.trim()) return;
    try {
      await navigator.clipboard?.writeText(parentText);
      setCopied(true);
      playSoftTone(820, 0.12);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const handlePrint = () => {
    const preOpenedWindow = window.open("", "_blank", "width=1020,height=920");
    printWeeklyReportHtml({
      student,
      book,
      academyName,
      teacherName,
      weekRange,
      logs,
      dailySummary,
      weakItemCounts,
      teacherNote,
      preOpenedWindow
    });
  };

  return (
    <div className="space-y-5">
      {/* Week Header + Print */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#e5dcc9] rounded-2xl p-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-black text-slate-900">
              {student.name}
            </h3>
            <span className="px-2.5 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-[11px] font-bold text-sky-800">
              {student.grade_label} · {formatSimpleStageLabel(student.level)}
            </span>
            <span className="text-xs font-semibold text-slate-500">
              {book ? `《${book.title}》` : "원서 미배정"}
            </span>
          </div>
          <div className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-[#fbf8f2] border border-[#e5dcc9] p-1">
            <button
              type="button"
              onClick={() => setWeekOffset(activeOffset - 1)}
              className="p-1.5 rounded-lg hover:bg-white text-slate-700 cursor-pointer"
              title="이전 주"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 text-xs font-extrabold text-slate-800">
              {weekRange.labelKr}
            </span>
            <button
              type="button"
              disabled={activeOffset >= 0}
              onClick={() => setWeekOffset(Math.min(0, activeOffset + 1))}
              className="p-1.5 rounded-lg hover:bg-white text-slate-700 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
              title="다음 주"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={handlePrint}
          className="btn-water-glass px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          A4 리포트 인쇄 / PDF
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-[#e5dcc9] rounded-2xl p-3.5">
          <div className="text-[11px] font-bold text-slate-500">학습 참여일</div>
          <div
            className={`text-lg font-black mt-1 ${
              dailySummary.length >= 3 ? "text-success-700" : "text-slate-900"
            }`}
          >
            {dailySummary.length} / 7일
          </div>
        </div>
        <div className="bg-white border border-[#e5dcc9] rounded-2xl p-3.5">
          <div className="text-[11px] font-bold text-slate-500">완료 활동</div>
          <div className="text-lg font-black text-slate-900 mt-1">
            {logs.length}회
          </div>
        </div>
        <div className="bg-white border border-[#e5dcc9] rounded-2xl p-3.5">
          <div className="text-[11px] font-bold text-slate-500">주간 평균 점수</div>
          <div
            className={`text-lg font-black mt-1 ${
              avgScore === null
                ? "text-slate-400"
                : avgScore >= 80
                  ? "text-success-700"
                  : avgScore < 70
                    ? "text-danger-700"
                    : "text-slate-900"
            }`}
          >
            {avgScore !== null ? `${avgScore}%` : "—"}
          </div>
        </div>
        <div className="bg-white border border-[#e5dcc9] rounded-2xl p-3.5">
          <div className="text-[11px] font-bold text-slate-500">보강 항목</div>
          <div
            className={`text-lg font-black mt-1 ${
              weakItemCounts.length > 0 ? "text-danger-700" : "text-success-700"
            }`}
          >
            {weakItemCounts.length}개
          </div>
        </div>
      </div>

      {/* 7-Day Mon-Sun Strip */}
      <div className="bg-white border border-[#e5dcc9] rounded-2xl p-4 space-y-2.5">
        <div className="text-xs font-extrabold text-slate-700">
          요일별 출석 · 학습 현황
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {weekRange.dates.map((ymd, idx) => {
            const stat = dailyMap.get(ymd);
            const cnt = stat ? stat.log_count : 0;
            const md = `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8, 10))}`;
            return (
              <div
                key={ymd}
                className={`rounded-xl border py-2 px-1 text-center ${
                  cnt > 0
                    ? "bg-success-50 border-success-300 text-success-800"
                    : "bg-[#fbf8f2] border-[#e5dcc9] text-slate-500"
                }`}
              >
                <div className="text-[11px] font-bold">
                  {WEEKDAY_LABELS[idx]} ({md})
                </div>
                <div className="text-xs font-black mt-0.5">
                  {cnt > 0 ? `${cnt}회` : "—"}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Focus / Weak Points */}
      <div className="bg-[#fdfaf2] border border-[#e5dcc9] rounded-2xl p-4 space-y-2.5">
        <div className="text-xs font-extrabold text-slate-800">
          보강할 점 · 복습 분석
        </div>
        {weakItemCounts.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {weakItemCounts.slice(0, 12).map((w) => (
              <span
                key={w.item}
                className="px-2.5 py-1 rounded-full bg-danger-50 border border-danger-200 text-danger-700 text-xs font-bold"
              >
                {w.item} · {w.count}회
              </span>
            ))}
          </div>
        ) : (
          <div className="inline-flex items-center px-2.5 py-1 rounded-full bg-success-50 border border-success-200 text-success-700 text-xs font-bold">
            반복 오답으로 잡힌 항목이 없습니다.
          </div>
        )}
        <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
          {focusNotes.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>

      {/* Daily Timeline */}
      <div className="bg-white border border-[#e5dcc9] rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-extrabold text-slate-800">
            일자별 학습 기록
          </h4>
          {loading && (
            <span className="text-[11px] font-semibold text-slate-400">
              불러오는 중...
            </span>
          )}
        </div>

        {!loading && groupedLogs.length === 0 ? (
          <div className="rounded-xl bg-[#fbf8f2] border border-[#e5dcc9] p-4 text-xs text-slate-500">
            이 주간에 기록된 학습 활동이 없습니다. 학생이 학습을 완료하면 날짜별로 자동 기록됩니다.
          </div>
        ) : (
          <div className="space-y-3">
            {groupedLogs.map((group) => (
              <div
                key={group.date}
                className="rounded-xl border border-[#e5dcc9] overflow-hidden"
              >
                <div className="bg-[#fbf8f2] px-3.5 py-2 border-b border-[#e5dcc9] flex items-center justify-between text-xs font-extrabold text-slate-800">
                  <span>{formatKoreanDateShort(group.date)}</span>
                  <span className="text-slate-500">
                    {group.items.length}개 활동
                  </span>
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
                        {lg.progress_pct !== null &&
                          lg.progress_pct !== undefined && (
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

      {/* Teacher Note + Parent Share Message */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-[#e5dcc9] rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor={`teacher-note-${student.id}`}
              className="text-xs font-extrabold text-slate-800"
            >
              선생님 한마디 (PDF 리포트 · 안내문 반영)
            </label>
          </div>
          <textarea
            id={`teacher-note-${student.id}`}
            rows={5}
            value={teacherNote}
            onChange={(e) => setTeacherNote(e.target.value)}
            placeholder="학생의 이번 주 태도나 집에서 한 번 더 봐주셨으면 하는 부분을 간단히 적어 보세요. 비워 두면 PDF에는 빈 줄이 출력됩니다."
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#fbf8f2] border border-[#e5dcc9] text-xs text-slate-800 leading-relaxed focus:outline-none focus:border-sky-500"
          />
        </div>

        <div className="bg-white border border-[#e5dcc9] rounded-2xl p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor={`parent-msg-${student.id}`}
              className="text-xs font-extrabold text-slate-800"
            >
              학부모 카톡 · 문자 공유 문구
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleRegenerateText}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f2ece1] hover:bg-[#e8dfd1] text-[11px] font-bold text-slate-700 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                문구 새로 쓰기
              </button>
              {canUseAi && book && (
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => void handleGenerateAiText()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 border border-sky-200 hover:bg-sky-100 text-[11px] font-bold text-sky-800 cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3 h-3" />
                  {aiLoading ? "생성 중..." : "AI 문구"}
                </button>
              )}
              <button
                type="button"
                disabled={!parentText.trim()}
                onClick={() => void handleCopyParentText()}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full btn-slate-glass text-[11px] font-bold cursor-pointer disabled:opacity-45"
              >
                <Copy className="w-3 h-3" />
                {copied ? "복사 완료" : "복사"}
              </button>
            </div>
          </div>

          <textarea
            id={`parent-msg-${student.id}`}
            rows={5}
            value={parentText}
            onChange={(e) => {
              parentDirtyRef.current = true;
              setParentText(e.target.value);
            }}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#fbf8f2] border border-[#e5dcc9] text-xs text-slate-800 leading-relaxed focus:outline-none focus:border-sky-500"
          />
        </div>
      </div>
    </div>
  );
};
