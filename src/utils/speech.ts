const TTS_SPELLING_ACRONYMS = new Set([
  "OK", "TV", "ID", "AI", "AM", "PM", "CD", "DVD", "PC", "USA", "UK", "EU", "UN",
  "VIP", "DJ", "BBQ", "SNS", "DIY", "GPS", "PDF", "URL", "USB", "UFO", "SOS",
  "ABC", "XYZ", "UVWXYZ", "VWXYZ", "WXYZ", "ABCD", "EFG", "HIJK", "LMNOP", "QRS", "TUV", "WXY"
]);

const TTS_HONORIFIC_MAP: Record<string, string> = {
  MR: "Mr",
  MRS: "Mrs",
  MS: "Ms",
  DR: "Dr",
  ST: "St"
};

function normalizeAllCapsTokensForTts(input: string): string {
  return String(input || "").replace(/\b([A-Z]{2,}(?:'[A-Z]+)?|I'[A-Z]+)\b/g, (tok) => {
    if (/^I'[A-Z]+$/.test(tok)) {
      return `I${tok.slice(1).toLowerCase()}`;
    }
    const base = tok.replace(/'[A-Z]+$/, "");
    if (TTS_HONORIFIC_MAP[base]) {
      return TTS_HONORIFIC_MAP[base];
    }
    if (TTS_SPELLING_ACRONYMS.has(tok) || !/[AEIOUY]/.test(base)) {
      return tok;
    }
    return tok.toLowerCase();
  });
}

export function formatTextForNaturalTts(text: string, contextNextWord = ""): string {
  const trimmed = String(text || "").trim();
  if (!trimmed) return "";

  if (!/\s/.test(trimmed)) {
    const bare = trimmed.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9'-]+$/g, "");
    if (bare === "a") return "uh";
    if (bare === "A") {
      const nextClean = String(contextNextWord || "").trim().replace(/^[^a-zA-Z]+/, "");
      return /^[bcdfghjklmnpqrstvwxyz]/.test(nextClean) ? "uh" : "A";
    }
    if (bare.toLowerCase() === "the") {
      const nextClean = String(contextNextWord || "").replace(/^[^a-zA-Z]+/, "");
      return /^[aeiou]/i.test(nextClean) ? "thee" : "thuh";
    }
    return normalizeAllCapsTokensForTts(bare || trimmed);
  }

  return normalizeAllCapsTokensForTts(trimmed)
    .replace(/^(['"“”‘’]?)A(?=\s+[bcdfghjklmnpqrstvwxyz])/g, "$1a")
    .replace(/([.!?]\s+)A(?=\s+[bcdfghjklmnpqrstvwxyz])/g, "$1a");
}

interface ExpressiveSegment {
  text: string;
  rate: number;
  pitch: number;
  pauseMs: number;
}

function buildStorybookSegments(
  spokenText: string,
  baseRate: number,
  basePitch: number
): ExpressiveSegment[] {
  const trimmed = spokenText.trim();
  if (!trimmed) return [];

  // Single word or short phrase without internal punctuation
  if (!/[.!?,;:]/.test(trimmed) || trimmed.split(/\s+/).length <= 3) {
    const isQ = trimmed.endsWith("?");
    const isExcl = trimmed.endsWith("!");
    return [
      {
        text: trimmed,
        rate: isExcl ? Math.min(1.12, baseRate * 1.03) : baseRate,
        pitch: isQ ? basePitch + 0.08 : isExcl ? basePitch + 0.09 : basePitch,
        pauseMs: 0
      }
    ];
  }

  // Split into natural storyteller clauses/sentences while keeping punctuation
  const rawParts = trimmed.match(/[^.!?,;:]+[.!?,;:]*\s*/g) || [trimmed];
  const segments: ExpressiveSegment[] = [];

  for (let i = 0; i < rawParts.length; i += 1) {
    const part = rawParts[i].trim();
    if (!part) continue;

    const hasQuotes = /["“”]/.test(part);
    const endsQuestion = /\?["”']?$/.test(part);
    const endsExclamation = /!["”']?$/.test(part);
    const endsComma = /[,;:]["”']?$/.test(part);

    let segRate = baseRate;
    let segPitch = basePitch;
    let pauseMs = 220;

    if (hasQuotes) {
      segPitch += 0.06;
    }
    if (endsQuestion) {
      segPitch += 0.08;
      segRate = Math.max(0.68, baseRate * 0.96);
      pauseMs = 280;
    } else if (endsExclamation) {
      segPitch += 0.09;
      segRate = Math.min(1.12, baseRate * 1.04);
      pauseMs = 260;
    } else if (endsComma) {
      segRate = Math.max(0.68, baseRate * 0.97);
      pauseMs = 130;
    }

    if (i === rawParts.length - 1) {
      pauseMs = 0;
    }

    segments.push({
      text: part,
      rate: Number(segRate.toFixed(2)),
      pitch: Number(Math.min(1.35, segPitch).toFixed(2)),
      pauseMs
    });
  }

  return segments.length > 0 ? segments : [{ text: trimmed, rate: baseRate, pitch: basePitch, pauseMs: 0 }];
}

const VOICE_PRIORITY_PATTERNS: RegExp[] = [
  /Microsoft\s+Ana\s+Online.*Natural/i,
  /Microsoft\s+Aria\s+Online.*Natural/i,
  /Microsoft\s+Jenny\s+Online.*Natural/i,
  /Microsoft\s+.*Online.*Natural.*en-US/i,
  /Google\s+US\s+English/i,
  /Samantha|Ava|Nicky|Allison/i,
  /Natural|Neural/i
];

export function pickBestEnglishVoice(): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  const enUsVoices = voices.filter((v) => /^en[-_]US/i.test(v.lang));
  const enVoices = enUsVoices.length > 0 ? enUsVoices : voices.filter((v) => /^en/i.test(v.lang));
  if (enVoices.length === 0) return null;

  for (const pattern of VOICE_PRIORITY_PATTERNS) {
    const match = enVoices.find((v) => pattern.test(v.name));
    if (match) return match;
  }

  return enVoices[0] || null;
}

let activeAudioEl: HTMLAudioElement | null = null;
let playbackToken = 0;
let segmentTimer: number | null = null;
let serverTtsStatus: "unknown" | "available" | "unavailable" = "unknown";
const audioBlobCache = new Map<string, string>();

export function stopAllSpeech(): void {
  playbackToken += 1;
  if (segmentTimer !== null) {
    window.clearTimeout(segmentTimer);
    segmentTimer = null;
  }
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudioEl = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

function speakWithBrowserStoryteller(
  spokenText: string,
  rate: number,
  pitch: number,
  onEnd: (() => void) | null,
  token: number
): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    if (onEnd) setTimeout(onEnd, 700);
    return;
  }

  const segments = buildStorybookSegments(spokenText, rate, pitch);
  const voice = pickBestEnglishVoice();

  const playSegmentAt = (idx: number) => {
    if (token !== playbackToken) return;
    if (idx >= segments.length) {
      if (onEnd) onEnd();
      return;
    }

    const seg = segments[idx];
    const utter = new SpeechSynthesisUtterance(seg.text);
    utter.lang = "en-US";
    if (voice) utter.voice = voice;
    utter.rate = seg.rate;
    utter.pitch = seg.pitch;

    let handled = false;
    const handleFinish = () => {
      if (handled || token !== playbackToken) return;
      handled = true;
      if (idx + 1 >= segments.length) {
        if (onEnd) onEnd();
        return;
      }
      if (seg.pauseMs > 0) {
        segmentTimer = window.setTimeout(() => playSegmentAt(idx + 1), seg.pauseMs);
      } else {
        playSegmentAt(idx + 1);
      }
    };

    utter.onend = handleFinish;
    utter.onerror = handleFinish;
    window.speechSynthesis.speak(utter);
  };

  playSegmentAt(0);
}

async function playAudioFromServerTts(
  payload: Record<string, unknown>,
  cacheKey: string,
  onEnd: (() => void) | null,
  token: number
): Promise<boolean> {
  if (serverTtsStatus === "unavailable") return false;

  try {
    let url = audioBlobCache.get(cacheKey);
    if (!url) {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (res.status === 204 || !res.ok) {
        if (res.status === 204) serverTtsStatus = "unavailable";
        return false;
      }
      const blob = await res.blob();
      if (!blob || blob.size < 3000) return false;
      url = URL.createObjectURL(blob);
      audioBlobCache.set(cacheKey, url);
    }

    serverTtsStatus = "available";
    if (token !== playbackToken) return true;

    const audio = new Audio(url);
    audio.volume = 1.0;
    activeAudioEl = audio;

    // Gentle volume boost (1.45x) using shared AudioContext singleton
    try {
      const ctx = getSharedAudioContext();
      if (ctx) {
        const src = ctx.createMediaElementSource(audio);
        const gainNode = ctx.createGain();
        gainNode.gain.value = 1.45;
        src.connect(gainNode);
        gainNode.connect(ctx.destination);
      }
    } catch {
      // fallback to standard audio.volume = 1.0
    }
    audio.onended = () => {
      if (token === playbackToken && onEnd) onEnd();
    };
    audio.onerror = () => {
      if (token === playbackToken && onEnd) onEnd();
    };
    await audio.play();
    return true;
  } catch {
    return false;
  }
}

async function tryPlayServerNeuralTts(
  spokenText: string,
  rate: number,
  onEnd: (() => void) | null,
  token: number
): Promise<boolean> {
  const isSingle = !/\s/.test(spokenText);
  const speed = isSingle ? 0.85 : rate < 0.85 ? 0.80 : 0.90;
  const cacheKey = `v4|${speed.toFixed(2)}|${spokenText}`;
  return playAudioFromServerTts({ text: spokenText, speed }, cacheKey, onEnd, token);
}

export function speakEnglish(
  text: string,
  rate = 0.92,
  pitch = 1.06,
  onEnd: (() => void) | null = null,
  contextNextWord = ""
): void {
  stopAllSpeech();
  const token = playbackToken;
  const spokenText = formatTextForNaturalTts(text, contextNextWord);
  if (!spokenText) {
    if (onEnd) onEnd();
    return;
  }

  void (async () => {
    const playedServer = await tryPlayServerNeuralTts(spokenText, rate, onEnd, token);
    if (!playedServer && token === playbackToken) {
      speakWithBrowserStoryteller(spokenText, rate, pitch, onEnd, token);
    }
  })();
}

/**
 * Plays natural baby-whale Popo Korean speech via OpenAI gpt-4o-mini-tts (/api/tts persona=popo_ko).
 * Silently returns false if neural TTS is unavailable (never falls back to robotic browser speechSynthesis).
 */
export async function speakPopoKorean(text: string): Promise<boolean> {
  const clean = String(text || "").trim();
  if (!clean || serverTtsStatus === "unavailable") return false;
  stopAllSpeech();
  const token = playbackToken;
  return playAudioFromServerTts(
    { text: clean, persona: "popo_ko", speed: 1.02 },
    `popo_ko|${clean}`,
    null,
    token
  );
}

const PHONEME_TTS_MAP: Record<string, string> = {
  a: "aeh",
  b: "buh",
  c: "kuh",
  d: "duh",
  e: "eh",
  f: "fuh",
  g: "guh",
  h: "huh",
  i: "ih",
  j: "juh",
  k: "kuh",
  l: "luh",
  m: "muh",
  n: "nuh",
  o: "aw",
  p: "puh",
  r: "ruh",
  s: "sss",
  t: "tuh",
  u: "uh",
  v: "vuh",
  w: "wuh",
  x: "ks",
  y: "yuh",
  z: "zuh",
  ck: "kuh",
  ff: "fuh",
  ll: "luh",
  ss: "sss",
  sh: "shh",
  ch: "chuh",
  th: "thuh",
  wh: "wuh",
  ph: "fuh",
  kn: "nuh",
  wr: "ruh"
};

function runClipWithTimeout(
  start: (done: () => void) => void,
  timeoutMs = 2400
): Promise<void> {
  return new Promise<void>((resolve) => {
    let settled = false;
    let timerId: number | null = null;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
      resolve();
    };
    timerId = window.setTimeout(finish, timeoutMs);
    start(finish);
  });
}

async function playPhonemeSegment(
  phoneme: string,
  rate: number,
  token: number
): Promise<void> {
  const clean = String(phoneme || "").trim().toLowerCase();
  if (!clean || token !== playbackToken) return;

  if (clean === "a") {
    await runClipWithTimeout((done) => {
      void playAudioFromServerTts(
        { text: "aeh", persona: "phoneme_short_a", speed: 0.82 },
        "v5_phoneme|short_a",
        done,
        token
      ).then((played) => {
        if (!played) {
          if (token === playbackToken) {
            speakWithBrowserStoryteller("aeh", rate, 1.08, done, token);
          } else {
            done();
          }
        }
      });
    });
    return;
  }

  const spoken = PHONEME_TTS_MAP[clean] || clean;
  await runClipWithTimeout((done) => {
    void tryPlayServerNeuralTts(spoken, rate, done, token).then((played) => {
      if (!played) {
        if (token === playbackToken) {
          speakWithBrowserStoryteller(spoken, rate, 1.08, done, token);
        } else {
          done();
        }
      }
    });
  });
}

async function playWordSegment(
  word: string,
  rate: number,
  token: number
): Promise<void> {
  const spoken = formatTextForNaturalTts(word);
  if (!spoken || token !== playbackToken) return;
  await runClipWithTimeout((done) => {
    void tryPlayServerNeuralTts(spoken, rate, done, token).then((played) => {
      if (!played) {
        if (token === playbackToken) {
          speakWithBrowserStoryteller(spoken, rate, 1.06, done, token);
        } else {
          done();
        }
      }
    });
  }, 3000);
}

export function speakPhonemeSound(phoneme: string, onEnd: (() => void) | null = null): void {
  const clean = String(phoneme || "").trim().toLowerCase();
  if (!clean) {
    if (onEnd) onEnd();
    return;
  }
  stopAllSpeech();
  const token = playbackToken;
  void playPhonemeSegment(clean, 0.82, token).then(() => {
    if (token === playbackToken && onEnd) onEnd();
  });
}

/**
 * Speaks the English alphabet letter NAME ("A"-"Z"), intentionally bypassing
 * formatTextForNaturalTts so "a" is never converted to indefinite-article "uh".
 */
export function speakAlphabetLetterName(
  letter: string,
  onEnd: (() => void) | null = null
): void {
  const upper = String(letter || "").trim().slice(0, 1).toUpperCase();
  if (!/^[A-Z]$/.test(upper)) {
    if (onEnd) onEnd();
    return;
  }
  stopAllSpeech();
  const token = playbackToken;
  const spoken = `${upper}.`;

  void playAudioFromServerTts(
    { text: spoken, speed: 0.78 },
    `alpha_name|${upper}`,
    onEnd,
    token
  ).then((ok) => {
    if (!ok && token === playbackToken) {
      speakWithBrowserStoryteller(spoken, 0.85, 1.06, onEnd, token);
    }
  });
}

export function speakPhonicsBlend(
  onset: string,
  rime: string,
  wholeWord: string,
  onStep?: (step: "onset" | "rime" | "word" | "done") => void
): void {
  stopAllSpeech();
  const token = playbackToken;
  const rimeSpoken = rime.replace(/^-/, "");
  const waitMs = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

  void (async () => {
    if (onset) {
      onStep?.("onset");
      await playPhonemeSegment(onset, 0.85, token);
      if (token !== playbackToken) return;
      await waitMs(110);
    }
    if (rimeSpoken) {
      onStep?.("rime");
      await playWordSegment(rimeSpoken, 0.85, token);
      if (token !== playbackToken) return;
      await waitMs(130);
    }
    onStep?.("word");
    await playWordSegment(wholeWord, 0.88, token);
    if (token === playbackToken) {
      onStep?.("done");
    }
  })();
}

export type PhonicsTileBlendStep =
  | { kind: "tile"; index: number }
  | { kind: "word" }
  | { kind: "done" };

/**
 * Plays each letter/grapheme sound tile in sequence ("t" -> "a" -> "p")
 * and then speaks the blended whole word ("tap").
 */
export function speakPhonicsTilesBlend(
  tiles: string[],
  wholeWord: string,
  onStep?: (step: PhonicsTileBlendStep) => void,
  onDone?: () => void
): void {
  stopAllSpeech();
  const token = playbackToken;
  const waitMs = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
  const cleanTiles = (tiles || []).map((t) => String(t || "").trim()).filter(Boolean);

  void (async () => {
    for (let i = 0; i < cleanTiles.length; i += 1) {
      if (token !== playbackToken) return;
      onStep?.({ kind: "tile", index: i });
      await playPhonemeSegment(cleanTiles[i], 0.84, token);
      if (token !== playbackToken) return;
      await waitMs(130);
    }
    if (cleanTiles.length > 0) {
      await waitMs(120);
    }
    if (token !== playbackToken) return;
    onStep?.({ kind: "word" });
    await playWordSegment(wholeWord, 0.85, token);
    if (token !== playbackToken) return;
    onStep?.({ kind: "done" });
    onDone?.();
  })();
}

let sharedAudioCtx: AudioContext | null = null;
function getSharedAudioContext(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === "suspended") {
      void sharedAudioCtx.resume();
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function playSoftTone(freq = 540, duration = 0.14): void {
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.35, ctx.currentTime + duration);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch {
    // Ignore audio context restriction errors
  }
}

export function playPageFlipSound(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const duration = 0.24;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      const env = Math.sin((i / bufferSize) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * 0.28;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1400, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(2600, ctx.currentTime + duration);
    filter.Q.value = 1.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.22, ctx.currentTime + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
    noise.stop(ctx.currentTime + duration);
  } catch {
    // Ignore audio context restriction errors
  }
}

/**
 * Gentle rising 2-note chime played right after native TTS finishes
 * so children clearly hear when it is their turn to speak.
 */
export function playSpeakTurnCue(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const note1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    note1.type = "sine";
    note1.frequency.setValueAtTime(587, now); // D5
    gain1.gain.setValueAtTime(0.001, now);
    gain1.gain.linearRampToValueAtTime(0.09, now + 0.012);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    note1.connect(gain1);
    gain1.connect(ctx.destination);
    note1.start(now);
    note1.stop(now + 0.085);

    const note2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    note2.type = "sine";
    note2.frequency.setValueAtTime(880, now + 0.08); // A5
    gain2.gain.setValueAtTime(0.001, now + 0.08);
    gain2.gain.linearRampToValueAtTime(0.09, now + 0.092);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.185);
    note2.connect(gain2);
    gain2.connect(ctx.destination);
    note2.start(now + 0.08);
    note2.stop(now + 0.19);

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 320);
  } catch {
    // Ignore audio context restriction errors
  }
}
