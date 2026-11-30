import React, { useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import type { BookGrammarData, StudentGrammarState } from "../../types";
import { GRAMMAR_UNITS, type GrammarGameRound } from "../../data/grammarCurriculum";
import {
  buildLiveBookRoundForUnit,
  getAllPracticeRoundsForUnit
} from "../../data/grammarPracticePools";
import { GrammarGameRoundView } from "./GrammarGameRoundView";
import { playSoftTone, speakPopoKorean } from "../../utils/speech";

interface DailyGrammarGymProps {
  userId: string;
  currentStage: number;
  weakTags: Record<string, number>;
  bookGrammar?: BookGrammarData;
  isBossNext?: boolean;
  onWarmupSaved: (nextState: StudentGrammarState) => void;
  onGoToLesson: () => void;
}

/**
 * Daily 5-Minute Grammar Gym (2 + 2 + 1 Spaced Repetition, ZERO emojis):
 * - Up to 2 live rounds from current storybook sentences
 * - Up to 2 rounds prioritizing weak tags & current stage review
 * - 1 earlier-stage review round (for Stage 2+ learners)
 * Tracks cleanTags alongside weakTags so 3 consecutive clean hits graduate a weak tag.
 */
export const DailyGrammarGym: React.FC<DailyGrammarGymProps> = ({
  userId,
  currentStage,
  weakTags,
  bookGrammar,
  isBossNext = false,
  onWarmupSaved,
  onGoToLesson
}) => {
  const [idx, setIdx] = useState(0);
  const [missedTags, setMissedTags] = useState<string[]>([]);
  const [cleanTags, setCleanTags] = useState<string[]>([]);
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);

  const rounds: GrammarGameRound[] = useMemo(() => {
    const out: GrammarGameRound[] = [];
    const usedPrompts = new Set<string>();
    const cappedStage = Math.max(1, Math.min(4, currentStage));

    const addUnique = (r: GrammarGameRound | null | undefined) => {
      if (!r || usedPrompts.has(r.promptKr)) return false;
      usedPrompts.add(r.promptKr);
      out.push(r);
      return true;
    };

    // 1) Up to 2 live storybook rounds
    const bookSents = bookGrammar?.sentences || [];
    for (const bs of bookSents.slice(0, 2)) {
      const pseudoUnit =
        GRAMMAR_UNITS.find((u) => u.stage === cappedStage) || GRAMMAR_UNITS[0];
      const liveRound = buildLiveBookRoundForUnit(pseudoUnit, {
        version: bookGrammar?.version || 1,
        sentences: [bs]
      });
      if (!addUnique(liveRound)) {
        const fallbackIdx = bs.tokens.findIndex(
          (t) => t.pos === "verb_action" || t.pos === "verb_be"
        );
        if (fallbackIdx >= 0) {
          addUnique({
            type: "bubble_tap",
            mode: "find_target",
            promptKr: "책 속 문장에서 움직임·다리 말 방울을 눌러 보세요",
            words: bs.tokens.map((t) => t.word),
            targetIndices: [fallbackIdx],
            badgeColor: "rose",
            wrongHintKr: "주인공이 무엇을 하거나 어떤 상태인지 알려주는 단어를 눌러 보세요.",
            weakTag: "동사 찾기"
          });
        }
      }
    }

    const priorityRank = (t: GrammarGameRound["type"]) =>
      t === "drag_sort" || t === "drag_scene" || t === "drag_jump"
        ? 2
        : t === "drag_train" || t === "bubble_tap"
          ? 1
          : 0;

    const sortByWeakAndVariety = (pool: GrammarGameRound[]) =>
      [...pool].sort((a, b) => {
        const sA = Number(weakTags?.[a.weakTag] || 0);
        const sB = Number(weakTags?.[b.weakTag] || 0);
        if (sB !== sA) return sB - sA;
        return priorityRank(b.type) - priorityRank(a.type);
      });

    // 2) Up to 2 rounds prioritizing weak tags from unlocked units
    const unlockedPool = GRAMMAR_UNITS.filter((u) => u.stage <= cappedStage).flatMap((u) =>
      getAllPracticeRoundsForUnit(u)
    );
    const targetAfterWeak = Math.min(4, out.length + 2);
    for (const cand of sortByWeakAndVariety(unlockedPool)) {
      if (out.length >= targetAfterWeak) break;
      addUnique(cand);
    }

    // 3) 1 spaced review round from an earlier Stage (if Stage >= 2)
    if (cappedStage >= 2 && out.length < 5) {
      const earlierPool = GRAMMAR_UNITS.filter((u) => u.stage < cappedStage).flatMap((u) =>
        getAllPracticeRoundsForUnit(u)
      );
      for (const cand of sortByWeakAndVariety(earlierPool)) {
        if (out.length >= 5) break;
        if (addUnique(cand)) break;
      }
    }

    // Fill up to 5 total rounds if still short
    for (const cand of sortByWeakAndVariety(unlockedPool)) {
      if (out.length >= 5) break;
      addUnique(cand);
    }

    return out.slice(0, 5);
  }, [bookGrammar, currentStage, weakTags]);

  const handlePassRound = async (missedOnce: boolean, weakTag: string) => {
    const nextWeak = missedOnce && weakTag ? [...missedTags, weakTag] : missedTags;
    const nextClean = !missedOnce && weakTag ? [...cleanTags, weakTag] : cleanTags;
    if (missedOnce && weakTag) setMissedTags(nextWeak);
    if (!missedOnce && weakTag) setCleanTags(nextClean);

    if (idx + 1 < rounds.length) {
      setIdx(idx + 1);
      return;
    }

    setDone(true);
    setSaving(true);
    playSoftTone(920, 0.22);
    void speakPopoKorean("워밍업 끝! 이제 오늘 단계로 놀아볼까요?");
    try {
      const res = await fetch("/api/grammar/warmup-complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId,
          weakTags: nextWeak,
          cleanTags: nextClean,
          earnedStars: 5
        })
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        onWarmupSaved({
          progress: data.progress,
          todayKst: data.todayKst,
          warmupDoneToday: data.warmupDoneToday,
          lessonDoneToday: data.lessonDoneToday,
          stageBossReady: Boolean(data.stageBossReady),
          currentUnitDay: Number(data.currentUnitDay || 1) as 1 | 2 | 3,
          bookGrammar: data.bookGrammar
        });
      }
    } finally {
      setSaving(false);
    }
  };

  if (done) {
    return (
      <div className="card-clear-glass rounded-3xl p-8 text-center space-y-5 max-w-2xl mx-auto">
        <img
          src="/assets/popo-3d.jpg"
          alt="포포"
          className="w-24 h-24 rounded-full object-cover mx-auto border-4 border-sky-300 shadow-md"
        />
        <div className="space-y-1.5">
          <h2 className="text-2xl font-black text-slate-900">
            워밍업 끝! 이제 오늘 단계를 시작해 볼까요?
          </h2>
          <p className="text-sm font-bold text-slate-600">
            머리가 말랑말랑해졌어요. 바로 다음 놀이를 진행해 보세요.
          </p>
        </div>

        <div className="flex justify-center pt-1">
          <button
            type="button"
            disabled={saving}
            onClick={onGoToLesson}
            className="px-7 py-3.5 rounded-2xl btn-water-glass text-base font-extrabold inline-flex items-center gap-2"
          >
            {saving
              ? "저장 중..."
              : isBossNext
                ? "Stage 종합 챌린지 시작하기"
                : "오늘 단계 시작하기"}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      <div className="flex items-center justify-between gap-2 px-1">
        <h2 className="text-lg font-black text-slate-900">5분 워밍업</h2>
        <span className="text-xs font-extrabold text-slate-600">
          {idx + 1} / {rounds.length}
        </span>
      </div>

      {rounds[idx] && (
        <GrammarGameRoundView
          round={rounds[idx]}
          roundNum={idx + 1}
          totalRounds={rounds.length}
          onPassRound={handlePassRound}
        />
      )}
    </div>
  );
};
