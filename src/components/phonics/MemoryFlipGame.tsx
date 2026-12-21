import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, Droplets } from "lucide-react";
import { playSoftTone, speakEnglish } from "../../utils/speech";
import { HeartWordText } from "./HeartWordText";

export interface MemoryFlipPair {
  id: string;
  word: string;
  meaningKr: string;
  imageUrl?: string | null;
  isHeartWord?: boolean;
  heartPart?: string;
}

interface MemoryFlipGameProps {
  pairs: MemoryFlipPair[];
  title?: string;
  subtitle?: string;
  nextLabel?: string;
  onComplete: (results: Array<{ word: string; ok: boolean }>) => void;
}

interface FlipCardItem {
  cardId: string;
  pairId: string;
  side: "word" | "meaning";
  word: string;
  meaningKr: string;
  imageUrl?: string | null;
  isHeartWord?: boolean;
  heartPart?: string;
}

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export const MemoryFlipGame: React.FC<MemoryFlipGameProps> = ({
  pairs,
  title = "카드 뒤집어 짝 맞추기",
  subtitle = "영어 단어 카드와 알맞은 뜻 카드를 찾아 보세요",
  nextLabel = "다음으로",
  onComplete
}) => {
  const activePairs = useMemo(() => {
    const seen = new Set<string>();
    const unique: MemoryFlipPair[] = [];
    for (const p of pairs) {
      const k = p.word.toLowerCase();
      if (!k || seen.has(k)) continue;
      seen.add(k);
      unique.push(p);
      if (unique.length >= 4) break;
    }
    return unique;
  }, [pairs]);

  const deck = useMemo<FlipCardItem[]>(() => {
    const cards: FlipCardItem[] = [];
    for (const p of activePairs) {
      cards.push({
        cardId: `${p.id}_word`,
        pairId: p.id,
        side: "word",
        word: p.word,
        meaningKr: p.meaningKr,
        imageUrl: p.imageUrl,
        isHeartWord: p.isHeartWord,
        heartPart: p.heartPart
      });
      cards.push({
        cardId: `${p.id}_meaning`,
        pairId: p.id,
        side: "meaning",
        word: p.word,
        meaningKr: p.meaningKr,
        imageUrl: p.imageUrl,
        isHeartWord: p.isHeartWord,
        heartPart: p.heartPart
      });
    }
    return shuffle(cards);
  }, [activePairs]);

  const [flippedIds, setFlippedIds] = useState<string[]>([]);
  const [matchedPairIds, setMatchedPairIds] = useState<string[]>([]);
  const [mismatchIds, setMismatchIds] = useState<string[]>([]);
  const [missedPairSet, setMissedPairSet] = useState<string[]>([]);
  const [locked, setLocked] = useState(false);

  const flipTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setFlippedIds([]);
    setMatchedPairIds([]);
    setMismatchIds([]);
    setMissedPairSet([]);
    setLocked(false);
    return () => {
      if (flipTimerRef.current !== null) {
        window.clearTimeout(flipTimerRef.current);
      }
    };
  }, [deck]);

  const allMatched = activePairs.length > 0 && matchedPairIds.length === activePairs.length;

  const handleFlip = (card: FlipCardItem) => {
    if (locked) return;
    if (matchedPairIds.includes(card.pairId)) return;
    if (flippedIds.includes(card.cardId)) return;

    if (card.side === "word") {
      speakEnglish(card.word, 0.82, 1.02);
    }

    const nextFlipped = [...flippedIds, card.cardId];
    setFlippedIds(nextFlipped);

    if (nextFlipped.length < 2) return;

    const first = deck.find((c) => c.cardId === nextFlipped[0]);
    if (!first) return;

    setLocked(true);
    if (first.pairId === card.pairId && first.side !== card.side) {
      // Matched pair
      playSoftTone(820, 0.14);
      window.setTimeout(() => {
        speakEnglish(card.word, 0.82, 1.02);
      }, 180);
      flipTimerRef.current = window.setTimeout(() => {
        setMatchedPairIds((prev) =>
          prev.includes(card.pairId) ? prev : [...prev, card.pairId]
        );
        setFlippedIds([]);
        setLocked(false);
      }, 420);
    } else {
      // Mismatch — show softly in danger tone for 900ms, then flip back
      playSoftTone(280, 0.14);
      setMismatchIds([first.cardId, card.cardId]);
      setMissedPairSet((prev) => {
        const next = new Set(prev);
        next.add(first.pairId);
        next.add(card.pairId);
        return Array.from(next);
      });
      flipTimerRef.current = window.setTimeout(() => {
        setMismatchIds([]);
        setFlippedIds([]);
        setLocked(false);
      }, 900);
    }
  };

  const handleFinish = () => {
    const missed = new Set(missedPairSet);
    const results = activePairs.map((p) => ({
      word: p.word,
      ok: !missed.has(p.id)
    }));
    onComplete(results);
  };

  return (
    <div className="bg-white/95 border border-[#e5dcc9] rounded-3xl p-5 sm:p-8 shadow-sm space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900">{title}</h3>
          <p className="text-sm text-slate-600 mt-1">{subtitle}</p>
        </div>
        <span className="text-sm font-bold text-slate-600 tabular-nums">
          짝 맞춘 카드 {matchedPairIds.length} / {activePairs.length}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        {deck.map((card) => {
          const isMatched = matchedPairIds.includes(card.pairId);
          const isFlipped = flippedIds.includes(card.cardId);
          const isMismatch = mismatchIds.includes(card.cardId);
          const faceUp = isMatched || isFlipped || isMismatch;

          let cardCls =
            "bg-sky-50 border-2 border-sky-200 hover:border-sky-400 hover:bg-sky-100/70 cursor-pointer";
          if (isMatched) {
            cardCls = "bg-success-50 border-2 border-success-500 text-success-900 cursor-default";
          } else if (isMismatch) {
            cardCls = "bg-danger-50 border-2 border-danger-400 text-danger-900 cursor-default";
          } else if (isFlipped) {
            cardCls = "bg-white border-2 border-sky-500 text-slate-900 shadow-sm cursor-default";
          }

          return (
            <button
              key={card.cardId}
              type="button"
              disabled={locked || isMatched}
              onClick={() => handleFlip(card)}
              className={`min-h-[116px] sm:min-h-[132px] rounded-2xl p-3 sm:p-4 flex flex-col items-center justify-center gap-1.5 transition-all select-none ${cardCls}`}
            >
              {!faceUp ? (
                <div className="flex flex-col items-center justify-center gap-1.5 text-sky-600/80">
                  <Droplets className="w-7 h-7" />
                </div>
              ) : card.side === "word" ? (
                <div className="flex flex-col items-center gap-1">
                  <span className="storybook-font text-2xl sm:text-3xl font-black leading-none text-center">
                    <HeartWordText
                      word={card.word}
                      heartPart={card.heartPart}
                      isHeartWord={card.isHeartWord}
                    />
                  </span>
                  {isMatched && <Check className="w-4 h-4 text-success-700 mt-1" />}
                </div>
              ) : (
                <div className="flex flex-col items-center gap-1.5 text-center">
                  {card.imageUrl && (
                    <img
                      src={card.imageUrl}
                      alt=""
                      className="w-11 h-11 rounded-xl object-contain bg-[#fdfaf2] border border-[#e5dcc9] p-0.5"
                    />
                  )}
                  <span className="text-sm sm:text-base font-extrabold leading-snug">
                    {card.meaningKr}
                  </span>
                  {isMatched && <Check className="w-4 h-4 text-success-700" />}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {allMatched && (
        <div className="pt-3 border-t border-[#e5dcc9] flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-base font-extrabold text-success-800">
            모든 카드의 짝을 맞췄어요.
          </div>
          <button
            type="button"
            onClick={handleFinish}
            className="w-full sm:w-auto px-8 py-3.5 rounded-2xl btn-water-glass text-base font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {nextLabel}
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      )}
    </div>
  );
};
