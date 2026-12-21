import {
  getPhonicsBookByStepIdx,
  getPhonicsStep,
  getPhonemesUpToStep,
  getSightWordMeta,
  type PhonicsBlendWordSpec,
  type PhonicsDecodableBookSpec,
  type PhonicsPhonemeSpec,
  type PhonicsSightWordSpec
} from "../../data/phonicsKindergarten";
import { getPhonemeMouthMeta } from "../../data/phonicsMouths";
import type { WorksheetNameMode } from "./worksheetPrinter";
import {
  CALIBRATION_SCRIPT_SNIPPET,
  escHtml,
  renderRuledSvgBlock
} from "./worksheetRuledSvg";
import { getWorksheetTheme } from "./worksheetThemes";
import { seededShuffle } from "./vocabWorksheetHelpers";

export type PhonicsWorksheetScope = "book" | "step";
export type PhonicsSightWordScope = "book" | "step";
export type PhonicsActivityId =
  | "phoneme_trace"
  | "sound_find"
  | "blend_write"
  | "word_match"
  | "sight_words"
  | "story_read"
  | "step_check";

export interface PrintPhonicsWorksheetOptions {
  step: number;
  scope: PhonicsWorksheetScope;
  bookIdx?: number;
  sightWordScope?: PhonicsSightWordScope;
  activities: PhonicsActivityId[];
  showMouthImages?: boolean;
  includeAnswerKey?: boolean;
  shuffleSeed?: number;
  studentName?: string;
  nameMode?: WorksheetNameMode;
  assetOrigin?: string;
  preOpenedWindow?: Window | null;
}

interface PageDraft {
  badgeText: string;
  subtitleKr: string;
  bodyHtml: string;
  footerNote: string;
  isCheck?: boolean;
  checkTotal?: number;
}

interface AnswerItem {
  num: number | string;
  prompt: string;
  answer: string;
}

interface AnswerSection {
  title: string;
  items: AnswerItem[];
}

const PHONICS_THEME = getWorksheetTheme({
  id: "bada_level2_ocean_friends",
  title: "BADA Phonics",
  full_text: "ocean popo"
});

const VOWEL_SET = new Set(["a", "e", "i", "o", "u"]);
const END_ONLY_SET = new Set(["ck", "ll", "x"]);
const DIGRAPH_SET = new Set(["ck", "ll", "sh", "ch", "th"]);

function resolveAssetUrl(url: string | null | undefined, origin: string): string {
  const raw = String(url || "").trim();
  if (!raw) return "";
  if (raw.startsWith("http://") || raw.startsWith("https://") || raw.startsWith("data:")) {
    return raw;
  }
  const cleanOrigin = origin.replace(/\/+$/, "");
  if (!cleanOrigin) return raw;
  return `${cleanOrigin}${raw.startsWith("/") ? raw : `/${raw}`}`;
}

function balancedChunk<T>(items: T[], maxPerPage: number): T[][] {
  if (!items || items.length === 0) return [];
  const cap = Math.max(1, Math.floor(maxPerPage));
  const pageCount = Math.ceil(items.length / cap);
  const base = Math.floor(items.length / pageCount);
  const extra = items.length % pageCount;
  const pages: T[][] = [];
  let cursor = 0;
  for (let p = 0; p < pageCount; p += 1) {
    const size = base + (p < extra ? 1 : 0);
    pages.push(items.slice(cursor, cursor + size));
    cursor += size;
  }
  return pages;
}

function shuffleNotIdentical<T>(items: T[], seed: number): T[] {
  if (items.length <= 1) return [...items];
  const out = seededShuffle(items, seed);
  if (out.every((v, idx) => v === items[idx])) {
    const first = out.shift()!;
    out.push(first);
  }
  return out;
}

function escapeRegex(s: string): string {
  return String(s || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildSightWordRegex(word: string): RegExp {
  const clean = String(word || "").trim();
  const escaped = escapeRegex(clean);
  return new RegExp(`\\b${escaped}\\b`, "gi");
}

function highlightPhonemeInWord(word: string, symbol: string): string {
  const cleanWord = String(word || "");
  const cleanSym = String(symbol || "").trim();
  if (!cleanWord || !cleanSym) return escHtml(cleanWord);
  if (END_ONLY_SET.has(cleanSym.toLowerCase())) {
    const idx = cleanWord.toLowerCase().lastIndexOf(cleanSym.toLowerCase());
    if (idx < 0) return escHtml(cleanWord);
    return `${escHtml(cleanWord.slice(0, idx))}<span class="ph-hl">${escHtml(
      cleanWord.slice(idx, idx + cleanSym.length)
    )}</span>${escHtml(cleanWord.slice(idx + cleanSym.length))}`;
  }
  const rx = new RegExp(`(${escapeRegex(cleanSym)})`, "gi");
  return cleanWord
    .split(rx)
    .map((part) =>
      part.toLowerCase() === cleanSym.toLowerCase()
        ? `<span class="ph-hl">${escHtml(part)}</span>`
        : escHtml(part)
    )
    .join("");
}

const HOMOPHONE_PHONEME_GROUPS: string[][] = [
  ["c", "k", "ck"],
  ["l", "ll"],
  ["f", "ff"],
  ["s", "ss"],
  ["z", "zz"]
];

function getForbiddenPhonemeSet(targetLower: string): Set<string> {
  const out = new Set<string>([targetLower]);
  for (const grp of HOMOPHONE_PHONEME_GROUPS) {
    if (grp.includes(targetLower)) {
      for (const member of grp) out.add(member);
    }
  }
  return out;
}

function pickDistractorPhonemes(
  target: string,
  pool: PhonicsPhonemeSpec[],
  count: number,
  seed: number,
  position: "start" | "medial" | "end" = "medial"
): string[] {
  const targetLower = String(target || "").trim().toLowerCase();
  const targetIsVowel = VOWEL_SET.has(targetLower);
  const forbidden = getForbiddenPhonemeSet(targetLower);
  const uniqPool = Array.from(
    new Set(
      (pool || [])
        .map((p) => String(p.symbol || "").trim().toLowerCase())
        .filter(
          (sym) =>
            sym &&
            !forbidden.has(sym) &&
            !(position === "start" && END_ONLY_SET.has(sym))
        )
    )
  );
  const sameGroup = seededShuffle(
    uniqPool.filter((sym) => VOWEL_SET.has(sym) === targetIsVowel),
    seed + 11
  );
  const diffGroup = seededShuffle(
    uniqPool.filter((sym) => VOWEL_SET.has(sym) !== targetIsVowel),
    seed + 29
  );
  const fallbacks = targetIsVowel
    ? ["a", "e", "i", "o", "u"]
    : ["s", "m", "t", "p", "n", "d", "g", "b", "r", "h"];

  const chosen: string[] = [];
  const seen = new Set<string>(forbidden);
  for (const cand of [...sameGroup, ...diffGroup, ...fallbacks]) {
    if (chosen.length >= count) break;
    if (!cand || seen.has(cand)) continue;
    if (position === "start" && END_ONLY_SET.has(cand)) continue;
    seen.add(cand);
    chosen.push(cand);
  }
  return chosen;
}

function pickDistractorStrings(
  target: string,
  pool: string[],
  fallbacks: string[],
  count: number,
  seed: number
): string[] {
  const targetClean = String(target || "").trim();
  const targetLower = targetClean.toLowerCase();
  const uniqueCands = Array.from(
    new Set(
      pool
        .map((s) => String(s || "").trim())
        .filter((s) => s && s.toLowerCase() !== targetLower)
    )
  );
  const prioritized = seededShuffle(uniqueCands, seed).sort((a, b) => {
    const aLenDiff = Math.abs(a.length - targetClean.length);
    const bLenDiff = Math.abs(b.length - targetClean.length);
    if (aLenDiff <= 1 && bLenDiff > 1) return -1;
    if (bLenDiff <= 1 && aLenDiff > 1) return 1;
    return 0;
  });

  const out: string[] = [];
  const seen = new Set<string>([targetLower]);
  for (const cand of [...prioritized, ...fallbacks]) {
    if (out.length >= count) break;
    const lc = cand.toLowerCase();
    if (!cand || seen.has(lc)) continue;
    seen.add(lc);
    out.push(cand);
  }
  return out;
}

function dedupeBlendWords(books: PhonicsDecodableBookSpec[]): PhonicsBlendWordSpec[] {
  const map = new Map<string, PhonicsBlendWordSpec>();
  for (const bk of books) {
    for (const bw of bk.blend_words || []) {
      const key = String(bw.word || "").trim().toLowerCase();
      if (!key || map.has(key)) continue;
      map.set(key, bw);
    }
  }
  return Array.from(map.values());
}

function resolveSightWords(words: string[]): PhonicsSightWordSpec[] {
  const map = new Map<string, PhonicsSightWordSpec>();
  for (const w of words) {
    const key = String(w || "").trim().toLowerCase();
    if (!key || map.has(key)) continue;
    const meta = getSightWordMeta(w);
    if (meta) map.set(key, meta);
  }
  return Array.from(map.values());
}

function buildPhonemeTracePages(
  phonemes: PhonicsPhonemeSpec[],
  showMouthImages: boolean,
  origin: string
): PageDraft[] {
  const chunks = balancedChunk(phonemes, 3);
  return chunks.map((chunk, cIdx) => {
    const cardsHtml = chunk
      .map((p) => {
        const symLower = String(p.symbol || "").trim().toLowerCase();
        const mouthMeta = getPhonemeMouthMeta(symLower);
        const mouthUrl = resolveAssetUrl(mouthMeta.imageUrl, origin);
        const repeatCount = symLower.length >= 2 ? 3 : 4;
        const traceSymSvg = renderRuledSvgBlock({
          repeatItems: Array.from({ length: repeatCount }, () => symLower),
          showShadow: true,
          fontSize: 30,
          maxChars: 24,
          minLines: 1,
          svgWidth: 330,
          theme: PHONICS_THEME
        });
        const blankSymSvg = renderRuledSvgBlock({
          text: "",
          showShadow: false,
          fontSize: 30,
          maxChars: 24,
          minLines: 1,
          svgWidth: 330,
          theme: PHONICS_THEME
        });
        const traceExampleSvg = renderRuledSvgBlock({
          repeatItems: [p.exampleWord, p.exampleWord],
          showShadow: true,
          fontSize: 28,
          maxChars: 24,
          minLines: 1,
          svgWidth: 330,
          theme: PHONICS_THEME
        });
        const mouthImgHtml =
          showMouthImages && mouthUrl
            ? `<img class="mouth-img" src="${escHtml(mouthUrl)}" alt="${escHtml(symLower)}" />`
            : "";

        return `
          <div class="ph-trace-card">
            <div class="ph-trace-left">
              <div class="ph-symbol-big">${escHtml(symLower)}</div>
              <div class="ph-sound-kr">${escHtml(mouthMeta.shortSoundKr)}</div>
              <div class="ph-cue-pill">${escHtml(mouthMeta.cueBadgeKr)}</div>
              ${mouthImgHtml}
            </div>
            <div class="ph-trace-right">
              <div class="ph-ex-top">
                <div class="ph-ex-left">
                  <span class="ph-ex-word">${highlightPhonemeInWord(p.exampleWord, symLower)}</span>
                  <span class="ph-ex-meaning">${escHtml(p.exampleMeaningKr)}</span>
                </div>
                <div class="read-circles" title="3번 소리 내어 읽기">
                  <span class="read-dot"></span><span class="read-dot"></span><span class="read-dot"></span>
                </div>
              </div>
              <div class="ph-ruled-stack">
                <div class="ph-ruled-row">${traceSymSvg}</div>
                <div class="ph-ruled-row">${blankSymSvg}</div>
                <div class="ph-ruled-row">${traceExampleSvg}</div>
              </div>
            </div>
          </div>
        `;
      })
      .join("");

    return {
      badgeText: chunks.length > 1 ? `음가 쓰기 ${cIdx + 1}` : "음가 · 입모양 쓰기",
      subtitleKr: "소리 내어 말하며 음가와 대표 단어를 4선에 따라 써 보세요.",
      bodyHtml: `<div class="ph-trace-list">${cardsHtml}</div>`,
      footerNote: "소리를 3번 따라 말한 뒤 ○에 색칠하고 반듯하게 써 보세요."
    };
  });
}

function buildSoundFindPages(
  blendWords: PhonicsBlendWordSpec[],
  stepPhonemes: PhonicsPhonemeSpec[],
  distractorPool: PhonicsPhonemeSpec[],
  shuffleSeed: number
): { pages: PageDraft[]; answers: AnswerItem[] } {
  const stepPhonemeSet = new Set(stepPhonemes.map((p) => String(p.symbol || "").toLowerCase()));
  const chunks = balancedChunk(blendWords, 8);
  const answers: AnswerItem[] = [];
  let globalIdx = 0;

  const pages: PageDraft[] = chunks.map((chunk, cIdx) => {
    const cardsHtml = chunk
      .map((bw) => {
        const idx = globalIdx;
        globalIdx += 1;
        const tiles = Array.isArray(bw.tiles) && bw.tiles.length > 0 ? bw.tiles : bw.word.split("");
        const lastTile = String(tiles[tiles.length - 1] || "").toLowerCase();
        const vowelTileIdx = tiles.findIndex((t) => VOWEL_SET.has(String(t || "").toLowerCase()));
        let targetPos: "start" | "medial" | "end" = "start";
        let targetIdx = 0;
        if (END_ONLY_SET.has(lastTile) || (DIGRAPH_SET.has(lastTile) && stepPhonemeSet.has(lastTile))) {
          targetPos = "end";
          targetIdx = tiles.length - 1;
        } else if (idx % 3 === 1 && vowelTileIdx > 0 && vowelTileIdx < tiles.length - 1) {
          targetPos = "medial";
          targetIdx = vowelTileIdx;
        } else if (idx % 3 === 2 && tiles.length >= 3) {
          targetPos = "end";
          targetIdx = tiles.length - 1;
        }
        const targetTile = String(tiles[targetIdx] || "").toLowerCase();

        const distractors = pickDistractorPhonemes(
          targetTile,
          distractorPool,
          2,
          shuffleSeed + idx * 17,
          targetPos
        );
        const choices = seededShuffle([targetTile, ...distractors], shuffleSeed + idx * 19 + 5);

        const tileChipsHtml = tiles
          .map((t, tIdx) =>
            tIdx === targetIdx
              ? `<span class="sf-tile sf-tile-blank">?</span>`
              : `<span class="sf-tile">${escHtml(t)}</span>`
          )
          .join("");

        const maskedPrompt = tiles
          .map((t, tIdx) => (tIdx === targetIdx ? "_" : t))
          .join(" ");

        answers.push({
          num: idx + 1,
          prompt: `${maskedPrompt} (${bw.meaningKr})`,
          answer: `${targetTile} → ${bw.word}`
        });

        const choicesHtml = choices
          .map((ch) => `<span class="choice-bubble">${escHtml(ch)}</span>`)
          .join("");

        return `
          <div class="sf-card">
            <div class="sf-card-top">
              <span class="num-pill">${idx + 1}</span>
              <span class="sf-pos-badge">${
                targetPos === "end" ? "끝소리" : targetPos === "medial" ? "가운데 모음" : "첫소리"
              }</span>
              <span class="sf-meaning">${escHtml(bw.meaningKr)}</span>
            </div>
            <div class="sf-tiles-row">${tileChipsHtml}</div>
            <div class="sf-choices-row">${choicesHtml}</div>
          </div>
        `;
      })
      .join("");

    return {
      badgeText: chunks.length > 1 ? `소리 찾기 ${cIdx + 1}` : "첫소리 · 끝소리 찾기",
      subtitleKr: "단어 뜻을 보고 빈칸에 알맞은 소리 글자에 동그라미(○) 하세요.",
      bodyHtml: `<div class="sf-grid">${cardsHtml}</div>`,
      footerNote: "소리를 또박또박 발음해 보며 알맞은 첫소리나 끝소리를 골라 보세요."
    };
  });

  return { pages, answers };
}

function buildBlendWritePages(blendWords: PhonicsBlendWordSpec[]): PageDraft[] {
  const chunks = balancedChunk(blendWords, 6);
  let globalIdx = 0;

  return chunks.map((chunk, cIdx) => {
    const rowsHtml = chunk
      .map((bw) => {
        globalIdx += 1;
        const tiles = Array.isArray(bw.tiles) && bw.tiles.length > 0 ? bw.tiles : bw.word.split("");
        const tilesHtml = tiles
          .map(
            (t, tIdx) => `
              ${tIdx > 0 ? `<span class="bw-plus">+</span>` : ""}
              <div class="bw-tile-col">
                <span class="bw-tile">${escHtml(t)}</span>
                <span class="bw-sound-dot"></span>
              </div>
            `
          )
          .join("");

        const traceSvg = renderRuledSvgBlock({
          text: bw.word,
          showShadow: true,
          fontSize: 29,
          maxChars: 12,
          minLines: 1,
          svgWidth: 155,
          theme: PHONICS_THEME
        });
        const blankSvg = renderRuledSvgBlock({
          text: "",
          showShadow: false,
          fontSize: 29,
          maxChars: 12,
          minLines: 1,
          svgWidth: 155,
          theme: PHONICS_THEME
        });

        return `
          <div class="bw-row">
            <div class="bw-left">
              <span class="num-pill">${globalIdx}</span>
              <div class="bw-tiles-wrap">${tilesHtml}</div>
              <span class="bw-arrow">→</span>
              <span class="bw-meaning">${escHtml(bw.meaningKr)}</span>
            </div>
            <div class="bw-write-boxes">
              <div class="bw-ruled-box">${traceSvg}</div>
              <div class="bw-ruled-box">${blankSvg}</div>
            </div>
          </div>
        `;
      })
      .join("");

    return {
      badgeText: chunks.length > 1 ? `소리 합쳐 쓰기 ${cIdx + 1}` : "소리 합쳐 쓰기",
      subtitleKr: "아래 점(•)을 손으로 짚으며 소리를 하나씩 읽고 합쳐서 단어를 써 보세요.",
      bodyHtml: `<div class="bw-list">${rowsHtml}</div>`,
      footerNote: "각 타일 아래 점을 짚으며 '첫소리 + 가운데소리 + 끝소리 → 단어' 순으로 읽어 보세요."
    };
  });
}

function buildWordMatchPages(
  blendWords: PhonicsBlendWordSpec[],
  shuffleSeed: number
): { pages: PageDraft[]; answers: AnswerItem[] } {
  const chunks = balancedChunk(blendWords, 8);
  const answers: AnswerItem[] = [];
  let globalIdx = 0;

  const pages: PageDraft[] = chunks.map((chunk, cIdx) => {
    const startNum = globalIdx + 1;
    const shuffledMeanings = shuffleNotIdentical(
      chunk.map((item) => item.meaningKr),
      shuffleSeed + cIdx * 31 + startNum
    );

    const rowsHtml = chunk
      .map((bw, idx) => {
        globalIdx += 1;
        answers.push({
          num: globalIdx,
          prompt: bw.word,
          answer: bw.meaningKr
        });
        return `
          <div class="wm-row">
            <div class="wm-left">
              <span class="num-pill">${globalIdx}</span>
              <span class="wm-word">${escHtml(bw.word)}</span>
              <span class="wm-dot"></span>
            </div>
            <div class="wm-gap"></div>
            <div class="wm-right">
              <span class="wm-dot"></span>
              <span class="wm-meaning">${escHtml(shuffledMeanings[idx])}</span>
            </div>
          </div>
        `;
      })
      .join("");

    return {
      badgeText: chunks.length > 1 ? `단어·뜻 연결 ${cIdx + 1}` : "단어 · 뜻 선 잇기",
      subtitleKr: "왼쪽의 파닉스 단어와 오른쪽의 알맞은 뜻을 점과 점을 이어 연결하세요.",
      bodyHtml: `<div class="wm-list">${rowsHtml}</div>`,
      footerNote: "단어를 소리 내어 읽어 본 뒤 뜻과 선으로 연결해 보세요."
    };
  });

  return { pages, answers };
}

function buildSightWordPages(
  sightWords: PhonicsSightWordSpec[],
  bookSpec: PhonicsDecodableBookSpec | null,
  scope: PhonicsWorksheetScope
): { pages: PageDraft[]; answers: AnswerItem[] } {
  if (sightWords.length === 0) return { pages: [], answers: [] };

  const answers: AnswerItem[] = [];

  if (scope === "book" && bookSpec) {
    const pages: PageDraft[] = [];
    const traceChunks = balancedChunk(sightWords, 5);
    let traceIdx = 0;

    traceChunks.forEach((chunk, cIdx) => {
      const traceRowsHtml = chunk
        .map((sw) => {
          traceIdx += 1;
          const traceSvg = renderRuledSvgBlock({
            text: sw.word,
            showShadow: true,
            fontSize: 28,
            maxChars: 12,
            minLines: 1,
            svgWidth: 155,
            theme: PHONICS_THEME
          });
          const blankSvg = renderRuledSvgBlock({
            text: "",
            showShadow: false,
            fontSize: 28,
            maxChars: 12,
            minLines: 1,
            svgWidth: 155,
            theme: PHONICS_THEME
          });
          return `
            <div class="sw-trace-row">
              <div class="sw-word-meta">
                <span class="num-pill">${traceIdx}</span>
                <span class="sw-word">${escHtml(sw.word)}</span>
                <span class="sw-meaning">${escHtml(sw.shortMeaningKr || sw.meaningKr)}</span>
              </div>
              <div class="sw-write-boxes">
                <div class="sw-ruled-box">${traceSvg}</div>
                <div class="sw-ruled-box">${blankSvg}</div>
              </div>
              <div class="read-circles" title="3번 읽기">
                <span class="read-dot"></span><span class="read-dot"></span><span class="read-dot"></span>
              </div>
            </div>
          `;
        })
        .join("");

      const targetBadges = sightWords
        .map(
          (sw) =>
            `<span class="sw-target-chip">${escHtml(sw.word)} <small>(${escHtml(
              sw.shortMeaningKr || sw.meaningKr
            )})</small></span>`
        )
        .join("");

      const isSingleCompact = sightWords.length <= 4 && traceChunks.length === 1;
      if (isSingleCompact) {
        const sentenceRowsHtml = (bookSpec.pages || [])
          .map((pg, idx) => {
            const hitCounts: string[] = [];
            for (const sw of sightWords) {
              const matches = pg.en.match(buildSightWordRegex(sw.word));
              if (matches && matches.length > 0) {
                hitCounts.push(`${sw.word} ${matches.length}번`);
              }
            }
            answers.push({
              num: `문장 ${idx + 1}`,
              prompt: pg.en,
              answer: hitCounts.length > 0 ? hitCounts.join(", ") : "0번"
            });
            return `
              <div class="sw-sent-row">
                <span class="num-pill">${idx + 1}</span>
                <div class="sw-sent-text">
                  <div class="sw-sent-en">${escHtml(pg.en)}</div>
                  <div class="sw-sent-kr">${escHtml(pg.kr)}</div>
                </div>
                <span class="sw-count-box">( &nbsp;&nbsp; )번</span>
              </div>
            `;
          })
          .join("");

        pages.push({
          badgeText: "사이트워드 쓰기 · 찾기",
          subtitleKr: "눈으로 바로 읽는 사이트워드를 따라 쓰고 문장에서 찾아 동그라미 치세요.",
          bodyHtml: `
            <div class="sw-compact-wrap">
              <div class="sw-section-block">
                <div class="sub-banner">1. 소리 내어 읽고 4선 따라쓰기</div>
                <div class="sw-trace-list">${traceRowsHtml}</div>
              </div>
              <div class="sw-section-block">
                <div class="sub-banner">2. 짝꿍 원서 문장에서 찾아 동그라미 치기</div>
                <div class="sw-target-strip">${targetBadges}</div>
                <div class="sw-sent-list">${sentenceRowsHtml}</div>
              </div>
            </div>
          `,
          footerNote: "문장을 읽으면서 오늘의 사이트워드가 나올 때마다 동그라미 쳐 보세요."
        });
      } else {
        pages.push({
          badgeText: traceChunks.length > 1 ? `사이트워드 쓰기 ${cIdx + 1}` : "사이트워드 쓰기",
          subtitleKr: "사이트워드를 보자마자 소리 내어 읽고 4선에 반듯하게 써 보세요.",
          bodyHtml: `<div class="sw-trace-list">${traceRowsHtml}</div>`,
          footerNote: "각 단어를 3번씩 소리 내어 읽으며 ○에 색칠해 보세요."
        });
      }
    });

    if (!(sightWords.length <= 4 && traceChunks.length === 1)) {
      const targetBadges = sightWords
        .map(
          (sw) =>
            `<span class="sw-target-chip">${escHtml(sw.word)} <small>(${escHtml(
              sw.shortMeaningKr || sw.meaningKr
            )})</small></span>`
        )
        .join("");
      const sentenceRowsHtml = (bookSpec.pages || [])
        .map((pg, idx) => {
          const hitCounts: string[] = [];
          for (const sw of sightWords) {
            const matches = pg.en.match(buildSightWordRegex(sw.word));
            if (matches && matches.length > 0) {
              hitCounts.push(`${sw.word} ${matches.length}번`);
            }
          }
          answers.push({
            num: `문장 ${idx + 1}`,
            prompt: pg.en,
            answer: hitCounts.length > 0 ? hitCounts.join(", ") : "0번"
          });
          return `
            <div class="sw-sent-row">
              <span class="num-pill">${idx + 1}</span>
              <div class="sw-sent-text">
                <div class="sw-sent-en">${escHtml(pg.en)}</div>
                <div class="sw-sent-kr">${escHtml(pg.kr)}</div>
              </div>
              <span class="sw-count-box">( &nbsp;&nbsp; )번</span>
            </div>
          `;
        })
        .join("");

      pages.push({
        badgeText: "원서 문장 속 사이트워드 찾기",
        subtitleKr: `《${bookSpec.title}》 문장에서 목표 사이트워드를 찾아 동그라미 치세요.`,
        bodyHtml: `
          <div class="sw-section-block">
            <div class="sw-target-strip">${targetBadges}</div>
            <div class="sw-sent-list">${sentenceRowsHtml}</div>
          </div>
        `,
        footerNote: "문장을 끝까지 읽으면서 오늘 배운 사이트워드를 모두 찾아 보세요."
      });
    }

    return { pages, answers };
  }

  const pages: PageDraft[] = [];
  const traceChunks = balancedChunk(sightWords, 6);
  let traceIdx = 0;

  traceChunks.forEach((chunk, cIdx) => {
    const rowsHtml = chunk
      .map((sw) => {
        traceIdx += 1;
        const traceSvg = renderRuledSvgBlock({
          text: sw.word,
          showShadow: true,
          fontSize: 28,
          maxChars: 12,
          minLines: 1,
          svgWidth: 155,
          theme: PHONICS_THEME
        });
        const blankSvg = renderRuledSvgBlock({
          text: "",
          showShadow: false,
          fontSize: 28,
          maxChars: 12,
          minLines: 1,
          svgWidth: 155,
          theme: PHONICS_THEME
        });
        return `
          <div class="sw-trace-row sw-trace-row-tall">
            <div class="sw-word-meta">
              <span class="num-pill">${traceIdx}</span>
              <span class="sw-word">${escHtml(sw.word)}</span>
              <span class="sw-meaning">${escHtml(sw.shortMeaningKr || sw.meaningKr)}</span>
            </div>
            <div class="sw-write-boxes">
              <div class="sw-ruled-box">${traceSvg}</div>
              <div class="sw-ruled-box">${blankSvg}</div>
            </div>
            <div class="read-circles" title="3번 읽기">
              <span class="read-dot"></span><span class="read-dot"></span><span class="read-dot"></span>
            </div>
          </div>
        `;
      })
      .join("");

    pages.push({
      badgeText: traceChunks.length > 1 ? `사이트워드 쓰기 ${cIdx + 1}` : "사이트워드 쓰기",
      subtitleKr: "사이트워드를 보자마자 소리 내어 읽고 4선에 반듯하게 써 보세요.",
      bodyHtml: `<div class="sw-trace-list">${rowsHtml}</div>`,
      footerNote: "각 단어를 3번씩 소리 내어 읽으며 ○에 색칠해 보세요."
    });
  });

  const findChunks = balancedChunk(sightWords, 8);
  let findIdx = 0;

  findChunks.forEach((chunk, cIdx) => {
    const rowsHtml = chunk
      .map((sw) => {
        findIdx += 1;
        const matches = sw.exampleEn.match(buildSightWordRegex(sw.word));
        const hitCount = matches ? matches.length : 0;
        answers.push({
          num: findIdx,
          prompt: `${sw.word} — ${sw.exampleEn}`,
          answer: `${hitCount}번`
        });

        return `
          <div class="sw-find-row">
            <div class="sw-find-target">
              <span class="num-pill">${findIdx}</span>
              <span class="sw-find-chip">${escHtml(sw.word)}</span>
              <span class="sw-find-kr">${escHtml(sw.shortMeaningKr || sw.meaningKr)}</span>
            </div>
            <div class="sw-find-sent">
              <div class="sw-sent-en">${escHtml(sw.exampleEn)}</div>
              <div class="sw-sent-kr">${escHtml(sw.exampleKr)}</div>
            </div>
            <span class="sw-count-box">( &nbsp;&nbsp; )번</span>
          </div>
        `;
      })
      .join("");

    pages.push({
      badgeText: findChunks.length > 1 ? `사이트워드 찾기 ${cIdx + 1}` : "문장에서 사이트워드 찾기",
      subtitleKr: "예문 속에서 왼쪽의 사이트워드를 찾아 동그라미 치고 몇 번 나왔는지 적어 보세요.",
      bodyHtml: `<div class="sw-find-list">${rowsHtml}</div>`,
      footerNote: "문장을 끝까지 읽으면서 목표 단어를 빠짐없이 찾아보세요."
    });
  });

  return { pages, answers };
}

function buildStoryReadPages(books: PhonicsDecodableBookSpec[]): PageDraft[] {
  return books.map((bk) => {
    const sightChips = (bk.sight_words || []).map(
      (w) => `<span class="sr-chip sr-chip-sw">${escHtml(w)}</span>`
    );
    const blendChips = (bk.blend_words || []).map(
      (bw) => `<span class="sr-chip">${escHtml(bw.word)}</span>`
    );

    const sentencesHtml = (bk.pages || [])
      .map(
        (pg, idx) => `
          <div class="sr-row">
            <span class="num-pill">${idx + 1}</span>
            <div class="sr-text">
              <div class="sr-en">${escHtml(pg.en)}</div>
              <div class="sr-kr">${escHtml(pg.kr)}</div>
            </div>
            <div class="read-circles" title="3번 읽기 체크">
              <span class="read-dot"></span><span class="read-dot"></span><span class="read-dot"></span>
            </div>
          </div>
        `
      )
      .join("");

    return {
      badgeText: `원서 읽기 · ${bk.book_idx}권`,
      subtitleKr: `《${bk.title}》 (${bk.subtitle_kr}) — 손으로 짚으며 3번 소리 내어 읽어 보세요.`,
      bodyHtml: `
        <div class="sr-body">
          <div class="sr-vocab-strip">
            <span class="sr-strip-lbl">핵심 단어</span>
            <div class="sr-chips">${sightChips.join("")}${blendChips.join("")}</div>
          </div>
          <div class="sr-rows">${sentencesHtml}</div>
          <div class="sr-check-bar">
            <span>가장 자신 있게 읽은 문장: <strong>( &nbsp;&nbsp;&nbsp; )번</strong></span>
            <span>한 번 더 연습할 단어: <span class="sr-blank-line"></span></span>
          </div>
        </div>
      `,
      footerNote: "혼자 힘으로 읽을 때마다 오른쪽 동그라미 ○를 하나씩 색칠해 보세요."
    };
  });
}

function buildStepCheckPage(
  stepSpec: ReturnType<typeof getPhonicsStep>,
  phonemeDistractorPool: PhonicsPhonemeSpec[],
  blendWords: PhonicsBlendWordSpec[],
  stepAllBlendWords: PhonicsBlendWordSpec[],
  sightWords: PhonicsSightWordSpec[],
  stepAllSightWords: PhonicsSightWordSpec[],
  shuffleSeed: number
): { page: PageDraft; answers: AnswerItem[] } {
  const seed = shuffleSeed + stepSpec.step * 101;
  const phonemeMap = new Map(
    phonemeDistractorPool.map((p) => [String(p.symbol || "").toLowerCase(), p])
  );
  const qPhonemes = seededShuffle(stepSpec.phonemes, seed + 1).slice(0, 6);
  const shuffledBw = seededShuffle(blendWords, seed + 7);
  const qWords = shuffledBw.slice(0, Math.min(4, shuffledBw.length));

  const pickedWordSet = new Set(qWords.map((w) => w.word.toLowerCase()));
  let qWrite = shuffledBw.slice(4, 7);
  if (qWrite.length < 3) {
    const extraWrite = seededShuffle(
      stepAllBlendWords.filter((w) => !pickedWordSet.has(w.word.toLowerCase())),
      seed + 13
    );
    for (const w of extraWrite) {
      if (qWrite.length >= 3) break;
      if (!qWrite.some((x) => x.word.toLowerCase() === w.word.toLowerCase())) {
        qWrite.push(w);
      }
    }
  }

  const qSight = seededShuffle(sightWords, seed + 19).slice(0, Math.min(4, sightWords.length));
  const bwPoolStrings = stepAllBlendWords.map((w) => w.word);
  const swPoolStrings = stepAllSightWords.map((w) => w.word);

  const answers: AnswerItem[] = [];
  let qNum = 0;

  const p1Html = qPhonemes
    .map((p, idx) => {
      qNum += 1;
      const sym = String(p.symbol || "").toLowerCase();
      const distractors = pickDistractorPhonemes(
        sym,
        phonemeDistractorPool,
        2,
        seed + idx * 23,
        END_ONLY_SET.has(sym) ? "end" : "medial"
      );
      const options = seededShuffle([sym, ...distractors], seed + idx * 31);
      const mouthMeta = getPhonemeMouthMeta(sym);
      const fullMeta = phonemeMap.get(sym) || p;
      answers.push({
        num: qNum,
        prompt: `음가 불러주기: "${fullMeta.soundLabelKr || mouthMeta.shortSoundKr}" (예: ${fullMeta.exampleWord})`,
        answer: sym
      });
      return `
        <div class="sc-mc-cell">
          <span class="num-pill">${qNum}</span>
          <div class="sc-options">${options
            .map((opt) => `<span class="sc-opt-pill">${escHtml(opt)}</span>`)
            .join("")}</div>
        </div>
      `;
    })
    .join("");

  const p2Html = qWords
    .map((bw, idx) => {
      qNum += 1;
      const distractors = pickDistractorStrings(
        bw.word,
        bwPoolStrings,
        ["cat", "dog", "sun", "map", "pen"],
        2,
        seed + idx * 37
      );
      const options = seededShuffle([bw.word, ...distractors], seed + idx * 41);
      answers.push({
        num: qNum,
        prompt: `단어 불러주기: "${bw.word}" (${bw.meaningKr})`,
        answer: bw.word
      });
      return `
        <div class="sc-mc-cell">
          <span class="num-pill">${qNum}</span>
          <div class="sc-options">${options
            .map((opt) => `<span class="sc-opt-pill">${escHtml(opt)}</span>`)
            .join("")}</div>
        </div>
      `;
    })
    .join("");

  const p3Html = qWrite
    .map((bw) => {
      qNum += 1;
      const tiles = Array.isArray(bw.tiles) && bw.tiles.length > 0 ? bw.tiles : bw.word.split("");
      const blankTilesHtml = tiles
        .map((t) => `<span class="sc-write-tile${t.length >= 2 ? " sc-write-tile-wide" : ""}"></span>`)
        .join("");
      const blankSvg = renderRuledSvgBlock({
        text: "",
        showShadow: false,
        fontSize: 26,
        maxChars: 14,
        minLines: 1,
        svgWidth: 180,
        theme: PHONICS_THEME
      });
      answers.push({
        num: qNum,
        prompt: `받아쓰기 불러주기: "${bw.word}" (${bw.meaningKr})`,
        answer: `${tiles.join(" + ")} → ${bw.word}`
      });
      return `
        <div class="sc-write-row">
          <div class="sc-write-left">
            <span class="num-pill">${qNum}</span>
            <span class="sc-write-meaning">${escHtml(bw.meaningKr)}</span>
            <div class="sc-write-tiles">${blankTilesHtml}</div>
          </div>
          <div class="sc-write-ruled">${blankSvg}</div>
        </div>
      `;
    })
    .join("");

  const p4Html = qSight
    .map((sw, idx) => {
      qNum += 1;
      const distractors = pickDistractorStrings(
        sw.word,
        swPoolStrings,
        ["the", "and", "see", "look", "you", "can"],
        2,
        seed + idx * 43
      );
      const options = seededShuffle([sw.word, ...distractors], seed + idx * 47);
      answers.push({
        num: qNum,
        prompt: `사이트워드 불러주기: "${sw.word}" (${sw.shortMeaningKr || sw.meaningKr})`,
        answer: sw.word
      });
      return `
        <div class="sc-mc-cell">
          <span class="num-pill">${qNum}</span>
          <div class="sc-options">${options
            .map((opt) => `<span class="sc-opt-pill">${escHtml(opt)}</span>`)
            .join("")}</div>
        </div>
      `;
    })
    .join("");

  const partsHtml = [
    qPhonemes.length > 0
      ? `
        <div class="sc-part">
          <div class="sub-banner">1. 선생님이 들려주는 소리를 듣고 알맞은 음가에 동그라미(○) 하세요.</div>
          <div class="sc-mc-grid">${p1Html}</div>
        </div>
      `
      : "",
    qWords.length > 0
      ? `
        <div class="sc-part">
          <div class="sub-banner">2. 들려주는 파닉스 단어를 듣고 알맞은 단어에 동그라미(○) 하세요.</div>
          <div class="sc-mc-grid">${p2Html}</div>
        </div>
      `
      : "",
    qWrite.length > 0
      ? `
        <div class="sc-part">
          <div class="sub-banner">3. 들려주는 단어를 듣고 빈칸과 4선에 바르게 써 보세요.</div>
          <div class="sc-write-list">${p3Html}</div>
        </div>
      `
      : "",
    qSight.length > 0
      ? `
        <div class="sc-part">
          <div class="sub-banner">4. 들려주는 사이트워드를 듣고 알맞은 단어에 동그라미(○) 하세요.</div>
          <div class="sc-mc-grid">${p4Html}</div>
        </div>
      `
      : ""
  ]
    .filter(Boolean)
    .join("");

  return {
    page: {
      badgeText: "확인 체크",
      subtitleKr: "선생님이 불러주는 소리·단어를 잘 듣고 알맞은 것을 고르거나 써 보세요.",
      bodyHtml: `<div class="sc-body">${partsHtml}</div>`,
      footerNote: "문제를 다 푼 뒤 선생님과 함께 소리 내어 다시 확인해 보세요.",
      isCheck: true,
      checkTotal: qNum
    },
    answers
  };
}

function buildAnswerKeyPages(sections: AnswerSection[]): PageDraft[] {
  type FlatRow =
    | { kind: "heading"; title: string }
    | { kind: "item"; item: AnswerItem };

  const flatRows: FlatRow[] = [];
  for (const sec of sections) {
    if (!sec.items || sec.items.length === 0) continue;
    flatRows.push({ kind: "heading", title: sec.title });
    for (const item of sec.items) {
      flatRows.push({ kind: "item", item });
    }
  }
  if (flatRows.length === 0) return [];

  const pages: FlatRow[][] = [];
  const maxPerPage = 26;
  let current: FlatRow[] = [];

  for (let i = 0; i < flatRows.length; i += 1) {
    const row = flatRows[i];
    if (
      row.kind === "heading" &&
      current.length >= maxPerPage - 1 &&
      i + 1 < flatRows.length
    ) {
      pages.push(current);
      current = [];
    }
    current.push(row);
    if (current.length >= maxPerPage) {
      pages.push(current);
      current = [];
    }
  }
  if (current.length > 0) {
    pages.push(current);
  }

  return pages.map((pageRows, idx) => {
    const rowsHtml = pageRows
      .map((entry) => {
        if (entry.kind === "heading") {
          return `<div class="ak-sec-head">${escHtml(entry.title)}</div>`;
        }
        return `
          <div class="ak-item">
            <span class="ak-num">${escHtml(entry.item.num)}</span>
            <span class="ak-prompt">${escHtml(entry.item.prompt)}</span>
            <span class="ak-ans">${escHtml(entry.item.answer)}</span>
          </div>
        `;
      })
      .join("");

    return {
      badgeText: pages.length > 1 ? `정답 · 불러주기 ${idx + 1}` : "선생님용 시트",
      subtitleKr: "선생님용 정답 · 불러주기 시트",
      bodyHtml: `<div class="ak-columns">${rowsHtml}</div>`,
      footerNote: "학생 활동지에는 포함하지 않고 지도·채점 시에만 활용해 주세요."
    };
  });
}

function buildPhonicsWorksheetPages(options: PrintPhonicsWorksheetOptions): {
  pages: PageDraft[];
  docTitle: string;
  headerTitle: string;
} {
  const stepSpec = getPhonicsStep(options.step);
  const scope: PhonicsWorksheetScope = options.scope === "step" ? "step" : "book";
  const stepBooks = [1, 2, 3].map((idx) => getPhonicsBookByStepIdx(stepSpec.step, idx));
  const bookSpec =
    scope === "book" ? getPhonicsBookByStepIdx(stepSpec.step, options.bookIdx || 1) : null;
  const sightWordScope: PhonicsSightWordScope =
    scope === "step" ? "step" : options.sightWordScope === "step" ? "step" : "book";
  const showMouthImages = options.showMouthImages !== false;
  const shuffleSeed = Number(options.shuffleSeed) || 1;
  const origin = String(options.assetOrigin || "");

  const phonemes = stepSpec.phonemes || [];
  const phonemeDistractorPool = getPhonemesUpToStep(stepSpec.step);
  const stepAllBlendWords = dedupeBlendWords(stepBooks);
  const blendWords =
    scope === "book" && bookSpec ? bookSpec.blend_words || [] : stepAllBlendWords;

  const rawSightList =
    scope === "book" && bookSpec && sightWordScope === "book"
      ? bookSpec.sight_words || []
      : stepSpec.allSightWords || [];
  const sightWords = resolveSightWords(rawSightList);
  const stepAllSightWords = resolveSightWords(stepSpec.allSightWords || []);

  const headerTitle =
    scope === "book" && bookSpec
      ? `Step ${stepSpec.step} · ${bookSpec.book_idx}권 (${bookSpec.title})`
      : `Step ${stepSpec.step} 전체`;

  const selected = new Set<PhonicsActivityId>(options.activities || []);
  const pages: PageDraft[] = [];
  const answerSections: AnswerSection[] = [];

  if (selected.has("phoneme_trace") && phonemes.length > 0) {
    pages.push(...buildPhonemeTracePages(phonemes, showMouthImages, origin));
  }

  if (selected.has("sound_find") && blendWords.length > 0) {
    const sf = buildSoundFindPages(blendWords, phonemes, phonemeDistractorPool, shuffleSeed);
    pages.push(...sf.pages);
    answerSections.push({ title: "첫소리 · 끝소리 찾기", items: sf.answers });
  }

  if (selected.has("blend_write") && blendWords.length > 0) {
    pages.push(...buildBlendWritePages(blendWords));
  }

  if (selected.has("word_match") && blendWords.length > 0) {
    const wm = buildWordMatchPages(blendWords, shuffleSeed);
    pages.push(...wm.pages);
    answerSections.push({ title: "단어 · 뜻 선 잇기", items: wm.answers });
  }

  if (selected.has("sight_words") && sightWords.length > 0) {
    const sw = buildSightWordPages(sightWords, bookSpec, scope);
    pages.push(...sw.pages);
    if (sw.answers.length > 0) {
      answerSections.push({ title: "문장에서 사이트워드 찾기", items: sw.answers });
    }
  }

  if (selected.has("story_read")) {
    const targetBooks = scope === "book" && bookSpec ? [bookSpec] : stepBooks;
    pages.push(...buildStoryReadPages(targetBooks));
  }

  if (selected.has("step_check")) {
    const sc = buildStepCheckPage(
      stepSpec,
      phonemeDistractorPool,
      blendWords,
      stepAllBlendWords,
      sightWords.length > 0 ? sightWords : stepAllSightWords,
      stepAllSightWords,
      shuffleSeed
    );
    pages.push(sc.page);
    if (sc.answers.length > 0) {
      answerSections.push({
        title: "확인 체크 (선생님용 불러주기 · 정답)",
        items: sc.answers
      });
    }
  }

  if (options.includeAnswerKey && answerSections.length > 0) {
    pages.push(...buildAnswerKeyPages(answerSections));
  }

  return {
    pages,
    docTitle: `BADA 파닉스 학습지 · ${headerTitle}`,
    headerTitle
  };
}

export function countPhonicsWorksheetPages(options: PrintPhonicsWorksheetOptions): number {
  return buildPhonicsWorksheetPages(options).pages.length;
}

function renderHeaderMetaHtml(
  draft: PageDraft,
  studentName: string,
  nameMode: WorksheetNameMode
): string {
  const cleanName = studentName.trim() || "학생";
  const nameChip =
    nameMode === "none"
      ? ""
      : nameMode === "student"
        ? `<span>이름: <strong>${escHtml(cleanName)}</strong></span>`
        : `<span>이름: _______________</span>`;
  const dateChip = `<span>날짜: _____ . ___ . ___</span>`;
  const scoreChip = draft.isCheck
    ? `<span class="score-pill">점수 ___ / ${draft.checkTotal || 0}</span>`
    : "";
  return `<div class="sheet-meta">${nameChip}${dateChip}${scoreChip}</div>`;
}

export function buildPhonicsWorksheetHtml(options: PrintPhonicsWorksheetOptions): string {
  const { pages, docTitle, headerTitle } = buildPhonicsWorksheetPages(options);
  const totalPages = pages.length;
  const studentName = String(options.studentName || "");
  const nameMode: WorksheetNameMode = options.nameMode || "blank";

  const pagesHtml = pages
    .map((draft, idx) => {
      const isAnswerKey = draft.badgeText.includes("정답") || draft.badgeText.includes("발음 안내");
      return `
        <article class="sheet-page">
          <header class="sheet-header">
            <div class="sheet-header-left">
              <div class="sheet-brand">BADA 영어 · ${escHtml(headerTitle)}</div>
              <div class="sheet-sub-row">
                <span class="sheet-badge">${escHtml(draft.badgeText)}</span>
                <span class="sheet-sub">${escHtml(draft.subtitleKr)}</span>
              </div>
            </div>
            ${isAnswerKey ? "" : renderHeaderMetaHtml(draft, studentName, nameMode)}
          </header>
          <div class="sheet-body">${draft.bodyHtml}</div>
          <footer class="sheet-footer">
            <span>${escHtml(draft.footerNote)}</span>
            <span>${idx + 1} / ${totalPages}</span>
          </footer>
        </article>
      `;
    })
    .join("\n");

  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<title>${escHtml(docTitle)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Andika:wght@400;700&family=Noto+Sans+KR:wght@500;700;800&display=swap" rel="stylesheet">
<style>
  @page { size: A4 portrait; margin: 7mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body {
    margin: 0;
    padding: 0;
    font-family: "Noto Sans KR", "Malgun Gothic", sans-serif;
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
    background: ${PHONICS_THEME.primary};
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
    overflow: hidden;
    page-break-after: always;
  }
  .sheet-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding-bottom: 6px;
    border-bottom: 2.2px solid ${PHONICS_THEME.primary};
    flex-shrink: 0;
  }
  .sheet-header-left { min-width: 0; }
  .sheet-brand { font-size: 14.5px; font-weight: 800; color: #0f172a; }
  .sheet-sub-row { display: flex; align-items: center; gap: 7px; margin-top: 3px; flex-wrap: wrap; }
  .sheet-badge {
    display: inline-block;
    padding: 1.5px 8px;
    border-radius: 999px;
    background: ${PHONICS_THEME.accentBg};
    border: 1px solid ${PHONICS_THEME.softBorder};
    color: ${PHONICS_THEME.primaryDark};
    font-size: 10.5px;
    font-weight: 800;
  }
  .sheet-sub { font-size: 11px; font-weight: 700; color: #475569; }
  .sheet-meta {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 11px;
    color: #334155;
    font-weight: 600;
    flex-shrink: 0;
  }
  .score-pill {
    padding: 2px 8px;
    border-radius: 999px;
    border: 1.4px solid ${PHONICS_THEME.primary};
    background: ${PHONICS_THEME.softBg};
    color: ${PHONICS_THEME.primaryDark};
    font-weight: 800;
  }
  .sheet-body {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    padding: 3.5mm 0 2mm;
    overflow: hidden;
  }
  .sheet-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-top: 5px;
    border-top: 1px solid #e2e8f0;
    font-size: 10px;
    font-weight: 700;
    color: #64748b;
    flex-shrink: 0;
  }

  /* Required SVG 4-line ruled guides */
  .ruled-svg { width: 100%; height: auto; display: block; }
  .trace-svg-text {
    font-family: "Andika", sans-serif;
    fill: rgba(71, 85, 105, 0.36);
    font-weight: 400;
  }

  /* Shared micro UI */
  .num-pill {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 21px;
    height: 21px;
    padding: 0 5px;
    border-radius: 999px;
    background: ${PHONICS_THEME.accentBg};
    color: ${PHONICS_THEME.primaryDark};
    font-size: 11px;
    font-weight: 800;
    flex-shrink: 0;
  }
  .read-circles { display: inline-flex; align-items: center; gap: 5px; flex-shrink: 0; }
  .read-dot {
    width: 13px;
    height: 13px;
    border-radius: 999px;
    border: 1.8px solid ${PHONICS_THEME.primary};
    background: #ffffff;
    display: inline-block;
  }
  .sub-banner {
    font-size: 11.5px;
    font-weight: 800;
    color: ${PHONICS_THEME.primaryDark};
    background: ${PHONICS_THEME.softBg};
    border: 1px solid ${PHONICS_THEME.softBorder};
    border-radius: 8px;
    padding: 4px 10px;
  }
  .ph-hl {
    color: ${PHONICS_THEME.primary};
    text-decoration: underline;
    text-decoration-thickness: 2px;
    text-underline-offset: 2px;
  }

  /* 1. Phoneme & mouth tracing */
  .ph-trace-list { display: flex; flex-direction: column; gap: 5mm; }
  .ph-trace-card {
    height: 68mm;
    display: grid;
    grid-template-columns: 44mm 1fr;
    gap: 4mm;
    padding: 3.5mm 4mm;
    border: 1.5px solid #e5dcc9;
    border-radius: 12px;
    background: #fdfaf2;
    overflow: hidden;
  }
  .ph-trace-left {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2.5px;
    padding-right: 3mm;
    border-right: 1px dashed #cbd5e1;
    text-align: center;
  }
  .ph-symbol-big {
    font-family: "Andika", sans-serif;
    font-size: 38px;
    line-height: 1.02;
    font-weight: 700;
    color: #0f172a;
  }
  .ph-sound-kr { font-size: 13px; font-weight: 800; color: ${PHONICS_THEME.primaryDark}; }
  .ph-cue-pill {
    font-size: 10px;
    font-weight: 800;
    color: #b45309;
    background: #fffbeb;
    border: 1px solid #fde68a;
    border-radius: 999px;
    padding: 1px 7px;
  }
  .mouth-img {
    width: 58px;
    height: 58px;
    object-fit: cover;
    border-radius: 10px;
    border: 1.2px solid #e5dcc9;
    background: #ffffff;
    margin-top: 2px;
  }
  .ph-trace-right {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    min-width: 0;
  }
  .ph-ex-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .ph-ex-left { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
  .ph-ex-word {
    font-family: "Andika", sans-serif;
    font-size: 20px;
    font-weight: 700;
    color: #0f172a;
  }
  .ph-ex-meaning { font-size: 12.5px; font-weight: 700; color: #475569; }
  .ph-ruled-stack { display: flex; flex-direction: column; gap: 1.5mm; }
  .ph-ruled-row {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    padding: 1px 4px;
    overflow: hidden;
  }

  /* 2. Sound find */
  .sf-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 4mm;
  }
  .sf-card {
    height: 50mm;
    padding: 3.5mm 4.5mm;
    border: 1.5px solid #e5dcc9;
    border-radius: 12px;
    background: #fdfaf2;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    overflow: hidden;
  }
  .sf-card-top { display: flex; align-items: center; gap: 6px; }
  .sf-pos-badge {
    font-size: 10px;
    font-weight: 800;
    color: #0369a1;
    background: #e0f2fe;
    border-radius: 999px;
    padding: 1px 7px;
  }
  .sf-meaning { font-size: 12.5px; font-weight: 800; color: #1e293b; }
  .sf-tiles-row { display: flex; align-items: center; justify-content: center; gap: 6px; }
  .sf-tile {
    min-width: 28px;
    height: 30px;
    padding: 0 7px;
    border-radius: 8px;
    border: 1.5px solid #cbd5e1;
    background: #ffffff;
    font-family: "Andika", sans-serif;
    font-size: 20px;
    font-weight: 700;
    color: #0f172a;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .sf-tile-blank {
    border: 2px dashed ${PHONICS_THEME.primary};
    background: ${PHONICS_THEME.softBg};
    color: ${PHONICS_THEME.primaryDark};
  }
  .sf-choices-row { display: flex; align-items: center; justify-content: center; gap: 10px; }
  .choice-bubble {
    min-width: 34px;
    height: 28px;
    padding: 0 8px;
    border-radius: 999px;
    border: 1.6px solid #94a3b8;
    background: #ffffff;
    font-family: "Andika", sans-serif;
    font-size: 16px;
    font-weight: 700;
    color: #0f172a;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  /* 3. Blend write */
  .bw-list { display: flex; flex-direction: column; gap: 3mm; }
  .bw-row {
    height: 35mm;
    display: grid;
    grid-template-columns: 1fr 94mm;
    align-items: center;
    gap: 3.5mm;
    padding: 2.5mm 3.5mm;
    border: 1.4px solid #e5dcc9;
    border-radius: 10px;
    background: #fdfaf2;
    overflow: hidden;
  }
  .bw-left { display: flex; align-items: center; gap: 6px; min-width: 0; }
  .bw-tiles-wrap { display: flex; align-items: flex-start; gap: 4px; }
  .bw-tile-col { display: flex; flex-direction: column; align-items: center; gap: 3px; }
  .bw-tile {
    min-width: 24px;
    height: 26px;
    padding: 0 6px;
    border-radius: 7px;
    border: 1.4px solid #cbd5e1;
    background: #ffffff;
    font-family: "Andika", sans-serif;
    font-size: 17px;
    font-weight: 700;
    color: #0f172a;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .bw-sound-dot {
    width: 6px;
    height: 6px;
    border-radius: 999px;
    background: ${PHONICS_THEME.primary};
    display: inline-block;
  }
  .bw-plus { font-size: 13px; font-weight: 800; color: #64748b; padding-top: 4px; }
  .bw-arrow { font-size: 14px; font-weight: 800; color: ${PHONICS_THEME.primaryDark}; }
  .bw-meaning { font-size: 12px; font-weight: 800; color: #334155; }
  .bw-write-boxes { display: grid; grid-template-columns: repeat(2, 1fr); gap: 2.5mm; }
  .bw-ruled-box {
    background: #ffffff;
    border: 1px solid #cbd5e1;
    border-radius: 7px;
    padding: 2px 4px;
    overflow: hidden;
  }

  /* 4. Word match */
  .wm-list { display: flex; flex-direction: column; gap: 3.5mm; padding: 2mm 4mm; }
  .wm-row {
    height: 23mm;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .wm-left, .wm-right { display: flex; align-items: center; gap: 10px; }
  .wm-word {
    min-width: 40mm;
    height: 19mm;
    padding: 0 12px;
    border-radius: 10px;
    border: 1.6px solid #e5dcc9;
    background: #fdfaf2;
    font-family: "Andika", sans-serif;
    font-size: 22px;
    font-weight: 700;
    color: #0f172a;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .wm-meaning {
    min-width: 48mm;
    height: 19mm;
    padding: 0 12px;
    border-radius: 10px;
    border: 1.6px solid #cbd5e1;
    background: #ffffff;
    font-size: 14px;
    font-weight: 800;
    color: #1e293b;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .wm-dot {
    width: 11px;
    height: 11px;
    border-radius: 999px;
    border: 2px solid ${PHONICS_THEME.primary};
    background: #ffffff;
    flex-shrink: 0;
  }
  .wm-gap { flex: 1; }

  /* 5. Sight words */
  .sw-compact-wrap { display: flex; flex-direction: column; gap: 4mm; }
  .sw-section-block { display: flex; flex-direction: column; gap: 2.5mm; }
  .sw-trace-list { display: flex; flex-direction: column; gap: 3.5mm; }
  .sw-trace-row {
    height: 26mm;
    display: grid;
    grid-template-columns: 48mm 1fr auto;
    align-items: center;
    gap: 3mm;
    padding: 2mm 3.5mm;
    border: 1.4px solid #e5dcc9;
    border-radius: 10px;
    background: #fdfaf2;
    overflow: hidden;
  }
  .sw-trace-row-tall { height: 32mm; }
  .sw-word-meta { display: flex; align-items: center; gap: 7px; min-width: 0; }
  .sw-word {
    font-family: "Andika", sans-serif;
    font-size: 22px;
    font-weight: 700;
    color: #0f172a;
  }
  .sw-meaning { font-size: 12px; font-weight: 700; color: #475569; }
  .sw-write-boxes { display: grid; grid-template-columns: repeat(2, 1fr); gap: 2.5mm; }
  .sw-ruled-box {
    background: #ffffff;
    border: 1px solid #cbd5e1;
    border-radius: 7px;
    padding: 1px 4px;
    overflow: hidden;
  }
  .sw-target-strip { display: flex; flex-wrap: wrap; gap: 6px; }
  .sw-target-chip {
    padding: 3px 10px;
    border-radius: 999px;
    background: #fffbeb;
    border: 1.2px solid #fde68a;
    font-family: "Andika", "Noto Sans KR", sans-serif;
    font-size: 13px;
    font-weight: 700;
    color: #92400e;
  }
  .sw-sent-list { display: flex; flex-direction: column; gap: 2.2mm; }
  .sw-sent-row {
    min-height: 13mm;
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 8px;
    padding: 2mm 3mm;
    border: 1.2px solid #e2e8f0;
    border-radius: 8px;
    background: #ffffff;
  }
  .sw-sent-text { min-width: 0; }
  .sw-sent-en {
    font-family: "Andika", sans-serif;
    font-size: 15.5px;
    line-height: 1.25;
    font-weight: 700;
    color: #0f172a;
  }
  .sw-sent-kr { font-size: 10px; font-weight: 600; color: #64748b; margin-top: 1px; }
  .sw-count-box { font-size: 11.5px; font-weight: 800; color: #475569; white-space: nowrap; }

  .sw-find-list { display: flex; flex-direction: column; gap: 3.5mm; }
  .sw-find-row {
    height: 23mm;
    display: grid;
    grid-template-columns: 48mm 1fr auto;
    align-items: center;
    gap: 3mm;
    padding: 2mm 3.5mm;
    border: 1.4px solid #e5dcc9;
    border-radius: 10px;
    background: #fdfaf2;
    overflow: hidden;
  }
  .sw-find-target { display: flex; align-items: center; gap: 6px; min-width: 0; }
  .sw-find-chip {
    padding: 2px 9px;
    border-radius: 8px;
    background: #ffffff;
    border: 1.4px solid ${PHONICS_THEME.softBorder};
    font-family: "Andika", sans-serif;
    font-size: 16px;
    font-weight: 700;
    color: ${PHONICS_THEME.primaryDark};
  }
  .sw-find-kr { font-size: 11px; font-weight: 700; color: #475569; }
  .sw-find-sent { min-width: 0; }

  /* 6. Story read */
  .sr-body { display: flex; flex-direction: column; gap: 2.5mm; }
  .sr-vocab-strip {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 2.5mm 3mm;
    border-radius: 9px;
    background: #fdfaf2;
    border: 1.2px solid #e5dcc9;
    flex-wrap: wrap;
  }
  .sr-strip-lbl { font-size: 10.5px; font-weight: 800; color: #475569; flex-shrink: 0; }
  .sr-chips { display: flex; flex-wrap: wrap; gap: 4px; }
  .sr-chip {
    padding: 1.5px 7px;
    border-radius: 6px;
    background: #ffffff;
    border: 1px solid #cbd5e1;
    font-family: "Andika", sans-serif;
    font-size: 12px;
    font-weight: 700;
    color: #0f172a;
  }
  .sr-chip-sw {
    background: #fffbeb;
    border-color: #fde68a;
    color: #92400e;
  }
  .sr-rows { display: flex; flex-direction: column; gap: 2.4mm; }
  .sr-row {
    height: 19.5mm;
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 8px;
    padding: 1.5mm 3mm;
    border: 1.2px solid #e2e8f0;
    border-radius: 8px;
    background: #ffffff;
    overflow: hidden;
  }
  .sr-text { min-width: 0; }
  .sr-en {
    font-family: "Andika", sans-serif;
    font-size: 15.5px;
    line-height: 1.22;
    font-weight: 700;
    color: #0f172a;
  }
  .sr-kr { font-size: 10px; font-weight: 600; color: #64748b; margin-top: 1px; }
  .sr-check-bar {
    height: 12mm;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 0 4mm;
    border-radius: 8px;
    background: ${PHONICS_THEME.softBg};
    border: 1.2px dashed ${PHONICS_THEME.softBorder};
    font-size: 11.5px;
    font-weight: 700;
    color: #334155;
  }
  .sr-blank-line {
    display: inline-block;
    width: 42mm;
    border-bottom: 1.4px solid #64748b;
    vertical-align: bottom;
    height: 12px;
  }

  /* 7. Step check sheet */
  .sc-body { display: flex; flex-direction: column; gap: 3mm; }
  .sc-part { display: flex; flex-direction: column; gap: 1.8mm; }
  .sc-mc-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 2mm 3mm;
  }
  .sc-mc-cell {
    height: 11.5mm;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    padding: 1.5mm 3mm;
    border: 1.2px solid #e5dcc9;
    border-radius: 8px;
    background: #fdfaf2;
  }
  .sc-options { display: flex; align-items: center; gap: 6px; }
  .sc-opt-pill {
    min-width: 34px;
    height: 24px;
    padding: 0 7px;
    border-radius: 999px;
    border: 1.3px solid #94a3b8;
    background: #ffffff;
    font-family: "Andika", sans-serif;
    font-size: 13.5px;
    font-weight: 700;
    color: #0f172a;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .sc-write-list { display: flex; flex-direction: column; gap: 2mm; }
  .sc-write-row {
    height: 21mm;
    display: grid;
    grid-template-columns: 1fr 78mm;
    align-items: center;
    gap: 3mm;
    padding: 1.5mm 3mm;
    border: 1.2px solid #e5dcc9;
    border-radius: 8px;
    background: #fdfaf2;
    overflow: hidden;
  }
  .sc-write-left { display: flex; align-items: center; gap: 7px; min-width: 0; }
  .sc-write-meaning { font-size: 12px; font-weight: 800; color: #1e293b; }
  .sc-write-tiles { display: flex; align-items: center; gap: 4px; }
  .sc-write-tile {
    width: 34px;
    height: 34px;
    border-radius: 7px;
    border: 1.6px dashed #64748b;
    background: #ffffff;
    display: inline-block;
  }
  .sc-write-tile-wide {
    width: 44px;
  }
  .sc-write-ruled {
    background: #ffffff;
    border: 1px solid #cbd5e1;
    border-radius: 6px;
    padding: 1px 4px;
    overflow: hidden;
  }

  /* 8. Teacher answer & read-aloud sheet */
  .ak-columns {
    column-count: 2;
    column-gap: 6mm;
    font-size: 11px;
  }
  .ak-sec-head {
    break-inside: avoid;
    margin: 4px 0 3px;
    padding: 3px 8px;
    border-radius: 6px;
    background: ${PHONICS_THEME.softBg};
    border: 1px solid ${PHONICS_THEME.softBorder};
    font-size: 11px;
    font-weight: 800;
    color: ${PHONICS_THEME.primaryDark};
  }
  .ak-item {
    break-inside: avoid;
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: baseline;
    gap: 5px;
    padding: 3px 4px;
    border-bottom: 1px dashed #e2e8f0;
  }
  .ak-num { font-weight: 800; color: #475569; font-size: 10.5px; }
  .ak-prompt { color: #334155; font-size: 10.5px; min-width: 0; }
  .ak-ans {
    font-family: "Andika", "Noto Sans KR", sans-serif;
    font-weight: 700;
    color: ${PHONICS_THEME.primaryDark};
    font-size: 11px;
    white-space: nowrap;
  }

  @media print {
    body { background: #ffffff; }
    .no-print { display: none !important; }
    .sheet-page { margin: 0; box-shadow: none; border-radius: 0; width: 100%; height: 280mm; }
    .sheet-page:last-child { page-break-after: auto; }
  }
</style>
</head>
<body>
  <div class="no-print print-toolbar">
    <span>BADA 파닉스 학습지 미리보기 (총 ${totalPages}페이지 · A4 세로 인쇄 또는 PDF 저장)</span>
    <button type="button" class="print-btn" onclick="window.print()">인쇄 / PDF 저장</button>
  </div>
  ${pagesHtml}
  <script>
    ${CALIBRATION_SCRIPT_SNIPPET}
    function waitImagesWithTimeout(ms) {
      var imgs = Array.prototype.slice.call(document.images || []);
      if (imgs.length === 0) return Promise.resolve();
      var waiters = imgs.map(function (img) {
        if (img.complete) return Promise.resolve();
        return new Promise(function (resolve) {
          img.addEventListener('load', resolve, { once: true });
          img.addEventListener('error', resolve, { once: true });
        });
      });
      var timer = new Promise(function (resolve) { setTimeout(resolve, ms); });
      return Promise.race([Promise.all(waiters), timer]);
    }
    async function readyAndPrint() {
      try {
        if (document.fonts && document.fonts.ready) {
          await document.fonts.ready;
        }
      } catch (e) {}
      calibrateRuledLines();
      await waitImagesWithTimeout(2500);
      setTimeout(function () { window.print(); }, 220);
    }
    window.addEventListener('load', function () { void readyAndPrint(); });
  </script>
</body>
</html>`;
}

export function printPhonicsWorksheetHtml(options: PrintPhonicsWorksheetOptions): void {
  const html = buildPhonicsWorksheetHtml(options);
  const win =
    options.preOpenedWindow || window.open("", "_blank", "width=1060,height=920");
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}
