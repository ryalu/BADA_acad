import type { GrammarPos } from "../types";

export interface GrammarStageMeta {
  stage: number;
  titleKr: string;
  shortBadge: string;
  levelHint: string;
  ready: boolean;
  previewTopics: string[];
}

export type DiscoveryVisualKind =
  | "order_flip"
  | "plural_visual"
  | "pos_blocks"
  | "be_bridge"
  | "verb_types"
  | "verb_s"
  | "pronoun_seat"
  | "have_vs_there"
  | "be_jump"
  | "do_shield"
  | "wh_six"
  | "how_extend"
  | "who_subject"
  | "neg_yes_no"
  | "prep_trio"
  | "prep_motion"
  | "prep_3d"
  | "bracket_fold"
  | "core_first";

export interface DiscoveryGalleryItem {
  word: string;
  kr: string;
  image: string;
}

export type GrammarGameRound =
  | {
      type: "drag_sort";
      promptKr: string;
      bins: {
        id: string;
        labelKr: string;
        subLabel?: string;
        color: "sky" | "rose" | "emerald" | "amber";
        image?: string;
      }[];
      items: {
        id: string;
        label: string;
        image?: string;
        targetBinId: string;
      }[];
      wrongHintKr: string;
      weakTag: string;
    }
  | {
      type: "drag_train";
      promptKr: string;
      storyKr: string;
      image?: string;
      slots: string[];
      answerTokens: string[];
      wrongHintKr: string;
      weakTag: string;
    }
  | {
      type: "drag_jump";
      mode: "move_front" | "drop_helper";
      promptKr: string;
      sentenceTokens: string[];
      movableIndex?: number;
      helperChoices?: string[];
      correctHelper?: string;
      resultTokens: string[];
      wrongHintKr: string;
      weakTag: string;
    }
  | {
      type: "drag_scene";
      promptKr: string;
      targets: {
        id: string;
        image: string;
        captionKr?: string;
        answerSticker: string;
      }[];
      stickers: string[];
      wrongHintKr: string;
      weakTag: string;
    }
  | {
      type: "bubble_tap";
      mode: "find_target" | "fix_word";
      promptKr: string;
      words: string[];
      targetIndices?: number[];
      badgeColor?: "sky" | "rose" | "emerald" | "amber";
      brokenIdx?: number;
      fixChoices?: string[];
      answer?: string;
      wrongHintKr: string;
      weakTag: string;
    }
  | {
      type: "picture_choice";
      promptKr: string;
      image?: string;
      sentenceWithBlank?: string;
      options: {
        label: string;
        value: string;
        image?: string;
      }[];
      answer: string;
      wrongHintKr: string;
      weakTag: string;
    };

export interface GrammarUnitDef {
  id: string;
  stage: number;
  order: number;
  titleKr: string;
  shortPromptKr: string;
  discovery: {
    visualKind: DiscoveryVisualKind;
    heroImage?: string;
    galleryItems?: DiscoveryGalleryItem[];
    leftLabel: string;
    leftEn: string;
    leftKr: string;
    leftImage?: string;
    rightLabel: string;
    rightEn: string;
    rightKr: string;
    rightImage?: string;
    tipOneLine: string;
  };
  storybookFocus: {
    posTargets?: GrammarPos[];
    showBrackets?: boolean;
    highlightTipKr: string;
  };
  games: GrammarGameRound[];
}

export const GRAMMAR_STAGES: GrammarStageMeta[] = [
  {
    stage: 1,
    titleKr: "문장 만들기 첫걸음",
    shortBadge: "누가 + 무엇을 해",
    levelHint: "Pre ~ Lv.1",
    ready: true,
    previewTopics: ["주인공과 움직임", "하나와 여럿", "꾸며주는 말", "이어주는 다리"]
  },
  {
    stage: 2,
    titleKr: "단어의 4가지 역할",
    shortBadge: "단어 역할 알기",
    levelHint: "Lv.1 ~ Lv.2",
    ready: true,
    previewTopics: ["4가지 단어 역할", "가만히 vs 움직이기", "혼자일 때 -s", "have vs There is"]
  },
  {
    stage: 3,
    titleKr: "궁금할 때 물어보기",
    shortBadge: "질문 만들기",
    levelHint: "Lv.2 ~ Lv.3",
    ready: true,
    previewTopics: ["앞으로 점프", "도우미 Do/Does", "궁금한 6가지 말", "Yes/No 대답"]
  },
  {
    stage: 4,
    titleKr: "그림으로 보는 위치와 덩어리",
    shortBadge: "위치와 괄호 치기",
    levelHint: "Lv.2 ~ Lv.4",
    ready: true,
    previewTopics: ["in/on/at 그림", "to/for/from/into", "across/through/over/under", "긴 문장 괄호 치기"]
  },
  {
    stage: 5,
    titleKr: "어제 · 지금 · 내일 시간 표현",
    shortBadge: "곧 공개",
    levelHint: "Lv.3 ~ Lv.5",
    ready: false,
    previewTopics: ["지금 vs 지금 하는 중", "어제 일 말하기", "내일 계획 말하기", "조동사 느낌"]
  },
  {
    stage: 6,
    titleKr: "문장의 5가지 모양",
    shortBadge: "곧 공개",
    levelHint: "Lv.4 ~ Lv.5",
    ready: false,
    previewTopics: ["느낌 말 이어주기", "누구에게 무엇을 주다", "상태 설명 더하기", "a와 the 구별"]
  },
  {
    stage: 7,
    titleKr: "문장 잇기와 비교하기",
    shortBadge: "곧 공개",
    levelHint: "Lv.5 ~ Lv.6",
    ready: false,
    previewTopics: ["두 문장 이어주기", "더 크다 · 가장 크다", "경험 말하기", "문장 속 질문"]
  },
  {
    stage: 8,
    titleKr: "to와 -ing로 문장 넓히기",
    shortBadge: "곧 공개",
    levelHint: "Lv.5 ~ Lv.7",
    ready: false,
    previewTopics: ["~하기 / ~하러", "what/where to", "동사 변신 구별", "가짜 주어 It"]
  },
  {
    stage: 9,
    titleKr: "입장 바꾸기와 긴 꾸밈",
    shortBadge: "곧 공개",
    levelHint: "Lv.6 ~ Lv.8",
    ready: false,
    previewTopics: ["받는 입장 말하기", "꾸밈 줄 붙이기", "who/which 연결", "상상하기"]
  },
  {
    stage: 10,
    titleKr: "중등 내신 실전 문장 훈련",
    shortBadge: "곧 공개",
    levelHint: "Lv.7 ~ 중등",
    ready: false,
    previewTopics: ["틀린 곳 찾기", "알맞은 모양 고르기", "두 문장 합치기", "문장 직접 쓰기"]
  }
];

export function isWarmupUnlocked(progress: {
  current_stage: number;
  completed_units?: string[];
}): boolean {
  return (progress.current_stage || 1) >= 2 || (progress.completed_units?.length || 0) >= 2;
}

export const GRAMMAR_UNITS: GrammarUnitDef[] = [
  // ========================= STAGE 1 (4 UNITS) =========================
  {
    id: "s1_u1",
    stage: 1,
    order: 1,
    titleKr: "누가 + 무엇을 해",
    shortPromptKr: "영어는 주인공을 말하고 바로 움직임을 말해요!",
    discovery: {
      visualKind: "order_flip",
      heroImage: "/assets/grammar/g_order_swim.png",
      leftLabel: "우리말 순서",
      leftEn: "포포가 -> 바다에서 -> 헤엄쳐요",
      leftKr: "움직이는 말이 맨 뒤에 나와요",
      rightLabel: "영어 순서",
      rightEn: "Popo -> swims -> in the sea",
      rightKr: "누가 하는지 먼저, 그다음 바로 움직임!",
      tipOneLine: "누가 하는지 먼저 말하고, 바로 무엇을 하는지 붙이면 영어 문장이 돼요."
    },
    storybookFocus: {
      posTargets: ["noun", "pron", "verb_action", "verb_be"],
      highlightTipKr: "단어 위에 손을 올리거나 눌러서 무슨 역할인지 확인해 보세요."
    },
    games: [
      {
        type: "drag_sort",
        promptKr: "주인공(이름)과 움직이는 말을 알맞은 상자에 끌어다 넣어요",
        bins: [
          { id: "who", labelKr: "주인공 (누구)", color: "sky" },
          { id: "act", labelKr: "움직임 (뭐 해)", color: "rose" }
        ],
        items: [
          { id: "cat", label: "cat", image: "/vocab-images/vb_cat.webp", targetBinId: "who" },
          { id: "swim", label: "swims", image: "/vocab-images/vb_swim.webp", targetBinId: "act" },
          { id: "dog", label: "dog", image: "/vocab-images/vb_dog.webp", targetBinId: "who" },
          { id: "jump", label: "jumps", image: "/vocab-images/vb_jump.webp", targetBinId: "act" }
        ],
        wrongHintKr: "누구인지 나타내는 이름(고양이, 강아지)은 왼쪽, 몸을 움직이는 말은 오른쪽 상자에 넣어요.",
        weakTag: "주어와 동사"
      },
      {
        type: "drag_train",
        promptKr: "단어 기차를 영어 순서대로 끌어다 놓아요",
        storyKr: "포포가 + 물고기를 + 봐요",
        image: "/assets/grammar/g_order_swim.png",
        slots: ["누가", "무엇을 해", "무엇을"],
        answerTokens: ["Popo", "sees", "fish."],
        wrongHintKr: "영어는 '누가' 다음에 바로 '무엇을 해(sees)'가 와요.",
        weakTag: "영어 어순"
      },
      {
        type: "bubble_tap",
        mode: "find_target",
        promptKr: "문장에서 '움직이는 말' 방울을 눌러 보세요",
        words: ["A", "little", "bird", "flies."],
        targetIndices: [3],
        badgeColor: "rose",
        wrongHintKr: "새(bird)가 무엇을 하고 있나요? 행동하는 단어를 눌러 보세요.",
        weakTag: "동사 찾기"
      },
      {
        type: "picture_choice",
        promptKr: "포포가 헤엄치는 그림과 어울리는 영어 순서 문장은?",
        image: "/assets/grammar/g_order_swim.png",
        options: [
          { label: "Popo swims fast.", value: "Popo swims fast." },
          { label: "Fast swims Popo.", value: "Fast swims Popo." },
          { label: "Popo fast swims.", value: "Popo fast swims." }
        ],
        answer: "Popo swims fast.",
        wrongHintKr: "주인공(Popo) 바로 옆에 움직임(swims)이 와야 자연스러운 영어 문장이에요.",
        weakTag: "영어 어순"
      }
    ]
  },
  {
    id: "s1_u2",
    stage: 1,
    order: 2,
    titleKr: "하나와 여럿",
    shortPromptKr: "하나면 앞에 a나 an을 붙이고, 여럿이면 뒤에 -s를 붙여요!",
    discovery: {
      visualKind: "plural_visual",
      heroImage: "/assets/grammar/g_one_vs_many.png",
      leftLabel: "딱 하나 있을 때",
      leftEn: "a star / an apple",
      leftKr: "한 개일 땐 앞에 a (모음 소리는 an)",
      leftImage: "/vocab-images/vb_apple.webp",
      rightLabel: "둘 이상 여러 개일 때",
      rightEn: "stars / apples",
      rightKr: "여럿이면 단어 뒤에 -s를 붙여서 알려줘요",
      rightImage: "/vocab-images/vb_star.webp",
      tipOneLine: "사과 하나는 an apple, 별이 여러 개면 stars처럼 개수에 따라 모양이 달라져요."
    },
    storybookFocus: {
      posTargets: ["det", "noun"],
      highlightTipKr: "책 속 이름 말 앞에 a가 있는지, 끝에 -s가 붙었는지 살펴보세요."
    },
    games: [
      {
        type: "drag_sort",
        promptKr: "하나인지 여럿인지 보고 상자에 끌어다 넣어요",
        bins: [
          { id: "one", labelKr: "딱 1개 (a / an)", color: "sky" },
          { id: "many", labelKr: "여러 개 (-s)", color: "amber" }
        ],
        items: [
          { id: "a_star", label: "a star", image: "/vocab-images/vb_star.webp", targetBinId: "one" },
          { id: "two_cats", label: "two cats", image: "/vocab-images/vb_cat.webp", targetBinId: "many" },
          { id: "an_apple", label: "an apple", image: "/vocab-images/vb_apple.webp", targetBinId: "one" },
          { id: "three_books", label: "three books", image: "/vocab-images/vb_book.webp", targetBinId: "many" }
        ],
        wrongHintKr: "앞에 a나 an이 있으면 1개! 단어 끝에 -s가 붙었으면 여러 개예요.",
        weakTag: "하나와 여럿"
      },
      {
        type: "picture_choice",
        promptKr: "사과 한 개 그림을 보고 빈칸에 알맞은 말을 고르세요",
        image: "/vocab-images/vb_apple.webp",
        sentenceWithBlank: "I see ______ apple.",
        options: [
          { label: "a", value: "a" },
          { label: "an", value: "an" },
          { label: "three", value: "three" }
        ],
        answer: "an",
        wrongHintKr: "apple은 '애' 하고 입을 벌리며 시작해서 앞에 an이 짝꿍이에요.",
        weakTag: "a와 an"
      },
      {
        type: "bubble_tap",
        mode: "fix_word",
        promptKr: "물고기가 아니라 별이 두 개예요! 틀린 단어를 고쳐주세요",
        words: ["Look", "at", "two", "star."],
        brokenIdx: 3,
        fixChoices: ["star", "stars", "a star"],
        answer: "stars",
        wrongHintKr: "two(두 개)처럼 여러 개일 때는 단어 끝에 -s를 붙여요.",
        weakTag: "여럿 -s"
      },
      {
        type: "drag_train",
        promptKr: "그림을 보고 영어 문장을 순서대로 만들어요",
        storyKr: "이것은 + 하나의 + 책 + 이에요",
        image: "/vocab-images/vb_book.webp",
        slots: ["이것은", "이다", "하나의", "책"],
        answerTokens: ["This", "is", "a", "book."],
        wrongHintKr: "This is 뒤에 하나를 뜻하는 a와 book을 순서대로 놓아 보세요.",
        weakTag: "하나와 여럿"
      }
    ]
  },
  {
    id: "s1_u3",
    stage: 1,
    order: 3,
    titleKr: "예쁘게 꾸며주는 말",
    shortPromptKr: "색깔, 크기, 기분으로 이름을 더 자세히 알려줘요!",
    discovery: {
      visualKind: "pos_blocks",
      heroImage: "/assets/grammar/g_adj_dressup.png",
      leftLabel: "꾸밈 없는 이름",
      leftEn: "a crab",
      leftKr: "어떤 게인지 아직 몰라요",
      leftImage: "/vocab-images/vb_small.webp",
      rightLabel: "꾸밈 옷 입히기",
      rightEn: "a happy red crab",
      rightKr: "색깔·크기·기분을 이름 바로 앞에 붙어요",
      rightImage: "/vocab-images/vb_big.webp",
      tipOneLine: "크다(big), 작다(small), 기쁘다(happy) 같은 말은 이름 바로 앞에서 꾸며줘요."
    },
    storybookFocus: {
      posTargets: ["adj", "noun"],
      highlightTipKr: "초록색으로 빛나는 꾸밈말이 어떤 이름을 꾸며주는지 눌러 보세요."
    },
    games: [
      {
        type: "drag_scene",
        promptKr: "그림에 딱 맞는 꾸밈 단어를 끌어다 붙여 보세요",
        targets: [
          { id: "t_big", image: "/vocab-images/vb_big.webp", answerSticker: "big" },
          { id: "t_small", image: "/vocab-images/vb_small.webp", answerSticker: "small" },
          { id: "t_happy", image: "/vocab-images/vb_happy.webp", answerSticker: "happy" }
        ],
        stickers: ["small", "happy", "big"],
        wrongHintKr: "크고 작고 웃는 그림의 느낌과 영어 단어를 다시 연결해 보세요.",
        weakTag: "꾸며주는 말"
      },
      {
        type: "bubble_tap",
        mode: "find_target",
        promptKr: "문장에서 '크기나 색깔을 알려주는 꾸밈말'을 찾아 눌러 보세요",
        words: ["We", "see", "a", "small", "bird."],
        targetIndices: [3],
        badgeColor: "emerald",
        wrongHintKr: "새(bird)가 어떤 모습인지 알려주는 말은 small이에요.",
        weakTag: "꾸며주는 말"
      },
      {
        type: "drag_train",
        promptKr: "행복한 고양이 한 마리를 순서대로 만들어 보세요",
        storyKr: "하나의 + 행복한 + 고양이",
        image: "/vocab-images/vb_happy.webp",
        slots: ["하나의", "꾸며주는 말", "이름"],
        answerTokens: ["a", "happy", "cat"],
        wrongHintKr: "꾸며주는 말(happy)은 이름(cat) 바로 앞에 놓아요.",
        weakTag: "꾸며주는 말 순서"
      },
      {
        type: "picture_choice",
        promptKr: "큰 고래 한 마리를 바르게 말한 카드는?",
        image: "/vocab-images/vb_big.webp",
        options: [
          { label: "a big whale", value: "a big whale" },
          { label: "a whale big", value: "a whale big" },
          { label: "big a whale", value: "big a whale" }
        ],
        answer: "a big whale",
        wrongHintKr: "a 뒤에 먼저 꾸며주는 말(big), 마지막에 이름(whale)이 와요.",
        weakTag: "꾸며주는 말 순서"
      }
    ]
  },
  {
    id: "s1_u4",
    stage: 1,
    order: 4,
    titleKr: "이어주는 다리 am · are · is",
    shortPromptKr: "주인공과 모습·기분을 이어주는 징검다리가 필요해요!",
    discovery: {
      visualKind: "be_bridge",
      heroImage: "/assets/grammar/g_be_bridge.png",
      leftLabel: "다리가 없으면 끊어져요",
      leftEn: "Popo happy.",
      leftKr: "그냥 두면 문장이 이어지지 않아요",
      rightLabel: "다리를 놓으면 완성",
      rightEn: "Popo is happy.",
      rightKr: "짝꿍에 따라 am · are · is를 가운데 놓아요",
      tipOneLine: "나(I)는 am, 너와 여러 명(You/We)은 are, 혼자(Popo/It)는 is 다리를 놓아요."
    },
    storybookFocus: {
      posTargets: ["verb_be"],
      highlightTipKr: "주인공과 기분·이름을 이어주는 am, are, is를 책에서 찾아보세요."
    },
    games: [
      {
        type: "drag_sort",
        promptKr: "누구에게 어떤 다리가 짝꿍인지 끌어다 놓아요",
        bins: [
          { id: "is", labelKr: "is (1명 / 1개)", color: "rose" },
          { id: "are", labelKr: "are (너 / 여럿)", color: "sky" }
        ],
        items: [
          { id: "he", label: "He", image: "/vocab-images/vb_he.webp", targetBinId: "is" },
          { id: "they", label: "They", image: "/vocab-images/vb_they.webp", targetBinId: "are" },
          { id: "she", label: "She", image: "/vocab-images/vb_she.webp", targetBinId: "is" },
          { id: "we", label: "We", image: "/vocab-images/vb_we.webp", targetBinId: "are" }
        ],
        wrongHintKr: "He나 She처럼 1명일 때는 is, We나 They처럼 여럿일 때는 are가 짝꿍이에요.",
        weakTag: "am are is 짝꿍"
      },
      {
        type: "bubble_tap",
        mode: "fix_word",
        promptKr: "문장 다리가 빠졌어요! 빈칸을 채워 이어 주세요",
        words: ["The", "cat", "___", "happy."],
        brokenIdx: 2,
        fixChoices: ["am", "is", "are"],
        answer: "is",
        wrongHintKr: "고양이 한 마리(The cat)는 혼자니까 is 다리가 어울려요.",
        weakTag: "am are is 짝꿍"
      },
      {
        type: "drag_train",
        promptKr: "다리 단어를 넣어 영어 문장을 완성해 보세요",
        storyKr: "우리는 + (이다) + 친구들",
        image: "/vocab-images/vb_friend.webp",
        slots: ["우리는", "연결 다리", "친구들"],
        answerTokens: ["We", "are", "friends."],
        wrongHintKr: "우리들(We) 여러 명은 가운데에 are 다리가 필요해요.",
        weakTag: "am are is 짝꿍"
      },
      {
        type: "picture_choice",
        promptKr: "빈칸에 들어갈 알맞은 연결 다리를 골라 보세요",
        image: "/vocab-images/vb_happy.webp",
        sentenceWithBlank: "I ______ happy.",
        options: [
          { label: "am", value: "am" },
          { label: "is", value: "is" },
          { label: "are", value: "are" }
        ],
        answer: "am",
        wrongHintKr: "나(I)의 단짝 다리는 언제나 am이에요.",
        weakTag: "am are is 짝꿍"
      }
    ]
  },

  // ========================= STAGE 2 (5 UNITS) =========================
  {
    id: "s2_u1",
    stage: 2,
    order: 1,
    titleKr: "단어의 4가지 역할 알기",
    shortPromptKr: "문장 속에서 단어마다 맡은 일이 달라요!",
    discovery: {
      visualKind: "pos_blocks",
      galleryItems: [
        { word: "cat (이름)", kr: "사람·동물·물건 이름", image: "/vocab-images/vb_cat.webp" },
        { word: "swim (움직임)", kr: "몸을 움직이는 행동", image: "/vocab-images/vb_swim.webp" },
        { word: "happy (꾸밈)", kr: "모습이나 기분 꾸미기", image: "/vocab-images/vb_happy.webp" },
        { word: "in / on (위치)", kr: "어디에 있는지 알려주기", image: "/vocab-images/vb_in.webp" }
      ],
      leftLabel: "이름 & 꾸미는 말",
      leftEn: "a happy dog",
      leftKr: "이름(dog)을 기분·모양(happy)이 꾸며요",
      leftImage: "/vocab-images/vb_dog.webp",
      rightLabel: "움직임 & 위치 말",
      rightEn: "runs in the park",
      rightKr: "무엇을 하는지, 어디에서 하는지 알려줘요",
      rightImage: "/vocab-images/vb_park.webp",
      tipOneLine: "문장은 이름, 움직임, 꾸미는 말, 위치 말이 모여 만들어져요."
    },
    storybookFocus: {
      posTargets: ["noun", "verb_action", "adj", "prep"],
      highlightTipKr: "각 단어 위에 마우스를 올리거나 눌러서 어떤 역할인지 확인해 보세요."
    },
    games: [
      {
        type: "drag_sort",
        promptKr: "단어 그림을 보고 이름 상자와 움직임 상자에 나눠 넣어요",
        bins: [
          { id: "noun", labelKr: "이름 말", color: "sky" },
          { id: "verb", labelKr: "움직임 말", color: "rose" },
          { id: "adj", labelKr: "꾸미는 말", color: "emerald" }
        ],
        items: [
          { id: "book", label: "book", image: "/vocab-images/vb_book.webp", targetBinId: "noun" },
          { id: "eat", label: "eat", image: "/vocab-images/vb_eat.webp", targetBinId: "verb" },
          { id: "big", label: "big", image: "/vocab-images/vb_big.webp", targetBinId: "adj" }
        ],
        wrongHintKr: "책(물건 이름), 먹다(행동), 크다(꾸며주는 느낌)로 나누어 생각해 보세요.",
        weakTag: "4가지 역할"
      },
      {
        type: "bubble_tap",
        mode: "find_target",
        promptKr: "문장에서 '어디에 있는지' 알려주는 앞말을 눌러 보세요",
        words: ["Popo", "plays", "in", "the", "park."],
        targetIndices: [2],
        badgeColor: "amber",
        wrongHintKr: "공원(the park) 앞에 붙어 장소를 알려주는 짧은 말은 in이에요.",
        weakTag: "4가지 역할"
      },
      {
        type: "drag_scene",
        promptKr: "그림에 어울리는 영어 단어를 끌어다 맞춰 보세요",
        targets: [
          { id: "s_sleep", image: "/vocab-images/vb_sleep.webp", answerSticker: "sleep" },
          { id: "s_play", image: "/vocab-images/vb_play.webp", answerSticker: "play" },
          { id: "s_run", image: "/vocab-images/vb_run.webp", answerSticker: "run" }
        ],
        stickers: ["play", "run", "sleep"],
        wrongHintKr: "잠자는 모습(sleep), 노는 모습(play), 달리는 모습(run)을 연결해 보세요.",
        weakTag: "움직임 말"
      },
      {
        type: "drag_train",
        promptKr: "작은 물고기가 헤엄치는 문장을 조립해 보세요",
        storyKr: "작은 + 물고기가 + 헤엄친다",
        image: "/vocab-images/vb_fish.webp",
        slots: ["꾸미는 말", "이름", "움직임"],
        answerTokens: ["Small", "fish", "swim."],
        wrongHintKr: "꾸며주는 말(Small)이 물고기(fish) 앞에 오고, 동작(swim)이 뒤에 와요.",
        weakTag: "4가지 역할"
      }
    ]
  },
  {
    id: "s2_u2",
    stage: 2,
    order: 2,
    titleKr: "가만히(is) vs 움직이기(swims)",
    shortPromptKr: "한 문장에 다리(is)와 움직임(swims)을 같이 쓰지 않아요!",
    discovery: {
      visualKind: "verb_types",
      heroImage: "/assets/grammar/g_be_vs_action.png",
      leftLabel: "기분이나 모습일 때",
      leftEn: "Popo is happy.",
      leftKr: "움직이지 않는 상태엔 is 다리를 써요",
      leftImage: "/vocab-images/vb_happy.webp",
      rightLabel: "몸을 움직일 때",
      rightEn: "Popo jumps.",
      rightKr: "직접 움직일 땐 is 없이 동작만 써요",
      rightImage: "/vocab-images/vb_jump.webp",
      tipOneLine: "'Popo is jumps'처럼 둘을 겹쳐 쓰지 말고, 다리나 움직임 중 하나만 골라요."
    },
    storybookFocus: {
      posTargets: ["verb_be", "verb_action"],
      highlightTipKr: "문장 속 단어가 가만히 있는 모습(is)인지 움직이는 행동인지 구별해 보세요."
    },
    games: [
      {
        type: "drag_sort",
        promptKr: "가만히 모습 말과 몸을 움직이는 말을 상자에 나눠 넣어요",
        bins: [
          { id: "state", labelKr: "가만히 모습 (다리 + 느낌)", color: "sky" },
          { id: "action", labelKr: "몸을 움직이기 (행동)", color: "rose" }
        ],
        items: [
          { id: "is_happy", label: "is happy", image: "/vocab-images/vb_happy.webp", targetBinId: "state" },
          { id: "swims", label: "swims", image: "/vocab-images/vb_swim.webp", targetBinId: "action" },
          { id: "is_sad", label: "is sad", image: "/vocab-images/vb_sad.webp", targetBinId: "state" },
          { id: "jumps", label: "jumps", image: "/vocab-images/vb_jump.webp", targetBinId: "action" }
        ],
        wrongHintKr: "기분이나 상태를 말할 때는 is를 쓰고, 헤엄치고 뛰는 행동은 움직임 상자에 넣어요.",
        weakTag: "상태와 행동"
      },
      {
        type: "picture_choice",
        promptKr: "그림처럼 물고기가 신나게 헤엄칠 때 바른 문장은?",
        image: "/vocab-images/vb_swim.webp",
        options: [
          { label: "Popo swims.", value: "Popo swims." },
          { label: "Popo is swims.", value: "Popo is swims." },
          { label: "Popo happy.", value: "Popo happy." }
        ],
        answer: "Popo swims.",
        wrongHintKr: "swims가 이미 움직이는 말이라 앞에 is가 들어가면 안 돼요.",
        weakTag: "상태와 행동"
      },
      {
        type: "bubble_tap",
        mode: "fix_word",
        promptKr: "날씨가 맑은 '상태'를 말할 때 빈칸에 무엇을 넣을까요?",
        words: ["Today", "___", "sunny."],
        brokenIdx: 1,
        fixChoices: ["is", "runs", "eats"],
        answer: "is",
        wrongHintKr: "화창한 상태(sunny)는 움직이는 행동이 아니므로 다리(is)가 이어줘요.",
        weakTag: "상태와 행동"
      },
      {
        type: "drag_train",
        promptKr: "아기 고래가 뛰는 문장을 순서대로 조립해 보세요",
        storyKr: "포포가 + 높이 + 뛰어요",
        image: "/vocab-images/vb_jump.webp",
        slots: ["누가", "움직임", "어떻게"],
        answerTokens: ["Popo", "jumps", "high."],
        wrongHintKr: "jumps가 움직이는 말이라 다리(is) 없이 바로 Popo 뒤에 와요.",
        weakTag: "상태와 행동"
      }
    ]
  },
  {
    id: "s2_u3",
    stage: 2,
    order: 3,
    titleKr: "혼자일 때 꼬리 -s",
    shortPromptKr: "나와 너를 빼고 주인공이 '혼자'면 동사 뒤에 -s를 달아요!",
    discovery: {
      visualKind: "verb_s",
      heroImage: "/assets/grammar/g_alone_s.png",
      leftLabel: "나 · 너 · 여럿일 때",
      leftEn: "I swim / They swim",
      leftKr: "여럿이 함께면 원래 모양 그대로",
      leftImage: "/vocab-images/vb_they.webp",
      rightLabel: "다른 누군가 '혼자'일 때",
      rightEn: "He swims / She swims",
      rightKr: "혼자 헤엄칠 땐 뒤에 귀여운 -s 꼬리",
      rightImage: "/vocab-images/vb_he.webp",
      tipOneLine: "나(I)와 너(You)가 아닌 친구가 딱 1명일 때만 움직임 뒤에 -s를 붙여요."
    },
    storybookFocus: {
      posTargets: ["verb_action"],
      highlightTipKr: "주인공이 1명일 때 움직임 말 끝에 -s가 붙었는지 찾아보세요."
    },
    games: [
      {
        type: "drag_sort",
        promptKr: "주인공을 보고 -s가 붙는지 그대로인지 상자에 넣어요",
        bins: [
          { id: "plain", labelKr: "그대로 (swim)", color: "sky" },
          { id: "with_s", labelKr: "혼자 꼬리 (swims)", color: "rose" }
        ],
        items: [
          { id: "i_item", label: "I", image: "/vocab-images/vb_i.webp", targetBinId: "plain" },
          { id: "he_item", label: "He", image: "/vocab-images/vb_he.webp", targetBinId: "with_s" },
          { id: "they_item", label: "They", image: "/vocab-images/vb_they.webp", targetBinId: "plain" },
          { id: "she_item", label: "She", image: "/vocab-images/vb_she.webp", targetBinId: "with_s" }
        ],
        wrongHintKr: "I, You, We, They는 그대로! He, She, It, Popo처럼 혼자일 땐 -s가 붙어요.",
        weakTag: "혼자 꼬리 -s"
      },
      {
        type: "picture_choice",
        promptKr: "그림처럼 강아지 한 마리가 달려갈 때 알맞은 말은?",
        image: "/vocab-images/vb_run.webp",
        sentenceWithBlank: "A dog ______ fast.",
        options: [
          { label: "run", value: "run" },
          { label: "runs", value: "runs" },
          { label: "running", value: "running" }
        ],
        answer: "runs",
        wrongHintKr: "강아지 한 마리(A dog)는 혼자라서 run 뒤에 -s가 필요해요.",
        weakTag: "혼자 꼬리 -s"
      },
      {
        type: "bubble_tap",
        mode: "fix_word",
        promptKr: "새들이 여러 마리(Birds)인데 꼬리가 잘못 붙었어요. 고쳐주세요",
        words: ["Two", "birds", "sings", "happily."],
        brokenIdx: 2,
        fixChoices: ["sings", "sing", "is sing"],
        answer: "sing",
        wrongHintKr: "Two birds(두 마리)는 여럿이라 -s 꼬리를 떼고 sing으로 써요.",
        weakTag: "혼자 꼬리 -s"
      },
      {
        type: "drag_train",
        promptKr: "그림을 보고 문장을 조립해 보세요",
        storyKr: "그녀는 + 학교에 + 가요",
        image: "/vocab-images/vb_she.webp",
        slots: ["그녀는", "간다", "어디로"],
        answerTokens: ["She", "goes", "to school."],
        wrongHintKr: "그녀(She) 혼자라서 go 끝에 -es(goes)가 붙어요.",
        weakTag: "혼자 꼬리 -s"
      }
    ]
  },
  {
    id: "s2_u4",
    stage: 2,
    order: 4,
    titleKr: "자리마다 달라지는 I · my · me",
    shortPromptKr: "앞자리(내가), 꾸밈자리(내 것), 뒷자리(나를)에 따라 모양이 바뀌어요!",
    discovery: {
      visualKind: "pronoun_seat",
      leftLabel: "주인공 자리 / 내 것 자리",
      leftEn: "I play / my book",
      leftKr: "앞에선 I, 물건 앞엔 my를 써요",
      leftImage: "/vocab-images/vb_i.webp",
      rightLabel: "동작이나 말 뒤 자리",
      rightEn: "Look at me!",
      rightKr: "동작이나 at 뒤에서는 me로 바뀌어요",
      rightImage: "/vocab-images/vb_you.webp",
      tipOneLine: "'Look at I'가 아니라 'Look at me'처럼 뒤 자리에 오면 모양이 달라져요."
    },
    storybookFocus: {
      posTargets: ["pron"],
      highlightTipKr: "I와 me, he와 him처럼 사람 이름이 어느 자리에 있는지 눌러 보세요."
    },
    games: [
      {
        type: "drag_scene",
        promptKr: "그림 속 인물에 맞는 영어 이름을 끌어다 놓아요",
        targets: [
          { id: "p_he", image: "/vocab-images/vb_he.webp", answerSticker: "he" },
          { id: "p_she", image: "/vocab-images/vb_she.webp", answerSticker: "she" },
          { id: "p_they", image: "/vocab-images/vb_they.webp", answerSticker: "they" }
        ],
        stickers: ["they", "he", "she"],
        wrongHintKr: "남자 한 명은 he, 여자 한 명은 she, 여럿이 함께 있으면 they예요.",
        weakTag: "대신 부르는 말"
      },
      {
        type: "picture_choice",
        promptKr: "'나를 봐!' 할 때 at 뒤에 들어갈 알맞은 말은?",
        image: "/vocab-images/vb_i.webp",
        sentenceWithBlank: "Look at ______!",
        options: [
          { label: "I", value: "I" },
          { label: "my", value: "my" },
          { label: "me", value: "me" }
        ],
        answer: "me",
        wrongHintKr: "문장 맨 앞이 아니라 at 뒷자리에 올 때는 me를 써요.",
        weakTag: "대신 부르는 말"
      },
      {
        type: "bubble_tap",
        mode: "fix_word",
        promptKr: "'도와주다' 뒷자리 모양이 어색해요. 알맞게 고쳐주세요",
        words: ["Popo", "helps", "they."],
        brokenIdx: 2,
        fixChoices: ["they", "their", "them"],
        answer: "them",
        wrongHintKr: "도움을 받는 뒷자리에는 they 대신 them이 와요.",
        weakTag: "대신 부르는 말"
      },
      {
        type: "drag_train",
        promptKr: "그의 책을 보여 주는 문장을 만들어 보세요",
        storyKr: "이것은 + 그의 + 책 + 이에요",
        image: "/vocab-images/vb_book.webp",
        slots: ["이것은", "이다", "누구의", "책"],
        answerTokens: ["This", "is", "his", "book."],
        wrongHintKr: "'그의'라는 뜻으로 물건을 꾸밀 때는 he 대신 his를 써요.",
        weakTag: "대신 부르는 말"
      }
    ]
  },
  {
    id: "s2_u5",
    stage: 2,
    order: 5,
    titleKr: "'있다'가 두 가지: have vs There is",
    shortPromptKr: "내가 가지고 있으면 have, 거기에 놓여 있으면 There is예요!",
    discovery: {
      visualKind: "have_vs_there",
      heroImage: "/assets/grammar/g_have_vs_there.png",
      leftLabel: "내가 손에 가지고 있다",
      leftEn: "I have a box.",
      leftKr: "누군가 직접 갖고 있을 때 have를 써요",
      leftImage: "/vocab-images/vb_have.webp",
      rightLabel: "거기에 놓여 있다",
      rightEn: "There is a box.",
      rightKr: "어딘가에 놓여 있거나 있을 땐 There is",
      rightImage: "/vocab-images/vb_box.webp",
      tipOneLine: "우리말엔 둘 다 '있다'지만, 가졌을 땐 have, 놓여 있을 땐 There is를 써요."
    },
    storybookFocus: {
      posTargets: ["verb_action", "verb_be"],
      highlightTipKr: "이야기 속 인물이 가지고 있는지, 어딘가에 놓여 있는지 살펴보세요."
    },
    games: [
      {
        type: "drag_sort",
        promptKr: "내 손에 쥔 것과 거기 놓인 것을 상자에 나눠 넣어요",
        bins: [
          { id: "have", labelKr: "가지고 있다 (have)", color: "sky" },
          { id: "there", labelKr: "놓여 있다 (There is/are)", color: "amber" }
        ],
        items: [
          { id: "h1", label: "I have a book", image: "/vocab-images/vb_book.webp", targetBinId: "have" },
          { id: "t1", label: "There is a box", image: "/vocab-images/vb_box.webp", targetBinId: "there" },
          { id: "h2", label: "You have an apple", image: "/vocab-images/vb_apple.webp", targetBinId: "have" },
          { id: "t2", label: "There are stars", image: "/vocab-images/vb_star.webp", targetBinId: "there" }
        ],
        wrongHintKr: "누가 직접 가진 말에는 have가, 장소에 놓여 있는 말에는 There is가 들어 있어요.",
        weakTag: "have vs There is"
      },
      {
        type: "picture_choice",
        promptKr: "그림처럼 모래 바닥에 보물 상자 하나가 놓여 있어요",
        image: "/assets/grammar/g_have_vs_there.png",
        sentenceWithBlank: "______ a treasure chest on the sand.",
        options: [
          { label: "I have", value: "I have" },
          { label: "There is", value: "There is" },
          { label: "There are", value: "There are" }
        ],
        answer: "There is",
        wrongHintKr: "바닥에 상자 1개가 놓여 있으니 There is가 어울려요.",
        weakTag: "have vs There is"
      },
      {
        type: "bubble_tap",
        mode: "fix_word",
        promptKr: "공원에 나무가 아니라 별이 여러 개 있어요! 알맞게 고쳐주세요",
        words: ["There", "is", "many", "stars."],
        brokenIdx: 1,
        fixChoices: ["is", "are", "have"],
        answer: "are",
        wrongHintKr: "별들이 여러 개(stars)일 때는 is가 아니라 are와 짝꿍이에요.",
        weakTag: "There is vs are"
      },
      {
        type: "drag_train",
        promptKr: "나는 사과를 가지고 있는 문장을 만들어 보세요",
        storyKr: "나는 + 가지고 있다 + 하나의 + 사과",
        image: "/vocab-images/vb_apple.webp",
        slots: ["누가", "가졌다", "하나", "사과"],
        answerTokens: ["I", "have", "an", "apple."],
        wrongHintKr: "내가 손에 쥐고 있으니 I 다음에 have가 나와요.",
        weakTag: "have vs There is"
      }
    ]
  },

  // ========================= STAGE 3 (6 UNITS) =========================
  {
    id: "s3_u1",
    stage: 3,
    order: 1,
    titleKr: "be동사 앞으로 점프",
    shortPromptKr: "am · are · is가 맨 앞으로 껑충 뛰면 질문이 돼요!",
    discovery: {
      visualKind: "be_jump",
      heroImage: "/assets/grammar/g_jump_question.png",
      leftLabel: "그냥 말할 때",
      leftEn: "Popo is happy.",
      leftKr: "다리(is)가 가운데에 있어요",
      rightLabel: "물어볼 때",
      rightEn: "Is Popo happy?",
      rightKr: "is가 맨 앞으로 점프하면 질문 끝",
      tipOneLine: "궁금해서 물어볼 땐 문장 가운데 있던 is나 are가 맨 앞으로 껑충 뛰어나가요."
    },
    storybookFocus: {
      posTargets: ["verb_be"],
      highlightTipKr: "물음표가 있는 문장에서 is나 are가 맨 앞에 나와 있는지 찾아보세요."
    },
    games: [
      {
        type: "drag_jump",
        mode: "move_front",
        promptKr: "질문 문장으로 만들려면 어떤 단어를 맨 앞 점프 칸으로 옮길까요?",
        sentenceTokens: ["Popo", "is", "happy"],
        movableIndex: 1,
        resultTokens: ["Is", "Popo", "happy?"],
        wrongHintKr: "가운데 연결 다리인 is를 잡아서 맨 앞 점선 칸으로 끌어다 놓아 보세요.",
        weakTag: "be동사 질문"
      },
      {
        type: "drag_jump",
        mode: "move_front",
        promptKr: "'You are ready.'를 질문으로 바꿔보세요",
        sentenceTokens: ["You", "are", "ready"],
        movableIndex: 1,
        resultTokens: ["Are", "you", "ready?"],
        wrongHintKr: "are를 맨 앞 점프 칸으로 옮기면 물어보는 문장이 돼요.",
        weakTag: "be동사 질문"
      },
      {
        type: "bubble_tap",
        mode: "fix_word",
        promptKr: "주인공(You)에 맞는 질문 다리로 고쳐주세요",
        words: ["Is", "you", "sleepy", "now?"],
        brokenIdx: 0,
        fixChoices: ["Is", "Are", "Am"],
        answer: "Are",
        wrongHintKr: "너(you)와 짝꿍인 다리는 Are예요.",
        weakTag: "be동사 질문"
      },
      {
        type: "drag_train",
        promptKr: "'물이 차갑지 않아요' 부정 문장을 조립해요",
        storyKr: "그 물은 + 아니다 + 차가운",
        image: "/vocab-images/vb_water.webp",
        slots: ["무엇이", "다리", "아니다", "차가운"],
        answerTokens: ["The water", "is", "not", "cold."],
        wrongHintKr: "아니다(not)는 항상 다리(is) 바로 뒤에 붙여요.",
        weakTag: "be동사 부정"
      }
    ]
  },
  {
    id: "s3_u2",
    stage: 3,
    order: 2,
    titleKr: "도우미 Do · Does 출동",
    shortPromptKr: "움직이는 말은 혼자 못 뛰어서 Do/Does가 앞에 서줘요!",
    discovery: {
      visualKind: "do_shield",
      heroImage: "/assets/grammar/g_helper_shield.png",
      leftLabel: "그냥 말할 때",
      leftEn: "Popo swims fast.",
      leftKr: "움직임 말은 제자리에 그대로 있어요",
      leftImage: "/vocab-images/vb_swim.webp",
      rightLabel: "도우미가 앞에 설 때",
      rightEn: "Does Popo swim fast?",
      rightKr: "Does가 -s를 가져가면 뒤엔 원래 모양 swim",
      rightImage: "/vocab-images/vb_do.webp",
      tipOneLine: "일반 움직임으로 물어볼 땐 맨 앞에 Do나 혼자용 Does 도우미가 먼저 나와요."
    },
    storybookFocus: {
      posTargets: ["aux", "verb_action"],
      highlightTipKr: "Do나 Does가 나오면 뒤에 오는 움직임 말이 원래 모양인지 보세요."
    },
    games: [
      {
        type: "drag_jump",
        mode: "drop_helper",
        promptKr: "혼자인 포포(Popo)에게 어울리는 도우미를 맨 앞에 끌어다 놓아요",
        sentenceTokens: ["Popo", "swims", "fast"],
        helperChoices: ["Do", "Does", "Is"],
        correctHelper: "Does",
        resultTokens: ["Does", "Popo", "swim", "fast?"],
        wrongHintKr: "Popo 한 마리이고 swims(움직임)가 있으니 Does 도우미가 앞으로 나와요.",
        weakTag: "Do Does 도우미"
      },
      {
        type: "drag_jump",
        mode: "drop_helper",
        promptKr: "너(you)에게 물어볼 때 필요한 도우미를 끌어다 놓아요",
        sentenceTokens: ["you", "like", "fish"],
        helperChoices: ["Do", "Does", "Are"],
        correctHelper: "Do",
        resultTokens: ["Do", "you", "like", "fish?"],
        wrongHintKr: "like(좋아하다)는 움직이는 말이고 주인공이 you라서 Do가 어울려요.",
        weakTag: "Do Does 도우미"
      },
      {
        type: "bubble_tap",
        mode: "fix_word",
        promptKr: "Does가 이미 -s를 챙겼어요! 뒤 단어를 원래 모양으로 고쳐요",
        words: ["Does", "the", "cat", "jumps", "high?"],
        brokenIdx: 3,
        fixChoices: ["jumps", "jump", "jumping"],
        answer: "jump",
        wrongHintKr: "맨 앞 Does가 꼬리(-s)를 가져갔으니 뒤에는 원래 모양 jump만 써요.",
        weakTag: "Do Does 도우미"
      },
      {
        type: "picture_choice",
        promptKr: "그녀는 사과를 먹지 않을 때 빈칸에 알맞은 말은?",
        image: "/vocab-images/vb_she.webp",
        sentenceWithBlank: "She ______ eat apples.",
        options: [
          { label: "don't", value: "don't" },
          { label: "doesn't", value: "doesn't" },
          { label: "isn't", value: "isn't" }
        ],
        answer: "doesn't",
        wrongHintKr: "eat(먹다)가 움직이는 말이고 She 혼자라서 doesn't를 써요.",
        weakTag: "don't doesn't"
      }
    ]
  },
  {
    id: "s3_u3",
    stage: 3,
    order: 3,
    titleKr: "궁금한 6가지 질문 단어",
    shortPromptKr: "궁금한 단어(무엇·누구·어디·언제·왜·어떻게)를 맨 앞에 놓아요!",
    discovery: {
      visualKind: "wh_six",
      galleryItems: [
        { word: "What", kr: "무엇", image: "/vocab-images/vb_what.webp" },
        { word: "Who", kr: "누구", image: "/vocab-images/vb_who.webp" },
        { word: "Where", kr: "어디", image: "/vocab-images/vb_where.webp" },
        { word: "When", kr: "언제", image: "/vocab-images/vb_when.webp" },
        { word: "Why", kr: "왜", image: "/vocab-images/vb_why.webp" },
        { word: "How", kr: "어떻게", image: "/vocab-images/vb_how.webp" }
      ],
      leftLabel: "무엇 · 누구 · 어디",
      leftEn: "What · Who · Where",
      leftKr: "궁금한 열쇠 단어를 가장 먼저 말해요",
      rightLabel: "질문 만들기 공식",
      rightEn: "Where + do you live?",
      rightKr: "궁금한 말 다음엔 항상 do/does나 is/are가 나와요",
      tipOneLine: "궁금한 단어 6가지를 맨 앞에 두고, 바로 뒤를 질문 순서로 이어줘요."
    },
    storybookFocus: {
      posTargets: ["adv", "pron", "aux"],
      highlightTipKr: "What, Where, Who 같은 질문 단어를 눌러 보고 뜻을 떠올려 보세요."
    },
    games: [
      {
        type: "drag_scene",
        promptKr: "그림을 보고 딱 맞는 질문 단어를 끌어다 붙여 보세요",
        targets: [
          { id: "w_who", image: "/vocab-images/vb_who.webp", answerSticker: "Who" },
          { id: "w_where", image: "/vocab-images/vb_where.webp", answerSticker: "Where" },
          { id: "w_when", image: "/vocab-images/vb_when.webp", answerSticker: "When" }
        ],
        stickers: ["Where", "When", "Who"],
        wrongHintKr: "누구(Who), 어디 지도(Where), 언제 시계(When) 그림을 떠올려 보세요.",
        weakTag: "질문 단어 뜻"
      },
      {
        type: "drag_scene",
        promptKr: "나머지 세 질문 단어도 그림에 맞춰 끌어다 놓아요",
        targets: [
          { id: "w_what", image: "/vocab-images/vb_what.webp", answerSticker: "What" },
          { id: "w_why", image: "/vocab-images/vb_why.webp", answerSticker: "Why" },
          { id: "w_how", image: "/vocab-images/vb_how.webp", answerSticker: "How" }
        ],
        stickers: ["How", "What", "Why"],
        wrongHintKr: "무엇인지 궁금한 것(What), 이유(Why), 방법(How)을 그림과 이어보세요.",
        weakTag: "질문 단어 뜻"
      },
      {
        type: "drag_train",
        promptKr: "'무엇을 보니?' 질문을 순서대로 만들어 보세요",
        storyKr: "무엇을 + 도우미 + 너 + 보다?",
        image: "/vocab-images/vb_what.webp",
        slots: ["궁금한 말", "도우미", "누가", "보다"],
        answerTokens: ["What", "do", "you", "see?"],
        wrongHintKr: "What 바로 뒤에 도우미(do)가 먼저 오고 you see가 뒤따라와요.",
        weakTag: "질문 순서"
      },
      {
        type: "bubble_tap",
        mode: "fix_word",
        promptKr: "궁금한 말 뒤에 도우미가 빠졌어요! 바르게 채워 주세요",
        words: ["Where", "___", "go?"],
        brokenIdx: 1,
        fixChoices: ["you", "do you", "are you"],
        answer: "do you",
        wrongHintKr: "go(가다)가 움직이는 말이라서 질문할 땐 do you가 필요해요.",
        weakTag: "질문 순서"
      }
    ]
  },
  {
    id: "s3_u4",
    stage: 3,
    order: 4,
    titleKr: "How 친구들 (몇 살 · 몇 개 · 얼마)",
    shortPromptKr: "How가 옆 단어와 손을 잡으면 개수, 나이, 길이를 물을 수 있어요!",
    discovery: {
      visualKind: "how_extend",
      leftLabel: "하나씩 셀 수 있을 때",
      leftEn: "How many stars?",
      leftKr: "사과, 별, 친구처럼 셀 수 있으면 many",
      leftImage: "/vocab-images/vb_star.webp",
      rightLabel: "물처럼 못 세거나 가격을 물을 때",
      rightEn: "How much water?",
      rightKr: "물이나 돈, 가격은 much와 짝꿍이에요",
      rightImage: "/vocab-images/vb_water.webp",
      tipOneLine: "몇 살은 How old, 하나씩 세는 건 How many, 물이나 가격은 How much예요."
    },
    storybookFocus: {
      posTargets: ["adv", "adj"],
      highlightTipKr: "How 뒤에 어떤 단어가 붙어 한 덩어리가 되는지 살펴보세요."
    },
    games: [
      {
        type: "drag_sort",
        promptKr: "셀 수 있는 것(How many)과 없는 것(How much)을 나눠 넣어요",
        bins: [
          { id: "many", labelKr: "셀 수 있어요 (How many)", color: "sky" },
          { id: "much", labelKr: "못 세요 · 가격 (How much)", color: "amber" }
        ],
        items: [
          { id: "apples", label: "apples", image: "/vocab-images/vb_apple.webp", targetBinId: "many" },
          { id: "water", label: "water", image: "/vocab-images/vb_water.webp", targetBinId: "much" },
          { id: "books", label: "books", image: "/vocab-images/vb_book.webp", targetBinId: "many" }
        ],
        wrongHintKr: "사과와 책은 한 개 두 개 셀 수 있지만, 물(water)은 셀 수 없어요.",
        weakTag: "How many vs much"
      },
      {
        type: "picture_choice",
        promptKr: "'너 몇 살이니?' 물어볼 때 빈칸에 알맞은 말은?",
        image: "/vocab-images/vb_you.webp",
        sentenceWithBlank: "______ are you?",
        options: [
          { label: "How old", value: "How old" },
          { label: "How many", value: "How many" },
          { label: "How much", value: "How much" }
        ],
        answer: "How old",
        wrongHintKr: "나이를 물어볼 때는 old와 손을 잡아 How old라고 해요.",
        weakTag: "How 확장"
      },
      {
        type: "drag_train",
        promptKr: "'이거 얼마예요?' 질문 문장을 조립해 보세요",
        storyKr: "얼마나(가격) + 인가요 + 이것은?",
        image: "/vocab-images/vb_how.webp",
        slots: ["어떻게", "많은/가격", "이다", "이것은"],
        answerTokens: ["How", "much", "is", "this?"],
        wrongHintKr: "How와 much가 떨어지지 않고 맨 앞에 같이 서요.",
        weakTag: "How many vs much"
      },
      {
        type: "bubble_tap",
        mode: "fix_word",
        promptKr: "물(water) 앞에는 many를 쓸 수 없어요. 알맞게 고쳐주세요",
        words: ["How", "many", "water", "do", "we", "need?"],
        brokenIdx: 1,
        fixChoices: ["many", "much", "old"],
        answer: "much",
        wrongHintKr: "물처럼 액체는 How much와 짝꿍이에요.",
        weakTag: "How many vs much"
      }
    ]
  },
  {
    id: "s3_u5",
    stage: 3,
    order: 5,
    titleKr: "Who가 주인공일 때 (Who swims?)",
    shortPromptKr: "'누가 해?'처럼 궁금한 말 자체가 주인공이면 Do 없이 바로 말해요!",
    discovery: {
      visualKind: "who_subject",
      leftLabel: "'누가' 하는지 궁금할 때",
      leftEn: "Who swims fast?",
      leftKr: "Who가 주인공 자리! 바로 움직임(-s)이 와요",
      leftImage: "/vocab-images/vb_who.webp",
      rightLabel: "누구 '를' 만나는지 궁금할 때",
      rightEn: "Who do you help?",
      rightKr: "주인공(you)이 따로 있으면 도우미 do가 나와요",
      rightImage: "/vocab-images/vb_you.webp",
      tipOneLine: "Who 자체가 주인공 자리를 차지했다면 do/does 없이 바로 동사(-s)가 나와요."
    },
    storybookFocus: {
      posTargets: ["pron", "verb_action"],
      highlightTipKr: "Who나 What 바로 뒤에 동사가 오는 문장이 있는지 살펴보세요."
    },
    games: [
      {
        type: "picture_choice",
        promptKr: "'누가 포포를 좋아하나요?' 바르게 말한 문장은?",
        image: "/vocab-images/vb_who.webp",
        options: [
          { label: "Who likes Popo?", value: "Who likes Popo?" },
          { label: "Who does like Popo?", value: "Who does like Popo?" },
          { label: "Who like Popo?", value: "Who like Popo?" }
        ],
        answer: "Who likes Popo?",
        wrongHintKr: "Who가 주인공이라서 does가 안 나오고 바로 likes(-s)를 써요.",
        weakTag: "주인공 질문 Who"
      },
      {
        type: "bubble_tap",
        mode: "fix_word",
        promptKr: "What 자체가 주인공이에요! 빈칸에 알맞은 모양을 고르세요",
        words: ["What", "___", "in", "the", "sea?"],
        brokenIdx: 1,
        fixChoices: ["lives", "does live", "live"],
        answer: "lives",
        wrongHintKr: "What 혼자 주인공일 때는 도우미 없이 바로 -s가 붙은 lives가 와요.",
        weakTag: "주인공 질문 Who"
      },
      {
        type: "drag_train",
        promptKr: "'누가 상자를 여나요?' 질문을 순서대로 만들어 보세요",
        storyKr: "누가 + 연다 + 그 상자를?",
        image: "/vocab-images/vb_box.webp",
        slots: ["누가", "연다", "그 상자를"],
        answerTokens: ["Who", "opens", "the box?"],
        wrongHintKr: "Who가 바로 주인공이라 뒤에 opens가 바로 이어져요.",
        weakTag: "주인공 질문 Who"
      },
      {
        type: "picture_choice",
        promptKr: "'너는 누구를 돕고 싶니?'처럼 주인공(you)이 따로 있는 질문은?",
        image: "/vocab-images/vb_friend.webp",
        options: [
          { label: "Who helps you?", value: "Who helps you?" },
          { label: "Who do you help?", value: "Who do you help?" }
        ],
        answer: "Who do you help?",
        wrongHintKr: "너(you)라는 주인공이 따로 들어갈 때는 do 도우미가 함께 와요.",
        weakTag: "주인공 질문 Who"
      }
    ]
  },
  {
    id: "s3_u6",
    stage: 3,
    order: 6,
    titleKr: "하자!(Let's) & Yes/No 대답 규칙",
    shortPromptKr: "사실이 맞으면 무조건 Yes, 아니면 무조건 No라고 대답해요!",
    discovery: {
      visualKind: "neg_yes_no",
      leftLabel: "함께 하자고 말할 때",
      leftEn: "Look! / Let's swim!",
      leftKr: "Let's 뒤에는 항상 원래 모양 동사가 와요",
      leftImage: "/vocab-images/vb_play.webp",
      rightLabel: "Don't you like apples?",
      rightEn: "좋아하면 Yes! / 안 좋아하면 No!",
      rightKr: "질문에 not이 들어 있어도 내 마음이 기준이에요",
      rightImage: "/vocab-images/vb_apple.webp",
      tipOneLine: "'사과 안 좋아해?'라고 물어도 내가 사과를 좋아하면 영어 대답은 항상 Yes예요."
    },
    storybookFocus: {
      posTargets: ["verb_action"],
      highlightTipKr: "책 속에서 'Look!', 'Let's ~!' 같은 말과 대답을 찾아보세요."
    },
    games: [
      {
        type: "picture_choice",
        promptKr: "질문: 'Don't you like apples?' 사과를 진짜 좋아할 때 내 대답은?",
        image: "/vocab-images/vb_apple.webp",
        options: [
          { label: "Yes, I do.", value: "Yes, I do." },
          { label: "No, I do.", value: "No, I do." },
          { label: "No, I don't.", value: "No, I don't." }
        ],
        answer: "Yes, I do.",
        wrongHintKr: "사과를 좋아한다는 사실이 맞으면 질문과 상관없이 무조건 Yes, I do예요.",
        weakTag: "Yes No 대답"
      },
      {
        type: "picture_choice",
        promptKr: "질문: 'Aren't you sleepy?' 나는 하나도 안 졸려요!",
        image: "/vocab-images/vb_play.webp",
        options: [
          { label: "Yes, I'm not.", value: "Yes, I'm not." },
          { label: "No, I'm not.", value: "No, I'm not." },
          { label: "Yes, I am.", value: "Yes, I am." }
        ],
        answer: "No, I'm not.",
        wrongHintKr: "졸리지 않다면 뒤가 not이므로 앞에도 똑같이 No가 와야 해요.",
        weakTag: "Yes No 대답"
      },
      {
        type: "bubble_tap",
        mode: "fix_word",
        promptKr: "'함께 학교 가자!'에서 Let's 뒤 단어를 바르게 고쳐주세요",
        words: ["Let's", "going", "to", "school!"],
        brokenIdx: 1,
        fixChoices: ["going", "goes", "go"],
        answer: "go",
        wrongHintKr: "Let's 뒤에는 꾸미지 않은 원래 모양(go)만 올 수 있어요.",
        weakTag: "Let's 함께하기"
      },
      {
        type: "drag_train",
        promptKr: "'저 공원을 봐!' 말하기 문장을 순서대로 조립해 보세요",
        storyKr: "봐라 + 저 + 공원을!",
        image: "/vocab-images/vb_park.webp",
        slots: ["동작", "방향", "공원"],
        answerTokens: ["Look", "at", "the park!"],
        wrongHintKr: "'봐!' 하고 시킬 때는 주인공 없이 Look부터 바로 시작해요.",
        weakTag: "명령문"
      }
    ]
  },

  // ========================= STAGE 4 (5 UNITS) =========================
  {
    id: "s4_u1",
    stage: 4,
    order: 1,
    titleKr: "그림으로 보는 in · on · at",
    shortPromptKr: "상자 속은 in, 표면에 딱 붙으면 on, 콕 한 점은 at이에요!",
    discovery: {
      visualKind: "prep_trio",
      galleryItems: [
        { word: "in", kr: "상자 안쪽에 쏙", image: "/vocab-images/vb_in.webp" },
        { word: "on", kr: "위에 딱 붙어 있음", image: "/vocab-images/vb_on.webp" },
        { word: "at", kr: "지도나 시계 위 한 점", image: "/vocab-images/vb_at.webp" }
      ],
      leftLabel: "안쪽 in · 표면 on",
      leftEn: "in the box / on the table",
      leftKr: "둘러싸인 안은 in, 바닥·책상 위는 on",
      leftImage: "/vocab-images/vb_in.webp",
      rightLabel: "딱 한 지점 at",
      rightEn: "at school / at 8:00",
      rightKr: "정확한 장소나 시각 한 점을 콕 찍어요",
      rightImage: "/vocab-images/vb_at.webp",
      tipOneLine: "각 그림 카드를 눌러보면 in, on, at의 느낌을 한눈에 알 수 있어요."
    },
    storybookFocus: {
      posTargets: ["prep"],
      showBrackets: true,
      highlightTipKr: "장소나 시간 앞에 나온 노란 말(in, on, at)을 눌러 그림을 떠올려 보세요."
    },
    games: [
      {
        type: "drag_scene",
        promptKr: "그림을 보고 딱 맞는 위치 스티커를 끌어다 붙여 보세요",
        targets: [
          { id: "p_in", image: "/vocab-images/vb_in.webp", answerSticker: "in" },
          { id: "p_on", image: "/vocab-images/vb_on.webp", answerSticker: "on" },
          { id: "p_at", image: "/vocab-images/vb_at.webp", answerSticker: "at" }
        ],
        stickers: ["on", "at", "in"],
        wrongHintKr: "상자 안쪽(in), 표면 위(on), 딱 그 지점(at) 그림을 잘 살펴보세요.",
        weakTag: "in on at 그림"
      },
      {
        type: "picture_choice",
        promptKr: "상자 그림을 보고 빈칸에 알맞은 말을 고르세요",
        image: "/vocab-images/vb_in.webp",
        sentenceWithBlank: "The toys are ______ the box.",
        options: [
          { label: "in", value: "in" },
          { label: "on", value: "on" },
          { label: "at", value: "at" }
        ],
        answer: "in",
        wrongHintKr: "장난감이 상자 뚜껑 안쪽에 들어 있으니 in이에요.",
        weakTag: "in on at 그림"
      },
      {
        type: "bubble_tap",
        mode: "fix_word",
        promptKr: "일요일(Sunday)처럼 달력 한 칸에 딱 붙은 날은 무슨 말과 짝일까요?",
        words: ["We", "play", "at", "Sunday."],
        brokenIdx: 2,
        fixChoices: ["at", "on", "in"],
        answer: "on",
        wrongHintKr: "날짜와 요일은 달력 표면 위에 적혀 있어서 on을 써요.",
        weakTag: "in on at 그림"
      },
      {
        type: "drag_train",
        promptKr: "'아침 8시에 학교에서 만나' 문장을 조립해 보세요",
        storyKr: "만나 + 학교에 + 8시 정각에",
        image: "/vocab-images/vb_at.webp",
        slots: ["만나", "어디서", "몇 시에"],
        answerTokens: ["Meet", "at school", "at 8:00."],
        wrongHintKr: "정확한 지점과 시계 눈금 시각 앞에는 at이 와요.",
        weakTag: "in on at 그림"
      }
    ]
  },
  {
    id: "s4_u2",
    stage: 4,
    order: 2,
    titleKr: "화살표 느낌 to · for · from · into",
    shortPromptKr: "도착(to), 마음 선물(for), 출발(from), 안으로 쏙(into) 그림을 봐요!",
    discovery: {
      visualKind: "prep_motion",
      galleryItems: [
        { word: "to", kr: "목표 장소에 도착", image: "/vocab-images/vb_to.webp" },
        { word: "for", kr: "누군가를 향한 마음", image: "/vocab-images/vb_for.webp" },
        { word: "from", kr: "출발해서 나옴", image: "/vocab-images/vb_from.webp" },
        { word: "into", kr: "밖에서 안으로 쏙", image: "/vocab-images/vb_into.webp" }
      ],
      leftLabel: "도착 to vs 마음 for",
      leftEn: "go to school / a gift for you",
      leftKr: "학교에 닿는 건 to, 너를 위한 선물은 for",
      leftImage: "/vocab-images/vb_to.webp",
      rightLabel: "출발 from · 안으로 into",
      rightEn: "from home / jump into water",
      rightKr: "떠나는 곳은 from, 물속으로 풍덩은 into",
      rightImage: "/vocab-images/vb_into.webp",
      tipOneLine: "어디서 떠나고(from) 어디로 가는지(to/into) 그림으로 상상하면 금방 구별돼요."
    },
    storybookFocus: {
      posTargets: ["prep"],
      showBrackets: true,
      highlightTipKr: "to, for, from, into가 문장에서 어떤 방향 그림을 그리는지 눌러 보세요."
    },
    games: [
      {
        type: "drag_scene",
        promptKr: "그림을 보고 알맞은 화살표 단어를 끌어다 놓아요",
        targets: [
          { id: "m_to", image: "/vocab-images/vb_to.webp", answerSticker: "to" },
          { id: "m_for", image: "/vocab-images/vb_for.webp", answerSticker: "for" },
          { id: "m_into", image: "/vocab-images/vb_into.webp", answerSticker: "into" }
        ],
        stickers: ["for", "into", "to"],
        wrongHintKr: "향해 걸어가 도착하는 모습(to), 선물 주는 마음(for), 상자 안으로 들어가는 모습(into)을 보세요.",
        weakTag: "방향 전치사"
      },
      {
        type: "picture_choice",
        promptKr: "물 밖에서 동굴 안으로 쏙 들어갈 때는 어떤 말일까요?",
        image: "/vocab-images/vb_into.webp",
        sentenceWithBlank: "Popo swims ______ the cave.",
        options: [
          { label: "into", value: "into" },
          { label: "from", value: "from" },
          { label: "for", value: "for" }
        ],
        answer: "into",
        wrongHintKr: "밖에서 안쪽으로 들어가는 움직임은 into예요.",
        weakTag: "방향 전치사"
      },
      {
        type: "picture_choice",
        promptKr: "엄마가 너를 위해 도시락을 싸주신 그림과 맞는 말은?",
        image: "/vocab-images/vb_for.webp",
        sentenceWithBlank: "This lunch is ______ you.",
        options: [
          { label: "for", value: "for" },
          { label: "from", value: "from" },
          { label: "into", value: "into" }
        ],
        answer: "for",
        wrongHintKr: "상대를 생각하는 따뜻한 마음 방향은 for예요.",
        weakTag: "방향 전치사"
      },
      {
        type: "drag_train",
        promptKr: "친구로부터 온 편지 조각을 순서대로 놓아요",
        storyKr: "편지 + ~로부터 + 친구",
        image: "/vocab-images/vb_from.webp",
        slots: ["무엇", "출발지", "누구"],
        answerTokens: ["a letter", "from", "a friend"],
        wrongHintKr: "편지가 출발해서 온 곳 앞에는 from이 와요.",
        weakTag: "방향 전치사"
      }
    ]
  },
  {
    id: "s4_u3",
    stage: 4,
    order: 3,
    titleKr: "움직임 그림 across · through · over · under",
    shortPromptKr: "가로질러(across), 뚫고 지나감(through), 위로(over), 아래로(under)!",
    discovery: {
      visualKind: "prep_3d",
      galleryItems: [
        { word: "across", kr: "넓은 길 가로질러", image: "/vocab-images/vb_across.webp" },
        { word: "through", kr: "터널 속을 뚫고 통과", image: "/vocab-images/vb_through.webp" },
        { word: "over", kr: "위를 폴짝 넘어서", image: "/vocab-images/vb_over.webp" },
        { word: "under", kr: "아래에 쏙 들어가서", image: "/vocab-images/vb_under.webp" }
      ],
      leftLabel: "가로질러 across vs 통과 through",
      leftEn: "walk across / swim through",
      leftKr: "바닥을 건너면 across, 안쪽을 통과하면 through",
      leftImage: "/vocab-images/vb_across.webp",
      rightLabel: "위로 껑충 over vs 아래 under",
      rightEn: "jump over / hide under",
      rightKr: "위로 뛰어넘으면 over, 아래에 있으면 under",
      rightImage: "/vocab-images/vb_over.webp",
      tipOneLine: "위아래와 가로지르는 모양만 기억하면 긴 문장도 그림처럼 보여요."
    },
    storybookFocus: {
      posTargets: ["prep"],
      showBrackets: true,
      highlightTipKr: "across, through, over, under가 어떤 동작을 도와주는지 확인해 보세요."
    },
    games: [
      {
        type: "drag_scene",
        promptKr: "네 가지 움직임 그림에 알맞은 영어 스티커를 붙여 보세요",
        targets: [
          { id: "d_across", image: "/vocab-images/vb_across.webp", answerSticker: "across" },
          { id: "d_through", image: "/vocab-images/vb_through.webp", answerSticker: "through" },
          { id: "d_under", image: "/vocab-images/vb_under.webp", answerSticker: "under" }
        ],
        stickers: ["under", "across", "through"],
        wrongHintKr: "횡단보도를 건너는 그림(across), 속을 뚫고 지나가는 그림(through), 아래에 있는 그림(under)을 맞춰 보세요.",
        weakTag: "입체 전치사"
      },
      {
        type: "picture_choice",
        promptKr: "물웅덩이 위를 폴짝 뛰어넘는 그림과 딱 맞는 단어는?",
        image: "/vocab-images/vb_over.webp",
        sentenceWithBlank: "I jump ______ the water.",
        options: [
          { label: "over", value: "over" },
          { label: "under", value: "under" },
          { label: "in", value: "in" }
        ],
        answer: "over",
        wrongHintKr: "닿지 않고 위쪽을 둥글게 뛰어넘는 느낌은 over예요.",
        weakTag: "입체 전치사"
      },
      {
        type: "picture_choice",
        promptKr: "속을 뚫고 앞으로 지나가는 그림을 보고 빈칸을 채워요",
        image: "/vocab-images/vb_through.webp",
        sentenceWithBlank: "We walk ______ the tunnel.",
        options: [
          { label: "through", value: "through" },
          { label: "on", value: "on" },
          { label: "under", value: "under" }
        ],
        answer: "through",
        wrongHintKr: "터널이나 숲 같은 입체 공간 속을 쏙 통과하는 그림은 through예요.",
        weakTag: "입체 전치사"
      },
      {
        type: "drag_train",
        promptKr: "책상 아래에 고양이가 있는 문장을 조립해 보세요",
        storyKr: "고양이가 + 잠잔다 + 책상 아래에서",
        image: "/vocab-images/vb_under.webp",
        slots: ["누가", "무엇을 해", "어디 아래에서"],
        answerTokens: ["The cat", "sleeps", "under the desk."],
        wrongHintKr: "어디 아래인지는 '고양이가 자다' 뒤에 붙여줘요.",
        weakTag: "입체 전치사"
      }
    ]
  },
  {
    id: "s4_u4",
    stage: 4,
    order: 4,
    titleKr: "긴 문장 괄호 치기",
    shortPromptKr: "장소·시간 꼬리말을 (괄호)에 접어두면 문장 알맹이가 금방 보여요!",
    discovery: {
      visualKind: "bracket_fold",
      heroImage: "/assets/grammar/g_brackets_backpack.png",
      leftLabel: "그대로 길게 볼 때",
      leftEn: "They find a box under the sea.",
      leftKr: "단어가 많아서 조금 길어 보여요",
      rightLabel: "꼬리말을 (괄호)로 접으면",
      rightEn: "They find a box (under the sea).",
      rightKr: "알맹이 '상자를 찾았다'만 먼저 한눈에 쏙!",
      tipOneLine: "(어디서, 언제)를 알려주는 부분은 가벼운 가방처럼 뒤에 (괄호)로 묶어두세요."
    },
    storybookFocus: {
      showBrackets: true,
      highlightTipKr: "장소 말 괄호 접기 버튼을 눌러 문장 알맹이와 장소 꼬리를 구분해 보세요."
    },
    games: [
      {
        type: "bubble_tap",
        mode: "find_target",
        promptKr: "문장에서 장소 꼬리(전치사+장소) 세 단어를 모두 눌러 보세요",
        words: ["Popo", "finds", "a", "pearl", "in", "the", "sea."],
        targetIndices: [4, 5, 6],
        badgeColor: "amber",
        wrongHintKr: "어디에서(in the sea)에 해당하는 세 단어를 모두 눌러 보세요.",
        weakTag: "꼬리 괄호 치기"
      },
      {
        type: "picture_choice",
        promptKr: "'A crab dances (on the warm sand).'에서 진짜 중요한 알맹이는?",
        image: "/assets/grammar/g_brackets_backpack.png",
        options: [
          { label: "A crab dances.", value: "A crab dances." },
          { label: "On the warm sand.", value: "On the warm sand." },
          { label: "Dances warm.", value: "Dances warm." }
        ],
        answer: "A crab dances.",
        wrongHintKr: "(모래 위에서) 괄호를 빼고 남는 '꽃게가 춤춘다'가 문장의 알맹이예요.",
        weakTag: "알맹이 찾기"
      },
      {
        type: "bubble_tap",
        mode: "find_target",
        promptKr: "이번엔 어디에 있는지 알려주는 꼬리 세 단어를 눌러 보세요",
        words: ["Birds", "sing", "on", "the", "tree."],
        targetIndices: [2, 3, 4],
        badgeColor: "amber",
        wrongHintKr: "on으로 시작하는 장소 부분(on the tree)을 눌러 보세요.",
        weakTag: "꼬리 괄호 치기"
      },
      {
        type: "drag_train",
        promptKr: "알맹이를 먼저 놓고 장소 꼬리를 맨 뒤에 붙여 보세요",
        storyKr: "우리는 + 읽는다 + 책을 + 학교에서",
        image: "/vocab-images/vb_school.webp",
        slots: ["누가", "무엇을 해", "무엇을", "장소 꼬리"],
        answerTokens: ["We", "read", "books", "(at school)."],
        wrongHintKr: "누가 무엇을 읽는지 먼저 말하고, 장소(at school)를 맨 뒤에 놓아요.",
        weakTag: "꼬리 괄호 치기"
      }
    ]
  },
  {
    id: "s4_u5",
    stage: 4,
    order: 5,
    titleKr: "중요한 것 먼저, 긴 꾸밈은 뒤로",
    shortPromptKr: "짧은 꾸밈은 앞에, 두 단어 이상 긴 꾸밈은 이름 뒤에 붙여요!",
    discovery: {
      visualKind: "core_first",
      leftLabel: "우리말 순서",
      leftEn: "(공원 안에 있는) 큰 나무",
      leftKr: "우리말은 긴 꾸밈말이 앞에 먼저 와요",
      leftImage: "/vocab-images/vb_park.webp",
      rightLabel: "영어 순서",
      rightEn: "the big tree (in the park)",
      rightKr: "영어는 중요한 '큰 나무'부터 말하고 장소를 뒤에 붙여요",
      rightImage: "/vocab-images/vb_home.webp",
      tipOneLine: "한 단어(big)는 이름 앞에, 두 단어 이상 긴 말(in the park)은 이름 뒤에 와요."
    },
    storybookFocus: {
      showBrackets: true,
      highlightTipKr: "긴 장소 꾸밈말이 이름 바로 뒤에 붙어 있는지 책 문장에서 찾아보세요."
    },
    games: [
      {
        type: "picture_choice",
        promptKr: "'상자 안의 사과'를 영어 순서로 바르게 말한 것은?",
        image: "/vocab-images/vb_in.webp",
        options: [
          { label: "the apple in the box", value: "the apple in the box" },
          { label: "in the box the apple", value: "in the box the apple" }
        ],
        answer: "the apple in the box",
        wrongHintKr: "중요한 '사과(the apple)'를 먼저 말하고 '상자 안(in the box)'을 뒤에 붙여요.",
        weakTag: "긴 꾸밈 뒤로"
      },
      {
        type: "drag_train",
        promptKr: "'공원 안의 나무를 봐!' 순서대로 조립해 보세요",
        storyKr: "봐라 + 그 나무 + 공원 안의!",
        image: "/vocab-images/vb_park.webp",
        slots: ["동작", "중요한 이름", "뒤에서 꾸미기"],
        answerTokens: ["Look at", "the tree", "in the park!"],
        wrongHintKr: "나무(the tree)를 먼저 말하고 어느 곳 나무인지(in the park) 뒤에 이어줘요.",
        weakTag: "긴 꾸밈 뒤로"
      },
      {
        type: "bubble_tap",
        mode: "fix_word",
        promptKr: "꾸밈 순서가 거꾸로 됐어요! 바른 덩어리로 고쳐주세요",
        words: ["See", "(on the table) the book."],
        brokenIdx: 1,
        fixChoices: ["the book (on the table).", "(on the table) the book."],
        answer: "the book (on the table).",
        wrongHintKr: "중요한 이름인 '책(the book)'을 먼저 말해야 해요.",
        weakTag: "긴 꾸밈 뒤로"
      },
      {
        type: "drag_sort",
        promptKr: "앞에 붙는 짧은 말과 뒤에 붙는 긴 말을 상자에 나눠 넣어요",
        bins: [
          { id: "front", labelKr: "이름 앞 (짧은 1단어)", color: "emerald" },
          { id: "back", labelKr: "이름 뒤 (긴 장소 말)", color: "amber" }
        ],
        items: [
          { id: "f1", label: "big", image: "/vocab-images/vb_big.webp", targetBinId: "front" },
          { id: "b1", label: "in the box", image: "/vocab-images/vb_in.webp", targetBinId: "back" },
          { id: "f2", label: "happy", image: "/vocab-images/vb_happy.webp", targetBinId: "front" },
          { id: "b2", label: "at school", image: "/vocab-images/vb_school.webp", targetBinId: "back" }
        ],
        wrongHintKr: "big, happy 같은 짧은 단어는 앞! in the box처럼 여러 단어 장소 말은 뒤에 와요.",
        weakTag: "긴 꾸밈 뒤로"
      }
    ]
  }
];

export function getUnitsByStage(stage: number): GrammarUnitDef[] {
  return GRAMMAR_UNITS.filter((u) => u.stage === stage).sort((a, b) => a.order - b.order);
}

export function getUnitById(unitId: string): GrammarUnitDef | undefined {
  return GRAMMAR_UNITS.find((u) => u.id === unitId);
}

export function getNextUnitAfter(unitId: string): { nextUnitId: string; nextStage: number } {
  const idx = GRAMMAR_UNITS.findIndex((u) => u.id === unitId);
  if (idx >= 0 && idx + 1 < GRAMMAR_UNITS.length) {
    const nxt = GRAMMAR_UNITS[idx + 1];
    return { nextUnitId: nxt.id, nextStage: nxt.stage };
  }
  return { nextUnitId: unitId, nextStage: GRAMMAR_UNITS[idx]?.stage || 4 };
}
