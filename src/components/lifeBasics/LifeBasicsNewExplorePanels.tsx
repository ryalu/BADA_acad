import React, { useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CornerUpLeft,
  CornerUpRight,
  Volume2
} from "lucide-react";
import {
  BODY_PARTS,
  CLASSROOM_PHRASES,
  DIRECTION_ITEMS,
  FEELING_ITEMS,
  MANNER_PHRASES,
  MATH_EQUATIONS,
  MATH_SYMBOL_ITEMS,
  MONEY_ITEMS,
  PHONE_EXAMPLES,
  POSITION_ITEMS,
  PUNCTUATION_MARKS,
  SENSE_ITEMS,
  SYMBOL_AND_CASE_ITEMS
} from "../../data/lifeBasicsCurriculum";
import { speakEnglish } from "../../utils/speech";
import { PositionDiagramSvg } from "./PositionDiagramSvg";

export function renderDirectionArrow(dir: string, className = "w-7 h-7") {
  if (dir === "left") return <ArrowLeft className={className} />;
  if (dir === "right") return <ArrowRight className={className} />;
  if (dir === "up") return <ArrowUp className={className} />;
  if (dir === "down") return <ArrowDown className={className} />;
  if (dir === "turn_left") return <CornerUpLeft className={className} />;
  return <CornerUpRight className={className} />;
}

export const FeelingsExplorePanel: React.FC = () => {
  const [sub, setSub] = useState<"feelings" | "senses" | "body">("feelings");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {[
          { k: "feelings" as const, l: "기분 · 상태" },
          { k: "senses" as const, l: "오감" },
          { k: "body" as const, l: "몸 부위" }
        ].map((st) => (
          <button
            key={st.k}
            type="button"
            onClick={() => setSub(st.k)}
            className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer ${
              sub === st.k ? "bg-sky-700 text-white" : "bg-white/85 border border-[#e5dcc9] text-slate-700"
            }`}
          >
            {st.l}
          </button>
        ))}
      </div>

      {sub === "feelings" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
          {FEELING_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => speakEnglish(item.word, 0.82, 1.0)}
              className="bg-white/95 hover:bg-sky-50 border border-[#e5dcc9] rounded-2xl p-4 text-left cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="storybook-font text-xl font-black text-slate-900">{item.word}</span>
                <Volume2 className="w-4 h-4 text-sky-700 shrink-0" />
              </div>
              <div className="text-sm font-bold text-sky-900 mt-0.5">{item.meaningKr}</div>
              <div className="text-xs text-slate-500 mt-1">{item.exampleEn}</div>
            </button>
          ))}
        </div>
      )}

      {sub === "senses" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          {SENSE_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => speakEnglish(item.exampleEn, 0.82, 1.0)}
              className="bg-white/95 hover:bg-sky-50 border border-[#e5dcc9] rounded-2xl p-4 text-left cursor-pointer space-y-1"
            >
              <div className="storybook-font text-2xl font-black text-sky-900">{item.verbEn}</div>
              <div className="text-sm font-bold text-slate-800">
                {item.meaningKr} ({item.bodyKr} · {item.bodyEn})
              </div>
              <div className="text-xs text-slate-500">{item.exampleEn}</div>
            </button>
          ))}
        </div>
      )}

      {sub === "body" && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
          {BODY_PARTS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => speakEnglish(item.word, 0.82, 1.0)}
              className="bg-white/95 hover:bg-sky-50 border border-[#e5dcc9] rounded-2xl p-4 text-center cursor-pointer"
            >
              <div className="storybook-font text-xl font-black text-slate-900">{item.word}</div>
              <div className="text-xs font-bold text-slate-600 mt-1">{item.meaningKr}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export const PositionsExplorePanel: React.FC = () => {
  const [sub, setSub] = useState<"positions" | "directions">("positions");
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setSub("positions")}
          className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer ${
            sub === "positions" ? "bg-sky-700 text-white" : "bg-white/85 border border-[#e5dcc9] text-slate-700"
          }`}
        >
          위치 말하기
        </button>
        <button
          type="button"
          onClick={() => setSub("directions")}
          className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer ${
            sub === "directions" ? "bg-sky-700 text-white" : "bg-white/85 border border-[#e5dcc9] text-slate-700"
          }`}
        >
          방향 말하기
        </button>
      </div>

      {sub === "positions" && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {POSITION_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => speakEnglish(item.exampleEn, 0.82, 1.0)}
              className="bg-white/95 hover:bg-sky-50 border border-[#e5dcc9] rounded-2xl p-4 flex flex-col items-center text-center gap-2 cursor-pointer"
            >
              <PositionDiagramSvg position={item.id} size={96} />
              <div className="storybook-font text-xl font-black text-sky-900">{item.word}</div>
              <div className="text-xs font-bold text-slate-600">{item.meaningKr}</div>
            </button>
          ))}
        </div>
      )}

      {sub === "directions" && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {DIRECTION_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => speakEnglish(item.word, 0.82, 1.0)}
              className="bg-white/95 hover:bg-sky-50 border border-[#e5dcc9] rounded-2xl p-4 flex items-center gap-3 text-left cursor-pointer"
            >
              <div className="w-11 h-11 rounded-xl bg-sky-50 border border-sky-200 text-sky-800 flex items-center justify-center shrink-0">
                {renderDirectionArrow(item.arrowDir, "w-6 h-6")}
              </div>
              <div>
                <div className="storybook-font text-lg font-black text-slate-900">{item.word}</div>
                <div className="text-xs text-slate-600">{item.meaningKr}</div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export const ClassroomExplorePanel: React.FC = () => {
  const [sub, setSub] = useState<"classroom" | "manners">("classroom");
  const list = sub === "classroom" ? CLASSROOM_PHRASES : MANNER_PHRASES;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setSub("classroom")}
          className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer ${
            sub === "classroom" ? "bg-sky-700 text-white" : "bg-white/85 border border-[#e5dcc9] text-slate-700"
          }`}
        >
          교실 표현
        </button>
        <button
          type="button"
          onClick={() => setSub("manners")}
          className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer ${
            sub === "manners" ? "bg-sky-700 text-white" : "bg-white/85 border border-[#e5dcc9] text-slate-700"
          }`}
        >
          기본 예절 · 인사
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {list.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => speakEnglish(p.sentenceEn, 0.82, 1.0)}
            className="bg-white/95 hover:bg-sky-50 border border-[#e5dcc9] rounded-2xl p-4 text-left flex items-start justify-between gap-3 cursor-pointer"
          >
            <div className="space-y-1">
              <div className="storybook-font text-lg font-black text-slate-900">
                {p.sentenceEn}
              </div>
              <div className="text-sm font-bold text-sky-900">{p.meaningKr}</div>
              <div className="text-xs text-slate-500">{p.situationKr}</div>
            </div>
            <Volume2 className="w-4 h-4 text-sky-700 shrink-0 mt-1" />
          </button>
        ))}
      </div>
    </div>
  );
};

export const PunctuationExplorePanel: React.FC = () => {
  const [sub, setSub] = useState<"marks" | "symbols">("marks");
  const list = sub === "marks" ? PUNCTUATION_MARKS : SYMBOL_AND_CASE_ITEMS;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setSub("marks")}
          className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer ${
            sub === "marks" ? "bg-sky-700 text-white" : "bg-white/85 border border-[#e5dcc9] text-slate-700"
          }`}
        >
          문장 부호
        </button>
        <button
          type="button"
          onClick={() => setSub("symbols")}
          className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer ${
            sub === "symbols" ? "bg-sky-700 text-white" : "bg-white/85 border border-[#e5dcc9] text-slate-700"
          }`}
        >
          생활 기호 · 대소문자
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
        {list.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => speakEnglish(item.nameEn, 0.82, 1.0)}
            className="bg-white/95 hover:bg-sky-50 border border-[#e5dcc9] rounded-2xl p-4 text-left flex items-start gap-3.5 cursor-pointer"
          >
            <div className="min-w-[54px] h-14 px-2 rounded-2xl bg-[#fdfaf2] border border-[#e5dcc9] flex items-center justify-center text-2xl font-black text-sky-900 shrink-0">
              {item.symbol}
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="storybook-font text-lg font-black text-slate-900 leading-tight">
                {item.nameEn}
              </div>
              <div className="text-xs font-bold text-sky-900">{item.meaningKr}</div>
              <div className="text-xs text-slate-500 leading-snug">{item.usageKr}</div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};

export const MathMoneyExplorePanel: React.FC = () => {
  const [sub, setSub] = useState<"math" | "money" | "phone">("math");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {[
          { k: "math" as const, l: "산수 · 소수 · 분수" },
          { k: "money" as const, l: "동전 · 가격" },
          { k: "phone" as const, l: "전화번호 읽기" }
        ].map((st) => (
          <button
            key={st.k}
            type="button"
            onClick={() => setSub(st.k)}
            className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer ${
              sub === st.k ? "bg-sky-700 text-white" : "bg-white/85 border border-[#e5dcc9] text-slate-700"
            }`}
          >
            {st.l}
          </button>
        ))}
      </div>

      {sub === "math" && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
            {MATH_SYMBOL_ITEMS.map((sym) => (
              <button
                key={sym.id}
                type="button"
                onClick={() => speakEnglish(sym.nameEn, 0.82, 1.0)}
                className="bg-white/95 hover:bg-sky-50 border border-[#e5dcc9] rounded-2xl p-3 text-center cursor-pointer"
              >
                <div className="text-2xl font-black text-sky-900">{sym.symbol}</div>
                <div className="storybook-font text-xs font-bold text-slate-900 mt-0.5">{sym.nameEn}</div>
                <div className="text-[11px] text-slate-500">{sym.meaningKr}</div>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {MATH_EQUATIONS.map((eq) => (
              <button
                key={eq.id}
                type="button"
                onClick={() => speakEnglish(eq.spokenEn, 0.82, 1.0)}
                className="bg-white/95 hover:bg-sky-50 border border-[#e5dcc9] rounded-2xl p-4 flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <div>
                  <div className="text-xl font-black text-slate-900 tabular-nums">{eq.display}</div>
                  <div className="storybook-font text-sm font-bold text-sky-900 mt-0.5">{eq.spokenEn}</div>
                  <div className="text-xs text-slate-500">{eq.meaningKr}</div>
                </div>
                <Volume2 className="w-4 h-4 text-sky-700 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      )}

      {sub === "money" && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {MONEY_ITEMS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => speakEnglish(m.spokenEn, 0.82, 1.0)}
              className="bg-white/95 hover:bg-sky-50 border border-[#e5dcc9] rounded-2xl p-4 text-center space-y-1 cursor-pointer"
            >
              <div className="text-2xl font-black text-sky-900 tabular-nums">{m.display}</div>
              <div className="storybook-font text-sm font-bold text-slate-900">{m.spokenEn}</div>
              <div className="text-xs text-slate-600">{m.meaningKr}</div>
            </button>
          ))}
        </div>
      )}

      {sub === "phone" && (
        <div className="space-y-2.5">
          {PHONE_EXAMPLES.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => speakEnglish(p.spokenEn, 0.78, 1.0)}
              className="w-full bg-white/95 hover:bg-sky-50 border border-[#e5dcc9] rounded-2xl p-5 flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <div className="space-y-1">
                <div className="text-2xl font-black text-slate-900 tabular-nums">{p.display}</div>
                <div className="storybook-font text-sm font-bold text-sky-900">{p.spokenEn}</div>
                <div className="text-xs text-slate-500">{p.noteKr}</div>
              </div>
              <Volume2 className="w-5 h-5 text-sky-700 shrink-0" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
