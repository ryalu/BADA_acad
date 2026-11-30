import type { BookGrammarData } from "../types";
import {
  getUnitsByStage,
  type GrammarGameRound,
  type GrammarUnitDef
} from "./grammarCurriculum";

/**
 * Fresh Day 2 & Day 3 practice pool (4 distinct tactile rounds for every one of the 20 units).
 * Zero emojis, zero spoiler hints, verified illustrations only.
 */
export const UNIT_EXTRA_ROUNDS: Record<string, GrammarGameRound[]> = {
  // ========================= STAGE 1 =========================
  s1_u1: [
    {
      type: "drag_sort",
      promptKr: "누가 하는지(이름)와 무엇을 하는지(움직임) 상자에 넣어 보세요",
      bins: [
        { id: "who", labelKr: "주인공 (이름)", color: "sky" },
        { id: "act", labelKr: "움직임 (행동)", color: "rose" }
      ],
      items: [
        { id: "bird2", label: "bird", image: "/vocab-images/vb_bird.webp", targetBinId: "who" },
        { id: "eat2", label: "eats", image: "/vocab-images/vb_eat.webp", targetBinId: "act" },
        { id: "fish2", label: "fish", image: "/vocab-images/vb_fish.webp", targetBinId: "who" },
        { id: "sleep2", label: "sleeps", image: "/vocab-images/vb_sleep.webp", targetBinId: "act" }
      ],
      wrongHintKr: "새나 물고기처럼 이름은 왼쪽, 먹고 자는 행동은 오른쪽 상자에 넣어요.",
      weakTag: "주어와 동사"
    },
    {
      type: "drag_train",
      promptKr: "단어를 영어 순서대로 기차에 태워 주세요",
      storyKr: "작은 + 고양이가 + 뛰어올라요",
      image: "/vocab-images/vb_cat.webp",
      slots: ["누가", "무엇을 해"],
      answerTokens: ["The cat", "jumps."],
      wrongHintKr: "주인공(The cat)을 맨 앞에 두고, 동작(jumps.)을 바로 뒤에 놓아요.",
      weakTag: "영어 어순"
    },
    {
      type: "bubble_tap",
      mode: "find_target",
      promptKr: "문장에서 주인공 '이름' 방울을 찾아 눌러 보세요",
      words: ["My", "dog", "runs", "in", "the", "park."],
      targetIndices: [1],
      badgeColor: "sky",
      wrongHintKr: "달리는(runs) 주인공 동물이 누구인지 찾아 눌러 보세요.",
      weakTag: "주어와 동사"
    },
    {
      type: "drag_scene",
      promptKr: "행동 그림에 어울리는 영어 단어를 끌어다 붙여 보세요",
      targets: [
        { id: "s1a_eat", image: "/vocab-images/vb_eat.webp", answerSticker: "eat" },
        { id: "s1a_sleep", image: "/vocab-images/vb_sleep.webp", answerSticker: "sleep" },
        { id: "s1a_swim", image: "/vocab-images/vb_swim.webp", answerSticker: "swim" }
      ],
      stickers: ["swim", "eat", "sleep"],
      wrongHintKr: "먹는 모습(eat), 자는 모습(sleep), 헤엄치는 모습(swim)을 연결해 보세요.",
      weakTag: "주어와 동사"
    }
  ],

  s1_u2: [
    {
      type: "drag_sort",
      promptKr: "하나(a/an)인지 여러 개(-s)인지 상자에 나눠 넣어요",
      bins: [
        { id: "one", labelKr: "딱 1개", color: "sky" },
        { id: "many", labelKr: "여럿 (-s)", color: "amber" }
      ],
      items: [
        { id: "dog1", label: "a dog", image: "/vocab-images/vb_dog.webp", targetBinId: "one" },
        { id: "stars2", label: "five stars", image: "/vocab-images/vb_star.webp", targetBinId: "many" },
        { id: "book1", label: "a book", image: "/vocab-images/vb_book.webp", targetBinId: "one" },
        { id: "apples2", label: "four apples", image: "/vocab-images/vb_apple.webp", targetBinId: "many" }
      ],
      wrongHintKr: "하나일 땐 앞에 a나 an이 있고, 여럿이면 단어 끝에 -s가 붙어요.",
      weakTag: "하나와 여럿"
    },
    {
      type: "bubble_tap",
      mode: "fix_word",
      promptKr: "고양이가 세 마리예요! 틀린 단어를 알맞게 고쳐주세요",
      words: ["I", "like", "three", "cat."],
      brokenIdx: 3,
      fixChoices: ["cat", "cats", "a cat"],
      answer: "cats",
      wrongHintKr: "세 마리(three)처럼 여러 마리일 때는 끝에 -s가 꼭 붙어야 해요.",
      weakTag: "여럿 -s"
    },
    {
      type: "drag_train",
      promptKr: "'별 두 개를 봐' 영어 문장을 조립해 보세요",
      storyKr: "봐라 + 두 개의 + 별들을",
      image: "/vocab-images/vb_star.webp",
      slots: ["동작", "몇 개", "별들"],
      answerTokens: ["See", "two", "stars."],
      wrongHintKr: "two(두 개) 뒤에는 별을 여러 개로 만든 stars가 와요.",
      weakTag: "하나와 여럿"
    },
    {
      type: "picture_choice",
      promptKr: "별 한 개를 말할 때 빈칸에 알맞은 것은?",
      image: "/vocab-images/vb_star.webp",
      sentenceWithBlank: "I draw ______ star.",
      options: [
        { label: "a", value: "a" },
        { label: "an", value: "an" },
        { label: "two", value: "two" }
      ],
      answer: "a",
      wrongHintKr: "star는 '스' 자음 소리로 시작해서 앞에 a가 짝꿍이에요.",
      weakTag: "a와 an"
    }
  ],

  s1_u3: [
    {
      type: "drag_sort",
      promptKr: "이름 말과 꾸미는 말을 알맞은 상자에 끌어다 넣어요",
      bins: [
        { id: "name", labelKr: "이름 (물건 · 동물)", color: "sky" },
        { id: "desc", labelKr: "꾸밈 (모습 · 기분)", color: "emerald" }
      ],
      items: [
        { id: "happy2", label: "happy", image: "/vocab-images/vb_happy.webp", targetBinId: "desc" },
        { id: "table2", label: "table", image: "/vocab-images/vb_table.webp", targetBinId: "name" },
        { id: "sad2", label: "sad", image: "/vocab-images/vb_sad.webp", targetBinId: "desc" },
        { id: "box2", label: "box", image: "/vocab-images/vb_box.webp", targetBinId: "name" }
      ],
      wrongHintKr: "기쁘고 슬픈 느낌을 알려주는 말은 꾸밈 상자, 물건 이름은 이름 상자에 넣어요.",
      weakTag: "꾸며주는 말"
    },
    {
      type: "drag_train",
      promptKr: "'큰 상자 하나'를 영어 순서로 만들어 보세요",
      storyKr: "하나의 + 큰 + 상자",
      image: "/vocab-images/vb_box.webp",
      slots: ["하나의", "크기 꾸밈", "상자"],
      answerTokens: ["a", "big", "box"],
      wrongHintKr: "하나를 뜻하는 a 다음에 크기 꾸밈(big), 마지막에 이름(box)이 와요.",
      weakTag: "꾸며주는 말 순서"
    },
    {
      type: "bubble_tap",
      mode: "find_target",
      promptKr: "강아지가 어떤 기분인지 꾸며주는 말을 눌러 보세요",
      words: ["Look", "at", "the", "sad", "dog."],
      targetIndices: [3],
      badgeColor: "emerald",
      wrongHintKr: "강아지(dog) 바로 앞에서 기분을 알려주는 단어는 sad예요.",
      weakTag: "꾸며주는 말"
    },
    {
      type: "drag_scene",
      promptKr: "그림 표정에 맞는 영어 단어를 끌어다 붙여 보세요",
      targets: [
        { id: "sc_happy", image: "/vocab-images/vb_happy.webp", answerSticker: "happy" },
        { id: "sc_sad", image: "/vocab-images/vb_sad.webp", answerSticker: "sad" },
        { id: "sc_big", image: "/vocab-images/vb_big.webp", answerSticker: "big" }
      ],
      stickers: ["sad", "big", "happy"],
      wrongHintKr: "활짝 웃는 얼굴(happy), 슬픈 얼굴(sad), 커다란 모습(big)을 연결해 보세요.",
      weakTag: "꾸며주는 말"
    }
  ],

  s1_u4: [
    {
      type: "bubble_tap",
      mode: "fix_word",
      promptKr: "'그녀는 친절해요'에 빠진 연결 다리를 채워 주세요",
      words: ["She", "___", "kind."],
      brokenIdx: 1,
      fixChoices: ["am", "is", "are"],
      answer: "is",
      wrongHintKr: "She처럼 1명을 말할 때는 is 다리가 이어줘요.",
      weakTag: "am are is 짝꿍"
    },
    {
      type: "drag_sort",
      promptKr: "주인공을 보고 어떤 다리가 필요한지 상자에 넣어 보세요",
      bins: [
        { id: "am", labelKr: "am 짝꿍", color: "emerald" },
        { id: "is", labelKr: "is 짝꿍", color: "rose" },
        { id: "are", labelKr: "are 짝꿍", color: "sky" }
      ],
      items: [
        { id: "i_am", label: "I", image: "/vocab-images/vb_i.webp", targetBinId: "am" },
        { id: "it_is", label: "It", image: "/vocab-images/vb_it.webp", targetBinId: "is" },
        { id: "you_are", label: "You", image: "/vocab-images/vb_you.webp", targetBinId: "are" }
      ],
      wrongHintKr: "나(I)는 am, 그것(It)은 is, 너(You)는 are와 짝꿍이에요.",
      weakTag: "am are is 짝꿍"
    },
    {
      type: "drag_train",
      promptKr: "'포포는 귀여워요' 연결 다리를 넣어 문장을 만들어요",
      storyKr: "포포는 + 다리 + 귀여운",
      image: "/assets/grammar/g_be_bridge.png",
      slots: ["누가", "연결 다리", "어떤 모습"],
      answerTokens: ["Popo", "is", "cute."],
      wrongHintKr: "Popo 혼자니까 가운데에 is 다리를 놓아요.",
      weakTag: "am are is 짝꿍"
    },
    {
      type: "picture_choice",
      promptKr: "'They ______ at school.' 여럿일 때 들어갈 연결 다리는?",
      image: "/vocab-images/vb_they.webp",
      sentenceWithBlank: "They ______ at school.",
      options: [
        { label: "am", value: "am" },
        { label: "is", value: "is" },
        { label: "are", value: "are" }
      ],
      answer: "are",
      wrongHintKr: "그들(They)처럼 여러 명일 때는 are가 짝꿍이에요.",
      weakTag: "am are is 짝꿍"
    }
  ],

  // ========================= STAGE 2 =========================
  s2_u1: [
    {
      type: "drag_sort",
      promptKr: "단어의 역할에 따라 알맞은 상자에 끌어다 놓아요",
      bins: [
        { id: "name", labelKr: "이름 말", color: "sky" },
        { id: "act", labelKr: "움직임 말", color: "rose" },
        { id: "where", labelKr: "위치 · 방향", color: "amber" }
      ],
      items: [
        { id: "sun2", label: "sun", image: "/vocab-images/vb_sun.webp", targetBinId: "name" },
        { id: "jump2", label: "jump", image: "/vocab-images/vb_jump.webp", targetBinId: "act" },
        { id: "on2", label: "on", image: "/vocab-images/vb_on.webp", targetBinId: "where" }
      ],
      wrongHintKr: "해(물건 이름), 뛰다(움직임), 위에(위치 말)로 나누어 생각해 보세요.",
      weakTag: "4가지 역할"
    },
    {
      type: "bubble_tap",
      mode: "find_target",
      promptKr: "문장에서 '얼마나 빠르게, 어떻게' 하는지 꾸미는 말을 눌러 보세요",
      words: ["A", "happy", "bird", "sings", "sweetly."],
      targetIndices: [4],
      badgeColor: "emerald",
      wrongHintKr: "노래를(sings) 어떻게 부르는지 알려주는 -ly 단어를 눌러 보세요.",
      weakTag: "4가지 역할"
    },
    {
      type: "drag_train",
      promptKr: "'행복한 친구들이 놀아요' 순서대로 조립해 보세요",
      storyKr: "행복한 + 친구들이 + 논다",
      image: "/vocab-images/vb_play.webp",
      slots: ["꾸미는 말", "이름", "움직임"],
      answerTokens: ["Happy", "friends", "play."],
      wrongHintKr: "기분(Happy)을 친구(friends) 앞에 두고, 움직임(play.)을 뒤에 붙여요.",
      weakTag: "4가지 역할"
    },
    {
      type: "drag_scene",
      promptKr: "그림에 맞는 영어 단어 스티커를 끌어다 붙여 보세요",
      targets: [
        { id: "s2a_book", image: "/vocab-images/vb_book.webp", answerSticker: "book" },
        { id: "s2a_school", image: "/vocab-images/vb_school.webp", answerSticker: "school" },
        { id: "s2a_swim", image: "/vocab-images/vb_swim.webp", answerSticker: "swim" }
      ],
      stickers: ["school", "swim", "book"],
      wrongHintKr: "책(book), 학교(school), 헤엄치다(swim) 그림과 짝을 맞춰 보세요.",
      weakTag: "4가지 역할"
    }
  ],

  s2_u2: [
    {
      type: "bubble_tap",
      mode: "fix_word",
      promptKr: "움직임(runs) 옆에 다리(is)가 같이 있으면 안 돼요! 고쳐 주세요",
      words: ["The", "dog", "is", "runs."],
      brokenIdx: 2,
      fixChoices: ["(없애기)", "are", "am"],
      answer: "(없애기)",
      wrongHintKr: "runs가 이미 움직이는 말이라 가운데 is는 빼야 해요.",
      weakTag: "상태와 행동"
    },
    {
      type: "drag_sort",
      promptKr: "다리(is/are)가 필요한 말과 행동 말을 나눠 담아요",
      bins: [
        { id: "state", labelKr: "상태 (is / are)", color: "sky" },
        { id: "act", labelKr: "행동 (직접 움직임)", color: "rose" }
      ],
      items: [
        { id: "st_sleepy", label: "is small", image: "/vocab-images/vb_small.webp", targetBinId: "state" },
        { id: "ac_play", label: "plays", image: "/vocab-images/vb_play.webp", targetBinId: "act" },
        { id: "st_big", label: "is big", image: "/vocab-images/vb_big.webp", targetBinId: "state" },
        { id: "ac_eat", label: "eats", image: "/vocab-images/vb_eat.webp", targetBinId: "act" }
      ],
      wrongHintKr: "크고 작은 상태는 is와 함께 쓰고, 놀고 먹는 행동은 바로 동작만 써요.",
      weakTag: "상태와 행동"
    },
    {
      type: "drag_train",
      promptKr: "'아기 새가 노래해요' 문장을 조립해 보세요",
      storyKr: "작은 + 새가 + 노래해요",
      image: "/vocab-images/vb_bird.webp",
      slots: ["작은", "새", "노래한다"],
      answerTokens: ["The small", "bird", "sings."],
      wrongHintKr: "sings가 이미 움직이는 말이라 is 없이 바로 bird 뒤에 와요.",
      weakTag: "상태와 행동"
    },
    {
      type: "picture_choice",
      promptKr: "아이가 곤히 자는 그림을 보고 바른 영어 문장을 골라요",
      image: "/vocab-images/vb_sleep.webp",
      options: [
        { label: "He sleeps.", value: "He sleeps." },
        { label: "He is sleeps.", value: "He is sleeps." },
        { label: "He sleep.", value: "He sleep." }
      ],
      answer: "He sleeps.",
      wrongHintKr: "He(혼자)가 잠자는 행동(sleeps)을 하므로 is 없이 -s만 붙여요.",
      weakTag: "상태와 행동"
    }
  ],

  s2_u3: [
    {
      type: "drag_sort",
      promptKr: "동사에 -s가 붙는 주인공과 안 붙는 주인공을 나눠요",
      bins: [
        { id: "no_s", labelKr: "그대로 (eat)", color: "sky" },
        { id: "add_s", labelKr: "-s 붙임 (eats)", color: "rose" }
      ],
      items: [
        { id: "we3", label: "We", image: "/vocab-images/vb_we.webp", targetBinId: "no_s" },
        { id: "cat3", label: "A cat", image: "/vocab-images/vb_cat.webp", targetBinId: "add_s" },
        { id: "you3", label: "You", image: "/vocab-images/vb_you.webp", targetBinId: "no_s" },
        { id: "bird3", label: "A bird", image: "/vocab-images/vb_bird.webp", targetBinId: "add_s" }
      ],
      wrongHintKr: "We와 You는 그대로! 고양이 한 마리, 새 한 마리처럼 혼자일 땐 -s 꼬리가 붙어요.",
      weakTag: "혼자 꼬리 -s"
    },
    {
      type: "bubble_tap",
      mode: "fix_word",
      promptKr: "아기 고래 한 마리인데 -s 꼬리가 빠졌어요! 고쳐 주세요",
      words: ["A", "little", "whale", "swim", "fast."],
      brokenIdx: 3,
      fixChoices: ["swim", "swims", "swimming"],
      answer: "swims",
      wrongHintKr: "고래 한 마리(A little whale)는 혼자라서 swims가 돼요.",
      weakTag: "혼자 꼬리 -s"
    },
    {
      type: "drag_train",
      promptKr: "'그는 공원에서 뛰어요' 문장을 조립해 보세요",
      storyKr: "그는 + 달린다 + 공원에서",
      image: "/vocab-images/vb_run.webp",
      slots: ["그는", "달린다", "어디에서"],
      answerTokens: ["He", "runs", "in the park."],
      wrongHintKr: "그(He) 혼자라서 run 뒤에 -s가 꼭 필요해요.",
      weakTag: "혼자 꼬리 -s"
    },
    {
      type: "picture_choice",
      promptKr: "친구들이 여럿(They)일 때 빈칸에 알맞은 말은?",
      image: "/vocab-images/vb_play.webp",
      sentenceWithBlank: "They ______ together.",
      options: [
        { label: "plays", value: "plays" },
        { label: "play", value: "play" },
        { label: "is play", value: "is play" }
      ],
      answer: "play",
      wrongHintKr: "여럿(They)일 때는 동사 뒤에 -s를 붙이지 않고 play를 써요.",
      weakTag: "혼자 꼬리 -s"
    }
  ],

  s2_u4: [
    {
      type: "drag_sort",
      promptKr: "문장 앞자리(내가/그가)와 뒷자리(나를/그를)로 나눠요",
      bins: [
        { id: "front", labelKr: "주인공 앞자리", color: "sky" },
        { id: "back", labelKr: "행동 · at 뒷자리", color: "amber" }
      ],
      items: [
        { id: "pr_i", label: "I", image: "/vocab-images/vb_i.webp", targetBinId: "front" },
        { id: "pr_him", label: "him", image: "/vocab-images/vb_he.webp", targetBinId: "back" },
        { id: "pr_she", label: "She", image: "/vocab-images/vb_she.webp", targetBinId: "front" },
        { id: "pr_them", label: "them", image: "/vocab-images/vb_they.webp", targetBinId: "back" }
      ],
      wrongHintKr: "I와 She는 문장 맨 앞 주인공, him과 them은 동사나 전치사 뒤 자리에 와요.",
      weakTag: "대신 부르는 말"
    },
    {
      type: "bubble_tap",
      mode: "fix_word",
      promptKr: "'그녀를 좋아해'에서 뒷자리 모양이 틀렸어요! 고쳐 주세요",
      words: ["I", "like", "she", "very", "much."],
      brokenIdx: 2,
      fixChoices: ["she", "her", "hers"],
      answer: "her",
      wrongHintKr: "좋아하는(like) 대상 뒷자리에서는 she 대신 her를 써요.",
      weakTag: "대신 부르는 말"
    },
    {
      type: "drag_train",
      promptKr: "'그들은 우리를 도와줘요' 문장을 조립해 보세요",
      storyKr: "그들은 + 도와준다 + 우리를",
      image: "/vocab-images/vb_friend.webp",
      slots: ["누가", "도와준다", "누구를"],
      answerTokens: ["They", "help", "us."],
      wrongHintKr: "도움을 받는 뒷자리 '우리를'은 we 대신 us예요.",
      weakTag: "대신 부르는 말"
    },
    {
      type: "picture_choice",
      promptKr: "'그의 모자'를 말할 때 빈칸에 알맞은 것은?",
      image: "/vocab-images/vb_he.webp",
      sentenceWithBlank: "I see ______ red hat.",
      options: [
        { label: "he", value: "he" },
        { label: "his", value: "his" },
        { label: "him", value: "him" }
      ],
      answer: "his",
      wrongHintKr: "물건(hat) 앞에서 '~의 것'을 꾸밀 때는 his예요.",
      weakTag: "대신 부르는 말"
    }
  ],

  s2_u5: [
    {
      type: "drag_sort",
      promptKr: "'가지고 있다'와 '놓여 있다' 문장을 나눠 담아요",
      bins: [
        { id: "have", labelKr: "가짐 (have / has)", color: "sky" },
        { id: "there", labelKr: "존재 (There is / are)", color: "amber" }
      ],
      items: [
        { id: "hv1", label: "She has a star", image: "/vocab-images/vb_star.webp", targetBinId: "have" },
        { id: "th1", label: "There is a fish", image: "/vocab-images/vb_fish.webp", targetBinId: "there" },
        { id: "hv2", label: "We have books", image: "/vocab-images/vb_book.webp", targetBinId: "have" },
        { id: "th2", label: "There are apples", image: "/vocab-images/vb_apple.webp", targetBinId: "there" }
      ],
      wrongHintKr: "누군가가 가진 문장은 have/has, 거기에 놓여 있음을 알리면 There is/are예요.",
      weakTag: "have vs There is"
    },
    {
      type: "picture_choice",
      promptKr: "책상 위에 사과 하나가 놓여 있어요! 바른 시작 말은?",
      image: "/vocab-images/vb_table.webp",
      sentenceWithBlank: "______ an apple on the table.",
      options: [
        { label: "There is", value: "There is" },
        { label: "There are", value: "There are" },
        { label: "I have", value: "I have" }
      ],
      answer: "There is",
      wrongHintKr: "어딘가에 사과 1개가 놓여 있으니 There is로 시작해요.",
      weakTag: "have vs There is"
    },
    {
      type: "bubble_tap",
      mode: "fix_word",
      promptKr: "공원에 강아지 여러 마리가 있어요! 짝꿍을 고쳐 주세요",
      words: ["There", "is", "three", "dogs", "here."],
      brokenIdx: 1,
      fixChoices: ["is", "are", "has"],
      answer: "are",
      wrongHintKr: "강아지 세 마리(three dogs)는 여럿이라 are가 맞아요.",
      weakTag: "There is vs are"
    },
    {
      type: "drag_train",
      promptKr: "'나는 파란 공책을 갖고 있어요'를 조립해 보세요",
      storyKr: "나는 + 가지고 있다 + 하나의 + 책",
      image: "/vocab-images/vb_have.webp",
      slots: ["나는", "가졌다", "하나", "책"],
      answerTokens: ["I", "have", "a", "book."],
      wrongHintKr: "내가 직접 가지고 있으니 I 뒤에 have가 와요.",
      weakTag: "have vs There is"
    }
  ],

  // ========================= STAGE 3 =========================
  s3_u1: [
    {
      type: "drag_jump",
      mode: "move_front",
      promptKr: "'He is brave.'를 물어보는 질문으로 바꿔 보세요",
      sentenceTokens: ["He", "is", "brave"],
      movableIndex: 1,
      resultTokens: ["Is", "he", "brave?"],
      wrongHintKr: "가운데 다리인 is를 잡아서 맨 앞 점프 칸으로 끌어다 놓아 보세요.",
      weakTag: "be동사 질문"
    },
    {
      type: "drag_jump",
      mode: "move_front",
      promptKr: "'They are friends.'를 질문 문장으로 만들어 보세요",
      sentenceTokens: ["They", "are", "friends"],
      movableIndex: 1,
      resultTokens: ["Are", "they", "friends?"],
      wrongHintKr: "are가 맨 앞으로 껑충 뛰어나가면 질문이 돼요.",
      weakTag: "be동사 질문"
    },
    {
      type: "picture_choice",
      promptKr: "'Are you hungry?' 배고프지 않을 때 바른 대답은?",
      image: "/vocab-images/vb_eat.webp",
      options: [
        { label: "No, I'm not.", value: "No, I'm not." },
        { label: "No, I don't.", value: "No, I don't." },
        { label: "Yes, I do.", value: "Yes, I do." }
      ],
      answer: "No, I'm not.",
      wrongHintKr: "Are로 물어봤으니 대답도 be동사(am not)를 써서 대답해요.",
      weakTag: "be동사 질문"
    },
    {
      type: "drag_train",
      promptKr: "'그 박스는 작지 않아요' 부정 문장을 만들어 보세요",
      storyKr: "그 상자는 + 아니다 + 작은",
      image: "/vocab-images/vb_box.webp",
      slots: ["상자는", "다리", "아니다", "작은"],
      answerTokens: ["The box", "is", "not", "small."],
      wrongHintKr: "아니다(not)는 항상 is 바로 뒤에 붙여줘요.",
      weakTag: "be동사 부정"
    }
  ],

  s3_u2: [
    {
      type: "drag_jump",
      mode: "drop_helper",
      promptKr: "'그녀가 사과를 먹나요?' 맨 앞에 어울리는 도우미를 끌어다 놓아요",
      sentenceTokens: ["she", "eats", "apples"],
      helperChoices: ["Do", "Does", "Is"],
      correctHelper: "Does",
      resultTokens: ["Does", "she", "eat", "apples?"],
      wrongHintKr: "she(혼자)가 먹는 행동(eats)을 하니까 Does 도우미가 앞으로 나와요.",
      weakTag: "Do Does 도우미"
    },
    {
      type: "drag_jump",
      mode: "drop_helper",
      promptKr: "'그들이 학교에 가나요?' 맨 앞 도우미를 골라 끌어다 놓아요",
      sentenceTokens: ["they", "go", "to school"],
      helperChoices: ["Do", "Does", "Are"],
      correctHelper: "Do",
      resultTokens: ["Do", "they", "go", "to school?"],
      wrongHintKr: "여럿(they)의 행동(go)을 물어볼 때는 Do 도우미가 나서요.",
      weakTag: "Do Does 도우미"
    },
    {
      type: "bubble_tap",
      mode: "fix_word",
      promptKr: "Does가 이미 앞에 나왔어요! 뒤 움직임 단어를 바르게 고쳐요",
      words: ["Does", "Popo", "swims", "here?"],
      brokenIdx: 2,
      fixChoices: ["swims", "swim", "swimming"],
      answer: "swim",
      wrongHintKr: "앞에 Does가 꼬리(-s)를 챙겼으니 뒤에는 원래 모양 swim만 와요.",
      weakTag: "Do Does 도우미"
    },
    {
      type: "drag_train",
      promptKr: "'너는 책을 읽지 않아' 문장을 순서대로 조립해 보세요",
      storyKr: "너는 + ~않는다 + 읽다 + 책을",
      image: "/vocab-images/vb_book.webp",
      slots: ["너는", "아니다 도우미", "읽다", "책을"],
      answerTokens: ["You", "don't", "read", "books."],
      wrongHintKr: "You의 움직임을 부정할 땐 동사 앞에 don't를 놓아요.",
      weakTag: "don't doesn't"
    }
  ],

  s3_u3: [
    {
      type: "drag_scene",
      promptKr: "그림 느낌에 딱 맞는 질문 단어를 끌어다 붙여 보세요",
      targets: [
        { id: "q_what", image: "/vocab-images/vb_what.webp", answerSticker: "What" },
        { id: "q_where", image: "/vocab-images/vb_where.webp", answerSticker: "Where" },
        { id: "q_why", image: "/vocab-images/vb_why.webp", answerSticker: "Why" }
      ],
      stickers: ["Why", "What", "Where"],
      wrongHintKr: "무엇인지(What), 어디인지(Where), 왜인지(Why) 그림을 살펴보세요.",
      weakTag: "질문 단어 뜻"
    },
    {
      type: "drag_train",
      promptKr: "'언제 학교에 가니?' 질문을 순서대로 만들어 보세요",
      storyKr: "언제 + 도우미 + 너 + 학교에 가니?",
      image: "/vocab-images/vb_when.webp",
      slots: ["언제", "도우미", "너", "학교에 가다"],
      answerTokens: ["When", "do", "you", "go to school?"],
      wrongHintKr: "질문 단어(When) 바로 다음엔 도우미(do)가 먼저 나와야 해요.",
      weakTag: "질문 순서"
    },
    {
      type: "picture_choice",
      promptKr: "이유를 물을 때 쓰는 바른 영어 질문 순서는?",
      image: "/vocab-images/vb_why.webp",
      options: [
        { label: "Why is Popo sad?", value: "Why is Popo sad?" },
        { label: "Why Popo is sad?", value: "Why Popo is sad?" },
        { label: "Popo is sad why?", value: "Popo is sad why?" }
      ],
      answer: "Why is Popo sad?",
      wrongHintKr: "Why 뒤에 be동사(is)가 먼저 앞으로 점프해서 나와야 해요.",
      weakTag: "질문 순서"
    },
    {
      type: "bubble_tap",
      mode: "fix_word",
      promptKr: "어디에 사는지 물어보려는데 도우미 짝이 틀렸어요. 고쳐 주세요",
      words: ["Where", "do", "she", "live?"],
      brokenIdx: 1,
      fixChoices: ["do", "does", "is"],
      answer: "does",
      wrongHintKr: "주인공이 she(혼자)이고 live(살다) 동작이 있으니까 does예요.",
      weakTag: "질문 순서"
    }
  ],

  s3_u4: [
    {
      type: "drag_sort",
      promptKr: "셀 수 있으면 How many, 못 세거나 가격이면 How much에 넣어요",
      bins: [
        { id: "many", labelKr: "How many (개수)", color: "sky" },
        { id: "much", labelKr: "How much (양 · 가격)", color: "amber" }
      ],
      items: [
        { id: "stars4", label: "stars", image: "/vocab-images/vb_star.webp", targetBinId: "many" },
        { id: "water4", label: "water", image: "/vocab-images/vb_water.webp", targetBinId: "much" },
        { id: "dogs4", label: "dogs", image: "/vocab-images/vb_dog.webp", targetBinId: "many" }
      ],
      wrongHintKr: "별과 강아지는 한 개 두 개 셀 수 있으니 many, 물은 못 세니까 much예요.",
      weakTag: "How many vs much"
    },
    {
      type: "picture_choice",
      promptKr: "'학교까지 얼마나 걸려요?(시간·길이)' 물어볼 때는?",
      image: "/vocab-images/vb_school.webp",
      sentenceWithBlank: "______ does it take?",
      options: [
        { label: "How long", value: "How long" },
        { label: "How many", value: "How many" },
        { label: "How old", value: "How old" }
      ],
      answer: "How long",
      wrongHintKr: "시간이나 길이가 얼마나 긴지 물을 땐 long과 손을 잡아요.",
      weakTag: "How 확장"
    },
    {
      type: "drag_train",
      promptKr: "'너 몇 살이니?' 질문을 순서대로 만들어 보세요",
      storyKr: "얼마나 + 나이 + 이니 + 너는?",
      image: "/vocab-images/vb_how.webp",
      slots: ["얼마나", "나이 든", "다리", "너는"],
      answerTokens: ["How", "old", "are", "you?"],
      wrongHintKr: "How와 old가 함께 맨 앞에 서고, 그다음 are you?가 이어져요.",
      weakTag: "How 확장"
    },
    {
      type: "bubble_tap",
      mode: "fix_word",
      promptKr: "고양이 마릿수를 묻는 질문에서 틀린 말을 고쳐 주세요",
      words: ["How", "much", "cats", "do", "you", "have?"],
      brokenIdx: 1,
      fixChoices: ["much", "many", "old"],
      answer: "many",
      wrongHintKr: "고양이(cats)는 한 마리 두 마리 셀 수 있으므로 How many예요.",
      weakTag: "How many vs much"
    }
  ],

  s3_u5: [
    {
      type: "picture_choice",
      promptKr: "'누가 여기서 자고 있나요?' Who가 주인공일 때 바른 문장은?",
      image: "/vocab-images/vb_sleep.webp",
      options: [
        { label: "Who sleeps here?", value: "Who sleeps here?" },
        { label: "Who does sleep here?", value: "Who does sleep here?" },
        { label: "Who sleep here?", value: "Who sleep here?" }
      ],
      answer: "Who sleeps here?",
      wrongHintKr: "Who 자체가 주인공이면 do/does 없이 바로 -s가 붙은 동사가 와요.",
      weakTag: "주인공 질문 Who"
    },
    {
      type: "drag_train",
      promptKr: "'무엇이 하늘에서 반짝이나요?' 문장을 조립해 보세요",
      storyKr: "무엇이 + 반짝인다 + 하늘에서?",
      image: "/vocab-images/vb_star.webp",
      slots: ["무엇이", "반짝인다", "어디에서"],
      answerTokens: ["What", "shines", "in the sky?"],
      wrongHintKr: "What 자체가 주인공이므로 바로 shines가 이어져요.",
      weakTag: "주인공 질문 Who"
    },
    {
      type: "bubble_tap",
      mode: "fix_word",
      promptKr: "'누가 사과를 먹어요?'에서 어색한 동사 모양을 고쳐 주세요",
      words: ["Who", "eat", "the", "red", "apple?"],
      brokenIdx: 1,
      fixChoices: ["eat", "eats", "does eat"],
      answer: "eats",
      wrongHintKr: "Who가 주인공 자리에 서면 동사 뒤에 -s(eats)를 달아줘요.",
      weakTag: "주인공 질문 Who"
    },
    {
      type: "drag_sort",
      promptKr: "질문 단어가 주인공이면 왼쪽, 너/그녀가 따로 주인공이면 오른쪽에 넣어요",
      bins: [
        { id: "subj", labelKr: "Who/What이 주인공", color: "sky" },
        { id: "obj", labelKr: "다른 주인공 (do/does 필요)", color: "amber" }
      ],
      items: [
        { id: "ws1", label: "Who runs fast?", targetBinId: "subj" },
        { id: "wo1", label: "Who do you like?", targetBinId: "obj" },
        { id: "ws2", label: "What lives here?", targetBinId: "subj" },
        { id: "wo2", label: "What does he eat?", targetBinId: "obj" }
      ],
      wrongHintKr: "질문 단어 바로 뒤에 동사가 오면 주인공, 중간에 you나 he가 있으면 대상 질문이에요.",
      weakTag: "주인공 질문 Who"
    }
  ],

  s3_u6: [
    {
      type: "picture_choice",
      promptKr: "'Don't you have a dog?' 강아지가 정말 없다면 내 대답은?",
      image: "/vocab-images/vb_dog.webp",
      options: [
        { label: "Yes, I don't.", value: "Yes, I don't." },
        { label: "No, I don't.", value: "No, I don't." },
        { label: "Yes, I do.", value: "Yes, I do." }
      ],
      answer: "No, I don't.",
      wrongHintKr: "없다는 사실이 맞으면 뒤가 don't이고 앞도 항상 No가 짝이에요.",
      weakTag: "Yes No 대답"
    },
    {
      type: "picture_choice",
      promptKr: "'Isn't she happy?' 그림처럼 진짜 행복해 보일 때 대답은?",
      image: "/vocab-images/vb_happy.webp",
      options: [
        { label: "Yes, she is.", value: "Yes, she is." },
        { label: "No, she is.", value: "No, she is." },
        { label: "No, she isn't.", value: "No, she isn't." }
      ],
      answer: "Yes, she is.",
      wrongHintKr: "질문에 not이 들어 있어도, 실제 모습이 행복하면 Yes, she is예요.",
      weakTag: "Yes No 대답"
    },
    {
      type: "bubble_tap",
      mode: "find_target",
      promptKr: "'함께 놀자!' 문장에서 원래 모양 움직임 말을 눌러 보세요",
      words: ["Let's", "play", "in", "the", "park!"],
      targetIndices: [1],
      badgeColor: "rose",
      wrongHintKr: "Let's 바로 뒤에 나오는 움직이는 단어는 play예요.",
      weakTag: "Let's 함께하기"
    },
    {
      type: "drag_train",
      promptKr: "'함께 물속에서 헤엄치자!' 문장을 만들어 보세요",
      storyKr: "함께 하자 + 헤엄치기 + 물속에서",
      image: "/vocab-images/vb_swim.webp",
      slots: ["함께 하자", "헤엄치다", "물속에서"],
      answerTokens: ["Let's", "swim", "in the water!"],
      wrongHintKr: "Let's 뒤에 바로 원래 모양 swim을 두고 장소를 뒤에 붙여요.",
      weakTag: "Let's 함께하기"
    }
  ],

  // ========================= STAGE 4 =========================
  s4_u1: [
    {
      type: "drag_scene",
      promptKr: "그림을 보고 위치 스티커를 알맞게 끌어다 붙여 보세요",
      targets: [
        { id: "s4a_in", image: "/vocab-images/vb_in.webp", answerSticker: "in" },
        { id: "s4a_on", image: "/vocab-images/vb_on.webp", answerSticker: "on" },
        { id: "s4a_at", image: "/vocab-images/vb_at.webp", answerSticker: "at" }
      ],
      stickers: ["at", "in", "on"],
      wrongHintKr: "안에 들어 있는 건 in, 위에 닿아 있는 건 on, 딱 지점을 찍으면 at이에요.",
      weakTag: "in on at 그림"
    },
    {
      type: "picture_choice",
      promptKr: "책상 표면 위에 책이 딱 놓여 있어요!",
      image: "/vocab-images/vb_on.webp",
      sentenceWithBlank: "The book is ______ the table.",
      options: [
        { label: "in", value: "in" },
        { label: "on", value: "on" },
        { label: "at", value: "at" }
      ],
      answer: "on",
      wrongHintKr: "바닥이나 책상 윗면에 닿아 있을 때는 on이에요.",
      weakTag: "in on at 그림"
    },
    {
      type: "bubble_tap",
      mode: "fix_word",
      promptKr: "시계 눈금 '7시 정각' 앞을 알맞게 고쳐 주세요",
      words: ["I", "wake", "up", "on", "7:00."],
      brokenIdx: 3,
      fixChoices: ["on", "at", "in"],
      answer: "at",
      wrongHintKr: "몇 시 정각처럼 딱 찍은 시각 앞에는 at을 써요.",
      weakTag: "in on at 그림"
    },
    {
      type: "drag_sort",
      promptKr: "표현들을 알맞은 in / on / at 상자에 넣어 보세요",
      bins: [
        { id: "in", labelKr: "in (안 · 넓은 공간)", color: "sky" },
        { id: "on", labelKr: "on (표면 · 요일)", color: "emerald" },
        { id: "at", labelKr: "at (지점 · 시각)", color: "amber" }
      ],
      items: [
        { id: "i_box", label: "the box", image: "/vocab-images/vb_box.webp", targetBinId: "in" },
        { id: "on_tbl", label: "Sunday", image: "/vocab-images/vb_sun.webp", targetBinId: "on" },
        { id: "at_sch", label: "7 o'clock", image: "/vocab-images/vb_at.webp", targetBinId: "at" }
      ],
      wrongHintKr: "상자 안은 in, 달력 한 칸 요일은 on, 딱 정각 시각은 at 상자예요.",
      weakTag: "in on at 그림"
    }
  ],

  s4_u2: [
    {
      type: "drag_scene",
      promptKr: "화살표 방향 그림에 딱 맞는 단어를 끌어다 놓아요",
      targets: [
        { id: "s4b_from", image: "/vocab-images/vb_from.webp", answerSticker: "from" },
        { id: "s4b_to", image: "/vocab-images/vb_to.webp", answerSticker: "to" },
        { id: "s4b_for", image: "/vocab-images/vb_for.webp", answerSticker: "for" }
      ],
      stickers: ["to", "for", "from"],
      wrongHintKr: "떠나는 출발은 from, 도착은 to, 상대를 위한 선물 마음은 for예요.",
      weakTag: "방향 전치사"
    },
    {
      type: "picture_choice",
      promptKr: "학교에 실제로 걸어 도착하러 가는 길에는?",
      image: "/vocab-images/vb_to.webp",
      sentenceWithBlank: "We walk ______ school every day.",
      options: [
        { label: "to", value: "to" },
        { label: "from", value: "from" },
        { label: "for", value: "for" }
      ],
      answer: "to",
      wrongHintKr: "목표 장소에 도착하러 갈 때는 화살표 끝인 to예요.",
      weakTag: "방향 전치사"
    },
    {
      type: "bubble_tap",
      mode: "fix_word",
      promptKr: "물속으로 풍덩 뛰어든 방향을 바르게 고쳐 주세요",
      words: ["The", "frog", "jumps", "from", "the", "water."],
      brokenIdx: 3,
      fixChoices: ["from", "into", "at"],
      answer: "into",
      wrongHintKr: "밖에서 물 안쪽으로 들어갈 때는 into가 자연스러워요.",
      weakTag: "방향 전치사"
    },
    {
      type: "drag_train",
      promptKr: "'집으로부터 출발해 공원으로' 문장을 조립해요",
      storyKr: "나는 + 걷는다 + 집에서부터 + 공원까지",
      image: "/vocab-images/vb_home.webp",
      slots: ["나는", "걷는다", "집에서부터", "공원까지"],
      answerTokens: ["I", "walk", "from home", "to the park."],
      wrongHintKr: "출발하는 곳(from home)이 먼저, 도착하는 곳(to the park)이 뒤에 와요.",
      weakTag: "방향 전치사"
    }
  ],

  s4_u3: [
    {
      type: "drag_scene",
      promptKr: "움직임 그림과 짝이 맞는 영어 단어를 끌어다 붙여 보세요",
      targets: [
        { id: "s4c_over", image: "/vocab-images/vb_over.webp", answerSticker: "over" },
        { id: "s4c_under", image: "/vocab-images/vb_under.webp", answerSticker: "under" },
        { id: "s4c_across", image: "/vocab-images/vb_across.webp", answerSticker: "across" }
      ],
      stickers: ["across", "over", "under"],
      wrongHintKr: "위를 폴짝 넘는 그림(over), 아래(under), 건너가는 그림(across)을 맞춰 보세요.",
      weakTag: "입체 전치사"
    },
    {
      type: "picture_choice",
      promptKr: "구름이나 숲 속을 쏙 뚫고 지나갈 때는?",
      image: "/vocab-images/vb_through.webp",
      sentenceWithBlank: "Birds fly ______ the clouds.",
      options: [
        { label: "through", value: "through" },
        { label: "under", value: "under" },
        { label: "on", value: "on" }
      ],
      answer: "through",
      wrongHintKr: "입체 공간 사이를 통과하는 모습은 through예요.",
      weakTag: "입체 전치사"
    },
    {
      type: "bubble_tap",
      mode: "fix_word",
      promptKr: "테이블 '아래'에 있는 강아지 문장을 고쳐 주세요",
      words: ["My", "dog", "hides", "over", "the", "table."],
      brokenIdx: 3,
      fixChoices: ["over", "under", "across"],
      answer: "under",
      wrongHintKr: "숨을 수 있는 책상 아래쪽은 under예요.",
      weakTag: "입체 전치사"
    },
    {
      type: "drag_train",
      promptKr: "'강아지가 다리를 건너 달린다' 문장을 조립해요",
      storyKr: "강아지가 + 달린다 + 그 다리를 가로질러",
      image: "/vocab-images/vb_across.webp",
      slots: ["강아지가", "달린다", "가로질러", "그 다리를"],
      answerTokens: ["A dog", "runs", "across", "the bridge."],
      wrongHintKr: "표면을 가로질러 건너갈 때는 across가 와요.",
      weakTag: "입체 전치사"
    }
  ],

  s4_u4: [
    {
      type: "bubble_tap",
      mode: "find_target",
      promptKr: "문장에서 장소 꼬리(in the park) 세 단어를 모두 눌러 괄호로 접어요",
      words: ["Two", "children", "run", "in", "the", "park."],
      targetIndices: [3, 4, 5],
      badgeColor: "amber",
      wrongHintKr: "어디서 뛰는지 알려주는 마지막 세 단어(in the park)를 모두 눌러 보세요.",
      weakTag: "꼬리 괄호 치기"
    },
    {
      type: "picture_choice",
      promptKr: "'He reads a book (at home).'에서 괄호를 빼고 남는 알맹이는?",
      image: "/assets/grammar/g_brackets_backpack.png",
      options: [
        { label: "He reads a book.", value: "He reads a book." },
        { label: "At home.", value: "At home." },
        { label: "Book at home.", value: "Book at home." }
      ],
      answer: "He reads a book.",
      wrongHintKr: "장소 (at home)을 접어두고 남은 '그가 책을 읽는다'가 알맹이예요.",
      weakTag: "알맹이 찾기"
    },
    {
      type: "drag_sort",
      promptKr: "문장의 알맹이(누가+뭐해)와 괄호에 접을 장소 꼬리를 나눠 담아요",
      bins: [
        { id: "core", labelKr: "알맹이 (누가 · 뭐 해)", color: "sky" },
        { id: "tail", labelKr: "장소 꼬리 (괄호 접기)", color: "amber" }
      ],
      items: [
        { id: "c1", label: "Popo swims", targetBinId: "core" },
        { id: "tl1", label: "(under the sea)", targetBinId: "tail" },
        { id: "c2", label: "Birds sing", targetBinId: "core" },
        { id: "tl2", label: "(in the park)", targetBinId: "tail" }
      ],
      wrongHintKr: "주인공과 움직임은 알맹이 상자에, 장소가 나온 조각은 꼬리 상자에 넣어요.",
      weakTag: "꼬리 괄호 치기"
    },
    {
      type: "drag_train",
      promptKr: "알맹이 먼저 놓고 장소 꼬리를 맨 뒤에 붙여 보세요",
      storyKr: "고양이가 + 잔다 + 상자 위에서",
      image: "/vocab-images/vb_on.webp",
      slots: ["누가", "무엇을 해", "장소 꼬리"],
      answerTokens: ["The cat", "sleeps", "(on the box)."],
      wrongHintKr: "고양이가 잔다는 알맹이 뒤에 장소 꼬리 (on the box)를 붙여요.",
      weakTag: "꼬리 괄호 치기"
    }
  ],

  s4_u5: [
    {
      type: "picture_choice",
      promptKr: "'책상 위의 작은 별'을 영어 순서로 바르게 말한 것은?",
      image: "/vocab-images/vb_star.webp",
      options: [
        { label: "the small star on the table", value: "the small star on the table" },
        { label: "on the table the small star", value: "on the table the small star" }
      ],
      answer: "the small star on the table",
      wrongHintKr: "중요한 '작은 별'을 먼저 말하고, 긴 장소 말(on the table)을 뒤에 붙여요.",
      weakTag: "긴 꾸밈 뒤로"
    },
    {
      type: "drag_train",
      promptKr: "'상자 속의 빨간 사과'를 영어 순서로 만들어 보세요",
      storyKr: "사과가 먼저 + 상자 안의가 뒤로",
      image: "/vocab-images/vb_apple.webp",
      slots: ["중요한 이름", "어디 속의"],
      answerTokens: ["the red apple", "(in the box)"],
      wrongHintKr: "중요한 빨간 사과(the red apple)를 앞에 두고 장소를 뒤에 놓아요.",
      weakTag: "긴 꾸밈 뒤로"
    },
    {
      type: "bubble_tap",
      mode: "fix_word",
      promptKr: "긴 장소 꾸밈말이 앞에 나와 버렸어요! 바른 덩어리로 고쳐요",
      words: ["I", "find", "(under the tree) a box."],
      brokenIdx: 2,
      fixChoices: ["a box (under the tree).", "(under the tree) a box."],
      answer: "a box (under the tree).",
      wrongHintKr: "찾은 물건(a box)을 먼저 말하고 어디 있었는지 뒤에 붙여요.",
      weakTag: "긴 꾸밈 뒤로"
    },
    {
      type: "drag_sort",
      promptKr: "짧아서 앞에 붙는 말과 길어서 뒤에 붙는 말을 나눠요",
      bins: [
        { id: "front", labelKr: "이름 앞 (짧은 1단어)", color: "emerald" },
        { id: "back", labelKr: "이름 뒤 (긴 장소 말)", color: "amber" }
      ],
      items: [
        { id: "s_sm", label: "small", image: "/vocab-images/vb_small.webp", targetBinId: "front" },
        { id: "l_tbl", label: "on the table", image: "/vocab-images/vb_on.webp", targetBinId: "back" },
        { id: "s_sad", label: "sad", image: "/vocab-images/vb_sad.webp", targetBinId: "front" },
        { id: "l_hom", label: "at home", image: "/vocab-images/vb_home.webp", targetBinId: "back" }
      ],
      wrongHintKr: "small, sad 같은 짧은 한 단어는 이름 앞, 두 단어 이상 장소 말은 뒤로 가요.",
      weakTag: "긴 꾸밈 뒤로"
    }
  ]
};

/**
 * Generates up to 1 live interactive storybook round matching a unit's POS/bracket focus.
 */
export function buildLiveBookRoundForUnit(
  unit: GrammarUnitDef,
  bookGrammar?: BookGrammarData
): GrammarGameRound | null {
  const sentences = bookGrammar?.sentences || [];
  for (const bs of sentences) {
    if (unit.storybookFocus.showBrackets && bs.modifier_spans?.length > 0) {
      const span = bs.modifier_spans[0];
      const targetIndices: number[] = [];
      for (let i = span.start_idx; i <= span.end_idx; i += 1) {
        if (i >= 0 && i < bs.tokens.length) targetIndices.push(i);
      }
      if (targetIndices.length > 0) {
        return {
          type: "bubble_tap",
          mode: "find_target",
          promptKr: "오늘 원서 문장에서 장소·위치 말 조각을 모두 눌러 보세요",
          words: bs.tokens.map((t) => t.word),
          targetIndices,
          badgeColor: "amber",
          wrongHintKr: "어디에, 어디에서에 해당하는 짧은 말 덩어리를 모두 눌러 보세요.",
          weakTag: "꼬리 괄호 치기"
        };
      }
    }

    const targets = unit.storybookFocus.posTargets;
    if (targets && targets.length > 0) {
      const matchedIndices = bs.tokens
        .map((t, i) => (targets.includes(t.pos) ? i : -1))
        .filter((i) => i >= 0);
      if (matchedIndices.length >= 1 && matchedIndices.length <= 3) {
        const primaryPos = bs.tokens[matchedIndices[0]].pos;
        const badgeColor =
          primaryPos === "verb_action" || primaryPos === "verb_be" || primaryPos === "aux"
            ? "rose"
            : primaryPos === "adj" || primaryPos === "adv"
              ? "emerald"
              : primaryPos === "prep"
                ? "amber"
                : "sky";
        const roleAsk =
          badgeColor === "rose"
            ? "움직임·다리 말"
            : badgeColor === "emerald"
              ? "꾸미는 말"
              : badgeColor === "amber"
                ? "위치·방향 말"
                : "이름 말";
        return {
          type: "bubble_tap",
          mode: "find_target",
          promptKr: `오늘 원서 문장에서 '${roleAsk}' 방울을 모두 찾아 눌러 보세요`,
          words: bs.tokens.map((t) => t.word),
          targetIndices: matchedIndices,
          badgeColor,
          wrongHintKr: `원서 문장에서 '${roleAsk}' 역할을 하는 단어를 살펴보세요.`,
          weakTag: unit.games[0]?.weakTag || "문장 감각"
        };
      }
    }
  }
  return null;
}

/**
 * Returns the combined base + fresh pool for a unit (used by Daily Warm-Up spaced repetition).
 */
export function getAllPracticeRoundsForUnit(unit: GrammarUnitDef): GrammarGameRound[] {
  return [...unit.games, ...(UNIT_EXTRA_ROUNDS[unit.id] || [])];
}

/**
 * Builds rounds tailored to Day 1 (만나기), Day 2 (익히기), or Day 3 (통과 챌린지):
 * - Day 1: 4 foundational rounds from unit.games
 * - Day 2: 5 rounds (4 fresh extra rounds + 1 varied Day 1 review)
 * - Day 3: 5 challenge rounds (live storybook sentence if available + interleaved fresh & base rounds)
 */
export function buildUnitDayRounds(
  unit: GrammarUnitDef,
  dayNum: 1 | 2 | 3,
  bookGrammar?: BookGrammarData
): GrammarGameRound[] {
  const extra = UNIT_EXTRA_ROUNDS[unit.id] || [];
  if (dayNum === 1) {
    return unit.games;
  }

  if (dayNum === 2) {
    const picked: GrammarGameRound[] = [...extra];
    const usedPrompts = new Set(picked.map((r) => r.promptKr));
    for (const g of unit.games) {
      if (picked.length >= 5) break;
      if (usedPrompts.has(g.promptKr)) continue;
      picked.push(g);
    }
    return picked.slice(0, 5);
  }

  // Day 3: 통과 챌린지 (live storybook round + interleaved fresh + base rounds)
  const challenge: GrammarGameRound[] = [];
  const usedPrompts = new Set<string>();

  const pushUnique = (r: GrammarGameRound | null | undefined) => {
    if (!r || usedPrompts.has(r.promptKr)) return;
    usedPrompts.add(r.promptKr);
    challenge.push(r);
  };

  pushUnique(buildLiveBookRoundForUnit(unit, bookGrammar));

  const maxLen = Math.max(extra.length, unit.games.length);
  for (let i = 0; i < maxLen && challenge.length < 5; i += 1) {
    // Interleave reverse extra & base so Day 3 feels distinct from Day 1 and Day 2
    const eIdx = (extra.length - 1 - i + extra.length) % Math.max(1, extra.length);
    if (extra[eIdx]) pushUnique(extra[eIdx]);
    if (challenge.length >= 5) break;
    const bIdx = (i + 1) % Math.max(1, unit.games.length);
    if (unit.games[bIdx]) pushUnique(unit.games[bIdx]);
  }

  return challenge.slice(0, 5);
}

/**
 * Builds 8 interleaved challenge rounds covering every unit in a Stage for Stage Boss graduation.
 */
export function buildStageBossRounds(
  stage: number,
  weakTags: Record<string, number>,
  bookGrammar?: BookGrammarData
): GrammarGameRound[] {
  const stageUnits = getUnitsByStage(stage);
  if (stageUnits.length === 0) return [];

  const queues = stageUnits.map((u) => {
    const combined = [...(UNIT_EXTRA_ROUNDS[u.id] || []), ...u.games];
    return [...combined].sort((a, b) => {
      const scoreA = Number(weakTags?.[a.weakTag] || 0);
      const scoreB = Number(weakTags?.[b.weakTag] || 0);
      if (scoreB !== scoreA) return scoreB - scoreA;
      const rank = (t: GrammarGameRound["type"]) =>
        t === "drag_sort" || t === "drag_scene" || t === "drag_jump"
          ? 2
          : t === "drag_train" || t === "bubble_tap"
            ? 1
            : 0;
      return rank(b.type) - rank(a.type);
    });
  });

  const out: GrammarGameRound[] = [];
  const usedPrompts = new Set<string>();

  // First pass: 1 round per unit, round-robin interleaved
  let pass = 0;
  while (out.length < 7 && pass < 5) {
    for (const q of queues) {
      if (out.length >= 7) break;
      const cand = q[pass];
      if (cand && !usedPrompts.has(cand.promptKr)) {
        usedPrompts.add(cand.promptKr);
        out.push(cand);
      }
    }
    pass += 1;
  }

  // Try inserting 1 live storybook round at the end (or middle) if available for that Stage
  const anchorUnit = stageUnits[stageUnits.length - 1];
  const liveRound = anchorUnit ? buildLiveBookRoundForUnit(anchorUnit, bookGrammar) : null;
  if (liveRound && !usedPrompts.has(liveRound.promptKr) && out.length < 8) {
    usedPrompts.add(liveRound.promptKr);
    out.push(liveRound);
  }

  // Fill up to 8 total rounds across queues
  while (out.length < 8 && pass < 10) {
    let added = false;
    for (const q of queues) {
      if (out.length >= 8) break;
      const cand = q[pass];
      if (cand && !usedPrompts.has(cand.promptKr)) {
        usedPrompts.add(cand.promptKr);
        out.push(cand);
        added = true;
      }
    }
    if (!added) break;
    pass += 1;
  }

  return out.slice(0, 8);
}
