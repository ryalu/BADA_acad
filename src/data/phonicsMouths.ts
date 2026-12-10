export type PhonemeCueKind = "air" | "voice" | "nose" | "pop" | "open" | "round" | "tongue";

export interface PhonemeMouthMeta {
  mouthKey: string;
  imageUrl: string;
  shortSoundKr: string;
  cueKind: PhonemeCueKind;
  cueBadgeKr: string;
}

const SYMBOL_TO_MOUTH_META: Record<string, Omit<PhonemeMouthMeta, "imageUrl">> = {
  s: { mouthKey: "s", shortSoundKr: "스~", cueKind: "air", cueBadgeKr: "바람 훅!" },
  a: { mouthKey: "a", shortSoundKr: "애!", cueKind: "open", cueBadgeKr: "입 활짝!" },
  t: { mouthKey: "t", shortSoundKr: "트!", cueKind: "tongue", cueBadgeKr: "혀끝 톡!" },
  p: { mouthKey: "p", shortSoundKr: "프!", cueKind: "pop", cueBadgeKr: "입술 뻥!" },
  i: { mouthKey: "i", shortSoundKr: "이!", cueKind: "open", cueBadgeKr: "살짝 미소!" },
  n: { mouthKey: "n", shortSoundKr: "느~", cueKind: "nose", cueBadgeKr: "코 음~!" },
  m: { mouthKey: "m", shortSoundKr: "므~", cueKind: "nose", cueBadgeKr: "입술 음~!" },
  d: { mouthKey: "d", shortSoundKr: "드!", cueKind: "tongue", cueBadgeKr: "혀끝 통!" },
  g: { mouthKey: "g", shortSoundKr: "그!", cueKind: "voice", cueBadgeKr: "목 통!" },
  o: { mouthKey: "o", shortSoundKr: "아/오!", cueKind: "round", cueBadgeKr: "입 동글!" },
  c: { mouthKey: "k", shortSoundKr: "크!", cueKind: "pop", cueBadgeKr: "바람 톡!" },
  k: { mouthKey: "k", shortSoundKr: "크!", cueKind: "pop", cueBadgeKr: "바람 톡!" },
  ck: { mouthKey: "k", shortSoundKr: "크!", cueKind: "pop", cueBadgeKr: "끝에 톡!" },
  e: { mouthKey: "e", shortSoundKr: "에!", cueKind: "open", cueBadgeKr: "옆으로 씩!" },
  u: { mouthKey: "u", shortSoundKr: "어!", cueKind: "open", cueBadgeKr: "입 툭!" },
  r: { mouthKey: "r", shortSoundKr: "르~", cueKind: "tongue", cueBadgeKr: "혀 뒤로!" },
  h: { mouthKey: "h", shortSoundKr: "흐~", cueKind: "air", cueBadgeKr: "입김 하~!" },
  b: { mouthKey: "b", shortSoundKr: "브!", cueKind: "voice", cueBadgeKr: "목 통!" },
  f: { mouthKey: "f", shortSoundKr: "프~", cueKind: "air", cueBadgeKr: "앞니 살짝!" },
  ff: { mouthKey: "f", shortSoundKr: "프~", cueKind: "air", cueBadgeKr: "앞니 살짝!" },
  l: { mouthKey: "l", shortSoundKr: "을~", cueKind: "tongue", cueBadgeKr: "혀끝 쏙!" },
  ll: { mouthKey: "l", shortSoundKr: "을~", cueKind: "tongue", cueBadgeKr: "혀끝 쏙!" },
  ss: { mouthKey: "s", shortSoundKr: "스~", cueKind: "air", cueBadgeKr: "바람 훅!" },
  j: { mouthKey: "j", shortSoundKr: "쥐!", cueKind: "voice", cueBadgeKr: "목 통!" },
  v: { mouthKey: "v", shortSoundKr: "브~", cueKind: "voice", cueBadgeKr: "목 부르르!" },
  w: { mouthKey: "w", shortSoundKr: "우~", cueKind: "round", cueBadgeKr: "입 쭈~!" },
  wh: { mouthKey: "w", shortSoundKr: "우~", cueKind: "round", cueBadgeKr: "입 쭈~!" },
  x: { mouthKey: "x", shortSoundKr: "크스!", cueKind: "air", cueBadgeKr: "바람 쓱!" },
  y: { mouthKey: "y", shortSoundKr: "이여!", cueKind: "voice", cueBadgeKr: "활짝 미소!" },
  z: { mouthKey: "z", shortSoundKr: "즈~", cueKind: "voice", cueBadgeKr: "목 부르르!" },
  sh: { mouthKey: "sh", shortSoundKr: "쉬~", cueKind: "round", cueBadgeKr: "입술 쭉!" },
  ch: { mouthKey: "ch", shortSoundKr: "취!", cueKind: "pop", cueBadgeKr: "바람 칙!" },
  th: { mouthKey: "th", shortSoundKr: "쓰/드!", cueKind: "tongue", cueBadgeKr: "혀끝 쏘옥!" }
};

export function getPhonemeMouthMeta(symbol: string): PhonemeMouthMeta {
  const key = String(symbol || "").trim().toLowerCase();
  const base = SYMBOL_TO_MOUTH_META[key] || {
    mouthKey: "a",
    shortSoundKr: key,
    cueKind: "open" as PhonemeCueKind,
    cueBadgeKr: "소리 내기!"
  };
  return {
    ...base,
    imageUrl: `/assets/phonics-mouths/mouth_${base.mouthKey}.webp`
  };
}
