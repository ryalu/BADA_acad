import rawData from "../../data/phonics_decodable_books.json";

export interface PhonicsPhonemeSpec {
  symbol: string;
  soundLabelKr: string;
  ipa: string;
  mouthTipKr: string;
  ttsSound: string;
  exampleWord: string;
  exampleMeaningKr: string;
}

export interface PhonicsStepSpec {
  step: number;
  titleKr: string;
  subtitleKr: string;
  goalKr: string;
  phonemes: PhonicsPhonemeSpec[];
  bookCoreSightWords: string[];
  allSightWords: string[];
  bookIds: string[];
}

export interface PhonicsSightWordSpec {
  word: string;
  step: number;
  isBookCore: boolean;
  dolchGroup: string;
  meaningKr: string;
  shortMeaningKr: string;
  exampleEn: string;
  exampleKr: string;
  imageUrl: string | null;
  badgeText?: string;
}

export interface PhonicsBlendWordSpec {
  word: string;
  tiles: string[];
  onset: string;
  rime: string;
  meaningKr: string;
}

export interface PhonicsDecodablePageSpec {
  page_index: number;
  en: string;
  kr: string;
  scene_kr: string;
  prompt_en: string;
}

export interface PhonicsDecodableBookSpec {
  id: string;
  step: number;
  book_idx: number;
  title: string;
  subtitle_kr: string;
  cover_theme: string;
  characters: string[];
  cover_scene_kr: string;
  cover_prompt_en: string;
  sight_words: string[];
  blend_words: PhonicsBlendWordSpec[];
  pages: PhonicsDecodablePageSpec[];
}

export const PHONICS_SERIES_TITLE_KR: string = rawData.series_title_kr;
export const PHONICS_STEPS: PhonicsStepSpec[] = rawData.steps as PhonicsStepSpec[];
export const PHONICS_SIGHT_WORDS_47: PhonicsSightWordSpec[] =
  rawData.sight_words as PhonicsSightWordSpec[];
export const PHONICS_DECODABLE_BOOKS: PhonicsDecodableBookSpec[] =
  rawData.books as PhonicsDecodableBookSpec[];

const SIGHT_MAP = new Map<string, PhonicsSightWordSpec>(
  PHONICS_SIGHT_WORDS_47.map((item) => [item.word.toLowerCase(), item])
);

const BOOK_MAP = new Map<string, PhonicsDecodableBookSpec>(
  PHONICS_DECODABLE_BOOKS.map((b) => [b.id, b])
);

export function getPhonicsStep(step: number): PhonicsStepSpec {
  const safe = Math.min(4, Math.max(1, Number(step) || 1));
  return PHONICS_STEPS.find((s) => s.step === safe) || PHONICS_STEPS[0];
}

export function getPhonicsBook(bookId?: string | null): PhonicsDecodableBookSpec | null {
  if (!bookId) return null;
  return BOOK_MAP.get(String(bookId).trim()) || null;
}

export function getPhonicsBookByStepIdx(
  step: number,
  bookIdx: number
): PhonicsDecodableBookSpec {
  const safeStep = Math.min(4, Math.max(1, Number(step) || 1));
  const safeIdx = Math.min(3, Math.max(1, Number(bookIdx) || 1));
  return (
    PHONICS_DECODABLE_BOOKS.find(
      (b) => b.step === safeStep && b.book_idx === safeIdx
    ) || PHONICS_DECODABLE_BOOKS[0]
  );
}

export function getSightWordMeta(word?: string | null): PhonicsSightWordSpec | null {
  if (!word) return null;
  return SIGHT_MAP.get(String(word).trim().toLowerCase()) || null;
}

export function getSightWordsUpToStep(step: number): PhonicsSightWordSpec[] {
  const safe = Math.min(4, Math.max(1, Number(step) || 1));
  return PHONICS_SIGHT_WORDS_47.filter((w) => w.step <= safe);
}

export function getSightWordsForStep(step: number): PhonicsSightWordSpec[] {
  const safe = Math.min(4, Math.max(1, Number(step) || 1));
  return PHONICS_SIGHT_WORDS_47.filter((w) => w.step === safe);
}

export function getPhonemesUpToStep(step: number): PhonicsPhonemeSpec[] {
  const safe = Math.min(4, Math.max(1, Number(step) || 1));
  return PHONICS_STEPS.filter((s) => s.step <= safe).flatMap((s) => s.phonemes);
}

export function isPhonicsDecodableBookId(bookId?: string | null): boolean {
  return /^ph_s[1-4]_b[1-3]$/.test(String(bookId || "").trim());
}
