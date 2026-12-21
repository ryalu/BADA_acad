import React, { useEffect, useRef, useState } from "react";
import type {
  Book,
  BookArtStylePreset,
  BookLearningGoal,
  BookPageBlueprint,
  ContentVisibility,
  TeacherAccount
} from "../../types";
import { ALL_BADA_LEVELS, getBookSentences } from "../../utils/bookHelpers";
import { playSoftTone } from "../../utils/speech";
import { BookCover } from "../BookCover";
import { invalidateBookIllustrationsCache } from "../reader/useBookIllustrations";
import { BookPageStudioPanel } from "./BookPageStudioPanel";

interface TeacherBooksTabProps {
  books: Book[];
  loggedTeacher?: TeacherAccount;
  canUseAi?: boolean;
  onDataUpdated: (payload: { books?: Book[] }) => void;
}

const LEARNING_GOAL_OPTIONS: { value: BookLearningGoal; label: string }[] = [
  { value: "story_comprehension", label: "스토리 이해 · 독해 · 말하기 (기본)" },
  { value: "alphabet_phonics", label: "알파벳 · 파닉스 · 리듬 입문" },
  { value: "sight_fluency", label: "사이트워드 · 유창성 · 반복 낭독" },
  { value: "grammar_expression", label: "고학년 문장 구조 · 표현 확장 영작" }
];

const STYLE_PRESET_OPTIONS: { value: BookArtStylePreset; label: string }[] = [
  { value: "auto", label: "AI 자동 분석 (책 분위기에 맞춤 선택)" },
  { value: "3d_cgi", label: "생동감 있는 3D 애니메이션" },
  { value: "cartoon_2d", label: "명랑하고 깔끔한 2D 카툰 동화" },
  { value: "gouache_graphic", label: "모던 그래픽 · 과슈 그림책" },
  { value: "storybook_watercolor", label: "따뜻한 클래식 수채 · 색연필" },
  { value: "claymation", label: "포근한 클레이 미니어처" },
  { value: "adventure_comic", label: "역동적 모험 · 코믹 스타일" },
  { value: "cinematic_digital", label: "영화 같은 시네마틱 페인팅" },
  { value: "sepia_ink_spot", label: "세피아 잉크 스팟 (Lv.3~4 추천)" },
  { value: "classic_pen_ink", label: "클래식 펜화 잉크 (Lv.5~6 추천)" },
  { value: "chapter_ornament", label: "챕터 심볼 장식 (Lv.7~8 추천)" }
];

export const TeacherBooksTab: React.FC<TeacherBooksTabProps> = ({
  books,
  loggedTeacher,
  canUseAi = true,
  onDataUpdated
}) => {
  const [editingBookId, setEditingBookId] = useState<string | null>(null);
  const [bookLevelFilter, setBookLevelFilter] = useState<string>("ALL");
  const [bookTitle, setBookTitle] = useState("");
  const [bookSubKr, setBookSubKr] = useState("");
  const [bookLevel, setBookLevel] = useState("Level 2");
  const [bookGrade, setBookGrade] = useState("초등 1~3학년");
  const [learningGoal, setLearningGoal] = useState<BookLearningGoal>("story_comprehension");
  const [stylePreset, setStylePreset] = useState<BookArtStylePreset>("auto");
  const [inheritFromBookId, setInheritFromBookId] = useState("");
  const [characterNote, setCharacterNote] = useState("");
  const [pagesDraft, setPagesDraft] = useState<BookPageBlueprint[]>([]);
  const [skipAutoIllustrations, setSkipAutoIllustrations] = useState(!canUseAi);
  const [bookEnText, setBookEnText] = useState("");
  const [bookKrText, setBookKrText] = useState("");
  const [bookResultMsg, setBookResultMsg] = useState("");
  const [bookSaving, setBookSaving] = useState(false);
  const [bookRegenerating, setBookRegenerating] = useState(false);
  const [togglingVisId, setTogglingVisId] = useState<string | null>(null);
  const [illusRefreshKey, setIllusRefreshKey] = useState(0);
  const mountedRef = useRef(true);

  const editingBook = editingBookId ? books.find((b) => b.id === editingBookId) || null : null;
  const isBookEditable =
    !editingBook ||
    !loggedTeacher ||
    Boolean(loggedTeacher.is_super_admin) ||
    !editingBook.academy_id ||
    editingBook.academy_id === loggedTeacher.academy_id;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handleCreateBook = async () => {
    if (!bookEnText.trim() && pagesDraft.length === 0) {
      setBookResultMsg("등록할 영어 원서 본문을 입력해 주세요.");
      return;
    }
    setBookSaving(true);
    setBookResultMsg("");
    try {
      const endpoint = editingBookId ? "/api/books/update" : "/api/books/create";
      const effectiveSkipAuto = !canUseAi || skipAutoIllustrations;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingBookId || undefined,
          title: bookTitle.trim() || `New Storybook #${books.length + 1}`,
          subtitle_kr: bookSubKr.trim() || "신규 등록 영어 원서",
          level: bookLevel,
          grade_recommended: bookGrade.trim() || "초등 전학년",
          learning_goal: learningGoal,
          pages: pagesDraft,
          art_direction: {
            style_preset: stylePreset,
            inherit_from_book_id: inheritFromBookId || "",
            character_note: characterNote.trim()
          },
          skipAutoIllustrations: effectiveSkipAuto,
          full_text: bookEnText.trim(),
          korean_text: bookKrText.trim()
        })
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        onDataUpdated({ books: data.books });
        if (!editingBookId) {
          setBookTitle("");
          setBookSubKr("");
          setLearningGoal("story_comprehension");
          setStylePreset("auto");
          setInheritFromBookId("");
          setCharacterNote("");
          setPagesDraft([]);
          setSkipAutoIllustrations(!canUseAi);
          setBookEnText("");
          setBookKrText("");
        }
        setBookResultMsg(
          `${editingBookId ? "수정" : "신규 등록"} 완료: 《${data.book.title}》 (${data.book.level}) · 단어 ${
            (data.book.vocab || []).length
          }개, 문장 해석 ${(data.book.sentence_translations || []).length}개, 스피킹 질문 ${
            (data.book.speaking_questions || []).length
          }개가 저장되었습니다.${!editingBookId && !effectiveSkipAuto ? " (표지·삽화가 백그라운드에서 자동 생성됩니다)" : ""}`
        );
        playSoftTone(820, 0.18);
      } else {
        setBookResultMsg(data.error || "원서 저장에 실패했습니다.");
      }
    } catch {
      setBookResultMsg("저장 요청 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setBookSaving(false);
    }
  };

  const handleRegenerateBookAI = async () => {
    if (!editingBookId || bookRegenerating || bookSaving) return;
    const targetBookId = editingBookId;
    setBookRegenerating(true);
    setBookResultMsg("AI 텍스트 분석 및 표지·삽화 생성을 백그라운드에서 시작했습니다...");
    try {
      const res = await fetch("/api/books/illustrations/regenerate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookId: targetBookId, fullReanalyze: true, async: true })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setBookResultMsg(data.error || "AI 분석·삽화 재생성 시작에 실패했습니다.");
        setBookRegenerating(false);
        return;
      }

      let lastCount = -1;
      let lastCover = false;
      for (let attempt = 0; attempt < 120; attempt += 1) {
        await new Promise((r) => setTimeout(r, 3000));
        if (!mountedRef.current) return;
        try {
          const stRes = await fetch(
            `/api/books/illustrations/status?bookId=${encodeURIComponent(targetBookId)}`
          );
          if (!stRes.ok) continue;
          const st = await stRes.json();
          const curCount = Number(st.pageCount) || 0;
          const curCover = Boolean(st.hasCover);
          if (curCount !== lastCount || curCover !== lastCover) {
            lastCount = curCount;
            lastCover = curCover;
            invalidateBookIllustrationsCache(targetBookId);
            setIllusRefreshKey((k) => k + 1);
          }

          if (st.running) {
            setBookResultMsg(
              `AI 분석 · 삽화 생성 진행 중... (${curCount}/${st.expectedPageCount || "?"}쪽 완료${curCover ? " · 표지 완료" : ""})`
            );
            continue;
          }

          invalidateBookIllustrationsCache(targetBookId);
          setIllusRefreshKey((k) => k + 1);
          const bootRes = await fetch("/api/bootstrap");
          if (bootRes.ok) {
            const boot = await bootRes.json();
            if (Array.isArray(boot?.books)) {
              onDataUpdated({ books: boot.books });
            }
          }
          if (st.lastError) {
            setBookResultMsg(`AI 생성 중단: ${st.lastError}`);
          } else {
            setBookResultMsg(
              `AI 분석 및 표지·삽화 생성 완료 (${curCount}쪽${curCover ? " + 표지" : ""})`
            );
            playSoftTone(820, 0.18);
          }
          break;
        } catch {
          // transient poll failure; retry next tick
        }
      }
    } catch {
      setBookResultMsg("AI 분석·삽화 재생성 요청 중 오류가 발생했습니다.");
    } finally {
      if (mountedRef.current) setBookRegenerating(false);
    }
  };

  const handleSelectBookForEdit = (b: Book) => {
    setEditingBookId(b.id);
    setBookTitle(b.title);
    setBookSubKr(b.subtitle_kr || "");
    setBookLevel(b.level || "Level 2");
    setBookGrade(b.grade_recommended || "초등 1~3학년");
    setLearningGoal(b.learning_goal || "story_comprehension");
    setStylePreset(b.art_direction?.style_preset || "auto");
    setInheritFromBookId(b.art_direction?.inherit_from_book_id || "");
    setCharacterNote(b.art_direction?.character_note || "");
    setPagesDraft(Array.isArray(b.pages) ? b.pages : []);
    setSkipAutoIllustrations(!canUseAi || Boolean(b.art_direction?.has_prepared_art));
    setBookEnText(b.full_text || "");
    setBookKrText((b.sentence_translations || []).map((st) => st.kr).join("\n"));
    setIllusRefreshKey((k) => k + 1);
    setBookResultMsg(`《${b.title}》 교재를 수정 모드로 불러왔습니다.`);
    playSoftTone(600, 0.1);
  };

  const handleChangeBookVisibility = async (b: Book, nextVis: ContentVisibility) => {
    if (!loggedTeacher?.is_super_admin || togglingVisId) return;
    setTogglingVisId(b.id);
    try {
      const res = await fetch("/api/admin/books/visibility", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookId: b.id, visibility: nextVis })
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        onDataUpdated({ books: data.books });
        const label =
          nextVis === "public"
            ? "전체 공개"
            : nextVis === "all_academies"
              ? "학원 공개"
              : "비공개";
        setBookResultMsg(`《${b.title}》 공개 범위가 ${label}로 변경되었습니다.`);
      } else {
        setBookResultMsg(data.error || "공개 범위 변경에 실패했습니다.");
      }
    } finally {
      setTogglingVisId(null);
    }
  };

  const handleResetNewBookMode = () => {
    setEditingBookId(null);
    setBookTitle("");
    setBookSubKr("");
    setLearningGoal("story_comprehension");
    setStylePreset("auto");
    setInheritFromBookId("");
    setCharacterNote("");
    setPagesDraft([]);
    setSkipAutoIllustrations(!canUseAi);
    setBookEnText("");
    setBookKrText("");
    setBookResultMsg("");
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">원서 교재 등록 및 관리</h2>
        <p className="text-sm text-slate-500 mt-1">
          수업에 사용할 영어 원서 본문과 문장별 한국어 해석을 등록합니다. 등록 즉시 학생 배정 목록에 반영됩니다.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
        <div className="lg:col-span-3 pt-4 border-t border-[#e5dcc9] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-slate-900">
              {editingBookId ? "기존 원서 교재 수정" : "신규 원서 교재 등록"}
            </h3>
            {editingBookId && (
              <button
                type="button"
                onClick={handleResetNewBookMode}
                className="text-xs font-bold px-3 py-1 rounded-full bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700"
              >
                + 새 교재 등록 모드로 전환
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">원서 영어 제목</label>
              <input
                type="text"
                value={bookTitle}
                onChange={(e) => setBookTitle(e.target.value)}
                placeholder="예: Popo and the Shining Starfish"
                className="w-full px-3 py-2 rounded-lg bg-[#fbf8f2]/80 border border-[#e5dcc9] focus:outline-none focus:border-slate-500 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">한국어 부제</label>
              <input
                type="text"
                value={bookSubKr}
                onChange={(e) => setBookSubKr(e.target.value)}
                placeholder="예: 포포와 빛나는 불가사리"
                className="w-full px-3 py-2 rounded-lg bg-[#fbf8f2]/80 border border-[#e5dcc9] focus:outline-none focus:border-slate-500 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">권장 레벨</label>
              <select
                value={bookLevel}
                onChange={(e) => setBookLevel(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#fbf8f2]/80 border border-[#e5dcc9] focus:outline-none focus:border-slate-500 text-sm"
              >
                {ALL_BADA_LEVELS.map((lv) => (
                  <option key={lv} value={lv}>
                    {lv}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">권장 학년</label>
              <input
                type="text"
                value={bookGrade}
                onChange={(e) => setBookGrade(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#fbf8f2]/80 border border-[#e5dcc9] focus:outline-none focus:border-slate-500 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                학습 목적 (맞춤형 학습지 구성)
              </label>
              <select
                value={learningGoal}
                onChange={(e) => setLearningGoal(e.target.value as BookLearningGoal)}
                className="w-full px-3 py-2 rounded-lg bg-[#fbf8f2]/80 border border-[#e5dcc9] focus:outline-none focus:border-slate-500 text-sm font-semibold text-slate-800"
              >
                {LEARNING_GOAL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                원서 그림체 · 화풍
              </label>
              <select
                value={stylePreset}
                onChange={(e) => setStylePreset(e.target.value as BookArtStylePreset)}
                className="w-full px-3 py-2 rounded-lg bg-[#fbf8f2]/80 border border-[#e5dcc9] focus:outline-none focus:border-slate-500 text-sm font-semibold text-slate-800"
              >
                {STYLE_PRESET_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">
              시리즈 화풍 · 캐릭터 이어받기 (Part 2, 3... 연결)
            </label>
            <select
              value={inheritFromBookId}
              onChange={(e) => {
                const nextId = e.target.value;
                setInheritFromBookId(nextId);
                if (nextId) {
                  const parentBook = books.find((b) => b.id === nextId);
                  if (parentBook) {
                    if (!characterNote.trim() && parentBook.art_direction?.character_note) {
                      setCharacterNote(parentBook.art_direction.character_note);
                    }
                    if (
                      stylePreset === "auto" &&
                      parentBook.art_direction?.style_preset &&
                      parentBook.art_direction.style_preset !== "auto"
                    ) {
                      setStylePreset(parentBook.art_direction.style_preset);
                    }
                  }
                }
              }}
              className="w-full px-3 py-2 rounded-lg bg-[#fbf8f2]/80 border border-[#e5dcc9] focus:outline-none focus:border-slate-500 text-sm font-semibold text-slate-800"
            >
              <option value="">사용 안 함 (이 책만의 새 화풍 생성)</option>
              {books
                .filter((b) => b.id !== editingBookId)
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title} ({b.level})
                    {b.art_direction?.art_style_bible ? " · 화풍 확정됨" : ""}
                  </option>
                ))}
            </select>
            {inheritFromBookId && (
              <p className="text-[11px] text-sky-800 mt-1">
                선택한 원서의 화풍(Art Style Bible)과 고정 캐릭터 시트를 그대로 이어받아 시리즈 그림체를 통일합니다.
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">
              원작 캐릭터 · 옷차림 · 생김새 필수 묘사 (AI 삽화 최우선 반영)
            </label>
            <textarea
              rows={2}
              value={characterNote}
              onChange={(e) => setCharacterNote(e.target.value)}
              placeholder="예: 주인공 소녀는 노란 밀짚모자와 하늘색 원피스, 빨간 리본 구두 차림 / 고래는 은빛 띠가 있는 작은 푸른 고래 등 원작 묘사를 정확히 적어 주세요"
              className="w-full px-3.5 py-2 rounded-xl bg-[#fbf8f2]/80 border border-[#e5dcc9] focus:outline-none focus:border-slate-500 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">영어 원서 본문</label>
            <textarea
              rows={5}
              value={bookEnText}
              onChange={(e) => setBookEnText(e.target.value)}
              placeholder="등록할 영어 원서 전체 문장을 입력하세요 (--- 줄로 페이지를 직접 나누거나 줄바꿈(Enter)으로 구분할 수 있습니다)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#fbf8f2]/80 border border-[#e5dcc9] focus:outline-none focus:border-slate-500 text-sm"
            />
          </div>

          <BookPageStudioPanel
            editingBookId={editingBookId}
            refreshKey={illusRefreshKey}
            title={bookTitle}
            level={bookLevel}
            learningGoal={learningGoal}
            fullText={bookEnText}
            stylePreset={stylePreset}
            characterNote={characterNote}
            pagesDraft={pagesDraft}
            canUseAi={canUseAi}
            readOnly={!isBookEditable}
            onChangePagesDraft={setPagesDraft}
            onSyncTextFromPages={setBookEnText}
            onDataUpdated={onDataUpdated}
            onStatusMsg={setBookResultMsg}
          />

          {canUseAi ? (
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={skipAutoIllustrations}
                disabled={!isBookEditable}
                onChange={(e) => setSkipAutoIllustrations(e.target.checked)}
                className="rounded border-slate-300"
              />
              준비된 삽화를 직접 첨부할 예정 (저장 시 AI 자동 삽화 생성 건너뛰기)
            </label>
          ) : (
            <p className="text-xs text-slate-600">직접 삽화 업로드 사용 가능</p>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">
              문장별 한국어 해석 (선택 입력 — 비워두면 자동 생성되며, 외부 LLM API 연동 시 정밀 번역됩니다)
            </label>
            <textarea
              rows={4}
              value={bookKrText}
              onChange={(e) => setBookKrText(e.target.value)}
              placeholder="문장별 한국어 해석을 줄바꿈으로 입력하세요 (선택)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#fbf8f2]/80 border border-[#e5dcc9] focus:outline-none focus:border-slate-500 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleCreateBook}
              disabled={bookSaving || bookRegenerating || !isBookEditable}
              className="px-5 py-2.5 rounded-full btn-slate-glass text-sm font-bold disabled:opacity-60"
            >
              {bookSaving
                ? canUseAi
                  ? "저장 및 AI 분석 중..."
                  : "저장 중..."
                : editingBookId
                  ? "수정 내용 저장하기"
                  : "신규 원서 등록하기"}
            </button>

            {editingBookId && canUseAi && isBookEditable && (
              <button
                type="button"
                onClick={handleRegenerateBookAI}
                disabled={bookSaving || bookRegenerating}
                className="px-4 py-2.5 rounded-full bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-900 text-sm font-bold disabled:opacity-60 transition"
              >
                {bookRegenerating ? "AI 분석 · 삽화 재생성 중..." : "AI 분석 · 삽화 다시 생성"}
              </button>
            )}

            {!isBookEditable && (
              <span className="text-xs font-semibold text-amber-800">
                다른 학원/플랫폼 공개 원서는 읽기 전용입니다.
              </span>
            )}
          </div>

          {bookResultMsg && (
            <p className="text-xs font-semibold text-success-800 bg-success-50 border border-success-200 rounded-xl px-4 py-3">
              {bookResultMsg}
            </p>
          )}
        </div>

        <div className="lg:col-span-2 lg:border-l lg:border-[#e5dcc9] lg:pl-6 pt-4 border-t border-[#e5dcc9] space-y-3">
          <div className="flex items-baseline justify-between">
            <h3 className="text-base font-bold text-slate-900">등록된 원서 교재 목록</h3>
            <span className="text-[11px] text-slate-500">누르면 내용 확인·수정 가능</span>
          </div>

          <div className="flex flex-wrap gap-1.5 pb-1">
            {["ALL", ...ALL_BADA_LEVELS].map((lv) => {
              const count =
                lv === "ALL"
                  ? books.length
                  : books.filter((b) => b.level === lv).length;
              if (lv !== "ALL" && count === 0) return null;
              const active = bookLevelFilter === lv;
              return (
                <button
                  key={lv}
                  type="button"
                  onClick={() => setBookLevelFilter(lv)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition ${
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

          <div className="divide-y divide-[#e5dcc9] border-y border-[#e5dcc9] max-h-[540px] overflow-y-auto pr-1">
            {books
              .filter((b) => bookLevelFilter === "ALL" || b.level === bookLevelFilter)
              .map((b) => {
                const sCount = getBookSentences(b).length;
                const isEditing = editingBookId === b.id;
                const curVis: ContentVisibility = b.visibility || "academy_only";
                return (
                  <div
                    key={b.id}
                    className={`w-full py-3 px-2 flex items-center gap-2.5 transition ${
                      isEditing ? "bg-sky-50/80 border-l-4 border-sky-600 pl-3" : "hover:bg-[#f4efe5]/70"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectBookForEdit(b)}
                      className="flex-1 min-w-0 flex items-center gap-3.5 text-left"
                    >
                      <BookCover book={b} size="sm" />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <strong className="text-sm text-slate-900 truncate">{b.title}</strong>
                          <span className="text-[11px] font-bold text-sky-700 shrink-0">
                            {b.level}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 truncate">{b.subtitle_kr}</div>
                        <div className="text-[11px] text-slate-400">
                          문장 {sCount}개 · 단어 {(b.vocab || []).length}개 · 질문{" "}
                          {(b.speaking_questions || []).length}개
                        </div>
                      </div>
                    </button>
                    {loggedTeacher?.is_super_admin ? (
                      <select
                        value={curVis}
                        disabled={togglingVisId === b.id}
                        onChange={(e) =>
                          void handleChangeBookVisibility(b, e.target.value as ContentVisibility)
                        }
                        className="px-2 py-1 rounded text-[11px] font-semibold border border-[#e5dcc9] bg-[#fbf8f2] text-slate-700 shrink-0 disabled:opacity-50 focus:outline-none focus:border-sky-500"
                        title="원서 공개 범위 설정"
                      >
                        <option value="academy_only">비공개</option>
                        <option value="all_academies">학원 공개</option>
                        <option value="public">전체 공개</option>
                      </select>
                    ) : (
                      (curVis === "public" || curVis === "all_academies") && (
                        <span className="text-[11px] font-semibold text-slate-400 shrink-0">
                          {curVis === "public" ? "전체 공개" : "학원 공개"}
                        </span>
                      )
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      </div>
    </div>
  );
};
