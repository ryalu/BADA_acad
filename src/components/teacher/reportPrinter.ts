/**
 * Editorial A4 1-Page Learning Report Printer (Weekly & Monthly, Single or Batch).
 * Warm parchment accents, zero emojis, zero gradients, zero purple/violet hues.
 */

import type { StructuredLearningReport } from "../../types";

export interface PrintableReportItem {
  report: StructuredLearningReport;
  teacherComment?: string;
  homeTip?: string;
}

function escHtml(raw: unknown): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildSingleReportPageHtml(item: PrintableReportItem, idx: number, total: number): string {
  const { report } = item;
  const { summary } = report;
  const isMonthly = report.periodType === "monthly";
  const reportTitle = isMonthly ? "월간 종합 학습 리포트" : "주간 학습 리포트";
  const prevLabel = isMonthly ? "지난 달" : "지난 주";
  const cleanComment = String(item.teacherComment || report.defaultTeacherComment || "").trim();
  const cleanHomeTip = String(item.homeTip || report.defaultHomeTip || "").trim();

  const daysDeltaText =
    summary.prevStudyDays > 0 || summary.studyDaysDelta !== 0
      ? `${prevLabel} 대비 ${summary.studyDaysDelta >= 0 ? "+" : ""}${summary.studyDaysDelta}일`
      : `총 ${summary.totalDays}일 중`;
  const scoreDeltaText =
    summary.scoreDelta !== null
      ? `${prevLabel} 대비 ${summary.scoreDelta >= 0 ? "+" : ""}${summary.scoreDelta}%`
      : summary.avgScorePct !== null
        ? "평균 성취도"
        : "활동 기록 기준";

  const rhythmHtml = summary.rhythmItems
    .map((r) => {
      const statText = isMonthly
        ? r.active
          ? `${r.count}일`
          : "—"
        : r.active
          ? `${r.count}회`
          : "—";
      return `
        <div class="rhythm-cell ${r.active ? "rhythm-on" : ""}">
          <div class="rhythm-lbl">${escHtml(r.label)}</div>
          <div class="rhythm-sub">${escHtml(r.subLabel || "")}</div>
          <div class="rhythm-dot-wrap">
            <span class="rhythm-dot ${r.active ? "rhythm-dot-on" : ""}"></span>
          </div>
          <div class="rhythm-val">${escHtml(statText)}</div>
        </div>`;
    })
    .join("");

  const domainsHtml = report.domains
    .map((d) => {
      const barHtml =
        typeof d.progressPct === "number"
          ? `<div class="dom-track"><div class="dom-fill" style="width:${Math.max(4, Math.min(100, d.progressPct))}%"></div></div>`
          : "";
      const weakHtml =
        d.weakItems.length > 0
          ? `<div class="dom-weak-wrap">${d.weakItems
              .slice(0, 4)
              .map((w) => `<span class="weak-chip">${escHtml(w.label)}</span>`)
              .join("")}</div>`
          : `<div class="dom-ok-note">특이 보강 항목 없음</div>`;
      return `
        <div class="domain-card">
          <div class="dom-head">
            <span class="dom-title">${escHtml(d.titleKr)}</span>
            <span class="dom-metric">${escHtml(d.primaryMetric)}</span>
          </div>
          <div class="dom-sub">${escHtml(d.subtitleKr)}</div>
          <div class="dom-status">${escHtml(d.statusText)}${d.secondaryMetric ? ` · ${escHtml(d.secondaryMetric)}` : ""}</div>
          ${barHtml}
          ${weakHtml}
          ${d.noteKr ? `<div class="dom-tip">${escHtml(d.noteKr)}</div>` : ""}
        </div>`;
    })
    .join("");

  const highlightsHtml = report.highlights
    .map((h) => `<li>${escHtml(h)}</li>`)
    .join("");

  const focusPlansHtml = report.focusPlans
    .map(
      (f) => `
      <div class="plan-item">
        <div class="plan-topic">${escHtml(f.topic)}</div>
        <div class="plan-desc">${escHtml(f.plan)}</div>
      </div>`
    )
    .join("");

  const statusTagLabel =
    summary.statusLevel === "excellent"
      ? "매우 우수"
      : summary.statusLevel === "attention"
        ? "관심 점검"
        : "안정 진행";

  return `
  <article class="sheet-page ${idx < total - 1 ? "page-break" : ""}">
    <header class="sheet-header">
      <div>
        <div class="sheet-brand">${escHtml(report.academyName)}</div>
        <h1 class="sheet-title">${escHtml(reportTitle)}</h1>
        <div class="sheet-sub">${escHtml(report.periodLabelKr)} (${escHtml(report.shortRangeKr)})</div>
      </div>
      <div class="sheet-meta">
        <div class="status-pill status-${summary.statusLevel}">${statusTagLabel}</div>
        <div>발급일: ${escHtml(report.issuedDateKr)}</div>
        <div>담당: ${escHtml(report.teacherName)}</div>
      </div>
    </header>

    <section class="student-strip">
      <div class="stu-main">
        <span class="stu-name">${escHtml(report.studentName)}</span>
        <span class="stu-chip">${escHtml(report.studentGrade)} · ${escHtml(report.stageLabel)}</span>
      </div>
      <div class="stu-book">배정 원서: <strong>${escHtml(report.bookTitle)}</strong></div>
    </section>

    <p class="headline-bar">${escHtml(summary.headlineKr)}</p>

    <section class="kpi-grid">
      <div class="kpi-box">
        <div class="kpi-lbl">학습 참여일</div>
        <div class="kpi-val">${summary.studyDays}<span class="kpi-unit">일</span></div>
        <div class="kpi-delta ${summary.studyDaysDelta > 0 ? "delta-good" : ""}">${escHtml(daysDeltaText)}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-lbl">완료 활동 수</div>
        <div class="kpi-val">${summary.totalActivities}<span class="kpi-unit">회</span></div>
        <div class="kpi-delta">${isMonthly ? "한 달 누적" : "한 주 누적"}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-lbl">평균 성취도</div>
        <div class="kpi-val ${summary.avgScorePct !== null && summary.avgScorePct >= 85 ? "kpi-good" : summary.avgScorePct !== null && summary.avgScorePct < 70 ? "kpi-warn" : ""}">${summary.avgScorePct !== null ? `${summary.avgScorePct}%` : "—"}</div>
        <div class="kpi-delta ${summary.scoreDelta !== null && summary.scoreDelta > 0 ? "delta-good" : ""}">${escHtml(scoreDeltaText)}</div>
      </div>
    </section>

    <section class="rhythm-sec">
      <div class="sec-title">${isMonthly ? "주차별 학습 리듬" : "요일별 학습 리듬"}</div>
      <div class="rhythm-grid" style="grid-template-columns: repeat(${Math.max(1, summary.rhythmItems.length)}, 1fr);">
        ${rhythmHtml}
      </div>
    </section>

    <section>
      <div class="sec-title">영역별 학습 성취</div>
      <div class="domain-grid">
        ${domainsHtml || `<div class="empty-domain">선택한 기간에 표시할 학습 영역 데이터가 없습니다.</div>`}
      </div>
    </section>

    <section class="coaching-grid">
      <div class="coach-box coach-good">
        <div class="sec-title" style="color:#2b6960;">${isMonthly ? "이번 달 잘한 점" : "이번 주 잘한 점"}</div>
        <ul class="bullet-list">${highlightsHtml}</ul>
      </div>
      <div class="coach-box coach-plan">
        <div class="sec-title" style="color:#92400e;">보강 포인트 · 학원 지도 계획</div>
        <div class="plan-list">${focusPlansHtml}</div>
      </div>
    </section>

    <section class="comment-box">
      <div class="sec-title">선생님 한마디</div>
      <div class="comment-text">${escHtml(cleanComment).replace(/\n/g, "<br>")}</div>
      ${
        cleanHomeTip
          ? `<div class="home-tip"><strong>가정에서의 짧은 응원</strong> · ${escHtml(cleanHomeTip)}</div>`
          : ""
      }
    </section>

    <footer class="sheet-footer">
      <span>${escHtml(report.academyName)} · 담당 ${escHtml(report.teacherName)}</span>
      <span>${escHtml(report.studentName)} · ${escHtml(report.periodLabelKr)}</span>
    </footer>
  </article>`;
}

export function buildStructuredReportsHtml(items: PrintableReportItem[]): string {
  const safeItems = items.length > 0 ? items : [];
  const docTitle =
    safeItems.length === 1
      ? `${safeItems[0].report.studentName} ${safeItems[0].report.periodType === "monthly" ? "월간" : "주간"} 학습 리포트`
      : `학습 리포트 일괄 출력 (${safeItems.length}명)`;

  const pagesHtml = safeItems
    .map((item, idx) => buildSingleReportPageHtml(item, idx, safeItems.length))
    .join("\n");

  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>${escHtml(docTitle)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>
  @page { size: A4 portrait; margin: 9mm 10mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body {
    margin: 0;
    padding: 0;
    background: #eef2f6;
    font-family: "Noto Sans KR", -apple-system, sans-serif;
    color: #0f172a;
    line-height: 1.4;
  }
  .print-toolbar {
    position: sticky;
    top: 0;
    z-index: 20;
    background: #0f172a;
    color: #ffffff;
    padding: 10px 18px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 13px;
    font-weight: 700;
  }
  .print-btn {
    border: none;
    background: #0284c7;
    color: #ffffff;
    padding: 7px 16px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 800;
    cursor: pointer;
  }
  .sheet-page {
    width: 210mm;
    min-height: 278mm;
    margin: 14px auto;
    background: #ffffff;
    padding: 9mm 11mm 8mm;
    box-shadow: 0 10px 28px rgba(15, 23, 42, 0.12);
    border-radius: 10px;
    display: flex;
    flex-direction: column;
    gap: 3.6mm;
  }
  .page-break { break-after: page; page-break-after: always; }

  .sheet-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    padding-bottom: 3mm;
    border-bottom: 2px solid #0f172a;
  }
  .sheet-brand { font-size: 11px; font-weight: 800; color: #0284c7; letter-spacing: 0.02em; }
  .sheet-title { font-size: 20px; font-weight: 800; color: #0f172a; margin: 1px 0 2px; }
  .sheet-sub { font-size: 11.5px; font-weight: 600; color: #475569; }
  .sheet-meta { text-align: right; font-size: 10px; font-weight: 600; color: #64748b; line-height: 1.55; }
  .status-pill {
    display: inline-block;
    padding: 2px 9px;
    border-radius: 999px;
    font-size: 10px;
    font-weight: 800;
    margin-bottom: 3px;
  }
  .status-excellent { background: #e8f3f1; color: #2b6960; border: 1px solid #b8d8d3; }
  .status-good { background: #eff6ff; color: #0369a1; border: 1px solid #bae6fd; }
  .status-attention { background: #fef3c7; color: #92400e; border: 1px solid #fcd34d; }

  .student-strip {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 2.5mm 3.5mm;
    border-radius: 8px;
    background: #fbf8f2;
    border: 1px solid #e5dcc9;
    font-size: 11px;
  }
  .stu-main { display: flex; align-items: center; gap: 7px; }
  .stu-name { font-size: 15px; font-weight: 800; color: #0f172a; }
  .stu-chip {
    padding: 1px 8px;
    border-radius: 999px;
    background: #f2ece1;
    color: #334155;
    font-size: 10px;
    font-weight: 700;
  }
  .stu-book { font-size: 10.5px; color: #475569; }

  .headline-bar {
    margin: 0;
    padding: 2.2mm 3.5mm;
    border-left: 3px solid #0284c7;
    background: #f8fafc;
    font-size: 11px;
    font-weight: 700;
    color: #1e293b;
  }

  .kpi-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3mm; }
  .kpi-box {
    padding: 2.6mm 3.4mm;
    border-radius: 8px;
    border: 1px solid #e5dcc9;
    background: #ffffff;
  }
  .kpi-lbl { font-size: 10px; font-weight: 700; color: #64748b; }
  .kpi-val { font-size: 19px; font-weight: 800; color: #0f172a; line-height: 1.25; }
  .kpi-unit { font-size: 11px; font-weight: 700; margin-left: 2px; color: #475569; }
  .kpi-good { color: #2b6960; }
  .kpi-warn { color: #ae422f; }
  .kpi-delta { font-size: 9.5px; font-weight: 600; color: #64748b; margin-top: 1px; }
  .delta-good { color: #2b6960; font-weight: 700; }

  .sec-title { font-size: 11.5px; font-weight: 800; color: #0f172a; margin-bottom: 1.8mm; }

  .rhythm-grid { display: grid; gap: 2mm; }
  .rhythm-cell {
    padding: 2mm 1.5mm;
    border-radius: 8px;
    border: 1px solid #e2e8f0;
    background: #f8fafc;
    text-align: center;
  }
  .rhythm-on { border-color: #9ec5bf; background: #f2f8f7; }
  .rhythm-lbl { font-size: 10px; font-weight: 800; color: #334155; }
  .rhythm-sub { font-size: 8.5px; color: #64748b; }
  .rhythm-dot-wrap { margin: 3px 0; display: flex; justify-content: center; }
  .rhythm-dot { width: 10px; height: 10px; border-radius: 999px; background: #cbd5e1; display: inline-block; }
  .rhythm-dot-on { background: #2b6960; }
  .rhythm-val { font-size: 9.5px; font-weight: 700; color: #64748b; }
  .rhythm-on .rhythm-val { color: #2b6960; }

  .domain-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 3mm; }
  .domain-card {
    padding: 3mm 3.5mm;
    border-radius: 9px;
    border: 1px solid #e5dcc9;
    background: #ffffff;
    display: flex;
    flex-direction: column;
    gap: 1.4mm;
    break-inside: avoid;
  }
  .dom-head { display: flex; align-items: baseline; justify-content: space-between; gap: 6px; }
  .dom-title { font-size: 11.5px; font-weight: 800; color: #0f172a; }
  .dom-metric { font-size: 12px; font-weight: 800; color: #0284c7; white-space: nowrap; }
  .dom-sub { font-size: 10.5px; font-weight: 700; color: #334155; }
  .dom-status { font-size: 9.5px; color: #64748b; }
  .dom-track { height: 5px; border-radius: 999px; background: #e2e8f0; overflow: hidden; margin-top: 2px; }
  .dom-fill { height: 100%; background: #2b6960; border-radius: 999px; }
  .dom-weak-wrap { display: flex; flex-wrap: wrap; gap: 3px; margin-top: 2px; }
  .weak-chip {
    padding: 1px 6px;
    border-radius: 999px;
    background: #fcf3f1;
    border: 1px solid #f4c6bd;
    color: #ae422f;
    font-size: 9.5px;
    font-weight: 700;
  }
  .dom-ok-note { font-size: 9.5px; font-weight: 600; color: #2b6960; margin-top: 2px; }
  .dom-tip { font-size: 9.5px; color: #475569; background: #f8fafc; padding: 3px 6px; border-radius: 6px; margin-top: 2px; }
  .empty-domain { grid-column: span 2; text-align: center; padding: 14px; font-size: 11px; color: #64748b; background: #f8fafc; border-radius: 8px; }

  .coaching-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm; break-inside: avoid; }
  .coach-box { padding: 3mm 3.5mm; border-radius: 9px; border: 1px solid #e5dcc9; }
  .coach-good { background: #f2f8f7; border-color: #c5ded9; }
  .coach-plan { background: #fdfaf2; border-color: #e5dcc9; }
  .bullet-list { margin: 0; padding-left: 15px; font-size: 10.5px; color: #1e293b; line-height: 1.5; }
  .bullet-list li + li { margin-top: 3px; }
  .plan-list { display: flex; flex-direction: column; gap: 4px; }
  .plan-item { font-size: 10.2px; }
  .plan-topic { font-weight: 800; color: #0f172a; }
  .plan-desc { color: #334155; line-height: 1.4; }

  .comment-box {
    padding: 3.2mm 4mm;
    border-radius: 9px;
    border: 1.2px solid #cbd5e1;
    background: #ffffff;
    break-inside: avoid;
  }
  .comment-text { font-size: 10.8px; line-height: 1.6; color: #0f172a; font-weight: 500; }
  .home-tip {
    margin-top: 2.5mm;
    padding: 2mm 3mm;
    border-radius: 7px;
    background: #f0f9ff;
    border: 1px solid #bae6fd;
    font-size: 10px;
    color: #0c4a6e;
  }

  .sheet-footer {
    margin-top: auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-top: 6px;
    border-top: 1px solid #e2e8f0;
    font-size: 9.5px;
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
      min-height: 274mm;
      padding: 0;
    }
  }
</style>
</head>
<body>
  <div class="no-print print-toolbar">
    <span>${escHtml(docTitle)} (A4 세로 인쇄 또는 PDF 저장)</span>
    <button type="button" class="print-btn" onclick="window.print()">인쇄 / PDF 저장</button>
  </div>
  ${pagesHtml}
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

export function printStructuredReportsHtml(
  items: PrintableReportItem[],
  preOpenedWindow?: Window | null
): void {
  const html = buildStructuredReportsHtml(items);
  const win = preOpenedWindow || window.open("", "_blank", "width=1020,height=920");
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}
