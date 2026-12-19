import React, { useEffect, useState } from "react";
import { Printer, Volume2 } from "lucide-react";
import type { PublicReportPayload } from "../types";

interface PublicReportPageProps {
  token: string;
}

export const PublicReportPage: React.FC<PublicReportPageProps> = ({ token }) => {
  const [report, setReport] = useState<PublicReportPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const res = await fetch(`/api/public/report/${encodeURIComponent(token)}`);
        const data = await res.json();
        if (!active) return;
        if (!res.ok || !data.ok || !data.report) {
          setError(data.error || "리포트를 찾을 수 없거나 열람할 수 없습니다.");
          setReport(null);
          return;
        }
        setReport(data.report as PublicReportPayload);
      } catch {
        if (active) setError("네트워크 연결을 확인한 뒤 다시 열어 주세요.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [token]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#fbf8f2] flex flex-col items-center justify-center px-4 gap-3">
        <div className="w-8 h-8 rounded-full border-2 border-[#e5dcc9] border-t-[#0284c7] animate-spin" />
        <p className="text-sm font-semibold text-slate-600">학습 리포트를 불러오고 있습니다...</p>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="min-h-screen bg-[#fbf8f2] flex items-center justify-center px-4">
        <div className="max-w-sm w-full bg-white border border-[#e5dcc9] rounded-2xl p-6 text-center space-y-2.5">
          <h1 className="text-base font-bold text-slate-900">리포트를 열 수 없습니다</h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            {error || "링크가 올바르지 않거나 삭제되었습니다."}
          </p>
        </div>
      </div>
    );
  }

  const isMonthly = report.period_type === "monthly";
  const snap = report.snapshot || {};
  const summary = snap.summary;
  const domains = Array.isArray(snap.domains) ? snap.domains : [];
  const highlights = Array.isArray(snap.highlights) ? snap.highlights : [];
  const focusPlans = Array.isArray(snap.focusPlans) ? snap.focusPlans : [];
  const prevLabel = isMonthly ? "지난 달" : "지난 주";

  const statusMeta =
    summary?.statusLevel === "excellent"
      ? { label: "매우 우수", cls: "bg-[#f0f7f6] border-[#b8d8d3] text-[#2b6960]" }
      : summary?.statusLevel === "attention"
        ? { label: "관심 점검", cls: "bg-amber-50 border-amber-300 text-amber-900" }
        : { label: "안정 진행", cls: "bg-sky-50 border-sky-200 text-sky-800" };

  return (
    <div className="min-h-screen bg-[#fbf8f2] text-slate-900 pb-10">
      <div className="max-w-xl mx-auto px-4 pt-5 space-y-4">
        {/* Header Card */}
        <header className="bg-white border border-[#e5dcc9] rounded-2xl p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-extrabold text-[#0284c7]">{report.academy_name}</div>
              <h1 className="text-xl font-black text-slate-900 mt-0.5">
                {isMonthly ? "월간 종합 학습 리포트" : "주간 학습 리포트"}
              </h1>
              <p className="text-xs font-semibold text-slate-500 mt-0.5">
                {snap.periodLabelKr || `${report.start_date} ~ ${report.end_date}`}
                {snap.shortRangeKr ? ` (${snap.shortRangeKr})` : ""}
              </p>
            </div>
            <span className={`px-2.5 py-1 rounded-full border text-[11px] font-extrabold shrink-0 ${statusMeta.cls}`}>
              {statusMeta.label}
            </span>
          </div>

          <div className="pt-3 border-t border-[#efe7d7] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="text-base font-black text-slate-900">{report.student_name}</strong>
              {report.student_grade && (
                <span className="px-2 py-0.5 rounded-full bg-[#f2ece1] text-slate-700 font-bold text-[11px]">
                  {report.student_grade}
                </span>
              )}
              {snap.stageLabel && (
                <span className="px-2 py-0.5 rounded-full bg-[#f2ece1] text-slate-700 font-bold text-[11px]">
                  {snap.stageLabel}
                </span>
              )}
            </div>
            <span className="text-slate-500 font-semibold">담당 {report.teacher_name}</span>
          </div>

          {snap.bookTitle && snap.bookTitle !== "미배정" && (
            <div className="text-xs text-slate-600 bg-[#fbf8f2] border border-[#e5dcc9] rounded-xl px-3 py-2">
              배정 원서: <strong className="text-slate-900">{snap.bookTitle}</strong>
            </div>
          )}
        </header>

        {/* Summary KPI + Headline */}
        {summary && (
          <section className="bg-white border border-[#e5dcc9] rounded-2xl p-5 space-y-4">
            <p className="text-sm font-bold text-slate-800 leading-relaxed pl-3 border-l-[3px] border-[#0284c7]">
              {summary.headlineKr}
            </p>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-[#fbf8f2] border border-[#e5dcc9] p-3 text-center">
                <div className="text-[11px] font-bold text-slate-500">참여일</div>
                <div className="text-xl font-black text-slate-900 mt-0.5">
                  {summary.studyDays}
                  <span className="text-xs font-bold text-slate-500 ml-0.5">일</span>
                </div>
                <div
                  className={`text-[10px] font-semibold mt-0.5 ${
                    summary.studyDaysDelta > 0 ? "text-success-700" : "text-slate-500"
                  }`}
                >
                  {summary.prevStudyDays > 0 || summary.studyDaysDelta !== 0
                    ? `${prevLabel} ${summary.studyDaysDelta >= 0 ? "+" : ""}${summary.studyDaysDelta}일`
                    : `${summary.totalDays}일 중`}
                </div>
              </div>

              <div className="rounded-xl bg-[#fbf8f2] border border-[#e5dcc9] p-3 text-center">
                <div className="text-[11px] font-bold text-slate-500">완료 활동</div>
                <div className="text-xl font-black text-slate-900 mt-0.5">
                  {summary.totalActivities}
                  <span className="text-xs font-bold text-slate-500 ml-0.5">회</span>
                </div>
                <div className="text-[10px] font-semibold text-slate-500 mt-0.5">
                  {isMonthly ? "한 달 누적" : "한 주 누적"}
                </div>
              </div>

              <div className="rounded-xl bg-[#fbf8f2] border border-[#e5dcc9] p-3 text-center">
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
                  className={`text-[10px] font-semibold mt-0.5 ${
                    summary.scoreDelta !== null && summary.scoreDelta > 0
                      ? "text-success-700"
                      : "text-slate-500"
                  }`}
                >
                  {summary.scoreDelta !== null
                    ? `${prevLabel} ${summary.scoreDelta >= 0 ? "+" : ""}${summary.scoreDelta}%`
                    : "활동 기준"}
                </div>
              </div>
            </div>

            {Array.isArray(summary.rhythmItems) && summary.rhythmItems.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-700">
                  {isMonthly ? "주차별 학습 리듬" : "요일별 학습 리듬"}
                </div>
                <div
                  className="grid gap-1.5"
                  style={{
                    gridTemplateColumns: `repeat(${summary.rhythmItems.length}, minmax(0, 1fr))`
                  }}
                >
                  {summary.rhythmItems.map((r) => (
                    <div
                      key={r.key}
                      className={`rounded-lg border py-2 px-1 text-center ${
                        r.active
                          ? "bg-[#f2f8f7] border-[#9ec5bf]"
                          : "bg-slate-50 border-slate-200"
                      }`}
                    >
                      <div className="text-[10px] font-extrabold text-slate-700">{r.label}</div>
                      <div className="my-1.5 flex justify-center">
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
            )}
          </section>
        )}

        {/* Shared Voice Recording */}
        {report.shared_recording?.audio_data_url && (
          <section className="bg-white border border-sky-200 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-sm font-black text-slate-900">
                <Volume2 className="w-4 h-4 text-[#0284c7]" />
                아이의 낭독 목소리 들어보기
              </div>
              {typeof report.shared_recording.score === "number" && (
                <span className="text-xs font-extrabold text-success-700">
                  {report.shared_recording.score}점
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600">{report.shared_recording.label}</p>
            <audio
              controls
              src={report.shared_recording.audio_data_url}
              className="w-full h-10"
            />
          </section>
        )}

        {/* Active Domains */}
        {domains.length > 0 && (
          <section className="space-y-2.5">
            <h2 className="text-sm font-black text-slate-900 px-1">영역별 학습 성취</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {domains.map((d) => (
                <div
                  key={d.id}
                  className="bg-white border border-[#e5dcc9] rounded-2xl p-4 space-y-2"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-black text-slate-900">{d.titleKr}</span>
                    <span className="text-xs font-extrabold text-[#0284c7] shrink-0">
                      {d.primaryMetric}
                    </span>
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
                      {d.weakItems.slice(0, 5).map((w) => (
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
                  {d.noteKr && (
                    <p className="text-[11px] text-slate-600 bg-slate-50 rounded-lg px-2.5 py-1.5 leading-relaxed">
                      {d.noteKr}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Highlights & Plans */}
        {(highlights.length > 0 || focusPlans.length > 0) && (
          <section className="grid grid-cols-1 gap-3">
            {highlights.length > 0 && (
              <div className="bg-[#f2f8f7] border border-[#c5ded9] rounded-2xl p-4 space-y-2">
                <h2 className="text-sm font-black text-[#2b6960]">
                  {isMonthly ? "이번 달 잘한 점" : "이번 주 잘한 점"}
                </h2>
                <ul className="list-disc pl-4 space-y-1 text-xs text-slate-800 leading-relaxed">
                  {highlights.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              </div>
            )}

            {focusPlans.length > 0 && (
              <div className="bg-[#fdfaf2] border border-[#e5dcc9] rounded-2xl p-4 space-y-2.5">
                <h2 className="text-sm font-black text-amber-900">
                  보강 포인트 · 학원 지도 계획
                </h2>
                <div className="space-y-2">
                  {focusPlans.map((f, i) => (
                    <div key={i} className="text-xs leading-relaxed">
                      <div className="font-extrabold text-slate-900">{f.topic}</div>
                      <div className="text-slate-700 mt-0.5">{f.plan}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Teacher Comment & Home Tip */}
        <section className="bg-white border border-[#e5dcc9] rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-black text-slate-900">선생님 한마디</h2>
          <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
            {report.teacher_comment || snap.defaultTeacherComment || ""}
          </p>
          {(report.home_tip || snap.defaultHomeTip) && (
            <div className="rounded-xl bg-sky-50 border border-sky-200 p-3 text-xs text-sky-900 leading-relaxed">
              <strong className="font-extrabold">가정에서의 짧은 응원</strong> ·{" "}
              {report.home_tip || snap.defaultHomeTip}
            </div>
          )}
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 pt-2 px-1 text-xs text-slate-500">
          <span>
            {report.academy_name} · 담당 {report.teacher_name}
          </span>
          <button
            type="button"
            onClick={() => window.print()}
            className="print:hidden inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-[#e5dcc9] hover:bg-[#f2ece1] text-slate-800 font-bold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            PDF 저장 / 인쇄
          </button>
        </footer>
      </div>
    </div>
  );
};
