import React, { useEffect, useState } from "react";
import { Award, CheckCircle2, ChevronDown, ChevronUp, RotateCcw, Save, Sparkles } from "lucide-react";
import type { Book, PhonicsTrackMode, StudentPhonicsState, StudentUser } from "../../types";
import {
  getPhonicsBookByStepIdx,
  PHONICS_SIGHT_WORDS_47,
  PHONICS_STEPS
} from "../../data/phonicsKindergarten";
import { playSoftTone } from "../../utils/speech";

interface TeacherPhonicsPanelProps {
  student: StudentUser;
  books: Book[];
  onUsersUpdated?: (users: StudentUser[]) => void;
}

/**
 * Teacher coaching panel card displaying the Kindergarten Pre-Grammar Phonics track,
 * Step 1-4 test pass status, Decodable Book 1-3 pairing, 47 Core+PreK Sight Words mastery,
 * and manual track/step/book/daily override controls.
 */
export const TeacherPhonicsPanel: React.FC<TeacherPhonicsPanelProps> = ({
  student,
  onUsersUpdated
}) => {
  const [phonicsState, setPhonicsState] = useState<StudentPhonicsState | null>(null);
  const [trackMode, setTrackMode] = useState<PhonicsTrackMode>("grammar");
  const [stepSelect, setStepSelect] = useState<number>(1);
  const [bookIdxSelect, setBookIdxSelect] = useState<number>(1);
  const [syncBook, setSyncBook] = useState<boolean>(true);
  const [showSightGrid, setShowSightGrid] = useState<boolean>(false);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch(`/api/phonics/state?userId=${encodeURIComponent(student.id)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (active && data.ok) {
          const { ok: _ok, ...rest } = data;
          const st = rest as StudentPhonicsState;
          setPhonicsState(st);
          setTrackMode(st.progress.track_mode);
          setStepSelect(st.progress.current_step || 1);
          setBookIdxSelect(st.progress.current_book_idx || 1);
          setSavedMsg("");
        }
      } catch {
        // ignore network hiccup
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [student.id, student.current_book_id, student.level]);

  const applySettings = async (
    opts: {
      resetTodayDone?: boolean;
      resetWeakItems?: boolean;
      overrideSyncBook?: boolean;
    },
    successLabel: string
  ) => {
    setSaving(true);
    setSavedMsg("");
    try {
      const res = await fetch("/api/phonics/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: student.id,
          trackMode,
          currentStep: stepSelect,
          currentBookIdx: bookIdxSelect,
          syncBook: opts.overrideSyncBook !== undefined ? opts.overrideSyncBook : syncBook,
          resetTodayDone: Boolean(opts.resetTodayDone),
          resetWeakItems: Boolean(opts.resetWeakItems)
        })
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        if (data.state) {
          setPhonicsState(data.state);
          setTrackMode(data.state.progress.track_mode);
          setStepSelect(data.state.progress.current_step || 1);
          setBookIdxSelect(data.state.progress.current_book_idx || 1);
        }
        if (Array.isArray(data.users) && onUsersUpdated) {
          onUsersUpdated(data.users);
        }
        setSavedMsg(successLabel);
        playSoftTone(820, 0.14);
      }
    } finally {
      setSaving(false);
    }
  };

  if (!phonicsState) return null;

  const { progress, summary, dailyDoneToday } = phonicsState;
  const pairedBook = getPhonicsBookByStepIdx(stepSelect, bookIdxSelect);
  const weakPhonemes = progress.weak_phonemes || [];
  const weakSightWords = progress.weak_sight_words || [];

  return (
    <div className="pt-6 border-t border-[#e5dcc9] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-sky-700" />
          <div>
            <h3 className="text-base font-bold text-slate-900">
              유치부 파닉스 &amp; Dolch 사이트워드 맞춤 관리
            </h3>
            <p className="text-xs text-slate-500">
              문법 전 단계(Step 1~4 × 12권) 및 원서 핵심 22 + Pre-K 40(총 47개) 사이트워드 누적 복습 현황입니다.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`px-2.5 py-1 rounded-full font-bold border ${
              progress.track_mode === "phonics" || progress.track_mode === "sight_words"
                ? "bg-sky-50 border-sky-200 text-sky-900"
                : "bg-slate-50 border-slate-200 text-slate-600"
            }`}
          >
            {progress.track_mode === "phonics"
              ? `파닉스 진행 중 · Step ${progress.current_step} Book ${progress.current_book_idx}`
              : progress.track_mode === "sight_words"
                ? `사이트워드 마스터 중 · ${phonicsState.dolchSummary?.passedCategoryCount ?? 0}/6 단계`
                : progress.graduated_to_grammar
                  ? "파닉스·사이트워드 졸업 (문법 트랙)"
                  : "현재 문법 트랙 사용 중"}
          </span>
          <span
            className={`px-2.5 py-1 rounded-full font-bold border ${
              dailyDoneToday
                ? "bg-success-50 border-success-200 text-success-700"
                : "bg-slate-50 border-slate-200 text-slate-500"
            }`}
          >
            {dailyDoneToday ? "오늘 완료" : "오늘 미완료"}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 font-bold text-amber-800">
            Dolch {phonicsState.dolchSummary?.masteredCount ?? summary.masteredCount}/{phonicsState.dolchSummary?.total ?? 315} 마스터
          </span>
        </div>
      </div>

      {/* Step 1-4 Pass Status Strip */}
      <div className="flex flex-wrap items-center gap-2">
        {PHONICS_STEPS.map((st) => {
          const rec = progress.step_passed?.[String(st.step)];
          const passed = Boolean(rec?.passed);
          return (
            <span
              key={st.step}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border inline-flex items-center gap-1 ${
                passed
                  ? "bg-success-50 border-success-200 text-success-800"
                  : "bg-white border-[#e5dcc9] text-slate-500"
              }`}
            >
              <Award className="w-3 h-3" />
              Step {st.step} {passed ? `통과 (${rec?.best_score || 100}%)` : "진행 전"}
            </span>
          );
        })}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-[#fbf8f2]/75 border border-[#e5dcc9] rounded-2xl p-4">
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                홈 3번 카드 트랙
              </label>
              <select
                value={trackMode}
                onChange={(e) => setTrackMode(e.target.value as PhonicsTrackMode)}
                className="w-full px-3 py-2 rounded-xl border border-[#e5dcc9] bg-white text-xs font-bold"
              >
                <option value="phonics">파닉스 &amp; 사이트워드 (Step 1~4)</option>
                <option value="sight_words">사이트워드 315 마스터 (문법 전 단계)</option>
                <option value="grammar">문장 · 문법 10단계</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                파닉스 Step
              </label>
              <select
                value={stepSelect}
                onChange={(e) => setStepSelect(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-[#e5dcc9] bg-white text-xs font-bold"
              >
                {PHONICS_STEPS.map((st) => (
                  <option key={st.step} value={st.step}>
                    Step {st.step} ({st.phonemes.map((p) => p.symbol).join(", ")})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Step 내 권수
              </label>
              <select
                value={bookIdxSelect}
                onChange={(e) => setBookIdxSelect(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-[#e5dcc9] bg-white text-xs font-bold"
              >
                {[1, 2, 3].map((bIdx) => {
                  const bk = getPhonicsBookByStepIdx(stepSelect, bIdx);
                  return (
                    <option key={bIdx} value={bIdx}>
                      {bIdx}권 · {bk.title}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={syncBook}
              onChange={(e) => setSyncBook(e.target.checked)}
              className="w-4 h-4 accent-sky-700 rounded"
            />
            저장 시 짝꿍 원서 《{pairedBook.title}》({pairedBook.subtitle_kr})로 자동 배정
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                applySettings(
                  {},
                  trackMode === "phonics"
                    ? `Step ${stepSelect} Book ${bookIdxSelect} (${pairedBook.title})로 배정했습니다.`
                    : trackMode === "sight_words"
                      ? "사이트워드 315 마스터 트랙으로 전환했습니다."
                      : "문장·문법 트랙으로 전환했습니다."
                )
              }
              className="px-4 py-1.5 rounded-full btn-slate-glass text-xs font-bold inline-flex items-center gap-1"
            >
              <Save className="w-3.5 h-3.5" />
              파닉스 설정 저장
            </button>

            {dailyDoneToday && (
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  applySettings(
                    { resetTodayDone: true, overrideSyncBook: false },
                    "오늘 파닉스 완료 상태를 초기화했습니다. 학생이 오늘 한 번 더 진행할 수 있습니다."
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

        <div className="space-y-2.5 md:border-l md:border-[#e5dcc9] md:pl-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700">
              복습 필요 음가 · 사이트워드 큐
            </span>
            <div className="flex items-center gap-2">
              {(weakPhonemes.length > 0 || weakSightWords.length > 0) && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    applySettings(
                      { resetWeakItems: true, overrideSyncBook: false },
                      "오답 복습 큐를 초기화했습니다."
                    )
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-slate-800"
                >
                  <RotateCcw className="w-3 h-3" /> 초기화
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowSightGrid((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 hover:text-sky-900"
              >
                47개 상세 {showSightGrid ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {weakPhonemes.length === 0 && weakSightWords.length === 0 ? (
            <p className="text-xs text-slate-500">
              현재 밀린 약점 음가나 틀린 사이트워드가 없습니다.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {weakPhonemes.map((ph) => (
                <span
                  key={`wp_${ph}`}
                  className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900"
                >
                  음가 [{ph}]
                </span>
              ))}
              {weakSightWords.map((sw) => (
                <span
                  key={`wsw_${sw}`}
                  className="px-2.5 py-1 rounded-full bg-danger-50 border border-danger-200 text-xs font-bold text-danger-800"
                >
                  {sw}
                </span>
              ))}
            </div>
          )}

          {showSightGrid && (
            <div className="pt-2 border-t border-[#e5dcc9] grid grid-cols-3 sm:grid-cols-4 gap-1.5 max-h-48 overflow-y-auto pr-1">
              {PHONICS_SIGHT_WORDS_47.map((sw) => {
                const rec =
                  progress.sight_word_mastery?.[sw.word] ||
                  progress.sight_word_mastery?.[sw.word.toLowerCase()];
                const box = Number(rec?.box) || 0;
                const seen = Number(rec?.seen) || 0;
                const cls =
                  box >= 2
                    ? "bg-success-50 border-success-200 text-success-800"
                    : seen > 0
                      ? "bg-sky-50 border-sky-200 text-sky-800"
                      : "bg-white border-[#e5dcc9] text-slate-500";
                return (
                  <div
                    key={sw.word}
                    className={`px-2 py-1 rounded-lg border text-[11px] font-bold flex items-center justify-between ${cls}`}
                    title={`${sw.meaningKr} (S${sw.step})`}
                  >
                    <span>{sw.word}</span>
                    <span className="text-[9px] opacity-75">B{box}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
