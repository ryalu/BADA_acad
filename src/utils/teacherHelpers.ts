import type {
  StudentUser,
  StudyLogDailySummary,
  StudyLogEntry,
  StudyLogWeakItem,
  StudySessionType
} from "../types";
import { getUnitById, GRAMMAR_UNITS } from "../data/grammarCurriculum";

export type StageBandId = "starter" | "foundation" | "elementary" | "intermediate";

export interface StageBandSpec {
  id: StageBandId;
  titleKr: string;
  rangeLabel: string;
  levels: readonly string[];
}

export const STAGE_BANDS: readonly StageBandSpec[] = [
  {
    id: "starter",
    titleKr: "입문",
    rangeLabel: "Pre",
    levels: ["Pre-Level"]
  },
  {
    id: "foundation",
    titleKr: "기초",
    rangeLabel: "Lv.1~2",
    levels: ["Level 1", "Level 2"]
  },
  {
    id: "elementary",
    titleKr: "초급",
    rangeLabel: "Lv.3~5",
    levels: ["Level 3", "Level 4", "Level 5"]
  },
  {
    id: "intermediate",
    titleKr: "중급+",
    rangeLabel: "Lv.6~8",
    levels: ["Level 6", "Level 7", "Level 8"]
  }
];

export function getStageBandForLevel(level?: string | null): StageBandSpec {
  const clean = String(level || "").trim();
  const found = STAGE_BANDS.find((band) => band.levels.includes(clean));
  if (found) return found;
  if (/pre/i.test(clean)) return STAGE_BANDS[0];
  const m = /(\d+)/.exec(clean);
  if (m) {
    const num = Number(m[1]);
    if (num <= 2) return STAGE_BANDS[1];
    if (num <= 5) return STAGE_BANDS[2];
    return STAGE_BANDS[3];
  }
  return STAGE_BANDS[1];
}

export function formatSimpleStageLabel(level?: string | null): string {
  const band = getStageBandForLevel(level);
  const clean = String(level || "").trim();
  if (band.id === "starter") {
    return "입문";
  }
  const m = /(\d+)/.exec(clean);
  if (m) {
    return `${band.titleKr} (Lv.${m[1]})`;
  }
  return band.titleKr;
}

export const SESSION_TYPE_LABEL_KR: Record<StudySessionType, string> = {
  book_week: "원서 학습",
  book_quiz: "원서 이해 퀴즈",
  age_track: "맞춤 학습",
  vocab_quiz: "영단어 퀴즈",
  vocab_test: "영단어 단원 평가",
  vocab_pronunciation: "단어 발음 연습",
  grammar_warmup: "문법 워밍업",
  grammar_unit: "문법 유닛",
  grammar_boss: "문법 종합 도전",
  phonics_session: "파닉스 학습",
  phonics_sight_review: "사이트워드 복습",
  phonics_step_test: "파닉스 Step 평가",
  alphabet: "알파벳",
  song: "시즌송",
  recording: "발음 녹음"
};

export function getSessionTypeLabel(sessionType: string): string {
  return (
    SESSION_TYPE_LABEL_KR[sessionType as StudySessionType] || sessionType
  );
}

const WEEKDAY_KR = ["일", "월", "화", "수", "목", "금", "토"];

export function getKstTodayStr(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
}

export function shiftDateStr(ymd: string, deltaDays: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || "").trim());
  if (!m) return getKstTodayStr();
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function getWeekdayIndex(ymd: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || "").trim());
  if (!m) return 0;
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return dt.getUTCDay();
}

export function formatKoreanDateShort(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || "").trim());
  if (!m) return ymd;
  const mon = Number(m[2]);
  const day = Number(m[3]);
  const wd = WEEKDAY_KR[getWeekdayIndex(ymd)] || "";
  return `${mon}/${day} (${wd})`;
}

export interface WeekRangeInfo {
  startDate: string;
  endDate: string;
  prevStartDate: string;
  prevEndDate: string;
  periodKey: string;
  totalDays: number;
  dates: string[];
  labelKr: string;
  shortRangeKr: string;
}

export function getWeekRangeForOffset(weekOffset = 0): WeekRangeInfo {
  const today = getKstTodayStr();
  const dayOfWeek = getWeekdayIndex(today);
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const startDate = shiftDateStr(today, diffToMonday + weekOffset * 7);
  const prevStartDate = shiftDateStr(startDate, -7);
  const prevEndDate = shiftDateStr(startDate, -1);
  const dates: string[] = [];
  for (let i = 0; i < 7; i += 1) {
    dates.push(shiftDateStr(startDate, i));
  }
  const endDate = dates[6];

  const sm = startDate.split("-");
  const em = endDate.split("-");
  const shortRangeKr = `${Number(sm[1])}.${Number(sm[2])} ~ ${Number(em[1])}.${Number(em[2])}`;
  const prefix =
    weekOffset === 0
      ? "이번 주"
      : weekOffset === -1
        ? "지난 주"
        : `${Math.abs(weekOffset)}주 전`;

  return {
    startDate,
    endDate,
    prevStartDate,
    prevEndDate,
    periodKey: startDate,
    totalDays: 7,
    dates,
    labelKr: `${prefix} (${shortRangeKr})`,
    shortRangeKr
  };
}

export interface MonthRangeInfo {
  startDate: string;
  endDate: string;
  prevStartDate: string;
  prevEndDate: string;
  periodKey: string;
  totalDays: number;
  labelKr: string;
  shortRangeKr: string;
}

export function getMonthRangeForOffset(monthOffset = 0): MonthRangeInfo {
  const today = getKstTodayStr();
  const [yStr, mStr] = today.split("-");
  const baseYear = Number(yStr) || new Date().getFullYear();
  const baseMonthIdx = (Number(mStr) || 1) - 1;
  const targetStart = new Date(Date.UTC(baseYear, baseMonthIdx + monthOffset, 1));
  const ty = targetStart.getUTCFullYear();
  const tm = targetStart.getUTCMonth();
  const lastDay = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();

  const pad2 = (n: number) => String(n).padStart(2, "0");
  const startDate = `${ty}-${pad2(tm + 1)}-01`;
  const endDate = `${ty}-${pad2(tm + 1)}-${pad2(lastDay)}`;

  const prevStartDt = new Date(Date.UTC(ty, tm - 1, 1));
  const py = prevStartDt.getUTCFullYear();
  const pm = prevStartDt.getUTCMonth();
  const prevLastDay = new Date(Date.UTC(py, pm + 1, 0)).getUTCDate();
  const prevStartDate = `${py}-${pad2(pm + 1)}-01`;
  const prevEndDate = `${py}-${pad2(pm + 1)}-${pad2(prevLastDay)}`;

  return {
    startDate,
    endDate,
    prevStartDate,
    prevEndDate,
    periodKey: `${ty}-${pad2(tm + 1)}`,
    totalDays: lastDay,
    labelKr: `${ty}년 ${tm + 1}월`,
    shortRangeKr: `${tm + 1}.1 ~ ${tm + 1}.${lastDay}`
  };
}

export function resolveBookWeekStageLabelKr(weekNum: number): string {
  switch (Number(weekNum)) {
    case 1:
      return "1주차 단어·소리 익히기";
    case 2:
      return "2주차 의미 단위 읽기";
    case 3:
      return "3주차 문장 낭독";
    case 4:
      return "4주차 유창성 완성";
    default:
      return `${weekNum}주차 읽기`;
  }
}

export function resolveVocabTierLabelKr(tier?: string | null): string {
  switch (String(tier || "").trim()) {
    case "elem_800":
      return "초등 필수 어휘";
    case "mid_high":
      return "중고등 기본 어휘";
    case "mid_advanced":
      return "중등 실력 어휘";
    case "essential_forms":
      return "필수 변화·기초 어휘";
    default:
      return "통합 영단어";
  }
}

const GRAMMAR_TAG_FALLBACK_KR: Record<string, string> = {
  word_order: "영어 어순",
  plural: "하나/여럿 (단수·복수)",
  be_verb: "be동사",
  action_verb: "움직임 동사",
  third_person_s: "3인칭 -s",
  pronoun: "인칭대명사",
  question: "질문 문장",
  wh_question: "육하원칙 질문",
  negative: "부정문",
  preposition: "위치 전치사",
  past_tense: "과거 표현",
  adjective: "꾸미는 말 (형용사)",
  noun: "이름말 (명사)"
};

export function resolveGrammarUnitTitleKr(unitIdOrTag?: string | null): string {
  const clean = String(unitIdOrTag || "").trim();
  if (!clean) return "핵심 문법";
  const unit = getUnitById(clean);
  if (unit) return unit.titleKr;
  const fuzzy = GRAMMAR_UNITS.find((u) => clean.includes(u.id));
  if (fuzzy) return fuzzy.titleKr;
  const lower = clean.toLowerCase();
  if (GRAMMAR_TAG_FALLBACK_KR[lower]) return GRAMMAR_TAG_FALLBACK_KR[lower];
  return clean.replace(/^s\d+_u\d+_?/, "").replace(/_/g, " ") || clean;
}

export function getRecentRange(days: number): {
  startDate: string;
  endDate: string;
} {
  const safeDays = Math.max(1, Math.floor(days));
  const endDate = getKstTodayStr();
  const startDate = shiftDateStr(endDate, -(safeDays - 1));
  return { startDate, endDate };
}

export function summarizeFocusRecommendations(
  weakItemCounts: StudyLogWeakItem[],
  dailySummary: StudyLogDailySummary[],
  logs: StudyLogEntry[]
): string[] {
  const notes: string[] = [];
  if (logs.length === 0) {
    notes.push("선택한 기간에 기록된 학습 활동이 아직 없습니다.");
    return notes;
  }

  if (weakItemCounts.length > 0) {
    const topWeak = weakItemCounts.slice(0, 3);
    const wordsLabel = topWeak.map((w) => `${w.item}(${w.count}회)`).join(", ");
    const affectedSessions = Array.from(
      new Set(topWeak.flatMap((w) => w.session_types.map(getSessionTypeLabel)))
    );
    notes.push(
      `자주 틀린 보강 항목: ${wordsLabel}${
        affectedSessions.length > 0 ? ` — ${affectedSessions.join("·")} 영역 복습 권장` : ""
      }`
    );
  }

  const scoredLogs = logs.filter(
    (lg) => lg.score_pct !== null && lg.score_pct !== undefined
  );
  if (scoredLogs.length > 0) {
    const bySession = new Map<string, { sum: number; count: number }>();
    for (const lg of scoredLogs) {
      const cur = bySession.get(lg.session_type) || { sum: 0, count: 0 };
      cur.sum += Number(lg.score_pct);
      cur.count += 1;
      bySession.set(lg.session_type, cur);
    }
    const lowSessions: string[] = [];
    for (const [stype, stat] of bySession.entries()) {
      const avg = Math.round(stat.sum / stat.count);
      if (avg < 80) {
        lowSessions.push(`${getSessionTypeLabel(stype)}(평균 ${avg}%)`);
      }
    }
    if (lowSessions.length > 0) {
      notes.push(`점수 80% 미만 보강 영역: ${lowSessions.join(", ")}`);
    }
  }

  if (dailySummary.length < 3) {
    notes.push(
      `기간 내 학습 참여일이 ${dailySummary.length}일입니다. 짧은 시간이라도 주 3회 이상 꾸준히 접속하도록 안내해 주세요.`
    );
  } else if (notes.length === 0) {
    notes.push(
      `기간 내 ${dailySummary.length}일 동안 총 ${logs.length}회 활동을 고르게 잘 완수했습니다.`
    );
  }

  return notes.slice(0, 3);
}

export interface BuildWeeklyParentReportTextInput {
  student: StudentUser;
  bookTitle?: string;
  academyName?: string;
  weekLabelKr: string;
  logs: StudyLogEntry[];
  dailySummary: StudyLogDailySummary[];
  weakItemCounts: StudyLogWeakItem[];
  teacherNote?: string;
}

export function buildWeeklyParentReportText({
  student,
  bookTitle,
  academyName = "BADA 영어",
  weekLabelKr,
  logs,
  dailySummary,
  weakItemCounts,
  teacherNote
}: BuildWeeklyParentReportTextInput): string {
  const stageLabel = formatSimpleStageLabel(student.level);
  const cleanNote = String(teacherNote || "").trim();

  if (logs.length === 0) {
    const lines = [
      `[${academyName}] ${student.name} 학생 주간 학습 안내 (${weekLabelKr})`,
      `안녕하세요, ${student.name} 학생 학부모님. 이번 주 온라인 학습 기록은 아직 등록되지 않았습니다.`,
      bookTitle
        ? `현재 ${stageLabel} 단계에서 《${bookTitle}》 원서와 기본 학습을 진행하고 있습니다.`
        : `현재 ${stageLabel} 단계 학습을 진행하고 있습니다.`
    ];
    if (cleanNote) {
      lines.push(`선생님 한마디: ${cleanNote}`);
    } else {
      lines.push("가정에서도 하루 10분 정도 소리 내어 읽기와 단어 복습을 함께 격려해 주세요.");
    }
    return lines.join("\n\n");
  }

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

  const sessionCounts = new Map<string, number>();
  for (const lg of logs) {
    sessionCounts.set(
      lg.session_type,
      (sessionCounts.get(lg.session_type) || 0) + 1
    );
  }
  const sessionSummary = Array.from(sessionCounts.entries())
    .map(([stype, cnt]) => `${getSessionTypeLabel(stype)} ${cnt}회`)
    .join(", ");

  const lines = [
    `[${academyName}] ${student.name} 학생 주간 학습 리포트 (${weekLabelKr})`,
    `안녕하세요, ${student.name} 학생(${stageLabel}) 학부모님. 이번 주 학습 현황 전해드립니다.`,
    `- 출석/학습 현황: 총 ${dailySummary.length}일 참여 · 완료 활동 ${logs.length}회${
      avgScore !== null ? ` · 평균 점수 ${avgScore}%` : ""
    }`,
    `- 진행 영역: ${sessionSummary}${bookTitle ? ` (배정 원서: ${bookTitle})` : ""}`
  ];

  if (weakItemCounts.length > 0) {
    const topWeak = weakItemCounts
      .slice(0, 4)
      .map((w) => w.item)
      .join(", ");
    lines.push(`- 이번 주 보강 포인트: ${topWeak}`);
  } else {
    lines.push("- 이번 주 특이 오답 없이 각 영역을 안정적으로 소화했습니다.");
  }

  if (cleanNote) {
    lines.push(`선생님 코멘트: ${cleanNote}`);
  } else if (weakItemCounts.length > 0) {
    lines.push("가정에서 위 보강 단어·표현을 소리 내어 한 번씩만 짚어 주시면 다음 주 학습에 큰 도움이 됩니다.");
  } else {
    lines.push("꾸준히 참여한 점을 많이 칭찬해 주세요. 다음 주도 즐겁게 이어가겠습니다.");
  }

  return lines.join("\n");
}
