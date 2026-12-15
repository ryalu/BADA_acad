import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, Compass, LogOut } from "lucide-react";
import type { Book, PhonicsCurriculumTier, SeasonalSong, StudentUser, TeacherAccount } from "./types";
import { getStudentCurrentWeek } from "./utils/bookHelpers";
import { isPhonicsDecodableBookId } from "./data/phonicsKindergarten";
import { EntryPortal } from "./components/EntryPortal";
import { StudentHome } from "./components/StudentHome";
import { StorybookReader } from "./components/StorybookReader";
import { FlashcardDeck } from "./components/FlashcardDeck";
import { SpeakingStage } from "./components/SpeakingStage";
import { CurriculumPlayground } from "./components/CurriculumPlayground";
import { VocabStudio } from "./components/vocab/VocabStudio";
import { VocabGradingPage } from "./components/vocab/VocabGradingPage";
import { SeasonalSongStudio } from "./components/song/SeasonalSongStudio";
import { AlphabetStudio } from "./components/alphabet/AlphabetStudio";
import { TreasureBookshelf } from "./components/TreasureBookshelf";
import { TeacherDashboard, type TeacherTab } from "./components/TeacherDashboard";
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
  const [users, setUsers] = useState<StudentUser[]>([]);
  const [teachers, setTeachers] = useState<TeacherAccount[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [phonicsCurriculum, setPhonicsCurriculum] = useState<PhonicsCurriculumTier[]>([]);
  const [seasonalSongs, setSeasonalSongs] = useState<SeasonalSong[]>([]);
  const [selectedSongId, setSelectedSongId] = useState<string>("");
  const [selectedUserId, setSelectedUserId] = useState<string>(
    () => readPersistedValue(STORAGE_ACTIVE_STUDENT_KEY) || "stu_hajun"
  );
  const [loggedTeacher, setLoggedTeacher] = useState<TeacherAccount | null>(null);
  const [route, setRoute] = useState<string>(() => window.location.pathname || "/");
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

  const loadBootstrap = async () => {
    setApiError(false);
    try {
      const res = await fetch("/api/bootstrap");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.users?.length) {
        setUsers(data.users);
        const savedStudentId = readPersistedValue(STORAGE_ACTIVE_STUDENT_KEY);
        const targetStudent =
          data.users.find((u: StudentUser) => u.id === savedStudentId) || data.users[0];
        setSelectedUserId(targetStudent.id);
        writePersistedValue(STORAGE_ACTIVE_STUDENT_KEY, targetStudent.id);
        setCurrentWeek(getStudentCurrentWeek(targetStudent));
      }
      if (data.teachers?.length) {
        setTeachers(data.teachers);
        const savedTeacherId = readPersistedValue(STORAGE_ACTIVE_TEACHER_KEY);
        const targetTeacher =
          data.teachers.find((t: TeacherAccount) => t.id === savedTeacherId) || data.teachers[0];
        setLoggedTeacher(targetTeacher);
      }
      if (data.books?.length) {
        setBooks(data.books);
      }
      if (data.phonicsCurriculum?.length) {
        setPhonicsCurriculum(data.phonicsCurriculum);
      }
      if (Array.isArray(data.seasonalSongs)) {
        setSeasonalSongs(data.seasonalSongs);
      }
    } catch {
      setApiError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isVocabGradingRoute && !bootstrapStartedRef.current) {
      bootstrapStartedRef.current = true;
      loadBootstrap();
    }
  }, [isVocabGradingRoute]);

  useEffect(() => {
    const onPopState = () => {
      setRoute(window.location.pathname || "/");
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = (path: string) => {
    const clean = path || "/";
    if (window.location.pathname !== clean) {
      window.history.pushState({}, "", clean);
    }
    setRoute(clean);
  };

  const currentUser = users.find((u) => u.id === selectedUserId) || users[0];
  const currentBook = books.find((b) => b.id === currentUser?.current_book_id) || books[0];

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

  if (loading) {
    return (
      <>
        <OceanBackdrop />
        <div className="min-h-screen bg-transparent flex flex-col items-center justify-center gap-4 px-4">
          <div className="relative flex items-center justify-center w-36 h-24">
            <img
              src="/assets/popo-3d.jpg"
              alt="헤엄치는 포포"
              className="w-20 h-20 rounded-full object-cover border-2 border-cyan-300 shadow-lg animate-popo-swim"
            />
            <span className="animate-bubble-1 absolute right-4 top-3 w-3 h-3 rounded-full bg-white/80 border border-cyan-300" />
            <span className="animate-bubble-2 absolute right-2 top-7 w-2 h-2 rounded-full bg-white/75 border border-cyan-300" />
          </div>
          <div className="text-center space-y-1">
            <p className="text-base font-bold text-slate-800">BADA 영어를 불러오는 중입니다...</p>
            <p className="text-xs text-sky-700 font-medium">아기 고래 포포가 바닷길을 안내하고 있어요</p>
          </div>
        </div>
      </>
    );
  }

  if (apiError && users.length === 0) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-3 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">백엔드 서버에 연결할 수 없습니다</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            학생·선생님·원서 데이터를 불러오려면 별도 터미널에서 백엔드 서버(<code>npm run dev</code>)가 함께 실행 중이어야 합니다.
          </p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              loadBootstrap();
            }}
            className="px-5 py-2.5 rounded-xl btn-water-glass text-sm font-bold"
          >
            다시 연결하기
          </button>
        </div>
      </div>
    );
  }

  // 1. Entry Portal (/)
  if (route === "/" || (!route.startsWith("/student") && !route.startsWith("/teacher") && !isVocabGradingRoute)) {
    return (
      <>
        <OceanBackdrop />
        <EntryPortal
          users={users}
          teachers={teachers}
          books={books}
          selectedUserId={selectedUserId}
          onSelectStudent={handleSelectStudent}
          onOpenVocabGrading={() => navigate("/vocab-check")}
          onStudentLoginSuccess={(user) => {
            setSelectedUserId(user.id);
            writePersistedValue(STORAGE_ACTIVE_STUDENT_KEY, user.id);
            setCurrentWeek(getStudentCurrentWeek(user));
            navigate("/student");
          }}
          onTeacherLoginSuccess={(teacher) => {
            setLoggedTeacher(teacher);
            writePersistedValue(STORAGE_ACTIVE_TEACHER_KEY, teacher.id);
            navigate("/teacher");
          }}
        />
      </>
    );
  }

  // 2. Teacher Dashboard (/teacher*)
  if (route.startsWith("/teacher")) {
    const teacherTab: TeacherTab =
      route.includes("/coaching") || route.includes("/reports")
        ? "coaching"
        : route.includes("/worksheets")
          ? "worksheets"
          : route.includes("/songs")
            ? "songs"
            : route.includes("/database")
              ? "database"
              : "home";

    return (
      <>
        <OceanBackdrop />
        <TeacherDashboard
          activeTab={teacherTab}
          onChangeTab={(tab) => navigate(tab === "home" ? "/teacher" : `/teacher/${tab}`)}
          users={users}
          teachers={teachers}
          books={books}
          seasonalSongs={seasonalSongs}
          loggedTeacher={loggedTeacher || teachers[0]}
          selectedUserId={selectedUserId}
          onSelectStudent={handleSelectStudent}
          onDataUpdated={(payload) => {
            if (payload.users) setUsers(payload.users);
            if (payload.teachers) setTeachers(payload.teachers);
            if (payload.books) setBooks(payload.books);
            if (payload.seasonalSongs) setSeasonalSongs(payload.seasonalSongs);
            if (payload.loggedTeacher) setLoggedTeacher(payload.loggedTeacher);
          }}
          onLogout={() => {
            writePersistedValue(STORAGE_ACTIVE_TEACHER_KEY, null);
            navigate("/");
          }}
        />
      </>
    );
  }

  // 3. Student App (/student*)
  if (!currentUser || !currentBook) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-4">
        <p className="text-slate-600">등록된 학생 또는 원서 정보가 없습니다.</p>
        <button
          type="button"
          onClick={() => navigate("/")}
          className="px-4 py-2 rounded-xl btn-water-glass text-sm font-bold"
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
          : route.includes("/curriculum")
            ? "curriculum"
            : route.includes("/treasure")
              ? "treasure"
              : "home";

  return (
    <div className="min-h-screen bg-transparent flex flex-col">
      <OceanBackdrop />
      {/* Compact Student Header (shown on Home Map & Treasure Bookshelf; hidden on Learn & Curriculum for larger workspace) */}
      {(studentPage === "home" || studentPage === "treasure") && (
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

            <div className="flex items-center gap-3">
              <div className="hidden sm:block text-right">
                <div className="text-xs font-bold text-slate-800">{currentUser.name}</div>
                <div className="text-[11px] text-slate-500 truncate max-w-[160px]">{currentBook.title}</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  writePersistedValue(STORAGE_ACTIVE_STUDENT_KEY, null);
                  writePersistedValue(STORAGE_CURR_SUBVIEW_KEY, null);
                  setCurrSubview("hub");
                  navigate("/");
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700 text-xs font-bold transition"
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
          />
        )}

        {studentPage === "alphabet" && (
          <AlphabetStudio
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
          <div className={learnStep === 1 ? "" : "space-y-3"}>
            {/* Clean Hairline Stepper (read-only current week; hidden in StorybookReader step 1) */}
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

