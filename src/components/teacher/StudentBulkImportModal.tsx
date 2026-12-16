import React, { useMemo, useRef, useState } from "react";
import { Check, Copy, Download, FileSpreadsheet, Upload, X } from "lucide-react";
import type { Academy, Book, StudentUser, TeacherAccount } from "../../types";
import {
  buildImportPreview,
  downloadCreatedStudentsCsv,
  downloadCreatedStudentsXlsx,
  downloadStudentTemplateCsv,
  downloadStudentTemplateXlsx,
  formatCreatedStudentsTsv,
  parseStudentImportFile,
  recomputePreviewLoginIds,
  type CreatedStudentRow,
  type PreviewImportRow
} from "../../utils/studentBulkImport";

interface StudentBulkImportModalProps {
  existingUsers: StudentUser[];
  teachers: TeacherAccount[];
  books: Book[];
  academy: Academy | null;
  loggedTeacher: TeacherAccount;
  onImported: (users: StudentUser[]) => void;
  onClose: () => void;
}

type ModalStep = "upload" | "preview" | "done";

export const StudentBulkImportModal: React.FC<StudentBulkImportModalProps> = ({
  existingUsers,
  teachers,
  books,
  academy,
  loggedTeacher,
  onImported,
  onClose
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [step, setStep] = useState<ModalStep>("upload");
  const [fileName, setFileName] = useState("");
  const [parsing, setParsing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const [emptyPinMode, setEmptyPinMode] = useState<"random" | "fixed">("random");
  const [defaultPin, setDefaultPin] = useState("");

  const [previewRows, setPreviewRows] = useState<PreviewImportRow[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const [createdRows, setCreatedRows] = useState<CreatedStudentRow[]>([]);
  const [copiedTsv, setCopiedTsv] = useState(false);

  const stats = useMemo(() => {
    const total = previewRows.length;
    const selectedValid = previewRows.filter((r) => r.selected && r.status !== "error").length;
    const duplicates = previewRows.filter((r) => r.status === "duplicate_warning").length;
    const errors = previewRows.filter((r) => r.status === "error").length;
    return { total, selectedValid, duplicates, errors };
  }, [previewRows]);

  const handleFileSelected = async (file: File | undefined | null) => {
    if (!file) return;
    setErrorMsg("");
    setParsing(true);
    try {
      const parsed = await parseStudentImportFile(file);
      const preview = buildImportPreview(parsed, {
        existingUsers,
        teachers,
        books,
        fallbackTeacherId: loggedTeacher.id
      });
      setFileName(file.name);
      setPreviewRows(preview);
      setStep("preview");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "파일을 읽지 못했습니다.");
    } finally {
      setParsing(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const toggleSelectRow = (rowNumber: number) => {
    setPreviewRows((prev) => {
      const updated = prev.map((r) =>
        r.rowNumber === rowNumber && r.status !== "error" ? { ...r, selected: !r.selected } : r
      );
      return recomputePreviewLoginIds(updated, existingUsers);
    });
  };

  const toggleSelectAllValid = (checked: boolean) => {
    setPreviewRows((prev) => {
      const updated = prev.map((r) =>
        r.status === "error" ? r : { ...r, selected: checked }
      );
      return recomputePreviewLoginIds(updated, existingUsers);
    });
  };

  const handleSubmitBulkCreate = async () => {
    setErrorMsg("");
    const targets = previewRows.filter((r) => r.selected && r.status !== "error");
    if (targets.length === 0) {
      setErrorMsg("등록할 학생을 1명 이상 선택해 주세요.");
      return;
    }
    const needsPinModeCheck = targets.some((r) => !r.pinCode);
    if (needsPinModeCheck && emptyPinMode === "fixed" && !/^\d{4}$/.test(defaultPin.trim())) {
      setErrorMsg("비어 있는 PIN에 일괄 적용할 숫자 4자리를 입력해 주세요.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/students/bulk-create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          emptyPinMode,
          defaultPin: emptyPinMode === "fixed" ? defaultPin.trim() : undefined,
          rows: targets.map((r) => ({
            rowNumber: r.rowNumber,
            name: r.name,
            grade_label: r.gradeLabel,
            level: r.level,
            pin_code: r.pinCode || undefined,
            login_id: r.explicitLoginId || undefined,
            teacher_id: r.teacherId || undefined,
            teacher_name: r.teacherName || undefined,
            current_book_id: r.currentBookId || undefined
          }))
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || "일괄 등록에 실패했습니다.");
        return;
      }
      if (Array.isArray(data.users)) {
        onImported(data.users);
      }
      setCreatedRows(Array.isArray(data.created) ? data.created : []);
      setStep("done");
    } catch {
      setErrorMsg("서버와 통신하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyTsv = async () => {
    const text = formatCreatedStudentsTsv(createdRows, academy?.join_code || "");
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedTsv(true);
      window.setTimeout(() => setCopiedTsv(false), 1800);
    } catch {
      setErrorMsg("클립보드 복사에 실패했습니다. CSV 또는 엑셀 다운로드 버튼을 이용해 주세요.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="학생 명단 일괄 등록"
    >
      <div className="bg-[#fdfaf2] border border-[#e5dcc9] rounded-2xl shadow-xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        <header className="bg-white border-b border-[#e5dcc9] px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-[#0284c7]" />
            <div>
              <h3 className="text-base font-bold text-slate-900">학생 명단 일괄 등록 (Excel / CSV)</h3>
              <p className="text-xs text-slate-500">
                이름 기반 영문 초성 아이디가 자동 생성되며, 시트의 PIN을 그대로 사용하거나 비어 있으면 자동 생성합니다.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-[#f2ece1] transition cursor-pointer"
            aria-label="닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {errorMsg && (
            <div className="px-4 py-2.5 rounded-lg bg-danger-50 border border-danger-200 text-xs font-semibold text-danger-700">
              {errorMsg}
            </div>
          )}

          {step === "upload" && (
            <div className="space-y-5">
              <section className="bg-white border border-[#e5dcc9] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-sm font-bold text-slate-900">1. 바다영어 표준 양식 다운로드</div>
                  <p className="text-xs text-slate-500">
                    필수 열은 <strong>이름</strong>만 있으며, 학년·레벨·초기PIN·아이디·담당선생님·배정원서는 선택 입력입니다.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void downloadStudentTemplateXlsx()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-semibold transition cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    엑셀 양식 (.xlsx)
                  </button>
                  <button
                    type="button"
                    onClick={downloadStudentTemplateCsv}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#fbf8f2] hover:bg-[#f2ece1] border border-[#d8ceb8] text-slate-800 text-xs font-semibold transition cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    CSV 양식 (.csv)
                  </button>
                </div>
              </section>

              <section className="bg-white border border-[#e5dcc9] rounded-xl p-4 space-y-3">
                <div className="text-sm font-bold text-slate-900">2. 비어 있는 출석번호(PIN) 처리 방식</div>
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-slate-800 font-medium">
                    <input
                      type="radio"
                      name="emptyPinMode"
                      checked={emptyPinMode === "random"}
                      onChange={() => setEmptyPinMode("random")}
                      className="accent-[#0284c7]"
                    />
                    무작위 4자리 자동 생성 (권장)
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer text-slate-800 font-medium">
                    <input
                      type="radio"
                      name="emptyPinMode"
                      checked={emptyPinMode === "fixed"}
                      onChange={() => setEmptyPinMode("fixed")}
                      className="accent-[#0284c7]"
                    />
                    지정 4자리 일괄 적용
                  </label>
                  {emptyPinMode === "fixed" && (
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      maxLength={4}
                      value={defaultPin}
                      onChange={(e) => setDefaultPin(e.target.value.replace(/[^0-9]/g, "").slice(0, 4))}
                      placeholder="숫자 4자리"
                      className="w-32 px-3 py-1.5 rounded-lg bg-white border border-[#d8ceb8] text-xs font-semibold text-center focus:outline-none focus:border-[#0284c7]"
                    />
                  )}
                </div>
                <p className="text-[11px] text-slate-500">
                  파일의 PIN 열에 값이 있는 학생은 파일의 PIN을 그대로 유지하며, 3자리 숫자로 저장된 경우 앞자리 0을 자동 보정합니다.
                </p>
              </section>

              <section
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  void handleFileSelected(e.dataTransfer.files?.[0]);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-xl p-8 text-center space-y-2 transition cursor-pointer ${
                  isDragging
                    ? "border-[#0284c7] bg-sky-50/70"
                    : "border-[#d8ceb8] bg-white hover:border-[#0284c7]"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.csv"
                  onChange={(e) => void handleFileSelected(e.target.files?.[0])}
                  className="hidden"
                />
                <Upload className="w-7 h-7 text-[#0284c7] mx-auto" />
                <div className="text-sm font-bold text-slate-900">
                  {parsing ? "파일을 분석하고 있습니다..." : "작성한 Excel(.xlsx) 또는 CSV(.csv) 파일을 끌어다 놓거나 클릭해 선택하세요"}
                </div>
                <p className="text-xs text-slate-500">최대 200명까지 한 번에 미리보기 후 등록할 수 있습니다.</p>
              </section>
            </div>
          )}

          {step === "preview" && (
            <div className="space-y-4">
              <div className="bg-white border border-[#e5dcc9] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-slate-900">{fileName}</span>
                  <span className="px-2 py-0.5 rounded bg-[#fbf8f2] border border-[#e5dcc9] text-slate-700 font-semibold">
                    전체 {stats.total}건
                  </span>
                  <span className="px-2 py-0.5 rounded bg-success-50 border border-success-200 text-success-700 font-semibold">
                    등록 선택 {stats.selectedValid}명
                  </span>
                  {stats.duplicates > 0 && (
                    <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-semibold">
                      중복 의심 {stats.duplicates}건
                    </span>
                  )}
                  {stats.errors > 0 && (
                    <span className="px-2 py-0.5 rounded bg-danger-50 border border-danger-200 text-danger-700 font-semibold">
                      오류 {stats.errors}건
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <label className="inline-flex items-center gap-1.5 text-slate-700 font-medium cursor-pointer">
                    <input
                      type="radio"
                      name="emptyPinModePreview"
                      checked={emptyPinMode === "random"}
                      onChange={() => setEmptyPinMode("random")}
                      className="accent-[#0284c7]"
                    />
                    빈 PIN 무작위
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-slate-700 font-medium cursor-pointer">
                    <input
                      type="radio"
                      name="emptyPinModePreview"
                      checked={emptyPinMode === "fixed"}
                      onChange={() => setEmptyPinMode("fixed")}
                      className="accent-[#0284c7]"
                    />
                    빈 PIN 일괄
                  </label>
                  {emptyPinMode === "fixed" && (
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      maxLength={4}
                      value={defaultPin}
                      onChange={(e) => setDefaultPin(e.target.value.replace(/[^0-9]/g, "").slice(0, 4))}
                      placeholder="숫자 4자리"
                      className="w-24 px-2.5 py-1 rounded border border-[#d8ceb8] bg-white text-center font-semibold focus:outline-none focus:border-[#0284c7]"
                    />
                  )}
                </div>
              </div>

              <div className="bg-white border border-[#e5dcc9] rounded-xl overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#e5dcc9] bg-[#fbf8f2] text-slate-600">
                      <th className="py-2.5 px-3">
                        <input
                          type="checkbox"
                          checked={
                            previewRows.some((r) => r.status !== "error") &&
                            previewRows.every((r) => r.status === "error" || r.selected)
                          }
                          onChange={(e) => toggleSelectAllValid(e.target.checked)}
                          className="accent-[#0284c7] cursor-pointer"
                          aria-label="전체 선택"
                        />
                      </th>
                      <th className="py-2.5 px-2 font-semibold">행</th>
                      <th className="py-2.5 px-2 font-semibold">이름</th>
                      <th className="py-2.5 px-2 font-semibold">학년</th>
                      <th className="py-2.5 px-2 font-semibold">레벨</th>
                      <th className="py-2.5 px-2 font-semibold">예상 아이디</th>
                      <th className="py-2.5 px-2 font-semibold">PIN</th>
                      <th className="py-2.5 px-2 font-semibold">담당 선생님</th>
                      <th className="py-2.5 px-2 font-semibold">배정 원서</th>
                      <th className="py-2.5 px-3 font-semibold">상태 · 안내</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5dcc9]">
                    {previewRows.map((row) => {
                      const statusCls =
                        row.status === "error"
                          ? "bg-danger-50 text-danger-700 border-danger-200"
                          : row.status === "duplicate_warning"
                            ? "bg-amber-50 text-amber-800 border-amber-200"
                            : "bg-success-50 text-success-700 border-success-200";
                      const statusLabel =
                        row.status === "error"
                          ? "오류"
                          : row.status === "duplicate_warning"
                            ? "중복 의심"
                            : "정상";
                      return (
                        <tr key={row.rowNumber} className="hover:bg-[#fbf8f2]">
                          <td className="py-2.5 px-3">
                            <input
                              type="checkbox"
                              disabled={row.status === "error"}
                              checked={row.selected}
                              onChange={() => toggleSelectRow(row.rowNumber)}
                              className="accent-[#0284c7] cursor-pointer disabled:opacity-40"
                            />
                          </td>
                          <td className="py-2.5 px-2 text-slate-500 whitespace-nowrap">{row.rowNumber}</td>
                          <td className="py-2.5 px-2 font-bold text-slate-900 whitespace-nowrap">
                            {row.name || "-"}
                          </td>
                          <td className="py-2.5 px-2 text-slate-700 whitespace-nowrap">{row.gradeLabel}</td>
                          <td className="py-2.5 px-2 text-slate-700 whitespace-nowrap">{row.level}</td>
                          <td className="py-2.5 px-2 font-mono font-semibold text-[#0284c7] whitespace-nowrap">
                            {row.previewLoginId || "-"}
                          </td>
                          <td className="py-2.5 px-2 font-mono text-slate-700 whitespace-nowrap">
                            {row.pinCode || (emptyPinMode === "fixed" && defaultPin ? defaultPin : "자동 생성")}
                          </td>
                          <td className="py-2.5 px-2 text-slate-700 whitespace-nowrap">{row.teacherName || "-"}</td>
                          <td className="py-2.5 px-2 text-slate-600 max-w-[180px] truncate">
                            {row.bookTitle || "미지정"}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${statusCls}`}>
                                {statusLabel}
                              </span>
                              {row.notes.length > 0 && (
                                <span className="text-[11px] text-slate-600">{row.notes.join(" · ")}</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {step === "done" && (
            <div className="space-y-4">
              <div className="bg-success-50 border border-success-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-sm font-bold text-success-800">
                    {createdRows.length}명의 학생 등록이 완료되었습니다.
                  </div>
                  <p className="text-xs text-success-700">
                    생성된 로그인 아이디와 출석번호(PIN) 표를 저장해 학부모·학생에게 안내하세요.
                    {academy?.join_code ? ` (학원 코드: ${academy.join_code})` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void downloadCreatedStudentsXlsx(
                        createdRows,
                        academy?.name || "",
                        academy?.join_code || ""
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    결과 엑셀 (.xlsx)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadCreatedStudentsCsv(
                        createdRows,
                        academy?.name || "",
                        academy?.join_code || ""
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#d8ceb8] hover:bg-[#fbf8f2] text-slate-800 text-xs font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    결과 CSV (.csv)
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyTsv()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#d8ceb8] hover:bg-[#fbf8f2] text-slate-800 text-xs font-semibold cursor-pointer"
                  >
                    {copiedTsv ? <Check className="w-3.5 h-3.5 text-success-700" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedTsv ? "복사됨" : "표 복사"}
                  </button>
                </div>
              </div>

              <div className="bg-white border border-[#e5dcc9] rounded-xl overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#e5dcc9] bg-[#fbf8f2] text-slate-600">
                      <th className="py-2.5 px-3 font-semibold">이름</th>
                      <th className="py-2.5 px-2 font-semibold">학년</th>
                      <th className="py-2.5 px-2 font-semibold">레벨</th>
                      <th className="py-2.5 px-2 font-semibold">로그인 아이디</th>
                      <th className="py-2.5 px-2 font-semibold">출석번호 (PIN)</th>
                      <th className="py-2.5 px-3 font-semibold">담당 선생님</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5dcc9]">
                    {createdRows.map((u) => (
                      <tr key={u.id} className="hover:bg-[#fbf8f2]">
                        <td className="py-2.5 px-3 font-bold text-slate-900">{u.name}</td>
                        <td className="py-2.5 px-2 text-slate-700">{u.grade_label}</td>
                        <td className="py-2.5 px-2 text-slate-700">{u.level}</td>
                        <td className="py-2.5 px-2 font-mono font-semibold text-[#0284c7]">
                          {u.login_id || "-"}
                        </td>
                        <td className="py-2.5 px-2 font-mono font-bold text-slate-900">
                          {u.pin_code || "-"}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">{u.teacher_name || "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <footer className="bg-white border-t border-[#e5dcc9] px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
          {step === "upload" && (
            <>
              <span className="text-xs text-slate-500">지원 형식: .xlsx, .csv</span>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-[#f2ece1] hover:bg-[#e8dfd1] text-xs font-semibold text-slate-700 cursor-pointer"
              >
                닫기
              </button>
            </>
          )}
          {step === "preview" && (
            <>
              <button
                type="button"
                onClick={() => {
                  setStep("upload");
                  setErrorMsg("");
                }}
                className="px-4 py-2 rounded-lg bg-[#f2ece1] hover:bg-[#e8dfd1] text-xs font-semibold text-slate-700 cursor-pointer"
              >
                다른 파일 선택
              </button>
              <button
                type="button"
                disabled={submitting || stats.selectedValid === 0}
                onClick={() => void handleSubmitBulkCreate()}
                className="px-5 py-2 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {submitting ? "등록 중..." : `선택한 ${stats.selectedValid}명 일괄 등록`}
              </button>
            </>
          )}
          {step === "done" && (
            <>
              <span className="text-xs text-slate-500">등록된 학생은 즉시 로그인할 수 있습니다.</span>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-semibold cursor-pointer"
              >
                완료
              </button>
            </>
          )}
        </footer>
      </div>
    </div>
  );
};
