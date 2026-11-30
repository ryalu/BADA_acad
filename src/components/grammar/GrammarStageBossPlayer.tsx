import React, { useMemo, useState } from "react";
import { Award, ArrowRight } from "lucide-react";
import type { BookGrammarData, StudentGrammarState, StudentUser } from "../../types";
import { GRAMMAR_STAGES } from "../../data/grammarCurriculum";
import { buildStageBossRounds } from "../../data/grammarPracticePools";
import { GrammarGameRoundView } from "./GrammarGameRoundView";
import { playSoftTone, speakPopoKorean } from "../../utils/speech";

interface GrammarStageBossPlayerProps {
  userId: string;
  stage: number;
  weakTags: Record<string, number>;
  bookGrammar?: BookGrammarData;
  onBossCompleted: (payload: { state: StudentGrammarState; user?: StudentUser }) => void;
  onBackHome: () => void;
}

/**
 * Interleaved 8-round Stage Graduation Boss Challenge (ZERO emojis).
 * 75%+ first-try accuracy (6/8) unlocks Stage + 1 starting tomorrow; enforces 1 attempt/day.
 */
export const GrammarStageBossPlayer: React.FC<GrammarStageBossPlayerProps> = ({
  userId,
  stage,
  weakTags,
  bookGrammar,
  onBossCompleted,
  onBackHome
}) => {
  const [started, setStarted] = useState(false);
  const [idx, setIdx] = useState(0);
  const [firstTryCorrect, setFirstTryCorrect] = useState(0);
  const [missedTags, setMissedTags] = useState<string[]>([]);
  const [finished, setFinished] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{
    passed: boolean;
    nextStage: number;
    finalCorrect: number;
  }>({
    passed: false,
    nextStage: stage,
    finalCorrect: 0
  });

  const stageMeta = GRAMMAR_STAGES.find((s) => s.stage === stage) || GRAMMAR_STAGES[0];
  const rounds = useMemo(
    () => buildStageBossRounds(stage, weakTags, bookGrammar),
    [stage, weakTags, bookGrammar]
  );

  const handlePassRound = async (missedOnce: boolean, weakTag: string) => {
    const nextCorrect = missedOnce ? firstTryCorrect : firstTryCorrect + 1;
    const nextWeak = missedOnce && weakTag ? [...missedTags, weakTag] : missedTags;
    if (!missedOnce) setFirstTryCorrect(nextCorrect);
    if (missedOnce && weakTag) setMissedTags(nextWeak);

    if (idx + 1 < rounds.length) {
      setIdx(idx + 1);
      return;
    }

    setFinished(true);
    setSaving(true);
    playSoftTone(960, 0.28);
    try {
      const res = await fetch("/api/grammar/stage-boss-complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId,
          stage,
          firstTryCorrect: nextCorrect,
          totalRounds: rounds.length,
          weakTags: nextWeak,
          earnedStars: 20
        })
      });
      const data = await res.json();
      const passed = Boolean(data.passed);
      const nextStage = Number(data.nextStage) || stage;
      setResult({ passed, nextStage, finalCorrect: nextCorrect });

      if (passed) {
        void speakPopoKorean(`와! ${stage}단계를 모두 졸업했어요! 정말 멋져요!`);
      } else {
        void speakPopoKorean("끝까지 도전한 모습이 정말 멋져요! 내일 다시 해보자!");
      }

      if (res.ok && data.ok && data.state) {
        onBossCompleted({ state: data.state, user: data.user });
      }
    } finally {
      setSaving(false);
    }
  };

  if (!started) {
    const passCount = Math.ceil(rounds.length * 0.75);
    return (
      <div className="card-clear-glass rounded-3xl p-8 text-center space-y-5 max-w-2xl mx-auto">
        <div className="w-20 h-20 rounded-full surface-water-glass border-2 border-sky-300 flex items-center justify-center mx-auto shadow-sm">
          <Award className="w-10 h-10 text-sky-700" />
        </div>
        <div className="space-y-2">
          <div className="text-xs font-extrabold text-sky-800">Stage {stage} 종합 챌린지</div>
          <h2 className="text-2xl font-black text-slate-900">{stageMeta.titleKr} 마무리 놀이</h2>
          <p className="text-sm font-bold text-slate-600 leading-relaxed">
            지금까지 배운 모든 내용을 섞어서 {rounds.length}문제를 풀어요.
            <br />
            {passCount}문제 이상 한 번에 맞히면 다음 단계로 올라가요!
          </p>
        </div>
        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={() => setStarted(true)}
            className="px-8 py-3.5 rounded-2xl btn-water-glass text-base font-extrabold inline-flex items-center gap-2"
          >
            도전 시작하기
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  if (finished) {
    const { passed, nextStage, finalCorrect } = result;
    return (
      <div className="card-clear-glass rounded-3xl p-8 text-center space-y-5 max-w-2xl mx-auto">
        <div className="animate-popo-stamp w-36 h-36 mx-auto rounded-full border-4 border-double border-sky-600 bg-white/85 flex flex-col items-center justify-center gap-1.5 shadow-lg">
          <img
            src="/assets/popo-3d.jpg"
            alt="포포 도장"
            className="w-16 h-16 rounded-full object-cover border-2 border-sky-400"
          />
          <span className="text-sm font-black text-sky-900">
            {passed ? `Stage ${stage} 졸업` : "멋진 도전"}
          </span>
        </div>

        <div className="space-y-1.5">
          <h2 className="text-2xl font-black text-slate-900">
            {passed
              ? `Stage ${stage} 종합 챌린지 통과!`
              : `오늘도 끝까지 잘 풀었어요 (${finalCorrect} / ${rounds.length})`}
          </h2>
          <p className="text-sm font-bold text-slate-600">
            {passed
              ? `한 번에 맞힌 문제 ${finalCorrect} / ${rounds.length} · 내일부터 Stage ${nextStage} 탐험이 시작돼요.`
              : "내일 다시 도전해서 다음 단계로 올라가 봐요."}
          </p>
        </div>

        <div className="flex justify-center pt-1">
          <button
            type="button"
            disabled={saving}
            onClick={onBackHome}
            className="px-7 py-3.5 rounded-2xl btn-water-glass text-base font-extrabold"
          >
            {saving ? "저장 중..." : "학습 맵으로 돌아가기"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      <div className="flex items-center justify-between gap-2 px-1">
        <h2 className="text-lg font-black text-slate-900">Stage {stage} 종합 챌린지</h2>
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
