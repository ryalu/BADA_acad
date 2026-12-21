import type {
  Book,
  BookLearningGoal,
  BookWorksheets,
  PageIllustration,
  WorksheetChunkItem,
  WorksheetPatternSwap,
  WorksheetSentenceItem,
  WorksheetVocabItem
} from "../../types";
import {
  getBookSentences,
  getSentenceKoreanMeaning,
  isPlaceholderWordMeaning,
  splitBookIntoContextPages
} from "../../utils/bookHelpers";
import { buildBookletImpositionHtml } from "./worksheetBooklet";
import {
  buildWordSearchGrid,
  type PrintableVocabItem
} from "./vocabWorksheetHelpers";
import {
  CALIBRATION_SCRIPT_SNIPPET,
  escHtml,
  renderRuledSvgBlock
} from "./worksheetRuledSvg";
import {
  getBookLevelRank,
  getWorksheetTheme,
  type WorksheetTheme
} from "./worksheetThemes";

export type WorksheetPrintMode =
  | "week1"
  | "week2"
  | "week3"
  | "week4"
  | "book_single"
  | "book_booklet"
  // Legacy compatibility keys mapped cleanly
  | "week3_4_study"
  | "week3_4_test";

export type WorksheetWeekKey = WorksheetPrintMode;
export type WorksheetNameMode = "none" | "blank" | "student";

export interface PrintBookWorksheetOptions {
  weekKey: WorksheetPrintMode;
  targetBook: Book;
  worksheets: BookWorksheets;
  pageIllustrations?: PageIllustration[];
  studentName?: string;
  nameMode?: WorksheetNameMode;
  assetOrigin?: string;
  preOpenedWindow?: Window | null;
}

function toAssetUrl(url: string | null | undefined, origin: string): string {
  const raw = String(url || "").trim();
  if (!raw) return "";
  if (raw.startsWith("http://") || raw.startsWith("https://") || raw.startsWith("data:")) {
    return raw;
  }
  const cleanOrigin = origin.replace(/\/+$/, "");
  if (!cleanOrigin) return raw;
  return `${cleanOrigin}${raw.startsWith("/") ? raw : `/${raw}`}`;
}

function rotateArray<T>(arr: T[], shift: number): T[] {
  if (arr.length <= 1) return [...arr];
  const s = ((shift % arr.length) + arr.length) % arr.length;
  return [...arr.slice(s), ...arr.slice(0, s)];
}

function shuffleChoicesDeterministic(options: string[], seedIdx: number): string[] {
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const o of options) {
    const clean = String(o || "").trim();
    if (!clean) continue;
    const k = clean.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    unique.push(clean);
  }
  return rotateArray(unique, seedIdx + 1);
}

function renderVocabThumb(
  imgUrl: string | null | undefined,
  alt: string,
  origin: string,
  sizePx = 54
): string {
  const abs = toAssetUrl(imgUrl, origin);
  if (!abs) {
    return "";
  }
  return `<img class="vocab-thumb" src="${escHtml(abs)}" alt="${escHtml(alt)}" style="width:${sizePx}px;height:${sizePx}px;" />`;
}

function formatStorySentenceHtml(en: string): string {
  const clean = String(en || "").trim().replace(/\s+/g, " ");
  if (clean.length > 64) {
    const m = /^(.{22,}?[,;])\s+(.{16,})$/.exec(clean);
    if (m) {
      return `${escHtml(m[1])}<br />${escHtml(m[2])}`;
    }
  }
  return escHtml(clean);
}

function normalizeSentenceForLookup(text: string): string {
  return String(text || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function normalizeStoryWordForWorksheet(word: string): string {
  const clean = String(word || "").trim();
  if (/^[A-Z]{2,}(?:'[A-Z]+)?$/.test(clean) && /[AEIOUY]/.test(clean)) {
    return clean.toLowerCase();
  }
  return clean;
}

function detectEffectiveLearningGoal(targetBook: Book): BookLearningGoal {
  const explicitGoal = targetBook.learning_goal;
  if (explicitGoal && explicitGoal !== "story_comprehension") {
    return explicitGoal;
  }
  const sentences = getBookSentences(targetBook);
  if (sentences.length >= 6) {
    const uniqueLetters = new Set<string>();
    for (const s of sentences) {
      const m = /^([A-HJ-Z])(?:[\s,.:;-]|$)/.exec(String(s || "").trim());
      if (m) uniqueLetters.add(m[1]);
    }
    if (uniqueLetters.size >= 6) {
      return "alphabet_phonics";
    }
  }
  return "story_comprehension";
}

function extractNormalizedData(targetBook: Book, ws: BookWorksheets) {
  const sentences = getBookSentences(targetBook);
  const trByNormEn = new Map<string, string>();
  for (const st of targetBook.sentence_translations || []) {
    const k = normalizeSentenceForLookup(st?.en || "");
    const v = String(st?.kr || "").trim();
    if (k && v) trByNormEn.set(k, v);
  }
  const vocabByLower = new Map<string, { meaning_kr: string; phonetic?: string }>();
  for (const bv of targetBook.vocab || []) {
    const k = String(bv?.word || bv?.surface || "").replace(/[^a-zA-Z]/g, "").toLowerCase();
    const mk = String(bv?.meaning_kr || "").trim();
    if (k && mk && !isPlaceholderWordMeaning(mk)) {
      vocabByLower.set(k, { meaning_kr: mk, phonetic: bv?.phonetic });
    }
  }
  const resolveTeacherTranslation = (en: string, idxFallback = -1, existingKr = ""): string => {
    const exact = trByNormEn.get(normalizeSentenceForLookup(en));
    if (exact) return exact;
    if (idxFallback >= 0 && targetBook.sentence_translations?.[idxFallback]?.kr) {
      const byIdx = String(targetBook.sentence_translations[idxFallback].kr || "").trim();
      if (byIdx) return byIdx;
    }
    return String(existingKr || "").trim();
  };

  const rawVocabItems: WorksheetVocabItem[] =
    Array.isArray(ws.vocab_items) && ws.vocab_items.length
      ? ws.vocab_items
      : (ws.week1?.vocab_test || targetBook.vocab || []).slice(0, 8).map((v: any, idx) => {
          const word = String(v.word || v.surface || "").trim();
          const mid = Math.max(0, Math.floor(word.length / 2));
          return {
            word,
            meaning_kr: String(v.meaning_kr || word),
            phonics_hint: String(v.hint || v.phonetic || ""),
            missing_word:
              word.length >= 2
                ? `${word.slice(0, mid)}_${word.slice(mid + 1)}`
                : word,
            missing_answer: word[mid] || word[0] || "",
            distractors: [idx % 2 === 0 ? "star" : "blue", idx % 2 === 0 ? "moon" : "happy"],
            image_url: v.image_url || null
          };
        });

  const vocabItems: WorksheetVocabItem[] = rawVocabItems
    .map((v) => {
      const normalizedWord = normalizeStoryWordForWorksheet(v.word);
      const lowKey = normalizedWord.replace(/[^a-zA-Z]/g, "").toLowerCase();
      const rawKr = String(v.meaning_kr || "").trim();
      const cleanKr = isPlaceholderWordMeaning(rawKr)
        ? vocabByLower.get(lowKey)?.meaning_kr || normalizedWord
        : rawKr.replace(/\s*\((?:스토리 어휘|원서 어휘|문맥 핵심 어휘)\)\s*/g, "").trim();
      const rawMissing = String(v.missing_word || "").trim();
      const letterIndices: number[] = [];
      for (let i = 0; i < normalizedWord.length; i += 1) {
        if (/[a-zA-Z]/.test(normalizedWord[i])) letterIndices.push(i);
      }
      const pickIdx =
        letterIndices.length > 0
          ? letterIndices[Math.floor(letterIndices.length / 2)]
          : Math.max(0, Math.floor(normalizedWord.length / 2));
      const hasValidMissing =
        normalizedWord.length >= 2 &&
        rawMissing.length === normalizedWord.length &&
        rawMissing.includes("_") &&
        /[a-zA-Z]/.test(normalizedWord[rawMissing.indexOf("_")] || "");
      const safeMissingWord = hasValidMissing
        ? normalizeStoryWordForWorksheet(rawMissing)
        : normalizedWord.length >= 2
          ? `${normalizedWord.slice(0, pickIdx)}_${normalizedWord.slice(pickIdx + 1)}`
          : normalizedWord;
      const safeMissingAnswer = hasValidMissing
        ? normalizedWord[rawMissing.indexOf("_")] || String(v.missing_answer || "")
        : normalizedWord[pickIdx] || String(v.missing_answer || "");
      return {
        ...v,
        word: normalizedWord,
        meaning_kr: cleanKr || normalizedWord,
        missing_word: safeMissingWord,
        missing_answer: safeMissingAnswer
      };
    })
    .filter((v) => v.word.replace(/[^a-zA-Z]/g, "").length >= 2);

  const chunkItems: WorksheetChunkItem[] =
    Array.isArray(ws.chunk_items) && ws.chunk_items.length
      ? ws.chunk_items
      : (ws.week2?.chunk_writing || targetBook.chunks || []).slice(0, 6).map((c: any) => {
          const en = String(c.en || c.text || "").trim();
          const kr = String(c.kr || c.meaning_kr || "").trim();
          const toks = en.split(/\s+/).filter(Boolean);
          const ans = (toks[toks.length - 1] || "").replace(/[^a-zA-Z0-9'-]/g, "");
          return {
            en,
            kr,
            daily_kr: kr,
            scrambled_words: toks.length > 1 ? [...toks.slice(1), toks[0]] : toks,
            blank_en: toks.map((t, ti) => (ti === toks.length - 1 ? "______" : t)).join(" "),
            blank_answer: ans
          };
        });

  const rawSentenceItems: WorksheetSentenceItem[] =
    Array.isArray(ws.sentence_items) && ws.sentence_items.length
      ? ws.sentence_items
      : sentences.slice(0, 8).map((en, idx) => {
          const kr = targetBook.sentence_translations?.[idx]?.kr || "";
          const toks = en.split(/\s+/).filter(Boolean);
          const mid = Math.max(0, Math.floor(toks.length / 2));
          const ans = (toks[mid] || "").replace(/[^a-zA-Z0-9'-]/g, "");
          return {
            page_index: idx,
            en,
            kr,
            daily_kr: kr,
            scrambled_chunks:
              toks.length >= 4
                ? [toks.slice(mid).join(" "), toks.slice(0, mid).join(" ")]
                : [en],
            blank_sentence: toks.map((t, ti) => (ti === mid ? "______" : t)).join(" "),
            blank_answer: ans
          };
        });

  const sentenceItems: WorksheetSentenceItem[] = rawSentenceItems.map((s, idx) => {
    const pageIdx = Number.isFinite(Number(s.page_index)) ? Number(s.page_index) : idx;
    const syncedKr = resolveTeacherTranslation(s.en, pageIdx, s.kr);
    return {
      ...s,
      kr: syncedKr || s.kr,
      daily_kr: syncedKr || s.daily_kr || s.kr
    };
  });

  const tfItems =
    Array.isArray(ws.true_false_items) && ws.true_false_items.length
      ? ws.true_false_items
      : [
          {
            statement_kr: `이 이야기의 제목은 《${targetBook.title}》입니다.`,
            statement_en: `The story is "${targetBook.title}".`,
            answer: "O" as const
          },
          {
            statement_kr: sentenceItems[0]?.kr || "주인공 친구들이 즐겁게 모험합니다.",
            answer: "O" as const
          },
          {
            statement_kr: "이 책의 제목은 《Magic Dinosaur Park》입니다.",
            statement_en: 'The title of this book is "Magic Dinosaur Park".',
            answer: "X" as const
          },
          {
            statement_kr: sentenceItems[1]?.kr || `이 책에는 '${vocabItems[0]?.word || "friend"}' 단어가 나옵니다.`,
            answer: "O" as const
          }
        ];

  const patternSwaps: WorksheetPatternSwap[] = (
    Array.isArray(ws.pattern_swaps) && ws.pattern_swaps.length
      ? ws.pattern_swaps
      : [
          {
            base_en: sentenceItems[0]?.en || targetBook.title,
            base_kr: sentenceItems[0]?.kr || targetBook.subtitle_kr || "원서 표현을 바꿔 말해요.",
            pattern_en: "I see a ______.",
            pattern_kr: "나는 ______을(를) 보아요.",
            example_en: "I see a dog.",
            example_kr: "강아지를 보아요.",
            swap_options: [
              { word: "dog", meaning_kr: "강아지" },
              { word: "cat", meaning_kr: "고양이" },
              { word: "star", meaning_kr: "별" },
              { word: "moon", meaning_kr: "달" }
            ]
          }
        ]
  ).map((p) => {
    const syncedBaseKr = resolveTeacherTranslation(p.base_en, -1, p.base_kr);
    return {
      ...p,
      base_kr: syncedBaseKr || p.base_kr
    };
  });

  const qaItems =
    Array.isArray(ws.qa_items) && ws.qa_items.length
      ? ws.qa_items
      : [
          {
            question_en: "Who is in the story?",
            question_kr: "이야기에 누가 나오나요?",
            starter_en: "I see ",
            sample_en: ""
          },
          {
            question_en: "What did you like in the story?",
            question_kr: "이야기에서 가장 기억에 남는 것은 무엇인가요?",
            starter_en: "I like ",
            sample_en: ""
          }
        ];

  const miniPrompts =
    Array.isArray(ws.mini_story_prompts) && ws.mini_story_prompts.length
      ? ws.mini_story_prompts
      : [
          {
            prompt_kr: "오늘 내가 본 멋진 장면을 영어로 써 보세요.",
            prompt_en: "Write one sentence about what you see!",
            starter_en: patternSwaps[0]?.pattern_en || "I see a ______."
          },
          {
            prompt_kr: "내가 이야기 속 주인공이 되어 한 문장을 이어 써 보세요.",
            prompt_en: "What happens next in your story?",
            starter_en: "Together, we "
          }
        ];

  return {
    vocabItems,
    chunkItems,
    sentenceItems,
    tfItems,
    patternSwaps,
    qaItems,
    miniPrompts
  };
}

function renderSheetHeader({
  bookTitle,
  weekNum,
  dayNum,
  theme,
  nameMode,
  studentName
}: {
  bookTitle: string;
  weekNum: number;
  dayNum: number;
  theme: WorksheetTheme;
  nameMode: WorksheetNameMode;
  studentName: string;
}): string {
  const nameBlock =
    nameMode === "none"
      ? `<div class="header-date">Date: ____ . __ . __</div>`
      : nameMode === "blank"
        ? `<div class="header-meta-row"><span>Name: ____________</span><span>Date: ____ . __ . __</span></div>`
        : `<div class="header-meta-row"><span>Name: <strong>${escHtml(studentName)}</strong></span><span>Date: ____ . __ . __</span></div>`;

  return `
    <header class="sheet-header" style="border-bottom-color:${theme.primary};">
      <div class="header-left">
        <span class="header-icon">${theme.headerBadgeSvg}</span>
        <div>
          <div class="header-book">${escHtml(bookTitle)}</div>
        </div>
      </div>
      <div class="header-right">
        <div class="day-pill" style="background:${theme.accentBg};color:${theme.primaryDark};border-color:${theme.softBorder};">
          Week ${weekNum} · Day ${dayNum}
        </div>
        ${nameBlock}
      </div>
    </header>`;
}

function renderSheetFooter(theme: WorksheetTheme, pageLabel: string): string {
  return `
    <footer class="sheet-footer">
      <div class="footer-motif">${theme.motifSvg}</div>
      <div class="footer-page" style="color:${theme.primaryDark};">${escHtml(pageLabel)}</div>
    </footer>`;
}

function wrapWorksheetPage({
  bookTitle,
  weekNum,
  dayNum,
  theme,
  nameMode,
  studentName,
  pageLabel,
  bodyHtml
}: {
  bookTitle: string;
  weekNum: number;
  dayNum: number;
  theme: WorksheetTheme;
  nameMode: WorksheetNameMode;
  studentName: string;
  pageLabel: string;
  bodyHtml: string;
}): string {
  return `
    <section class="sheet-page">
      ${renderSheetHeader({ bookTitle, weekNum, dayNum, theme, nameMode, studentName })}
      <div class="sheet-body">${bodyHtml}</div>
      ${renderSheetFooter(theme, pageLabel)}
    </section>`;
}

function deterministicDerangement<T>(arr: T[], seed = 1): T[] {
  if (arr.length <= 1) return [...arr];
  const indexed = arr.map((item, idx) => ({ item, idx }));
  let s = ((seed * 2654435761) >>> 0) || 1;
  for (let i = indexed.length - 1; i > 0; i -= 1) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = indexed[i];
    indexed[i] = indexed[j];
    indexed[j] = tmp;
  }
  // Eliminate fixed points so no item aligns straight across from its own match.
  for (let i = 0; i < indexed.length; i += 1) {
    if (indexed[i].idx === i) {
      const swapWith = (i + 1) % indexed.length;
      const tmp = indexed[i];
      indexed[i] = indexed[swapWith];
      indexed[swapWith] = tmp;
    }
  }
  return indexed.map((x) => x.item);
}

function renderMatchingColumns(
  leftItems: { labelHtml: string }[],
  rightItems: { labelHtml: string }[],
  seed = 7
): string {
  const rightRotated = deterministicDerangement(rightItems, seed + leftItems.length * 13);
  return `
    <div class="match-grid">
      <div class="match-col">
        ${leftItems
          .map(
            (it) => `
            <div class="match-card">
              <div class="match-content">${it.labelHtml}</div>
              <span class="match-dot"></span>
            </div>`
          )
          .join("")}
      </div>
      <div class="match-col">
        ${rightRotated
          .map(
            (it) => `
            <div class="match-card match-card-right">
              <span class="match-dot"></span>
              <div class="match-content">${it.labelHtml}</div>
            </div>`
          )
          .join("")}
      </div>
    </div>`;
}

interface AlphabetPhonicsEntry {
  letterUpper: string;
  letterLower: string;
  pairLabel: string;
  word: string;
  meaning_kr: string;
  sentenceEn: string;
  sentenceKr: string;
  thumbHtml: string;
}

const ALPHA_BEGINNER_GLOSSARY: Record<string, string> = {
  all: "모두",
  apple: "사과",
  pie: "파이",
  bit: "베어 물다",
  bite: "베어 물다",
  cut: "자르다",
  dealt: "나누어 주다",
  deal: "나누어 주다",
  eat: "먹다",
  ate: "먹었다",
  fought: "다투다",
  fight: "싸우다",
  got: "얻다",
  get: "얻다",
  had: "가지다",
  have: "가지다",
  joined: "함께하다",
  kept: "간직하다",
  longed: "간절히 바라다",
  mourned: "슬퍼하다",
  nodded: "끄덕이다",
  opened: "열다",
  peered: "들여다보다",
  quartered: "네 조각내다",
  ran: "달리다",
  sang: "노래하다",
  took: "집어 들다",
  viewed: "바라보다",
  wanted: "원하다",
  share: "나누다",
  shares: "나누다",
  slice: "조각"
};

const ALPHA_CONFUSABLE_MAP: Record<string, string[]> = {
  A: ["a", "e", "o", "u"],
  B: ["b", "d", "p", "q"],
  C: ["c", "e", "o", "s"],
  D: ["d", "b", "p", "q"],
  E: ["e", "c", "a", "o"],
  F: ["f", "t", "l", "r"],
  G: ["g", "q", "p", "y"],
  H: ["h", "n", "b", "k"],
  I: ["i", "l", "j", "t"],
  J: ["j", "i", "g", "y"],
  K: ["k", "h", "x", "r"],
  L: ["l", "i", "t", "h"],
  M: ["m", "n", "w", "u"],
  N: ["n", "m", "u", "h"],
  O: ["o", "a", "c", "e"],
  P: ["p", "q", "b", "d"],
  Q: ["q", "p", "g", "d"],
  R: ["r", "n", "f", "t"],
  S: ["s", "z", "c", "x"],
  T: ["t", "f", "l", "i"],
  U: ["u", "v", "n", "w"],
  V: ["v", "u", "w", "y"],
  W: ["w", "m", "v", "u"],
  X: ["x", "z", "k", "s"],
  Y: ["y", "v", "j", "g"],
  Z: ["z", "s", "x", "n"]
};

const ALPHA_STOP_WORDS = new Set([
  "it", "in", "on", "at", "to", "of", "for", "by", "the", "and", "or", "is", "are", "was", "were", "all"
]);

function extractAlphabetPhonicsEntries(
  targetBook: Book,
  words: WorksheetVocabItem[],
  origin: string
): AlphabetPhonicsEntry[] {
  const vocabByLower = new Map<string, WorksheetVocabItem>();
  for (const w of words) {
    const k = String(w.word || "").replace(/[^a-zA-Z]/g, "").toLowerCase();
    if (k && !vocabByLower.has(k)) vocabByLower.set(k, w);
  }
  for (const bv of targetBook.vocab || []) {
    const k = String(bv.word || bv.surface || "").replace(/[^a-zA-Z]/g, "").toLowerCase();
    const mk = String(bv.meaning_kr || "").trim();
    if (k && mk && !isPlaceholderWordMeaning(mk) && !vocabByLower.has(k)) {
      vocabByLower.set(k, {
        word: normalizeStoryWordForWorksheet(bv.surface || bv.word || k),
        meaning_kr: mk,
        phonics_hint: bv.phonetic || "",
        missing_word: k,
        missing_answer: k[0] || "",
        distractors: []
      });
    }
  }

  const resolveWordMeaning = (cleanWordLower: string, sentenceKrFallback = ""): string => {
    const v = vocabByLower.get(cleanWordLower);
    if (v && v.meaning_kr && !isPlaceholderWordMeaning(v.meaning_kr) && v.meaning_kr.toLowerCase() !== cleanWordLower) {
      return v.meaning_kr;
    }
    if (ALPHA_BEGINNER_GLOSSARY[cleanWordLower]) {
      return ALPHA_BEGINNER_GLOSSARY[cleanWordLower];
    }
    if (sentenceKrFallback) {
      return sentenceKrFallback;
    }
    return cleanWordLower;
  };

  const byLetter = new Map<string, AlphabetPhonicsEntry>();
  const sentences = getBookSentences(targetBook);

  sentences.forEach((s, sIdx) => {
    const cleanToks = s.split(/\s+/).map((t) => t.replace(/[^a-zA-Z]/g, "")).filter(Boolean);
    const sentenceKr = getSentenceKoreanMeaning(targetBook, s, sIdx);

    if (cleanToks.length >= 2 && cleanToks[0].length === 1) {
      const singleLeadingLetters = cleanToks.filter((t) => t.length === 1 && t === t.toUpperCase());
      const contentCandidates = cleanToks.filter((t) => t.length >= 2 && !ALPHA_STOP_WORDS.has(t.toLowerCase()));
      const lettersToRegister = singleLeadingLetters.length > 0 ? singleLeadingLetters : [cleanToks[0].toUpperCase()];

      for (const rawCh of lettersToRegister) {
        const upper = rawCh.toUpperCase();
        if (byLetter.has(upper)) continue;
        const pickedRaw =
          cleanToks.find((w, idx) => idx > 0 && w.toLowerCase().startsWith(upper.toLowerCase()) && w.length >= 2) ||
          contentCandidates[0] ||
          cleanToks.find((w) => w.length >= 2) ||
          upper;
        const cleanWord = normalizeStoryWordForWorksheet(pickedRaw);
        const low = cleanWord.toLowerCase();
        const matchedV = vocabByLower.get(low);
        byLetter.set(upper, {
          letterUpper: upper,
          letterLower: upper.toLowerCase(),
          pairLabel: `${upper} ${upper.toLowerCase()}`,
          word: matchedV?.word || cleanWord,
          meaning_kr: resolveWordMeaning(low, sentenceKr),
          sentenceEn: s,
          sentenceKr,
          thumbHtml: renderVocabThumb(matchedV?.image_url, cleanWord, origin, 46)
        });
      }
    }
  });

  for (const w of words) {
    const ch = String(w.word || "").replace(/[^a-zA-Z]/g, "").slice(0, 1).toUpperCase();
    if (!ch || byLetter.has(ch)) continue;
    const cleanWord = normalizeStoryWordForWorksheet(w.word);
    byLetter.set(ch, {
      letterUpper: ch,
      letterLower: ch.toLowerCase(),
      pairLabel: `${ch} ${ch.toLowerCase()}`,
      word: cleanWord,
      meaning_kr: resolveWordMeaning(cleanWord.toLowerCase()),
      sentenceEn: cleanWord,
      sentenceKr: resolveWordMeaning(cleanWord.toLowerCase()),
      thumbHtml: renderVocabThumb(w.image_url, cleanWord, origin, 46)
    });
  }

  return Array.from(byLetter.values()).slice(0, 26);
}

function sliceAlphabetWeekEntries(allEntries: AlphabetPhonicsEntry[], weekNum: 1 | 2 | 3 | 4): AlphabetPhonicsEntry[] {
  if (allEntries.length === 0) return [];
  const total = allEntries.length;
  const start = Math.floor(((weekNum - 1) * total) / 4);
  const end = Math.floor((weekNum * total) / 4);
  const slice = allEntries.slice(start, Math.max(start + 1, end));
  if (slice.length >= 5 || total <= slice.length) {
    return slice;
  }
  const padded = [...slice];
  const seen = new Set(padded.map((it) => it.letterUpper));
  for (let i = 0; i < total && padded.length < 5; i += 1) {
    const candidate = allEntries[(start + padded.length + i) % total];
    if (!seen.has(candidate.letterUpper)) {
      seen.add(candidate.letterUpper);
      padded.push(candidate);
    }
  }
  return padded;
}

function extractAlphabetWordSearchPool(
  targetBook: Book,
  weekEntries: AlphabetPhonicsEntry[],
  allEntries: AlphabetPhonicsEntry[],
  vocabItems: WorksheetVocabItem[],
  weekNum: 1 | 2 | 3 | 4
): PrintableVocabItem[] {
  const candidates: PrintableVocabItem[] = [];
  const seen = new Set<string>();

  const pushCandidate = (rawWord: string, meaningKr: string) => {
    const norm = normalizeStoryWordForWorksheet(rawWord).replace(/[^a-zA-Z]/g, "");
    const low = norm.toLowerCase();
    if (low.length < 3 || low.length > 10 || ALPHA_STOP_WORDS.has(low) || seen.has(low)) return;
    seen.add(low);
    const glossaryKr = ALPHA_BEGINNER_GLOSSARY[low];
    const resolvedMeaning =
      meaningKr && !isPlaceholderWordMeaning(meaningKr) && meaningKr.toLowerCase() !== low
        ? meaningKr
        : glossaryKr || low;
    candidates.push({
      id: `ws_${weekNum}_${low}`,
      word: low,
      displayWord: low,
      meaningKr: resolvedMeaning
    });
  };

  for (const e of weekEntries) {
    pushCandidate(e.word, e.meaning_kr);
  }
  if (weekNum === 4) {
    for (const e of rotateArray(allEntries, 2)) {
      if (candidates.length >= 8) break;
      pushCandidate(e.word, e.meaning_kr);
    }
  }
  for (const v of vocabItems) {
    if (candidates.length >= 8) break;
    pushCandidate(v.word, v.meaning_kr);
  }
  for (const e of allEntries) {
    if (candidates.length >= 8) break;
    pushCandidate(e.word, e.meaning_kr);
  }
  const sentences = getBookSentences(targetBook);
  for (const s of sentences) {
    if (candidates.length >= 8) break;
    const toks = s.split(/\s+/).map((t) => t.replace(/[^a-zA-Z]/g, "")).filter(Boolean);
    for (const t of toks) {
      if (candidates.length >= 8) break;
      pushCandidate(t, "");
    }
  }

  return candidates.slice(0, 7);
}

function renderAlphabetWordSearchBlock({
  stepNum,
  titleText,
  items,
  theme,
  seed
}: {
  stepNum: number;
  titleText: string;
  items: PrintableVocabItem[];
  theme: WorksheetTheme;
  seed: number;
}): string {
  const ws = buildWordSearchGrid(items, seed);
  return `
    <div class="q-block">
      <div class="q-title"><span class="q-num" style="background:${theme.primary};">${stepNum}</span> ${escHtml(titleText)}</div>
      <div class="alpha-ws-wrap">
        <table class="alpha-ws-table" style="border-color:${theme.primary};">
          <tbody>
            ${ws.grid
              .map(
                (row) =>
                  `<tr>${row.map((ch) => `<td class="alpha-ws-cell">${escHtml(ch)}</td>`).join("")}</tr>`
              )
              .join("")}
          </tbody>
        </table>
        <div class="alpha-ws-checklist">
          ${ws.placedItems
            .map((p) => {
              const hint = p.meaningKr && p.meaningKr.toLowerCase() !== p.displayWord.toLowerCase()
                ? `<span class="kr-small">${escHtml(p.meaningKr)}</span>`
                : "";
              return `
                <div class="alpha-ws-item" style="border-color:${theme.softBorder};background:${theme.softBg};">
                  <div style="display:flex;align-items:center;gap:8px;">
                    <span class="alpha-check-box" style="border-color:${theme.primary};"></span>
                    <span class="en-chunk">${escHtml(p.displayWord)}</span>
                  </div>
                  ${hint}
                </div>`;
            })
            .join("")}
        </div>
      </div>
    </div>
    <div class="q-block">
      <div class="q-title"><span class="q-num" style="background:${theme.primary};">${stepNum + 1}</span> 워드서치에서 찾은 단어 2개를 4선 노트에 바르게 써 보세요.</div>
      <div class="two-col">
        ${renderRuledSvgBlock({ text: "", showShadow: false, fontSize: 28, maxChars: 14, svgWidth: 245, theme })}
        ${renderRuledSvgBlock({ text: "", showShadow: false, fontSize: 28, maxChars: 14, svgWidth: 245, theme })}
      </div>
    </div>`;
}

function renderAlphabetLetterHuntHtml({
  stepNum,
  targetEntry,
  theme,
  seed
}: {
  stepNum: number;
  targetEntry: AlphabetPhonicsEntry;
  theme: WorksheetTheme;
  seed: number;
}): string {
  const upper = targetEntry.letterUpper;
  const lower = targetEntry.letterLower;
  const rawConfusables = ALPHA_CONFUSABLE_MAP[upper] || [lower, "b", "d", "p"];
  const decoyChars = rawConfusables.filter((c) => c.toLowerCase() !== lower);
  const decoys = [
    ...decoyChars.map((c) => c.toUpperCase()),
    ...decoyChars.map((c) => c.toLowerCase()),
    upper === "M" ? "W" : "M",
    lower === "n" ? "u" : "n"
  ].filter((c) => c !== upper && c !== lower);

  const cells: string[] = [];
  for (let i = 0; i < 40; i += 1) {
    if (i % 5 === 1 || i % 11 === 4) {
      cells.push(upper);
    } else if (i % 5 === 3 || i % 13 === 7) {
      cells.push(lower);
    } else {
      cells.push(decoys[(i * 3 + seed) % decoys.length] || "o");
    }
  }
  const rotated = rotateArray(cells, seed);

  return `
    <div class="q-block">
      <div class="q-title"><span class="q-num" style="background:${theme.primary};">${stepNum}</span> 숨어 있는 알파벳 <strong>${escHtml(upper)} · ${escHtml(lower)}</strong> 를 모두 찾아 동그라미 ○ 하세요!</div>
      <div class="alpha-hunt-grid">
        ${rotated
          .map(
            (ch) =>
              `<div class="alpha-hunt-cell" style="border-color:${theme.softBorder};">${escHtml(ch)}</div>`
          )
          .join("")}
      </div>
      <div class="alpha-hunt-tally" style="border-color:${theme.softBorder};background:${theme.softBg};">
        찾은 대문자 <strong>${escHtml(upper)}</strong> : ( &nbsp;&nbsp;&nbsp; )개 &nbsp;&nbsp;|&nbsp;&nbsp; 찾은 소문자 <strong>${escHtml(lower)}</strong> : ( &nbsp;&nbsp;&nbsp; )개
      </div>
    </div>`;
}

function renderAlphabetTrainBlock({
  stepNum,
  titleText,
  startCode,
  count,
  blankOffsets,
  lowercase,
  theme
}: {
  stepNum: number;
  titleText: string;
  startCode: number;
  count: number;
  blankOffsets: Set<number>;
  lowercase: boolean;
  theme: WorksheetTheme;
}): string {
  const cars = Array.from({ length: count }, (_, idx) => {
    const ch = String.fromCharCode(startCode + idx);
    const shown = lowercase ? ch.toLowerCase() : ch.toUpperCase();
    const isBlank = blankOffsets.has(idx);
    return `<div class="alpha-train-car${isBlank ? " alpha-train-blank" : ""}" style="border-color:${isBlank ? theme.primary : theme.softBorder};">${isBlank ? "&nbsp;" : escHtml(shown)}</div>`;
  }).join("");

  return `
    <div class="q-block">
      <div class="q-title"><span class="q-num" style="background:${theme.primary};">${stepNum}</span> ${escHtml(titleText)}</div>
      <div class="alpha-train-grid">${cars}</div>
    </div>`;
}

function renderAlphabetFullMatrixHtml({
  lowercase,
  blankIndices,
  theme
}: {
  lowercase: boolean;
  blankIndices: Set<number>;
  theme: WorksheetTheme;
}): string {
  const cells = Array.from({ length: 26 }, (_, idx) => {
    const ch = String.fromCharCode(65 + idx);
    const shown = lowercase ? ch.toLowerCase() : ch;
    const isBlank = blankIndices.has(idx);
    return `<div class="alpha-az-cell${isBlank ? " alpha-az-blank" : ""}" style="border-color:${isBlank ? theme.primary : theme.softBorder};">${isBlank ? "&nbsp;" : escHtml(shown)}</div>`;
  });
  cells.unshift(
    `<div class="alpha-az-cell alpha-az-finish" style="border-color:${theme.softBorder};background:${theme.softBg};color:${theme.primaryDark};">START</div>`
  );
  cells.push(
    `<div class="alpha-az-cell alpha-az-finish" style="border-color:${theme.softBorder};background:${theme.softBg};color:${theme.primaryDark};">FINISH!</div>`
  );
  return `<div class="alpha-az-grid">${cells.join("")}</div>`;
}

function buildAlphabetPlayfulWeekPages({
  weekNum,
  targetBook,
  data,
  theme,
  nameMode,
  studentName,
  origin
}: {
  weekNum: 1 | 2 | 3 | 4;
  targetBook: Book;
  data: ReturnType<typeof extractNormalizedData>;
  theme: WorksheetTheme;
  nameMode: WorksheetNameMode;
  studentName: string;
  origin: string;
}): string[] {
  const allEntries = extractAlphabetPhonicsEntries(targetBook, data.vocabItems, origin);
  const wEntries = sliceAlphabetWeekEntries(allEntries, weekNum);
  const pairSet = wEntries.slice(0, 5);
  const traceSet = wEntries.slice(0, 4);
  const wsItems = extractAlphabetWordSearchPool(targetBook, wEntries, allEntries, data.vocabItems, weekNum);
  const allStoryLines = getBookSentences(targetBook).map((en, idx) => ({
    en,
    kr: getSentenceKoreanMeaning(targetBook, en, idx)
  }));
  const weekLineStart = Math.floor(((weekNum - 1) * allStoryLines.length) / 4);
  const weekRhythmLines = (allStoryLines.slice(weekLineStart, weekLineStart + 4).length >= 2
    ? allStoryLines.slice(weekLineStart, weekLineStart + 4)
    : allStoryLines.slice(0, 4)
  ).slice(0, 4);

  const buildPage = (dayNum: number, pageLabel: string, bodyHtml: string) =>
    wrapWorksheetPage({
      bookTitle: targetBook.title,
      weekNum,
      dayNum,
      theme,
      nameMode,
      studentName,
      pageLabel,
      bodyHtml
    });

  // Day 1 (all weeks): Uppercase <-> Lowercase line matching + 3-line tracing
  const day1 = buildPage(
    1,
    `Week ${weekNum} · Day 1`,
    `
      <div class="q-block">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> 같은 알파벳의 대문자(큰 글자)와 소문자(작은 글자)를 선으로 이어 보세요.</div>
        ${renderMatchingColumns(
          pairSet.map((it) => ({
            labelHtml: `<span class="en-word-big">${escHtml(it.letterUpper)}</span>${
              it.meaning_kr && it.meaning_kr.length <= 12 && it.meaning_kr !== it.word
                ? ` <span class="kr-small" style="margin-left:8px;">(${escHtml(it.meaning_kr)})</span>`
                : ""
            }`
          })),
          pairSet.map((it) => ({
            labelHtml: `<span class="en-word-big">${escHtml(it.letterLower)}</span>`
          })),
          weekNum * 19 + 3
        )}
      </div>
      <div class="q-block">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">2</span> 대·소문자 짝꿍을 소리 내어 읽으며 4선 노트에 바르게 따라 써 보세요.</div>
        <div class="two-col">
          ${traceSet
            .map(
              (it) => `
              <div class="trace-card" style="border-color:${theme.softBorder};background:${theme.softBg};">
                <div class="trace-head">
                  <strong class="en-chunk">${escHtml(it.pairLabel)}</strong>
                  <span class="kr-small">${escHtml(it.word)} · ${escHtml(it.meaning_kr)}</span>
                </div>
                ${renderRuledSvgBlock({ text: `${it.letterUpper}${it.letterLower} ${it.word}`, showShadow: true, fontSize: 27, maxChars: 16, svgWidth: 245, theme })}
              </div>`
            )
            .join("")}
        </div>
      </div>`
  );

  if (weekNum === 1) {
    const day2 = buildPage(
      2,
      "Week 1 · Day 2",
      `
        <div class="q-block">
          <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> Circle the matching lowercase! 대문자와 짝꿍인 소문자에 동그라미 ○ 하세요.</div>
          <div class="list-stack">
            ${traceSet
              .map((it, idx) => {
                const rawChoices = ALPHA_CONFUSABLE_MAP[it.letterUpper] || [it.letterLower, "b", "d", "p"];
                const choices = shuffleChoicesDeterministic(rawChoices, idx + 1);
                return `
                  <div class="choice-row" style="border-color:${theme.softBorder};">
                    <div class="choice-prompt">
                      <span class="en-word-big">${escHtml(it.letterUpper)}</span>
                      ${
                        it.meaning_kr && it.meaning_kr.length <= 12 && it.meaning_kr !== it.word
                          ? `<span class="kr-small">(${escHtml(it.meaning_kr)})</span>`
                          : ""
                      }
                    </div>
                    <div class="choice-pills">
                      ${choices.map((c) => `<span class="circle-opt">${escHtml(c)}</span>`).join("")}
                    </div>
                  </div>`;
              })
              .join("")}
          </div>
        </div>
        <div class="q-block">
          <div class="q-title"><span class="q-num" style="background:${theme.primary};">2</span> Trace the alphabet pairs and story words.</div>
          <div class="two-col">
            ${traceSet
              .map(
                (it) => `
                <div class="trace-card" style="border-color:${theme.softBorder};background:${theme.softBg};">
                  <div class="trace-head"><strong class="kr-label">${escHtml(it.meaning_kr)}</strong></div>
                  ${renderRuledSvgBlock({ text: `${it.letterUpper}${it.letterLower} ${it.word}`, showShadow: true, fontSize: 27, maxChars: 16, svgWidth: 245, theme })}
                </div>`
              )
              .join("")}
          </div>
        </div>`
    );

    const day3 = buildPage(
      3,
      "Week 1 · Day 3",
      `
        <div class="q-block">
          <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> 첫소리 알파벳(대·소문자)과 원서 단어를 선으로 이어 보세요.</div>
          ${renderMatchingColumns(
            traceSet.map((it) => ({
              labelHtml: `<span class="en-word-big">${escHtml(it.pairLabel)}</span>`
            })),
            traceSet.map((it) => ({
              labelHtml: `<div class="match-left-row">${it.thumbHtml}<span class="en-chunk">${escHtml(it.word)}</span> <span class="kr-small">(${escHtml(it.meaning_kr)})</span></div>`
            }))
          )}
        </div>
        ${renderAlphabetLetterHuntHtml({ stepNum: 2, targetEntry: wEntries[1] || wEntries[0], theme, seed: 3 })}`
    );

    const day4 = buildPage(
      4,
      "Week 1 · Day 4",
      renderAlphabetWordSearchBlock({
        stepNum: 1,
        titleText: "Word Search! 아래 원서 단어들을 퍼즐에서 찾아 선을 그어 보세요.",
        items: wsItems,
        theme,
        seed: 101
      })
    );

    const day5 = buildPage(
      5,
      "Week 1 · Day 5 (Review)",
      `
        ${renderAlphabetTrainBlock({
          stepNum: 1,
          titleText: "알파벳 대문자 기차의 빈 칸에 알맞은 글자를 채워 보세요. (A ~ H)",
          startCode: 65,
          count: 8,
          blankOffsets: new Set([1, 3, 5, 6]),
          lowercase: false,
          theme
        })}
        ${renderAlphabetTrainBlock({
          stepNum: 2,
          titleText: "알파벳 소문자 기차의 빈 칸도 채워 보세요. (a ~ h)",
          startCode: 65,
          count: 8,
          blankOffsets: new Set([0, 2, 4, 7]),
          lowercase: true,
          theme
        })}
        <div class="q-block">
          <div class="q-title"><span class="q-num" style="background:${theme.primary};">3</span> 대문자 옆에 짝꿍 소문자를 4선 노트에 크게 써 보세요.</div>
          <div class="two-col">
            ${traceSet
              .map(
                (it) => `
                <div class="trace-card" style="border-color:${theme.softBorder};background:${theme.softBg};">
                  <div class="trace-head">
                    <strong class="en-word-big">${escHtml(it.letterUpper)}</strong>
                    <span class="kr-small">짝꿍 소문자 쓰기</span>
                  </div>
                  ${renderRuledSvgBlock({ text: it.letterLower, showShadow: true, fontSize: 31, maxChars: 10, svgWidth: 245, theme })}
                </div>`
              )
              .join("")}
          </div>
        </div>`
    );

    return [day1, day2, day3, day4, day5];
  }

  if (weekNum === 2) {
    const allChoicesPool = ["A", "B", "D", "F", "G", "H", "J", "K", "L", "M", "P", "R", "S", "T"];
    const day2 = buildPage(
      2,
      "Week 2 · Day 2",
      `
        <div class="q-block">
          <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> Beginning Sound! 단어를 보고 알맞은 첫소리 알파벳에 동그라미 ○ 하세요.</div>
          <div class="list-stack">
            ${traceSet
              .map((it, idx) => {
                const candidates = allChoicesPool.filter((ch) => ch !== it.letterUpper);
                const d1 = candidates[(idx * 3 + 1) % candidates.length] || "A";
                const d2 =
                  candidates[(idx * 3 + 5) % candidates.length] !== d1
                    ? candidates[(idx * 3 + 5) % candidates.length]
                    : candidates[(idx * 3 + 6) % candidates.length] || "M";
                const choices = shuffleChoicesDeterministic(
                  [`${it.letterUpper} ${it.letterLower}`, `${d1} ${d1.toLowerCase()}`, `${d2} ${d2.toLowerCase()}`],
                  idx + 5
                );
                return `
                  <div class="choice-row" style="border-color:${theme.softBorder};">
                    <div class="choice-prompt">
                      ${it.thumbHtml}
                      <span class="en-chunk">${escHtml(it.word)}</span>
                      <span class="kr-small">(${escHtml(it.meaning_kr)})</span>
                    </div>
                    <div class="choice-pills">
                      ${choices.map((c) => `<span class="circle-opt">${escHtml(c)}</span>`).join("")}
                    </div>
                  </div>`;
              })
              .join("")}
          </div>
        </div>
        <div class="q-block">
          <div class="q-title"><span class="q-num" style="background:${theme.primary};">2</span> Read and trace each letter and word neatly.</div>
          <div class="two-col">
            ${traceSet
              .map(
                (it) => `
                <div class="trace-card" style="border-color:${theme.softBorder};background:${theme.softBg};">
                  <div class="trace-head"><strong class="kr-label">${escHtml(it.meaning_kr)}</strong></div>
                  ${renderRuledSvgBlock({ text: `${it.letterUpper}${it.letterLower} ${it.word}`, showShadow: true, fontSize: 27, maxChars: 16, svgWidth: 245, theme })}
                </div>`
              )
              .join("")}
          </div>
        </div>`
    );

    const day3 = buildPage(
      3,
      "Week 2 · Day 3",
      `
        <div class="q-block">
          <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> 소문자와 같은 알파벳 대문자를 찾아 동그라미 ○ 해 보세요.</div>
          <div class="list-stack">
            ${traceSet
              .map((it, idx) => {
                const rawLowers = ALPHA_CONFUSABLE_MAP[it.letterUpper] || [it.letterLower, "b", "d", "p"];
                const choices = shuffleChoicesDeterministic(
                  rawLowers.map((c) => c.toUpperCase()),
                  idx + 9
                );
                return `
                  <div class="choice-row" style="border-color:${theme.softBorder};">
                    <div class="choice-prompt">
                      <span class="en-word-big">${escHtml(it.letterLower)}</span>
                      <span class="kr-small">(${escHtml(it.meaning_kr)})</span>
                    </div>
                    <div class="choice-pills">
                      ${choices.map((c) => `<span class="circle-opt">${escHtml(c)}</span>`).join("")}
                    </div>
                  </div>`;
              })
              .join("")}
          </div>
        </div>
        ${renderAlphabetLetterHuntHtml({ stepNum: 2, targetEntry: wEntries[2] || wEntries[0], theme, seed: 7 })}`
    );

    const day4 = buildPage(
      4,
      "Week 2 · Day 4",
      renderAlphabetWordSearchBlock({
        stepNum: 1,
        titleText: "Word Search Puzzle! 그림책 속 영어 단어를 찾아보세요.",
        items: wsItems,
        theme,
        seed: 202
      })
    );

    const day5 = buildPage(
      5,
      "Week 2 · Day 5 (Review)",
      `
        <div class="q-block">
          <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> 원서 문장을 리듬에 맞춰 3번 소리 내어 읽고 □에 표시(✓)해 보세요.</div>
          <div class="list-stack">
            ${weekRhythmLines
              .slice(0, 3)
              .map(
                (s) => `
                <div class="speak-card" style="border-color:${theme.softBorder};background:${theme.softBg};">
                  <div class="speak-top">
                    <strong class="kr-big-prompt">${escHtml(s.en)} <span class="kr-small">(${escHtml(s.kr)})</span></strong>
                    <div class="check-trio"><span>□</span><span>□</span><span>□</span></div>
                  </div>
                  ${renderRuledSvgBlock({ text: s.en, showShadow: true, fontSize: 24, maxChars: 34, svgWidth: 490, theme })}
                </div>`
              )
              .join("")}
          </div>
        </div>
        ${renderAlphabetTrainBlock({
          stepNum: 2,
          titleText: "알파벳 대문자 기차 이어 달리기! (I ~ P)",
          startCode: 73,
          count: 8,
          blankOffsets: new Set([1, 3, 5, 7]),
          lowercase: false,
          theme
        })}`
    );

    return [day1, day2, day3, day4, day5];
  }

  if (weekNum === 3) {
    const day2 = buildPage(
      2,
      "Week 3 · Day 2",
      `
        <div class="q-block">
          <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> Missing First Letter! 빈 칸에 첫 글자를 써 넣고 단어를 따라 써 보세요.</div>
          <div class="list-stack">
            ${traceSet
              .map((it) => {
                const rest = it.word.length >= 2 ? it.word.slice(1) : "";
                return `
                  <div class="missing-row" style="border-color:${theme.softBorder};">
                    <div class="missing-left">
                      ${it.thumbHtml}
                      <div>
                        <div class="kr-label">${escHtml(it.meaning_kr)}</div>
                        <div class="missing-word">_${escHtml(rest)}</div>
                      </div>
                    </div>
                    <div class="missing-write">
                      ${renderRuledSvgBlock({ text: "", showShadow: false, fontSize: 30, maxChars: 14, svgWidth: 235, theme })}
                    </div>
                  </div>`;
              })
              .join("")}
          </div>
        </div>
        ${renderAlphabetLetterHuntHtml({ stepNum: 2, targetEntry: wEntries[1] || wEntries[0], theme, seed: 11 })}`
    );

    const day3 = buildPage(
      3,
      "Week 3 · Day 3",
      renderAlphabetWordSearchBlock({
        stepNum: 1,
        titleText: "BADA 워드서치 놀이! 가로·세로 숨은 영단어를 모두 찾아보세요.",
        items: wsItems,
        theme,
        seed: 303
      })
    );

    const favEntry = wEntries[0] || allEntries[0];
    const day4 = buildPage(
      4,
      "Week 3 · Day 4",
      `
        <div class="q-block q-block-grow">
          <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> Draw the story scene for "${escHtml(favEntry?.pairLabel || "A a")}"! 장면을 자유롭게 그려 보세요.</div>
          <div class="draw-frame" style="border-color:${theme.primary};">
            <div class="draw-corner-hint" style="color:${theme.primaryDark};">${escHtml(favEntry?.sentenceEn || "")}</div>
          </div>
        </div>
        <div class="q-block">
          <div class="q-title"><span class="q-num" style="background:${theme.primary};">2</span> 오늘 배운 알파벳과 단어를 크게 써 보세요.</div>
          ${renderRuledSvgBlock({ text: favEntry ? `${favEntry.letterUpper}${favEntry.letterLower} ${favEntry.word}` : "", showShadow: true, fontSize: 28, maxChars: 24, minLines: 1, svgWidth: 490, theme })}
        </div>`
    );

    const matchLines = weekRhythmLines.slice(0, 4);
    const day5 = buildPage(
      5,
      "Week 3 · Day 5 (Review)",
      `
        ${renderAlphabetTrainBlock({
          stepNum: 1,
          titleText: "알파벳 마지막 기차를 완성해 보세요! (Q ~ Z)",
          startCode: 81,
          count: 10,
          blankOffsets: new Set([1, 3, 5, 7, 8]),
          lowercase: false,
          theme
        })}
        <div class="q-block">
          <div class="q-title"><span class="q-num" style="background:${theme.primary};">2</span> 책 속 영어 표현과 우리말 뜻을 선으로 이어 보세요.</div>
          ${renderMatchingColumns(
            matchLines.map((l) => ({ labelHtml: `<span class="en-chunk">${escHtml(l.en)}</span>` })),
            matchLines.map((l) => ({ labelHtml: `<span class="kr-label">${escHtml(l.kr)}</span>` }))
          )}
        </div>`
    );

    return [day1, day2, day3, day4, day5];
  }

  // Week 4 (Mastery A-Z, a-z, Final Word Search, Tricky Review)
  const trickyPairs = ["B", "D", "P", "Q"]
    .map((ch) => allEntries.find((e) => e.letterUpper === ch) || {
      letterUpper: ch,
      letterLower: ch.toLowerCase(),
      pairLabel: `${ch} ${ch.toLowerCase()}`,
      word: ch === "B" ? "ball" : ch === "D" ? "dog" : ch === "P" ? "pie" : "queen",
      meaning_kr: ch === "B" ? "공" : ch === "D" ? "강아지" : ch === "P" ? "파이" : "여왕",
      sentenceEn: "",
      sentenceKr: "",
      thumbHtml: ""
    });

  const day2 = buildPage(
    2,
    "Week 4 · Day 2",
    `
      <div class="q-block">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> A부터 Z까지 빠진 대문자 알파벳을 채워 완성해 보세요!</div>
        ${renderAlphabetFullMatrixHtml({
          lowercase: false,
          blankIndices: new Set([1, 3, 6, 9, 11, 13, 15, 17, 20, 23, 25]),
          theme
        })}
      </div>
      <div class="q-block">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">2</span> 헷갈리기 쉬운 알파벳 대문자를 반듯하게 써 보세요.</div>
        <div class="two-col">
          ${trickyPairs
            .map(
              (tp) => `
              <div class="trace-card" style="border-color:${theme.softBorder};background:${theme.softBg};">
                <div class="trace-head"><strong class="en-chunk">${escHtml(tp.letterUpper)}</strong> <span class="kr-small">(${escHtml(tp.word)})</span></div>
                ${renderRuledSvgBlock({ text: `${tp.letterUpper} ${tp.letterUpper}`, showShadow: true, fontSize: 30, maxChars: 12, svgWidth: 245, theme })}
              </div>`
            )
            .join("")}
        </div>
      </div>`
  );

  const day3 = buildPage(
    3,
    "Week 4 · Day 3",
    `
      <div class="q-block">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> a부터 z까지 빠진 소문자 알파벳을 채워 완성해 보세요!</div>
        ${renderAlphabetFullMatrixHtml({
          lowercase: true,
          blankIndices: new Set([1, 3, 5, 6, 9, 12, 15, 16, 20, 24]),
          theme
        })}
      </div>
      <div class="q-block">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">2</span> 헷갈리기 쉬운 소문자(b·d·p·q)를 크게 따라 써 보세요.</div>
        <div class="two-col">
          ${trickyPairs
            .map(
              (tp) => `
              <div class="trace-card" style="border-color:${theme.softBorder};background:${theme.softBg};">
                <div class="trace-head"><strong class="en-chunk">${escHtml(tp.letterUpper)} → ${escHtml(tp.letterLower)}</strong></div>
                ${renderRuledSvgBlock({ text: `${tp.letterLower} ${tp.letterLower}`, showShadow: true, fontSize: 30, maxChars: 12, svgWidth: 245, theme })}
              </div>`
            )
            .join("")}
        </div>
      </div>`
  );

  const day4 = buildPage(
    4,
    "Week 4 · Day 4",
    renderAlphabetWordSearchBlock({
      stepNum: 1,
      titleText: "Final Word Search! 책 전체의 핵심 영어 단어를 모두 찾아보세요.",
      items: wsItems,
      theme,
      seed: 404
    })
  );

  const day5 = buildPage(
    5,
    "Week 4 · Day 5 (Final Review)",
    `
      <div class="q-block">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> 헷갈리기 쉬운 대문자·소문자 짝꿍을 정확히 선으로 이어 보세요.</div>
        ${renderMatchingColumns(
          trickyPairs.map((tp) => ({ labelHtml: `<span class="en-word-big">${escHtml(tp.letterUpper)}</span>` })),
          trickyPairs.map((tp) => ({ labelHtml: `<span class="en-word-big">${escHtml(tp.letterLower)}</span>` }))
        )}
      </div>
      <div class="q-block">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">2</span> 원서의 처음과 마지막 대표 문장을 3번 소리 내어 읽고 □에 표시(✓)해 보세요.</div>
        <div class="list-stack">
          ${(allStoryLines.length >= 2
            ? [allStoryLines[0], allStoryLines[allStoryLines.length - 1]]
            : weekRhythmLines.length
              ? weekRhythmLines
              : allStoryLines
          )
            .slice(0, 2)
            .map(
              (s) => `
              <div class="speak-card" style="border-color:${theme.softBorder};background:${theme.softBg};">
                <div class="speak-top">
                  <strong class="kr-big-prompt">${escHtml(s.en)} <span class="kr-small">(${escHtml(s.kr)})</span></strong>
                  <div class="check-trio"><span>□</span><span>□</span><span>□</span></div>
                </div>
              </div>`
            )
            .join("")}
        </div>
      </div>
      <div class="star-box" style="background:${theme.softBg};border-color:${theme.softBorder};">
        <div class="kr-label">알파벳 원서 한 권 완주! 별 5개를 색칠해 주세요.</div>
        <div class="stars-row" style="color:${theme.primary};">☆ &nbsp; ☆ &nbsp; ☆ &nbsp; ☆ &nbsp; ☆</div>
      </div>`
  );

  return [day1, day2, day3, day4, day5];
}

function buildWeek1Pages({
  targetBook,
  data,
  theme,
  nameMode,
  studentName,
  origin
}: {
  targetBook: Book;
  data: ReturnType<typeof extractNormalizedData>;
  theme: WorksheetTheme;
  nameMode: WorksheetNameMode;
  studentName: string;
  origin: string;
}): string[] {
  const words = data.vocabItems;
  const setA = words.slice(0, 4);
  const setB = words.slice(4, 8).length >= 2 ? words.slice(4, 8) : words.slice(0, 4);
  const levelRank = getBookLevelRank(targetBook.level);
  const supportEarlyShadow = levelRank <= 3;
  const learningGoal = detectEffectiveLearningGoal(targetBook);

  if (learningGoal === "alphabet_phonics") {
    return buildAlphabetPlayfulWeekPages({
      weekNum: 1,
      targetBook,
      data,
      theme,
      nameMode,
      studentName,
      origin
    });
  }

  // Week 1 · Day 1 (KR): 그림-단어 선 잇기 + 그림자 따라쓰기
  const day1 = wrapWorksheetPage({
    bookTitle: targetBook.title,
    weekNum: 1,
    dayNum: 1,
    theme,
    nameMode,
    studentName,
    pageLabel: "Week 1 · Day 1",
    bodyHtml: `
      <div class="q-block">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> 그림과 뜻을 보고 알맞은 영단어와 선으로 이어 보세요.</div>
        ${renderMatchingColumns(
          setA.map((w) => ({
            labelHtml: `<div class="match-left-row">${renderVocabThumb(w.image_url, w.word, origin, 54)}<span class="kr-label">${escHtml(w.meaning_kr)}</span></div>`
          })),
          setA.map((w) => ({
            labelHtml: `<span class="en-word-big">${escHtml(w.word)}</span>`
          }))
        )}
      </div>
      <div class="q-block">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">2</span> 큰 소리로 읽으며 그림자 글씨를 따라 써 보세요.</div>
        <div class="two-col">
          ${setA
            .map(
              (w) => `
              <div class="trace-card" style="border-color:${theme.softBorder};background:${theme.softBg};">
                <div class="trace-head">
                  <strong class="kr-label">${escHtml(w.meaning_kr)}</strong>
                  <span class="en-chip">${escHtml(w.word)}</span>
                </div>
                ${renderRuledSvgBlock({ text: w.word, showShadow: true, fontSize: 31, maxChars: 14, svgWidth: 245, theme })}
              </div>`
            )
            .join("")}
        </div>
      </div>`
  });

  // Week 1 · Day 2 (EN): Circle the matching word. + Read and trace.
  const day2 = wrapWorksheetPage({
    bookTitle: targetBook.title,
    weekNum: 1,
    dayNum: 2,
    theme,
    nameMode,
    studentName,
    pageLabel: "Week 1 · Day 2",
    bodyHtml: `
      <div class="q-block">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> Circle the matching word.</div>
        <div class="list-stack">
          ${setB
            .map((w, idx) => {
              const choices = shuffleChoicesDeterministic([w.word, ...(w.distractors || [])], idx);
              return `
                <div class="choice-row" style="border-color:${theme.softBorder};">
                  <div class="choice-prompt">
                    ${renderVocabThumb(w.image_url, w.word, origin, 54)}
                    <span class="kr-label">${escHtml(w.meaning_kr)}</span>
                  </div>
                  <div class="choice-pills">
                    ${choices.map((c) => `<span class="circle-opt">${escHtml(c)}</span>`).join("")}
                  </div>
                </div>`;
            })
            .join("")}
        </div>
      </div>
      <div class="q-block">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">2</span> Read and trace.</div>
        <div class="two-col">
          ${setB
            .map(
              (w) => `
              <div class="trace-card" style="border-color:${theme.softBorder};background:${theme.softBg};">
                <div class="trace-head">
                  <strong class="kr-label">${escHtml(w.meaning_kr)}</strong>
                </div>
                ${renderRuledSvgBlock({ text: w.word, showShadow: true, fontSize: 31, maxChars: 14, svgWidth: 245, theme })}
              </div>`
            )
            .join("")}
        </div>
      </div>`
  });

  // Week 1 · Day 3 (KR): 빠진 알파벳 채우기 + 따라 쓰기
  const day3Words = words.slice(0, 5);
  const day3 = wrapWorksheetPage({
    bookTitle: targetBook.title,
    weekNum: 1,
    dayNum: 3,
    theme,
    nameMode,
    studentName,
    pageLabel: "Week 1 · Day 3",
    bodyHtml: `
      <div class="q-block q-block-grow">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> 알맞은 알파벳을 채우고 4선 노트에 직접 써 보세요.</div>
        <div class="list-stack list-stack-grow">
          ${day3Words
            .map(
              (w) => `
              <div class="missing-row" style="border-color:${theme.softBorder};">
                <div class="missing-left">
                  ${renderVocabThumb(w.image_url, w.word, origin, 52)}
                  <div>
                    <div class="kr-label">${escHtml(w.meaning_kr)}</div>
                    <div class="missing-word">${escHtml(w.missing_word)}</div>
                  </div>
                </div>
                <div class="missing-write">
                  ${renderRuledSvgBlock({ text: "", showShadow: false, fontSize: 30, maxChars: 14, svgWidth: 235, theme })}
                </div>
              </div>`
            )
            .join("")}
        </div>
      </div>`
  });

  // Week 1 · Day 4 (EN): Look at the meaning and write the word.
  const day4Words = words.slice(0, 6);
  const bankWords = rotateArray(day4Words.map((w) => w.word), 2);
  const day4 = wrapWorksheetPage({
    bookTitle: targetBook.title,
    weekNum: 1,
    dayNum: 4,
    theme,
    nameMode,
    studentName,
    pageLabel: "Week 1 · Day 4",
    bodyHtml: `
      <div class="word-bank" style="background:${theme.softBg};border-color:${theme.softBorder};">
        <span class="bank-title" style="color:${theme.primaryDark};">Word Box</span>
        <div class="bank-chips">
          ${bankWords.map((bw) => `<span class="bank-chip">${escHtml(bw)}</span>`).join("")}
        </div>
      </div>
      <div class="q-block q-block-grow">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> ${
          day4Words.some((w) => w.image_url)
            ? "Look at the picture and write the English word."
            : "우리말 뜻을 보고 Word Box에서 알맞은 영어 단어를 찾아 써 보세요."
        }</div>
        <div class="two-col two-col-grow">
          ${day4Words
            .map(
              (w) => `
              <div class="trace-card" style="border-color:${theme.softBorder};">
                <div class="trace-head">
                  ${renderVocabThumb(w.image_url, w.word, origin, 48)}
                  <strong class="kr-label">${escHtml(w.meaning_kr)}</strong>
                </div>
                ${renderRuledSvgBlock({
                  text: "",
                  showShadow: false,
                  fontSize: 30,
                  maxChars: 14,
                  svgWidth: 235,
                  theme
                })}
              </div>`
            )
            .join("")}
        </div>
      </div>`
  });

  // Week 1 · Day 5 (KR · 복습)
  const day5Match = words.slice(0, 4);
  const day5Circle = words.slice(3, 6).length ? words.slice(3, 6) : words.slice(0, 3);
  const day5 = wrapWorksheetPage({
    bookTitle: targetBook.title,
    weekNum: 1,
    dayNum: 5,
    theme,
    nameMode,
    studentName,
    pageLabel: "Week 1 · Day 5 (Review)",
    bodyHtml: `
      <div class="q-block">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> 이번 주 단어를 알맞은 뜻과 선으로 이어 보세요.</div>
        ${renderMatchingColumns(
          day5Match.map((w) => ({
            labelHtml: `<div class="match-left-row">${renderVocabThumb(w.image_url, w.word, origin, 46)}<span class="kr-label">${escHtml(w.meaning_kr)}</span></div>`
          })),
          day5Match.map((w) => ({
            labelHtml: `<span class="en-word-big">${escHtml(w.word)}</span>`
          }))
        )}
      </div>
      <div class="q-block">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">2</span> 뜻에 맞는 단어에 동그라미 ○ 해 보세요.</div>
        <div class="list-stack">
          ${day5Circle
            .map((w, idx) => {
              const opts = shuffleChoicesDeterministic([w.word, ...(w.distractors || [])], idx + 2);
              return `
                <div class="choice-row" style="border-color:${theme.softBorder};">
                  <span class="kr-label">${escHtml(w.meaning_kr)}</span>
                  <div class="choice-pills">
                    ${opts.map((c) => `<span class="circle-opt">${escHtml(c)}</span>`).join("")}
                  </div>
                </div>`;
            })
            .join("")}
        </div>
      </div>
      <div class="q-block">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">3</span> 내가 기억하는 단어 2개를 직접 써 보세요.</div>
        <div class="two-col">
          ${renderRuledSvgBlock({ text: "", showShadow: false, fontSize: 30, maxChars: 14, svgWidth: 245, theme })}
          ${renderRuledSvgBlock({ text: "", showShadow: false, fontSize: 30, maxChars: 14, svgWidth: 245, theme })}
        </div>
      </div>`
  });

  return [day1, day2, day3, day4, day5];
}

function buildWeek2Pages({
  targetBook,
  data,
  pageIllustrations,
  theme,
  nameMode,
  studentName,
  origin
}: {
  targetBook: Book;
  data: ReturnType<typeof extractNormalizedData>;
  pageIllustrations: PageIllustration[];
  theme: WorksheetTheme;
  nameMode: WorksheetNameMode;
  studentName: string;
  origin: string;
}): string[] {
  const chunks = data.chunkItems;
  const setA = chunks.slice(0, 4);
  const levelRank = getBookLevelRank(targetBook.level);
  const supportEarlyShadow = levelRank <= 3;
  const learningGoal = detectEffectiveLearningGoal(targetBook);

  if (learningGoal === "alphabet_phonics") {
    return buildAlphabetPlayfulWeekPages({
      weekNum: 2,
      targetBook,
      data,
      theme,
      nameMode,
      studentName,
      origin
    });
  }

  let day1: string;
  if (learningGoal === "sight_fluency") {
    day1 = wrapWorksheetPage({
      bookTitle: targetBook.title,
      weekNum: 2,
      dayNum: 1,
      theme,
      nameMode,
      studentName,
      pageLabel: "Week 2 · Day 1",
      bodyHtml: `
        <div class="q-block q-block-grow">
          <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> 호흡 덩어리( / )를 느끼며 3번 유창하게 소리 내어 읽고 □에 체크(✓)해 보세요.</div>
          <div class="list-stack list-stack-grow">
            ${setA
              .map(
                (c) => `
                <div class="speak-card" style="border-color:${theme.softBorder};background:${theme.softBg};">
                  <div class="speak-top">
                    <strong class="kr-big-prompt">/ ${escHtml(c.en)} / <span class="kr-small">(${escHtml(c.daily_kr || c.kr)})</span></strong>
                    <div class="check-trio"><span>□</span><span>□</span><span>□</span></div>
                  </div>
                  ${renderRuledSvgBlock({
                    text: c.en,
                    showShadow: supportEarlyShadow,
                    fontSize: 26,
                    maxChars: 32,
                    svgWidth: 490,
                    theme
                  })}
                </div>`
              )
              .join("")}
          </div>
        </div>`
    });
  } else if (learningGoal === "grammar_expression") {
    day1 = wrapWorksheetPage({
      bookTitle: targetBook.title,
      weekNum: 2,
      dayNum: 1,
      theme,
      nameMode,
      studentName,
      pageLabel: "Week 2 · Day 1",
      bodyHtml: `
        <div class="q-block q-block-grow">
          <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> 문장의 핵심 자리(빈칸)에 알맞은 단어를 채우고 전체 표현을 바르게 써 보세요.</div>
          <div class="list-stack list-stack-grow">
            ${setA
              .map(
                (c, idx) => `
                <div class="trace-card" style="border-color:${theme.softBorder};background:${theme.softBg};">
                  <div class="trace-head">
                    <span class="q-mini-num">${idx + 1}</span>
                    <strong class="kr-label">${escHtml(c.daily_kr || c.kr)}</strong>
                  </div>
                  <div class="blank-line-en">${escHtml(c.blank_en)}</div>
                  ${renderRuledSvgBlock({
                    text: c.en,
                    showShadow: false,
                    fontSize: 25,
                    maxChars: 34,
                    svgWidth: 490,
                    theme
                  })}
                </div>`
              )
              .join("")}
          </div>
        </div>`
    });
  } else {
    // Week 2 · Day 1 (KR): 한-영 덩어리 선 잇기 + 따라 쓰기
    day1 = wrapWorksheetPage({
      bookTitle: targetBook.title,
      weekNum: 2,
      dayNum: 1,
      theme,
      nameMode,
      studentName,
      pageLabel: "Week 2 · Day 1",
      bodyHtml: `
        <div class="q-block">
          <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> 우리말과 같은 뜻의 영어 표현을 선으로 이어 보세요.</div>
          ${renderMatchingColumns(
            setA.map((c) => ({ labelHtml: `<span class="kr-label">${escHtml(c.daily_kr || c.kr)}</span>` })),
            setA.map((c) => ({ labelHtml: `<span class="en-chunk">${escHtml(c.en)}</span>` }))
          )}
        </div>
        <div class="q-block">
          <div class="q-title"><span class="q-num" style="background:${theme.primary};">2</span> 그림자 글씨를 따라 쓰며 소리 내어 읽어 보세요.</div>
          <div class="list-stack">
            ${setA.slice(0, 3)
              .map(
                (c) => `
                <div class="trace-card" style="border-color:${theme.softBorder};background:${theme.softBg};">
                  <div class="trace-head">
                    <strong class="kr-label">${escHtml(c.daily_kr || c.kr)}</strong>
                    <span class="en-chip">${escHtml(c.en)}</span>
                  </div>
                  ${renderRuledSvgBlock({ text: c.en, showShadow: true, fontSize: 27, maxChars: 30, svgWidth: 490, theme })}
                </div>`
              )
              .join("")}
          </div>
        </div>`
    });
  }

  // Week 2 · Day 2 (EN): Look at the picture. Circle the right expression. + Trace.
  const firstScene = toAssetUrl(pageIllustrations[0]?.image_url || theme.coverImageUrl, origin);
  const secondScene = toAssetUrl(
    pageIllustrations[1]?.image_url || pageIllustrations[0]?.image_url || theme.coverImageUrl,
    origin
  );
  const pairChunks = setA.slice(0, 2);
  const pickAltChunk = (targetEn: string, offset: number) => {
    const pool = [...chunks.map((c) => c.en), ...data.vocabItems.map((v) => v.word)].filter(
      (s) => s && s.trim().toLowerCase() !== targetEn.trim().toLowerCase()
    );
    return pool[offset % Math.max(1, pool.length)] || "";
  };
  const altChunkA = pickAltChunk(pairChunks[0]?.en || "", 2);
  const altChunkB = pickAltChunk(pairChunks[1]?.en || "", 3);
  const optsA = shuffleChoicesDeterministic([pairChunks[0]?.en || "", altChunkA], 3);
  const optsB = shuffleChoicesDeterministic([pairChunks[1]?.en || "", altChunkB], 6);

  const day2 = wrapWorksheetPage({
    bookTitle: targetBook.title,
    weekNum: 2,
    dayNum: 2,
    theme,
    nameMode,
    studentName,
    pageLabel: "Week 2 · Day 2",
    bodyHtml: `
      <div class="q-block">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> Look at the picture. Circle the matching English expression.</div>
        <div class="two-col">
          <div class="scene-quiz-card" style="border-color:${theme.softBorder};">
            ${
              firstScene
                ? `<img src="${escHtml(firstScene)}" alt="Scene 1" class="scene-mini-img" />`
                : `<div class="scene-mini-empty">${escHtml(pairChunks[0]?.kr || "")}</div>`
            }
            <div class="kr-caption">${escHtml(pairChunks[0]?.daily_kr || pairChunks[0]?.kr || "")}</div>
            <div class="choice-pills-col">
              ${optsA.map((o) => `<span class="circle-opt">${escHtml(o)}</span>`).join("")}
            </div>
          </div>
          <div class="scene-quiz-card" style="border-color:${theme.softBorder};">
            ${
              secondScene
                ? `<img src="${escHtml(secondScene)}" alt="Scene 2" class="scene-mini-img" />`
                : `<div class="scene-mini-empty">${escHtml(pairChunks[1]?.kr || "")}</div>`
            }
            <div class="kr-caption">${escHtml(pairChunks[1]?.daily_kr || pairChunks[1]?.kr || "")}</div>
            <div class="choice-pills-col">
              ${optsB.map((o) => `<span class="circle-opt">${escHtml(o)}</span>`).join("")}
            </div>
          </div>
        </div>
      </div>
      <div class="q-block">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">2</span> Trace the expressions.</div>
        <div class="list-stack">
          ${setA.slice(0, 2)
            .map(
              (c) => `
              <div class="trace-card" style="border-color:${theme.softBorder};background:${theme.softBg};">
                <div class="trace-head"><strong class="kr-label">${escHtml(c.daily_kr || c.kr)}</strong></div>
                ${renderRuledSvgBlock({ text: c.en, showShadow: true, fontSize: 27, maxChars: 30, svgWidth: 490, theme })}
              </div>`
            )
            .join("")}
        </div>
      </div>`
  });

  // Week 2 · Day 3 (KR): 단어 순서 맞춰 표현 쓰기
  const day3Chunks = chunks.slice(0, 3);
  const day3 = wrapWorksheetPage({
    bookTitle: targetBook.title,
    weekNum: 2,
    dayNum: 3,
    theme,
    nameMode,
    studentName,
    pageLabel: "Week 2 · Day 3",
    bodyHtml: `
      <div class="q-block q-block-grow">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> 섞인 단어 카드를 우리말 뜻 순서에 맞게 배열해 써 보세요.</div>
        <div class="list-stack list-stack-grow">
          ${day3Chunks
            .map(
              (c, idx) => `
              <div class="trace-card" style="border-color:${theme.softBorder};">
                <div class="trace-head">
                  <span class="q-mini-num">${idx + 1}</span>
                  <strong class="kr-label">${escHtml(c.daily_kr || c.kr)}</strong>
                </div>
                <div class="scramble-row">
                  ${(c.scrambled_words || []).map((w) => `<span class="word-tile">${escHtml(w)}</span>`).join("")}
                </div>
                ${renderRuledSvgBlock({ text: "", showShadow: false, fontSize: 28, maxChars: 28, svgWidth: 430, theme })}
              </div>`
            )
            .join("")}
        </div>
      </div>`
  });

  // Week 2 · Day 4 (KR): 우리말 보고 3번 말하기 체크 + 빈칸 완성
  const day4Chunks = chunks.slice(0, 4);
  const day4 = wrapWorksheetPage({
    bookTitle: targetBook.title,
    weekNum: 2,
    dayNum: 4,
    theme,
    nameMode,
    studentName,
    pageLabel: "Week 2 · Day 4",
    bodyHtml: `
      <div class="q-block q-block-grow">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> 우리말을 보고 영어로 3번 말한 뒤 □에 표시(✓)하고 빈칸을 채워 보세요.</div>
        <div class="list-stack list-stack-grow">
          ${day4Chunks
            .map(
              (c) => `
              <div class="speak-card" style="border-color:${theme.softBorder};background:${theme.softBg};">
                <div class="speak-top">
                  <strong class="kr-big-prompt">"${escHtml(c.daily_kr || c.kr)}"</strong>
                  <div class="check-trio"><span>□</span><span>□</span><span>□</span></div>
                </div>
                <div class="blank-line-en">${escHtml(c.blank_en)}</div>
                ${renderRuledSvgBlock({
                  text: "",
                  showShadow: false,
                  fontSize: 28,
                  maxChars: 28,
                  svgWidth: 430,
                  theme
                })}
              </div>`
            )
            .join("")}
        </div>
      </div>`
  });

  // Week 2 · Day 5 (EN · Review)
  const day5Chunks = chunks.slice(0, 4);
  const day5FillChunks = day5Chunks.slice(0, 3);
  const bankChunks = deterministicDerangement(
    day5FillChunks.map((c) => c.blank_answer).filter(Boolean),
    13
  );
  const day5 = wrapWorksheetPage({
    bookTitle: targetBook.title,
    weekNum: 2,
    dayNum: 5,
    theme,
    nameMode,
    studentName,
    pageLabel: "Week 2 · Day 5 (Review)",
    bodyHtml: `
      <div class="q-block">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> Match Korean and English!</div>
        ${renderMatchingColumns(
          day5Chunks.map((c) => ({ labelHtml: `<span class="kr-label">${escHtml(c.daily_kr || c.kr)}</span>` })),
          day5Chunks.map((c) => ({ labelHtml: `<span class="en-chunk">${escHtml(c.en)}</span>` })),
          21
        )}
      </div>
      <div class="q-block">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">2</span> Fill in the missing words.</div>
        <div class="word-bank" style="background:${theme.softBg};border-color:${theme.softBorder};margin-bottom:8px;">
          <span class="bank-title" style="color:${theme.primaryDark};">Word Box</span>
          <div class="bank-chips">
            ${bankChunks.map((bw) => `<span class="bank-chip">${escHtml(bw)}</span>`).join("")}
          </div>
        </div>
        <div class="list-stack">
          ${day5FillChunks
            .map(
              (c) => `
              <div class="trace-card" style="border-color:${theme.softBorder};">
                <div class="kr-label">${escHtml(c.daily_kr || c.kr)}</div>
                <div class="blank-line-en">${escHtml(c.blank_en)}</div>
                ${renderRuledSvgBlock({ text: "", showShadow: false, fontSize: 27, maxChars: 30, svgWidth: 430, theme })}
              </div>`
            )
            .join("")}
        </div>
      </div>`
  });

  return [day1, day2, day3, day4, day5];
}

function buildWeek3Pages({
  targetBook,
  data,
  pageIllustrations,
  theme,
  nameMode,
  studentName,
  origin
}: {
  targetBook: Book;
  data: ReturnType<typeof extractNormalizedData>;
  pageIllustrations: PageIllustration[];
  theme: WorksheetTheme;
  nameMode: WorksheetNameMode;
  studentName: string;
  origin: string;
}): string[] {
  const sents = data.sentenceItems;
  const levelRank = getBookLevelRank(targetBook.level);
  const showShadowW34 = levelRank <= 3;
  const learningGoal = detectEffectiveLearningGoal(targetBook);

  if (learningGoal === "alphabet_phonics") {
    return buildAlphabetPlayfulWeekPages({
      weekNum: 3,
      targetBook,
      data,
      theme,
      nameMode,
      studentName,
      origin
    });
  }

  let day1: string;
  if (learningGoal === "sight_fluency") {
    day1 = wrapWorksheetPage({
      bookTitle: targetBook.title,
      weekNum: 3,
      dayNum: 1,
      theme,
      nameMode,
      studentName,
      pageLabel: "Week 3 · Day 1",
      bodyHtml: `
        <div class="q-block">
          <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> 반복 패턴의 단어를 바꿔 보며 3번 유창하게 소리 내어 읽어 보세요.</div>
          <div class="list-stack">
            ${data.patternSwaps.slice(0, 3)
              .map(
                (ps) => `
                <div class="speak-card" style="border-color:${theme.softBorder};background:${theme.softBg};">
                  <div class="speak-top">
                    <strong class="kr-big-prompt">${escHtml(ps.pattern_en)} <span class="kr-small">(${escHtml(ps.base_kr)})</span></strong>
                    <div class="check-trio"><span>□</span><span>□</span><span>□</span></div>
                  </div>
                  ${renderRuledSvgBlock({ text: ps.example_en || ps.base_en, showShadow: showShadowW34, fontSize: 24, maxChars: 34, svgWidth: 490, theme })}
                </div>`
              )
              .join("")}
          </div>
        </div>
        <div class="q-block">
          <div class="q-title"><span class="q-num" style="background:${theme.primary};">2</span> 오늘의 핵심 문장을 막힘없이 2번 써 보세요.</div>
          <div class="list-stack">
            ${sents.slice(0, 2)
              .map(
                (s) => `
                <div class="trace-card" style="border-color:${theme.softBorder};">
                  <div class="trace-head"><strong class="kr-label">${escHtml(s.kr)}</strong></div>
                  ${renderRuledSvgBlock({ text: s.en, showShadow: showShadowW34, fontSize: 27, maxChars: 30, minLines: 2, svgWidth: 430, theme })}
                </div>`
              )
              .join("")}
          </div>
        </div>`
    });
  } else {
    // Week 3 · Day 1 (KR): 이야기 장면 순서 번호 매기기 + 핵심 문장 쓰기
    const sceneCards = sents.slice(0, 4).map((s, idx) => {
      const pi = Number.isFinite(Number(s.page_index)) ? Number(s.page_index) : idx;
      const illus = pageIllustrations.find((p) => Number(p.page_index) === pi) || pageIllustrations[idx];
      return {
        idx,
        en: s.en,
        kr: s.kr,
        img: toAssetUrl(illus?.image_url || theme.coverImageUrl, origin)
      };
    });
    const mixedScenes = deterministicDerangement(sceneCards, 31);
    const maxOrderLabel = Array.from({ length: mixedScenes.length }, (_, i) => i + 1).join(", ");

    day1 = wrapWorksheetPage({
      bookTitle: targetBook.title,
      weekNum: 3,
      dayNum: 1,
      theme,
      nameMode,
      studentName,
      pageLabel: "Week 3 · Day 1",
      bodyHtml: `
        <div class="q-block">
          <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> 원서 이야기 순서대로 ( ) 안에 ${maxOrderLabel} 번호를 적어 보세요.</div>
          <div class="two-col">
            ${mixedScenes
              .map(
                (sc) => `
                <div class="order-scene-card" style="border-color:${theme.softBorder};">
                  <div class="order-head">
                    <span class="order-circle">( &nbsp;&nbsp; )</span>
                    <span class="kr-small">${escHtml(sc.kr || sc.en)}</span>
                  </div>
                  ${
                    sc.img
                      ? `<img src="${escHtml(sc.img)}" alt="Scene" class="order-thumb" />`
                      : ""
                  }
                </div>`
              )
              .join("")}
          </div>
        </div>
        <div class="q-block">
          <div class="q-title"><span class="q-num" style="background:${theme.primary};">2</span> 이야기 문장을 4선 노트에 바르게 써 보세요.</div>
          <div class="list-stack">
            ${sents.slice(0, 2)
              .map(
                (s) => `
                <div class="trace-card" style="border-color:${theme.softBorder};background:${theme.softBg};">
                  <div class="trace-head">
                    <strong class="kr-label">${escHtml(s.kr)}</strong>
                  </div>
                  ${showShadowW34 ? "" : `<div class="model-line-en">${escHtml(s.en)}</div>`}
                  ${renderRuledSvgBlock({ text: s.en, showShadow: showShadowW34, fontSize: 27, maxChars: 30, svgWidth: 430, theme })}
                </div>`
              )
              .join("")}
          </div>
        </div>`
    });
  }

  // Week 3 · Day 2 (EN): Read and circle O or X. + Write the sentences.
  const day2 = wrapWorksheetPage({
    bookTitle: targetBook.title,
    weekNum: 3,
    dayNum: 2,
    theme,
    nameMode,
    studentName,
    pageLabel: "Week 3 · Day 2",
    bodyHtml: `
      <div class="q-block">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> Read about the story and circle O or X.</div>
        <div class="list-stack">
          ${data.tfItems.slice(0, 4)
            .map(
              (tf, idx) => `
              <div class="tf-row" style="border-color:${theme.softBorder};">
                <div>
                  <div class="tf-kr"><strong>${idx + 1}.</strong> ${escHtml(tf.statement_kr)}</div>
                  ${tf.statement_en ? `<div class="tf-en">${escHtml(tf.statement_en)}</div>` : ""}
                </div>
                <div class="tf-ox"><span>O</span> / <span>X</span></div>
              </div>`
            )
            .join("")}
        </div>
      </div>
      <div class="q-block">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">2</span> Write the story sentences.</div>
        <div class="list-stack">
          ${(sents.slice(2, 4).length ? sents.slice(2, 4) : sents.slice(0, 2))
            .map(
              (s) => `
              <div class="trace-card" style="border-color:${theme.softBorder};background:${theme.softBg};">
                <div class="trace-head"><strong class="kr-label">${escHtml(s.kr)}</strong></div>
                ${showShadowW34 ? "" : `<div class="model-line-en">${escHtml(s.en)}</div>`}
                ${renderRuledSvgBlock({ text: s.en, showShadow: showShadowW34, fontSize: 24, maxChars: 34, svgWidth: 490, theme })}
              </div>`
            )
            .join("")}
        </div>
      </div>`
  });

  // Week 3 · Day 3 (KR): 패턴 바꿔 끼우기
  const swapA = data.patternSwaps[0];
  const swapB =
    data.patternSwaps.length > 1 &&
    data.patternSwaps[1].pattern_en.trim().toLowerCase() !== swapA.pattern_en.trim().toLowerCase()
      ? data.patternSwaps[1]
      : null;
  const swapAHasImgs = (swapA.swap_options || []).some((opt) => Boolean(opt.image_url));
  const day3 = wrapWorksheetPage({
    bookTitle: targetBook.title,
    weekNum: 3,
    dayNum: 3,
    theme,
    nameMode,
    studentName,
    pageLabel: "Week 3 · Day 3",
    bodyHtml: `
      <div class="q-block">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> ${
          swapAHasImgs
            ? "아래 그림 단어를 골라 내 문장으로 바꾸어 써 보세요."
            : "아래 단어 카드 중 하나를 골라 내 문장으로 바꾸어 써 보세요."
        }</div>
        <div class="pattern-box" style="border-color:${theme.softBorder};background:${theme.softBg};">
          <div class="pattern-line-base">${escHtml(swapA.base_en)} <span class="kr-small">(${escHtml(swapA.base_kr)})</span></div>
          <div class="pattern-slot" style="color:${theme.primaryDark};">${escHtml(swapA.pattern_en)}</div>
          <div class="swap-gallery">
            ${(swapA.swap_options || [])
              .slice(0, 4)
              .map(
                (opt) => `
                <div class="swap-card">
                  ${renderVocabThumb(opt.image_url, opt.word, origin, 58)}
                  <div class="swap-word">${escHtml(opt.word)}</div>
                  <div class="swap-kr">${escHtml(opt.meaning_kr)}</div>
                </div>`
              )
              .join("")}
          </div>
          ${renderRuledSvgBlock({ text: swapA.example_en, showShadow: showShadowW34, fontSize: 27, maxChars: 30, svgWidth: 430, theme })}
          ${renderRuledSvgBlock({ text: "", showShadow: false, fontSize: 27, maxChars: 30, svgWidth: 430, theme })}
        </div>
      </div>
      ${
        swapB
          ? `
      <div class="q-block">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">2</span> 또 다른 표현도 내 단어로 바꿔 써 보세요.</div>
        <div class="pattern-box" style="border-color:${theme.softBorder};">
          <div class="pattern-line-base">${escHtml(swapB.base_en)}${swapB.base_kr ? ` <span class="kr-small">(${escHtml(swapB.base_kr)})</span>` : ""}</div>
          <div class="pattern-slot" style="color:${theme.primaryDark};">${escHtml(swapB.pattern_en)}</div>
          ${
            swapB.swap_options && swapB.swap_options.length > 0
              ? `<div class="swap-gallery">
                  ${swapB.swap_options
                    .slice(0, 4)
                    .map(
                      (opt) => `
                      <div class="swap-card">
                        <div class="swap-word">${escHtml(opt.word)}</div>
                        <div class="swap-kr">${escHtml(opt.meaning_kr)}</div>
                      </div>`
                    )
                    .join("")}
                </div>`
              : ""
          }
          ${renderRuledSvgBlock({ text: "", showShadow: false, fontSize: 27, maxChars: 30, minLines: 2, svgWidth: 430, theme })}
        </div>
      </div>`
          : ""
      }`
  });

  // Week 3 · Day 4 (EN): Draw your own picture and write your sentence!
  const day4 = wrapWorksheetPage({
    bookTitle: targetBook.title,
    weekNum: 3,
    dayNum: 4,
    theme,
    nameMode,
    studentName,
    pageLabel: "Week 3 · Day 4",
    bodyHtml: `
      <div class="q-block q-block-grow">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> Draw your own picture and write your English sentence!</div>
        <div class="draw-frame" style="border-color:${theme.primary};">
          <div class="draw-corner-hint" style="color:${theme.primaryDark};">${escHtml(swapA.pattern_en)}</div>
        </div>
      </div>
      <div class="q-block">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">2</span> My Sentence</div>
        ${renderRuledSvgBlock({ text: "", showShadow: false, fontSize: 26, maxChars: 32, minLines: 2, svgWidth: 490, theme })}
      </div>`
  });

  // Week 3 · Day 5 (KR · 복습): 우리말 보고 영어 문장 완성하기
  const day5Sents = sents.slice(0, 3);
  const bankWords = rotateArray(day5Sents.map((s) => s.blank_answer).filter(Boolean), 1);
  const day5 = wrapWorksheetPage({
    bookTitle: targetBook.title,
    weekNum: 3,
    dayNum: 5,
    theme,
    nameMode,
    studentName,
    pageLabel: "Week 3 · Day 5 (Review)",
    bodyHtml: `
      <div class="word-bank" style="background:${theme.softBg};border-color:${theme.softBorder};">
        <span class="bank-title" style="color:${theme.primaryDark};">Word Box</span>
        <div class="bank-chips">
          ${bankWords.map((bw) => `<span class="bank-chip">${escHtml(bw)}</span>`).join("")}
        </div>
      </div>
      <div class="q-block q-block-grow">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> 우리말 뜻을 보고 원서 문장을 바르게 완성해 보세요.</div>
        <div class="list-stack list-stack-grow">
          ${day5Sents
            .map(
              (s) => `
              <div class="trace-card" style="border-color:${theme.softBorder};">
                <div class="kr-label" style="margin-bottom:4px;">${escHtml(s.daily_kr || s.kr)}</div>
                <div class="blank-line-en">${escHtml(s.blank_sentence)}</div>
                ${renderRuledSvgBlock({
                  text: "",
                  showShadow: false,
                  fontSize: 28,
                  maxChars: 28,
                  svgWidth: 430,
                  theme
                })}
              </div>`
            )
            .join("")}
        </div>
      </div>`
  });

  return [day1, day2, day3, day4, day5];
}

function buildWeek4Pages({
  targetBook,
  data,
  theme,
  nameMode,
  studentName,
  origin = ""
}: {
  targetBook: Book;
  data: ReturnType<typeof extractNormalizedData>;
  theme: WorksheetTheme;
  nameMode: WorksheetNameMode;
  studentName: string;
  origin?: string;
}): string[] {
  const sents = data.sentenceItems;
  const levelRank = getBookLevelRank(targetBook.level);
  const showShadowW34 = levelRank <= 3;
  const learningGoal = detectEffectiveLearningGoal(targetBook);

  if (learningGoal === "alphabet_phonics") {
    return buildAlphabetPlayfulWeekPages({
      weekNum: 4,
      targetBook,
      data,
      theme,
      nameMode,
      studentName,
      origin
    });
  }

  let day1: string;
  if (learningGoal === "grammar_expression") {
    const coreExprs =
      targetBook.core_expressions && targetBook.core_expressions.length > 0
        ? targetBook.core_expressions.slice(0, 3)
        : data.patternSwaps.slice(0, 3).map((p, idx) => ({
            rank: idx + 1,
            expression: p.pattern_en,
            meaning_kr: p.pattern_kr,
            pattern_note: p.example_en
          }));
    day1 = wrapWorksheetPage({
      bookTitle: targetBook.title,
      weekNum: 4,
      dayNum: 1,
      theme,
      nameMode,
      studentName,
      pageLabel: "Week 4 · Day 1",
      bodyHtml: `
        <div class="q-block q-block-grow">
          <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> 원서의 핵심 표현 구조를 활용해 나만의 새로운 영어 문장을 영작해 보세요.</div>
          <div class="list-stack list-stack-grow">
            ${coreExprs
              .map(
                (expr, idx) => `
                <div class="trace-card" style="border-color:${theme.softBorder};background:${theme.softBg};">
                  <div class="trace-head">
                    <span class="q-mini-num">${idx + 1}</span>
                    <strong class="en-chunk">${escHtml(expr.expression)}</strong>
                    <span class="kr-small">${escHtml(expr.meaning_kr)}</span>
                  </div>
                  ${expr.pattern_note ? `<div class="kr-small" style="margin-bottom:4px;">활용 예: ${escHtml(expr.pattern_note)}</div>` : ""}
                  ${renderRuledSvgBlock({
                    text: "",
                    showShadow: false,
                    fontSize: 24,
                    maxChars: 34,
                    svgWidth: 490,
                    theme
                  })}
                </div>`
              )
              .join("")}
          </div>
        </div>`
    });
  } else {
    // Week 4 · Day 1 (EN): Put the parts in order and write the sentence.
    day1 = wrapWorksheetPage({
      bookTitle: targetBook.title,
      weekNum: 4,
      dayNum: 1,
      theme,
      nameMode,
      studentName,
      pageLabel: "Week 4 · Day 1",
      bodyHtml: `
        <div class="q-block q-block-grow">
          <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> Put the parts in order and write the sentence.</div>
          <div class="list-stack list-stack-grow">
            ${sents.slice(0, 3)
              .map(
                (s, idx) => `
                <div class="trace-card" style="border-color:${theme.softBorder};background:${theme.softBg};">
                  <div class="trace-head">
                    <span class="q-mini-num">${idx + 1}</span>
                    <strong class="kr-label">${escHtml(s.kr)}</strong>
                  </div>
                  <div class="scramble-row">
                    ${(s.scrambled_chunks || []).map((p) => `<span class="word-tile">${escHtml(p)}</span>`).join("")}
                  </div>
                  ${renderRuledSvgBlock({
                    text: "",
                    showShadow: false,
                    fontSize: 28,
                    maxChars: 28,
                    svgWidth: 430,
                    theme
                  })}
                </div>`
              )
              .join("")}
          </div>
        </div>`
    });
  }

  // Week 4 · Day 2 (KR): 고민 없이 한 -> 영 즉답 말하기 & 쓰기
  const recallItems = [
    ...(data.chunkItems.slice(0, 2).map((c) => ({ en: c.en, kr: c.daily_kr || c.kr }))),
    ...(sents.slice(0, 2).map((s) => ({ en: s.en, kr: s.daily_kr || s.kr })))
  ].slice(0, 4);

  const day2 = wrapWorksheetPage({
    bookTitle: targetBook.title,
    weekNum: 4,
    dayNum: 2,
    theme,
    nameMode,
    studentName,
    pageLabel: "Week 4 · Day 2",
    bodyHtml: `
      <div class="q-block q-block-grow">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> 우리말을 보자마자 영어로 3번 말하고 □에 체크(✓)한 뒤 써 보세요.</div>
        <div class="list-stack list-stack-grow">
          ${recallItems
            .map(
              (it) => `
              <div class="speak-card" style="border-color:${theme.softBorder};">
                <div class="speak-top">
                  <strong class="kr-big-prompt">"${escHtml(it.kr)}"</strong>
                  <div class="check-trio"><span>□</span><span>□</span><span>□</span></div>
                </div>
                ${renderRuledSvgBlock({
                  text: "",
                  showShadow: false,
                  fontSize: 28,
                  maxChars: 28,
                  svgWidth: 430,
                  theme
                })}
              </div>`
            )
            .join("")}
        </div>
      </div>`
  });

  // Week 4 · Day 3 (KR): 나만의 원서 1페이지 만들기
  const promptA = data.miniPrompts[0];
  const promptB = data.miniPrompts[1] || data.miniPrompts[0];
  const day3 = wrapWorksheetPage({
    bookTitle: targetBook.title,
    weekNum: 4,
    dayNum: 3,
    theme,
    nameMode,
    studentName,
    pageLabel: "Week 4 · Day 3",
    bodyHtml: `
      <div class="q-block q-block-grow">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> 내가 작가가 되어 장면을 그리고 2문장 이야기를 만들어 보세요.</div>
        <div class="draw-frame draw-frame-sm" style="border-color:${theme.primary};"></div>
        <div class="list-stack" style="margin-top:10px;">
          <div class="mini-story-card" style="border-color:${theme.softBorder};background:${theme.softBg};">
            <div class="kr-small">${escHtml(promptA.prompt_kr)} <span class="starter-tag">${escHtml(promptA.starter_en)}</span></div>
            ${renderRuledSvgBlock({ text: "", showShadow: false, fontSize: 25, maxChars: 34, svgWidth: 490, theme })}
          </div>
          <div class="mini-story-card" style="border-color:${theme.softBorder};background:${theme.softBg};">
            <div class="kr-small">${escHtml(promptB.prompt_kr)} <span class="starter-tag">${escHtml(promptB.starter_en)}</span></div>
            ${renderRuledSvgBlock({ text: "", showShadow: false, fontSize: 25, maxChars: 34, svgWidth: 490, theme })}
          </div>
        </div>
      </div>`
  });

  // Week 4 · Day 4 (EN): Answer the questions about the story.
  const day4 = wrapWorksheetPage({
    bookTitle: targetBook.title,
    weekNum: 4,
    dayNum: 4,
    theme,
    nameMode,
    studentName,
    pageLabel: "Week 4 · Day 4",
    bodyHtml: `
      <div class="q-block q-block-grow">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> Answer the questions about the story.</div>
        <div class="list-stack list-stack-grow">
          ${data.qaItems.slice(0, 3)
            .map(
              (qa, idx) => `
              <div class="trace-card" style="border-color:${theme.softBorder};">
                <div class="qa-en"><strong>Q${idx + 1}.</strong> ${escHtml(qa.question_en)}</div>
                <div class="kr-small">${escHtml(qa.question_kr)}</div>
                ${qa.starter_en ? `<div class="starter-tag" style="margin-left:0;margin-top:4px;">시작 힌트: ${escHtml(qa.starter_en)} ...</div>` : ""}
                ${renderRuledSvgBlock({ text: "", showShadow: false, fontSize: 28, maxChars: 28, minLines: 2, svgWidth: 430, theme })}
              </div>`
            )
            .join("")}
        </div>
      </div>`
  });

  // Week 4 · Day 5 (KR · 총복습)
  const finalPairs = data.chunkItems.slice(0, 4);
  const day5 = wrapWorksheetPage({
    bookTitle: targetBook.title,
    weekNum: 4,
    dayNum: 5,
    theme,
    nameMode,
    studentName,
    pageLabel: "Week 4 · Day 5 (Final Review)",
    bodyHtml: `
      <div class="q-block">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">1</span> 원서 핵심 표현을 한국어 뜻과 선으로 이어 보세요.</div>
        ${renderMatchingColumns(
          finalPairs.map((c) => ({ labelHtml: `<span class="kr-label">${escHtml(c.daily_kr || c.kr)}</span>` })),
          finalPairs.map((c) => ({ labelHtml: `<span class="en-chunk">${escHtml(c.en)}</span>` }))
        )}
      </div>
      <div class="q-block">
        <div class="q-title"><span class="q-num" style="background:${theme.primary};">2</span> 이 책에서 내가 가장 자신 있는 문장 1개를 써 보세요.</div>
        ${renderRuledSvgBlock({ text: "", showShadow: false, fontSize: 26, maxChars: 32, minLines: 2, svgWidth: 490, theme })}
      </div>
      <div class="star-box" style="background:${theme.softBg};border-color:${theme.softBorder};">
        <div class="kr-label">원서 한 권 완료! 별을 색칠해 주세요.</div>
        <div class="stars-row" style="color:${theme.primary};">☆ &nbsp; ☆ &nbsp; ☆ &nbsp; ☆ &nbsp; ☆</div>
      </div>`
  });

  return [day1, day2, day3, day4, day5];
}

function buildStorybookCoverPage({
  targetBook,
  coverUrl,
  theme,
  nameMode,
  studentName
}: {
  targetBook: Book;
  coverUrl: string;
  theme: WorksheetTheme;
  nameMode: WorksheetNameMode;
  studentName: string;
}): string {
  const shownName = nameMode === "student" ? studentName : "";

  return `
    <section class="sheet-page cover-page" style="background:linear-gradient(160deg, ${theme.coverBgStart} 0%, #ffffff 50%, ${theme.coverBgEnd} 100%);">
      ${
        coverUrl
          ? `<img src="${escHtml(coverUrl)}" alt="${escHtml(targetBook.title)}" class="cover-full-bg" />`
          : `<div class="cover-bg-motif">${theme.motifSvg}</div>`
      }
      <div class="cover-overlay">
        <div class="cover-top-wash">
          <div class="cover-top-row">
            <span class="cover-level-pill" style="background:${theme.primary};color:#fff;">${escHtml(targetBook.level)}</span>
            <span class="cover-brand" style="color:${theme.primaryDark};">BADA ENGLISH</span>
          </div>
          <div class="cover-title-wrap">
            <h1 class="cover-title" style="color:${theme.primaryDark};">${escHtml(targetBook.title)}</h1>
            <p class="cover-subtitle">${escHtml(targetBook.subtitle_kr || "")}</p>
          </div>
        </div>

        <div class="cover-bottom-area">
          <div class="cover-nameplate" style="border-color:${theme.primary};">
            <div class="cover-nameplate-label" style="color:${theme.primaryDark};">This book belongs to · 이름</div>
            <div class="cover-nameplate-value">${escHtml(shownName)}</div>
          </div>
        </div>
      </div>
    </section>`;
}

function buildAuthenticStoryPages({
  targetBook,
  storyPageIllustrations,
  fallbackCoverUrl,
  theme,
  origin
}: {
  targetBook: Book;
  storyPageIllustrations: PageIllustration[];
  fallbackCoverUrl: string;
  theme: WorksheetTheme;
  origin: string;
}): string[] {
  const spreads = splitBookIntoContextPages(targetBook);

  return spreads.map((spread, idx) => {
    const matched =
      storyPageIllustrations.find((p) => Number(p.page_index) === spread.pageIndex) ||
      storyPageIllustrations[idx];
    const illUrl = toAssetUrl(matched?.image_url || fallbackCoverUrl, origin);
    const totalChars = spread.sentences.reduce((acc, s) => acc + s.en.length, 0);
    const sizeClass =
      totalChars <= 70
        ? "story-text-xl"
        : totalChars <= 135
          ? "story-text-lg"
          : "story-text-md";

    return `
      <section class="sheet-page story-page">
        <div class="story-art-frame" style="border-color:${theme.softBorder};background:${theme.softBg};">
          ${
            illUrl
              ? `<img src="${escHtml(illUrl)}" alt="Story Page ${idx + 1}" class="story-art-img" />`
              : `<div class="story-art-empty">${theme.motifSvg}</div>`
          }
        </div>
        <div class="story-text-area ${sizeClass}">
          ${spread.sentences
            .map(
              (s) =>
                `<p class="story-sentence">${formatStorySentenceHtml(s.en)}</p>`
            )
            .join("")}
        </div>
        <div class="story-page-num" style="color:${theme.primaryDark};">- ${idx + 1} -</div>
      </section>`;
  });
}

function buildBookletPadPage(pageNumber: number, theme: WorksheetTheme): string {
  return `
    <section class="sheet-page pad-page">
      <div class="pad-box" style="border-color:${theme.softBorder};">
        <div class="pad-title" style="color:${theme.primaryDark};">My Sketch &amp; Word Notes</div>
        <div class="pad-motif">${theme.motifSvg}</div>
      </div>
      <footer class="sheet-footer">
        <div></div>
        <div class="footer-page" style="color:${theme.primaryDark};">- ${pageNumber} -</div>
      </footer>
    </section>`;
}

export function buildBookWorksheetCss(theme: WorksheetTheme, isBooklet: boolean): string {
  return `
  @page {
    size: ${isBooklet ? "A4 landscape" : "A4 portrait"};
    margin: ${isBooklet ? "6mm" : "7mm"};
  }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body {
    margin: 0;
    padding: 0;
    font-family: "Gowun Dodum", "Malgun Gothic", sans-serif;
    color: #0f172a;
    background: #e2e8f0;
  }
  .print-toolbar {
    position: sticky;
    top: 0;
    z-index: 50;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 18px;
    background: #0f172a;
    color: #f8fafc;
    font-size: 13px;
    font-weight: 700;
  }
  .print-btn {
    padding: 8px 18px;
    border: none;
    border-radius: 999px;
    background: ${theme.primary};
    color: #ffffff;
    font-size: 13px;
    font-weight: 800;
    cursor: pointer;
  }

  .sheet-page {
    width: 194mm;
    height: 280mm;
    margin: 12px auto;
    padding: 6mm 7mm;
    background: #ffffff;
    border-radius: 8px;
    box-shadow: 0 4px 18px rgba(15, 23, 42, 0.12);
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    overflow: hidden;
    page-break-after: always;
  }

  /* Booklet imposition sheets (A4 landscape -> two A5 half pages) */
  .booklet-sheet {
    width: 280mm;
    height: 192mm;
    margin: 12px auto;
    background: #ffffff;
    box-shadow: 0 4px 18px rgba(15, 23, 42, 0.14);
    display: grid;
    grid-template-columns: 1fr 1px 1fr;
    align-items: stretch;
    overflow: hidden;
    page-break-after: always;
  }
  .booklet-half {
    position: relative;
    width: 139mm;
    height: 192mm;
    padding: 1mm 3.5mm;
    overflow: hidden;
  }
  .booklet-scale {
    width: 194mm;
    height: 280mm;
    transform: scale(0.68);
    transform-origin: top left;
  }
  .booklet-scale .sheet-page {
    margin: 0;
    border-radius: 0;
    box-shadow: none;
    page-break-after: auto;
  }
  .booklet-fold-guide {
    border-left: 1px dashed #cbd5e1;
    height: 100%;
  }

  .sheet-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding-bottom: 7px;
    border-bottom: 2.5px solid;
    margin-bottom: 10px;
    flex-shrink: 0;
  }
  .header-left { display: flex; align-items: center; gap: 8px; }
  .header-icon { display: inline-flex; align-items: center; }
  .header-book {
    font-family: "Fredoka", "Jua", sans-serif;
    font-size: 17px;
    font-weight: 700;
    color: #0f172a;
  }
  .header-right { text-align: right; display: flex; flex-direction: column; align-items: flex-end; gap: 3px; }
  .day-pill {
    font-family: "Fredoka", sans-serif;
    font-size: 14px;
    font-weight: 700;
    padding: 3px 12px;
    border-radius: 999px;
    border: 1.5px solid;
  }
  .header-date, .header-meta-row {
    font-size: 13px;
    color: #334155;
    display: flex;
    gap: 12px;
  }

  .sheet-body {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    gap: 14px;
    padding: 4px 0;
    overflow: hidden;
  }
  .sheet-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-top: 7px;
    border-top: 1px dashed #e2e8f0;
    flex-shrink: 0;
  }
  .footer-page {
    font-family: "Fredoka", sans-serif;
    font-size: 13px;
    font-weight: 700;
  }

  .q-block { display: flex; flex-direction: column; gap: 11px; }
  .q-block-grow { flex: 1; }
  .q-title {
    font-size: 18.5px;
    font-weight: 700;
    color: #0f172a;
    display: flex;
    align-items: center;
    gap: 8px;
    line-height: 1.35;
  }
  .q-num {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 27px;
    height: 27px;
    border-radius: 999px;
    color: #ffffff;
    font-family: "Fredoka", sans-serif;
    font-size: 15px;
    font-weight: 700;
    flex-shrink: 0;
  }
  .q-mini-num {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 23px;
    height: 23px;
    border-radius: 999px;
    background: #e2e8f0;
    color: #334155;
    font-family: "Fredoka", sans-serif;
    font-size: 13px;
    font-weight: 700;
  }

  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  .two-col-grow { flex: 1; align-content: space-between; }
  .list-stack { display: flex; flex-direction: column; gap: 13px; }
  .list-stack-grow { flex: 1; justify-content: space-between; }

  .match-grid { display: grid; grid-template-columns: 1fr 1fr; column-gap: 82px; row-gap: 13px; }
  .match-col { display: flex; flex-direction: column; gap: 12px; }
  .match-card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 9px 13px;
    border: 1.8px solid #cbd5e1;
    border-radius: 14px;
    background: #ffffff;
    min-height: 58px;
  }
  .match-card-right { justify-content: flex-start; }
  .match-left-row { display: flex; align-items: center; gap: 10px; }
  .match-dot {
    width: 12px;
    height: 12px;
    border-radius: 999px;
    border: 2.2px solid #64748b;
    background: #ffffff;
    flex-shrink: 0;
  }

  .vocab-thumb {
    object-fit: contain;
    border-radius: 10px;
    background: #ffffff;
    border: 1px solid #e2e8f0;
    flex-shrink: 0;
  }
  .kr-label { font-size: 18px; font-weight: 700; color: #1e293b; }
  .kr-small { font-size: 15.5px; font-weight: 700; color: #334155; }
  .kr-big-prompt { font-size: 19.5px; font-weight: 700; color: #0f172a; }
  .en-word-big {
    font-family: "Andika", sans-serif;
    font-size: 25px;
    font-weight: 700;
    color: #0f172a;
  }
  .en-chunk {
    font-family: "Andika", sans-serif;
    font-size: 20.5px;
    font-weight: 700;
    color: #0f172a;
  }
  .en-chip {
    font-family: "Andika", sans-serif;
    font-size: 17px;
    font-weight: 700;
    color: #334155;
    margin-left: 6px;
  }

  .trace-card {
    padding: 11px 14px;
    border: 1.8px solid;
    border-radius: 14px;
  }
  .trace-head { display: flex; align-items: center; gap: 8px; margin-bottom: 5px; }
  .model-line-en {
    font-family: "Andika", sans-serif;
    font-size: 18.5px;
    font-weight: 700;
    color: #1e293b;
    margin-bottom: 5px;
  }

  svg.ruled-svg { display: block; width: 100%; height: auto; overflow: visible; }
  svg.ruled-svg text.trace-svg-text {
    font-family: "Andika", sans-serif;
    font-weight: 400;
    fill: rgba(71, 85, 105, 0.36);
    letter-spacing: 0.015em;
  }

  .choice-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 11px 15px;
    border: 1.8px solid;
    border-radius: 14px;
    background: #ffffff;
  }
  .choice-prompt { display: flex; align-items: center; gap: 10px; }
  .choice-pills { display: flex; gap: 11px; flex-wrap: wrap; }
  .choice-pills-col { display: flex; flex-direction: column; gap: 7px; margin-top: 6px; }
  .circle-opt {
    font-family: "Andika", sans-serif;
    font-size: 19.5px;
    font-weight: 700;
    padding: 5px 15px;
    border: 1.8px solid #cbd5e1;
    border-radius: 999px;
    color: #0f172a;
    background: #f8fafc;
  }

  .missing-row {
    display: grid;
    grid-template-columns: 1fr 1.25fr;
    align-items: center;
    gap: 14px;
    padding: 11px 15px;
    border: 1.8px solid;
    border-radius: 14px;
  }
  .missing-left { display: flex; align-items: center; gap: 12px; }
  .missing-word {
    font-family: "Andika", sans-serif;
    font-size: 26px;
    font-weight: 700;
    letter-spacing: 0.12em;
    color: #0f172a;
  }

  .word-bank {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    padding: 10px 14px;
    border: 1.8px solid;
    border-radius: 14px;
  }
  .bank-title { font-family: "Fredoka", sans-serif; font-size: 15.5px; font-weight: 700; }
  .bank-chips { display: flex; gap: 10px; flex-wrap: wrap; }
  .bank-chip {
    font-family: "Andika", sans-serif;
    font-size: 18px;
    font-weight: 700;
    padding: 3px 13px;
    background: #ffffff;
    border: 1.5px solid #cbd5e1;
    border-radius: 999px;
  }

  .scene-quiz-card {
    padding: 10px;
    border: 1.8px solid;
    border-radius: 14px;
    display: flex;
    flex-direction: column;
    gap: 7px;
  }
  .scene-mini-img {
    width: 100%;
    height: 145px;
    object-fit: cover;
    border-radius: 10px;
  }
  .kr-caption { font-size: 15.5px; font-weight: 700; color: #334155; }

  .scramble-row { display: flex; flex-wrap: wrap; gap: 8px; margin: 6px 0 8px; }
  .word-tile {
    font-family: "Andika", sans-serif;
    font-size: 17.5px;
    font-weight: 700;
    padding: 4px 13px;
    border: 1.8px solid #cbd5e1;
    border-radius: 10px;
    background: #f8fafc;
  }

  .speak-card { padding: 12px 15px; border: 1.8px solid; border-radius: 14px; }
  .speak-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 6px; }
  .check-trio { display: flex; gap: 8px; font-size: 22px; color: #475569; }
  .blank-line-en { font-family: "Andika", sans-serif; font-size: 19px; font-weight: 700; color: #1e293b; margin-bottom: 5px; }

  .order-scene-card { padding: 9px; border: 1.8px solid; border-radius: 14px; }
  .order-head { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
  .order-circle { font-family: "Fredoka", sans-serif; font-size: 16px; font-weight: 700; color: #0f172a; white-space: nowrap; }
  .order-thumb { width: 100%; height: 116px; object-fit: cover; border-radius: 10px; }

  .tf-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    padding: 10px 14px;
    border: 1.8px solid;
    border-radius: 14px;
  }
  .tf-kr { font-size: 17px; font-weight: 700; color: #0f172a; }
  .tf-en { font-family: "Andika", sans-serif; font-size: 14.5px; color: #475569; margin-top: 3px; }
  .tf-ox { font-family: "Fredoka", sans-serif; font-size: 24px; font-weight: 700; color: #334155; white-space: nowrap; }

  .pattern-box { padding: 12px 14px; border: 1.8px solid; border-radius: 16px; display: flex; flex-direction: column; gap: 8px; }
  .pattern-line-base { font-family: "Andika", sans-serif; font-size: 17.5px; font-weight: 700; color: #334155; }
  .pattern-slot { font-family: "Andika", sans-serif; font-size: 22px; font-weight: 700; }
  .swap-gallery { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 4px 0; }
  .swap-card {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    padding: 8px;
    background: #ffffff;
    border: 1.5px solid #cbd5e1;
    border-radius: 12px;
  }
  .swap-word { font-family: "Andika", sans-serif; font-size: 17px; font-weight: 700; color: #0f172a; }
  .swap-kr { font-size: 13.5px; color: #475569; font-weight: 700; }

  .draw-frame {
    height: 148mm;
    border: 2.5px dashed;
    border-radius: 18px;
    background: #ffffff;
    position: relative;
    padding: 12px;
  }
  .draw-frame-sm { height: 94mm; }
  .draw-corner-hint { font-family: "Andika", sans-serif; font-size: 18px; font-weight: 700; opacity: 0.72; }

  .mini-story-card { padding: 12px 15px; border: 1.8px solid; border-radius: 14px; }
  .starter-tag { font-family: "Andika", sans-serif; font-size: 16px; font-weight: 700; color: #0369a1; margin-left: 8px; }
  .qa-en { font-family: "Andika", sans-serif; font-size: 18.5px; font-weight: 700; color: #0f172a; }
  .starter-line { font-family: "Andika", sans-serif; font-size: 18px; font-weight: 700; color: #334155; margin: 5px 0; }

  .star-box {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 18px;
    border: 1.8px solid;
    border-radius: 16px;
  }
  .stars-row { font-size: 32px; letter-spacing: 0.1em; }

  .alpha-ws-wrap { display: flex; flex-direction: column; align-items: center; gap: 11px; }
  .alpha-ws-table { border-collapse: collapse; margin: 0 auto; border: 2px solid; background: #ffffff; }
  .alpha-ws-cell {
    width: 31px;
    height: 31px;
    text-align: center;
    vertical-align: middle;
    font-family: "Andika", sans-serif;
    font-size: 16.5px;
    font-weight: 700;
    color: #0f172a;
    border: 1px solid #cbd5e1;
  }
  .alpha-ws-checklist { width: 100%; display: grid; grid-template-columns: repeat(2, 1fr); gap: 7px 12px; }
  .alpha-ws-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 11px;
    border: 1.5px solid;
    border-radius: 10px;
  }
  .alpha-check-box {
    display: inline-block;
    width: 15px;
    height: 15px;
    border: 1.8px solid;
    border-radius: 4px;
    background: #ffffff;
    flex-shrink: 0;
  }
  .alpha-hunt-grid { display: grid; grid-template-columns: repeat(8, 1fr); gap: 8px; }
  .alpha-hunt-cell {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 42px;
    border: 1.8px solid;
    border-radius: 999px;
    font-family: "Andika", sans-serif;
    font-size: 21px;
    font-weight: 700;
    color: #0f172a;
    background: #ffffff;
  }
  .alpha-hunt-tally {
    margin-top: 6px;
    padding: 8px 14px;
    border: 1.5px dashed;
    border-radius: 12px;
    text-align: center;
    font-size: 15px;
    font-weight: 700;
    color: #1e293b;
  }
  .alpha-train-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
  .alpha-train-car {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 48px;
    border: 2px solid;
    border-radius: 12px;
    font-family: "Andika", sans-serif;
    font-size: 23px;
    font-weight: 700;
    color: #0f172a;
    background: #ffffff;
  }
  .alpha-train-blank { background: #fffbeb; border-style: dashed; }
  .alpha-az-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 8px; }
  .alpha-az-cell {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    height: 54px;
    border: 2px solid;
    border-radius: 12px;
    font-family: "Andika", sans-serif;
    font-size: 23px;
    font-weight: 700;
    color: #0f172a;
    background: #ffffff;
  }
  .alpha-az-blank { background: #fffdf5; border-style: dashed; }
  .alpha-az-finish { font-family: "Fredoka", sans-serif; font-size: 12.5px; font-weight: 700; }

  /* Full-Bleed Picture-Book Front Cover */
  .cover-page {
    padding: 0;
    position: relative;
    overflow: hidden;
  }
  .cover-full-bg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    z-index: 0;
  }
  .cover-bg-motif {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    transform: scale(2.4);
    opacity: 0.65;
    z-index: 0;
  }
  .cover-overlay {
    position: relative;
    z-index: 2;
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .cover-top-wash {
    padding: 11mm 11mm 16mm;
    background: linear-gradient(
      180deg,
      rgba(255, 255, 255, 0.90) 0%,
      rgba(255, 255, 255, 0.66) 66%,
      rgba(255, 255, 255, 0) 100%
    );
  }
  .cover-top-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 10px;
  }
  .cover-level-pill {
    font-family: "Fredoka", sans-serif;
    font-size: 15px;
    font-weight: 700;
    padding: 4px 16px;
    border-radius: 999px;
  }
  .cover-brand {
    font-family: "Fredoka", sans-serif;
    font-size: 15px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-shadow: 0 1px 6px rgba(255, 255, 255, 0.9);
  }
  .cover-title-wrap { text-align: center; padding: 2px 6px; }
  .cover-title {
    font-family: "Fredoka", "Jua", sans-serif;
    font-size: 35px;
    line-height: 1.18;
    margin: 0 0 6px;
    text-shadow: 0 2px 12px rgba(255, 255, 255, 0.96), 0 0 4px rgba(255, 255, 255, 0.96);
  }
  .cover-subtitle {
    font-family: "Jua", sans-serif;
    font-size: 20px;
    color: #1e293b;
    margin: 0;
    text-shadow: 0 1px 8px rgba(255, 255, 255, 0.95);
  }
  .cover-bottom-area {
    padding: 12mm 16mm 11mm;
    background: linear-gradient(
      0deg,
      rgba(255, 255, 255, 0.72) 0%,
      rgba(255, 255, 255, 0.25) 65%,
      rgba(255, 255, 255, 0) 100%
    );
  }
  .cover-nameplate {
    border: 3px dashed;
    border-radius: 20px;
    background: rgba(255, 255, 255, 0.94);
    padding: 10px 20px;
    min-height: 29mm;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    gap: 5px;
    box-shadow: 0 6px 20px rgba(15, 23, 42, 0.12);
  }
  .cover-nameplate-label { font-family: "Fredoka", "Jua", sans-serif; font-size: 14px; font-weight: 700; }
  .cover-nameplate-value { font-family: "Jua", sans-serif; font-size: 27px; font-weight: 700; color: #0f172a; min-height: 32px; }

  /* Authentic Picture-Book Pages (Top Illustration + Bigger Sentence-by-Sentence English Text Only) */
  .story-page { justify-content: space-between; }
  .story-art-frame {
    height: 142mm;
    border-radius: 18px;
    border: 2px solid;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .story-art-img { width: 100%; height: 100%; object-fit: cover; }
  .story-text-area {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 14px;
    padding: 10px 14px;
    text-align: center;
  }
  .story-sentence {
    font-family: "Andika", sans-serif;
    font-weight: 700;
    color: #0f172a;
    margin: 0;
  }
  .story-text-xl .story-sentence { font-size: 31px; line-height: 1.5; }
  .story-text-lg .story-sentence { font-size: 27px; line-height: 1.48; }
  .story-text-md .story-sentence { font-size: 23.5px; line-height: 1.44; }
  .story-page-num {
    font-family: "Fredoka", sans-serif;
    font-size: 14px;
    font-weight: 700;
    text-align: center;
    flex-shrink: 0;
  }

  .pad-box {
    flex: 1;
    border: 2px dashed;
    border-radius: 18px;
    padding: 18px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
  }
  .pad-title { font-family: "Fredoka", sans-serif; font-size: 18px; font-weight: 700; }

  @media print {
    body { background: #ffffff; }
    .no-print { display: none !important; }
    .sheet-page {
      margin: 0;
      box-shadow: none;
      border-radius: 0;
      width: 100%;
      height: 280mm;
    }
    .booklet-sheet {
      margin: 0;
      box-shadow: none;
      width: 280mm;
      height: 192mm;
    }
    .sheet-page:last-child,
    .booklet-sheet:last-child {
      page-break-after: auto;
    }
  }
`;
}

export function extractBookBundleParts({
  targetBook,
  worksheets,
  pageIllustrations = [],
  studentName = "학생",
  nameMode = "none",
  assetOrigin
}: Omit<PrintBookWorksheetOptions, "weekKey">): {
  coverUrl: string;
  theme: WorksheetTheme;
  storyPages: string[];
  weekPages: { 1: string[]; 2: string[]; 3: string[]; 4: string[] };
  bookCss: string;
} {
  const origin =
    assetOrigin ?? (typeof window !== "undefined" ? window.location.origin : "");
  const theme = getWorksheetTheme(targetBook);
  const data = extractNormalizedData(targetBook, worksheets);
  const effectiveIllustrations =
    pageIllustrations.length > 0
      ? pageIllustrations
      : targetBook.page_illustrations || [];

  const coverIll = effectiveIllustrations.find(
    (p) => Boolean(p?.is_cover) || Number(p?.page_index) === -1
  );
  const storyPageIlls = effectiveIllustrations.filter(
    (p) => !p?.is_cover && Number(p?.page_index) >= 0
  );

  const customCoverEndpoint = targetBook.has_custom_cover
    ? `/api/books/cover?bookId=${encodeURIComponent(targetBook.id)}&v=${encodeURIComponent(
        targetBook.cover_version || targetBook.text_hash || "1"
      )}`
    : "";
  const coverUrl = toAssetUrl(
    coverIll?.image_url ||
      customCoverEndpoint ||
      theme.coverImageUrl ||
      storyPageIlls[0]?.image_url ||
      "",
    origin
  );

  const storyPages = buildAuthenticStoryPages({
    targetBook,
    storyPageIllustrations: storyPageIlls,
    fallbackCoverUrl: coverUrl,
    theme,
    origin
  });

  return {
    coverUrl,
    theme,
    storyPages,
    weekPages: {
      1: buildWeek1Pages({ targetBook, data, theme, nameMode, studentName, origin }),
      2: buildWeek2Pages({
        targetBook,
        data,
        pageIllustrations: storyPageIlls,
        theme,
        nameMode,
        studentName,
        origin
      }),
      3: buildWeek3Pages({
        targetBook,
        data,
        pageIllustrations: storyPageIlls,
        theme,
        nameMode,
        studentName,
        origin
      }),
      4: buildWeek4Pages({ targetBook, data, theme, nameMode, studentName, origin })
    },
    bookCss: buildBookWorksheetCss(theme, false)
  };
}

export function buildWorksheetDocumentHtml({
  weekKey,
  targetBook,
  worksheets,
  pageIllustrations = [],
  studentName = "학생",
  nameMode = "none",
  assetOrigin
}: PrintBookWorksheetOptions): string {
  const origin =
    assetOrigin ?? (typeof window !== "undefined" ? window.location.origin : "");
  const theme = getWorksheetTheme(targetBook);
  const data = extractNormalizedData(targetBook, worksheets);
  const effectiveIllustrations =
    pageIllustrations.length > 0
      ? pageIllustrations
      : targetBook.page_illustrations || [];

  const coverIll = effectiveIllustrations.find(
    (p) => Boolean(p?.is_cover) || Number(p?.page_index) === -1
  );
  const storyPageIlls = effectiveIllustrations.filter(
    (p) => !p?.is_cover && Number(p?.page_index) >= 0
  );

  const customCoverEndpoint = targetBook.has_custom_cover
    ? `/api/books/cover?bookId=${encodeURIComponent(targetBook.id)}&v=${encodeURIComponent(
        targetBook.cover_version || targetBook.text_hash || "1"
      )}`
    : "";
  const resolvedCoverUrl = toAssetUrl(
    coverIll?.image_url ||
      customCoverEndpoint ||
      theme.coverImageUrl ||
      storyPageIlls[0]?.image_url ||
      "",
    origin
  );

  const normalizedMode: WorksheetPrintMode =
    weekKey === "week3_4_study"
      ? "week3"
      : weekKey === "week3_4_test"
        ? "week4"
        : weekKey;

  let pages: string[] = [];

  if (normalizedMode === "week1") {
    pages = buildWeek1Pages({ targetBook, data, theme, nameMode, studentName, origin });
  } else if (normalizedMode === "week2") {
    pages = buildWeek2Pages({
      targetBook,
      data,
      pageIllustrations: storyPageIlls,
      theme,
      nameMode,
      studentName,
      origin
    });
  } else if (normalizedMode === "week3") {
    pages = buildWeek3Pages({
      targetBook,
      data,
      pageIllustrations: storyPageIlls,
      theme,
      nameMode,
      studentName,
      origin
    });
  } else if (normalizedMode === "week4") {
    pages = buildWeek4Pages({ targetBook, data, theme, nameMode, studentName, origin });
  } else {
    const cover = buildStorybookCoverPage({
      targetBook,
      coverUrl: resolvedCoverUrl,
      theme,
      nameMode,
      studentName
    });
    const storyPages = buildAuthenticStoryPages({
      targetBook,
      storyPageIllustrations: storyPageIlls,
      fallbackCoverUrl: resolvedCoverUrl,
      theme,
      origin
    });
    const w1 = buildWeek1Pages({ targetBook, data, theme, nameMode, studentName, origin });
    const w2 = buildWeek2Pages({
      targetBook,
      data,
      pageIllustrations: storyPageIlls,
      theme,
      nameMode,
      studentName,
      origin
    });
    const w3 = buildWeek3Pages({
      targetBook,
      data,
      pageIllustrations: storyPageIlls,
      theme,
      nameMode,
      studentName,
      origin
    });
    const w4 = buildWeek4Pages({ targetBook, data, theme, nameMode, studentName, origin });
    pages = [cover, ...storyPages, ...w1, ...w2, ...w3, ...w4];
  }

  const isBooklet = normalizedMode === "book_booklet";
  const contentHtml = isBooklet
    ? buildBookletImpositionHtml(pages, (num) => buildBookletPadPage(num, theme))
    : pages.join("");

  const toolbarTip = isBooklet
    ? "양면 인쇄(짧은 쪽 넘기기)로 출력 후 가운데 점선을 따라 반으로 접어 묶어 주세요."
    : "A4 1장씩 바로 인쇄하거나, 인쇄 설정에서 [시트당 페이지 수: 2]로 설정하면 반접기 크기로 출력됩니다.";

  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<title>${escHtml(targetBook.title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Andika:wght@400;700&family=Fredoka:wght@500;600;700&family=Gowun+Dodum&family=Jua&display=swap" rel="stylesheet" />
<style>
${buildBookWorksheetCss(theme, isBooklet)}
</style>
</head>
<body>
  <div class="no-print print-toolbar">
    <span>${escHtml(toolbarTip)}</span>
    <button type="button" class="print-btn" onclick="window.print()">인쇄 / PDF 저장</button>
  </div>
  ${contentHtml}
  <script>
    ${CALIBRATION_SCRIPT_SNIPPET}
    async function readyAndPrint() {
      try {
        if (document.fonts && document.fonts.ready) {
          await document.fonts.ready;
        }
      } catch (e) {}
      calibrateRuledLines();
      var imgs = Array.prototype.slice.call(document.images || []);
      await Promise.race([
        Promise.all(imgs.map(function (img) {
          if (img.complete) return Promise.resolve();
          return new Promise(function (resolve) {
            img.addEventListener('load', resolve, { once: true });
            img.addEventListener('error', resolve, { once: true });
          });
        })),
        new Promise(function (resolve) { setTimeout(resolve, 2600); })
      ]);
      calibrateRuledLines();
      setTimeout(function () { window.print(); }, 220);
    }
    window.addEventListener('load', function () { void readyAndPrint(); });
  </script>
</body>
</html>`;
}

export function printBookWorksheetHtml(options: PrintBookWorksheetOptions): void {
  const html = buildWorksheetDocumentHtml(options);
  const win = options.preOpenedWindow || window.open("", "_blank", "width=1060,height=920");
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}
