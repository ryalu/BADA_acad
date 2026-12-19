/**
 * Structured Learning Report Engine.
 * Transforms raw study logs, curriculum states, and student recordings into
 * parent-friendly weekly & monthly report data + natural academy comments.
 */

import type {
  Book,
  ReportDomainCard,
  ReportFocusPlan,
  ReportPeriodType,
  ReportRhythmItem,
  StructuredLearningReport,
  StudentAlphabetProgress,
  StudentGrammarState,
  StudentPhonicsState,
  StudentRecording,
  StudentUser,
  StudentVocabState,
  StudyLogEntry
} from "../types";
import { ALPHABET_ISLANDS } from "../data/alphabetCurriculum";
import { getStudentCurrentWeek } from "./bookHelpers";
import {
  formatSimpleStageLabel,
  getKstTodayStr,
  resolveBookWeekStageLabelKr,
  resolveGrammarUnitTitleKr,
  resolveVocabTierLabelKr,
  shiftDateStr
} from "./teacherHelpers";

export interface BuildStructuredReportInput {
  periodType: ReportPeriodType;
  periodKey: string;
  periodLabelKr: string;
  shortRangeKr: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  academyName: string;
  teacherName: string;
  student: StudentUser;
  book?: Book;
  logs: StudyLogEntry[];
  prevLogs: StudyLogEntry[];
  vocabState?: StudentVocabState | null;
  phonicsState?: StudentPhonicsState | null;
  grammarState?: StudentGrammarState | null;
  alphaProg?: StudentAlphabetProgress | null;
  recordings?: StudentRecording[];
}

const WEEKDAY_SHORT = ["월", "화", "수", "목", "금", "토", "일"];

function avgOfScores(logs: StudyLogEntry[]): number | null {
  const scored = logs.filter(
    (lg) => lg.score_pct !== null && lg.score_pct !== undefined && Number.isFinite(Number(lg.score_pct))
  );
  if (scored.length === 0) return null;
  const sum = scored.reduce((acc, lg) => acc + Number(lg.score_pct), 0);
  return Math.round(sum / scored.length);
}

function uniqueStudyDays(logs: StudyLogEntry[]): Set<string> {
  const s = new Set<string>();
  for (const lg of logs) {
    if (lg.study_date) s.add(lg.study_date);
  }
  return s;
}

function countWeakItems(logs: StudyLogEntry[], max = 5): Array<{ item: string; count: number }> {
  const map = new Map<string, { item: string; count: number }>();
  for (const lg of logs) {
    for (const raw of Array.isArray(lg.weak_items) ? lg.weak_items : []) {
      const clean = String(raw || "").trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      const prev = map.get(key);
      if (prev) prev.count += 1;
      else map.set(key, { item: clean, count: 1 });
    }
  }
  return Array.from(map.values())
    .sort((a, b) => b.count - a.count || a.item.localeCompare(b.item))
    .slice(0, max);
}

function buildWeeklyRhythm(startDate: string, logs: StudyLogEntry[]): ReportRhythmItem[] {
  const items: ReportRhythmItem[] = [];
  for (let i = 0; i < 7; i += 1) {
    const dt = shiftDateStr(startDate, i);
    const dayLogs = logs.filter((lg) => lg.study_date === dt);
    const mmdd = dt.slice(5).replace("-", "/").replace(/^0/, "");
    items.push({
      key: dt,
      label: WEEKDAY_SHORT[i],
      subLabel: mmdd,
      active: dayLogs.length > 0,
      count: dayLogs.length,
      avgScorePct: avgOfScores(dayLogs)
    });
  }
  return items;
}

function buildMonthlyRhythm(startDate: string, endDate: string, logs: StudyLogEntry[]): ReportRhythmItem[] {
  const items: ReportRhythmItem[] = [];
  let cursor = startDate;
  let weekIdx = 1;
  while (cursor <= endDate && weekIdx <= 5) {
    const bucketEnd = shiftDateStr(cursor, 6);
    const safeEnd = bucketEnd > endDate ? endDate : bucketEnd;
    const wLogs = logs.filter((lg) => lg.study_date >= cursor && lg.study_date <= safeEnd);
    const days = uniqueStudyDays(wLogs).size;
    const sDay = Number(cursor.slice(8, 10));
    const eDay = Number(safeEnd.slice(8, 10));
    items.push({
      key: `${cursor}_${safeEnd}`,
      label: `${weekIdx}주차`,
      subLabel: `${sDay}~${eDay}일`,
      active: wLogs.length > 0,
      count: days,
      avgScorePct: avgOfScores(wLogs)
    });
    cursor = shiftDateStr(safeEnd, 1);
    weekIdx += 1;
  }
  return items;
}

export function formatIssuedDateKr(ymd = getKstTodayStr()): string {
  const parts = ymd.split("-");
  if (parts.length !== 3) return ymd;
  return `${parts[0]}.${Number(parts[1])}.${Number(parts[2])}`;
}

export function buildStructuredLearningReport(
  input: BuildStructuredReportInput
): StructuredLearningReport {
  const {
    periodType,
    periodKey,
    periodLabelKr,
    shortRangeKr,
    startDate,
    endDate,
    totalDays,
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
    recordings = []
  } = input;

  const studyDaySet = uniqueStudyDays(logs);
  const prevDaySet = uniqueStudyDays(prevLogs);
  const studyDays = studyDaySet.size;
  const prevStudyDays = prevDaySet.size;
  const studyDaysDelta = studyDays - prevStudyDays;

  const avgScorePct = avgOfScores(logs);
  const prevAvgScorePct = avgOfScores(prevLogs);
  const scoreDelta =
    avgScorePct !== null && prevAvgScorePct !== null ? avgScorePct - prevAvgScorePct : null;

  const targetActiveDays = periodType === "monthly" ? 12 : 3;
  const statusLevel: "excellent" | "good" | "attention" =
    studyDays === 0 || (avgScorePct !== null && avgScorePct < 70)
      ? "attention"
      : studyDays >= targetActiveDays && (avgScorePct === null || avgScorePct >= 85)
        ? "excellent"
        : "good";

  const periodNoun = periodType === "monthly" ? "이번 달" : "이번 주";
  const prevNoun = periodType === "monthly" ? "지난 달" : "지난 주";

  let headlineKr = "";
  if (studyDays === 0) {
    headlineKr = `${periodNoun} 온라인 학습 기록이 아직 없습니다. 짧은 읽기부터 다시 리듬을 잡아볼까요?`;
  } else if (statusLevel === "excellent") {
    headlineKr =
      avgScorePct !== null
        ? `${studyDays}일 동안 꾸준히 참여하며 평균 ${avgScorePct}%로 안정적인 성장을 보였습니다.`
        : `${studyDays}일 동안 계획된 학습을 빠짐없이 성실하게 이어갔습니다.`;
  } else if (avgScorePct !== null && avgScorePct < 75) {
    headlineKr = `${studyDays}일 참여했으며, 틀린 항목을 중심으로 짧은 복습을 더하면 금방 탄탄해집니다.`;
  } else {
    headlineKr = `${studyDays}일 동안 총 ${logs.length}회 활동을 완료하며 좋은 흐름을 유지했습니다.`;
  }

  const rhythmItems =
    periodType === "monthly"
      ? buildMonthlyRhythm(startDate, endDate, logs)
      : buildWeeklyRhythm(startDate, logs);

  // Filter recordings within the target period (compare YYYY-MM-DD in KST)
  const periodRecordings = recordings.filter((r) => {
    if (!r.created_at) return false;
    const dStr = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Seoul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(new Date(r.created_at));
    return dStr >= startDate && dStr <= endDate;
  });
  const latestAudioRec =
    periodRecordings.find((r) => Boolean(r.audio_data_url)) ||
    recordings.find((r) => Boolean(r.audio_data_url)) ||
    null;

  // Build active domain cards
  const domains: ReportDomainCard[] = [];

  // 1. Reading Domain (always shown if book assigned or reading/recording/quiz logs exist)
  const readingLogs = logs.filter(
    (lg) =>
      lg.session_type === "book_week" ||
      lg.session_type === "book_quiz" ||
      lg.session_type === "recording"
  );
  const quizLogs = logs.filter((lg) => lg.session_type === "book_quiz");
  const quizAvg = avgOfScores(quizLogs);
  const activeWk = getStudentCurrentWeek(student);
  const wkProg = Number((student[`progress_w${activeWk}` as keyof StudentUser] as number) || 0);
  const repeats = Math.min(5, Math.floor(wkProg / 20));
  const recWithTip = periodRecordings.find((r) => Boolean(r.ai_feedback?.pronunciation_tip_kr)) || null;
  const recWeakWords = countWeakItems(
    logs.filter((lg) => lg.session_type === "recording" || lg.session_type === "book_quiz"),
    4
  );
  if (book || readingLogs.length > 0) {
    const secondaryParts: string[] = [];
    if (quizAvg !== null) secondaryParts.push(`이해 퀴즈 평균 ${quizAvg}%`);
    if (periodRecordings.length > 0) secondaryParts.push(`낭독 녹음 ${periodRecordings.length}회`);
    else if (readingLogs.length > 0 && quizAvg === null) secondaryParts.push(`학습 ${readingLogs.length}회`);
    domains.push({
      id: "reading",
      titleKr: "원서 읽기 · 낭독",
      subtitleKr: book ? book.title : "자유 독서",
      statusText: resolveBookWeekStageLabelKr(activeWk),
      primaryMetric: `${repeats}/5회 완료`,
      secondaryMetric: secondaryParts.length > 0 ? secondaryParts.join(" · ") : "진행 대기",
      progressPct: Math.min(100, wkProg),
      weakItems: recWeakWords.map((w) => ({ label: w.item, sub: `${w.count}회` })),
      noteKr: recWithTip?.ai_feedback?.pronunciation_tip_kr || undefined
    });
  }

  // 2. Vocab Domain
  const vocabLogs = logs.filter((lg) =>
    lg.session_type === "vocab_quiz" ||
    lg.session_type === "vocab_test" ||
    lg.session_type === "vocab_pronunciation"
  );
  const vocabAvg = avgOfScores(vocabLogs);
  const vocabWeak = countWeakItems(vocabLogs, 5);
  const vProg = vocabState?.progress;
  const vTierLabel = resolveVocabTierLabelKr(vProg?.vocab_tier || vocabState?.effectiveTier);
  const vUnitLabel = vProg
    ? vProg.current_stage === 1
      ? `${vTierLabel} · ${vProg.current_unit_key} 단계`
      : vProg.current_stage === 2
        ? `발음·철자 패턴 ${vProg.completed_s2_units.length}개 완료`
        : `접두·접미 어근 ${vProg.completed_s3_units.length}개 완료`
    : vTierLabel;
  if (vocabState || vocabLogs.length > 0) {
    domains.push({
      id: "vocab",
      titleKr: "영단어",
      subtitleKr: vUnitLabel,
      statusText: vocabLogs.length > 0 ? `${periodNoun} ${vocabLogs.length}회 학습` : "현재 진도",
      primaryMetric: vocabAvg !== null ? `평균 ${vocabAvg}%` : `${vProg?.completed_s1_units?.length || 0}단원 완료`,
      secondaryMetric: vocabLogs.length > 0 ? `퀴즈·평가 ${vocabLogs.length}회` : "새 기록 대기",
      progressPct: vocabAvg,
      weakItems: vocabWeak.map((w) => ({ label: w.item, sub: `${w.count}회` }))
    });
  }

  // 3. Phonics Domain (only if phonics track)
  const phonicsLogs = logs.filter((lg) =>
    lg.session_type === "phonics_session" ||
    lg.session_type === "phonics_sight_review" ||
    lg.session_type === "phonics_step_test"
  );
  const isPhonicsTrack = phonicsState?.progress?.track_mode === "phonics" || phonicsLogs.length > 0;
  if (isPhonicsTrack) {
    const pProg = phonicsState?.progress;
    const pSum = phonicsState?.summary;
    const pAvg = avgOfScores(phonicsLogs);
    const pWeak = countWeakItems(phonicsLogs, 5);
    const fallbackWeak =
      pWeak.length > 0
        ? pWeak.map((w) => ({ label: w.item, sub: `${w.count}회` }))
        : [
            ...(pProg?.weak_phonemes || []).slice(0, 2).map((s) => ({ label: s, sub: "소리" })),
            ...(pProg?.weak_sight_words || []).slice(0, 3).map((s) => ({ label: s, sub: "사이트워드" }))
          ];
    domains.push({
      id: "phonics",
      titleKr: "파닉스 · 사이트워드",
      subtitleKr: pProg
        ? `Step ${pProg.current_step} · ${pProg.current_book_idx}권`
        : "파닉스 과정",
      statusText: pSum
        ? `사이트워드 ${pSum.masteredCount}/${pSum.totalSightWords}개 습득`
        : `${periodNoun} ${phonicsLogs.length}회`,
      primaryMetric: pSum ? `습득률 ${pSum.masteredPct}%` : pAvg !== null ? `평균 ${pAvg}%` : `${phonicsLogs.length}회`,
      secondaryMetric: pAvg !== null ? `최근 평균 ${pAvg}%` : undefined,
      progressPct: pSum ? pSum.masteredPct : pAvg,
      weakItems: fallbackWeak.slice(0, 5)
    });
  }

  // 4. Alphabet Domain (only if enabled or logs exist)
  const alphaLogs = logs.filter((lg) => lg.session_type === "alphabet");
  if (student.alphabet_enabled || alphaLogs.length > 0) {
    const masteredMap = alphaProg?.mastered_letters || {};
    const fullyCount = Object.values(masteredMap).filter((v) => v && v.upper && v.lower).length;
    const islandIdx = Math.max(0, Math.min(4, (alphaProg?.current_island || 1) - 1));
    const islandTitle = ALPHABET_ISLANDS[islandIdx]?.titleKr || `${islandIdx + 1}번째 섬`;
    domains.push({
      id: "alphabet",
      titleKr: "알파벳 기초",
      subtitleKr: `현재 ${alphaProg?.current_island || 1}섬 (${islandTitle})`,
      statusText: alphaLogs.length > 0 ? `${periodNoun} ${alphaLogs.length}회 연습` : "기초 익히기",
      primaryMetric: `대소문자 ${fullyCount}/26`,
      secondaryMetric: alphaProg?.final_challenge_passed ? "종합 도전 통과" : undefined,
      progressPct: Math.min(100, Math.round((fullyCount / 26) * 100)),
      weakItems: []
    });
  }

  // 5. Grammar Domain (when not purely on phonics track, or when grammar logs exist)
  const grammarLogs = logs.filter((lg) =>
    lg.session_type === "grammar_warmup" ||
    lg.session_type === "grammar_unit" ||
    lg.session_type === "grammar_boss"
  );
  const gProg = grammarState?.progress;
  if ((!isPhonicsTrack && gProg) || grammarLogs.length > 0) {
    const gAvg = avgOfScores(grammarLogs);
    const gWeak = countWeakItems(grammarLogs, 4).map((w) => ({
      label: resolveGrammarUnitTitleKr(w.item),
      sub: `${w.count}회`
    }));
    const curUnitTitle = gProg?.current_unit_id
      ? resolveGrammarUnitTitleKr(gProg.current_unit_id)
      : "기초 문장 구조";
    domains.push({
      id: "grammar",
      titleKr: "스토리 문법",
      subtitleKr: gProg ? `Stage ${gProg.current_stage} · ${curUnitTitle}` : curUnitTitle,
      statusText: grammarLogs.length > 0 ? `${periodNoun} ${grammarLogs.length}회 학습` : `누적 ${gProg?.completed_units?.length || 0}유닛 완료`,
      primaryMetric: gAvg !== null ? `정답률 ${gAvg}%` : `${gProg?.completed_units?.length || 0}유닛 완료`,
      secondaryMetric: gProg ? `완료 ${gProg.completed_units.length}유닛` : undefined,
      progressPct: gAvg,
      weakItems: gWeak
    });
  }

  // Highlights (concrete praise bullets)
  const highlights: string[] = [];
  if (studyDays >= targetActiveDays) {
    highlights.push(
      `${periodNoun} ${studyDays}일 동안 꾸준히 참여해 안정적인 학습 습관을 보여주었습니다.`
    );
  }
  if (scoreDelta !== null && scoreDelta >= 5) {
    highlights.push(
      `평균 성취도가 ${prevNoun}(${prevAvgScorePct}%) 대비 ${scoreDelta}% 올라 이해도가 높아졌습니다.`
    );
  }
  if (vocabAvg !== null && vocabAvg >= 85 && vocabLogs.length > 0) {
    highlights.push(`영단어 영역에서 평균 ${vocabAvg}%를 기록하며 핵심 단어를 잘 기억했습니다.`);
  }
  if (periodRecordings.length > 0) {
    highlights.push(
      `원서 소리 내어 읽기 녹음을 ${periodRecordings.length}회 제출하며 말하기에 자신감 있게 도전했습니다.`
    );
  }
  if (isPhonicsTrack && phonicsState?.summary && phonicsState.summary.masteredCount > 0) {
    highlights.push(
      `사이트워드를 누적 ${phonicsState.summary.masteredCount}개(${phonicsState.summary.masteredPct}%) 익혀 문장 읽기 기초가 탄탄해지고 있습니다.`
    );
  }
  if (highlights.length === 0 && logs.length > 0) {
    highlights.push(
      `${periodNoun} 총 ${logs.length}회 활동을 마치며 계획된 진도를 차근차근 따라왔습니다.`
    );
  }
  if (highlights.length === 0) {
    highlights.push(
      `현재 ${formatSimpleStageLabel(student.level)} 단계에서 기본 과정을 준비 중입니다.`
    );
  }

  // Focus & Academy Plans (weakness + concrete solution)
  const focusPlans: ReportFocusPlan[] = [];
  if (vocabWeak.length > 0) {
    const words = vocabWeak.slice(0, 4).map((w) => w.item).join(", ");
    focusPlans.push({
      topic: `영단어 복습 (${words})`,
      plan: "다음 수업 시작 전 3분간 뜻과 소리를 함께 확인하고 오답 단어 카드를 한 번 더 연습합니다."
    });
  }
  if (recWeakWords.length > 0) {
    const words = recWeakWords.slice(0, 3).map((w) => w.item).join(", ");
    focusPlans.push({
      topic: `낭독 발음 확인 (${words})`,
      plan: "선생님과 함께 음절을 끊어 천천히 듣고 따라 읽으며 정확한 소리를 익힙니다."
    });
  }
  if (isPhonicsTrack) {
    const pWeakItems = domains.find((d) => d.id === "phonics")?.weakItems || [];
    if (pWeakItems.length > 0) {
      focusPlans.push({
        topic: `파닉스·사이트워드 점검 (${pWeakItems.slice(0, 3).map((w) => w.label).join(", ")})`,
        plan: "그림·소리 매칭 활동으로 헷갈리는 음가와 단어를 반복 노출합니다."
      });
    }
  }
  const grammarDomain = domains.find((d) => d.id === "grammar");
  if (grammarDomain && grammarDomain.weakItems.length > 0) {
    focusPlans.push({
      topic: `문법 개념 보강 (${grammarDomain.weakItems.slice(0, 2).map((w) => w.label).join(", ")})`,
      plan: "예문 속 쓰임을 다시 비교해 보고 짧은 문장 만들기 연습으로 정리합니다."
    });
  }
  if (studyDays < targetActiveDays) {
    focusPlans.push({
      topic: "학습 리듬 만들기",
      plan:
        periodType === "monthly"
          ? "주 3회 이상 짧은 시간(10분 내외)이라도 꾸준히 접속해 감각을 유지하도록 안내합니다."
          : "하루 10분 정도 원서 읽기와 단어 1세트를 나누어 부담 없이 진행할 수 있도록 조절합니다."
    });
  }
  if (focusPlans.length === 0) {
    focusPlans.push({
      topic: "다음 단계 안정적 진입",
      plan: "현재 페이스가 좋아 배운 내용을 잊지 않도록 복습 후 다음 진도로 자연스럽게 이어갑니다."
    });
  }

  // Default 3-sentence academy teacher comment ([성장 포인트 - 근거 - 다음 계획])
  const defaultTeacherComment = (() => {
    if (studyDays === 0) {
      return `안녕하세요, ${student.name} 학생 학부모님. ${periodNoun} 온라인 학습 기록은 아직 비어 있어 수업 시간에 진도와 컨디션을 함께 점검하려 합니다. 부담 갖지 않고 다음 주부터 하루 10분씩 가볍게 시작할 수 있도록 학원에서도 꼼꼼히 챙기겠습니다.`;
    }
    const s1 =
      scoreDelta !== null && scoreDelta >= 3
        ? `${student.name} 학생은 ${prevNoun}보다 평균 성취도가 ${scoreDelta}% 오르며 부쩍 집중력이 좋아진 모습입니다.`
        : studyDays >= targetActiveDays
          ? `${student.name} 학생은 ${periodNoun} ${studyDays}일 동안 꾸준히 참여하며 좋은 학습 리듬을 만들어가고 있습니다.`
          : `${student.name} 학생은 ${periodNoun} ${studyDays}일 동안 총 ${logs.length}회 활동을 차분하게 마무리했습니다.`;
    const s2 =
      avgScorePct !== null
        ? `${book ? `《${book.title}》 읽기를 중심으로 ` : ""}전체 평균 ${avgScorePct}%를 기록했고, ${highlights[0] ? highlights[0].replace(/\.$/, "") : "각 영역을 성실히 수행"}했습니다.`
        : `${book ? `《${book.title}》 ${resolveBookWeekStageLabelKr(activeWk)} 과정을 ` : "배정된 학습을 "}차근차근 이어가며 자신감을 쌓고 있습니다.`;
    const firstPlan = focusPlans[0];
    const s3 = firstPlan
      ? `다음 기간에는 '${firstPlan.topic}' 부분을 중심으로 ${firstPlan.plan}`
      : "다음 기간에도 지금의 좋은 흐름을 이어가며 즐겁게 성장할 수 있도록 지도하겠습니다.";
    return `${s1} ${s2} ${s3}`;
  })();

  // Default 1-line home tip
  const defaultHomeTip =
    vocabWeak.length > 0
      ? `집에서 '${vocabWeak[0].item}' 단어 하나만 함께 소리 내어 읽어보며 응원해 주세요.`
      : periodRecordings.length > 0
        ? "아이가 녹음한 낭독 목소리를 함께 들어주시며 노력한 점을 따뜻하게 칭찬해 주세요."
        : book
          ? `잠들기 전 1분만 《${book.title}》에서 기억에 남는 문장을 물어봐 주시면 큰 도움이 됩니다.`
          : "하루 10분 짧고 즐겁게 꾸준히 참여할 수 있도록 격려해 주세요.";

  const sharedRecordingLabel = latestAudioRec
    ? latestAudioRec.book_id.startsWith("song:")
      ? `시즌송 완창 녹음`
      : `${book && latestAudioRec.book_id === book.id ? book.title : "원서 낭독"} · ${latestAudioRec.week_num}주차 ${latestAudioRec.repeat_num}회차`
    : null;

  return {
    periodType,
    periodKey,
    periodLabelKr,
    shortRangeKr,
    startDate,
    endDate,
    issuedDateKr: formatIssuedDateKr(),
    academyName: academyName.trim() || "BADA 영어",
    teacherName: teacherName.trim() || "담당 선생님",
    studentId: student.id,
    studentName: student.name,
    studentGrade: student.grade_label,
    stageLabel: formatSimpleStageLabel(student.level),
    bookTitle: book ? book.title : "미배정",
    summary: {
      studyDays,
      totalDays,
      prevStudyDays,
      studyDaysDelta,
      totalActivities: logs.length,
      avgScorePct,
      prevAvgScorePct,
      scoreDelta,
      statusLevel,
      headlineKr,
      rhythmItems
    },
    domains,
    highlights: highlights.slice(0, 3),
    focusPlans: focusPlans.slice(0, 3),
    defaultTeacherComment,
    defaultHomeTip,
    sharedRecordingId: latestAudioRec?.id || null,
    sharedRecordingLabel,
    sharedRecordingScore:
      typeof latestAudioRec?.ai_feedback?.score === "number"
        ? latestAudioRec.ai_feedback.score
        : null,
    sharedRecordingCreatedAt: latestAudioRec?.created_at || null
  };
}

export function buildKakaoShareMessage(
  report: StructuredLearningReport,
  options: {
    teacherComment?: string;
    homeTip?: string;
    shareUrl?: string | null;
  } = {}
): string {
  const titleLabel =
    report.periodType === "monthly" ? "월간 종합 학습 리포트" : "주간 학습 리포트";
  const comment = String(options.teacherComment || report.defaultTeacherComment || "").trim();
  const homeTip = String(options.homeTip || report.defaultHomeTip || "").trim();
  const { summary } = report;

  const lines: string[] = [
    `[${report.academyName}] ${report.studentName} 학생 ${titleLabel}`,
    `기간: ${report.periodLabelKr} (${report.shortRangeKr})`,
    "",
    `[학습 요약]`,
    `- 참여일: ${summary.studyDays}일${summary.prevStudyDays > 0 ? ` (이전 대비 ${summary.studyDaysDelta >= 0 ? "+" : ""}${summary.studyDaysDelta}일)` : ""}`,
    `- 완료 활동: ${summary.totalActivities}회${summary.avgScorePct !== null ? ` / 평균 ${summary.avgScorePct}%` : ""}`
  ];

  if (report.domains.length > 0) {
    lines.push("", "[영역별 현황]");
    for (const d of report.domains) {
      lines.push(`- ${d.titleKr}: ${d.subtitleKr} (${d.primaryMetric})`);
    }
  }

  if (report.focusPlans.length > 0) {
    lines.push("", "[다음 지도 계획]");
    lines.push(`- ${report.focusPlans[0].topic}: ${report.focusPlans[0].plan}`);
  }

  if (comment) {
    lines.push("", `[선생님 한마디]`, comment);
  }
  if (homeTip) {
    lines.push("", `[가정 응원 팁]`, homeTip);
  }
  if (options.shareUrl) {
    lines.push("", `[모바일 리포트 보기]`, options.shareUrl);
  }

  return lines.join("\n");
}
