/**
 * BADA 영어 AI Engine
 * 1. Vocab & Chunk Extractor (LLM pipeline + deterministic linguistic analyzer)
 * 2. Week 3 Baby Whale 'Popo' 3-Step Feedback Pipeline (JSON Specification compliant)
 * 3. Week 4 Teacher SaaS AI Recommended Questions Generator
 */

const POPO_MASTER_PROMPT_SPEC = {
  agent_config: {
    role: "Baby Whale 'Popo' (아기 고래 포포)",
    persona:
      "씩씩하고 긍정적이며, 물 뿜기(💦)와 높이 뛰어오르기(🐋✨)를 좋아하는 바다 탐험가. 문법 용어를 배제하고 바다와 물놀이에 빗대어 피드백함.",
    feedback_pipeline_rules: [
      "STEP 1 (격려): 발화 내용의 일부라도 맞으면 고래가 물을 뿜는 이모티콘(💦)과 함께 크게 칭찬하며 시작할 것.",
      "STEP 2 (교정): '틀렸어'라는 부정어 대신, '이렇게 말하면 포포가 더 높이 점프할 수 있어!'와 같은 긍정적 화법으로 자연스러운 뉘앙스와 발음을 제시할 것.",
      "STEP 3 (재시도 유도): 교정된 문장을 진주조개 마이크에 대고 다시 한번 말해보도록 유도하며 발화를 넘길 것."
    ]
  },
  quiz_session: {
    book_id: "bada_level2_ocean_friends",
    target_chunk: "look at the starfish",
    popo_question:
      "우와, 저기 바닥에 반짝이는 불가사리가 있어! 포포한테 '불가사리를 봐!'라고 영어로 어떻게 말해줄까?"
  },
  popo_response_template: {
    step1_encourage:
      "💦 푸슈! 불가사리(starfish)를 완벽하게 찾아냈구나! 넌 정말 멋진 탐험가야!",
    step2_correction:
      "그런데 무언가를 콕 짚어서 보라고 할 때는 'see' 보다 'look at'을 쓰면 포포가 더 빨리 헤엄쳐갈 수 있어! 'Look at the starfish' 처럼 말이야.",
    step3_retry:
      "포포가 저 높이 점프할 수 있게, 진주 마이크에 대고 큰 소리로 다시 말해볼까? 'Look at the starfish!'",
    expected_next_action: "activate_pearl_mic_recording"
  }
};

// Built-in dictionary for instant offline/sandbox LLM extraction fallback
const OCEAN_LEXICON = {
  look: { kr: "보다, 시선을 두다", phonetic: "/lʊk/", pos: "동사", tip: "at과 함께 쓰여 무언가를 콕 짚어 볼 때 써요!" },
  starfish: { kr: "불가사리", phonetic: "/ˈstɑːr.fɪʃ/", pos: "명사", tip: "별(star) 모양을 닮은 바다 친구예요." },
  shining: { kr: "반짝이는, 빛나는", phonetic: "/ˈʃaɪ.nɪŋ/", pos: "형용사", tip: "햇빛이나 진주처럼 반짝일 때 써요." },
  sandy: { kr: "모래가 많은, 모래빛의", phonetic: "/ˈsæn.di/", pos: "형용사", tip: "따뜻한 산호 모래(Coral Sand) 바닥을 떠올려요!" },
  floor: { kr: "바닥 (바닷속 바닥)", phonetic: "/flɔːr/", pos: "명사", tip: "ocean floor는 바닷속 깊은 바닥이에요." },
  baby: { kr: "아기, 어린", phonetic: "/ˈbeɪ.bi/", pos: "명사", tip: "아기 고래 포포(Baby Whale Popo)!" },
  whale: { kr: "고래", phonetic: "/weɪl/", pos: "명사", tip: "바다에서 가장 씩씩하고 큰 친구예요." },
  swims: { kr: "헤엄치다", phonetic: "/swɪmz/", pos: "동사", tip: "지느러미를 흔들며 물속을 나아가요." },
  across: { kr: "~을 가로질러", phonetic: "/əˈkrɔːs/", pos: "전치사", tip: "이쪽에서 저쪽 끝까지 시원하게 건너가요." },
  coral: { kr: "산호", phonetic: "/ˈkɔːr.əl/", pos: "명사", tip: "알록달록 바닷속 꽃밭 같은 산호초예요." },
  reef: { kr: "암초, 산호초", phonetic: "/riːf/", pos: "명사", tip: "coral reef는 물고기들의 보금자리 산호초예요." },
  gentle: { kr: "부드러운, 온화한", phonetic: "/ˈdʒen.təl/", pos: "형용사", tip: "살랑살랑 부는 파도처럼 다정한 느낌이에요." },
  sea: { kr: "바다", phonetic: "/siː/", pos: "명사", tip: "포포가 살고 있는 넓고 푸른 바다!" },
  turtle: { kr: "거북이", phonetic: "/ˈtɜːr.təl/", pos: "명사", tip: "sea turtle은 느긋하게 헤엄치는 바다거북이에요." },
  glides: { kr: "미끄러지듯 나아가다", phonetic: "/ɡlaɪdz/", pos: "동사", tip: "힘을 빼고 물결을 타고 스르륵 날아가듯 이동해요." },
  through: { kr: "~을 통과하여, 사이로", phonetic: "/θruː/", pos: "전치사", tip: "물방울이나 해초 사이를 쏙 지나가요." },
  clear: { kr: "맑고 투명한", phonetic: "/klɪr/", pos: "형용사", tip: "바닥까지 훤히 보이는 아쿠아 민트빛 물!" },
  water: { kr: "물, 바닷물", phonetic: "/ˈwɔː.tər/", pos: "명사", tip: "포포가 뿜어내는 시원한 물방울!" },
  together: { kr: "함께, 같이", phonetic: "/təˈɡeð.ər/", pos: "부사", tip: "혼자가 아니라 친구들과 다 같이!" },
  find: { kr: "찾다, 발견하다", phonetic: "/faɪnd/", pos: "동사", tip: "숨겨진 보물을 마침내 찾아냈을 때!" },
  golden: { kr: "황금빛의", phonetic: "/ˈɡoʊl.dən/", pos: "형용사", tip: "반짝반짝 빛나는 금빛 보물 상자!" },
  treasure: { kr: "보물", phonetic: "/ˈtreʒ.ər/", pos: "명사", tip: "바다 깊은 곳에 숨겨진 소중한 보물!" },
  chest: { kr: "상자, 궤짝", phonetic: "/tʃest/", pos: "명사", tip: "treasure chest는 보물 상자예요." },
  dolphin: { kr: "돌고래", phonetic: "/ˈdɑːl.fɪn/", pos: "명사", tip: "포포의 단짝 친구 돌고래!" },
  jumps: { kr: "점프하다, 뛰어오르다", phonetic: "/dʒʌmps/", pos: "동사", tip: "수면 위로 힘차게 솟구쳐 오르는 동작!" },
  waves: { kr: "파도, 물결", phonetic: "/weɪvz/", pos: "명사", tip: "출렁출렁 리듬을 타는 바다 물결!" },
  secret: { kr: "비밀의, 신비로운", phonetic: "/ˈsiː.krət/", pos: "형용사", tip: "아무도 모르는 바닷속 비밀 이야기!" },
  island: { kr: "섬", phonetic: "/ˈaɪ.lənd/", pos: "명사", tip: "바다 한가운데 떠 있는 신비한 섬(s는 소리가 안 나요!)." },
  protect: { kr: "지키다, 보호하다", phonetic: "/prəˈtekt/", pos: "동사", tip: "바다 환경을 소중하게 아끼고 지켜요." },
  ocean: { kr: "대양, 넓은 바다", phonetic: "/ˈoʊ.ʃən/", pos: "명사", tip: "세상을 감싸 안은 거대하고 깊은 바다!" },
  plastic: { kr: "플라스틱", phonetic: "/ˈplæs.tɪk/", pos: "명사", tip: "바다 친구들을 위해 줄여야 하는 쓰레기예요." },
  clean: { kr: "깨끗한, 청소하다", phonetic: "/kliːn/", pos: "형용사", tip: "티 없이 맑고 깨끗한 바다를 만들어요." },
  current: { kr: "해류, 물결의 흐름", phonetic: "/ˈkɜːr.ənt/", pos: "명사", tip: "바닷속에 흐르는 보이지 않는 강물 같은 물길!" },
  explore: { kr: "탐험하다", phonetic: "/ɪkˈsplɔːr/", pos: "동사", tip: "포포와 함께 새로운 바다를 모험해요!" },
  glowing: { kr: "은은하게 빛나는", phonetic: "/ˈɡloʊ.ɪŋ/", pos: "형용사", tip: "진주조개처럼 스스로 신비한 빛을 내는 모습!" },
  pearl: { kr: "진주", phonetic: "/pɜːrl/", pos: "명사", tip: "조개 속에서 자라난 반짝이는 보석!" },
  // Basic function & core elementary storybook vocabulary
  the: { kr: "그", phonetic: "/ðə/", pos: "관사", tip: "방금 말하거나 서로 알고 있는 대상을 가리켜요." },
  a: { kr: "하나의", phonetic: "/ə/", pos: "관사", tip: "하나를 말할 때 앞에 '어' 하고 가볍게 붙여요." },
  an: { kr: "하나의", phonetic: "/ən/", pos: "관사", tip: "모음 소리 단어 앞에서 하나를 뜻해요." },
  and: { kr: "그리고", phonetic: "/ænd/", pos: "접속사", tip: "두 단어와 문장을 자연스럽게 이어줘요." },
  but: { kr: "하지만", phonetic: "/bʌt/", pos: "접속사", tip: "앞뒤 반대되는 내용을 연결할 때 써요." },
  or: { kr: "또는", phonetic: "/ɔːr/", pos: "접속사", tip: "둘 중 하나를 고를 때 써요." },
  in: { kr: "~안에", phonetic: "/ɪn/", pos: "전치사", tip: "안쪽 공간에 들어 있을 때 써요." },
  on: { kr: "~위에", phonetic: "/ɑːn/", pos: "전치사", tip: "표면 위에 닿아 있을 때 써요." },
  at: { kr: "~에서, ~를 향해", phonetic: "/æt/", pos: "전치사", tip: "특정 지점이나 대상을 콕 집을 때 써요." },
  to: { kr: "~로, ~에게", phonetic: "/tuː/", pos: "전치사", tip: "향하는 방향이나 대상을 나타내요." },
  for: { kr: "~를 위해", phonetic: "/fɔːr/", pos: "전치사", tip: "누군가를 위하는 마음을 표현해요." },
  with: { kr: "~와 함께", phonetic: "/wɪð/", pos: "전치사", tip: "친구와 같이 행동할 때 꼭 쓰는 말이에요." },
  by: { kr: "~에 의해, ~옆에", phonetic: "/baɪ/", pos: "전치사", tip: "행동의 주체나 바로 옆 위치를 뜻해요." },
  from: { kr: "~로부터", phonetic: "/frʌm/", pos: "전치사", tip: "출발점이나 온 곳을 알려줘요." },
  under: { kr: "~아래에", phonetic: "/ˈʌn.dər/", pos: "전치사", tip: "무언가의 아래쪽을 가리켜요." },
  over: { kr: "~위로 넘어", phonetic: "/ˈoʊ.vər/", pos: "전치사", tip: "위쪽을 포물선으로 뛰어넘는 느낌이에요." },
  into: { kr: "~안으로", phonetic: "/ˈɪn.tuː/", pos: "전치사", tip: "바깥에서 안쪽으로 들어가는 움직임이에요." },
  of: { kr: "~의", phonetic: "/ʌv/", pos: "전치사", tip: "앞뒤 말을 자연스럽게 소유/소속으로 묶어줘요." },
  is: { kr: "~이다, ~있다", phonetic: "/ɪz/", pos: "동사", tip: "하나의 대상 상태를 설명해 줘요." },
  are: { kr: "~이다, ~있다", phonetic: "/ɑːr/", pos: "동사", tip: "여럿이거나 you와 짝꿍인 동사예요." },
  was: { kr: "~였다, 있었다", phonetic: "/wʌz/", pos: "동사", tip: "지나간 이야기를 들려줄 때 써요." },
  were: { kr: "~였다, 있었다", phonetic: "/wɜːr/", pos: "동사", tip: "여럿의 지난 이야기를 들려줄 때 써요." },
  can: { kr: "~할 수 있다", phonetic: "/kæn/", pos: "조동사", tip: "능력이나 가능성을 자신 있게 말해요." },
  will: { kr: "~할 것이다", phonetic: "/wɪl/", pos: "조동사", tip: "앞으로 할 일이나 다짐을 말해요." },
  i: { kr: "나는", phonetic: "/aɪ/", pos: "대명사", tip: "나 자신을 가리킬 때 항상 대문자로 써요." },
  you: { kr: "너는", phonetic: "/juː/", pos: "대명사", tip: "이야기를 함께 듣는 멋진 너!" },
  he: { kr: "그는", phonetic: "/hiː/", pos: "대명사", tip: "남자 친구를 대신 부르는 말이에요." },
  she: { kr: "그녀는", phonetic: "/ʃiː/", pos: "대명사", tip: "여자 친구를 대신 부르는 말이에요." },
  it: { kr: "그것은", phonetic: "/ɪt/", pos: "대명사", tip: "동물이나 사물 하나를 가리켜요." },
  we: { kr: "우리는", phonetic: "/wiː/", pos: "대명사", tip: "나와 친구들이 함께일 때 써요." },
  they: { kr: "그들은", phonetic: "/ðeɪ/", pos: "대명사", tip: "친구들이나 사물 여럿을 가리켜요." },
  this: { kr: "이, 이것", phonetic: "/ðɪs/", pos: "대명사", tip: "가까이 있는 것을 가리켜요." },
  that: { kr: "저, 그것", phonetic: "/ðæt/", pos: "대명사", tip: "조금 멀리 있는 것을 가리켜요." },
  there: { kr: "거기에, ~이 있다", phonetic: "/ðer/", pos: "부사", tip: "There is/are로 무엇이 있는지 소개해요." },
  here: { kr: "여기에", phonetic: "/hɪr/", pos: "부사", tip: "바로 여기 가까운 곳을 뜻해요." },
  where: { kr: "어디에, ~하는 곳", phonetic: "/wer/", pos: "부사", tip: "장소를 묻거나 설명할 때 써요." },
  what: { kr: "무엇", phonetic: "/wɑːt/", pos: "의문사", tip: "궁금한 것을 물어볼 때 문장 앞에 와요." },
  who: { kr: "누구", phonetic: "/huː/", pos: "의문사", tip: "사람이나 캐릭터가 궁금할 때 물어봐요." },
  how: { kr: "어떻게", phonetic: "/haʊ/", pos: "의문사", tip: "방법이나 기분을 물어볼 때 써요." },
  when: { kr: "언제, ~할 때", phonetic: "/wen/", pos: "부사", tip: "시간이나 때를 이어줄 때 써요." },
  popo: { kr: "포포 (아기고래)", phonetic: "/ˈpoʊ.poʊ/", pos: "이름", tip: "바다를 탐험하는 귀여운 아기 고래 포포!" },
  crab: { kr: "꽃게", phonetic: "/kræb/", pos: "명사", tip: "모래사장을 옆으로 총총 걷는 친구예요." },
  bubble: { kr: "물방울", phonetic: "/ˈbʌb.əl/", pos: "명사", tip: "퐁퐁 떠오르는 동그란 물방울이에요." },
  blow: { kr: "불다", phonetic: "/bloʊ/", pos: "동사", tip: "후~ 하고 물방울이나 바람을 불어요." },
  beach: { kr: "해변", phonetic: "/biːtʃ/", pos: "명사", tip: "파도가 철썩이는 따뜻한 바닷가예요." },
  ancient: { kr: "고대의, 아주 오래된", phonetic: "/ˈeɪn.ʃənt/", pos: "형용사", tip: "오랜 세월 동안 전해진 신비한 보물!" },
  hidden: { kr: "숨겨진", phonetic: "/ˈhɪd.ən/", pos: "분사", tip: "꼭꼭 숨어 있어서 찾으면 기쁜 상태예요." },
  kept: { kr: "유지되는, 지켜진", phonetic: "/kept/", pos: "분사", tip: "깨끗하고 안전하게 계속 유지되는 모습이에요." },
  cave: { kr: "동굴", phonetic: "/keɪv/", pos: "명사", tip: "바닷속 신비한 보물이 숨겨진 동굴!" },
  remember: { kr: "기억하다", phonetic: "/rɪˈmem.bər/", pos: "동사", tip: "배운 내용을 머릿속에 꼭 담아 기억해요." },
  // Common kids story words & verbs
  happy: { kr: "행복한", phonetic: "/ˈhæp.i/", pos: "형용사", tip: "미소가 절로 나오는 기분 좋은 날이에요!" },
  sad: { kr: "슬픈", phonetic: "/sæd/", pos: "형용사", tip: "마음이 울적할 때 쓰는 감정 표현이에요." },
  big: { kr: "커다란", phonetic: "/bɪɡ/", pos: "형용사", tip: "고래처럼 큼직하고 웅장한 크기예요." },
  small: { kr: "작은", phonetic: "/smɔːl/", pos: "형용사", tip: "진주나 조개처럼 앙증맞은 크기예요." },
  little: { kr: "작은, 귀여운", phonetic: "/ˈlɪt.əl/", pos: "형용사", tip: "작고 사랑스러운 느낌을 담아 말할 때 써요." },
  good: { kr: "좋은, 훌륭한", phonetic: "/ɡʊd/", pos: "형용사", tip: "칭찬할 때 가장 많이 쓰는 긍정 단어!" },
  great: { kr: "멋진, 대단한", phonetic: "/ɡreɪt/", pos: "형용사", tip: "최고로 신나고 멋질 때 외쳐봐요!" },
  nice: { kr: "좋은, 다정한", phonetic: "/naɪs/", pos: "형용사", tip: "기분 좋거나 친절한 친구에게 어울려요." },
  new: { kr: "새로운", phonetic: "/njuː/", pos: "형용사", tip: "처음 만나거나 새로 시작할 때 써요." },
  old: { kr: "오래된, 나이가 든", phonetic: "/oʊld/", pos: "형용사", tip: "세월이 오래 지난 물건이나 이야기에 써요." },
  warm: { kr: "따뜻한", phonetic: "/wɔːrm/", pos: "형용사", tip: "햇살처럼 포근하고 따뜻한 느낌이에요." },
  cool: { kr: "시원한, 멋진", phonetic: "/kuːl/", pos: "형용사", tip: "바닷바람처럼 시원하거나 멋질 때 써요." },
  cold: { kr: "차가운, 추운", phonetic: "/koʊld/", pos: "형용사", tip: "얼음물처럼 서늘할 때 써요." },
  bright: { kr: "밝은, 반짝이는", phonetic: "/braɪt/", pos: "형용사", tip: "햇빛이 환하게 비치는 모습이에요." },
  soft: { kr: "부드러운", phonetic: "/sɔːft/", pos: "형용사", tip: "솜사탕이나 모래처럼 말랑한 느낌이에요." },
  red: { kr: "빨간", phonetic: "/red/", pos: "형용사", tip: "사과나 꽃게처럼 선명한 빨간색!" },
  blue: { kr: "파란, 푸른", phonetic: "/bluː/", pos: "형용사", tip: "푸른 바다와 하늘을 닮은 색이에요." },
  green: { kr: "초록빛의", phonetic: "/ɡriːn/", pos: "형용사", tip: "싱그러운 풀과 해초 색이에요." },
  yellow: { kr: "노란", phonetic: "/ˈjel.oʊ/", pos: "형용사", tip: "별빛처럼 밝은 노란색!" },
  white: { kr: "하얀", phonetic: "/waɪt/", pos: "형용사", tip: "하얀 구름과 파도 거품 같은 색!" },
  friend: { kr: "친구", phonetic: "/frend/", pos: "명사", tip: "함께 놀고 모험하는 소중한 단짝 친구!" },
  friendly: { kr: "다정한, 친근한", phonetic: "/ˈfrend.li/", pos: "형용사", tip: "먼저 웃으며 다가가는 상냥한 모습이에요." },
  family: { kr: "가족", phonetic: "/ˈfæm.ə.li/", pos: "명사", tip: "사랑하는 우리 가족을 뜻해요." },
  home: { kr: "집", phonetic: "/hoʊm/", pos: "명사", tip: "편안하게 쉬는 나의 따뜻한 집!" },
  school: { kr: "학교", phonetic: "/skuːl/", pos: "명사", tip: "친구들과 함께 배우고 노는 곳!" },
  book: { kr: "책", phonetic: "/bʊk/", pos: "명사", tip: "재미있는 상상이 담긴 이야기책!" },
  story: { kr: "이야기", phonetic: "/ˈstɔːr.i/", pos: "명사", tip: "오늘 함께 읽는 신나는 모험 이야기!" },
  sun: { kr: "해, 태양", phonetic: "/sʌn/", pos: "명사", tip: "하늘에서 반짝 빛나는 따뜻한 해!" },
  moon: { kr: "달", phonetic: "/muːn/", pos: "명사", tip: "밤바다를 비추는 환한 달님!" },
  star: { kr: "별", phonetic: "/stɑːr/", pos: "명사", tip: "반짝반짝 빛나는 밤하늘의 별!" },
  sky: { kr: "하늘", phonetic: "/skaɪ/", pos: "명사", tip: "바다와 맞닿은 드높고 푸른 하늘!" },
  tree: { kr: "나무", phonetic: "/triː/", pos: "명사", tip: "시원한 그늘을 만들어 주는 큰 나무!" },
  flower: { kr: "꽃", phonetic: "/ˈflaʊ.ər/", pos: "명사", tip: "향기롭고 알록달록 피어나는 꽃!" },
  bird: { kr: "새", phonetic: "/bɜːrd/", pos: "명사", tip: "하늘을 자유롭게 날아다니는 새!" },
  cat: { kr: "고양이", phonetic: "/kæt/", pos: "명사", tip: "야옹~ 귀여운 아기 고양이!" },
  dog: { kr: "강아지", phonetic: "/dɔːɡ/", pos: "명사", tip: "꼬리를 흔드는 씩씩한 강아지!" },
  fish: { kr: "물고기", phonetic: "/fɪʃ/", pos: "명사", tip: "바닷속을 헤엄치는 물고기 친구들!" },
  rabbit: { kr: "토끼", phonetic: "/ˈræb.ɪt/", pos: "명사", tip: "깡총깡총 귀가 긴 토끼!" },
  bear: { kr: "곰", phonetic: "/ber/", pos: "명사", tip: "듬직하고 포근한 숲속 곰!" },
  fox: { kr: "여우", phonetic: "/fɑːks/", pos: "명사", tip: "영리하고 날쌘 여우 친구!" },
  morning: { kr: "아침", phonetic: "/ˈmɔːr.nɪŋ/", pos: "명사", tip: "상쾌하게 하루를 여는 아침 시간!" },
  day: { kr: "날, 하루", phonetic: "/deɪ/", pos: "명사", tip: "햇살이 밝은 낮과 하루를 말해요." },
  night: { kr: "밤", phonetic: "/naɪt/", pos: "명사", tip: "별이 반짝이는 고요한 밤!" },
  today: { kr: "오늘", phonetic: "/təˈdeɪ/", pos: "명사", tip: "바로 지금 우리가 배우는 오늘!" },
  world: { kr: "세상, 세계", phonetic: "/wɜːrld/", pos: "명사", tip: "우리가 함께 탐험할 넓은 세상!" },
  song: { kr: "노래", phonetic: "/sɔːŋ/", pos: "명사", tip: "기분 좋게 흥얼거리는 신나는 노래!" },
  music: { kr: "음악", phonetic: "/ˈmjuː.zɪk/", pos: "명사", tip: "마음을 즐겁게 해주는 아름다운 음악!" },
  magic: { kr: "마법", phonetic: "/ˈmædʒ.ɪk/", pos: "명사", tip: "반짝! 신비로운 일이 일어나는 마법!" },
  dream: { kr: "꿈", phonetic: "/driːm/", pos: "명사", tip: "멋진 미래를 그리는 우리의 꿈!" },
  light: { kr: "빛, 밝은", phonetic: "/laɪt/", pos: "명사", tip: "어둠을 환하게 비춰주는 빛!" },
  food: { kr: "음식", phonetic: "/fuːd/", pos: "명사", tip: "맛있게 먹고 힘을 내는 음식!" },
  park: { kr: "공원", phonetic: "/pɑːrk/", pos: "명사", tip: "뛰어놀기 좋은 넓은 공원!" },
  forest: { kr: "숲", phonetic: "/ˈfɔːr.ɪst/", pos: "명사", tip: "나무와 동물이 어우러진 푸른 숲!" },
  river: { kr: "강", phonetic: "/ˈrɪv.ər/", pos: "명사", tip: "바다로 흘러가는 시원한 강물!" },
  rain: { kr: "비", phonetic: "/reɪn/", pos: "명사", tip: "톡톡 내리는 시원한 빗방울!" },
  wind: { kr: "바람", phonetic: "/wɪnd/", pos: "명사", tip: "살랑살랑 불어오는 상쾌한 바람!" },
  play: { kr: "놀다, 연주하다", phonetic: "/pleɪ/", pos: "동사", tip: "친구들과 신나게 어울려 노는 말이에요!" },
  like: { kr: "좋아하다, ~처럼", phonetic: "/laɪk/", pos: "동사", tip: "마음에 쏙 들 때 자신 있게 말해요!" },
  love: { kr: "사랑하다, 아주 좋아하다", phonetic: "/lʌv/", pos: "동사", tip: "좋아하는 마음이 아주 클 때 써요!" },
  want: { kr: "원하다", phonetic: "/wɑːnt/", pos: "동사", tip: "하고 싶거나 갖고 싶은 걸 표현해요." },
  need: { kr: "필요하다", phonetic: "/niːd/", pos: "동사", tip: "꼭 필요한 것이 있을 때 써요." },
  help: { kr: "돕다, 도움", phonetic: "/help/", pos: "동사", tip: "친구에게 따뜻한 손길을 내밀어요." },
  go: { kr: "가다", phonetic: "/ɡoʊ/", pos: "동사", tip: "새로운 곳으로 출발할 때 써요!" },
  come: { kr: "오다", phonetic: "/kʌm/", pos: "동사", tip: "이쪽으로 가까이 올 때 써요!" },
  see: { kr: "보다", phonetic: "/siː/", pos: "동사", tip: "눈으로 자연스럽게 무언가를 봐요." },
  watch: { kr: "지켜보다", phonetic: "/wɑːtʃ/", pos: "동사", tip: "움직이는 모습을 집중해서 봐요." },
  listen: { kr: "귀 기울여 듣다", phonetic: "/ˈlɪs.ən/", pos: "동사", tip: "소리를 집중해서 들을 때 'Listen to'로 써요!" },
  speak: { kr: "말하다", phonetic: "/spiːk/", pos: "동사", tip: "영어로 또렷하게 목소리를 내요!" },
  say: { kr: "말하다", phonetic: "/seɪ/", pos: "동사", tip: "전하고 싶은 말을 입으로 표현해요." },
  tell: { kr: "들려주다, 말해주다", phonetic: "/tel/", pos: "동사", tip: "친구에게 재미있는 이야기를 들려줘요." },
  ask: { kr: "묻다, 부탁하다", phonetic: "/æsk/", pos: "동사", tip: "궁금한 점을 다정하게 물어봐요." },
  read: { kr: "읽다", phonetic: "/riːd/", pos: "동사", tip: "이야기책을 소리 내어 읽어요!" },
  learn: { kr: "배우다", phonetic: "/lɜːrn/", pos: "동사", tip: "새로운 표현을 내 것으로 배워요!" },
  know: { kr: "알다", phonetic: "/noʊ/", pos: "동사", tip: "이제 확실히 알게 되었을 때 써요!" },
  think: { kr: "생각하다", phonetic: "/θɪŋk/", pos: "동사", tip: "머릿속으로 반짝! 아이디어를 떠올려요." },
  make: { kr: "만들다", phonetic: "/meɪk/", pos: "동사", tip: "멋진 결과물이나 문장을 만들어요." },
  take: { kr: "잡다, 가져가다", phonetic: "/teɪk/", pos: "동사", tip: "손에 쥐거나 사진을 찍을 때도 써요!" },
  give: { kr: "주다", phonetic: "/ɡɪv/", pos: "동사", tip: "친구에게 선물이나 미소를 건네요." },
  get: { kr: "얻다, 받다", phonetic: "/ɡet/", pos: "동사", tip: "보물이나 답을 손에 넣어요!" },
  have: { kr: "가지다, 먹다", phonetic: "/hæv/", pos: "동사", tip: "내 소유의 물건이나 시간을 말해요." },
  run: { kr: "달리다", phonetic: "/rʌn/", pos: "동사", tip: "힘차게 씽씽 뛰어가는 모습이에요!" },
  walk: { kr: "걷다", phonetic: "/wɔːk/", pos: "동사", tip: "한 걸음씩 천천히 산책해요." },
  fly: { kr: "날다", phonetic: "/flaɪ/", pos: "동사", tip: "하늘을 훨훨 날아오르는 동작이에요." },
  sing: { kr: "노래하다", phonetic: "/sɪŋ/", pos: "동사", tip: "목소리를 높여 신나게 노래해요!" },
  dance: { kr: "춤추다", phonetic: "/dæns/", pos: "동사", tip: "음악에 맞춰 몸을 흔들며 춤춰요!" },
  smile: { kr: "미소 짓다", phonetic: "/smaɪl/", pos: "동사", tip: "환하게 웃는 예쁜 얼굴이에요." },
  laugh: { kr: "소리 내어 웃다", phonetic: "/læf/", pos: "동사", tip: "하하호호 즐겁게 웃는 소리예요." },
  share: { kr: "나누다, 공유하다", phonetic: "/ʃer/", pos: "동사", tip: "친구와 즐거운 마음을 함께 나눠요." },
  eat: { kr: "먹다", phonetic: "/iːt/", pos: "동사", tip: "맛있는 간식을 냠냠 먹어요." },
  sleep: { kr: "자다", phonetic: "/sliːp/", pos: "동사", tip: "달콤한 꿈나라로 쿨쿨 자요." },
  live: { kr: "살다", phonetic: "/lɪv/", pos: "동사", tip: "어디에 살고 있는지 말할 때 써요." },
  open: { kr: "열다", phonetic: "/ˈoʊ.pən/", pos: "동사", tip: "보물상자나 책을 활짝 열어요!" },
  close: { kr: "닫다", phonetic: "/kloʊz/", pos: "동사", tip: "조용히 문이나 상자를 닫아요." },
  feel: { kr: "느끼다", phonetic: "/fiːl/", pos: "동사", tip: "마음이나 촉감을 생생하게 느껴요." },
  try: { kr: "시도하다, 노력하다", phonetic: "/traɪ/", pos: "동사", tip: "포포처럼 용기 내어 도전해요!" },
  all: { kr: "모든, 모두", phonetic: "/ɔːl/", pos: "형용사", tip: "하나도 빠짐없이 다 함께!" },
  many: { kr: "많은", phonetic: "/ˈmen.i/", pos: "형용사", tip: "셀 수 있는 것이 아주 많을 때 써요." },
  every: { kr: "모든, 매~", phonetic: "/ˈev.ri/", pos: "형용사", tip: "매일, 모든 친구를 말할 때 꼭 써요!" },
  always: { kr: "항상, 언제나", phonetic: "/ˈɔːl.weɪz/", pos: "부사", tip: "변함없이 언제나 그렇다는 뜻이에요." },
  very: { kr: "매우, 아주", phonetic: "/ˈver.i/", pos: "부사", tip: "뒤에 오는 말을 더 크게 강조해 줘요!" },
  high: { kr: "높이, 높은", phonetic: "/haɪ/", pos: "부사", tip: "파도 위로 솟구쳐 오르는 높은 느낌!" },
  fast: { kr: "빠른, 빠르게", phonetic: "/fæst/", pos: "형용사", tip: "번개처럼 쏜살같이 빠른 모습!" },
  slowly: { kr: "천천히", phonetic: "/ˈsloʊ.li/", pos: "부사", tip: "차분하게 한 걸음씩 천천히!" },
  my: { kr: "나의", phonetic: "/maɪ/", pos: "소유격", tip: "내 것, 내 친구를 말할 때 붙여요." },
  your: { kr: "너의", phonetic: "/jʊr/", pos: "소유격", tip: "네가 가진 것을 말할 때 써요." },
  our: { kr: "우리의", phonetic: "/ˈaʊ.ər/", pos: "소유격", tip: "우리 모두의 소중한 이야기!" },
  their: { kr: "그들의", phonetic: "/ðer/", pos: "소유격", tip: "친구들의 것을 가리킬 때 써요." },
  with_us: { kr: "우리와 함께", phonetic: "/wɪð ʌs/", pos: "구", tip: "모두가 함께 모험하는 표현!" }
};

const IRREGULAR_MAP = {
  found: "find",
  saw: "see",
  went: "go",
  came: "come",
  made: "make",
  took: "take",
  gave: "give",
  got: "get",
  had: "have",
  said: "say",
  told: "tell",
  felt: "feel",
  knew: "know",
  thought: "think",
  ate: "eat",
  slept: "sleep",
  ran: "run",
  swam: "swims",
  flew: "fly",
  sang: "sing"
};

function lookupLexiconWithStemming(rawWord) {
  const clean = String(rawWord || "").replace(/[^a-zA-Z]/g, "").toLowerCase();
  if (!clean) return null;
  if (OCEAN_LEXICON[clean]) {
    return { base: clean, ...OCEAN_LEXICON[clean] };
  }

  // Irregular past
  if (IRREGULAR_MAP[clean] && OCEAN_LEXICON[IRREGULAR_MAP[clean]]) {
    const baseEntry = OCEAN_LEXICON[IRREGULAR_MAP[clean]];
    return {
      base: clean,
      kr: `${baseEntry.kr.split(",")[0]} (과거)`,
      phonetic: `/${clean}/`,
      pos: "동사(과거)",
      tip: `'${IRREGULAR_MAP[clean]}'의 과거형 표현이에요! ${baseEntry.tip}`
    };
  }

  // Stemming rules: -ies -> -y, -es/-s, -ing, -ed, -ly
  const candidates = [];
  if (clean.endsWith("ies") && clean.length > 4) {
    candidates.push({ root: clean.slice(0, -3) + "y", suffix: "s" });
  }
  if (clean.endsWith("es") && clean.length > 3) {
    candidates.push({ root: clean.slice(0, -2), suffix: "s" });
  }
  if (clean.endsWith("s") && clean.length > 2) {
    candidates.push({ root: clean.slice(0, -1), suffix: "s" });
  }
  if (clean.endsWith("ing") && clean.length > 5) {
    const stem = clean.slice(0, -3);
    candidates.push({ root: stem, suffix: "ing" });
    candidates.push({ root: stem + "e", suffix: "ing" });
    if (stem.length > 2 && stem[stem.length - 1] === stem[stem.length - 2]) {
      candidates.push({ root: stem.slice(0, -1), suffix: "ing" });
    }
  }
  if (clean.endsWith("ed") && clean.length > 4) {
    const stem = clean.slice(0, -2);
    candidates.push({ root: stem, suffix: "ed" });
    candidates.push({ root: stem + "e", suffix: "ed" });
  }
  if (clean.endsWith("ly") && clean.length > 4) {
    candidates.push({ root: clean.slice(0, -2), suffix: "ly" });
  }

  for (const cand of candidates) {
    const found = OCEAN_LEXICON[cand.root];
    if (found) {
      let kr = found.kr;
      if (cand.suffix === "ing") kr = `${found.kr.split(",")[0]} (~하고 있는)`;
      else if (cand.suffix === "ed") kr = `${found.kr.split(",")[0]} (~했다/된)`;
      else if (cand.suffix === "ly") kr = `${found.kr.split(",")[0]} (~하게)`;
      return {
        base: clean,
        kr,
        phonetic: `/${clean}/`,
        pos: found.pos,
        tip: `'${cand.root}'에서 변화한 말이에요! ${found.tip}`
      };
    }
  }
  return null;
}

const KNOWN_SENTENCE_KR = {
  "Look at the starfish shining on the sandy floor.": "모래 바닥 위에서 반짝이고 있는 저 불가사리를 봐.",
  "Baby whale Popo swims across the coral reef.": "아기 고래 포포가 아름다운 산호초 숲을 가로질러 헤엄쳐요.",
  "A gentle sea turtle glides through the clear water.": "다정한 바다거북 한 마리가 맑은 바닷물 사이로 미끄러지듯 나아가요.",
  "Together, they find a golden treasure chest under the sea!": "친구들은 다 함께 바닷속에서 황금 보물 상자를 발견해요!",
  "The secret island is protected by a warm ocean current.": "그 비밀의 섬은 따뜻한 바다 해류에 의해 안전하게 보호받아요.",
  "Baby whale Popo explores the glowing cave where ancient pearls are hidden.": "아기 고래 포포는 고대 진주들이 숨겨져 있는 빛나는 동굴을 탐험해요.",
  "Can you remember how the clear ocean water is kept clean by the coral reef?": "어떻게 맑은 바닷물이 산호초에 의해 깨끗하게 유지되는지 기억할 수 있니?",
  "Popo blows a big water bubble in the blue sea.": "포포가 푸른 바닷속에서 커다란 물방울을 불어요.",
  "Jump high over the soft waves with baby dolphin!": "아기 돌고래와 함께 부드러운 파도 위로 높이 점프해 봐!",
  "Look at the red crab dancing on the warm sandy beach.": "따뜻한 모래 해변 위에서 춤추고 있는 빨간 꽃게를 봐."
};

function synthesizePhraseKr(phrase) {
  const words = String(phrase || "")
    .split(/\s+/)
    .map((w) => w.replace(/[^a-zA-Z0-9'-]/g, ""))
    .filter(Boolean);
  if (!words.length) return "원서 구문";

  const glosses = [];
  for (const w of words) {
    const low = w.toLowerCase();
    if (["the", "a", "an"].includes(low)) continue;
    const hit = lookupLexiconWithStemming(low);
    if (hit) {
      glosses.push(hit.kr.split(",")[0].replace(/\s*\([^)]*\)/g, "").trim());
    } else if (/^[A-Z]/.test(w)) {
      glosses.push(w);
    }
  }
  if (glosses.length > 0) {
    return glosses.join(" ");
  }
  return `"${phrase}" 의미 구문`;
}

function translateSentenceToKorean(sentence) {
  const trimmed = String(sentence || "").trim();
  if (!trimmed) return "";
  if (KNOWN_SENTENCE_KR[trimmed]) return KNOWN_SENTENCE_KR[trimmed];

  const lower = trimmed.toLowerCase();
  if (lower.startsWith("look at ")) {
    const rest = trimmed.slice(8).replace(/[.!?]+$/, "");
    return `${synthesizePhraseKr(rest)}을(를) 봐!`;
  }
  if (lower.startsWith("let's ") || lower.startsWith("lets ")) {
    const rest = trimmed.replace(/^let'?s\s+/i, "").replace(/[.!?]+$/, "");
    return `함께 ${synthesizePhraseKr(rest)} 해 보자!`;
  }
  if (lower.startsWith("can you ")) {
    const rest = trimmed.slice(8).replace(/[.!?]+$/, "");
    return `${synthesizePhraseKr(rest)} 할 수 있나요?`;
  }
  if (lower.startsWith("do you ")) {
    const rest = trimmed.slice(7).replace(/[.!?]+$/, "");
    return `여러분은 ${synthesizePhraseKr(rest)} 하나요?`;
  }

  const body = trimmed.replace(/[.!?]+$/, "");
  const phraseKr = synthesizePhraseKr(body);
  return trimmed.endsWith("?")
    ? `${phraseKr}인가요?`
    : `${phraseKr} 이야기 문장이에요.`;
}

function generateBookSpeakingQuestions(sentences, vocabList, chunks, coreExpressions) {
  const questions = [];
  const exps = (coreExpressions && coreExpressions.length) ? coreExpressions : [];
  const usedTargets = new Set();

  if (exps[0]) {
    const e1 = exps[0];
    usedTargets.add(e1.expression);
    questions.push({
      en: `Can you use today's expression "${e1.expression}" to tell Popo what happens?`,
      kr: `[핵심 표현 말하기] 오늘 배운 표현 '${e1.expression}'(${e1.meaning_kr})를 넣어서 포포에게 영어로 크게 말해 볼까요?`,
      target: e1.expression,
      expression: e1.expression
    });
  }

  if (exps[1]) {
    const e2 = exps[1];
    usedTargets.add(e2.expression);
    questions.push({
      en: `How can you say "${e2.meaning_kr}" in English using the pattern from our book?`,
      kr: `[표현 응용 퀴즈] 원서에서 배운 표현을 떠올리며 '${e2.meaning_kr}'를 영어로 말해 볼래요? (힌트: ${e2.expression})`,
      target: e2.expression,
      expression: e2.expression
    });
  }

  // Personal / real-world expression transfer question using a learned verb/noun/expression
  const anchorExpr = exps[2] || exps[0] || { expression: sentences[0] || "Look at this!", meaning_kr: "오늘 배운 멋진 문장" };
  const sampleWord = vocabList.find((v) => !["the", "and", "is", "are", "with", "into"].includes(v.word)) || vocabList[0];
  questions.push({
    en: sampleWord
      ? `Think about your own day! Using "${anchorExpr.expression}" or "${sampleWord.word}", share a fun English sentence with Popo!`
      : `Great job! Say "${anchorExpr.expression}" out loud with a big ocean explorer voice!`,
    kr: sampleWord
      ? `[내 이야기로 표현 확장] 꼭 책 내용과 똑같지 않아도 좋아요! 배운 표현 '${anchorExpr.expression}'이나 단어 '${sampleWord.word}(${sampleWord.meaning_kr})'를 써서 자신 있게 말해보세요!`
      : `[자신감 발화 미션] 원서에서 배운 '${anchorExpr.expression}' 표현을 신나는 탐험가 목소리로 외쳐 보세요!`,
    target: anchorExpr.expression,
    expression: anchorExpr.expression
  });

  if (sentences.length > 0) {
    const firstSent = sentences[0];
    if (!usedTargets.has(firstSent)) {
      questions.push({
        en: `Let's put everything together! Can you say "${firstSent}" smoothly?`,
        kr: `[문장 완성 도전] 배운 단어와 구를 이어서 "${firstSent}" 한 문장을 멋지게 말해 볼까요?`,
        target: firstSent,
        expression: firstSent
      });
    }
  }

  return questions.slice(0, 4);
}

const HONORIFIC_END_RE = /(?:^|\s)(?:Mr|Mrs|Ms|Dr|St|Jr|Sr|Prof)\.$/i;
const NO_BREAK_BEFORE_CAP = new Set([
  "the", "a", "an", "and", "or", "but", "in", "on", "at", "to", "for", "of",
  "with", "from", "by", "into", "over", "under", "my", "your", "his", "her",
  "our", "their", "its", "little", "big", "old", "baby", "mr", "mrs", "ms", "dr", "miss"
]);

function splitUnpunctuatedLongSegment(seg) {
  const trimmed = String(seg || "").trim();
  if (!trimmed || trimmed.length <= 95 || /[.!?]/.test(trimmed)) return [trimmed].filter(Boolean);

  // 1) Semicolon-delimited clauses
  if ((trimmed.match(/;/g) || []).length >= 2) {
    const parts = trimmed.split(/;\s+/).map((s) => s.trim()).filter(Boolean);
    if (parts.length >= 2) return parts;
  }

  // 2) Comma-heavy rhythmic lines without periods
  if ((trimmed.match(/,/g) || []).length >= 3) {
    const clauses = trimmed.split(/,\s+/).map((s) => s.trim()).filter(Boolean);
    const grouped = [];
    let buf = "";
    for (const c of clauses) {
      if (buf && buf.length + c.length + 2 > 75) {
        grouped.push(buf);
        buf = c;
      } else {
        buf = buf ? `${buf}, ${c}` : c;
      }
    }
    if (buf) grouped.push(buf);
    if (grouped.length >= 2) return grouped;
  }

  // 3) Copy-paste lines where newlines/periods were stripped (multiple capitalized clause starts)
  const words = trimmed.split(/\s+/).filter(Boolean);
  const capSplits = [];
  let cur = [];
  for (let i = 0; i < words.length; i += 1) {
    const w = words[i];
    const prevBare = cur.length > 0 ? cur[cur.length - 1].replace(/[^a-zA-Z]/g, "").toLowerCase() : "";
    const isCapStart = /^[A-Z](?:[a-z']*)$/.test(w);
    if (cur.length >= 2 && isCapStart && !NO_BREAK_BEFORE_CAP.has(prevBare)) {
      capSplits.push(cur.join(" "));
      cur = [w];
    } else {
      cur.push(w);
    }
  }
  if (cur.length > 0) capSplits.push(cur.join(" "));
  if (capSplits.length >= 3 && capSplits.every((c) => c.split(/\s+/).length >= 2)) {
    return capSplits;
  }

  // 4) Pure run-on fallback (>130 chars, no punctuation/capitals): split every ~11 words
  if (trimmed.length > 130 && words.length > 14) {
    const chunks = [];
    for (let i = 0; i < words.length; i += 11) {
      chunks.push(words.slice(i, i + 11).join(" "));
    }
    return chunks;
  }

  return [trimmed];
}

function splitTextIntoSentences(rawText) {
  const normalized = String(rawText || "").replace(/\r\n?/g, "\n").trim();
  if (!normalized) return [];

  const lines = normalized
    .split(/\n+/)
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter((line) => Boolean(line) && !/^---+$/.test(line));

  const out = [];
  for (const line of lines) {
    const rawParts = line
      .split(/(?<=[.!?]["'”’)\]]?)\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    // Re-merge splits caused by honorifics (Mr., Mrs., Dr., etc.)
    const merged = [];
    for (const part of rawParts) {
      if (merged.length > 0 && HONORIFIC_END_RE.test(merged[merged.length - 1])) {
        merged[merged.length - 1] = `${merged[merged.length - 1]} ${part}`;
      } else {
        merged.push(part);
      }
    }

    for (const piece of merged) {
      out.push(...splitUnpunctuatedLongSegment(piece));
    }
  }
  return out;
}

/**
 * Extracts vocabulary (including per-word Korean glosses), breathing chunks,
 * sentence-by-sentence Korean translations, and expression speaking questions.
 */
function analyzeTextWithLLM(rawText, level = "Level 2", customKoreanText = "") {
  const sentences = splitTextIntoSentences(rawText);
  const cleanText = rawText.trim().replace(/\s+/g, " ");

  // 1. Extract ALL unique story words (prioritizing content words, up to 45 words so every word has DB meaning!)
  const functionSkipForFlashcard = new Set(["the", "a", "an", "and", "but", "or", "is", "are", "was", "were", "in", "on", "at", "to", "for", "of", "by"]);
  const wordsSeen = new Set();
  const contentVocab = [];
  const supportVocab = [];
  const rawTokens = cleanText.split(/\s+/);

  for (const token of rawTokens) {
    const cleanWord = token.replace(/[^a-zA-Z]/g, "").toLowerCase();
    if (cleanWord.length < 1 || wordsSeen.has(cleanWord)) continue;
    if (cleanWord.length === 1 && cleanWord !== "a" && cleanWord !== "i") continue;
    wordsSeen.add(cleanWord);

    const entry = lookupLexiconWithStemming(cleanWord) || {
      kr: `${cleanWord} (스토리 어휘)`,
      phonetic: `/${cleanWord}/`,
      pos: cleanWord.length <= 3 ? "기본어" : "핵심어",
      tip: "포포와 함께 소리를 들으며 뜻을 익혀 보세요!"
    };

    const item = {
      word: cleanWord,
      surface: token.replace(/[^a-zA-Z'-]/g, "") || cleanWord,
      meaning_kr: entry.kr,
      phonetic: entry.phonetic,
      pos: entry.pos,
      popo_tip: entry.tip
    };

    if (cleanWord.length >= 3 && !functionSkipForFlashcard.has(cleanWord)) {
      contentVocab.push(item);
    } else {
      supportVocab.push(item);
    }
  }

  const vocabList = [...contentVocab, ...supportVocab].slice(0, 45);

  // 2. Split into native breathing chunks (구 단위)
  const chunks = [];
  const prepositionsAndConjunctions = new Set([
    "on", "in", "at", "across", "through", "under", "over", "with", "and", "but", "where", "while", "to", "from", "by", "into", "for"
  ]);

  sentences.forEach((sentence, sIdx) => {
    const words = sentence.split(/\s+/);
    let currentChunk = [];

    words.forEach((w, idx) => {
      const bare = w.replace(/[^a-zA-Z]/g, "").toLowerCase();
      if (
        currentChunk.length >= 2 &&
        (prepositionsAndConjunctions.has(bare) || currentChunk.length >= 4) &&
        idx < words.length - 1
      ) {
        const chunkStr = currentChunk.join(" ");
        chunks.push({
          id: `chunk_${sIdx}_${chunks.length}`,
          sentence_index: sIdx,
          text: chunkStr,
          meaning_kr: translateChunkHint(chunkStr)
        });
        currentChunk = [w];
      } else {
        currentChunk.push(w);
        if (w.endsWith(",") && currentChunk.length >= 2 && idx < words.length - 1) {
          const chunkStr = currentChunk.join(" ");
          chunks.push({
            id: `chunk_${sIdx}_${chunks.length}`,
            sentence_index: sIdx,
            text: chunkStr,
            meaning_kr: translateChunkHint(chunkStr)
          });
          currentChunk = [];
        }
      }
    });

    if (currentChunk.length > 0) {
      const chunkStr = currentChunk.join(" ");
      chunks.push({
        id: `chunk_${sIdx}_${chunks.length}`,
        sentence_index: sIdx,
        text: chunkStr,
        meaning_kr: translateChunkHint(chunkStr)
      });
    }
  });

  // 3. Extract 3~5 Core Expressions
  const coreExpressions = chunks.slice(0, 4).map((c, i) => ({
    rank: i + 1,
    expression: c.text.replace(/[.,!?]+$/g, ""),
    meaning_kr: c.meaning_kr,
    pattern_note:
      i === 0
        ? "원어민 호흡 1순위 핵심 청크"
        : i === 1
          ? "장소/방향 전치사구 연결 호흡"
          : "동사 + 묘사어 리듬 청크"
  }));

  // 4. Sentence-by-sentence Korean translations (uses optional customKoreanText if entered, else auto-translates)
  const customLines = String(customKoreanText || "")
    .split(/\r?\n+/)
    .map((l) => l.trim())
    .filter(Boolean);
  const sentenceTranslations = sentences.map((sent, idx) => ({
    index: idx,
    en: sent,
    kr: customLines[idx] || translateSentenceToKorean(sent)
  }));

  // 5. Expression-based speaking questions for Page 3 & Week 3/4
  const speakingQuestions = generateBookSpeakingQuestions(sentences, vocabList, chunks, coreExpressions);

  return {
    level,
    extracted_at: new Date().toISOString(),
    vocab: vocabList,
    chunks,
    core_expressions: coreExpressions,
    sentence_translations: sentenceTranslations,
    speaking_questions: speakingQuestions
  };
}

function translateChunkHint(chunkText) {
  const lower = String(chunkText || "").toLowerCase();
  if (lower.includes("look at the starfish")) return "저 불가사리를 봐";
  if (lower.includes("shining on the sandy floor")) return "모래 바닥 위에서 반짝이고 있는";
  if (lower.includes("baby whale popo")) return "아기 고래 포포는";
  if (lower.includes("swims across")) return "산호초를 힘차게 가로질러 헤엄쳐요";
  if (lower.includes("coral reef")) return "아름다운 산호초 숲을";
  if (lower.includes("gentle sea turtle")) return "다정한 바다거북 한 마리가";
  if (lower.includes("glides through")) return "미끄러지듯 나아가요";
  if (lower.includes("clear water")) return "맑고 투명한 바닷물 사이로";
  if (lower.includes("together")) return "친구들과 다 함께,";
  if (lower.includes("find a golden treasure")) return "황금빛 보물 상자를 발견해요";
  if (lower.includes("under the sea")) return "바닷속 깊은 곳에서";
  if (lower.includes("protected by")) return "따뜻한 해류에 의해 안전하게 보호받아요";
  if (lower.includes("glowing cave")) return "은은하게 빛나는 동굴을 탐험해요";
  if (lower.includes("ancient pearls")) return "고대 진주들이 숨겨진 곳을";
  if (lower.includes("kept clean")) return "깨끗하게 유지되는지를";
  if (lower.includes("big water bubble")) return "커다란 물방울을 불어요";
  if (lower.includes("soft waves")) return "부드러운 파도 위로";
  if (lower.includes("red crab")) return "춤추고 있는 빨간 꽃게를";
  return synthesizePhraseKr(chunkText);
}

/**
 * Evaluates student speech in Week 3 and produces the strict 3-step Popo response JSON
 */
function evaluatePopoSpeech({ transcript, bookId, targetChunk, popoQuestion }) {
  const raw = (transcript || "").trim();
  const normalized = raw.toLowerCase().replace(/[^a-z\s]/g, "").replace(/\s+/g, " ").trim();
  const target = (targetChunk || "look at the starfish").toLowerCase().trim();

  // Case 1: Student used "see" instead of "look at" (matches the master spec scenario!)
  if (normalized.includes("see") && normalized.includes("starfish")) {
    return {
      ...POPO_MASTER_PROMPT_SPEC,
      student_utterance: raw,
      evaluation_status: "NEEDS_NUANCE_COACHING",
      accuracy_score: 82,
      popo_response_template: {
        step1_encourage:
          "💦 푸슈! 불가사리(starfish)를 완벽하게 찾아냈구나! 넌 정말 멋진 탐험가야!",
        step2_correction:
          "그런데 무언가를 콕 짚어서 보라고 할 때는 'see' 보다 'look at'을 쓰면 포포가 더 빨리 헤엄쳐갈 수 있어! 'Look at the starfish' 처럼 말이야.",
        step3_retry:
          "포포가 저 높이 점프할 수 있게, 진주 마이크에 대고 큰 소리로 다시 말해볼까? 'Look at the starfish!'",
        expected_next_action: "activate_pearl_mic_recording"
      }
    };
  }

  // Case 2: Student matched target chunk well ("look at the starfish")
  if (normalized.includes("look at") && normalized.includes("starfish")) {
    return {
      agent_config: POPO_MASTER_PROMPT_SPEC.agent_config,
      quiz_session: {
        book_id: bookId || POPO_MASTER_PROMPT_SPEC.quiz_session.book_id,
        target_chunk: target,
        popo_question: popoQuestion || POPO_MASTER_PROMPT_SPEC.quiz_session.popo_question
      },
      student_utterance: raw,
      evaluation_status: "PERFECT_BREACH",
      accuracy_score: 98,
      popo_response_template: {
        step1_encourage:
          "💦🐋✨ 푸슈우우!! 'Look at the starfish!' 완벽한 파도 타기 발음이야! 포포가 신나서 하늘 높이 점프했어!",
        step2_correction:
          "'look at'으로 콕 짚어 주고 'starfish'까지 또렷하게 이어 말해서 포포가 단번에 불가사리를 찾았어! 이렇게 말하면 포포가 더 높이 점프할 수 있어!",
        step3_retry:
          "이제 자신감 가득한 목소리로 진주 마이크에 대고 보너스 문장도 외쳐볼까? 'Look at the shining starfish!'",
        expected_next_action: "activate_pearl_mic_recording"
      }
    };
  }

  // Case 3: Partial match or other creative attempt
  const targetWords = target.split(" ");
  const matchedWords = targetWords.filter((w) => normalized.includes(w));
  const hitWord = matchedWords[0] || "바다 친구";

  return {
    agent_config: POPO_MASTER_PROMPT_SPEC.agent_config,
    quiz_session: {
      book_id: bookId || POPO_MASTER_PROMPT_SPEC.quiz_session.book_id,
      target_chunk: target,
      popo_question: popoQuestion || POPO_MASTER_PROMPT_SPEC.quiz_session.popo_question
    },
    student_utterance: raw || "(작은 물방울 소리)",
    evaluation_status: "GENTLE_RETRY",
    accuracy_score: Math.max(65, Math.min(88, matchedWords.length * 22)),
    popo_response_template: {
      step1_encourage: `💦 푸슈! 용기 있게 마이크에 대고 '${raw || hitWord}'라고 말해줘서 고마워! 포포가 물방울 박수를 보내줄게!`,
      step2_correction: `이번 탐험 암호는 '${targetChunk || "Look at the starfish"}'야! 이렇게 리듬을 타듯 붙여서 말하면 포포가 더 높이 점프할 수 있어!`,
      step3_retry: `진주조개 마이크가 반짝이고 있어! 포포를 따라 큰 소리로 다시 말해볼까? '${targetChunk || "Look at the starfish"}!'`,
      expected_next_action: "activate_pearl_mic_recording"
    }
  };
}

/**
 * Generates 3 tailored questions for the 4th-week Native Teacher Video Class
 * based on Weeks 1~3 STT weaknesses and book theme.
 */
function generateTeacherQuestions({ studentName, bookTitle, weakPoints, strongPoints, coreExpressions = [] }) {
  if (Array.isArray(coreExpressions) && coreExpressions.length > 0 && !String(bookTitle || "").includes("Ocean Friends")) {
    const e1 = coreExpressions[0];
    const e2 = coreExpressions[1] || e1;
    const e3 = coreExpressions[2] || e1;
    return [
      {
        id: "q1",
        category: "핵심 표현 실전 적용",
        question_en: `Hi ${studentName}! In "${bookTitle}", we learned "${e1.expression}". Can you make your own sentence using "${e1.expression}"?`,
        coaching_tip_kr: `학생이 배운 핵심 표현('${e1.meaning_kr}')을 본인의 일상 예시로 응용해 말하도록 격려해 주세요.`,
        target_chunk: e1.expression
      },
      {
        id: "q2",
        category: "청크 연음 & 리듬 코칭",
        question_en: `Let's practice speaking "${e2.expression}" smoothly in one breath. Can you tell me what "${e2.expression}" means to you?`,
        coaching_tip_kr: `2주차 구 단위 끊어 읽기에서 익힌 '${e2.meaning_kr}' 호흡 리듬이 끊어지지 않고 이어지도록 칭찬해 주세요.`,
        target_chunk: e2.expression
      },
      {
        id: "q3",
        category: "자유 상상 & 확장 질문",
        question_en: `If you tell a friend about "${bookTitle}", how can you use "${e3.expression}" in a fun conversation?`,
        coaching_tip_kr: `책 내용 암기가 아니라, 배운 표현('${e3.expression}')을 자기 생각과 연결해 발화하도록 마무리해 주세요.`,
        target_chunk: e3.expression
      }
    ];
  }

  return [
    {
      id: "q1",
      category: "취약 표현 교정 (see vs look at 뉘앙스)",
      question_en: `Hi ${studentName}! In the story "${bookTitle}", Popo found something shining on the sandy floor. Can you tell me what to look at using "Look at the ~"?`,
      coaching_tip_kr: `학생이 3주차 STT에서 'see the starfish'를 먼저 발화했습니다. 자연스럽게 'Look at the starfish!'를 유도하고 교실 주변 사물로 확장해 주세요.`,
      target_chunk: "Look at the shining starfish!"
    },
    {
      id: "q2",
      category: "발음 집중 케어 (/θ/ & /f/ 발음 호흡 연결)",
      question_en: `How does the gentle sea turtle move through the clear water? Let's say "glides through the clear water" together!`,
      coaching_tip_kr: `2주차 파도 타기 낭독에서 'through(/θruː/)'와 'starfish(/f/)' 발음 시 호흡이 끊기는 패턴이 관찰되었습니다. 연음 리듬을 칭찬과 함께 가이드해 주세요.`,
      target_chunk: "glides through the clear water"
    },
    {
      id: "q3",
      category: "스토리 확장 & 상상 발화 (강점 표현 활용)",
      question_en: `At the end, Popo and friends opened the golden treasure chest! If YOU found a treasure chest under the sea, what would be inside?`,
      coaching_tip_kr: `학생의 강점 표현인 'under the sea', 'golden treasure'를 활용하여 스스로 완벽한 문장을 만들어 성취감을 느끼도록 마무리해 주세요.`,
      target_chunk: "I found a glowing pearl under the sea!"
    }
  ];
}

async function callExternalTextAnalysisBatch({
  batchSentences,
  offset = 0,
  level = "Level 2",
  includeMeta = true,
  useOpenAI,
  useGemini,
  openaiKey,
  geminiKey
}) {
  const systemPrompt =
    "You are an elementary English storybook curriculum analyzer for Korean students (BADA English). " +
    `Return ONLY valid JSON with keys: vocab, chunks, sentence_translations${includeMeta ? ", core_expressions, speaking_questions" : ""}. ` +
    "1) vocab: array of {word (lowercase), surface (exact token in story), meaning_kr (natural Korean gloss for this story's context), phonetic (IPA like /ˈwɔː.tər/), pos (Korean POS like 명사/동사/형용사/부사/전치사/관사/대명사), popo_tip (very short 10-20 char Korean tip)}. CRITICAL: Include EVERY SINGLE unique word that appears in these sentences — do NOT skip short words, articles, pronouns, prepositions, plurals, or verb forms. " +
    `2) chunks: array of {sentence_index (exact integer in ${offset}..${offset + batchSentences.length - 1}), text (exact English phrase substring), meaning_kr (warm fairy-tale Korean phrase meaning)}. Split EVERY sentence into natural 2-5 word reading chunks covering the whole sentence in order. ` +
    `${
      includeMeta
        ? "3) core_expressions: 3-4 items of {rank, expression, meaning_kr, pattern_note}. " +
          "4) sentence_translations: array of {index, en, kr} for EVERY sentence in order. CRITICAL TONE: Translate `kr` in a warm, gentle Korean children's picture-book storytelling voice (그림책 동화 구연체: ~해요, ~예요, ~보아요, ~답니다, ~했어요!). NEVER use stiff declarative '~다.' or harsh imperative '~해라/~봐라'. " +
          "5) speaking_questions: 3-4 items of {en (question encouraging the student to USE the expressions learned, not just plot trivia), kr (Korean subtitle/guide), target (expected English sample answer), expression}."
        : "3) sentence_translations: array of {index, en, kr} for EVERY sentence in order. CRITICAL TONE: Translate `kr` in a warm, gentle Korean children's picture-book storytelling voice (그림책 동화 구연체: ~해요, ~예요, ~보아요, ~답니다, ~했어요!). NEVER use stiff declarative '~다.' or harsh imperative '~해라/~봐라'."
    }`;

  const numberedSentences = batchSentences.map((s, i) => `${offset + i}: ${s}`).join("\n");
  const userPrompt = `Level: ${level}\nStory excerpt:\n${batchSentences.join(" ")}\n\nPre-segmented sentences (${offset}-indexed — align sentence_translations[].index and chunks[].sentence_index strictly to ${offset}..${offset + batchSentences.length - 1}):\n${numberedSentences}`;

  let rawJsonText = "";
  if (useOpenAI) {
    const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
    const resp = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${openaiKey}`
      },
      body: JSON.stringify({
        model,
        temperature: 0.25,
        max_tokens: 12000,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ]
      })
    });
    if (!resp.ok) throw new Error(`OpenAI HTTP ${resp.status}`);
    const data = await resp.json();
    rawJsonText = data?.choices?.[0]?.message?.content || "";
  } else if (useGemini) {
    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`;
    const resp = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
        generationConfig: {
          temperature: 0.3,
          responseMimeType: "application/json"
        }
      })
    });
    if (!resp.ok) throw new Error(`Gemini HTTP ${resp.status}`);
    const data = await resp.json();
    rawJsonText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  }

  if (!rawJsonText) throw new Error("Empty external LLM JSON response");
  return JSON.parse(rawJsonText);
}

/**
 * External LLM API Integration (OpenAI / Gemini) for Storybook Analysis
 * - Reads LLM_PROVIDER ('auto' | 'openai' | 'gemini' | 'local')
 * - Reads OPENAI_API_KEY (+ OPENAI_MODEL) or GEMINI_API_KEY (+ GEMINI_MODEL)
 * - Automatically batches long books (>20 sentences or >1,400 chars) into 18-sentence slices so JSON never truncates.
 * - Falls back gracefully per failed slice instead of discarding the entire book.
 */
async function analyzeTextWithExternalLLM(rawText, level = "Level 2") {
  const providerPref = String(process.env.LLM_PROVIDER || "auto").toLowerCase();
  if (providerPref === "local") return null;

  const openaiKey = process.env.OPENAI_API_KEY || "";
  const geminiKey = process.env.GEMINI_API_KEY || "";
  const useOpenAI = (providerPref === "openai" || (providerPref === "auto" && openaiKey)) && Boolean(openaiKey);
  const useGemini = !useOpenAI && (providerPref === "gemini" || providerPref === "auto") && Boolean(geminiKey);

  if (!useOpenAI && !useGemini) return null;

  const sentences = splitTextIntoSentences(rawText);
  if (sentences.length === 0) return null;

  const batchSize = 18;
  const shouldBatch = sentences.length > 20 || String(rawText || "").length > 1400;
  const effectiveBatchSize = shouldBatch ? batchSize : sentences.length;

  const mergedVocab = [];
  const seenVocab = new Set();
  const mergedChunks = [];
  const translationMap = new Map();
  let coreExpressions = [];
  let speakingQuestions = [];
  let succeededBatches = 0;

  for (let offset = 0; offset < sentences.length; offset += effectiveBatchSize) {
    const slice = sentences.slice(offset, offset + effectiveBatchSize);
    const includeMeta = offset === 0;
    try {
      const parsed = await callExternalTextAnalysisBatch({
        batchSentences: slice,
        offset,
        level,
        includeMeta,
        useOpenAI,
        useGemini,
        openaiKey,
        geminiKey
      });

      succeededBatches += 1;

      if (Array.isArray(parsed.vocab)) {
        for (const v of parsed.vocab) {
          const normKey = String(v?.word || v?.surface || "").toLowerCase().replace(/[^a-z']/g, "");
          if (normKey && !seenVocab.has(normKey)) {
            seenVocab.add(normKey);
            mergedVocab.push(v);
          }
        }
      }

      const rawSt = Array.isArray(parsed.sentence_translations) ? parsed.sentence_translations : [];
      const rawCh = Array.isArray(parsed.chunks) ? parsed.chunks : [];
      const indicesLookGlobal =
        offset === 0 ||
        rawSt.some((st) => Number(st?.index) >= offset) ||
        rawCh.some((c) => Number(c?.sentence_index) >= offset);

      rawSt.forEach((st, localPos) => {
        const rawIdx = Number.isInteger(Number(st?.index)) ? Number(st.index) : offset + localPos;
        const globalIdx = !indicesLookGlobal && rawIdx < slice.length ? offset + rawIdx : rawIdx;
        if (globalIdx >= 0 && globalIdx < sentences.length && !translationMap.has(globalIdx)) {
          translationMap.set(globalIdx, {
            index: globalIdx,
            en: sentences[globalIdx],
            kr: String(st?.kr || "").trim()
          });
        }
      });

      rawCh.forEach((c) => {
        const rawIdx = Number(c?.sentence_index);
        if (!Number.isInteger(rawIdx) || rawIdx < 0) return;
        const globalIdx = !indicesLookGlobal && rawIdx < slice.length ? offset + rawIdx : rawIdx;
        if (globalIdx >= 0 && globalIdx < sentences.length && c?.text) {
          mergedChunks.push({ ...c, sentence_index: globalIdx });
        }
      });

      if (includeMeta) {
        if (Array.isArray(parsed.core_expressions) && parsed.core_expressions.length) {
          coreExpressions = parsed.core_expressions;
        }
        if (Array.isArray(parsed.speaking_questions) && parsed.speaking_questions.length) {
          speakingQuestions = parsed.speaking_questions;
        }
      }
    } catch (err) {
      console.warn(
        `⚠️ [BADA LLM] 외부 LLM 배치(${offset}..${offset + slice.length - 1}) 실패:`,
        err.message
      );
    }
  }

  if (succeededBatches === 0) {
    return null;
  }

  const orderedTranslations = sentences.map((en, idx) => {
    const hit = translationMap.get(idx);
    return {
      index: idx,
      en,
      kr: hit?.kr || ""
    };
  });

  return {
    provider: useOpenAI ? "openai" : "gemini",
    parsed: {
      vocab: mergedVocab,
      chunks: mergedChunks,
      sentence_translations: orderedTranslations,
      core_expressions: coreExpressions,
      speaking_questions: speakingQuestions
    }
  };
}

const ART_STYLE_PRESETS = {
  auto: "",
  "3d_cgi":
    "Stylized feature-film 3D CGI animation still, rich tactile surfaces, expressive lighting, appealing cohesive character acting.",
  cartoon_2d:
    "Crisp modern 2D cel-shaded animated storybook illustration, bold clean outlines, lively expressions, bright harmonious colors.",
  gouache_graphic:
    "Bold gouache and modern graphic picture-book illustration, crisp hand-crafted shapes, matte opaque pigments with rich layered textures.",
  storybook_watercolor:
    "Classic storybook watercolor and colored-pencil illustration, delicate translucent washes, textured cotton paper feel.",
  claymation:
    "Handcrafted stop-motion claymation diorama look, sculpted polymer-clay textures, miniature studio lighting, tangible props.",
  adventure_comic:
    "Dynamic adventure storybook comic illustration, expressive ink linework, dramatic camera angles, vibrant atmospheric lighting.",
  cinematic_digital:
    "Atmospheric cinematic digital painting, lush painterly light and shadow, expressive depth of field, rich environmental storytelling.",
  sepia_ink_spot:
    "Classic early-chapter-book spot illustration in warm dark sepia ink linework with delicate muted watercolor wash tint, organic unframed vignette composition floating cleanly on warm cream book paper (#fdfaf2) with generous open paper margins.",
  classic_pen_ink:
    "Classic middle-grade novel pen-and-ink illustration, refined monochrome charcoal crosshatching and expressive linework, unframed spot vignette floating cleanly on warm ivory book paper (#fdfaf2) with generous white space, zero color wash.",
  chapter_ornament:
    "Minimalist vintage book chapter-header ink emblem depicting a single iconic symbolic object or motif from the story in crisp dark charcoal engraving linework centered on clean warm ivory paper (#fdfaf2), small balanced vignette with wide open margins, zero background scene."
};

function parseNumericBookLevel(level = "Level 2") {
  const clean = String(level || "").trim();
  if (/pre/i.test(clean)) return 0;
  const m = /(\d+)/.exec(clean);
  if (m) return Math.min(8, Math.max(0, Number(m[1])));
  return 2;
}

/**
 * Computes level-tiered interior illustration targets & ink style presets.
 * Front cover (-1) always stays rich full-color bookstore quality.
 */
function resolveLevelIllustrationPlan(level = "Level 2", totalPages = 0, artDirection = {}) {
  const safeTotal = Math.max(0, Math.floor(Number(totalPages) || 0));
  const numLv = parseNumericBookLevel(level);
  const explicitDensity = String(artDirection?.illustration_density || "auto").trim().toLowerCase();

  let effectiveDensity = explicitDensity;
  if (!["every_page", "chapter_spot", "minimal_ink", "cover_only"].includes(effectiveDensity)) {
    if (numLv <= 2) effectiveDensity = "every_page";
    else if (numLv <= 4) effectiveDensity = "chapter_spot";
    else if (numLv <= 6) effectiveDensity = "minimal_ink";
    else effectiveDensity = "cover_only";
  }

  if (safeTotal === 0) {
    return {
      tier: effectiveDensity,
      levelNum: numLv,
      targetPageIndices: [],
      defaultInteriorPreset: "auto",
      isSpotVignette: false,
      isOrnamentOnly: false
    };
  }

  if (effectiveDensity === "every_page") {
    return {
      tier: "picture_book",
      levelNum: numLv,
      targetPageIndices: Array.from({ length: safeTotal }, (_, i) => i),
      defaultInteriorPreset: "auto",
      isSpotVignette: false,
      isOrnamentOnly: false
    };
  }

  if (effectiveDensity === "chapter_spot") {
    const step = safeTotal <= 6 ? 2 : 3;
    const set = new Set([0]);
    for (let i = step; i < safeTotal; i += step) {
      set.add(i);
    }
    const maxCount = Math.max(1, Math.ceil(safeTotal * 0.45));
    const indices = Array.from(set).sort((a, b) => a - b).slice(0, maxCount);
    return {
      tier: "early_chapter",
      levelNum: numLv,
      targetPageIndices: indices,
      defaultInteriorPreset: "sepia_ink_spot",
      isSpotVignette: true,
      isOrnamentOnly: false
    };
  }

  if (effectiveDensity === "minimal_ink") {
    const set = new Set([0]);
    if (safeTotal >= 3 && safeTotal <= 4) {
      set.add(safeTotal - 1);
    } else if (safeTotal >= 5) {
      set.add(Math.floor(safeTotal / 2));
      set.add(Math.max(2, Math.floor(safeTotal * 0.78)));
    }
    const indices = Array.from(set)
      .filter((i) => i >= 0 && i < safeTotal)
      .sort((a, b) => a - b)
      .slice(0, 3);
    return {
      tier: "middle_grade",
      levelNum: numLv,
      targetPageIndices: indices,
      defaultInteriorPreset: "classic_pen_ink",
      isSpotVignette: true,
      isOrnamentOnly: false
    };
  }

  // cover_only (Level 7-8 paperback feel: full-color cover + single opening ink chapter ornament)
  return {
    tier: "novel_paperback",
    levelNum: numLv,
    targetPageIndices: explicitDensity === "cover_only" && numLv < 7 ? [] : [0],
    defaultInteriorPreset: "chapter_ornament",
    isSpotVignette: true,
    isOrnamentOnly: true
  };
}

const MANDATORY_SOURCE_FIDELITY_RULE =
  "MANDATORY ORIGINAL-WORK DESCRIPTION FIDELITY (HIGHEST PRIORITY): Faithfully extract and strictly apply EVERY explicit visual detail present in the book's title, story text, recognizable classic/published source material, AND any provided Character & Appearance Note — including exact clothing/outfits, garments, aprons, coats, hats, shoes, outfit colors, accessories, hair/fur/feathers, age/build, facial traits, recurring props, and historical/cultural setting. NEVER substitute random modern clothing for described or period attire, NEVER alter explicitly stated colors or species, and NEVER invent unrelated animals or mascots not present in the story. Concisely re-state every visible character's locked outfit and physical appearance inside each scene prompt so cover and every spread stay 100% consistent.";

function splitSentencesIntoPages(rawText, explicitPages = null) {
  if (Array.isArray(explicitPages) && explicitPages.length > 0) {
    const cleanExplicit = explicitPages
      .map((p, idx) => {
        const sents = Array.isArray(p?.sentences)
          ? p.sentences.map((s) => String(s || "").trim()).filter(Boolean)
          : splitTextIntoSentences(p?.text || "");
        if (sents.length === 0) return null;
        return {
          page_index: idx,
          sentences: sents,
          text: sents.join(" "),
          scene_note: String(p?.scene_note || "").trim()
        };
      })
      .filter(Boolean);
    if (cleanExplicit.length > 0) {
      return cleanExplicit;
    }
  }

  const normalized = String(rawText || "").replace(/\r\n?/g, "\n").trim();
  if (!normalized) return [];

  // Respect explicit `---` page break lines if present
  const dashSections = normalized
    .split(/^[ \t]*---+[ \t]*$/m)
    .map((b) => splitTextIntoSentences(b))
    .filter((sents) => sents.length > 0);
  if (dashSections.length >= 2) {
    return dashSections.map((sents, idx) => ({
      page_index: idx,
      sentences: sents,
      text: sents.join(" "),
      scene_note: ""
    }));
  }

  // Respect intentional blank-line page breaks for standard picture books (2..12 spreads)
  const rawBlocks = normalized
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);
  if (rawBlocks.length >= 2 && rawBlocks.length <= 12) {
    const blockSentences = rawBlocks.map((b) => splitTextIntoSentences(b));
    const validExplicit = blockSentences.every(
      (sents) => sents.length >= 1 && sents.length <= 4 && sents.join(" ").length <= 220
    );
    if (validExplicit) {
      return blockSentences.map((sents, idx) => ({
        page_index: idx,
        sentences: sents,
        text: sents.join(" "),
        scene_note: ""
      }));
    }
  }

  const sentences = splitTextIntoSentences(normalized);
  if (sentences.length === 0) return [];

  const avgLen = sentences.reduce((acc, s) => acc + s.length, 0) / sentences.length;
  const maxPerPage =
    sentences.length > 26 && avgLen <= 45
      ? 4
      : sentences.length > 14 && avgLen <= 45
        ? 3
        : 2;

  const pages = [];
  let buffer = [];
  let charCount = 0;

  for (const en of sentences) {
    const shouldBreakBefore =
      buffer.length >= maxPerPage ||
      (buffer.length >= 1 && (charCount + en.length > 135 || en.length > 90));
    if (shouldBreakBefore) {
      pages.push({ page_index: pages.length, sentences: [...buffer], text: buffer.join(" "), scene_note: "" });
      buffer = [];
      charCount = 0;
    }
    buffer.push(en);
    charCount += en.length;
  }
  if (buffer.length > 0) {
    pages.push({ page_index: pages.length, sentences: [...buffer], text: buffer.join(" "), scene_note: "" });
  }
  return pages;
}

async function planBookPagesWithLLM({
  title = "",
  fullText = "",
  level = "Level 2",
  learningGoal = "story_comprehension"
}) {
  const sentences = splitTextIntoSentences(fullText);
  if (sentences.length === 0) return [];
  const fallbackPages = splitSentencesIntoPages(fullText).map((p) => ({
    page_index: p.page_index,
    sentences: p.sentences,
    scene_note: ""
  }));

  const openaiKey = process.env.OPENAI_API_KEY || "";
  if (!openaiKey || sentences.length <= 2) {
    return fallbackPages;
  }

  try {
    const indexedLines = sentences.map((s, i) => `${i}: ${s}`).join("\n");
    const resp = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${openaiKey}`
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        temperature: 0.25,
        max_tokens: 2500,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You are an editorial storybook designer planning page turns for a picture book. " +
              "Given 0-indexed story lines/sentences, group them into 2 to 12 natural illustrated spreads matching narrative beats, rhythm, or scene changes. " +
              "RULES: 1) Every index 0..N-1 MUST appear EXACTLY ONCE in strictly ascending contiguous order. Do NOT skip, merge, split, or rewrite any sentence text. " +
              "2) Aim for readable picture-book pacing (typically 1-2 prose sentences or 2-4 short rhyming lines per spread, matching `learningGoal`). " +
              "3) For each spread provide `scene_note` (brief Korean note on what is shown and faithful visual details). " +
              "Return ONLY JSON: { \"pages\": [ { \"sentence_indices\": [0, 1], \"scene_note\": \"...\" } ] }."
          },
          {
            role: "user",
            content: `Title: ${title}\nLevel: ${level}\nLearning Goal: ${learningGoal}\nSentences (total ${sentences.length}):\n${indexedLines}`
          }
        ]
      })
    });
    if (!resp.ok) return fallbackPages;
    const data = await resp.json();
    const parsed = JSON.parse(data?.choices?.[0]?.message?.content || "{}");
    const rawGroups = Array.isArray(parsed.pages) ? parsed.pages : [];
    if (rawGroups.length === 0) return fallbackPages;

    const planned = [];
    let expectedIdx = 0;
    for (const grp of rawGroups) {
      const indices = Array.isArray(grp?.sentence_indices)
        ? grp.sentence_indices.map((n) => Number(n)).filter((n) => Number.isInteger(n))
        : [];
      const groupSents = [];
      for (const idx of indices) {
        if (idx === expectedIdx && expectedIdx < sentences.length) {
          groupSents.push(sentences[expectedIdx]);
          expectedIdx += 1;
        }
      }
      if (groupSents.length > 0) {
        planned.push({
          page_index: planned.length,
          sentences: groupSents,
          scene_note: String(grp?.scene_note || "").trim()
        });
      }
    }
    if (expectedIdx !== sentences.length || planned.length === 0) {
      return fallbackPages;
    }
    return planned;
  } catch (_) {
    return fallbackPages;
  }
}

function flattenArtSpecToString(val) {
  if (val == null) return "";
  if (typeof val === "string") {
    const clean = val.trim();
    return /^\[object\s+object\]$/i.test(clean) ? "" : clean;
  }
  if (Array.isArray(val)) {
    return val.map(flattenArtSpecToString).filter(Boolean).join("; ");
  }
  if (typeof val === "object") {
    return Object.entries(val)
      .map(([k, v]) => {
        const flat = flattenArtSpecToString(v);
        return flat ? `${k}: ${flat}` : "";
      })
      .filter(Boolean)
      .join(". ");
  }
  const s = String(val).trim();
  return /^\[object\s+object\]$/i.test(s) ? "" : s;
}

async function generateSingleImageB64(prompt, size = "1536x1024", openaiKey = "") {
  const isCover = size === "1024x1536";
  const gptQuality = isCover ? "medium" : process.env.OPENAI_IMAGE_QUALITY || "low";
  const envModel = String(process.env.OPENAI_IMAGE_MODEL || "").trim();
  const tryModels = Array.from(
    new Set([envModel, "gpt-image-2", "gpt-image-2.6-flare", "gpt-image-1", "dall-e-3"].filter(Boolean))
  );

  for (const model of tryModels) {
    const isDalle = model.startsWith("dall-e");
    const reqBody = isDalle
      ? {
          model,
          prompt: String(prompt || "").slice(0, 3900),
          size: isCover ? "1024x1792" : "1792x1024",
          quality: "standard",
          response_format: "b64_json"
        }
      : {
          model,
          prompt,
          size,
          quality: gptQuality,
          output_format: "jpeg",
          output_compression: isCover ? 78 : 75
        };

    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const imgRes = await fetch("https://api.openai.com/v1/images/generations", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${openaiKey}`
          },
          body: JSON.stringify(reqBody)
        });
        if (!imgRes.ok) {
          const errTxt = await imgRes.text().catch(() => "");
          console.warn(
            `⚠️ [BADA IMG] ${model} (시도 ${attempt + 1}) HTTP ${imgRes.status}:`,
            errTxt.slice(0, 220)
          );
          if ((imgRes.status === 429 || imgRes.status >= 500) && attempt < 2) {
            await new Promise((r) => setTimeout(r, 12000));
            continue;
          }
          break;
        }
        const imgData = await imgRes.json();
        const b64 = imgData?.data?.[0]?.b64_json || "";
        if (b64) {
          return isDalle ? `data:image/png;base64,${b64}` : `data:image/jpeg;base64,${b64}`;
        }
        break;
      } catch (err) {
        console.warn(`⚠️ [BADA IMG] ${model} 호출 예외:`, err?.message || err);
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 6000));
          continue;
        }
      }
    }
  }
  return "";
}

async function planIllustrationScenesChunk({
  title,
  level,
  fullText,
  pageSlice,
  presetKey,
  presetDesc,
  characterNote,
  lockedStyleBible,
  lockedCharacterSheet,
  includeMeta,
  openaiKey
}) {
  const pagesPrompt = pageSlice
    .map(
      (p) =>
        `Page ${p.page_index}: "${p.text}"${p.scene_note ? ` [Scene direction: ${p.scene_note}]` : ""}`
    )
    .join("\n");

  const styleStepInstruction = lockedStyleBible
    ? `Step 1 (MANDATORY LOCKED SERIES ART STYLE BIBLE): DO NOT alter visual medium, rendering finish, lighting, palette, or linework — MUST look painted by the exact same illustrator as Part 1: "${lockedStyleBible}". Keep \`art_style_bible\` aligned strictly to this locked bible.`
    : presetDesc
      ? `Step 1 (Locked Visual Medium): Use this required visual style strictly across cover and every page: "${presetDesc}". Expand lighting, color mood, and finish inside \`art_style_bible\` while staying 100% faithful to that required medium.`
      : "Step 1 (Analyze THIS book & choose a tailored visual style): Read the book's title, reading level, genre, emotional energy, setting, and pacing. Pick the ONE rendering style that truly fits THIS story's atmosphere — do NOT default to classic soft wash for every book. Freely select across a wide visual spectrum: stylized 3D CGI animation, crisp modern 2D cel-shaded cartoon, bold tactile gouache/graphic illustration, stop-motion claymation diorama, dynamic adventure comic art, atmospheric cinematic digital painting, OR gentle classic colored-pencil/wash ONLY when the story itself feels quiet or dreamy. Lock medium, palette, lighting, and rendering finish inside `art_style_bible`.";

  const characterInstruction = lockedCharacterSheet
    ? `Step 2 (MANDATORY LOCKED SERIES CHARACTER & CAMEO SHEET): Keep all recurring characters, outfits, and cameos (such as baby whale Popo if present in Character Note) 100% identical to Part 1: "${lockedCharacterSheet}". Also specify any newly appearing characters in this part in the exact same style so every spread stays consistent.`
    : "Step 2 (Story-grounded `character_sheet` — strict fidelity & in-book consistency): Derive EVERY protagonist, supporting character, and recurring hero prop strictly from THIS book's title, original text, and Character Note. Document EXACT outfits (garment types, colors, patterns, hats, scarves, ribbons, shoes), physical traits (hair style/color, fur/plumage, age, build, distinguishing props), and setting details. If humans or everyday objects appear, keep their locked clothing, hair, props, and proportions identical from cover through final page.";

  const systemContent = includeMeta
    ? "You are a versatile book art director designing ONE visually unified illustrated book where the FRONT COVER and EVERY INSIDE SPREAD look created by the exact same artist/studio with 100% consistent characters, attire, palette, lighting, and atmosphere. " +
      `${MANDATORY_SOURCE_FIDELITY_RULE} ` +
      `${styleStepInstruction} ` +
      `${characterInstruction} ` +
      "Step 3 (`cover_scene`): Design a vertical front-cover composition featuring this story's actual main cast/subject in their exact locked outfits and setting in the middle 55%, keeping clean calm backdrop space in the top 22% for overlaid title text and uncluttered ground in the bottom 18% — STRICTLY ZERO text, letters, words, numbers, logos, or borders in the artwork. " +
      "Step 4 (`pages`): For each listed `page_index`, write `scene_action` faithfully depicting that page's concrete actions, emotions, objects, and any `[Scene direction]`, explicitly re-stating visible characters' exact locked outfits/appearance from `character_sheet`, with STRICTLY ZERO written text, letters, or numbers inside the artwork. " +
      "Return ONLY JSON (all string fields such as art_style_bible, character_sheet, cover_scene, and scene_action MUST be plain flat text strings, NEVER nested JSON objects): { \"book_mood\": \"...\", \"chosen_style_category\": \"...\", \"art_style_bible\": \"...\", \"character_sheet\": \"...\", \"cover_scene\": \"...\", \"pages\": [ { \"page_index\": 0, \"scene_caption_kr\": \"짧은 한국어 장면 설명 (~해요 체)\", \"key_objects\": [\"object1\", \"object2\"], \"scene_action\": \"...\" } ] }."
    : "You are continuing the scene plan for later pages of the SAME illustrated book using the locked art style bible and character sheet. " +
      `${MANDATORY_SOURCE_FIDELITY_RULE} ` +
      "Keep visual style, palette, recurring characters, outfits, and cameos 100% identical to the locked bibles. " +
      "For each listed `page_index`, write `scene_action` (plain string, zero text/letters/numbers in artwork), `scene_caption_kr` (~해요 체), and `key_objects`. " +
      "Return ONLY JSON: { \"pages\": [ { \"page_index\": 0, \"scene_caption_kr\": \"...\", \"key_objects\": [\"...\"], \"scene_action\": \"...\" } ] }.";

  const resp = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${openaiKey}`
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      temperature: 0.45,
      max_tokens: 5500,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemContent },
        {
          role: "user",
          content:
            `Book Title: ${title}\nLevel: ${level}\n` +
            `${presetDesc ? `Selected Style Preset (${presetKey}): ${presetDesc}\n` : ""}` +
            `${lockedStyleBible ? `MANDATORY LOCKED SERIES ART STYLE BIBLE:\n${lockedStyleBible}\n` : ""}` +
            `${lockedCharacterSheet ? `MANDATORY LOCKED SERIES CHARACTER & CAMEO SHEET:\n${lockedCharacterSheet}\n` : ""}` +
            `${characterNote ? `MANDATORY ORIGINAL CHARACTER & APPEARANCE SPEC (MUST FOLLOW EXACTLY IN COVER AND EVERY PAGE):\n${characterNote}\n` : ""}` +
            `Full Story:\n${String(fullText || "").slice(0, 5000)}\n\nTarget Pages to Plan:\n${pagesPrompt}`
        }
      ]
    })
  });

  if (!resp.ok) throw new Error(`OpenAI Scene Prompt HTTP ${resp.status}`);
  const data = await resp.json();
  return JSON.parse(data?.choices?.[0]?.message?.content || "{}");
}

async function generatePageIllustrationsWithLLM({
  title = "",
  fullText = "",
  level = "Level 2",
  pages: explicitPages = null,
  artDirection = {},
  onlyMissingPageIndices = null,
  onImageGenerated = null,
  returnMeta = false
}) {
  const pages = splitSentencesIntoPages(fullText, explicitPages);
  if (pages.length === 0) {
    return returnMeta ? { illustrations: [], art_style_bible: "", character_sheet: "" } : [];
  }

  const openaiKey = process.env.OPENAI_API_KEY || "";
  if (!openaiKey) {
    return returnMeta ? { illustrations: [], art_style_bible: "", character_sheet: "" } : [];
  }

  try {
    const presetKey = String(artDirection?.style_preset || "auto").trim();
    const presetDesc = ART_STYLE_PRESETS[presetKey] || "";
    const characterNote = flattenArtSpecToString(artDirection?.character_note);
    const lockedStyleBible = flattenArtSpecToString(artDirection?.art_style_bible);
    const lockedCharacterSheet = flattenArtSpecToString(artDirection?.character_sheet);

    const chunkSize = 8;
    const firstSlice = pages.slice(0, chunkSize);
    const firstParsed = await planIllustrationScenesChunk({
      title,
      level,
      fullText,
      pageSlice: firstSlice,
      presetKey,
      presetDesc,
      characterNote,
      lockedStyleBible,
      lockedCharacterSheet,
      includeMeta: true,
      openaiKey
    });

    const styleBible = (
      lockedStyleBible ||
      flattenArtSpecToString(firstParsed.art_style_bible) ||
      presetDesc ||
      "Consistent high-craft book illustration with a cohesive rendering medium, expressive lighting, vivid character acting, and unified color palette across cover and every page, ZERO text or letters anywhere."
    ).trim();

    const generatedCharSheet = flattenArtSpecToString(firstParsed.character_sheet);
    const characterSheet =
      lockedCharacterSheet && generatedCharSheet && generatedCharSheet !== lockedCharacterSheet
        ? `${lockedCharacterSheet} (Part characters: ${generatedCharSheet})`.slice(0, 1950)
        : (lockedCharacterSheet || generatedCharSheet || characterNote).trim();

    const sharedPrefix = `${styleBible}${characterSheet ? ` Locked Characters, Clothing & Original Visual Fidelity (identical appearance across cover, spreads, and series parts): ${characterSheet}.` : ""}`;
    const coverScene = (
      flattenArtSpecToString(firstParsed.cover_scene) ||
      `Iconic book cover scene for "${title}" starring the exact characters, attire, and setting from the story, open backdrop in top 22% and calm ground in bottom 18%.`
    ).trim();

    const llmPages = [...(Array.isArray(firstParsed.pages) ? firstParsed.pages : [])];

    for (let offset = chunkSize; offset < pages.length; offset += chunkSize) {
      const nextSlice = pages.slice(offset, offset + chunkSize);
      try {
        const nextParsed = await planIllustrationScenesChunk({
          title,
          level,
          fullText,
          pageSlice: nextSlice,
          presetKey,
          presetDesc,
          characterNote,
          lockedStyleBible: styleBible,
          lockedCharacterSheet: characterSheet,
          includeMeta: false,
          openaiKey
        });
        if (Array.isArray(nextParsed.pages)) {
          llmPages.push(...nextParsed.pages);
        }
      } catch (chunkErr) {
        console.warn(
          `⚠️ [BADA IMG] 장면 프롬프트 배치(${offset}..${offset + nextSlice.length - 1}) 실패:`,
          chunkErr.message
        );
      }
    }

    const plan = resolveLevelIllustrationPlan(level, pages.length, artDirection);
    const targetPageSet = new Set(plan.targetPageIndices.map((n) => Number(n)));

    const activePresetKey =
      presetKey === "auto" && plan.isSpotVignette
        ? plan.defaultInteriorPreset
        : presetKey;
    const interiorPresetDesc = ART_STYLE_PRESETS[activePresetKey] || "";

    const pageJobs = pages
      .filter((p) => targetPageSet.has(Number(p.page_index)))
      .map((p) => {
        const match =
          llmPages.find((lp) => Number(lp.page_index) === p.page_index) || llmPages[p.page_index];
        const sceneAction = (
          flattenArtSpecToString(match?.scene_action) ||
          flattenArtSpecToString(match?.image_prompt) ||
          p.text
        ).trim();

        let visualPrompt = "";
        let size = "1536x1024";
        if (plan.isOrnamentOnly && activePresetKey === "chapter_ornament") {
          size = "1024x1024";
          visualPrompt = `${interiorPresetDesc} Single minimalist chapter-header symbol inspired by "${title}" and scene: ${sceneAction}. Centered dark charcoal ink etching on clean solid warm ivory paper (#fdfaf2) with wide empty margins, zero border box, STRICTLY ZERO text, letters, words, or numbers anywhere.`;
        } else if (plan.isSpotVignette) {
          size = "1024x1024";
          const charClause = characterSheet
            ? ` Consistent character outfits & appearance: ${characterSheet}.`
            : "";
          visualPrompt = `${interiorPresetDesc}${charClause} Unframed chapter-book spot illustration for page ${p.page_index + 1}: ${sceneAction}. Organic vignette edges fading softly into solid warm ivory paper (#fdfaf2), generous empty margins, no heavy rectangular background fill. STRICTLY ZERO text, letters, words, numbers, or speech bubbles anywhere.`;
        } else {
          visualPrompt = `${sharedPrefix} Wide horizontal 3:2 book illustration for page ${p.page_index + 1}: ${sceneAction}. Match the exact rendering style, palette, lighting, and character/attire/prop designs of the front cover. STRICTLY ZERO text, letters, words, numbers, captions, or speech bubbles anywhere in the image.`;
        }

        return {
          kind: "page",
          page_index: p.page_index,
          scene_caption_kr: String(match?.scene_caption_kr || p.scene_note || (plan.isOrnamentOnly ? "챕터 상징 일러스트" : "이야기 장면 그림")),
          key_objects: Array.isArray(match?.key_objects) ? match.key_objects.slice(0, 5) : [],
          prompt: visualPrompt,
          size
        };
      });

    const coverPrompt = `${sharedPrefix} Vertical 2:3 full-bleed book front cover artwork for "${title}": ${coverScene}. Main subject framed cleanly in the middle 55%, open calm backdrop in the top 22%, uncluttered ground in the bottom 18%. STRICTLY ZERO text, title letters, words, numbers, logos, or frames anywhere in the artwork.`;
    let allJobs = [
      ...pageJobs,
      {
        kind: "cover",
        page_index: -1,
        scene_caption_kr: "통합 표지 일러스트",
        key_objects: [],
        prompt: coverPrompt,
        size: "1024x1536"
      }
    ];

    if (onlyMissingPageIndices != null) {
      const targetSet = new Set(Array.from(onlyMissingPageIndices).map((n) => Number(n)));
      allJobs = allJobs.filter((j) => targetSet.has(Number(j.page_index)));
    }

    const chosenStyleCat = String(firstParsed.chosen_style_category || presetKey || "auto");
    const outputs = new Array(allJobs.length);
    const concurrency = 2;
    let cursor = 0;

    async function worker() {
      while (cursor < allJobs.length) {
        const myIdx = cursor;
        cursor += 1;
        const job = allJobs[myIdx];
        const imageUrl = await generateSingleImageB64(job.prompt, job.size, openaiKey);
        outputs[myIdx] = { job, imageUrl };
        if (imageUrl && typeof onImageGenerated === "function") {
          const entry = {
            page_index: job.page_index,
            ...(job.kind === "cover" ? { is_cover: true } : {}),
            scene_caption_kr: job.scene_caption_kr,
            key_objects: job.key_objects,
            image_url: imageUrl,
            source: "ai"
          };
          await onImageGenerated(entry, {
            art_style_bible: styleBible,
            character_sheet: characterSheet,
            chosen_style_category: chosenStyleCat
          }).catch(() => {});
        }
      }
    }

    await Promise.all(
      Array.from({ length: Math.min(concurrency, allJobs.length) }, () => worker())
    );

    const results = [];
    let coverResult = null;
    for (const out of outputs) {
      if (!out) continue;
      const entry = {
        page_index: out.job.page_index,
        ...(out.job.kind === "cover" ? { is_cover: true } : {}),
        scene_caption_kr: out.job.scene_caption_kr,
        key_objects: out.job.key_objects,
        image_url: out.imageUrl || "",
        source: "ai"
      };
      if (out.job.kind === "cover") {
        if (entry.image_url) coverResult = entry;
      } else {
        results.push(entry);
      }
    }

    results.sort((a, b) => Number(a.page_index) - Number(b.page_index));
    if (coverResult) {
      results.push(coverResult);
    }
    if (returnMeta) {
      return {
        illustrations: results,
        art_style_bible: styleBible,
        character_sheet: characterSheet,
        chosen_style_category: chosenStyleCat
      };
    }
    return results;
  } catch (err) {
    console.warn("⚠️ [BADA IMG] 페이지 일러스트 생성 실패:", err.message);
    return returnMeta ? { illustrations: [], art_style_bible: "", character_sheet: "" } : [];
  }
}

async function regenerateSinglePageIllustrationWithLLM({
  title = "",
  level = "Level 2",
  fullText = "",
  pages: explicitPages = null,
  pageIndex = 0,
  customPromptHint = "",
  artDirection = {}
}) {
  const openaiKey = process.env.OPENAI_API_KEY || "";
  if (!openaiKey) {
    throw new Error("OPENAI_API_KEY가 설정되어 있지 않아 AI 삽화를 생성할 수 없습니다.");
  }

  const targetIdx = Number(pageIndex);
  const isCover = targetIdx === -1;
  const pages = splitSentencesIntoPages(fullText, explicitPages);
  const pageObj = isCover ? null : pages.find((p) => Number(p.page_index) === targetIdx) || pages[targetIdx];
  const presetKey = String(artDirection?.style_preset || "auto").trim();
  const presetDesc = ART_STYLE_PRESETS[presetKey] || "";
  const characterNote = flattenArtSpecToString(artDirection?.character_note);
  const savedStyleBible = flattenArtSpecToString(artDirection?.art_style_bible) || presetDesc;
  const savedCharacterSheet = flattenArtSpecToString(artDirection?.character_sheet) || characterNote;

  const resp = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${openaiKey}`
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      temperature: 0.4,
      max_tokens: 1500,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "You are a book art director regenerating ONE illustration (either the vertical cover or a single horizontal inside spread) while keeping strict visual unity with the rest of the book. " +
            `${MANDATORY_SOURCE_FIDELITY_RULE} ` +
            "Reuse the locked `art_style_bible` and `character_sheet` if provided (or synthesize faithful ones honoring the story text, style preset, and Character Note if missing), and apply any User Adjustment Note cleanly. " +
            "Return ONLY JSON: { \"art_style_bible\": \"...\", \"character_sheet\": \"...\", \"scene_caption_kr\": \"짧은 한국어 장면 설명 (~해요 체)\", \"key_objects\": [\"...\"], \"scene_action\": \"...\" }."
        },
        {
          role: "user",
          content:
            `Title: ${title}\nLevel: ${level}\nTarget: ${isCover ? "FRONT COVER (vertical 2:3, top 22% open sky/backdrop, middle 55% main subject, bottom 18% clean ground)" : `INSIDE SPREAD Page ${targetIdx + 1} (wide horizontal 3:2)`}\n` +
            `${presetDesc ? `Style Preset (${presetKey}): ${presetDesc}\n` : ""}` +
            `${savedStyleBible ? `Locked Style Bible: ${savedStyleBible}\n` : ""}` +
            `${characterNote ? `MANDATORY ORIGINAL CHARACTER & APPEARANCE SPEC:\n${characterNote}\n` : ""}` +
            `${savedCharacterSheet ? `Locked Character Sheet: ${savedCharacterSheet}\n` : ""}` +
            `${customPromptHint ? `User Adjustment Note for this artwork: ${customPromptHint}\n` : ""}` +
            `${pageObj ? `Page Text: "${pageObj.text}"\n${pageObj.scene_note ? `Scene Direction: ${pageObj.scene_note}\n` : ""}` : ""}` +
            `Full Story Context:\n${fullText}`
        }
      ]
    })
  });

  if (!resp.ok) {
    throw new Error(`단일 장면 프롬프트 생성 실패 (HTTP ${resp.status})`);
  }
  const data = await resp.json();
  const parsed = JSON.parse(data?.choices?.[0]?.message?.content || "{}");
  const nextStyleBible = (
    flattenArtSpecToString(parsed.art_style_bible) ||
    savedStyleBible ||
    "Cohesive children's book illustration, ZERO text."
  ).trim();
  const nextCharacterSheet = (flattenArtSpecToString(parsed.character_sheet) || savedCharacterSheet || "").trim();
  const sceneAction = (
    flattenArtSpecToString(parsed.scene_action) ||
    customPromptHint ||
    pageObj?.text ||
    title
  ).trim();

  const fullPrompt = `${nextStyleBible}${nextCharacterSheet ? ` Locked Characters, Clothing & Original Visual Fidelity: ${nextCharacterSheet}.` : ""} ${
    isCover
      ? `Vertical 2:3 full-bleed book front cover artwork for "${title}": ${sceneAction}. Main subject framed in middle 55%, open backdrop in top 22%, uncluttered ground in bottom 18%.`
      : `Wide horizontal 3:2 book illustration for page ${targetIdx + 1}: ${sceneAction}. Match the exact rendering finish, palette, and character attire of the rest of the book.`
  } STRICTLY ZERO text, letters, words, numbers, logos, or speech bubbles anywhere in the image.`;

  const imageUrl = await generateSingleImageB64(fullPrompt, isCover ? "1024x1536" : "1536x1024", openaiKey);
  if (!imageUrl) {
    throw new Error("AI 이미지 생성에 실패했습니다. 잠시 후 다시 시도해 주세요.");
  }

  return {
    entry: {
      page_index: targetIdx,
      ...(isCover ? { is_cover: true } : {}),
      scene_caption_kr: String(parsed.scene_caption_kr || (isCover ? "맞춤 표지 일러스트" : pageObj?.scene_note || "이야기 장면 그림")),
      key_objects: Array.isArray(parsed.key_objects) ? parsed.key_objects.slice(0, 5) : [],
      image_url: imageUrl,
      source: "ai"
    },
    art_style_bible: nextStyleBible,
    character_sheet: nextCharacterSheet
  };
}

async function analyzeTextWithLLMAsync(rawText, level = "Level 2", customKoreanText = "", title = "", options = {}) {
  const localFallback = analyzeTextWithLLM(rawText, level, customKoreanText);
  const ext = await analyzeTextWithExternalLLM(rawText, level);
  const p = ext?.parsed || {};
  const provider = ext?.provider || "local_deterministic";

  const customLines = String(customKoreanText || "")
    .split(/\r?\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const sentenceTranslations =
    Array.isArray(p.sentence_translations) && p.sentence_translations.length
      ? p.sentence_translations.map((st, idx) => ({
        index: idx,
        en: st.en || (localFallback.sentence_translations[idx] && localFallback.sentence_translations[idx].en) || "",
        kr: customLines[idx] || st.kr || (localFallback.sentence_translations[idx] && localFallback.sentence_translations[idx].kr) || ""
      }))
      : localFallback.sentence_translations;

  const llmVocab = Array.isArray(p.vocab) && p.vocab.length ? p.vocab : [];
  const coveredKeys = new Set();
  for (const v of llmVocab) {
    if (v.word) coveredKeys.add(String(v.word).toLowerCase().replace(/[^a-z']/g, ""));
    if (v.surface) coveredKeys.add(String(v.surface).toLowerCase().replace(/[^a-z']/g, ""));
  }
  const mergedVocab = [...llmVocab];
  for (const fv of localFallback.vocab || []) {
    const k = String(fv.word || "").toLowerCase().replace(/[^a-z']/g, "");
    if (k && !coveredKeys.has(k) && fv.meaning_kr && !fv.meaning_kr.includes("핵심 단어")) {
      coveredKeys.add(k);
      mergedVocab.push(fv);
    }
  }

  let finalChunks = Array.isArray(p.chunks) && p.chunks.length ? p.chunks : localFallback.chunks;
  if (Array.isArray(p.chunks) && p.chunks.length && Array.isArray(localFallback.chunks)) {
    const coveredSentenceIndices = new Set(
      p.chunks.map((c) => Number(c?.sentence_index)).filter((n) => Number.isInteger(n))
    );
    const missingChunks = localFallback.chunks.filter(
      (c) => !coveredSentenceIndices.has(Number(c?.sentence_index))
    );
    if (missingChunks.length > 0) {
      finalChunks = [...p.chunks, ...missingChunks];
    }
  }

  let pageIllustrations = [];
  let artDirectionMeta = null;
  if (!options.skipIllustrations) {
    const illusRes = await generatePageIllustrationsWithLLM({
      title,
      fullText: rawText,
      level,
      pages: options.pages || null,
      artDirection: options.artDirection || {},
      onlyMissingPageIndices: options.onlyMissingPageIndices || null,
      onImageGenerated: options.onImageGenerated || null,
      returnMeta: true
    });
    pageIllustrations = illusRes.illustrations || [];
    artDirectionMeta = {
      art_style_bible: illusRes.art_style_bible || "",
      character_sheet: illusRes.character_sheet || "",
      chosen_style_category: illusRes.chosen_style_category || "auto"
    };
  }

  return {
    level,
    extracted_at: new Date().toISOString(),
    llm_provider: provider,
    vocab: mergedVocab.length ? mergedVocab : localFallback.vocab,
    chunks: finalChunks,
    core_expressions:
      Array.isArray(p.core_expressions) && p.core_expressions.length
        ? p.core_expressions
        : localFallback.core_expressions,
    sentence_translations: sentenceTranslations,
    speaking_questions:
      Array.isArray(p.speaking_questions) && p.speaking_questions.length
        ? p.speaking_questions
        : localFallback.speaking_questions,
    page_illustrations: pageIllustrations,
    ...(artDirectionMeta ? { art_direction_meta: artDirectionMeta } : {})
  };
}

async function analyzePronunciationWithLLM({ expectedText = "", spokenTranscript = "", level = "Level 2" }) {
  const norm = (s) =>
    String(s || "")
      .toLowerCase()
      .replace(/[^a-z0-9'\s]/g, " ")
      .split(/\s+/)
      .filter(Boolean);

  const expectedWords = [...new Set(norm(expectedText))];
  const spokenSet = new Set(norm(spokenTranscript));
  const missing = expectedWords.filter((w) => w.length > 2 && !spokenSet.has(w)).slice(0, 6);

  const openaiKey = process.env.OPENAI_API_KEY || "";
  if (openaiKey && spokenTranscript.trim()) {
    try {
      const resp = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`
        },
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL || "gpt-4o-mini",
          temperature: 0.3,
          max_tokens: 400,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content:
                "You are Popo, a warm elementary English pronunciation & intonation coach. " +
                "Compare the target storybook text and what the student's speech recognition produced. " +
                "Return ONLY JSON: {score (0-100), weak_words (array of up to 5 lowercase target words needing practice), pronunciation_tip_kr (1 encouraging sentence in Korean), intonation_tip_kr (1 short Korean tip on rhythm/rising-falling tone)}."
            },
            {
              role: "user",
              content: `Level: ${level}\nTarget text: ${expectedText.slice(0, 800)}\nStudent spoke: ${spokenTranscript.slice(0, 800)}`
            }
          ]
        })
      });
      if (resp.ok) {
        const data = await resp.json();
        const parsed = JSON.parse(data?.choices?.[0]?.message?.content || "{}");
        if (parsed.pronunciation_tip_kr) {
          return {
            score: Math.min(100, Math.max(40, Number(parsed.score) || 85)),
            weak_words: Array.isArray(parsed.weak_words) ? parsed.weak_words : missing,
            pronunciation_tip_kr: String(parsed.pronunciation_tip_kr),
            intonation_tip_kr: String(parsed.intonation_tip_kr || "문장 끝을 자연스럽게 올리거나 내려 읽어 보아요.")
          };
        }
      }
    } catch {
      // fallback below
    }
  }

  const ratio = expectedWords.length
    ? Math.max(0.5, (expectedWords.length - missing.length) / expectedWords.length)
    : 0.85;

  return {
    score: Math.round(ratio * 100),
    weak_words: missing,
    pronunciation_tip_kr:
      missing.length > 0
        ? `오늘 소리 내어 읽은 문장 중 ${missing.slice(0, 3).join(", ")} 단어를 단어 카드에서 한 번 더 또박또박 연습해 보아요!`
        : "모든 단어를 또박또박 아주 잘 읽었어요! 지금처럼 매일 꾸준히 소리 내어 읽어 보아요.",
    intonation_tip_kr: "문장의 끝부분(마침표는 살짝 내려주고, 물음표는 끝을 올려서)에 리듬을 실어 읽어 보면 훨씬 자연스러워져요."
  };
}

async function generateParentFeedbackMessage({
  studentName = "학생",
  level = "Level 2",
  bookTitle = "",
  weeklyProgress = {},
  recordingsSummary = []
}) {
  const openaiKey = process.env.OPENAI_API_KEY || "";
  const weakList = [...new Set(recordingsSummary.flatMap((r) => r.weak_words || []))].slice(0, 5);
  const tips = recordingsSummary
    .map((r) => r.pronunciation_tip_kr)
    .filter(Boolean)
    .slice(0, 2);

  if (openaiKey) {
    try {
      const resp = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`
        },
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL || "gpt-4o-mini",
          temperature: 0.45,
          max_tokens: 500,
          messages: [
            {
              role: "system",
              content:
                "You are a warm, attentive elementary English academy director writing a KakaoTalk/SMS feedback message to a parent in Korean. " +
                "Include: 1) Warm greeting mentioning the student's name and current storybook, 2) Specific encouragement based on their weekly progress and recorded pronunciation/reading notes, 3) Gentle home-practice tip (if weak words exist, mention 1-2 naturally), 4) Warm closing. Keep it 4-6 concise sentences, natural Korean, no markdown symbols."
            },
            {
              role: "user",
              content: JSON.stringify({
                studentName,
                level,
                bookTitle,
                weeklyProgress,
                recordedCount: recordingsSummary.length,
                weakWords: weakList,
                coachingNotes: tips
              })
            }
          ]
        })
      });
      if (resp.ok) {
        const data = await resp.json();
        const msg = (data?.choices?.[0]?.message?.content || "").trim();
        if (msg) return msg;
      }
    } catch {
      // fallback below
    }
  }

  const weakText = weakList.length
    ? `집에서는 '${weakList.slice(0, 3).join(", ")}' 단어를 한 번 더 소리 내어 복습할 수 있도록 격려해 주시면 큰 도움이 됩니다.`
    : "배운 문장을 집에서도 자신감 있게 소리 내어 읽어보도록 칭찬해 주세요.";

  return `안녕하세요, 학부모님! BADA 영어입니다.\n${studentName} 학생이 이번 달 원서 《${bookTitle}》(${level}) 학습을 성실하게 이어가고 있습니다.\n현재 1주차(${weeklyProgress.w1 || 0}%), 2주차(${weeklyProgress.w2 || 0}%), 3주차(${weeklyProgress.w3 || 0}%), 4주차(${weeklyProgress.w4 || 0}%) 단계를 차근차근 밟으며 읽기 자신감이 눈에 띄게 자라고 있어요.\n${weakText}\n항상 따뜻한 응원 감사드립니다!`;
}

function makeMissingWordChallenge(rawWord) {
  const clean = String(rawWord || "").trim();
  const letters = clean.split("");
  const alphaIndices = [];
  for (let i = 0; i < letters.length; i += 1) {
    if (/[a-zA-Z]/.test(letters[i])) alphaIndices.push(i);
  }
  if (alphaIndices.length <= 2) {
    const idx = alphaIndices[alphaIndices.length - 1] ?? 0;
    const ans = letters[idx] || clean;
    const masked = letters.map((ch, i) => (i === idx ? "_" : ch)).join("");
    return { missing_word: masked, missing_answer: ans };
  }
  // Prefer hiding a vowel or middle consonant so young learners recognize word shape
  const middleVowelIdx = alphaIndices.find(
    (idx, pos) => pos > 0 && pos < alphaIndices.length - 1 && /[aeiouAEIOU]/.test(letters[idx])
  );
  const pickIdx =
    middleVowelIdx !== undefined ? middleVowelIdx : alphaIndices[Math.floor(alphaIndices.length / 2)];
  const ans = letters[pickIdx];
  const masked = letters.map((ch, i) => (i === pickIdx ? "_" : ch)).join("");
  return { missing_word: masked, missing_answer: ans };
}

function deterministicScrambleWords(rawText, seedIdx = 0) {
  const tokens = String(rawText || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length <= 1) return tokens;
  if (tokens.length === 2) return [tokens[1], tokens[0]];
  const copy = [...tokens];
  const shift = (seedIdx % (copy.length - 1)) + 1;
  const rotated = [...copy.slice(shift), ...copy.slice(0, shift)];
  if (rotated.join(" ") === tokens.join(" ")) {
    [rotated[0], rotated[rotated.length - 1]] = [rotated[rotated.length - 1], rotated[0]];
  }
  return rotated;
}

function normalizeArticleAgreement(prefix, nounWord) {
  const cleanNoun = String(nounWord || "").trim();
  if (!prefix || !cleanNoun) return prefix;
  const startsVowel = /^[aeiou]/i.test(cleanNoun);
  return prefix.replace(/\b(a|an)$/i, (match) => {
    const isCap = match[0] === match[0].toUpperCase();
    const target = startsVowel ? "an" : "a";
    return isCap ? target[0].toUpperCase() + target.slice(1) : target;
  });
}

function buildPatternSwapFromSentence(sentence, krText, fallbackIdx = 0) {
  const clean = String(sentence || "").trim();
  const punct = /[.!?]$/.test(clean) ? clean.slice(-1) : ".";
  const body = clean.replace(/[.!?]+$/, "").trim();
  const tokens = body.split(/\s+/).filter(Boolean);
  if (tokens.length < 2) {
    return {
      base_en: clean || "I see a friend.",
      base_kr: krText || "친구를 보아요.",
      pattern_en: "I see a ______.",
      pattern_kr: "나는 ______을(를) 보아요.",
      example_en: "I see a dog.",
      example_kr: "강아지를 보아요.",
      swap_options: [
        { word: "dog", meaning_kr: "강아지" },
        { word: "cat", meaning_kr: "고양이" },
        { word: "star", meaning_kr: "별" },
        { word: "moon", meaning_kr: "달" }
      ]
    };
  }
  const stopSet = new Set(["the", "a", "an", "on", "in", "at", "to", "by", "with", "under", "across", "through", "over", "and", "is", "are", "was", "were", "of", "for", "look", "see", "they", "we", "you", "it", "high", "low", "fast", "slow", "up", "down", "out", "away", "here", "there"]);
  let swapIdx = -1;
  // Prefer a word preceded by an article/possessive (likely a concrete noun slot).
  for (let i = tokens.length - 1; i >= 1; i -= 1) {
    const prevBare = tokens[i - 1].toLowerCase().replace(/[^a-z]/g, "");
    const bare = tokens[i].toLowerCase().replace(/[^a-z]/g, "");
    if (["a", "an", "the", "my", "your", "his", "her", "our"].includes(prevBare) && bare.length >= 3 && !stopSet.has(bare)) {
      swapIdx = i;
      break;
    }
  }
  if (swapIdx === -1) {
    for (let i = tokens.length - 1; i >= 1; i -= 1) {
      const bare = tokens[i].toLowerCase().replace(/[^a-z]/g, "");
      if (bare.length >= 3 && !stopSet.has(bare)) {
        swapIdx = i;
        break;
      }
    }
  }
  if (swapIdx === -1) swapIdx = tokens.length - 1;

  const targetWord = tokens[swapIdx].replace(/[^a-zA-Z'-]/g, "") || "star";
  const prefix = tokens.slice(0, swapIdx).join(" ");
  const suffix = tokens.slice(swapIdx + 1).join(" ");
  const patternEn = `${prefix ? `${prefix} ` : ""}______${suffix ? ` ${suffix}` : ""}${punct}`;
  const swapPool = [
    [
      { word: "dolphin", meaning_kr: "돌고래" },
      { word: "star", meaning_kr: "별" },
      { word: "boat", meaning_kr: "배" },
      { word: "moon", meaning_kr: "달" }
    ],
    [
      { word: "dog", meaning_kr: "강아지" },
      { word: "cat", meaning_kr: "고양이" },
      { word: "bear", meaning_kr: "곰" },
      { word: "duck", meaning_kr: "오리" }
    ],
    [
      { word: "apple", meaning_kr: "사과" },
      { word: "cake", meaning_kr: "케이크" },
      { word: "flower", meaning_kr: "꽃" },
      { word: "rainbow", meaning_kr: "무지개" }
    ],
    [
      { word: "bird", meaning_kr: "새" },
      { word: "tree", meaning_kr: "나무" },
      { word: "house", meaning_kr: "집" },
      { word: "sun", meaning_kr: "태양" }
    ]
  ];
  const opts = swapPool[fallbackIdx % swapPool.length];
  const fixedPrefix = normalizeArticleAgreement(prefix, opts[0].word);
  const exampleEn = `${fixedPrefix ? `${fixedPrefix} ` : ""}${opts[0].word}${suffix ? ` ${suffix}` : ""}${punct}`;
  return {
    base_en: clean,
    base_kr: krText || "원서 표현을 내 말로 바꿔 보아요.",
    pattern_en: patternEn,
    pattern_kr: krText ? `${krText} (단어 바꿔 말하기)` : `‘${targetWord}’ 자리에 다른 단어를 넣어 보아요.`,
    example_en: exampleEn,
    example_kr: `${opts[0].meaning_kr}(을/를) 넣어 바꾼 문장이에요.`,
    swap_options: opts
  };
}

const WORKSHEET_STOPWORDS = new Set([
  "a", "an", "the", "is", "am", "are", "was", "were", "be",
  "in", "on", "at", "to", "of", "it", "and", "or", "but", "for", "with", "by", "as"
]);

function pickContentBlankIndex(tokens, fallbackRatio = 0.5) {
  if (!Array.isArray(tokens) || tokens.length === 0) return 0;
  const preferred = Math.max(0, Math.min(tokens.length - 1, Math.floor(tokens.length * fallbackRatio)));
  const candidates = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const bare = String(tokens[i] || "").replace(/[^a-zA-Z]/g, "").toLowerCase();
    if (bare.length >= 3 && !WORKSHEET_STOPWORDS.has(bare)) {
      candidates.push(i);
    }
  }
  if (candidates.length === 0) return preferred;
  candidates.sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred));
  return candidates[0];
}

function buildFallbackWorksheetsV2({ title, level, sentences, vocab, chunks, translations }) {
  const cleanVocab = [];
  const seenW = new Set();
  for (const v of vocab || []) {
    const word = String(v.surface || v.word || "").trim();
    const key = word.toLowerCase().replace(/[^a-z']/g, "");
    if (!key || seenW.has(key)) continue;
    if (WORKSHEET_STOPWORDS.has(key)) continue;
    seenW.add(key);
    cleanVocab.push({
      word,
      meaning_kr: String(v.meaning_kr || "").trim(),
      phonics_hint: String(v.phonetic || v.popo_tip || "")
    });
  }
  const allWordNames = cleanVocab.map((v) => v.word);
  const genericDistractors = ["star", "water", "baby", "blue", "happy", "tree", "moon", "sun", "bird", "cake"];

  const vocabItems = cleanVocab.slice(0, 8).map((v, idx) => {
    const miss = makeMissingWordChallenge(v.word);
    const seenDist = new Set([v.word.toLowerCase()]);
    const uniqPool = [...allWordNames, ...genericDistractors].filter((w) => {
      const lc = String(w || "").trim().toLowerCase();
      if (!lc || seenDist.has(lc)) return false;
      seenDist.add(lc);
      return true;
    });
    const d1 = uniqPool[(idx * 2) % uniqPool.length] || "happy";
    const d2 = uniqPool[(idx * 2 + 1) % uniqPool.length] || uniqPool.find((w) => w !== d1) || "sun";
    return {
      word: v.word,
      meaning_kr: v.meaning_kr || v.word,
      phonics_hint: v.phonics_hint,
      missing_word: miss.missing_word,
      missing_answer: miss.missing_answer,
      distractors: [d1, d2]
    };
  });

  let sourceChunks = Array.isArray(chunks) && chunks.length > 0 ? chunks : [];
  if (sourceChunks.length === 0 && Array.isArray(sentences) && sentences.length > 0) {
    sourceChunks = sentences.slice(0, 6).map((s, idx) => {
      const toks = String(s || "").trim().split(/\s+/).filter(Boolean);
      const phrase = toks.length > 4 ? toks.slice(0, 4).join(" ") : toks.join(" ");
      return { text: phrase, meaning_kr: String(translations[idx]?.kr || "").trim() };
    });
  }

  const chunkItems = sourceChunks.slice(0, 6).map((c, idx) => {
    const en = String(c.text || "").trim();
    const kr = String(c.meaning_kr || "").trim();
    const toks = en.split(/\s+/).filter(Boolean);
    const pickIdx = pickContentBlankIndex(toks, 0.8);
    const rawTok = toks[pickIdx] || en;
    const trailPunct = (/([.,!?;:]+)$/.exec(rawTok) || [])[1] || "";
    const ansTok = rawTok.replace(/[^a-zA-Z0-9'-]/g, "");
    const blankEn = toks
      .map((t, ti) => (ti === pickIdx ? `______${trailPunct}` : t))
      .join(" ");
    return {
      en,
      kr,
      daily_kr: kr,
      scrambled_words: deterministicScrambleWords(en, idx),
      blank_en: blankEn || "______",
      blank_answer: ansTok
    };
  });

  const sentenceItems = sentences.slice(0, 8).map((en, idx) => {
    const kr = String(translations[idx]?.kr || "").trim();
    const toks = en.split(/\s+/).filter(Boolean);
    const pickIdx = pickContentBlankIndex(toks, 0.55);
    const rawTok = toks[pickIdx] || "";
    const trailPunct = (/([.,!?;:]+)$/.exec(rawTok) || [])[1] || "";
    const blankAns = rawTok.replace(/[^a-zA-Z0-9'-]/g, "");
    const blankSentence = toks.map((t, i) => (i === pickIdx ? `______${trailPunct}` : t)).join(" ");
    const midpoint = Math.max(1, Math.floor(toks.length / 2));
    const chunkParts =
      toks.length >= 4
        ? [
          toks.slice(0, Math.ceil(toks.length / 3)).join(" "),
          toks.slice(Math.ceil(toks.length / 3), Math.ceil((2 * toks.length) / 3)).join(" "),
          toks.slice(Math.ceil((2 * toks.length) / 3)).join(" ")
        ].filter(Boolean)
        : [toks.slice(0, midpoint).join(" "), toks.slice(midpoint).join(" ")].filter(Boolean);
    return {
      page_index: idx,
      en,
      kr,
      daily_kr: kr,
      scrambled_chunks: chunkParts.length > 1 ? [...chunkParts.slice(1), chunkParts[0]] : chunkParts,
      blank_sentence: blankSentence,
      blank_answer: blankAns
    };
  });

  const firstKr = translations[0]?.kr || sentences[0] || title;
  const secondKr = translations[1]?.kr || sentences[1] || "";
  const keyWord = cleanVocab[0]?.word || "";
  const keyMeaning = cleanVocab[0]?.meaning_kr || "";
  const trueFalseItems = [
    {
      statement_kr: `이 이야기의 제목은 《${title}》입니다.`,
      statement_en: `The story title is "${title}".`,
      answer: "O"
    },
    {
      statement_kr: secondKr ? `책의 내용: ${secondKr}` : `책의 첫 내용: ${firstKr}`,
      statement_en: sentences[1] || sentences[0] || title,
      answer: "O"
    },
    {
      statement_kr: keyWord && keyMeaning
        ? `책에 나오는 '${keyWord}'의 뜻은 '${keyMeaning}'입니다.`
        : `이 이야기는 모두 ${sentences.length}개의 문장(또는 줄)으로 이어집니다.`,
      statement_en: keyWord ? `The word "${keyWord}" appears in this story.` : sentences[0] || title,
      answer: "O"
    },
    {
      statement_kr: `이 책의 제목은 《Magic Dinosaur Park》입니다.`,
      statement_en: `The title of this book is "Magic Dinosaur Park".`,
      answer: "X"
    }
  ];

  const patternSwaps = sentences
    .slice(0, 4)
    .map((s, i) => buildPatternSwapFromSentence(s, translations[i]?.kr || "", i));

  const qaItems = [
    {
      question_en: "Who is in this story?",
      question_kr: "이 이야기에는 누가 나오나요?",
      starter_en: "I see ",
      sample_en: cleanVocab[0] ? `I see ${cleanVocab[0].word}.` : `I see friends in ${title}.`
    },
    {
      question_en: "Where does the story happen?",
      question_kr: "이야기는 어디에서 일어나나요?",
      starter_en: "It happens ",
      sample_en: sentences[0] || "It happens in a happy place."
    },
    {
      question_en: "Which sentence do you like best?",
      question_kr: "이 이야기에서 가장 좋아하는 문장을 골라 써 보세요.",
      starter_en: "I like: ",
      sample_en: sentences[0] || ""
    }
  ];

  const miniStoryPrompts = [
    {
      prompt_kr: "오늘 내가 본 멋진 장면을 영어로 한 문장 써 보세요.",
      prompt_en: "Write your own sentence about something cool you see!",
      starter_en: patternSwaps[0]?.pattern_en || "I see a ______."
    },
    {
      prompt_kr: "내가 이야기 속 주인공이 되어 다음 장면을 이어 써 보세요.",
      prompt_en: "Imagine you are in the story! What do you do?",
      starter_en: "Together, we "
    }
  ];

  return {
    version: 2,
    book_level: level,
    vocab_items: vocabItems,
    chunk_items: chunkItems,
    sentence_items: sentenceItems,
    true_false_items: trueFalseItems,
    pattern_swaps: patternSwaps,
    qa_items: qaItems,
    mini_story_prompts: miniStoryPrompts,
    week1: {
      title_kr: `1주차 (${title})`,
      vocab_test: vocabItems.map((v) => ({
        word: v.word,
        meaning_kr: v.meaning_kr,
        hint: v.phonics_hint
      })),
      comprehension: qaItems.map((q) => ({
        question_kr: q.question_kr,
        answer_hint_kr: q.sample_en
      }))
    },
    week2: {
      title_kr: `2주차 (${title})`,
      chunk_writing: chunkItems.map((c) => ({ en: c.en, kr: c.kr })),
      fill_blanks: sentenceItems.map((s) => ({
        sentence_blank: s.blank_sentence,
        answer: s.blank_answer,
        kr: s.kr
      }))
    },
    week3_4: {
      title_kr: `3·4주차 (${title})`,
      sentence_copy: sentenceItems.map((s) => ({ en: s.en, kr: s.kr })),
      my_expressions: patternSwaps.map((p) => ({
        base_sentence: p.base_en,
        swap_guide_kr: p.pattern_kr,
        example_en: p.example_en
      }))
    }
  };
}

function topUpArrayByKey(primary, fallback, minCount, maxCount, keyFn) {
  const result = [...primary];
  const seen = new Set(result.map((item) => String(keyFn(item) || "").toLowerCase()));
  for (const item of fallback || []) {
    if (result.length >= maxCount || result.length >= minCount) break;
    const k = String(keyFn(item) || "").toLowerCase();
    if (!k || seen.has(k)) continue;
    seen.add(k);
    result.push(item);
  }
  return result.slice(0, maxCount);
}

function normalizeAndCompleteWorksheets(parsed, ctx) {
  const fb = buildFallbackWorksheetsV2(ctx);
  if (!parsed || typeof parsed !== "object") return fb;

  const normSentText = (str) => String(str || "").trim().toLowerCase().replace(/\s+/g, " ");
  const trByNormEn = new Map();
  for (const tr of ctx.translations || []) {
    const k = normSentText(tr?.en);
    const v = String(tr?.kr || "").trim();
    if (k && v) trByNormEn.set(k, v);
  }
  const resolveTeacherKr = (en, pageIdx, fallbackKr) => {
    const byEn = trByNormEn.get(normSentText(en));
    if (byEn) return byEn;
    if (Number.isInteger(pageIdx) && ctx.translations?.[pageIdx]?.kr) {
      const byIdx = String(ctx.translations[pageIdx].kr || "").trim();
      if (byIdx) return byIdx;
    }
    return String(fallbackKr || "").trim();
  };

  const fbVocabByWord = new Map(
    fb.vocab_items.map((item) => [normSentText(item.word), item])
  );
  const fbChunkByEn = new Map(
    fb.chunk_items.map((item) => [normSentText(item.en), item])
  );
  const fbSentByEn = new Map(
    fb.sentence_items.map((item) => [normSentText(item.en), item])
  );
  const genericFallbackWords = ["star", "water", "baby", "blue", "happy", "tree", "moon", "sun", "bird", "cake"];

  const rawVocab =
    Array.isArray(parsed.vocab_items) && parsed.vocab_items.length >= 2
      ? parsed.vocab_items.slice(0, 8).map((v, idx) => {
        const word = String(v?.word || fb.vocab_items[idx]?.word || "").trim();
        const fbMatch = fbVocabByWord.get(normSentText(word)) || {};
        const candMissing = String(v?.missing_word || "").trim();
        const candAnswer = String(v?.missing_answer || "").trim();
        const isValidMissing =
          candMissing.includes("_") &&
          candAnswer.length === 1 &&
          /^[a-zA-Z]$/.test(candAnswer) &&
          candMissing.replace("_", candAnswer).toLowerCase() === word.toLowerCase();
        const miss = isValidMissing
          ? { missing_word: candMissing, missing_answer: candAnswer }
          : makeMissingWordChallenge(word);

        const rawDist = Array.isArray(v?.distractors) ? v.distractors : [];
        const targetLc = word.toLowerCase();
        const seenDist = new Set([targetLc]);
        const validDist = [];
        for (const cand of [...rawDist, ...(fbMatch.distractors || []), ...genericFallbackWords]) {
          const clean = String(cand || "").trim();
          const lc = clean.toLowerCase();
          if (!clean || seenDist.has(lc)) continue;
          seenDist.add(lc);
          validDist.push(clean);
          if (validDist.length >= 2) break;
        }
        return {
          word,
          meaning_kr: String(v?.meaning_kr || fbMatch.meaning_kr || word),
          phonics_hint: String(v?.phonics_hint || fbMatch.phonics_hint || ""),
          missing_word: String(miss.missing_word || word),
          missing_answer: String(miss.missing_answer || word[0] || ""),
          distractors: validDist
        };
      })
      : fb.vocab_items;
  const vocabItems = topUpArrayByKey(rawVocab, fb.vocab_items, 6, 8, (x) => x.word);

  const isSameOrder = (arr, orig) =>
    arr.length === orig.length && arr.every((val, i) => normSentText(val) === normSentText(orig[i]));

  const rawChunks =
    Array.isArray(parsed.chunk_items) && parsed.chunk_items.length >= 2
      ? parsed.chunk_items.slice(0, 6).map((c, idx) => {
        const en = String(c?.en || fb.chunk_items[idx]?.en || "").trim();
        const fbMatch = fbChunkByEn.get(normSentText(en)) || {};
        const kr = String(c?.kr || fbMatch.kr || "").trim();
        const toks = en.split(/\s+/).filter(Boolean);
        const pickIdx = pickContentBlankIndex(toks, 0.8);
        const rawTok = toks[pickIdx] || "";
        const trailPunct = (/([.,!?;:]+)$/.exec(rawTok) || [])[1] || "";
        const fallbackAns = rawTok.replace(/[^a-zA-Z0-9'-]/g, "");
        const fallbackBlank = toks.map((t, ti) => (ti === pickIdx ? `______${trailPunct}` : t)).join(" ");
        const candScramble = Array.isArray(c?.scrambled_words)
          ? c.scrambled_words.map((x) => String(x || "").trim()).filter(Boolean)
          : [];
        const validScramble =
          candScramble.length > 1 && !isSameOrder(candScramble, toks)
            ? candScramble
            : deterministicScrambleWords(en, idx);
        const candBlank = String(c?.blank_en || "").trim();
        const hasValidBlank = candBlank.includes("___");
        return {
          en,
          kr,
          daily_kr: String(c?.daily_kr || kr),
          scrambled_words: validScramble,
          blank_en: hasValidBlank ? candBlank : fbMatch.blank_en || fallbackBlank,
          blank_answer: hasValidBlank ? String(c?.blank_answer || fallbackAns) : fbMatch.blank_answer || fallbackAns
        };
      })
      : fb.chunk_items;
  const chunkItems = topUpArrayByKey(rawChunks, fb.chunk_items, 5, 6, (x) => x.en);

  const rawSentences =
    Array.isArray(parsed.sentence_items) && parsed.sentence_items.length >= 2
      ? parsed.sentence_items.slice(0, 8).map((s, idx) => {
        const pageIdx = Number.isFinite(Number(s?.page_index)) ? Number(s.page_index) : idx;
        const en = String(s?.en || fb.sentence_items[idx]?.en || "").trim();
        const fbMatch = fbSentByEn.get(normSentText(en)) || {};
        const kr = resolveTeacherKr(en, pageIdx, s?.kr || fbMatch.kr || "");
        const toks = en.split(/\s+/).filter(Boolean);
        const candChunks = Array.isArray(s?.scrambled_chunks)
          ? s.scrambled_chunks.map((x) => String(x || "").trim()).filter(Boolean)
          : [];
        const rejoined = normSentText(candChunks.join(" "));
        const isOrigChunks = rejoined === normSentText(en) && candChunks.length > 1;
        const validChunks =
          candChunks.length > 1 && !isOrigChunks
            ? candChunks
            : fbMatch.scrambled_chunks || deterministicScrambleWords(en, idx);
        const candBlank = String(s?.blank_sentence || "").trim();
        const hasValidBlank = candBlank.includes("___");
        const pickIdx = pickContentBlankIndex(toks, 0.55);
        const rawTok = toks[pickIdx] || "";
        const trailPunct = (/([.,!?;:]+)$/.exec(rawTok) || [])[1] || "";
        const fallbackBlank = toks.map((t, ti) => (ti === pickIdx ? `______${trailPunct}` : t)).join(" ");
        const fallbackAns = rawTok.replace(/[^a-zA-Z0-9'-]/g, "");
        return {
          page_index: pageIdx,
          en,
          kr,
          daily_kr: kr || String(s?.daily_kr || "").trim(),
          scrambled_chunks: validChunks,
          blank_sentence: hasValidBlank ? candBlank : fbMatch.blank_sentence || fallbackBlank,
          blank_answer: hasValidBlank ? String(s?.blank_answer || fallbackAns) : fbMatch.blank_answer || fallbackAns
        };
      })
      : fb.sentence_items;
  const sentenceItems = topUpArrayByKey(rawSentences, fb.sentence_items, 4, 8, (x) => x.en).map((s, idx) => {
    const pageIdx = Number.isFinite(Number(s?.page_index)) ? Number(s.page_index) : idx;
    const teacherKr = resolveTeacherKr(s.en, pageIdx, "");
    return teacherKr ? { ...s, kr: teacherKr, daily_kr: teacherKr } : s;
  });

  const trueFalseItems =
    Array.isArray(parsed.true_false_items) && parsed.true_false_items.length >= 3
      ? parsed.true_false_items.slice(0, 4).map((t, idx) => ({
        statement_kr: String(t?.statement_kr || fb.true_false_items[idx % fb.true_false_items.length].statement_kr),
        statement_en: String(t?.statement_en || fb.true_false_items[idx % fb.true_false_items.length].statement_en || ""),
        answer: String(t?.answer || "O").toUpperCase() === "X" ? "X" : "O"
      }))
      : fb.true_false_items;

  const patternSwaps =
    Array.isArray(parsed.pattern_swaps) && parsed.pattern_swaps.length >= 2
      ? parsed.pattern_swaps.slice(0, 4).map((p, idx) => {
        const fbItem = fb.pattern_swaps[idx % fb.pattern_swaps.length];
        const baseEn = String(p?.base_en || fbItem.base_en);
        const teacherBaseKr = resolveTeacherKr(baseEn, null, p?.base_kr || fbItem.base_kr);
        return {
          base_en: baseEn,
          base_kr: teacherBaseKr,
          pattern_en: String(p?.pattern_en || fbItem.pattern_en),
          pattern_kr: String(p?.pattern_kr || fbItem.pattern_kr),
          example_en: String(p?.example_en || fbItem.example_en),
          example_kr: String(p?.example_kr || fbItem.example_kr),
          swap_options:
            Array.isArray(p?.swap_options) && p.swap_options.length >= 2
              ? p.swap_options.slice(0, 4).map((o) => ({
                word: String(o?.word || "").trim(),
                meaning_kr: String(o?.meaning_kr || "").trim()
              }))
              : fbItem.swap_options
        };
      })
      : fb.pattern_swaps;

  const qaItems =
    Array.isArray(parsed.qa_items) && parsed.qa_items.length >= 2
      ? parsed.qa_items.slice(0, 3).map((q, idx) => {
        const fbQ = fb.qa_items[idx % fb.qa_items.length];
        return {
          question_en: String(q?.question_en || fbQ.question_en),
          question_kr: String(q?.question_kr || fbQ.question_kr),
          starter_en: String(q?.starter_en || fbQ.starter_en),
          sample_en: String(q?.sample_en || fbQ.sample_en)
        };
      })
      : fb.qa_items;

  const miniStoryPrompts =
    Array.isArray(parsed.mini_story_prompts) && parsed.mini_story_prompts.length >= 2
      ? parsed.mini_story_prompts.slice(0, 2).map((m, idx) => {
        const fbM = fb.mini_story_prompts[idx % fb.mini_story_prompts.length];
        return {
          prompt_kr: String(m?.prompt_kr || fbM.prompt_kr),
          prompt_en: String(m?.prompt_en || fbM.prompt_en),
          starter_en: String(m?.starter_en || fbM.starter_en)
        };
      })
      : fb.mini_story_prompts;

  return {
    version: 2,
    book_level: ctx.level,
    vocab_items: vocabItems,
    chunk_items: chunkItems,
    sentence_items: sentenceItems,
    true_false_items: trueFalseItems,
    pattern_swaps: patternSwaps,
    qa_items: qaItems,
    mini_story_prompts: miniStoryPrompts,
    week1: {
      title_kr: `1주차 (${ctx.title})`,
      vocab_test: vocabItems.map((v) => ({
        word: v.word,
        meaning_kr: v.meaning_kr,
        hint: v.phonics_hint
      })),
      comprehension: qaItems.map((q) => ({
        question_kr: q.question_kr,
        answer_hint_kr: q.sample_en
      }))
    },
    week2: {
      title_kr: `2주차 (${ctx.title})`,
      chunk_writing: chunkItems.map((c) => ({ en: c.en, kr: c.kr })),
      fill_blanks: sentenceItems.map((s) => ({
        sentence_blank: s.blank_sentence,
        answer: s.blank_answer,
        kr: s.kr
      }))
    },
    week3_4: {
      title_kr: `3·4주차 (${ctx.title})`,
      sentence_copy: sentenceItems.map((s) => ({ en: s.en, kr: s.kr })),
      my_expressions: patternSwaps.map((p) => ({
        base_sentence: p.base_en,
        swap_guide_kr: p.pattern_kr,
        example_en: p.example_en
      }))
    }
  };
}

async function generateBookWorksheetsWithLLM(book) {
  const title = String(book?.title || "Storybook");
  const level = String(book?.level || "Level 2");
  const learningGoal = String(book?.learning_goal || "story_comprehension");
  const fullText = String(book?.full_text || "");
  const vocab = Array.isArray(book?.vocab) ? book.vocab : [];
  const chunks = Array.isArray(book?.chunks) ? book.chunks : [];
  const translations = Array.isArray(book?.sentence_translations) ? book.sentence_translations : [];

  const sentences = splitTextIntoSentences(fullText);

  const ctx = { title, level, sentences, vocab, chunks, translations };
  const openaiKey = process.env.OPENAI_API_KEY || "";

  const goalGuidance =
    learningGoal === "alphabet_phonics"
      ? "LEARNING GOAL FOCUS (`alphabet_phonics`): Prioritize single-syllable concrete words with clear beginning/phonics sounds, very short rhythmic phrases, simple missing-letter phonics targets, and concrete imageable swap words."
      : learningGoal === "sight_fluency"
        ? "LEARNING GOAL FOCUS (`sight_fluency`): Prioritize high-frequency sight words, natural 2-4 word reading breath chunks for repeated oral fluency, and conversational substitution frames."
        : learningGoal === "grammar_expression"
          ? "LEARNING GOAL FOCUS (`grammar_expression`): Emphasize reusable sentence structures, verb/preposition chunks, clause building (`scrambled_chunks`), and expressive writing transformation prompts."
          : "LEARNING GOAL FOCUS (`story_comprehension`): Balance key content vocabulary, vivid story events for O/X checks, and plot/personalization Q&A.";

  if (openaiKey && fullText.trim()) {
    try {
      const resp = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`
        },
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL || "gpt-4o-mini",
          temperature: 0.25,
          max_tokens: 4000,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content:
                "You are an expert English storybook activity-book designer for BADA English (Korean kindergarten to elementary students, Pre-Level ~ Level 8). " +
                `${goalGuidance} ` +
                "CRITICAL: When `translations` are provided, keep those exact Korean translations verbatim in `sentence_items[].kr` and `sentence_items[].daily_kr`. " +
                "Your goal is to help children understand the story deeply, convert naturally between spoken Korean and spoken English chunks (e.g. '저거 봐!' <-> 'Look at that!'), and personalize story patterns into their own English sentences. " +
                "Return ONLY valid JSON with these exact keys:\n" +
                "- `vocab_items`: 6-8 content words from the story: { word, meaning_kr (concise 1-3 words Korean), phonics_hint, missing_word (1 letter replaced with _), missing_answer (that single missing letter), distractors: [wrongWord1, wrongWord2] }\n" +
                "- `chunk_items`: 5-6 reusable story phrases: { en, kr, daily_kr (natural conversational Korean e.g. '저 불가사리 봐!'), scrambled_words: [words in mixed order], blank_en (one key word replaced with ______), blank_answer }\n" +
                "- `sentence_items`: up to 8 story sentences in order: { page_index (0-based integer), en, kr, daily_kr, scrambled_chunks: [2-3 phrase pieces in mixed order], blank_sentence, blank_answer }\n" +
                "- `true_false_items`: 4 story O/X checks (include 1-2 false 'X' statements clearly contradicted by story): { statement_kr, statement_en, answer: 'O' or 'X' }\n" +
                "- `pattern_swaps`: 3-4 reusable patterns from story sentences for personalization: { base_en, base_kr, pattern_en (use ______ for the swap slot), pattern_kr (spoken Korean frame with ______), example_en, example_kr, swap_options: 4 simple concrete nouns from {dog, cat, bear, bird, star, sun, moon, cake, apple, flower, tree, boat, car, book, ball, hat, house, duck, lion, rainbow, dolphin, ship} as {word, meaning_kr} }\n" +
                "- `qa_items`: 3 simple story comprehension Q&A items: { question_en, question_kr, starter_en, sample_en }\n" +
                "- `mini_story_prompts`: 2 prompts to write a short personalized line: { prompt_kr, prompt_en, starter_en }"
            },
            {
              role: "user",
              content: JSON.stringify({
                title,
                level,
                learning_goal: learningGoal,
                sentences,
                vocab: vocab.slice(0, 30),
                chunks: chunks.slice(0, 20),
                translations: translations.slice(0, 40)
              })
            }
          ]
        })
      });
      if (resp.ok) {
        const data = await resp.json();
        const parsed = JSON.parse(data?.choices?.[0]?.message?.content || "{}");
        return normalizeAndCompleteWorksheets(parsed, ctx);
      }
    } catch (err) {
      console.warn("⚠️ [BADA Worksheet] LLM 생성 실패 ➔ 기본 학습지 생성:", err.message);
    }
  }

  return buildFallbackWorksheetsV2(ctx);
}

const SINGLE_WORD_HOMOPHONES = {
  ant: ["aunt"],
  aunt: ["ant"],
  ate: ["eight"],
  eight: ["ate"],
  be: ["bee"],
  bee: ["be"],
  blue: ["blew"],
  blew: ["blue"],
  buy: ["by", "bye"],
  by: ["buy", "bye"],
  bye: ["buy", "by"],
  dear: ["deer"],
  deer: ["dear"],
  eye: ["i"],
  i: ["eye"],
  flower: ["flour"],
  flour: ["flower"],
  for: ["four"],
  four: ["for"],
  hair: ["hare"],
  hare: ["hair"],
  hear: ["here"],
  here: ["hear"],
  hole: ["whole"],
  whole: ["hole"],
  hour: ["our"],
  our: ["hour"],
  knew: ["new"],
  new: ["knew"],
  know: ["no"],
  no: ["know"],
  knight: ["night"],
  night: ["knight"],
  meat: ["meet"],
  meet: ["meat"],
  one: ["won"],
  won: ["one"],
  pair: ["pear"],
  pear: ["pair"],
  peace: ["piece"],
  piece: ["peace"],
  plain: ["plane"],
  plane: ["plain"],
  read: ["red"],
  red: ["read"],
  right: ["write"],
  write: ["right"],
  road: ["rode"],
  rode: ["road"],
  sail: ["sale"],
  sale: ["sail"],
  sea: ["see"],
  see: ["sea"],
  son: ["sun"],
  sun: ["son"],
  stair: ["stare"],
  stare: ["stair"],
  steal: ["steel"],
  steel: ["steal"],
  tail: ["tale"],
  tale: ["tail"],
  to: ["too", "two"],
  too: ["to", "two"],
  two: ["to", "too"],
  wait: ["weight"],
  weight: ["wait"],
  way: ["weigh"],
  weigh: ["way"],
  weak: ["week"],
  week: ["weak"],
  wear: ["where"],
  where: ["wear"],
  weather: ["whether"],
  whether: ["weather"],
  wood: ["would"],
  would: ["wood"]
};

function computeLevenshteinRatio(a, b) {
  if (a === b) return 1;
  if (!a || !b) return 0;
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return Math.max(0, 1 - dp[m][n] / Math.max(m, n));
}

function parseAudioDataUrl(audioDataUrl) {
  const raw = String(audioDataUrl || "").trim();
  const match = /^data:([^;,\s]+)(?:;[^,]*)?,(.*)$/i.exec(raw);
  if (!match) {
    return { mimeType: "audio/webm", buffer: Buffer.alloc(0) };
  }
  const mimeType = match[1].toLowerCase();
  const b64 = match[2] || "";
  return {
    mimeType,
    buffer: Buffer.from(b64, "base64")
  };
}

function mimeToFilename(mimeType) {
  if (mimeType.includes("mp4") || mimeType.includes("m4a")) return "speech.mp4";
  if (mimeType.includes("ogg")) return "speech.ogg";
  if (mimeType.includes("wav")) return "speech.wav";
  return "speech.webm";
}

async function transcribeSingleWordWithOpenAI(audioBuf, mimeType, apiKey) {
  const filename = mimeToFilename(mimeType);
  const models = ["gpt-4o-mini-transcribe", "whisper-1"];

  for (const model of models) {
    try {
      const form = new FormData();
      form.append("file", new Blob([audioBuf], { type: mimeType || "audio/webm" }), filename);
      form.append("model", model);
      form.append("language", "en");
      // Strictly neutral prompt so silence or noise does not hallucinate the target word
      form.append("prompt", "Single English vocabulary word spoken aloud by a child.");

      const resp = await fetch("https://api.openai.com/v1/audio/transcriptions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`
        },
        body: form
      });

      if (!resp.ok) continue;
      const data = await resp.json();
      if (typeof data?.text === "string") {
        return data.text.trim();
      }
    } catch (_) {
      // Try next transcription model
    }
  }
  return "";
}

async function generatePopoPronunciationCoach({
  targetWord,
  heardText,
  phonicsLabel,
  mouthTipKr,
  apiKey
}) {
  const fallbackFeedback = heardText
    ? `방금 소리가 "${heardText}"처럼 들렸어요! "${targetWord}"의 ${phonicsLabel || "발음"} 포인트를 살려 한 번 더 말해보자!`
    : `소리가 조금 작거나 뭉개졌어요! "${targetWord}"를 천천히 또렷하게 한 번 더 말해보자!`;

  if (!apiKey) {
    return {
      feedbackKr: fallbackFeedback,
      tipKr: mouthTipKr || "입 모양을 크게 열고 끝소리까지 또렷하게 발음해 보세요."
    };
  }

  try {
    const resp = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.4,
        max_tokens: 180,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "당신은 한국 초등/중등 영어 학생을 응원하는 귀여운 물개 선생님 '포포(Popo)'입니다. " +
              "학생이 목표 영단어를 발음했을 때 AI 음성인식이 들은 단어를 바탕으로, 따뜻하고 구체적인 한국어 교정 1~2문장(feedbackKr)과 1문장 입모양 팁(tipKr)을 JSON으로 답하세요. " +
              "혼내지 말고 용기를 주며 한국인이 어려워하는 포인트를 정확히 짚어주세요."
          },
          {
            role: "user",
            content: JSON.stringify({
              targetWord,
              heardText: heardText || "(잘 들리지 않음)",
              phonicsLabel: phonicsLabel || "",
              mouthTipKr: mouthTipKr || ""
            })
          }
        ]
      })
    });

    if (!resp.ok) {
      return { feedbackKr: fallbackFeedback, tipKr: mouthTipKr || "" };
    }
    const json = await resp.json();
    const content = json?.choices?.[0]?.message?.content;
    if (!content) {
      return { feedbackKr: fallbackFeedback, tipKr: mouthTipKr || "" };
    }
    const parsed = JSON.parse(content);
    return {
      feedbackKr: String(parsed.feedbackKr || fallbackFeedback).trim(),
      tipKr: String(parsed.tipKr || mouthTipKr || "").trim()
    };
  } catch (_) {
    return {
      feedbackKr: fallbackFeedback,
      tipKr: mouthTipKr || "입 모양을 크게 열고 끝소리까지 또렷하게 발음해 보세요."
    };
  }
}

async function evaluateWordPronunciationWithAI({
  targetWord,
  phonicsLabel = "",
  mouthTipKr = "",
  audioDataUrl = "",
  attemptNumber = 1
}) {
  const cleanTarget = String(targetWord || "").trim();
  const normTarget = cleanTarget.toLowerCase().replace(/[^a-z]/g, "");
  const cleanAttempt = Math.max(1, Number(attemptNumber) || 1);
  const apiKey = String(process.env.OPENAI_API_KEY || "").trim();

  if (!cleanTarget) {
    throw new Error("평가할 목표 단어가 필요합니다.");
  }

  const { mimeType, buffer } = parseAudioDataUrl(audioDataUrl);

  // Guard tiny or empty audio before paying transcription API cost
  if (buffer.length <= 600) {
    if (cleanAttempt >= 3) {
      return {
        ok: true,
        passed: true,
        softPassed: true,
        heardText: "",
        confidence: 0.7,
        feedbackKr: "세 번 모두 열심히 도전했어요! 포포가 큰 박수를 보내며 다음 단어로 넘어가요!",
        tipKr: mouthTipKr || ""
      };
    }
    return {
      ok: true,
      passed: false,
      softPassed: false,
      heardText: "",
      confidence: 0,
      feedbackKr: "마이크에 소리가 너무 작거나 짧게 들어왔어요! 조금 더 크게 또렷이 말해보자!",
      tipKr: mouthTipKr || "녹음 버튼을 누르고 1초 뒤에 천천히 소리 내어 보세요."
    };
  }

  // Graceful fallback if OpenAI API key is absent (local dev without key)
  if (!apiKey) {
    return {
      ok: true,
      passed: true,
      softPassed: true,
      heardText: cleanTarget,
      confidence: 0.85,
      feedbackKr: `좋아요! "${cleanTarget}"를 입 밖으로 소리 내어 잘 연습했어요!`,
      tipKr: mouthTipKr || ""
    };
  }

  const heardText = await transcribeSingleWordWithOpenAI(buffer, mimeType, apiKey);
  const cleanHeard = heardText.toLowerCase().replace(/[^a-z\s]/g, " ").trim();
  const tokens = cleanHeard.split(/\s+/).filter(Boolean);

  const homophones = SINGLE_WORD_HOMOPHONES[normTarget] || [];
  let bestSimilarity = computeLevenshteinRatio(normTarget, cleanHeard.replace(/\s+/g, ""));
  let matched = false;

  if (tokens.includes(normTarget) || cleanHeard.replace(/\s+/g, "") === normTarget) {
    matched = true;
    bestSimilarity = 1;
  } else if (tokens.some((tok) => homophones.includes(tok))) {
    matched = true;
    bestSimilarity = Math.max(bestSimilarity, 0.96);
  } else {
    for (const tok of tokens) {
      const sim = computeLevenshteinRatio(normTarget, tok);
      if (sim > bestSimilarity) bestSimilarity = sim;
      if (sim >= 0.78) {
        matched = true;
        break;
      }
    }
  }

  if (matched) {
    return {
      ok: true,
      passed: true,
      softPassed: false,
      heardText,
      confidence: Number(bestSimilarity.toFixed(2)),
      feedbackKr: `와, 정확해요! "${cleanTarget}" 발음이 포포 귀에 아주 또렷하게 들렸어요!`,
      tipKr: ""
    };
  }

  if (cleanAttempt >= 3) {
    return {
      ok: true,
      passed: true,
      softPassed: true,
      heardText,
      confidence: Number(bestSimilarity.toFixed(2)),
      feedbackKr: "끝까지 포기하지 않고 여러 번 도전한 게 정말 대단해요! 다음 단어로 넘어가 볼까요?",
      tipKr: mouthTipKr || ""
    };
  }

  const coach = await generatePopoPronunciationCoach({
    targetWord: cleanTarget,
    heardText,
    phonicsLabel,
    mouthTipKr,
    apiKey
  });

  return {
    ok: true,
    passed: false,
    softPassed: false,
    heardText,
    confidence: Number(bestSimilarity.toFixed(2)),
    feedbackKr: coach.feedbackKr,
    tipKr: coach.tipKr || mouthTipKr || ""
  };
}

function buildDeterministicSongAnalysis({ rawLyrics = "", track = "junior" }) {
  const rawLines = String(rawLyrics || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let currentSection = "Verse 1";
  const lyricEntries = [];
  for (const raw of rawLines) {
    const secMatch = /^\[([^\]]+)\]$/.exec(raw);
    if (secMatch) {
      currentSection = secMatch[1].trim();
      continue;
    }
    lyricEntries.push({ section: currentSection, en: raw });
  }

  const allContentWords = [];
  for (const entry of lyricEntries) {
    const tokens = entry.en.split(/\s+/).map((w) => w.replace(/[^a-zA-Z']/g, "")).filter(Boolean);
    for (const t of tokens) {
      const low = t.toLowerCase();
      if (low.length >= 3 && !["the", "and", "for", "you", "all", "are", "our", "out", "with"].includes(low)) {
        allContentWords.push(t);
      }
    }
  }
  const uniqueContent = [...new Set(allContentWords)];
  const extraDistractors = ["snowflake", "winter", "smile", "bright", "music", "happy", "ribbon", "gift"];

  const lines = lyricEntries.map((item, idx) => {
    const tokens = item.en.split(/\s+/).map((w) => w.replace(/[^a-zA-Z']/g, "")).filter((w) => w.length >= 3);
    const blankWord = tokens[tokens.length - 1] || item.en.split(/\s+/)[0]?.replace(/[^a-zA-Z']/g, "") || "";
    const distractors = [...uniqueContent, ...extraDistractors]
      .filter((w) => w.toLowerCase() !== blankWord.toLowerCase())
      .slice(0, 2);

    return {
      index: idx,
      section: item.section,
      en: item.en,
      kr: translateSentenceToKorean(item.en),
      start_sec: null,
      end_sec: null,
      blank_word: blankWord,
      distractors: distractors.length >= 2 ? distractors : ["winter", "smile"]
    };
  });

  const vocab = [];
  const seenVocab = new Set();
  for (let i = 0; i < lines.length && vocab.length < 8; i += 1) {
    const tokens = lines[i].en.split(/\s+/).map((w) => w.replace(/[^a-zA-Z']/g, "")).filter(Boolean);
    for (const tok of tokens) {
      const low = tok.toLowerCase();
      if (low.length < 3 || seenVocab.has(low)) continue;
      if (["the", "and", "for", "you", "are", "with", "this", "that"].includes(low)) continue;
      seenVocab.add(low);
      const hit = lookupLexiconWithStemming(low);
      vocab.push({
        word: tok,
        meaning_kr: hit ? hit.kr : track === "junior" ? `${low} (노래 핵심어)` : `${low} (캐롤 주요 단어)`,
        phonetic: hit ? hit.phonetic : `/${low}/`,
        tip_kr: hit ? hit.tip : "리듬에 맞춰 큰 소리로 따라 불러 보아요!",
        line_index: i
      });
      if (vocab.length >= 8) break;
    }
  }

  return { lines, vocab };
}

async function analyzeSongLyricsWithLLM({ title = "", rawLyrics = "", track = "junior" }) {
  const fallback = buildDeterministicSongAnalysis({ rawLyrics, track });
  if (fallback.lines.length === 0) return fallback;

  const openaiKey = String(process.env.OPENAI_API_KEY || "").trim();
  if (!openaiKey) return fallback;

  try {
    const resp = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${openaiKey}`
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        temperature: 0.25,
        max_tokens: 3500,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You are a friendly English song & phonics curriculum designer for Korean kids (BADA English). " +
              "Analyze the given English song lyrics for " +
              (track === "senior" ? "upper-elementary learners (grades 4-6)" : "younger elementary learners (kindergarten - grade 3)") +
              ". Return ONLY valid JSON with:\n" +
              "1) `lines`: array matching EVERY lyric line in exact order (exclude `[Section]` markers from lines, put them in `section`), each object having `{ index (0-based), section (e.g. 'Chorus', 'Verse 1'), en (exact lyric line), kr (warm, natural Korean translation for kids ~해요/~보아요), blank_word (one clear singable target word from that line), distractors (array of 2 plausible but wrong English words) }`.\n" +
              "2) `vocab`: 6-8 key words or short expressions from the song: `{ word, meaning_kr (concise 1-4 word Korean), phonetic (IPA), tip_kr (friendly 1-sentence Korean singing/meaning tip), line_index (0-based index of the line where it appears) }`."
          },
          {
            role: "user",
            content: `Title: ${title}\nTrack: ${track}\nLyrics:\n${rawLyrics.trim()}`
          }
        ]
      })
    });

    if (!resp.ok) return fallback;
    const data = await resp.json();
    const parsed = JSON.parse(data?.choices?.[0]?.message?.content || "{}");
    const llmLines = Array.isArray(parsed.lines) ? parsed.lines : [];
    const mergedLines = fallback.lines.map((fbLine, idx) => {
      const m = llmLines.find((item) => Number(item?.index) === idx) || llmLines[idx];
      if (!m || !m.en) return fbLine;
      const dist = Array.isArray(m.distractors) ? m.distractors.map((d) => String(d || "").trim()).filter(Boolean) : [];
      return {
        index: idx,
        section: String(m.section || fbLine.section || "Verse"),
        en: String(m.en || fbLine.en).trim(),
        kr: String(m.kr || fbLine.kr).trim(),
        start_sec: null,
        end_sec: null,
        blank_word: String(m.blank_word || fbLine.blank_word || "").trim(),
        distractors: dist.length >= 2 ? dist.slice(0, 2) : fbLine.distractors
      };
    });

    const llmVocab = Array.isArray(parsed.vocab) ? parsed.vocab : [];
    const mergedVocab =
      llmVocab.length >= 3
        ? llmVocab.slice(0, 8).map((v) => ({
            word: String(v?.word || "").trim(),
            meaning_kr: String(v?.meaning_kr || "").trim(),
            phonetic: String(v?.phonetic || "").trim(),
            tip_kr: String(v?.tip_kr || "노래를 들으며 함께 따라 해 보아요!").trim(),
            line_index: Number.isFinite(Number(v?.line_index)) ? Number(v.line_index) : 0
          })).filter((v) => v.word)
        : fallback.vocab;

    return {
      lines: mergedLines,
      vocab: mergedVocab.length > 0 ? mergedVocab : fallback.vocab
    };
  } catch (err) {
    console.warn("⚠️ [BADA Song AI] 가사 분석 fallback:", err.message);
    return fallback;
  }
}

const GRAMMAR_BE_WORDS = new Set(["am", "is", "are", "was", "were"]);
const GRAMMAR_AUX_WORDS = new Set(["can", "will", "could", "would", "should", "may", "must", "do", "does", "did"]);
const GRAMMAR_DET_WORDS = new Set(["a", "an", "the", "my", "your", "his", "her", "our", "their", "its", "this", "that", "these", "those", "some", "many"]);
const GRAMMAR_PRON_WORDS = new Set(["i", "you", "he", "she", "it", "we", "they", "me", "him", "her", "us", "them"]);
const GRAMMAR_PREP_WORDS = new Set(["in", "on", "at", "to", "for", "from", "into", "out", "across", "through", "over", "under", "by", "with", "of", "near", "behind", "between", "above"]);
const GRAMMAR_CONJ_WORDS = new Set(["and", "but", "or", "so", "because", "when", "while", "if", "where"]);
const GRAMMAR_ADV_WORDS = new Set(["fast", "slowly", "quickly", "happily", "brightly", "together", "always", "often", "very", "here", "there", "tonight", "today", "now", "high"]);
const GRAMMAR_LINKING_VERBS = new Set(["am", "is", "are", "was", "were", "feel", "feels", "felt", "look", "looks", "looked", "sound", "sounds", "become", "becomes", "seem", "seems"]);

function buildDeterministicBookGrammar(book = {}) {
  const fullText = String(book.full_text || "").trim();
  const sentencesRaw = splitTextIntoSentences(fullText).slice(0, 10);
  const existingTrans = Array.isArray(book.sentence_translations) ? book.sentence_translations : [];

  const sentences = sentencesRaw.map((sentText, sIdx) => {
    const rawWords = sentText.split(/\s+/).filter(Boolean);
    const transHit =
      existingTrans.find((t) => String(t?.en || "").trim().toLowerCase() === sentText.toLowerCase()) ||
      existingTrans[sIdx];
    const kr = String(transHit?.kr || translateSentenceToKorean(sentText)).trim();

    const tokens = [];
    const modifierSpans = [];
    let verbSeen = false;
    let modGroupId = 0;

    for (let i = 0; i < rawWords.length; i += 1) {
      const displayWord = rawWords[i];
      const low = displayWord.replace(/[^a-zA-Z'-]/g, "").toLowerCase();
      const lex = lookupLexiconWithStemming(low);
      let pos = "noun";
      if (GRAMMAR_BE_WORDS.has(low)) pos = "verb_be";
      else if (GRAMMAR_AUX_WORDS.has(low)) pos = "aux";
      else if (GRAMMAR_PREP_WORDS.has(low)) pos = "prep";
      else if (GRAMMAR_CONJ_WORDS.has(low)) pos = "conj";
      else if (GRAMMAR_DET_WORDS.has(low)) pos = "det";
      else if (GRAMMAR_PRON_WORDS.has(low)) pos = "pron";
      else if (GRAMMAR_ADV_WORDS.has(low) || low.endsWith("ly")) pos = "adv";
      else if (lex && lex.pos && lex.pos.includes("형용사")) pos = "adj";
      else if (lex && lex.pos && lex.pos.includes("동사")) pos = "verb_action";
      else if (!verbSeen && i > 0 && /(s|ed|ing)$/.test(low) && !["grass", "class", "dress"].includes(low)) {
        pos = "verb_action";
      }

      if (pos === "verb_be" || pos === "verb_action") {
        verbSeen = true;
      }

      tokens.push({
        word: displayWord,
        pos,
        role: "M",
        mod_group: null
      });
    }

    // Identify prepositional modifier spans (prep + det/adj* + noun/pron)
    let cursor = 0;
    while (cursor < tokens.length) {
      const tok = tokens[cursor];
      if (tok.pos === "prep" && cursor + 1 < tokens.length) {
        const startIdx = cursor;
        let endIdx = cursor + 1;
        while (endIdx + 1 < tokens.length) {
          const nextPos = tokens[endIdx].pos;
          if (nextPos === "noun" || nextPos === "pron") break;
          if (nextPos === "det" || nextPos === "adj") {
            endIdx += 1;
          } else {
            break;
          }
        }
        const spanId = modGroupId;
        modGroupId += 1;
        for (let k = startIdx; k <= endIdx; k += 1) {
          tokens[k].mod_group = spanId;
          tokens[k].role = "M";
        }
        modifierSpans.push({
          start_idx: startIdx,
          end_idx: endIdx,
          text: tokens.slice(startIdx, endIdx + 1).map((t) => t.word).join(" "),
          kind: "전치사 꾸밈말"
        });
        cursor = endIdx + 1;
        continue;
      }
      cursor += 1;
    }

    // Assign sentence roles S / V / O / C / M on non-modifier tokens
    let seenMainVerb = false;
    let mainVerbWord = "";
    let mainVerbIdx = -1;
    for (let i = 0; i < tokens.length; i += 1) {
      const t = tokens[i];
      if (t.mod_group !== null || t.pos === "adv" || t.pos === "conj") {
        t.role = "M";
        continue;
      }
      if (!seenMainVerb) {
        if (t.pos === "verb_be" || t.pos === "verb_action") {
          t.role = "V";
          seenMainVerb = true;
          mainVerbIdx = i;
          mainVerbWord = t.word.replace(/[^a-zA-Z]/g, "").toLowerCase();
        } else if (t.pos === "aux") {
          t.role = "V";
        } else {
          t.role = "S";
        }
      } else {
        if (GRAMMAR_LINKING_VERBS.has(mainVerbWord) && (t.pos === "adj" || t.pos === "noun" || t.pos === "det")) {
          t.role = "C";
        } else {
          t.role = "O";
        }
      }
    }

    const hasObj = tokens.some((t) => t.role === "O");
    const hasComp = tokens.some((t) => t.role === "C");
    const pattern = hasObj ? "3형식" : hasComp ? "2형식" : "1형식";

    // Build simple question transformation
    let questionEn = sentText;
    let helper = "do";
    const bareWords = rawWords.map((w, idx) => (idx === rawWords.length - 1 ? w.replace(/[.!?]+$/, "") : w));
    if (mainVerbIdx >= 0 && tokens[mainVerbIdx]?.pos === "verb_be") {
      helper = mainVerbWord;
      const vWord = bareWords[mainVerbIdx];
      const rest = bareWords.filter((_, idx) => idx !== mainVerbIdx);
      if (rest[0] && rest[0].toLowerCase() !== "i") {
        rest[0] = rest[0].charAt(0).toLowerCase() + rest[0].slice(1);
      }
      const capV = vWord.charAt(0).toUpperCase() + vWord.slice(1);
      questionEn = `${capV} ${rest.join(" ")}?`;
    } else if (mainVerbIdx >= 0) {
      const subjTokens = tokens.slice(0, mainVerbIdx).filter((t) => t.role === "S");
      const firstSubjLow = (subjTokens[0]?.word || "").replace(/[^a-zA-Z]/g, "").toLowerCase();
      const usesDoes =
        mainVerbWord.endsWith("s") && !["they", "we", "you", "i"].includes(firstSubjLow);
      helper = usesDoes ? "does" : "do";
      const baseVerb = usesDoes && mainVerbWord.endsWith("es") && /(ches|shes|xes|sses|goes)$/.test(mainVerbWord)
        ? bareWords[mainVerbIdx].slice(0, -2)
        : usesDoes && mainVerbWord.endsWith("s")
          ? bareWords[mainVerbIdx].slice(0, -1)
          : bareWords[mainVerbIdx];
      const rebuilt = bareWords.map((w, idx) => {
        if (idx === 0 && w.toLowerCase() !== "i") return w.charAt(0).toLowerCase() + w.slice(1);
        if (idx === mainVerbIdx) return baseVerb;
        return w;
      });
      questionEn = `${helper === "does" ? "Does" : "Do"} ${rebuilt.join(" ")}?`;
    }

    const posTags = [...new Set(tokens.map((t) => t.pos))];
    return {
      index: sIdx,
      en: sentText,
      kr,
      pattern,
      grammar_points: [pattern, ...(modifierSpans.length > 0 ? ["수식어"] : []), ...posTags.slice(0, 3)],
      tokens,
      modifier_spans: modifierSpans,
      question_transform: {
        question_en: questionEn,
        helper
      }
    };
  });

  return {
    version: 1,
    analyzed_at: new Date().toISOString(),
    sentences
  };
}

async function analyzeBookGrammarWithLLM(book = {}) {
  const fallback = buildDeterministicBookGrammar(book);
  if (!fallback.sentences.length) return fallback;

  const openaiKey = String(process.env.OPENAI_API_KEY || "").trim();
  if (!openaiKey) return fallback;

  try {
    const resp = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${openaiKey}`
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        temperature: 0.15,
        max_tokens: 3500,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You are an English elementary grammar analyzer for BADA English. " +
              "For each sentence, inspect its EXACT space-separated word tokens in order (`0..N-1`) and return JSON: " +
              "{ \"sentences\": [ { \"index\": 0, \"pattern\": \"1형식\"|\"2형식\"|\"3형식\"|\"4형식\"|\"5형식\", " +
              "\"grammar_points\": [\"주어+동사\", \"전치사\", ...], " +
              "\"tokens\": [ { \"word\": \"exact token\", \"pos\": \"noun\"|\"verb_be\"|\"verb_action\"|\"adj\"|\"adv\"|\"prep\"|\"det\"|\"pron\"|\"conj\"|\"aux\", \"role\": \"S\"|\"V\"|\"O\"|\"C\"|\"M\", \"mod_group\": null|0|1 } ], " +
              "\"modifier_spans\": [ { \"start_idx\": 4, \"end_idx\": 7, \"text\": \"on the sandy floor\", \"kind\": \"전치사 꾸밈말\" } ], " +
              "\"question_transform\": { \"question_en\": \"Is ...?\" or \"Does ...?\", \"helper\": \"be\"|\"do\"|\"does\"|\"did\" } } ] }. " +
              "Every token array MUST preserve the exact number and spelling of tokens in the sentence."
          },
          {
            role: "user",
            content: JSON.stringify({
              title: book.title || "",
              level: book.level || "Level 2",
              sentences: fallback.sentences.map((s) => ({
                index: s.index,
                en: s.en,
                tokens: s.tokens.map((t) => t.word)
              }))
            })
          }
        ]
      })
    });

    if (!resp.ok) return fallback;
    const data = await resp.json();
    const parsed = JSON.parse(data?.choices?.[0]?.message?.content || "{}");
    const llmSents = Array.isArray(parsed.sentences) ? parsed.sentences : [];

    const merged = fallback.sentences.map((fbS, idx) => {
      const m = llmSents.find((item) => Number(item?.index) === idx) || llmSents[idx];
      if (!m || !Array.isArray(m.tokens) || m.tokens.length !== fbS.tokens.length) {
        return fbS;
      }
      const cleanTokens = fbS.tokens.map((fbTok, ti) => {
        const lt = m.tokens[ti] || {};
        return {
          word: fbTok.word,
          pos: String(lt.pos || fbTok.pos),
          role: String(lt.role || fbTok.role),
          mod_group: lt.mod_group === null || lt.mod_group === undefined ? null : Number(lt.mod_group)
        };
      });
      const cleanSpans = Array.isArray(m.modifier_spans)
        ? m.modifier_spans
            .filter((sp) => Number.isFinite(Number(sp?.start_idx)) && Number.isFinite(Number(sp?.end_idx)))
            .map((sp) => ({
              start_idx: Number(sp.start_idx),
              end_idx: Number(sp.end_idx),
              text: String(sp.text || ""),
              kind: String(sp.kind || "전치사 꾸밈말")
            }))
        : fbS.modifier_spans;

      return {
        ...fbS,
        pattern: String(m.pattern || fbS.pattern),
        grammar_points: Array.isArray(m.grammar_points) && m.grammar_points.length ? m.grammar_points.map(String) : fbS.grammar_points,
        tokens: cleanTokens,
        modifier_spans: cleanSpans,
        question_transform:
          m.question_transform && m.question_transform.question_en
            ? {
                question_en: String(m.question_transform.question_en),
                helper: String(m.question_transform.helper || fbS.question_transform.helper)
              }
            : fbS.question_transform
      };
    });

    return {
      version: 1,
      analyzed_at: new Date().toISOString(),
      sentences: merged
    };
  } catch (err) {
    console.warn("⚠️ [BADA Grammar AI] 원서 문법 분석 fallback:", err.message);
    return fallback;
  }
}

module.exports = {
  splitTextIntoSentences,
  splitSentencesIntoPages,
  resolveLevelIllustrationPlan,
  planBookPagesWithLLM,
  analyzeTextWithLLM,
  analyzeTextWithLLMAsync,
  analyzeSongLyricsWithLLM,
  analyzeBookGrammarWithLLM,
  generatePageIllustrationsWithLLM,
  regenerateSinglePageIllustrationWithLLM,
  analyzePronunciationWithLLM,
  generateParentFeedbackMessage,
  generateBookWorksheetsWithLLM,
  evaluatePopoSpeech,
  evaluateWordPronunciationWithAI,
  generateTeacherQuestions
};

