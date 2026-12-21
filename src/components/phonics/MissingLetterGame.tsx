import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Heart, Volume2 } from "lucide-react";
import {
  playSoftTone,
  speakEnglish,
  speakPhonicsTilesBlend
} from "../../utils/speech";

export interface MissingLetterItem {
  word: string;
  meaningKr: string;
  tiles?: string[];
  imageUrl?: string | null;
  isHeartWord?: boolean;
  heartPart?: string;
  heartTipKr?: string;
  speakMode?: "phonics" | "word";
  distractorPool?: string[];
}

interface MissingLetterGameProps {
  items: MissingLetterItem[];
  title?: string;
  onComplete: (results: Array<{ word: string; ok: boolean; responseMs?: number }>) => void;
}

interface PreparedMissingQuestion {
  id: string;
  item: MissingLetterItem;
  parts: string[];
  blankIdx: number;
  answer: string;
  choices: string[];
}

const VOWELS = ["a", "e", "i", "o", "u"];
const COMMON_CONSONANTS = ["b", "d", "p", "t", "m", "n", "s", "r", "l", "c", "k", "h", "w", "f"];
const VOWEL_TILES = new Set(["a", "e", "i", "o", "u", "ee", "oo", "ai", "ay", "oa"]);

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildMissingQuestion(item: MissingLetterItem, idx: number): PreparedMissingQuestion {
  const hasTiles = Array.isArray(item.tiles) && item.tiles.length >= 2;
  const parts = hasTiles
    ? item.tiles!.map((t) => String(t).trim())
    : String(item.word || "").trim().split("");

  let blankIdx = Math.floor(parts.length / 2);

  if (hasTiles) {
    const vowelIdx = parts.findIndex((t, i) => i > 0 && VOWEL_TILES.has(t.toLowerCase()));
    if (vowelIdx >= 0) {
      blankIdx = vowelIdx;
    } else {
      const anyVowel = parts.findIndex((t) => VOWEL_TILES.has(t.toLowerCase()));
      if (anyVowel >= 0) blankIdx = anyVowel;
    }
  } else {
    const lowerWord = item.word.toLowerCase();
    const hp = String(item.heartPart || "").trim().toLowerCase();
    if (item.isHeartWord && hp) {
      const hit = lowerWord.indexOf(hp);
      if (hit >= 0 && hit < parts.length) {
        blankIdx = hit;
      }
    } else {
      const midVowel = parts.findIndex(
        (ch, i) => i > 0 && i < parts.length - 1 && VOWELS.includes(ch.toLowerCase())
      );
      if (midVowel >= 0) {
        blankIdx = midVowel;
      } else {
        const anyNonFirstVowel = parts.findIndex(
          (ch, i) => i > 0 && VOWELS.includes(ch.toLowerCase())
        );
        if (anyNonFirstVowel >= 0) {
          blankIdx = anyNonFirstVowel;
        } else if (parts.length >= 3) {
          blankIdx = 1;
        }
      }
    }
  }

  const answer = parts[blankIdx] || "";
  const answerLower = answer.toLowerCase();

  // Build plausible distractors
  const isVowelAns = VOWELS.includes(answerLower);
  const candidatePool: string[] = [];
  if (isVowelAns) {
    candidatePool.push(...VOWELS);
  }
  if (Array.isArray(item.distractorPool)) {
    candidatePool.push(...item.distractorPool.map((d) => String(d).trim()));
  }
  candidatePool.push(...COMMON_CONSONANTS, ...VOWELS);

  const uniqueDist: string[] = [];
  const seen = new Set<string>([answerLower]);
  for (const cand of shuffle(candidatePool)) {
    const cl = cand.toLowerCase();
    if (!cl || seen.has(cl)) continue;
    // Keep tile length similar when possible for phonics digraphs
    if (answer.length > 1 && cand.length > 2) continue;
    seen.add(cl);
    uniqueDist.push(answer === answer.toUpperCase() && answer !== answer.toLowerCase() ? cand.toUpperCase() : cand.toLowerCase());
    if (uniqueDist.length >= 3) break;
  }

  return {
    id: `miss_${idx}_${item.word}`,
    item,
    parts,
    blankIdx,
    answer,
    choices: shuffle([answer, ...uniqueDist])
  };
}

export const MissingLetterGame: React.FC<MissingLetterGameProps> = ({
  items,
  title = "빈칸 알파벳 채우기",
  onComplete
}) => {
  const questions = useMemo(() => {
    const valid = items.filter((it) => String(it.word || "").trim().length >= 2);
    return valid.map((it, idx) => buildMissingQuestion(it, idx));
  }, [items]);

  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [isCorrect, setIsCorrect] = useState<boolean | null>(null);
  const [results, setResults] = useState<Array<{ word: string; ok: boolean; responseMs?: number }>>([]);

  const shownAtRef = useRef<number>(0);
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

  const current = questions[idx];

  const speakCurrent = (q: PreparedMissingQuestion) => {
    if (q.item.speakMode === "phonics" && Array.isArray(q.item.tiles) && q.item.tiles.length >= 2) {
      speakPhonicsTilesBlend(q.item.tiles, q.item.word);
    } else {
      speakEnglish(q.item.word, 0.8, 1.02);
    }
  };

  useEffect(() => {
    if (!current) return;
    setPicked(null);
    setIsCorrect(null);
    shownAtRef.current = performance.now();
    const id = window.setTimeout(() => {
      speakCurrent(current);
    }, 180);
    return () => window.clearTimeout(id);
  }, [current?.id]);

  if (questions.length === 0) {
    return null;
  }

  const goNext = (nextResults: Array<{ word: string; ok: boolean; responseMs?: number }>) => {
    clearTimer();
    if (idx + 1 < questions.length) {
      setIdx((v) => v + 1);
      setPicked(null);
      setIsCorrect(null);
    } else {
      onComplete(nextResults);
    }
  };

  const handlePick = (choice: string) => {
    if (!current || picked !== null) return;
    clearTimer();
    const responseMs = Math.max(0, Math.round(performance.now() - shownAtRef.current));
    const ok = choice.toLowerCase() === current.answer.toLowerCase();
    setPicked(choice);
    setIsCorrect(ok);

    const nextResults = [...results, { word: current.item.word, ok, responseMs }];
    setResults(nextResults);

    if (ok) {
      playSoftTone(820, 0.14);
      window.setTimeout(() => {
        speakEnglish(current.item.word, 0.82, 1.02);
      }, 180);
      autoTimerRef.current = window.setTimeout(() => {
        goNext(nextResults);
      }, 950);
    } else {
      playSoftTone(280, 0.16);
      window.setTimeout(() => {
        speakEnglish(current.item.word, 0.78, 1.0);
      }, 260);
      // Explicit Next button wait on wrong answers
    }
  };

  const answered = picked !== null;

  return (
    <div className="bg-white/95 border border-[#e5dcc9] rounded-3xl p-6 sm:p-9 shadow-sm space-y-6 text-center">
      <div className="flex items-center justify-between text-xs font-bold text-slate-600">
        <span>{title}</span>
        <span className="tabular-nums">
          {idx + 1} / {questions.length}
        </span>
      </div>

      <div className="space-y-3">
        <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900">
          빈칸에 들어갈 글자를 눌러 보세요
        </h3>

        <div className="flex flex-wrap items-center justify-center gap-3">
          {current.item.imageUrl && (
            <img
              src={current.item.imageUrl}
              alt={current.item.word}
              className="w-16 h-16 rounded-2xl object-contain bg-[#fdfaf2] border border-[#e5dcc9] p-1"
            />
          )}
          <div className="text-lg font-extrabold text-sky-900">
            {current.item.meaningKr}
          </div>
          <button
            type="button"
            onClick={() => speakCurrent(current)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sm font-bold text-sky-900 cursor-pointer"
          >
            <Volume2 className="w-4 h-4" />
            다시 듣기
          </button>
        </div>
      </div>

      {/* Word slots */}
      <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 py-2">
        {current.parts.map((part, pIdx) => {
          const isBlank = pIdx === current.blankIdx;
          if (!isBlank) {
            return (
              <div
                key={`slot_${pIdx}`}
                className="min-w-[54px] sm:min-w-[66px] h-16 sm:h-20 px-3 rounded-2xl bg-[#fdfaf2] border border-[#e5dcc9] storybook-font text-3xl sm:text-4xl font-black text-slate-900 flex items-center justify-center"
              >
                {part}
              </div>
            );
          }
          let blankCls =
            "border-2 border-dashed border-sky-400 bg-sky-50/70 text-sky-700";
          if (answered) {
            blankCls = isCorrect
              ? "border-2 border-success-600 bg-success-50 text-success-900"
              : "border-2 border-success-600 bg-success-50 text-success-900";
          }
          return (
            <div
              key={`slot_${pIdx}`}
              className={`min-w-[58px] sm:min-w-[70px] h-16 sm:h-20 px-3 rounded-2xl storybook-font text-3xl sm:text-4xl font-black flex items-center justify-center transition ${blankCls}`}
            >
              {answered ? current.answer : "?"}
            </div>
          );
        })}
      </div>

      {/* 4 Letter Choices */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 max-w-xl mx-auto pt-1">
        {current.choices.map((ch) => {
          const isTarget = ch.toLowerCase() === current.answer.toLowerCase();
          const isPicked = picked !== null && picked.toLowerCase() === ch.toLowerCase();
          let cls =
            "bg-[#fdfaf2] border border-[#e5dcc9] text-slate-900 hover:bg-sky-50 hover:border-sky-300";
          if (answered) {
            if (isTarget) {
              cls = "bg-success-50 border-2 border-success-600 text-success-900";
            } else if (isPicked) {
              cls = "bg-danger-50 border-2 border-danger-500 text-danger-900";
            } else {
              cls = "bg-slate-50 border border-slate-200 text-slate-400";
            }
          }
          return (
            <button
              key={ch}
              type="button"
              disabled={answered}
              onClick={() => handlePick(ch)}
              className={`min-h-[76px] sm:min-h-[84px] rounded-2xl storybook-font text-3xl sm:text-4xl font-black flex items-center justify-center transition cursor-pointer ${cls}`}
            >
              {ch}
            </button>
          );
        })}
      </div>

      {/* Wrong-answer explicit confirmation + Next button */}
      {answered && isCorrect === false && (
        <div className="pt-3 border-t border-[#e5dcc9] space-y-3">
          <div className="text-sm sm:text-base font-bold text-danger-800">
            정답은 &lsquo;{current.answer}&rsquo; — {current.item.word} ({current.item.meaningKr}) 입니다.
          </div>
          {current.item.isHeartWord && current.item.heartTipKr && (
            <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#8f384c]">
              <Heart className="w-3.5 h-3.5 text-[#e87a90] fill-[#e87a90]" />
              {current.item.heartTipKr}
            </div>
          )}
          <div>
            <button
              type="button"
              onClick={() => goNext(results)}
              className="px-8 py-3 rounded-2xl btn-water-glass text-base font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              다음
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
