import React, { useEffect, useState } from "react";
import type {
  AdminAcademySummary,
  VocabVisibilityMap,
  VocabVisibilityTierKey
} from "../../types";

const VOCAB_TIER_LABELS: Array<{ key: VocabVisibilityTierKey; label: string }> = [
  { key: "elem_800", label: "초등 어휘 (800)" },
  { key: "mid_high", label: "중고등 기본 (1,800)" },
  { key: "all", label: "혼합 (초등+중고등)" },
  { key: "mid_advanced", label: "중등 심화 (DAY 01-40)" },
  { key: "essential_forms", label: "필수 변화·기초" }
];

const STATUS_LABEL: Record<string, string> = {
  pending: "승인 대기",
  active: "활성",
  suspended: "정지",
  rejected: "반려"
};

export const TeacherAdminTab: React.FC = () => {
  const [academies, setAcademies] = useState<AdminAcademySummary[]>([]);
  const [vocabVisibility, setVocabVisibility] = useState<VocabVisibilityMap>({
    elem_800: "academy_only",
    mid_high: "academy_only",
    all: "academy_only",
    mid_advanced: "academy_only",
    essential_forms: "academy_only"
  });
  const [loading, setLoading] = useState(true);
  const [adminMsg, setAdminMsg] = useState("");
  const [adminErr, setAdminErr] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const [resetType, setResetType] = useState<"teacher" | "student">("teacher");
  const [resetEmail, setResetEmail] = useState("");
  const [resetPassword, setResetPassword] = useState("");
  const [resetMsg, setResetMsg] = useState("");
  const [resetErr, setResetErr] = useState("");
  const [resetting, setResetting] = useState(false);

  const loadAdminData = async () => {
    setLoading(true);
    setAdminErr("");
    try {
      const res = await fetch("/api/admin/academies");
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setAdminErr(data.error || "관리자 데이터를 불러오지 못했습니다.");
        return;
      }
      setAcademies(Array.isArray(data.academies) ? data.academies : []);
      if (data.vocabVisibility) {
        setVocabVisibility(data.vocabVisibility);
      }
    } catch {
      setAdminErr("서버와 연결할 수 없습니다.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAdminData();
  }, []);

  const handleAcademyStatus = async (academyId: string, status: "active" | "suspended" | "rejected") => {
    setBusyId(`st:${academyId}`);
    setAdminErr("");
    setAdminMsg("");
    try {
      const res = await fetch("/api/admin/academies/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ academyId, status })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setAdminErr(data.error || "학원 상태 변경에 실패했습니다.");
        return;
      }
      if (Array.isArray(data.academies)) setAcademies(data.academies);
      setAdminMsg("학원 상태가 변경되었습니다.");
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleAi = async (academyId: string, nextEnabled: boolean) => {
    setBusyId(`ai:${academyId}`);
    setAdminErr("");
    setAdminMsg("");
    try {
      const res = await fetch("/api/admin/academies/ai-toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ academyId, enabled: nextEnabled })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setAdminErr(data.error || "AI 설정 변경에 실패했습니다.");
        return;
      }
      if (Array.isArray(data.academies)) setAcademies(data.academies);
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleVocabVisibility = async (tierKey: VocabVisibilityTierKey) => {
    const nextVis = vocabVisibility[tierKey] === "public" ? "academy_only" : "public";
    setBusyId(`vis:${tierKey}`);
    setAdminErr("");
    try {
      const res = await fetch("/api/admin/content-visibility", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tierKey, visibility: nextVis })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setAdminErr(data.error || "공개 범위 변경에 실패했습니다.");
        return;
      }
      if (data.vocabVisibility) {
        setVocabVisibility(data.vocabVisibility);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetMsg("");
    setResetErr("");
    setResetting(true);
    try {
      const res = await fetch("/api/admin/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetType: resetType,
          email: resetEmail.trim(),
          tempPassword: resetPassword.trim()
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setResetErr(data.error || "비밀번호 재설정에 실패했습니다.");
        return;
      }
      setResetEmail("");
      setResetPassword("");
      setResetMsg("임시 비밀번호가 재설정되었습니다.");
    } catch {
      setResetErr("서버에 연결할 수 없습니다.");
    } finally {
      setResetting(false);
    }
  };

  if (loading) {
    return <div className="py-12 text-sm text-slate-600">불러오는 중...</div>;
  }

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="pb-4 border-b border-[#e5dcc9] flex items-center justify-between gap-4">
        <h2 className="text-xl font-bold text-slate-900">플랫폼 관리</h2>
        <button
          type="button"
          onClick={() => void loadAdminData()}
          className="px-3 py-1.5 rounded-lg bg-white border border-[#e5dcc9] hover:bg-[#f2ece1] text-xs font-semibold text-slate-700 cursor-pointer"
        >
          새로고침
        </button>
      </div>

      {adminErr && <p className="text-xs font-medium text-rose-600">{adminErr}</p>}
      {adminMsg && <p className="text-xs font-medium text-emerald-700">{adminMsg}</p>}

      {/* 1. Academies */}
      <section className="bg-white border border-[#e5dcc9] rounded-xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900">학원 관리 ({academies.length})</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#e5dcc9] text-slate-500 font-semibold">
                <th className="py-2.5 pr-3">학원명</th>
                <th className="py-2.5 px-2">원장님</th>
                <th className="py-2.5 px-2">이메일</th>
                <th className="py-2.5 px-2">학생/강사</th>
                <th className="py-2.5 px-2">코드</th>
                <th className="py-2.5 px-2">상태</th>
                <th className="py-2.5 px-2">AI 생성</th>
                <th className="py-2.5 pl-2 text-right">관리</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5dcc9]">
              {academies.map((a) => {
                const isBada = a.id === "acad_bada";
                return (
                  <tr key={a.id} className="text-slate-800">
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">{a.name}</td>
                    <td className="py-2.5 px-2">{a.director_name || "-"}</td>
                    <td className="py-2.5 px-2 text-slate-600">{a.director_email || "-"}</td>
                    <td className="py-2.5 px-2">
                      {a.student_count}명 / {a.teacher_count}명
                    </td>
                    <td className="py-2.5 px-2 font-mono font-semibold">{a.join_code || "-"}</td>
                    <td className="py-2.5 px-2">{STATUS_LABEL[a.status] || a.status}</td>
                    <td className="py-2.5 px-2">
                      <button
                        type="button"
                        disabled={busyId !== null}
                        onClick={() => void handleToggleAi(a.id, !a.ai_generation_enabled)}
                        className={`px-2.5 py-1 rounded-md border text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                          a.ai_generation_enabled
                            ? "bg-[#0284c7] border-[#0284c7] text-white"
                            : "bg-[#fbf8f2] border-[#d8ceb8] text-slate-600"
                        }`}
                      >
                        {a.ai_generation_enabled ? "ON" : "OFF"}
                      </button>
                    </td>
                    <td className="py-2.5 pl-2 text-right whitespace-nowrap space-x-1.5">
                      {!isBada && (a.status === "pending" || a.status === "rejected") && (
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => void handleAcademyStatus(a.id, "active")}
                          className="px-2.5 py-1 rounded-md bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          승인
                        </button>
                      )}
                      {!isBada && a.status === "pending" && (
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => void handleAcademyStatus(a.id, "rejected")}
                          className="px-2.5 py-1 rounded-md bg-[#fbf8f2] hover:bg-[#f2ece1] border border-[#d8ceb8] text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          반려
                        </button>
                      )}
                      {!isBada && a.status === "active" && (
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => void handleAcademyStatus(a.id, "suspended")}
                          className="px-2.5 py-1 rounded-md bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          정지
                        </button>
                      )}
                      {!isBada && a.status === "suspended" && (
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => void handleAcademyStatus(a.id, "active")}
                          className="px-2.5 py-1 rounded-md bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          재개
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Vocab Visibility */}
      <section className="bg-white border border-[#e5dcc9] rounded-xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900">어휘 공개 범위</h3>
        <div className="divide-y divide-[#e5dcc9] border-t border-[#e5dcc9]">
          {VOCAB_TIER_LABELS.map((item) => {
            const isPub = vocabVisibility[item.key] === "public";
            return (
              <div key={item.key} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                <span className="font-semibold text-slate-800">{item.label}</span>
                <button
                  type="button"
                  disabled={busyId !== null}
                  onClick={() => void handleToggleVocabVisibility(item.key)}
                  className={`px-3 py-1 rounded-md border text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                    isPub
                      ? "bg-[#0284c7] border-[#0284c7] text-white"
                      : "bg-[#fbf8f2] border-[#d8ceb8] text-slate-700"
                  }`}
                >
                  {isPub ? "공개" : "본원 전용"}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Temporary Password Reset */}
      <section className="bg-white border border-[#e5dcc9] rounded-xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900">임시 비밀번호 재설정</h3>
        <form onSubmit={handleResetPassword} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <select
            value={resetType}
            onChange={(e) => setResetType(e.target.value === "student" ? "student" : "teacher")}
            className="px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#0284c7]"
          >
            <option value="teacher">선생님</option>
            <option value="student">개인/학생</option>
          </select>
          <input
            type="email"
            value={resetEmail}
            onChange={(e) => setResetEmail(e.target.value)}
            placeholder="계정 이메일"
            className="px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-xs text-slate-900 focus:outline-none focus:border-[#0284c7]"
          />
          <input
            type="text"
            value={resetPassword}
            onChange={(e) => setResetPassword(e.target.value)}
            placeholder="새 임시 비밀번호 (6자 이상)"
            className="px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-xs text-slate-900 focus:outline-none focus:border-[#0284c7]"
          />
          <button
            type="submit"
            disabled={resetting}
            className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold transition disabled:opacity-50 cursor-pointer"
          >
            {resetting ? "처리 중..." : "재설정"}
          </button>
        </form>
        {resetErr && <p className="text-xs font-medium text-rose-600">{resetErr}</p>}
        {resetMsg && <p className="text-xs font-medium text-emerald-700">{resetMsg}</p>}
      </section>
    </div>
  );
};
