import type { LifeBasicsThemeId } from "../types";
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
  MANNER_PHRASES,
  MATH_EQUATIONS,
  MATH_SYMBOL_ITEMS,
  MONEY_ITEMS,
  MONTHS_OF_YEAR,
  NUMBER_CARDINALS,
  NUMBER_ORDINALS,
  OPPOSITE_PAIRS,
  PHONE_EXAMPLES,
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
} from "./lifeBasicsCurriculum";

export interface LifeBasicsItemMastery {
  box: number; // 0 = learning/missed, 1 = seen/partial, 2 = mastered, 3 = strong review
  seen: number;
  correct: number;
  wrong: number;
  last_date: string | null;
}

export type LifeBasicsMicroKind =
  | "color"
  | "shape"
  | "season"
  | "weather"
  | "feeling"
  | "sense"
  | "body"
  | "opposite"
  | "number_cardinal"
  | "number_ordinal"
  | "position"
  | "direction"
  | "day"
  | "month"
  | "date_challenge"
  | "year"
  | "time_of_day"
  | "clock_preset"
  | "classroom"
  | "manner"
  | "punct_mark"
  | "punct_symbol"
  | "punct_sentence"
  | "math_symbol"
  | "math_equation"
  | "money"
  | "phone";

export interface LifeBasicsMicroItem {
  id: string;
  themeId: LifeBasicsThemeId;
  kind: LifeBasicsMicroKind;
  titleEn: string;
  meaningKr: string;
  speakText: string;
  subTextEn?: string;
  hintKr?: string;
  colorHex?: string;
  colorLight?: boolean;
  shapeKey?: ShapeKey;
  weatherId?: string;
  positionKey?: PositionKey;
  arrowDir?: "left" | "right" | "up" | "down" | "turn_left" | "turn_right";
  oppositePair?: OppositePair;
  dateChallenge?: DateChallenge;
  clockHour?: number;
  clockMinute?: number;
  symbolDisplay?: string;
  punctBlank?: {
    before: string;
    after?: string;
    answerSymbol: string;
    answerNameEn: string;
  };
}

// --- Helper lookups ---
function colorItem(id: string): LifeBasicsMicroItem {
  const c = EVERYDAY_COLORS.find((x) => x.id === id);
  if (!c) throw new Error(`Missing color item: ${id}`);
  return {
    id: `ev_color_${c.id}`,
    themeId: "everyday",
    kind: "color",
    titleEn: c.word,
    meaningKr: c.meaningKr,
    speakText: c.word,
    colorHex: c.hex,
    colorLight: c.light
  };
}

function shapeItem(id: ShapeKey): LifeBasicsMicroItem {
  const s = EVERYDAY_SHAPES.find((x) => x.id === id);
  if (!s) throw new Error(`Missing shape item: ${id}`);
  return {
    id: `ev_shape_${s.id}`,
    themeId: "everyday",
    kind: "shape",
    titleEn: s.word,
    meaningKr: s.meaningKr,
    speakText: s.word,
    subTextEn: s.exampleEn,
    shapeKey: s.id
  };
}

function seasonItem(id: "spring" | "summer" | "fall" | "winter"): LifeBasicsMicroItem {
  const s = EVERYDAY_SEASONS.find((x) => x.id === id);
  if (!s) throw new Error(`Missing season item: ${id}`);
  return {
    id: `ev_season_${s.id}`,
    themeId: "everyday",
    kind: "season",
    titleEn: s.word,
    meaningKr: `${s.meaningKr} (${s.monthsKr})`,
    speakText: s.word,
    subTextEn: s.exampleEn
  };
}

function weatherItem(
  id: "sunny" | "cloudy" | "rainy" | "snowy" | "windy" | "hot" | "cold" | "warm"
): LifeBasicsMicroItem {
  const w = EVERYDAY_WEATHER.find((x) => x.id === id);
  if (!w) throw new Error(`Missing weather item: ${id}`);
  return {
    id: `ev_weather_${w.id}`,
    themeId: "everyday",
    kind: "weather",
    titleEn: w.word,
    meaningKr: w.meaningKr,
    speakText: w.word,
    subTextEn: w.exampleEn,
    weatherId: w.id
  };
}

function feelingItem(id: string): LifeBasicsMicroItem {
  const f = FEELING_ITEMS.find((x) => x.id === id);
  if (!f) throw new Error(`Missing feeling item: ${id}`);
  return {
    id: `fl_${f.id}`,
    themeId: "feelings",
    kind: "feeling",
    titleEn: f.word,
    meaningKr: f.meaningKr,
    speakText: f.word,
    subTextEn: f.exampleEn,
    hintKr: f.situationKr
  };
}

function senseItem(id: string): LifeBasicsMicroItem {
  const s = SENSE_ITEMS.find((x) => x.id === id);
  if (!s) throw new Error(`Missing sense item: ${id}`);
  return {
    id: `sn_${s.id}`,
    themeId: "feelings",
    kind: "sense",
    titleEn: s.verbEn,
    meaningKr: `${s.meaningKr} (${s.bodyKr})`,
    speakText: s.exampleEn,
    subTextEn: s.exampleEn,
    hintKr: `${s.bodyEn} (${s.bodyKr})`
  };
}

function bodyItem(id: string): LifeBasicsMicroItem {
  const b = BODY_PARTS.find((x) => x.id === id);
  if (!b) throw new Error(`Missing body item: ${id}`);
  return {
    id: `bd_${b.id}`,
    themeId: "feelings",
    kind: "body",
    titleEn: b.word,
    meaningKr: b.meaningKr,
    speakText: b.word
  };
}

function posItem(id: PositionKey): LifeBasicsMicroItem {
  const p = POSITION_ITEMS.find((x) => x.id === id);
  if (!p) throw new Error(`Missing position item: ${id}`);
  return {
    id: `pos_${p.id}`,
    themeId: "positions",
    kind: "position",
    titleEn: p.word,
    meaningKr: p.meaningKr,
    speakText: p.exampleEn,
    subTextEn: p.exampleEn,
    positionKey: p.id
  };
}

function dirItem(id: string): LifeBasicsMicroItem {
  const d = DIRECTION_ITEMS.find((x) => x.id === id);
  if (!d) throw new Error(`Missing direction item: ${id}`);
  return {
    id: `dir_${d.id}`,
    themeId: "positions",
    kind: "direction",
    titleEn: d.word,
    meaningKr: d.meaningKr,
    speakText: d.word,
    subTextEn: d.exampleEn,
    arrowDir: d.arrowDir
  };
}

function classroomItem(id: string): LifeBasicsMicroItem {
  const c = CLASSROOM_PHRASES.find((x) => x.id === id);
  if (!c) throw new Error(`Missing classroom item: ${id}`);
  return {
    id: `cls_${c.id}`,
    themeId: "classroom",
    kind: "classroom",
    titleEn: c.sentenceEn,
    meaningKr: c.meaningKr,
    speakText: c.sentenceEn,
    hintKr: c.situationKr
  };
}

function mannerItem(id: string): LifeBasicsMicroItem {
  const m = MANNER_PHRASES.find((x) => x.id === id);
  if (!m) throw new Error(`Missing manner item: ${id}`);
  return {
    id: `mnr_${m.id}`,
    themeId: "classroom",
    kind: "manner",
    titleEn: m.sentenceEn,
    meaningKr: m.meaningKr,
    speakText: m.sentenceEn,
    hintKr: m.situationKr
  };
}

function punctMarkItem(id: string): LifeBasicsMicroItem {
  const p = PUNCTUATION_MARKS.find((x) => x.id === id);
  if (!p) throw new Error(`Missing punct mark item: ${id}`);
  return {
    id: `pm_${p.id}`,
    themeId: "punctuation",
    kind: "punct_mark",
    titleEn: p.nameEn,
    meaningKr: p.meaningKr,
    speakText: p.nameEn,
    subTextEn: p.exampleEn,
    hintKr: p.usageKr,
    symbolDisplay: p.symbol
  };
}

function punctSentenceItem(id: string): LifeBasicsMicroItem {
  const ps = PUNCTUATION_SENTENCE_CHALLENGES.find((x) => x.id === id);
  if (!ps) throw new Error(`Missing punct sentence item: ${id}`);
  return {
    id: `ps_${ps.id}`,
    themeId: "punctuation",
    kind: "punct_sentence",
    titleEn: ps.speakText,
    meaningKr: `${ps.answerSymbol} (${ps.answerNameEn})`,
    speakText: ps.speakText,
    hintKr: ps.meaningKr,
    symbolDisplay: ps.answerSymbol,
    punctBlank: {
      before: ps.beforeBlank,
      after: ps.afterBlank,
      answerSymbol: ps.answerSymbol,
      answerNameEn: ps.answerNameEn
    }
  };
}

function buildRawMicroItems(): LifeBasicsMicroItem[] {
  const items: LifeBasicsMicroItem[] = [];

  // Unit 1: everyday — explicitly interleaved bite-sized chunks (2 colors + 1 shape, then seasons/weather)
  items.push(
    // Chunk 1: red, blue, circle
    colorItem("red"),
    colorItem("blue"),
    shapeItem("circle"),
    // Chunk 2: yellow, green, square
    colorItem("yellow"),
    colorItem("green"),
    shapeItem("square"),
    // Chunk 3: orange, pink, triangle
    colorItem("orange"),
    colorItem("pink"),
    shapeItem("triangle"),
    // Chunk 4: black, white, star
    colorItem("black"),
    colorItem("white"),
    shapeItem("star"),
    // Chunk 5: brown, gray, heart
    colorItem("brown"),
    colorItem("gray"),
    shapeItem("heart"),
    // Chunk 6: navy, rectangle, oval, diamond
    colorItem("navy"),
    shapeItem("rectangle"),
    shapeItem("oval"),
    shapeItem("diamond"),
    // Chunk 7: spring, summer, sunny, hot
    seasonItem("spring"),
    seasonItem("summer"),
    weatherItem("sunny"),
    weatherItem("hot"),
    // Chunk 8: fall, winter, rainy, snowy
    seasonItem("fall"),
    seasonItem("winter"),
    weatherItem("rainy"),
    weatherItem("snowy"),
    // Chunk 9: cloudy, windy, warm, cold
    weatherItem("cloudy"),
    weatherItem("windy"),
    weatherItem("warm"),
    weatherItem("cold")
  );

  // Unit 2: feelings — interleave 2 feelings + 1 sense for first 5 chunks, then remaining feelings + body parts
  const feelingIds = FEELING_ITEMS.map((x) => x.id);
  const senseIds = SENSE_ITEMS.map((x) => x.id);
  for (let i = 0; i < 5; i += 1) {
    items.push(feelingItem(feelingIds[i * 2]));
    items.push(feelingItem(feelingIds[i * 2 + 1]));
    items.push(senseItem(senseIds[i]));
  }
  for (let i = 10; i < feelingIds.length; i += 1) {
    items.push(feelingItem(feelingIds[i]));
  }
  for (const b of BODY_PARTS) {
    items.push(bodyItem(b.id));
  }

  // Unit 3: opposites — Level 1 then Level 2
  const sortedOpposites = [
    ...OPPOSITE_PAIRS.filter((p) => p.level === 1),
    ...OPPOSITE_PAIRS.filter((p) => p.level === 2)
  ];
  for (const pair of sortedOpposites) {
    items.push({
      id: `opp_${pair.id}`,
      themeId: "opposites",
      kind: "opposite",
      titleEn: `${pair.a.word} ↔ ${pair.b.word}`,
      meaningKr: `${pair.a.meaningKr} ↔ ${pair.b.meaningKr}`,
      speakText: `${pair.a.word}. ${pair.b.word}.`,
      subTextEn: pair.a.exampleEn,
      oppositePair: pair
    });
  }

  // Unit 4: numbers — interleaved cardinals & ordinals
  const pushCardinal = (num: number) => {
    const n = NUMBER_CARDINALS.find((x) => x.num === num);
    if (!n) return;
    items.push({
      id: `num_c_${n.num}`,
      themeId: "numbers",
      kind: "number_cardinal",
      titleEn: n.word,
      meaningKr: n.meaningKr,
      speakText: n.word,
      hintKr: n.hintKr,
      symbolDisplay: n.shortLabel
    });
  };
  const pushOrdinal = (num: number) => {
    const n = NUMBER_ORDINALS.find((x) => x.num === num);
    if (!n) return;
    items.push({
      id: `num_o_${n.num}`,
      themeId: "numbers",
      kind: "number_ordinal",
      titleEn: n.word,
      meaningKr: n.meaningKr,
      speakText: n.word,
      hintKr: n.hintKr,
      symbolDisplay: n.shortLabel
    });
  };
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) pushCardinal(n);
  for (const n of [1, 2, 3, 4, 5]) pushOrdinal(n);
  for (const n of [11, 12, 13, 14, 15, 16, 17, 18, 19, 20]) pushCardinal(n);
  for (const n of [6, 7, 8, 9, 10]) pushOrdinal(n);
  for (const n of [30, 40, 50, 60, 70, 80, 90, 100]) pushCardinal(n);
  for (const n of [11, 12, 20, 21, 22, 23, 30, 31]) pushOrdinal(n);

  // Unit 5: positions — interleaved positions & directions
  items.push(
    posItem("in"),
    posItem("on"),
    posItem("under"),
    dirItem("left"),
    dirItem("right"),
    posItem("next_to"),
    posItem("behind"),
    posItem("in_front_of"),
    posItem("between"),
    dirItem("straight"),
    dirItem("turn_left"),
    dirItem("turn_right"),
    dirItem("north"),
    dirItem("south"),
    dirItem("east"),
    dirItem("west")
  );

  // Unit 6: calendar — days -> months -> date challenges -> years
  for (const d of DAYS_OF_WEEK) {
    items.push({
      id: `day_${d.num}`,
      themeId: "calendar",
      kind: "day",
      titleEn: d.name,
      meaningKr: d.meaningKr,
      speakText: d.name,
      subTextEn: d.exampleEn,
      symbolDisplay: d.abbr
    });
  }
  for (const m of MONTHS_OF_YEAR) {
    items.push({
      id: `mon_${m.num}`,
      themeId: "calendar",
      kind: "month",
      titleEn: m.name,
      meaningKr: `${m.meaningKr} (${m.seasonKr})`,
      speakText: m.name,
      symbolDisplay: m.abbr
    });
  }
  for (const dc of DATE_CHALLENGES) {
    items.push({
      id: `dt_${dc.id}`,
      themeId: "calendar",
      kind: "date_challenge",
      titleEn: dc.spokenEn,
      meaningKr: dc.meaningKr,
      speakText: dc.spokenEn,
      symbolDisplay: `${dc.monthNum}/${dc.day}`,
      dateChallenge: dc
    });
  }
  for (const yr of YEAR_EXAMPLES) {
    items.push({
      id: `yr_${yr.year}`,
      themeId: "calendar",
      kind: "year",
      titleEn: yr.spokenEn,
      meaningKr: `${yr.year}년`,
      speakText: yr.spokenEn,
      hintKr: yr.ruleKr,
      symbolDisplay: String(yr.year)
    });
  }

  // Unit 7: clock — time of day -> :00 -> :30 -> :15/:45
  for (const t of TIME_OF_DAY_ITEMS) {
    items.push({
      id: `tod_${t.id}`,
      themeId: "clock",
      kind: "time_of_day",
      titleEn: t.labelEn,
      meaningKr: t.meaningKr,
      speakText: t.exampleEn,
      subTextEn: t.exampleEn
    });
  }
  const orderedClockPresets = [
    ...CLOCK_PRESETS.filter((p) => p.level === 1 && p.minute === 0),
    ...CLOCK_PRESETS.filter((p) => p.level === 1 && p.minute === 30),
    ...CLOCK_PRESETS.filter((p) => p.level === 2)
  ];
  for (const cp of orderedClockPresets) {
    const info = formatTimeEnglish(cp.hour, cp.minute);
    const dig = formatTimeDigital(cp.hour, cp.minute);
    items.push({
      id: `clk_${cp.hour}_${String(cp.minute).padStart(2, "0")}`,
      themeId: "clock",
      kind: "clock_preset",
      titleEn: info.americanEn,
      meaningKr: `${info.meaningKr} (${dig})`,
      speakText: info.americanEn,
      hintKr: info.classicEn,
      clockHour: cp.hour,
      clockMinute: cp.minute,
      symbolDisplay: dig
    });
  }

  // Unit 8: classroom — interleave 2 classroom phrases + 1 manner phrase
  let ci = 0;
  let mi = 0;
  while (ci < CLASSROOM_PHRASES.length || mi < MANNER_PHRASES.length) {
    if (ci < CLASSROOM_PHRASES.length) items.push(classroomItem(CLASSROOM_PHRASES[ci++].id));
    if (ci < CLASSROOM_PHRASES.length) items.push(classroomItem(CLASSROOM_PHRASES[ci++].id));
    if (mi < MANNER_PHRASES.length) items.push(mannerItem(MANNER_PHRASES[mi++].id));
  }

  // Unit 9: punctuation — core marks (. ? !) -> first 3 matching sentences -> remaining marks -> remaining sentences -> symbols
  items.push(
    punctMarkItem("period"),
    punctMarkItem("question"),
    punctMarkItem("exclamation"),
    punctSentenceItem("ps_1"),
    punctSentenceItem("ps_2"),
    punctSentenceItem("ps_3")
  );
  const coreMarkIds = new Set(["period", "question", "exclamation"]);
  for (const pm of PUNCTUATION_MARKS) {
    if (!coreMarkIds.has(pm.id)) items.push(punctMarkItem(pm.id));
  }
  const corePsIds = new Set(["ps_1", "ps_2", "ps_3"]);
  for (const ps of PUNCTUATION_SENTENCE_CHALLENGES) {
    if (!corePsIds.has(ps.id)) items.push(punctSentenceItem(ps.id));
  }
  for (const sy of SYMBOL_AND_CASE_ITEMS) {
    items.push({
      id: `sym_${sy.id}`,
      themeId: "punctuation",
      kind: "punct_symbol",
      titleEn: sy.nameEn,
      meaningKr: sy.meaningKr,
      speakText: sy.nameEn,
      hintKr: sy.usageKr,
      symbolDisplay: sy.symbol
    });
  }

  // Unit 10: math_money — math symbols -> equations -> money (coins then prices) -> phones
  for (const ms of MATH_SYMBOL_ITEMS) {
    items.push({
      id: `ms_${ms.id}`,
      themeId: "math_money",
      kind: "math_symbol",
      titleEn: ms.nameEn,
      meaningKr: ms.meaningKr,
      speakText: ms.nameEn,
      symbolDisplay: ms.symbol
    });
  }
  for (const eq of MATH_EQUATIONS) {
    items.push({
      id: `meq_${eq.id}`,
      themeId: "math_money",
      kind: "math_equation",
      titleEn: eq.spokenEn,
      meaningKr: eq.meaningKr,
      speakText: eq.spokenEn,
      symbolDisplay: eq.display
    });
  }
  const orderedMoney = [
    ...MONEY_ITEMS.filter((m) => m.kind === "coin"),
    ...MONEY_ITEMS.filter((m) => m.kind === "price")
  ];
  for (const m of orderedMoney) {
    items.push({
      id: `mny_${m.id}`,
      themeId: "math_money",
      kind: "money",
      titleEn: m.spokenEn,
      meaningKr: m.meaningKr,
      speakText: m.spokenEn,
      symbolDisplay: m.display
    });
  }
  for (const ph of PHONE_EXAMPLES) {
    items.push({
      id: `phn_${ph.id}`,
      themeId: "math_money",
      kind: "phone",
      titleEn: ph.spokenEn,
      meaningKr: ph.display,
      speakText: ph.spokenEn,
      hintKr: ph.noteKr,
      symbolDisplay: ph.display
    });
  }

  // Dedupe guard (all prefixes are distinct; guarantees strict uniqueness)
  const seenIds = new Set<string>();
  return items.filter((item) => {
    if (seenIds.has(item.id)) return false;
    seenIds.add(item.id);
    return true;
  });
}

export const LIFE_BASICS_MICRO_ITEMS: LifeBasicsMicroItem[] = buildRawMicroItems();

export interface MicroLessonSelection {
  lessonItems: LifeBasicsMicroItem[];
  coreItems: LifeBasicsMicroItem[];
  activeItems: LifeBasicsMicroItem[];
  newItems: LifeBasicsMicroItem[];
  reviewItems: LifeBasicsMicroItem[];
  masteredCount: number;
  totalCount: number;
}

export function selectNextMicroLessonItems(
  itemMastery: Record<string, LifeBasicsItemMastery> | undefined,
  todayKst: string,
  allItems: LifeBasicsMicroItem[] = LIFE_BASICS_MICRO_ITEMS
): MicroLessonSelection {
  const mastery = itemMastery || {};
  const indexMap = new Map<string, number>();
  allItems.forEach((it, idx) => indexMap.set(it.id, idx));

  const masteredList: LifeBasicsMicroItem[] = [];
  const activePool: LifeBasicsMicroItem[] = [];
  const unseenPool: LifeBasicsMicroItem[] = [];

  for (const item of allItems) {
    const m = mastery[item.id];
    const seen = Math.max(0, Number(m?.seen) || 0);
    const box = Math.max(0, Math.min(3, Number(m?.box) || 0));
    if (box >= 2) {
      masteredList.push(item);
    } else if (seen > 0) {
      activePool.push(item);
    } else {
      unseenPool.push(item);
    }
  }

  // Sort active unmastered items: box 0 (missed/needs help) first, then curriculum order
  activePool.sort((a, b) => {
    const boxA = Math.max(0, Number(mastery[a.id]?.box) || 0);
    const boxB = Math.max(0, Number(mastery[b.id]?.box) || 0);
    if (boxA !== boxB) return boxA - boxB;
    return (indexMap.get(a.id) ?? 0) - (indexMap.get(b.id) ?? 0);
  });

  const activeItems = activePool.slice(0, 3);
  const newLimit = Math.max(0, 3 - activeItems.length);
  const newItems = unseenPool.slice(0, newLimit);
  const coreItems = [...activeItems, ...newItems];

  const sortByOldestReview = (a: LifeBasicsMicroItem, b: LifeBasicsMicroItem) => {
    const lastA = mastery[a.id]?.last_date || "";
    const lastB = mastery[b.id]?.last_date || "";
    const notTodayA = lastA !== todayKst ? 0 : 1;
    const notTodayB = lastB !== todayKst ? 0 : 1;
    if (notTodayA !== notTodayB) return notTodayA - notTodayB;
    if (lastA !== lastB) return lastA < lastB ? -1 : 1;
    const boxA = Number(mastery[a.id]?.box) || 0;
    const boxB = Number(mastery[b.id]?.box) || 0;
    if (boxA !== boxB) return boxA - boxB;
    return (indexMap.get(a.id) ?? 0) - (indexMap.get(b.id) ?? 0);
  };

  let reviewItems: LifeBasicsMicroItem[] = [];
  if (coreItems.length === 0) {
    // Entire curriculum mastered: serve 4 oldest review items
    reviewItems = [...masteredList].sort(sortByOldestReview).slice(0, 4);
  } else if (masteredList.length >= 3) {
    const coreIds = new Set(coreItems.map((it) => it.id));
    const candidates = masteredList.filter((it) => !coreIds.has(it.id)).sort(sortByOldestReview);
    if (candidates.length > 0) {
      reviewItems = [candidates[0]];
    }
  }

  return {
    lessonItems: [...coreItems, ...reviewItems],
    coreItems,
    activeItems,
    newItems,
    reviewItems,
    masteredCount: masteredList.length,
    totalCount: allItems.length
  };
}
