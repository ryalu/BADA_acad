import React, { useEffect, useState } from "react";
import {
  BarChart3,
  BookPlus,
  ChevronDown,
  ChevronUp,
  FileText,
  LogOut,
  Music,
  Settings,
  Users
} from "lucide-react";
import type {
  Academy,
  AcademyJoinRequest,
  Book,
  SeasonalSong,
  StudentUser,
  TeacherAccount
} from "../types";
import { TeacherBooksTab } from "./teacher/TeacherBooksTab";
import { TeacherCoachingTab } from "./teacher/TeacherCoachingTab";
import { TeacherReportsTab } from "./teacher/TeacherReportsTab";
import { TeacherSongsTab } from "./teacher/TeacherSongsTab";
import { TeacherStudentsTab } from "./teacher/TeacherStudentsTab";
import {
  TeacherWorksheetsTab,
  type WorksheetSectionId
} from "./teacher/TeacherWorksheetsTab";

export type TeacherTab =
  | "home"
  | "coaching"
  | "worksheets"
  | "reports"
  | "songs"
  | "database"
  | "settings";

interface TeacherDashboardProps {
  activeTab: TeacherTab;
  onChangeTab: (tab: TeacherTab) => void;
  users: StudentUser[];
  teachers: TeacherAccount[];
  books: Book[];
  seasonalSongs?: SeasonalSong[];
  academy?: Academy | null;
  joinRequests?: AcademyJoinRequest[];
  loggedTeacher: TeacherAccount;
  selectedUserId: string;
  onSelectStudent: (userId: string) => void;
  onDataUpdated: (payload: {
    users?: StudentUser[];
    teachers?: TeacherAccount[];
    books?: Book[];
    seasonalSongs?: SeasonalSong[];
    loggedTeacher?: TeacherAccount;
    academy?: Academy | null;
    joinRequests?: AcademyJoinRequest[];
  }) => void;
  onLogout: () => void;
}

const MANAGE_TABS: TeacherTab[] = ["database", "songs", "settings"];

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({
  activeTab,
  onChangeTab,
  users,
  teachers,
  books,
  seasonalSongs = [],
  academy = null,
  joinRequests = [],
  loggedTeacher,
  selectedUserId,
  onSelectStudent,
  onDataUpdated,
  onLogout
}) => {
  const [manageOpen, setManageOpen] = useState<boolean>(() =>
    MANAGE_TABS.includes(activeTab)
  );
  const [worksheetSection, setWorksheetSection] =
    useState<WorksheetSectionId>("books");

  useEffect(() => {
    if (MANAGE_TABS.includes(activeTab)) {
      setManageOpen(true);
    }
  }, [activeTab]);

  const currentUser = users.find((u) => u.id === selectedUserId) || users[0];
  const currentBook = currentUser?.current_book_id
    ? books.find((b) => b.id === currentUser.current_book_id)
    : undefined;
  const canUseAi = Boolean(
    loggedTeacher.is_super_admin || academy?.ai_generation_enabled
  );

  const coreNavItems: {
    id: TeacherTab;
    label: string;
    icon: React.ReactNode;
    isActive: boolean;
  }[] = [
    {
      id: "home",
      label: "내 학생",
      icon: <Users className="w-4 h-4" />,
      isActive: activeTab === "home" || activeTab === "coaching"
    },
    {
      id: "worksheets",
      label: "학습지",
      icon: <FileText className="w-4 h-4" />,
      isActive: activeTab === "worksheets"
    },
    {
      id: "reports",
      label: "학습 리포트",
      icon: <BarChart3 className="w-4 h-4" />,
      isActive: activeTab === "reports"
    }
  ];

  const manageNavItems: {
    id: TeacherTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    {
      id: "database",
      label: "원서 관리",
      icon: <BookPlus className="w-4 h-4" />
    },
    {
      id: "songs",
      label: "시즌송 관리",
      icon: <Music className="w-4 h-4" />
    },
    {
      id: "settings",
      label: "학원 · 계정 설정",
      icon: <Settings className="w-4 h-4" />,
      badge: joinRequests.length > 0 ? joinRequests.length : undefined
    }
  ];

  return (
    <div className="min-h-screen bg-transparent flex flex-col md:flex-row">
      <aside className="w-full md:w-64 md:sticky md:top-0 md:h-screen md:overflow-y-auto bg-slate-900/95 backdrop-blur-md text-slate-100 flex flex-col justify-between p-5 shrink-0">
        <div className="space-y-6">
          <div className="flex items-center gap-3 pb-4 border-b border-slate-800">
            <div>
              <div className="text-sm font-bold text-white">
                {academy?.name || "BADA English"}
              </div>
              <div className="text-xs text-slate-400">선생님 관리실</div>
            </div>
          </div>

          <nav className="space-y-1.5">
            {coreNavItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition text-left cursor-pointer ${
                  item.isActive
                    ? "btn-slate-glass"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          <div className="pt-4 border-t border-slate-800/90 space-y-1.5">
            <button
              type="button"
              onClick={() => setManageOpen((v) => !v)}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 transition cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <span>교재 · 학원 관리</span>
                {joinRequests.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-extrabold">
                    {joinRequests.length}
                  </span>
                )}
              </span>
              {manageOpen ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            {manageOpen && (
              <div className="space-y-1 pt-0.5">
                {manageNavItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangeTab(item.id)}
                    className={`w-full flex items-center justify-between px-3.5 py-2 rounded-xl text-xs font-semibold transition text-left cursor-pointer ${
                      activeTab === item.id
                        ? "btn-slate-glass"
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
              </div>
            )}
          </div>
        </div>

        <div className="pt-6 mt-6 border-t border-slate-800 space-y-2.5">
          <div className="bg-slate-800/80 rounded-xl px-3.5 py-2.5">
            <div className="text-xs font-bold text-white">
              {loggedTeacher.name}
            </div>
            <div className="text-[11px] text-slate-400">
              {loggedTeacher.title_label}
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full py-2 px-3 rounded-xl bg-slate-800/60 hover:bg-slate-700 text-xs font-semibold text-slate-400 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            로그아웃
          </button>
        </div>
      </aside>

      <main className="flex-1 p-6 md:p-10 space-y-6 overflow-y-auto bg-[#fbf8f2]/72 backdrop-blur-xs">
        {activeTab === "home" && (
          <TeacherStudentsTab
            mode="students"
            users={users}
            teachers={teachers}
            books={books}
            academy={academy}
            joinRequests={joinRequests}
            loggedTeacher={loggedTeacher}
            selectedUserId={selectedUserId}
            onSelectStudent={onSelectStudent}
            onChangeTab={onChangeTab}
            onDataUpdated={onDataUpdated}
          />
        )}

        {activeTab === "coaching" &&
          (currentUser ? (
            <TeacherCoachingTab
              users={users}
              books={books}
              seasonalSongs={seasonalSongs}
              academy={academy}
              loggedTeacher={loggedTeacher}
              currentUser={currentUser}
              currentBook={currentBook}
              canUseAi={canUseAi}
              onSelectStudent={onSelectStudent}
              onChangeTab={onChangeTab}
              onOpenWorksheets={(sec) => {
                setWorksheetSection(sec);
                onChangeTab("worksheets");
              }}
              onDataUpdated={onDataUpdated}
            />
          ) : (
            <div className="max-w-lg bg-white border border-[#e5dcc9] rounded-xl p-6 space-y-3">
              <p className="text-sm font-semibold text-slate-800">
                등록된 학생이 없습니다.
              </p>
              <button
                type="button"
                onClick={() => onChangeTab("home")}
                className="px-4 py-2 rounded-lg bg-[#0284c7] text-white text-xs font-semibold cursor-pointer"
              >
                학생 목록으로 이동
              </button>
            </div>
          ))}

        {activeTab === "worksheets" && (
          <TeacherWorksheetsTab
            users={users}
            books={books}
            currentUser={currentUser}
            currentBook={currentBook}
            academyName={academy?.name}
            canUseAi={canUseAi}
            initialSection={worksheetSection}
            onSelectStudent={onSelectStudent}
            onDataUpdated={onDataUpdated}
          />
        )}

        {activeTab === "reports" && (
          <TeacherReportsTab
            users={users}
            books={books}
            academy={academy}
            loggedTeacher={loggedTeacher}
            selectedUserId={selectedUserId}
            canUseAi={canUseAi}
            onSelectStudent={onSelectStudent}
          />
        )}

        {activeTab === "songs" && (
          <TeacherSongsTab
            users={users}
            seasonalSongs={seasonalSongs}
            loggedTeacher={loggedTeacher}
            canUseAi={canUseAi}
            onSelectStudent={onSelectStudent}
            onChangeTab={onChangeTab}
            onDataUpdated={onDataUpdated}
          />
        )}

        {activeTab === "database" && (
          <TeacherBooksTab
            books={books}
            loggedTeacher={loggedTeacher}
            canUseAi={canUseAi}
            onDataUpdated={onDataUpdated}
          />
        )}

        {activeTab === "settings" && (
          <TeacherStudentsTab
            mode="settings"
            users={users}
            teachers={teachers}
            books={books}
            academy={academy}
            joinRequests={joinRequests}
            loggedTeacher={loggedTeacher}
            selectedUserId={selectedUserId}
            onSelectStudent={onSelectStudent}
            onChangeTab={onChangeTab}
            onDataUpdated={onDataUpdated}
          />
        )}
      </main>
    </div>
  );
};
