import React, { useEffect, useState } from "react";
import { BookOpen, Calendar, Layers, Package, PenTool, RefreshCw, Search, Sparkles, Volume2 } from "lucide-react";
import type { Book, StudentUser } from "../../types";
import { ALL_BADA_LEVELS } from "../../utils/bookHelpers";
import { getBookLevelRank } from "./worksheetThemes";
import {
  printBookWorksheetHtml,
  type WorksheetNameMode,
  type WorksheetPrintMode
} from "./worksheetPrinter";
import { TeacherVocabWorksheetStudio } from "./TeacherVocabWorksheetStudio";
import { TeacherAlphabetWorksheetStudio } from "./TeacherAlphabetWorksheetStudio";
import { TeacherPhonicsWorksheetStudio } from "./TeacherPhonicsWorksheetStudio";
import { TeacherGrammarWorksheetStudio } from "./TeacherGrammarWorksheetStudio";
import { TeacherBundleWorksheetStudio } from "./TeacherBundleWorksheetStudio";
import { TeacherLifeBasicsKitStudio } from "./TeacherLifeBasicsKitStudio";

export type WorksheetSectionId =
  | "bundle"
  | "books"
  | "vocab"
  | "alphabet"
  | "phonics"
  | "grammar"
  | "life_kit";

interface TeacherWorksheetsTabProps {
  users: StudentUser[];
  books: Book[];
  currentUser?: StudentUser;
  currentBook?: Book;
  academyName?: string;
  canUseAi?: boolean;
  initialSection?: WorksheetSectionId;
  onSelectStudent: (userId: string) => void;
  onDataUpdated: (payload: { books?: Book[] }) => void;
}

const GOAL_BADGE_MAP: Record<string, { label: string; cls: string }> = {
  alphabet_phonics: {
    label: "알파벳·파닉스형",
    cls: "bg-amber-50 text-amber-800 border-amber-200"
  },
  sight_fluency: {
    label: "유창성·낭독형",
    cls: "bg-success-50 text-success-800 border-success-200"
  },
  grammar_expression: {
    label: "문장·표현확장형",
    cls: "bg-slate-100 text-slate-800 border-slate-300"
  },
  story_comprehension: {
    label: "스토리·독해형",
    cls: "bg-sky-50 text-sky-800 border-sky-200"
  }
};

export const TeacherWorksheetsTab: React.FC<TeacherWorksheetsTabProps> = ({
  users,
  books,
  currentUser,
  currentBook,
  academyName,
  canUseAi = true,
  initialSection,
  onSelectStudent,
  onDataUpdated
}) => {
  const [activeSection, setActiveSection] = useState<WorksheetSectionId>(
    initialSection || "books"
  );

  useEffect(() => {
    if (initialSection) {
      setActiveSection(initialSection);
    }
  }, [initialSection]);
  const [bookLevelFilter, setBookLevelFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [nameMode, setNameMode] = useState<WorksheetNameMode>("none");
  const [worksheetLoading, setWorksheetLoading] = useState<string | null>(null);
  const [regeneratingBookId, setRegeneratingBookId] = useState<string | null>(null);

  const markBookHasWorksheets = (targetBookId: string) => {
    onDataUpdated({
      books: books.map((item) =>
        item.id === targetBookId ? { ...item, has_worksheets: true } : item
      )
    });
  };

  const handlePrintWorksheet = async (
    weekKey: WorksheetPrintMode,
    targetBook: Book | undefined = currentBook,
    forceRegenerate = false
  ) => {
    if (!targetBook) return;
    const preWin = window.open("", "_blank", "width=1060,height=920");
    if (preWin) {
      preWin.document.write(
        `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>준비 중...</title></head>` +
          `<body style="font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:90vh;color:#334155;">` +
          `<div style="text-align:center;"><div style="font-size:18px;font-weight:700;margin-bottom:6px;">활동지를 준비하고 있습니다...</div>` +
          `<div style="font-size:13px;color:#64748b;">《${targetBook.title}》 데이터를 불러오는 중입니다.</div></div></body></html>`
      );
    }

    setWorksheetLoading(`${targetBook.id}:${weekKey}`);
    try {
      const res = await fetch("/api/books/worksheets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookId: targetBook.id, force: forceRegenerate })
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.worksheets) {
        if (preWin && !preWin.closed) preWin.close();
        return;
      }
      if (!targetBook.has_worksheets || data.has_worksheets) {
        markBookHasWorksheets(targetBook.id);
      }

      printBookWorksheetHtml({
        weekKey,
        targetBook,
        worksheets: data.worksheets,
        pageIllustrations: Array.isArray(data.page_illustrations)
          ? data.page_illustrations
          : targetBook.page_illustrations || [],
        studentName: currentUser?.name || "학생",
        nameMode,
        preOpenedWindow: preWin
      });
    } catch (_) {
      if (preWin && !preWin.closed) preWin.close();
    } finally {
      setWorksheetLoading(null);
    }
  };

  const handleRegenerateWorksheets = async (targetBook: Book) => {
    setRegeneratingBookId(targetBook.id);
    try {
      const res = await fetch("/api/books/worksheets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookId: targetBook.id, force: true })
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        markBookHasWorksheets(targetBook.id);
      }
    } finally {
      setRegeneratingBookId(null);
    }
  };

  const qLower = searchQuery.trim().toLowerCase();
  const filteredBooks = books.filter((b) => {
    if (bookLevelFilter !== "ALL" && b.level !== bookLevelFilter) return false;
    if (!qLower) return true;
    return (
      b.title.toLowerCase().includes(qLower) ||
      (b.subtitle_kr || "").toLowerCase().includes(qLower)
    );
  });

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#e5dcc9]">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">오프라인 학습지 관리</h2>
          <p className="text-sm text-slate-600 mt-1">
            원서 4주 활동책, 영단어, 알파벳, 파닉스, 생활영어 12개월 달력 교구를 PDF로 인쇄할 수 있습니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl bg-[#f2ece1] p-1 border border-[#e5dcc9]">
            {(
              [
                { id: "none", label: "이름 표시 안 함" },
                { id: "blank", label: "빈 이름 칸" },
                { id: "student", label: "학생 이름 넣기" }
              ] as { id: WorksheetNameMode; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setNameMode(opt.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                  nameMode === opt.id
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {nameMode === "student" && (
            <select
              id="wsStudentSelect"
              value={currentUser?.id || ""}
              onChange={(e) => onSelectStudent(e.target.value)}
              className="px-3.5 py-2 rounded-xl bg-[#fbf8f2]/80 border border-[#e5dcc9] focus:outline-none focus:border-slate-500 text-xs font-semibold text-slate-900"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.level})
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Top Sub-tab Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveSection("bundle")}
          className={`px-4 py-2 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
            activeSection === "bundle"
              ? "btn-slate-glass"
              : "bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700"
          }`}
        >
          <Package className="w-3.5 h-3.5" />
          맞춤 통합 묶음 · 제본 신청
        </button>
        <button
          type="button"
          onClick={() => setActiveSection("books")}
          className={`px-4 py-2 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
            activeSection === "books"
              ? "btn-slate-glass"
              : "bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700"
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          원서 학습지 · 활동책
        </button>
        <button
          type="button"
          onClick={() => setActiveSection("vocab")}
          className={`px-4 py-2 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
            activeSection === "vocab"
              ? "btn-slate-glass"
              : "bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700"
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          영단어 활동지 · 테스트지
        </button>
        <button
          type="button"
          onClick={() => setActiveSection("alphabet")}
          className={`px-4 py-2 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
            activeSection === "alphabet"
              ? "btn-slate-glass"
              : "bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700"
          }`}
        >
          <PenTool className="w-3.5 h-3.5" />
          알파벳 획순 학습지
        </button>
        <button
          type="button"
          onClick={() => setActiveSection("phonics")}
          className={`px-4 py-2 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
            activeSection === "phonics"
              ? "btn-slate-glass"
              : "bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700"
          }`}
        >
          <Volume2 className="w-3.5 h-3.5" />
          파닉스 학습지
        </button>
        <button
          type="button"
          onClick={() => setActiveSection("grammar")}
          className={`px-4 py-2 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
            activeSection === "grammar"
              ? "btn-slate-glass"
              : "bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700"
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          문법 학습지
        </button>
        <button
          type="button"
          onClick={() => setActiveSection("life_kit")}
          className={`px-4 py-2 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
            activeSection === "life_kit"
              ? "btn-slate-glass"
              : "bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700"
          }`}
        >
          <Calendar className="w-3.5 h-3.5" />
          생활영어 12개월 달력
        </button>
      </div>

      {activeSection === "life_kit" ? (
        <TeacherLifeBasicsKitStudio academyName={academyName} />
      ) : activeSection === "bundle" ? (
        <TeacherBundleWorksheetStudio
          users={users}
          books={books}
          currentUser={currentUser}
          currentBook={currentBook}
          academyName={academyName}
          nameMode={nameMode}
          canUseAi={canUseAi}
          onSelectStudent={onSelectStudent}
          onDataUpdated={onDataUpdated}
        />
      ) : activeSection === "vocab" ? (
        <TeacherVocabWorksheetStudio
          users={users}
          currentUser={currentUser}
          nameMode={nameMode}
          onSelectStudent={onSelectStudent}
        />
      ) : activeSection === "alphabet" ? (
        <TeacherAlphabetWorksheetStudio
          users={users}
          currentUser={currentUser}
          nameMode={nameMode}
          onSelectStudent={onSelectStudent}
        />
      ) : activeSection === "phonics" ? (
        <TeacherPhonicsWorksheetStudio
          users={users}
          currentUser={currentUser}
          nameMode={nameMode}
          onSelectStudent={onSelectStudent}
        />
      ) : activeSection === "grammar" ? (
        <TeacherGrammarWorksheetStudio
          users={users}
          currentUser={currentUser}
          nameMode={nameMode}
          onSelectStudent={onSelectStudent}
        />
      ) : (
        <>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {["ALL", ...ALL_BADA_LEVELS].map((lv) => {
            const count =
              lv === "ALL" ? books.length : books.filter((b) => b.level === lv).length;
            if (lv !== "ALL" && count === 0) return null;
            const active = bookLevelFilter === lv;
            return (
              <button
                key={lv}
                type="button"
                onClick={() => setBookLevelFilter(lv)}
                className={`px-3 py-1 rounded-full text-xs font-bold transition ${
                  active
                    ? "btn-slate-glass"
                    : "bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700"
                }`}
              >
                {lv === "ALL" ? `전체 (${count})` : `${lv} (${count})`}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="원서 제목·한글 부제 검색..."
            className="w-full pl-8 pr-3 py-1.5 rounded-full bg-[#fbf8f2]/90 border border-[#e5dcc9] focus:outline-none focus:border-slate-500 text-xs font-semibold text-slate-800 placeholder:text-slate-400"
          />
        </div>
      </div>

      <div className="overflow-x-auto border-y border-[#e5dcc9]">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#e5dcc9] text-[11px] font-bold text-slate-500 uppercase">
              <th className="py-3 pr-3">레벨 · 원서명</th>
              <th className="py-3 px-2">생성 상태</th>
              <th className="py-3 pl-2 text-right">학습지 · 한 달 활동책 인쇄 (PDF)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e5dcc9]">
            {filteredBooks.map((b) => {
                const hasCached = Boolean(b.has_worksheets || b.worksheets?.week1);
                const isIntegratedBookLevel = getBookLevelRank(b.level) <= 5;
                return (
                  <tr key={b.id} className="hover:bg-[#f4efe5]/55 transition">
                    <td className="py-3.5 pr-3 align-top">
                      <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                        <span className="text-[11px] font-bold text-slate-500">{b.level}</span>
                        {(() => {
                          const gMeta =
                            GOAL_BADGE_MAP[b.learning_goal || "story_comprehension"] ||
                            GOAL_BADGE_MAP.story_comprehension;
                          return (
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${gMeta.cls}`}
                            >
                              {gMeta.label}
                            </span>
                          );
                        })()}
                      </div>
                      <div className="text-sm font-bold text-slate-900">{b.title}</div>
                      <div className="text-xs text-slate-500">{b.subtitle_kr}</div>
                    </td>
                    <td className="py-3.5 px-2 whitespace-nowrap align-top">
                      <div className="inline-flex items-center gap-1.5">
                        <span
                          className={`inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                            hasCached
                              ? "bg-success-50 text-success-700 border border-success-200"
                              : "bg-[#f2ece1] text-slate-600"
                          }`}
                        >
                          {hasCached ? "DB 저장됨" : canUseAi ? "첫 인쇄 시 생성" : "AI 비활성화"}
                        </span>
                        {canUseAi && (
                          <button
                            type="button"
                            title="새 버전으로 활동지 다시 생성"
                            disabled={regeneratingBookId !== null || worksheetLoading !== null}
                            onClick={() => void handleRegenerateWorksheets(b)}
                            className="p-1.5 rounded-full text-slate-500 hover:text-slate-900 hover:bg-[#ede6d8] transition disabled:opacity-40"
                          >
                            <RefreshCw
                              className={`w-3.5 h-3.5 ${
                                regeneratingBookId === b.id ? "animate-spin" : ""
                              }`}
                            />
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 pl-2 text-right">
                      <div className="flex flex-col items-end gap-1.5">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {(
                            [
                              { key: "week1", label: "1주차 (1~5일)" },
                              { key: "week2", label: "2주차 (1~5일)" },
                              { key: "week3", label: "3주차 (1~5일)" },
                              { key: "week4", label: "4주차 (1~5일)" }
                            ] as { key: WorksheetPrintMode; label: string }[]
                          ).map((wk) => (
                            <button
                              key={wk.key}
                              type="button"
                              onClick={() => void handlePrintWorksheet(wk.key, b)}
                              disabled={worksheetLoading !== null || (!hasCached && !canUseAi)}
                              className="px-3 py-1.5 rounded-full bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-800 text-xs font-bold transition disabled:opacity-50"
                            >
                              {worksheetLoading === `${b.id}:${wk.key}` ? "준비 중..." : wk.label}
                            </button>
                          ))}
                        </div>

                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handlePrintWorksheet("book_single", b)}
                            disabled={worksheetLoading !== null || (!hasCached && !canUseAi)}
                            className={`px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1 transition disabled:opacity-50 ${
                              isIntegratedBookLevel
                                ? "bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200"
                                : "bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-800"
                            }`}
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            {worksheetLoading === `${b.id}:book_single`
                              ? "책 생성 중..."
                              : "한 달 활동책 (1p씩)"}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handlePrintWorksheet("book_booklet", b)}
                            disabled={worksheetLoading !== null || (!hasCached && !canUseAi)}
                            className="px-3.5 py-1.5 rounded-full btn-slate-glass text-xs font-bold inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            {worksheetLoading === `${b.id}:book_booklet`
                              ? "소책자 배열 중..."
                              : "반접기 소책자 (A5)"}
                          </button>
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
        </>
      )}
    </div>
  );
};
