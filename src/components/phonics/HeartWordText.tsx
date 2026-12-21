import React from "react";

interface HeartWordTextProps {
  word: string;
  heartPart?: string;
  isHeartWord?: boolean;
  className?: string;
}

/**
 * Renders a sight word cleanly with only its irregular letters softly underlined
 * in Popo blush-pink (#e87a90) when it is a Heart Word. Zero pill boxes or badges.
 */
export const HeartWordText: React.FC<HeartWordTextProps> = ({
  word,
  heartPart = "",
  isHeartWord = false,
  className = ""
}) => {
  const cleanWord = String(word || "");
  const cleanPart = String(heartPart || "").trim();

  if (!isHeartWord || !cleanPart) {
    return <span className={className}>{cleanWord}</span>;
  }

  const idx = cleanWord.toLowerCase().indexOf(cleanPart.toLowerCase());
  if (idx < 0) {
    return <span className={className}>{cleanWord}</span>;
  }

  const before = cleanWord.slice(0, idx);
  const hit = cleanWord.slice(idx, idx + cleanPart.length);
  const after = cleanWord.slice(idx + cleanPart.length);

  return (
    <span className={className}>
      {before}
      <span className="border-b-[3px] border-[#e87a90] text-[#b84760] pb-[1px]">
        {hit}
      </span>
      {after}
    </span>
  );
};

/**
 * Visually confusable Dolch sight word pairs used as intentional distractors
 * in the Listen & Snap quiz so learners build precise word recognition.
 */
export const CONFUSABLE_SIGHT_PAIRS: Record<string, string[]> = {
  was: ["saw", "has", "as"],
  saw: ["was", "say", "so"],
  where: ["were", "when", "here", "there"],
  were: ["where", "we", "her"],
  when: ["where", "then", "went"],
  there: ["their", "they", "here", "where"],
  their: ["there", "they", "this"],
  they: ["them", "then", "there", "that"],
  this: ["that", "them", "then", "his"],
  that: ["this", "what", "hat"],
  them: ["then", "they", "this"],
  then: ["than", "them", "when", "they"],
  than: ["then", "that", "can"],
  from: ["for", "find", "form"],
  for: ["from", "four", "or"],
  of: ["off", "on", "or"],
  off: ["of", "on", "if"],
  no: ["on", "not", "go", "so"],
  on: ["no", "in", "of", "an"],
  has: ["had", "was", "his", "as"],
  had: ["has", "his", "and"],
  what: ["want", "that", "with", "when"],
  want: ["what", "went", "with"],
  went: ["want", "when", "wet"],
  who: ["how", "why", "two"],
  how: ["who", "now", "cow"],
  put: ["but", "cut", "out"],
  but: ["put", "out", "big"],
  walk: ["work", "talk", "wash"],
  work: ["walk", "word", "warm"],
  now: ["new", "know", "how", "not"],
  new: ["now", "knew", "no"],
  know: ["now", "no", "show"],
  may: ["my", "many", "day", "make"],
  my: ["may", "by", "me"],
  by: ["my", "be", "buy"],
  big: ["dig", "pig", "bag"],
  all: ["call", "fall", "ball"],
  call: ["all", "fall", "small"],
  fall: ["all", "call", "full"],
  come: ["some", "home", "came"],
  some: ["come", "same", "so"],
  here: ["there", "where", "her"],
  her: ["here", "he", "were"],
  his: ["him", "has", "is"],
  him: ["his", "her", "in"],
  look: ["book", "good", "took"],
  good: ["look", "food", "wood"],
  ride: ["red", "read", "right"],
  read: ["red", "ride", "head"],
  red: ["read", "run", "bed"],
  said: ["sad", "see", "say"],
  see: ["she", "say", "saw"],
  she: ["see", "he", "the"],
  he: ["she", "we", "me", "be"],
  me: ["we", "he", "my", "be"],
  we: ["me", "he", "be"],
  you: ["your", "yes", "out"],
  your: ["you", "our", "four"],
  our: ["out", "your", "are"],
  out: ["our", "put", "but"],
  are: ["all", "at", "eat"],
  is: ["it", "in", "as", "his"],
  it: ["is", "in", "at"],
  in: ["is", "it", "on", "an"],
  to: ["two", "too", "do", "go"],
  two: ["to", "too", "ten"],
  too: ["to", "two", "look"],
  do: ["go", "to", "so"],
  go: ["do", "no", "so", "to"]
};

export function pickSightWordDistractors<T extends { word: string }>(
  target: T,
  pool: T[],
  count = 3
): T[] {
  const targetLower = target.word.toLowerCase();
  const byLower = new Map<string, T>();
  for (const item of pool) {
    const k = item.word.toLowerCase();
    if (k !== targetLower && !byLower.has(k)) {
      byLower.set(k, item);
    }
  }

  const chosen: T[] = [];
  const used = new Set<string>([targetLower]);

  // Prefer visually confusable pairs when available in pool
  const confusables = CONFUSABLE_SIGHT_PAIRS[targetLower] || [];
  for (const c of confusables) {
    if (chosen.length >= count) break;
    const hit = byLower.get(c.toLowerCase());
    if (hit && !used.has(c.toLowerCase())) {
      chosen.push(hit);
      used.add(c.toLowerCase());
    }
  }

  // Fill remaining slots with similar-length words from pool, then random
  const remaining = Array.from(byLower.values()).filter(
    (item) => !used.has(item.word.toLowerCase())
  );
  const similar = [...remaining].sort((a, b) => {
    const da = Math.abs(a.word.length - target.word.length);
    const db = Math.abs(b.word.length - target.word.length);
    if (da !== db) return da - db;
    return Math.random() - 0.5;
  });

  for (const item of similar) {
    if (chosen.length >= count) break;
    chosen.push(item);
    used.add(item.word.toLowerCase());
  }

  return chosen.slice(0, count);
}
