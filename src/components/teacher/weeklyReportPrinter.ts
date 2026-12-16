import type {
  Book,
  StudentUser,
  StudyLogDailySummary,
  StudyLogEntry,
  StudyLogWeakItem
} from "../../types";
import { getStudentCurrentWeek } from "../../utils/bookHelpers";
import {
  buildWeeklyParentReportText,
  formatKoreanDateShort,
  formatSimpleStageLabel,
  getKstTodayStr,
  getSessionTypeLabel,
  summarizeFocusRecommendations,
  type WeekRangeInfo
} from "../../utils/teacherHelpers";
import { escHtml } from "./worksheetRuledSvg";

export interface PrintWeeklyReportOptions {
  student: StudentUser;
  book?: Book;
  academyName: string;
  teacherName: string;
  weekRange: WeekRangeInfo;
  logs: StudyLogEntry[];
  dailySummary: StudyLogDailySummary[];
  weakItemCounts: StudyLogWeakItem[];
  teacherNote?: string;
  preOpenedWindow?: Window | null;
}

function formatScoreOrProgress(log: StudyLogEntry): string {
  const parts: string[] = [];
  if (log.score_pct !== null && log.score_pct !== undefined) {
    if (log.correct_count !== null && log.total_count !== null && log.total_count > 0) {
      parts.push(`${log.score_pct}% (${log.correct_count}/${log.total_count})`);
    } else {
      parts.push(`${log.score_pct}%`);
    }
  }
  if (log.progress_pct !== null && log.progress_pct !== undefined) {
    parts.push(`진도 ${log.progress_pct}%`);
  }
  return parts.length > 0 ? parts.join(" · ") : "완료";
}

export function buildWeeklyReportHtml(options: PrintWeeklyReportOptions): string {
  const {
    student,
    book,
    academyName,
    teacherName,
    weekRange,
    logs,
    dailySummary,
    weakItemCounts,
    teacherNote
  } = options;

  const cleanAcademy = academyName.trim() || "BADA 영어";
  const cleanTeacher = teacherName.trim() || "담당 선생님";
  const stageLabel = formatSimpleStageLabel(student.level);
  const issuedDate = getKstTodayStr();
  const activeWeek = getStudentCurrentWeek(student);

  const scoredLogs = logs.filter(
    (lg) => lg.score_pct !== null && lg.score_pct !== undefined
  );
  const avgScore =
    scoredLogs.length > 0
      ? Math.round(
          scoredLogs.reduce((acc, lg) => acc + Number(lg.score_pct), 0) /
            scoredLogs.length
        )
      : null;

  const dailyMap = new Map(dailySummary.map((d) => [d.study_date, d]));
  const recs = summarizeFocusRecommendations(weakItemCounts, dailySummary, logs);
  const autoSummaryNote = buildWeeklyParentReportText({
    student,
    bookTitle: book?.title,
    academyName: cleanAcademy,
    weekLabelKr: weekRange.labelKr,
    logs,
    dailySummary,
    weakItemCounts,
    teacherNote
  });

  const weekProgressHtml = ([1, 2, 3, 4] as const)
    .map((wk) => {
      const val = Math.min(
        100,
        Math.max(0, Number(student[`progress_w${wk}` as keyof StudentUser] || 0))
      );
      return `
        <div class="wk-pill ${wk === activeWeek ? "wk-pill-active" : ""}">
          <span class="wk-lbl">${wk}주</span>
          <div class="wk-track"><div class="wk-fill" style="width:${val}%"></div></div>
          <span class="wk-val">${val}%</span>
        </div>
      `;
    })
    .join("");

  const dayCellsHtml = weekRange.dates
    .map((ymd, idx) => {
      const wdNames = ["월", "화", "수", "목", "금", "토", "일"];
      const stat = dailyMap.get(ymd);
      const count = stat ? stat.log_count : 0;
      const md = ymd.slice(5).replace("-", "/");
      return `
        <div class="day-cell ${count > 0 ? "day-cell-on" : ""}">
          <div class="day-name">${wdNames[idx]} (${md})</div>
          <div class="day-stat">${count > 0 ? `${count}회` : "—"}</div>
        </div>
      `;
    })
    .join("");

  const logsRowsHtml =
    logs.length === 0
      ? `<tr><td colspan="5" class="empty-td">이 주간에 기록된 학습 내역이 없습니다.</td></tr>`
      : logs
          .map((lg) => {
            const weakStr =
              Array.isArray(lg.weak_items) && lg.weak_items.length > 0
                ? lg.weak_items.join(", ")
                : "—";
            return `
              <tr>
                <td class="td-date">${escHtml(formatKoreanDateShort(lg.study_date))}</td>
                <td class="td-sess">${escHtml(getSessionTypeLabel(lg.session_type))}</td>
                <td class="td-target">${escHtml(lg.target_label || lg.target_id || "—")}</td>
                <td class="td-score">${escHtml(formatScoreOrProgress(lg))}</td>
                <td class="td-weak">${escHtml(weakStr)}</td>
              </tr>
            `;
          })
          .join("");

  const weakChipsHtml =
    weakItemCounts.length === 0
      ? `<span class="ok-chip">보강 필요 오답 없음</span>`
      : weakItemCounts
          .slice(0, 12)
          .map(
            (w) =>
              `<span class="weak-chip">${escHtml(w.item)} <strong>${w.count}회</strong></span>`
          )
          .join("");

  const recsHtml = recs.map((line) => `<li>${escHtml(line)}</li>`).join("");

  const cleanTeacherNote = String(teacherNote || "").trim();
  const commentHtml = cleanTeacherNote
    ? `<div class="comment-text">${escHtml(cleanTeacherNote).replace(/\n/g, "<br />")}</div>`
    : `<div class="comment-lines"><div class="c-line"></div><div class="c-line"></div><div class="c-line"></div></div>`;

  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<title>${escHtml(student.name)} 주차별 학습 리포트 · ${escHtml(weekRange.shortRangeKr)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Andika:wght@400;700&family=Noto+Sans+KR:wght@400;600;700;800&display=swap" rel="stylesheet">
<style>
  @page { size: A4 portrait; margin: 9mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body {
    margin: 0;
    padding: 0;
    font-family: "Noto Sans KR", "Malgun Gothic", sans-serif;
    color: #0f172a;
    background: #e2e8f0;
  }
  .print-toolbar {
    position: sticky;
    top: 0;
    z-index: 50;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 18px;
    background: #0f172a;
    color: #f8fafc;
    font-size: 13px;
    font-weight: 700;
  }
  .print-btn {
    padding: 8px 18px;
    border: none;
    border-radius: 999px;
    background: #0284c7;
    color: #ffffff;
    font-size: 13px;
    font-weight: 800;
    cursor: pointer;
  }
  .sheet-page {
    width: 184mm;
    min-height: 268mm;
    margin: 12px auto;
    padding: 8mm 9mm;
    background: #ffffff;
    border-radius: 8px;
    box-shadow: 0 4px 18px rgba(15, 23, 42, 0.12);
    display: flex;
    flex-direction: column;
    gap: 4mm;
  }
  .sheet-header {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 10px;
    padding-bottom: 6px;
    border-bottom: 2.2px solid #0284c7;
  }
  .sheet-brand { font-size: 16px; font-weight: 800; color: #0f172a; }
  .sheet-sub { font-size: 11.5px; font-weight: 700; color: #0369a1; margin-top: 2px; }
  .sheet-meta { text-align: right; font-size: 10.5px; color: #475569; font-weight: 600; }

  .student-strip {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 3mm 4mm;
    border-radius: 10px;
    background: #fdfaf2;
    border: 1.2px solid #e5dcc9;
  }
  .stu-info { display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px; font-size: 12px; }
  .stu-name { font-size: 15px; font-weight: 800; color: #0f172a; }
  .stu-chip {
    font-size: 11px;
    font-weight: 700;
    padding: 2px 8px;
    border-radius: 999px;
    background: #e0f2fe;
    color: #0369a1;
  }
  .stu-book { font-size: 11.5px; font-weight: 700; color: #334155; }
  .wk-strip { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; width: 100%; }
  .wk-pill {
    display: flex;
    align-items: center;
    gap: 5px;
    padding: 3px 7px;
    border-radius: 7px;
    background: #ffffff;
    border: 1px solid #e5dcc9;
    font-size: 10px;
    font-weight: 700;
  }
  .wk-pill-active { border-color: #0284c7; background: #f0f9ff; }
  .wk-lbl { color: #475569; white-space: nowrap; }
  .wk-track { flex: 1; height: 5px; border-radius: 999px; background: #e2e8f0; overflow: hidden; }
  .wk-fill { height: 100%; background: #2b6960; border-radius: 999px; }
  .wk-val { color: #0f172a; min-width: 26px; text-align: right; }

  .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 3mm; }
  .kpi-box {
    padding: 2.5mm 3mm;
    border-radius: 9px;
    border: 1.2px solid #e5dcc9;
    background: #ffffff;
  }
  .kpi-lbl { font-size: 10px; font-weight: 700; color: #64748b; }
  .kpi-val { font-size: 16px; font-weight: 800; color: #0f172a; margin-top: 2px; }
  .kpi-good { color: #2b6960; }
  .kpi-warn { color: #ae422f; }

  .sec-title { font-size: 12px; font-weight: 800; color: #0f172a; margin-bottom: 1.5mm; }
  .day-strip { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2mm; }
  .day-cell {
    padding: 2mm 1.5mm;
    border-radius: 8px;
    border: 1px solid #e2e8f0;
    background: #f8fafc;
    text-align: center;
  }
  .day-cell-on {
    border-color: #2b6960;
    background: #f0f7f6;
  }
  .day-name { font-size: 9.5px; font-weight: 700; color: #475569; }
  .day-stat { font-size: 11px; font-weight: 800; color: #0f172a; margin-top: 2px; }
  .day-cell-on .day-stat { color: #2b6960; }

  table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
  thead th {
    text-align: left;
    padding: 5px 6px;
    background: #f1f5f9;
    border-top: 1.4px solid #cbd5e1;
    border-bottom: 1.4px solid #cbd5e1;
    font-size: 10px;
    font-weight: 800;
    color: #334155;
  }
  tbody tr { break-inside: avoid; }
  tbody td {
    padding: 5px 6px;
    border-bottom: 1px solid #e2e8f0;
    vertical-align: top;
    color: #1e293b;
  }
  .td-date { white-space: nowrap; font-weight: 700; color: #475569; width: 22mm; }
  .td-sess { white-space: nowrap; font-weight: 800; color: #0369a1; width: 26mm; }
  .td-target { font-family: "Andika", "Noto Sans KR", sans-serif; font-weight: 600; }
  .td-score { white-space: nowrap; font-weight: 700; color: #2b6960; width: 28mm; }
  .td-weak { color: #ae422f; font-family: "Andika", "Noto Sans KR", sans-serif; font-weight: 600; width: 36mm; }
  .empty-td { text-align: center; padding: 14px; color: #64748b; }

  .focus-box {
    padding: 3mm 4mm;
    border-radius: 10px;
    border: 1.2px solid #e5dcc9;
    background: #fdfaf2;
    display: flex;
    flex-direction: column;
    gap: 2mm;
    break-inside: avoid;
  }
  .chip-wrap { display: flex; flex-wrap: wrap; gap: 4px; }
  .weak-chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 8px;
    border-radius: 999px;
    background: #fcf3f1;
    border: 1px solid #f4c6bd;
    color: #ae422f;
    font-family: "Andika", "Noto Sans KR", sans-serif;
    font-size: 10.5px;
    font-weight: 700;
  }
  .ok-chip {
    padding: 2px 8px;
    border-radius: 999px;
    background: #f0f7f6;
    border: 1px solid #bcdad6;
    color: #2b6960;
    font-size: 10.5px;
    font-weight: 700;
  }
  .rec-list { margin: 0; padding-left: 16px; font-size: 10.5px; color: #334155; line-height: 1.5; }

  .comment-box {
    padding: 3mm 4mm;
    border-radius: 10px;
    border: 1.2px solid #cbd5e1;
    background: #ffffff;
    break-inside: avoid;
  }
  .comment-text { font-size: 11px; line-height: 1.55; color: #0f172a; font-weight: 500; }
  .comment-lines { display: flex; flex-direction: column; gap: 6mm; padding-top: 4mm; }
  .c-line { border-bottom: 1px dashed #cbd5e1; height: 1px; }
  .auto-summary-note {
    font-size: 9.5px;
    color: #64748b;
    background: #f8fafc;
    border-radius: 6px;
    padding: 4px 8px;
    white-space: pre-line;
  }

  .sheet-footer {
    margin-top: auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-top: 6px;
    border-top: 1px solid #e2e8f0;
    font-size: 10px;
    font-weight: 700;
    color: #64748b;
  }

  @media print {
    body { background: #ffffff; }
    .no-print { display: none !important; }
    .sheet-page {
      margin: 0;
      box-shadow: none;
      border-radius: 0;
      width: 100%;
      height: auto;
      min-height: 268mm;
    }
  }
</style>
</head>
<body>
  <div class="no-print print-toolbar">
    <span>${escHtml(student.name)} 주차별 학습 리포트 (${escHtml(weekRange.labelKr)} · A4 세로 인쇄 또는 PDF 저장)</span>
    <button type="button" class="print-btn" onclick="window.print()">인쇄 / PDF 저장</button>
  </div>
  <article class="sheet-page">
    <header class="sheet-header">
      <div>
        <div class="sheet-brand">${escHtml(cleanAcademy)} · 주차별 학습 리포트</div>
        <div class="sheet-sub">${escHtml(weekRange.labelKr)}</div>
      </div>
      <div class="sheet-meta">
        <div>발급일: ${escHtml(issuedDate)}</div>
        <div>담당: ${escHtml(cleanTeacher)}</div>
      </div>
    </header>

    <section class="student-strip">
      <div class="stu-info">
        <span class="stu-name">${escHtml(student.name)}</span>
        <span class="stu-chip">${escHtml(student.grade_label)} · ${escHtml(stageLabel)}</span>
        <span class="stu-book">배정 원서: ${escHtml(book ? book.title : "미배정")}</span>
      </div>
      <div class="wk-strip">${weekProgressHtml}</div>
    </section>

    <section class="kpi-grid">
      <div class="kpi-box">
        <div class="kpi-lbl">학습 참여일</div>
        <div class="kpi-val ${dailySummary.length >= 3 ? "kpi-good" : ""}">${dailySummary.length} / 7일</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-lbl">완료 활동 수</div>
        <div class="kpi-val">${logs.length}회</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-lbl">주간 평균 점수</div>
        <div class="kpi-val ${avgScore !== null && avgScore >= 80 ? "kpi-good" : avgScore !== null && avgScore < 70 ? "kpi-warn" : ""}">${avgScore !== null ? `${avgScore}%` : "—"}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-lbl">보강 체크 항목</div>
        <div class="kpi-val ${weakItemCounts.length > 0 ? "kpi-warn" : "kpi-good"}">${weakItemCounts.length}개</div>
      </div>
    </section>

    <section>
      <div class="sec-title">요일별 학습 현황</div>
      <div class="day-strip">${dayCellsHtml}</div>
    </section>

    <section>
      <div class="sec-title">일자별 상세 학습 기록</div>
      <table>
        <thead>
          <tr>
            <th>날짜</th>
            <th>영역</th>
            <th>활동 내용</th>
            <th>점수 / 진도</th>
            <th>보강 항목</th>
          </tr>
        </thead>
        <tbody>${logsRowsHtml}</tbody>
      </table>
    </section>

    <section class="focus-box">
      <div class="sec-title" style="margin-bottom:0;">보강 포인트 · 복습 안내</div>
      <div class="chip-wrap">${weakChipsHtml}</div>
      <ul class="rec-list">${recsHtml}</ul>
    </section>

    <section class="comment-box">
      <div class="sec-title">선생님 코멘트</div>
      ${commentHtml}
    </section>

    ${
      !cleanTeacherNote
        ? `<div class="no-print auto-summary-note">참고 요약: ${escHtml(autoSummaryNote)}</div>`
        : ""
    }

    <footer class="sheet-footer">
      <span>${escHtml(cleanAcademy)} · 담당 ${escHtml(cleanTeacher)}</span>
      <span>${escHtml(student.name)} (${escHtml(weekRange.shortRangeKr)})</span>
    </footer>
  </article>
  <script>
    async function readyAndPrint() {
      try {
        if (document.fonts && document.fonts.ready) {
          await document.fonts.ready;
        }
      } catch (e) {}
      setTimeout(function () { window.print(); }, 220);
    }
    window.addEventListener('load', function () { void readyAndPrint(); });
  </script>
</body>
</html>`;
}

export function printWeeklyReportHtml(options: PrintWeeklyReportOptions): void {
  const html = buildWeeklyReportHtml(options);
  const win =
    options.preOpenedWindow || window.open("", "_blank", "width=1020,height=920");
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}
