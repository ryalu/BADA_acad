import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, Compass, Lock, LogOut, Settings, Users } from "lucide-react";
import type {
  Academy,
  AcademyJoinRequest,
  AdminImpersonationState,
  Book,
  FamilyProfileSummary,
  FamilySessionInfo,
  PendingJoinRequest,
  PhonicsCurriculumTier,
  PlatformSettings,
  QaJumpPreset,
  QaRoleKey,
  SeasonalSong,
  StudentUser,
  TeacherAccount,
  VocabVisibilityMap
} from "./types";
import { getStudentCurrentWeek } from "./utils/bookHelpers";
import { clearAuthToken } from "./utils/auth";
import { isPhonicsDecodableBookId } from "./data/phonicsKindergarten";
import { EntryPortal } from "./components/EntryPortal";
import { LandingPage } from "./components/LandingPage";
import { AdminConsole, type AdminTab } from "./components/AdminConsole";
import { QaPreviewBar } from "./components/admin/QaPreviewBar";
import { FamilyProfilePicker } from "./components/FamilyProfilePicker";
import { FamilyDashboard } from "./components/FamilyDashboard";
import { StudentHome } from "./components/StudentHome";
import { StudentSettingsView } from "./components/StudentSettingsView";
import { StorybookReader } from "./components/StorybookReader";
import { FlashcardDeck } from "./components/FlashcardDeck";
import { SpeakingStage } from "./components/SpeakingStage";
import { CurriculumPlayground } from "./components/CurriculumPlayground";
import { VocabStudio } from "./components/vocab/VocabStudio";
import { VocabGradingPage } from "./components/vocab/VocabGradingPage";
import { PublicReportPage } from "./components/PublicReportPage";
import { SeasonalSongStudio } from "./components/song/SeasonalSongStudio";
import { AlphabetStudio } from "./components/alphabet/AlphabetStudio";
import { LifeBasicsStudio } from "./components/lifeBasics/LifeBasicsStudio";
import { LifeBasicsKitAudioPage } from "./components/lifeBasics/LifeBasicsKitAudioPage";
import { TreasureBookshelf } from "./components/TreasureBookshelf";
import { TeacherDashboard, type TeacherTab } from "./components/TeacherDashboard";
import { TeacherWorksheetsTab } from "./components/teacher/TeacherWorksheetsTab";
import { OceanBackdrop } from "./components/OceanBackdrop";

const STORAGE_ACTIVE_STUDENT_KEY = "bada_active_student_id";
const STORAGE_ACTIVE_TEACHER_KEY = "bada_active_teacher_id";
const STORAGE_CURR_SUBVIEW_KEY = "bada_curr_subview";

type CurrSubview =
  | "hub"
  | "phonics"
  | "classcard"
  | "upper"
  | "kindergarten_phonics"
  | "kindergarten_phonics_test";

const VALID_CURR_SUBVIEWS: CurrSubview[] = [
  "hub",
  "phonics",
  "classcard",
  "upper",
  "kindergarten_phonics",
  "kindergarten_phonics_test"
];

function readPersistedValue(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key) || window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writePersistedValue(key: string, value: string | null) {
  try {
    if (value) {
      window.sessionStorage.setItem(key, value);
      window.localStorage.setItem(key, value);
    } else {
      window.sessionStorage.removeItem(key);
      window.localStorage.removeItem(key);
    }
  } catch {
    // ignore storage quota / private mode errors
  }
}

export default function App() {
  const [authActorType, setAuthActorType] = useState<"student" | "teacher" | null>(null);
  const [academy, setAcademy] = useState<Academy | null>(null);
  const [joinRequests, setJoinRequests] = useState<AcademyJoinRequest[]>([]);
  const [pendingJoinRequest, setPendingJoinRequest] = useState<PendingJoinRequest | null>(null);
  const [family, setFamily] = useState<FamilySessionInfo | null>(null);
  const [familyProfiles, setFamilyProfiles] = useState<FamilyProfileSummary[]>([]);
  const [impersonation, setImpersonation] = useState<AdminImpersonationState | null>(null);
  const [qaNonce, setQaNonce] = useState(0);

  const [users, setUsers] = useState<StudentUser[]>([]);
  const [teachers, setTeachers] = useState<TeacherAccount[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [phonicsCurriculum, setPhonicsCurriculum] = useState<PhonicsCurriculumTier[]>([]);
  const [seasonalSongs, setSeasonalSongs] = useState<SeasonalSong[]>([]);
  const [selectedSongId, setSelectedSongId] = useState<string>("");
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [loggedTeacher, setLoggedTeacher] = useState<TeacherAccount | null>(null);
  const [adminVocabVisibility, setAdminVocabVisibility] = useState<
    VocabVisibilityMap | undefined
  >(undefined);
  const [adminPlatformSettings, setAdminPlatformSettings] = useState<
    PlatformSettings | undefined
  >(undefined);
  const [route, setRoute] = useState<string>(() => window.location.pathname || "/");
  const [portalPreset, setPortalPreset] = useState<{
    view?: "login" | "register" | "academy_apply";
    loginTab?: "email" | "student_pin";
  }>({});
  const [currentWeek, setCurrentWeek] = useState<1 | 2 | 3 | 4>(1);
  const [learnStep, setLearnStep] = useState<1 | 2 | 3>(1);
  const [currSubview, setCurrSubview] = useState<CurrSubview>(() => {
    const saved = readPersistedValue(STORAGE_CURR_SUBVIEW_KEY);
    return saved && (VALID_CURR_SUBVIEWS as string[]).includes(saved)
      ? (saved as CurrSubview)
      : "hub";
  });

  React.useEffect(() => {
    writePersistedValue(STORAGE_CURR_SUBVIEW_KEY, currSubview);
  }, [currSubview]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState(false);
  const bootstrapStartedRef = useRef(false);

  const isVocabGradingRoute = route === "/vocab-check" || route.startsWith("/vocab-check/");
  const lifeKitMatch = route.match(/^\/life-kit(?:\/(\d{1,2}))?\/?$/);
  const isLifeKitRoute = Boolean(lifeKitMatch);
  const lifeKitMonth =
    lifeKitMatch && lifeKitMatch[1]
      ? Math.min(12, Math.max(1, Number(lifeKitMatch[1]) || 1))
      : 1;
  const publicReportMatch = route.match(/^\/r\/([A-Za-z0-9_-]{8,48})\/?$/);
  const publicReportToken = publicReportMatch ? publicReportMatch[1] : null;
  const isPublicReportRoute = Boolean(publicReportToken);

  const navigate = (path: string, replace = false) => {
    const clean = path || "/";
    if (window.location.pathname !== clean) {
      if (replace) {
        window.history.replaceState({}, "", clean);
      } else {
        window.history.pushState({}, "", clean);
      }
    }
    setRoute(clean);
  };

  const resetAuthState = () => {
    setAuthActorType(null);
    setAcademy(null);
    setJoinRequests([]);
    setPendingJoinRequest(null);
    setFamily(null);
    setFamilyProfiles([]);
    setImpersonation(null);
    setLoggedTeacher(null);
    setAdminVocabVisibility(undefined);
    setAdminPlatformSettings(undefined);
    setUsers([]);
    setTeachers([]);
    setBooks([]);
    setSeasonalSongs([]);
    setSelectedUserId("");
  };

  const loadBootstrap = async (fromLogin = false): Promise<string | null> => {
    setApiError(false);
    try {
      const res = await fetch("/api/bootstrap");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      if (!data.authenticated) {
        clearAuthToken();
        resetAuthState();
        return null;
      }

      const actorType = data.actorType === "teacher" ? "teacher" : "student";
      setAuthActorType(actorType);
      setAcademy(data.academy || null);
      setJoinRequests(Array.isArray(data.joinRequests) ? data.joinRequests : []);
      setPendingJoinRequest(data.pendingJoinRequest || null);
      setFamily(data.family || null);
      setFamilyProfiles(Array.isArray(data.familyProfiles) ? data.familyProfiles : []);
      setImpersonation(data.impersonation || null);
      setAdminVocabVisibility(data.vocabVisibility || undefined);
      setAdminPlatformSettings(data.platformSettings || undefined);

      const loadedUsers: StudentUser[] = Array.isArray(data.users) ? data.users : [];
      const loadedTeachers: TeacherAccount[] = Array.isArray(data.teachers) ? data.teachers : [];
      setUsers(loadedUsers);
      setTeachers(loadedTeachers);
      setBooks(Array.isArray(data.books) ? data.books : []);
      setPhonicsCurriculum(Array.isArray(data.phonicsCurriculum) ? data.phonicsCurriculum : []);
      setSeasonalSongs(Array.isArray(data.seasonalSongs) ? data.seasonalSongs : []);

      if (actorType === "teacher") {
        const activeTeacher: TeacherAccount | null = data.loggedTeacher || loadedTeachers[0] || null;
        setLoggedTeacher(activeTeacher);
        if (activeTeacher) {
          writePersistedValue(STORAGE_ACTIVE_TEACHER_KEY, activeTeacher.id);
        }
        const savedStudentId = readPersistedValue(STORAGE_ACTIVE_STUDENT_KEY);
        const targetStudent =
          loadedUsers.find((u) => u.id === savedStudentId) || loadedUsers[0] || null;
        setSelectedUserId(targetStudent?.id || "");
        if (targetStudent) {
          writePersistedValue(STORAGE_ACTIVE_STUDENT_KEY, targetStudent.id);
          setCurrentWeek(getStudentCurrentWeek(targetStudent));
        }
        return activeTeacher?.is_super_admin ? "/admin" : "/teacher";
      }

      setLoggedTeacher(null);
      const stu: StudentUser | null = data.currentUser || loadedUsers[0] || null;
      if (stu) {
        setSelectedUserId(stu.id);
        writePersistedValue(STORAGE_ACTIVE_STUDENT_KEY, stu.id);
        setCurrentWeek(getStudentCurrentWeek(stu));
      } else {
        setSelectedUserId("");
      }
      if (fromLogin && data.family?.isOwnerSession) {
        return "/family/profiles";
      }
      return "/student";
    } catch {
      setApiError(true);
      return null;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isVocabGradingRoute && !isPublicReportRoute && !isLifeKitRoute && !bootstrapStartedRef.current) {
      bootstrapStartedRef.current = true;
      void loadBootstrap();
    }
  }, [isVocabGradingRoute, isPublicReportRoute, isLifeKitRoute]);

  useEffect(() => {
    const onPopState = () => {
      setRoute(window.location.pathname || "/");
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Enforce clean URL matching authenticated role (never expose stale /student, /teacher, or /admin routes)
  useEffect(() => {
    if (loading || isVocabGradingRoute || isPublicReportRoute || isLifeKitRoute) return;
    if (!authActorType) {
      if (route !== "/" && route !== "/login") {
        navigate("/", true);
      }
      return;
    }
    if (authActorType === "teacher") {
      if (loggedTeacher?.is_super_admin) {
        if (!route.startsWith("/admin")) {
          navigate("/admin", true);
        }
      } else if (!route.startsWith("/teacher")) {
        navigate("/teacher", true);
      }
      return;
    }
    if (authActorType === "student") {
      if (route.startsWith("/family")) {
        if (!family?.isOwnerSession) {
          navigate("/student", true);
        }
        return;
      }
      if (!route.startsWith("/student")) {
        navigate(family?.isOwnerSession ? "/family/profiles" : "/student", true);
      }
    }
  }, [loading, isVocabGradingRoute, isPublicReportRoute, isLifeKitRoute, authActorType, loggedTeacher?.is_super_admin, family?.isOwnerSession, route]);

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // ignore network hiccup on logout
    }
    clearAuthToken();
    writePersistedValue(STORAGE_ACTIVE_STUDENT_KEY, null);
    writePersistedValue(STORAGE_ACTIVE_TEACHER_KEY, null);
    writePersistedValue(STORAGE_CURR_SUBVIEW_KEY, null);
    setCurrSubview("hub");
    resetAuthState();
    navigate("/", true);
  };

  const currentUser = users.find((u) => u.id === selectedUserId) || users[0];
  const currentBook = currentUser?.current_book_id
    ? books.find((b) => b.id === currentUser.current_book_id)
    : undefined;

  const handleSelectStudent = (userId: string) => {
    setSelectedUserId(userId);
    writePersistedValue(STORAGE_ACTIVE_STUDENT_KEY, userId);
    const found = users.find((u) => u.id === userId);
    if (found) {
      setCurrentWeek(getStudentCurrentWeek(found));
    }
  };

  const handleCompleteWeek = async () => {
    if (!currentUser) return;
    const wk = currentWeek;
    const curProg = Number(currentUser[`progress_w${wk}` as keyof StudentUser] || 0);
    let nextProg = curProg;

    try {
      const res = await fetch("/api/users/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: currentUser.id, week: wk, enforceDailyLimit: true })
      });
      if (res.ok) {
        const data = await res.json();
        if (typeof data.progress === "number") nextProg = data.progress;
        if (data.user) {
          setUsers((prev) => prev.map((u) => (u.id === data.user.id ? data.user : u)));
        }
      }
    } catch {
      // ignore offline
    }

    const nextWk = (nextProg >= 100 && wk < 4 ? wk + 1 : wk) as 1 | 2 | 3 | 4;
    setCurrentWeek(nextWk);
    navigate("/student");
  };

  const handleCompleteAgeTrack = async () => {
    if (!currentUser) return;
    try {
      const res = await fetch("/api/users/age-track-complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: currentUser.id })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.user) {
          setUsers((prev) => prev.map((u) => (u.id === data.user.id ? data.user : u)));
        }
      }
    } catch {
      // ignore offline
    }
    navigate("/student");
  };

  // 0. Isolated Offline Vocab Test Audio Grading Page (/vocab-check) — no login, no student/book access
  if (isVocabGradingRoute) {
    return (
      <>
        <OceanBackdrop />
        <VocabGradingPage />
      </>
    );
  }

  // 0-C. Public 12-Month Life Basics Wall Calendar QR Audio Page (/life-kit/:month)
  if (isLifeKitRoute) {
    return (
      <>
        <OceanBackdrop />
        <LifeBasicsKitAudioPage
          initialMonth={lifeKitMonth}
          onNavigateMonth={(m) => navigate(`/life-kit/${m}`)}
        />
      </>
    );
  }

  // 0-B. Public Parent Mobile Learning Report (/r/:token) — token-scoped read-only view
  if (publicReportToken) {
    return <PublicReportPage token={publicReportToken} />;
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#fdfaf2] flex flex-col items-center justify-center gap-3 px-4">
        <img
          src="/assets/popo-3d.jpg"
          alt="BADA English"
          className="w-12 h-12 rounded-full object-cover border border-[#e5dcc9]"
        />
        <p className="text-sm font-semibold text-slate-700">불러오는 중입니다...</p>
      </div>
    );
  }

  if (apiError && !authActorType) {
    return (
      <div className="min-h-screen bg-[#fdfaf2] flex items-center justify-center px-4">
        <div className="max-w-sm w-full bg-white border border-[#e5dcc9] rounded-xl p-6 text-center space-y-3">
          <h2 className="text-base font-bold text-slate-900">서버에 연결할 수 없습니다</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            잠시 후 다시 시도해 주세요.
          </p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void loadBootstrap();
            }}
            className="px-5 py-2.5 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-sm font-semibold cursor-pointer"
          >
            다시 연결하기
          </button>
        </div>
      </div>
    );
  }

  // 1. Landing Page & Entry Portal (Unauthenticated)
  if (!authActorType) {
    if (route === "/login") {
      return (
        <EntryPortal
          initialView={portalPreset.view}
          initialLoginTab={portalPreset.loginTab}
          onBackToLanding={() => navigate("/")}
          onAuthSuccess={async ({ actorType, isSuperAdmin }) => {
            setLoading(true);
            const landingPath = await loadBootstrap(true);
            navigate(
              landingPath ||
                (actorType === "teacher" ? (isSuperAdmin ? "/admin" : "/teacher") : "/student"),
              true
            );
          }}
          onOpenVocabGrading={() => navigate("/vocab-check")}
        />
      );
    }

    return (
      <LandingPage
        onStartLogin={(view = "login", loginTab = "email") => {
          setPortalPreset({ view, loginTab });
          navigate("/login");
          window.scrollTo({ top: 0 });
        }}
        onOpenVocabGrading={() => navigate("/vocab-check")}
      />
    );
  }

  const handleStartQaPreview = async (roleKey: QaRoleKey) => {
    const res = await fetch("/api/admin/qa/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ roleKey })
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      window.alert(data.error || "체험 모드로 전환하지 못했습니다.");
      return;
    }
    setQaNonce((n) => n + 1);
    await loadBootstrap(false);
    navigate(data.targetPath || "/student", true);
  };

  const handleStopQaPreview = async () => {
    const res = await fetch("/api/admin/qa/stop", { method: "POST" });
    if (!res.ok) return;
    setQaNonce((n) => n + 1);
    await loadBootstrap(false);
    navigate("/admin/qa", true);
  };

  const handleQaJump = async (preset: QaJumpPreset, targetUserId?: string) => {
    const res = await fetch("/api/admin/qa/jump", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preset, targetUserId })
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      window.alert(data.error || "상태 점프에 실패했습니다.");
      return;
    }
    setQaNonce((n) => n + 1);
    await loadBootstrap(false);
  };

  const qaBar = impersonation?.active ? (
    <QaPreviewBar
      impersonation={impersonation}
      activeUserId={currentUser?.id}
      onSwitchRole={handleStartQaPreview}
      onJumpState={handleQaJump}
      onExitPreview={handleStopQaPreview}
    />
  ) : null;

  // 2-A. Platform Super-Admin Console (/admin*)
  if (authActorType === "teacher" && loggedTeacher?.is_super_admin) {
    const adminTab: AdminTab = route.includes("/personal")
      ? "personal"
      : route.includes("/transfer")
        ? "transfer"
        : route.includes("/orders")
          ? "orders"
          : route.includes("/content")
            ? "content"
            : route.includes("/qa")
              ? "qa"
              : route.includes("/account")
                ? "account"
                : route.includes("/audit")
                  ? "audit"
                  : "academies";

    return (
      <AdminConsole
        activeTab={adminTab}
        onChangeTab={(tab) => navigate(tab === "academies" ? "/admin" : `/admin/${tab}`)}
        loggedTeacher={loggedTeacher}
        books={books}
        seasonalSongs={seasonalSongs}
        initialVocabVisibility={adminVocabVisibility}
        initialPlatformSettings={adminPlatformSettings}
        onStartQaPreview={handleStartQaPreview}
        onDataUpdated={(payload) => {
          if (payload.books) setBooks(payload.books);
          if (payload.seasonalSongs) setSeasonalSongs(payload.seasonalSongs);
          if (payload.loggedTeacher) setLoggedTeacher(payload.loggedTeacher);
        }}
        onLogout={() => void handleLogout()}
      />
    );
  }

  // 2-B. Teacher Dashboard (/teacher*)
  if (authActorType === "teacher" && loggedTeacher) {
    const teacherTab: TeacherTab =
      route.includes("/coaching")
        ? "coaching"
        : route.includes("/reports")
          ? "reports"
          : route.includes("/worksheets")
            ? "worksheets"
            : route.includes("/songs")
              ? "songs"
              : route.includes("/database")
                ? "database"
                : route.includes("/settings")
                  ? "settings"
                  : "home";

    return (
      <div key={`qa_tch_${qaNonce}`}>
        {qaBar}
        <OceanBackdrop />
        <TeacherDashboard
          activeTab={teacherTab}
          onChangeTab={(tab) => navigate(tab === "home" ? "/teacher" : `/teacher/${tab}`)}
          users={users}
          teachers={teachers}
          books={books}
          seasonalSongs={seasonalSongs}
          academy={academy}
          joinRequests={joinRequests}
          loggedTeacher={loggedTeacher}
          selectedUserId={selectedUserId}
          onSelectStudent={handleSelectStudent}
          onDataUpdated={(payload) => {
            if (payload.users) setUsers(payload.users);
            if (payload.teachers) setTeachers(payload.teachers);
            if (payload.books) setBooks(payload.books);
            if (payload.seasonalSongs) setSeasonalSongs(payload.seasonalSongs);
            if (payload.loggedTeacher) setLoggedTeacher(payload.loggedTeacher);
            if (payload.academy !== undefined) setAcademy(payload.academy);
            if (payload.joinRequests) setJoinRequests(payload.joinRequests);
          }}
          onLogout={() => void handleLogout()}
        />
      </div>
    );
  }

  // 2-C. Family Accounts: Netflix-style Profile Picker & PIN-locked Parent Console
  const handleSelectFamilyProfile = async (profileUserId: string) => {
    const res = await fetch("/api/family/select-profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ profileUserId })
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || "프로필을 선택하지 못했습니다.");
    }
    await loadBootstrap(false);
    navigate("/student");
  };

  if (authActorType === "student" && family?.isOwnerSession && route.startsWith("/family/profiles")) {
    return (
      <div key={`qa_fampick_${qaNonce}`}>
        {qaBar}
        <FamilyProfilePicker
          family={family}
          profiles={familyProfiles}
          activeProfileId={family.activeProfileUserId || currentUser?.id || ""}
          onSelectProfile={handleSelectFamilyProfile}
          onOpenParentConsole={() => navigate("/family")}
          onLogout={handleLogout}
        />
      </div>
    );
  }

  if (authActorType === "student" && family?.isOwnerSession && route.startsWith("/family")) {
    return (
      <div key={`qa_fam_${qaNonce}`}>
        {qaBar}
        <FamilyDashboard
          family={family}
          profiles={familyProfiles}
          books={books}
          onUnlocked={async () => {
            await loadBootstrap(false);
          }}
          onLocked={async () => {
            await loadBootstrap(false);
          }}
          onSelectProfileAndStudy={handleSelectFamilyProfile}
          onOpenProfilePicker={() => navigate("/family/profiles")}
          onBackToStudy={() => navigate("/student")}
          onDataUpdated={(payload) => {
            if (payload.books) setBooks(payload.books);
          }}
          onAccountDeleted={() => handleLogout()}
          onLogout={handleLogout}
        />
      </div>
    );
  }

  // 3. Student App (/student*)
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-[#fdfaf2] flex flex-col items-center justify-center gap-4 px-4">
        <p className="text-sm text-slate-600">사용자 정보를 불러오지 못했습니다.</p>
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="px-4 py-2 rounded-lg bg-[#0284c7] text-white text-sm font-semibold cursor-pointer"
        >
          로그인 화면으로
        </button>
      </div>
    );
  }

  const studentPage = route.includes("/learn")
    ? "learn"
    : route.includes("/vocab")
      ? "vocab"
      : route.includes("/song")
        ? "song"
        : route.includes("/alphabet")
          ? "alphabet"
          : route.includes("/life-basics")
            ? "life_basics"
            : route.includes("/curriculum")
            ? "curriculum"
            : route.includes("/treasure")
              ? "treasure"
              : route.includes("/worksheets")
                ? "worksheets"
                : route.includes("/settings")
                  ? "settings"
                  : "home";

  return (
    <div key={`qa_stu_${qaNonce}`} className="min-h-screen bg-transparent flex flex-col">
      {qaBar}
      <OceanBackdrop />
      {(studentPage === "home" || studentPage === "treasure" || studentPage === "settings") && (
        <header className="bg-[#fbf8f2]/80 backdrop-blur-md border-b border-[#e8dfd1] px-4 md:px-8 py-2.5 sticky top-0 z-40">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <div
              onClick={() => navigate("/student")}
              role="button"
              tabIndex={0}
              className="flex items-center gap-3 cursor-pointer"
            >
              <img
                src="/assets/popo-3d.jpg"
                alt="포포"
                className="w-9 h-9 rounded-full object-cover border-2 border-amber-200 shadow-xs"
              />
              <div>
                <div className="text-sm font-bold text-slate-900">BADA English</div>
                <div className="text-[11px] text-amber-800/80 font-medium">
                  {currentUser.grade_label} · {currentUser.level}
                </div>
              </div>
            </div>

            <nav className="flex items-center gap-1 border-b border-transparent">
              <button
                type="button"
                onClick={() => navigate("/student")}
                className={`px-3.5 py-2 rounded-full text-xs font-bold transition ${studentPage === "home"
                    ? "btn-water-glass"
                    : "text-slate-600 hover:text-slate-900 hover:bg-[#f2ece1]"
                  }`}
              >
                학습 맵
              </button>
              <button
                type="button"
                onClick={() => navigate("/student/treasure")}
                className={`px-3.5 py-2 rounded-full text-xs font-bold transition ${studentPage === "treasure"
                    ? "btn-water-glass"
                    : "text-slate-600 hover:text-slate-900 hover:bg-[#f2ece1]"
                  }`}
              >
                보물창고
              </button>
            </nav>

            <div className="flex items-center gap-2.5">
              <div className="hidden sm:block text-right">
                <div className="text-xs font-bold text-slate-800">{currentUser.name}</div>
                <div className="text-[11px] text-slate-500 truncate max-w-[160px]">
                  {currentBook?.title || academy?.name || "개인 학습"}
                </div>
              </div>
              {family?.isOwnerSession ? (
                <>
                  <button
                    type="button"
                    onClick={() => navigate("/family/profiles")}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700 text-xs font-bold transition cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5" />
                    프로필 전환
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate("/family")}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700 text-xs font-bold transition cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    가족 관리
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate("/student/settings")}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                    studentPage === "settings"
                      ? "btn-water-glass"
                      : "bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700"
                  }`}
                >
                  <Settings className="w-3.5 h-3.5" />
                  설정
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700 text-xs font-bold transition cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                로그아웃
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Main Content */}
      <main
        className={
          studentPage === "learn" && learnStep === 1
            ? "flex-1 w-full px-3 md:px-5 py-2"
            : "flex-1 max-w-7xl w-full mx-auto px-4 md:px-6 py-4"
        }
      >
        {studentPage === "home" && (
          <StudentHome
            user={currentUser}
            book={currentBook}
            seasonalSongs={seasonalSongs}
            onStartWeek={(wk) => {
              setCurrentWeek(wk);
              setLearnStep(1);
              navigate("/student/learn");
            }}
            onOpenVocab={() => navigate("/student/vocab")}
            onOpenAgeTrack={(mode) => {
              setCurrSubview(mode === "phonics" ? "kindergarten_phonics" : "upper");
              navigate("/student/curriculum");
            }}
            onOpenSeasonalSong={(songId) => {
              if (songId) setSelectedSongId(songId);
              navigate("/student/song");
            }}
            onOpenAlphabet={() => navigate("/student/alphabet")}
            onOpenLifeBasics={() => navigate("/student/life-basics")}
            onOpenSettings={() => navigate("/student/settings")}
          />
        )}

        {studentPage === "settings" && (
          <StudentSettingsView
            user={currentUser}
            academy={academy}
            books={books}
            pendingJoinRequest={pendingJoinRequest}
            family={family}
            onBackHome={() => navigate("/student")}
            onUserUpdated={(updatedUser) => {
              setUsers((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
              setCurrentWeek(getStudentCurrentWeek(updatedUser));
            }}
            onPendingJoinRequestChanged={setPendingJoinRequest}
            onOpenFamilyConsole={() => navigate("/family")}
            onOpenPersonalWorksheets={
              (currentUser.account_type || "academy") === "personal" && !family?.isOwnerSession
                ? () => navigate("/student/worksheets")
                : undefined
            }
            onFamilyConverted={async () => {
              await loadBootstrap(false);
              navigate("/family");
            }}
            onAccountDeleted={() => handleLogout()}
          />
        )}

        {studentPage === "worksheets" && (currentUser.account_type || "academy") === "personal" && (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => navigate("/student/settings")}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#f2ece1] hover:bg-[#e8dfd1] text-xs font-bold text-slate-800 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              설정으로 돌아가기
            </button>
            <div className="bg-white border border-[#e5dcc9] rounded-2xl p-5 md:p-6">
              <TeacherWorksheetsTab
                users={[currentUser]}
                books={books}
                currentUser={currentUser}
                currentBook={currentBook}
                academyName="개인 회원"
                canUseAi={false}
                initialSection="bundle"
                onSelectStudent={() => {}}
                onDataUpdated={(payload) => {
                  if (payload.books) setBooks(payload.books);
                }}
              />
            </div>
          </div>
        )}

        {studentPage === "alphabet" && (
          <AlphabetStudio
            user={currentUser}
            onBackHome={() => navigate("/student")}
          />
        )}

        {studentPage === "life_basics" && (
          <LifeBasicsStudio
            user={currentUser}
            onBackHome={() => navigate("/student")}
          />
        )}

        {studentPage === "song" && (
          <SeasonalSongStudio
            user={currentUser}
            songs={seasonalSongs}
            initialSongId={selectedSongId}
            onBackHome={() => navigate("/student")}
          />
        )}

        {studentPage === "vocab" && (
          <VocabStudio
            user={currentUser}
            onBackHome={() => navigate("/student")}
          />
        )}

        {studentPage === "learn" && (
          !currentBook ? (
            <div className="max-w-md mx-auto py-16 text-center space-y-4">
              <p className="text-sm font-semibold text-slate-700">선택된 원서가 없습니다.</p>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate("/student")}
                  className="px-4 py-2 rounded-lg bg-[#f2ece1] text-slate-800 text-xs font-semibold cursor-pointer"
                >
                  학습 맵으로
                </button>
                {currentUser.account_type === "personal" && (
                  <button
                    type="button"
                    onClick={() => navigate("/student/settings")}
                    className="px-4 py-2 rounded-lg bg-[#0284c7] text-white text-xs font-semibold cursor-pointer"
                  >
                    원서 고르기
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className={learnStep === 1 ? "" : "space-y-3"}>
              {learnStep !== 1 && (
                <div className="pb-2.5 border-b border-[#e8dfd1] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => navigate("/student")}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#f2ece1] hover:bg-[#e8dfd1] text-xs font-bold text-slate-700 transition"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      탐험 맵
                    </button>
                    <span className="px-3 py-1 rounded-full btn-water-glass text-xs font-bold">
                      {currentWeek}주차 학습
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {[
                      { step: 1 as const, label: "1교시 · 원서 읽기" },
                      { step: 2 as const, label: "2교시 · 단어 카드" },
                      { step: 3 as const, label: "3교시 · 스피킹" }
                    ].map((s) => (
                      <button
                        key={s.step}
                        type="button"
                        onClick={() => setLearnStep(s.step)}
                        className={`px-3 py-1 rounded-lg text-xs font-bold transition ${learnStep === s.step
                          ? "btn-water-glass"
                          : learnStep > s.step
                            ? "surface-water-glass text-sky-800"
                            : "bg-slate-100 text-slate-600"
                          }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>

                  <span className="hidden md:inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                    <Compass className="w-3.5 h-3.5 text-sky-600" />
                    {currentWeek}주차 학습
                  </span>
                </div>
              )}

              {learnStep === 1 && (
                <StorybookReader
                  book={currentBook}
                  weekNum={currentWeek}
                  userId={currentUser.id}
                  student={currentUser}
                  weekProgress={(currentUser[`progress_w${currentWeek}` as keyof StudentUser] as number) || 0}
                  onRecordRepeatComplete={({ nextProgress, updatedUser }) => {
                    setUsers((prev) =>
                      prev.map((u) =>
                        u.id === currentUser.id
                          ? updatedUser || { ...u, [`progress_w${currentWeek}`]: nextProgress }
                          : u
                      )
                    );
                  }}
                  onBackHome={() => navigate("/student")}
                  onGoToFlashcards={() => setLearnStep(2)}
                  onOpenPhonicsTest={
                    isPhonicsDecodableBookId(currentBook.id)
                      ? () => {
                          setCurrSubview("kindergarten_phonics_test");
                          navigate("/student/curriculum");
                        }
                      : undefined
                  }
                />
              )}

              {learnStep === 2 && (
                <FlashcardDeck
                  book={currentBook}
                  weekNum={currentWeek}
                  onGoToSpeaking={() => setLearnStep(3)}
                />
              )}

              {learnStep === 3 && (
                <SpeakingStage
                  book={currentBook}
                  weekNum={currentWeek}
                  onBackToFlashcards={() => setLearnStep(2)}
                  onCompleteWeek={handleCompleteWeek}
                />
              )}
            </div>
          )
        )}

        {studentPage === "curriculum" && (
          <CurriculumPlayground
            user={currentUser}
            book={currentBook}
            phonicsCurriculum={phonicsCurriculum}
            initialSubview={currSubview}
            onBackHome={() => navigate("/student")}
            onUserUpdated={(updatedUser) => {
              setUsers((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
              setCurrentWeek(getStudentCurrentWeek(updatedUser));
            }}
            onOpenBookReader={() => {
              setCurrentWeek(getStudentCurrentWeek(currentUser));
              setLearnStep(1);
              navigate("/student/learn");
            }}
            onCompleteAgeTrack={handleCompleteAgeTrack}
          />
        )}

        {studentPage === "treasure" && (
          <TreasureBookshelf
            user={currentUser}
            books={books}
            onGoToHome={() => navigate("/student")}
          />
        )}
      </main>
    </div>
  );
}
