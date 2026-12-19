import React, { useEffect, useState } from "react";
import { Check, GraduationCap, RotateCcw, Save, Settings, Trash2, Upload, UserPlus, Volume2, X } from "lucide-react";
import type {
  Academy,
  AcademyJoinRequest,
  AcademyRecordingSummaryMap,
  AcademyStudySummaryMap,
  Book,
  StudentRecording,
  StudentUser,
  TeacherAccount
} from "../../types";
import type { TeacherTab } from "../TeacherDashboard";
import { ALL_BADA_LEVELS, getStudentCurrentWeek } from "../../utils/bookHelpers";
import {
  formatSimpleStageLabel,
  getStageBandForLevel,
  getWeekRangeForOffset,
  STAGE_BANDS,
  type StageBandId
} from "../../utils/teacherHelpers";
import { playSoftTone } from "../../utils/speech";
import { StudentBulkImportModal } from "./StudentBulkImportModal";

interface TeacherStudentsTabProps {
  mode?: "students" | "settings";
  users: StudentUser[];
  teachers: TeacherAccount[];
  books: Book[];
  academy?: Academy | null;
  joinRequests?: AcademyJoinRequest[];
  loggedTeacher: TeacherAccount;
  selectedUserId: string;
  onSelectStudent: (userId: string) => void;
  onChangeTab: (tab: TeacherTab) => void;
  onDataUpdated: (payload: {
    users?: StudentUser[];
    teachers?: TeacherAccount[];
    books?: Book[];
    loggedTeacher?: TeacherAccount;
    academy?: Academy | null;
    joinRequests?: AcademyJoinRequest[];
  }) => void;
}

function toggleCcMode(
  current: "both" | "phonics_only" | "book_only",
  target: "phonics" | "book",
  checked: boolean
): "both" | "phonics_only" | "book_only" {
  const hasPhonics = current === "both" || current === "phonics_only";
  const hasBook = current === "both" || current === "book_only";
  const nextPhonics = target === "phonics" ? checked : hasPhonics;
  const nextBook = target === "book" ? checked : hasBook;
  if (nextPhonics && nextBook) return "both";
  if (nextPhonics) return "phonics_only";
  if (nextBook) return "book_only";
  return target === "phonics" ? "book_only" : "phonics_only";
}

export const TeacherStudentsTab: React.FC<TeacherStudentsTabProps> = ({
  mode = "students",
  users,
  teachers,
  books,
  academy = null,
  joinRequests = [],
  loggedTeacher,
  selectedUserId,
  onSelectStudent,
  onChangeTab,
  onDataUpdated
}) => {
  const isDirectorOrAdmin =
    loggedTeacher.role === "director" || Boolean(loggedTeacher.is_super_admin);

  const [stuName, setStuName] = useState("");
  const [stuLoginId, setStuLoginId] = useState("");
  const [stuGrade, setStuGrade] = useState("초등 2학년");
  const [stuLevel, setStuLevel] = useState("Level 2");
  const [stuBookId, setStuBookId] = useState(books[0]?.id || "");
  const [stuCc, setStuCc] = useState(2);
  const [stuCcMode, setStuCcMode] = useState<"both" | "phonics_only" | "book_only">("both");
  const [stuTeacherId, setStuTeacherId] = useState(loggedTeacher.id || teachers[0]?.id || "");
  const [stuPin, setStuPin] = useState("1234");
  const [stuMsg, setStuMsg] = useState("");

  const [edits, setEdits] = useState<
    Record<
      string,
      {
        level: string;
        bookId: string;
        cc: number;
        ccMode: "both" | "phonics_only" | "book_only";
        teacherId: string;
        pin: string;
        loginId: string;
      }
    >
  >({});

  const [showNewStudentForm, setShowNewStudentForm] = useState(false);
  const [showNewStudentAdvanced, setShowNewStudentAdvanced] = useState(false);
  const [showBulkImportModal, setShowBulkImportModal] = useState(false);
  const [togglingAlphabetId, setTogglingAlphabetId] = useState<string | null>(null);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [studentSearch, setStudentSearch] = useState("");
  const [stageBandFilter, setStageBandFilter] = useState<"ALL" | StageBandId>("ALL");
  const [teacherFilter, setTeacherFilter] = useState<string>(
    isDirectorOrAdmin ? "ALL" : loggedTeacher.id
  );
  const [weeklySummary, setWeeklySummary] = useState<AcademyStudySummaryMap>({});
  const [recordingSummary, setRecordingSummary] = useState<AcademyRecordingSummaryMap>({});
  const [triageFilter, setTriageFilter] = useState<"ALL" | "attention" | "new_recording">("ALL");
  const [quickRecStudent, setQuickRecStudent] = useState<StudentUser | null>(null);
  const [quickRecItems, setQuickRecItems] = useState<StudentRecording[]>([]);
  const [quickRecLoading, setQuickRecLoading] = useState(false);
  const [reviewingRecId, setReviewingRecId] = useState<string | null>(null);

  const [codeCopied, setCodeCopied] = useState(false);
  const [regeneratingCode, setRegeneratingCode] = useState(false);
  const [resolvingRequestId, setResolvingRequestId] = useState<string | null>(null);
  const [issuedTransferCode, setIssuedTransferCode] = useState<{
    code: string;
    studentName: string;
    expiresAt: string;
  } | null>(null);
  const [transferCodeCopied, setTransferCodeCopied] = useState(false);
  const [issuingCodeForId, setIssuingCodeForId] = useState<string | null>(null);
  const [claimTransferCode, setClaimTransferCode] = useState("");
  const [claimTransferName, setClaimTransferName] = useState("");
  const [claimingTransfer, setClaimingTransfer] = useState(false);

  const [selfName, setSelfName] = useState(loggedTeacher.name || "");
  const [selfTitle, setSelfTitle] = useState(loggedTeacher.title_label || "");
  const [selfEmail, setSelfEmail] = useState(loggedTeacher.email || "");
  const [selfNewPw, setSelfNewPw] = useState("");
  const [selfSaving, setSelfSaving] = useState(false);

  const [tchName, setTchName] = useState("");
  const [tchTitle, setTchTitle] = useState("전담 코칭 강사");
  const [tchEmail, setTchEmail] = useState("");
  const [tchPw, setTchPw] = useState("");
  const [tchRole, setTchRole] = useState<"teacher" | "director">("teacher");
  const [tchMsg, setTchMsg] = useState("");

  useEffect(() => {
    setSelfName(loggedTeacher.name || "");
    setSelfTitle(loggedTeacher.title_label || "");
    setSelfEmail(loggedTeacher.email || "");
  }, [loggedTeacher.id, loggedTeacher.name, loggedTeacher.title_label, loggedTeacher.email]);

  useEffect(() => {
    if (!stuBookId && books[0]) setStuBookId(books[0].id);
  }, [books, stuBookId]);

  useEffect(() => {
    const map: Record<
      string,
      {
        level: string;
        bookId: string;
        cc: number;
        ccMode: "both" | "phonics_only" | "book_only";
        teacherId: string;
        pin: string;
        loginId: string;
      }
    > = {};
    users.forEach((u) => {
      map[u.id] = {
        level: u.level,
        bookId: u.current_book_id || "",
        cc: u.classcard_level || 2,
        ccMode: u.classcard_mode || "both",
        teacherId: u.teacher_id || teachers[0]?.id || "",
        pin: u.pin_code || "1234",
        loginId: u.login_id || ""
      };
    });
    setEdits(map);
  }, [users, teachers]);

  useEffect(() => {
    if (mode !== "students") return;
    let active = true;
    const week0 = getWeekRangeForOffset(0);
    const loadWeeklySummary = async () => {
      try {
        const [sumRes, recRes] = await Promise.all([
          fetch(
            `/api/students/study-logs/summary?startDate=${encodeURIComponent(
              week0.startDate
            )}&endDate=${encodeURIComponent(week0.endDate)}`
          ),
          fetch("/api/recordings/summary")
        ]);
        if (!active) return;
        if (sumRes.ok) {
          const data = await sumRes.json();
          if (active && data.ok && data.summaries) {
            setWeeklySummary(data.summaries as AcademyStudySummaryMap);
          }
        }
        if (recRes.ok) {
          const data = await recRes.json();
          if (active && data.ok && data.summaries) {
            setRecordingSummary(data.summaries as AcademyRecordingSummaryMap);
          }
        }
      } catch {
        // ignore transient network error
      }
    };
    void loadWeeklySummary();
    return () => {
      active = false;
    };
  }, [mode, users.length]);

  const openQuickRecordingModal = async (student: StudentUser) => {
    setQuickRecStudent(student);
    setQuickRecLoading(true);
    setQuickRecItems([]);
    try {
      const res = await fetch(`/api/recordings?userId=${encodeURIComponent(student.id)}`);
      if (!res.ok) return;
      const data = await res.json();
      if (data?.recordings) setQuickRecItems(data.recordings as StudentRecording[]);
    } catch {
      // ignore transient error
    } finally {
      setQuickRecLoading(false);
    }
  };

  const handleToggleRecordingReviewed = async (rec: StudentRecording, reviewed: boolean) => {
    setReviewingRecId(rec.id);
    try {
      const res = await fetch("/api/recordings/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recordingId: rec.id, reviewed })
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        const nextReviewedAt = data.recording?.reviewed_at || null;
        setQuickRecItems((prev) =>
          prev.map((item) =>
            item.id === rec.id ? { ...item, reviewed_at: nextReviewedAt } : item
          )
        );
        setRecordingSummary((prev) => {
          const cur = prev[rec.user_id];
          if (!cur) return prev;
          const delta = reviewed ? -1 : 1;
          return {
            ...prev,
            [rec.user_id]: {
              ...cur,
              unreviewedCount: Math.max(0, cur.unreviewedCount + delta)
            }
          };
        });
        playSoftTone(reviewed ? 780 : 540, 0.12);
      }
    } finally {
      setReviewingRecId(null);
    }
  };

  const handleRegisterStudent = async () => {
    if (!stuName.trim()) {
      setStuMsg("등록할 학생 이름을 입력해 주세요.");
      return;
    }
    const res = await fetch("/api/students/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: stuName.trim(),
        login_id: stuLoginId.trim() || undefined,
        grade_label: stuGrade,
        level: stuLevel,
        current_book_id: stuBookId || "",
        classcard_level: stuCc,
        classcard_mode: stuCcMode,
        teacher_id: stuTeacherId || undefined,
        pin_code: stuPin
      })
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setStuName("");
      setStuLoginId("");
      onDataUpdated({ users: data.users });
      onSelectStudent(data.student.id);
      setStuMsg(
        `신규 학생 '${data.student.name}' 등록이 완료되었습니다.${
          data.student.login_id ? ` (로그인 ID: ${data.student.login_id})` : ""
        }`
      );
      playSoftTone(780, 0.16);
    } else {
      setStuMsg(data.error || "학생 등록에 실패했습니다.");
    }
  };

  const handleSaveStudentAssign = async (u: StudentUser) => {
    const ed = edits[u.id];
    if (!ed) return;
    const res = await fetch("/api/students/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: u.id,
        level: ed.level,
        current_book_id: ed.bookId,
        classcard_level: ed.cc,
        classcard_mode: ed.ccMode,
        teacher_id: ed.teacherId,
        pin_code: ed.pin,
        login_id: ed.loginId.trim()
      })
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      onDataUpdated({ users: data.users });
      setEditingStudentId(null);
      setStuMsg(
        data.bookChanged
          ? `'${u.name}' 학생의 원서가 변경되어 1주차부터 새로 시작합니다.`
          : `'${u.name}' 학생 정보가 저장되었습니다.`
      );
      playSoftTone(760, 0.14);
    } else {
      setStuMsg(data.error || "학생 정보 저장에 실패했습니다.");
    }
  };

  const handleToggleAlphabet = async (u: StudentUser) => {
    const nextVal = !Boolean(u.alphabet_enabled);
    setTogglingAlphabetId(u.id);
    try {
      const res = await fetch("/api/students/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: u.id,
          alphabet_enabled: nextVal
        })
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        onDataUpdated({ users: data.users });
        setStuMsg(
          `'${u.name}' 학생의 알파벳 기초 세션이 ${nextVal ? "ON" : "OFF"} 상태로 변경되었습니다.`
        );
        playSoftTone(760, 0.12);
      }
    } finally {
      setTogglingAlphabetId(null);
    }
  };

  const handleResetWeek1 = async (u: StudentUser) => {
    const res = await fetch("/api/students/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: u.id, resetProgress: true })
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      onDataUpdated({ users: data.users });
      setStuMsg(`'${u.name}' 학생의 진도가 1주차(0%)로 초기화되었습니다.`);
    }
  };

  const handleDetachStudent = async (u: StudentUser) => {
    if (
      !window.confirm(
        `'${u.name}' 학생을 학원 소속에서 해제(퇴원)할까요? 학습 진도와 녹음 기록은 개인 계정으로 그대로 유지됩니다.`
      )
    ) {
      return;
    }
    const res = await fetch("/api/students/detach", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: u.id })
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      onDataUpdated({ users: data.users });
      if (editingStudentId === u.id) setEditingStudentId(null);
      if (selectedUserId === u.id) {
        onSelectStudent(data.users?.[0]?.id || "");
      }
      setStuMsg(
        `'${u.name}' 학생이 학원에서 퇴원 처리되어 개인 회원으로 전환되었습니다.${
          !u.email
            ? " (이메일이 등록되지 않은 학생은 퇴원 후 개인 로그인이 제한됩니다. 타 학원 이동이 필요하면 관리자에게 요청해 주세요.)"
            : ""
        }`
      );
    } else {
      setStuMsg(data.error || "퇴원 처리에 실패했습니다.");
    }
  };

  const handleDeleteStudent = async (u: StudentUser) => {
    if (
      !window.confirm(
        `'${u.name}' 학생 계정을 영구 삭제할까요? 삭제된 계정과 학습 기록은 복구할 수 없습니다.`
      )
    ) {
      return;
    }
    const res = await fetch("/api/students/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: u.id })
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      onDataUpdated({ users: data.users });
      if (editingStudentId === u.id) setEditingStudentId(null);
      if (selectedUserId === u.id) {
        onSelectStudent(data.users?.[0]?.id || "");
      }
      setStuMsg(`'${u.name}' 학생 계정이 삭제되었습니다.`);
    } else {
      setStuMsg(data.error || "학생 삭제에 실패했습니다.");
    }
  };

  const handleCopyAcademyCode = async () => {
    if (!academy?.join_code) return;
    try {
      await navigator.clipboard?.writeText(academy.join_code);
      setCodeCopied(true);
      window.setTimeout(() => setCodeCopied(false), 1800);
    } catch {
      setStuMsg(`학원 코드: ${academy.join_code}`);
    }
  };

  const handleRegenerateCode = async () => {
    if (
      !window.confirm(
        "학원 초대 코드를 새로 발급할까요? 기존 코드는 즉시 사용할 수 없게 됩니다."
      )
    ) {
      return;
    }
    setRegeneratingCode(true);
    try {
      const res = await fetch("/api/academy/regenerate-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({})
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        onDataUpdated({ academy: data.academy });
        setStuMsg(`새 학원 코드가 발급되었습니다: ${data.academy?.join_code || ""}`);
        playSoftTone(760, 0.14);
      } else {
        setStuMsg(data.error || "코드 재발급에 실패했습니다.");
      }
    } finally {
      setRegeneratingCode(false);
    }
  };

  const handleResolveJoinRequest = async (
    requestId: string,
    decision: "approve" | "reject"
  ) => {
    setResolvingRequestId(requestId);
    try {
      const res = await fetch("/api/academy/join-requests/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId, decision })
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        onDataUpdated({ users: data.users, joinRequests: data.joinRequests });
        setStuMsg(
          decision === "approve" ? "가입 요청을 수락했습니다." : "가입 요청을 거절했습니다."
        );
        playSoftTone(decision === "approve" ? 780 : 520, 0.14);
      } else {
        setStuMsg(data.error || "가입 요청 처리에 실패했습니다.");
      }
    } finally {
      setResolvingRequestId(null);
    }
  };

  const handleIssueTransferCode = async (u: StudentUser) => {
    setIssuingCodeForId(u.id);
    try {
      const res = await fetch("/api/students/transfer-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: u.id })
      });
      const data = await res.json();
      if (res.ok && data.ok && data.code) {
        setIssuedTransferCode({
          code: data.code,
          studentName: data.studentName || u.name,
          expiresAt: data.expiresAt || ""
        });
        setTransferCodeCopied(false);
        playSoftTone(760, 0.14);
      } else {
        setStuMsg(data.error || "이동 코드 발급에 실패했습니다.");
      }
    } finally {
      setIssuingCodeForId(null);
    }
  };

  const handleCopyTransferCode = async () => {
    if (!issuedTransferCode?.code) return;
    try {
      await navigator.clipboard?.writeText(issuedTransferCode.code);
      setTransferCodeCopied(true);
      window.setTimeout(() => setTransferCodeCopied(false), 1800);
    } catch {
      setStuMsg(`이동 코드: ${issuedTransferCode.code}`);
    }
  };

  const handleClaimTransferCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = claimTransferCode.trim().toUpperCase();
    const studentName = claimTransferName.trim();
    if (!code || !studentName) {
      setStuMsg("전입할 학생의 이동 코드 8자리와 이름을 입력해 주세요.");
      return;
    }
    setClaimingTransfer(true);
    try {
      const res = await fetch("/api/students/claim-transfer-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, studentName })
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        onDataUpdated({ users: data.users });
        if (data.studentId) onSelectStudent(data.studentId);
        setClaimTransferCode("");
        setClaimTransferName("");
        setStuMsg(
          `'${data.studentName}' 학생이 학원으로 전입 등록되었습니다.${
            data.loginId ? ` (로그인 ID: ${data.loginId})` : ""
          }`
        );
        playSoftTone(780, 0.16);
      } else {
        setStuMsg(data.error || "전입 코드 등록에 실패했습니다.");
      }
    } finally {
      setClaimingTransfer(false);
    }
  };

  const handleRegisterTeacher = async () => {
    if (!tchName.trim()) {
      setTchMsg("선생님 성함을 입력해 주세요.");
      return;
    }
    if (!tchEmail.trim()) {
      setTchMsg("선생님 로그인 이메일을 입력해 주세요.");
      return;
    }
    if (tchPw.trim().length < 4) {
      setTchMsg("초기 비밀번호는 4자리 이상 입력해 주세요.");
      return;
    }
    const res = await fetch("/api/teachers/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: tchName.trim(),
        title_label: tchTitle.trim() || "전담 코칭 강사",
        email: tchEmail.trim(),
        password: tchPw.trim(),
        role: tchRole
      })
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setTchName("");
      setTchEmail("");
      setTchPw("");
      onDataUpdated({ teachers: data.teachers });
      setTchMsg(`'${data.teacher.name}' 계정이 등록되었습니다.`);
    } else {
      setTchMsg(data.error || "선생님 등록에 실패했습니다.");
    }
  };

  const handleUpdateSelfProfile = async () => {
    if (!selfName.trim()) {
      setTchMsg("성함을 입력해 주세요.");
      return;
    }
    if (!selfEmail.trim()) {
      setTchMsg("이메일을 입력해 주세요.");
      return;
    }
    setSelfSaving(true);
    setTchMsg("");
    try {
      const targetId = loggedTeacher.id;
      const res = await fetch("/api/teachers/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teacherId: targetId,
          name: selfName.trim(),
          title_label: selfTitle.trim() || loggedTeacher.title_label || "전담 코칭 강사",
          email: selfEmail.trim(),
          password: selfNewPw.trim() || undefined
        })
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setSelfNewPw("");
        onDataUpdated({
          teachers: data.teachers,
          loggedTeacher: data.teacher
        });
        setTchMsg("계정 정보가 저장되었습니다.");
        playSoftTone(760, 0.14);
      } else {
        setTchMsg(data.error || "계정 정보 수정에 실패했습니다.");
      }
    } finally {
      setSelfSaving(false);
    }
  };

  const handleDeleteTeacher = async (tid: string, teacherName: string) => {
    if (!window.confirm(`'${teacherName}' 선생님 계정을 삭제할까요?`)) return;
    const res = await fetch("/api/teachers/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ teacherId: tid })
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      onDataUpdated({ teachers: data.teachers });
      setTchMsg(`'${teacherName}' 선생님 계정이 삭제되었습니다.`);
    } else {
      setTchMsg(data.error || "선생님 삭제에 실패했습니다.");
    }
  };

  const isAttentionStudent = (u: StudentUser): boolean => {
    const wkSum = weeklySummary[u.id];
    if (!wkSum || wkSum.log_count === 0) return true;
    if (wkSum.avg_score_pct !== null && wkSum.avg_score_pct !== undefined && wkSum.avg_score_pct < 75) {
      return true;
    }
    return false;
  };

  const teacherFilteredUsers =
    teacherFilter === "ALL" ? users : users.filter((u) => u.teacher_id === teacherFilter);
  const myStudentCount = users.filter((u) => u.teacher_id === loggedTeacher.id).length;
  const attentionCount = teacherFilteredUsers.filter(isAttentionStudent).length;
  const newRecCount = teacherFilteredUsers.filter(
    (u) => (recordingSummary[u.id]?.unreviewedCount || 0) > 0
  ).length;

  const filteredUsers = teacherFilteredUsers
    .filter((u) => {
      if (triageFilter === "attention") return isAttentionStudent(u);
      if (triageFilter === "new_recording") return (recordingSummary[u.id]?.unreviewedCount || 0) > 0;
      return true;
    })
    .filter(
      (u) =>
        stageBandFilter === "ALL" ||
        getStageBandForLevel(u.level).id === stageBandFilter
    )
    .filter((u) => {
      const q = studentSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        (u.login_id ? u.login_id.toLowerCase().includes(q) : false)
      );
    });

  const transferBannerEl = issuedTransferCode && (
    <div className="rounded-xl bg-[#fbf8f2] border border-[#0284c7] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
      <div className="space-y-1">
        <div className="font-bold text-slate-900">
          {issuedTransferCode.studentName} 학생 일회용 이동 코드 (72시간 유효)
        </div>
        <div className="flex flex-wrap items-center gap-2 text-slate-600">
          <code className="font-mono font-bold text-sm text-slate-900 bg-white border border-[#d8ceb8] px-2.5 py-0.5 rounded tracking-widest">
            {issuedTransferCode.code}
          </code>
          {issuedTransferCode.expiresAt && (
            <span>
              만료:{" "}
              {new Date(issuedTransferCode.expiresAt).toLocaleString("ko-KR", {
                month: "2-digit",
                day: "2-digit",
                hour: "2-digit",
                minute: "2-digit",
                hour12: false
              })}
            </span>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void handleCopyTransferCode()}
          className="px-3 py-1.5 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white font-semibold cursor-pointer"
        >
          {transferCodeCopied ? "복사됨" : "코드 복사"}
        </button>
        <button
          type="button"
          onClick={() => setIssuedTransferCode(null)}
          className="px-2.5 py-1.5 rounded-lg bg-white border border-[#d8ceb8] text-slate-600 hover:text-slate-900 font-semibold cursor-pointer"
        >
          닫기
        </button>
      </div>
    </div>
  );

  if (mode === "settings") {
    return (
      <div className="space-y-6 max-w-5xl">
        <div className="pb-4 border-b border-[#e5dcc9]">
          <h2 className="text-2xl font-bold text-slate-900">학원 · 계정 설정</h2>
          <p className="text-xs text-slate-600 mt-1">
            학원 초대 코드 관리, 학생 가입 승인·전입 코드 등록, 원장 및 강사 계정을 관리합니다.
          </p>
        </div>

        {stuMsg && <p className="text-xs font-semibold text-sky-800">{stuMsg}</p>}
        {tchMsg && <p className="text-xs font-semibold text-sky-700">{tchMsg}</p>}

        {academy && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-white border border-[#e5dcc9]">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-bold text-slate-900">{academy.name}</span>
              {academy.status !== "active" && (
                <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-semibold">
                  {academy.status === "pending" ? "승인 대기" : "일시 정지"}
                </span>
              )}
              <span className="text-slate-600">학원 초대 코드:</span>
              {academy.join_code ? (
                <code className="font-mono font-bold text-slate-900 bg-[#f2ece1] px-2.5 py-1 rounded-md tracking-wider">
                  {academy.join_code}
                </code>
              ) : (
                <span className="text-slate-500 font-semibold">승인 후 자동 발급</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {academy.join_code && (
                <button
                  type="button"
                  onClick={handleCopyAcademyCode}
                  className="px-3 py-1.5 rounded-lg bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-800 text-xs font-semibold transition cursor-pointer"
                >
                  {codeCopied ? "복사됨" : "복사"}
                </button>
              )}
              {isDirectorOrAdmin && (
                <button
                  type="button"
                  onClick={handleRegenerateCode}
                  disabled={regeneratingCode}
                  className="px-3 py-1.5 rounded-lg border border-[#e5dcc9] bg-[#fbf8f2] hover:bg-[#f2ece1] text-slate-800 text-xs font-semibold disabled:opacity-60 transition cursor-pointer"
                >
                  {regeneratingCode ? "재발급 중..." : "코드 재발급"}
                </button>
              )}
            </div>
          </div>
        )}

        {transferBannerEl}

        {joinRequests.length > 0 && (
          <div className="rounded-xl bg-white border border-[#e5dcc9] p-4 space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900">
              학원 가입 승인 요청 ({joinRequests.length}건)
            </h3>
            <div className="divide-y divide-[#e5dcc9] border-t border-[#e5dcc9]">
              {joinRequests.map((req) => (
                <div
                  key={req.id}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-slate-900 text-sm">{req.student_name}</strong>
                    <span className="text-slate-600">· {req.grade_label}</span>
                    <span className="text-slate-600">· {req.level}</span>
                    {req.email && <span className="text-slate-500">· {req.email}</span>}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={resolvingRequestId === req.id}
                      onClick={() => void handleResolveJoinRequest(req.id, "approve")}
                      className="px-3 py-1.5 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-semibold disabled:opacity-50 transition cursor-pointer"
                    >
                      수락
                    </button>
                    <button
                      type="button"
                      disabled={resolvingRequestId === req.id}
                      onClick={() => void handleResolveJoinRequest(req.id, "reject")}
                      className="px-3 py-1.5 rounded-lg border border-danger-200 bg-white hover:bg-danger-50 text-danger-700 text-xs font-semibold disabled:opacity-50 transition cursor-pointer"
                    >
                      거절
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {academy && (
          <form
            onSubmit={handleClaimTransferCode}
            className="rounded-xl bg-white border border-[#e5dcc9] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
          >
            <span className="font-bold text-slate-800">전입 학생 코드 등록</span>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                maxLength={12}
                value={claimTransferCode}
                onChange={(e) =>
                  setClaimTransferCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))
                }
                placeholder="이동 코드 8자리"
                className="w-36 px-3 py-1.5 rounded-lg bg-[#fbf8f2] border border-[#d8ceb8] uppercase placeholder:normal-case focus:outline-none focus:border-[#0284c7]"
              />
              <input
                type="text"
                maxLength={30}
                value={claimTransferName}
                onChange={(e) => setClaimTransferName(e.target.value)}
                placeholder="학생 이름"
                className="w-32 px-3 py-1.5 rounded-lg bg-[#fbf8f2] border border-[#d8ceb8] focus:outline-none focus:border-[#0284c7]"
              />
              <button
                type="submit"
                disabled={claimingTransfer}
                className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-semibold disabled:opacity-50 cursor-pointer"
              >
                {claimingTransfer ? "처리 중..." : "전입 수락"}
              </button>
            </div>
          </form>
        )}

        <div className="bg-white border border-[#e5dcc9] rounded-2xl p-5 space-y-6">
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900 inline-flex items-center gap-1.5">
              <GraduationCap className="w-4 h-4 text-sky-700" />
              {isDirectorOrAdmin ? "원장 계정 정보 수정" : "내 강사 계정 정보 수정"}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <input
                type="text"
                value={selfName}
                onChange={(e) => setSelfName(e.target.value)}
                placeholder="성함"
                className="px-3 py-2 rounded-lg bg-[#fbf8f2]/80 border border-[#e5dcc9] focus:outline-none focus:border-slate-500 text-sm"
              />
              <input
                type="text"
                value={selfTitle}
                onChange={(e) => setSelfTitle(e.target.value)}
                placeholder="직함"
                className="px-3 py-2 rounded-lg bg-[#fbf8f2]/80 border border-[#e5dcc9] focus:outline-none focus:border-slate-500 text-sm"
              />
              <input
                type="email"
                value={selfEmail}
                onChange={(e) => setSelfEmail(e.target.value)}
                placeholder="이메일"
                className="px-3 py-2 rounded-lg bg-[#fbf8f2]/80 border border-[#e5dcc9] focus:outline-none focus:border-slate-500 text-sm"
              />
              <input
                type="password"
                value={selfNewPw}
                onChange={(e) => setSelfNewPw(e.target.value)}
                placeholder="새 비밀번호 (변경 시 입력)"
                className="px-3 py-2 rounded-lg bg-[#fbf8f2]/80 border border-[#e5dcc9] focus:outline-none focus:border-slate-500 text-sm"
              />
              <button
                type="button"
                onClick={handleUpdateSelfProfile}
                disabled={selfSaving}
                className="py-2 px-4 rounded-full btn-slate-glass text-xs font-bold disabled:opacity-60 cursor-pointer"
              >
                {selfSaving ? "저장 중..." : "계정 정보 저장"}
              </button>
            </div>
          </div>

          {isDirectorOrAdmin && (
            <div className="pt-4 border-t border-[#e5dcc9] space-y-3">
              <h3 className="text-sm font-bold text-slate-900">선생님 계정 추가</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <input
                  type="text"
                  value={tchName}
                  onChange={(e) => setTchName(e.target.value)}
                  placeholder="선생님 성함"
                  className="px-3 py-2 rounded-lg bg-[#fbf8f2]/80 border border-[#e5dcc9] focus:outline-none focus:border-slate-500 text-sm"
                />
                <input
                  type="text"
                  value={tchTitle}
                  onChange={(e) => setTchTitle(e.target.value)}
                  placeholder="직책"
                  className="px-3 py-2 rounded-lg bg-[#fbf8f2]/80 border border-[#e5dcc9] focus:outline-none focus:border-slate-500 text-sm"
                />
                <input
                  type="email"
                  value={tchEmail}
                  onChange={(e) => setTchEmail(e.target.value)}
                  placeholder="이메일"
                  className="px-3 py-2 rounded-lg bg-[#fbf8f2]/80 border border-[#e5dcc9] focus:outline-none focus:border-slate-500 text-sm"
                />
                <input
                  type="password"
                  value={tchPw}
                  onChange={(e) => setTchPw(e.target.value)}
                  placeholder="비밀번호 (4자 이상)"
                  className="px-3 py-2 rounded-lg bg-[#fbf8f2]/80 border border-[#e5dcc9] focus:outline-none focus:border-slate-500 text-sm"
                />
                <select
                  value={tchRole}
                  onChange={(e) => setTchRole(e.target.value as "teacher" | "director")}
                  className="px-3 py-2 rounded-lg bg-[#fbf8f2]/80 border border-[#e5dcc9] focus:outline-none focus:border-slate-500 text-sm"
                >
                  <option value="teacher">일반 강사</option>
                  <option value="director">공동 원장님</option>
                </select>
                <button
                  type="button"
                  onClick={handleRegisterTeacher}
                  className="py-2 px-4 rounded-full btn-slate-glass text-xs font-bold cursor-pointer"
                >
                  선생님 등록
                </button>
              </div>
              <div className="divide-y divide-[#e5dcc9] border-y border-[#e5dcc9]">
                {teachers.map((t) => (
                  <div key={t.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <strong className="text-slate-900">{t.name}</strong>{" "}
                      <span className="text-slate-500">· {t.title_label} · {t.email}</span>
                    </div>
                    {t.id !== "tch_director" && t.id !== loggedTeacher.id && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteTeacher(t.id, t.name)}
                        className="font-semibold text-danger-600 hover:underline cursor-pointer"
                      >
                        삭제
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const editingUser = editingStudentId
    ? users.find((u) => u.id === editingStudentId) || null
    : null;
  const editingEd = editingUser
    ? edits[editingUser.id] || {
        level: editingUser.level,
        bookId: editingUser.current_book_id || "",
        cc: editingUser.classcard_level || 2,
        ccMode: editingUser.classcard_mode || "both",
        teacherId: editingUser.teacher_id || teachers[0]?.id || "",
        pin: editingUser.pin_code || "1234",
        loginId: editingUser.login_id || ""
      }
    : null;

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#e5dcc9]">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">내 학생</h2>
          <p className="text-xs text-slate-600 mt-1">
            담당 {myStudentCount}명 · 전체 {users.length}명 · 새 녹음 듣기와 학습 결과를 바로 확인합니다.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowNewStudentForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full btn-slate-glass text-xs font-bold cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            {showNewStudentForm ? "등록 창 닫기" : "+ 학생 등록"}
          </button>
          <button
            type="button"
            onClick={() => setShowBulkImportModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-bold transition cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            명단 일괄 등록
          </button>
        </div>
      </div>

      {joinRequests.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs">
          <span className="font-bold text-amber-900">
            학원 가입 승인 요청 {joinRequests.length}건이 대기 중입니다.
          </span>
          <button
            type="button"
            onClick={() => onChangeTab("settings")}
            className="px-3 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 font-bold hover:bg-amber-100 cursor-pointer"
          >
            확인하기
          </button>
        </div>
      )}

      {transferBannerEl}
      {stuMsg && <p className="text-xs font-semibold text-sky-800 py-1">{stuMsg}</p>}

      {showNewStudentForm && (
        <div className="bg-white border border-[#e5dcc9] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">신규 학생 등록</h3>
            <button
              type="button"
              onClick={() => setShowNewStudentAdvanced((v) => !v)}
              className="text-xs font-bold text-sky-700 hover:underline cursor-pointer"
            >
              {showNewStudentAdvanced ? "세부 옵션 접기" : "세부 옵션 (로그인 ID · 클카)"}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">학생 이름</label>
              <input
                type="text"
                value={stuName}
                onChange={(e) => setStuName(e.target.value)}
                placeholder="예: 최유나"
                className="w-full px-3 py-2 rounded-lg bg-[#fbf8f2]/80 border border-[#e5dcc9] focus:outline-none focus:border-sky-500 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">학년</label>
              <select
                value={stuGrade}
                onChange={(e) => {
                  const nextG = e.target.value;
                  setStuGrade(nextG);
                  if (nextG.includes("유치부")) {
                    setStuLevel("Pre-Level");
                    if (books.some((b) => b.id === "ph_s1_b1")) {
                      setStuBookId("ph_s1_b1");
                    }
                  }
                }}
                className="w-full px-3 py-2 rounded-lg bg-[#fbf8f2]/80 border border-[#e5dcc9] focus:outline-none focus:border-sky-500 text-sm"
              >
                {[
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
                  "중등 3학년"
                ].map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">배정 등급</label>
              <select
                value={stuLevel}
                onChange={(e) => setStuLevel(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#fbf8f2]/80 border border-[#e5dcc9] focus:outline-none focus:border-sky-500 text-sm"
              >
                {ALL_BADA_LEVELS.map((lv) => (
                  <option key={lv} value={lv}>
                    {lv}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">배정 원서</label>
              <select
                value={stuBookId}
                onChange={(e) => setStuBookId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#fbf8f2]/80 border border-[#e5dcc9] focus:outline-none focus:border-sky-500 text-sm"
              >
                <option value="">미배정</option>
                {books.map((b) => (
                  <option key={b.id} value={b.id}>
                    [{b.level}] {b.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">담당 선생님</label>
              <select
                value={stuTeacherId}
                onChange={(e) => setStuTeacherId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#fbf8f2]/80 border border-[#e5dcc9] focus:outline-none focus:border-sky-500 text-sm"
              >
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">출석번호 (4자리)</label>
              <input
                type="text"
                maxLength={4}
                value={stuPin}
                onChange={(e) => setStuPin(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#fbf8f2]/80 border border-[#e5dcc9] focus:outline-none focus:border-slate-500 text-sm"
              />
            </div>

            {showNewStudentAdvanced && (
              <>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    로그인 아이디 (선택)
                  </label>
                  <input
                    type="text"
                    value={stuLoginId}
                    onChange={(e) => setStuLoginId(e.target.value)}
                    placeholder="동명이인 구분용"
                    className="w-full px-3 py-2 rounded-lg bg-[#fbf8f2]/80 border border-[#e5dcc9] focus:outline-none focus:border-sky-500 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">클카 레벨</label>
                  <select
                    value={stuCc}
                    onChange={(e) => setStuCc(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-[#fbf8f2]/80 border border-[#e5dcc9] focus:outline-none focus:border-sky-500 text-sm"
                  >
                    {Array.from({ length: 26 }, (_, i) => i + 1).map((lv) => (
                      <option key={lv} value={lv}>
                        Level {lv}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">클카 단어 구성</label>
                  <div className="flex items-center gap-4 px-3 py-2 rounded-lg bg-[#fbf8f2]/80 border border-[#e5dcc9] text-sm">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer select-none font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={stuCcMode === "both" || stuCcMode === "phonics_only"}
                        onChange={(e) =>
                          setStuCcMode(toggleCcMode(stuCcMode, "phonics", e.target.checked))
                        }
                        className="w-4 h-4 accent-slate-700 rounded focus:outline-none"
                      />
                      파닉스
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer select-none font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={stuCcMode === "both" || stuCcMode === "book_only"}
                        onChange={(e) =>
                          setStuCcMode(toggleCcMode(stuCcMode, "book", e.target.checked))
                        }
                        className="w-4 h-4 accent-slate-700 rounded focus:outline-none"
                      />
                      원서
                    </label>
                  </div>
                </div>
              </>
            )}
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleRegisterStudent}
              className="py-2 px-5 rounded-full btn-slate-glass text-xs font-bold cursor-pointer"
            >
              등록 완료
            </button>
          </div>
        </div>
      )}

      {/* Quick Triage Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setTriageFilter("ALL")}
          className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold transition cursor-pointer ${
            triageFilter === "ALL"
              ? "btn-slate-glass"
              : "bg-white border border-[#e5dcc9] text-slate-700 hover:bg-[#f2ece1]"
          }`}
        >
          전체 ({teacherFilteredUsers.length})
        </button>
        <button
          type="button"
          onClick={() => setTriageFilter("attention")}
          className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold transition cursor-pointer ${
            triageFilter === "attention"
              ? "bg-amber-600 text-white"
              : "bg-amber-50 border border-amber-200 text-amber-900 hover:bg-amber-100"
          }`}
        >
          점검 필요 ({attentionCount})
        </button>
        <button
          type="button"
          onClick={() => setTriageFilter("new_recording")}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold transition cursor-pointer ${
            triageFilter === "new_recording"
              ? "bg-[#0284c7] text-white"
              : "bg-sky-50 border border-sky-200 text-sky-800 hover:bg-sky-100"
          }`}
        >
          <Volume2 className="w-3.5 h-3.5" />
          새 녹음 있음 ({newRecCount})
        </button>
      </div>

      {/* Filter Bar (4 Stage Bands) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 pr-2 mr-1 border-r border-[#e5dcc9]">
            <button
              type="button"
              onClick={() => setTeacherFilter(loggedTeacher.id)}
              className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                teacherFilter === loggedTeacher.id
                  ? "bg-[#0284c7] text-white"
                  : "bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700"
              }`}
            >
              내 담당 학생 ({myStudentCount})
            </button>
            <button
              type="button"
              onClick={() => setTeacherFilter("ALL")}
              className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                teacherFilter === "ALL"
                  ? "bg-[#0284c7] text-white"
                  : "bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700"
              }`}
            >
              전체 학생 ({users.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => setStageBandFilter("ALL")}
            className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
              stageBandFilter === "ALL"
                ? "btn-slate-glass"
                : "bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700"
            }`}
          >
            전체 ({teacherFilteredUsers.length})
          </button>
          {STAGE_BANDS.map((band) => {
            const count = teacherFilteredUsers.filter(
              (u) => getStageBandForLevel(u.level).id === band.id
            ).length;
            if (count === 0) return null;
            return (
              <button
                key={band.id}
                type="button"
                onClick={() => setStageBandFilter(band.id)}
                className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                  stageBandFilter === band.id
                    ? "btn-slate-glass"
                    : "bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700"
                }`}
              >
                {band.titleKr} ({count})
              </button>
            );
          })}
        </div>

        <input
          type="text"
          value={studentSearch}
          onChange={(e) => setStudentSearch(e.target.value)}
          placeholder="학생 이름 · ID 검색..."
          className="px-3.5 py-1.5 rounded-full bg-white border border-[#e5dcc9] text-xs w-48 focus:outline-none focus:border-sky-500"
        />
      </div>

      {/* Simplified Student Status Table */}
      <div className="bg-white border border-[#e5dcc9] rounded-2xl overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#e5dcc9] bg-[#fbf8f2] text-[11px] font-bold text-slate-500">
              <th className="py-3 px-4">학생</th>
              <th className="py-3 px-3">단계</th>
              <th className="py-3 px-3">현재 원서 · 진도</th>
              <th className="py-3 px-3">이번 주 학습</th>
              <th className="py-3 px-3">녹음</th>
              <th className="py-3 px-4 text-right">관리</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e5dcc9]">
            {filteredUsers.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-xs text-slate-500">
                  표시할 학생이 없습니다.
                </td>
              </tr>
            ) : (
              filteredUsers.map((u) => {
                const activeWk = getStudentCurrentWeek(u);
                const wkProg = (u[`progress_w${activeWk}` as keyof StudentUser] as number) || 0;
                const repeats = Math.min(5, Math.floor(wkProg / 20));
                const currentBookObj = u.current_book_id
                  ? books.find((b) => b.id === u.current_book_id)
                  : undefined;
                const wkSum = weeklySummary[u.id];
                const recSum = recordingSummary[u.id];
                const needsCheck = isAttentionStudent(u);

                return (
                  <tr key={u.id} className="hover:bg-[#fbf8f2]/80 transition">
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectStudent(u.id);
                          onChangeTab("coaching");
                        }}
                        className="text-left group cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold text-slate-900 group-hover:text-sky-700 transition">
                            {u.name}
                          </span>
                          {needsCheck && (
                            <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" title="점검 필요" />
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {u.grade_label}
                          {u.login_id ? ` · ${u.login_id}` : ""}
                        </div>
                      </button>
                    </td>

                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#f2ece1] text-slate-800 text-xs font-bold">
                        {formatSimpleStageLabel(u.level)}
                      </span>
                      {u.alphabet_enabled && (
                        <span className="ml-1.5 inline-flex items-center px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-800 text-[10px] font-bold">
                          알파벳
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-3">
                      <div className="text-xs font-bold text-slate-800 max-w-[210px] truncate">
                        {currentBookObj ? currentBookObj.title : "미배정"}
                      </div>
                      <div className="text-[11px] font-semibold text-slate-500 mt-0.5">
                        {currentBookObj ? `${activeWk}주차 · ${repeats}/5회` : "배정 전"}
                      </div>
                    </td>

                    <td className="py-3.5 px-3 whitespace-nowrap">
                      {wkSum && wkSum.log_count > 0 ? (
                        <div className="space-y-0.5">
                          <div
                            className={`text-xs font-extrabold ${
                              wkSum.avg_score_pct !== null && wkSum.avg_score_pct < 75
                                ? "text-amber-700"
                                : "text-success-700"
                            }`}
                          >
                            {wkSum.study_days}/7일
                            {wkSum.avg_score_pct !== null && wkSum.avg_score_pct !== undefined
                              ? ` · 평균 ${wkSum.avg_score_pct}%`
                              : ` · ${wkSum.log_count}회`}
                          </div>
                          {wkSum.top_weak_items.length > 0 ? (
                            <div className="text-[11px] font-bold text-danger-700 truncate max-w-[170px]">
                              보강: {wkSum.top_weak_items.slice(0, 2).map((w) => w.item).join(", ")}
                            </div>
                          ) : (
                            <div className="text-[11px] text-slate-500">안정 진행</div>
                          )}
                        </div>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
                          미학습
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-3 whitespace-nowrap">
                      {recSum && recSum.unreviewedCount > 0 ? (
                        <button
                          type="button"
                          onClick={() => void openQuickRecordingModal(u)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 border border-sky-200 hover:bg-sky-100 text-sky-800 text-[11px] font-extrabold cursor-pointer transition"
                        >
                          <Volume2 className="w-3 h-3" />
                          새 녹음 {recSum.unreviewedCount}건
                        </button>
                      ) : recSum && recSum.totalCount > 0 ? (
                        <button
                          type="button"
                          onClick={() => void openQuickRecordingModal(u)}
                          className="text-[11px] font-semibold text-slate-500 hover:text-slate-900 hover:underline cursor-pointer"
                        >
                          녹음 {recSum.totalCount}건
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">없음</span>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectStudent(u.id);
                          onChangeTab("coaching");
                        }}
                        className="px-3 py-1.5 rounded-full btn-slate-glass text-xs font-bold cursor-pointer"
                      >
                        결과 보기
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectStudent(u.id);
                          onChangeTab("reports");
                        }}
                        className="px-3 py-1.5 rounded-full bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-800 text-xs font-bold cursor-pointer"
                      >
                        리포트
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingStudentId(u.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white border border-[#e5dcc9] hover:bg-[#f2ece1] text-slate-700 text-xs font-bold cursor-pointer"
                        title="학생 세부 설정"
                      >
                        <Settings className="w-3.5 h-3.5" />
                        설정
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Student Detail Settings Modal */}
      {editingUser && editingEd && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#fdfaf2] border border-[#e5dcc9] rounded-2xl max-w-xl w-full p-5 md:p-6 space-y-5 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#e5dcc9]">
              <div>
                <h3 className="text-base font-black text-slate-900">
                  {editingUser.name} 세부 설정
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {editingUser.grade_label} · 현재 {formatSimpleStageLabel(editingUser.level)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingStudentId(null)}
                className="p-1.5 rounded-lg hover:bg-[#f2ece1] text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-600 mb-1">배정 등급</label>
                <select
                  value={editingEd.level}
                  onChange={(e) =>
                    setEdits({
                      ...edits,
                      [editingUser.id]: { ...editingEd, level: e.target.value }
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#e5dcc9] bg-white font-semibold"
                >
                  {ALL_BADA_LEVELS.map((lv) => (
                    <option key={lv} value={lv}>
                      {lv}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-600 mb-1">담당 선생님</label>
                <select
                  value={editingEd.teacherId}
                  onChange={(e) =>
                    setEdits({
                      ...edits,
                      [editingUser.id]: { ...editingEd, teacherId: e.target.value }
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#e5dcc9] bg-white font-semibold"
                >
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-600 mb-1">배정 원서</label>
                <select
                  value={editingEd.bookId}
                  onChange={(e) =>
                    setEdits({
                      ...edits,
                      [editingUser.id]: { ...editingEd, bookId: e.target.value }
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#e5dcc9] bg-white font-semibold"
                >
                  <option value="">미배정</option>
                  {books.map((b) => (
                    <option key={b.id} value={b.id}>
                      [{b.level}] {b.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-600 mb-1">로그인 아이디</label>
                <input
                  type="text"
                  value={editingEd.loginId}
                  onChange={(e) =>
                    setEdits({
                      ...edits,
                      [editingUser.id]: { ...editingEd, loginId: e.target.value }
                    })
                  }
                  placeholder="로그인 ID"
                  className="w-full px-3 py-2 rounded-lg border border-[#e5dcc9] bg-white"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-600 mb-1">출석번호 (4자리 PIN)</label>
                <input
                  type="text"
                  maxLength={4}
                  value={editingEd.pin}
                  onChange={(e) =>
                    setEdits({
                      ...edits,
                      [editingUser.id]: { ...editingEd, pin: e.target.value }
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#e5dcc9] bg-white font-semibold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-600 mb-1">클카 레벨</label>
                <select
                  value={editingEd.cc}
                  onChange={(e) =>
                    setEdits({
                      ...edits,
                      [editingUser.id]: { ...editingEd, cc: Number(e.target.value) }
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#e5dcc9] bg-white font-semibold"
                >
                  {Array.from({ length: 26 }, (_, i) => i + 1).map((lv) => (
                    <option key={lv} value={lv}>
                      Level {lv}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-600 mb-1">클카 단어 구성</label>
                <div className="flex items-center gap-4 px-3 py-2 rounded-lg border border-[#e5dcc9] bg-white font-semibold text-slate-700">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={editingEd.ccMode === "both" || editingEd.ccMode === "phonics_only"}
                      onChange={(e) =>
                        setEdits({
                          ...edits,
                          [editingUser.id]: {
                            ...editingEd,
                            ccMode: toggleCcMode(editingEd.ccMode, "phonics", e.target.checked)
                          }
                        })
                      }
                      className="w-3.5 h-3.5 accent-slate-700 rounded"
                    />
                    파닉스
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={editingEd.ccMode === "both" || editingEd.ccMode === "book_only"}
                      onChange={(e) =>
                        setEdits({
                          ...edits,
                          [editingUser.id]: {
                            ...editingEd,
                            ccMode: toggleCcMode(editingEd.ccMode, "book", e.target.checked)
                          }
                        })
                      }
                      className="w-3.5 h-3.5 accent-slate-700 rounded"
                    />
                    원서
                  </label>
                </div>
              </div>

              <div className="sm:col-span-2 flex items-center justify-between px-3 py-2.5 rounded-xl bg-white border border-[#e5dcc9]">
                <span className="font-bold text-slate-700">알파벳 A–Z 기초 세션</span>
                <button
                  type="button"
                  disabled={togglingAlphabetId === editingUser.id}
                  onClick={() => void handleToggleAlphabet(editingUser)}
                  className={`px-3 py-1 rounded-full text-xs font-extrabold transition cursor-pointer disabled:opacity-50 ${
                    editingUser.alphabet_enabled
                      ? "bg-sky-600 text-white hover:bg-sky-700"
                      : "bg-[#f2ece1] text-slate-600 hover:bg-[#e8dfd1]"
                  }`}
                >
                  {editingUser.alphabet_enabled ? "ON" : "OFF"}
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-[#e5dcc9] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleResetWeek1(editingUser)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  1주차 초기화
                </button>
                <button
                  type="button"
                  disabled={issuingCodeForId === editingUser.id}
                  onClick={() => void handleIssueTransferCode(editingUser)}
                  className="inline-flex items-center px-2.5 py-1.5 rounded-full bg-white hover:bg-[#f2ece1] border border-[#e5dcc9] text-slate-700 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  이동코드 발급
                </button>
                <button
                  type="button"
                  onClick={() => handleDetachStudent(editingUser)}
                  className="inline-flex items-center px-2.5 py-1.5 rounded-full bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  퇴원
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteStudent(editingUser)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full hover:bg-danger-50 text-danger-600 text-xs font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  삭제
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingStudentId(null)}
                  className="px-3.5 py-2 rounded-full bg-white border border-[#e5dcc9] text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  닫기
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveStudentAssign(editingUser)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full btn-slate-glass text-xs font-bold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  저장
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {quickRecStudent && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setQuickRecStudent(null)}
        >
          <div
            className="bg-[#fdfaf2] border border-[#e5dcc9] rounded-2xl max-w-xl w-full p-5 space-y-4 shadow-xl max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#e5dcc9]">
              <div>
                <h3 className="text-base font-black text-slate-900">
                  {quickRecStudent.name} 발음 녹음 빠른 듣기
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  새로 올라온 낭독을 듣고 확인 완료 처리를 할 수 있습니다.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuickRecStudent(null)}
                className="p-1.5 rounded-lg hover:bg-[#f2ece1] text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {quickRecLoading ? (
              <p className="py-8 text-center text-xs font-semibold text-slate-500">
                녹음을 불러오고 있습니다...
              </p>
            ) : quickRecItems.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                아직 저장된 녹음이 없습니다.
              </p>
            ) : (
              <div className="space-y-3">
                {quickRecItems.slice(0, 8).map((rec) => {
                  const recBook = books.find((b) => b.id === rec.book_id);
                  const isReviewed = Boolean(rec.reviewed_at);
                  return (
                    <div
                      key={rec.id}
                      className="rounded-xl bg-white border border-[#e5dcc9] p-3.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-full bg-[#f2ece1] font-bold text-slate-800">
                            {rec.week_num}주차 · {rec.repeat_num}회차
                          </span>
                          <span className="font-bold text-slate-700 truncate max-w-[180px]">
                            {rec.book_id.startsWith("song:") ? "시즌송 녹음" : recBook?.title || rec.book_id}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-slate-400">
                            {new Date(rec.created_at).toLocaleDateString("ko-KR")}
                          </span>
                          {rec.audio_data_url && (
                            <button
                              type="button"
                              disabled={reviewingRecId === rec.id}
                              onClick={() => void handleToggleRecordingReviewed(rec, !isReviewed)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer transition disabled:opacity-50 ${
                                isReviewed
                                  ? "bg-[#f0f7f6] border border-[#b8d8d3] text-[#2b6960]"
                                  : "bg-[#0284c7] hover:bg-[#0369a1] text-white"
                              }`}
                            >
                              <Check className="w-3 h-3" />
                              {isReviewed ? "확인됨" : "확인 완료"}
                            </button>
                          )}
                        </div>
                      </div>
                      {rec.audio_data_url ? (
                        <audio controls src={rec.audio_data_url} className="w-full h-9" />
                      ) : (
                        <p className="text-[11px] text-slate-400">음성 파일 없이 기록만 저장됨</p>
                      )}
                      {rec.ai_feedback?.pronunciation_tip_kr && (
                        <p className="text-[11px] text-slate-600 leading-relaxed">
                          {rec.ai_feedback.pronunciation_tip_kr}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {showBulkImportModal && (
        <StudentBulkImportModal
          existingUsers={users}
          teachers={teachers}
          books={books}
          academy={academy}
          loggedTeacher={loggedTeacher}
          onImported={(nextUsers) => {
            onDataUpdated({ users: nextUsers });
          }}
          onClose={() => setShowBulkImportModal(false)}
        />
      )}
    </div>
  );
};
