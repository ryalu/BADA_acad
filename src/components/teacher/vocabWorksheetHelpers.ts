import type { VocabAffixItem, VocabWord } from "../../types";

export interface PrintableVocabItem {
  id: string;
  word: string;
  displayWord: string;
  meaningKr: string;
  imageUrl?: string | null;
  phonicsPattern?: string;
  phonicsStart?: number;
  phonicsEnd?: number;
  affixInfo?: {
    affix: string;
    affixType: "prefix" | "suffix";
    affixMeaningKr: string;
    rootWord: string;
    rootMeaningKr: string;
    derivedWord: string;
    derivedMeaningKr: string;
    explanationKr: string;
  };
}

export interface WordSearchPlacement {
  id: string;
  displayWord: string;
  cleanWord: string;
  meaningKr: string;
  row: number;
  col: number;
  dir: "H" | "V";
}

export interface WordSearchResult {
  size: number;
  grid: string[][];
  placedItems: WordSearchPlacement[];
  answerCellKeys: Set<string>;
}

const FALLBACK_DISTRACTORS = [
  "apple",
  "ocean",
  "bright",
  "happy",
  "cloud",
  "music",
  "tiger",
  "flower",
  "dream",
  "bridge"
];

/**
 * Normalizes Stage 1/2 VocabWord[] or Stage 3 VocabAffixItem[] into a unified printable item list.
 */
export function normalizeVocabItems(
  stage: 1 | 2 | 3,
  words: VocabWord[] = [],
  affixItems: VocabAffixItem[] = []
): PrintableVocabItem[] {
  if (stage === 3) {
    return (affixItems || []).map((a) => ({
      id: a.id,
      word: String(a.derived_word || a.root_word || "").trim(),
      displayWord: String(a.derived_word || a.root_word || "").trim(),
      meaningKr: String(a.derived_meaning_kr || a.root_meaning_kr || "").trim(),
      imageUrl: null,
      affixInfo: {
        affix: a.affix,
        affixType: a.affix_type,
        affixMeaningKr: a.affix_meaning_kr,
        rootWord: a.root_word,
        rootMeaningKr: a.root_meaning_kr,
        derivedWord: a.derived_word,
        derivedMeaningKr: a.derived_meaning_kr,
        explanationKr: a.explanation_kr
      }
    }));
  }

  return (words || []).map((w) => {
    const firstSpan = Array.isArray(w.phonics_spans) ? w.phonics_spans[0] : undefined;
    return {
      id: w.id,
      word: String(w.word || w.display_word || "").trim(),
      displayWord: String(w.display_word || w.word || "").trim(),
      meaningKr: String(w.meaning_kr || "").trim(),
      imageUrl: w.image_url || null,
      phonicsPattern: firstSpan?.pattern,
      phonicsStart: typeof firstSpan?.start === "number" ? firstSpan.start : undefined,
      phonicsEnd: typeof firstSpan?.end === "number" ? firstSpan.end : undefined
    };
  });
}

export function createSeededRng(seed: number): () => number {
  let state = (Number(seed) || 1) >>> 0;
  if (state === 0) state = 0x6d2b79f5;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle<T>(arr: T[], seed: number): T[] {
  const out = [...arr];
  const rng = createSeededRng(seed);
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

export function chunkArray<T>(arr: T[], size: number): T[][] {
  if (!arr || arr.length === 0) return [];
  const safeSize = Math.max(1, Math.floor(size));
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += safeSize) {
    out.push(arr.slice(i, i + safeSize));
  }
  return out;
}

/**
 * Masks target phonics pattern (if Stage 2) or 1-2 core vowels/letters without erasing the whole word.
 */
export function buildMissingLetterMask(
  item: PrintableVocabItem,
  seed = 1
): { masked: string; missingChars: string } {
  const raw = String(item.word || "").trim();
  if (!raw) return { masked: "", missingChars: "" };

  const maskSet = new Set<number>();
  const hasValidSpan =
    typeof item.phonicsStart === "number" &&
    typeof item.phonicsEnd === "number" &&
    item.phonicsEnd > item.phonicsStart &&
    item.phonicsEnd <= raw.length &&
    item.phonicsEnd - item.phonicsStart < raw.length;

  if (hasValidSpan) {
    for (let i = item.phonicsStart!; i < item.phonicsEnd!; i += 1) {
      if (/[a-zA-Z]/.test(raw[i])) maskSet.add(i);
    }
  } else {
    const letterIndices: number[] = [];
    const vowelIndices: number[] = [];
    for (let i = 0; i < raw.length; i += 1) {
      if (/[a-zA-Z]/.test(raw[i])) {
        letterIndices.push(i);
        if (i > 0 && /[aeiouAEIOU]/.test(raw[i])) vowelIndices.push(i);
      }
    }

    const wantCount = letterIndices.length >= 6 ? 2 : 1;
    const rng = createSeededRng(seed + raw.length * 31);
    const pool =
      vowelIndices.length >= wantCount
        ? vowelIndices
        : letterIndices.filter((_, idx) => idx > 0 || letterIndices.length <= 2);

    const shuffledPool = seededShuffle(pool, Math.floor(rng() * 9973) + 1);
    for (const idx of shuffledPool) {
      if (maskSet.size >= wantCount) break;
      if (maskSet.size + 1 < letterIndices.length) {
        maskSet.add(idx);
      }
    }
    if (maskSet.size === 0 && letterIndices.length >= 2) {
      maskSet.add(letterIndices[Math.min(1, letterIndices.length - 1)]);
    } else if (maskSet.size === 0 && letterIndices.length === 1) {
      maskSet.add(letterIndices[0]);
    }
  }

  let masked = "";
  let missingChars = "";
  for (let i = 0; i < raw.length; i += 1) {
    if (maskSet.has(i)) {
      masked += "_";
      missingChars += raw[i];
    } else {
      masked += raw[i];
    }
  }
  return { masked, missingChars };
}

/**
 * Splits a word into shuffled alphabetical shell tiles, ensuring order differs when possible.
 */
export function buildScrambledLetters(word: string, seed = 1): string[] {
  const letters = String(word || "")
    .replace(/[^a-zA-Z]/g, "")
    .toLowerCase()
    .split("");
  if (letters.length <= 1) return letters;

  const original = letters.join("");
  let scrambled = seededShuffle(letters, seed + letters.length * 17);
  if (scrambled.join("") === original && new Set(letters).size > 1) {
    scrambled = [...scrambled.slice(1), scrambled[0]];
  }
  return scrambled;
}

/**
 * Selects 3 distinct distractors from the unit pool (preferring similar initial letter/length)
 * plus the target word, returned deterministically shuffled.
 */
export function buildQuizOptions(
  item: PrintableVocabItem,
  pool: PrintableVocabItem[],
  seed = 1
): string[] {
  const target = item.displayWord || item.word;
  const targetLower = target.toLowerCase();
  const targetMeaningNorm = String(item.meaningKr || "").trim().toLowerCase();
  const initial = targetLower[0] || "";

  const candidates = (pool || [])
    .filter((p) => {
      const w = String(p.displayWord || p.word || "").trim();
      if (!w || w.toLowerCase() === targetLower) return false;
      const mNorm = String(p.meaningKr || "").trim().toLowerCase();
      if (targetMeaningNorm && mNorm && mNorm === targetMeaningNorm) return false;
      return true;
    })
    .map((p) => p.displayWord || p.word);

  const prioritized = [...candidates].sort((a, b) => {
    const aSame = a.toLowerCase().startsWith(initial) ? 0 : 1;
    const bSame = b.toLowerCase().startsWith(initial) ? 0 : 1;
    if (aSame !== bSame) return aSame - bSame;
    return Math.abs(a.length - target.length) - Math.abs(b.length - target.length);
  });

  const chosen: string[] = [target];
  const seen = new Set<string>([targetLower]);

  for (const w of prioritized) {
    if (chosen.length >= 4) break;
    const lw = w.toLowerCase();
    if (seen.has(lw)) continue;
    seen.add(lw);
    chosen.push(w);
  }

  for (const fb of FALLBACK_DISTRACTORS) {
    if (chosen.length >= 4) break;
    if (seen.has(fb)) continue;
    seen.add(fb);
    chosen.push(fb);
  }

  return seededShuffle(chosen, seed + target.length * 13);
}

/**
 * Generates a clean horizontal (H) & vertical (V) uppercase Word Search grid
 * supporting intersection preference and returning highlighted answer cell coordinates.
 */
export function buildWordSearchGrid(
  items: PrintableVocabItem[],
  seed = 1
): WordSearchResult {
  const cleanEntries = items
    .slice(0, 12)
    .map((it) => ({
      id: it.id,
      displayWord: it.displayWord || it.word,
      cleanWord: String(it.word || "").replace(/[^a-zA-Z]/g, "").toUpperCase(),
      meaningKr: it.meaningKr
    }))
    .filter((e) => e.cleanWord.length >= 2 && e.cleanWord.length <= 12);

  const maxLen = cleanEntries.reduce((m, e) => Math.max(m, e.cleanWord.length), 6);
  const size = Math.max(10, Math.min(13, maxLen + 2));

  const grid: (string | null)[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => null)
  );
  const placedItems: WordSearchPlacement[] = [];
  const answerCellKeys = new Set<string>();
  const rng = createSeededRng(seed + cleanEntries.length * 97);

  const orderedEntries = [...cleanEntries].sort(
    (a, b) => b.cleanWord.length - a.cleanWord.length
  );

  const canPlace = (word: string, r: number, c: number, dir: "H" | "V"): number => {
    let intersections = 0;
    for (let i = 0; i < word.length; i += 1) {
      const nr = dir === "V" ? r + i : r;
      const nc = dir === "H" ? c + i : c;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) return -1;
      const existing = grid[nr][nc];
      if (existing !== null && existing !== word[i]) return -1;
      if (existing === word[i]) intersections += 1;
    }
    return intersections;
  };

  const commitPlace = (
    entry: (typeof cleanEntries)[number],
    r: number,
    c: number,
    dir: "H" | "V"
  ) => {
    for (let i = 0; i < entry.cleanWord.length; i += 1) {
      const nr = dir === "V" ? r + i : r;
      const nc = dir === "H" ? c + i : c;
      grid[nr][nc] = entry.cleanWord[i];
      answerCellKeys.add(`${nr},${nc}`);
    }
    placedItems.push({
      id: entry.id,
      displayWord: entry.displayWord,
      cleanWord: entry.cleanWord,
      meaningKr: entry.meaningKr,
      row: r,
      col: c,
      dir
    });
  };

  for (let idx = 0; idx < orderedEntries.length; idx += 1) {
    const entry = orderedEntries[idx];
    const word = entry.cleanWord;
    if (word.length > size) continue;

    const dirs: ("H" | "V")[] = idx % 2 === 0 ? ["H", "V"] : ["V", "H"];
    let bestCandidate: { r: number; c: number; dir: "H" | "V"; score: number } | null = null;

    const rowOrder = seededShuffle(
      Array.from({ length: size }, (_, i) => i),
      Math.floor(rng() * 10000) + idx + 1
    );
    const colOrder = seededShuffle(
      Array.from({ length: size }, (_, i) => i),
      Math.floor(rng() * 10000) + idx + 31
    );

    for (const dir of dirs) {
      for (const r of rowOrder) {
        for (const c of colOrder) {
          const hits = canPlace(word, r, c, dir);
          if (hits < 0) continue;
          const score = hits * 10 + (dir === dirs[0] ? 1 : 0);
          if (!bestCandidate || score > bestCandidate.score) {
            bestCandidate = { r, c, dir, score };
          }
          if (hits > 0) break;
        }
        if (bestCandidate && bestCandidate.score >= 10) break;
      }
    }

    if (bestCandidate) {
      commitPlace(entry, bestCandidate.r, bestCandidate.c, bestCandidate.dir);
    }
  }

  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const finalGrid: string[][] = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (_, c) => {
      if (grid[r][c]) return grid[r][c]!;
      return alphabet[Math.floor(rng() * alphabet.length)];
    })
  );

  // Restore original item order in checklist so students follow unit order neatly
  const itemOrder = new Map(cleanEntries.map((e, i) => [e.id, i]));
  placedItems.sort(
    (a, b) => (itemOrder.get(a.id) ?? 999) - (itemOrder.get(b.id) ?? 999)
  );

  return {
    size,
    grid: finalGrid,
    placedItems,
    answerCellKeys
  };
}
