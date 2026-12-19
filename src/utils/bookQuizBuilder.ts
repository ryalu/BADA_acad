/**
 * Week-upgraded & True In-Book Personal Fusion Mini-Quiz Builder.
 *
 * Every personal fusion question pulls directly from the words and sentences
 * of the book the student just read:
 * - Alphabet ON: tap the target letter inside a word from this book.
 * - Phonics track: tap the letter/digraph making the target sound inside a word
 *   from this book OR tap the target sight word inside a sentence from this book.
 * - Vocab / Grammar track: tap the target vocab word or grammar word inside an
 *   actual sentence from this book.
 *
 * All prompts and explanations are kept short (3–8 words) for young readers.
 */

import type {
  Book,
  StudentAlphabetProgress,
  StudentGrammarState,
  StudentPhonicsState,
  StudentUser
} from "../types";
import {
  getPhonemesUpToStep,
  getPhonicsStep,
  getSightWordsForStep,
  getSightWordsUpToStep,
  PHONICS_SIGHT_WORDS_47
} from "../data/phonicsKindergarten";
import { ALPHABET_ISLANDS } from "../data/alphabetCurriculum";
import {
  getBookSentences,
  getSentenceChunksForWeek2,
  getSentenceKoreanMeaning,
  isPlaceholderWordMeaning,
  lookupWordMeaning
} from "./bookHelpers";

export type BookQuizQuestionType = "choice" | "ox" | "order" | "tap_letter" | "tap_word";

export interface BookQuizQuestion {
  id: string;
  type: BookQuizQuestionType;
  categoryLabel: string;
  promptKr: string;
  promptEn?: string;
  contextHintKr?: string;
  audioText?: string;
  phonemeSymbol?: string;
  options?: string[];
  correctOption?: string;
  oxAnswer?: "O" | "X";
  tiles?: string[];
  correctOrder?: string[];
  letterTiles?: string[];
  targetTileIndices?: number[];
  wordTokens?: string[];
  targetWordIndices?: number[];
  correctAnswerDisplay: string;
  explanationKr: string;
  weakTag?: string;
}

export interface BookQuizPersonalContext {
  vocabWords?: Array<{ word: string; meaning_kr: string }>;
  phonicsState?: StudentPhonicsState | null;
  grammarState?: StudentGrammarState | null;
  alphaProg?: StudentAlphabetProgress | null;
}

export interface BuildStorybookMiniQuizInput {
  book: Book;
  weekNum: 1 | 2 | 3 | 4;
  student?: StudentUser | null;
  personalContext?: BookQuizPersonalContext;
}

function deterministicShuffle<T>(arr: T[], seedStr: string): T[] {
  const out = [...arr];
  let seed = 0;
  for (let i = 0; i < seedStr.length; i += 1) {
    seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  for (let i = out.length - 1; i > 0; i -= 1) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

function uniqueStrings(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const clean = String(raw || "").trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

function cleanWordToken(tok: string): string {
  return String(tok || "").replace(/^[^a-zA-Z0-9']+|[^a-zA-Z0-9']+$/g, "");
}

function tokenizeWordWithTarget(word: string, targetSymbol: string): {
  tiles: string[];
  targetIndices: number[];
} {
  const cleanWord = cleanWordToken(word);
  const sym = String(targetSymbol || "").trim().toLowerCase().replace(/[^a-z]/g, "");
  const chars = cleanWord.split("");
  if (!sym || sym.length <= 1) {
    const targetIndices: number[] = [];
    chars.forEach((ch, idx) => {
      if (ch.toLowerCase() === sym) targetIndices.push(idx);
    });
    return { tiles: chars, targetIndices };
  }

  // Group multi-letter digraph/blend symbol into a single tile so tapping it feels natural
  const tiles: string[] = [];
  const targetIndices: number[] = [];
  const lowerWord = cleanWord.toLowerCase();
  let i = 0;
  while (i < cleanWord.length) {
    if (lowerWord.slice(i, i + sym.length) === sym) {
      targetIndices.push(tiles.length);
      tiles.push(cleanWord.slice(i, i + sym.length));
      i += sym.length;
    } else {
      tiles.push(cleanWord[i]);
      i += 1;
    }
  }
  return { tiles, targetIndices };
}

function getCleanBookVocab(book: Book): Array<{ word: string; meaning_kr: string }> {
  const list: Array<{ word: string; meaning_kr: string }> = [];
  const seen = new Set<string>();

  for (const v of book.vocab || []) {
    const w = String(v.word || "").trim();
    const m = String(v.meaning_kr || "").trim();
    if (!w || !m || isPlaceholderWordMeaning(m)) continue;
    const key = w.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    list.push({ word: w, meaning_kr: m });
  }

  if (list.length < 4) {
    for (const s of getBookSentences(book)) {
      for (const tok of s.split(/\s+/)) {
        const bare = cleanWordToken(tok);
        if (bare.length < 3) continue;
        const key = bare.toLowerCase();
        if (seen.has(key)) continue;
        const info = lookupWordMeaning(bare, book);
        if (info.hasMeaning && !isPlaceholderWordMeaning(info.kr)) {
          seen.add(key);
          list.push({ word: info.word, meaning_kr: info.kr });
        }
      }
    }
  }
  return list;
}

const FALLBACK_DISTRACTOR_MEANINGS = [
  "달리다",
  "웃다",
  "책",
  "하늘",
  "친구",
  "집",
  "노래하다",
  "먹다",
  "크다",
  "작다"
];

const FALLBACK_DISTRACTOR_WORDS = [
  "happy",
  "apple",
  "house",
  "smile",
  "green",
  "water",
  "cloud",
  "river"
];

function pick3Choices(correct: string, pool: string[], fallbacks: string[], seed: string): string[] {
  const distractors = uniqueStrings(
    pool.filter((x) => x.toLowerCase() !== correct.toLowerCase())
  );
  for (const fb of fallbacks) {
    if (distractors.length >= 2) break;
    if (
      fb.toLowerCase() !== correct.toLowerCase() &&
      !distractors.some((d) => d.toLowerCase() === fb.toLowerCase())
    ) {
      distractors.push(fb);
    }
  }
  const picked = [correct, ...deterministicShuffle(distractors, seed).slice(0, 2)];
  return deterministicShuffle(picked, `${seed}_ord`);
}

function buildVocabListenQuestion(
  vocabList: Array<{ word: string; meaning_kr: string }>,
  idx: number,
  seed: string
): BookQuizQuestion | null {
  const target = vocabList[idx % vocabList.length];
  if (!target) return null;
  return {
    id: `w_listen_${idx}_${target.word}`,
    type: "choice",
    categoryLabel: "원서 단어",
    promptKr: "뜻 고르기",
    promptEn: target.word,
    audioText: target.word,
    options: pick3Choices(
      target.meaning_kr,
      vocabList.map((v) => v.meaning_kr),
      FALLBACK_DISTRACTOR_MEANINGS,
      `${seed}_vl_${idx}`
    ),
    correctOption: target.meaning_kr,
    correctAnswerDisplay: `${target.word} = ${target.meaning_kr}`,
    explanationKr: `${target.word} = ${target.meaning_kr}`,
    weakTag: target.word
  };
}

function buildMeaningToEnglishQuestion(
  vocabList: Array<{ word: string; meaning_kr: string }>,
  idx: number,
  seed: string
): BookQuizQuestion | null {
  const target = vocabList[idx % vocabList.length];
  if (!target) return null;
  return {
    id: `w_kr2en_${idx}_${target.word}`,
    type: "choice",
    categoryLabel: "원서 단어",
    promptKr: `'${target.meaning_kr}' 영어 고르기`,
    audioText: target.word,
    options: pick3Choices(
      target.word,
      vocabList.map((v) => v.word),
      FALLBACK_DISTRACTOR_WORDS,
      `${seed}_me_${idx}`
    ),
    correctOption: target.word,
    correctAnswerDisplay: `${target.word} = ${target.meaning_kr}`,
    explanationKr: `${target.word} = ${target.meaning_kr}`,
    weakTag: target.word
  };
}

function buildChunkListenQuestion(
  book: Book,
  sentences: string[],
  seed: string
): BookQuizQuestion | null {
  const chunks: Array<{ text: string; meaning_kr: string }> = [];
  const seen = new Set<string>();
  for (const s of sentences) {
    for (const c of getSentenceChunksForWeek2(s, book)) {
      const text = String(c.text || "").trim();
      const kr = String(c.meaning_kr || "").trim();
      if (!text || !kr || isPlaceholderWordMeaning(kr)) continue;
      const key = text.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      chunks.push({ text, meaning_kr: kr });
    }
  }
  if (chunks.length < 2) return null;
  const target = chunks[0];
  return {
    id: `chunk_${target.text}`,
    type: "choice",
    categoryLabel: "표현 이해",
    promptKr: "표현 뜻 고르기",
    promptEn: target.text,
    audioText: target.text,
    options: pick3Choices(
      target.meaning_kr,
      chunks.map((c) => c.meaning_kr),
      FALLBACK_DISTRACTOR_MEANINGS,
      `${seed}_chunk`
    ),
    correctOption: target.meaning_kr,
    correctAnswerDisplay: `${target.text} = ${target.meaning_kr}`,
    explanationKr: `${target.text} = ${target.meaning_kr}`,
    weakTag: target.text
  };
}

function buildContextBlankQuestion(
  book: Book,
  sentences: string[],
  vocabList: Array<{ word: string; meaning_kr: string }>,
  seed: string
): BookQuizQuestion | null {
  const wsItems = book.worksheets?.chunk_items || [];
  for (const ci of wsItems) {
    const blankEn = String(ci.blank_en || "").trim();
    const answer = String(ci.blank_answer || "").trim();
    if (blankEn && answer && blankEn.includes("___")) {
      return {
        id: `blank_ws_${answer}`,
        type: "choice",
        categoryLabel: "빈칸 채우기",
        promptKr: "빈칸 단어 고르기",
        promptEn: blankEn,
        contextHintKr: ci.daily_kr || ci.kr,
        audioText: blankEn.replace(/_+/g, answer),
        options: pick3Choices(
          answer,
          vocabList.map((v) => v.word),
          FALLBACK_DISTRACTOR_WORDS,
          `${seed}_wsblank`
        ),
        correctOption: answer,
        correctAnswerDisplay: answer,
        explanationKr: `정답: ${answer}`,
        weakTag: answer
      };
    }
  }

  for (let i = 0; i < sentences.length; i += 1) {
    const s = sentences[i];
    const kr = getSentenceKoreanMeaning(book, s, i);
    for (const v of vocabList) {
      const re = new RegExp(`\\b${v.word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      if (re.test(s)) {
        const blanked = s.replace(re, "_____");
        const matchedTok = s.match(re)?.[0] || v.word;
        return {
          id: `blank_s_${i}_${matchedTok}`,
          type: "choice",
          categoryLabel: "빈칸 채우기",
          promptKr: "빈칸 단어 고르기",
          promptEn: blanked,
          contextHintKr: kr,
          audioText: s,
          options: pick3Choices(
            matchedTok,
            vocabList.map((item) => item.word),
            FALLBACK_DISTRACTOR_WORDS,
            `${seed}_sblank_${i}`
          ),
          correctOption: matchedTok,
          correctAnswerDisplay: `${matchedTok} (${v.meaning_kr})`,
          explanationKr: `${matchedTok} = ${v.meaning_kr}`,
          weakTag: matchedTok
        };
      }
    }
  }
  return null;
}

function buildStoryOxQuestion(
  book: Book,
  sentences: string[],
  vocabList: Array<{ word: string; meaning_kr: string }>,
  seed: string
): BookQuizQuestion | null {
  const tfItems = book.worksheets?.true_false_items || [];
  if (tfItems.length > 0) {
    const picked = tfItems[0];
    return {
      id: `ox_ws_${picked.statement_kr.slice(0, 12)}`,
      type: "ox",
      categoryLabel: "내용 O/X",
      promptKr: picked.statement_kr,
      promptEn: picked.statement_en,
      contextHintKr: "맞으면 O · 틀리면 X",
      audioText: picked.statement_en || undefined,
      oxAnswer: picked.answer === "X" ? "X" : "O",
      correctAnswerDisplay: picked.answer === "X" ? "X" : "O",
      explanationKr: picked.answer === "X" ? "책 내용과 달라요" : "책 내용과 맞아요",
      weakTag: "내용 이해"
    };
  }

  const pairs = sentences
    .map((en, i) => ({ en, kr: getSentenceKoreanMeaning(book, en, i) }))
    .filter((p) => p.en && p.kr && !isPlaceholderWordMeaning(p.kr));

  if (pairs.length >= 2) {
    const p0 = pairs[0];
    const pLast = pairs[pairs.length - 1];
    const makeFalse = seed.length % 2 === 1;
    if (makeFalse && vocabList.length >= 2) {
      const v0 = vocabList[0];
      const v1 = vocabList[vocabList.length - 1];
      const k0 = v0.meaning_kr.split(",")[0].trim();
      const k1 = v1.meaning_kr.split(",")[0].trim();
      if (k0 && k1 && k0 !== k1 && p0.kr.includes(k0)) {
        return {
          id: `ox_false_${book.id}`,
          type: "ox",
          categoryLabel: "내용 O/X",
          promptKr: p0.kr.replace(k0, k1),
          contextHintKr: "맞으면 O · 틀리면 X",
          audioText: p0.en,
          oxAnswer: "X",
          correctAnswerDisplay: "X",
          explanationKr: `맞는 내용: ${p0.kr}`,
          weakTag: "내용 이해"
        };
      }
    }
    return {
      id: `ox_true_${book.id}`,
      type: "ox",
      categoryLabel: "내용 O/X",
      promptKr: pLast.kr,
      contextHintKr: "맞으면 O · 틀리면 X",
      audioText: pLast.en,
      oxAnswer: "O",
      correctAnswerDisplay: "O",
      explanationKr: pLast.en,
      weakTag: "내용 이해"
    };
  }
  return null;
}

function buildSentenceComprehensionQuestion(
  book: Book,
  sentences: string[],
  labelKr: string,
  pickIndex: number,
  seed: string
): BookQuizQuestion | null {
  const pairs = sentences
    .map((en, i) => ({ en, kr: getSentenceKoreanMeaning(book, en, i) }))
    .filter((p) => p.en && p.kr && !isPlaceholderWordMeaning(p.kr));
  if (pairs.length < 2) return null;
  const target = pairs[pickIndex % pairs.length];
  return {
    id: `sent_comp_${pickIndex}_${book.id}`,
    type: "choice",
    categoryLabel: labelKr,
    promptKr: "뜻에 맞는 문장 고르기",
    contextHintKr: target.kr,
    audioText: target.en,
    options: pick3Choices(
      target.en,
      pairs.map((p) => p.en),
      ["Let's play together!", "I like this story."],
      `${seed}_sent_${pickIndex}`
    ),
    correctOption: target.en,
    correctAnswerDisplay: target.en,
    explanationKr: target.en,
    weakTag: "문장 독해"
  };
}

function buildOrderQuestion(
  book: Book,
  sentences: string[],
  seed: string
): BookQuizQuestion | null {
  const candidates = sentences
    .map((en, i) => ({ en, kr: getSentenceKoreanMeaning(book, en, i), words: en.split(/\s+/).filter(Boolean) }))
    .filter((c) => c.words.length >= 4 && c.words.length <= 7 && c.kr && !isPlaceholderWordMeaning(c.kr));

  const picked =
    candidates[0] ||
    (() => {
      if (!sentences[0]) return null;
      const ws = sentences[0].split(/\s+/).filter(Boolean);
      if (ws.length < 3) return null;
      return { en: sentences[0], kr: getSentenceKoreanMeaning(book, sentences[0], 0), words: ws.slice(0, 6) };
    })();
  if (!picked) return null;

  let tiles = [...picked.words];
  if (tiles.length === 7) {
    tiles = [tiles[0], `${tiles[1]} ${tiles[2]}`, `${tiles[3]} ${tiles[4]}`, `${tiles[5]} ${tiles[6]}`];
  } else if (tiles.length === 6) {
    tiles = [tiles[0], `${tiles[1]} ${tiles[2]}`, tiles[3], `${tiles[4]} ${tiles[5]}`];
  }

  let shuffled = deterministicShuffle(tiles, `${seed}_order`);
  if (shuffled.join("|") === tiles.join("|") && tiles.length >= 2) {
    shuffled = [...tiles.slice(1), tiles[0]];
  }

  return {
    id: `order_${book.id}`,
    type: "order",
    categoryLabel: "문장 만들기",
    promptKr: "순서대로 눌러요",
    contextHintKr: picked.kr,
    audioText: picked.en,
    tiles: shuffled,
    correctOrder: tiles,
    correctAnswerDisplay: tiles.join(" "),
    explanationKr: tiles.join(" "),
    weakTag: "어순"
  };
}

// ============================================================================
// TRUE IN-BOOK PERSONAL FUSION HELPERS (tap_letter & tap_word)
// ============================================================================

function findBookWords(book: Book, sentences: string[]): Array<{ word: string; kr: string }> {
  const out: Array<{ word: string; kr: string }> = [];
  const seen = new Set<string>();
  for (const s of sentences) {
    for (const raw of s.split(/\s+/)) {
      const clean = cleanWordToken(raw);
      if (clean.length < 2 || clean.length > 10 || !/^[a-zA-Z]+$/.test(clean)) continue;
      const key = clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const info = lookupWordMeaning(clean, book);
      out.push({ word: clean, kr: info.hasMeaning && !isPlaceholderWordMeaning(info.kr) ? info.kr : "" });
    }
  }
  return out;
}

function buildInBookAlphabetTap(
  book: Book,
  sentences: string[],
  personal: BookQuizPersonalContext | undefined
): BookQuizQuestion | null {
  const islIdx = Math.max(0, Math.min(4, (personal?.alphaProg?.current_island || 1) - 1));
  const letters = ALPHABET_ISLANDS[islIdx]?.letters || ["A", "B", "C", "D", "E"];
  const bookWords = findBookWords(book, sentences);

  for (const upper of letters) {
    const lower = upper.toLowerCase();
    const matchWord = bookWords.find((w) => w.word.length >= 2 && w.word.toLowerCase().includes(lower));
    if (matchWord) {
      const { tiles, targetIndices } = tokenizeWordWithTarget(matchWord.word, lower);
      if (targetIndices.length > 0 && tiles.length >= 2) {
        return {
          id: `inbook_alpha_${upper}_${matchWord.word}`,
          type: "tap_letter",
          categoryLabel: "책 속 알파벳",
          promptKr: `'${lower}' 글자 누르기`,
          contextHintKr: matchWord.kr || undefined,
          audioText: matchWord.word,
          letterTiles: tiles,
          targetTileIndices: targetIndices,
          correctAnswerDisplay: `${matchWord.word} → '${lower}'`,
          explanationKr: `${matchWord.word} 속 '${lower}'`,
          weakTag: `알파벳 ${upper}`
        };
      }
    }
  }
  return null;
}

function buildInBookPhonicsLetterTap(
  book: Book,
  sentences: string[],
  phState: StudentPhonicsState
): BookQuizQuestion | null {
  const curStep = phState.progress.current_step || 1;
  const stepSpecs = getPhonicsStep(curStep).phonemes;
  const allUpToSpecs = getPhonemesUpToStep(curStep);
  const weakSyms = (phState.progress.weak_phonemes || []).map((s) => s.toLowerCase());

  const candidateSpecs = [
    ...allUpToSpecs.filter((p) => weakSyms.includes(p.symbol.toLowerCase())),
    ...stepSpecs,
    ...allUpToSpecs
  ];
  const seenSym = new Set<string>();
  const bookWords = findBookWords(book, sentences).filter((w) => w.word.length >= 2 && w.word.length <= 8);

  for (const spec of candidateSpecs) {
    const symKey = spec.symbol.toLowerCase().replace(/[^a-z]/g, "");
    if (!symKey || seenSym.has(symKey)) continue;
    seenSym.add(symKey);

    // Prefer a word that starts with the symbol, then any clean occurrence
    const matchWord =
      bookWords.find((w) => w.word.toLowerCase().startsWith(symKey)) ||
      bookWords.find((w) => w.word.toLowerCase().includes(symKey));
    if (!matchWord) continue;

    const { tiles, targetIndices } = tokenizeWordWithTarget(matchWord.word, symKey);
    if (targetIndices.length === 0 || tiles.length < 2) continue;

    return {
      id: `inbook_phoneme_${symKey}_${matchWord.word}`,
      type: "tap_letter",
      categoryLabel: "책 속 파닉스",
      promptKr: `'${spec.soundLabelKr}' 소리 글자 누르기`,
      contextHintKr: matchWord.kr || undefined,
      audioText: matchWord.word,
      phonemeSymbol: symKey,
      letterTiles: tiles,
      targetTileIndices: targetIndices,
      correctAnswerDisplay: `${tiles[targetIndices[0]]} (${spec.soundLabelKr})`,
      explanationKr: `${spec.symbol} = '${spec.soundLabelKr}' 소리`,
      weakTag: spec.symbol
    };
  }
  return null;
}

function buildInBookSightWordTap(
  sentences: string[],
  phState: StudentPhonicsState
): BookQuizQuestion | null {
  const curStep = phState.progress.current_step || 1;
  const weakSet = new Set((phState.progress.weak_sight_words || []).map((w) => w.toLowerCase()));
  const queueWords = (phState.dailySightWordQueue || []).map((q) => ({
    word: q.word,
    meaningKr: q.shortMeaningKr || q.meaningKr
  }));
  const stepWords = getSightWordsForStep(curStep).map((sw) => ({
    word: sw.word,
    meaningKr: sw.shortMeaningKr || sw.meaningKr
  }));
  const upToWords = getSightWordsUpToStep(curStep).map((sw) => ({
    word: sw.word,
    meaningKr: sw.shortMeaningKr || sw.meaningKr
  }));
  const weakWords = PHONICS_SIGHT_WORDS_47.filter((sw) => weakSet.has(sw.word.toLowerCase())).map(
    (sw) => ({ word: sw.word, meaningKr: sw.shortMeaningKr || sw.meaningKr })
  );

  const candidates = [...weakWords, ...queueWords, ...stepWords, ...upToWords];
  const seen = new Set<string>();

  for (const sw of candidates) {
    const key = sw.word.toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);

    for (const s of sentences) {
      const tokens = s.split(/\s+/).filter(Boolean);
      if (tokens.length < 2) continue;
      const targetWordIndices: number[] = [];
      tokens.forEach((tok, idx) => {
        if (cleanWordToken(tok).toLowerCase() === key) targetWordIndices.push(idx);
      });
      if (targetWordIndices.length > 0) {
        return {
          id: `inbook_sw_${key}`,
          type: "tap_word",
          categoryLabel: "책 속 사이트워드",
          promptKr: `'${sw.meaningKr}' 단어 누르기`,
          wordTokens: tokens,
          targetWordIndices,
          audioText: sw.word,
          correctAnswerDisplay: `${sw.word} = ${sw.meaningKr}`,
          explanationKr: `${sw.word} = ${sw.meaningKr}`,
          weakTag: sw.word
        };
      }
    }
  }
  return null;
}

function buildInBookVocabWordTap(
  sentences: string[],
  vocabWords: Array<{ word: string; meaning_kr: string }> | undefined
): BookQuizQuestion | null {
  if (!vocabWords || vocabWords.length === 0) return null;
  for (const v of vocabWords) {
    const key = v.word.toLowerCase().trim();
    if (!key) continue;
    for (const s of sentences) {
      const tokens = s.split(/\s+/).filter(Boolean);
      if (tokens.length < 2) continue;
      const idxs: number[] = [];
      tokens.forEach((tok, idx) => {
        if (cleanWordToken(tok).toLowerCase() === key) idxs.push(idx);
      });
      if (idxs.length > 0) {
        return {
          id: `inbook_vocab_${key}`,
          type: "tap_word",
          categoryLabel: "책 속 영단어",
          promptKr: `'${v.meaning_kr}' 단어 누르기`,
          wordTokens: tokens,
          targetWordIndices: idxs,
          audioText: v.word,
          correctAnswerDisplay: `${v.word} = ${v.meaning_kr}`,
          explanationKr: `${v.word} = ${v.meaning_kr}`,
          weakTag: v.word
        };
      }
    }
  }
  return null;
}

const GRAMMAR_WORD_GROUPS: Array<{
  id: string;
  labelKr: string;
  promptKr: string;
  words: Set<string>;
}> = [
  {
    id: "be_verb",
    labelKr: "책 속 be동사",
    promptKr: "be동사(~이다) 누르기",
    words: new Set(["am", "is", "are", "was", "were"])
  },
  {
    id: "prep",
    labelKr: "책 속 위치 말",
    promptKr: "위치 말 누르기",
    words: new Set(["in", "on", "at", "under", "over", "across", "through", "into", "with", "behind", "near"])
  },
  {
    id: "question",
    labelKr: "책 속 질문 말",
    promptKr: "질문 말 누르기",
    words: new Set(["who", "what", "where", "when", "why", "how", "can", "do", "does"])
  },
  {
    id: "verb",
    labelKr: "책 속 움직임 말",
    promptKr: "움직임 말(동사) 누르기",
    words: new Set([
      "look", "swim", "swims", "glide", "glides", "find", "jump", "blow", "blows",
      "run", "runs", "play", "plays", "eat", "eats", "go", "goes", "see", "like",
      "love", "have", "has", "hide", "hidden", "explores", "dancing", "shining"
    ])
  },
  {
    id: "adj",
    labelKr: "책 속 꾸미는 말",
    promptKr: "꾸미는 말 누르기",
    words: new Set([
      "big", "small", "red", "blue", "green", "happy", "gentle", "clear", "golden",
      "sandy", "soft", "warm", "little", "old", "new", "secret", "ancient", "clean", "glowing"
    ])
  }
];

function buildInBookGrammarWordTap(
  book: Book,
  sentences: string[],
  grState: StudentGrammarState | null | undefined
): BookQuizQuestion | null {
  // Prioritize group matching student's current unit/weak tags
  const unitHint = `${grState?.progress?.current_unit_id || ""} ${Object.keys(grState?.progress?.weak_tags || {}).join(" ")}`.toLowerCase();
  const orderedGroups = [...GRAMMAR_WORD_GROUPS].sort((a, b) => {
    const score = (id: string) =>
      (id === "be_verb" && (unitHint.includes("be") || unitHint.includes("u4"))) ||
      (id === "prep" && (unitHint.includes("prep") || unitHint.includes("s4"))) ||
      (id === "question" && (unitHint.includes("wh") || unitHint.includes("s3")))
        ? -1
        : 0;
    return score(a.id) - score(b.id);
  });

  const bookPosMap = new Map<string, string>();
  for (const v of book.vocab || []) {
    if (v.word && v.pos) bookPosMap.set(v.word.toLowerCase(), v.pos);
  }

  for (const grp of orderedGroups) {
    for (const s of sentences) {
      const tokens = s.split(/\s+/).filter(Boolean);
      if (tokens.length < 3) continue;
      const idxs: number[] = [];
      tokens.forEach((tok, idx) => {
        const lower = cleanWordToken(tok).toLowerCase();
        if (
          grp.words.has(lower) ||
          (grp.id === "verb" && bookPosMap.get(lower) === "동사") ||
          (grp.id === "adj" && bookPosMap.get(lower) === "형용사")
        ) {
          idxs.push(idx);
        }
      });
      if (idxs.length > 0 && idxs.length < tokens.length) {
        const sampleWord = cleanWordToken(tokens[idxs[0]]);
        return {
          id: `inbook_gram_${grp.id}_${sampleWord}`,
          type: "tap_word",
          categoryLabel: grp.labelKr,
          promptKr: grp.promptKr,
          wordTokens: tokens,
          targetWordIndices: idxs,
          audioText: sampleWord,
          correctAnswerDisplay: sampleWord,
          explanationKr: `${sampleWord} = ${grp.labelKr.replace("책 속 ", "")}`,
          weakTag: sampleWord
        };
      }
    }
  }
  return null;
}

function buildInBookFallbackWordTap(
  sentences: string[],
  vocabList: Array<{ word: string; meaning_kr: string }>
): BookQuizQuestion | null {
  for (const v of vocabList) {
    const key = v.word.toLowerCase();
    for (const s of sentences) {
      const tokens = s.split(/\s+/).filter(Boolean);
      if (tokens.length < 2) continue;
      const idxs: number[] = [];
      tokens.forEach((tok, idx) => {
        if (cleanWordToken(tok).toLowerCase() === key) idxs.push(idx);
      });
      if (idxs.length > 0) {
        return {
          id: `inbook_fb_${key}`,
          type: "tap_word",
          categoryLabel: "책 속 단어 찾기",
          promptKr: `'${v.meaning_kr}' 단어 누르기`,
          wordTokens: tokens,
          targetWordIndices: idxs,
          audioText: v.word,
          correctAnswerDisplay: `${v.word} = ${v.meaning_kr}`,
          explanationKr: `${v.word} = ${v.meaning_kr}`,
          weakTag: v.word
        };
      }
    }
  }
  return null;
}

function buildPersonalFusionQuestion(
  student: StudentUser | null | undefined,
  personal: BookQuizPersonalContext | undefined,
  book: Book,
  sentences: string[],
  vocabList: Array<{ word: string; meaning_kr: string }>,
  weekNum: 1 | 2 | 3 | 4
): BookQuizQuestion | null {
  if (student?.alphabet_enabled) {
    const alphaQ = buildInBookAlphabetTap(book, sentences, personal);
    if (alphaQ) return alphaQ;
  }

  const phState = personal?.phonicsState;
  if (phState?.progress?.track_mode === "phonics") {
    const phonemeQ = buildInBookPhonicsLetterTap(book, sentences, phState);
    const sightQ = buildInBookSightWordTap(sentences, phState);
    if (weekNum % 2 === 1) {
      if (phonemeQ) return phonemeQ;
      if (sightQ) return sightQ;
    } else {
      if (sightQ) return sightQ;
      if (phonemeQ) return phonemeQ;
    }
  }

  const vocabTapQ = buildInBookVocabWordTap(sentences, personal?.vocabWords);
  const gramTapQ = buildInBookGrammarWordTap(book, sentences, personal?.grammarState);
  if (weekNum % 2 === 1) {
    if (vocabTapQ) return vocabTapQ;
    if (gramTapQ) return gramTapQ;
  } else {
    if (gramTapQ) return gramTapQ;
    if (vocabTapQ) return vocabTapQ;
  }

  return buildInBookFallbackWordTap(sentences, vocabList);
}

export function buildStorybookMiniQuiz({
  book,
  weekNum,
  student,
  personalContext
}: BuildStorybookMiniQuizInput): BookQuizQuestion[] {
  const seed = `${book.id}_w${weekNum}`;
  const sentences = getBookSentences(book);
  const vocabList = getCleanBookVocab(book);
  const questions: BookQuizQuestion[] = [];

  const pushUnique = (q: BookQuizQuestion | null) => {
    if (!q) return;
    if (questions.some((ex) => ex.id === q.id)) return;
    questions.push(q);
  };

  const personalQ = buildPersonalFusionQuestion(
    student,
    personalContext,
    book,
    sentences,
    vocabList,
    weekNum
  );

  if (weekNum === 1) {
    pushUnique(buildVocabListenQuestion(vocabList, 0, seed));
    pushUnique(buildMeaningToEnglishQuestion(vocabList, vocabList.length > 1 ? 1 : 0, seed));
    pushUnique(personalQ || buildVocabListenQuestion(vocabList, 2, seed));
  } else if (weekNum === 2) {
    pushUnique(
      buildChunkListenQuestion(book, sentences, seed) ||
        buildVocabListenQuestion(vocabList, 0, seed)
    );
    pushUnique(
      buildContextBlankQuestion(book, sentences, vocabList, seed) ||
        buildMeaningToEnglishQuestion(vocabList, 1, seed)
    );
    pushUnique(personalQ || buildVocabListenQuestion(vocabList, 2, seed));
  } else if (weekNum === 3) {
    pushUnique(buildStoryOxQuestion(book, sentences, vocabList, seed));
    pushUnique(buildSentenceComprehensionQuestion(book, sentences, "문장 독해", 0, seed));
    pushUnique(
      buildContextBlankQuestion(book, sentences, vocabList, seed) ||
        buildMeaningToEnglishQuestion(vocabList, 1, seed)
    );
    pushUnique(personalQ || buildVocabListenQuestion(vocabList, 2, seed));
  } else {
    pushUnique(buildSentenceComprehensionQuestion(book, sentences, "문해력 확인", 0, seed));
    pushUnique(buildOrderQuestion(book, sentences, seed));
    pushUnique(buildStoryOxQuestion(book, sentences, vocabList, seed));
    pushUnique(personalQ || buildVocabListenQuestion(vocabList, 1, seed));
  }

  let fallbackIdx = 0;
  const targetLen = weekNum >= 3 ? 3 : 2;
  while (questions.length < targetLen && vocabList.length > 0 && fallbackIdx < vocabList.length) {
    pushUnique(buildVocabListenQuestion(vocabList, fallbackIdx, `${seed}_fb_${fallbackIdx}`));
    fallbackIdx += 1;
  }

  return questions;
}
