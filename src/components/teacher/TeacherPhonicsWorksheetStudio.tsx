import React, { useMemo, useState } from "react";
import { CheckSquare, Printer, Shuffle, Square } from "lucide-react";
import type { StudentUser } from "../../types";
import {
  getPhonicsBookByStepIdx,
  getPhonicsStep,
  PHONICS_STEPS
} from "../../data/phonicsKindergarten";
import type { WorksheetNameMode } from "./worksheetPrinter";
import {
  countPhonicsWorksheetPages,
  printPhonicsWorksheetHtml,
  type PhonicsActivityId,
  type PhonicsSightWordScope,
  type PhonicsWorksheetScope
} from "./phonicsWorksheetPrinter";

interface TeacherPhonicsWorksheetStudioProps {
  users: StudentUser[];
  currentUser?: StudentUser;
  nameMode: WorksheetNameMode;
  onSelectStudent: (userId: string) => void;
}

const CORE_ACTIVITIES: Array<{
  id: PhonicsActivityId;
  titleKr: string;
  descKr: string;
}> = [
  {
    id: "phoneme_trace",
    titleKr: "음가 · 입모양 쓰기",
    descKr: "소리·입모양과 대표 단어를 4선에 따라쓰기"
  },
  {
    id: "sound_find",
    titleKr: "첫소리 · 끝소리 찾기",
    descKr: "단어 뜻을 보고 알맞은 음가 고르기"
  },
  {
    id: "blend_write",
    titleKr: "소리 합쳐 쓰기",
    descKr: "글자 타일을 하나씩 읽고 합쳐 쓰기"
  },
  {
    id: "word_match",
    titleKr: "단어 · 뜻 선 잇기",
    descKr: "파닉스 단어와 알맞은 뜻 연결하기"
  },
  {
    id: "sight_words",
    titleKr: "사이트워드 쓰기 · 찾기",
    descKr: "따라쓰기 및 예문·원서 문장에서 찾아 세기"
  },
  {
    id: "story_read",
    titleKr: "짝꿍 원서 읽기 체크",
    descKr: "핵심 단어와 본문 8문장 3번 소리 내어 읽기"
  }
];

const DEFAULT_ACTIVITY_IDS: PhonicsActivityId[] = CORE_ACTIVITIES.map((a) => a.id);

export const TeacherPhonicsWorksheetStudio: React.FC<
  TeacherPhonicsWorksheetStudioProps
> = ({ users, currentUser, nameMode, onSelectStudent }) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [scope, setScope] = useState<PhonicsWorksheetScope>("book");
  const [bookIdx, setBookIdx] = useState<1 | 2 | 3>(1);
  const [sightWordScope, setSightWordScope] =
    useState<PhonicsSightWordScope>("book");
  const [activities, setActivities] =
    useState<PhonicsActivityId[]>(DEFAULT_ACTIVITY_IDS);
  const [showMouthImages, setShowMouthImages] = useState(true);
  const [includeAnswerKey, setIncludeAnswerKey] = useState(false);
  const [shuffleSeed, setShuffleSeed] = useState(1);

  const stepSpec = useMemo(() => getPhonicsStep(step), [step]);
  const stepBooks = useMemo(
    () =>
      ([1, 2, 3] as const).map((idx) => getPhonicsBookByStepIdx(step, idx)),
    [step]
  );
  const activeBook = useMemo(
    () => getPhonicsBookByStepIdx(step, bookIdx),
    [step, bookIdx]
  );

  const allSelected =
    activities.length === DEFAULT_ACTIVITY_IDS.length + 1 &&
    activities.includes("step_check");

  const toggleActivity = (id: PhonicsActivityId) => {
    setActivities((prev) => {
      const has = prev.includes(id);
      if (has) {
        return prev.filter((item) => item !== id);
      }
      if (id === "step_check") {
        setIncludeAnswerKey(true);
      }
      return [...prev, id];
    });
  };

  const toggleAllActivities = () => {
    if (activities.length >= DEFAULT_ACTIVITY_IDS.length + 1) {
      setActivities([]);
      return;
    }
    setActivities([...DEFAULT_ACTIVITY_IDS, "step_check"]);
    setIncludeAnswerKey(true);
  };

  const printOptions = useMemo(
    () => ({
      step,
      scope,
      bookIdx,
      sightWordScope,
      activities,
      showMouthImages,
      includeAnswerKey,
      shuffleSeed,
      studentName: currentUser?.name || "",
      nameMode,
      assetOrigin:
        typeof window !== "undefined" ? window.location.origin : ""
    }),
    [
      step,
      scope,
      bookIdx,
      sightWordScope,
      activities,
      showMouthImages,
      includeAnswerKey,
      shuffleSeed,
      currentUser?.name,
      nameMode
    ]
  );

  const totalPages = useMemo(
    () => countPhonicsWorksheetPages(printOptions),
    [printOptions]
  );

  const handlePrint = () => {
    if (totalPages === 0) return;
    const preOpenedWindow = window.open("", "_blank", "width=1060,height=920");
    printPhonicsWorksheetHtml({
      ...printOptions,
      preOpenedWindow
    });
  };

  const hasStepCheck = activities.includes("step_check");

  return (
    <div className="space-y-5">
      <div className="rounded-3xl bg-[#fdfaf2] border border-[#e5dcc9] p-5 md:p-6 space-y-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base md:text-lg font-black text-slate-900">
              파닉스 · 사이트워드 학습지
            </h3>
            <p className="text-xs font-semibold text-slate-600 mt-0.5">
              Step 1~4 음가·입모양, 블렌딩, 사이트워드, 짝꿍 원서 읽기, 확인 체크 시트
            </p>
          </div>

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

        {/* Step Selection */}
        <div className="space-y-2">
          <div className="text-xs font-extrabold text-slate-700">Step 선택</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {PHONICS_STEPS.map((st) => {
              const active = step === st.step;
              return (
                <button
                  key={st.step}
                  type="button"
                  onClick={() => setStep(st.step as 1 | 2 | 3 | 4)}
                  className={`text-left px-3.5 py-2.5 rounded-2xl border transition cursor-pointer ${
                    active
                      ? "bg-sky-600 text-white border-sky-600 shadow-2xs"
                      : "bg-white text-slate-800 border-[#e5dcc9] hover:bg-[#f2ece1]"
                  }`}
                >
                  <div className="text-xs font-black">Step {st.step}</div>
                  <div
                    className={`alphabet-font text-[11px] font-bold mt-0.5 truncate ${
                      active ? "text-sky-100" : "text-slate-500"
                    }`}
                  >
                    {st.phonemes.map((p) => p.symbol).join(", ")}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scope: Book vs Whole Step */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-slate-700">인쇄 범위</span>
            {scope === "book" && activities.includes("sight_words") && (
              <div className="inline-flex items-center rounded-xl bg-[#f2ece1] p-0.5 border border-[#e5dcc9]">
                <button
                  type="button"
                  onClick={() => setSightWordScope("book")}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                    sightWordScope === "book"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  사이트워드: 이 책만 ({activeBook.sight_words.length}개)
                </button>
                <button
                  type="button"
                  onClick={() => setSightWordScope("step")}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                    sightWordScope === "step"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Step 전체 ({stepSpec.allSightWords.length}개)
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {stepBooks.map((bk) => {
              const active = scope === "book" && bookIdx === bk.book_idx;
              return (
                <button
                  key={bk.id}
                  type="button"
                  onClick={() => {
                    setScope("book");
                    setBookIdx(bk.book_idx as 1 | 2 | 3);
                  }}
                  className={`text-left px-3.5 py-2.5 rounded-2xl border transition cursor-pointer ${
                    active
                      ? "bg-sky-50 text-sky-900 border-sky-500 shadow-2xs"
                      : "bg-white text-slate-800 border-[#e5dcc9] hover:bg-[#f2ece1]"
                  }`}
                >
                  <div className="text-xs font-black truncate">
                    {bk.book_idx}권 · {bk.title}
                  </div>
                  <div className="text-[11px] font-semibold text-slate-500 mt-0.5 truncate">
                    {bk.subtitle_kr}
                  </div>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setScope("step")}
              className={`text-left px-3.5 py-2.5 rounded-2xl border transition cursor-pointer ${
                scope === "step"
                  ? "bg-slate-800 text-white border-slate-800 shadow-2xs"
                  : "bg-white text-slate-800 border-[#e5dcc9] hover:bg-[#f2ece1]"
              }`}
            >
              <div className="text-xs font-black">Step {step} 전체</div>
              <div
                className={`text-[11px] font-semibold mt-0.5 truncate ${
                  scope === "step" ? "text-slate-300" : "text-slate-500"
                }`}
              >
                짝꿍 원서 3권 + 사이트워드 {stepSpec.allSightWords.length}개
              </div>
            </button>
          </div>
        </div>

        {/* Activities Selection */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-slate-700">
              활동 선택 ({activities.length}개 선택됨)
            </span>
            <button
              type="button"
              onClick={toggleAllActivities}
              className="text-[11px] font-extrabold text-sky-700 hover:text-sky-900 cursor-pointer"
            >
              {allSelected ? "전체 해제" : "전체 선택"}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {CORE_ACTIVITIES.map((act) => {
              const on = activities.includes(act.id);
              return (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => toggleActivity(act.id)}
                  className={`text-left p-3 rounded-2xl border transition cursor-pointer flex items-start gap-2.5 ${
                    on
                      ? "bg-white border-sky-400 shadow-2xs"
                      : "bg-[#fbf8f2] border-[#e5dcc9] opacity-75 hover:opacity-100"
                  }`}
                >
                  {on ? (
                    <CheckSquare className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-slate-900">
                      {act.titleKr}
                    </div>
                    <div className="text-[11px] font-medium text-slate-500 mt-0.5">
                      {act.descKr}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => toggleActivity("step_check")}
            className={`w-full text-left px-3.5 py-2.5 rounded-2xl border transition cursor-pointer flex items-center justify-between gap-3 ${
              hasStepCheck
                ? "bg-amber-50/80 border-amber-300 text-slate-900"
                : "bg-white border-[#e5dcc9] text-slate-700 hover:bg-[#f8f3e8]"
            }`}
          >
            <div className="flex items-center gap-2.5">
              {hasStepCheck ? (
                <CheckSquare className="w-4 h-4 text-amber-700 shrink-0" />
              ) : (
                <Square className="w-4 h-4 text-slate-400 shrink-0" />
              )}
              <div>
                <span className="text-xs font-extrabold">
                  확인 체크 (불러주기 평가)
                </span>
                <span className="text-[11px] font-medium text-slate-600 ml-2">
                  선생님이 소리·단어를 불러주고 학생이 고르기·받아쓰기를 진행하는 1쪽 확인 시트
                </span>
              </div>
            </div>
          </button>
        </div>

        {/* Bottom Options & Print Bar */}
        <div className="pt-3 border-t border-[#e5dcc9] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowMouthImages((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-white border border-[#e5dcc9] text-xs font-extrabold text-slate-800 cursor-pointer hover:bg-[#f8f3e8]"
            >
              {showMouthImages ? (
                <CheckSquare className="w-4 h-4 text-sky-600" />
              ) : (
                <Square className="w-4 h-4 text-slate-400" />
              )}
              입모양 그림 표시
            </button>

            <button
              type="button"
              onClick={() => setIncludeAnswerKey((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-white border border-[#e5dcc9] text-xs font-extrabold text-slate-800 cursor-pointer hover:bg-[#f8f3e8]"
            >
              {includeAnswerKey ? (
                <CheckSquare className="w-4 h-4 text-sky-600" />
              ) : (
                <Square className="w-4 h-4 text-slate-400" />
              )}
              정답지 · 불러주기 시트
            </button>

            <button
              type="button"
              onClick={() => setShuffleSeed((s) => s + 1)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-white border border-[#e5dcc9] text-xs font-extrabold text-slate-700 cursor-pointer hover:bg-[#f8f3e8]"
            >
              <Shuffle className="w-3.5 h-3.5 text-slate-600" />
              순서 섞기
            </button>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs font-extrabold text-slate-600">
              총 {totalPages}페이지 (A4)
            </span>
            <button
              type="button"
              disabled={totalPages === 0}
              onClick={handlePrint}
              className="btn-water-glass px-5 py-2.5 rounded-2xl text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Printer className="w-4 h-4" />
              인쇄 / PDF 저장
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
