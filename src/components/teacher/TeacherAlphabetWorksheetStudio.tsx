import React, { useMemo, useState } from "react";
import { CheckSquare, Printer, Square } from "lucide-react";
import type { StudentUser } from "../../types";
import { ALPHABET_ISLANDS, ALL_ALPHABET_LETTERS } from "../../data/alphabetCurriculum";
import type { WorksheetNameMode } from "./worksheetPrinter";
import { printAlphabetWorksheetHtml } from "./alphabetWorksheetPrinter";

interface TeacherAlphabetWorksheetStudioProps {
  users: StudentUser[];
  currentUser?: StudentUser;
  nameMode: WorksheetNameMode;
  onSelectStudent: (userId: string) => void;
}

function formatRangeLabel(letters: string[]): string {
  if (letters.length === 26) return "전체 A–Z";
  if (letters.length === 0) return "선택 없음";
  if (letters.length === 1) return letters[0];
  const matchedIsland = ALPHABET_ISLANDS.find(
    (isl) =>
      isl.letters.length === letters.length &&
      isl.letters.every((ch, idx) => ch === letters[idx])
  );
  if (matchedIsland) return matchedIsland.titleKr;
  return `${letters[0]}–${letters[letters.length - 1]} (${letters.length}자)`;
}

export const TeacherAlphabetWorksheetStudio: React.FC<
  TeacherAlphabetWorksheetStudioProps
> = ({ users, currentUser, nameMode, onSelectStudent }) => {
  const [selectedLetters, setSelectedLetters] = useState<string[]>(
    ALPHABET_ISLANDS[0].letters
  );
  const [includeTracing, setIncludeTracing] = useState(true);
  const [includeMatching, setIncludeMatching] = useState(true);
  const [includeSequencing, setIncludeSequencing] = useState(true);

  const sortedLetters = useMemo(
    () =>
      ALL_ALPHABET_LETTERS.filter((ch) => selectedLetters.includes(ch)),
    [selectedLetters]
  );

  const rangeLabel = useMemo(() => formatRangeLabel(sortedLetters), [sortedLetters]);

  const totalPages = useMemo(() => {
    if (sortedLetters.length === 0) return 0;
    let count = 0;
    if (includeTracing) count += sortedLetters.length;
    if (includeMatching) {
      if (sortedLetters.length <= 6) {
        count += 1;
      } else {
        const groups = Math.ceil(sortedLetters.length / 5);
        count += sortedLetters.length % 5 === 1 ? groups - 1 : groups;
      }
    }
    if (includeSequencing) {
      count += sortedLetters.length === 26 ? 2 : 1;
    }
    return count;
  }, [sortedLetters, includeTracing, includeMatching, includeSequencing]);

  const toggleLetter = (ch: string) => {
    setSelectedLetters((prev) =>
      prev.includes(ch) ? prev.filter((item) => item !== ch) : [...prev, ch]
    );
  };

  const handlePrint = () => {
    if (sortedLetters.length === 0 || totalPages === 0) return;
    const preOpenedWindow = window.open("", "_blank", "width=1060,height=920");
    printAlphabetWorksheetHtml({
      letters: sortedLetters,
      rangeLabel,
      includeTracing,
      includeMatching,
      includeSequencing,
      studentName: currentUser?.name || "",
      nameMode,
      assetOrigin: window.location.origin,
      preOpenedWindow
    });
  };

  return (
    <div className="space-y-5">
      <div className="rounded-3xl bg-[#fdfaf2] border border-[#e5dcc9] p-5 md:p-6 space-y-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base md:text-lg font-black text-slate-900">
              알파벳 A–Z 획순·연결·순서 학습지
            </h3>
            <p className="text-xs font-semibold text-slate-600 mt-0.5">
              4선 가이드(Magic C · b/d 구분 포함), 대소문자 짝짓기, 순서 빈칸 채우기 A4 학습지를 인쇄합니다.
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

        {/* Island Presets */}
        <div className="space-y-2">
          <div className="text-xs font-extrabold text-slate-700">섬 빠른 선택</div>
          <div className="flex flex-wrap items-center gap-2">
            {ALPHABET_ISLANDS.map((isl) => {
              const active =
                isl.letters.length === sortedLetters.length &&
                isl.letters.every((ch, idx) => ch === sortedLetters[idx]);
              return (
                <button
                  key={isl.id}
                  type="button"
                  onClick={() => setSelectedLetters(isl.letters)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold border transition cursor-pointer ${
                    active
                      ? "bg-sky-600 text-white border-sky-600 shadow-2xs"
                      : "bg-white text-slate-700 border-[#e5dcc9] hover:bg-[#f2ece1]"
                  }`}
                >
                  {isl.titleKr}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setSelectedLetters([...ALL_ALPHABET_LETTERS])}
              className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold border transition cursor-pointer ${
                sortedLetters.length === 26
                  ? "bg-slate-800 text-white border-slate-800 shadow-2xs"
                  : "bg-white text-slate-700 border-[#e5dcc9] hover:bg-[#f2ece1]"
              }`}
            >
              전체 A–Z
            </button>
          </div>
        </div>

        {/* Individual Letter Chips */}
        <div className="space-y-2">
          <div className="text-xs font-extrabold text-slate-700">
            개별 글자 선택 ({sortedLetters.length}개 선택됨)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ALL_ALPHABET_LETTERS.map((ch) => {
              const on = selectedLetters.includes(ch);
              return (
                <button
                  key={ch}
                  type="button"
                  onClick={() => toggleLetter(ch)}
                  className={`alphabet-font w-9 h-9 rounded-xl text-sm font-bold border transition cursor-pointer ${
                    on
                      ? "bg-sky-50 text-sky-800 border-sky-400 shadow-2xs"
                      : "bg-white text-slate-400 border-[#e5dcc9] hover:text-slate-700"
                  }`}
                >
                  {ch}
                </button>
              );
            })}
          </div>
        </div>

        {/* Activity Checkboxes & Print Button */}
        <div className="pt-2 border-t border-[#e5dcc9] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setIncludeTracing((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white border border-[#e5dcc9] text-xs font-extrabold text-slate-800 cursor-pointer hover:bg-[#f8f3e8]"
            >
              {includeTracing ? (
                <CheckSquare className="w-4 h-4 text-sky-600" />
              ) : (
                <Square className="w-4 h-4 text-slate-400" />
              )}
              획순 따라쓰기
            </button>

            <button
              type="button"
              onClick={() => setIncludeMatching((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white border border-[#e5dcc9] text-xs font-extrabold text-slate-800 cursor-pointer hover:bg-[#f8f3e8]"
            >
              {includeMatching ? (
                <CheckSquare className="w-4 h-4 text-sky-600" />
              ) : (
                <Square className="w-4 h-4 text-slate-400" />
              )}
              대소문자 연결하기
            </button>

            <button
              type="button"
              onClick={() => setIncludeSequencing((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white border border-[#e5dcc9] text-xs font-extrabold text-slate-800 cursor-pointer hover:bg-[#f8f3e8]"
            >
              {includeSequencing ? (
                <CheckSquare className="w-4 h-4 text-sky-600" />
              ) : (
                <Square className="w-4 h-4 text-slate-400" />
              )}
              순서 채우기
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
