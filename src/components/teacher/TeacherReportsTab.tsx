import React, { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import type {
  Academy,
  AcademyStudySummaryMap,
  Book,
  StudentUser,
  TeacherAccount
} from "../../types";
import {
  STAGE_BANDS,
  formatSimpleStageLabel,
  getStageBandForLevel,
  getWeekRangeForOffset,
  type StageBandId
} from "../../utils/teacherHelpers";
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

  const [weekOffset, setWeekOffset] = useState(0);
  const [teacherFilter, setTeacherFilter] = useState<string>(
    isDirectorOrAdmin ? "ALL" : loggedTeacher.id
  );
  const [stageBandFilter, setStageBandFilter] = useState<"ALL" | StageBandId>(
    "ALL"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [summaryMap, setSummaryMap] = useState<AcademyStudySummaryMap>({});
  const [loadingSummary, setLoadingSummary] = useState(false);

  const weekRange = useMemo(
    () => getWeekRangeForOffset(weekOffset),
    [weekOffset]
  );

  useEffect(() => {
    let active = true;
    const loadSummary = async () => {
      setLoadingSummary(true);
      try {
        const res = await fetch(
          `/api/students/study-logs/summary?startDate=${encodeURIComponent(
            weekRange.startDate
          )}&endDate=${encodeURIComponent(weekRange.endDate)}`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (active && data.ok && data.summaries) {
          setSummaryMap(data.summaries as AcademyStudySummaryMap);
        }
      } catch {
        // ignore network hiccup
      } finally {
        if (active) setLoadingSummary(false);
      }
    };
    void loadSummary();
    return () => {
      active = false;
    };
  }, [weekRange.startDate, weekRange.endDate]);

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
    let needReviewCount = 0;
    for (const u of teacherUsers) {
      const s = summaryMap[u.id];
      if (s && s.log_count > 0) {
        activeCount += 1;
        totalDays += s.study_days;
        if (
          s.top_weak_items.length > 0 ||
          (s.avg_score_pct !== null && s.avg_score_pct < 80)
        ) {
          needReviewCount += 1;
        }
      }
    }
    const avgDays =
      activeCount > 0 ? (totalDays / activeCount).toFixed(1) : "0.0";
    return { activeCount, avgDays, needReviewCount };
  }, [teacherUsers, summaryMap]);

  if (users.length === 0) {
    return (
      <div className="max-w-lg bg-white border border-[#e5dcc9] rounded-2xl p-6 text-sm font-semibold text-slate-700">
        등록된 학생이 없습니다. 먼저 &lsquo;내 학생&rsquo; 메뉴에서 학생을 등록해 주세요.
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#e5dcc9]">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">주차별 학습 리포트</h2>
          <p className="text-xs text-slate-600 mt-1">
            학생별 주간 출석·점수·보강 포인트를 확인하고 PDF 인쇄 또는 학부모 안내 문구로 복사할 수 있습니다.
          </p>
        </div>

        <div className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#e5dcc9] p-1">
          <button
            type="button"
            onClick={() => setWeekOffset((w) => w - 1)}
            className="p-1.5 rounded-lg hover:bg-[#fbf8f2] text-slate-700 cursor-pointer"
            title="이전 주"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-2.5 text-xs font-extrabold text-slate-900">
            {weekRange.labelKr}
          </span>
          <button
            type="button"
            disabled={weekOffset >= 0}
            onClick={() => setWeekOffset((w) => Math.min(0, w + 1))}
            className="p-1.5 rounded-lg hover:bg-[#fbf8f2] text-slate-700 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
            title="다음 주"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Top 3 Academy Weekly Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-[#e5dcc9] rounded-2xl p-4">
          <div className="text-xs font-bold text-slate-500">주간 학습 참여 학생</div>
          <div className="text-xl font-black text-slate-900 mt-1">
            {overviewStats.activeCount} / {teacherUsers.length}명
          </div>
        </div>
        <div className="bg-white border border-[#e5dcc9] rounded-2xl p-4">
          <div className="text-xs font-bold text-slate-500">참여 학생 평균 학습일</div>
          <div className="text-xl font-black text-success-700 mt-1">
            주 {overviewStats.avgDays}일
          </div>
        </div>
        <div className="bg-white border border-[#e5dcc9] rounded-2xl p-4">
          <div className="text-xs font-bold text-slate-500">보강 확인 필요</div>
          <div
            className={`text-xl font-black mt-1 ${
              overviewStats.needReviewCount > 0
                ? "text-danger-700"
                : "text-success-700"
            }`}
          >
            {overviewStats.needReviewCount}명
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

      {/* 2-Column List + Selected Student Weekly Report */}
      <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-5 items-start">
        <div className="bg-white border border-[#e5dcc9] rounded-2xl overflow-hidden">
          <div className="px-4 py-2.5 bg-[#fbf8f2] border-b border-[#e5dcc9] flex items-center justify-between text-xs font-extrabold text-slate-700">
            <span>학생 선택 ({filteredUsers.length}명)</span>
            {loadingSummary && (
              <span className="text-[11px] font-semibold text-slate-400">
                갱신 중...
              </span>
            )}
          </div>
          <div className="divide-y divide-[#e5dcc9] max-h-[620px] overflow-y-auto">
            {filteredUsers.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                조건에 맞는 학생이 없습니다.
              </div>
            ) : (
              filteredUsers.map((u) => {
                const s = summaryMap[u.id];
                const isSelected = activeStudent?.id === u.id;
                const weakCount = s?.top_weak_items.length || 0;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => onSelectStudent(u.id)}
                    className={`w-full text-left px-4 py-3 transition cursor-pointer flex items-center justify-between gap-2 ${
                      isSelected
                        ? "bg-sky-50 border-l-4 border-l-sky-600"
                        : "hover:bg-[#fbf8f2]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 truncate">
                        {u.name}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {formatSimpleStageLabel(u.level)} · {u.grade_label}
                      </div>
                    </div>
                    <div className="text-right shrink-0 space-y-0.5">
                      <div
                        className={`text-xs font-extrabold ${
                          s && s.log_count > 0
                            ? "text-success-700"
                            : "text-slate-400"
                        }`}
                      >
                        {s && s.log_count > 0 ? `${s.study_days}/7일` : "미참여"}
                      </div>
                      <div className="text-[11px] font-semibold text-slate-500">
                        {s?.avg_score_pct !== null && s?.avg_score_pct !== undefined
                          ? `${s.avg_score_pct}%`
                          : ""}
                        {weakCount > 0 ? (
                          <span className="text-danger-700 ml-1">
                            보강 {weakCount}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </button>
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
              weekOffset={weekOffset}
              onChangeWeekOffset={setWeekOffset}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
};
