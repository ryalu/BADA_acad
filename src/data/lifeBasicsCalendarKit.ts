import {
  CLASSROOM_PHRASES,
  CLOCK_PRESETS,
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
  POSITION_ITEMS,
  PUNCTUATION_MARKS,
  PUNCTUATION_SENTENCE_CHALLENGES,
  SENSE_ITEMS,
  TIME_OF_DAY_ITEMS,
  type PositionKey,
  type ShapeKey
} from "./lifeBasicsCurriculum";

export interface CalendarKitCard {
  id: string;
  en: string;
  kr: string;
  speakText: string;
  subEn?: string;
  colorHex?: string;
  colorLight?: boolean;
  shapeKey?: ShapeKey;
  weatherId?: string;
  positionKey?: PositionKey;
  arrowDir?: "left" | "right" | "up" | "down" | "turn_left" | "turn_right";
  symbol?: string;
  oppositeEn?: string;
  oppositeKr?: string;
  clockHour?: number;
  clockMinute?: number;
}

export interface CalendarKitSection {
  titleKr: string;
  cards: CalendarKitCard[];
}

export interface CalendarMonthKit {
  monthNum: number;
  titleKr: string;
  titleEn: string;
  subtitleKr: string;
  dailyRoutineEn: string;
  dailyRoutineKr: string;
  velcroTipKr: string;
  sentenceFrame?: {
    labelKr: string;
    slots: string[];
  };
  specialCutout?: "clock_hands" | "position_tokens";
  sections: CalendarKitSection[];
}

const CORE_DATE_ORDINALS = [1, 2, 3, 5, 10, 15, 20, 25, 31];
const CORE_DATE_LABELS: Record<number, { en: string; speak: string; kr: string }> = {
  1: { en: "1st", speak: "first", kr: "1일" },
  2: { en: "2nd", speak: "second", kr: "2일" },
  3: { en: "3rd", speak: "third", kr: "3일" },
  5: { en: "5th", speak: "fifth", kr: "5일" },
  10: { en: "10th", speak: "tenth", kr: "10일" },
  15: { en: "15th", speak: "fifteenth", kr: "15일" },
  20: { en: "20th", speak: "twentieth", kr: "20일" },
  25: { en: "25th", speak: "twenty-fifth", kr: "25일" },
  31: { en: "31st", speak: "thirty-first", kr: "31일" }
};

const CORE_CLOCK_INDICES = [
  { hour: 1, minute: 0 },
  { hour: 3, minute: 0 },
  { hour: 7, minute: 0 },
  { hour: 12, minute: 0 },
  { hour: 2, minute: 30 },
  { hour: 6, minute: 30 },
  { hour: 3, minute: 15 },
  { hour: 7, minute: 45 }
];

export const LIFE_BASICS_CALENDAR_MONTHS: CalendarMonthKit[] = [
  {
    monthNum: 1,
    titleKr: "요일 · 12달 · 날짜",
    titleEn: "Days, Months & Dates",
    subtitleKr: "매일 아침 오늘의 요일과 날짜 카드를 직접 갈아 끼워 보세요",
    dailyRoutineEn: "Today is Monday, May third!",
    dailyRoutineKr: "오늘은 5월 3일 월요일이에요!",
    velcroTipKr: "상단 '오늘의 문장' 빈칸 3개와 아래 카드 칸에 벨크로(찍찍이)를 붙이면 매일 10초 날짜 루틴이 됩니다.",
    sentenceFrame: {
      labelKr: "오늘의 날짜 만들기",
      slots: ["Today is", "요일 카드", "달 카드", "날짜 카드"]
    },
    sections: [
      {
        titleKr: "일주일 (Days of the Week)",
        cards: DAYS_OF_WEEK.map((d) => ({
          id: `m1_day_${d.num}`,
          en: d.name,
          subEn: d.abbr,
          kr: d.meaningKr,
          speakText: d.name
        }))
      },
      {
        titleKr: "12달 (Months of the Year)",
        cards: MONTHS_OF_YEAR.map((m) => ({
          id: `m1_mon_${m.num}`,
          en: m.name,
          subEn: m.abbr,
          kr: m.meaningKr,
          speakText: m.name
        }))
      },
      {
        titleKr: "대표 날짜 서수 (Key Dates)",
        cards: CORE_DATE_ORDINALS.map((n) => ({
          id: `m1_date_${n}`,
          en: CORE_DATE_LABELS[n].en,
          subEn: CORE_DATE_LABELS[n].speak,
          kr: CORE_DATE_LABELS[n].kr,
          speakText: CORE_DATE_LABELS[n].speak
        }))
      }
    ]
  },
  {
    monthNum: 2,
    titleKr: "기분 · 몸 상태",
    titleEn: "Feelings & States",
    subtitleKr: "오늘 내 기분과 컨디션 단어를 골라 문장을 완성해 보세요",
    dailyRoutineEn: "How are you today? I feel excited!",
    dailyRoutineKr: "오늘 기분이 어때요? 신나요!",
    velcroTipKr: "등원·아침마다 'I feel ___.' 칸에 아이의 기분 카드를 붙이고 함께 소리 내어 읽어 주세요.",
    sentenceFrame: {
      labelKr: "오늘 내 기분 말하기",
      slots: ["Today I feel", "기분 카드"]
    },
    sections: [
      {
        titleKr: "기분과 몸 상태 (12 Feelings & States)",
        cards: FEELING_ITEMS.map((f) => ({
          id: `m2_feel_${f.id}`,
          en: f.word,
          subEn: f.exampleEn,
          kr: f.meaningKr,
          speakText: f.word
        }))
      }
    ]
  },
  {
    monthNum: 3,
    titleKr: "색깔 · 모양",
    titleEn: "Colors & Shapes",
    subtitleKr: "색깔 카드와 모양 카드를 2장 조합해 물건을 설명해 보세요",
    dailyRoutineEn: "It is a blue circle!",
    dailyRoutineKr: "파란색 동그라미예요!",
    velcroTipKr: "색깔 카드 1장과 모양 카드 1장을 상단 빈칸에 붙여 다양한 조합(a red star, a yellow square)을 만들어 보세요.",
    sentenceFrame: {
      labelKr: "색깔 + 모양 조합하기",
      slots: ["It is a", "색깔 카드", "모양 카드"]
    },
    sections: [
      {
        titleKr: "색깔 (11 Colors)",
        cards: EVERYDAY_COLORS.map((c) => ({
          id: `m3_color_${c.id}`,
          en: c.word,
          kr: c.meaningKr,
          speakText: c.word,
          colorHex: c.hex,
          colorLight: c.light
        }))
      },
      {
        titleKr: "모양 (8 Shapes)",
        cards: EVERYDAY_SHAPES.map((s) => ({
          id: `m3_shape_${s.id}`,
          en: s.word,
          kr: s.meaningKr,
          speakText: s.word,
          shapeKey: s.id
        }))
      }
    ]
  },
  {
    monthNum: 4,
    titleKr: "계절 · 오늘의 날씨",
    titleEn: "Seasons & Weather",
    subtitleKr: "창밖을 보고 오늘 날씨와 계절 카드를 직접 붙여 보세요",
    dailyRoutineEn: "How is the weather? It is sunny and warm!",
    dailyRoutineKr: "날씨가 어때요? 맑고 따뜻해요!",
    velcroTipKr: "현관이나 창문 옆 벽에 걸어 두고 등원 전 오늘 날씨를 바꿔 끼우는 루틴으로 활용해 보세요.",
    sentenceFrame: {
      labelKr: "오늘 날씨와 계절 말하기",
      slots: ["It is", "날씨 카드", "in", "계절 카드"]
    },
    sections: [
      {
        titleKr: "4계절 (Seasons)",
        cards: EVERYDAY_SEASONS.map((s) => ({
          id: `m4_season_${s.id}`,
          en: s.word,
          subEn: s.monthsKr,
          kr: s.meaningKr,
          speakText: s.word
        }))
      },
      {
        titleKr: "날씨와 기온 (Weather)",
        cards: EVERYDAY_WEATHER.map((w) => ({
          id: `m4_weather_${w.id}`,
          en: w.word,
          kr: w.meaningKr,
          speakText: w.word,
          weatherId: w.id
        }))
      }
    ]
  },
  {
    monthNum: 5,
    titleKr: "몸 부위 · 오감",
    titleEn: "Body Parts & Five Senses",
    subtitleKr: "내 몸을 가리키며 보고 듣고 냄새 맡는 표현을 익혀요",
    dailyRoutineEn: "I hear with my ears!",
    dailyRoutineKr: "나는 귀로 들어요!",
    velcroTipKr: "오감 동사 카드와 몸 부위 카드를 짝지어 'I see with my eyes!'처럼 문장을 완성해 보세요.",
    sentenceFrame: {
      labelKr: "몸 부위 소개하기",
      slots: ["This is", "몸 부위 카드", "."]
    },
    sections: [
      {
        titleKr: "다섯 가지 감각 (Five Senses)",
        cards: SENSE_ITEMS.map((s) => ({
          id: `m5_sense_${s.id}`,
          en: s.verbEn,
          subEn: s.exampleEn,
          kr: `${s.meaningKr} (${s.bodyKr})`,
          speakText: s.exampleEn
        }))
      },
      {
        titleKr: "몸 부위 (10 Body Parts · 단수 + 관사)",
        cards: [
          { id: "m5_body_head", en: "a head", kr: "머리", speakText: "a head" },
          { id: "m5_body_eye", en: "an eye", kr: "눈", speakText: "an eye" },
          { id: "m5_body_nose", en: "a nose", kr: "코", speakText: "a nose" },
          { id: "m5_body_mouth", en: "a mouth", kr: "입", speakText: "a mouth" },
          { id: "m5_body_ear", en: "an ear", kr: "귀", speakText: "an ear" },
          { id: "m5_body_hand", en: "a hand", kr: "손", speakText: "a hand" },
          { id: "m5_body_arm", en: "an arm", kr: "팔", speakText: "an arm" },
          { id: "m5_body_leg", en: "a leg", kr: "다리", speakText: "a leg" },
          { id: "m5_body_knee", en: "a knee", kr: "무릎", speakText: "a knee" },
          { id: "m5_body_foot", en: "a foot", kr: "발", speakText: "a foot" }
        ]
      }
    ]
  },
  {
    monthNum: 6,
    titleKr: "반대말 짝꿍 ①",
    titleEn: "Opposites Part 1",
    subtitleKr: "핵심 기초 반대말 15쌍을 좌우로 짝지어 보세요",
    dailyRoutineEn: "Big and small! Hot and cold!",
    dailyRoutineKr: "크다와 작다! 뜨겁다와 차갑다!",
    velcroTipKr: "왼쪽 단어는 달력판에 그대로 두고, 오른쪽 반대말 카드를 아이가 직접 찾아 붙여 짝을 완성합니다.",
    sections: [
      {
        titleKr: "기초 반대말 15쌍 (Core Opposites)",
        cards: OPPOSITE_PAIRS.filter((p) => p.level === 1).map((p) => ({
          id: `m6_opp_${p.id}`,
          en: p.a.word,
          kr: p.a.meaningKr,
          oppositeEn: p.b.word,
          oppositeKr: p.b.meaningKr,
          speakText: `${p.a.word}. ${p.b.word}.`
        }))
      }
    ]
  },
  {
    monthNum: 7,
    titleKr: "숫자 · 순서",
    titleEn: "Numbers & Ordinals",
    subtitleKr: "기본 숫자 1~100과 순서를 나타내는 1st~10th를 익혀요",
    dailyRoutineEn: "One, two, three! First, second, third!",
    dailyRoutineKr: "하나, 둘, 셋! 첫 번째, 두 번째, 세 번째!",
    velcroTipKr: "10씩 건너뛰는 숫자(20, 30, 40...)와 1st~10th 순서 카드를 뒤섞어 순서대로 배열해 보세요.",
    sections: [
      {
        titleKr: "기초 숫자 1~10",
        cards: NUMBER_CARDINALS.filter((n) => n.num <= 10).map((n) => ({
          id: `m7_c_${n.num}`,
          en: n.word,
          symbol: n.shortLabel,
          kr: n.meaningKr,
          speakText: n.word
        }))
      },
      {
        titleKr: "큰 숫자 15~100 대표",
        cards: NUMBER_CARDINALS.filter((n) =>
          [11, 12, 13, 15, 20, 30, 40, 50, 100].includes(n.num)
        ).map((n) => ({
          id: `m7_c_${n.num}`,
          en: n.word,
          symbol: n.shortLabel,
          kr: n.meaningKr,
          speakText: n.word
        }))
      },
      {
        titleKr: "순서 숫자 1st~10th (Ordinals)",
        cards: NUMBER_ORDINALS.filter((n) => n.num <= 10).map((n) => ({
          id: `m7_o_${n.num}`,
          en: n.word,
          symbol: n.shortLabel,
          kr: n.meaningKr,
          speakText: n.word
        }))
      }
    ]
  },
  {
    monthNum: 8,
    titleKr: "시계 읽기 · 하루 일과",
    titleEn: "Telling Time & Day Parts",
    subtitleKr: "오려 만든 시계 바늘을 직접 돌리며 시간을 영어로 말해요",
    dailyRoutineEn: "It is three thirty! Good afternoon!",
    dailyRoutineKr: "3시 30분이에요! 좋은 오후예요!",
    velcroTipKr: "카드 시트의 시계 바늘 2개를 할핀(또는 자석)으로 중앙에 고정하면 직접 돌리는 연습 시계가 됩니다.",
    sentenceFrame: {
      labelKr: "지금 시각 말하기",
      slots: ["It is", "시 카드", "분 카드", "· Good", "시간대 카드"]
    },
    specialCutout: "clock_hands",
    sections: [
      {
        titleKr: "핵심 시각 8가지 (Core Times)",
        cards: CORE_CLOCK_INDICES.map(({ hour, minute }) => {
          const found = CLOCK_PRESETS.find((p) => p.hour === hour && p.minute === minute);
          const h = found ? found.hour : hour;
          const m = found ? found.minute : minute;
          const info = formatTimeEnglish(h, m);
          const dig = formatTimeDigital(h, m);
          const spokenPhrase = info.americanEn.replace(/^It's\s+/i, "").replace(/\.$/, "");
          return {
            id: `m8_clk_${h}_${String(m).padStart(2, "0")}`,
            en: spokenPhrase,
            subEn: dig,
            kr: info.meaningKr,
            speakText: info.americanEn,
            clockHour: h,
            clockMinute: m
          };
        })
      },
      {
        titleKr: "하루 시간대 (Time of Day)",
        cards: TIME_OF_DAY_ITEMS.map((t) => ({
          id: `m8_tod_${t.id}`,
          en: t.labelEn,
          subEn: t.exampleEn,
          kr: t.meaningKr,
          speakText: t.exampleEn
        }))
      }
    ]
  },
  {
    monthNum: 9,
    titleKr: "위치 · 방향 말하기",
    titleEn: "Positions & Directions",
    subtitleKr: "포포 마커를 직접 옮겨 놓으며 위치 전치사와 방향을 익혀요",
    dailyRoutineEn: "The ball is under the box! Turn left!",
    dailyRoutineKr: "공이 상자 아래에 있어요! 왼쪽으로 도세요!",
    velcroTipKr: "카드 시트의 포포/공 마커를 오려 'Put Popo on/under/behind the box!' 지시에 맞춰 옮겨 보세요.",
    sentenceFrame: {
      labelKr: "위치 지시하기",
      slots: ["Put Popo", "위치 카드", "the box!"]
    },
    specialCutout: "position_tokens",
    sections: [
      {
        titleKr: "위치 전치사 (7 Positions)",
        cards: POSITION_ITEMS.map((p) => ({
          id: `m9_pos_${p.id}`,
          en: p.word,
          subEn: p.exampleEn,
          kr: p.meaningKr,
          speakText: p.exampleEn,
          positionKey: p.id
        }))
      },
      {
        titleKr: "방향 말하기 (Directions)",
        cards: DIRECTION_ITEMS.map((d) => ({
          id: `m9_dir_${d.id}`,
          en: d.word,
          kr: d.meaningKr,
          speakText: d.word,
          arrowDir: d.arrowDir
        }))
      }
    ]
  },
  {
    monthNum: 10,
    titleKr: "교실 영어 · 기본 예절",
    titleEn: "Classroom English & Manners",
    subtitleKr: "수업 중 실제로 쓰는 질문과 예절 표현을 벽에서 찾아 말해요",
    dailyRoutineEn: "Can you say that again? Excuse me!",
    dailyRoutineKr: "다시 한번 말해 주실 수 있나요? 실례합니다!",
    velcroTipKr: "칠판 옆이나 책상 앞 벽에 걸어 두고 질문·부탁할 때 손으로 가리키며 영어로 말해 보게 하세요.",
    sections: [
      {
        titleKr: "자주 쓰는 교실 영어 (Classroom Phrases)",
        cards: CLASSROOM_PHRASES.map((c) => ({
          id: `m10_cls_${c.id}`,
          en: c.sentenceEn,
          kr: c.meaningKr,
          speakText: c.sentenceEn
        }))
      },
      {
        titleKr: "기본 예절 인사 (Manners)",
        cards: MANNER_PHRASES.map((m) => ({
          id: `m10_mnr_${m.id}`,
          en: m.sentenceEn,
          kr: m.meaningKr,
          speakText: m.sentenceEn
        }))
      }
    ]
  },
  {
    monthNum: 11,
    titleKr: "반대말 ② · 문장 부호",
    titleEn: "Opposites 2 & Punctuation",
    subtitleKr: "확장 반대말 8쌍과 원서 속 문장 부호 이름을 마스터해요",
    dailyRoutineEn: "What is your name? Question mark!",
    dailyRoutineKr: "이름이 무엇인가요? 물음표!",
    velcroTipKr: "문장 끝 빈칸 옆에 벨크로를 붙여 두고 마침표(.), 물음표(?), 느낌표(!) 카드를 직접 골라 붙이세요.",
    sections: [
      {
        titleKr: "확장 반대말 8쌍 (Extended Opposites)",
        cards: OPPOSITE_PAIRS.filter((p) => p.level === 2)
          .slice(0, 8)
          .map((p) => ({
            id: `m11_opp_${p.id}`,
            en: p.a.word,
            kr: p.a.meaningKr,
            oppositeEn: p.b.word,
            oppositeKr: p.b.meaningKr,
            speakText: `${p.a.word}. ${p.b.word}.`
          }))
      },
      {
        titleKr: "문장 부호 (Punctuation Marks)",
        cards: PUNCTUATION_MARKS.map((pm) => ({
          id: `m11_pm_${pm.id}`,
          en: pm.nameEn,
          symbol: pm.symbol,
          kr: pm.meaningKr,
          speakText: pm.nameEn
        }))
      },
      {
        titleKr: "문장 부호 도장 붙이기 (8 Sentences)",
        cards: PUNCTUATION_SENTENCE_CHALLENGES.map((ps) => ({
          id: `m11_ps_${ps.id}`,
          en: ps.afterBlank ? `${ps.beforeBlank} ___ ${ps.afterBlank}` : `${ps.beforeBlank} ___`,
          subEn: ps.answerSymbol,
          kr: "",
          speakText: ps.speakText
        }))
      }
    ]
  },
  {
    monthNum: 12,
    titleKr: "산수 기호 · 돈 · 실전 숫자",
    titleEn: "Math, Money & Real Numbers",
    subtitleKr: "더하기·빼기 수식과 동전·가격·전화번호를 영어로 읽어요",
    dailyRoutineEn: "Two plus three equals five! One dollar fifty!",
    dailyRoutineKr: "2 더하기 3은 5! 1달러 50센트!",
    velcroTipKr: "동전·가격표 카드를 오려 마트 역할놀이를 하며 물건 가격을 영어로 말해 보세요.",
    sections: [
      {
        titleKr: "산수 기호 (Math Symbols)",
        cards: MATH_SYMBOL_ITEMS.map((ms) => ({
          id: `m12_ms_${ms.id}`,
          en: ms.nameEn,
          symbol: ms.symbol,
          kr: ms.meaningKr,
          speakText: ms.nameEn
        }))
      },
      {
        titleKr: "수식 · 소수 · 분수 읽기 (Equations)",
        cards: MATH_EQUATIONS.slice(0, 6).map((eq) => ({
          id: `m12_eq_${eq.id}`,
          en: eq.spokenEn,
          symbol: eq.display,
          kr: eq.meaningKr,
          speakText: eq.spokenEn
        }))
      },
      {
        titleKr: "미국 동전과 가격 (Money)",
        cards: MONEY_ITEMS.map((m) => {
          let label = m.spokenEn;
          if (m.id === "p_150") label = "one dollar\nfifty";
          else if (m.id === "p_225") label = "two dollars\ntwenty-five";
          else if (m.id === "p_1099") label = "ten dollars\nninety-nine";
          return {
            id: `m12_mny_${m.id}`,
            en: label,
            symbol: m.display,
            kr: m.meaningKr,
            speakText: m.spokenEn
          };
        })
      },
      {
        titleKr: "전화번호 숫자 읽기 (0=oh ~ 9)",
        cards: [
          { id: "m12_phn_0", symbol: "0", en: "oh", kr: "0 (오우)", speakText: "oh" },
          { id: "m12_phn_1", symbol: "1", en: "one", kr: "1", speakText: "one" },
          { id: "m12_phn_2", symbol: "2", en: "two", kr: "2", speakText: "two" },
          { id: "m12_phn_3", symbol: "3", en: "three", kr: "3", speakText: "three" },
          { id: "m12_phn_4", symbol: "4", en: "four", kr: "4", speakText: "four" },
          { id: "m12_phn_5", symbol: "5", en: "five", kr: "5", speakText: "five" },
          { id: "m12_phn_6", symbol: "6", en: "six", kr: "6", speakText: "six" },
          { id: "m12_phn_7", symbol: "7", en: "seven", kr: "7", speakText: "seven" },
          { id: "m12_phn_8", symbol: "8", en: "eight", kr: "8", speakText: "eight" },
          { id: "m12_phn_9", symbol: "9", en: "nine", kr: "9", speakText: "nine" }
        ]
      }
    ]
  }
];

export function getCalendarMonthKit(monthNum: number): CalendarMonthKit {
  const clamped = Math.min(12, Math.max(1, Math.round(Number(monthNum) || 1)));
  return (
    LIFE_BASICS_CALENDAR_MONTHS.find((m) => m.monthNum === clamped) ||
    LIFE_BASICS_CALENDAR_MONTHS[0]
  );
}

export function getAllCardsForMonth(kit: CalendarMonthKit): CalendarKitCard[] {
  return kit.sections.flatMap((s) => s.cards);
}
