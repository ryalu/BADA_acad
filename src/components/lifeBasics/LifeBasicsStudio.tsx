import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  Cloud,
  CloudRain,
  CloudSnow,
  RotateCcw,
  Sun,
  Thermometer,
  Volume2,
  Wind
} from "lucide-react";
import type {
  LifeBasicsThemeId,
  StudentLifeBasicsProgress,
  StudentUser
} from "../../types";
import {
  formatTimeDigital,
  formatTimeEnglish,
  PUNCTUATION_MARKS,
  type DateChallenge,
  type PositionKey,
  type ShapeKey
} from "../../data/lifeBasicsCurriculum";
import {
  LIFE_BASICS_MICRO_ITEMS,
  selectNextMicroLessonItems,
  type LifeBasicsMicroItem,
  type MicroLessonSelection
} from "../../data/lifeBasicsMicroItems";
import { playSoftTone, speakEnglish } from "../../utils/speech";
import { FocusLessonShell } from "../common/FocusLessonShell";
import { AnalogClock } from "./AnalogClock";
import { ShapeSvg } from "./ShapeSvg";
import { PositionDiagramSvg } from "./PositionDiagramSvg";
import { renderDirectionArrow } from "./LifeBasicsNewExplorePanels";

interface LifeBasicsStudioProps {
  user: StudentUser;
  onBackHome: () => void;
}

type LessonPhase = "loading" | "intro" | "practice" | "done";

interface QuizChoice {
  id: string;
  label: string;
  subLabel?: string;
  colorHex?: string;
  colorLight?: boolean;
  shapeKey?: ShapeKey;
  weatherId?: string;
  arrowDir?: string;
  hideText?: boolean;
}

interface MicroQuestion {
  id: string;
  itemId: string;
  themeId: LifeBasicsThemeId;
  kind: "choice" | "calendar_pick" | "clock_set";
  promptKr: string;
  hintKr?: string;
  displayText?: string;
  displaySub?: string;
  symbolDisplay?: string;
  colorHex?: string;
  colorLight?: boolean;
  shapeKey?: ShapeKey;
  weatherId?: string;
  positionKey?: PositionKey;
  arrowDir?: string;
  punctBlank?: { before: string; after?: string };
  dateChallenge?: DateChallenge;
  clockHour?: number;
  clockMinute?: number;
  speakText: string;
  answerId: string;
  answerLabel: string;
  choices?: QuizChoice[];
  autoSpeak?: boolean;
}

interface LessonResultEntry {
  itemId: string;
  themeId: LifeBasicsThemeId;
  label: string;
  speakText: string;
  ok: boolean;
}

function getTodayKst(): string {
  return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function normalizeClock(hour: number, minute: number): { hour: number; minute: number } {
  let totalMin = ((hour % 12) * 60 + minute) % 720;
  if (totalMin < 0) totalMin += 720;
  const hRaw = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return { hour: hRaw === 0 ? 12 : hRaw, minute: m };
}

function renderWeatherIcon(id: string, className = "w-12 h-12") {
  if (id === "sunny") return <Sun className={`${className} text-amber-500`} />;
  if (id === "cloudy") return <Cloud className={`${className} text-slate-500`} />;
  if (id === "rainy") return <CloudRain className={`${className} text-sky-600`} />;
  if (id === "snowy") return <CloudSnow className={`${className} text-sky-400`} />;
  if (id === "windy") return <Wind className={`${className} text-teal-600`} />;
  return <Thermometer className={`${className} text-amber-600`} />;
}

function pickDistractors(
  target: LifeBasicsMicroItem,
  count: number,
  excludeIds: Set<string> = new Set()
): LifeBasicsMicroItem[] {
  const sameKind = LIFE_BASICS_MICRO_ITEMS.filter(
    (it) => it.id !== target.id && !excludeIds.has(it.id) && it.kind === target.kind
  );
  const picked = shuffle(sameKind).slice(0, count);
  if (picked.length < count) {
    const used = new Set([target.id, ...picked.map((p) => p.id), ...excludeIds]);
    const sameTheme = LIFE_BASICS_MICRO_ITEMS.filter(
      (it) => !used.has(it.id) && it.themeId === target.themeId
    );
    picked.push(...shuffle(sameTheme).slice(0, count - picked.length));
  }
  return picked;
}

function buildQuestionForItem(item: LifeBasicsMicroItem, round: 1 | 2): MicroQuestion {
  const qid = `${item.id}_r${round}`;

  // Visual-only listening (Round 1) / English word pick (Round 2) for colors
  if (item.kind === "color") {
    const dist = pickDistractors(item, 3);
    if (round === 1) {
      return {
        id: qid,
        itemId: item.id,
        themeId: item.themeId,
        kind: "choice",
        promptKr: "들리는 색깔을 눌러 보세요",
        speakText: item.titleEn,
        answerId: item.id,
        answerLabel: `${item.titleEn} (${item.meaningKr})`,
        autoSpeak: true,
        choices: shuffle([item, ...dist]).map((it) => ({
          id: it.id,
          label: it.meaningKr,
          colorHex: it.colorHex,
          colorLight: it.colorLight,
          hideText: true
        }))
      };
    }
    return {
      id: qid,
      itemId: item.id,
      themeId: item.themeId,
      kind: "choice",
      promptKr: "이 색깔은 영어로 무엇일까요?",
      colorHex: item.colorHex,
      colorLight: item.colorLight,
      speakText: item.titleEn,
      answerId: item.id,
      answerLabel: `${item.titleEn} (${item.meaningKr})`,
      autoSpeak: false,
      choices: shuffle([item, ...dist]).map((it) => ({
        id: it.id,
        label: it.titleEn
      }))
    };
  }

  // Visual-only listening (Round 1) / English word pick (Round 2) for shapes
  if (item.kind === "shape") {
    const dist = pickDistractors(item, 3);
    if (round === 1) {
      return {
        id: qid,
        itemId: item.id,
        themeId: item.themeId,
        kind: "choice",
        promptKr: "들리는 모양을 눌러 보세요",
        speakText: item.titleEn,
        answerId: item.id,
        answerLabel: `${item.titleEn} (${item.meaningKr})`,
        autoSpeak: true,
        choices: shuffle([item, ...dist]).map((it) => ({
          id: it.id,
          label: it.meaningKr,
          shapeKey: it.shapeKey,
          hideText: true
        }))
      };
    }
    return {
      id: qid,
      itemId: item.id,
      themeId: item.themeId,
      kind: "choice",
      promptKr: "이 모양은 영어로 무엇일까요?",
      shapeKey: item.shapeKey,
      speakText: item.titleEn,
      answerId: item.id,
      answerLabel: `${item.titleEn} (${item.meaningKr})`,
      autoSpeak: false,
      choices: shuffle([item, ...dist]).map((it) => ({
        id: it.id,
        label: it.titleEn
      }))
    };
  }

  // Weather visual-only listening (Round 1) / English pick (Round 2)
  if (item.kind === "weather") {
    const dist = pickDistractors(item, 3);
    if (round === 1) {
      return {
        id: qid,
        itemId: item.id,
        themeId: item.themeId,
        kind: "choice",
        promptKr: "들리는 날씨를 골라 보세요",
        speakText: item.titleEn,
        answerId: item.id,
        answerLabel: `${item.titleEn} (${item.meaningKr})`,
        autoSpeak: true,
        choices: shuffle([item, ...dist]).map((it) => ({
          id: it.id,
          label: it.meaningKr,
          weatherId: it.weatherId,
          hideText: true
        }))
      };
    }
    return {
      id: qid,
      itemId: item.id,
      themeId: item.themeId,
      kind: "choice",
      promptKr: `'${item.meaningKr}' 날씨를 영어로 골라 보세요`,
      weatherId: item.weatherId,
      speakText: item.titleEn,
      answerId: item.id,
      answerLabel: `${item.titleEn} (${item.meaningKr})`,
      autoSpeak: false,
      choices: shuffle([item, ...dist]).map((it) => ({
        id: it.id,
        label: it.titleEn
      }))
    };
  }

  // Date challenge: interactive mini-calendar (Round 1) / Korean meaning (Round 2)
  if (item.kind === "date_challenge" && item.dateChallenge) {
    const dc = item.dateChallenge;
    if (round === 1) {
      return {
        id: qid,
        itemId: item.id,
        themeId: item.themeId,
        kind: "calendar_pick",
        promptKr: "들리는 날짜를 달력에서 눌러 보세요",
        hintKr: `${dc.monthName} (${dc.monthKr})`,
        speakText: dc.spokenEn,
        dateChallenge: dc,
        answerId: String(dc.day),
        answerLabel: `${dc.spokenEn} (${dc.meaningKr})`,
        autoSpeak: true
      };
    }
    const dist = pickDistractors(item, 3);
    return {
      id: qid,
      itemId: item.id,
      themeId: item.themeId,
      kind: "choice",
      promptKr: "방금 들은 날짜는 언제일까요?",
      speakText: dc.spokenEn,
      answerId: item.id,
      answerLabel: `${dc.spokenEn} (${dc.meaningKr})`,
      autoSpeak: true,
      choices: shuffle([item, ...dist]).map((it) => ({
        id: it.id,
        label: it.meaningKr
      }))
    };
  }

  // Clock preset: interactive analog clock (Round 1) / digital time choice (Round 2)
  if (item.kind === "clock_preset" && item.clockHour !== undefined && item.clockMinute !== undefined) {
    const dig = formatTimeDigital(item.clockHour, item.clockMinute);
    if (round === 1) {
      return {
        id: qid,
        itemId: item.id,
        themeId: item.themeId,
        kind: "clock_set",
        promptKr: "들리는 시각에 맞춰 시계 바늘을 돌려 보세요",
        speakText: item.speakText,
        clockHour: item.clockHour,
        clockMinute: item.clockMinute,
        answerId: dig,
        answerLabel: `${item.speakText} (${dig})`,
        autoSpeak: true
      };
    }
    const dist = pickDistractors(item, 3);
    return {
      id: qid,
      itemId: item.id,
      themeId: item.themeId,
      kind: "choice",
      promptKr: "들리는 시각은 몇 시일까요?",
      speakText: item.speakText,
      answerId: item.id,
      answerLabel: `${item.speakText} (${dig})`,
      autoSpeak: true,
      choices: shuffle([item, ...dist]).map((it) => ({
        id: it.id,
        label: it.symbolDisplay || it.meaningKr,
        subLabel: it.meaningKr.split(" (")[0]
      }))
    };
  }

  // Punctuation sentence: blank slot (Round 1) / mark name pick (Round 2)
  if (item.kind === "punct_sentence" && item.punctBlank) {
    const symbolPool = shuffle(
      PUNCTUATION_MARKS.filter((m) => m.symbol !== item.punctBlank!.answerSymbol).slice(0, 5)
    ).slice(0, 3);
    const allChoices = shuffle([
      {
        id: item.punctBlank.answerSymbol,
        label: item.punctBlank.answerSymbol,
        subLabel: item.punctBlank.answerNameEn
      },
      ...symbolPool.map((m) => ({
        id: m.symbol,
        label: m.symbol,
        subLabel: m.nameEn
      }))
    ]);

    if (round === 1) {
      return {
        id: qid,
        itemId: item.id,
        themeId: item.themeId,
        kind: "choice",
        promptKr: "빈칸에 알맞은 문장 부호를 골라 보세요",
        hintKr: item.hintKr,
        punctBlank: {
          before: item.punctBlank.before,
          after: item.punctBlank.after
        },
        speakText: item.speakText,
        answerId: item.punctBlank.answerSymbol,
        answerLabel: `${item.punctBlank.answerSymbol} (${item.punctBlank.answerNameEn})`,
        autoSpeak: true,
        choices: allChoices
      };
    }

    const markChoices = shuffle([
      PUNCTUATION_MARKS.find((m) => m.symbol === item.punctBlank!.answerSymbol) || {
        symbol: item.punctBlank.answerSymbol,
        nameEn: item.punctBlank.answerNameEn,
        meaningKr: item.meaningKr
      },
      ...symbolPool
    ]);
    return {
      id: qid,
      itemId: item.id,
      themeId: item.themeId,
      kind: "choice",
      promptKr: "이 문장에 필요한 부호의 영어 이름은?",
      displayText: item.speakText,
      speakText: item.punctBlank.answerNameEn,
      answerId: item.punctBlank.answerSymbol,
      answerLabel: `${item.punctBlank.answerNameEn} (${item.punctBlank.answerSymbol})`,
      autoSpeak: false,
      choices: markChoices.map((m) => ({
        id: m.symbol,
        label: m.nameEn,
        subLabel: m.meaningKr
      }))
    };
  }

  // Opposite pairs: pick opposite word (Round 1) / pick meaning (Round 2)
  if (item.kind === "opposite" && item.oppositePair) {
    const pair = item.oppositePair;
    const otherPairs = shuffle(
      LIFE_BASICS_MICRO_ITEMS.filter(
        (it) => it.kind === "opposite" && it.id !== item.id && it.oppositePair
      )
    ).slice(0, 3);

    if (round === 1) {
      return {
        id: qid,
        itemId: item.id,
        themeId: item.themeId,
        kind: "choice",
        promptKr: `'${pair.a.word}'의 반대말을 골라 보세요`,
        displayText: `${pair.a.word} (${pair.a.meaningKr})`,
        speakText: pair.b.word,
        answerId: item.id,
        answerLabel: `${pair.a.word} ↔ ${pair.b.word}`,
        autoSpeak: false,
        choices: shuffle([item, ...otherPairs]).map((it) => ({
          id: it.id,
          label: it.oppositePair!.b.word
        }))
      };
    }

    return {
      id: qid,
      itemId: item.id,
      themeId: item.themeId,
      kind: "choice",
      promptKr: "들리는 반대말 짝꿍의 뜻은?",
      speakText: `${pair.a.word}. ${pair.b.word}.`,
      answerId: item.id,
      answerLabel: `${pair.a.word} ↔ ${pair.b.word} (${pair.a.meaningKr} ↔ ${pair.b.meaningKr})`,
      autoSpeak: true,
      choices: shuffle([item, ...otherPairs]).map((it) => ({
        id: it.id,
        label: `${it.oppositePair!.a.meaningKr} ↔ ${it.oppositePair!.b.meaningKr}`
      }))
    };
  }

  // Position diagrams
  if (item.kind === "position") {
    const dist = pickDistractors(item, 3);
    if (round === 1) {
      return {
        id: qid,
        itemId: item.id,
        themeId: item.themeId,
        kind: "choice",
        promptKr: "그림에서 공의 위치는 어디일까요?",
        positionKey: item.positionKey,
        speakText: item.titleEn,
        answerId: item.id,
        answerLabel: `${item.titleEn} (${item.meaningKr})`,
        autoSpeak: false,
        choices: shuffle([item, ...dist]).map((it) => ({
          id: it.id,
          label: it.titleEn
        }))
      };
    }
    return {
      id: qid,
      itemId: item.id,
      themeId: item.themeId,
      kind: "choice",
      promptKr: "들리는 위치 표현의 뜻은?",
      speakText: item.speakText,
      answerId: item.id,
      answerLabel: `${item.titleEn} (${item.meaningKr})`,
      autoSpeak: true,
      choices: shuffle([item, ...dist]).map((it) => ({
        id: it.id,
        label: it.meaningKr
      }))
    };
  }

  // Direction arrows
  if (item.kind === "direction") {
    const dist = pickDistractors(item, 3);
    if (round === 1) {
      return {
        id: qid,
        itemId: item.id,
        themeId: item.themeId,
        kind: "choice",
        promptKr: "들리는 방향 표현의 뜻은?",
        speakText: item.speakText,
        answerId: item.id,
        answerLabel: `${item.titleEn} (${item.meaningKr})`,
        autoSpeak: true,
        choices: shuffle([item, ...dist]).map((it) => ({
          id: it.id,
          label: it.meaningKr,
          arrowDir: it.arrowDir
        }))
      };
    }
    return {
      id: qid,
      itemId: item.id,
      themeId: item.themeId,
      kind: "choice",
      promptKr: `'${item.meaningKr}' 방향을 영어로 골라 보세요`,
      arrowDir: item.arrowDir,
      speakText: item.speakText,
      answerId: item.id,
      answerLabel: `${item.titleEn} (${item.meaningKr})`,
      autoSpeak: false,
      choices: shuffle([item, ...dist]).map((it) => ({
        id: it.id,
        label: it.titleEn
      }))
    };
  }

  // General items (season, feeling, sense, body, numbers, day, month, year, time_of_day, classroom, manner, punct_mark, punct_symbol, math_symbol, math_equation, money, phone)
  const dist = pickDistractors(item, 3);
  if (round === 1) {
    return {
      id: qid,
      itemId: item.id,
      themeId: item.themeId,
      kind: "choice",
      promptKr: "소리를 듣고 알맞은 뜻을 골라 보세요",
      hintKr: item.kind === "feeling" || item.kind === "classroom" || item.kind === "manner"
        ? undefined
        : item.hintKr,
      symbolDisplay: item.symbolDisplay && item.kind !== "money" && item.kind !== "math_equation"
        ? undefined
        : undefined,
      speakText: item.speakText,
      answerId: item.id,
      answerLabel: `${item.titleEn} (${item.meaningKr})`,
      autoSpeak: true,
      choices: shuffle([item, ...dist]).map((it) => ({
        id: it.id,
        label: it.meaningKr,
        subLabel:
          it.kind === "punct_mark" || it.kind === "punct_symbol" || it.kind === "math_symbol"
            ? it.symbolDisplay
            : undefined
      }))
    };
  }

  return {
    id: qid,
    itemId: item.id,
    themeId: item.themeId,
    kind: "choice",
    promptKr: item.symbolDisplay
      ? "이 표시를 영어로 어떻게 말할까요?"
      : `'${item.meaningKr}'에 맞는 영어 표현은?`,
    hintKr: item.hintKr,
    symbolDisplay: item.symbolDisplay,
    displayText: !item.symbolDisplay ? item.meaningKr : undefined,
    speakText: item.speakText,
    answerId: item.id,
    answerLabel: `${item.titleEn} (${item.meaningKr})`,
    autoSpeak: false,
    choices: shuffle([item, ...dist]).map((it) => ({
      id: it.id,
      label: it.titleEn
    }))
  };
}

function buildMicroPracticeQuestions(selection: MicroLessonSelection): MicroQuestion[] {
  const round1: MicroQuestion[] = [];
  const round2: MicroQuestion[] = [];

  for (const item of selection.coreItems) {
    round1.push(buildQuestionForItem(item, 1));
    round2.push(buildQuestionForItem(item, 2));
  }
  for (const item of selection.reviewItems) {
    round1.push(buildQuestionForItem(item, 1));
  }

  const r1Shuffled = shuffle(round1);
  const r2Shuffled = shuffle(round2);

  // Prevent exact back-to-back repeat across round boundary
  if (
    r1Shuffled.length > 0 &&
    r2Shuffled.length > 1 &&
    r1Shuffled[r1Shuffled.length - 1].itemId === r2Shuffled[0].itemId
  ) {
    const swapIdx = r2Shuffled.findIndex((q) => q.itemId !== r1Shuffled[r1Shuffled.length - 1].itemId);
    if (swapIdx > 0) {
      [r2Shuffled[0], r2Shuffled[swapIdx]] = [r2Shuffled[swapIdx], r2Shuffled[0]];
    }
  }

  return [...r1Shuffled, ...r2Shuffled];
}

export const LifeBasicsStudio: React.FC<LifeBasicsStudioProps> = ({
  user,
  onBackHome
}) => {
  const [phase, setPhase] = useState<LessonPhase>("loading");
  const [progress, setProgress] = useState<StudentLifeBasicsProgress | null>(null);
  const [selection, setSelection] = useState<MicroLessonSelection | null>(null);
  const [questions, setQuestions] = useState<MicroQuestion[]>([]);
  const [introIdx, setIntroIdx] = useState(0);
  const [qIdx, setQIdx] = useState(0);

  // Answer state
  const [selectedAnswerId, setSelectedAnswerId] = useState<string | null>(null);
  const [answeredOk, setAnsweredOk] = useState<boolean | null>(null);
  const [clockHour, setClockHour] = useState(12);
  const [clockMinute, setClockMinute] = useState(0);

  // Session results
  const [results, setResults] = useState<LessonResultEntry[]>([]);
  const [savingDone, setSavingDone] = useState(false);
  const savedOnceRef = useRef(false);

  const startMicroLesson = useCallback((prog: StudentLifeBasicsProgress | null) => {
    const todayKst = getTodayKst();
    const sel = selectNextMicroLessonItems(prog?.item_mastery, todayKst);
    const qs = buildMicroPracticeQuestions(sel);
    setSelection(sel);
    setQuestions(qs);
    setIntroIdx(0);
    setQIdx(0);
    setSelectedAnswerId(null);
    setAnsweredOk(null);
    setClockHour(12);
    setClockMinute(0);
    setResults([]);
    savedOnceRef.current = false;

    if (sel.newItems.length > 0) {
      setPhase("intro");
    } else if (qs.length > 0) {
      setPhase("practice");
    } else {
      setPhase("done");
    }
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const res = await fetch(`/api/life-basics/progress?userId=${encodeURIComponent(user.id)}`);
        const data = res.ok ? await res.json() : null;
        if (!active) return;
        const prog = data?.ok && data?.progress ? (data.progress as StudentLifeBasicsProgress) : null;
        setProgress(prog);
        startMicroLesson(prog);
      } catch {
        if (!active) return;
        startMicroLesson(null);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [user.id, startMicroLesson]);

  const currentIntroItem = phase === "intro" ? selection?.newItems[introIdx] || null : null;
  const currentQuestion = phase === "practice" ? questions[qIdx] || null : null;

  // Auto-speak on intro card change
  useEffect(() => {
    if (phase === "intro" && currentIntroItem) {
      speakEnglish(currentIntroItem.speakText, 0.84, 1.0);
    }
  }, [phase, currentIntroItem?.id]);

  // Auto-speak on listening questions
  useEffect(() => {
    if (phase === "practice" && currentQuestion && currentQuestion.autoSpeak) {
      speakEnglish(currentQuestion.speakText, 0.84, 1.0);
    }
  }, [phase, currentQuestion?.id]);

  // Persist results when lesson finishes
  useEffect(() => {
    if (phase !== "done" || savedOnceRef.current || results.length === 0) return;
    savedOnceRef.current = true;
    setSavingDone(true);
    fetch("/api/life-basics/lesson-complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: user.id,
        results: results.map((r) => ({
          itemId: r.itemId,
          themeId: r.themeId,
          ok: r.ok
        }))
      })
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.ok && data?.progress) {
          setProgress(data.progress as StudentLifeBasicsProgress);
        }
      })
      .catch(() => {
        // ignore network hiccup
      })
      .finally(() => {
        setSavingDone(false);
      });
  }, [phase, results, user.id]);

  const totalSteps = (selection?.newItems.length || 0) + questions.length;
  const currentStep =
    phase === "intro"
      ? introIdx + 1
      : phase === "practice"
        ? (selection?.newItems.length || 0) + qIdx + 1
        : totalSteps;

  const handleAnswer = (answerId: string) => {
    if (!currentQuestion || answeredOk !== null) return;
    const ok = answerId === currentQuestion.answerId;
    setSelectedAnswerId(answerId);
    setAnsweredOk(ok);
    setResults((prev) => [
      ...prev,
      {
        itemId: currentQuestion.itemId,
        themeId: currentQuestion.themeId,
        label: currentQuestion.answerLabel,
        speakText: currentQuestion.speakText,
        ok
      }
    ]);
    playSoftTone(ok ? 660 : 280, ok ? 0.14 : 0.18);
    if (!ok) {
      window.setTimeout(() => {
        speakEnglish(currentQuestion.speakText, 0.82, 1.0);
      }, 260);
    }
  };

  const handleClockAdjust = (deltaHour: number, deltaMinute: number) => {
    if (answeredOk !== null) return;
    const next = normalizeClock(clockHour + deltaHour, clockMinute + deltaMinute);
    setClockHour(next.hour);
    setClockMinute(next.minute);
  };

  const handleNextIntro = () => {
    if (!selection) return;
    if (introIdx + 1 < selection.newItems.length) {
      setIntroIdx((prev) => prev + 1);
    } else if (questions.length > 0) {
      setPhase("practice");
      setQIdx(0);
    } else {
      setPhase("done");
    }
  };

  const handleNextQuestion = () => {
    if (qIdx + 1 < questions.length) {
      setQIdx((prev) => prev + 1);
      setSelectedAnswerId(null);
      setAnsweredOk(null);
      setClockHour(12);
      setClockMinute(0);
    } else {
      setPhase("done");
    }
  };

  const missedItems = useMemo(() => {
    const map = new Map<string, LessonResultEntry>();
    for (const r of results) {
      if (!r.ok && !map.has(r.itemId)) {
        map.set(r.itemId, r);
      }
    }
    return Array.from(map.values()).slice(0, 4);
  }, [results]);

  if (phase === "loading") {
    return (
      <FocusLessonShell onExit={onBackHome} current={0} total={1}>
        <div className="bg-white/90 border border-[#e5dcc9] rounded-3xl p-8 text-center">
          <p className="text-sm font-bold text-slate-600">놀이를 준비하고 있어요...</p>
        </div>
      </FocusLessonShell>
    );
  }

  if (phase === "intro" && currentIntroItem) {
    const isLastIntro = introIdx + 1 >= (selection?.newItems.length || 0);
    return (
      <FocusLessonShell onExit={onBackHome} current={currentStep} total={totalSteps}>
        <div className="space-y-5">
          <div className="bg-white/95 border border-[#e5dcc9] rounded-3xl p-6 sm:p-8 text-center space-y-5 shadow-xs">
            <p className="text-xs font-bold text-sky-700">새로 만나는 표현</p>

            {/* Visual centerpiece */}
            {currentIntroItem.kind === "color" && currentIntroItem.colorHex && (
              <div
                className={`w-28 h-28 rounded-3xl mx-auto shadow-xs ${
                  currentIntroItem.colorLight ? "border-2 border-slate-300" : ""
                }`}
                style={{ backgroundColor: currentIntroItem.colorHex }}
              />
            )}

            {currentIntroItem.kind === "shape" && currentIntroItem.shapeKey && (
              <div className="flex justify-center">
                <ShapeSvg shape={currentIntroItem.shapeKey} size={124} />
              </div>
            )}

            {currentIntroItem.kind === "weather" && currentIntroItem.weatherId && (
              <div className="w-24 h-24 rounded-3xl bg-sky-50 border border-sky-200 mx-auto flex items-center justify-center">
                {renderWeatherIcon(currentIntroItem.weatherId, "w-14 h-14")}
              </div>
            )}

            {currentIntroItem.kind === "position" && currentIntroItem.positionKey && (
              <div className="flex justify-center">
                <PositionDiagramSvg position={currentIntroItem.positionKey} size={148} />
              </div>
            )}

            {currentIntroItem.kind === "direction" && currentIntroItem.arrowDir && (
              <div className="w-24 h-24 rounded-3xl bg-sky-50 border border-sky-200 mx-auto flex items-center justify-center text-sky-700">
                {renderDirectionArrow(currentIntroItem.arrowDir, "w-14 h-14")}
              </div>
            )}

            {currentIntroItem.kind === "clock_preset" &&
              currentIntroItem.clockHour !== undefined &&
              currentIntroItem.clockMinute !== undefined && (
                <div className="flex justify-center">
                  <AnalogClock
                    hour={currentIntroItem.clockHour}
                    minute={currentIntroItem.clockMinute}
                    size={184}
                  />
                </div>
              )}

            {currentIntroItem.kind === "opposite" && currentIntroItem.oppositePair ? (
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => speakEnglish(currentIntroItem.oppositePair!.a.word, 0.84, 1.0)}
                  className="bg-[#fdfaf2] hover:bg-sky-50 border border-[#e5dcc9] rounded-2xl p-4 cursor-pointer transition"
                >
                  <div className="storybook-font text-2xl sm:text-3xl font-black text-slate-900">
                    {currentIntroItem.oppositePair.a.word}
                  </div>
                  <div className="text-sm font-bold text-slate-600 mt-1">
                    {currentIntroItem.oppositePair.a.meaningKr}
                  </div>
                </button>
                <ArrowLeftRight className="w-5 h-5 text-sky-700" />
                <button
                  type="button"
                  onClick={() => speakEnglish(currentIntroItem.oppositePair!.b.word, 0.84, 1.0)}
                  className="bg-[#fdfaf2] hover:bg-sky-50 border border-[#e5dcc9] rounded-2xl p-4 cursor-pointer transition"
                >
                  <div className="storybook-font text-2xl sm:text-3xl font-black text-slate-900">
                    {currentIntroItem.oppositePair.b.word}
                  </div>
                  <div className="text-sm font-bold text-slate-600 mt-1">
                    {currentIntroItem.oppositePair.b.meaningKr}
                  </div>
                </button>
              </div>
            ) : (
              <>
                {currentIntroItem.symbolDisplay &&
                  currentIntroItem.kind !== "clock_preset" &&
                  currentIntroItem.kind !== "punct_sentence" && (
                    <div className="inline-flex items-center justify-center min-w-[5.5rem] px-5 py-3 rounded-2xl bg-sky-50 border border-sky-200 text-4xl sm:text-5xl font-black text-sky-900">
                      {currentIntroItem.symbolDisplay}
                    </div>
                  )}

                <div className="space-y-1.5">
                  <div className="storybook-font text-3xl sm:text-4xl font-black text-slate-900 leading-tight">
                    {currentIntroItem.titleEn}
                  </div>
                  <div className="text-lg font-extrabold text-sky-800">
                    {currentIntroItem.meaningKr}
                  </div>
                  {currentIntroItem.subTextEn &&
                    currentIntroItem.subTextEn !== currentIntroItem.titleEn && (
                      <p className="text-sm font-semibold text-slate-500 pt-1">
                        {currentIntroItem.subTextEn}
                      </p>
                    )}
                  {currentIntroItem.hintKr && (
                    <p className="text-xs font-semibold text-slate-500 pt-0.5">
                      {currentIntroItem.hintKr}
                    </p>
                  )}
                </div>
              </>
            )}

            <button
              type="button"
              onClick={() => speakEnglish(currentIntroItem.speakText, 0.84, 1.0)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 text-sm font-extrabold cursor-pointer transition"
            >
              <Volume2 className="w-4 h-4" />
              <span>소리 듣기</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleNextIntro}
            className="btn-water-glass w-full py-4 rounded-2xl text-base font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>{isLastIntro ? "이제 맞춰 볼까요?" : "다음"}</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </FocusLessonShell>
    );
  }

  if (phase === "practice" && currentQuestion) {
    const isAnswered = answeredOk !== null;
    const currentDig = formatTimeDigital(clockHour, clockMinute);

    return (
      <FocusLessonShell onExit={onBackHome} current={currentStep} total={totalSteps}>
        <div className="space-y-5">
          <div className="bg-white/95 border border-[#e5dcc9] rounded-3xl p-5 sm:p-7 space-y-5 shadow-xs">
            <div className="text-center space-y-3">
              <h2 className="text-lg sm:text-xl font-black text-slate-900">
                {currentQuestion.promptKr}
              </h2>

              {currentQuestion.hintKr && (
                <p className="text-sm font-bold text-slate-600">{currentQuestion.hintKr}</p>
              )}

              {currentQuestion.colorHex && (
                <div
                  className={`w-24 h-24 rounded-3xl mx-auto shadow-xs ${
                    currentQuestion.colorLight ? "border-2 border-slate-300" : ""
                  }`}
                  style={{ backgroundColor: currentQuestion.colorHex }}
                />
              )}

              {currentQuestion.shapeKey && (
                <div className="flex justify-center">
                  <ShapeSvg shape={currentQuestion.shapeKey} size={108} />
                </div>
              )}

              {currentQuestion.weatherId && (
                <div className="w-20 h-20 rounded-2xl bg-sky-50 border border-sky-200 mx-auto flex items-center justify-center">
                  {renderWeatherIcon(currentQuestion.weatherId, "w-12 h-12")}
                </div>
              )}

              {currentQuestion.positionKey && (
                <div className="flex justify-center">
                  <PositionDiagramSvg position={currentQuestion.positionKey} size={136} />
                </div>
              )}

              {currentQuestion.arrowDir && (
                <div className="w-20 h-20 rounded-2xl bg-sky-50 border border-sky-200 mx-auto flex items-center justify-center text-sky-700">
                  {renderDirectionArrow(currentQuestion.arrowDir, "w-12 h-12")}
                </div>
              )}

              {currentQuestion.symbolDisplay && (
                <div className="inline-flex items-center justify-center min-w-[5rem] px-5 py-2.5 rounded-2xl bg-sky-50 border border-sky-200 text-3xl sm:text-4xl font-black text-sky-900">
                  {currentQuestion.symbolDisplay}
                </div>
              )}

              {currentQuestion.displayText && (
                <div className="storybook-font text-2xl sm:text-3xl font-black text-slate-900">
                  {currentQuestion.displayText}
                </div>
              )}

              {currentQuestion.punctBlank && (
                <div className="rounded-2xl bg-[#fdfaf2] border border-[#e5dcc9] px-4 py-5 text-xl sm:text-2xl font-black text-slate-900">
                  <span>{currentQuestion.punctBlank.before}</span>
                  <span className="inline-flex items-center justify-center min-w-[2.5rem] h-10 mx-1.5 px-2 rounded-xl bg-sky-100 border-2 border-dashed border-sky-400 text-sky-900 align-middle">
                    {isAnswered ? currentQuestion.answerId : "?"}
                  </span>
                  {currentQuestion.punctBlank.after && (
                    <span>{currentQuestion.punctBlank.after}</span>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => speakEnglish(currentQuestion.speakText, 0.84, 1.0)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 text-xs sm:text-sm font-extrabold cursor-pointer transition"
              >
                <Volume2 className="w-4 h-4" />
                <span>다시 듣기</span>
              </button>
            </div>

            {/* Choice grid */}
            {currentQuestion.kind === "choice" && currentQuestion.choices && (
              <div className="grid grid-cols-2 gap-3">
                {currentQuestion.choices.map((ch) => {
                  const isPicked = selectedAnswerId === ch.id;
                  const isCorrect = ch.id === currentQuestion.answerId;
                  let tone =
                    "bg-[#fdfaf2] hover:bg-sky-50 border-[#e5dcc9] text-slate-900";
                  if (isAnswered) {
                    if (isCorrect) {
                      tone = "bg-success-50 border-success-600 text-success-900";
                    } else if (isPicked) {
                      tone = "bg-danger-50 border-danger-600 text-danger-900";
                    } else {
                      tone = "bg-slate-50 border-slate-200 text-slate-400";
                    }
                  }

                  return (
                    <button
                      key={ch.id}
                      type="button"
                      disabled={isAnswered}
                      onClick={() => handleAnswer(ch.id)}
                      className={`rounded-2xl border-2 p-4 min-h-[5.5rem] flex flex-col items-center justify-center gap-1.5 text-center transition ${
                        isAnswered ? "cursor-default" : "cursor-pointer"
                      } ${tone}`}
                    >
                      {ch.colorHex && (
                        <span
                          className={`w-14 h-14 rounded-2xl block ${
                            ch.colorLight ? "border-2 border-slate-300" : ""
                          }`}
                          style={{ backgroundColor: ch.colorHex }}
                        />
                      )}
                      {ch.shapeKey && <ShapeSvg shape={ch.shapeKey} size={58} />}
                      {ch.weatherId && renderWeatherIcon(ch.weatherId, "w-10 h-10")}
                      {ch.arrowDir && (
                        <span className="text-sky-700">
                          {renderDirectionArrow(ch.arrowDir, "w-7 h-7")}
                        </span>
                      )}
                      {!ch.hideText && (
                        <span className="text-base sm:text-lg font-black leading-snug">
                          {ch.label}
                        </span>
                      )}
                      {ch.subLabel && (
                        <span className="text-xs font-bold opacity-80">{ch.subLabel}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Mini-calendar picker */}
            {currentQuestion.kind === "calendar_pick" && currentQuestion.dateChallenge && (
              <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                {Array.from(
                  { length: currentQuestion.dateChallenge.maxDays },
                  (_, i) => i + 1
                ).map((d) => {
                  const id = String(d);
                  const isPicked = selectedAnswerId === id;
                  const isCorrect = id === currentQuestion.answerId;
                  let tone = "bg-[#fdfaf2] hover:bg-sky-50 border-[#e5dcc9] text-slate-800";
                  if (isAnswered) {
                    if (isCorrect) {
                      tone = "bg-success-50 border-success-600 text-success-900";
                    } else if (isPicked) {
                      tone = "bg-danger-50 border-danger-600 text-danger-900";
                    } else {
                      tone = "bg-slate-50 border-slate-200 text-slate-400";
                    }
                  }
                  return (
                    <button
                      key={d}
                      type="button"
                      disabled={isAnswered}
                      onClick={() => handleAnswer(id)}
                      className={`h-10 sm:h-11 rounded-xl border-2 text-sm font-black tabular-nums transition ${
                        isAnswered ? "cursor-default" : "cursor-pointer"
                      } ${tone}`}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Interactive Analog Clock setter */}
            {currentQuestion.kind === "clock_set" && (
              <div className="space-y-4 flex flex-col items-center">
                <AnalogClock hour={clockHour} minute={clockMinute} size={188} />
                <div className="text-2xl font-black text-slate-900 tabular-nums">
                  {currentDig}
                </div>
                <div className="grid grid-cols-4 gap-2 w-full">
                  <button
                    type="button"
                    disabled={isAnswered}
                    onClick={() => handleClockAdjust(-1, 0)}
                    className="py-2.5 px-2 rounded-xl bg-[#fdfaf2] hover:bg-sky-50 border border-[#e5dcc9] text-xs font-extrabold text-slate-800 cursor-pointer disabled:opacity-50"
                  >
                    -1시간
                  </button>
                  <button
                    type="button"
                    disabled={isAnswered}
                    onClick={() => handleClockAdjust(1, 0)}
                    className="py-2.5 px-2 rounded-xl bg-[#fdfaf2] hover:bg-sky-50 border border-[#e5dcc9] text-xs font-extrabold text-slate-800 cursor-pointer disabled:opacity-50"
                  >
                    +1시간
                  </button>
                  <button
                    type="button"
                    disabled={isAnswered}
                    onClick={() => handleClockAdjust(0, -15)}
                    className="py-2.5 px-2 rounded-xl bg-[#fdfaf2] hover:bg-sky-50 border border-[#e5dcc9] text-xs font-extrabold text-slate-800 cursor-pointer disabled:opacity-50"
                  >
                    -15분
                  </button>
                  <button
                    type="button"
                    disabled={isAnswered}
                    onClick={() => handleClockAdjust(0, 15)}
                    className="py-2.5 px-2 rounded-xl bg-[#fdfaf2] hover:bg-sky-50 border border-[#e5dcc9] text-xs font-extrabold text-slate-800 cursor-pointer disabled:opacity-50"
                  >
                    +15분
                  </button>
                </div>
                {!isAnswered && (
                  <button
                    type="button"
                    onClick={() => handleAnswer(currentDig)}
                    className="btn-water-glass w-full py-3.5 rounded-2xl text-base font-extrabold cursor-pointer"
                  >
                    정답 확인
                  </button>
                )}
              </div>
            )}

            {/* Clear feedback banner after answering (never auto-skips) */}
            {isAnswered && (
              <div
                className={`rounded-2xl border p-3.5 text-center space-y-1 ${
                  answeredOk
                    ? "bg-success-50 border-success-600/40 text-success-900"
                    : "bg-danger-50 border-danger-600/40 text-danger-900"
                }`}
              >
                <div className="text-sm font-black inline-flex items-center gap-1.5 justify-center">
                  {answeredOk && <Check className="w-4 h-4" />}
                  <span>{answeredOk ? "맞았어요!" : "아쉬워요, 다시 들어 봐요"}</span>
                </div>
                {!answeredOk && (
                  <div className="text-xs font-bold">
                    정답: {currentQuestion.answerLabel}
                    {currentQuestion.kind === "clock_set" &&
                      currentQuestion.clockHour !== undefined &&
                      currentQuestion.clockMinute !== undefined &&
                      ` · ${formatTimeEnglish(currentQuestion.clockHour, currentQuestion.clockMinute).meaningKr}`}
                  </div>
                )}
              </div>
            )}
          </div>

          {isAnswered && (
            <button
              type="button"
              onClick={handleNextQuestion}
              className="btn-water-glass w-full py-4 rounded-2xl text-base font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{qIdx + 1 >= questions.length ? "결과 보기" : "다음"}</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          )}
        </div>
      </FocusLessonShell>
    );
  }

  // Done screen
  const correctCount = results.filter((r) => r.ok).length;
  const totalCount = results.length;
  const masteredItemCount = progress?.mastered_item_count ?? selection?.masteredCount ?? 0;

  return (
    <FocusLessonShell onExit={onBackHome} current={totalSteps} total={Math.max(1, totalSteps)}>
      <div className="bg-white/95 border border-[#e5dcc9] rounded-3xl p-6 sm:p-8 text-center space-y-5 shadow-xs">
        <img
          src="/assets/popo-3d.jpg"
          alt="포포"
          className="w-20 h-20 rounded-full object-cover border-2 border-cyan-300 mx-auto"
        />

        <div className="space-y-1.5">
          <h2 className="text-2xl font-black text-slate-900">잘했어요!</h2>
          <p className="text-sm font-bold text-slate-600 tabular-nums">
            이번 놀이 {correctCount} / {totalCount} 정답 · 지금까지 익힌 표현 {masteredItemCount}개
          </p>
        </div>

        {missedItems.length > 0 && (
          <div className="rounded-2xl bg-[#fdfaf2] border border-[#e5dcc9] p-4 space-y-2.5 text-left">
            <p className="text-xs font-extrabold text-slate-600">
              다음 놀이에서 한 번 더 만나요 (눌러서 듣기)
            </p>
            <div className="flex flex-wrap gap-2">
              {missedItems.map((m) => (
                <button
                  key={m.itemId}
                  type="button"
                  onClick={() => speakEnglish(m.speakText, 0.84, 1.0)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#e5dcc9] text-xs font-bold text-slate-800 hover:bg-sky-50 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5 text-sky-700" />
                  <span>{m.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-2.5 pt-2">
          <button
            type="button"
            disabled={savingDone}
            onClick={() => startMicroLesson(progress)}
            className="btn-water-glass w-full py-4 rounded-2xl text-base font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <RotateCcw className="w-4 h-4" />
            <span>이어서 다음 놀이</span>
          </button>
          <button
            type="button"
            onClick={onBackHome}
            className="btn-clear-glass w-full py-3.5 rounded-2xl text-sm font-bold cursor-pointer"
          >
            홈으로
          </button>
        </div>
      </div>
    </FocusLessonShell>
  );
};
