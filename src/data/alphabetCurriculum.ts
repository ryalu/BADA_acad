/**
 * Canonical Alphabet A-Z Learning Curriculum (5 Islands + Final A-Z Challenge)
 * All 52 uppercase + lowercase manuscript stroke polylines in a 0..100 viewBox
 * aligned to the 4-line guide heights (sky, mid, base, descender).
 */

export const GUIDE_Y = {
  top: 16,
  mid: 45,
  base: 74,
  desc: 92
} as const;

export interface StrokePoint {
  x: number;
  y: number;
}

export interface AlphabetStroke {
  points: StrokePoint[];
  isMagicC?: boolean;
}

export interface AlphabetGlyphSpec {
  key: string;
  letter: string;
  caseType: "upper" | "lower";
  strokes: AlphabetStroke[];
  bdHint?: string;
  isMagicCGroup?: boolean;
}

export interface AlphabetIslandSpec {
  id: number;
  titleKr: string;
  rangeLabel: string;
  letters: string[];
  accentHex: string;
  softBgHex: string;
}

export const ALPHABET_ISLANDS: AlphabetIslandSpec[] = [
  {
    id: 1,
    titleKr: "1섬 · A–E",
    rangeLabel: "A–E",
    letters: ["A", "B", "C", "D", "E"],
    accentHex: "#0284c7",
    softBgHex: "#e0f2fe"
  },
  {
    id: 2,
    titleKr: "2섬 · F–J",
    rangeLabel: "F–J",
    letters: ["F", "G", "H", "I", "J"],
    accentHex: "#0d9488",
    softBgHex: "#ccfbf1"
  },
  {
    id: 3,
    titleKr: "3섬 · K–O",
    rangeLabel: "K–O",
    letters: ["K", "L", "M", "N", "O"],
    accentHex: "#0ea5e9",
    softBgHex: "#e0f2fe"
  },
  {
    id: 4,
    titleKr: "4섬 · P–T",
    rangeLabel: "P–T",
    letters: ["P", "Q", "R", "S", "T"],
    accentHex: "#d97706",
    softBgHex: "#fef3c7"
  },
  {
    id: 5,
    titleKr: "5섬 · U–Z",
    rangeLabel: "U–Z",
    letters: ["U", "V", "W", "X", "Y", "Z"],
    accentHex: "#0369a1",
    softBgHex: "#dbeafe"
  }
];

export const ALL_ALPHABET_LETTERS: string[] = ALPHABET_ISLANDS.flatMap(
  (island) => island.letters
);

export const MAGIC_C_LOWERCASE = new Set(["c", "o", "a", "d", "g", "q"]);
export const MAGIC_C_UPPERCASE = new Set(["C", "O", "G", "Q"]);

export const CONFUSABLE_LOWERCASE: Record<string, string[]> = {
  a: ["o", "d", "e"],
  b: ["d", "p", "q"],
  c: ["o", "e", "a"],
  d: ["b", "q", "p"],
  e: ["c", "a", "o"],
  f: ["t", "l", "j"],
  g: ["q", "y", "j"],
  h: ["n", "b", "k"],
  i: ["l", "j", "t"],
  j: ["i", "g", "y"],
  k: ["h", "x", "t"],
  l: ["i", "t", "h"],
  m: ["n", "w", "u"],
  n: ["m", "h", "u"],
  o: ["c", "a", "e"],
  p: ["q", "b", "d"],
  q: ["p", "g", "d"],
  r: ["n", "v", "c"],
  s: ["z", "c", "e"],
  t: ["f", "l", "i"],
  u: ["v", "n", "w"],
  v: ["u", "w", "y"],
  w: ["m", "v", "u"],
  x: ["k", "z", "y"],
  y: ["v", "g", "j"],
  z: ["s", "x", "n"]
};

export function linePts(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  steps = 16
): StrokePoint[] {
  const pts: StrokePoint[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    pts.push({
      x: Number((x1 + (x2 - x1) * t).toFixed(2)),
      y: Number((y1 + (y2 - y1) * t).toFixed(2))
    });
  }
  return pts;
}

export function arcPts(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  startDeg: number,
  endDeg: number,
  steps = 26
): StrokePoint[] {
  const pts: StrokePoint[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const deg = startDeg + ((endDeg - startDeg) * i) / steps;
    const rad = (deg * Math.PI) / 180;
    pts.push({
      x: Number((cx + rx * Math.cos(rad)).toFixed(2)),
      y: Number((cy + ry * Math.sin(rad)).toFixed(2))
    });
  }
  return pts;
}

export function joinPts(...segments: StrokePoint[][]): StrokePoint[] {
  const out: StrokePoint[] = [];
  for (const seg of segments) {
    for (let i = 0; i < seg.length; i += 1) {
      const p = seg[i];
      const prev = out[out.length - 1];
      if (prev && Math.hypot(p.x - prev.x, p.y - prev.y) < 0.3) continue;
      out.push(p);
    }
  }
  return out;
}

export function pointsToSvgPath(points: StrokePoint[]): string {
  if (!points || points.length === 0) return "";
  return points
    .map((p, idx) => `${idx === 0 ? "M" : "L"}${p.x} ${p.y}`)
    .join(" ");
}

const UPPER = GUIDE_Y.top;
const MID = GUIDE_Y.mid;
const BASE = GUIDE_Y.base;
const DESC = GUIDE_Y.desc;

export const ALPHABET_GLYPHS: Record<string, AlphabetGlyphSpec> = {
  // ---------------- A - E ----------------
  A: {
    key: "A",
    letter: "A",
    caseType: "upper",
    strokes: [
      { points: linePts(50, UPPER, 25, BASE) },
      { points: linePts(50, UPPER, 75, BASE) },
      { points: linePts(34, 53, 66, 53) }
    ]
  },
  a: {
    key: "a",
    letter: "a",
    caseType: "lower",
    isMagicCGroup: true,
    strokes: [
      {
        isMagicC: true,
        points: arcPts(48, 59.5, 14.5, 14.5, -28, -332)
      },
      { points: linePts(62.5, MID, 62.5, BASE) }
    ]
  },
  B: {
    key: "B",
    letter: "B",
    caseType: "upper",
    strokes: [
      { points: linePts(32, UPPER, 32, BASE) },
      {
        points: joinPts(
          linePts(32, UPPER, 48, UPPER, 6),
          arcPts(48, 30.5, 16, 14.5, -90, 90, 20),
          linePts(48, MID, 32, MID, 6)
        )
      },
      {
        points: joinPts(
          linePts(32, MID, 50, MID, 6),
          arcPts(50, 59.5, 17, 14.5, -90, 90, 20),
          linePts(50, BASE, 32, BASE, 6)
        )
      }
    ]
  },
  b: {
    key: "b",
    letter: "b",
    caseType: "lower",
    bdHint: "막대 먼저 ↓",
    strokes: [
      { points: linePts(36, UPPER, 36, BASE) },
      {
        points: joinPts(
          [{ x: 36, y: 52 }],
          arcPts(49, 59.5, 14.5, 14.5, -145, 145, 26),
          [{ x: 36, y: 67 }]
        )
      }
    ]
  },
  C: {
    key: "C",
    letter: "C",
    caseType: "upper",
    isMagicCGroup: true,
    strokes: [
      {
        isMagicC: true,
        points: arcPts(52, 45, 22, 29, -35, -325, 30)
      }
    ]
  },
  c: {
    key: "c",
    letter: "c",
    caseType: "lower",
    isMagicCGroup: true,
    strokes: [
      {
        isMagicC: true,
        points: arcPts(52, 59.5, 15, 14.5, -35, -325, 26)
      }
    ]
  },
  D: {
    key: "D",
    letter: "D",
    caseType: "upper",
    strokes: [
      { points: linePts(31, UPPER, 31, BASE) },
      {
        points: joinPts(
          linePts(31, UPPER, 46, UPPER, 6),
          arcPts(46, 45, 25, 29, -90, 90, 28),
          linePts(46, BASE, 31, BASE, 6)
        )
      }
    ]
  },
  d: {
    key: "d",
    letter: "d",
    caseType: "lower",
    bdHint: "c 먼저 ↺",
    isMagicCGroup: true,
    strokes: [
      {
        isMagicC: true,
        points: arcPts(48, 59.5, 14.5, 14.5, -28, -332)
      },
      { points: linePts(62.5, UPPER, 62.5, BASE) }
    ]
  },
  E: {
    key: "E",
    letter: "E",
    caseType: "upper",
    strokes: [
      { points: linePts(33, UPPER, 33, BASE) },
      { points: linePts(33, UPPER, 68, UPPER) },
      { points: linePts(33, MID, 63, MID) },
      { points: linePts(33, BASE, 69, BASE) }
    ]
  },
  e: {
    key: "e",
    letter: "e",
    caseType: "lower",
    strokes: [
      {
        points: joinPts(
          linePts(35, 59.5, 65.5, 59.5, 10),
          arcPts(50, 59.5, 15.5, 14.5, 0, -322, 28)
        )
      }
    ]
  },

  // ---------------- F - J ----------------
  F: {
    key: "F",
    letter: "F",
    caseType: "upper",
    strokes: [
      { points: linePts(34, UPPER, 34, BASE) },
      { points: linePts(34, UPPER, 68, UPPER) },
      { points: linePts(34, MID, 62, MID) }
    ]
  },
  f: {
    key: "f",
    letter: "f",
    caseType: "lower",
    strokes: [
      {
        points: joinPts(
          arcPts(55, 28, 11, 12, -32, -180, 16),
          linePts(44, 28, 44, BASE, 14)
        )
      },
      { points: linePts(32, MID, 59, MID) }
    ]
  },
  G: {
    key: "G",
    letter: "G",
    caseType: "upper",
    isMagicCGroup: true,
    strokes: [
      {
        isMagicC: true,
        points: joinPts(
          arcPts(51, 45, 22, 29, -35, -342, 30),
          linePts(72, 54, 72, 46, 5)
        )
      },
      { points: linePts(52, 46, 72, 46) }
    ]
  },
  g: {
    key: "g",
    letter: "g",
    caseType: "lower",
    isMagicCGroup: true,
    strokes: [
      {
        isMagicC: true,
        points: arcPts(48, 59.5, 14.5, 14.5, -28, -332)
      },
      {
        points: joinPts(
          linePts(62.5, MID, 62.5, 80, 14),
          arcPts(49.5, 80, 13, 12, 0, 155, 16)
        )
      }
    ]
  },
  H: {
    key: "H",
    letter: "H",
    caseType: "upper",
    strokes: [
      { points: linePts(30, UPPER, 30, BASE) },
      { points: linePts(70, UPPER, 70, BASE) },
      { points: linePts(30, MID, 70, MID) }
    ]
  },
  h: {
    key: "h",
    letter: "h",
    caseType: "lower",
    strokes: [
      { points: linePts(35, UPPER, 35, BASE) },
      {
        points: joinPts(
          linePts(35, 58, 35, 56, 2),
          arcPts(49.5, 57, 14.5, 12, 180, 360, 18),
          linePts(64, 57, 64, BASE, 10)
        )
      }
    ]
  },
  I: {
    key: "I",
    letter: "I",
    caseType: "upper",
    strokes: [
      { points: linePts(50, UPPER, 50, BASE) },
      { points: linePts(34, UPPER, 66, UPPER) },
      { points: linePts(34, BASE, 66, BASE) }
    ]
  },
  i: {
    key: "i",
    letter: "i",
    caseType: "lower",
    strokes: [
      { points: linePts(50, MID, 50, BASE) },
      { points: linePts(50, 29, 50, 32, 4) }
    ]
  },
  J: {
    key: "J",
    letter: "J",
    caseType: "upper",
    strokes: [
      {
        points: joinPts(
          linePts(60, UPPER, 60, 59, 14),
          arcPts(45, 59, 15, 15, 0, 155, 18)
        )
      }
    ]
  },
  j: {
    key: "j",
    letter: "j",
    caseType: "lower",
    strokes: [
      {
        points: joinPts(
          linePts(55, MID, 55, 80, 14),
          arcPts(44, 80, 11, 12, 0, 155, 16)
        )
      },
      { points: linePts(55, 29, 55, 32, 4) }
    ]
  },

  // ---------------- K - O ----------------
  K: {
    key: "K",
    letter: "K",
    caseType: "upper",
    strokes: [
      { points: linePts(31, UPPER, 31, BASE) },
      { points: linePts(68, UPPER, 31, 47) },
      { points: linePts(42, 40, 70, BASE) }
    ]
  },
  k: {
    key: "k",
    letter: "k",
    caseType: "lower",
    strokes: [
      { points: linePts(35, UPPER, 35, BASE) },
      { points: linePts(62, MID, 35, 61) },
      { points: linePts(43, 55, 64, BASE) }
    ]
  },
  L: {
    key: "L",
    letter: "L",
    caseType: "upper",
    strokes: [
      { points: linePts(32, UPPER, 32, BASE) },
      { points: linePts(32, BASE, 69, BASE) }
    ]
  },
  l: {
    key: "l",
    letter: "l",
    caseType: "lower",
    strokes: [{ points: linePts(50, UPPER, 50, BASE) }]
  },
  M: {
    key: "M",
    letter: "M",
    caseType: "upper",
    strokes: [
      { points: linePts(23, UPPER, 23, BASE) },
      { points: linePts(23, UPPER, 50, 62) },
      { points: linePts(50, 62, 77, UPPER) },
      { points: linePts(77, UPPER, 77, BASE) }
    ]
  },
  m: {
    key: "m",
    letter: "m",
    caseType: "lower",
    strokes: [
      { points: linePts(22, MID, 22, BASE) },
      {
        points: joinPts(
          arcPts(35.5, 57, 13.5, 12, 180, 360, 16),
          linePts(49, 57, 49, BASE, 10)
        )
      },
      {
        points: joinPts(
          arcPts(63, 57, 14, 12, 180, 360, 16),
          linePts(77, 57, 77, BASE, 10)
        )
      }
    ]
  },
  N: {
    key: "N",
    letter: "N",
    caseType: "upper",
    strokes: [
      { points: linePts(29, UPPER, 29, BASE) },
      { points: linePts(29, UPPER, 71, BASE) },
      { points: linePts(71, BASE, 71, UPPER) }
    ]
  },
  n: {
    key: "n",
    letter: "n",
    caseType: "lower",
    strokes: [
      { points: linePts(35, MID, 35, BASE) },
      {
        points: joinPts(
          arcPts(50, 57, 15, 12, 180, 360, 18),
          linePts(65, 57, 65, BASE, 10)
        )
      }
    ]
  },
  O: {
    key: "O",
    letter: "O",
    caseType: "upper",
    isMagicCGroup: true,
    strokes: [
      {
        isMagicC: true,
        points: arcPts(50, 45, 22, 29, -55, -415, 34)
      }
    ]
  },
  o: {
    key: "o",
    letter: "o",
    caseType: "lower",
    isMagicCGroup: true,
    strokes: [
      {
        isMagicC: true,
        points: arcPts(50, 59.5, 15, 14.5, -55, -415, 30)
      }
    ]
  },

  // ---------------- P - T ----------------
  P: {
    key: "P",
    letter: "P",
    caseType: "upper",
    strokes: [
      { points: linePts(33, UPPER, 33, BASE) },
      {
        points: joinPts(
          linePts(33, UPPER, 50, UPPER, 6),
          arcPts(50, 31.5, 17, 15.5, -90, 90, 20),
          linePts(50, 47, 33, 47, 6)
        )
      }
    ]
  },
  p: {
    key: "p",
    letter: "p",
    caseType: "lower",
    strokes: [
      { points: linePts(36, MID, 36, DESC) },
      {
        points: joinPts(
          [{ x: 36, y: 52 }],
          arcPts(49, 59.5, 14.5, 14.5, -145, 145, 26),
          [{ x: 36, y: 67 }]
        )
      }
    ]
  },
  Q: {
    key: "Q",
    letter: "Q",
    caseType: "upper",
    isMagicCGroup: true,
    strokes: [
      {
        isMagicC: true,
        points: arcPts(50, 45, 22, 29, -55, -415, 34)
      },
      { points: linePts(55, 58, 74, 78) }
    ]
  },
  q: {
    key: "q",
    letter: "q",
    caseType: "lower",
    isMagicCGroup: true,
    strokes: [
      {
        isMagicC: true,
        points: arcPts(48, 59.5, 14.5, 14.5, -28, -332)
      },
      { points: linePts(62.5, MID, 62.5, DESC) }
    ]
  },
  R: {
    key: "R",
    letter: "R",
    caseType: "upper",
    strokes: [
      { points: linePts(33, UPPER, 33, BASE) },
      {
        points: joinPts(
          linePts(33, UPPER, 50, UPPER, 6),
          arcPts(50, 30.5, 17, 14.5, -90, 90, 20),
          linePts(50, MID, 33, MID, 6)
        )
      },
      { points: linePts(49, MID, 69, BASE) }
    ]
  },
  r: {
    key: "r",
    letter: "r",
    caseType: "lower",
    strokes: [
      { points: linePts(38, MID, 38, BASE) },
      {
        points: joinPts(
          linePts(38, 57, 38, 55, 2),
          arcPts(52, 57, 14, 12, 180, 332, 16)
        )
      }
    ]
  },
  S: {
    key: "S",
    letter: "S",
    caseType: "upper",
    strokes: [
      {
        points: joinPts(
          arcPts(50, 30.5, 16, 14.5, -25, -270, 22),
          arcPts(50, 59.5, 17, 14.5, -90, 150, 22)
        )
      }
    ]
  },
  s: {
    key: "s",
    letter: "s",
    caseType: "lower",
    strokes: [
      {
        points: joinPts(
          arcPts(50, 52.25, 10.5, 7.25, -25, -270, 18),
          arcPts(50, 66.75, 11, 7.25, -90, 150, 18)
        )
      }
    ]
  },
  T: {
    key: "T",
    letter: "T",
    caseType: "upper",
    strokes: [
      { points: linePts(26, UPPER, 74, UPPER) },
      { points: linePts(50, UPPER, 50, BASE) }
    ]
  },
  t: {
    key: "t",
    letter: "t",
    caseType: "lower",
    strokes: [
      { points: linePts(50, 26, 50, BASE) },
      { points: linePts(35, MID, 65, MID) }
    ]
  },

  // ---------------- U - Z ----------------
  U: {
    key: "U",
    letter: "U",
    caseType: "upper",
    strokes: [
      {
        points: joinPts(
          linePts(30, UPPER, 30, 55, 12),
          arcPts(50, 55, 20, 19, 180, 0, 22),
          linePts(70, 55, 70, UPPER, 12)
        )
      }
    ]
  },
  u: {
    key: "u",
    letter: "u",
    caseType: "lower",
    strokes: [
      {
        points: joinPts(
          linePts(35, MID, 35, 61, 8),
          arcPts(49.5, 61, 14.5, 13, 180, 0, 18),
          linePts(64, 61, 64, MID, 8)
        )
      },
      { points: linePts(64, MID, 64, BASE) }
    ]
  },
  V: {
    key: "V",
    letter: "V",
    caseType: "upper",
    strokes: [
      { points: linePts(27, UPPER, 50, BASE) },
      { points: linePts(50, BASE, 73, UPPER) }
    ]
  },
  v: {
    key: "v",
    letter: "v",
    caseType: "lower",
    strokes: [
      { points: linePts(34, MID, 50, BASE) },
      { points: linePts(50, BASE, 66, MID) }
    ]
  },
  W: {
    key: "W",
    letter: "W",
    caseType: "upper",
    strokes: [
      { points: linePts(18, UPPER, 33, BASE) },
      { points: linePts(33, BASE, 50, 34) },
      { points: linePts(50, 34, 67, BASE) },
      { points: linePts(67, BASE, 82, UPPER) }
    ]
  },
  w: {
    key: "w",
    letter: "w",
    caseType: "lower",
    strokes: [
      { points: linePts(22, MID, 35, BASE) },
      { points: linePts(35, BASE, 50, 52) },
      { points: linePts(50, 52, 65, BASE) },
      { points: linePts(65, BASE, 78, MID) }
    ]
  },
  X: {
    key: "X",
    letter: "X",
    caseType: "upper",
    strokes: [
      { points: linePts(28, UPPER, 72, BASE) },
      { points: linePts(72, UPPER, 28, BASE) }
    ]
  },
  x: {
    key: "x",
    letter: "x",
    caseType: "lower",
    strokes: [
      { points: linePts(34, MID, 66, BASE) },
      { points: linePts(66, MID, 34, BASE) }
    ]
  },
  Y: {
    key: "Y",
    letter: "Y",
    caseType: "upper",
    strokes: [
      { points: linePts(27, UPPER, 50, 47) },
      { points: linePts(73, UPPER, 50, 47) },
      { points: linePts(50, 47, 50, BASE) }
    ]
  },
  y: {
    key: "y",
    letter: "y",
    caseType: "lower",
    strokes: [
      { points: linePts(35, MID, 51, BASE) },
      { points: linePts(66, MID, 38, DESC) }
    ]
  },
  Z: {
    key: "Z",
    letter: "Z",
    caseType: "upper",
    strokes: [
      {
        points: joinPts(
          linePts(27, UPPER, 73, UPPER, 12),
          linePts(73, UPPER, 27, BASE, 18),
          linePts(27, BASE, 73, BASE, 12)
        )
      }
    ]
  },
  z: {
    key: "z",
    letter: "z",
    caseType: "lower",
    strokes: [
      {
        points: joinPts(
          linePts(34, MID, 66, MID, 10),
          linePts(66, MID, 34, BASE, 14),
          linePts(34, BASE, 66, BASE, 10)
        )
      }
    ]
  }
};

export function getAlphabetIslandForLetter(letter: string): AlphabetIslandSpec {
  const upper = String(letter || "").trim().slice(0, 1).toUpperCase();
  return (
    ALPHABET_ISLANDS.find((isl) => isl.letters.includes(upper)) ||
    ALPHABET_ISLANDS[0]
  );
}
