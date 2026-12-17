import React, { useEffect, useState } from "react";
import { ArrowLeft, KeyRound, Lock, LogOut, Plus, Trash2, Users } from "lucide-react";
import type {
  Book,
  FamilyPendingJoinRequest,
  FamilyProfileSummary,
  FamilySessionInfo,
  StudentUser
} from "../types";
import { ALL_BADA_LEVELS } from "../utils/bookHelpers";
import { TeacherWorksheetsTab } from "./teacher/TeacherWorksheetsTab";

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

interface VoiceRecordingRow {
  id: string;
  user_id: string;
  book_id: string;
  week_num: number;
  repeat_num: number;
  transcript: string;
  audio_data_url?: string;
  created_at: string;
}

interface FamilyDashboardProps {
  family: FamilySessionInfo;
  profiles: FamilyProfileSummary[];
  books: Book[];
  onUnlocked: () => Promise<void> | void;
  onLocked: () => Promise<void> | void;
  onSelectProfileAndStudy: (profileUserId: string) => Promise<void> | void;
  onOpenProfilePicker: () => void;
  onBackToStudy: () => void;
  onDataUpdated: (payload: { books?: Book[] }) => void;
  onAccountDeleted: () => Promise<void> | void;
  onLogout: () => Promise<void> | void;
}

type FamilyTab = "progress" | "manage" | "worksheets" | "settings";

function toStudentUserShape(p: FamilyProfileSummary): StudentUser {
  return {
    id: p.id,
    name: p.name,
    grade_label: p.grade_label,
    grade_group: "grade_1_2",
    age: 8,
    level: p.level,
    current_book_id: p.current_book_id || "",
    account_type: p.account_type,
    academy_id: p.academy_id,
    classcard_level: p.classcard_level,
    classcard_mode: p.classcard_mode,
    alphabet_enabled: p.alphabet_enabled,
    completed_books: p.completed_books || [],
    daily_study_dates: p.daily_study_dates || {},
    progress_w1: Number(p.progress_w1) || 0,
    progress_w2: Number(p.progress_w2) || 0,
    progress_w3: Number(p.progress_w3) || 0,
    progress_w4: Number(p.progress_w4) || 0,
    audio_w1_url: p.audio_w1_url || "",
    audio_w4_url: p.audio_w4_url || "",
    w1_wpm: Number(p.w1_wpm) || 0,
    w4_wpm: Number(p.w4_wpm) || 0,
    w1_accuracy: Number(p.w1_accuracy) || 0,
    w4_accuracy: Number(p.w4_accuracy) || 0,
    strengths: [],
    weaknesses: []
  };
}

export const FamilyDashboard: React.FC<FamilyDashboardProps> = ({
  family,
  profiles: initialProfiles,
  books,
  onUnlocked,
  onLocked,
  onSelectProfileAndStudy,
  onOpenProfilePicker,
  onBackToStudy,
  onDataUpdated,
  onAccountDeleted,
  onLogout
}) => {
  const [activeTab, setActiveTab] = useState<FamilyTab>("progress");
  const [overviewProfiles, setOverviewProfiles] = useState<FamilyProfileSummary[]>(initialProfiles);
  const [pendingJoinRequests, setPendingJoinRequests] = useState<FamilyPendingJoinRequest[]>([]);

  // Lock gate state
  const [unlockMode, setUnlockMode] = useState<"pin" | "password">("pin");
  const [unlockPin, setUnlockPin] = useState("");
  const [unlockPassword, setUnlockPassword] = useState("");
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [unlockErr, setUnlockErr] = useState("");

  // Selected member in progress/worksheets
  const [selectedMemberId, setSelectedMemberId] = useState<string>(
    initialProfiles.find((p) => !p.is_owner)?.id || initialProfiles[0]?.id || ""
  );
  const [recordings, setRecordings] = useState<VoiceRecordingRow[]>([]);
  const [loadingRecordings, setLoadingRecordings] = useState(false);

  // Add personal child
  const [newChildName, setNewChildName] = useState("");
  const [newChildGrade, setNewChildGrade] = useState("초등 2학년");
  const [addingChild, setAddingChild] = useState(false);

  // Claim academy transfer code
  const [claimCode, setClaimCode] = useState("");
  const [claimStudentName, setClaimStudentName] = useState("");
  const [claimingCode, setClaimingCode] = useState(false);

  // Per-child edit state
  const [childEdits, setChildEdits] = useState<
    Record<
      string,
      {
        name: string;
        grade_label: string;
        level: string;
        current_book_id: string;
        alphabet_enabled: boolean;
      }
    >
  >({});
  const [joinCodeInputs, setJoinCodeInputs] = useState<Record<string, string>>({});
  const [manageMsg, setManageMsg] = useState("");
  const [manageErr, setManageErr] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Settings tab state
  const [familyNameInput, setFamilyNameInput] = useState(family.familyName || "");
  const [curPinOrPw, setCurPinOrPw] = useState("");
  const [pinAuthType, setPinAuthType] = useState<"pin" | "password">("pin");
  const [newParentPin, setNewParentPin] = useState("");
  const [curAccountPw, setCurAccountPw] = useState("");
  const [newAccountPw, setNewAccountPw] = useState("");
  const [delAccountPw, setDelAccountPw] = useState("");
  const [settingsMsg, setSettingsMsg] = useState("");
  const [settingsErr, setSettingsErr] = useState("");

  useEffect(() => {
    setFamilyNameInput(family.familyName || "");
  }, [family.familyName]);

  const loadOverview = async () => {
    if (!family.isUnlocked) return;
    try {
      const res = await fetch("/api/family/overview");
      const data = await res.json();
      if (res.ok && data.ok && Array.isArray(data.profiles)) {
        setOverviewProfiles(data.profiles);
        setPendingJoinRequests(Array.isArray(data.pendingJoinRequests) ? data.pendingJoinRequests : []);
      }
    } catch {
      // ignore network blip
    }
  };

  useEffect(() => {
    if (family.isUnlocked) {
      void loadOverview();
    } else {
      setOverviewProfiles(initialProfiles);
      setPendingJoinRequests([]);
    }
  }, [family.isUnlocked, family.id]);

  useEffect(() => {
    if (!overviewProfiles.some((p) => p.id === selectedMemberId)) {
      const next = overviewProfiles.find((p) => !p.is_owner) || overviewProfiles[0];
      if (next) setSelectedMemberId(next.id);
    }
    const nextEdits: typeof childEdits = {};
    overviewProfiles.forEach((p) => {
      nextEdits[p.id] = {
        name: p.name,
        grade_label: p.grade_label || "초등 2학년",
        level: p.level || "Level 1",
        current_book_id: p.current_book_id || "",
        alphabet_enabled: Boolean(p.alphabet_enabled)
      };
    });
    setChildEdits(nextEdits);
  }, [overviewProfiles]);

  useEffect(() => {
    if (!family.isUnlocked || !selectedMemberId || activeTab !== "progress") {
      setRecordings([]);
      return;
    }
    let cancelled = false;
    setLoadingRecordings(true);
    fetch(`/api/recordings?userId=${encodeURIComponent(selectedMemberId)}`)
      .then((res) => (res.ok ? res.json() : { ok: false, recordings: [] }))
      .then((data) => {
        if (!cancelled) {
          setRecordings(Array.isArray(data.recordings) ? data.recordings : []);
        }
      })
      .catch(() => {
        if (!cancelled) setRecordings([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingRecordings(false);
      });
    return () => {
      cancelled = true;
    };
  }, [family.isUnlocked, selectedMemberId, activeTab]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnlockErr("");
    if (unlockMode === "pin" && !/^\d{4}$/.test(unlockPin.trim())) {
      setUnlockErr("보호자 PIN 숫자 4자리를 입력해 주세요.");
      return;
    }
    if (unlockMode === "password" && !unlockPassword.trim()) {
      setUnlockErr("계정 비밀번호를 입력해 주세요.");
      return;
    }
    setUnlockBusy(true);
    try {
      const res = await fetch("/api/family/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          unlockMode === "pin"
            ? { parentPin: unlockPin.trim() }
            : { password: unlockPassword.trim() }
        )
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setUnlockErr(data.error || "잠금을 해제하지 못했습니다.");
        return;
      }
      setUnlockPin("");
      setUnlockPassword("");
      await onUnlocked();
    } catch {
      setUnlockErr("서버에 연결할 수 없습니다.");
    } finally {
      setUnlockBusy(false);
    }
  };

  const handleLockNow = async () => {
    await fetch("/api/family/lock", { method: "POST" }).catch(() => {});
    await onLocked();
  };

  if (!family.isUnlocked) {
    return (
      <div className="min-h-screen bg-[#fdfaf2] flex flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm bg-white border border-[#e5dcc9] rounded-xl p-6 space-y-5 shadow-xs">
          <div className="flex items-center justify-between border-b border-[#e5dcc9] pb-3">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-slate-700" />
              <h1 className="text-base font-bold text-slate-900">보호자 잠금 해제</h1>
            </div>
            <button
              type="button"
              onClick={onOpenProfilePicker}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              프로필 선택
            </button>
          </div>

          <div className="grid grid-cols-2 rounded-lg bg-[#f3ede1] p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setUnlockMode("pin");
                setUnlockErr("");
              }}
              className={`py-2 rounded-md transition cursor-pointer ${
                unlockMode === "pin"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              보호자 PIN 4자리
            </button>
            <button
              type="button"
              onClick={() => {
                setUnlockMode("password");
                setUnlockErr("");
              }}
              className={`py-2 rounded-md transition cursor-pointer ${
                unlockMode === "password"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              계정 비밀번호
            </button>
          </div>

          <form onSubmit={handleUnlock} className="space-y-3.5">
            {unlockMode === "pin" ? (
              <div>
                <label htmlFor="familyUnlockPin" className="block text-xs font-semibold text-slate-700 mb-1">
                  보호자 PIN (숫자 4자리)
                </label>
                <input
                  id="familyUnlockPin"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={4}
                  value={unlockPin}
                  onChange={(e) => setUnlockPin(e.target.value.replace(/[^0-9]/g, "").slice(0, 4))}
                  placeholder="숫자 4자리"
                  style={{ WebkitTextSecurity: "disc" } as React.CSSProperties}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#d8ceb8] text-sm text-slate-900 text-center tracking-[0.4em] focus:outline-none focus:border-[#0284c7]"
                />
              </div>
            ) : (
              <div>
                <label htmlFor="familyUnlockPw" className="block text-xs font-semibold text-slate-700 mb-1">
                  보호자 계정 비밀번호
                </label>
                <input
                  id="familyUnlockPw"
                  type="password"
                  autoComplete="current-password"
                  value={unlockPassword}
                  onChange={(e) => setUnlockPassword(e.target.value)}
                  placeholder="계정 비밀번호"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#d8ceb8] text-sm text-slate-900 focus:outline-none focus:border-[#0284c7]"
                />
              </div>
            )}

            {unlockErr && <p className="text-xs font-medium text-danger-600">{unlockErr}</p>}

            <button
              type="submit"
              disabled={unlockBusy}
              className="w-full py-2.5 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-sm font-semibold transition disabled:opacity-50 cursor-pointer"
            >
              {unlockBusy ? "확인 중..." : "보호자 관리 열기"}
            </button>
          </form>

          <div className="pt-2 border-t border-[#e5dcc9] flex items-center justify-between text-xs text-slate-500">
            <button
              type="button"
              onClick={onBackToStudy}
              className="hover:text-slate-900 font-medium cursor-pointer"
            >
              학습 화면으로 돌아가기
            </button>
            <button
              type="button"
              onClick={() => void onLogout()}
              className="hover:text-slate-900 font-medium cursor-pointer"
            >
              로그아웃
            </button>
          </div>
        </div>
      </div>
    );
  }

  const publicBooks = books.filter((b) => (b.visibility || "academy_only") === "public");
  const selectedMember =
    overviewProfiles.find((p) => p.id === selectedMemberId) || overviewProfiles[0] || null;
  const studentUsersForWorksheets = overviewProfiles.map(toStudentUserShape);
  const selectedWorksheetBook = selectedMember?.current_book_id
    ? books.find((b) => b.id === selectedMember.current_book_id)
    : undefined;

  const handleAddChild = async (e: React.FormEvent) => {
    e.preventDefault();
    setManageMsg("");
    setManageErr("");
    if (!newChildName.trim()) {
      setManageErr("자녀 이름을 입력해 주세요.");
      return;
    }
    setAddingChild(true);
    try {
      const res = await fetch("/api/family/children/add", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newChildName.trim(), grade_label: newChildGrade })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setManageErr(data.error || "자녀를 추가하지 못했습니다.");
        return;
      }
      setNewChildName("");
      setOverviewProfiles(data.profiles || []);
      setManageMsg(`'${data.child?.name || ""}' 프로필이 추가되었습니다.`);
      await onUnlocked();
    } catch {
      setManageErr("서버에 연결할 수 없습니다.");
    } finally {
      setAddingChild(false);
    }
  };

  const handleClaimAcademyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setManageMsg("");
    setManageErr("");
    if (!claimCode.trim() || !claimStudentName.trim()) {
      setManageErr("이동 코드와 학생 이름을 모두 입력해 주세요.");
      return;
    }
    setClaimingCode(true);
    try {
      const res = await fetch("/api/family/claim-transfer-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: claimCode.trim().toUpperCase(),
          studentName: claimStudentName.trim()
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setManageErr(data.error || "이동 코드 연결에 실패했습니다.");
        return;
      }
      setClaimCode("");
      setClaimStudentName("");
      setOverviewProfiles(data.profiles || []);
      setManageMsg(`'${data.student?.name || ""}' 학원 계정이 가족에 연결되었습니다.`);
      await onUnlocked();
    } catch {
      setManageErr("서버에 연결할 수 없습니다.");
    } finally {
      setClaimingCode(false);
    }
  };

  const handleSaveChild = async (p: FamilyProfileSummary) => {
    const ed = childEdits[p.id];
    if (!ed) return;
    setManageMsg("");
    setManageErr("");
    setBusyKey(`save:${p.id}`);
    try {
      const body =
        !p.is_owner && p.account_type === "academy"
          ? { childId: p.id, alphabet_enabled: ed.alphabet_enabled }
          : {
              childId: p.id,
              name: ed.name.trim(),
              grade_label: ed.grade_label,
              level: ed.level,
              current_book_id: ed.current_book_id,
              alphabet_enabled: ed.alphabet_enabled
            };
      const res = await fetch("/api/family/children/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setManageErr(data.error || "저장에 실패했습니다.");
        return;
      }
      setOverviewProfiles(data.profiles || []);
      setManageMsg(`'${p.name}' 설정이 저장되었습니다.`);
      await onUnlocked();
    } catch {
      setManageErr("서버에 연결할 수 없습니다.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleRemoveChild = async (p: FamilyProfileSummary) => {
    const isAcademyChild = p.account_type === "academy";
    const promptMsg = isAcademyChild
      ? `'${p.name}' 프로필의 가족 연결을 해제할까요? 학원 소속 계정과 학습 기록은 그대로 유지됩니다.`
      : `'${p.name}' 자녀 프로필을 삭제할까요? 개인 학습 기록은 복구할 수 없습니다.`;
    if (!window.confirm(promptMsg)) return;
    setManageMsg("");
    setManageErr("");
    setBusyKey(`rm:${p.id}`);
    try {
      const res = await fetch("/api/family/children/remove", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ childId: p.id })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setManageErr(data.error || "처리에 실패했습니다.");
        return;
      }
      setOverviewProfiles(data.profiles || []);
      setManageMsg(
        data.mode === "unlinked"
          ? `'${p.name}' 가족 연결이 해제되었습니다.`
          : `'${p.name}' 프로필이 삭제되었습니다.`
      );
      await onUnlocked();
    } finally {
      setBusyKey(null);
    }
  };

  const handleChildJoinRequest = async (p: FamilyProfileSummary) => {
    const rawCode = (joinCodeInputs[p.id] || "").trim().toUpperCase();
    if (rawCode.length < 4) {
      setManageErr("학원 초대 코드 6자리를 입력해 주세요.");
      return;
    }
    setManageMsg("");
    setManageErr("");
    setBusyKey(`join:${p.id}`);
    try {
      const res = await fetch("/api/academy/join-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: p.id, academyCode: rawCode })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setManageErr(data.error || "가입 요청에 실패했습니다.");
        return;
      }
      setJoinCodeInputs((prev) => ({ ...prev, [p.id]: "" }));
      setManageMsg(`'${p.name}' 학원 가입 요청을 보냈습니다.`);
      await loadOverview();
    } finally {
      setBusyKey(null);
    }
  };

  const handleCancelChildJoinRequest = async (p: FamilyProfileSummary) => {
    setBusyKey(`join_cancel:${p.id}`);
    try {
      const res = await fetch("/api/academy/join-request/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: p.id })
      });
      if (res.ok) {
        setManageMsg(`'${p.name}' 학원 가입 요청이 취소되었습니다.`);
        await loadOverview();
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveFamilySettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsMsg("");
    setSettingsErr("");
    setBusyKey("fam_settings");
    try {
      const payload: Record<string, string> = { familyName: familyNameInput.trim() };
      if (newParentPin.trim()) {
        if (!/^\d{4}$/.test(newParentPin.trim())) {
          setSettingsErr("새 보호자 PIN은 숫자 4자리여야 합니다.");
          return;
        }
        payload.newParentPin = newParentPin.trim();
        if (pinAuthType === "pin") {
          payload.currentParentPin = curPinOrPw.trim();
        } else {
          payload.currentPassword = curPinOrPw.trim();
        }
      }
      const res = await fetch("/api/family/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setSettingsErr(data.error || "설정을 저장하지 못했습니다.");
        return;
      }
      setCurPinOrPw("");
      setNewParentPin("");
      setSettingsMsg("가족 설정이 저장되었습니다.");
      await onUnlocked();
    } finally {
      setBusyKey(null);
    }
  };

  const handleChangeOwnerPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsMsg("");
    setSettingsErr("");
    setBusyKey("owner_pw");
    try {
      const res = await fetch("/api/account/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: curAccountPw, newPassword: newAccountPw })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setSettingsErr(data.error || "비밀번호를 변경하지 못했습니다.");
        return;
      }
      setCurAccountPw("");
      setNewAccountPw("");
      setSettingsMsg("계정 비밀번호가 변경되었습니다.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteFamilyAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!delAccountPw.trim()) {
      setSettingsErr("비밀번호를 입력해 주세요.");
      return;
    }
    if (
      !window.confirm(
        "가족 계정을 영구 삭제할까요? 가족 내 개인 자녀 프로필은 함께 삭제되며, 학원 소속 자녀는 학원 계정이 그대로 유지되고 가족 연결만 해제됩니다."
      )
    ) {
      return;
    }
    setSettingsErr("");
    setBusyKey("fam_del");
    try {
      const res = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: delAccountPw.trim() })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setSettingsErr(data.error || "계정 삭제에 실패했습니다.");
        return;
      }
      await onAccountDeleted();
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#fdfaf2] flex flex-col">
      <header className="bg-white border-b border-[#e5dcc9] px-4 md:px-8 py-3 sticky top-0 z-40">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/assets/popo-3d.jpg"
              alt="BADA English"
              className="w-9 h-9 rounded-full object-cover border border-[#e5dcc9]"
            />
            <div>
              <h1 className="text-base font-bold text-slate-900">{family.familyName} · 보호자 관리</h1>
              <p className="text-[11px] text-slate-500">구성원 {overviewProfiles.length}명</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onBackToStudy}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#fbf8f2] border border-[#e5dcc9] hover:border-[#0284c7] text-xs font-semibold text-slate-800 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              학습 화면
            </button>
            <button
              type="button"
              onClick={onOpenProfilePicker}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#fbf8f2] border border-[#e5dcc9] hover:border-[#0284c7] text-xs font-semibold text-slate-800 cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" />
              프로필 전환
            </button>
            <button
              type="button"
              onClick={() => void handleLockNow()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#f2ece1] hover:bg-[#e8dfd1] text-xs font-semibold text-slate-800 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              잠금
            </button>
            <button
              type="button"
              onClick={() => void onLogout()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#f2ece1] hover:bg-[#e8dfd1] text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              로그아웃
            </button>
          </div>
        </div>

        <nav className="max-w-6xl mx-auto flex flex-wrap items-center gap-1 mt-3 pt-2 border-t border-[#e5dcc9]">
          {(
            [
              { key: "progress", label: "자녀 학습 현황" },
              { key: "manage", label: "자녀 관리·추가" },
              { key: "worksheets", label: "가정 학습지" },
              { key: "settings", label: "가족 설정" }
            ] as Array<{ key: FamilyTab; label: string }>
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === t.key
                  ? "bg-[#0284c7] text-white"
                  : "text-slate-600 hover:bg-[#fbf8f2] hover:text-slate-900"
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="max-w-6xl w-full mx-auto px-4 md:px-8 py-6 space-y-6">
        {activeTab === "progress" && (
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2">
              {overviewProfiles.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedMemberId(p.id)}
                  className={`px-3.5 py-2 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                    selectedMember?.id === p.id
                      ? "bg-[#0284c7] border-[#0284c7] text-white"
                      : "bg-white border-[#e5dcc9] text-slate-800 hover:border-[#0284c7]"
                  }`}
                >
                  {p.name} ({p.is_owner ? "대표" : p.account_type === "academy" ? p.academy_name || "학원" : "개인"})
                </button>
              ))}
            </div>

            {selectedMember && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <section className="bg-white border border-[#e5dcc9] rounded-xl p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        {selectedMember.name} · {selectedMember.grade_label}
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {selectedMember.level} ·{" "}
                        {selectedMember.account_type === "academy"
                          ? `소속: ${selectedMember.academy_name || "학원"}`
                          : "가정 개인 학습"}{" "}
                        · 현재 원서: {selectedWorksheetBook?.title || "미배정"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onSelectProfileAndStudy(selectedMember.id)}
                      className="px-3 py-1.5 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-semibold cursor-pointer shrink-0"
                    >
                      이 프로필로 학습
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    {[
                      { label: "1주차 쉐도잉", val: Number(selectedMember.progress_w1) || 0 },
                      { label: "2주차 어휘·청크", val: Number(selectedMember.progress_w2) || 0 },
                      { label: "3주차 문장 낭독", val: Number(selectedMember.progress_w3) || 0 },
                      { label: "4주차 유창성", val: Number(selectedMember.progress_w4) || 0 }
                    ].map((wk) => (
                      <div key={wk.label} className="bg-[#fbf8f2] border border-[#e5dcc9] rounded-lg p-3 space-y-1.5">
                        <div className="flex items-center justify-between text-slate-700 font-semibold">
                          <span>{wk.label}</span>
                          <span>{wk.val}%</span>
                        </div>
                        <div className="h-2 rounded-full bg-[#e5dcc9] overflow-hidden">
                          <div
                            className="h-full bg-[#0284c7] rounded-full"
                            style={{ width: `${Math.min(100, Math.max(0, wk.val))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-4 pt-2 border-t border-[#e5dcc9] text-xs text-slate-600">
                    <span>완독 권수: {(selectedMember.completed_books || []).length}권</span>
                    <span>
                      일일 학습 기록: {Object.keys(selectedMember.daily_study_dates || {}).length}개 트랙
                    </span>
                    <span>1주차 WPM: {selectedMember.w1_wpm || 0}</span>
                    <span>4주차 WPM: {selectedMember.w4_wpm || 0}</span>
                  </div>
                </section>

                <section className="bg-white border border-[#e5dcc9] rounded-xl p-5 space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">최근 음성 녹음</h3>
                  {loadingRecordings ? (
                    <p className="text-xs text-slate-500">녹음 기록을 불러오는 중입니다...</p>
                  ) : recordings.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4">아직 저장된 음성 녹음이 없습니다.</p>
                  ) : (
                    <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                      {recordings.slice(0, 8).map((rec) => (
                        <div
                          key={rec.id}
                          className="p-3 rounded-lg bg-[#fbf8f2] border border-[#e5dcc9] space-y-1.5"
                        >
                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span>
                              {rec.week_num}주차 · {rec.repeat_num}회차
                            </span>
                            <span>{new Date(rec.created_at).toLocaleDateString("ko-KR")}</span>
                          </div>
                          {rec.transcript && (
                            <p className="text-xs text-slate-800">{rec.transcript}</p>
                          )}
                          {rec.audio_data_url && (
                            <audio controls src={rec.audio_data_url} className="w-full h-8" />
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}
          </div>
        )}

        {activeTab === "manage" && (
          <div className="space-y-5">
            {manageErr && (
              <div className="px-4 py-2.5 rounded-lg bg-danger-50 border border-danger-200 text-xs font-medium text-danger-700">
                {manageErr}
              </div>
            )}
            {manageMsg && (
              <div className="px-4 py-2.5 rounded-lg bg-success-50 border border-success-200 text-xs font-medium text-success-700">
                {manageMsg}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <section className="bg-white border border-[#e5dcc9] rounded-xl p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Plus className="w-4 h-4 text-[#0284c7]" />
                  <h2 className="text-sm font-bold text-slate-900">개인 학습 자녀 추가</h2>
                </div>
                <form onSubmit={handleAddChild} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    maxLength={30}
                    value={newChildName}
                    onChange={(e) => setNewChildName(e.target.value)}
                    placeholder="자녀 이름"
                    className="px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-sm focus:outline-none focus:border-[#0284c7]"
                  />
                  <select
                    value={newChildGrade}
                    onChange={(e) => setNewChildGrade(e.target.value)}
                    className="px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-sm focus:outline-none focus:border-[#0284c7]"
                  >
                    {GRADE_OPTIONS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={addingChild}
                    className="px-4 py-2 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {addingChild ? "추가 중..." : "프로필 추가"}
                  </button>
                </form>
              </section>

              <section className="bg-white border border-[#e5dcc9] rounded-xl p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#0284c7]" />
                  <h2 className="text-sm font-bold text-slate-900">학원 다님 자녀 연결 (이동 코드)</h2>
                </div>
                <form onSubmit={handleClaimAcademyCode} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    maxLength={12}
                    value={claimCode}
                    onChange={(e) => setClaimCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                    placeholder="8자리 이동 코드"
                    className="px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-sm uppercase placeholder:normal-case focus:outline-none focus:border-[#0284c7]"
                  />
                  <input
                    type="text"
                    maxLength={30}
                    value={claimStudentName}
                    onChange={(e) => setClaimStudentName(e.target.value)}
                    placeholder="학생 이름"
                    className="px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-sm focus:outline-none focus:border-[#0284c7]"
                  />
                  <button
                    type="submit"
                    disabled={claimingCode}
                    className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {claimingCode ? "연결 중..." : "코드 연결"}
                  </button>
                </form>
                <p className="text-[11px] text-slate-500">
                  학원 선생님께 발급받은 72시간 유효 일회용 코드를 입력하면 기존 학원 소속을 유지한 채 가족에 연결됩니다.
                </p>
              </section>
            </div>

            <section className="bg-white border border-[#e5dcc9] rounded-xl p-5 space-y-4">
              <h2 className="text-sm font-bold text-slate-900">가족 구성원 목록</h2>
              <div className="divide-y divide-[#e5dcc9]">
                {overviewProfiles.map((p) => {
                  const ed = childEdits[p.id];
                  const pendingReq = pendingJoinRequests.find((r) => r.user_id === p.id);
                  const isAcademyChild = !p.is_owner && p.account_type === "academy";
                  if (!ed) return null;

                  return (
                    <div key={p.id} className="py-4 first:pt-1 last:pb-1 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                          <span>{p.name}</span>
                          <span className="px-2 py-0.5 rounded bg-[#fbf8f2] border border-[#e5dcc9] text-[11px] font-medium text-slate-600">
                            {p.is_owner
                              ? "대표 계정"
                              : isAcademyChild
                                ? `학원 (${p.academy_name || "소속"})`
                                : "개인 학습 자녀"}
                          </span>
                        </div>

                        {!p.is_owner && (
                          <button
                            type="button"
                            disabled={busyKey === `rm:${p.id}`}
                            onClick={() => void handleRemoveChild(p)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-danger-200 text-danger-700 hover:bg-danger-50 text-xs font-semibold cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            {isAcademyChild ? "연결 해제" : "프로필 삭제"}
                          </button>
                        )}
                      </div>

                      {isAcademyChild ? (
                        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#fbf8f2] rounded-lg px-3.5 py-2.5 text-xs">
                          <span className="text-slate-600">
                            {p.grade_label} · {p.level} (레벨·교재는 소속 학원에서 관리)
                          </span>
                          <div className="flex items-center gap-3">
                            <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={ed.alphabet_enabled}
                                onChange={(e) =>
                                  setChildEdits({
                                    ...childEdits,
                                    [p.id]: { ...ed, alphabet_enabled: e.target.checked }
                                  })
                                }
                                className="w-4 h-4 accent-[#0284c7]"
                              />
                              알파벳 A-Z 기초 학습
                            </label>
                            <button
                              type="button"
                              disabled={busyKey === `save:${p.id}`}
                              onClick={() => void handleSaveChild(p)}
                              className="px-3 py-1 rounded bg-[#0284c7] hover:bg-[#0369a1] text-white font-semibold cursor-pointer"
                            >
                              저장
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-center text-xs">
                            <input
                              type="text"
                              maxLength={30}
                              value={ed.name}
                              onChange={(e) =>
                                setChildEdits({
                                  ...childEdits,
                                  [p.id]: { ...ed, name: e.target.value }
                                })
                              }
                              className="px-2.5 py-2 rounded-lg border border-[#d8ceb8] bg-white"
                            />
                            <select
                              value={ed.grade_label}
                              onChange={(e) =>
                                setChildEdits({
                                  ...childEdits,
                                  [p.id]: { ...ed, grade_label: e.target.value }
                                })
                              }
                              className="px-2.5 py-2 rounded-lg border border-[#d8ceb8] bg-white"
                            >
                              {GRADE_OPTIONS.map((g) => (
                                <option key={g} value={g}>
                                  {g}
                                </option>
                              ))}
                            </select>
                            <select
                              value={ed.level}
                              onChange={(e) =>
                                setChildEdits({
                                  ...childEdits,
                                  [p.id]: { ...ed, level: e.target.value }
                                })
                              }
                              className="px-2.5 py-2 rounded-lg border border-[#d8ceb8] bg-white"
                            >
                              {ALL_BADA_LEVELS.map((lv) => (
                                <option key={lv} value={lv}>
                                  {lv}
                                </option>
                              ))}
                            </select>
                            <select
                              value={ed.current_book_id}
                              onChange={(e) =>
                                setChildEdits({
                                  ...childEdits,
                                  [p.id]: { ...ed, current_book_id: e.target.value }
                                })
                              }
                              className="px-2.5 py-2 rounded-lg border border-[#d8ceb8] bg-white"
                            >
                              <option value="">교재 미지정</option>
                              {publicBooks.map((b) => (
                                <option key={b.id} value={b.id}>
                                  [{b.level}] {b.title}
                                </option>
                              ))}
                            </select>
                            <div className="flex items-center justify-between gap-2">
                              <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={ed.alphabet_enabled}
                                  onChange={(e) =>
                                    setChildEdits({
                                      ...childEdits,
                                      [p.id]: { ...ed, alphabet_enabled: e.target.checked }
                                    })
                                  }
                                  className="w-4 h-4 accent-[#0284c7]"
                                />
                                알파벳
                              </label>
                              <button
                                type="button"
                                disabled={busyKey === `save:${p.id}`}
                                onClick={() => void handleSaveChild(p)}
                                className="px-3 py-1.5 rounded bg-[#0284c7] hover:bg-[#0369a1] text-white font-semibold cursor-pointer"
                              >
                                저장
                              </button>
                            </div>
                          </div>

                          {!p.is_owner && p.account_type === "personal" && (
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 pt-1">
                              {pendingReq ? (
                                <>
                                  <span>
                                    <strong>{pendingReq.academy_name}</strong> 가입 승인 대기 중
                                  </span>
                                  <button
                                    type="button"
                                    disabled={busyKey === `join_cancel:${p.id}`}
                                    onClick={() => void handleCancelChildJoinRequest(p)}
                                    className="px-2.5 py-1 rounded border border-[#d8ceb8] bg-[#fbf8f2] hover:bg-[#f2ece1] text-slate-700 font-semibold cursor-pointer"
                                  >
                                    요청 취소
                                  </button>
                                </>
                              ) : (
                                <>
                                  <input
                                    type="text"
                                    maxLength={6}
                                    value={joinCodeInputs[p.id] || ""}
                                    onChange={(e) =>
                                      setJoinCodeInputs((prev) => ({
                                        ...prev,
                                        [p.id]: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "")
                                      }))
                                    }
                                    placeholder="학원 초대 코드 6자리"
                                    className="w-36 px-2.5 py-1 rounded border border-[#d8ceb8] bg-white uppercase placeholder:normal-case"
                                  />
                                  <button
                                    type="button"
                                    disabled={busyKey === `join:${p.id}`}
                                    onClick={() => void handleChildJoinRequest(p)}
                                    className="px-3 py-1 rounded border border-[#d8ceb8] bg-[#fbf8f2] hover:bg-[#f2ece1] text-slate-800 font-semibold cursor-pointer"
                                  >
                                    학원 가입 요청
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {activeTab === "worksheets" && (
          <div className="bg-white border border-[#e5dcc9] rounded-xl p-5">
            <TeacherWorksheetsTab
              users={studentUsersForWorksheets}
              books={books}
              currentUser={selectedMember ? toStudentUserShape(selectedMember) : undefined}
              currentBook={selectedWorksheetBook}
              academyName={family.familyName || "가족 계정"}
              canUseAi={false}
              initialSection="bundle"
              onSelectStudent={(uid) => setSelectedMemberId(uid)}
              onDataUpdated={(payload) => {
                if (payload.books) onDataUpdated({ books: payload.books });
              }}
            />
          </div>
        )}

        {activeTab === "settings" && (
          <div className="max-w-2xl space-y-5">
            {settingsErr && (
              <div className="px-4 py-2.5 rounded-lg bg-danger-50 border border-danger-200 text-xs font-medium text-danger-700">
                {settingsErr}
              </div>
            )}
            {settingsMsg && (
              <div className="px-4 py-2.5 rounded-lg bg-success-50 border border-success-200 text-xs font-medium text-success-700">
                {settingsMsg}
              </div>
            )}

            <section className="bg-white border border-[#e5dcc9] rounded-xl p-5 space-y-3.5">
              <h2 className="text-sm font-bold text-slate-900">가족 이름 · 보호자 PIN 변경</h2>
              <form onSubmit={handleSaveFamilySettings} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">가족 이름</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={familyNameInput}
                    onChange={(e) => setFamilyNameInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#d8ceb8] text-sm"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <select
                    value={pinAuthType}
                    onChange={(e) => setPinAuthType(e.target.value as "pin" | "password")}
                    className="px-3 py-2 rounded-lg border border-[#d8ceb8] text-xs bg-white"
                  >
                    <option value="pin">현재 PIN 확인</option>
                    <option value="password">계정 비밀번호 확인</option>
                  </select>
                  <input
                    type={pinAuthType === "password" ? "password" : "text"}
                    inputMode={pinAuthType === "pin" ? "numeric" : undefined}
                    autoComplete="off"
                    maxLength={pinAuthType === "pin" ? 4 : 80}
                    value={curPinOrPw}
                    onChange={(e) =>
                      setCurPinOrPw(
                        pinAuthType === "pin"
                          ? e.target.value.replace(/[^0-9]/g, "").slice(0, 4)
                          : e.target.value
                      )
                    }
                    placeholder={pinAuthType === "pin" ? "현재 PIN 4자리" : "계정 비밀번호"}
                    style={
                      pinAuthType === "pin"
                        ? ({ WebkitTextSecurity: "disc" } as React.CSSProperties)
                        : undefined
                    }
                    className="px-3 py-2 rounded-lg border border-[#d8ceb8] text-sm"
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={4}
                    value={newParentPin}
                    onChange={(e) =>
                      setNewParentPin(e.target.value.replace(/[^0-9]/g, "").slice(0, 4))
                    }
                    placeholder="새 PIN 4자리 (선택)"
                    style={{ WebkitTextSecurity: "disc" } as React.CSSProperties}
                    className="px-3 py-2 rounded-lg border border-[#d8ceb8] text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busyKey === "fam_settings"}
                  className="px-4 py-2 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-semibold cursor-pointer"
                >
                  저장
                </button>
              </form>
            </section>

            <section className="bg-white border border-[#e5dcc9] rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-slate-900">보호자 계정 비밀번호 변경</h2>
              <form onSubmit={handleChangeOwnerPassword} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="password"
                  value={curAccountPw}
                  onChange={(e) => setCurAccountPw(e.target.value)}
                  placeholder="현재 비밀번호"
                  className="px-3 py-2 rounded-lg border border-[#d8ceb8] text-sm"
                />
                <input
                  type="password"
                  value={newAccountPw}
                  onChange={(e) => setNewAccountPw(e.target.value)}
                  placeholder="새 비밀번호 (6자 이상)"
                  className="px-3 py-2 rounded-lg border border-[#d8ceb8] text-sm"
                />
                <button
                  type="submit"
                  disabled={busyKey === "owner_pw"}
                  className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                >
                  비밀번호 변경
                </button>
              </form>
            </section>

            <section className="bg-white border border-[#e5dcc9] rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-slate-900">가족 계정 탈퇴</h2>
              <p className="text-xs text-slate-500">
                탈퇴 시 가족 내 개인 학습 자녀는 함께 삭제되며, 학원 소속 자녀는 학원 계정이 유지되고 연결만 해제됩니다.
              </p>
              <form onSubmit={handleDeleteFamilyAccount} className="flex flex-wrap items-center gap-2.5">
                <input
                  type="password"
                  value={delAccountPw}
                  onChange={(e) => setDelAccountPw(e.target.value)}
                  placeholder="비밀번호 확인"
                  className="w-48 px-3 py-2 rounded-lg border border-[#d8ceb8] text-sm"
                />
                <button
                  type="submit"
                  disabled={busyKey === "fam_del"}
                  className="px-4 py-2 rounded-lg border border-danger-300 bg-danger-50 hover:bg-danger-100 text-danger-700 text-xs font-semibold cursor-pointer"
                >
                  가족 계정 삭제
                </button>
              </form>
            </section>
          </div>
        )}
      </main>
    </div>
  );
};
