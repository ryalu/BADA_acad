import React, { useState } from "react";
import { ArrowLeft, Eye } from "lucide-react";
import type {
  AdminImpersonationState,
  QaJumpPreset,
  QaRoleKey
} from "../../types";

interface QaPreviewBarProps {
  impersonation: AdminImpersonationState;
  activeUserId?: string;
  onSwitchRole: (roleKey: QaRoleKey) => Promise<void>;
  onJumpState: (preset: QaJumpPreset, targetUserId?: string) => Promise<void>;
  onExitPreview: () => Promise<void>;
}

const ROLE_OPTIONS: Array<{ key: QaRoleKey; label: string }> = [
  { key: "student_phonics", label: "유치 학생 (파닉스)" },
  { key: "student_elem", label: "초등 학생 (원서·문법)" },
  { key: "family", label: "학부모 (가족 · PIN 1234)" },
  { key: "teacher", label: "선생님 (QA 원장)" }
];

const JUMP_OPTIONS: Array<{ key: QaJumpPreset; label: string }> = [
  { key: "phonics_step1", label: "파닉스 Step 1" },
  { key: "phonics_step4", label: "파닉스 Step 4" },
  { key: "sight_words_1", label: "사이트워드 1단계" },
  { key: "sight_words_6", label: "사이트워드 6단계" },
  { key: "grammar_stage1", label: "문법 Stage 1" },
  { key: "life_basics_all", label: "생활영어 10단원 열기" },
  { key: "life_basics_reset", label: "생활영어 초기화" },
  { key: "clear_today_done", label: "오늘 완료 초기화" }
];

function inferCurrentRoleKey(imp: AdminImpersonationState): QaRoleKey {
  if (imp.targetType === "teacher") return "teacher";
  if (imp.targetId === "stu_qa_phonics") return "student_phonics";
  if (imp.targetId === "stu_qa_parent") return "family";
  return "student_elem";
}

export const QaPreviewBar: React.FC<QaPreviewBarProps> = ({
  impersonation,
  activeUserId,
  onSwitchRole,
  onJumpState,
  onExitPreview
}) => {
  const [busy, setBusy] = useState(false);
  const [jumpVal, setJumpVal] = useState<string>("");

  const currentRoleKey = inferCurrentRoleKey(impersonation);
  const canJump =
    impersonation.targetType === "student" ||
    Boolean(activeUserId && activeUserId.startsWith("stu_qa_"));

  return (
    <div className="bg-slate-900 text-white border-b border-slate-700 px-3 sm:px-5 py-2 sticky top-0 z-[100]">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <Eye className="w-4 h-4 text-sky-400 shrink-0" />
          <span className="font-bold text-sky-300 shrink-0">관리자 테스트</span>
          <span className="text-slate-300 truncate">{impersonation.targetLabel}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="테스트 역할 전환"
            disabled={busy}
            value={currentRoleKey}
            onChange={async (e) => {
              const nextRole = e.target.value as QaRoleKey;
              setBusy(true);
              try {
                await onSwitchRole(nextRole);
              } finally {
                setBusy(false);
              }
            }}
            className="bg-slate-800 border border-slate-600 text-white rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer"
          >
            {ROLE_OPTIONS.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>

          {canJump && (
            <select
              aria-label="학습 상태 점프"
              disabled={busy}
              value={jumpVal}
              onChange={async (e) => {
                const preset = e.target.value as QaJumpPreset;
                if (!preset) return;
                setJumpVal("");
                setBusy(true);
                try {
                  const targetUid =
                    activeUserId && activeUserId.startsWith("stu_qa_")
                      ? activeUserId
                      : impersonation.targetId;
                  await onJumpState(preset, targetUid);
                } finally {
                  setBusy(false);
                }
              }}
              className="bg-slate-800 border border-slate-600 text-sky-200 rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer"
            >
              <option value="">상태 점프...</option>
              {JUMP_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onExitPreview();
              } finally {
                setBusy(false);
              }
            }}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#0284c7] hover:bg-sky-600 text-white font-bold cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            관리자로 돌아가기
          </button>
        </div>
      </div>
    </div>
  );
};
