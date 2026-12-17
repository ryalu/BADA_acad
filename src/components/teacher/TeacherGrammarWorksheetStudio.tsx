import React, { useEffect, useMemo, useState } from "react";
import { CheckSquare, Printer, Shuffle, Square } from "lucide-react";
import type { StudentGrammarState, StudentUser } from "../../types";
import {
  GRAMMAR_STAGES,
  getUnitsByStage
} from "../../data/grammarCurriculum";
import type { WorksheetNameMode } from "./worksheetPrinter";
import {
  countGrammarWorksheetPages,
  printGrammarWorksheetHtml,
  type GrammarWorksheetScope
} from "./grammarWorksheetPrinter";

interface TeacherGrammarWorksheetStudioProps {
  users: StudentUser[];
  currentUser?: StudentUser;
  nameMode: WorksheetNameMode;
  onSelectStudent: (userId: string) => void;
}

const READY_STAGES = GRAMMAR_STAGES.filter((s) => s.ready);

export const TeacherGrammarWorksheetStudio: React.FC<
  TeacherGrammarWorksheetStudioProps
> = ({ users, currentUser, nameMode, onSelectStudent }) => {
  const [stage, setStage] = useState<number>(1);
  const [scope, setScope] = useState<GrammarWorksheetScope>("unit");
  const [unitId, setUnitId] = useState<string>("s1_u1");
  const [includeConceptSheet, setIncludeConceptSheet] = useState(true);
  const [includePracticeSheet, setIncludePracticeSheet] = useState(true);
  const [includeReviewSheet, setIncludeReviewSheet] = useState(true);
  const [includeAnswerKey, setIncludeAnswerKey] = useState(true);
  const [shuffleSeed, setShuffleSeed] = useState(1);
  const [studentGrammar, setStudentGrammar] = useState<StudentGrammarState | null>(null);

  const stageUnits = useMemo(() => getUnitsByStage(stage), [stage]);

  useEffect(() => {
    if (!stageUnits.some((u) => u.id === unitId) && stageUnits[0]) {
      setUnitId(stageUnits[0].id);
    }
  }, [stage, stageUnits, unitId]);

  useEffect(() => {
    let active = true;
    if (!currentUser?.id) {
      setStudentGrammar(null);
      return;
    }
    const loadState = async () => {
      try {
        const res = await fetch(
          `/api/grammar/state?userId=${encodeURIComponent(currentUser.id)}&bookId=${encodeURIComponent(
            currentUser.current_book_id || ""
          )}`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (active && data.ok) {
          const st: StudentGrammarState = {
            progress: data.progress,
            todayKst: data.todayKst,
            warmupDoneToday: Boolean(data.warmupDoneToday),
            lessonDoneToday: Boolean(data.lessonDoneToday),
            stageBossReady: Boolean(data.stageBossReady),
            currentUnitDay: Number(data.currentUnitDay || 1) as 1 | 2 | 3,
            bookGrammar: data.bookGrammar
          };
          setStudentGrammar(st);
          const curStage = Number(st.progress.current_stage || 1);
          if (READY_STAGES.some((s) => s.stage === curStage)) {
            setStage(curStage);
            if (st.progress.current_unit_id) {
              setUnitId(st.progress.current_unit_id);
            }
          }
        }
      } catch {
        // ignore transient errors
      }
    };
    void loadState();
    return () => {
      active = false;
    };
  }, [currentUser?.id, currentUser?.current_book_id]);

  const applyStudentCurrentLevel = () => {
    if (!studentGrammar) return;
    const st = Number(studentGrammar.progress.current_stage || 1);
    if (READY_STAGES.some((s) => s.stage === st)) {
      setStage(st);
      if (studentGrammar.progress.current_unit_id) {
        setUnitId(studentGrammar.progress.current_unit_id);
      }
    }
  };

  const printOptions = useMemo(
    () => ({
      stage,
      scope,
      unitId,
      includeConceptSheet,
      includePracticeSheet,
      includeReviewSheet,
      includeAnswerKey,
      shuffleSeed,
      studentName: currentUser?.name || "",
      nameMode,
      assetOrigin: typeof window !== "undefined" ? window.location.origin : ""
    }),
    [
      stage,
      scope,
      unitId,
      includeConceptSheet,
      includePracticeSheet,
      includeReviewSheet,
      includeAnswerKey,
      shuffleSeed,
      currentUser?.name,
      nameMode
    ]
  );

  const totalPages = useMemo(
    () => countGrammarWorksheetPages(printOptions),
    [printOptions]
  );

  const handlePrint = () => {
    if (totalPages === 0) return;
    const preOpenedWindow = window.open("", "_blank", "width=1060,height=920");
    printGrammarWorksheetHtml({
      ...printOptions,
      preOpenedWindow
    });
  };

  return (
    <div className="space-y-5">
      <div className="rounded-3xl bg-[#fdfaf2] border border-[#e5dcc9] p-5 md:p-6 space-y-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base md:text-lg font-black text-slate-900">
              문법 개념 · 문제 학습지
            </h3>
            <p className="text-xs font-semibold text-slate-600 mt-0.5">
              1~4단계 핵심 문법 규칙 카드, 원서 문장 찾기, 단계별 문제·복습지 및 정답지를 A4로 출력합니다.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {studentGrammar && (
              <button
                type="button"
                onClick={applyStudentCurrentLevel}
                className="px-3 py-1.5 rounded-full bg-sky-50 border border-sky-200 text-sky-800 text-xs font-bold hover:bg-sky-100 transition cursor-pointer"
              >
                현재 학생 진도 맞추기 (Stage {studentGrammar.progress.current_stage})
              </button>
            )}
            {nameMode === "student" && users.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-600">대상 학생</span>
                <select
                  value={currentUser?.id || users[0]?.id || ""}
                  onChange={(e) => onSelectStudent(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-[#e5dcc9] bg-white text-xs font-bold text-slate-800 focus:outline-none focus:border-sky-500"
                >
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.grade_label})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        {/* Stage selector */}
        <div className="space-y-2">
          <div className="text-xs font-extrabold text-slate-700">1. 문법 단계 선택</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {READY_STAGES.map((st) => {
              const active = st.stage === stage;
              return (
                <button
                  key={st.stage}
                  type="button"
                  onClick={() => setStage(st.stage)}
                  className={`text-left p-3 rounded-2xl border transition cursor-pointer ${
                    active
                      ? "bg-sky-50 border-sky-400 shadow-2xs"
                      : "bg-white border-[#e5dcc9] hover:bg-[#f2ece1]/70"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-sky-800">
                      Stage {st.stage}
                    </span>
                    <span className="text-[10px] font-bold text-slate-500">
                      {st.levelHint}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-slate-900 mt-1">
                    {st.titleKr}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scope + Unit selector */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="text-xs font-extrabold text-slate-700">2. 출력 범위</div>
            <div className="inline-flex rounded-xl bg-[#f2ece1] p-1 border border-[#e5dcc9]">
              <button
                type="button"
                onClick={() => setScope("unit")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  scope === "unit"
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                단원 1개 집중
              </button>
              <button
                type="button"
                onClick={() => setScope("stage")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  scope === "stage"
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Stage {stage} 전체 ({stageUnits.length}단원)
              </button>
            </div>
          </div>

          {scope === "unit" && (
            <div className="space-y-2">
              <div className="text-xs font-extrabold text-slate-700">세부 단원</div>
              <select
                value={unitId}
                onChange={(e) => setUnitId(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-[#e5dcc9] bg-white text-xs font-bold text-slate-800 focus:outline-none focus:border-sky-500"
              >
                {stageUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.order}단원 · {u.titleKr}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Sheet sections */}
        <div className="space-y-2">
          <div className="text-xs font-extrabold text-slate-700">3. 포함할 페이지</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {(
              [
                {
                  checked: includeConceptSheet,
                  toggle: () => setIncludeConceptSheet((v) => !v),
                  title: "개념 카드 · 원서 문장 찾기",
                  desc: "그림 비교 규칙 + 4선 따라쓰기"
                },
                {
                  checked: includePracticeSheet,
                  toggle: () => setIncludePracticeSheet((v) => !v),
                  title: "핵심 연습 문제",
                  desc: "단원별 기본 4문항"
                },
                {
                  checked: includeReviewSheet,
                  toggle: () => setIncludeReviewSheet((v) => !v),
                  title: "복습 다지기 문제",
                  desc: "추가 예문 변형 4문항"
                },
                {
                  checked: includeAnswerKey,
                  toggle: () => setIncludeAnswerKey((v) => !v),
                  title: "정답지 포함",
                  desc: "선생님·학부모 채점용"
                }
              ] as const
            ).map((opt) => (
              <button
                key={opt.title}
                type="button"
                onClick={opt.toggle}
                className={`text-left p-3 rounded-2xl border transition cursor-pointer flex items-start gap-2.5 ${
                  opt.checked
                    ? "bg-white border-sky-400 shadow-2xs"
                    : "bg-[#fbf8f2] border-[#e5dcc9] opacity-75"
                }`}
              >
                {opt.checked ? (
                  <CheckSquare className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                ) : (
                  <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="text-xs font-extrabold text-slate-900">{opt.title}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{opt.desc}</div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Action row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#e5dcc9]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShuffleSeed((s) => s + 1)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#e5dcc9] hover:bg-[#f2ece1] text-xs font-bold text-slate-700 cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" />
              보기 순서 섞기 (#{shuffleSeed})
            </button>
            <span className="text-xs font-bold text-slate-600">
              예상 인쇄 쪽수: <strong className="text-slate-900">{totalPages}쪽</strong>
            </span>
          </div>

          <button
            type="button"
            disabled={totalPages === 0}
            onClick={handlePrint}
            className="btn-slate-glass px-5 py-2.5 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            문법 학습지 PDF 인쇄 ({totalPages}쪽)
          </button>
        </div>
      </div>
    </div>
  );
};
