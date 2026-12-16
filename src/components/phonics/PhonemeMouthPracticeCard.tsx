import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Camera,
  CameraOff,
  CheckCircle2,
  Circle,
  Mic,
  Radio,
  Smile,
  Sparkles,
  Square,
  Volume2,
  Waves,
  Wind
} from "lucide-react";
import type { PhonicsPhonemeSpec } from "../../data/phonicsKindergarten";
import { getPhonemeMouthMeta, type PhonemeCueKind } from "../../data/phonicsMouths";
import { playSoftTone, speakEnglish, speakPhonemeSound } from "../../utils/speech";

interface PhonemeMouthPracticeCardProps {
  phoneme: PhonicsPhonemeSpec;
  practiced: boolean;
  onPracticed: (symbol: string) => void;
}

type MicFollowStatus = "idle" | "listening" | "praised" | "retry" | "unavailable";

const WAVEFORM_WEIGHTS = [0.45, 0.72, 0.95, 1.0, 0.92, 0.68, 0.42];

function renderCueIcon(kind: PhonemeCueKind) {
  switch (kind) {
    case "air":
      return <Wind className="w-3.5 h-3.5" />;
    case "voice":
      return <Waves className="w-3.5 h-3.5" />;
    case "nose":
      return <Radio className="w-3.5 h-3.5" />;
    case "pop":
      return <Sparkles className="w-3.5 h-3.5" />;
    case "round":
      return <Circle className="w-3.5 h-3.5" />;
    case "tongue":
      return <ArrowUp className="w-3.5 h-3.5" />;
    default:
      return <Smile className="w-3.5 h-3.5" />;
  }
}

export const PhonemeMouthPracticeCard: React.FC<PhonemeMouthPracticeCardProps> = ({
  phoneme,
  practiced,
  onPracticed
}) => {
  const mouthMeta = getPhonemeMouthMeta(phoneme.symbol);

  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [mirrorOn, setMirrorOn] = useState(false);
  const [mirrorUnavailableMsg, setMirrorUnavailableMsg] = useState("");
  const [micStatus, setMicStatus] = useState<MicFollowStatus>("idle");
  const [micLevel, setMicLevel] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoStreamRef = useRef<MediaStream | null>(null);

  const audioStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const vadTimerRef = useRef<number | null>(null);
  const stopTimeoutRef = useRef<number | null>(null);
  const playGlowTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const practicedRef = useRef(practiced);
  practicedRef.current = practiced;

  const stopMicFollowAlong = useCallback(() => {
    if (vadTimerRef.current !== null) {
      window.clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }
    if (stopTimeoutRef.current !== null) {
      window.clearTimeout(stopTimeoutRef.current);
      stopTimeoutRef.current = null;
    }
    if (audioStreamRef.current) {
      for (const track of audioStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      audioStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      const ctx = audioCtxRef.current;
      audioCtxRef.current = null;
      ctx.close().catch(() => {});
    }
    if (mountedRef.current) {
      setMicLevel(0);
    }
  }, []);

  const stopWebcamMirror = useCallback(() => {
    if (videoStreamRef.current) {
      for (const track of videoStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      videoStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  // Reset per-phoneme mic session cleanly when switching phoneme bubbles
  useEffect(() => {
    stopMicFollowAlong();
    setMicStatus(practicedRef.current ? "praised" : "idle");
  }, [phoneme.symbol, stopMicFollowAlong]);

  // Bind active video stream when mirror view mounts
  useEffect(() => {
    if (mirrorOn && videoRef.current && videoStreamRef.current) {
      videoRef.current.srcObject = videoStreamRef.current;
      void videoRef.current.play().catch(() => {});
    }
  }, [mirrorOn]);

  // Strict cleanup on unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (playGlowTimerRef.current !== null) {
        window.clearTimeout(playGlowTimerRef.current);
        playGlowTimerRef.current = null;
      }
      stopMicFollowAlong();
      stopWebcamMirror();
    };
  }, [stopMicFollowAlong, stopWebcamMirror]);

  const handlePlaySound = useCallback(() => {
    if (playGlowTimerRef.current !== null) {
      window.clearTimeout(playGlowTimerRef.current);
    }
    setIsPlayingAudio(true);
    speakPhonemeSound(phoneme.symbol, () => {
      if (mountedRef.current) {
        setIsPlayingAudio(false);
      }
    });
    playGlowTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setIsPlayingAudio(false);
      }
    }, 1500);
  }, [phoneme.symbol]);

  const handleToggleMirror = async () => {
    if (mirrorOn) {
      stopWebcamMirror();
      setMirrorOn(false);
      setMirrorUnavailableMsg("");
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMirrorUnavailableMsg("카메라 없이도 아래 소리를 보고 따라 말할 수 있어요!");
      return;
    }

    try {
      setMirrorUnavailableMsg("");
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 480 },
          height: { ideal: 480 }
        },
        audio: false
      });
      if (!mountedRef.current) {
        for (const t of stream.getTracks()) t.stop();
        return;
      }
      videoStreamRef.current = stream;
      setMirrorOn(true);
    } catch {
      stopWebcamMirror();
      setMirrorOn(false);
      setMirrorUnavailableMsg("카메라 권한이 꺼져 있어 선생님 입모양만 크게 보고 따라해 봐요!");
    }
  };

  const completeFollowAlong = useCallback(
    (targetSym: string) => {
      stopMicFollowAlong();
      if (!mountedRef.current) return;
      setMicStatus("praised");
      playSoftTone(880, 0.18);
      onPracticed(targetSym);
    },
    [onPracticed, stopMicFollowAlong]
  );

  const handleToggleMic = async () => {
    if (micStatus === "listening") {
      stopMicFollowAlong();
      setMicStatus("idle");
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicStatus("unavailable");
      return;
    }

    try {
      stopMicFollowAlong();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
      if (!mountedRef.current) {
        for (const t of stream.getTracks()) t.stop();
        return;
      }
      audioStreamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        stopMicFollowAlong();
        setMicStatus("unavailable");
        return;
      }

      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      if (ctx.state === "suspended") {
        await ctx.resume().catch(() => {});
      }

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.45;
      source.connect(analyser);

      const buf = new Uint8Array(analyser.fftSize);
      const targetSym = phoneme.symbol;
      let spokenMs = 0;
      let silenceAfterSpeechMs = 0;
      let noiseSamples = 0;
      let noiseFloor = 0.008;
      let finished = false;

      setMicStatus("listening");
      setMicLevel(10);

      vadTimerRef.current = window.setInterval(() => {
        if (finished || !mountedRef.current) return;
        analyser.getByteTimeDomainData(buf);
        let sumSq = 0;
        for (let i = 0; i < buf.length; i += 1) {
          const v = (buf[i] - 128) / 128;
          sumSq += v * v;
        }
        const rms = Math.sqrt(sumSq / buf.length);
        setMicLevel(Math.min(100, Math.round(rms * 700)));

        if (noiseSamples < 3 && spokenMs === 0) {
          noiseSamples += 1;
          noiseFloor = Math.min(0.024, (noiseFloor * (noiseSamples - 1) + rms) / noiseSamples);
        }

        const speechThreshold = Math.max(0.015, noiseFloor * 1.45);
        if (rms > speechThreshold) {
          spokenMs += 60;
          silenceAfterSpeechMs = 0;
        } else if (spokenMs > 0) {
          silenceAfterSpeechMs += 60;
        }

        if ((spokenMs >= 260 && silenceAfterSpeechMs >= 220) || spokenMs >= 900) {
          finished = true;
          completeFollowAlong(targetSym);
        }
      }, 60);

      stopTimeoutRef.current = window.setTimeout(() => {
        if (finished || !mountedRef.current) return;
        finished = true;
        if (spokenMs >= 120) {
          completeFollowAlong(targetSym);
        } else {
          stopMicFollowAlong();
          setMicStatus("retry");
        }
      }, 3800);
    } catch {
      stopMicFollowAlong();
      setMicStatus("unavailable");
    }
  };

  return (
    <div className="rounded-3xl bg-white/88 border-2 border-white p-4 sm:p-5 space-y-4 shadow-sm">
      {/* Mouth Visual Stage: Teacher Mouth + Optional Self-Mirror */}
      <div className={`grid gap-3 ${mirrorOn ? "grid-cols-2" : "grid-cols-1"}`}>
        <button
          type="button"
          onClick={handlePlaySound}
          title="입모양을 눌러 소리 다시 듣기"
          className={`relative group overflow-hidden rounded-3xl aspect-square w-full ${
            mirrorOn ? "" : "max-w-[248px] mx-auto"
          } border-4 transition-all cursor-pointer bg-sky-50 ${
            isPlayingAudio
              ? "border-sky-400 ring-4 ring-sky-200/80 scale-[1.02] shadow-lg"
              : "border-white shadow-md hover:border-sky-200"
          }`}
        >
          <img
            src={mouthMeta.imageUrl}
            alt={`${phoneme.symbol} 발음 입모양`}
            className="w-full h-full object-cover select-none"
          />

          {/* Top-Left Sound Badge */}
          <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/92 backdrop-blur-xs border border-sky-200 shadow-xs">
            <span className="storybook-font text-xl font-black text-sky-900 leading-none">
              {phoneme.symbol}
            </span>
            <span className="text-xs font-black text-slate-800">{mouthMeta.shortSoundKr}</span>
          </div>

          {/* Top-Right Practiced Checkmark */}
          {practiced && (
            <div className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-success-500 text-white text-[11px] font-black shadow-xs">
              <CheckCircle2 className="w-3.5 h-3.5" />
              완료
            </div>
          )}

          {/* Bottom-Left 2-word Articulation Cue Pill */}
          <div className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-900/80 text-white text-[11px] font-extrabold backdrop-blur-xs">
            {renderCueIcon(mouthMeta.cueKind)}
            <span>{mouthMeta.cueBadgeKr}</span>
          </div>

          {/* Mirror-mode Label */}
          {mirrorOn && (
            <div className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-full bg-white/90 text-[10px] font-black text-sky-900">
              선생님 입모양
            </div>
          )}
        </button>

        {mirrorOn && (
          <div className="relative overflow-hidden rounded-3xl aspect-square w-full border-4 border-cyan-300 bg-slate-900 shadow-md">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              style={{ transform: "scaleX(-1)" }}
              className="w-full h-full object-cover"
            />
            <div className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-cyan-600/85 text-white text-[11px] font-extrabold backdrop-blur-xs">
              <Camera className="w-3 h-3" />
              내 입모양 거울
            </div>
          </div>
        )}
      </div>

      {/* Webcam Fallback Notice (Non-blocking) */}
      {mirrorUnavailableMsg && (
        <div className="text-center">
          <span className="inline-block px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800">
            {mirrorUnavailableMsg}
          </span>
        </div>
      )}

      {/* Audio + Follow-Along Controls */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={handlePlaySound}
          className="px-4 py-2.5 rounded-2xl btn-water-glass text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Volume2 className="w-4 h-4" />
          소리 듣기
        </button>

        {micStatus === "unavailable" ? (
          <button
            type="button"
            onClick={() => completeFollowAlong(phoneme.symbol)}
            className="px-4 py-2.5 rounded-2xl bg-success-500 hover:bg-success-600 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            따라 말했어요!
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void handleToggleMic()}
            className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
              micStatus === "listening"
                ? "bg-danger-500 hover:bg-danger-600 text-white shadow-sm animate-pulse"
                : "bg-success-50 hover:bg-success-100 border-2 border-success-300 text-success-900"
            }`}
          >
            {micStatus === "listening" ? (
              <>
                <Square className="w-3.5 h-3.5" />
                듣고 있어요...
              </>
            ) : (
              <>
                <Mic className="w-4 h-4 text-success-700" />
                따라 말하기
              </>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={() => void handleToggleMirror()}
          className={`px-3.5 py-2.5 rounded-2xl text-xs font-extrabold inline-flex items-center gap-1.5 border transition cursor-pointer ${
            mirrorOn
              ? "bg-cyan-100 border-cyan-400 text-cyan-950"
              : "bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700"
          }`}
        >
          {mirrorOn ? (
            <>
              <CameraOff className="w-3.5 h-3.5" />
              거울 끄기
            </>
          ) : (
            <>
              <Camera className="w-3.5 h-3.5 text-sky-700" />
              내 입모양 거울
            </>
          )}
        </button>
      </div>

      {/* Real-time 7-Bar Mic Waveform / Praise Pill */}
      {micStatus === "listening" && (
        <div className="rounded-2xl bg-danger-50/90 border border-danger-200 px-4 py-2.5 flex items-center justify-center gap-3">
          <div className="flex items-end gap-1 h-7" aria-label="목소리 크기 파형">
            {WAVEFORM_WEIGHTS.map((weight, idx) => {
              const barPct = Math.max(18, Math.min(100, Math.round(micLevel * weight)));
              return (
                <span
                  key={idx}
                  className="w-2 rounded-full bg-danger-500 transition-all duration-75"
                  style={{ height: `${barPct}%` }}
                />
              );
            })}
          </div>
          <span className="text-xs font-black text-danger-800">
            큰 소리로 &ldquo;{mouthMeta.shortSoundKr}&rdquo; 따라해 보세요!
          </span>
        </div>
      )}

      {micStatus === "praised" && (
        <div className="rounded-2xl bg-success-50 border border-success-200 px-3.5 py-2 flex items-center justify-center gap-2.5">
          <img
            src="/assets/popo-3d.jpg"
            alt="포포"
            className="w-7 h-7 rounded-full object-cover border border-success-300 shrink-0"
          />
          <span className="text-xs font-black text-success-900">참 잘 따라했어요!</span>
        </div>
      )}

      {micStatus === "retry" && (
        <div className="text-center">
          <span className="inline-block px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-xs font-bold text-amber-800">
            소리가 작았어요! 한 번 더 크게 말해보세요!
          </span>
        </div>
      )}

      {micStatus === "unavailable" && (
        <div className="text-center">
          <span className="inline-block px-3 py-1 rounded-full bg-slate-100 text-[11px] font-bold text-slate-600">
            마이크가 없어도 위 버튼을 눌러 연습을 완료할 수 있어요.
          </span>
        </div>
      )}

      {/* Compact Example Word Strip */}
      <div className="rounded-2xl bg-sky-50/90 border border-sky-100 p-3 flex items-center justify-between gap-2">
        <div className="text-left min-w-0">
          <div className="text-[10px] font-black text-sky-700">대표 단어</div>
          <div className="storybook-font text-xl font-black text-slate-900 truncate">
            {phoneme.exampleWord}{" "}
            <span className="text-xs font-bold text-slate-600">
              ({phoneme.exampleMeaningKr})
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => speakEnglish(phoneme.exampleWord, 0.78, 1.06)}
          className="px-3.5 py-2 rounded-xl btn-water-glass text-xs font-extrabold inline-flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <Volume2 className="w-3.5 h-3.5" />
          단어 듣기
        </button>
      </div>
    </div>
  );
};
