import React, { useEffect, useState } from "react";
import {
  Image as ImageIcon,
  Layers,
  Merge,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload
} from "lucide-react";
import type {
  Book,
  BookArtStylePreset,
  BookLearningGoal,
  BookPageBlueprint,
  PageIllustration
} from "../../types";
import { splitBookIntoContextPages } from "../../utils/bookHelpers";
import { invalidateBookIllustrationsCache } from "../reader/useBookIllustrations";
import { playSoftTone } from "../../utils/speech";

interface BookPageStudioPanelProps {
  editingBookId: string | null;
  refreshKey?: number;
  title: string;
  level: string;
  learningGoal: BookLearningGoal;
  fullText: string;
  stylePreset: BookArtStylePreset;
  characterNote: string;
  pagesDraft: BookPageBlueprint[];
  canUseAi?: boolean;
  readOnly?: boolean;
  onChangePagesDraft: (next: BookPageBlueprint[]) => void;
  onSyncTextFromPages: (joinedText: string) => void;
  onDataUpdated: (payload: { books?: Book[] }) => void;
  onStatusMsg: (msg: string) => void;
}

async function resizeImageFileToDataUrl(file: File, isCover: boolean): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("이미지를 불러올 수 없습니다."));
      el.src = objectUrl;
    });
    const maxDim = isCover ? 1400 : 1536;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("캔버스 컨텍스트를 생성하지 못했습니다.");
    ctx.drawImage(img, 0, 0, targetW, targetH);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const BookPageStudioPanel: React.FC<BookPageStudioPanelProps> = ({
  editingBookId,
  refreshKey = 0,
  title,
  level,
  learningGoal,
  fullText,
  stylePreset,
  characterNote,
  pagesDraft,
  canUseAi = true,
  readOnly = false,
  onChangePagesDraft,
  onSyncTextFromPages,
  onDataUpdated,
  onStatusMsg
}) => {
  const [planningPages, setPlanningPages] = useState(false);
  const [loadingIllus, setLoadingIllus] = useState(false);
  const [illustrations, setIllustrations] = useState<PageIllustration[]>([]);
  const [slotHints, setSlotHints] = useState<Record<number, string>>({});
  const [busySlot, setBusySlot] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    if (!editingBookId) {
      setIllustrations([]);
      return;
    }
    setLoadingIllus(true);
    fetch(`/api/books/illustrations?bookId=${encodeURIComponent(editingBookId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        setIllustrations(Array.isArray(data?.page_illustrations) ? data.page_illustrations : []);
      })
      .catch(() => {
        if (active) setIllustrations([]);
      })
      .finally(() => {
        if (active) setLoadingIllus(false);
      });
    return () => {
      active = false;
    };
  }, [editingBookId, refreshKey]);

  const applyPagesAndSync = (nextPages: BookPageBlueprint[]) => {
    const normalized = nextPages.map((p, idx) => ({ ...p, page_index: idx }));
    onChangePagesDraft(normalized);
    if (normalized.length > 0) {
      const joined = normalized
        .map((p) => (p.sentences || []).join("\n"))
        .filter(Boolean)
        .join("\n---\n");
      if (joined) onSyncTextFromPages(joined);
    }
  };

  const handlePlanPagesWithAI = async () => {
    if (!fullText.trim() || planningPages) return;
    setPlanningPages(true);
    try {
      const res = await fetch("/api/books/plan-pages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim() || "Storybook",
          fullText: fullText.trim(),
          level,
          learningGoal
        })
      });
      const data = await res.json();
      if (res.ok && data.ok && Array.isArray(data.pages)) {
        applyPagesAndSync(data.pages);
        onStatusMsg(`AI가 이야기 흐름에 맞춰 ${data.pages.length}개 페이지 초안을 구성했습니다.`);
        playSoftTone(740, 0.14);
      } else {
        onStatusMsg(data.error || "페이지 초안 구성에 실패했습니다.");
      }
    } catch {
      onStatusMsg("페이지 초안 요청 중 오류가 발생했습니다.");
    } finally {
      setPlanningPages(false);
    }
  };

  const handleLoadAutoSplit = () => {
    if (!fullText.trim()) return;
    const spreads = splitBookIntoContextPages({
      id: "draft",
      title: title || "Draft",
      subtitle_kr: "",
      level,
      full_text: fullText,
      vocab: [],
      chunks: [],
      core_expressions: []
    });
    const blueprint: BookPageBlueprint[] = spreads.map((sp, idx) => ({
      page_index: idx,
      sentences: sp.sentences.map((s) => s.en),
      kr: sp.sentences.map((s) => s.kr),
      scene_note: ""
    }));
    onChangePagesDraft(blueprint);
    onStatusMsg(`현재 본문 기준으로 ${blueprint.length}개 페이지를 편집 모드로 불러왔습니다.`);
  };

  const handleUploadSlot = async (pageIndex: number, file: File | undefined) => {
    if (!file || !editingBookId || busySlot !== null) return;
    setBusySlot(pageIndex);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, pageIndex === -1);
      const res = await fetch("/api/books/illustrations/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookId: editingBookId,
          pageIndex,
          imageDataUrl: dataUrl
        })
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        invalidateBookIllustrationsCache(editingBookId);
        if (Array.isArray(data.page_illustrations)) {
          setIllustrations(data.page_illustrations);
        }
        if (Array.isArray(data.books)) {
          onDataUpdated({ books: data.books });
        }
        onStatusMsg(
          pageIndex === -1
            ? "표지 이미지를 직접 등록했습니다."
            : `Page ${pageIndex + 1} 삽화를 직접 등록했습니다.`
        );
        playSoftTone(820, 0.16);
      } else {
        onStatusMsg(data.error || "이미지 업로드에 실패했습니다.");
      }
    } catch (err: any) {
      onStatusMsg(err?.message || "이미지 처리 중 오류가 발생했습니다.");
    } finally {
      setBusySlot(null);
    }
  };

  const handleRegenerateSingleSlot = async (pageIndex: number) => {
    if (!editingBookId || busySlot !== null) return;
    setBusySlot(pageIndex);
    try {
      const res = await fetch("/api/books/illustrations/regenerate-page", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookId: editingBookId,
          pageIndex,
          customPromptHint: (slotHints[pageIndex] || "").trim(),
          artDirectionOverride: {
            style_preset: stylePreset,
            character_note: characterNote
          }
        })
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        invalidateBookIllustrationsCache(editingBookId);
        if (Array.isArray(data.page_illustrations)) {
          setIllustrations(data.page_illustrations);
        }
        if (Array.isArray(data.books)) {
          onDataUpdated({ books: data.books });
        }
        onStatusMsg(
          pageIndex === -1
            ? "표지 일러스트 1장을 새로 그렸습니다."
            : `Page ${pageIndex + 1} 삽화 1장을 새로 그렸습니다.`
        );
        playSoftTone(840, 0.16);
      } else {
        onStatusMsg(data.error || "단일 장면 재생성에 실패했습니다.");
      }
    } catch {
      onStatusMsg("단일 장면 재생성 요청 중 오류가 발생했습니다.");
    } finally {
      setBusySlot(null);
    }
  };

  const fallbackSpreads = fullText.trim()
    ? splitBookIntoContextPages({
        id: editingBookId || "preview",
        title: title || "Preview",
        subtitle_kr: "",
        level,
        full_text: fullText,
        vocab: [],
        chunks: [],
        core_expressions: []
      })
    : [];
  const illusStoryMax = illustrations.reduce(
    (max, it) => (!it.is_cover && Number(it.page_index) >= 0 ? Math.max(max, Number(it.page_index) + 1) : max),
    0
  );
  const effectivePageCount = Math.max(pagesDraft.length, fallbackSpreads.length, illusStoryMax);

  return (
    <div className="space-y-4">
      {/* Sub-panel A: Explicit Page Spread Blueprint Editor */}
      <div className="rounded-xl border border-[#e5dcc9] bg-[#faf6ee] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-sky-700" />
            <span className="text-xs font-extrabold text-slate-800">
              페이지 구성 설계 ({pagesDraft.length > 0 ? `수동 확정 ${pagesDraft.length}쪽` : `자동 분할 ${fallbackSpreads.length}쪽`})
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {canUseAi && !readOnly && (
              <button
                type="button"
                onClick={handlePlanPagesWithAI}
                disabled={!fullText.trim() || planningPages}
                className="px-2.5 py-1 rounded-full bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-900 text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-50"
              >
                <Sparkles className="w-3 h-3" />
                {planningPages ? "AI 페이지 나누는 중..." : "AI 흐름별 페이지 초안"}
              </button>
            )}
            <button
              type="button"
              onClick={handleLoadAutoSplit}
              disabled={!fullText.trim() || planningPages || readOnly}
              className="px-2.5 py-1 rounded-full bg-white hover:bg-slate-50 border border-[#e5dcc9] text-slate-700 text-[11px] font-bold disabled:opacity-50"
            >
              자동 분할 불러오기
            </button>
            {pagesDraft.length > 0 && !readOnly && (
              <button
                type="button"
                onClick={() => onChangePagesDraft([])}
                className="px-2.5 py-1 rounded-full bg-white hover:bg-danger-50 border border-[#e5dcc9] text-slate-500 hover:text-danger-700 text-[11px] font-bold"
              >
                자동 분할로 되돌리기
              </button>
            )}
          </div>
        </div>

        {pagesDraft.length === 0 ? (
          <p className="text-[11px] text-slate-500 leading-relaxed">
            본문에 `---` 줄을 넣어 직접 페이지를 나누거나, 위 버튼으로 페이지별 문장 묶음과 장면 메모를 미리 확정해 두면 학생 뷰어·삽화·학습지가 정확히 이 구성으로 고정됩니다.
          </p>
        ) : (
          <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
            {pagesDraft.map((pg, idx) => (
              <div
                key={idx}
                className="rounded-lg border border-[#e5dcc9] bg-white p-2.5 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold text-sky-900">
                    Page {idx + 1}
                  </span>
                  <div className="flex items-center gap-1">
                    {idx > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...pagesDraft];
                          next[idx - 1] = {
                            ...next[idx - 1],
                            sentences: [...next[idx - 1].sentences, ...(pg.sentences || [])]
                          };
                          next.splice(idx, 1);
                          applyPagesAndSync(next);
                        }}
                        className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-[10px] font-bold text-slate-700 inline-flex items-center gap-1"
                      >
                        <Merge className="w-3 h-3" />
                        위로 합치기
                      </button>
                    )}
                    {pg.sentences.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...pagesDraft];
                          const last = next[idx].sentences[next[idx].sentences.length - 1];
                          next[idx] = {
                            ...next[idx],
                            sentences: next[idx].sentences.slice(0, -1)
                          };
                          next.splice(idx + 1, 0, {
                            page_index: idx + 1,
                            sentences: [last],
                            scene_note: ""
                          });
                          applyPagesAndSync(next);
                        }}
                        className="px-2 py-0.5 rounded bg-sky-50 hover:bg-sky-100 text-[10px] font-bold text-sky-800 inline-flex items-center gap-1"
                      >
                        <Plus className="w-3 h-3" />
                        마지막 줄 다음 쪽으로
                      </button>
                    )}
                    {pagesDraft.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = pagesDraft.filter((_, i) => i !== idx);
                          applyPagesAndSync(next);
                        }}
                        className="p-1 rounded hover:bg-danger-50 text-slate-400 hover:text-danger-600"
                        title="페이지 삭제"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                <textarea
                  rows={Math.min(4, Math.max(2, (pg.sentences || []).length))}
                  value={(pg.sentences || []).join("\n")}
                  onChange={(e) => {
                    const sents = e.target.value
                      .split(/\r?\n/)
                      .map((s) => s.trim())
                      .filter(Boolean);
                    const next = [...pagesDraft];
                    next[idx] = { ...pg, sentences: sents.length ? sents : [""] };
                    onChangePagesDraft(next);
                  }}
                  onBlur={() => applyPagesAndSync(pagesDraft)}
                  className="w-full px-2.5 py-1.5 rounded border border-[#e5dcc9] bg-[#fdfbf7] text-xs font-medium text-slate-800"
                />

                <input
                  type="text"
                  value={pg.scene_note || ""}
                  onChange={(e) => {
                    const next = [...pagesDraft];
                    next[idx] = { ...pg, scene_note: e.target.value };
                    onChangePagesDraft(next);
                  }}
                  placeholder="이 페이지 삽화 장면 연출 메모 (예: 주인공이 빨간 사과를 베어 무는 클로즈업)"
                  className="w-full px-2.5 py-1 rounded border border-[#e5dcc9] bg-white text-[11px] text-slate-700"
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Sub-panel B: Cover & Per-Page Illustration Upload / Single-Page AI Regenerate */}
      {editingBookId && (
        <div className="rounded-xl border border-[#e5dcc9] bg-[#faf6ee] p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <ImageIcon className="w-4 h-4 text-success-700" />
              <span className="text-xs font-extrabold text-slate-800">
                표지 · 페이지별 삽화 관리 (준비된 그림 첨부 또는 1장씩 다시 그리기)
              </span>
            </div>
            {loadingIllus && (
              <span className="text-[11px] font-semibold text-slate-500">불러오는 중...</span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[-1, ...Array.from({ length: Math.max(1, effectivePageCount) }, (_, i) => i)].map(
              (slotIdx) => {
                const ill = illustrations.find((it) => Number(it.page_index) === slotIdx);
                const isCover = slotIdx === -1;
                const isBusy = busySlot === slotIdx;
                const badgeLabel = !ill?.image_url
                  ? "미등록"
                  : ill.source === "uploaded"
                    ? "직접 첨부"
                    : ill.source === "prepared"
                      ? "패키지 삽화"
                      : "AI 생성";
                const pagePreviewText = isCover
                  ? title
                  : (pagesDraft[slotIdx]?.sentences || []).join(" ") ||
                    fallbackSpreads[slotIdx]?.sentences.map((s) => s.en).join(" ") ||
                    `Page ${slotIdx + 1}`;

                return (
                  <div
                    key={slotIdx}
                    className="rounded-lg border border-[#e5dcc9] bg-white p-2.5 space-y-2 flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-900">
                        {isCover ? "표지 (Cover)" : `Page ${slotIdx + 1}`}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          ill?.source === "uploaded" || ill?.source === "prepared"
                            ? "bg-success-50 text-success-800 border border-success-200"
                            : ill?.image_url
                              ? "bg-sky-50 text-sky-800 border border-sky-200"
                              : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {badgeLabel}
                      </span>
                    </div>

                    <div className="h-28 rounded-md bg-[#f5f0e6] border border-[#e5dcc9] overflow-hidden flex items-center justify-center">
                      {ill?.image_url ? (
                        <img
                          src={ill.image_url}
                          alt={isCover ? title : `Page ${slotIdx + 1}`}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <span className="text-[11px] text-slate-400">등록된 삽화 없음</span>
                      )}
                    </div>

                    <p className="text-[11px] text-slate-500 line-clamp-1" title={pagePreviewText}>
                      {pagePreviewText}
                    </p>

                    {canUseAi && !readOnly && (
                      <input
                        type="text"
                        value={slotHints[slotIdx] || ""}
                        onChange={(e) =>
                          setSlotHints((prev) => ({ ...prev, [slotIdx]: e.target.value }))
                        }
                        placeholder="1장 AI 재생성 시 수정 요청 (선택)"
                        className="w-full px-2 py-1 rounded border border-[#e5dcc9] bg-[#fdfbf7] text-[11px] text-slate-700"
                      />
                    )}

                    <div className="flex items-center gap-1.5">
                      <label
                        className={`flex-1 py-1.5 px-2 rounded-md border border-[#e5dcc9] bg-white hover:bg-slate-50 text-[11px] font-bold text-slate-700 inline-flex items-center justify-center gap-1 cursor-pointer ${
                          readOnly || busySlot !== null ? "opacity-50 pointer-events-none" : ""
                        }`}
                      >
                        <Upload className="w-3 h-3" />
                        {isBusy ? "처리 중..." : "그림 첨부"}
                        <input
                          type="file"
                          disabled={readOnly || busySlot !== null}
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = "";
                            void handleUploadSlot(slotIdx, f);
                          }}
                        />
                      </label>

                      {canUseAi && !readOnly && (
                        <button
                          type="button"
                          disabled={busySlot !== null}
                          onClick={() => void handleRegenerateSingleSlot(slotIdx)}
                          className="flex-1 py-1.5 px-2 rounded-md bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[11px] font-bold text-sky-900 inline-flex items-center justify-center gap-1 disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3 h-3 ${isBusy ? "animate-spin" : ""}`} />
                          {isBusy ? "그리는 중..." : "이 1장만 다시"}
                        </button>
                      )}
                    </div>
                  </div>
                );
              }
            )}
          </div>
        </div>
      )}
    </div>
  );
};
