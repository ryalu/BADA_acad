import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Calculator,
  Calendar,
  Check,
  Clock,
  Cloud,
  CloudRain,
  CloudSnow,
  Compass,
  Droplets,
  Hash,
  Lock,
  MessageCircle,
  RotateCcw,
  Smile,
  Sun,
  Thermometer,
  Type,
  Volume2,
  Wind
} from "lucide-react";
import type {
  LifeBasicsThemeId,
  StudentLifeBasicsProgress,
  StudentUser
} from "../../types";
import {
  BODY_PARTS,
  CLASSROOM_PHRASES,
  CLOCK_PRESETS,
  DATE_CHALLENGES,
  DAYS_OF_WEEK,
  DIRECTION_ITEMS,
  EVERYDAY_COLORS,
  EVERYDAY_SEASONS,
  EVERYDAY_SHAPES,
  EVERYDAY_WEATHER,
  FEELING_ITEMS,
  formatTimeDigital,
  formatTimeEnglish,
  LIFE_BASICS_THEMES,
  MANNER_PHRASES,
  MATH_EQUATIONS,
  MONEY_ITEMS,
  MONTHS_OF_YEAR,
  NUMBER_CARDINALS,
  NUMBER_ORDINALS,
  OPPOSITE_PAIRS,
  POSITION_ITEMS,
  PUNCTUATION_MARKS,
  PUNCTUATION_SENTENCE_CHALLENGES,
  SENSE_ITEMS,
  SYMBOL_AND_CASE_ITEMS,
  TIME_OF_DAY_ITEMS,
  YEAR_EXAMPLES,
  type DateChallenge,
  type OppositePair,
  type PositionKey,
  type ShapeKey
} from "../../data/lifeBasicsCurriculum";
import { playSoftTone, speakEnglish } from "../../utils/speech";
import { AnalogClock } from "./AnalogClock";
import { ShapeSvg } from "./ShapeSvg";
import { PositionDiagramSvg } from "./PositionDiagramSvg";
import {
  ClassroomExplorePanel,
  FeelingsExplorePanel,
  MathMoneyExplorePanel,
  PositionsExplorePanel,
  PunctuationExplorePanel,
  renderDirectionArrow
} from "./LifeBasicsNewExplorePanels";

interface LifeBasicsStudioProps {
  user: StudentUser;
  onBackHome: () => void;
}

type ThemeTab = "explore" | "play";

interface QuizChoice {
  id: string;
  label: string;
  subLabel?: string;
  colorHex?: string;
  shapeKey?: ShapeKey;
  weatherId?: string;
  arrowDir?: string;
}

interface GenericQuizQuestion {
  id: string;
  kind: "choice" | "calendar_pick" | "clock_set";
  promptKr: string;
  hintKr?: string;
  speakText: string;
  displayText?: string;
  answerId: string;
  answerLabel: string;
  choices?: QuizChoice[];
  dateChallenge?: DateChallenge;
  clockHour?: number;
  clockMinute?: number;
  positionKey?: PositionKey;
  punctBlank?: { before: string; after?: string };
}

interface ResultItem {
  label: string;
  speakText: string;
  ok: boolean;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function renderThemeIcon(id: LifeBasicsThemeId, className = "w-5 h-5") {
  if (id === "everyday") return <Sun className={className} />;
  if (id === "feelings") return <Smile className={className} />;
  if (id === "opposites") return <ArrowLeftRight className={className} />;
  if (id === "numbers") return <Hash className={className} />;
  if (id === "positions") return <Compass className={className} />;
  if (id === "calendar") return <Calendar className={className} />;
  if (id === "clock") return <Clock className={className} />;
  if (id === "classroom") return <MessageCircle className={className} />;
  if (id === "punctuation") return <Type className={className} />;
  return <Calculator className={className} />;
}

function renderWeatherIcon(id: string, className = "w-8 h-8") {
  if (id === "sunny") return <Sun className={`${className} text-amber-500`} />;
  if (id === "cloudy") return <Cloud className={`${className} text-slate-500`} />;
  if (id === "rainy") return <CloudRain className={`${className} text-sky-600`} />;
  if (id === "snowy") return <CloudSnow className={`${className} text-sky-400`} />;
  if (id === "windy") return <Wind className={`${className} text-teal-600`} />;
  return <Thermometer className={`${className} text-amber-600`} />;
}

function normalizeClock(hour: number, minute: number): { hour: number; minute: number } {
  let totalMin = ((hour % 12) * 60 + minute) % 720;
  if (totalMin < 0) totalMin += 720;
  const hRaw = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return { hour: hRaw === 0 ? 12 : hRaw, minute: m };
}

export const LifeBasicsStudio: React.FC<LifeBasicsStudioProps> = ({
  user,
  onBackHome
}) => {
  const [progress, setProgress] = useState<StudentLifeBasicsProgress | null>(null);
  const [level, setLevel] = useState<1 | 2>(1);
  const [activeTheme, setActiveTheme] = useState<LifeBasicsThemeId | null>(null);
  const [tab, setTab] = useState<ThemeTab>("explore");

  // Explore sub-tabs
  const [numberExploreTab, setNumberExploreTab] = useState<"cardinal" | "ordinal">("cardinal");
  const [calendarExploreTab, setCalendarExploreTab] = useState<"days" | "months" | "years">("days");
  const [everydayExploreTab, setEverydayExploreTab] = useState<"colors" | "shapes" | "seasons" | "weather">("colors");
  const [exploreClock, setExploreClock] = useState<{ hour: number; minute: number }>({ hour: 3, minute: 30 });

  // Quiz state
  const [oppMemoryActive, setOppMemoryActive] = useState(false);
  const [oppMemoryPairs, setOppMemoryPairs] = useState<OppositePair[]>([]);
  const [questions, setQuestions] = useState<GenericQuizQuestion[]>([]);
  const [qIdx, setQIdx] = useState(0);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [pickedOk, setPickedOk] = useState<boolean | null>(null);
  const [setClock, setSetClock] = useState<{ hour: number; minute: number }>({ hour: 12, minute: 0 });
  const [results, setResults] = useState<ResultItem[]>([]);
  const [quizDone, setQuizDone] = useState(false);
  const [saving, setSaving] = useState(false);

  const autoTimerRef = useRef<number | null>(null);
  const clearTimer = () => {
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearTimer();
  }, []);

  const loadProgress = useCallback(async () => {
    try {
      const res = await fetch(`/api/life-basics/progress?userId=${encodeURIComponent(user.id)}`);
      if (!res.ok) return;
      const data = await res.json();
      if (data.ok && data.progress) {
        setProgress(data.progress as StudentLifeBasicsProgress);
      }
    } catch {
      // ignore network hiccup
    }
  }, [user.id]);

  useEffect(() => {
    void loadProgress();
  }, [loadProgress]);

  const filteredOpposites = useMemo(
    () => OPPOSITE_PAIRS.filter((p) => level === 2 || p.level === 1),
    [level]
  );

  const filteredCardinals = useMemo(
    () => NUMBER_CARDINALS.filter((n) => level === 2 || n.level === 1),
    [level]
  );

  const filteredOrdinals = useMemo(
    () => NUMBER_ORDINALS.filter((n) => level === 2 || n.level === 1),
    [level]
  );

  const filteredClockPresets = useMemo(
    () => CLOCK_PRESETS.filter((c) => level === 2 || c.level === 1),
    [level]
  );

  const buildQuestionsForTheme = useCallback(
    (themeId: LifeBasicsThemeId): GenericQuizQuestion[] => {
      if (themeId === "opposites") {
        const picked = shuffle(filteredOpposites).slice(0, 4);
        return picked.map((pair, idx) => {
          const askA = idx % 2 === 0;
          const promptWord = askA ? pair.a : pair.b;
          const answerWord = askA ? pair.b : pair.a;
          const distractors = shuffle(
            OPPOSITE_PAIRS.filter((p) => p.id !== pair.id)
          )
            .slice(0, 3)
            .map((p) => (askA ? p.b : p.a));
          return {
            id: `opp_${idx}_${pair.id}`,
            kind: "choice",
            promptKr: "반대되는 말을 골라 보세요",
            displayText: promptWord.word,
            hintKr: promptWord.meaningKr,
            speakText: promptWord.word,
            answerId: answerWord.word,
            answerLabel: `${answerWord.word} (${answerWord.meaningKr})`,
            choices: shuffle([answerWord, ...distractors]).map((w) => ({
              id: w.word,
              label: w.word,
              subLabel: w.meaningKr
            }))
          };
        });
      }

      if (themeId === "numbers") {
        const cardPool = filteredCardinals;
        const ordPool = filteredOrdinals;
        const cardQs: GenericQuizQuestion[] = shuffle(cardPool)
          .slice(0, 4)
          .map((item, idx) => {
            const dist = shuffle(cardPool.filter((n) => n.num !== item.num)).slice(0, 3);
            return {
              id: `num_c_${idx}_${item.num}`,
              kind: "choice",
              promptKr: "소리를 듣고 알맞은 숫자를 눌러 보세요",
              speakText: item.word,
              answerId: String(item.num),
              answerLabel: `${item.num} (${item.word})`,
              choices: shuffle([item, ...dist]).map((n) => ({
                id: String(n.num),
                label: n.shortLabel
              }))
            };
          });
        const ordQs: GenericQuizQuestion[] = shuffle(ordPool)
          .slice(0, 4)
          .map((item, idx) => {
            const dist = shuffle(ordPool.filter((n) => n.num !== item.num)).slice(0, 3);
            return {
              id: `num_o_${idx}_${item.num}`,
              kind: "choice",
              promptKr: `'${item.meaningKr}' 순서 표현을 골라 보세요`,
              speakText: item.word,
              answerId: String(item.num),
              answerLabel: `${item.shortLabel} (${item.word})`,
              choices: shuffle([item, ...dist]).map((n) => ({
                id: String(n.num),
                label: n.shortLabel,
                subLabel: n.word
              }))
            };
          });
        return shuffle([...cardQs, ...ordQs]);
      }

      if (themeId === "calendar") {
        const dateQs: GenericQuizQuestion[] = shuffle(DATE_CHALLENGES)
          .slice(0, 3)
          .map((dc, idx) => ({
            id: `cal_date_${idx}_${dc.id}`,
            kind: "calendar_pick",
            promptKr: `달력에서 '${dc.meaningKr}'을 찾아 눌러 보세요`,
            speakText: dc.spokenEn,
            answerId: String(dc.day),
            answerLabel: `${dc.spokenEn} (${dc.meaningKr})`,
            dateChallenge: dc
          }));

        const dayQs: GenericQuizQuestion[] = shuffle(DAYS_OF_WEEK)
          .slice(0, 2)
          .map((d, idx) => {
            const dist = shuffle(DAYS_OF_WEEK.filter((x) => x.name !== d.name)).slice(0, 3);
            return {
              id: `cal_day_${idx}_${d.name}`,
              kind: "choice",
              promptKr: "소리를 듣고 알맞은 요일을 골라 보세요",
              speakText: d.name,
              answerId: d.name,
              answerLabel: `${d.name} (${d.meaningKr})`,
              choices: shuffle([d, ...dist]).map((x) => ({
                id: x.name,
                label: x.meaningKr,
                subLabel: x.abbr
              }))
            };
          });

        const monthQs: GenericQuizQuestion[] = shuffle(MONTHS_OF_YEAR)
          .slice(0, 2)
          .map((m, idx) => {
            const dist = shuffle(MONTHS_OF_YEAR.filter((x) => x.num !== m.num)).slice(0, 3);
            return {
              id: `cal_mon_${idx}_${m.num}`,
              kind: "choice",
              promptKr: `'${m.meaningKr}'은 영어로 무엇일까요?`,
              speakText: m.name,
              answerId: m.name,
              answerLabel: `${m.name} (${m.meaningKr})`,
              choices: shuffle([m, ...dist]).map((x) => ({
                id: x.name,
                label: x.name
              }))
            };
          });

        const yearPick = shuffle(YEAR_EXAMPLES)[0];
        const yearDist = shuffle(YEAR_EXAMPLES.filter((y) => y.year !== yearPick.year)).slice(0, 3);
        const yearQ: GenericQuizQuestion = {
          id: `cal_year_${yearPick.year}`,
          kind: "choice",
          promptKr: "소리를 듣고 알맞은 연도를 눌러 보세요",
          speakText: yearPick.spokenEn,
          answerId: String(yearPick.year),
          answerLabel: `${yearPick.year} (${yearPick.spokenEn})`,
          choices: shuffle([yearPick, ...yearDist]).map((y) => ({
            id: String(y.year),
            label: String(y.year)
          }))
        };

        return shuffle([...dateQs, ...dayQs, ...monthQs, yearQ]);
      }

      if (themeId === "clock") {
        const readQs: GenericQuizQuestion[] = shuffle(filteredClockPresets)
          .slice(0, 3)
          .map((c, idx) => {
            const info = formatTimeEnglish(c.hour, c.minute);
            const dist = shuffle(
              CLOCK_PRESETS.filter((p) => p.hour !== c.hour || p.minute !== c.minute)
            ).slice(0, 3);
            return {
              id: `clk_read_${idx}_${c.hour}_${c.minute}`,
              kind: "choice",
              promptKr: "시계를 보고 알맞은 영어 시간을 골라 보세요",
              speakText: info.americanEn,
              clockHour: c.hour,
              clockMinute: c.minute,
              answerId: `${c.hour}:${c.minute}`,
              answerLabel: `${info.americanEn} (${info.meaningKr})`,
              choices: shuffle([c, ...dist]).map((p) => {
                const pi = formatTimeEnglish(p.hour, p.minute);
                return {
                  id: `${p.hour}:${p.minute}`,
                  label: pi.americanEn,
                  subLabel: level === 2 ? pi.classicEn : undefined
                };
              })
            };
          });

        const setQs: GenericQuizQuestion[] = shuffle(filteredClockPresets)
          .slice(0, 3)
          .map((c, idx) => {
            const info = formatTimeEnglish(c.hour, c.minute);
            return {
              id: `clk_set_${idx}_${c.hour}_${c.minute}`,
              kind: "clock_set",
              promptKr: "소리를 듣고 시계 바늘을 맞춰 보세요",
              hintKr: info.americanEn,
              speakText: info.americanEn,
              clockHour: c.hour,
              clockMinute: c.minute,
              answerId: `${c.hour}:${c.minute}`,
              answerLabel: `${formatTimeDigital(c.hour, c.minute)} (${info.americanEn})`
            };
          });

        return [...readQs, ...setQs];
      }

      if (themeId === "feelings") {
        const feelQs: GenericQuizQuestion[] = shuffle(FEELING_ITEMS)
          .slice(0, 4)
          .map((item, idx) => {
            const dist = shuffle(FEELING_ITEMS.filter((x) => x.id !== item.id)).slice(0, 3);
            return {
              id: `feel_${idx}_${item.id}`,
              kind: "choice",
              promptKr: item.situationKr,
              speakText: item.word,
              answerId: item.id,
              answerLabel: `${item.word} (${item.meaningKr})`,
              choices: shuffle([item, ...dist]).map((x) => ({
                id: x.id,
                label: x.word,
                subLabel: x.meaningKr
              }))
            };
          });
        const senseQs: GenericQuizQuestion[] = shuffle(SENSE_ITEMS)
          .slice(0, 2)
          .map((item, idx) => {
            const dist = shuffle(SENSE_ITEMS.filter((x) => x.id !== item.id)).slice(0, 3);
            return {
              id: `sense_${idx}_${item.id}`,
              kind: "choice",
              promptKr: `${item.bodyKr}(${item.bodyEn})로 하는 감각 동사는?`,
              speakText: item.exampleEn,
              answerId: item.id,
              answerLabel: `${item.verbEn} (${item.meaningKr})`,
              choices: shuffle([item, ...dist]).map((x) => ({
                id: x.id,
                label: x.verbEn,
                subLabel: x.meaningKr
              }))
            };
          });
        const bodyQs: GenericQuizQuestion[] = shuffle(BODY_PARTS)
          .slice(0, 2)
          .map((item, idx) => {
            const dist = shuffle(BODY_PARTS.filter((x) => x.id !== item.id)).slice(0, 3);
            return {
              id: `body_${idx}_${item.id}`,
              kind: "choice",
              promptKr: "소리를 듣고 알맞은 몸 부위를 골라 보세요",
              speakText: item.word,
              answerId: item.id,
              answerLabel: `${item.word} (${item.meaningKr})`,
              choices: shuffle([item, ...dist]).map((x) => ({
                id: x.id,
                label: x.meaningKr,
                subLabel: x.word
              }))
            };
          });
        return shuffle([...feelQs, ...senseQs, ...bodyQs]);
      }

      if (themeId === "positions") {
        const posQs: GenericQuizQuestion[] = shuffle(POSITION_ITEMS)
          .slice(0, 5)
          .map((item, idx) => {
            const dist = shuffle(POSITION_ITEMS.filter((x) => x.id !== item.id)).slice(0, 3);
            return {
              id: `pos_${idx}_${item.id}`,
              kind: "choice",
              promptKr: "그림을 보고 파란 공의 위치를 골라 보세요",
              speakText: item.exampleEn,
              positionKey: item.id,
              answerId: item.id,
              answerLabel: `${item.word} (${item.meaningKr})`,
              choices: shuffle([item, ...dist]).map((x) => ({
                id: x.id,
                label: x.word,
                subLabel: x.meaningKr
              }))
            };
          });
        const dirQs: GenericQuizQuestion[] = shuffle(DIRECTION_ITEMS)
          .slice(0, 3)
          .map((item, idx) => {
            const dist = shuffle(
              DIRECTION_ITEMS.filter((x) => x.id !== item.id && x.arrowDir !== item.arrowDir)
            ).slice(0, 3);
            return {
              id: `dir_${idx}_${item.id}`,
              kind: "choice",
              promptKr: "소리를 듣고 알맞은 방향을 눌러 보세요",
              speakText: item.word,
              answerId: item.id,
              answerLabel: `${item.word} (${item.meaningKr})`,
              choices: shuffle([item, ...dist]).map((x) => ({
                id: x.id,
                label: x.meaningKr,
                arrowDir: x.arrowDir
              }))
            };
          });
        return shuffle([...posQs, ...dirQs]);
      }

      if (themeId === "classroom") {
        const allPhrases = [...CLASSROOM_PHRASES, ...MANNER_PHRASES];
        return shuffle(allPhrases)
          .slice(0, 8)
          .map((item, idx) => {
            const dist = shuffle(allPhrases.filter((x) => x.id !== item.id)).slice(0, 3);
            return {
              id: `cls_${idx}_${item.id}`,
              kind: "choice",
              promptKr: item.situationKr,
              speakText: item.sentenceEn,
              answerId: item.id,
              answerLabel: item.sentenceEn,
              choices: shuffle([item, ...dist]).map((x) => ({
                id: x.id,
                label: x.sentenceEn
              }))
            };
          });
      }

      if (themeId === "punctuation") {
        const sentQs: GenericQuizQuestion[] = shuffle(PUNCTUATION_SENTENCE_CHALLENGES)
          .slice(0, 4)
          .map((sc, idx) => {
            const markOptions = [".", "?", "!", ",", "'"];
            const distSyms = shuffle(markOptions.filter((s) => s !== sc.answerSymbol)).slice(0, 3);
            const nameMap: Record<string, string> = {
              ".": "period",
              "?": "question mark",
              "!": "exclamation mark",
              ",": "comma",
              "'": "apostrophe"
            };
            return {
              id: `punc_s_${idx}_${sc.id}`,
              kind: "choice",
              promptKr: "빈칸에 들어갈 알맞은 문장 부호를 골라 보세요",
              hintKr: sc.meaningKr,
              speakText: sc.speakText,
              punctBlank: { before: sc.beforeBlank, after: sc.afterBlank },
              answerId: sc.answerSymbol,
              answerLabel: `${sc.answerSymbol} (${sc.answerNameEn})`,
              choices: shuffle([sc.answerSymbol, ...distSyms]).map((sym) => ({
                id: sym,
                label: sym,
                subLabel: nameMap[sym] || ""
              }))
            };
          });
        const allSymbols = [...PUNCTUATION_MARKS, ...SYMBOL_AND_CASE_ITEMS];
        const symQs: GenericQuizQuestion[] = shuffle(allSymbols)
          .slice(0, 4)
          .map((item, idx) => {
            const dist = shuffle(allSymbols.filter((x) => x.id !== item.id)).slice(0, 3);
            return {
              id: `punc_m_${idx}_${item.id}`,
              kind: "choice",
              promptKr: "이 기호의 영어 이름은 무엇일까요?",
              displayText: item.symbol,
              hintKr: item.meaningKr,
              speakText: item.nameEn,
              answerId: item.id,
              answerLabel: `${item.nameEn} (${item.meaningKr})`,
              choices: shuffle([item, ...dist]).map((x) => ({
                id: x.id,
                label: x.nameEn
              }))
            };
          });
        return shuffle([...sentQs, ...symQs]);
      }

      if (themeId === "math_money") {
        const eqQs: GenericQuizQuestion[] = shuffle(MATH_EQUATIONS)
          .slice(0, 4)
          .map((eq, idx) => {
            const dist = shuffle(MATH_EQUATIONS.filter((x) => x.id !== eq.id)).slice(0, 3);
            return {
              id: `mm_eq_${idx}_${eq.id}`,
              kind: "choice",
              promptKr: "소리를 듣고 알맞은 식이나 숫자를 눌러 보세요",
              speakText: eq.spokenEn,
              answerId: eq.id,
              answerLabel: `${eq.display} (${eq.spokenEn})`,
              choices: shuffle([eq, ...dist]).map((x) => ({
                id: x.id,
                label: x.display
              }))
            };
          });
        const coinPool = MONEY_ITEMS.filter((m) => m.kind === "coin");
        const pricePool = MONEY_ITEMS.filter((m) => m.kind === "price");
        const coinQs: GenericQuizQuestion[] = shuffle(coinPool)
          .slice(0, 2)
          .map((c, idx) => ({
            id: `mm_coin_${idx}_${c.id}`,
            kind: "choice",
            promptKr: "소리를 듣고 알맞은 동전 금액을 골라 보세요",
            speakText: c.spokenEn,
            answerId: c.id,
            answerLabel: `${c.display} (${c.spokenEn})`,
            choices: shuffle(coinPool).map((x) => ({
              id: x.id,
              label: x.display
            }))
          }));
        const priceQs: GenericQuizQuestion[] = shuffle(pricePool)
          .slice(0, 2)
          .map((p, idx) => ({
            id: `mm_price_${idx}_${p.id}`,
            kind: "choice",
            promptKr: "가격을 듣고 알맞은 가격표를 골라 보세요",
            speakText: p.spokenEn,
            answerId: p.id,
            answerLabel: `${p.display} (${p.spokenEn})`,
            choices: shuffle(pricePool).map((x) => ({
              id: x.id,
              label: x.display
            }))
          }));
        return shuffle([...eqQs, ...coinQs, ...priceQs]);
      }

      // everyday: colors + shapes + seasons + weather
      const weatherQs: GenericQuizQuestion[] = shuffle(EVERYDAY_WEATHER)
        .slice(0, 3)
        .map((w, idx) => {
          const dist = shuffle(EVERYDAY_WEATHER.filter((x) => x.id !== w.id)).slice(0, 3);
          return {
            id: `ev_wea_${idx}_${w.id}`,
            kind: "choice",
            promptKr: "날씨 문장을 듣고 알맞은 날씨를 눌러 보세요",
            speakText: w.exampleEn,
            answerId: w.id,
            answerLabel: `${w.word} (${w.meaningKr})`,
            choices: shuffle([w, ...dist]).map((x) => ({
              id: x.id,
              label: x.meaningKr,
              weatherId: x.id
            }))
          };
        });

      const comboColors = shuffle(EVERYDAY_COLORS.filter((c) => c.id !== "white")).slice(0, 3);
      const comboShapes = shuffle(EVERYDAY_SHAPES).slice(0, 3);
      const shapeQs: GenericQuizQuestion[] = comboShapes.map((sh, idx) => {
        const col = comboColors[idx % comboColors.length];
        const distShapes = shuffle(EVERYDAY_SHAPES.filter((x) => x.id !== sh.id)).slice(0, 2);
        const altCol = EVERYDAY_COLORS.find((c) => c.id !== col.id && c.id !== "white") || col;
        const choices: QuizChoice[] = shuffle([
          { id: `${col.id}_${sh.id}`, label: "", colorHex: col.hex, shapeKey: sh.id },
          { id: `${altCol.id}_${sh.id}`, label: "", colorHex: altCol.hex, shapeKey: sh.id },
          { id: `${col.id}_${distShapes[0].id}`, label: "", colorHex: col.hex, shapeKey: distShapes[0].id },
          { id: `${altCol.id}_${distShapes[1].id}`, label: "", colorHex: altCol.hex, shapeKey: distShapes[1].id }
        ]);
        return {
          id: `ev_sh_${idx}_${col.id}_${sh.id}`,
          kind: "choice",
          promptKr: "소리를 듣고 알맞은 색깔 모양을 눌러 보세요",
          speakText: `a ${col.word} ${sh.word}`,
          answerId: `${col.id}_${sh.id}`,
          answerLabel: `a ${col.word} ${sh.word} (${col.meaningKr} ${sh.meaningKr})`,
          choices
        };
      });

      const seasonQs: GenericQuizQuestion[] = shuffle(EVERYDAY_SEASONS)
        .slice(0, 2)
        .map((s, idx) => {
          const dist = shuffle(EVERYDAY_SEASONS.filter((x) => x.id !== s.id));
          return {
            id: `ev_sea_${idx}_${s.id}`,
            kind: "choice",
            promptKr: `'${s.meaningKr}' (${s.monthsKr})은 영어로 무엇일까요?`,
            speakText: s.word,
            answerId: s.id,
            answerLabel: `${s.word} (${s.meaningKr})`,
            choices: shuffle([s, ...dist]).map((x) => ({
              id: x.id,
              label: x.word,
              subLabel: x.monthsKr
            }))
          };
        });

      return shuffle([...weatherQs, ...shapeQs, ...seasonQs]);
    },
    [filteredOpposites, filteredCardinals, filteredOrdinals, filteredClockPresets, level]
  );

  const startPlay = (themeId: LifeBasicsThemeId) => {
    clearTimer();
    const qs = buildQuestionsForTheme(themeId);
    setQuestions(qs);
    setQIdx(0);
    setPickedId(null);
    setPickedOk(null);
    setSetClock({ hour: 12, minute: 0 });
    setResults([]);
    setQuizDone(false);
    setTab("play");
    if (themeId === "opposites") {
      setOppMemoryPairs(shuffle(filteredOpposites).slice(0, 4));
      setOppMemoryActive(true);
    } else {
      setOppMemoryActive(false);
    }
  };

  const currentQ = tab === "play" && !quizDone && !oppMemoryActive ? questions[qIdx] : null;

  useEffect(() => {
    if (!currentQ) return;
    setPickedId(null);
    setPickedOk(null);
    if (currentQ.kind === "clock_set") {
      setSetClock({ hour: 12, minute: 0 });
    }
    const id = window.setTimeout(() => {
      speakEnglish(currentQ.speakText, 0.82, 1.0);
    }, 180);
    return () => window.clearTimeout(id);
  }, [currentQ?.id]);

  const finishThemeQuiz = async (finalResults: ResultItem[]) => {
    setQuizDone(true);
    if (!activeTheme) return;
    setSaving(true);
    try {
      const correctCount = finalResults.filter((r) => r.ok).length;
      const res = await fetch("/api/life-basics/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          themeId: activeTheme,
          correctCount,
          totalCount: finalResults.length
        })
      });
      const data = await res.json();
      if (res.ok && data.ok && data.progress) {
        setProgress(data.progress as StudentLifeBasicsProgress);
      }
    } finally {
      setSaving(false);
    }
  };

  const advanceQuestion = (latestResults: ResultItem[]) => {
    clearTimer();
    if (qIdx + 1 < questions.length) {
      setQIdx((v) => v + 1);
      setPickedId(null);
      setPickedOk(null);
    } else {
      void finishThemeQuiz(latestResults);
    }
  };

  const handleSubmitAnswer = (choiceId: string) => {
    if (!currentQ || pickedId !== null) return;
    clearTimer();
    const ok = choiceId === currentQ.answerId;
    setPickedId(choiceId);
    setPickedOk(ok);
    const nextResults = [
      ...results,
      { label: currentQ.answerLabel, speakText: currentQ.speakText, ok }
    ];
    setResults(nextResults);

    if (ok) {
      playSoftTone(800, 0.14);
      autoTimerRef.current = window.setTimeout(() => {
        advanceQuestion(nextResults);
      }, 950);
    } else {
      playSoftTone(280, 0.16);
      window.setTimeout(() => speakEnglish(currentQ.speakText, 0.78, 1.0), 260);
      // Wrong answers wait for explicit Next button click
    }
  };

  // =========================================================================
  // HUB VIEW (10-UNIT SEQUENTIAL MASTERY ROADMAP)
  // =========================================================================
  const isUnitMastered = (id: LifeBasicsThemeId) => {
    const stat = progress?.theme_stats?.[id];
    return Boolean(stat?.mastered) || Number(stat?.best_score || 0) >= 80;
  };

  if (!activeTheme) {
    const masteredCount =
      progress?.mastered_theme_count ??
      LIFE_BASICS_THEMES.filter((t) => isUnitMastered(t.id)).length;
    const progressPct = Math.round((masteredCount / LIFE_BASICS_THEMES.length) * 100);
    const currentFocusId =
      progress?.current_theme_id ||
      LIFE_BASICS_THEMES.find((t) => !isUnitMastered(t.id))?.id ||
      LIFE_BASICS_THEMES[LIFE_BASICS_THEMES.length - 1].id;

    return (
      <div className="max-w-5xl mx-auto space-y-6 pb-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/85 hover:bg-white border border-[#e5dcc9] text-sm font-bold text-slate-700 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            홈으로
          </button>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-white/85 border border-[#e5dcc9]">
            <button
              type="button"
              onClick={() => setLevel(1)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                level === 1 ? "bg-sky-700 text-white" : "text-slate-600 hover:bg-[#fdfaf2]"
              }`}
            >
              기초
            </button>
            <button
              type="button"
              onClick={() => setLevel(2)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                level === 2 ? "bg-sky-700 text-white" : "text-slate-600 hover:bg-[#fdfaf2]"
              }`}
            >
              확장
            </button>
          </div>
        </div>

        <div className="card-clear-glass rounded-3xl p-6 sm:p-8 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                생활 기초 영어
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                각 단원 놀이 퀴즈를 80% 이상 통과하면 다음 단원이 열립니다.
              </p>
            </div>
            <div className="text-sm font-extrabold text-sky-900 tabular-nums">
              {masteredCount} / {LIFE_BASICS_THEMES.length} 단원 마스터
            </div>
          </div>

          <div className="h-2.5 rounded-full bg-slate-200/80 overflow-hidden">
            <div
              className="h-full rounded-full bg-sky-600 transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {LIFE_BASICS_THEMES.map((t, idx) => {
            const stat = progress?.theme_stats?.[t.id];
            const mastered = isUnitMastered(t.id);
            const prevMastered = idx === 0 || isUnitMastered(LIFE_BASICS_THEMES[idx - 1].id);
            const unlocked = idx === 0 || prevMastered || mastered;
            const isCurrent = unlocked && !mastered && t.id === currentFocusId;

            if (!unlocked) {
              return (
                <div
                  key={t.id}
                  className="bg-slate-100/70 border border-slate-200 rounded-3xl p-5 text-left flex flex-col justify-between gap-4 text-slate-400 select-none"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="w-11 h-11 rounded-2xl bg-slate-200/80 text-slate-400 flex items-center justify-center">
                        <Lock className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-bold tabular-nums">{t.unitNum}단원</span>
                    </div>
                    <div>
                      <h2 className="text-lg font-extrabold text-slate-500">{t.titleKr}</h2>
                      <div className="text-xs font-semibold text-slate-400 mt-0.5">{t.exampleEn}</div>
                    </div>
                  </div>
                  <div className="text-xs font-semibold text-slate-400">
                    이전 단원 마스터 후 열림
                  </div>
                </div>
              );
            }

            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setActiveTheme(t.id);
                  setTab("explore");
                  setQuizDone(false);
                  setOppMemoryActive(false);
                }}
                className={`rounded-3xl p-5 text-left shadow-xs hover:shadow-sm transition flex flex-col justify-between gap-4 cursor-pointer border ${
                  isCurrent
                    ? "bg-white border-sky-500 ring-2 ring-sky-200"
                    : "bg-white/92 hover:bg-white border-[#e5dcc9] hover:border-sky-400"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-11 h-11 rounded-2xl bg-sky-50 border border-sky-200 text-sky-800 flex items-center justify-center">
                      {renderThemeIcon(t.id, "w-5 h-5")}
                    </div>
                    {mastered ? (
                      <div className="inline-flex items-center gap-1 text-xs font-bold text-success-700 tabular-nums">
                        <Check className="w-4 h-4" />
                        {t.unitNum}단원 · {stat?.best_score || 0}%
                      </div>
                    ) : (
                      <span className="text-xs font-bold text-sky-800 tabular-nums">
                        {t.unitNum}단원
                      </span>
                    )}
                  </div>
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900">{t.titleKr}</h2>
                    <div className="text-xs font-bold text-sky-800 mt-0.5">{t.exampleEn}</div>
                    <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{t.descKr}</p>
                  </div>
                </div>
                <div className="inline-flex items-center gap-1 text-sm font-extrabold text-slate-800">
                  <span>{mastered ? "다시 놀기" : "시작하기"}</span>
                  <ArrowRight className="w-4 h-4" />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const activeMeta = LIFE_BASICS_THEMES.find((t) => t.id === activeTheme)!;

  return (
    <div className="max-w-4xl mx-auto space-y-5 pb-12">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            clearTimer();
            setActiveTheme(null);
            setQuizDone(false);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/85 hover:bg-white border border-[#e5dcc9] text-sm font-bold text-slate-700 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          테마 목록
        </button>

        <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
          {activeMeta.titleKr}
        </h2>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-white/85 border border-[#e5dcc9]">
          <button
            type="button"
            onClick={() => {
              clearTimer();
              setTab("explore");
              setQuizDone(false);
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold cursor-pointer ${
              tab === "explore" ? "bg-sky-700 text-white" : "text-slate-600 hover:bg-[#fdfaf2]"
            }`}
          >
            익히기
          </button>
          <button
            type="button"
            onClick={() => startPlay(activeTheme)}
            className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold cursor-pointer ${
              tab === "play" ? "bg-sky-700 text-white" : "text-slate-600 hover:bg-[#fdfaf2]"
            }`}
          >
            놀이 퀴즈
          </button>
        </div>
      </div>

      {/* =================================================================== */}
      {/* EXPLORE TAB                                                         */}
      {/* =================================================================== */}
      {tab === "explore" && (
        <div className="space-y-5">
          {activeTheme === "opposites" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredOpposites.map((pair) => (
                <div
                  key={pair.id}
                  className="bg-white/95 border border-[#e5dcc9] rounded-2xl p-4 flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => speakEnglish(pair.a.word, 0.82, 1.0)}
                    className="flex-1 text-left rounded-xl p-2.5 hover:bg-sky-50 transition cursor-pointer"
                  >
                    <div className="storybook-font text-2xl font-black text-slate-900">
                      {pair.a.word}
                    </div>
                    <div className="text-xs font-bold text-slate-600 mt-0.5">
                      {pair.a.meaningKr}
                    </div>
                  </button>
                  <ArrowLeftRight className="w-4 h-4 text-sky-600 shrink-0" />
                  <button
                    type="button"
                    onClick={() => speakEnglish(pair.b.word, 0.82, 1.0)}
                    className="flex-1 text-right rounded-xl p-2.5 hover:bg-sky-50 transition cursor-pointer"
                  >
                    <div className="storybook-font text-2xl font-black text-sky-900">
                      {pair.b.word}
                    </div>
                    <div className="text-xs font-bold text-slate-600 mt-0.5">
                      {pair.b.meaningKr}
                    </div>
                  </button>
                </div>
              ))}
            </div>
          )}

          {activeTheme === "numbers" && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setNumberExploreTab("cardinal")}
                  className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer ${
                    numberExploreTab === "cardinal"
                      ? "bg-sky-700 text-white"
                      : "bg-white/85 border border-[#e5dcc9] text-slate-700"
                  }`}
                >
                  기본 숫자
                </button>
                <button
                  type="button"
                  onClick={() => setNumberExploreTab("ordinal")}
                  className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer ${
                    numberExploreTab === "ordinal"
                      ? "bg-sky-700 text-white"
                      : "bg-white/85 border border-[#e5dcc9] text-slate-700"
                  }`}
                >
                  순서 숫자 (1st~31st)
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
                {(numberExploreTab === "cardinal" ? filteredCardinals : filteredOrdinals).map((item) => (
                  <button
                    key={`${numberExploreTab}_${item.num}`}
                    type="button"
                    onClick={() => speakEnglish(item.word, 0.82, 1.0)}
                    className="bg-white/95 hover:bg-sky-50 border border-[#e5dcc9] hover:border-sky-400 rounded-2xl p-3.5 text-center transition cursor-pointer"
                  >
                    <div className="text-2xl font-black text-sky-900 tabular-nums">
                      {item.shortLabel}
                    </div>
                    <div className="storybook-font text-sm font-bold text-slate-900 mt-1">
                      {item.word}
                    </div>
                    {item.hintKr && (
                      <div className="text-[11px] text-amber-800 mt-1">{item.hintKr}</div>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeTheme === "calendar" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { k: "days" as const, l: "요일 7일" },
                  { k: "months" as const, l: "12달" },
                  { k: "years" as const, l: "연도 · 날짜" }
                ].map((st) => (
                  <button
                    key={st.k}
                    type="button"
                    onClick={() => setCalendarExploreTab(st.k)}
                    className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer ${
                      calendarExploreTab === st.k
                        ? "bg-sky-700 text-white"
                        : "bg-white/85 border border-[#e5dcc9] text-slate-700"
                    }`}
                  >
                    {st.l}
                  </button>
                ))}
              </div>

              {calendarExploreTab === "days" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {DAYS_OF_WEEK.map((d) => (
                    <button
                      key={d.name}
                      type="button"
                      onClick={() => speakEnglish(d.name, 0.82, 1.0)}
                      className="bg-white/95 hover:bg-sky-50 border border-[#e5dcc9] rounded-2xl p-4 flex items-center justify-between gap-3 text-left cursor-pointer"
                    >
                      <div>
                        <div className="storybook-font text-xl font-black text-slate-900">
                          {d.name}
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          {d.meaningKr} · on {d.name}
                        </div>
                      </div>
                      <Volume2 className="w-4 h-4 text-sky-700 shrink-0" />
                    </button>
                  ))}
                </div>
              )}

              {calendarExploreTab === "months" && (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                  {MONTHS_OF_YEAR.map((m) => (
                    <button
                      key={m.name}
                      type="button"
                      onClick={() => speakEnglish(m.name, 0.82, 1.0)}
                      className="bg-white/95 hover:bg-sky-50 border border-[#e5dcc9] rounded-2xl p-3.5 text-left cursor-pointer"
                    >
                      <div className="text-xs font-bold text-sky-800">{m.num}월 · {m.seasonKr}</div>
                      <div className="storybook-font text-lg font-black text-slate-900 mt-0.5">
                        {m.name}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">in {m.name}</div>
                    </button>
                  ))}
                </div>
              )}

              {calendarExploreTab === "years" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {YEAR_EXAMPLES.map((y) => (
                      <button
                        key={y.year}
                        type="button"
                        onClick={() => speakEnglish(y.spokenEn, 0.82, 1.0)}
                        className="bg-white/95 hover:bg-sky-50 border border-[#e5dcc9] rounded-2xl p-4 text-left cursor-pointer"
                      >
                        <div className="text-xl font-black text-sky-900 tabular-nums">
                          {y.year}
                        </div>
                        <div className="storybook-font text-base font-bold text-slate-900 mt-0.5">
                          {y.spokenEn}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">{y.ruleKr}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTheme === "clock" && (() => {
            const info = formatTimeEnglish(exploreClock.hour, exploreClock.minute);
            return (
              <div className="space-y-5">
                <div className="bg-white/95 border border-[#e5dcc9] rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row items-center justify-center gap-8">
                  <AnalogClock hour={exploreClock.hour} minute={exploreClock.minute} size={220} />

                  <div className="space-y-4 text-center md:text-left">
                    <div className="text-4xl font-black text-slate-900 tabular-nums">
                      {formatTimeDigital(exploreClock.hour, exploreClock.minute)}
                    </div>
                    <div className="space-y-1">
                      <div className="storybook-font text-2xl font-black text-sky-900">
                        {info.americanEn}
                      </div>
                      <div className="text-sm text-slate-600">
                        {info.meaningKr} · {info.classicEn}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => speakEnglish(info.americanEn, 0.82, 1.0)}
                      className="px-5 py-2.5 rounded-2xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sm font-bold text-sky-900 inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" />
                      소리 듣기
                    </button>

                    <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setExploreClock((c) => normalizeClock(c.hour - 1, c.minute))}
                        className="px-3.5 py-2 rounded-xl bg-[#fdfaf2] border border-[#e5dcc9] text-xs font-bold text-slate-800 hover:bg-sky-50 cursor-pointer"
                      >
                        -1시간
                      </button>
                      <button
                        type="button"
                        onClick={() => setExploreClock((c) => normalizeClock(c.hour + 1, c.minute))}
                        className="px-3.5 py-2 rounded-xl bg-[#fdfaf2] border border-[#e5dcc9] text-xs font-bold text-slate-800 hover:bg-sky-50 cursor-pointer"
                      >
                        +1시간
                      </button>
                      <button
                        type="button"
                        onClick={() => setExploreClock((c) => normalizeClock(c.hour, c.minute - 15))}
                        className="px-3.5 py-2 rounded-xl bg-[#fdfaf2] border border-[#e5dcc9] text-xs font-bold text-slate-800 hover:bg-sky-50 cursor-pointer"
                      >
                        -15분
                      </button>
                      <button
                        type="button"
                        onClick={() => setExploreClock((c) => normalizeClock(c.hour, c.minute + 15))}
                        className="px-3.5 py-2 rounded-xl bg-[#fdfaf2] border border-[#e5dcc9] text-xs font-bold text-slate-800 hover:bg-sky-50 cursor-pointer"
                      >
                        +15분
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {TIME_OF_DAY_ITEMS.map((td) => (
                    <button
                      key={td.id}
                      type="button"
                      onClick={() => speakEnglish(td.exampleEn, 0.82, 1.0)}
                      className="bg-white/90 hover:bg-sky-50 border border-[#e5dcc9] rounded-2xl p-3 text-center cursor-pointer"
                    >
                      <div className="storybook-font text-base font-black text-slate-900">
                        {td.labelEn}
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">{td.meaningKr}</div>
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}

          {activeTheme === "everyday" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { k: "colors" as const, l: "색깔" },
                  { k: "shapes" as const, l: "모양" },
                  { k: "seasons" as const, l: "계절" },
                  { k: "weather" as const, l: "날씨" }
                ].map((st) => (
                  <button
                    key={st.k}
                    type="button"
                    onClick={() => setEverydayExploreTab(st.k)}
                    className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer ${
                      everydayExploreTab === st.k
                        ? "bg-sky-700 text-white"
                        : "bg-white/85 border border-[#e5dcc9] text-slate-700"
                    }`}
                  >
                    {st.l}
                  </button>
                ))}
              </div>

              {everydayExploreTab === "colors" && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {EVERYDAY_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => speakEnglish(c.word, 0.82, 1.0)}
                      className="bg-white/95 hover:bg-sky-50 border border-[#e5dcc9] rounded-2xl p-4 flex items-center gap-3 cursor-pointer"
                    >
                      <span
                        className="w-10 h-10 rounded-full shrink-0 border border-slate-300"
                        style={{ backgroundColor: c.hex }}
                      />
                      <div className="text-left">
                        <div className="storybook-font text-lg font-black text-slate-900">{c.word}</div>
                        <div className="text-xs text-slate-600">{c.meaningKr}</div>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {everydayExploreTab === "shapes" && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {EVERYDAY_SHAPES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => speakEnglish(s.word, 0.82, 1.0)}
                      className="bg-white/95 hover:bg-sky-50 border border-[#e5dcc9] rounded-2xl p-4 flex flex-col items-center gap-2 cursor-pointer"
                    >
                      <ShapeSvg shape={s.id} color="#0284c7" size={56} />
                      <div className="storybook-font text-lg font-black text-slate-900">{s.word}</div>
                      <div className="text-xs text-slate-600">{s.meaningKr}</div>
                    </button>
                  ))}
                </div>
              )}

              {everydayExploreTab === "seasons" && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {EVERYDAY_SEASONS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => speakEnglish(s.word, 0.82, 1.0)}
                      className="bg-white/95 hover:bg-sky-50 border border-[#e5dcc9] rounded-2xl p-5 text-center space-y-1 cursor-pointer"
                    >
                      <div className="storybook-font text-2xl font-black text-sky-900">{s.word}</div>
                      <div className="text-sm font-bold text-slate-800">{s.meaningKr}</div>
                      <div className="text-xs text-slate-500">{s.monthsKr}</div>
                    </button>
                  ))}
                </div>
              )}

              {everydayExploreTab === "weather" && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {EVERYDAY_WEATHER.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => speakEnglish(w.exampleEn, 0.82, 1.0)}
                      className="bg-white/95 hover:bg-sky-50 border border-[#e5dcc9] rounded-2xl p-4 flex flex-col items-center gap-2 cursor-pointer"
                    >
                      {renderWeatherIcon(w.id, "w-9 h-9")}
                      <div className="storybook-font text-lg font-black text-slate-900">{w.word}</div>
                      <div className="text-xs text-slate-600">{w.meaningKr}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTheme === "feelings" && <FeelingsExplorePanel />}
          {activeTheme === "positions" && <PositionsExplorePanel />}
          {activeTheme === "classroom" && <ClassroomExplorePanel />}
          {activeTheme === "punctuation" && <PunctuationExplorePanel />}
          {activeTheme === "math_money" && <MathMoneyExplorePanel />}

          <div className="pt-2 text-center">
            <button
              type="button"
              onClick={() => startPlay(activeTheme)}
              className="px-8 py-4 rounded-2xl btn-water-glass text-base font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              놀이 퀴즈 시작하기
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* PLAY TAB                                                            */}
      {/* =================================================================== */}
      {tab === "play" && oppMemoryActive && (
        <OppositeMemoryGame
          pairs={oppMemoryPairs}
          onComplete={(memResults) => {
            setResults(memResults);
            setOppMemoryActive(false);
            setQIdx(0);
          }}
        />
      )}

      {tab === "play" && !oppMemoryActive && quizDone && (() => {
        const correct = results.filter((r) => r.ok).length;
        const pct = Math.round((correct / Math.max(1, results.length)) * 100);
        const passed = pct >= 80;
        const curIdx = LIFE_BASICS_THEMES.findIndex((t) => t.id === activeTheme);
        const nextTheme = curIdx >= 0 && curIdx + 1 < LIFE_BASICS_THEMES.length ? LIFE_BASICS_THEMES[curIdx + 1] : null;
        const missed = results.filter((r) => !r.ok);
        return (
          <div className="bg-white/95 border border-[#e5dcc9] rounded-3xl p-7 sm:p-10 text-center space-y-6 shadow-sm">
            <img
              src="/assets/popo-3d.jpg"
              alt="포포"
              className="mx-auto w-24 h-24 rounded-full object-cover border-4 border-white shadow-md"
            />
            <div className="space-y-2">
              <div className={`text-sm font-extrabold ${passed ? "text-success-700" : "text-danger-700"}`}>
                {passed ? "마스터 통과" : "조금 더 연습해요"} · {correct} / {results.length} ({pct}%)
              </div>
              <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900 leading-snug">
                {passed && nextTheme
                  ? `다음 단원(${nextTheme.unitNum}단원 · ${nextTheme.titleKr})이 열렸어요.`
                  : passed && !nextTheme
                    ? "생활 기초 영어 10단원을 모두 마스터했어요."
                    : "80% 이상 맞히면 다음 단원이 열려요."}
              </h3>
              {saving && <p className="text-xs text-slate-500">기록을 저장하고 있어요...</p>}
            </div>

            {missed.length > 0 && (
              <div className="max-w-md mx-auto rounded-2xl bg-[#fdfaf2] border border-[#e5dcc9] p-4 space-y-2 text-left">
                <div className="text-xs font-bold text-slate-600">다시 들어볼 표현</div>
                <div className="flex flex-wrap gap-2">
                  {missed.map((m, i) => (
                    <button
                      key={`${m.label}_${i}`}
                      type="button"
                      onClick={() => speakEnglish(m.speakText, 0.8, 1.0)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#e5dcc9] text-xs font-bold text-slate-800 hover:bg-sky-50 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-sky-700" />
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3">
              {passed && nextTheme ? (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTheme(nextTheme.id);
                    setTab("explore");
                    setQuizDone(false);
                    setOppMemoryActive(false);
                  }}
                  className="px-7 py-3.5 rounded-2xl btn-water-glass text-base font-extrabold inline-flex items-center gap-2 cursor-pointer"
                >
                  {nextTheme.unitNum}단원으로 가기
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => startPlay(activeTheme)}
                  className="px-7 py-3.5 rounded-2xl btn-water-glass text-base font-extrabold inline-flex items-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  {passed ? "한 번 더 놀기" : "다시 도전하기"}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setActiveTheme(null);
                  setQuizDone(false);
                }}
                className="px-6 py-3.5 rounded-2xl bg-[#fdfaf2] hover:bg-slate-100 border border-[#d6ccb6] text-base font-bold text-slate-800 cursor-pointer"
              >
                단원 목록으로
              </button>
            </div>
          </div>
        );
      })()}

      {tab === "play" && !oppMemoryActive && !quizDone && currentQ && (
        <div className="bg-white/95 border border-[#e5dcc9] rounded-3xl p-6 sm:p-9 shadow-sm space-y-6 text-center">
          <div className="flex items-center justify-between text-xs font-bold text-slate-600">
            <span>{activeMeta.titleKr}</span>
            <span className="tabular-nums">
              {qIdx + 1} / {questions.length}
            </span>
          </div>

          <div className="space-y-3">
            <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              {currentQ.promptKr}
            </h3>

            {currentQ.displayText && (
              <div className="storybook-font text-5xl font-black text-sky-900">
                {currentQ.displayText}
              </div>
            )}
            {currentQ.hintKr && currentQ.kind !== "clock_set" && (
              <div className="text-sm font-semibold text-slate-600">{currentQ.hintKr}</div>
            )}

            {currentQ.punctBlank && (
              <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-[#fdfaf2] border border-[#e5dcc9] px-5 py-4 storybook-font text-2xl sm:text-3xl font-bold text-slate-900">
                <span>{currentQ.punctBlank.before}</span>
                <span className="inline-flex items-center justify-center min-w-[44px] h-11 px-2 rounded-xl border-2 border-dashed border-sky-400 bg-sky-50 text-sky-800">
                  {pickedId !== null ? currentQ.answerId : "?"}
                </span>
                {currentQ.punctBlank.after && <span>{currentQ.punctBlank.after}</span>}
              </div>
            )}

            {currentQ.positionKey && (
              <div className="flex justify-center py-1">
                <div className="rounded-2xl bg-[#fdfaf2] border border-[#e5dcc9] p-3">
                  <PositionDiagramSvg position={currentQ.positionKey} size={132} />
                </div>
              </div>
            )}

            {currentQ.kind === "choice" &&
              currentQ.clockHour !== undefined &&
              currentQ.clockMinute !== undefined && (
                <div className="flex justify-center py-2">
                  <AnalogClock hour={currentQ.clockHour} minute={currentQ.clockMinute} size={190} />
                </div>
              )}

            <button
              type="button"
              onClick={() => speakEnglish(currentQ.speakText, 0.8, 1.0)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sm font-bold text-sky-900 cursor-pointer"
            >
              <Volume2 className="w-4 h-4" />
              소리 듣기
            </button>
          </div>

          {/* Choice Grid */}
          {currentQ.kind === "choice" && currentQ.choices && (
            <div className="grid grid-cols-2 gap-3.5 max-w-xl mx-auto">
              {currentQ.choices.map((ch) => {
                const isTarget = ch.id === currentQ.answerId;
                const isPicked = pickedId === ch.id;
                let cls =
                  "bg-[#fdfaf2] border border-[#e5dcc9] text-slate-900 hover:bg-sky-50 hover:border-sky-300";
                if (pickedId !== null) {
                  if (isTarget) cls = "bg-success-50 border-2 border-success-600 text-success-900";
                  else if (isPicked) cls = "bg-danger-50 border-2 border-danger-500 text-danger-900";
                  else cls = "bg-slate-50 border border-slate-200 text-slate-400";
                }
                return (
                  <button
                    key={ch.id}
                    type="button"
                    disabled={pickedId !== null}
                    onClick={() => handleSubmitAnswer(ch.id)}
                    className={`rounded-2xl p-5 min-h-[96px] flex flex-col items-center justify-center gap-1.5 transition cursor-pointer ${cls}`}
                  >
                    {ch.shapeKey && ch.colorHex ? (
                      <ShapeSvg shape={ch.shapeKey} color={ch.colorHex} size={58} />
                    ) : ch.weatherId ? (
                      <>
                        {renderWeatherIcon(ch.weatherId, "w-9 h-9")}
                        <span className="text-base font-extrabold">{ch.label}</span>
                      </>
                    ) : ch.arrowDir ? (
                      <>
                        <div className="text-sky-800">
                          {renderDirectionArrow(ch.arrowDir, "w-8 h-8")}
                        </div>
                        <span className="text-base font-extrabold">{ch.label}</span>
                      </>
                    ) : (
                      <>
                        <span className="text-base sm:text-lg font-extrabold leading-snug">{ch.label}</span>
                        {ch.subLabel && (
                          <span className="text-xs font-semibold text-slate-600">{ch.subLabel}</span>
                        )}
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Mini Calendar Date Picker */}
          {currentQ.kind === "calendar_pick" && currentQ.dateChallenge && (
            <div className="max-w-md mx-auto rounded-2xl bg-[#fdfaf2] border border-[#e5dcc9] p-4 space-y-3">
              <div className="text-base font-extrabold text-sky-900">
                {currentQ.dateChallenge.monthName} ({currentQ.dateChallenge.monthKr})
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {Array.from({ length: currentQ.dateChallenge.maxDays }, (_, i) => {
                  const dayNum = i + 1;
                  const key = String(dayNum);
                  const isTarget = key === currentQ.answerId;
                  const isPicked = pickedId === key;
                  let cls = "bg-white border border-[#e5dcc9] text-slate-800 hover:bg-sky-100";
                  if (pickedId !== null) {
                    if (isTarget) cls = "bg-success-600 border-success-700 text-white";
                    else if (isPicked) cls = "bg-danger-500 border-danger-600 text-white";
                    else cls = "bg-white/60 border-slate-200 text-slate-400";
                  }
                  return (
                    <button
                      key={dayNum}
                      type="button"
                      disabled={pickedId !== null}
                      onClick={() => handleSubmitAnswer(key)}
                      className={`h-10 rounded-xl text-sm font-bold border transition cursor-pointer tabular-nums ${cls}`}
                    >
                      {dayNum}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Interactive Clock Setter */}
          {currentQ.kind === "clock_set" && (
            <div className="space-y-4">
              <div className="flex justify-center">
                <AnalogClock hour={setClock.hour} minute={setClock.minute} size={210} />
              </div>
              <div className="text-2xl font-black text-slate-900 tabular-nums">
                {formatTimeDigital(setClock.hour, setClock.minute)}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={pickedId !== null}
                  onClick={() => setSetClock((c) => normalizeClock(c.hour - 1, c.minute))}
                  className="px-4 py-2 rounded-xl bg-[#fdfaf2] border border-[#e5dcc9] text-sm font-bold hover:bg-sky-50 cursor-pointer"
                >
                  -1시간
                </button>
                <button
                  type="button"
                  disabled={pickedId !== null}
                  onClick={() => setSetClock((c) => normalizeClock(c.hour + 1, c.minute))}
                  className="px-4 py-2 rounded-xl bg-[#fdfaf2] border border-[#e5dcc9] text-sm font-bold hover:bg-sky-50 cursor-pointer"
                >
                  +1시간
                </button>
                <button
                  type="button"
                  disabled={pickedId !== null}
                  onClick={() => setSetClock((c) => normalizeClock(c.hour, c.minute - 15))}
                  className="px-4 py-2 rounded-xl bg-[#fdfaf2] border border-[#e5dcc9] text-sm font-bold hover:bg-sky-50 cursor-pointer"
                >
                  -15분
                </button>
                <button
                  type="button"
                  disabled={pickedId !== null}
                  onClick={() => setSetClock((c) => normalizeClock(c.hour, c.minute + 15))}
                  className="px-4 py-2 rounded-xl bg-[#fdfaf2] border border-[#e5dcc9] text-sm font-bold hover:bg-sky-50 cursor-pointer"
                >
                  +15분
                </button>
              </div>
              {pickedId === null && (
                <button
                  type="button"
                  onClick={() => handleSubmitAnswer(`${setClock.hour}:${setClock.minute}`)}
                  className="px-8 py-3.5 rounded-2xl btn-water-glass text-base font-extrabold cursor-pointer"
                >
                  이 시간으로 확인
                </button>
              )}
            </div>
          )}

          {/* Wrong-answer explicit confirmation + Next button */}
          {pickedId !== null && pickedOk === false && (
            <div className="pt-3 border-t border-[#e5dcc9] space-y-3">
              <div className="text-sm sm:text-base font-bold text-danger-800">
                정답: {currentQ.answerLabel}
              </div>
              <button
                type="button"
                onClick={() => advanceQuestion(results)}
                className="px-8 py-3 rounded-2xl btn-water-glass text-base font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                다음
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// =============================================================================
// OPPOSITE PAIRS MEMORY FLIP GAME (Match big <-> small)
// =============================================================================
interface OppositeMemoryGameProps {
  pairs: OppositePair[];
  onComplete: (results: ResultItem[]) => void;
}

const OppositeMemoryGame: React.FC<OppositeMemoryGameProps> = ({
  pairs,
  onComplete
}) => {
  const deck = useMemo(() => {
    const cards: Array<{
      cardId: string;
      pairId: string;
      word: string;
      meaningKr: string;
    }> = [];
    for (const p of pairs) {
      cards.push({ cardId: `${p.id}_a`, pairId: p.id, word: p.a.word, meaningKr: p.a.meaningKr });
      cards.push({ cardId: `${p.id}_b`, pairId: p.id, word: p.b.word, meaningKr: p.b.meaningKr });
    }
    return shuffle(cards);
  }, [pairs]);

  const [flipped, setFlipped] = useState<string[]>([]);
  const [matched, setMatched] = useState<string[]>([]);
  const [mismatch, setMismatch] = useState<string[]>([]);
  const [missedPairs, setMissedPairs] = useState<string[]>([]);
  const [locked, setLocked] = useState(false);

  const allDone = pairs.length > 0 && matched.length === pairs.length;

  const handleFlip = (card: typeof deck[number]) => {
    if (locked || matched.includes(card.pairId) || flipped.includes(card.cardId)) return;
    speakEnglish(card.word, 0.82, 1.0);
    const next = [...flipped, card.cardId];
    setFlipped(next);
    if (next.length < 2) return;

    const first = deck.find((c) => c.cardId === next[0]);
    if (!first) return;
    setLocked(true);

    if (first.pairId === card.pairId && first.cardId !== card.cardId) {
      playSoftTone(820, 0.14);
      window.setTimeout(() => {
        setMatched((prev) => [...prev, card.pairId]);
        setFlipped([]);
        setLocked(false);
      }, 420);
    } else {
      playSoftTone(280, 0.14);
      setMismatch([first.cardId, card.cardId]);
      setMissedPairs((prev) => Array.from(new Set([...prev, first.pairId, card.pairId])));
      window.setTimeout(() => {
        setMismatch([]);
        setFlipped([]);
        setLocked(false);
      }, 900);
    }
  };

  return (
    <div className="bg-white/95 border border-[#e5dcc9] rounded-3xl p-5 sm:p-8 shadow-sm space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            카드 뒤집어 반대말 찾기
          </h3>
          <p className="text-sm text-slate-600 mt-1">
            서로 반대되는 영어 단어 카드 2장을 찾아 보세요
          </p>
        </div>
        <span className="text-sm font-bold text-slate-600 tabular-nums">
          {matched.length} / {pairs.length} 쌍
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {deck.map((card) => {
          const isMatched = matched.includes(card.pairId);
          const isFace = isMatched || flipped.includes(card.cardId) || mismatch.includes(card.cardId);
          const isWrong = mismatch.includes(card.cardId);
          let cls = "bg-sky-50 border-2 border-sky-200 hover:border-sky-400 cursor-pointer";
          if (isMatched) cls = "bg-success-50 border-2 border-success-500 text-success-900";
          else if (isWrong) cls = "bg-danger-50 border-2 border-danger-400 text-danger-900";
          else if (isFace) cls = "bg-white border-2 border-sky-500 text-slate-900";

          return (
            <button
              key={card.cardId}
              type="button"
              disabled={locked || isMatched}
              onClick={() => handleFlip(card)}
              className={`min-h-[110px] rounded-2xl p-3 flex flex-col items-center justify-center gap-1 transition ${cls}`}
            >
              {!isFace ? (
                <Droplets className="w-7 h-7 text-sky-600/80" />
              ) : (
                <>
                  <span className="storybook-font text-2xl font-black">{card.word}</span>
                  <span className="text-xs font-semibold text-slate-600">{card.meaningKr}</span>
                </>
              )}
            </button>
          );
        })}
      </div>

      {allDone && (
        <div className="pt-3 border-t border-[#e5dcc9] flex flex-wrap items-center justify-between gap-3">
          <span className="text-base font-extrabold text-success-800">
            반대말 카드를 모두 찾았어요.
          </span>
          <button
            type="button"
            onClick={() => {
              const missSet = new Set(missedPairs);
              onComplete(
                pairs.map((p) => ({
                  label: `${p.a.word} / ${p.b.word}`,
                  speakText: `${p.a.word}, ${p.b.word}`,
                  ok: !missSet.has(p.id)
                }))
              );
            }}
            className="px-7 py-3 rounded-2xl btn-water-glass text-base font-extrabold inline-flex items-center gap-2 cursor-pointer"
          >
            반대말 고르기 시작
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
