import React, { useState } from "react";
import { Sparkles, Volume2 } from "lucide-react";
import type { GrammarPos } from "../../types";
import type { GrammarUnitDef } from "../../data/grammarCurriculum";
import { speakEnglish, speakPopoKorean } from "../../utils/speech";

export function getPosChipStyle(pos: GrammarPos | string): {
  chipClass: string;
  dotClass: string;
  titleKr: string;
  termKr: string;
  kidTipKr: string;
} {
  switch (pos) {
    case "noun":
    case "pron":
      return {
        chipClass: "bg-sky-50/95 border-sky-300 text-sky-900",
        dotClass: "bg-sky-500",
        titleKr: pos === "pron" ? "대신 부르는 말" : "이름 말",
        termKr: pos === "pron" ? "대명사" : "명사",
        kidTipKr: pos === "pron" ? "사람이나 사물을 대신 불러줘요" : "사람, 동물, 물건의 이름이에요"
      };
    case "verb_be":
    case "verb_action":
    case "aux":
      return {
        chipClass: "bg-rose-50/95 border-rose-300 text-rose-900",
        dotClass: "bg-rose-500",
        titleKr:
          pos === "verb_be"
            ? "이어주는 다리"
            : pos === "aux"
              ? "질문 도우미"
              : "움직임 말",
        termKr: pos === "verb_be" ? "be동사" : pos === "aux" ? "조동사" : "동사",
        kidTipKr:
          pos === "verb_be"
            ? "이름과 기분·상태를 이어줘요"
            : pos === "aux"
              ? "질문할 때 맨 앞에서 도와줘요"
              : "몸이나 마음의 움직임을 말해요"
      };
    case "adj":
    case "adv":
      return {
        chipClass: "bg-emerald-50/95 border-emerald-300 text-emerald-900",
        dotClass: "bg-emerald-500",
        titleKr: pos === "adv" ? "더 자세히 꾸밈" : "꾸며주는 말",
        termKr: pos === "adv" ? "부사" : "형용사",
        kidTipKr: pos === "adv" ? "얼마나·어떻게 하는지 더해줘요" : "색깔, 크기, 느낌을 꾸며줘요"
      };
    case "prep":
      return {
        chipClass: "bg-amber-50/95 border-amber-300 text-amber-900",
        dotClass: "bg-amber-400",
        titleKr: "위치 · 방향 말",
        termKr: "전치사",
        kidTipKr: "어디에, 어디로 가는지 알려줘요"
      };
    default:
      return {
        chipClass: "bg-white/90 border-slate-200 text-slate-700",
        dotClass: "bg-slate-400",
        titleKr: pos === "det" ? "개수 짝꿍 말" : "이어주는 말",
        termKr: pos === "det" ? "관사" : "접속사",
        kidTipKr:
          pos === "det"
            ? "하나인지 그 것인지 알려주는 짝꿍이에요"
            : "단어와 문장을 부드럽게 이어줘요"
      };
  }
}

interface DiscoveryVisualCardProps {
  unit: GrammarUnitDef;
}

/**
 * Picture-book discovery board helping kids grasp sentence patterns intuitively through art & Popo voice.
 */
export const DiscoveryVisualCard: React.FC<DiscoveryVisualCardProps> = ({ unit }) => {
  const { discovery } = unit;
  const [interacted, setInteracted] = useState(false);
  const [activeGalleryIdx, setActiveGalleryIdx] = useState<number>(0);
  const [popoSpeaking, setPopoSpeaking] = useState(false);

  const handlePopoSpeak = async () => {
    setPopoSpeaking(true);
    await speakPopoKorean(discovery.tipOneLine);
    window.setTimeout(() => setPopoSpeaking(false), 900);
  };

  const hasInteractiveMagic =
    discovery.visualKind === "be_jump" ||
    discovery.visualKind === "do_shield" ||
    discovery.visualKind === "bracket_fold" ||
    discovery.visualKind === "be_bridge";

  return (
    <div className="space-y-5">
      <div className="text-center sm:text-left">
        <h3 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight leading-snug">
          {unit.shortPromptKr}
        </h3>
      </div>

      {/* Picture Gallery (Wh- 6 words, Prepositions, 4 Word Roles) */}
      {discovery.galleryItems && discovery.galleryItems.length > 0 && (
        <div
          className={`grid gap-3 ${
            discovery.galleryItems.length >= 6
              ? "grid-cols-3 sm:grid-cols-6"
              : discovery.galleryItems.length === 4
                ? "grid-cols-2 sm:grid-cols-4"
                : "grid-cols-3"
          }`}
        >
          {discovery.galleryItems.map((item, idx) => {
            const selected = activeGalleryIdx === idx;
            return (
              <button
                key={item.word}
                type="button"
                onClick={() => {
                  setActiveGalleryIdx(idx);
                  speakEnglish(item.word.replace(/\s*\(.*\)/, ""), 0.85, 1.06);
                }}
                className={`rounded-3xl border-2 p-3 text-center transition active:scale-95 flex flex-col items-center gap-2 ${
                  selected
                    ? "surface-water-glass border-sky-400 shadow-sm scale-[1.02]"
                    : "bg-white/85 hover:bg-white border-white text-slate-800 shadow-xs"
                }`}
              >
                <div className="w-full aspect-square max-w-[110px] rounded-2xl bg-[#fffdf2] border border-amber-100/70 overflow-hidden flex items-center justify-center p-1">
                  <img
                    src={item.image}
                    alt={item.word}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div>
                  <div className="storybook-font text-base md:text-lg font-black text-sky-900 inline-flex items-center gap-1">
                    {item.word}
                    <Volume2 className="w-3.5 h-3.5 text-sky-500" />
                  </div>
                  <div className="text-xs font-bold text-slate-600 mt-0.5">{item.kr}</div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Custom Storybook Hero Illustration */}
      {!discovery.galleryItems && discovery.heroImage && (
        <div className="rounded-3xl bg-[#fffdf2] border-2 border-white shadow-xs overflow-hidden max-w-lg mx-auto">
          <img
            src={discovery.heroImage}
            alt={unit.titleKr}
            className="w-full aspect-4/3 object-cover"
          />
        </div>
      )}

      {/* Interactive Magic Transform Toy (Zero emojis) */}
      {hasInteractiveMagic && (
        <div className="rounded-3xl bg-white/80 border border-white p-4 flex flex-col items-center gap-3 text-center">
          <button
            type="button"
            onClick={() => setInteracted((v) => !v)}
            className="px-5 py-2.5 rounded-2xl btn-water-glass text-sm font-extrabold inline-flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4 text-sky-700" />
            {interacted ? "원래 자리로 되돌리기" : "눌러서 움직이는 모습 보기"}
          </button>

          {discovery.visualKind === "be_jump" && (
            <div className="flex flex-wrap justify-center gap-2 text-lg md:text-xl font-black storybook-font">
              {interacted ? (
                <>
                  <span className="px-4 py-2 rounded-2xl bg-rose-100 border-2 border-rose-400 text-rose-900 shadow-xs">
                    Is
                  </span>
                  <span className="px-4 py-2 rounded-2xl bg-sky-100 border border-sky-300 text-sky-900">
                    Popo
                  </span>
                  <span className="px-4 py-2 rounded-2xl bg-emerald-100 border border-emerald-300 text-emerald-900">
                    happy?
                  </span>
                </>
              ) : (
                <>
                  <span className="px-4 py-2 rounded-2xl bg-sky-100 border border-sky-300 text-sky-900">
                    Popo
                  </span>
                  <span className="px-4 py-2 rounded-2xl bg-rose-100 border border-rose-300 text-rose-900">
                    is
                  </span>
                  <span className="px-4 py-2 rounded-2xl bg-emerald-100 border border-emerald-300 text-emerald-900">
                    happy.
                  </span>
                </>
              )}
            </div>
          )}

          {discovery.visualKind === "do_shield" && (
            <div className="flex flex-wrap justify-center gap-2 text-lg md:text-xl font-black storybook-font">
              {interacted ? (
                <>
                  <span className="px-4 py-2 rounded-2xl bg-amber-100 border-2 border-amber-400 text-amber-900 shadow-xs">
                    Does
                  </span>
                  <span className="px-4 py-2 rounded-2xl bg-sky-100 border border-sky-300 text-sky-900">
                    Popo
                  </span>
                  <span className="px-4 py-2 rounded-2xl bg-rose-100 border border-rose-300 text-rose-900">
                    swim
                  </span>
                  <span className="px-4 py-2 rounded-2xl bg-slate-100 border border-slate-200 text-slate-700">
                    fast?
                  </span>
                </>
              ) : (
                <>
                  <span className="px-4 py-2 rounded-2xl bg-sky-100 border border-sky-300 text-sky-900">
                    Popo
                  </span>
                  <span className="px-4 py-2 rounded-2xl bg-rose-100 border border-rose-300 text-rose-900">
                    swims
                  </span>
                  <span className="px-4 py-2 rounded-2xl bg-slate-100 border border-slate-200 text-slate-700">
                    fast.
                  </span>
                </>
              )}
            </div>
          )}

          {discovery.visualKind === "bracket_fold" && (
            <div className="flex flex-wrap justify-center gap-2 text-lg md:text-xl font-black storybook-font">
              <span className="px-3.5 py-2 rounded-2xl bg-sky-100 border border-sky-300 text-sky-900">
                They
              </span>
              <span className="px-3.5 py-2 rounded-2xl bg-rose-100 border border-rose-300 text-rose-900">
                find
              </span>
              <span className="px-3.5 py-2 rounded-2xl bg-sky-100 border border-sky-300 text-sky-900">
                a box
              </span>
              <span
                className={`px-3.5 py-2 rounded-2xl border transition ${
                  interacted
                    ? "bg-amber-50/75 border-amber-300 text-amber-800 scale-95 opacity-80"
                    : "bg-white border-slate-200 text-slate-800"
                }`}
              >
                {interacted ? "(under the sea)" : "under the sea"}
              </span>
            </div>
          )}

          {discovery.visualKind === "be_bridge" && (
            <div className="flex flex-wrap justify-center items-center gap-2 text-lg md:text-xl font-black storybook-font">
              <span className="px-4 py-2 rounded-2xl bg-sky-100 border border-sky-300 text-sky-900">
                Popo
              </span>
              <span
                className={`px-4 py-2 rounded-2xl border-2 transition ${
                  interacted
                    ? "bg-rose-100 border-rose-400 text-rose-900 scale-105"
                    : "bg-slate-100 border-dashed border-slate-300 text-slate-400"
                }`}
              >
                {interacted ? "is" : "..."}
              </span>
              <span className="px-4 py-2 rounded-2xl bg-emerald-100 border border-emerald-300 text-emerald-900">
                happy.
              </span>
            </div>
          )}
        </div>
      )}

      {/* A vs B Contrast Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => speakEnglish(discovery.leftEn.replace(/[()[\]]/g, ""), 0.85, 1.04)}
          className="text-left rounded-3xl bg-white/75 hover:bg-white border border-white p-5 shadow-xs transition flex items-center gap-4"
        >
          {discovery.leftImage && (
            <div className="w-20 h-20 rounded-2xl bg-[#fffdf2] border border-amber-100/80 overflow-hidden shrink-0 p-1">
              <img src={discovery.leftImage} alt="" className="w-full h-full object-contain" />
            </div>
          )}
          <div className="space-y-1.5 min-w-0">
            <div className="text-xs font-extrabold text-slate-500">{discovery.leftLabel}</div>
            <div className="storybook-font text-xl md:text-2xl font-black text-slate-900 flex items-center gap-1.5">
              <span>{discovery.leftEn}</span>
              <Volume2 className="w-4 h-4 text-slate-400 shrink-0" />
            </div>
            <div className="text-sm font-bold text-slate-600">{discovery.leftKr}</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => speakEnglish(discovery.rightEn.replace(/[()[\]]/g, ""), 0.85, 1.04)}
          className="text-left rounded-3xl surface-water-glass border border-sky-300 p-5 shadow-xs transition hover:brightness-105 flex items-center gap-4"
        >
          {discovery.rightImage && (
            <div className="w-20 h-20 rounded-2xl bg-[#fffdf2] border border-sky-200 overflow-hidden shrink-0 p-1">
              <img src={discovery.rightImage} alt="" className="w-full h-full object-contain" />
            </div>
          )}
          <div className="space-y-1.5 min-w-0">
            <div className="text-xs font-extrabold text-sky-800">{discovery.rightLabel}</div>
            <div className="storybook-font text-xl md:text-2xl font-black text-slate-900 flex items-center gap-1.5">
              <span>{discovery.rightEn}</span>
              <Volume2 className="w-4 h-4 text-sky-600 shrink-0" />
            </div>
            <div className="text-sm font-bold text-sky-900">{discovery.rightKr}</div>
          </div>
        </button>
      </div>

      {/* Clickable Popo Natural Voice Bubble */}
      <button
        type="button"
        onClick={() => void handlePopoSpeak()}
        className="w-full text-left rounded-2xl bg-amber-50/85 hover:bg-amber-50 border border-amber-200 px-4 py-3 flex items-center gap-3 transition"
      >
        <img
          src="/assets/popo-3d.jpg"
          alt="포포"
          className={`w-10 h-10 rounded-full object-cover border-2 border-amber-300 shrink-0 ${
            popoSpeaking ? "animate-bounce" : ""
          }`}
        />
        <p className="text-sm md:text-base font-extrabold text-amber-950 flex-1">
          {discovery.tipOneLine}
        </p>
      </button>
    </div>
  );
};
