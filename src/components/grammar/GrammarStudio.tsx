import React, { useEffect, useState } from "react";
import type { Book, StudentGrammarState, StudentUser } from "../../types";
import {
  getUnitById,
  getUnitsByStage,
  isWarmupUnlocked
} from "../../data/grammarCurriculum";
import { DailyGrammarGym } from "./DailyGrammarGym";
import { GrammarUnitPlayer } from "./GrammarUnitPlayer";
import { GrammarStageBossPlayer } from "./GrammarStageBossPlayer";

interface GrammarStudioProps {
  user: StudentUser;
  book?: Book;
  onUserUpdated?: (user: StudentUser) => void;
  onCompleteToday?: () => Promise<void> | void;
  onBackHome: () => void;
}

type StudioMode =
  | { kind: "daily_done" }
  | { kind: "warmup" }
  | { kind: "boss" }
  | { kind: "unit"; unitId: string; dayNum: 1 | 2 | 3 }
  | { kind: "preparing" };

/**
 * Direct-Play Student Grammar Studio (No Student Roadmap / 1 Session Per Day / Zero Emojis):
 * 1) If today's session is already finished -> displays calm tomorrow preview card.
 * 2) If Warm-Up is unlocked and pending -> runs 5-Minute Warm-Up immediately.
 * 3) Transitions straight into Stage Boss Challenge (when ready) or assigned Unit Day (1/2/3).
 */
export const GrammarStudio: React.FC<GrammarStudioProps> = ({
  user,
  book,
  onUserUpdated,
  onCompleteToday,
  onBackHome
}) => {
  const [state, setState] = useState<StudentGrammarState | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeMode, setActiveMode] = useState<StudioMode>({
    kind: "unit",
    unitId: "s1_u1",
    dayNum: 1
  });

  useEffect(() => {
    let active = true;
    const loadState = async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/grammar/state?userId=${encodeURIComponent(user.id)}&bookId=${encodeURIComponent(
            book?.id || user.current_book_id || ""
          )}`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (active && data.ok) {
          const next: StudentGrammarState = {
            progress: data.progress,
            todayKst: data.todayKst,
            warmupDoneToday: data.warmupDoneToday,
            lessonDoneToday: data.lessonDoneToday,
            stageBossReady: Boolean(data.stageBossReady),
            currentUnitDay: Number(data.currentUnitDay || 1) as 1 | 2 | 3,
            bookGrammar: data.bookGrammar
          };
          setState(next);

          const assignedUnit =
            getUnitById(next.progress.current_unit_id) ||
            getUnitsByStage(Math.min(4, Math.max(1, next.progress.current_stage || 1)))[0];
          const needsWarmup = isWarmupUnlocked(next.progress) && !next.warmupDoneToday;

          if (next.lessonDoneToday) {
            setActiveMode({ kind: "daily_done" });
          } else if (needsWarmup) {
            setActiveMode({ kind: "warmup" });
          } else if (next.stageBossReady) {
            setActiveMode({ kind: "boss" });
          } else if (
            next.progress.current_stage >= 5 &&
            !getUnitById(next.progress.current_unit_id)
          ) {
            setActiveMode({ kind: "preparing" });
          } else {
            setActiveMode({
              kind: "unit",
              unitId: assignedUnit?.id || "s1_u1",
              dayNum: next.currentUnitDay
            });
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadState();
    return () => {
      active = false;
    };
  }, [user.id, book?.id, user.current_book_id]);

  if (loading || !state) {
    return (
      <div className="py-12 text-center space-y-3">
        <img
          src="/assets/popo-3d.jpg"
          alt="포포"
          className="w-16 h-16 rounded-full object-cover mx-auto animate-popo-swim border-2 border-cyan-300"
        />
        <p className="text-sm font-bold text-slate-700">오늘의 탐험을 준비하고 있어요...</p>
      </div>
    );
  }

  const { progress, bookGrammar, stageBossReady, currentUnitDay } = state;
  const fallbackUnit =
    getUnitById(progress.current_unit_id) ||
    getUnitsByStage(Math.min(4, Math.max(1, progress.current_stage || 1)))[0] ||
    getUnitsByStage(1)[0];

  if (activeMode.kind === "daily_done") {
    let tomorrowNote = "내일 새로운 놀이가 기다리고 있어요.";
    if (stageBossReady) {
      tomorrowNote = `내일은 Stage ${progress.current_stage} 종합 챌린지에 도전해요.`;
    } else if (progress.current_stage >= 5 && !getUnitById(progress.current_unit_id)) {
      tomorrowNote = `Stage ${progress.current_stage} 내용을 준비하고 있어요.`;
    } else if (fallbackUnit) {
      tomorrowNote = `내일은 '${fallbackUnit.titleKr}' ${currentUnitDay}일차 놀이를 진행해요.`;
    }

    return (
      <div className="card-clear-glass rounded-3xl p-8 text-center space-y-5 max-w-xl mx-auto">
        <div className="animate-popo-stamp w-36 h-36 mx-auto rounded-full border-4 border-double border-sky-600 bg-white/85 flex flex-col items-center justify-center gap-1.5 shadow-lg">
          <img
            src="/assets/popo-3d.jpg"
            alt="포포 도장"
            className="w-16 h-16 rounded-full object-cover border-2 border-sky-400"
          />
          <span className="text-sm font-black text-sky-900">오늘 탐험 완료</span>
        </div>
        <div className="space-y-1.5">
          <h2 className="text-2xl font-black text-slate-900">오늘의 문법 탐험을 완료했어요</h2>
          <p className="text-sm font-bold text-slate-600">{tomorrowNote}</p>
        </div>
        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={onBackHome}
            className="px-7 py-3.5 rounded-2xl btn-water-glass text-base font-extrabold"
          >
            학습 맵으로 돌아가기
          </button>
        </div>
      </div>
    );
  }

  if (activeMode.kind === "warmup") {
    return (
      <DailyGrammarGym
        userId={user.id}
        currentStage={progress.current_stage}
        weakTags={progress.weak_tags}
        bookGrammar={bookGrammar}
        isBossNext={stageBossReady}
        onWarmupSaved={(next) => setState(next)}
        onGoToLesson={() => {
          if (state.stageBossReady) {
            setActiveMode({ kind: "boss" });
          } else if (progress.current_stage >= 5 && !getUnitById(progress.current_unit_id)) {
            setActiveMode({ kind: "preparing" });
          } else {
            setActiveMode({
              kind: "unit",
              unitId: fallbackUnit.id,
              dayNum: state.currentUnitDay
            });
          }
        }}
      />
    );
  }

  if (activeMode.kind === "boss") {
    return (
      <GrammarStageBossPlayer
        userId={user.id}
        stage={progress.current_stage}
        weakTags={progress.weak_tags}
        bookGrammar={bookGrammar}
        onBossCompleted={async ({ state: nextState, user: updatedUser }) => {
          setState(nextState);
          if (updatedUser && onUserUpdated) {
            onUserUpdated(updatedUser);
          } else if (onCompleteToday) {
            await onCompleteToday();
          }
        }}
        onBackHome={onBackHome}
      />
    );
  }

  if (activeMode.kind === "preparing") {
    return (
      <div className="card-clear-glass rounded-3xl p-8 text-center space-y-5 max-w-xl mx-auto">
        <img
          src="/assets/popo-3d.jpg"
          alt="포포"
          className="w-20 h-20 rounded-full object-cover mx-auto border-4 border-sky-300 shadow-sm"
        />
        <div className="space-y-1.5">
          <h2 className="text-xl font-black text-slate-900">
            Stage {progress.current_stage} 내용을 준비하고 있어요
          </h2>
          <p className="text-sm font-bold text-slate-600">
            새로운 단계가 열릴 때까지 Stage 4 놀이를 복습하며 기다려 주세요.
          </p>
        </div>
        <div className="flex justify-center">
          <button
            type="button"
            onClick={onBackHome}
            className="px-7 py-3 rounded-2xl btn-water-glass text-sm font-extrabold"
          >
            학습 맵으로 돌아가기
          </button>
        </div>
      </div>
    );
  }

  const unit = getUnitById(activeMode.unitId) || fallbackUnit;
  return (
    <GrammarUnitPlayer
      key={`${unit.id}-day-${activeMode.dayNum}`}
      userId={user.id}
      unit={unit}
      dayNum={activeMode.dayNum}
      book={book}
      bookGrammar={bookGrammar}
      onUnitCompleted={async ({ state: nextState, user: updatedUser }) => {
        setState(nextState);
        if (updatedUser && onUserUpdated) {
          onUserUpdated(updatedUser);
        } else if (onCompleteToday) {
          await onCompleteToday();
        }
      }}
      onBackHome={onBackHome}
    />
  );
};
