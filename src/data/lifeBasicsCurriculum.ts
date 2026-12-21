import type { LifeBasicsThemeId } from "../types";

export interface LifeBasicsThemeMeta {
  id: LifeBasicsThemeId;
  unitNum: number;
  titleKr: string;
  shortTitleKr: string;
  exampleEn: string;
  descKr: string;
}

export const LIFE_BASICS_THEMES: LifeBasicsThemeMeta[] = [
  {
    id: "everyday",
    unitNum: 1,
    titleKr: "색 · 모양 · 계절 · 날씨",
    shortTitleKr: "생활",
    exampleEn: "sunny · circle · spring",
    descKr: "가장 먼저 보는 색깔, 도형, 계절, 날씨 표현"
  },
  {
    id: "feelings",
    unitNum: 2,
    titleKr: "기분 · 상태 · 오감",
    shortTitleKr: "기분",
    exampleEn: "excited · see · hands",
    descKr: "내 기분, 몸의 상태, 다섯 가지 감각 표현하기"
  },
  {
    id: "opposites",
    unitNum: 3,
    titleKr: "반대말 짝꿍",
    shortTitleKr: "반대말",
    exampleEn: "big ↔ small",
    descKr: "짝을 이뤄 기억하는 기초 반대말 30쌍"
  },
  {
    id: "numbers",
    unitNum: 4,
    titleKr: "숫자 · 순서",
    shortTitleKr: "숫자",
    exampleEn: "1~100 · 1st~31st",
    descKr: "기본 숫자와 순서를 나타내는 서수 익히기"
  },
  {
    id: "positions",
    unitNum: 5,
    titleKr: "위치 · 방향 말하기",
    shortTitleKr: "위치",
    exampleEn: "in · under · turn left",
    descKr: "사물의 위치 전치사와 방향 안내 표현"
  },
  {
    id: "calendar",
    unitNum: 6,
    titleKr: "요일 · 달 · 날짜 · 연도",
    shortTitleKr: "날짜",
    exampleEn: "Monday · May 3rd · 2026",
    descKr: "요일, 12달, 연도 읽기와 달력 날짜 말하기"
  },
  {
    id: "clock",
    unitNum: 7,
    titleKr: "시계 읽기",
    shortTitleKr: "시계",
    exampleEn: "It's 3:30",
    descKr: "아날로그 바늘 시계 직접 돌리며 시간 말하기"
  },
  {
    id: "classroom",
    unitNum: 8,
    titleKr: "교실 영어 · 기본 예절",
    shortTitleKr: "교실",
    exampleEn: "How do you spell it?",
    descKr: "수업 중 자주 쓰는 질문과 기본 예절 표현"
  },
  {
    id: "punctuation",
    unitNum: 9,
    titleKr: "문장 부호 · 기호",
    shortTitleKr: "부호",
    exampleEn: ". period · ? question mark",
    descKr: "원서와 쓰기에서 매일 보는 문장 부호·기호 이름"
  },
  {
    id: "math_money",
    unitNum: 10,
    titleKr: "산수 기호 · 돈 · 실전 숫자",
    shortTitleKr: "산수·돈",
    exampleEn: "2 + 3 = 5 · $1.50",
    descKr: "수식, 소수·분수, 미국 동전·가격, 전화번호 읽기"
  }
];

// =============================================================================
// 1. OPPOSITE PAIRS (30 pairs: 15 Level 1 + 15 Level 2)
// =============================================================================
export interface OppositeWord {
  word: string;
  meaningKr: string;
  exampleEn: string;
}

export interface OppositePair {
  id: string;
  level: 1 | 2;
  a: OppositeWord;
  b: OppositeWord;
}

export const OPPOSITE_PAIRS: OppositePair[] = [
  // Level 1 (15 core pairs)
  {
    id: "big_small",
    level: 1,
    a: { word: "big", meaningKr: "큰", exampleEn: "It is a big box." },
    b: { word: "small", meaningKr: "작은", exampleEn: "It is a small cup." }
  },
  {
    id: "hot_cold",
    level: 1,
    a: { word: "hot", meaningKr: "뜨거운", exampleEn: "The soup is hot." },
    b: { word: "cold", meaningKr: "차가운", exampleEn: "The ice is cold." }
  },
  {
    id: "fast_slow",
    level: 1,
    a: { word: "fast", meaningKr: "빠른", exampleEn: "The train is fast." },
    b: { word: "slow", meaningKr: "느린", exampleEn: "The turtle is slow." }
  },
  {
    id: "happy_sad",
    level: 1,
    a: { word: "happy", meaningKr: "행복한", exampleEn: "I feel happy today." },
    b: { word: "sad", meaningKr: "슬픈", exampleEn: "She looks sad." }
  },
  {
    id: "open_close",
    level: 1,
    a: { word: "open", meaningKr: "열다", exampleEn: "Open the door." },
    b: { word: "close", meaningKr: "닫다", exampleEn: "Close your book." }
  },
  {
    id: "up_down",
    level: 1,
    a: { word: "up", meaningKr: "위로", exampleEn: "Look up at the sky." },
    b: { word: "down", meaningKr: "아래로", exampleEn: "Sit down, please." }
  },
  {
    id: "tall_short",
    level: 1,
    a: { word: "tall", meaningKr: "키가 큰", exampleEn: "He is very tall." },
    b: { word: "short", meaningKr: "키가 작은", exampleEn: "The puppy is short." }
  },
  {
    id: "clean_dirty",
    level: 1,
    a: { word: "clean", meaningKr: "깨끗한", exampleEn: "My hands are clean." },
    b: { word: "dirty", meaningKr: "더러운", exampleEn: "The shoes are dirty." }
  },
  {
    id: "full_empty",
    level: 1,
    a: { word: "full", meaningKr: "가득 찬", exampleEn: "The glass is full." },
    b: { word: "empty", meaningKr: "텅 빈", exampleEn: "The basket is empty." }
  },
  {
    id: "day_night",
    level: 1,
    a: { word: "day", meaningKr: "낮", exampleEn: "The sun shines in the day." },
    b: { word: "night", meaningKr: "밤", exampleEn: "We sleep at night." }
  },
  {
    id: "early_late",
    level: 1,
    a: { word: "early", meaningKr: "이른", exampleEn: "I wake up early." },
    b: { word: "late", meaningKr: "늦은", exampleEn: "Don't be late." }
  },
  {
    id: "old_new",
    level: 1,
    a: { word: "old", meaningKr: "오래된", exampleEn: "This is an old hat." },
    b: { word: "new", meaningKr: "새로운", exampleEn: "I have a new bag." }
  },
  {
    id: "long_short",
    level: 1,
    a: { word: "long", meaningKr: "긴", exampleEn: "She has long hair." },
    b: { word: "short", meaningKr: "짧은", exampleEn: "This pencil is short." }
  },
  {
    id: "loud_quiet",
    level: 1,
    a: { word: "loud", meaningKr: "시끄러운", exampleEn: "The drum is loud." },
    b: { word: "quiet", meaningKr: "조용한", exampleEn: "Please be quiet." }
  },
  {
    id: "hard_soft",
    level: 1,
    a: { word: "hard", meaningKr: "딱딱한", exampleEn: "The rock is hard." },
    b: { word: "soft", meaningKr: "부드러운", exampleEn: "The pillow is soft." }
  },
  // Level 2 (15 extended pairs)
  {
    id: "light_heavy",
    level: 2,
    a: { word: "light", meaningKr: "가벼운", exampleEn: "A feather is light." },
    b: { word: "heavy", meaningKr: "무거운", exampleEn: "This box is heavy." }
  },
  {
    id: "wet_dry",
    level: 2,
    a: { word: "wet", meaningKr: "젖은", exampleEn: "My coat is wet." },
    b: { word: "dry", meaningKr: "마른", exampleEn: "The towel is dry." }
  },
  {
    id: "strong_weak",
    level: 2,
    a: { word: "strong", meaningKr: "강한", exampleEn: "The wind is strong." },
    b: { word: "weak", meaningKr: "약한", exampleEn: "I feel weak today." }
  },
  {
    id: "bright_dark",
    level: 2,
    a: { word: "bright", meaningKr: "밝은", exampleEn: "The room is bright." },
    b: { word: "dark", meaningKr: "어두운", exampleEn: "The cave is dark." }
  },
  {
    id: "near_far",
    level: 2,
    a: { word: "near", meaningKr: "가까운", exampleEn: "The park is near." },
    b: { word: "far", meaningKr: "먼", exampleEn: "The star is far." }
  },
  {
    id: "easy_difficult",
    level: 2,
    a: { word: "easy", meaningKr: "쉬운", exampleEn: "This game is easy." },
    b: { word: "difficult", meaningKr: "어려운", exampleEn: "The puzzle is difficult." }
  },
  {
    id: "safe_dangerous",
    level: 2,
    a: { word: "safe", meaningKr: "안전한", exampleEn: "Stay in a safe place." },
    b: { word: "dangerous", meaningKr: "위험한", exampleEn: "Fire can be dangerous." }
  },
  {
    id: "push_pull",
    level: 2,
    a: { word: "push", meaningKr: "밀다", exampleEn: "Push the red button." },
    b: { word: "pull", meaningKr: "당기다", exampleEn: "Pull the door open." }
  },
  {
    id: "start_finish",
    level: 2,
    a: { word: "start", meaningKr: "시작하다", exampleEn: "Let's start the race." },
    b: { word: "finish", meaningKr: "끝내다", exampleEn: "I finish my homework." }
  },
  {
    id: "front_back",
    level: 2,
    a: { word: "front", meaningKr: "앞", exampleEn: "Stand in the front." },
    b: { word: "back", meaningKr: "뒤", exampleEn: "Look at the back." }
  },
  {
    id: "in_out",
    level: 2,
    a: { word: "in", meaningKr: "안에", exampleEn: "The cat is in the box." },
    b: { word: "out", meaningKr: "밖에", exampleEn: "Go out and play." }
  },
  {
    id: "first_last",
    level: 2,
    a: { word: "first", meaningKr: "첫 번째", exampleEn: "She came in first." },
    b: { word: "last", meaningKr: "마지막", exampleEn: "This is the last page." }
  },
  {
    id: "always_never",
    level: 2,
    a: { word: "always", meaningKr: "항상", exampleEn: "I always brush my teeth." },
    b: { word: "never", meaningKr: "결코 ~아닌", exampleEn: "I never give up." }
  },
  {
    id: "true_false",
    level: 2,
    a: { word: "true", meaningKr: "참인", exampleEn: "That story is true." },
    b: { word: "false", meaningKr: "거짓인", exampleEn: "The answer is false." }
  },
  {
    id: "same_different",
    level: 2,
    a: { word: "same", meaningKr: "같은", exampleEn: "We wear the same hat." },
    b: { word: "different", meaningKr: "다른", exampleEn: "They have different bags." }
  }
];

// =============================================================================
// 2. NUMBERS: CARDINALS & ORDINALS
// =============================================================================
export interface NumberItem {
  num: number;
  shortLabel: string;
  word: string;
  meaningKr: string;
  level: 1 | 2;
  hintKr?: string;
}

export const NUMBER_CARDINALS: NumberItem[] = [
  { num: 1, shortLabel: "1", word: "one", meaningKr: "일 (1)", level: 1 },
  { num: 2, shortLabel: "2", word: "two", meaningKr: "이 (2)", level: 1 },
  { num: 3, shortLabel: "3", word: "three", meaningKr: "삼 (3)", level: 1 },
  { num: 4, shortLabel: "4", word: "four", meaningKr: "사 (4)", level: 1 },
  { num: 5, shortLabel: "5", word: "five", meaningKr: "오 (5)", level: 1 },
  { num: 6, shortLabel: "6", word: "six", meaningKr: "육 (6)", level: 1 },
  { num: 7, shortLabel: "7", word: "seven", meaningKr: "칠 (7)", level: 1 },
  { num: 8, shortLabel: "8", word: "eight", meaningKr: "팔 (8)", level: 1 },
  { num: 9, shortLabel: "9", word: "nine", meaningKr: "구 (9)", level: 1 },
  { num: 10, shortLabel: "10", word: "ten", meaningKr: "십 (10)", level: 1 },
  { num: 11, shortLabel: "11", word: "eleven", meaningKr: "십일 (11)", level: 1 },
  { num: 12, shortLabel: "12", word: "twelve", meaningKr: "십이 (12)", level: 1 },
  { num: 13, shortLabel: "13", word: "thirteen", meaningKr: "십삼 (13)", level: 1 },
  { num: 14, shortLabel: "14", word: "fourteen", meaningKr: "십사 (14)", level: 1 },
  { num: 15, shortLabel: "15", word: "fifteen", meaningKr: "십오 (15)", level: 1 },
  { num: 16, shortLabel: "16", word: "sixteen", meaningKr: "십육 (16)", level: 1 },
  { num: 17, shortLabel: "17", word: "seventeen", meaningKr: "십칠 (17)", level: 1 },
  { num: 18, shortLabel: "18", word: "eighteen", meaningKr: "십팔 (18)", level: 1 },
  { num: 19, shortLabel: "19", word: "nineteen", meaningKr: "십구 (19)", level: 1 },
  { num: 20, shortLabel: "20", word: "twenty", meaningKr: "이십 (20)", level: 1 },
  { num: 30, shortLabel: "30", word: "thirty", meaningKr: "삼십 (30)", level: 2, hintKr: "13(thirteen)과 끝소리 구별" },
  { num: 40, shortLabel: "40", word: "forty", meaningKr: "사십 (40)", level: 2, hintKr: "u가 빠진 철자 주의" },
  { num: 50, shortLabel: "50", word: "fifty", meaningKr: "오십 (50)", level: 2 },
  { num: 60, shortLabel: "60", word: "sixty", meaningKr: "육십 (60)", level: 2 },
  { num: 70, shortLabel: "70", word: "seventy", meaningKr: "칠십 (70)", level: 2 },
  { num: 80, shortLabel: "80", word: "eighty", meaningKr: "팔십 (80)", level: 2 },
  { num: 90, shortLabel: "90", word: "ninety", meaningKr: "구십 (90)", level: 2 },
  { num: 100, shortLabel: "100", word: "one hundred", meaningKr: "백 (100)", level: 2 }
];

export const NUMBER_ORDINALS: NumberItem[] = [
  { num: 1, shortLabel: "1st", word: "first", meaningKr: "첫 번째 (1일)", level: 1 },
  { num: 2, shortLabel: "2nd", word: "second", meaningKr: "두 번째 (2일)", level: 1 },
  { num: 3, shortLabel: "3rd", word: "third", meaningKr: "세 번째 (3일)", level: 1 },
  { num: 4, shortLabel: "4th", word: "fourth", meaningKr: "네 번째 (4일)", level: 1 },
  { num: 5, shortLabel: "5th", word: "fifth", meaningKr: "다섯 번째 (5일)", level: 1, hintKr: "five → fifth" },
  { num: 6, shortLabel: "6th", word: "sixth", meaningKr: "여섯 번째 (6일)", level: 1 },
  { num: 7, shortLabel: "7th", word: "seventh", meaningKr: "일곱 번째 (7일)", level: 1 },
  { num: 8, shortLabel: "8th", word: "eighth", meaningKr: "여덟 번째 (8일)", level: 1, hintKr: "t는 하나만" },
  { num: 9, shortLabel: "9th", word: "ninth", meaningKr: "아홉 번째 (9일)", level: 1, hintKr: "e가 빠진 철자 주의" },
  { num: 10, shortLabel: "10th", word: "tenth", meaningKr: "열 번째 (10일)", level: 1 },
  { num: 11, shortLabel: "11th", word: "eleventh", meaningKr: "열한 번째 (11일)", level: 2 },
  { num: 12, shortLabel: "12th", word: "twelfth", meaningKr: "열두 번째 (12일)", level: 2, hintKr: "twelve → twelfth" },
  { num: 20, shortLabel: "20th", word: "twentieth", meaningKr: "스무 번째 (20일)", level: 2 },
  { num: 21, shortLabel: "21st", word: "twenty-first", meaningKr: "스물한 번째 (21일)", level: 2 },
  { num: 22, shortLabel: "22nd", word: "twenty-second", meaningKr: "스물두 번째 (22일)", level: 2 },
  { num: 23, shortLabel: "23rd", word: "twenty-third", meaningKr: "스물세 번째 (23일)", level: 2 },
  { num: 30, shortLabel: "30th", word: "thirtieth", meaningKr: "서른 번째 (30일)", level: 2 },
  { num: 31, shortLabel: "31st", word: "thirty-first", meaningKr: "서른한 번째 (31일)", level: 2 }
];

// =============================================================================
// 3. DAYS, MONTHS, YEARS & DATES
// =============================================================================
export interface DayItem {
  num: number;
  name: string;
  abbr: string;
  meaningKr: string;
  exampleEn: string;
}

export const DAYS_OF_WEEK: DayItem[] = [
  { num: 0, name: "Sunday", abbr: "Sun", meaningKr: "일요일", exampleEn: "On Sunday, we rest." },
  { num: 1, name: "Monday", abbr: "Mon", meaningKr: "월요일", exampleEn: "I go to school on Monday." },
  { num: 2, name: "Tuesday", abbr: "Tue", meaningKr: "화요일", exampleEn: "We have art on Tuesday." },
  { num: 3, name: "Wednesday", abbr: "Wed", meaningKr: "수요일", exampleEn: "Today is Wednesday." },
  { num: 4, name: "Thursday", abbr: "Thu", meaningKr: "목요일", exampleEn: "It is Thursday morning." },
  { num: 5, name: "Friday", abbr: "Fri", meaningKr: "금요일", exampleEn: "We read books on Friday." },
  { num: 6, name: "Saturday", abbr: "Sat", meaningKr: "토요일", exampleEn: "On Saturday, we play." }
];

export interface MonthItem {
  num: number;
  name: string;
  abbr: string;
  meaningKr: string;
  seasonKr: string;
  days: number;
}

export const MONTHS_OF_YEAR: MonthItem[] = [
  { num: 1, name: "January", abbr: "Jan", meaningKr: "1월", seasonKr: "겨울", days: 31 },
  { num: 2, name: "February", abbr: "Feb", meaningKr: "2월", seasonKr: "겨울", days: 28 },
  { num: 3, name: "March", abbr: "Mar", meaningKr: "3월", seasonKr: "봄", days: 31 },
  { num: 4, name: "April", abbr: "Apr", meaningKr: "4월", seasonKr: "봄", days: 30 },
  { num: 5, name: "May", abbr: "May", meaningKr: "5월", seasonKr: "봄", days: 31 },
  { num: 6, name: "June", abbr: "Jun", meaningKr: "6월", seasonKr: "여름", days: 30 },
  { num: 7, name: "July", abbr: "Jul", meaningKr: "7월", seasonKr: "여름", days: 31 },
  { num: 8, name: "August", abbr: "Aug", meaningKr: "8월", seasonKr: "여름", days: 31 },
  { num: 9, name: "September", abbr: "Sep", meaningKr: "9월", seasonKr: "가을", days: 30 },
  { num: 10, name: "October", abbr: "Oct", meaningKr: "10월", seasonKr: "가을", days: 31 },
  { num: 11, name: "November", abbr: "Nov", meaningKr: "11월", seasonKr: "가을", days: 30 },
  { num: 12, name: "December", abbr: "Dec", meaningKr: "12월", seasonKr: "겨울", days: 31 }
];

export interface YearExample {
  year: number;
  spokenEn: string;
  ruleKr: string;
}

export const YEAR_EXAMPLES: YearExample[] = [
  { year: 1999, spokenEn: "nineteen ninety-nine", ruleKr: "두 자리씩 끊어 읽기 (19 / 99)" },
  { year: 2000, spokenEn: "two thousand", ruleKr: "2000년은 그대로 two thousand" },
  { year: 2005, spokenEn: "two thousand five", ruleKr: "2001~2009년은 two thousand + 숫자" },
  { year: 2008, spokenEn: "two thousand eight", ruleKr: "2001~2009년은 two thousand + 숫자" },
  { year: 2012, spokenEn: "twenty twelve", ruleKr: "2010년 이후는 두 자리씩 끊어 읽기" },
  { year: 2019, spokenEn: "twenty nineteen", ruleKr: "두 자리씩 끊어 읽기 (20 / 19)" },
  { year: 2020, spokenEn: "twenty twenty", ruleKr: "두 자리씩 끊어 읽기 (20 / 20)" },
  { year: 2024, spokenEn: "twenty twenty-four", ruleKr: "두 자리씩 끊어 읽기 (20 / 24)" },
  { year: 2025, spokenEn: "twenty twenty-five", ruleKr: "두 자리씩 끊어 읽기 (20 / 25)" },
  { year: 2026, spokenEn: "twenty twenty-six", ruleKr: "두 자리씩 끊어 읽기 (20 / 26)" }
];

export interface DateChallenge {
  id: string;
  monthNum: number;
  monthName: string;
  monthKr: string;
  day: number;
  ordinalEn: string;
  spokenEn: string;
  meaningKr: string;
  maxDays: number;
}

export const DATE_CHALLENGES: DateChallenge[] = [
  { id: "jan_1", monthNum: 1, monthName: "January", monthKr: "1월", day: 1, ordinalEn: "1st", spokenEn: "January first", meaningKr: "1월 1일", maxDays: 31 },
  { id: "mar_5", monthNum: 3, monthName: "March", monthKr: "3월", day: 5, ordinalEn: "5th", spokenEn: "March fifth", meaningKr: "3월 5일", maxDays: 31 },
  { id: "apr_12", monthNum: 4, monthName: "April", monthKr: "4월", day: 12, ordinalEn: "12th", spokenEn: "April twelfth", meaningKr: "4월 12일", maxDays: 30 },
  { id: "may_3", monthNum: 5, monthName: "May", monthKr: "5월", day: 3, ordinalEn: "3rd", spokenEn: "May third", meaningKr: "5월 3일", maxDays: 31 },
  { id: "may_22", monthNum: 5, monthName: "May", monthKr: "5월", day: 22, ordinalEn: "22nd", spokenEn: "May twenty-second", meaningKr: "5월 22일", maxDays: 31 },
  { id: "jun_8", monthNum: 6, monthName: "June", monthKr: "6월", day: 8, ordinalEn: "8th", spokenEn: "June eighth", meaningKr: "6월 8일", maxDays: 30 },
  { id: "jul_14", monthNum: 7, monthName: "July", monthKr: "7월", day: 14, ordinalEn: "14th", spokenEn: "July fourteenth", meaningKr: "7월 14일", maxDays: 31 },
  { id: "aug_9", monthNum: 8, monthName: "August", monthKr: "8월", day: 9, ordinalEn: "9th", spokenEn: "August ninth", meaningKr: "8월 9일", maxDays: 31 },
  { id: "sep_2", monthNum: 9, monthName: "September", monthKr: "9월", day: 2, ordinalEn: "2nd", spokenEn: "September second", meaningKr: "9월 2일", maxDays: 30 },
  { id: "oct_21", monthNum: 10, monthName: "October", monthKr: "10월", day: 21, ordinalEn: "21st", spokenEn: "October twenty-first", meaningKr: "10월 21일", maxDays: 31 },
  { id: "nov_15", monthNum: 11, monthName: "November", monthKr: "11월", day: 15, ordinalEn: "15th", spokenEn: "November fifteenth", meaningKr: "11월 15일", maxDays: 30 },
  { id: "dec_25", monthNum: 12, monthName: "December", monthKr: "12월", day: 25, ordinalEn: "25th", spokenEn: "December twenty-fifth", meaningKr: "12월 25일", maxDays: 31 }
];

// =============================================================================
// 4. CLOCK & TIME OF DAY
// =============================================================================
const HOUR_WORDS = [
  "twelve", "one", "two", "three", "four", "five",
  "six", "seven", "eight", "nine", "ten", "eleven", "twelve"
];

export function formatTimeDigital(hour: number, minute: number): string {
  const h = hour <= 0 ? 12 : hour > 12 ? hour - 12 : hour;
  const m = String(minute).padStart(2, "0");
  return `${String(h).padStart(2, "0")}:${m}`;
}

export function formatTimeEnglish(hour: number, minute: number): {
  americanEn: string;
  classicEn: string;
  meaningKr: string;
} {
  const h = ((hour - 1) % 12) + 1;
  const nextH = (h % 12) + 1;
  const hWord = HOUR_WORDS[h];
  const nextHWord = HOUR_WORDS[nextH];

  if (minute === 0) {
    return {
      americanEn: `It's ${hWord} o'clock.`,
      classicEn: `${hWord} o'clock`,
      meaningKr: `${h}시 정각`
    };
  }
  if (minute === 15) {
    return {
      americanEn: `It's ${hWord} fifteen.`,
      classicEn: `a quarter past ${hWord}`,
      meaningKr: `${h}시 15분`
    };
  }
  if (minute === 30) {
    return {
      americanEn: `It's ${hWord} thirty.`,
      classicEn: `half past ${hWord}`,
      meaningKr: `${h}시 30분`
    };
  }
  if (minute === 45) {
    return {
      americanEn: `It's ${hWord} forty-five.`,
      classicEn: `a quarter to ${nextHWord}`,
      meaningKr: `${h}시 45분`
    };
  }
  return {
    americanEn: `It's ${hWord} ${minute}.`,
    classicEn: `${minute} past ${hWord}`,
    meaningKr: `${h}시 ${minute}분`
  };
}

export interface ClockPreset {
  hour: number;
  minute: number;
  level: 1 | 2;
}

export const CLOCK_PRESETS: ClockPreset[] = [
  { hour: 1, minute: 0, level: 1 },
  { hour: 3, minute: 0, level: 1 },
  { hour: 7, minute: 0, level: 1 },
  { hour: 9, minute: 0, level: 1 },
  { hour: 12, minute: 0, level: 1 },
  { hour: 2, minute: 30, level: 1 },
  { hour: 4, minute: 30, level: 1 },
  { hour: 6, minute: 30, level: 1 },
  { hour: 8, minute: 30, level: 1 },
  { hour: 10, minute: 30, level: 1 },
  { hour: 3, minute: 15, level: 2 },
  { hour: 5, minute: 15, level: 2 },
  { hour: 9, minute: 15, level: 2 },
  { hour: 1, minute: 45, level: 2 },
  { hour: 7, minute: 45, level: 2 },
  { hour: 11, minute: 45, level: 2 }
];

export const TIME_OF_DAY_ITEMS = [
  { id: "morning", labelEn: "morning", meaningKr: "아침 (오전, AM)", exampleEn: "Good morning!" },
  { id: "noon", labelEn: "noon", meaningKr: "정오 (낮 12시)", exampleEn: "We eat lunch at noon." },
  { id: "afternoon", labelEn: "afternoon", meaningKr: "오후 (PM)", exampleEn: "Good afternoon!" },
  { id: "evening", labelEn: "evening", meaningKr: "저녁 (PM)", exampleEn: "Good evening!" },
  { id: "night", labelEn: "night", meaningKr: "밤 (PM)", exampleEn: "Good night!" }
];

// =============================================================================
// 5. COLORS, SHAPES, SEASONS & WEATHER (No purple/violet/indigo/fuchsia)
// =============================================================================
export interface ColorItem {
  id: string;
  word: string;
  meaningKr: string;
  hex: string;
  light?: boolean;
}

export const EVERYDAY_COLORS: ColorItem[] = [
  { id: "red", word: "red", meaningKr: "빨간색", hex: "#dc4a3a" },
  { id: "orange", word: "orange", meaningKr: "주황색", hex: "#e67e22" },
  { id: "yellow", word: "yellow", meaningKr: "노란색", hex: "#eab308", light: true },
  { id: "green", word: "green", meaningKr: "초록색", hex: "#2f855a" },
  { id: "blue", word: "blue", meaningKr: "파란색", hex: "#0284c7" },
  { id: "navy", word: "navy", meaningKr: "남색", hex: "#1e3a5f" },
  { id: "pink", word: "pink", meaningKr: "분홍색", hex: "#e87a90" },
  { id: "brown", word: "brown", meaningKr: "갈색", hex: "#8c5a3c" },
  { id: "black", word: "black", meaningKr: "검은색", hex: "#1e293b" },
  { id: "gray", word: "gray", meaningKr: "회색", hex: "#64748b" },
  { id: "white", word: "white", meaningKr: "흰색", hex: "#ffffff", light: true }
];

export type ShapeKey =
  | "circle"
  | "square"
  | "triangle"
  | "rectangle"
  | "star"
  | "heart"
  | "oval"
  | "diamond";

export interface ShapeItem {
  id: ShapeKey;
  word: string;
  meaningKr: string;
  exampleEn: string;
}

export const EVERYDAY_SHAPES: ShapeItem[] = [
  { id: "circle", word: "circle", meaningKr: "동그라미", exampleEn: "The sun is a circle." },
  { id: "square", word: "square", meaningKr: "정사각형", exampleEn: "The window is a square." },
  { id: "triangle", word: "triangle", meaningKr: "세모", exampleEn: "A slice of pizza is a triangle." },
  { id: "rectangle", word: "rectangle", meaningKr: "직사각형", exampleEn: "The door is a rectangle." },
  { id: "star", word: "star", meaningKr: "별", exampleEn: "I see a bright star." },
  { id: "heart", word: "heart", meaningKr: "하트", exampleEn: "Draw a red heart." },
  { id: "oval", word: "oval", meaningKr: "타원형", exampleEn: "An egg is an oval." },
  { id: "diamond", word: "diamond", meaningKr: "마름모", exampleEn: "The kite is a diamond." }
];

export interface SeasonItem {
  id: "spring" | "summer" | "fall" | "winter";
  word: string;
  meaningKr: string;
  monthsKr: string;
  exampleEn: string;
}

export const EVERYDAY_SEASONS: SeasonItem[] = [
  { id: "spring", word: "spring", meaningKr: "봄", monthsKr: "3~5월", exampleEn: "Flowers bloom in spring." },
  { id: "summer", word: "summer", meaningKr: "여름", monthsKr: "6~8월", exampleEn: "It is hot in summer." },
  { id: "fall", word: "fall", meaningKr: "가을", monthsKr: "9~11월", exampleEn: "Leaves fall in fall." },
  { id: "winter", word: "winter", meaningKr: "겨울", monthsKr: "12~2월", exampleEn: "It snows in winter." }
];

export interface WeatherItem {
  id: "sunny" | "cloudy" | "rainy" | "snowy" | "windy" | "hot" | "cold" | "warm";
  word: string;
  meaningKr: string;
  exampleEn: string;
}

export const EVERYDAY_WEATHER: WeatherItem[] = [
  { id: "sunny", word: "sunny", meaningKr: "맑은", exampleEn: "It's sunny today." },
  { id: "cloudy", word: "cloudy", meaningKr: "흐린", exampleEn: "It's cloudy outside." },
  { id: "rainy", word: "rainy", meaningKr: "비 오는", exampleEn: "It's rainy today." },
  { id: "snowy", word: "snowy", meaningKr: "눈 오는", exampleEn: "It's snowy in winter." },
  { id: "windy", word: "windy", meaningKr: "바람 부는", exampleEn: "It's windy today." },
  { id: "warm", word: "warm", meaningKr: "따뜻한", exampleEn: "It's warm in spring." },
  { id: "hot", word: "hot", meaningKr: "더운", exampleEn: "It's hot in summer." },
  { id: "cold", word: "cold", meaningKr: "추운", exampleEn: "It's cold in winter." }
];

// =============================================================================
// 6. FEELINGS, STATES, SENSES & BODY PARTS (Unit 2)
// =============================================================================
export interface FeelingItem {
  id: string;
  word: string;
  meaningKr: string;
  situationKr: string;
  exampleEn: string;
}

export const FEELING_ITEMS: FeelingItem[] = [
  { id: "excited", word: "excited", meaningKr: "신난", situationKr: "소풍 가기 전날 밤 기분은?", exampleEn: "I am excited for the trip." },
  { id: "surprised", word: "surprised", meaningKr: "놀란", situationKr: "갑자기 선물을 받았을 때 기분은?", exampleEn: "She was surprised by the gift." },
  { id: "scared", word: "scared", meaningKr: "무서운", situationKr: "어두운 밤 천둥 소리를 들었을 때?", exampleEn: "The puppy is scared of thunder." },
  { id: "tired", word: "tired", meaningKr: "피곤한", situationKr: "오래 달리고 난 뒤의 상태는?", exampleEn: "I feel tired after running." },
  { id: "hungry", word: "hungry", meaningKr: "배고픈", situationKr: "점심을 못 먹었을 때 상태는?", exampleEn: "I am hungry. Let's eat!" },
  { id: "thirsty", word: "thirsty", meaningKr: "목마른", situationKr: "물을 마시고 싶을 때 상태는?", exampleEn: "He is thirsty after soccer." },
  { id: "proud", word: "proud", meaningKr: "자랑스러운", situationKr: "열심히 준비한 발표를 잘 마쳤을 때?", exampleEn: "I am proud of myself." },
  { id: "shy", word: "shy", meaningKr: "부끄러운", situationKr: "새 친구 앞에서 말하기 쑥스러울 때?", exampleEn: "The boy is a little shy." },
  { id: "angry", word: "angry", meaningKr: "화난", situationKr: "장난감이 망가져서 속상하고 화날 때?", exampleEn: "Don't be angry." },
  { id: "bored", word: "bored", meaningKr: "심심한", situationKr: "할 일이 없어 지루할 때 상태는?", exampleEn: "I feel bored at home." },
  { id: "sleepy", word: "sleepy", meaningKr: "졸린", situationKr: "하품이 나오고 자고 싶을 때?", exampleEn: "It's late. I am sleepy." },
  { id: "sick", word: "sick", meaningKr: "아픈", situationKr: "열이 나고 감기에 걸렸을 때?", exampleEn: "She is sick today." }
];

export interface SenseItem {
  id: string;
  verbEn: string;
  meaningKr: string;
  bodyEn: string;
  bodyKr: string;
  exampleEn: string;
}

export const SENSE_ITEMS: SenseItem[] = [
  { id: "see", verbEn: "see", meaningKr: "보다", bodyEn: "eyes", bodyKr: "눈", exampleEn: "I see with my eyes." },
  { id: "hear", verbEn: "hear", meaningKr: "듣다", bodyEn: "ears", bodyKr: "귀", exampleEn: "I hear with my ears." },
  { id: "smell", verbEn: "smell", meaningKr: "냄새 맡다", bodyEn: "nose", bodyKr: "코", exampleEn: "I smell with my nose." },
  { id: "taste", verbEn: "taste", meaningKr: "맛보다", bodyEn: "tongue", bodyKr: "혀", exampleEn: "I taste with my tongue." },
  { id: "touch", verbEn: "touch", meaningKr: "만지다", bodyEn: "hands", bodyKr: "손", exampleEn: "I touch with my hands." }
];

export const BODY_PARTS = [
  { id: "head", word: "head", meaningKr: "머리" },
  { id: "eyes", word: "eyes", meaningKr: "눈" },
  { id: "nose", word: "nose", meaningKr: "코" },
  { id: "mouth", word: "mouth", meaningKr: "입" },
  { id: "ears", word: "ears", meaningKr: "귀" },
  { id: "hands", word: "hands", meaningKr: "손" },
  { id: "arms", word: "arms", meaningKr: "팔" },
  { id: "legs", word: "legs", meaningKr: "다리" },
  { id: "knees", word: "knees", meaningKr: "무릎" },
  { id: "feet", word: "feet", meaningKr: "발 (복수)" }
];

// =============================================================================
// 7. POSITIONS & DIRECTIONS (Unit 5)
// =============================================================================
export type PositionKey =
  | "in"
  | "on"
  | "under"
  | "next_to"
  | "between"
  | "behind"
  | "in_front_of";

export interface PositionItem {
  id: PositionKey;
  word: string;
  meaningKr: string;
  exampleEn: string;
}

export const POSITION_ITEMS: PositionItem[] = [
  { id: "in", word: "in", meaningKr: "~ 안에", exampleEn: "The ball is in the box." },
  { id: "on", word: "on", meaningKr: "~ 위에", exampleEn: "The ball is on the box." },
  { id: "under", word: "under", meaningKr: "~ 아래에", exampleEn: "The ball is under the table." },
  { id: "next_to", word: "next to", meaningKr: "~ 옆에", exampleEn: "The ball is next to the box." },
  { id: "between", word: "between", meaningKr: "~ 사이에", exampleEn: "The ball is between the boxes." },
  { id: "behind", word: "behind", meaningKr: "~ 뒤에", exampleEn: "The ball is behind the box." },
  { id: "in_front_of", word: "in front of", meaningKr: "~ 앞에", exampleEn: "The ball is in front of the box." }
];

export interface DirectionItem {
  id: string;
  word: string;
  meaningKr: string;
  arrowDir: "left" | "right" | "up" | "down" | "turn_left" | "turn_right";
  exampleEn: string;
}

export const DIRECTION_ITEMS: DirectionItem[] = [
  { id: "left", word: "left", meaningKr: "왼쪽", arrowDir: "left", exampleEn: "Look to your left." },
  { id: "right", word: "right", meaningKr: "오른쪽", arrowDir: "right", exampleEn: "Look to your right." },
  { id: "straight", word: "go straight", meaningKr: "쭉 직진하기", arrowDir: "up", exampleEn: "Go straight ahead." },
  { id: "turn_left", word: "turn left", meaningKr: "왼쪽으로 돌기", arrowDir: "turn_left", exampleEn: "Turn left at the corner." },
  { id: "turn_right", word: "turn right", meaningKr: "오른쪽으로 돌기", arrowDir: "turn_right", exampleEn: "Turn right at the park." },
  { id: "north", word: "north", meaningKr: "북쪽", arrowDir: "up", exampleEn: "North is at the top." },
  { id: "south", word: "south", meaningKr: "남쪽", arrowDir: "down", exampleEn: "South is at the bottom." },
  { id: "east", word: "east", meaningKr: "동쪽", arrowDir: "right", exampleEn: "The sun rises in the east." },
  { id: "west", word: "west", meaningKr: "서쪽", arrowDir: "left", exampleEn: "The sun sets in the west." }
];

// =============================================================================
// 8. CLASSROOM ENGLISH & MANNERS (Unit 8)
// =============================================================================
export interface ClassroomPhrase {
  id: string;
  sentenceEn: string;
  situationKr: string;
  meaningKr: string;
}

export const CLASSROOM_PHRASES: ClassroomPhrase[] = [
  { id: "restroom", sentenceEn: "May I go to the restroom?", situationKr: "수업 중 화장실에 가고 싶을 때", meaningKr: "화장실에 다녀와도 될까요?" },
  { id: "dont_understand", sentenceEn: "I don't understand.", situationKr: "설명이 어려워 이해가 안 될 때", meaningKr: "잘 이해가 안 돼요." },
  { id: "say_again", sentenceEn: "Can you say that again?", situationKr: "방금 들은 말을 못 들었을 때", meaningKr: "다시 한번 말해 주실 수 있나요?" },
  { id: "spell_it", sentenceEn: "How do you spell it?", situationKr: "단어의 철자를 물어볼 때", meaningKr: "철자가 어떻게 되나요?" },
  { id: "finished", sentenceEn: "I'm finished.", situationKr: "활동이나 문제를 다 풀었을 때", meaningKr: "다 끝냈어요." },
  { id: "open_book", sentenceEn: "Open your book to page ten.", situationKr: "책 10쪽을 펴라고 할 때", meaningKr: "책 10쪽을 펴세요." },
  { id: "raise_hand", sentenceEn: "Raise your hand.", situationKr: "발표하거나 질문하고 싶을 때", meaningKr: "손을 드세요." },
  { id: "borrow_pencil", sentenceEn: "May I borrow a pencil?", situationKr: "연필이 없어 빌리고 싶을 때", meaningKr: "연필 하나 빌려도 될까요?" },
  { id: "what_mean", sentenceEn: "What does this mean?", situationKr: "모르는 단어의 뜻을 물을 때", meaningKr: "이건 무슨 뜻인가요?" },
  { id: "help_me", sentenceEn: "Can you help me?", situationKr: "선생님께 도움을 요청할 때", meaningKr: "도와주실 수 있나요?" }
];

export const MANNER_PHRASES: ClassroomPhrase[] = [
  { id: "excuse_me", sentenceEn: "Excuse me.", situationKr: "사람을 부르거나 지나갈 때", meaningKr: "실례합니다 / 저기요." },
  { id: "welcome", sentenceEn: "You're welcome.", situationKr: "고맙다는 말을 들었을 때", meaningKr: "천만에요." },
  { id: "no_problem", sentenceEn: "No problem.", situationKr: "괜찮아, 별일 아니야라고 할 때", meaningKr: "괜찮아요 / 문제없어요." },
  { id: "bless_you", sentenceEn: "Bless you.", situationKr: "누군가 재채기를 했을 때", meaningKr: "건강하세요 (재채기 인사)." },
  { id: "see_tomorrow", sentenceEn: "See you tomorrow.", situationKr: "내일 또 만나자고 인사할 때", meaningKr: "내일 봐요." },
  { id: "nice_day", sentenceEn: "Have a nice day.", situationKr: "헤어지며 좋은 하루를 빌어줄 때", meaningKr: "좋은 하루 보내세요." },
  { id: "sorry", sentenceEn: "I'm sorry.", situationKr: "실수를 했을 때 사과할 때", meaningKr: "미안해요." },
  { id: "thank_you", sentenceEn: "Thank you so much.", situationKr: "크게 고마운 마음을 전할 때", meaningKr: "정말 감사합니다." }
];

// =============================================================================
// 9. PUNCTUATION, SYMBOLS & LETTER CASE (Unit 9)
// =============================================================================
export interface PunctuationItem {
  id: string;
  symbol: string;
  nameEn: string;
  meaningKr: string;
  usageKr: string;
  exampleEn?: string;
}

export const PUNCTUATION_MARKS: PunctuationItem[] = [
  { id: "period", symbol: ".", nameEn: "period", meaningKr: "마침표", usageKr: "평범한 문장 끝에 찍어요", exampleEn: "I like apples." },
  { id: "question", symbol: "?", nameEn: "question mark", meaningKr: "물음표", usageKr: "물어보는 문장 끝에 찍어요", exampleEn: "What is your name?" },
  { id: "exclamation", symbol: "!", nameEn: "exclamation mark", meaningKr: "느낌표", usageKr: "놀람·기쁨·큰소리 끝에 찍어요", exampleEn: "Watch out!" },
  { id: "comma", symbol: ",", nameEn: "comma", meaningKr: "쉼표", usageKr: "잠깐 쉬어가거나 나열할 때 써요", exampleEn: "red, blue, and green" },
  { id: "apostrophe", symbol: "'", nameEn: "apostrophe", meaningKr: "어포스트로피", usageKr: "줄임말이나 소유를 나타낼 때", exampleEn: "it's / Tom's book" },
  { id: "quotation", symbol: "\" \"", nameEn: "quotation marks", meaningKr: "큰따옴표", usageKr: "인물이 직접 말한 대사를 감싸요", exampleEn: "\"Hello!\" said Popo." },
  { id: "hyphen", symbol: "-", nameEn: "hyphen", meaningKr: "하이픈", usageKr: "두 단어나 숫자를 이어 줄 때", exampleEn: "twenty-one" },
  { id: "colon", symbol: ":", nameEn: "colon", meaningKr: "콜론", usageKr: "시간이나 설명을 앞뒤로 나눌 때", exampleEn: "3:30" },
  { id: "parentheses", symbol: "( )", nameEn: "parentheses", meaningKr: "괄호", usageKr: "추가 설명을 감쌀 때", exampleEn: "cat (고양이)" }
];

export const SYMBOL_AND_CASE_ITEMS: PunctuationItem[] = [
  { id: "at", symbol: "@", nameEn: "at", meaningKr: "골뱅이", usageKr: "이메일 주소에서 읽을 때" },
  { id: "dot", symbol: ".", nameEn: "dot", meaningKr: "닷 (점)", usageKr: "인터넷 주소에서 읽을 때 (bada.com)" },
  { id: "slash", symbol: "/", nameEn: "slash", meaningKr: "슬래시", usageKr: "날짜·선택지를 나눌 때" },
  { id: "hashtag", symbol: "#", nameEn: "hashtag", meaningKr: "해시태그 / 샵", usageKr: "번호나 태그 표시 앞에 써요" },
  { id: "ampersand", symbol: "&", nameEn: "ampersand", meaningKr: "앤드 (&)", usageKr: "and 대신 짧게 쓸 때" },
  { id: "capital", symbol: "A", nameEn: "capital letter", meaningKr: "대문자", usageKr: "문장 첫 글자나 이름 첫 글자" },
  { id: "lowercase", symbol: "a", nameEn: "lowercase letter", meaningKr: "소문자", usageKr: "대부분의 글자에 쓰이는 작은 글자" },
  { id: "space", symbol: "[ _ ]", nameEn: "space", meaningKr: "띄어쓰기", usageKr: "단어와 단어 사이 빈칸" }
];

export interface PunctuationSentenceChallenge {
  id: string;
  beforeBlank: string;
  afterBlank?: string;
  answerSymbol: string;
  answerNameEn: string;
  meaningKr: string;
  speakText: string;
}

export const PUNCTUATION_SENTENCE_CHALLENGES: PunctuationSentenceChallenge[] = [
  { id: "ps_1", beforeBlank: "What is your name", answerSymbol: "?", answerNameEn: "question mark", meaningKr: "물어보는 문장이에요", speakText: "What is your name?" },
  { id: "ps_2", beforeBlank: "I love reading books", answerSymbol: ".", answerNameEn: "period", meaningKr: "설명하는 평범한 문장이에요", speakText: "I love reading books." },
  { id: "ps_3", beforeBlank: "Happy birthday", answerSymbol: "!", answerNameEn: "exclamation mark", meaningKr: "신나게 축하하는 문장이에요", speakText: "Happy birthday!" },
  { id: "ps_4", beforeBlank: "Do you like milk", answerSymbol: "?", answerNameEn: "question mark", meaningKr: "질문하는 문장이에요", speakText: "Do you like milk?" },
  { id: "ps_5", beforeBlank: "I see a red", afterBlank: "blue, and green kite.", answerSymbol: ",", answerNameEn: "comma", meaningKr: "색깔을 나열할 때 잠깐 쉬어요", speakText: "I see a red, blue, and green kite." },
  { id: "ps_6", beforeBlank: "Watch out for the car", answerSymbol: "!", answerNameEn: "exclamation mark", meaningKr: "급하게 외치는 문장이에요", speakText: "Watch out for the car!" },
  { id: "ps_7", beforeBlank: "Today is Monday", answerSymbol: ".", answerNameEn: "period", meaningKr: "사실을 알려 주는 문장이에요", speakText: "Today is Monday." },
  { id: "ps_8", beforeBlank: "It", afterBlank: "s sunny today.", answerSymbol: "'", answerNameEn: "apostrophe", meaningKr: "It is를 줄여 쓸 때 써요", speakText: "It's sunny today." }
];

// =============================================================================
// 10. MATH SYMBOLS, MONEY, DECIMALS & PHONE NUMBERS (Unit 10)
// =============================================================================
export const MATH_SYMBOL_ITEMS = [
  { id: "plus", symbol: "+", nameEn: "plus", meaningKr: "더하기" },
  { id: "minus", symbol: "-", nameEn: "minus", meaningKr: "빼기" },
  { id: "times", symbol: "×", nameEn: "times", meaningKr: "곱하기" },
  { id: "divided", symbol: "÷", nameEn: "divided by", meaningKr: "나누기" },
  { id: "equals", symbol: "=", nameEn: "equals", meaningKr: "는 / 같다" },
  { id: "point", symbol: ".", nameEn: "point", meaningKr: "소수점" }
];

export interface MathEquationItem {
  id: string;
  display: string;
  spokenEn: string;
  meaningKr: string;
}

export const MATH_EQUATIONS: MathEquationItem[] = [
  { id: "eq_1", display: "2 + 3 = 5", spokenEn: "two plus three equals five", meaningKr: "2 더하기 3은 5" },
  { id: "eq_2", display: "10 - 4 = 6", spokenEn: "ten minus four equals six", meaningKr: "10 빼기 4는 6" },
  { id: "eq_3", display: "3 × 4 = 12", spokenEn: "three times four equals twelve", meaningKr: "3 곱하기 4는 12" },
  { id: "eq_4", display: "8 ÷ 2 = 4", spokenEn: "eight divided by two equals four", meaningKr: "8 나누기 2는 4" },
  { id: "eq_5", display: "3.5", spokenEn: "three point five", meaningKr: "삼 점 오 (소수)" },
  { id: "eq_6", display: "1/2", spokenEn: "one half", meaningKr: "2분의 1 (절반)" },
  { id: "eq_7", display: "1/4", spokenEn: "one quarter", meaningKr: "4분의 1" },
  { id: "eq_8", display: "7 + 8 = 15", spokenEn: "seven plus eight equals fifteen", meaningKr: "7 더하기 8은 15" }
];

export interface MoneyItem {
  id: string;
  kind: "coin" | "price";
  display: string;
  spokenEn: string;
  meaningKr: string;
}

export const MONEY_ITEMS: MoneyItem[] = [
  { id: "penny", kind: "coin", display: "1¢", spokenEn: "a penny", meaningKr: "1센트 (페니)" },
  { id: "nickel", kind: "coin", display: "5¢", spokenEn: "a nickel", meaningKr: "5센트 (니켈)" },
  { id: "dime", kind: "coin", display: "10¢", spokenEn: "a dime", meaningKr: "10센트 (다임)" },
  { id: "quarter", kind: "coin", display: "25¢", spokenEn: "a quarter", meaningKr: "25센트 (쿼터)" },
  { id: "p_150", kind: "price", display: "$1.50", spokenEn: "one dollar fifty", meaningKr: "1달러 50센트" },
  { id: "p_225", kind: "price", display: "$2.25", spokenEn: "two dollars twenty-five", meaningKr: "2달러 25센트" },
  { id: "p_500", kind: "price", display: "$5.00", spokenEn: "five dollars", meaningKr: "5달러" },
  { id: "p_1099", kind: "price", display: "$10.99", spokenEn: "ten dollars ninety-nine", meaningKr: "10달러 99센트" }
];

export const PHONE_EXAMPLES = [
  { id: "ph_1", display: "010-234-5678", spokenEn: "oh one oh, two three four, five six seven eight", noteKr: "전화번호의 0은 보통 oh라고 읽어요" },
  { id: "ph_2", display: "502-8901", spokenEn: "five oh two, eight nine oh one", noteKr: "한 자리씩 끊어 읽어요" },
  { id: "ph_3", display: "119", spokenEn: "one one nine", noteKr: "긴급 번호도 한 자리씩 읽어요" }
];
