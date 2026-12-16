import React, { useState } from "react";
import { Lock, LogOut } from "lucide-react";
import type { FamilyProfileSummary, FamilySessionInfo } from "../types";

interface FamilyProfilePickerProps {
  family: FamilySessionInfo;
  profiles: FamilyProfileSummary[];
  activeProfileId: string;
  onSelectProfile: (profileUserId: string) => Promise<void> | void;
  onOpenParentConsole: () => void;
  onLogout: () => Promise<void> | void;
}

export const FamilyProfilePicker: React.FC<FamilyProfilePickerProps> = ({
  family,
  profiles,
  activeProfileId,
  onSelectProfile,
  onOpenParentConsole,
  onLogout
}) => {
  const [selectingId, setSelectingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  const handlePick = async (p: FamilyProfileSummary) => {
    if (p.status !== "active" || selectingId) return;
    setErrorMsg("");
    setSelectingId(p.id);
    try {
      await onSelectProfile(p.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "프로필을 선택하지 못했습니다.");
    } finally {
      setSelectingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#fdfaf2] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-3xl space-y-8">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e5dcc9] pb-4">
          <div className="flex items-center gap-3">
            <img
              src="/assets/popo-3d.jpg"
              alt="BADA English"
              className="w-10 h-10 rounded-full object-cover border border-[#e5dcc9]"
            />
            <div>
              <h1 className="text-lg font-bold text-slate-900">{family.familyName}</h1>
              <p className="text-xs text-slate-500">학습할 프로필을 선택해 주세요.</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenParentConsole}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-[#d8ceb8] hover:border-[#0284c7] text-xs font-semibold text-slate-800 transition cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 text-slate-600" />
              보호자 관리
            </button>
            <button
              type="button"
              onClick={() => void onLogout()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#f2ece1] hover:bg-[#e8dfd1] text-xs font-semibold text-slate-700 transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              로그아웃
            </button>
          </div>
        </header>

        {errorMsg && (
          <p className="text-xs font-medium text-danger-600 text-center">{errorMsg}</p>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {profiles.map((p) => {
            const isSelected = p.id === activeProfileId;
            const isDisabled = p.status !== "active" || selectingId !== null;
            const initialChar = (p.name || "?").trim().slice(0, 1);
            const affiliation = p.is_owner
              ? "대표"
              : p.account_type === "academy"
                ? p.academy_name || "학원 소속"
                : "개인 학습";

            return (
              <button
                key={p.id}
                type="button"
                disabled={isDisabled}
                onClick={() => void handlePick(p)}
                className={`group text-center bg-white rounded-xl border p-5 flex flex-col items-center gap-3 transition cursor-pointer disabled:opacity-60 ${
                  isSelected
                    ? "border-[#0284c7] ring-2 ring-[#0284c7]/20"
                    : "border-[#e5dcc9] hover:border-[#0284c7]"
                }`}
              >
                <div
                  className={`w-16 h-16 rounded-full flex items-center justify-center text-xl font-bold border transition ${
                    p.is_owner
                      ? "bg-[#fbf8f2] text-slate-800 border-[#d8ceb8]"
                      : "bg-sky-50 text-[#0284c7] border-sky-200 group-hover:bg-[#0284c7] group-hover:text-white"
                  }`}
                >
                  {initialChar}
                </div>

                <div className="space-y-1 w-full">
                  <div className="text-sm font-bold text-slate-900 truncate">{p.name}</div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {p.grade_label || "-"} · {p.level}
                  </div>
                </div>

                <span className="inline-block px-2.5 py-0.5 rounded bg-[#fbf8f2] border border-[#e5dcc9] text-[11px] font-medium text-slate-700 truncate max-w-full">
                  {selectingId === p.id ? "불러오는 중..." : affiliation}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
