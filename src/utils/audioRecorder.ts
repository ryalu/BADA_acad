/**
 * Classroom-ready audio recorder utility.
 *
 * Separates VAD analyser sensitivity from the recorded signal chain:
 * - VAD branch: source -> vadGain (2.2) -> AnalyserNode (child-friendly speech detection)
 * - Recording branch: source -> highpass (110Hz) -> presence peaking (2400Hz, +2dB)
 *   -> lowpass (6500Hz) -> DynamicsCompressor -> recGain (1.05) -> MediaStreamDestination
 *
 * Also trims leading/trailing silence and compresses long internal silent gaps
 * so teachers hear the student's voice immediately on playback.
 */

export interface ClassroomAudioRecorder {
  start: (options?: { startPaused?: boolean }) => Promise<boolean>;
  pause: () => void;
  resume: () => void;
  isActive: () => boolean;
  isPaused: () => boolean;
  getAnalyser: () => AnalyserNode | null;
  hasRecordedAudio: () => boolean;
  stopAndGetBlob: () => Promise<Blob | null>;
  stopAndGetTrimmedDataUrl: () => Promise<string>;
  dispose: () => void;
}

const TARGET_SAMPLE_RATE = 16000;
const FALLBACK_SAMPLE_RATE = 11025;
const MAX_WAV_BYTES = 950_000;
const MAX_FALLBACK_WAV_BYTES = 1_100_000;

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => resolve("");
    reader.readAsDataURL(blob);
  });
}

function encodeMonoWav(samples: Float32Array, sampleRate: number): Blob {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, "data");
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: "audio/wav" });
}

function mixToMono(audioBuffer: AudioBuffer): Float32Array {
  const channels = audioBuffer.numberOfChannels;
  const len = audioBuffer.length;
  if (channels === 1) {
    return new Float32Array(audioBuffer.getChannelData(0));
  }
  const out = new Float32Array(len);
  for (let ch = 0; ch < channels; ch += 1) {
    const data = audioBuffer.getChannelData(ch);
    for (let i = 0; i < len; i += 1) {
      out[i] += data[i];
    }
  }
  const scale = 1 / channels;
  for (let i = 0; i < len; i += 1) {
    out[i] *= scale;
  }
  return out;
}

function resampleLinear(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate || input.length === 0) return input;
  const ratio = fromRate / toRate;
  const outLen = Math.max(1, Math.round(input.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i += 1) {
    const srcPos = i * ratio;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const s0 = input[idx] || 0;
    const s1 = input[Math.min(input.length - 1, idx + 1)] || s0;
    out[i] = s0 + (s1 - s0) * frac;
  }
  return out;
}

function trimAndCompactSamples(samples: Float32Array, sampleRate: number): Float32Array {
  const frameSize = Math.max(1, Math.round(sampleRate * 0.02)); // 20ms frame
  const totalFrames = Math.floor(samples.length / frameSize);
  if (totalFrames < 4) return samples;

  const rmsList = new Float32Array(totalFrames);
  for (let f = 0; f < totalFrames; f += 1) {
    const start = f * frameSize;
    let sumSq = 0;
    for (let i = 0; i < frameSize; i += 1) {
      const v = samples[start + i];
      sumSq += v * v;
    }
    rmsList[f] = Math.sqrt(sumSq / frameSize);
  }

  // Adaptive noise floor from the 20th percentile frame RMS
  const sorted = Array.from(rmsList).sort((a, b) => a - b);
  const p20Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.2));
  const noiseFloor = sorted[p20Idx] || 0;
  const speechThresh = Math.max(0.014, noiseFloor * 2.2);
  const gapThresh = speechThresh * 0.85;

  let firstFrame = -1;
  let lastFrame = -1;
  for (let f = 0; f < totalFrames; f += 1) {
    if (rmsList[f] >= speechThresh) {
      if (firstFrame === -1) firstFrame = f;
      lastFrame = f;
    }
  }

  let selected: Float32Array;
  if (firstFrame === -1 || lastFrame === -1) {
    // No clear frame above threshold: keep loudest 1.5s slice (or full short clip)
    const sliceLen = Math.min(samples.length, Math.round(sampleRate * 1.5));
    const sliceFrames = Math.max(1, Math.floor(sliceLen / frameSize));
    if (totalFrames <= sliceFrames) {
      selected = samples;
    } else {
      let bestStart = 0;
      let bestEnergy = -1;
      for (let f = 0; f <= totalFrames - sliceFrames; f += 1) {
        let energy = 0;
        for (let j = 0; j < sliceFrames; j += 1) {
          energy += rmsList[f + j];
        }
        if (energy > bestEnergy) {
          bestEnergy = energy;
          bestStart = f;
        }
      }
      const s = bestStart * frameSize;
      selected = samples.subarray(s, Math.min(samples.length, s + sliceLen));
    }
  } else {
    const preRollFrames = Math.round(0.18 / 0.02); // 180ms
    const tailFrames = Math.round(0.28 / 0.02); // 280ms
    const startFrame = Math.max(0, firstFrame - preRollFrames);
    const endFrame = Math.min(totalFrames - 1, lastFrame + tailFrames);

    // Compact internal silent gaps longer than 1.1s down to 0.35s
    const maxSilentFrames = Math.round(1.1 / 0.02);
    const keepSilentFrames = Math.round(0.35 / 0.02);
    const keepRanges: Array<[number, number]> = [];
    let rangeStart = startFrame;
    let silentRun = 0;
    let silentStart = -1;

    for (let f = startFrame; f <= endFrame; f += 1) {
      if (rmsList[f] < gapThresh) {
        if (silentRun === 0) silentStart = f;
        silentRun += 1;
      } else {
        if (silentRun > maxSilentFrames && silentStart >= rangeStart) {
          const leftKeepEnd = Math.min(endFrame, silentStart + Math.ceil(keepSilentFrames / 2));
          const rightKeepStart = Math.max(leftKeepEnd + 1, f - Math.floor(keepSilentFrames / 2));
          keepRanges.push([rangeStart, leftKeepEnd]);
          rangeStart = rightKeepStart;
        }
        silentRun = 0;
        silentStart = -1;
      }
    }
    keepRanges.push([rangeStart, endFrame]);

    let outLen = 0;
    for (const [a, b] of keepRanges) {
      outLen += (b - a + 1) * frameSize;
    }
    const compacted = new Float32Array(Math.max(1, outLen));
    let cursor = 0;
    for (const [a, b] of keepRanges) {
      const s = a * frameSize;
      const e = Math.min(samples.length, (b + 1) * frameSize);
      const chunk = samples.subarray(s, e);
      compacted.set(chunk, cursor);
      cursor += chunk.length;
    }
    selected = compacted.subarray(0, cursor);
  }

  // Gentle peak normalization capped at 3.0x so silence is never boosted
  let peak = 0;
  for (let i = 0; i < selected.length; i += 1) {
    const abs = Math.abs(selected[i]);
    if (abs > peak) peak = abs;
  }
  const normalized = new Float32Array(selected.length);
  if (peak > 0.005) {
    const gain = Math.min(3.0, 0.72 / peak);
    for (let i = 0; i < selected.length; i += 1) {
      normalized[i] = Math.max(-1, Math.min(1, selected[i] * gain));
    }
  } else {
    normalized.set(selected);
  }

  // 15ms fade-in/out to avoid click artifacts at trim boundaries
  const fadeSamples = Math.min(Math.floor(normalized.length / 4), Math.round(sampleRate * 0.015));
  for (let i = 0; i < fadeSamples; i += 1) {
    const gain = i / Math.max(1, fadeSamples);
    normalized[i] *= gain;
    normalized[normalized.length - 1 - i] *= gain;
  }

  return normalized;
}

export async function trimAudioBlobSilence(blob: Blob): Promise<string> {
  if (!blob || blob.size === 0) return "";
  let decodeCtx: AudioContext | null = null;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      return await blobToDataUrl(blob);
    }
    const arrayBuffer = await blob.arrayBuffer();
    if (!arrayBuffer || arrayBuffer.byteLength === 0) {
      return "";
    }
    decodeCtx = new AudioCtx();
    const audioBuffer = await decodeCtx.decodeAudioData(arrayBuffer.slice(0));
    if (!audioBuffer || audioBuffer.length === 0) {
      return await blobToDataUrl(blob);
    }

    const mono = mixToMono(audioBuffer);
    const resampled16k = resampleLinear(mono, audioBuffer.sampleRate, TARGET_SAMPLE_RATE);
    const trimmed16k = trimAndCompactSamples(resampled16k, TARGET_SAMPLE_RATE);
    if (trimmed16k.length < 160) {
      return await blobToDataUrl(blob);
    }

    const wav16k = encodeMonoWav(trimmed16k, TARGET_SAMPLE_RATE);
    if (wav16k.size <= MAX_WAV_BYTES) {
      return await blobToDataUrl(wav16k);
    }

    const resampled11k = resampleLinear(trimmed16k, TARGET_SAMPLE_RATE, FALLBACK_SAMPLE_RATE);
    const wav11k = encodeMonoWav(resampled11k, FALLBACK_SAMPLE_RATE);
    if (wav11k.size <= MAX_FALLBACK_WAV_BYTES) {
      return await blobToDataUrl(wav11k);
    }

    return await blobToDataUrl(blob);
  } catch {
    return await blobToDataUrl(blob);
  } finally {
    if (decodeCtx && decodeCtx.state !== "closed") {
      try {
        await decodeCtx.close();
      } catch {
        // ignore close error
      }
    }
  }
}

export function createClassroomAudioRecorder(): ClassroomAudioRecorder {
  let audioCtx: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let recorder: MediaRecorder | null = null;
  let stream: MediaStream | null = null;
  let chunks: BlobPart[] = [];
  let wantPaused = false;
  let hasAudioChunk = false;

  const closeAudioResources = async () => {
    analyser = null;
    if (stream) {
      try {
        stream.getTracks().forEach((t) => t.stop());
      } catch {
        // ignore
      }
      stream = null;
    }
    if (audioCtx && audioCtx.state !== "closed") {
      try {
        await audioCtx.close();
      } catch {
        // ignore
      }
    }
    audioCtx = null;
  };

  const pause = () => {
    wantPaused = true;
    if (recorder && recorder.state === "recording") {
      try {
        recorder.pause();
      } catch {
        // ignore unsupported pause
      }
    }
  };

  const resume = () => {
    wantPaused = false;
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    if (recorder && recorder.state === "paused") {
      try {
        recorder.resume();
      } catch {
        // ignore unsupported resume
      }
    }
  };

  const start = async (options?: { startPaused?: boolean }): Promise<boolean> => {
    wantPaused = Boolean(options?.startPaused);
    if (recorder && recorder.state !== "inactive") {
      if (wantPaused) pause();
      else resume();
      return true;
    }
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      return false;
    }

    try {
      const micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1
        }
      });
      stream = micStream;

      let recordStream: MediaStream = micStream;
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtx = ctx;
          if (ctx.state === "suspended") {
            await ctx.resume();
          }

          const source = ctx.createMediaStreamSource(micStream);

          // Branch A: VAD Analyser only (higher gain for quiet young voices, never recorded)
          const vadGain = ctx.createGain();
          vadGain.gain.value = 2.2;
          const vadAnalyser = ctx.createAnalyser();
          vadAnalyser.fftSize = 256;
          source.connect(vadGain);
          vadGain.connect(vadAnalyser);
          analyser = vadAnalyser;

          // Branch B: Classroom-clean recording chain (no over-amplification)
          if (typeof ctx.createMediaStreamDestination === "function") {
            const highPass = ctx.createBiquadFilter();
            highPass.type = "highpass";
            highPass.frequency.value = 110;
            highPass.Q.value = 0.7;

            const presence = ctx.createBiquadFilter();
            presence.type = "peaking";
            presence.frequency.value = 2400;
            presence.Q.value = 0.9;
            presence.gain.value = 2.0;

            const lowPass = ctx.createBiquadFilter();
            lowPass.type = "lowpass";
            lowPass.frequency.value = 6500;
            lowPass.Q.value = 0.7;

            const compressor = ctx.createDynamicsCompressor();
            compressor.threshold.value = -24;
            compressor.knee.value = 18;
            compressor.ratio.value = 4;
            compressor.attack.value = 0.005;
            compressor.release.value = 0.15;

            const recGain = ctx.createGain();
            recGain.gain.value = 1.05;

            const dest = ctx.createMediaStreamDestination();
            source.connect(highPass);
            highPass.connect(presence);
            presence.connect(lowPass);
            lowPass.connect(compressor);
            compressor.connect(recGain);
            recGain.connect(dest);
            recordStream = dest.stream;
          }
        }
      } catch {
        analyser = null;
        recordStream = micStream;
      }

      const preferredMime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((m) =>
        typeof MediaRecorder.isTypeSupported === "function" ? MediaRecorder.isTypeSupported(m) : false
      );
      const mr = preferredMime
        ? new MediaRecorder(recordStream, { mimeType: preferredMime, audioBitsPerSecond: 48000 })
        : new MediaRecorder(recordStream, { audioBitsPerSecond: 48000 });

      chunks = [];
      hasAudioChunk = false;
      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunks.push(ev.data);
          hasAudioChunk = true;
        }
      };
      mr.onstart = () => {
        if (wantPaused && mr.state === "recording") {
          try {
            mr.pause();
          } catch {
            // ignore
          }
        }
      };

      mr.start(250);
      recorder = mr;
      if (wantPaused && mr.state === "recording") {
        try {
          mr.pause();
        } catch {
          // ignore
        }
      }
      return true;
    } catch {
      await closeAudioResources();
      return false;
    }
  };

  const stopAndGetBlob = async (): Promise<Blob | null> => {
    const mr = recorder;
    recorder = null;
    wantPaused = false;

    if (!mr) {
      await closeAudioResources();
      return null;
    }

    const blob = await new Promise<Blob | null>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        const result = chunks.length > 0 ? new Blob(chunks, { type: mr.mimeType || "audio/webm" }) : null;
        resolve(result && result.size > 0 ? result : null);
      };

      if (mr.state === "inactive") {
        finish();
        return;
      }

      mr.onstop = finish;
      try {
        if (mr.state === "recording") mr.requestData();
      } catch {
        // ignore
      }
      try {
        mr.stop();
      } catch {
        finish();
      }
      window.setTimeout(finish, 800);
    });

    await closeAudioResources();
    return blob;
  };

  const stopAndGetTrimmedDataUrl = async (): Promise<string> => {
    const blob = await stopAndGetBlob();
    if (!blob) return "";
    return await trimAudioBlobSilence(blob);
  };

  const dispose = () => {
    wantPaused = false;
    const mr = recorder;
    recorder = null;
    if (mr && mr.state !== "inactive") {
      try {
        mr.onstop = null;
        mr.ondataavailable = null;
        mr.stop();
      } catch {
        // ignore
      }
    }
    void closeAudioResources();
  };

  return {
    start,
    pause,
    resume,
    isActive: () => Boolean(recorder && recorder.state !== "inactive"),
    isPaused: () => Boolean(recorder && recorder.state === "paused"),
    getAnalyser: () => analyser,
    hasRecordedAudio: () => hasAudioChunk,
    stopAndGetBlob,
    stopAndGetTrimmedDataUrl,
    dispose
  };
}
