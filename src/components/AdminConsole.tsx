import React, { useEffect, useState } from "react";
import {
  ArrowLeftRight,
  BookOpen,
  Building2,
  Eye,
  KeyRound,
  LogOut,
  Package,
  Plus,
  Printer,
  RefreshCw,
  ScrollText,
  Users
} from "lucide-react";
import type {
  AdminAcademySummary,
  AdminAuditLog,
  AdminOverviewSummary,
  AdminPersonalUser,
  AdminStudentDirectoryRow,
  Book,
  ContentVisibility,
  PlatformSettings,
  PrintOrderRecord,
  PrintOrderStatus,
  QaRoleKey,
  SeasonalSong,
  TeacherAccount,
  VocabVisibilityMap,
  VocabVisibilityTierKey
} from "../types";
import { TeacherBooksTab } from "./teacher/TeacherBooksTab";
import { TeacherSongsTab } from "./teacher/TeacherSongsTab";

export type AdminTab =
  | "academies"
  | "personal"
  | "transfer"
  | "orders"
  | "content"
  | "qa"
  | "account"
  | "audit";

interface AdminConsoleProps {
  activeTab: AdminTab;
  onChangeTab: (tab: AdminTab) => void;
  loggedTeacher: TeacherAccount;
  books: Book[];
  seasonalSongs: SeasonalSong[];
  initialVocabVisibility?: VocabVisibilityMap;
  initialPlatformSettings?: PlatformSettings;
  onStartQaPreview?: (roleKey: QaRoleKey) => Promise<void>;
  onDataUpdated: (payload: {
    books?: Book[];
    seasonalSongs?: SeasonalSong[];
    loggedTeacher?: TeacherAccount;
  }) => void;
  onLogout: () => void;
}

const VOCAB_TIER_LABELS: Array<{ key: VocabVisibilityTierKey; label: string }> = [
  { key: "elem_800", label: "초등 어휘 (800)" },
  { key: "mid_high", label: "중고등 기본 (1,800)" },
  { key: "all", label: "혼합 (초등+중고등)" },
  { key: "mid_advanced", label: "중등 심화 (DAY 01-40)" },
  { key: "essential_forms", label: "필수 변화·기초" }
];

const ACADEMY_STATUS_LABEL: Record<string, string> = {
  pending: "승인 대기",
  active: "활성",
  suspended: "정지",
  rejected: "반려"
};

const USER_STATUS_LABEL: Record<string, string> = {
  pending: "승인 대기",
  active: "활성",
  suspended: "정지",
  rejected: "반려"
};

const AUDIT_ACTION_LABEL: Record<string, string> = {
  academy_create: "학원 직접 등록",
  academy_status: "학원 상태 변경",
  academy_ai_toggle: "학원 AI 설정 변경",
  academy_code_regenerate: "학원 코드 재발급",
  platform_setting: "플랫폼 설정 변경",
  personal_user_status: "개인 회원 상태 변경",
  personal_user_delete: "개인 회원 삭제",
  student_transfer: "학생 소속 이동",
  student_bulk_create: "학생 명단 일괄 등록",
  family_setup: "가족 계정 전환",
  family_settings_update: "가족 설정 변경",
  family_child_add: "가족 자녀 추가",
  family_child_remove: "가족 자녀 해제·삭제",
  transfer_code_issue: "전입·연결 코드 발급",
  transfer_code_claim_academy: "코드로 학원 전입",
  transfer_code_claim_family: "코드로 가족 연결",
  vocab_visibility: "어휘 공개 변경",
  book_visibility: "원서 공개 변경",
  song_visibility: "시즌송 공개 변경",
  admin_reset_password: "임시 비밀번호 발급",
  print_order_create: "제본·택배 신청",
  print_order_cancel: "제본·택배 신청 취소",
  print_order_status: "제본·택배 상태 변경",
  admin_qa_preview: "기능 테스트 모드"
};

const ORDER_STATUS_META: Record<PrintOrderStatus, { label: string; cls: string }> = {
  requested: { label: "신청 접수", cls: "bg-sky-50 text-sky-800 border-sky-200" },
  producing: { label: "제작 중", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  shipped: { label: "발송 완료", cls: "bg-success-50 text-success-800 border-success-200" },
  completed: { label: "수령 완료", cls: "bg-slate-100 text-slate-700 border-slate-200" },
  cancelled: { label: "취소됨", cls: "bg-danger-50 text-danger-700 border-danger-200" }
};

const ORDER_BINDING_LABEL: Record<string, string> = {
  spring: "스프링 제본",
  wireless: "무선 책 제본",
  booklet_staple: "중철 반접기 소책자"
};

function escPrintText(val: unknown): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "2-digit",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(d);
}

export const AdminConsole: React.FC<AdminConsoleProps> = ({
  activeTab,
  onChangeTab,
  loggedTeacher,
  books,
  seasonalSongs,
  initialVocabVisibility,
  initialPlatformSettings,
  onStartQaPreview,
  onDataUpdated,
  onLogout
}) => {
  const [summary, setSummary] = useState<AdminOverviewSummary>({
    active_academies: 0,
    pending_academies: 0,
    total_academy_students: 0,
    total_personal_users: 0,
    pending_personal_users: 0,
    active_7d_learners: 0,
    ai_calls_this_month: 0
  });
  const [academies, setAcademies] = useState<AdminAcademySummary[]>([]);
  const [vocabVisibility, setVocabVisibility] = useState<VocabVisibilityMap>(
    initialVocabVisibility || {
      elem_800: "academy_only",
      mid_high: "academy_only",
      all: "academy_only",
      mid_advanced: "academy_only",
      essential_forms: "academy_only"
    }
  );
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>(
    initialPlatformSettings || { auto_approve_personal: false }
  );

  const [overviewLoading, setOverviewLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [errMsg, setErrMsg] = useState("");
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);

  // Create academy form state
  const [showCreateAcademy, setShowCreateAcademy] = useState(false);
  const [newAcadName, setNewAcadName] = useState("");
  const [newDirName, setNewDirName] = useState("");
  const [newAcadEmail, setNewAcadEmail] = useState("");
  const [newAcadPassword, setNewAcadPassword] = useState("");
  const [newAcadAi, setNewAcadAi] = useState(false);

  // Personal users tab state
  const [personalUsers, setPersonalUsers] = useState<AdminPersonalUser[]>([]);
  const [personalLoading, setPersonalLoading] = useState(false);
  const [personalFilter, setPersonalFilter] = useState<string>("ALL");
  const [personalSearch, setPersonalSearch] = useState("");

  // Transfer tab state
  const [directoryStudents, setDirectoryStudents] = useState<AdminStudentDirectoryRow[]>([]);
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [sourceFilter, setSourceFilter] = useState<string>("ALL");
  const [transferSearch, setTransferSearch] = useState("");
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [targetAcademyId, setTargetAcademyId] = useState<string>("");
  const [transferReason, setTransferReason] = useState("");
  const [transferResultMsg, setTransferResultMsg] = useState("");
  const [transferring, setTransferring] = useState(false);

  // Content sub-tab
  const [contentSubTab, setContentSubTab] = useState<"books" | "songs" | "vocab">("books");

  // Account & reset password state
  const [resetType, setResetType] = useState<"teacher" | "student">("teacher");
  const [resetEmail, setResetEmail] = useState("");
  const [resetPassword, setResetPassword] = useState("");
  const [resetMsg, setResetMsg] = useState("");
  const [resetErr, setResetErr] = useState("");
  const [resetting, setResetting] = useState(false);

  const [selfName, setSelfName] = useState(loggedTeacher.name || "");
  const [selfTitle, setSelfTitle] = useState(loggedTeacher.title_label || "");
  const [selfEmail, setSelfEmail] = useState(loggedTeacher.email || "");
  const [selfNewPw, setSelfNewPw] = useState("");
  const [selfSaving, setSelfSaving] = useState(false);
  const [selfMsg, setSelfMsg] = useState("");

  // Audit logs state
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);

  // Print & binding orders state
  const [printOrders, setPrintOrders] = useState<PrintOrderRecord[]>([]);
  const [ordersFilter, setOrdersFilter] = useState<string>("ALL");
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [orderStatusCounts, setOrderStatusCounts] = useState<Record<string, number>>({
    requested: 0,
    producing: 0,
    shipped: 0,
    completed: 0,
    cancelled: 0
  });
  const [orderDrafts, setOrderDrafts] = useState<
    Record<
      string,
      {
        status: PrintOrderStatus;
        trackingCarrier: string;
        trackingNumber: string;
        adminNote: string;
      }
    >
  >({});
  const [savingOrderId, setSavingOrderId] = useState<string | null>(null);

  useEffect(() => {
    setSelfName(loggedTeacher.name || "");
    setSelfTitle(loggedTeacher.title_label || "");
    setSelfEmail(loggedTeacher.email || "");
  }, [loggedTeacher.id, loggedTeacher.name, loggedTeacher.title_label, loggedTeacher.email]);

  const applyOverviewPayload = (data: {
    summary?: AdminOverviewSummary;
    academies?: AdminAcademySummary[];
    vocabVisibility?: VocabVisibilityMap;
    platformSettings?: PlatformSettings;
  }) => {
    if (data.summary) setSummary(data.summary);
    if (Array.isArray(data.academies)) setAcademies(data.academies);
    if (data.vocabVisibility) setVocabVisibility(data.vocabVisibility);
    if (data.platformSettings) setPlatformSettings(data.platformSettings);
  };

  const loadOverview = async () => {
    setOverviewLoading(true);
    setErrMsg("");
    try {
      const res = await fetch("/api/admin/academies");
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrMsg(data.error || "관리자 현황을 불러오지 못했습니다.");
        return;
      }
      applyOverviewPayload(data);
    } catch {
      setErrMsg("서버와 연결할 수 없습니다.");
    } finally {
      setOverviewLoading(false);
    }
  };

  const loadPersonalUsers = async () => {
    setPersonalLoading(true);
    try {
      const res = await fetch("/api/admin/personal-users");
      const data = await res.json();
      if (res.ok && data.ok) {
        setPersonalUsers(Array.isArray(data.users) ? data.users : []);
        if (data.platformSettings) setPlatformSettings(data.platformSettings);
      } else {
        setErrMsg(data.error || "개인 회원 목록을 불러오지 못했습니다.");
      }
    } catch {
      setErrMsg("서버와 연결할 수 없습니다.");
    } finally {
      setPersonalLoading(false);
    }
  };

  const loadStudentsDirectory = async (filter = sourceFilter) => {
    setDirectoryLoading(true);
    try {
      const res = await fetch(
        `/api/admin/students-directory?academyId=${encodeURIComponent(filter)}`
      );
      const data = await res.json();
      if (res.ok && data.ok) {
        setDirectoryStudents(Array.isArray(data.students) ? data.students : []);
        setSelectedStudentIds([]);
      } else {
        setErrMsg(data.error || "학생 목록을 불러오지 못했습니다.");
      }
    } catch {
      setErrMsg("서버와 연결할 수 없습니다.");
    } finally {
      setDirectoryLoading(false);
    }
  };

  const loadAuditLogs = async () => {
    setAuditLoading(true);
    try {
      const res = await fetch("/api/admin/audit-logs?limit=100");
      const data = await res.json();
      if (res.ok && data.ok) {
        setAuditLogs(Array.isArray(data.logs) ? data.logs : []);
      } else {
        setErrMsg(data.error || "감사 로그를 불러오지 못했습니다.");
      }
    } catch {
      setErrMsg("서버와 연결할 수 없습니다.");
    } finally {
      setAuditLoading(false);
    }
  };

  const loadPrintOrders = async (statusFilter = ordersFilter) => {
    setOrdersLoading(true);
    try {
      const res = await fetch(
        `/api/admin/print-orders?status=${encodeURIComponent(statusFilter)}`
      );
      const data = await res.json();
      if (res.ok && data.ok) {
        const list: PrintOrderRecord[] = Array.isArray(data.orders) ? data.orders : [];
        setPrintOrders(list);
        if (data.statusCounts) setOrderStatusCounts(data.statusCounts);
        const drafts: typeof orderDrafts = {};
        list.forEach((o) => {
          drafts[o.id] = {
            status: o.status,
            trackingCarrier: o.tracking_carrier || "",
            trackingNumber: o.tracking_number || "",
            adminNote: o.admin_note || ""
          };
        });
        setOrderDrafts(drafts);
      } else {
        setErrMsg(data.error || "제본·택배 주문을 불러오지 못했습니다.");
      }
    } catch {
      setErrMsg("서버와 연결할 수 없습니다.");
    } finally {
      setOrdersLoading(false);
    }
  };

  useEffect(() => {
    void loadOverview();
    void loadPrintOrders("ALL");
  }, []);

  useEffect(() => {
    if (activeTab === "personal") void loadPersonalUsers();
    if (activeTab === "transfer") void loadStudentsDirectory(sourceFilter);
    if (activeTab === "orders") void loadPrintOrders(ordersFilter);
    if (activeTab === "audit") void loadAuditLogs();
  }, [activeTab]);

  const handleAcademyStatus = async (
    academyId: string,
    status: "active" | "suspended" | "rejected"
  ) => {
    setBusyKey(`st:${academyId}`);
    setErrMsg("");
    setMsg("");
    try {
      const res = await fetch("/api/admin/academies/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ academyId, status })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrMsg(data.error || "학원 상태 변경에 실패했습니다.");
        return;
      }
      applyOverviewPayload(data);
      setMsg("학원 상태가 변경되었습니다.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleAi = async (academyId: string, nextEnabled: boolean) => {
    setBusyKey(`ai:${academyId}`);
    setErrMsg("");
    setMsg("");
    try {
      const res = await fetch("/api/admin/academies/ai-toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ academyId, enabled: nextEnabled })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrMsg(data.error || "AI 설정 변경에 실패했습니다.");
        return;
      }
      applyOverviewPayload(data);
      setMsg("학원 AI 생성 권한이 변경되었습니다.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleRegenerateAcademyCode = async (a: AdminAcademySummary) => {
    if (
      !window.confirm(
        `《${a.name}》의 초대 코드를 새로 발급할까요? 기존 코드는 즉시 사용할 수 없게 됩니다.`
      )
    ) {
      return;
    }
    setBusyKey(`code:${a.id}`);
    setErrMsg("");
    setMsg("");
    try {
      const res = await fetch("/api/academy/regenerate-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ academyId: a.id })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrMsg(data.error || "코드 재발급에 실패했습니다.");
        return;
      }
      setMsg(`《${a.name}》 새 코드: ${data.academy?.join_code || ""}`);
      await loadOverview();
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateAcademy = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg("");
    setMsg("");
    if (!newAcadName.trim() || !newDirName.trim() || !newAcadEmail.trim() || !newAcadPassword.trim()) {
      setErrMsg("학원명, 원장님 성함, 이메일, 비밀번호를 모두 입력해 주세요.");
      return;
    }
    setBusyKey("create-academy");
    try {
      const res = await fetch("/api/admin/academies/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          academyName: newAcadName.trim(),
          directorName: newDirName.trim(),
          email: newAcadEmail.trim(),
          password: newAcadPassword.trim(),
          aiGenerationEnabled: newAcadAi
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrMsg(data.error || "학원 등록에 실패했습니다.");
        return;
      }
      applyOverviewPayload(data);
      setNewAcadName("");
      setNewDirName("");
      setNewAcadEmail("");
      setNewAcadPassword("");
      setNewAcadAi(false);
      setShowCreateAcademy(false);
      setMsg(
        `《${data.academy?.name || ""}》 학원이 활성 상태로 등록되었습니다. (코드: ${data.academy?.join_code || ""})`
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleAutoApprove = async () => {
    setBusyKey("auto-approve");
    setErrMsg("");
    setMsg("");
    try {
      const nextVal = !platformSettings.auto_approve_personal;
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: "auto_approve_personal", value: nextVal })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrMsg(data.error || "설정 변경에 실패했습니다.");
        return;
      }
      setPlatformSettings(data.platformSettings);
      setMsg(
        nextVal
          ? "개인 회원가입이 자동 승인으로 전환되었습니다."
          : "개인 회원가입이 관리자 승인 대기로 전환되었습니다."
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handlePersonalUserStatus = async (
    u: AdminPersonalUser,
    status: "active" | "suspended" | "rejected"
  ) => {
    setBusyKey(`pu:${u.id}`);
    setErrMsg("");
    setMsg("");
    try {
      const res = await fetch("/api/admin/personal-users/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: u.id, status })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrMsg(data.error || "회원 상태 변경에 실패했습니다.");
        return;
      }
      setPersonalUsers(Array.isArray(data.users) ? data.users : []);
      setMsg(`'${u.name}' 회원 상태가 변경되었습니다.`);
      void loadOverview();
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeletePersonalUser = async (u: AdminPersonalUser) => {
    if (
      !window.confirm(
        `'${u.name}' (${u.email || ""}) 개인 회원 계정을 영구 삭제할까요? 학습 기록도 함께 삭제되며 복구할 수 없습니다.`
      )
    ) {
      return;
    }
    setBusyKey(`pudel:${u.id}`);
    setErrMsg("");
    setMsg("");
    try {
      const res = await fetch("/api/admin/personal-users/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: u.id })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrMsg(data.error || "회원 삭제에 실패했습니다.");
        return;
      }
      setPersonalUsers(Array.isArray(data.users) ? data.users : []);
      setMsg(`'${u.name}' 회원이 삭제되었습니다.`);
      void loadOverview();
    } finally {
      setBusyKey(null);
    }
  };

  const handleTransferStudents = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg("");
    setTransferResultMsg("");
    if (selectedStudentIds.length === 0) {
      setErrMsg("이동할 학생을 선택해 주세요.");
      return;
    }
    if (!targetAcademyId) {
      setErrMsg("이동할 대상 학원 또는 개인 회원을 선택해 주세요.");
      return;
    }
    if (transferReason.trim().length < 2) {
      setErrMsg("이동 사유를 2자 이상 입력해 주세요.");
      return;
    }
    const targetName =
      targetAcademyId === "personal"
        ? "개인 회원"
        : academies.find((a) => a.id === targetAcademyId)?.name || targetAcademyId;
    if (
      !window.confirm(
        `선택한 ${selectedStudentIds.length}명을 '${targetName}' 소속으로 이동할까요? 기존 로그인 세션은 초기화되며 학습 진도는 그대로 유지됩니다.`
      )
    ) {
      return;
    }

    setTransferring(true);
    try {
      const res = await fetch("/api/admin/students/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userIds: selectedStudentIds,
          targetAcademyId,
          reason: transferReason.trim()
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrMsg(data.error || "소속 이동에 실패했습니다.");
        return;
      }
      setTransferReason("");
      setSelectedStudentIds([]);
      const emailWarn =
        Number(data.missingEmailCount) > 0
          ? ` (이메일이 없는 ${data.missingEmailCount}명은 개인 로그인을 위해 이메일 설정이 필요합니다.)`
          : "";
      setTransferResultMsg(
        `${data.movedCount}명을 '${data.targetLabel}' 소속으로 이동했습니다.${emailWarn}`
      );
      await Promise.all([loadStudentsDirectory(sourceFilter), loadOverview()]);
    } finally {
      setTransferring(false);
    }
  };

  const handleVocabVisibilityChange = async (
    tierKey: VocabVisibilityTierKey,
    visibility: ContentVisibility
  ) => {
    setBusyKey(`vis:${tierKey}`);
    setErrMsg("");
    setMsg("");
    try {
      const res = await fetch("/api/admin/content-visibility", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tierKey, visibility })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrMsg(data.error || "어휘 공개 설정 변경에 실패했습니다.");
        return;
      }
      if (data.vocabVisibility) setVocabVisibility(data.vocabVisibility);
      setMsg("어휘 공개 범위가 저장되었습니다.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetErr("");
    setResetMsg("");
    if (!resetEmail.trim() || resetPassword.trim().length < 6) {
      setResetErr("이메일과 6자 이상의 임시 비밀번호를 입력해 주세요.");
      return;
    }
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
        setResetErr(data.error || "비밀번호 초기화에 실패했습니다.");
        return;
      }
      setResetMsg("임시 비밀번호가 설정되었고 기존 로그인 세션은 만료되었습니다.");
      setResetPassword("");
    } catch {
      setResetErr("서버와 연결할 수 없습니다.");
    } finally {
      setResetting(false);
    }
  };

  const handleSaveSelfAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg("");
    setSelfMsg("");
    if (!selfName.trim() || !selfEmail.trim()) {
      setErrMsg("이름과 이메일을 모두 입력해 주세요.");
      return;
    }
    setSelfSaving(true);
    try {
      const res = await fetch("/api/teachers/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teacherId: loggedTeacher.id,
          name: selfName.trim(),
          title_label: selfTitle.trim() || "플랫폼 관리자",
          email: selfEmail.trim(),
          password: selfNewPw.trim() || undefined
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrMsg(data.error || "계정 정보 수정에 실패했습니다.");
        return;
      }
      setSelfNewPw("");
      if (data.teacher) onDataUpdated({ loggedTeacher: data.teacher });
      setSelfMsg("관리자 계정 정보가 저장되었습니다.");
    } finally {
      setSelfSaving(false);
    }
  };

  const handleSaveOrderStatus = async (ord: PrintOrderRecord) => {
    const draft = orderDrafts[ord.id];
    if (!draft) return;
    setSavingOrderId(ord.id);
    setErrMsg("");
    setMsg("");
    try {
      const res = await fetch("/api/admin/print-orders/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: ord.id,
          status: draft.status,
          trackingCarrier: draft.trackingCarrier.trim() || null,
          trackingNumber: draft.trackingNumber.trim() || null,
          adminNote: draft.adminNote.trim() || null
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrMsg(data.error || "주문 상태를 변경하지 못했습니다.");
        return;
      }
      setMsg(`주문 ${ord.order_code} 상태가 저장되었습니다.`);
      await loadPrintOrders(ordersFilter);
    } finally {
      setSavingOrderId(null);
    }
  };

  const handlePrintOrderSlip = (ord: PrintOrderRecord) => {
    const cfg = ord.bundle_config || {};
    const specs: string[] = [];
    if (cfg.includeBook) specs.push(`원서: ${cfg.bookTitle || cfg.bookId || "-"} (${cfg.bookStartWeek || 1}주차~)`);
    if (cfg.includeVocab) {
      specs.push(`영단어: ${cfg.vocabTier || ""} ${cfg.vocabStage || 1}단계 (${(cfg.vocabUnitKeys || []).join(",")})`);
    }
    if (cfg.includeAlphabet) specs.push(`알파벳: ${(cfg.alphabetLetters || []).join(",")}`);
    if (cfg.includePhonics) specs.push(`파닉스: Step ${cfg.phonicsStep || 1} · ${cfg.phonicsBookIdx || 1}권`);
    if (cfg.includeGrammar) specs.push(`문법: Stage ${cfg.grammarStage || 1} (${cfg.grammarStartUnitId || ""})`);

    const win = window.open("", "_blank", "width=900,height=780");
    if (!win) return;
    const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${escPrintText(ord.order_code)} 제작 사양서</title>
      <style>
        body { font-family: "Malgun Gothic", sans-serif; padding: 28px; color: #0f172a; }
        h1 { font-size: 20px; margin: 0 0 6px; }
        .sub { font-size: 12px; color: #475569; margin-bottom: 18px; }
        .box { border: 1.5px solid #cbd5e1; border-radius: 10px; padding: 14px; margin-bottom: 14px; }
        .box h2 { font-size: 14px; margin: 0 0 8px; color: #0369a1; }
        .row { font-size: 13px; margin-bottom: 5px; line-height: 1.45; }
        @media print { button { display: none; } }
      </style></head><body>
      <button onclick="window.print()" style="margin-bottom:16px;padding:8px 16px;cursor:pointer;">인쇄 / PDF 저장</button>
      <h1>BADA 영어 본원 제본 제작 · 발송 사양서</h1>
      <div class="sub">주문번호: ${escPrintText(ord.order_code)} · 접수일시: ${escPrintText(formatDateTime(ord.created_at))}</div>
      <div class="box">
        <h2>1. 교재 제본 사양</h2>
        <div class="row"><strong>교재명:</strong> ${escPrintText(ord.bundle_title)}</div>
        <div class="row"><strong>대상 학생:</strong> ${escPrintText(ord.student_name)} (신청: ${escPrintText(ord.academy_name || ord.requester_name)})</div>
        <div class="row"><strong>기간 / 쪽수 / 부수:</strong> ${ord.period_days}일 묶음 · 예상 ${ord.estimated_pages}쪽 · ${ord.copies}권</div>
        <div class="row"><strong>판형 / 제본:</strong> ${ord.layout_mode === "booklet_a5" ? "A5 반접기 소책자" : "A4 단면·양면"} · ${escPrintText(ORDER_BINDING_LABEL[ord.binding_type] || ord.binding_type)}</div>
        <div class="row"><strong>포함 영역:</strong> ${escPrintText(specs.join(" / ") || "맞춤 구성")}</div>
      </div>
      <div class="box">
        <h2>2. 택배 발송 정보</h2>
        <div class="row"><strong>받는 분:</strong> ${escPrintText(ord.recipient_name)} (${escPrintText(ord.recipient_phone)})</div>
        <div class="row"><strong>주소:</strong> ${ord.postal_code ? `[${escPrintText(ord.postal_code)}] ` : ""}${escPrintText(ord.address_line1)} ${escPrintText(ord.address_line2 || "")}</div>
        <div class="row"><strong>배송 메모:</strong> ${escPrintText(ord.delivery_memo || "-")}</div>
      </div>
    </body></html>`;
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: "academies", label: "학원 현황", icon: <Building2 className="w-4 h-4" /> },
    { id: "personal", label: "개인 회원", icon: <Users className="w-4 h-4" /> },
    { id: "transfer", label: "소속 이동", icon: <ArrowLeftRight className="w-4 h-4" /> },
    {
      id: "orders",
      label: "제본 · 택배 주문",
      icon: <Package className="w-4 h-4" />,
      badge: orderStatusCounts.requested > 0 ? orderStatusCounts.requested : undefined
    },
    { id: "content", label: "마스터 콘텐츠", icon: <BookOpen className="w-4 h-4" /> },
    { id: "qa", label: "기능 테스트", icon: <Eye className="w-4 h-4" /> },
    { id: "account", label: "비밀번호 · 계정", icon: <KeyRound className="w-4 h-4" /> },
    { id: "audit", label: "감사 로그", icon: <ScrollText className="w-4 h-4" /> }
  ];

  const activeAcademies = academies.filter((a) => a.status === "active");

  const filteredPersonalUsers = personalUsers.filter((u) => {
    if (personalFilter !== "ALL" && u.status !== personalFilter) return false;
    const q = personalSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.name.toLowerCase().includes(q) ||
      (u.email ? u.email.toLowerCase().includes(q) : false)
    );
  });

  const filteredDirectory = directoryStudents.filter((s) => {
    const q = transferSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      (s.email ? s.email.toLowerCase().includes(q) : false) ||
      (s.login_id ? s.login_id.toLowerCase().includes(q) : false)
    );
  });

  const allFilteredSelected =
    filteredDirectory.length > 0 &&
    filteredDirectory.every((s) => selectedStudentIds.includes(s.id));

  return (
    <div className="min-h-screen bg-[#fdfaf2] flex flex-col md:flex-row">
      <aside className="w-full md:w-64 md:sticky md:top-0 md:h-screen md:overflow-y-auto bg-slate-900 text-slate-100 flex flex-col justify-between p-5 shrink-0">
        <div className="space-y-6">
          <div className="pb-4 border-b border-slate-800">
            <div className="text-sm font-bold text-white">BADA English</div>
            <div className="text-xs text-slate-400">플랫폼 통합 관리 콘솔</div>
          </div>

          <nav className="space-y-1.5">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-semibold transition text-left cursor-pointer ${
                  activeTab === item.id
                    ? "bg-[#0284c7] text-white"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-extrabold">
                    {item.badge}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </div>

        <div className="pt-6 border-t border-slate-800 space-y-3">
          <div>
            <div className="text-xs font-bold text-white truncate">{loggedTeacher.name}</div>
            <div className="text-[11px] text-slate-400 truncate">{loggedTeacher.email}</div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            로그아웃
          </button>
        </div>
      </aside>

      <main className="flex-1 p-6 md:p-10 space-y-6 overflow-y-auto bg-[#fdfaf2]">
        {(msg || errMsg) && (
          <div className="space-y-1">
            {errMsg && <p className="text-xs font-semibold text-danger-700">{errMsg}</p>}
            {msg && <p className="text-xs font-semibold text-[#0284c7]">{msg}</p>}
          </div>
        )}

        {/* TAB 1: ACADEMIES & MONITORING */}
        {activeTab === "academies" && (
          <div className="space-y-6 max-w-6xl">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#e5dcc9]">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">학원 등록 · 사용 현황</h1>
                <p className="text-xs text-slate-600 mt-1">
                  가입 학원 승인, 초대 코드 관리, 활동 요약 및 AI 생성 권한을 관리합니다.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void loadOverview()}
                  disabled={overviewLoading}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#e5dcc9] bg-white hover:bg-[#fbf8f2] text-xs font-semibold text-slate-700 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${overviewLoading ? "animate-spin" : ""}`} />
                  새로고침
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreateAcademy((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {showCreateAcademy ? "등록 창 닫기" : "새 학원 직접 등록"}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              <div className="bg-white border border-[#e5dcc9] rounded-xl p-4">
                <div className="text-xs text-slate-500 font-medium">활성 학원</div>
                <div className="text-xl font-bold text-slate-900 mt-1">{summary.active_academies}</div>
              </div>
              <div className="bg-white border border-[#e5dcc9] rounded-xl p-4">
                <div className="text-xs text-slate-500 font-medium">승인 대기 (학원 / 개인)</div>
                <div className="text-xl font-bold text-slate-900 mt-1">
                  {summary.pending_academies} / {summary.pending_personal_users}
                </div>
              </div>
              <div className="bg-white border border-[#e5dcc9] rounded-xl p-4">
                <div className="text-xs text-slate-500 font-medium">전체 학습자 (학원 / 개인)</div>
                <div className="text-xl font-bold text-slate-900 mt-1">
                  {summary.total_academy_students} / {summary.total_personal_users}
                </div>
              </div>
              <div className="bg-white border border-[#e5dcc9] rounded-xl p-4">
                <div className="text-xs text-slate-500 font-medium">최근 7일 활성 학습자</div>
                <div className="text-xl font-bold text-slate-900 mt-1">{summary.active_7d_learners}</div>
              </div>
              <div className="bg-white border border-[#e5dcc9] rounded-xl p-4">
                <div className="text-xs text-slate-500 font-medium">이번 달 AI 호출</div>
                <div className="text-xl font-bold text-slate-900 mt-1">{summary.ai_calls_this_month}</div>
              </div>
            </div>

            {showCreateAcademy && (
              <form
                onSubmit={handleCreateAcademy}
                className="bg-white border border-[#e5dcc9] rounded-xl p-5 space-y-4"
              >
                <h2 className="text-sm font-bold text-slate-900">새 학원 직접 개설 (즉시 활성)</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">학원명</label>
                    <input
                      type="text"
                      value={newAcadName}
                      onChange={(e) => setNewAcadName(e.target.value)}
                      placeholder="예: 바다영어 송도캠퍼스"
                      className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-sm focus:outline-none focus:border-[#0284c7]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">원장님 성함</label>
                    <input
                      type="text"
                      value={newDirName}
                      onChange={(e) => setNewDirName(e.target.value)}
                      placeholder="성함"
                      className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-sm focus:outline-none focus:border-[#0284c7]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">원장 로그인 이메일</label>
                    <input
                      type="email"
                      value={newAcadEmail}
                      onChange={(e) => setNewAcadEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-sm focus:outline-none focus:border-[#0284c7]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">비밀번호 (6자 이상)</label>
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={newAcadPassword}
                      onChange={(e) => setNewAcadPassword(e.target.value)}
                      placeholder="6자 이상"
                      className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-sm focus:outline-none focus:border-[#0284c7]"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newAcadAi}
                      onChange={(e) => setNewAcadAi(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    AI 생성 기능 (원서 삽화 · 문항 생성) 허용
                  </label>
                  <button
                    type="submit"
                    disabled={busyKey === "create-academy"}
                    className="px-4 py-2 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {busyKey === "create-academy" ? "등록 중..." : "개설 완료"}
                  </button>
                </div>
              </form>
            )}

            <section className="bg-white border border-[#e5dcc9] rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-slate-900">등록 학원 목록</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#e5dcc9] text-slate-500">
                      <th className="py-2.5 pr-3 font-semibold">학원명</th>
                      <th className="py-2.5 px-2 font-semibold">상태</th>
                      <th className="py-2.5 px-2 font-semibold">원장 / 이메일</th>
                      <th className="py-2.5 px-2 font-semibold">초대 코드</th>
                      <th className="py-2.5 px-2 font-semibold">강사 · 학생</th>
                      <th className="py-2.5 px-2 font-semibold">7일 활성</th>
                      <th className="py-2.5 px-2 font-semibold">마지막 접속</th>
                      <th className="py-2.5 px-2 font-semibold">원서 · 월AI</th>
                      <th className="py-2.5 px-2 font-semibold">AI 생성</th>
                      <th className="py-2.5 pl-2 font-semibold text-right">관리</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5dcc9]">
                    {academies.map((a) => (
                      <tr key={a.id} className="hover:bg-[#fbf8f2]">
                        <td className="py-3 pr-3 font-semibold text-slate-900 whitespace-nowrap">
                          {a.name}
                          {a.is_master && (
                            <span className="ml-1.5 text-[11px] font-medium text-slate-400">
                              (마스터)
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-2 whitespace-nowrap text-slate-700">
                          {ACADEMY_STATUS_LABEL[a.status] || a.status}
                        </td>
                        <td className="py-3 px-2 text-slate-600">
                          <div className="font-medium text-slate-800">{a.director_name || "-"}</div>
                          <div className="text-[11px] text-slate-500">{a.director_email || "-"}</div>
                        </td>
                        <td className="py-3 px-2 whitespace-nowrap">
                          {a.join_code ? (
                            <div className="inline-flex items-center gap-1.5">
                              <code className="font-mono font-bold text-slate-900 bg-[#fbf8f2] border border-[#e5dcc9] px-2 py-0.5 rounded">
                                {a.join_code}
                              </code>
                              <button
                                type="button"
                                onClick={() => {
                                  if (!a.join_code) return;
                                  void navigator.clipboard?.writeText(a.join_code);
                                  setCopiedCodeId(a.id);
                                  window.setTimeout(() => setCopiedCodeId(null), 1500);
                                }}
                                className="text-[11px] text-slate-600 hover:text-slate-900 underline cursor-pointer"
                              >
                                {copiedCodeId === a.id ? "복사됨" : "복사"}
                              </button>
                              {a.status === "active" && (
                                <button
                                  type="button"
                                  disabled={busyKey === `code:${a.id}`}
                                  onClick={() => void handleRegenerateAcademyCode(a)}
                                  className="text-[11px] text-[#0284c7] hover:underline disabled:opacity-50 cursor-pointer"
                                >
                                  재발급
                                </button>
                              )}
                            </div>
                          ) : (
                            "-"
                          )}
                        </td>
                        <td className="py-3 px-2 whitespace-nowrap text-slate-700">
                          강사 {a.teacher_count} · 학생 {a.student_count}
                        </td>
                        <td className="py-3 px-2 whitespace-nowrap text-slate-700">
                          {a.active_7d_students ?? 0}명
                        </td>
                        <td className="py-3 px-2 whitespace-nowrap text-slate-500">
                          {formatDateTime(a.last_active_at)}
                        </td>
                        <td className="py-3 px-2 whitespace-nowrap text-slate-700">
                          {a.book_count ?? 0}권 · {a.ai_calls_this_month ?? 0}회
                        </td>
                        <td className="py-3 px-2 whitespace-nowrap">
                          <button
                            type="button"
                            disabled={busyKey === `ai:${a.id}`}
                            onClick={() => void handleToggleAi(a.id, !a.ai_generation_enabled)}
                            className={`px-2.5 py-1 rounded border font-semibold transition disabled:opacity-50 cursor-pointer ${
                              a.ai_generation_enabled
                                ? "bg-[#0284c7] border-[#0284c7] text-white"
                                : "bg-white border-[#d8ceb8] text-slate-700 hover:bg-[#fbf8f2]"
                            }`}
                          >
                            {a.ai_generation_enabled ? "ON" : "OFF"}
                          </button>
                        </td>
                        <td className="py-3 pl-2 text-right whitespace-nowrap space-x-1.5">
                          {a.id !== "acad_bada" && a.status === "pending" && (
                            <>
                              <button
                                type="button"
                                disabled={busyKey === `st:${a.id}`}
                                onClick={() => void handleAcademyStatus(a.id, "active")}
                                className="px-2.5 py-1 rounded bg-[#0284c7] hover:bg-[#0369a1] text-white font-semibold disabled:opacity-50 cursor-pointer"
                              >
                                승인
                              </button>
                              <button
                                type="button"
                                disabled={busyKey === `st:${a.id}`}
                                onClick={() => void handleAcademyStatus(a.id, "rejected")}
                                className="px-2.5 py-1 rounded border border-danger-200 text-danger-700 hover:bg-danger-50 font-semibold disabled:opacity-50 cursor-pointer"
                              >
                                반려
                              </button>
                            </>
                          )}
                          {a.id !== "acad_bada" && a.status === "active" && (
                            <button
                              type="button"
                              disabled={busyKey === `st:${a.id}`}
                              onClick={() => void handleAcademyStatus(a.id, "suspended")}
                              className="px-2.5 py-1 rounded border border-[#d8ceb8] text-slate-700 hover:bg-[#fbf8f2] font-semibold disabled:opacity-50 cursor-pointer"
                            >
                              정지
                            </button>
                          )}
                          {a.id !== "acad_bada" && a.status === "suspended" && (
                            <button
                              type="button"
                              disabled={busyKey === `st:${a.id}`}
                              onClick={() => void handleAcademyStatus(a.id, "active")}
                              className="px-2.5 py-1 rounded bg-[#0284c7] hover:bg-[#0369a1] text-white font-semibold disabled:opacity-50 cursor-pointer"
                            >
                              재개
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: PERSONAL USERS */}
        {activeTab === "personal" && (
          <div className="space-y-6 max-w-6xl">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#e5dcc9]">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">개인 회원 승인 · 관리</h1>
                <p className="text-xs text-slate-600 mt-1">
                  개인 회원가입 승인 정책 설정 및 가입 회원 상태(승인·정지·삭제)를 관리합니다.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadPersonalUsers()}
                disabled={personalLoading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#e5dcc9] bg-white hover:bg-[#fbf8f2] text-xs font-semibold text-slate-700 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${personalLoading ? "animate-spin" : ""}`} />
                새로고침
              </button>
            </div>

            <div className="bg-white border border-[#e5dcc9] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-sm font-bold text-slate-900">개인 신규 가입 자동 승인</div>
                <div className="text-xs text-slate-600 mt-0.5">
                  OFF 상태에서는 신규 개인 회원이 가입 시 승인 대기 상태로 저장되며 관리자 승인 후 로그인할 수 있습니다.
                </div>
              </div>
              <button
                type="button"
                disabled={busyKey === "auto-approve"}
                onClick={() => void handleToggleAutoApprove()}
                className={`px-4 py-2 rounded-lg border text-xs font-semibold transition disabled:opacity-50 cursor-pointer ${
                  platformSettings.auto_approve_personal
                    ? "bg-[#0284c7] border-[#0284c7] text-white"
                    : "bg-white border-[#d8ceb8] text-slate-800 hover:bg-[#fbf8f2]"
                }`}
              >
                {platformSettings.auto_approve_personal ? "ON (즉시 이용)" : "OFF (수동 승인)"}
              </button>
            </div>

            <section className="bg-white border border-[#e5dcc9] rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { key: "ALL", label: "전체" },
                    { key: "pending", label: "승인 대기" },
                    { key: "active", label: "활성" },
                    { key: "suspended", label: "정지" },
                    { key: "rejected", label: "반려" }
                  ].map((f) => {
                    const count =
                      f.key === "ALL"
                        ? personalUsers.length
                        : personalUsers.filter((u) => u.status === f.key).length;
                    return (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => setPersonalFilter(f.key)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                          personalFilter === f.key
                            ? "bg-[#0284c7] border-[#0284c7] text-white"
                            : "bg-white border-[#e5dcc9] text-slate-700 hover:bg-[#fbf8f2]"
                        }`}
                      >
                        {f.label} ({count})
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={personalSearch}
                  onChange={(e) => setPersonalSearch(e.target.value)}
                  placeholder="이름 · 이메일 검색..."
                  className="px-3 py-1.5 rounded-lg bg-white border border-[#d8ceb8] text-xs w-52 focus:outline-none focus:border-[#0284c7]"
                />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#e5dcc9] text-slate-500">
                      <th className="py-2.5 pr-3 font-semibold">이름</th>
                      <th className="py-2.5 px-2 font-semibold">유형</th>
                      <th className="py-2.5 px-2 font-semibold">이메일</th>
                      <th className="py-2.5 px-2 font-semibold">학년</th>
                      <th className="py-2.5 px-2 font-semibold">레벨</th>
                      <th className="py-2.5 px-2 font-semibold">상태</th>
                      <th className="py-2.5 px-2 font-semibold">최근 접속</th>
                      <th className="py-2.5 px-2 font-semibold">가입일</th>
                      <th className="py-2.5 pl-2 font-semibold text-right">관리</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5dcc9]">
                    {filteredPersonalUsers.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-8 text-center text-slate-500">
                          해당 조건의 개인 회원이 없습니다.
                        </td>
                      </tr>
                    ) : (
                      filteredPersonalUsers.map((u) => (
                        <tr key={u.id} className="hover:bg-[#fbf8f2]">
                          <td className="py-3 pr-3 font-semibold text-slate-900 whitespace-nowrap">
                            {u.name}
                          </td>
                          <td className="py-3 px-2 text-slate-700 whitespace-nowrap">
                            {u.is_family_owner
                              ? `가족 대표 (자녀 ${u.child_count || 0}명)`
                              : "개인"}
                          </td>
                          <td className="py-3 px-2 text-slate-700">{u.email || "-"}</td>
                          <td className="py-3 px-2 text-slate-600 whitespace-nowrap">
                            {u.grade_label || "-"}
                          </td>
                          <td className="py-3 px-2 text-slate-600 whitespace-nowrap">{u.level}</td>
                          <td className="py-3 px-2 text-slate-700 whitespace-nowrap">
                            {USER_STATUS_LABEL[u.status] || u.status}
                          </td>
                          <td className="py-3 px-2 text-slate-500 whitespace-nowrap">
                            {formatDateTime(u.last_login_at)}
                          </td>
                          <td className="py-3 px-2 text-slate-500 whitespace-nowrap">
                            {formatDateTime(u.created_at)}
                          </td>
                          <td className="py-3 pl-2 text-right whitespace-nowrap space-x-1.5">
                            {u.status === "pending" && (
                              <>
                                <button
                                  type="button"
                                  disabled={busyKey === `pu:${u.id}`}
                                  onClick={() => void handlePersonalUserStatus(u, "active")}
                                  className="px-2.5 py-1 rounded bg-[#0284c7] hover:bg-[#0369a1] text-white font-semibold disabled:opacity-50 cursor-pointer"
                                >
                                  승인
                                </button>
                                <button
                                  type="button"
                                  disabled={busyKey === `pu:${u.id}`}
                                  onClick={() => void handlePersonalUserStatus(u, "rejected")}
                                  className="px-2.5 py-1 rounded border border-danger-200 text-danger-700 hover:bg-danger-50 font-semibold disabled:opacity-50 cursor-pointer"
                                >
                                  반려
                                </button>
                              </>
                            )}
                            {u.status === "active" && (
                              <button
                                type="button"
                                disabled={busyKey === `pu:${u.id}`}
                                onClick={() => void handlePersonalUserStatus(u, "suspended")}
                                className="px-2.5 py-1 rounded border border-[#d8ceb8] text-slate-700 hover:bg-[#fbf8f2] font-semibold disabled:opacity-50 cursor-pointer"
                              >
                                정지
                              </button>
                            )}
                            {(u.status === "suspended" || u.status === "rejected") && (
                              <button
                                type="button"
                                disabled={busyKey === `pu:${u.id}`}
                                onClick={() => void handlePersonalUserStatus(u, "active")}
                                className="px-2.5 py-1 rounded bg-[#0284c7] hover:bg-[#0369a1] text-white font-semibold disabled:opacity-50 cursor-pointer"
                              >
                                활성화
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busyKey === `pudel:${u.id}`}
                              onClick={() => void handleDeletePersonalUser(u)}
                              className="px-2.5 py-1 rounded border border-danger-200 text-danger-700 hover:bg-danger-50 font-semibold disabled:opacity-50 cursor-pointer"
                            >
                              삭제
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* TAB 3: ADMIN STUDENT TRANSFER */}
        {activeTab === "transfer" && (
          <div className="space-y-6 max-w-6xl">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#e5dcc9]">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">학생 · 개인 소속 이동</h1>
                <p className="text-xs text-slate-600 mt-1">
                  학원 간 이전, 기존 원생 새 학원 배정, 또는 개인 / 학원 전환을 사유와 함께 처리합니다. 진도와 녹음 기록은 그대로 유지됩니다.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadStudentsDirectory(sourceFilter)}
                disabled={directoryLoading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#e5dcc9] bg-white hover:bg-[#fbf8f2] text-xs font-semibold text-slate-700 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${directoryLoading ? "animate-spin" : ""}`} />
                새로고침
              </button>
            </div>

            <form
              onSubmit={handleTransferStudents}
              className="bg-white border border-[#e5dcc9] rounded-xl p-5 space-y-4"
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    이동 대상 소속
                  </label>
                  <select
                    value={targetAcademyId}
                    onChange={(e) => setTargetAcademyId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-sm focus:outline-none focus:border-[#0284c7]"
                  >
                    <option value="">선택하세요</option>
                    <option value="personal">개인 회원 (소속 해제)</option>
                    {activeAcademies.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.join_code || "-"})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    이동 사유 (감사 로그 기록, 필수)
                  </label>
                  <input
                    type="text"
                    value={transferReason}
                    onChange={(e) => setTransferReason(e.target.value)}
                    placeholder="예: 바다영어 본원 신규 학원 이관"
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-sm focus:outline-none focus:border-[#0284c7]"
                  />
                </div>
                <div>
                  <button
                    type="submit"
                    disabled={transferring || selectedStudentIds.length === 0}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {transferring
                      ? "이동 중..."
                      : `선택 학생 소속 이동 (${selectedStudentIds.length}명)`}
                  </button>
                </div>
              </div>
              {transferResultMsg && (
                <p className="text-xs font-semibold text-[#0284c7]">{transferResultMsg}</p>
              )}
            </form>

            <section className="bg-white border border-[#e5dcc9] rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-semibold text-slate-700">현재 소속 필터</label>
                  <select
                    value={sourceFilter}
                    onChange={(e) => {
                      const next = e.target.value;
                      setSourceFilter(next);
                      void loadStudentsDirectory(next);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white border border-[#d8ceb8] text-xs font-semibold focus:outline-none focus:border-[#0284c7]"
                  >
                    <option value="ALL">전체 소속</option>
                    <option value="personal">개인 회원</option>
                    {academies.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  value={transferSearch}
                  onChange={(e) => setTransferSearch(e.target.value)}
                  placeholder="이름 · 이메일 · ID 검색..."
                  className="px-3 py-1.5 rounded-lg bg-white border border-[#d8ceb8] text-xs w-52 focus:outline-none focus:border-[#0284c7]"
                />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#e5dcc9] text-slate-500">
                      <th className="py-2.5 pr-2 w-8">
                        <input
                          type="checkbox"
                          checked={allFilteredSelected}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedStudentIds(filteredDirectory.map((s) => s.id));
                            } else {
                              setSelectedStudentIds([]);
                            }
                          }}
                        />
                      </th>
                      <th className="py-2.5 px-2 font-semibold">이름</th>
                      <th className="py-2.5 px-2 font-semibold">현재 소속</th>
                      <th className="py-2.5 px-2 font-semibold">학년</th>
                      <th className="py-2.5 px-2 font-semibold">이메일</th>
                      <th className="py-2.5 px-2 font-semibold">로그인 ID</th>
                      <th className="py-2.5 pl-2 font-semibold">최근 접속</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5dcc9]">
                    {filteredDirectory.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-500">
                          표시할 회원이 없습니다.
                        </td>
                      </tr>
                    ) : (
                      filteredDirectory.map((s) => {
                        const checked = selectedStudentIds.includes(s.id);
                        return (
                          <tr key={s.id} className="hover:bg-[#fbf8f2]">
                            <td className="py-2.5 pr-2">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedStudentIds((prev) =>
                                      prev.includes(s.id) ? prev : [...prev, s.id]
                                    );
                                  } else {
                                    setSelectedStudentIds((prev) => prev.filter((x) => x !== s.id));
                                  }
                                }}
                              />
                            </td>
                            <td className="py-2.5 px-2 font-semibold text-slate-900 whitespace-nowrap">
                              {s.name}
                            </td>
                            <td className="py-2.5 px-2 text-slate-700 whitespace-nowrap">
                              {s.account_type === "personal"
                                ? "개인 회원"
                                : s.academy_name || s.academy_id || "학원"}
                            </td>
                            <td className="py-2.5 px-2 text-slate-600 whitespace-nowrap">
                              {s.grade_label || "-"}
                            </td>
                            <td className="py-2.5 px-2 text-slate-600">{s.email || "-"}</td>
                            <td className="py-2.5 px-2 font-mono text-slate-600">
                              {s.login_id || "-"}
                            </td>
                            <td className="py-2.5 pl-2 text-slate-500 whitespace-nowrap">
                              {formatDateTime(s.last_login_at)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* TAB 4: MASTER CONTENT */}
        {activeTab === "content" && (
          <div className="space-y-6 max-w-6xl">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#e5dcc9]">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">마스터 콘텐츠 관리</h1>
                <p className="text-xs text-slate-600 mt-1">
                  플랫폼 기본 원서·시즌송 편집 및 콘텐츠별 공개 범위(비공개 · 학원 공개 · 전체 공개)를 설정합니다.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {[
                  { id: "books" as const, label: "원서 교재" },
                  { id: "songs" as const, label: "시즌송" },
                  { id: "vocab" as const, label: "어휘 공개" }
                ].map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setContentSubTab(sub.id)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                      contentSubTab === sub.id
                        ? "bg-[#0284c7] border-[#0284c7] text-white"
                        : "bg-white border-[#e5dcc9] text-slate-700 hover:bg-[#fbf8f2]"
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>
            </div>

            {contentSubTab === "books" && (
              <TeacherBooksTab
                books={books}
                loggedTeacher={loggedTeacher}
                canUseAi={true}
                onDataUpdated={onDataUpdated}
              />
            )}

            {contentSubTab === "songs" && (
              <TeacherSongsTab
                users={[]}
                seasonalSongs={seasonalSongs}
                loggedTeacher={loggedTeacher}
                canUseAi={true}
                onSelectStudent={() => {}}
                onChangeTab={() => {}}
                onDataUpdated={onDataUpdated}
              />
            )}

            {contentSubTab === "vocab" && (
              <section className="bg-white border border-[#e5dcc9] rounded-xl p-5 space-y-4 max-w-3xl">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">영단어 과정 공개 범위</h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    비공개는 마스터 소유만 접근, 학원 공개는 승인된 전체 학원(및 해당 학원 코드 /vocab-check)에 공개, 전체 공개는 개인 회원과 비로그인 /vocab-check에도 공개됩니다.
                  </p>
                </div>
                <div className="divide-y divide-[#e5dcc9] border-t border-[#e5dcc9]">
                  {VOCAB_TIER_LABELS.map((item) => {
                    const curVis = vocabVisibility[item.key] || "academy_only";
                    return (
                      <div key={item.key} className="py-3 flex items-center justify-between gap-3">
                        <span className="text-sm font-semibold text-slate-800">{item.label}</span>
                        <select
                          value={curVis}
                          disabled={busyKey === `vis:${item.key}`}
                          onChange={(e) =>
                            void handleVocabVisibilityChange(
                              item.key,
                              e.target.value as ContentVisibility
                            )
                          }
                          className="px-3 py-1.5 rounded-lg bg-white border border-[#d8ceb8] text-xs font-semibold text-slate-800 disabled:opacity-50 focus:outline-none focus:border-[#0284c7]"
                        >
                          <option value="academy_only">비공개</option>
                          <option value="all_academies">학원 공개</option>
                          <option value="public">전체 공개</option>
                        </select>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}

        {/* TAB 5: PASSWORD RESET & SELF ACCOUNT */}
        {activeTab === "account" && (
          <div className="space-y-6 max-w-4xl">
            <div className="pb-4 border-b border-[#e5dcc9]">
              <h1 className="text-2xl font-bold text-slate-900">비밀번호 초기화 · 관리자 계정</h1>
            </div>

            <section className="bg-white border border-[#e5dcc9] rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-slate-900">회원 임시 비밀번호 발급</h2>
              <form onSubmit={handleResetPassword} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">계정 구분</label>
                  <select
                    value={resetType}
                    onChange={(e) => setResetType(e.target.value === "student" ? "student" : "teacher")}
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-sm"
                  >
                    <option value="teacher">원장 / 강사</option>
                    <option value="student">개인 회원 / 학생</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">이메일</label>
                  <input
                    type="email"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">임시 비밀번호</label>
                  <input
                    type="text"
                    value={resetPassword}
                    onChange={(e) => setResetPassword(e.target.value)}
                    placeholder="6자 이상"
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={resetting}
                  className="py-2.5 px-4 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {resetting ? "처리 중..." : "초기화"}
                </button>
              </form>
              {resetErr && <p className="text-xs font-medium text-danger-600">{resetErr}</p>}
              {resetMsg && <p className="text-xs font-medium text-success-700">{resetMsg}</p>}
            </section>

            <section className="bg-white border border-[#e5dcc9] rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-slate-900">플랫폼 관리자 본인 계정 정보 수정</h2>
              <form onSubmit={handleSaveSelfAccount} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">성함</label>
                  <input
                    type="text"
                    value={selfName}
                    onChange={(e) => setSelfName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">직함</label>
                  <input
                    type="text"
                    value={selfTitle}
                    onChange={(e) => setSelfTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">로그인 이메일</label>
                  <input
                    type="email"
                    value={selfEmail}
                    onChange={(e) => setSelfEmail(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">새 비밀번호</label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={selfNewPw}
                    onChange={(e) => setSelfNewPw(e.target.value)}
                    placeholder="변경 시 입력"
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#d8ceb8] text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={selfSaving}
                  className="py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {selfSaving ? "저장 중..." : "계정 저장"}
                </button>
              </form>
              {selfMsg && <p className="text-xs font-semibold text-[#0284c7]">{selfMsg}</p>}
            </section>
          </div>
        )}

        {/* TAB 3-B: HQ PRINT & BINDING ORDERS */}
        {activeTab === "orders" && (
          <div className="space-y-6 max-w-6xl">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#e5dcc9]">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">본원 제본 · 택배 주문 관리</h1>
                <p className="text-xs text-slate-600 mt-1">
                  학원·가족·개인 회원이 신청한 맞춤 통합 학습지 제본 내역을 확인하고 제작 및 송장 번호를 관리합니다.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadPrintOrders(ordersFilter)}
                disabled={ordersLoading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#e5dcc9] bg-white hover:bg-[#fbf8f2] text-xs font-semibold text-slate-700 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${ordersLoading ? "animate-spin" : ""}`} />
                새로고침
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "ALL", label: "전체" },
                  { id: "requested", label: `신청 접수 (${orderStatusCounts.requested || 0})` },
                  { id: "producing", label: `제작 중 (${orderStatusCounts.producing || 0})` },
                  { id: "shipped", label: `발송 완료 (${orderStatusCounts.shipped || 0})` },
                  { id: "completed", label: `수령 완료 (${orderStatusCounts.completed || 0})` },
                  { id: "cancelled", label: `취소 (${orderStatusCounts.cancelled || 0})` }
                ]
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setOrdersFilter(f.id);
                    void loadPrintOrders(f.id);
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                    ordersFilter === f.id
                      ? "bg-[#0284c7] text-white border-[#0284c7]"
                      : "bg-white text-slate-700 border-[#e5dcc9] hover:bg-[#fbf8f2]"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {printOrders.length === 0 ? (
              <div className="bg-white border border-[#e5dcc9] rounded-xl p-8 text-center text-xs text-slate-500">
                해당 조건의 제본·택배 주문이 없습니다.
              </div>
            ) : (
              <div className="space-y-4">
                {printOrders.map((ord) => {
                  const stMeta = ORDER_STATUS_META[ord.status] || ORDER_STATUS_META.requested;
                  const draft = orderDrafts[ord.id] || {
                    status: ord.status,
                    trackingCarrier: ord.tracking_carrier || "",
                    trackingNumber: ord.tracking_number || "",
                    adminNote: ord.admin_note || ""
                  };
                  const cfg = ord.bundle_config || {};
                  const specParts: string[] = [];
                  if (cfg.includeBook) specParts.push(`원서: ${cfg.bookTitle || cfg.bookId || "-"}`);
                  if (cfg.includeVocab) specParts.push(`어휘: ${cfg.vocabTier || ""} (${(cfg.vocabUnitKeys || []).join(",")})`);
                  if (cfg.includeAlphabet) specParts.push(`알파벳: ${(cfg.alphabetLetters || []).join(",")}`);
                  if (cfg.includePhonics) specParts.push(`파닉스 Step ${cfg.phonicsStep || 1}`);
                  if (cfg.includeGrammar) specParts.push(`문법 Stage ${cfg.grammarStage || 1}`);

                  return (
                    <section
                      key={ord.id}
                      className="bg-white border border-[#e5dcc9] rounded-xl p-5 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-slate-900">
                              {ord.order_code}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full border text-[11px] font-bold ${stMeta.cls}`}
                            >
                              {stMeta.label}
                            </span>
                            <span className="text-xs text-slate-500">
                              접수: {formatDateTime(ord.created_at)}
                            </span>
                          </div>
                          <div className="text-sm font-bold text-slate-900">
                            {ord.bundle_title}
                          </div>
                          <div className="text-xs text-slate-600">
                            신청: <strong>{ord.academy_name || ord.requester_name}</strong> ({ord.requester_name}
                            {ord.requester_email ? ` · ${ord.requester_email}` : ""}) · 학생:{" "}
                            <strong>{ord.student_name}</strong>
                          </div>
                          <div className="text-xs text-slate-700">
                            사양: {ord.period_days}일 ·{" "}
                            {ord.layout_mode === "booklet_a5" ? "A5 소책자" : "A4"} ·{" "}
                            {ORDER_BINDING_LABEL[ord.binding_type] || ord.binding_type} ·{" "}
                            <strong>{ord.copies}권</strong> ({ord.estimated_pages}쪽)
                            {specParts.length > 0 ? ` — ${specParts.join(" / ")}` : ""}
                          </div>
                          <div className="text-xs text-slate-600">
                            배송지: {ord.recipient_name} ({ord.recipient_phone}) ·{" "}
                            {ord.postal_code ? `[${ord.postal_code}] ` : ""}
                            {ord.address_line1} {ord.address_line2 || ""}
                            {ord.delivery_memo ? ` · 메모: ${ord.delivery_memo}` : ""}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handlePrintOrderSlip(ord)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#e5dcc9] bg-[#fbf8f2] hover:bg-[#f2ece1] text-xs font-semibold text-slate-800 cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          제작 사양서
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-3 border-t border-[#e5dcc9] items-end text-xs">
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">상태</label>
                          <select
                            value={draft.status}
                            onChange={(e) =>
                              setOrderDrafts((prev) => ({
                                ...prev,
                                [ord.id]: { ...draft, status: e.target.value as PrintOrderStatus }
                              }))
                            }
                            className="w-full px-2.5 py-2 rounded-lg border border-[#d8ceb8] bg-white font-semibold"
                          >
                            <option value="requested">신청 접수</option>
                            <option value="producing">제작 중</option>
                            <option value="shipped">발송 완료</option>
                            <option value="completed">수령 완료</option>
                            <option value="cancelled">취소됨</option>
                          </select>
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">택배사</label>
                          <input
                            type="text"
                            maxLength={40}
                            value={draft.trackingCarrier}
                            onChange={(e) =>
                              setOrderDrafts((prev) => ({
                                ...prev,
                                [ord.id]: { ...draft, trackingCarrier: e.target.value }
                              }))
                            }
                            placeholder="예: CJ대한통운"
                            className="w-full px-2.5 py-2 rounded-lg border border-[#d8ceb8] bg-white"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">송장번호</label>
                          <input
                            type="text"
                            maxLength={60}
                            value={draft.trackingNumber}
                            onChange={(e) =>
                              setOrderDrafts((prev) => ({
                                ...prev,
                                [ord.id]: { ...draft, trackingNumber: e.target.value }
                              }))
                            }
                            placeholder="운송장 번호"
                            className="w-full px-2.5 py-2 rounded-lg border border-[#d8ceb8] bg-white"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">안내 메모</label>
                          <input
                            type="text"
                            maxLength={200}
                            value={draft.adminNote}
                            onChange={(e) =>
                              setOrderDrafts((prev) => ({
                                ...prev,
                                [ord.id]: { ...draft, adminNote: e.target.value }
                              }))
                            }
                            placeholder="발송 일정 등 안내"
                            className="w-full px-2.5 py-2 rounded-lg border border-[#d8ceb8] bg-white"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={savingOrderId === ord.id}
                          onClick={() => void handleSaveOrderStatus(ord)}
                          className="py-2 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold disabled:opacity-50 cursor-pointer"
                        >
                          {savingOrderId === ord.id ? "저장 중..." : "상태 저장"}
                        </button>
                      </div>
                    </section>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB: QA PREVIEW MODE */}
        {activeTab === "qa" && (
          <div className="space-y-6 max-w-4xl">
            <div className="pb-4 border-b border-[#e5dcc9] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">기능 테스트 (체험 모드)</h1>
                <p className="text-xs text-slate-600 mt-1">
                  실제 학원·원생 데이터에 영향을 주지 않는 전용 체험 계정으로 학생·학부모·선생님 화면을 바로 테스트합니다.
                </p>
              </div>
              <button
                type="button"
                disabled={busyKey === "qa:reset"}
                onClick={async () => {
                  setBusyKey("qa:reset");
                  setErrMsg("");
                  setMsg("");
                  try {
                    const res = await fetch("/api/admin/qa/reset", { method: "POST" });
                    const data = await res.json();
                    if (!res.ok || !data.ok) {
                      setErrMsg(data.error || "체험 데이터 초기화에 실패했습니다.");
                      return;
                    }
                    setMsg("체험 계정 학습 데이터를 모두 초기화했습니다.");
                  } finally {
                    setBusyKey(null);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white border border-[#e5dcc9] hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                체험 데이터 초기화
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {([
                {
                  key: "student_phonics" as QaRoleKey,
                  title: "학생 체험 · 유치",
                  desc: "파닉스 Step 1~4, 사이트워드 315, 알파벳 A–Z, 생활 기초 영어"
                },
                {
                  key: "student_elem" as QaRoleKey,
                  title: "학생 체험 · 초등",
                  desc: "원서 읽기, 영단어, 문장·문법 Stage 1, 생활 기초 영어 10단원"
                },
                {
                  key: "family" as QaRoleKey,
                  title: "학부모 체험 · 가족",
                  desc: "자녀 프로필 선택 및 부모 관리 콘솔 (부모 잠금 PIN: 1234)"
                },
                {
                  key: "teacher" as QaRoleKey,
                  title: "선생님 체험 · 원장",
                  desc: "QA 체험 학원 원생 관리, 학습지 출력, 리포트 및 녹음 점검"
                }
              ]).map((card) => (
                <div
                  key={card.key}
                  className="bg-white border border-[#e5dcc9] rounded-2xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <h2 className="text-base font-bold text-slate-900">{card.title}</h2>
                    <p className="text-xs text-slate-600 leading-relaxed">{card.desc}</p>
                  </div>
                  <button
                    type="button"
                    disabled={!onStartQaPreview || busyKey === `qa:${card.key}`}
                    onClick={async () => {
                      if (!onStartQaPreview) return;
                      setBusyKey(`qa:${card.key}`);
                      try {
                        await onStartQaPreview(card.key);
                      } finally {
                        setBusyKey(null);
                      }
                    }}
                    className="w-full py-2.5 rounded-xl bg-[#0284c7] hover:bg-sky-700 text-white text-sm font-bold cursor-pointer"
                  >
                    이 화면으로 들어가기
                  </button>
                </div>
              ))}
            </div>

            <div className="text-xs text-slate-500 leading-relaxed bg-[#fbf8f2] border border-[#e5dcc9] rounded-xl p-4">
              화면 상단의 검은색 테스트 바에서 역할 전환, 파닉스/사이트워드/생활영어 상태 점프, 관리자 콘솔 복귀를 언제든 할 수 있습니다.
            </div>
          </div>
        )}

        {/* TAB 6: AUDIT LOGS */}
        {activeTab === "audit" && (
          <div className="space-y-6 max-w-6xl">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#e5dcc9]">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">관리자 감사 로그</h1>
                <p className="text-xs text-slate-600 mt-1">
                  승인 · 정지 · 소속 이동 · 공개 설정 변경 · 비밀번호 초기화 이력을 최신순으로 확인합니다.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadAuditLogs()}
                disabled={auditLoading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#e5dcc9] bg-white hover:bg-[#fbf8f2] text-xs font-semibold text-slate-700 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${auditLoading ? "animate-spin" : ""}`} />
                새로고침
              </button>
            </div>

            <section className="bg-white border border-[#e5dcc9] rounded-xl p-5">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#e5dcc9] text-slate-500">
                      <th className="py-2.5 pr-3 font-semibold">일시</th>
                      <th className="py-2.5 px-2 font-semibold">수행자</th>
                      <th className="py-2.5 px-2 font-semibold">작업</th>
                      <th className="py-2.5 px-2 font-semibold">대상</th>
                      <th className="py-2.5 pl-2 font-semibold">상세 · 사유</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5dcc9]">
                    {auditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500">
                          기록된 감사 로그가 없습니다.
                        </td>
                      </tr>
                    ) : (
                      auditLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-[#fbf8f2]">
                          <td className="py-2.5 pr-3 whitespace-nowrap text-slate-500">
                            {formatDateTime(log.created_at)}
                          </td>
                          <td className="py-2.5 px-2 text-slate-800 whitespace-nowrap">
                            {log.actor_name || "-"}
                            {log.actor_email ? ` (${log.actor_email})` : ""}
                          </td>
                          <td className="py-2.5 px-2 font-semibold text-slate-900 whitespace-nowrap">
                            {AUDIT_ACTION_LABEL[log.action] || log.action}
                          </td>
                          <td className="py-2.5 px-2 font-mono text-slate-600 whitespace-nowrap">
                            {[log.target_type, log.target_id].filter(Boolean).join(" · ") || "-"}
                          </td>
                          <td className="py-2.5 pl-2 text-slate-700">{log.detail || "-"}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
};
