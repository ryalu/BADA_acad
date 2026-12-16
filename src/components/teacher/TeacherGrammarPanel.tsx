import React, { useEffect, useState } from "react";
import { Award, CheckCircle2, Layers, RotateCcw, Save } from "lucide-react";
import type { StudentGrammarState, StudentUser } from "../../types";
import { GRAMMAR_STAGES, getUnitById, getUnitsByStage } from "../../data/grammarCurriculum";
import { playSoftTone } from "../../utils/speech";

interface TeacherGrammarPanelProps {
  student: StudentUser;
}

/**
 * Teacher coaching panel card displaying the student's 10-Stage Grammar level,
 * 3-day unit mastery cycle, Stage Boss graduation status, daily override, and weak tags.
 */
export const TeacherGrammarPanel: React.FC<TeacherGrammarPanelProps> = ({ student }) => {
  const [grammarState, setGrammarState] = useState<StudentGrammarState | null>(null);
  const [stageSelect, setStageSelect] = useState<number>(1);
  const [unitSelect, setUnitSelect] = useState<string>("s1_u1");
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch(
          `/api/grammar/state?userId=${encodeURIComponent(student.id)}&bookId=${encodeURIComponent(
            student.current_book_id || ""
          )}`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (active && data.ok) {
          setGrammarState({
            progress: data.progress,
            todayKst: data.todayKst,
            warmupDoneToday: data.warmupDoneToday,
            lessonDoneToday: data.lessonDoneToday,
            stageBossReady: Boolean(data.stageBossReady),
            currentUnitDay: Number(data.currentUnitDay || 1) as 1 | 2 | 3,
            bookGrammar: data.bookGrammar
          });
          setStageSelect(data.progress.current_stage || 1);
          setUnitSelect(data.progress.current_unit_id || "s1_u1");
          setSavedMsg("");
        }
      } catch {
        // ignore network errors
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [student.id, student.current_book_id]);

  const applySettings = async (
    opts: {
      resetWeakTags?: boolean;
      resetTodayLesson?: boolean;
      resetCurrentUnitDay?: boolean;
      markCurrentUnitMastered?: boolean;
    },
    successLabel: string
  ) => {
    setSaving(true);
    setSavedMsg("");
    try {
      const res = await fetch("/api/grammar/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: student.id,
          currentStage: stageSelect,
          currentUnitId: unitSelect,
          ...opts
        })
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setGrammarState({
          progress: data.progress,
          todayKst: data.todayKst,
          warmupDoneToday: data.warmupDoneToday,
          lessonDoneToday: data.lessonDoneToday,
          stageBossReady: Boolean(data.stageBossReady),
          currentUnitDay: Number(data.currentUnitDay || 1) as 1 | 2 | 3,
          bookGrammar: data.bookGrammar
        });
        setStageSelect(data.progress.current_stage || stageSelect);
        setUnitSelect(data.progress.current_unit_id || unitSelect);
        setSavedMsg(successLabel);
        playSoftTone(820, 0.14);
      }
    } finally {
      setSaving(false);
    }
  };

  if (!grammarState) return null;

  const { progress, warmupDoneToday, lessonDoneToday, stageBossReady, currentUnitDay } =
    grammarState;
  const stageUnits = getUnitsByStage(stageSelect);
  const activeUnit = getUnitById(progress.current_unit_id);
  const currentMastery = progress.unit_mastery?.[progress.current_unit_id];
  const daysDone = Number(currentMastery?.days_done) || 0;
  const weakList = Object.entries(progress.weak_tags || {})
    .sort((a, b) => Number(b[1]) - Number(a[1]))
    .slice(0, 6);

  return (
    <div className="pt-6 border-t border-[#e5dcc9] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-sky-700" />
          <div>
            <h3 className="text-base font-bold text-slate-900">문장 · 문법 10단계 맞춤 배정</h3>
            <p className="text-xs text-slate-500">
              유닛당 3일 반복(만나기 · 익히기 · 통과 챌린지) 및 Stage 종합 보스전 현황입니다.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`px-2.5 py-1 rounded-full font-bold border ${
              stageBossReady
                ? "bg-amber-50 border-amber-300 text-amber-900"
                : "bg-sky-50 border-sky-200 text-sky-900"
            }`}
          >
            {stageBossReady
              ? `Stage ${progress.current_stage} 종합 보스전 대기`
              : `${activeUnit?.titleKr || progress.current_unit_id} · ${currentUnitDay}일차 (${daysDone}/3일)`}
          </span>
          <span
            className={`px-2.5 py-1 rounded-full font-bold border ${
              warmupDoneToday
                ? "bg-success-50 border-success-200 text-success-700"
                : "bg-slate-50 border-slate-200 text-slate-500"
            }`}
          >
            {warmupDoneToday ? "오늘 5분 워밍업 완료" : "오늘 워밍업 미완료"}
          </span>
          <span
            className={`px-2.5 py-1 rounded-full font-bold border ${
              lessonDoneToday
                ? "bg-sky-50 border-sky-200 text-sky-800"
                : "bg-slate-50 border-slate-200 text-slate-500"
            }`}
          >
            {lessonDoneToday ? "오늘 회차 완료" : "오늘 회차 미완료"}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 font-bold text-amber-800">
            누적 별 {progress.total_stars} · 마스터 {progress.completed_units.length}개
          </span>
        </div>
      </div>

      {/* Stage 1-4 Boss Status Strip */}
      <div className="flex flex-wrap items-center gap-2">
        {[1, 2, 3, 4].map((stNum) => {
          const bossRec = progress.stage_boss?.[String(stNum)];
          const passed = Boolean(bossRec?.passed);
          return (
            <span
              key={stNum}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border inline-flex items-center gap-1 ${
                passed
                  ? "bg-success-50 border-success-200 text-success-800"
                  : "bg-white border-[#e5dcc9] text-slate-500"
              }`}
            >
              <Award className="w-3 h-3" />
              Stage {stNum} 보스전 {passed ? `통과 (${bossRec?.best_accuracy || 100}%)` : "미통과"}
            </span>
          );
        })}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-[#fbf8f2]/75 border border-[#e5dcc9] rounded-2xl p-4">
        <div className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                문법 단계 (Stage 1~10)
              </label>
              <select
                value={stageSelect}
                onChange={(e) => {
                  const nextS = Number(e.target.value);
                  setStageSelect(nextS);
                  const firstU = getUnitsByStage(nextS)[0]?.id || `s${nextS}_u1`;
                  setUnitSelect(firstU);
                }}
                className="w-full px-3 py-2 rounded-xl border border-[#e5dcc9] bg-white text-xs font-bold"
              >
                {GRAMMAR_STAGES.map((st) => (
                  <option key={st.stage} value={st.stage}>
                    Stage {st.stage} · {st.titleKr} ({st.ready ? "학습 가능" : "예정"})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                현재 추천 유닛
              </label>
              <select
                value={unitSelect}
                onChange={(e) => setUnitSelect(e.target.value)}
                disabled={stageUnits.length === 0}
                className="w-full px-3 py-2 rounded-xl border border-[#e5dcc9] bg-white text-xs font-bold disabled:opacity-60"
              >
                {stageUnits.length > 0 ? (
                  stageUnits.map((u) => {
                    const m = progress.unit_mastery?.[u.id];
                    const statusSuffix = m?.mastered
                      ? " [마스터]"
                      : (m?.days_done || 0) > 0
                        ? ` [${m?.days_done}/3일]`
                        : "";
                    return (
                      <option key={u.id} value={u.id}>
                        {u.stage}-{u.order}. {u.titleKr}
                        {statusSuffix}
                      </option>
                    );
                  })
                ) : (
                  <option value={unitSelect}>2·3차 확장 예정 단계</option>
                )}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => applySettings({}, `Stage ${stageSelect} 배정을 저장했습니다.`)}
              className="px-4 py-1.5 rounded-full btn-slate-glass text-xs font-bold inline-flex items-center gap-1"
            >
              <Save className="w-3.5 h-3.5" />
              단계 저장
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                applySettings(
                  { markCurrentUnitMastered: true },
                  "현재 유닛을 마스터 처리하고 다음 단계로 넘겼습니다."
                )
              }
              className="px-3.5 py-1.5 rounded-full bg-white border border-[#e5dcc9] hover:bg-slate-50 text-xs font-bold text-slate-700"
            >
              현재 유닛 마스터 처리
            </button>
            {lessonDoneToday && (
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  applySettings(
                    { resetTodayLesson: true },
                    "오늘 회차 완료를 초기화했습니다. 학생이 오늘 한 번 더 진행할 수 있습니다."
                  )
                }
                className="px-3.5 py-1.5 rounded-full bg-amber-50 border border-amber-200 hover:bg-amber-100 text-xs font-bold text-amber-900 inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" /> 오늘 완료 초기화
              </button>
            )}
            {savedMsg && (
              <span className="text-xs font-semibold text-sky-700 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> {savedMsg}
              </span>
            )}
          </div>
        </div>

        <div className="space-y-2 md:border-l md:border-[#e5dcc9] md:pl-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700">
              자주 틀리는 문법 포인트 (3회 연속 정답 시 졸업)
            </span>
            {weakList.length > 0 && (
              <button
                type="button"
                disabled={saving}
                onClick={() => applySettings({ resetWeakTags: true }, "취약 태그를 초기화했습니다.")}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-slate-800"
              >
                <RotateCcw className="w-3 h-3" /> 초기화
              </button>
            )}
          </div>
          {weakList.length === 0 ? (
            <p className="text-xs text-slate-500">아직 누적된 문법 오답 포인트가 없습니다.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {weakList.map(([tag, cnt]) => {
                const streak = Number(progress.weak_streaks?.[tag] || 0);
                return (
                  <span
                    key={tag}
                    className="px-2.5 py-1 rounded-full bg-danger-50 border border-danger-200 text-xs font-bold text-danger-800"
                  >
                    {tag} ({cnt}회{streak > 0 ? ` · 연속정답 ${streak}/3` : ""})
                  </span>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
