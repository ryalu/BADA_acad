import React, { useState } from "react";
import { ArrowLeft } from "lucide-react";
import type { Academy, Book, FamilySessionInfo, PendingJoinRequest, StudentUser } from "../types";

const GRADE_OPTIONS = [
  "유치부 (5세)",
  "유치부 (6세)",
  "유치부 (7세)",
  "초등 1학년",
  "초등 2학년",
  "초등 3학년",
  "초등 4학년",
  "초등 5학년",
  "초등 6학년",
  "중등 1학년",
  "중등 2학년",
  "중등 3학년",
  "고등",
  "성인·일반"
];

interface StudentSettingsViewProps {
  user: StudentUser;
  academy: Academy | null;
  books: Book[];
  pendingJoinRequest: PendingJoinRequest | null;
  family?: FamilySessionInfo | null;
  onBackHome: () => void;
  onUserUpdated: (user: StudentUser) => void;
  onPendingJoinRequestChanged: (req: PendingJoinRequest | null) => void;
  onFamilyConverted?: () => Promise<void> | void;
  onOpenFamilyConsole?: () => void;
  onOpenPersonalWorksheets?: () => void;
  onAccountDeleted: () => Promise<void> | void;
}

export const StudentSettingsView: React.FC<StudentSettingsViewProps> = ({
  user,
  academy,
  books,
  pendingJoinRequest,
  family = null,
  onBackHome,
  onUserUpdated,
  onPendingJoinRequestChanged,
  onFamilyConverted,
  onOpenFamilyConsole,
  onOpenPersonalWorksheets,
  onAccountDeleted
}) => {
  const isPersonal = (user.account_type || "academy") === "personal";

  const [name, setName] = useState(user.name);
  const [gradeLabel, setGradeLabel] = useState(user.grade_label || "초등 2학년");
  const [alphabetEnabled, setAlphabetEnabled] = useState(Boolean(user.alphabet_enabled));
  const [selectedBookId, setSelectedBookId] = useState(user.current_book_id || "");
  const [profileMsg, setProfileMsg] = useState("");
  const [profileErr, setProfileErr] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const [joinCode, setJoinCode] = useState("");
  const [joinMsg, setJoinMsg] = useState("");
  const [joinErr, setJoinErr] = useState("");
  const [joining, setJoining] = useState(false);

  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [pwMsg, setPwMsg] = useState("");
  const [pwErr, setPwErr] = useState("");
  const [savingPw, setSavingPw] = useState(false);

  const [delPw, setDelPw] = useState("");
  const [delErr, setDelErr] = useState("");
  const [deleting, setDeleting] = useState(false);

  // Upgrade solo personal account to Family Account
  const [famName, setFamName] = useState("");
  const [famPin, setFamPin] = useState("");
  const [famChildName, setFamChildName] = useState("");
  const [famChildGrade, setFamChildGrade] = useState("초등 2학년");
  const [famErr, setFamErr] = useState("");
  const [famSaving, setFamSaving] = useState(false);

  const handleSetupFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    setFamErr("");
    if (!/^\d{4}$/.test(famPin.trim())) {
      setFamErr("보호자 PIN은 숫자 4자리로 입력해 주세요.");
      return;
    }
    setFamSaving(true);
    try {
      const res = await fetch("/api/family/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          familyName: famName.trim() || undefined,
          parentPin: famPin.trim(),
          childName: famChildName.trim() || undefined,
          childGradeLabel: famChildName.trim() ? famChildGrade : undefined
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setFamErr(data.error || "가족 계정 전환에 실패했습니다.");
        return;
      }
      if (onFamilyConverted) {
        await onFamilyConverted();
      }
    } catch {
      setFamErr("서버에 연결할 수 없습니다.");
    } finally {
      setFamSaving(false);
    }
  };

  const handleSavePersonalSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg("");
    setProfileErr("");
    setSavingProfile(true);
    try {
      const res = await fetch("/api/account/self-update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          grade_label: gradeLabel,
          alphabet_enabled: alphabetEnabled,
          current_book_id: selectedBookId
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.user) {
        setProfileErr(data.error || "설정을 저장하지 못했습니다.");
        return;
      }
      onUserUpdated(data.user);
      setProfileMsg("저장되었습니다.");
    } catch {
      setProfileErr("서버에 연결할 수 없습니다.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSubmitJoinRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinMsg("");
    setJoinErr("");
    const clean = joinCode.trim().toUpperCase();
    if (!clean) {
      setJoinErr("학원 코드 6자리를 입력해 주세요.");
      return;
    }
    setJoining(true);
    try {
      const res = await fetch("/api/academy/join-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ academyCode: clean })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setJoinErr(data.error || "가입 요청을 보내지 못했습니다.");
        return;
      }
      setJoinCode("");
      onPendingJoinRequestChanged(data.pendingJoinRequest || null);
      setJoinMsg("학원 가입 요청이 전송되었습니다.");
    } catch {
      setJoinErr("서버에 연결할 수 없습니다.");
    } finally {
      setJoining(false);
    }
  };

  const handleCancelJoinRequest = async () => {
    setJoinMsg("");
    setJoinErr("");
    setJoining(true);
    try {
      const res = await fetch("/api/academy/join-request/cancel", { method: "POST" });
      if (res.ok) {
        onPendingJoinRequestChanged(null);
      }
    } finally {
      setJoining(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg("");
    setPwErr("");
    setSavingPw(true);
    try {
      const res = await fetch("/api/account/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: curPw, newPassword: newPw })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setPwErr(data.error || "비밀번호 변경에 실패했습니다.");
        return;
      }
      setCurPw("");
      setNewPw("");
      setPwMsg("비밀번호가 변경되었습니다.");
    } catch {
      setPwErr("서버에 연결할 수 없습니다.");
    } finally {
      setSavingPw(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDelErr("");
    if (!window.confirm("정말 탈퇴하시겠습니까? 학습 기록이 삭제되며 되돌릴 수 없습니다.")) {
      return;
    }
    setDeleting(true);
    try {
      const res = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: delPw })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setDelErr(data.error || "탈퇴 처리에 실패했습니다.");
        return;
      }
      await onAccountDeleted();
    } catch {
      setDelErr("서버에 연결할 수 없습니다.");
    } finally {
      setDeleting(false);
    }
  };

  if (family?.isOwnerSession && (!family.isUnlocked || user.is_child_profile)) {
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between pb-3 border-b border-[#e5dcc9]">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#e5dcc9] hover:bg-[#f2ece1] text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            학습 맵으로
          </button>
          <h1 className="text-base font-bold text-slate-900">계정 설정</h1>
        </div>
        <section className="bg-white border border-[#e5dcc9] rounded-xl p-6 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">보호자 관리 안내</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            가족 계정 설정과 자녀 관리, 학원 소속 연결은 보호자 잠금 해제 후 가족 관리 페이지에서 변경할 수 있습니다.
          </p>
          {onOpenFamilyConsole && (
            <button
              type="button"
              onClick={onOpenFamilyConsole}
              className="px-4 py-2 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-semibold cursor-pointer"
            >
              보호자 관리 열기
            </button>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center justify-between pb-3 border-b border-[#e5dcc9]">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#e5dcc9] hover:bg-[#f2ece1] text-xs font-semibold text-slate-700 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          학습 맵으로
        </button>
        <h1 className="text-base font-bold text-slate-900">계정 설정</h1>
      </div>

      {/* 1. Basic Profile */}
      <section className="bg-white border border-[#e5dcc9] rounded-xl p-5 sm:p-6 space-y-4">
        <h2 className="text-sm font-bold text-slate-900">기본 정보</h2>
        {isPersonal ? (
          <form onSubmit={handleSavePersonalSettings} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">이름</label>
                <input
                  type="text"
                  maxLength={30}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-sm text-slate-900 focus:outline-none focus:border-[#0284c7]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">학년</label>
                <select
                  value={gradeLabel}
                  onChange={(e) => setGradeLabel(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-sm text-slate-900 focus:outline-none focus:border-[#0284c7]"
                >
                  {!GRADE_OPTIONS.includes(gradeLabel) && (
                    <option value={gradeLabel}>{gradeLabel}</option>
                  )}
                  {GRADE_OPTIONS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">학습 원서</label>
              <select
                value={selectedBookId}
                disabled={books.length === 0}
                onChange={(e) => setSelectedBookId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-sm text-slate-900 focus:outline-none focus:border-[#0284c7] disabled:bg-slate-50 disabled:text-slate-500"
              >
                {books.length === 0 ? (
                  <option value="">공개된 원서가 없습니다</option>
                ) : (
                  <>
                    <option value="">선택 안 함</option>
                    {books.map((b) => (
                      <option key={b.id} value={b.id}>
                        [{b.level}] {b.title}
                      </option>
                    ))}
                  </>
                )}
              </select>
            </div>

            <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={alphabetEnabled}
                onChange={(e) => setAlphabetEnabled(e.target.checked)}
                className="w-4 h-4 accent-[#0284c7]"
              />
              알파벳 A-Z 기초 학습 사용
            </label>

            {profileErr && <p className="text-xs font-medium text-danger-600">{profileErr}</p>}
            {profileMsg && <p className="text-xs font-medium text-success-700">{profileMsg}</p>}

            <div className="pt-1">
              <button
                type="submit"
                disabled={savingProfile}
                className="px-4 py-2 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-semibold transition disabled:opacity-50 cursor-pointer"
              >
                {savingProfile ? "저장 중..." : "저장"}
              </button>
            </div>
          </form>
        ) : (
          <dl className="divide-y divide-[#e5dcc9] text-sm">
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-slate-500">이름</dt>
              <dd className="font-semibold text-slate-900">{user.name}</dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-slate-500">학년 · 레벨</dt>
              <dd className="font-semibold text-slate-900">
                {user.grade_label} · {user.level}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-slate-500">소속 학원</dt>
              <dd className="font-semibold text-slate-900">{academy?.name || "-"}</dd>
            </div>
            {user.login_id && (
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-slate-500">로그인 아이디</dt>
                <dd className="font-semibold text-slate-900">{user.login_id}</dd>
              </div>
            )}
            {user.email && (
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-slate-500">이메일</dt>
                <dd className="font-semibold text-slate-900">{user.email}</dd>
              </div>
            )}
          </dl>
        )}
      </section>

      {/* 2. Academy Membership (Personal Only) */}
      {isPersonal && (
        <section className="bg-white border border-[#e5dcc9] rounded-xl p-5 sm:p-6 space-y-3.5">
          <h2 className="text-sm font-bold text-slate-900">학원 소속 연결</h2>
          {pendingJoinRequest ? (
            <div className="flex flex-wrap items-center justify-between gap-3 py-1">
              <div className="text-sm text-slate-800">
                <span className="font-semibold">{pendingJoinRequest.academy_name}</span> · 가입 승인 대기 중
              </div>
              <button
                type="button"
                disabled={joining}
                onClick={handleCancelJoinRequest}
                className="px-3 py-1.5 rounded-lg bg-[#fbf8f2] hover:bg-[#f2ece1] border border-[#d8ceb8] text-xs font-semibold text-slate-700 cursor-pointer"
              >
                요청 취소
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmitJoinRequest} className="flex flex-wrap items-center gap-2.5">
              <input
                type="text"
                maxLength={6}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                placeholder="학원 코드 6자리"
                className="w-40 px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-sm font-semibold uppercase text-slate-900 placeholder:normal-case placeholder:font-normal focus:outline-none focus:border-[#0284c7]"
              />
              <button
                type="submit"
                disabled={joining}
                className="px-4 py-2 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-semibold transition disabled:opacity-50 cursor-pointer"
              >
                {joining ? "전송 중..." : "가입 요청"}
              </button>
            </form>
          )}
          {joinErr && <p className="text-xs font-medium text-danger-600">{joinErr}</p>}
          {joinMsg && <p className="text-xs font-medium text-success-700">{joinMsg}</p>}
        </section>
      )}

      {/* 2-A. Personal Integrated Worksheets & HQ Binding Order */}
      {isPersonal && !family?.isOwnerSession && onOpenPersonalWorksheets && (
        <section className="bg-white border border-[#e5dcc9] rounded-xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">맞춤 학습지 출력 · 본원 제본 신청</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              내 진도에 맞춰 매일 하루치 혼합 학습지를 PDF로 인쇄하거나 본원 제본·택배를 신청할 수 있습니다.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenPersonalWorksheets}
            className="px-4 py-2 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-semibold transition cursor-pointer"
          >
            맞춤 학습지 열기
          </button>
        </section>
      )}

      {/* 2-B. Upgrade Solo Personal Account to Family Account */}
      {isPersonal && !user.family_id && !user.is_child_profile && !family?.isOwnerSession && (
        <section className="bg-white border border-[#e5dcc9] rounded-xl p-5 sm:p-6 space-y-3.5">
          <div>
            <h2 className="text-sm font-bold text-slate-900">가족 계정으로 전환</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              보호자 PIN 4자리를 설정하면 자녀별 프로필을 추가하고 한 계정에서 진도와 학습지를 관리할 수 있습니다.
            </p>
          </div>
          <form onSubmit={handleSetupFamily} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                inputMode="numeric"
                autoComplete="off"
                maxLength={4}
                value={famPin}
                onChange={(e) => setFamPin(e.target.value.replace(/[^0-9]/g, "").slice(0, 4))}
                placeholder="보호자 PIN (숫자 4자리)"
                style={{ WebkitTextSecurity: "disc" } as React.CSSProperties}
                className="px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-sm text-slate-900 focus:outline-none focus:border-[#0284c7]"
              />
              <input
                type="text"
                maxLength={40}
                value={famName}
                onChange={(e) => setFamName(e.target.value)}
                placeholder="가족 이름 (선택, 예: 우리 가족)"
                className="px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-sm text-slate-900 focus:outline-none focus:border-[#0284c7]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                maxLength={30}
                value={famChildName}
                onChange={(e) => setFamChildName(e.target.value)}
                placeholder="첫 자녀 이름 (선택, 나중에 추가 가능)"
                className="px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-sm text-slate-900 focus:outline-none focus:border-[#0284c7]"
              />
              <select
                value={famChildGrade}
                onChange={(e) => setFamChildGrade(e.target.value)}
                className="px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-sm text-slate-900 focus:outline-none focus:border-[#0284c7]"
              >
                {GRADE_OPTIONS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            {famErr && <p className="text-xs font-medium text-danger-600">{famErr}</p>}
            <button
              type="submit"
              disabled={famSaving}
              className="px-4 py-2 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-semibold transition disabled:opacity-50 cursor-pointer"
            >
              {famSaving ? "전환 중..." : "가족 계정 시작하기"}
            </button>
          </form>
        </section>
      )}

      {/* 3. Password Change (Email Accounts Only) */}
      {user.email && (
        <section className="bg-white border border-[#e5dcc9] rounded-xl p-5 sm:p-6 space-y-3.5">
          <h2 className="text-sm font-bold text-slate-900">비밀번호 변경</h2>
          <form onSubmit={handleChangePassword} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="password"
              value={curPw}
              onChange={(e) => setCurPw(e.target.value)}
              placeholder="현재 비밀번호"
              className="px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-sm text-slate-900 focus:outline-none focus:border-[#0284c7]"
            />
            <input
              type="password"
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              placeholder="새 비밀번호 (6자 이상)"
              className="px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-sm text-slate-900 focus:outline-none focus:border-[#0284c7]"
            />
            <button
              type="submit"
              disabled={savingPw}
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold transition disabled:opacity-50 cursor-pointer"
            >
              {savingPw ? "변경 중..." : "비밀번호 변경"}
            </button>
          </form>
          {pwErr && <p className="text-xs font-medium text-danger-600">{pwErr}</p>}
          {pwMsg && <p className="text-xs font-medium text-success-700">{pwMsg}</p>}
        </section>
      )}

      {/* 4. Account Deletion (Personal Only) */}
      {isPersonal && (
        <section className="bg-white border border-[#e5dcc9] rounded-xl p-5 sm:p-6 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">회원 탈퇴</h2>
          <form onSubmit={handleDeleteAccount} className="flex flex-wrap items-center gap-2.5">
            <input
              type="password"
              value={delPw}
              onChange={(e) => setDelPw(e.target.value)}
              placeholder="비밀번호 확인"
              className="w-48 px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-sm text-slate-900 focus:outline-none focus:border-danger-500"
            />
            <button
              type="submit"
              disabled={deleting}
              className="px-4 py-2 rounded-lg border border-danger-300 bg-danger-50 hover:bg-danger-100 text-danger-700 text-xs font-semibold transition disabled:opacity-50 cursor-pointer"
            >
              {deleting ? "처리 중..." : "계정 삭제"}
            </button>
          </form>
          {delErr && <p className="text-xs font-medium text-danger-600">{delErr}</p>}
        </section>
      )}
    </div>
  );
};
