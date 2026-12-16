import type { Book, StudentUser, TeacherAccount } from "../types";
import type { FileContent, Row, Sheet } from "write-excel-file/browser";

const VALID_GRADE_LABELS = new Set([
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
]);

const SURNAME_INITIAL_OVERRIDES: Record<string, string> = {
  김: "k", 강: "k", 고: "k", 곽: "k", 구: "k", 권: "k", 길: "k", 금: "k",
  박: "p", 배: "p", 백: "p", 변: "p", 방: "p", 봉: "p", 빈: "p",
  이: "l", 임: "l",
  윤: "y", 유: "y", 양: "y", 염: "y", 여: "y", 연: "y", 예: "y", 용: "y", 육: "y",
  오: "o", 안: "a", 엄: "e", 어: "e", 은: "e", 우: "w", 원: "w", 왕: "w", 인: "i",
  류: "r", 라: "r", 로: "r", 도: "d", 동: "d", 두: "d", 태: "t", 탁: "t"
};

const HANGUL_CHO_INITIALS = [
  "g", "k", "n", "d", "t", "r", "m", "b", "p", "s", "s", "", "j", "j", "c", "k", "t", "p", "h"
];

function ieungInitialByJung(jung: number): string {
  if (jung === 0 || jung === 1) return "a";
  if (jung === 2 || jung === 3 || jung === 6 || jung === 7 || jung === 12 || jung === 17) return "y";
  if (jung === 4 || jung === 5 || jung === 18 || jung === 19) return "e";
  if (jung === 8 || jung === 11) return "o";
  if (jung === 9 || jung === 10 || jung === 13 || jung === 14 || jung === 15 || jung === 16) return "w";
  if (jung === 20) return "i";
  return "y";
}

export function generateEnglishInitialsFromName(rawName: string): string {
  const clean = String(rawName || "").normalize("NFC").trim();
  if (!clean) return "stu";

  const hangulChars: string[] = [];
  for (const ch of clean) {
    const code = ch.codePointAt(0) || 0;
    if (code >= 0xac00 && code <= 0xd7a3) {
      hangulChars.push(ch);
      if (hangulChars.length >= 6) break;
    }
  }

  let out = "";
  if (hangulChars.length > 0) {
    out = hangulChars
      .map((ch, idx) => {
        if (idx === 0 && SURNAME_INITIAL_OVERRIDES[ch]) {
          return SURNAME_INITIAL_OVERRIDES[ch];
        }
        const offset = (ch.codePointAt(0) || 0) - 0xac00;
        const cho = Math.floor(offset / 588);
        const jung = Math.floor((offset % 588) / 28);
        if (cho === 11) return ieungInitialByJung(jung);
        return HANGUL_CHO_INITIALS[cho] || "";
      })
      .join("");
  } else {
    const tokens = clean
      .toLowerCase()
      .split(/[\s._-]+/)
      .map((t) => t.replace(/[^a-z0-9]/g, ""))
      .filter(Boolean);
    if (tokens.length >= 2) {
      out = tokens.map((t) => t[0]).join("");
    } else if (tokens.length === 1) {
      out = tokens[0].slice(0, 12);
    }
  }

  const normalized = out.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 20);
  return normalized || "stu";
}

export function normalizeGradeLabel(raw: string): string {
  const s = String(raw || "").normalize("NFC").trim();
  if (!s) return "초등 2학년";
  if (VALID_GRADE_LABELS.has(s)) return s;
  if (/5세|유치.*5|유\s*5/.test(s)) return "유치부 (5세)";
  if (/6세|유치.*6|유\s*6/.test(s)) return "유치부 (6세)";
  if (/7세|유치|유\s*7|미취학/.test(s)) return "유치부 (7세)";

  const midMatch = s.match(/중(?:등|학교)?\s*([1-3])/) || s.match(/^m\s*([1-3])$/i);
  if (midMatch) return `중등 ${midMatch[1]}학년`;
  if (/중등|중학/.test(s)) return "중등 1학년";

  if (/고등|고등학교|^고\s*[1-3]?$|^h\s*[1-3]?$/i.test(s)) return "고등";
  if (/성인|일반|adult/i.test(s)) return "성인·일반";

  const elemMatch =
    s.match(/(?:초등?|e|elem)\s*([1-6])/i) ||
    s.match(/^([1-6])\s*(?:학년)?$/);
  if (elemMatch) return `초등 ${elemMatch[1]}학년`;

  return "초등 2학년";
}

export function normalizeLevel(raw: string, gradeLabel: string): string {
  const s = String(raw || "").trim().toLowerCase();
  if (!s) {
    return String(gradeLabel || "").includes("유치부") ? "Pre-Level" : "Level 2";
  }
  if (/^(pre|pre-?level|프리|파닉스|0)$/.test(s)) return "Pre-Level";
  const m = s.match(/^(?:level|lv|l)?\s*([1-8])$/i);
  if (m) return `Level ${m[1]}`;
  return String(gradeLabel || "").includes("유치부") ? "Pre-Level" : "Level 2";
}

export interface ParsedRawStudentRow {
  rowNumber: number;
  name: string;
  grade: string;
  level: string;
  pin: string;
  loginId: string;
  teacherName: string;
  bookTitle: string;
}

export interface PreviewImportRow {
  rowNumber: number;
  name: string;
  gradeLabel: string;
  level: string;
  pinCode: string;
  explicitLoginId: string;
  previewLoginId: string;
  teacherId: string;
  teacherName: string;
  currentBookId: string;
  bookTitle: string;
  status: "valid" | "duplicate_warning" | "error";
  notes: string[];
  selected: boolean;
}

export interface CreatedStudentRow extends StudentUser {
  teacher_name?: string;
}

function normalizeHeaderKey(raw: string): string {
  return String(raw || "")
    .normalize("NFC")
    .trim()
    .toLowerCase()
    .replace(/[\s_()（）\-./:·]/g, "");
}

const HEADER_ALIASES: Array<{ field: keyof Omit<ParsedRawStudentRow, "rowNumber">; keys: string[] }> = [
  { field: "name", keys: ["이름", "학생이름", "성명", "학생명", "name", "studentname"] },
  { field: "grade", keys: ["학년", "학년반", "반학년", "나이", "연령", "grade", "gradelabel", "age"] },
  { field: "level", keys: ["레벨", "단계", "level", "badalevel"] },
  { field: "pin", keys: ["pin", "초기pin", "출석번호", "출석번호4자리", "비밀번호", "초기비밀번호", "pincode", "password"] },
  { field: "loginId", keys: ["로그인아이디", "아이디", "id", "loginid", "로그인id", "학생아이디"] },
  { field: "teacherName", keys: ["담당선생님", "담당교사", "담당강사", "선생님", "강사", "교사", "teacher", "teachername"] },
  { field: "bookTitle", keys: ["배정원서", "원서", "교재", "원서명", "현재원서", "book", "booktitle", "currentbook"] }
];

function decodeCsvBuffer(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let text = "";
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    try {
      text = new TextDecoder("euc-kr").decode(bytes);
    } catch {
      text = new TextDecoder("utf-8").decode(bytes);
    }
  }
  return text.replace(/^\uFEFF/, "");
}

function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i += 1) {
    const ch = csvText[i];
    if (inQuotes) {
      if (ch === '"') {
        if (csvText[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\r") {
      if (csvText[i + 1] === "\n") i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows.filter((r) => r.some((c) => String(c || "").trim() !== ""));
}

function cellToString(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (val instanceof Date) return "";
  return String(val).normalize("NFC").trim();
}

export async function parseStudentImportFile(file: File): Promise<ParsedRawStudentRow[]> {
  const fileName = String(file.name || "").trim();
  const ext = fileName.split(".").pop()?.toLowerCase() || "";

  if (ext === "xls") {
    throw new Error("구버전 .xls 파일은 엑셀에서 .xlsx 또는 .csv로 다시 저장한 뒤 업로드해 주세요.");
  }

  let tableRows: string[][] = [];
  if (ext === "xlsx") {
    const { readSheet } = await import("read-excel-file/browser");
    const sheetData = await readSheet(file);
    tableRows = sheetData
      .map((r) => r.map((c) => cellToString(c)))
      .filter((r) => r.some((c) => c !== ""));
  } else if (ext === "csv") {
    const buf = await file.arrayBuffer();
    tableRows = parseCsvRows(decodeCsvBuffer(buf));
  } else {
    throw new Error("지원하지 않는 파일 형식입니다. .xlsx 또는 .csv 파일을 선택해 주세요.");
  }

  if (tableRows.length === 0) {
    throw new Error("파일에 데이터가 없습니다.");
  }

  const headerRow = tableRows[0];
  const colIndexMap: Partial<Record<keyof Omit<ParsedRawStudentRow, "rowNumber">, number>> = {};

  headerRow.forEach((cell, colIdx) => {
    const norm = normalizeHeaderKey(cell);
    if (!norm) return;
    for (const def of HEADER_ALIASES) {
      if (colIndexMap[def.field] !== undefined) continue;
      if (def.keys.some((k) => normalizeHeaderKey(k) === norm)) {
        colIndexMap[def.field] = colIdx;
      }
    }
  });

  if (colIndexMap.name === undefined) {
    throw new Error("시트 첫 줄에서 '이름' 열을 찾을 수 없습니다. 제공된 양식을 확인해 주세요.");
  }

  const parsed: ParsedRawStudentRow[] = [];
  for (let rIdx = 1; rIdx < tableRows.length; rIdx += 1) {
    const row = tableRows[rIdx];
    const readCol = (field: keyof Omit<ParsedRawStudentRow, "rowNumber">): string => {
      const idx = colIndexMap[field];
      return idx !== undefined ? String(row[idx] || "").normalize("NFC").trim() : "";
    };

    const rawValues = {
      name: readCol("name"),
      grade: readCol("grade"),
      level: readCol("level"),
      pin: readCol("pin"),
      loginId: readCol("loginId"),
      teacherName: readCol("teacherName"),
      bookTitle: readCol("bookTitle")
    };
    if (Object.values(rawValues).every((v) => v === "")) {
      continue;
    }

    parsed.push({
      rowNumber: rIdx + 1,
      ...rawValues
    });
  }

  if (parsed.length === 0) {
    throw new Error("헤더 아래에 등록할 학생 행이 없습니다.");
  }
  if (parsed.length > 200) {
    throw new Error("한 번에 최대 200명까지 업로드할 수 있습니다.");
  }

  return parsed;
}

export function recomputePreviewLoginIds(
  rows: PreviewImportRow[],
  existingUsers: StudentUser[]
): PreviewImportRow[] {
  const usedIds = new Set(
    existingUsers
      .map((u) => (u.login_id ? u.login_id.trim().toLowerCase() : ""))
      .filter(Boolean)
  );

  return rows.map((row) => {
    if (row.status === "error") {
      return row;
    }
    if (row.explicitLoginId) {
      if (row.selected) {
        usedIds.add(row.explicitLoginId.toLowerCase());
      }
      return { ...row, previewLoginId: row.explicitLoginId };
    }
    const base = generateEnglishInitialsFromName(row.name);
    let cand = base;
    let suffix = 2;
    while (usedIds.has(cand.toLowerCase())) {
      const s = String(suffix);
      cand = `${base.slice(0, Math.max(1, 20 - s.length))}${s}`;
      suffix += 1;
    }
    if (row.selected) {
      usedIds.add(cand.toLowerCase());
    }
    return { ...row, previewLoginId: cand };
  });
}

export function buildImportPreview(
  rawRows: ParsedRawStudentRow[],
  params: {
    existingUsers: StudentUser[];
    teachers: TeacherAccount[];
    books: Book[];
    fallbackTeacherId: string;
  }
): PreviewImportRow[] {
  const { existingUsers, teachers, books, fallbackTeacherId } = params;

  const existingNameGrade = new Set(
    existingUsers.map(
      (u) => `${u.name.normalize("NFC").trim().toLowerCase()}::${normalizeGradeLabel(u.grade_label)}`
    )
  );
  const existingLoginIds = new Set(
    existingUsers
      .map((u) => (u.login_id ? u.login_id.trim().toLowerCase() : ""))
      .filter(Boolean)
  );

  const teacherByName = new Map<string, TeacherAccount>();
  const teacherByEmail = new Map<string, TeacherAccount>();
  teachers.forEach((t) => {
    if (t.name) teacherByName.set(t.name.normalize("NFC").trim().toLowerCase(), t);
    if (t.email) teacherByEmail.set(t.email.trim().toLowerCase(), t);
  });
  const fallbackTeacher =
    teachers.find((t) => t.id === fallbackTeacherId) || teachers[0] || null;

  const bookByTitle = new Map<string, Book>();
  const bookById = new Map<string, Book>();
  books.forEach((b) => {
    if (b.title) bookByTitle.set(b.title.normalize("NFC").trim().toLowerCase(), b);
    bookById.set(b.id.toLowerCase(), b);
  });

  const seenInFile = new Set<string>();
  const seenExplicitIds = new Set<string>();

  const draft: PreviewImportRow[] = rawRows.map((raw) => {
    const notes: string[] = [];
    let status: "valid" | "duplicate_warning" | "error" = "valid";
    const name = raw.name.slice(0, 30);

    if (!name) {
      status = "error";
      notes.push("이름이 비어 있음");
    }

    const gradeLabel = normalizeGradeLabel(raw.grade);
    const level = normalizeLevel(raw.level, gradeLabel);

    let pinCode = "";
    if (raw.pin) {
      if (/^\d{4}$/.test(raw.pin)) {
        pinCode = raw.pin;
      } else if (/^\d{3}$/.test(raw.pin)) {
        pinCode = raw.pin.padStart(4, "0");
        notes.push("3자리 PIN 앞 0 보정");
      } else {
        status = "error";
        notes.push("PIN은 숫자 4자리여야 함");
      }
    } else {
      notes.push("PIN 빈칸 -> 자동 생성");
    }

    let explicitLoginId = "";
    if (raw.loginId) {
      const sanitized = raw.loginId.replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 30);
      if (!sanitized) {
        status = "error";
        notes.push("아이디는 영문·숫자만 가능");
      } else if (
        existingLoginIds.has(sanitized.toLowerCase()) ||
        seenExplicitIds.has(sanitized.toLowerCase())
      ) {
        status = "error";
        notes.push(`아이디 '${sanitized}' 중복`);
      } else {
        explicitLoginId = sanitized;
        seenExplicitIds.add(sanitized.toLowerCase());
      }
    }

    let resolvedTeacher = fallbackTeacher;
    if (raw.teacherName) {
      const tKey = raw.teacherName.normalize("NFC").trim().toLowerCase();
      const matchedT = teacherByName.get(tKey) || teacherByEmail.get(tKey);
      if (matchedT) {
        resolvedTeacher = matchedT;
      } else {
        notes.push(`교사 '${raw.teacherName}' 미일치 -> 기본 교사 지정`);
      }
    }

    let currentBookId = "";
    let bookTitle = "";
    if (raw.bookTitle) {
      const bKey = raw.bookTitle.normalize("NFC").trim().toLowerCase();
      const matchedBook = bookByTitle.get(bKey) || bookById.get(bKey);
      if (matchedBook) {
        currentBookId = matchedBook.id;
        bookTitle = matchedBook.title;
      } else {
        notes.push(`원서 '${raw.bookTitle}' 미일치 -> 미지정`);
      }
    }

    if (name && status !== "error") {
      const dupKey = `${name.toLowerCase()}::${gradeLabel}`;
      if (existingNameGrade.has(dupKey)) {
        status = "duplicate_warning";
        notes.unshift("동일 이름·학년 재원생 있음");
      } else if (seenInFile.has(dupKey)) {
        status = "duplicate_warning";
        notes.unshift("파일 내 동일 이름·학년 중복");
      }
      seenInFile.add(dupKey);
    }

    const selected = status === "valid";
    return {
      rowNumber: raw.rowNumber,
      name,
      gradeLabel,
      level,
      pinCode,
      explicitLoginId,
      previewLoginId: explicitLoginId,
      teacherId: resolvedTeacher?.id || "",
      teacherName: resolvedTeacher?.name || "",
      currentBookId,
      bookTitle,
      status,
      notes,
      selected
    };
  });

  return recomputePreviewLoginIds(draft, existingUsers);
}

function escapeCsvCell(raw: unknown): string {
  let s = String(raw ?? "");
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",\n\r]/.test(s) || s.startsWith("'")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function triggerCsvDownload(filename: string, rows: Array<Array<string | number>>): void {
  const csvBody = rows.map((r) => r.map((c) => escapeCsvCell(c)).join(",")).join("\r\n");
  const blob = new Blob(["\uFEFF" + csvBody], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const TEMPLATE_HEADERS = ["이름", "학년", "레벨", "초기PIN", "로그인아이디", "담당선생님", "배정원서"];
const TEMPLATE_SAMPLE_ROWS: string[][] = [
  ["김민준", "초등 2학년", "Level 2", "4821", "", "", ""],
  ["이서연", "유치부 (7세)", "Pre-Level", "0735", "", "", ""],
  ["박지우", "초등 4학년", "Level 4", "", "", "", ""]
];

export async function downloadStudentTemplateXlsx(): Promise<void> {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const strCell = (value: string, bold = false) => ({
    value,
    type: String,
    ...(bold ? { fontWeight: "bold" as const } : {})
  });

  const mainRows: Row[] = [
    TEMPLATE_HEADERS.map((h) => strCell(h, true)),
    ...TEMPLATE_SAMPLE_ROWS.map((r) => r.map((v) => strCell(v)))
  ];

  const guideRows: Row[] = [
    [strCell("열 이름", true), strCell("필수 여부", true), strCell("입력 안내", true)],
    [strCell("이름"), strCell("필수"), strCell("학생 이름 (예: 김민준)")],
    [strCell("학년"), strCell("선택 (기본: 초등 2학년)"), strCell("유치부 (5세~7세), 초등 1~6학년, 중등 1~3학년, 고등, 성인·일반 (약칭 초1, 유7 가능)")],
    [strCell("레벨"), strCell("선택 (자동 추론)"), strCell("Pre-Level, Level 1 ~ Level 8 (비워 두면 유치부는 Pre-Level, 그 외는 Level 2)")],
    [strCell("초기PIN"), strCell("선택 (빈칸 시 자동 생성)"), strCell("숫자 4자리 (비워 두면 등록 시 무작위 4자리 또는 지정 번호가 자동 부여됩니다)")],
    [strCell("로그인아이디"), strCell("선택 (빈칸 시 초성 자동)"), strCell("비워 두면 김민준 -> kmj, 중복 시 kmj2 형태로 자동 생성됩니다")],
    [strCell("담당선생님"), strCell("선택"), strCell("학원 선생님 이름 또는 이메일 (미입력 시 현재 로그인한 선생님으로 배정)")],
    [strCell("배정원서"), strCell("선택"), strCell("현재 학원에서 접근 가능한 원서 제목 (미입력 시 원서 미배정)")]
  ];

  const sheets: Sheet<FileContent>[] = [
    {
      sheet: "학생명단",
      data: mainRows,
      columns: [
        { width: 14 },
        { width: 16 },
        { width: 14 },
        { width: 12 },
        { width: 18 },
        { width: 16 },
        { width: 28 }
      ]
    },
    {
      sheet: "작성안내",
      data: guideRows,
      columns: [{ width: 16 }, { width: 26 }, { width: 68 }]
    }
  ];

  await writeXlsxFile(sheets).toFile("bada_student_template.xlsx");
}

export function downloadStudentTemplateCsv(): void {
  triggerCsvDownload("bada_student_template.csv", [
    TEMPLATE_HEADERS,
    ...TEMPLATE_SAMPLE_ROWS
  ]);
}

export async function downloadCreatedStudentsXlsx(
  created: CreatedStudentRow[],
  academyName: string,
  joinCode: string
): Promise<void> {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const strCell = (value: string, bold = false) => ({
    value,
    type: String,
    ...(bold ? { fontWeight: "bold" as const } : {})
  });

  const headers = ["이름", "학년", "레벨", "로그인아이디", "출석번호(PIN)", "담당선생님", "학원코드"];
  const rows: Row[] = [
    headers.map((h) => strCell(h, true)),
    ...created.map((u) => [
      strCell(u.name || ""),
      strCell(u.grade_label || ""),
      strCell(u.level || ""),
      strCell(u.login_id || ""),
      strCell(u.pin_code || ""),
      strCell(u.teacher_name || ""),
      strCell(joinCode || academyName || "")
    ])
  ];

  await writeXlsxFile(rows, {
    sheet: "등록완료명단",
    columns: [
      { width: 14 },
      { width: 16 },
      { width: 14 },
      { width: 18 },
      { width: 16 },
      { width: 16 },
      { width: 14 }
    ]
  }).toFile("bada_registered_students.xlsx");
}

export function downloadCreatedStudentsCsv(
  created: CreatedStudentRow[],
  academyName: string,
  joinCode: string
): void {
  const headers = ["이름", "학년", "레벨", "로그인아이디", "출석번호(PIN)", "담당선생님", "학원코드"];
  const rows = created.map((u) => [
    u.name || "",
    u.grade_label || "",
    u.level || "",
    u.login_id || "",
    u.pin_code || "",
    u.teacher_name || "",
    joinCode || academyName || ""
  ]);
  triggerCsvDownload("bada_registered_students.csv", [headers, ...rows]);
}

export function formatCreatedStudentsTsv(created: CreatedStudentRow[], joinCode: string): string {
  const header = "이름\t학년\t레벨\t로그인아이디\t출석번호(PIN)\t담당선생님\t학원코드";
  const lines = created.map((u) =>
    [
      u.name || "",
      u.grade_label || "",
      u.level || "",
      u.login_id || "",
      u.pin_code || "",
      u.teacher_name || "",
      joinCode || ""
    ].join("\t")
  );
  return [header, ...lines].join("\n");
}
