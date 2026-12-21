import React, { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { setAuthToken } from "../utils/auth";
import { BadaBrandLogo } from "./BadaBrandLogo";

const STORAGE_LAST_ACADEMY_CODE = "bada_last_academy_code";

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

interface EntryPortalProps {
  onAuthSuccess: (payload: {
    token: string;
    actorType: "student" | "teacher";
    isSuperAdmin?: boolean;
  }) => Promise<void> | void;
  onOpenVocabGrading: () => void;
  initialView?: PortalView;
  initialLoginTab?: LoginTab;
  onBackToLanding?: () => void;
}

type PortalView = "login" | "register" | "academy_apply";
type LoginTab = "email" | "student_pin";

function readStoredAcademyCode(): string {
  try {
    return window.localStorage.getItem(STORAGE_LAST_ACADEMY_CODE) || "";
  } catch {
    return "";
  }
}

function writeStoredAcademyCode(code: string): void {
  try {
    if (code) {
      window.localStorage.setItem(STORAGE_LAST_ACADEMY_CODE, code);
    } else {
      window.localStorage.removeItem(STORAGE_LAST_ACADEMY_CODE);
    }
  } catch {
    // ignore storage errors
  }
}

export const EntryPortal: React.FC<EntryPortalProps> = ({
  onAuthSuccess,
  onOpenVocabGrading,
  initialView = "login",
  initialLoginTab = "email",
  onBackToLanding
}) => {
  const [view, setView] = useState<PortalView>(initialView);
  const [loginTab, setLoginTab] = useState<LoginTab>(initialLoginTab);

  useEffect(() => {
    setView(initialView);
  }, [initialView]);

  useEffect(() => {
    setLoginTab(initialLoginTab);
  }, [initialLoginTab]);

  // Email login state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Academy student PIN login state
  const [academyCode, setAcademyCode] = useState<string>(() => readStoredAcademyCode());
  const [identifier, setIdentifier] = useState("");
  const [pinCode, setPinCode] = useState("");

  // Personal / Family signup state
  const [regMode, setRegMode] = useState<"personal" | "family">("personal");
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regGrade, setRegGrade] = useState("초등 2학년");
  const [regFamilyName, setRegFamilyName] = useState("");
  const [regParentPin, setRegParentPin] = useState("");
  const [regChildName, setRegChildName] = useState("");
  const [regChildGrade, setRegChildGrade] = useState("초등 2학년");
  const [regDone, setRegDone] = useState(false);

  // Academy application state
  const [acadName, setAcadName] = useState("");
  const [dirName, setDirName] = useState("");
  const [acadEmail, setAcadEmail] = useState("");
  const [acadPassword, setAcadPassword] = useState("");
  const [applyDone, setApplyDone] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const switchView = (next: PortalView) => {
    setErrorMsg("");
    setApplyDone(false);
    setRegDone(false);
    setView(next);
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (!email.trim() || !password.trim()) {
      setErrorMsg("이메일과 비밀번호를 입력해 주세요.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password: password.trim() })
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.token) {
        setErrorMsg(data.error || "이메일 또는 비밀번호가 올바르지 않습니다.");
        return;
      }
      setAuthToken(data.token);
      await onAuthSuccess({
        token: data.token,
        actorType: data.actorType,
        isSuperAdmin: Boolean(data.teacher?.is_super_admin)
      });
    } catch {
      setErrorMsg("서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleStudentPinLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    const cleanCode = academyCode.trim().toUpperCase();
    if (!cleanCode || !identifier.trim() || !pinCode.trim()) {
      setErrorMsg("학원 코드, 이름(또는 아이디), 출석번호를 입력해 주세요.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/student-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          academyCode: cleanCode,
          identifier: identifier.trim(),
          pinCode: pinCode.trim()
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.token) {
        setErrorMsg(data.error || "로그인 정보를 다시 확인해 주세요.");
        return;
      }
      writeStoredAcademyCode(cleanCode);
      setAuthToken(data.token);
      await onAuthSuccess({ token: data.token, actorType: "student" });
    } catch {
      setErrorMsg("서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePersonalRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (!regName.trim() || !regEmail.trim() || !regPassword.trim()) {
      setErrorMsg("이름, 이메일, 비밀번호를 모두 입력해 주세요.");
      return;
    }
    if (regMode === "family" && !/^\d{4}$/.test(regParentPin.trim())) {
      setErrorMsg("보호자 PIN은 숫자 4자리로 입력해 주세요.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/register-personal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: regName.trim(),
          email: regEmail.trim(),
          password: regPassword.trim(),
          grade_label: regMode === "family" ? "성인·일반" : regGrade,
          isFamily: regMode === "family",
          parentPin: regMode === "family" ? regParentPin.trim() : undefined,
          familyName: regMode === "family" ? regFamilyName.trim() || undefined : undefined,
          childName: regMode === "family" ? regChildName.trim() || undefined : undefined,
          childGradeLabel: regMode === "family" && regChildName.trim() ? regChildGrade : undefined
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || "회원가입에 실패했습니다.");
        return;
      }
      if (data.pendingApproval || !data.token) {
        setRegDone(true);
        return;
      }
      setAuthToken(data.token);
      await onAuthSuccess({ token: data.token, actorType: "student" });
    } catch {
      setErrorMsg("서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAcademyApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (!acadName.trim() || !dirName.trim() || !acadEmail.trim() || !acadPassword.trim()) {
      setErrorMsg("모든 항목을 입력해 주세요.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/academy-apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          academyName: acadName.trim(),
          directorName: dirName.trim(),
          email: acadEmail.trim(),
          password: acadPassword.trim()
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || "신청 처리에 실패했습니다.");
        return;
      }
      setApplyDone(true);
    } catch {
      setErrorMsg("서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#fdfaf2] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-[400px] space-y-5">
        {onBackToLanding && (
          <div className="flex justify-start">
            <button
              type="button"
              onClick={onBackToLanding}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#0284c7] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              시작 페이지로
            </button>
          </div>
        )}
        <header className="flex items-center justify-center">
          <BadaBrandLogo size="md" showTagline onClick={onBackToLanding} />
        </header>

        <div className="bg-white border border-[#e5dcc9] rounded-xl p-6 sm:p-7 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          {view === "login" && (
            <>
              <div className="flex border-b border-[#e5dcc9] mb-5" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={loginTab === "email"}
                  onClick={() => {
                    setLoginTab("email");
                    setErrorMsg("");
                  }}
                  className={`flex-1 pb-2.5 text-sm font-semibold text-center border-b-2 transition cursor-pointer ${
                    loginTab === "email"
                      ? "border-[#0284c7] text-[#0284c7]"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  이메일 로그인
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={loginTab === "student_pin"}
                  onClick={() => {
                    setLoginTab("student_pin");
                    setErrorMsg("");
                  }}
                  className={`flex-1 pb-2.5 text-sm font-semibold text-center border-b-2 transition cursor-pointer ${
                    loginTab === "student_pin"
                      ? "border-[#0284c7] text-[#0284c7]"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  학원생 로그인
                </button>
              </div>

              {loginTab === "email" ? (
                <form onSubmit={handleEmailLogin} className="space-y-3.5">
                  <div>
                    <label htmlFor="loginEmail" className="block text-xs font-semibold text-slate-700 mb-1">
                      이메일
                    </label>
                    <input
                      id="loginEmail"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#d8ceb8] text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#0284c7]"
                    />
                  </div>
                  <div>
                    <label htmlFor="loginPw" className="block text-xs font-semibold text-slate-700 mb-1">
                      비밀번호
                    </label>
                    <input
                      id="loginPw"
                      type="password"
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="비밀번호"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#d8ceb8] text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#0284c7]"
                    />
                  </div>
                  {errorMsg && <p className="text-xs font-medium text-danger-600">{errorMsg}</p>}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-sm font-semibold transition disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? "로그인 중..." : "로그인"}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleStudentPinLogin} className="space-y-3.5">
                  <div>
                    <label htmlFor="loginAcadCode" className="block text-xs font-semibold text-slate-700 mb-1">
                      학원 코드
                    </label>
                    <input
                      id="loginAcadCode"
                      type="text"
                      maxLength={6}
                      value={academyCode}
                      onChange={(e) => {
                        const upper = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
                        setAcademyCode(upper);
                        writeStoredAcademyCode(upper);
                      }}
                      placeholder="6자리 코드"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#d8ceb8] text-sm font-semibold tracking-wider uppercase text-slate-900 placeholder-slate-400 placeholder:normal-case placeholder:tracking-normal placeholder:font-normal focus:outline-none focus:border-[#0284c7]"
                    />
                  </div>
                  <div>
                    <label htmlFor="loginStudentIdent" className="block text-xs font-semibold text-slate-700 mb-1">
                      이름 또는 로그인 아이디
                    </label>
                    <input
                      id="loginStudentIdent"
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="이름 또는 아이디"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#d8ceb8] text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#0284c7]"
                    />
                  </div>
                  <div>
                    <label htmlFor="loginStudentPin" className="block text-xs font-semibold text-slate-700 mb-1">
                      출석번호 4자리
                    </label>
                    <input
                      id="loginStudentPin"
                      name="bada_attendance_pin"
                      type="text"
                      maxLength={4}
                      inputMode="numeric"
                      autoComplete="off"
                      spellCheck={false}
                      value={pinCode}
                      onChange={(e) => setPinCode(e.target.value.replace(/[^0-9]/g, ""))}
                      placeholder="4자리 숫자"
                      style={{ WebkitTextSecurity: "disc" } as React.CSSProperties}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#d8ceb8] text-sm tracking-widest text-slate-900 placeholder-slate-400 placeholder:tracking-normal focus:outline-none focus:border-[#0284c7]"
                    />
                  </div>
                  {errorMsg && <p className="text-xs font-medium text-danger-600">{errorMsg}</p>}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-sm font-semibold transition disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? "확인 중..." : "로그인"}
                  </button>
                </form>
              )}

              <div className="pt-4 mt-5 border-t border-[#e5dcc9] flex items-center justify-center gap-3 text-xs text-slate-600">
                <button
                  type="button"
                  onClick={() => switchView("register")}
                  className="hover:text-slate-900 font-medium cursor-pointer"
                >
                  회원가입
                </button>
                <span className="text-[#d8ceb8]">|</span>
                <button
                  type="button"
                  onClick={() => switchView("academy_apply")}
                  className="hover:text-slate-900 font-medium cursor-pointer"
                >
                  학원 개설 신청
                </button>
              </div>
            </>
          )}

          {view === "register" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#e5dcc9]">
                <h2 className="text-base font-bold text-slate-900">개인 회원가입</h2>
                <button
                  type="button"
                  onClick={() => switchView("login")}
                  className="text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  로그인으로
                </button>
              </div>
              {regDone ? (
                <div className="space-y-4 py-2">
                  <p className="text-sm text-slate-800 leading-relaxed">
                    회원가입이 접수되었습니다. 관리자 승인 후 로그인할 수 있습니다.
                  </p>
                  <button
                    type="button"
                    onClick={() => switchView("login")}
                    className="w-full py-3 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-sm font-semibold transition cursor-pointer"
                  >
                    로그인 화면으로
                  </button>
                </div>
              ) : (
                <form onSubmit={handlePersonalRegister} className="space-y-3.5">
                  <div className="grid grid-cols-2 rounded-lg bg-[#f3ede1] p-1 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => {
                        setRegMode("personal");
                        setErrorMsg("");
                      }}
                      className={`py-2 rounded-md transition cursor-pointer ${
                        regMode === "personal"
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      개인 학습
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRegMode("family");
                        setErrorMsg("");
                      }}
                      className={`py-2 rounded-md transition cursor-pointer ${
                        regMode === "family"
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      가족 계정
                    </button>
                  </div>

                  <div>
                    <label htmlFor="regName" className="block text-xs font-semibold text-slate-700 mb-1">
                      {regMode === "family" ? "보호자 이름" : "이름"}
                    </label>
                    <input
                      id="regName"
                      type="text"
                      maxLength={30}
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder={regMode === "family" ? "보호자 성함" : "이름"}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#d8ceb8] text-sm text-slate-900 focus:outline-none focus:border-[#0284c7]"
                    />
                  </div>
                  <div>
                    <label htmlFor="regEmail" className="block text-xs font-semibold text-slate-700 mb-1">
                      이메일
                    </label>
                    <input
                      id="regEmail"
                      type="email"
                      autoComplete="email"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#d8ceb8] text-sm text-slate-900 focus:outline-none focus:border-[#0284c7]"
                    />
                  </div>
                  <div>
                    <label htmlFor="regPw" className="block text-xs font-semibold text-slate-700 mb-1">
                      비밀번호 (6자 이상)
                    </label>
                    <input
                      id="regPw"
                      type="password"
                      autoComplete="new-password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="6자 이상"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#d8ceb8] text-sm text-slate-900 focus:outline-none focus:border-[#0284c7]"
                    />
                  </div>

                  {regMode === "personal" ? (
                    <div>
                      <label htmlFor="regGrade" className="block text-xs font-semibold text-slate-700 mb-1">
                        학년
                      </label>
                      <select
                        id="regGrade"
                        value={regGrade}
                        onChange={(e) => setRegGrade(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#d8ceb8] text-sm text-slate-900 focus:outline-none focus:border-[#0284c7]"
                      >
                        {GRADE_OPTIONS.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="space-y-3 pt-1 border-t border-[#e5dcc9]">
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label htmlFor="regParentPin" className="block text-xs font-semibold text-slate-700 mb-1">
                            보호자 PIN (4자리)
                          </label>
                          <input
                            id="regParentPin"
                            type="text"
                            inputMode="numeric"
                            autoComplete="off"
                            maxLength={4}
                            value={regParentPin}
                            onChange={(e) =>
                              setRegParentPin(e.target.value.replace(/[^0-9]/g, "").slice(0, 4))
                            }
                            placeholder="숫자 4자리"
                            style={{ WebkitTextSecurity: "disc" } as React.CSSProperties}
                            className="w-full px-3 py-2.5 rounded-lg bg-white border border-[#d8ceb8] text-sm text-slate-900 focus:outline-none focus:border-[#0284c7]"
                          />
                        </div>
                        <div>
                          <label htmlFor="regFamilyName" className="block text-xs font-semibold text-slate-700 mb-1">
                            가족 이름 (선택)
                          </label>
                          <input
                            id="regFamilyName"
                            type="text"
                            maxLength={40}
                            value={regFamilyName}
                            onChange={(e) => setRegFamilyName(e.target.value)}
                            placeholder="우리 가족"
                            className="w-full px-3 py-2.5 rounded-lg bg-white border border-[#d8ceb8] text-sm text-slate-900 focus:outline-none focus:border-[#0284c7]"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label htmlFor="regChildName" className="block text-xs font-semibold text-slate-700 mb-1">
                            첫 자녀 이름 (선택)
                          </label>
                          <input
                            id="regChildName"
                            type="text"
                            maxLength={30}
                            value={regChildName}
                            onChange={(e) => setRegChildName(e.target.value)}
                            placeholder="나중에 추가 가능"
                            className="w-full px-3 py-2.5 rounded-lg bg-white border border-[#d8ceb8] text-sm text-slate-900 focus:outline-none focus:border-[#0284c7]"
                          />
                        </div>
                        <div>
                          <label htmlFor="regChildGrade" className="block text-xs font-semibold text-slate-700 mb-1">
                            자녀 학년
                          </label>
                          <select
                            id="regChildGrade"
                            value={regChildGrade}
                            onChange={(e) => setRegChildGrade(e.target.value)}
                            className="w-full px-2.5 py-2.5 rounded-lg bg-white border border-[#d8ceb8] text-sm text-slate-900 focus:outline-none focus:border-[#0284c7]"
                          >
                            {GRADE_OPTIONS.map((g) => (
                              <option key={g} value={g}>
                                {g}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  )}

                  {errorMsg && <p className="text-xs font-medium text-danger-600">{errorMsg}</p>}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-sm font-semibold transition disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? "가입 중..." : "가입하기"}
                  </button>
                </form>
              )}
            </div>
          )}

          {view === "academy_apply" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#e5dcc9]">
                <h2 className="text-base font-bold text-slate-900">학원 개설 신청</h2>
                <button
                  type="button"
                  onClick={() => switchView("login")}
                  className="text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  로그인으로
                </button>
              </div>
              {applyDone ? (
                <div className="space-y-4 py-2">
                  <p className="text-sm text-slate-800 leading-relaxed">
                    신청이 접수되었습니다. 관리자 승인 후 로그인할 수 있습니다.
                  </p>
                  <button
                    type="button"
                    onClick={() => switchView("login")}
                    className="w-full py-3 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-sm font-semibold transition cursor-pointer"
                  >
                    로그인 화면으로
                  </button>
                </div>
              ) : (
                <form onSubmit={handleAcademyApply} className="space-y-3.5">
                  <div>
                    <label htmlFor="acadName" className="block text-xs font-semibold text-slate-700 mb-1">
                      학원명
                    </label>
                    <input
                      id="acadName"
                      type="text"
                      maxLength={80}
                      value={acadName}
                      onChange={(e) => setAcadName(e.target.value)}
                      placeholder="학원명"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#d8ceb8] text-sm text-slate-900 focus:outline-none focus:border-[#0284c7]"
                    />
                  </div>
                  <div>
                    <label htmlFor="dirName" className="block text-xs font-semibold text-slate-700 mb-1">
                      원장님 성함
                    </label>
                    <input
                      id="dirName"
                      type="text"
                      maxLength={40}
                      value={dirName}
                      onChange={(e) => setDirName(e.target.value)}
                      placeholder="성함"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#d8ceb8] text-sm text-slate-900 focus:outline-none focus:border-[#0284c7]"
                    />
                  </div>
                  <div>
                    <label htmlFor="acadEmail" className="block text-xs font-semibold text-slate-700 mb-1">
                      이메일
                    </label>
                    <input
                      id="acadEmail"
                      type="email"
                      value={acadEmail}
                      onChange={(e) => setAcadEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#d8ceb8] text-sm text-slate-900 focus:outline-none focus:border-[#0284c7]"
                    />
                  </div>
                  <div>
                    <label htmlFor="acadPw" className="block text-xs font-semibold text-slate-700 mb-1">
                      비밀번호 (6자 이상)
                    </label>
                    <input
                      id="acadPw"
                      type="password"
                      autoComplete="new-password"
                      value={acadPassword}
                      onChange={(e) => setAcadPassword(e.target.value)}
                      placeholder="6자 이상"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#d8ceb8] text-sm text-slate-900 focus:outline-none focus:border-[#0284c7]"
                    />
                  </div>
                  {errorMsg && <p className="text-xs font-medium text-danger-600">{errorMsg}</p>}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-sm font-semibold transition disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? "신청 중..." : "신청하기"}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenVocabGrading}
          className="w-full py-2.5 px-4 rounded-lg bg-[#fbf8f2] hover:bg-[#f2ece1] border border-[#e5dcc9] text-xs font-semibold text-slate-700 transition cursor-pointer"
        >
          영단어 채점
        </button>
      </div>
    </div>
  );
};
