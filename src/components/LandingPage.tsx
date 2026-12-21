import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  Compass,
  FileText,
  GraduationCap,
  Headphones,
  Home,
  MessageSquareText,
  Mic,
  Volume2,
  Waves
} from "lucide-react";
import { BadaBrandLogo, BadaHighlightPhrase } from "./BadaBrandLogo";

interface LandingPageProps {
  onStartLogin: (
    view?: "login" | "register" | "academy_apply",
    loginTab?: "email" | "student_pin"
  ) => void;
  onOpenVocabGrading: () => void;
}

type CurriculumTabId = "phonics" | "storybook" | "vocab" | "report";

interface CurriculumTabItem {
  id: CurriculumTabId;
  step: string;
  label: string;
  title: string;
  description: string;
  points: string[];
}

const CURRICULUM_TABS: CurriculumTabItem[] = [
  {
    id: "phonics",
    step: "STEP 01",
    label: "알파벳 · 파닉스",
    title: "소리와 글자의 원리를 놀이처럼 익힙니다",
    description:
      "처음 영어를 시작하는 아이도 획순을 따라 쓰고 음가를 귀로 구분하며 자연스럽게 읽기의 출발선에 섭니다.",
    points: [
      "대소문자 획순 안내와 A-Z 순서 익히기",
      "파닉스 음가 합성과 고빈도 사이트워드 반복",
      "원서 진도와 연동되는 단계별 확인 활동"
    ]
  },
  {
    id: "storybook",
    step: "STEP 02",
    label: "4주 원서 읽기",
    title: "한 권의 원서를 4주 동안 깊이 있게 완성합니다",
    description:
      "듣기, 따라 말하기, 의미 확인, 스스로 읽기까지 4주 순환 흐름으로 문장 이해력과 낭독 자신감을 키웁니다.",
    points: [
      "주차별로 깊어지는 원서 읽기 및 미니 퀴즈",
      "따라 말하기 시점 안내와 음성 녹음 피드백",
      "레벨이 올라갈수록 진짜 원서 감성의 지면 구성"
    ]
  },
  {
    id: "vocab",
    step: "STEP 03",
    label: "영단어 · 문법",
    title: "단어와 문법이 원서 문장 속에서 연결됩니다",
    description:
      "초등부터 중등까지 단계별 어휘를 소리로 익히고, 오프라인 종이 시험과 채점 도구까지 한 번에 운영합니다.",
    points: [
      "초등·중등 어휘 및 필수 변화형·기초 어휘 지원",
      "맞춤 인쇄용 단어 테스트지·학습지 자동 구성",
      "로그인 없이 바로 쓰는 오프라인 단어 채점 화면"
    ]
  },
  {
    id: "report",
    step: "STEP 04",
    label: "주간 · 월간 리포트",
    title: "선생님과 학부모가 한눈에 학습 흐름을 확인합니다",
    description:
      "일자별 학습 기록, 음성 녹음, 보강이 필요한 영역을 깔끔하게 정리해 가정과 학원이 같은 방향으로 지도합니다.",
    points: [
      "출석과 세션별 진척도를 요약한 주간·월간 리포트",
      "학부모 공유 링크로 모바일에서 간편 확인",
      "학생별 현재 단계에 맞는 맞춤 학습지 묶음 관리"
    ]
  }
];

const BRAND_PILLARS = [
  {
    number: "01.",
    emphasis: "바르게",
    emphasisChar: ["바"],
    icon: Compass,
    title: "체계적인 단계별 레벨 커리큘럼",
    body: "알파벳과 파닉스부터 원서 읽기, 문법까지 아이의 현재 수준에 맞춰 빈틈없이 이어집니다."
  },
  {
    number: "02.",
    emphasis: "다지는",
    emphasisChar: ["다"],
    icon: Waves,
    title: "듣고 따라 말하는 반복 습관 형성",
    body: "원어민 음성을 듣고 따라 읽는 4주 순환 학습으로 자연스럽게 귀와 입이 트입니다."
  },
  {
    number: "03.",
    emphasis: "기초",
    emphasisChar: [],
    icon: BookOpen,
    title: "단어에서 문장, 스스로 읽는 힘",
    body: "단어와 사이트워드가 원서 문장 속에서 연결되어 스스로 이해하고 읽는 문해력을 키웁니다."
  }
];

const CurriculumVisual: React.FC<{ activeId: CurriculumTabId }> = ({ activeId }) => {
  if (activeId === "phonics") {
    return (
      <div className="rounded-2xl bg-[#fdfaf2] border border-[#e5dcc9] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[#0284c7] tracking-wide">
            PHONICS · ALPHABET
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e0f2fe] px-3 py-1 text-xs font-semibold text-[#0284c7]">
            <Volume2 className="w-3.5 h-3.5" />
            소리 듣기
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3.5">
          <div className="rounded-xl bg-white border border-[#e5dcc9] p-4 flex flex-col items-center justify-center min-h-[126px]">
            <span
              className="text-5xl font-bold text-[#0f172a] leading-none"
              style={{ fontFamily: "'Andika', 'Nunito', sans-serif" }}
            >
              A <span className="text-[#0284c7]">a</span>
            </span>
            <div className="mt-3 w-full border-t border-dashed border-[#d8ceb8] pt-2 text-center text-xs font-medium text-slate-500">
              획순 따라 쓰기
            </div>
          </div>
          <div className="rounded-xl bg-white border border-[#e5dcc9] p-4 flex flex-col justify-between min-h-[126px]">
            <div className="flex items-center gap-1.5">
              <span className="px-2 py-1 rounded-lg bg-[#f0f9ff] border border-[#bae6fd] text-sm font-bold text-[#0284c7]">
                p
              </span>
              <span className="text-xs text-slate-400">+</span>
              <span className="px-2 py-1 rounded-lg bg-[#fdfaf2] border border-[#e5dcc9] text-sm font-bold text-slate-700">
                i
              </span>
              <span className="text-xs text-slate-400">+</span>
              <span className="px-2 py-1 rounded-lg bg-[#fdfaf2] border border-[#e5dcc9] text-sm font-bold text-slate-700">
                g
              </span>
            </div>
            <div>
              <p className="text-lg font-extrabold text-[#0f172a]">pig</p>
              <p className="text-xs text-slate-500">음가 합성으로 읽기</p>
            </div>
          </div>
        </div>
        <div className="rounded-xl bg-white border border-[#e5dcc9] px-4 py-3 flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-600">오늘의 사이트워드</span>
          <div className="flex items-center gap-2">
            {["the", "and", "see"].map((word) => (
              <span
                key={word}
                className="px-2.5 py-1 rounded-full bg-[#f0f9ff] border border-[#bae6fd] text-xs font-bold text-[#0f172a]"
              >
                {word}
              </span>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (activeId === "storybook") {
    const weeks = [
      { label: "1주차", text: "듣고 이해하기", icon: Headphones, active: false },
      { label: "2주차", text: "따라 말하기", icon: Mic, active: true },
      { label: "3주차", text: "문장 확인하기", icon: MessageSquareText, active: false },
      { label: "4주차", text: "스스로 낭독", icon: BookOpen, active: false }
    ];
    return (
      <div className="rounded-2xl bg-[#fdfaf2] border border-[#e5dcc9] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[#0284c7] tracking-wide">
            4-WEEK READING LOOP
          </span>
          <span className="text-xs font-semibold text-slate-500">원서 한 권 완성</span>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {weeks.map((week) => {
            const Icon = week.icon;
            return (
              <div
                key={week.label}
                className={`rounded-xl border px-3.5 py-3 flex items-center gap-3 ${week.active
                  ? "bg-[#f0f9ff] border-[#7dd3fc] text-[#0f172a]"
                  : "bg-white border-[#e5dcc9] text-slate-600"
                  }`}
              >
                <span
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${week.active ? "bg-[#0284c7] text-white" : "bg-[#fdfaf2] text-[#0284c7]"
                    }`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-[#0284c7]">{week.label}</p>
                  <p className="text-xs font-semibold truncate">{week.text}</p>
                </div>
              </div>
            );
          })}
        </div>
        <div className="rounded-xl bg-white border border-[#e5dcc9] p-4 space-y-2.5">
          <p className="text-sm text-[#0f172a] leading-relaxed font-serif">
            &ldquo;The little wave rose gently toward the bright morning sky.&rdquo;
          </p>
          <div className="flex items-center justify-between pt-2 border-t border-[#f0eadc]">
            <span className="text-xs text-slate-500">문장 뜻 확인 · 따라 읽기 안내</span>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2b6960]">
              <span className="w-2 h-2 rounded-full bg-[#2b6960]" />
              준비됨
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (activeId === "vocab") {
    const words = [
      { en: "anchor", ko: "닻", done: true },
      { en: "breeze", ko: "산들바람", done: true },
      { en: "harbor", ko: "항구", done: false }
    ];
    return (
      <div className="rounded-2xl bg-[#fdfaf2] border border-[#e5dcc9] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[#0284c7] tracking-wide">
            VOCAB · GRAMMAR
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#e5dcc9] px-3 py-1 text-xs font-semibold text-slate-600">
            <FileText className="w-3.5 h-3.5 text-[#0284c7]" />
            인쇄 학습지 연동
          </span>
        </div>
        <div className="space-y-2.5">
          {words.map((item) => (
            <div
              key={item.en}
              className="rounded-xl bg-white border border-[#e5dcc9] px-4 py-3 flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 rounded-full bg-[#f0f9ff] border border-[#bae6fd] flex items-center justify-center text-[#0284c7]">
                  <Volume2 className="w-3.5 h-3.5" />
                </span>
                <span className="text-sm font-bold text-[#0f172a]">{item.en}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs font-medium text-slate-600">{item.ko}</span>
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center ${item.done
                    ? "bg-[#e6f2ef] text-[#2b6960]"
                    : "border border-[#d8ceb8] bg-[#fdfaf2]"
                    }`}
                >
                  {item.done && <Check className="w-3 h-3" strokeWidth={3} />}
                </span>
              </div>
            </div>
          ))}
        </div>
        <div className="rounded-xl bg-[#f0f9ff] border border-[#bae6fd] px-4 py-2.5 text-xs font-medium text-slate-700">
          종이 시험지 양면 출력과 오프라인 음성 채점 화면을 함께 제공합니다.
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-[#fdfaf2] border border-[#e5dcc9] p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-[#0284c7] tracking-wide">
          WEEKLY REPORT
        </span>
        <span className="text-xs font-semibold text-[#2b6960]">학부모 공유 가능</span>
      </div>
      <div className="rounded-xl bg-white border border-[#e5dcc9] p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-bold text-[#0f172a]">이번 주 학습 요약</p>
            <p className="text-xs text-slate-500 mt-0.5">출석 5일 · 원서 2주차 완료</p>
          </div>
          <span className="text-lg font-extrabold text-[#0284c7]">86%</span>
        </div>
        <div className="space-y-2.5">
          {[
            { label: "원서 읽기", pct: 90 },
            { label: "영단어 학습", pct: 84 },
            { label: "파닉스 · 문법", pct: 82 }
          ].map((row) => (
            <div key={row.label} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="font-medium text-slate-600">{row.label}</span>
                <span className="font-bold text-[#0f172a]">{row.pct}%</span>
              </div>
              <div className="h-2 rounded-full bg-[#eef2f6] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#0284c7]"
                  style={{ width: `${row.pct}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="rounded-xl bg-white border border-[#e5dcc9] px-4 py-3 flex items-center justify-between text-xs">
        <span className="font-medium text-slate-600">모바일 공유 링크</span>
        <span className="font-bold text-[#0284c7]">간편 열람 지원</span>
      </div>
    </div>
  );
};

export const LandingPage: React.FC<LandingPageProps> = ({
  onStartLogin,
  onOpenVocabGrading
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const [activeTab, setActiveTab] = useState<CurriculumTabId>("phonics");

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const targets = Array.from(root.querySelectorAll<HTMLElement>("[data-reveal]"));
    if (targets.length === 0) return;

    if (typeof IntersectionObserver === "undefined") {
      targets.forEach((el) => el.classList.add("reveal-visible"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("reveal-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.14, rootMargin: "0px 0px -40px 0px" }
    );

    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const currentTab =
    CURRICULUM_TABS.find((t) => t.id === activeTab) || CURRICULUM_TABS[0];

  return (
    <div ref={rootRef} className="min-h-screen bg-[#fdfaf2] text-[#0f172a]">
      {/* 1. Sticky GNB */}
      <header
        className={`sticky top-0 z-40 transition-all duration-300 ${scrolled
          ? "bg-white/95 backdrop-blur-md border-b border-[#e8e0cf] shadow-[0_4px_20px_-10px_rgba(15,23,42,0.08)]"
          : "bg-[#fdfaf2]/90 backdrop-blur-sm border-b border-transparent"
          }`}
      >
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-[74px] flex items-center justify-between gap-4">
          <BadaBrandLogo
            size="md"
            showTagline
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          />

          <nav className="flex items-center gap-2 sm:gap-6">
            <a
              href="#curriculum"
              className="hidden sm:inline-flex text-sm font-semibold text-slate-600 hover:text-[#0284c7] transition-colors"
            >
              커리큘럼
            </a>
            <a
              href="#guide"
              className="hidden sm:inline-flex text-sm font-semibold text-slate-600 hover:text-[#0284c7] transition-colors"
            >
              이용안내
            </a>
            <button
              type="button"
              onClick={onOpenVocabGrading}
              className="hidden md:inline-flex text-sm font-semibold text-slate-500 hover:text-[#0284c7] transition-colors cursor-pointer"
            >
              단어 채점
            </button>
            <button
              type="button"
              onClick={() => onStartLogin("login")}
              className="rounded-full bg-[#0284c7] hover:bg-[#0369a1] text-white px-5 py-2.5 text-sm font-bold transition-all duration-200 hover:-translate-y-0.5 shadow-[0_6px_16px_-8px_rgba(2,132,199,0.55)] cursor-pointer"
            >
              로그인
            </button>
          </nav>
        </div>
      </header>

      <main>
        {/* 2. Hero Section */}
        <section className="relative overflow-hidden bg-[#fdfaf2] pt-10 pb-20 sm:pt-16 sm:pb-24 lg:pt-20 lg:pb-28">
          <div className="max-w-6xl mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            {/* Left Copy */}
            <div className="lg:col-span-7 space-y-6">
              <div className="landing-fade-up">
                <span className="inline-flex items-center rounded-full bg-white border border-[#bae6fd] px-4 py-2 text-[13px] sm:text-sm font-semibold text-slate-700 shadow-[0_4px_14px_-8px_rgba(2,132,199,0.2)]">
                  <BadaHighlightPhrase text="바른 기초로 다지는 영어" underline />
                </span>
              </div>

              <h1 className="landing-fade-up landing-delay-1 text-[34px] sm:text-[46px] lg:text-[52px] font-extrabold tracking-[-0.03em] leading-[1.22] text-[#0f172a]">
                작은 물방울이 모여
                <br />
                넓은{" "}
                <span className="relative inline-block text-[#0284c7]">
                  영어 바다
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 180 12"
                    fill="none"
                    className="absolute -bottom-1 left-0 w-full h-[9px] text-[#7dd3fc] pointer-events-none"
                    preserveAspectRatio="none"
                  >
                    <path
                      d="M2 8C24 2 46 2 68 7C90 12 112 2 134 6C150 9 164 8 178 4"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
                가 됩니다
              </h1>

              <p className="landing-fade-up landing-delay-2 text-base sm:text-lg text-slate-600 leading-[1.7] max-w-[460px]">
                기초 파닉스부터 스스로 읽고 말하는
                <br className="hidden sm:inline" /> 단계별 영어 학습, 바다영어
              </p>

              <div className="landing-fade-up landing-delay-3 flex flex-wrap items-center gap-3.5 pt-2">
                <button
                  type="button"
                  onClick={() => onStartLogin("login")}
                  className="rounded-full bg-[#0284c7] hover:bg-[#0369a1] text-white px-7 py-3.5 text-[15px] font-bold inline-flex items-center gap-2 shadow-[0_12px_26px_-10px_rgba(2,132,199,0.55)] hover:-translate-y-0.5 transition-all duration-200 cursor-pointer"
                >
                  학습 시작하기
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href="#curriculum"
                  className="rounded-full bg-white hover:bg-[#f0f9ff] text-slate-700 hover:text-[#0284c7] border border-[#d8ceb8] hover:border-[#7dd3fc] px-7 py-3.5 text-[15px] font-semibold inline-flex items-center gap-2 hover:-translate-y-0.5 transition-all duration-200"
                >
                  커리큘럼 보기
                </a>
              </div>
            </div>

            {/* Right Clean Visual Stage */}
            <div className="lg:col-span-5 landing-fade-up landing-delay-2">
              <div className="relative max-w-[340px] sm:max-w-[400px] mx-auto aspect-square flex items-center justify-center">
                {/* Outer breathing halo */}
                <div
                  aria-hidden="true"
                  className="absolute w-[90%] h-[90%] rounded-full bg-[#e8f5fc] border border-[#cde8f8] landing-halo-breathe"
                />

                {/* Inner horizon circle */}
                <div className="relative w-[80%] h-[80%] rounded-full bg-[#f0f9ff] border-[5px] border-white shadow-[0_22px_50px_-18px_rgba(2,132,199,0.24)] overflow-hidden flex items-center justify-center">
                  {/* Minimal rising water droplets above Popo */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 120 40"
                    fill="none"
                    className="absolute top-[11%] left-1/2 -translate-x-1/2 w-[42%] z-20 pointer-events-none"
                  >
                    <circle
                      cx="32"
                      cy="26"
                      r="5"
                      fill="#7dd3fc"
                      className="landing-droplet-1"
                    />
                    <circle
                      cx="60"
                      cy="12"
                      r="7"
                      fill="#0284c7"
                      className="landing-droplet-2"
                    />
                    <circle
                      cx="88"
                      cy="24"
                      r="4.2"
                      fill="#f29cb0"
                      className="landing-droplet-3"
                    />
                  </svg>

                  {/* Popo Mascot */}
                  <img
                    src="/assets/popo-3d.jpg"
                    alt="바다영어 마스코트 포포"
                    className="relative z-10 w-[68%] h-[68%] -mt-3 rounded-full object-cover border-[4px] border-white shadow-[0_14px_30px_-12px_rgba(15,23,42,0.2)] landing-popo-float"
                  />

                  {/* Back calm wave */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[34%] z-20 pointer-events-none overflow-hidden"
                  >
                    <svg
                      viewBox="0 0 800 120"
                      preserveAspectRatio="none"
                      className="w-[200%] h-full landing-wave-drift-slow"
                    >
                      <path
                        d="M0 44 C100 18, 200 70, 300 44 C400 18, 500 70, 600 44 C700 18, 760 58, 800 44 L800 120 L0 120 Z"
                        fill="#bae6fd"
                        fillOpacity="0.62"
                      />
                    </svg>
                  </div>

                  {/* Front calm wave */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[26%] z-30 pointer-events-none overflow-hidden"
                  >
                    <svg
                      viewBox="0 0 800 100"
                      preserveAspectRatio="none"
                      className="w-[200%] h-full landing-wave-drift"
                    >
                      <path
                        d="M0 40 C100 68, 200 16, 300 40 C400 68, 500 16, 600 40 C700 68, 760 22, 800 40 L800 100 L0 100 Z"
                        fill="#e0f2fe"
                        fillOpacity="0.92"
                      />
                    </svg>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Brand Meaning Connection Section (3 Columns) */}
        <section id="brand" className="bg-white border-y border-[#eee7d8] py-20 sm:py-24">
          <div className="max-w-6xl mx-auto px-5 sm:px-8">
            <div className="text-center max-w-2xl mx-auto space-y-3 reveal-on-scroll" data-reveal>
              <p className="text-sm font-semibold text-slate-500">
                <BadaHighlightPhrase text="바른 기초로 다지는 영어" />
              </p>
              <h2 className="text-[26px] sm:text-[34px] font-extrabold tracking-[-0.025em] text-[#0f172a]">
                바다영어는 이렇게 다집니다
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-12">
              {BRAND_PILLARS.map((pillar, index) => {
                const Icon = pillar.icon;
                const delayClass =
                  index === 0
                    ? "reveal-delay-1"
                    : index === 1
                      ? "reveal-delay-2"
                      : "reveal-delay-3";
                return (
                  <article
                    key={pillar.number}
                    data-reveal
                    className={`reveal-on-scroll ${delayClass} rounded-[22px] bg-[#fdfaf2] border border-[#e9e1d0] p-7 sm:p-8 hover:bg-white hover:border-[#bae6fd] hover:-translate-y-1 hover:shadow-[0_18px_34px_-18px_rgba(15,23,42,0.14)] transition-all duration-300`}
                  >
                    <div className="flex items-center justify-between mb-6">
                      <span className="w-12 h-12 rounded-2xl bg-[#e0f2fe] text-[#0284c7] flex items-center justify-center">
                        <Icon className="w-6 h-6" strokeWidth={1.9} />
                      </span>
                      <span className="text-sm font-bold text-[#0f172a] inline-flex items-baseline gap-1">
                        <span className="text-[#0284c7]">{pillar.number}</span>
                        {pillar.emphasisChar.length > 0 ? (
                          <BadaHighlightPhrase
                            text={pillar.emphasis}
                            emphasisChars={pillar.emphasisChar}
                          />
                        ) : (
                          <span>{pillar.emphasis}</span>
                        )}
                      </span>
                    </div>

                    <h3 className="text-[19px] font-bold tracking-[-0.015em] text-[#0f172a]">
                      {pillar.title}
                    </h3>
                    <p className="mt-3 text-[15px] text-slate-600 leading-[1.68]">
                      {pillar.body}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. Interactive Curriculum Preview */}
        <section id="curriculum" className="bg-[#fdfaf2] py-20 sm:py-24 scroll-mt-16">
          <div className="max-w-6xl mx-auto px-5 sm:px-8">
            <div className="text-center max-w-2xl mx-auto space-y-3 reveal-on-scroll" data-reveal>
              <h2 className="text-[26px] sm:text-[34px] font-extrabold tracking-[-0.025em] text-[#0f172a]">
                한눈에 보는 단계별 커리큘럼
              </h2>
              <p className="text-[15px] sm:text-base text-slate-600 leading-relaxed">
                처음 알파벳을 배우는 시기부터 스스로 원서를 완독하는 단계까지 한 흐름으로 이어집니다.
              </p>
            </div>

            <div
              role="tablist"
              aria-label="커리큘럼 단계"
              data-reveal
              className="reveal-on-scroll reveal-delay-1 grid grid-cols-2 lg:grid-cols-4 gap-2.5 mt-10"
            >
              {CURRICULUM_TABS.map((tab, idx) => {
                const isActive = tab.id === activeTab;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveTab(tab.id)}
                    className={`rounded-full px-4 py-3 text-sm font-bold transition-all duration-200 border cursor-pointer ${isActive
                      ? "bg-[#0284c7] text-white border-[#0284c7] shadow-[0_10px_20px_-10px_rgba(2,132,199,0.5)]"
                      : "bg-white text-slate-600 border-[#e5dcc9] hover:border-[#7dd3fc] hover:text-[#0284c7]"
                      }`}
                  >
                    <span className={isActive ? "text-[#e0f2fe] mr-1.5" : "text-slate-400 mr-1.5"}>
                      0{idx + 1}
                    </span>
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div
              key={currentTab.id}
              className="landing-tab-fade mt-6 rounded-[24px] bg-white border border-[#e5dcc9] p-7 sm:p-10 shadow-[0_10px_30px_-18px_rgba(15,23,42,0.1)]"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
                <div className="lg:col-span-6 space-y-5">
                  <span className="inline-block text-xs font-extrabold tracking-[0.08em] text-[#0284c7]">
                    {currentTab.step}
                  </span>
                  <h3 className="text-2xl sm:text-[26px] font-extrabold tracking-[-0.02em] text-[#0f172a] leading-[1.3]">
                    {currentTab.title}
                  </h3>
                  <p className="text-[15px] text-slate-600 leading-[1.72]">
                    {currentTab.description}
                  </p>
                  <ul className="space-y-3 pt-1">
                    {currentTab.points.map((point) => (
                      <li key={point} className="flex items-start gap-2.5 text-sm sm:text-[15px] text-slate-700">
                        <span className="w-5 h-5 rounded-full bg-[#e6f2ef] text-[#2b6960] flex items-center justify-center shrink-0 mt-0.5">
                          <Check className="w-3.5 h-3.5" strokeWidth={2.75} />
                        </span>
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="lg:col-span-6">
                  <CurriculumVisual activeId={currentTab.id} />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5. Usage Guide */}
        <section id="guide" className="bg-white border-t border-[#eee7d8] py-20 sm:py-24 scroll-mt-16">
          <div className="max-w-6xl mx-auto px-5 sm:px-8">
            <div className="text-center max-w-2xl mx-auto space-y-3 reveal-on-scroll" data-reveal>
              <h2 className="text-[26px] sm:text-[34px] font-extrabold tracking-[-0.025em] text-[#0f172a]">
                누구나 쉽고 체계적으로 시작합니다
              </h2>
              <p className="text-[15px] sm:text-base text-slate-600">
                학원 원생, 개인·가족 학습자, 원장님과 선생님에 맞춰 알맞은 입구로 안내합니다.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-12">
              <div
                data-reveal
                className="reveal-on-scroll reveal-delay-1 rounded-[22px] bg-[#fdfaf2] border border-[#e9e1d0] p-7 flex flex-col justify-between gap-6 hover:border-[#bae6fd] hover:bg-white transition-all duration-300"
              >
                <div className="space-y-3">
                  <span className="w-11 h-11 rounded-2xl bg-[#e0f2fe] text-[#0284c7] flex items-center justify-center">
                    <BookOpen className="w-5 h-5" />
                  </span>
                  <h3 className="text-lg font-bold text-[#0f172a]">학원 원생</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    학원에서 안내받은 초대 코드와 PIN 번호로 로그인해 오늘의 원서와 단어를 바로 학습합니다.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onStartLogin("login", "student_pin")}
                  className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0284c7] hover:text-[#0369a1] cursor-pointer"
                >
                  학원생 로그인
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              <div
                data-reveal
                className="reveal-on-scroll reveal-delay-2 rounded-[22px] bg-[#fdfaf2] border border-[#e9e1d0] p-7 flex flex-col justify-between gap-6 hover:border-[#bae6fd] hover:bg-white transition-all duration-300"
              >
                <div className="space-y-3">
                  <span className="w-11 h-11 rounded-2xl bg-[#e0f2fe] text-[#0284c7] flex items-center justify-center">
                    <Home className="w-5 h-5" />
                  </span>
                  <h3 className="text-lg font-bold text-[#0f172a]">개인 · 가족 학습</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    이메일 가입 후 개인 학습은 물론, 가족 계정으로 자녀별 진도를 함께 관리할 수 있습니다.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onStartLogin("register")}
                  className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0284c7] hover:text-[#0369a1] cursor-pointer"
                >
                  개인 · 가족 시작하기
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              <div
                data-reveal
                className="reveal-on-scroll reveal-delay-3 rounded-[22px] bg-[#fdfaf2] border border-[#e9e1d0] p-7 flex flex-col justify-between gap-6 hover:border-[#bae6fd] hover:bg-white transition-all duration-300"
              >
                <div className="space-y-3">
                  <span className="w-11 h-11 rounded-2xl bg-[#e0f2fe] text-[#0284c7] flex items-center justify-center">
                    <GraduationCap className="w-5 h-5" />
                  </span>
                  <h3 className="text-lg font-bold text-[#0f172a]">원장님 · 선생님</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    학원을 등록하면 반별 진도 배정, 맞춤 학습지 출력, 주간·월간 학부모 리포트를 운영합니다.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onStartLogin("academy_apply")}
                  className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0284c7] hover:text-[#0369a1] cursor-pointer"
                >
                  학원 등록 신청
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Compact offline vocab grading link */}
            <div
              data-reveal
              className="reveal-on-scroll mt-6 rounded-2xl bg-[#fdfaf2] border border-[#e5dcc9] px-6 py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
            >
              <p className="text-sm text-slate-600">
                오프라인 종이 단어 시험 채점이 필요하신가요? 로그인 없이 바로 이용할 수 있습니다.
              </p>
              <button
                type="button"
                onClick={onOpenVocabGrading}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-white border border-[#d8ceb8] hover:border-[#7dd3fc] px-4 py-2 text-xs sm:text-sm font-bold text-[#0f172a] hover:text-[#0284c7] transition-colors cursor-pointer"
              >
                영단어 채점 바로가기
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>

        {/* 6. Closing CTA Banner */}
        <section className="bg-[#fdfaf2] border-t border-[#eee7d8] py-14 sm:py-16">
          <div className="max-w-6xl mx-auto px-5 sm:px-8">
            <div
              data-reveal
              className="reveal-on-scroll rounded-[26px] bg-[#f0f9ff] border border-[#bae6fd] px-7 py-9 sm:px-12 sm:py-11 flex flex-col md:flex-row items-center justify-between gap-6"
            >
              <div className="flex flex-col sm:flex-row items-center text-center sm:text-left gap-4 sm:gap-5">
                <img
                  src="/assets/popo-3d.jpg"
                  alt="포포"
                  className="w-16 h-16 rounded-full object-cover border-[3px] border-white shadow-[0_8px_20px_-10px_rgba(15,23,42,0.2)] shrink-0 landing-popo-float-gentle"
                />
                <div>
                  <h2 className="text-xl sm:text-2xl font-extrabold tracking-[-0.02em] text-[#0f172a]">
                    오늘부터 포포와 함께 첫 항해를 시작해 볼까요?
                  </h2>
                  <p className="text-sm text-slate-600 mt-1">
                    로그인 후 바로 나의 단계에 맞는 학습을 시작할 수 있습니다.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onStartLogin("login")}
                className="rounded-full bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold px-7 py-3.5 text-[15px] inline-flex items-center gap-2 shadow-[0_10px_22px_-10px_rgba(2,132,199,0.55)] hover:-translate-y-0.5 transition-all duration-200 shrink-0 cursor-pointer"
              >
                지금 바로 시작하기
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* 7. Footer */}
      <footer className="bg-white border-t border-[#eee7d8] py-8">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <BadaBrandLogo size="sm" />
          <p className="text-xs text-slate-500">
            © 2026 BADA English. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
};
