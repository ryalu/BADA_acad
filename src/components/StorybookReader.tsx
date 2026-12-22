import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Award,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Mic,
  MicOff,
  Square,
  Volume2,
  X
} from "lucide-react";
import type { Book, StudentUser } from "../types";
import { BookCover } from "./BookCover";
import { useBookIllustrations } from "./reader/useBookIllustrations";
import { StorybookMiniQuiz } from "./reader/StorybookMiniQuiz";
import { isPhonicsDecodableBookId } from "../data/phonicsKindergarten";
import {
  getBookSentences,
  getSentenceChunksForWeek2,
  getSentenceKoreanMeaning,
  lookupWordMeaning,
  splitBookIntoContextPages
} from "../utils/bookHelpers";
import {
  playPageFlipSound,
  playSoftTone,
  playSpeakTurnCue,
  speakEnglish,
  stopAllSpeech
} from "../utils/speech";
import {
  createClassroomAudioRecorder,
  type ClassroomAudioRecorder
} from "../utils/audioRecorder";

interface StorybookReaderProps {
  book: Book;
  weekNum: 1 | 2 | 3 | 4;
  userId?: string;
  student?: StudentUser | null;
  weekProgress?: number;
  onRecordRepeatComplete?: (payload: {
    repeatNum: number;
    nextProgress: number;
    weakWords: string[];
    feedbackTip: string;
    updatedUser?: StudentUser;
  }) => void;
  onBackHome?: () => void;
  onGoToFlashcards: () => void;
  onOpenPhonicsTest?: () => void;
}

type VoiceStatus = "idle" | "playing" | "listening" | "matched" | "retry" | "unsupported";

const SHORT_FUNCTION_WORDS = new Set([
  "a",
  "an",
  "the",
  "i",
  "in",
  "on",
  "at",
  "to",
  "of",
  "is",
  "it",
  "by",
  "or",
  "as",
  "be",
  "do",
  "go",
  "he",
  "me",
  "my",
  "no",
  "so",
  "up",
  "us",
  "we"
]);

function normalizeSpeech(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9'\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function doesSpeechMatch(transcript: string, target: string, weekNum: 1 | 2 | 3 | 4): boolean {
  const spokenNorm = normalizeSpeech(transcript);
  const targetNorm = normalizeSpeech(target);
  if (!spokenNorm || !targetNorm) return false;

  const spokenWords = spokenNorm.split(" ").filter(Boolean);
  const targetWords = targetNorm.split(" ").filter(Boolean);
  if (spokenWords.length === 0) return false;

  const fuzzyWordMatch = (sw: string, tw: string): boolean => {
    if (sw === tw || sw.includes(tw) || tw.includes(sw)) return true;
    if (tw.length >= 2 && sw.length >= 2) {
      if (sw[0] === tw[0] || sw[sw.length - 1] === tw[tw.length - 1]) {
        for (let i = 0; i <= tw.length - 2; i += 1) {
          if (sw.includes(tw.slice(i, i + 2))) return true;
        }
      }
    }
    return false;
  };

  if (weekNum === 1 || targetWords.length === 1) {
    const tWord = targetWords[0] || targetNorm;
    if (SHORT_FUNCTION_WORDS.has(tWord) || tWord.length <= 3) {
      return spokenWords.length > 0;
    }
    if (tWord.length <= 5 && spokenWords.length > 0) return true;
    if (spokenNorm.includes(tWord)) return true;
    return spokenWords.some((w) => fuzzyWordMatch(w, tWord));
  }

  let matchedCount = 0;
  for (const tw of targetWords) {
    if (spokenWords.some((sw) => fuzzyWordMatch(sw, tw))) {
      matchedCount += 1;
    }
  }

  const required = targetWords.length <= 3 ? 1 : Math.max(1, Math.ceil(targetWords.length * 0.25));
  return matchedCount >= required;
}

export const StorybookReader: React.FC<StorybookReaderProps> = ({
  book,
  weekNum,
  userId,
  student,
  weekProgress = 0,
  onRecordRepeatComplete,
  onBackHome,
  onGoToFlashcards: _onGoToFlashcards,
  onOpenPhonicsTest
}) => {
  const sentences = useMemo(() => getBookSentences(book), [book]);
  const spreads = useMemo(() => splitBookIntoContextPages(book), [book]);

  const [isCoverOpen, setIsCoverOpen] = useState(false);
  const [pageIdx, setPageIdx] = useState(0);
  const [flipLeaf, setFlipLeaf] = useState<{ dir: "next" | "prev"; key: number } | null>(null);
  const [sentenceIdx, setSentenceIdx] = useState(0);
  const [wordIdx, setWordIdx] = useState(0);
  const [chunkIdx, setChunkIdx] = useState(0);
  const [completedSentences, setCompletedSentences] = useState<Set<number>>(new Set());
  const [pinnedWordKey, setPinnedWordKey] = useState<string | null>(null);
  const [hoveredWordInfo, setHoveredWordInfo] = useState<{
    word: string;
    kr: string;
    phonetic: string;
    nextWord?: string;
  } | null>(null);

  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus>("idle");
  const [recognizedText, setRecognizedText] = useState("");
  const [isAutoLoop, setIsAutoLoop] = useState(false);
  const [isFullPlaying, setIsFullPlaying] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [isBookFinished, setIsBookFinished] = useState(false);
  const [showMiniQuiz, setShowMiniQuiz] = useState(false);
  const [hasListenedFullOnce, setHasListenedFullOnce] = useState(false);
  const [showCoverModal, setShowCoverModal] = useState(false);
  const [submittingRepeat, setSubmittingRepeat] = useState(false);
  const [repeatSubmittedMsg, setRepeatSubmittedMsg] = useState<string | null>(null);
  const [aiCoachingTip, setAiCoachingTip] = useState<{
    pronunciation: string;
    intonation: string;
    weakWords: string[];
  } | null>(null);

  const completedRepeats = Math.min(5, Math.floor((weekProgress || 0) / 20));
  const autoSubmittedRef = useRef(false);

  const recognitionRef = useRef<any>(null);
  const autoLoopRef = useRef(false);
  const fullPlayRef = useRef(false);
  const fullPlayTimerRef = useRef<number | null>(null);
  const pageIdxRef = useRef(pageIdx);
  pageIdxRef.current = pageIdx;
  const advanceTimeoutRef = useRef<number | null>(null);
  const flipTimerRef = useRef<number | null>(null);
  const vadTimerRef = useRef<number | null>(null);
  const recorderCtrlRef = useRef<ClassroomAudioRecorder | null>(null);
  const recResumeTimerRef = useRef<number | null>(null);
  const recPauseTimerRef = useRef<number | null>(null);
  const sessionTranscriptRef = useRef<string[]>([]);

  const ensureRecorderCtrl = useCallback((): ClassroomAudioRecorder => {
    if (!recorderCtrlRef.current) {
      recorderCtrlRef.current = createClassroomAudioRecorder();
    }
    return recorderCtrlRef.current;
  }, []);

  const clearRecorderTimers = useCallback(() => {
    if (recResumeTimerRef.current !== null) {
      window.clearTimeout(recResumeTimerRef.current);
      recResumeTimerRef.current = null;
    }
    if (recPauseTimerRef.current !== null) {
      window.clearTimeout(recPauseTimerRef.current);
      recPauseTimerRef.current = null;
    }
  }, []);

  const startAudioCapture = useCallback(
    async (options?: { startPaused?: boolean }): Promise<boolean> => {
      return await ensureRecorderCtrl().start(options);
    },
    [ensureRecorderCtrl]
  );

  const stopAudioCaptureAndGetDataUrl = useCallback(async (): Promise<string> => {
    clearRecorderTimers();
    const ctrl = recorderCtrlRef.current;
    if (!ctrl) return "";
    return await ctrl.stopAndGetTrimmedDataUrl();
  }, [clearRecorderTimers]);

  const triggerBookFlip = useCallback((dir: "next" | "prev") => {
    if (flipTimerRef.current !== null) {
      window.clearTimeout(flipTimerRef.current);
    }
    playPageFlipSound();
    setFlipLeaf({ dir, key: Date.now() });
    flipTimerRef.current = window.setTimeout(() => {
      setFlipLeaf(null);
      flipTimerRef.current = null;
    }, 560);
  }, []);

  const stopVoiceSession = useCallback(() => {
    autoLoopRef.current = false;
    setIsAutoLoop(false);
    fullPlayRef.current = false;
    setIsFullPlaying(false);
    if (fullPlayTimerRef.current !== null) {
      window.clearTimeout(fullPlayTimerRef.current);
      fullPlayTimerRef.current = null;
    }
    if (vadTimerRef.current !== null) {
      window.clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }
    if (advanceTimeoutRef.current !== null) {
      window.clearTimeout(advanceTimeoutRef.current);
      advanceTimeoutRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // ignore abort errors
      }
      recognitionRef.current = null;
    }
    clearRecorderTimers();
    recorderCtrlRef.current?.pause();
    stopAllSpeech();
    setMicLevel(0);
    setVoiceStatus("idle");
    setRecognizedText("");
  }, [clearRecorderTimers]);

  // Reset reading indices when book or week changes
  useEffect(() => {
    stopVoiceSession();
    setPageIdx(0);
    setFlipLeaf(null);
    setSentenceIdx(0);
    setWordIdx(0);
    setChunkIdx(0);
    setCompletedSentences(new Set());
    setIsBookFinished(false);
    setShowMiniQuiz(false);
    setHasListenedFullOnce(false);
    autoSubmittedRef.current = false;
    setPinnedWordKey(null);
    setHoveredWordInfo(null);
  }, [book.id, weekNum, stopVoiceSession]);

  useEffect(() => {
    return () => {
      stopVoiceSession();
      clearRecorderTimers();
      recorderCtrlRef.current?.dispose();
      recorderCtrlRef.current = null;
      if (flipTimerRef.current !== null) {
        window.clearTimeout(flipTimerRef.current);
      }
    };
  }, [stopVoiceSession, clearRecorderTimers]);

  const pageIllustrations = useBookIllustrations(book);
  const currentSpread = spreads[pageIdx] || spreads[0] || { pageIndex: 0, sentences: [] };
  const currentIllustration =
    pageIllustrations.find((p) => Number(p.page_index) === pageIdx) ||
    pageIllustrations[pageIdx];
  const illustrationImageUrl = currentIllustration?.image_url || "";
  const activeSent = sentences[sentenceIdx] || "";
  const activeWords = useMemo(() => activeSent.split(/\s+/).filter(Boolean), [activeSent]);
  const activeChunks = useMemo(() => getSentenceChunksForWeek2(activeSent, book), [activeSent, book]);

  const safeWordIdx = Math.min(wordIdx, Math.max(0, activeWords.length - 1));
  const safeChunkIdx = Math.min(chunkIdx, Math.max(0, activeChunks.length - 1));
  const activeWordRaw = activeWords[safeWordIdx] || "";
  const cleanActiveWord = activeWordRaw.replace(/[^a-zA-Z0-9'-]/g, "") || activeWordRaw;
  const activeWordInfo = lookupWordMeaning(activeWordRaw, book);
  const activeChunk = activeChunks[safeChunkIdx] || activeChunks[0];

  const isAtFinalStep =
    sentences.length > 0 &&
    sentenceIdx >= sentences.length - 1 &&
    (weekNum === 1
      ? safeWordIdx >= Math.max(0, activeWords.length - 1)
      : weekNum === 2
        ? safeChunkIdx >= Math.max(0, activeChunks.length - 1)
        : true);

  const allDone =
    isBookFinished ||
    isAtFinalStep ||
    (sentences.length > 0 && completedSentences.size >= sentences.length);

  const syncPageToSentence = useCallback(
    (nextSentIdx: number) => {
      const targetSpreadIdx = spreads.findIndex((sp) =>
        sp.sentences.some((s) => s.sentenceIndex === nextSentIdx)
      );
      if (targetSpreadIdx >= 0 && targetSpreadIdx !== pageIdx) {
        triggerBookFlip(targetSpreadIdx > pageIdx ? "next" : "prev");
        setPageIdx(targetSpreadIdx);
      }
    },
    [spreads, pageIdx, triggerBookFlip]
  );

  // Compute the next reading step without relying on stale closures
  const advanceStep = useCallback(
    (
      curSentIdx: number,
      curWordIdx: number,
      curChunkIdx: number
    ): {
      finishedAll: boolean;
      nextSentIdx: number;
      nextWordIdx: number;
      nextChunkIdx: number;
      nextSpeechText: string;
      nextSpeechRate: number;
      nextContextWord?: string;
    } => {
      const curSent = sentences[curSentIdx] || "";
      const words = curSent.split(/\s+/).filter(Boolean);
      const chunks = getSentenceChunksForWeek2(curSent, book);

      if (weekNum === 1) {
        if (curWordIdx < words.length - 1) {
          const nw = curWordIdx + 1;
          setWordIdx(nw);
          const raw = words[nw] || "";
          const clean = raw.replace(/[^a-zA-Z0-9'-]/g, "") || raw;
          return {
            finishedAll: false,
            nextSentIdx: curSentIdx,
            nextWordIdx: nw,
            nextChunkIdx: curChunkIdx,
            nextSpeechText: clean,
            nextSpeechRate: 0.72,
            nextContextWord: words[nw + 1] || ""
          };
        }

        setCompletedSentences((prev) => {
          const next = new Set(prev);
          for (let i = 0; i <= curSentIdx; i += 1) next.add(i);
          return next;
        });

        if (curSentIdx < sentences.length - 1) {
          const ns = curSentIdx + 1;
          setSentenceIdx(ns);
          setWordIdx(0);
          syncPageToSentence(ns);
          const nWords = (sentences[ns] || "").split(/\s+/).filter(Boolean);
          const firstClean = (nWords[0] || "").replace(/[^a-zA-Z0-9'-]/g, "") || nWords[0] || "";
          return {
            finishedAll: false,
            nextSentIdx: ns,
            nextWordIdx: 0,
            nextChunkIdx: 0,
            nextSpeechText: firstClean,
            nextSpeechRate: 0.72,
            nextContextWord: nWords[1] || ""
          };
        }

        setIsBookFinished(true);
        return {
          finishedAll: true,
          nextSentIdx: curSentIdx,
          nextWordIdx: curWordIdx,
          nextChunkIdx: curChunkIdx,
          nextSpeechText: "",
          nextSpeechRate: 0.72
        };
      }

      if (weekNum === 2) {
        if (curChunkIdx < chunks.length - 1) {
          const nc = curChunkIdx + 1;
          setChunkIdx(nc);
          return {
            finishedAll: false,
            nextSentIdx: curSentIdx,
            nextWordIdx: curWordIdx,
            nextChunkIdx: nc,
            nextSpeechText: chunks[nc]?.text || "",
            nextSpeechRate: 0.76
          };
        }

        setCompletedSentences((prev) => {
          const next = new Set(prev);
          for (let i = 0; i <= curSentIdx; i += 1) next.add(i);
          return next;
        });

        if (curSentIdx < sentences.length - 1) {
          const ns = curSentIdx + 1;
          setSentenceIdx(ns);
          setChunkIdx(0);
          syncPageToSentence(ns);
          const nChunks = getSentenceChunksForWeek2(sentences[ns] || "", book);
          return {
            finishedAll: false,
            nextSentIdx: ns,
            nextWordIdx: 0,
            nextChunkIdx: 0,
            nextSpeechText: nChunks[0]?.text || sentences[ns] || "",
            nextSpeechRate: 0.76
          };
        }

        setIsBookFinished(true);
        return {
          finishedAll: true,
          nextSentIdx: curSentIdx,
          nextWordIdx: curWordIdx,
          nextChunkIdx: curChunkIdx,
          nextSpeechText: "",
          nextSpeechRate: 0.76
        };
      }

      // Week 3 & 4: sentence by sentence
      setCompletedSentences((prev) => {
        const next = new Set(prev);
        for (let i = 0; i <= curSentIdx; i += 1) next.add(i);
        return next;
      });

      if (curSentIdx < sentences.length - 1) {
        const ns = curSentIdx + 1;
        setSentenceIdx(ns);
        syncPageToSentence(ns);
        return {
          finishedAll: false,
          nextSentIdx: ns,
          nextWordIdx: 0,
          nextChunkIdx: 0,
          nextSpeechText: sentences[ns] || "",
          nextSpeechRate: weekNum === 4 ? 0.94 : 0.88
        };
      }

      setIsBookFinished(true);
      return {
        finishedAll: true,
        nextSentIdx: curSentIdx,
        nextWordIdx: curWordIdx,
        nextChunkIdx: curChunkIdx,
        nextSpeechText: "",
        nextSpeechRate: weekNum === 4 ? 0.94 : 0.88
      };
    },
    [sentences, book, weekNum, syncPageToSentence]
  );

  const runVoiceStep = useCallback(
    (
      targetText: string,
      rate: number,
      contextNextWord: string | undefined,
      curS: number,
      curW: number,
      curC: number
    ) => {
      if (!targetText) {
        stopVoiceSession();
        return;
      }

      const SpeechRecognitionCtor =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

      clearRecorderTimers();
      recorderCtrlRef.current?.pause();
      setVoiceStatus("playing");
      setRecognizedText("");

      speakEnglish(
        targetText,
        rate,
        1.04,
        () => {
          if (!autoLoopRef.current) return;

          if (vadTimerRef.current !== null) {
            window.clearInterval(vadTimerRef.current);
            vadTimerRef.current = null;
          }

          let matched = false;
          let latestDisplay = "";
          let spokenMs = 0;
          let silenceAfterSpeechMs = 0;
          let noiseFloor = 0.015;
          let noiseSamples = 0;
          let retryCount = 0;

          const completeStepMatch = (spokenLabel: string) => {
            if (matched || !autoLoopRef.current) return;
            matched = true;
            if (vadTimerRef.current !== null) {
              window.clearInterval(vadTimerRef.current);
              vadTimerRef.current = null;
            }
            if (recognitionRef.current) {
              try {
                recognitionRef.current.stop();
              } catch {
                // ignore stop errors
              }
            }
            const recordedWord = (spokenLabel || targetText).trim();
            if (recordedWord) {
              sessionTranscriptRef.current.push(recordedWord);
            }
            clearRecorderTimers();
            recPauseTimerRef.current = window.setTimeout(() => {
              recorderCtrlRef.current?.pause();
              recPauseTimerRef.current = null;
            }, 120);
            setMicLevel(0);
            setVoiceStatus("matched");
            playSoftTone(780, 0.14);

            advanceTimeoutRef.current = window.setTimeout(() => {
              if (!autoLoopRef.current) return;
              const next = advanceStep(curS, curW, curC);
              if (next.finishedAll) {
                setIsBookFinished(true);
                stopVoiceSession();
                playSoftTone(880, 0.25);
                return;
              }
              runVoiceStep(
                next.nextSpeechText,
                next.nextSpeechRate,
                next.nextContextWord,
                next.nextSentIdx,
                next.nextWordIdx,
                next.nextChunkIdx
              );
            }, 850);
          };

          const activeAnalyser = recorderCtrlRef.current?.getAnalyser() || null;
          const hasAnalyser = Boolean(activeAnalyser);
          if (!SpeechRecognitionCtor && !hasAnalyser) {
            setVoiceStatus("unsupported");
            autoLoopRef.current = false;
            setIsAutoLoop(false);
            return;
          }

          setVoiceStatus("listening");
          setRecognizedText("");
          playSpeakTurnCue();

          // Wait 220ms for TTS echo & turn chime to decay before capturing student's voice
          clearRecorderTimers();
          recResumeTimerRef.current = window.setTimeout(() => {
            if (!autoLoopRef.current || matched) return;
            recorderCtrlRef.current?.resume();
            recResumeTimerRef.current = null;

          // Real-time Web Audio VAD (separate amplified VAD branch, never recorded)
          if (activeAnalyser) {
            const analyser = activeAnalyser;
            const buf = new Uint8Array(analyser.fftSize);
            vadTimerRef.current = window.setInterval(() => {
              if (matched || !autoLoopRef.current) return;
              analyser.getByteTimeDomainData(buf);
              let sumSq = 0;
              for (let i = 0; i < buf.length; i += 1) {
                const v = (buf[i] - 128) / 128;
                sumSq += v * v;
              }
              const rms = Math.sqrt(sumSq / buf.length);
              setMicLevel(Math.min(100, Math.round(rms * 650)));

              if (noiseSamples < 3 && spokenMs === 0) {
                noiseSamples += 1;
                noiseFloor = Math.min(0.025, (noiseFloor * (noiseSamples - 1) + rms) / noiseSamples);
              }

              const speechThreshold = Math.max(0.012, noiseFloor * 1.45);
              if (rms > speechThreshold) {
                spokenMs += 70;
                silenceAfterSpeechMs = 0;
              } else if (spokenMs > 0) {
                silenceAfterSpeechMs += 70;
              }

              const minSpeechMs = weekNum === 1 ? 280 : 480;
              const maxSpeechMs = weekNum === 1 ? 700 : 1200;
              if (
                (spokenMs >= minSpeechMs && silenceAfterSpeechMs >= 350) ||
                spokenMs >= maxSpeechMs
              ) {
                completeStepMatch(latestDisplay || targetText);
              }
            }, 70);
          }

          if (SpeechRecognitionCtor) {
            const startRec = () => {
              if (matched || !autoLoopRef.current) return;
              try {
                const recognition = new SpeechRecognitionCtor();
                recognitionRef.current = recognition;
                recognition.lang = "en-US";
                recognition.interimResults = true;
                recognition.maxAlternatives = 3;
                recognition.continuous = false;

                recognition.onresult = (event: any) => {
                  if (matched || !autoLoopRef.current) return;

                  let combined = "";
                  for (let i = event.resultIndex; i < event.results.length; i += 1) {
                    for (let j = 0; j < event.results[i].length; j += 1) {
                      combined += " " + (event.results[i][j]?.transcript || "");
                    }
                  }

                  const latest = (event.results[event.results.length - 1]?.[0]?.transcript || "").trim();
                  if (latest) {
                    latestDisplay = latest;
                    setRecognizedText(latest);
                  }

                  if (
                    doesSpeechMatch(combined, targetText, weekNum) ||
                    (spokenMs >= 210 && latest.length > 0)
                  ) {
                    completeStepMatch(latest || targetText);
                  }
                };

                recognition.onerror = (err: any) => {
                  if (matched || !autoLoopRef.current) return;
                  if (err?.error === "not-allowed" || err?.error === "service-not-allowed") {
                    if (!recorderCtrlRef.current?.getAnalyser()) {
                      setVoiceStatus("unsupported");
                      autoLoopRef.current = false;
                      setIsAutoLoop(false);
                    }
                    return;
                  }
                  if (spokenMs >= 210) {
                    completeStepMatch(latestDisplay || targetText);
                    return;
                  }
                  if (retryCount < 2) {
                    retryCount += 1;
                    window.setTimeout(startRec, 180);
                  } else {
                    setVoiceStatus("retry");
                  }
                };

                recognition.onend = () => {
                  if (matched || !autoLoopRef.current) return;
                  if (spokenMs >= 210) {
                    completeStepMatch(latestDisplay || targetText);
                    return;
                  }
                  if (retryCount < 2) {
                    retryCount += 1;
                    window.setTimeout(startRec, 180);
                  } else {
                    setVoiceStatus((prev) => (prev === "unsupported" ? prev : "retry"));
                  }
                };

                recognition.start();
              } catch {
                if (!recorderCtrlRef.current?.getAnalyser()) {
                  setVoiceStatus("unsupported");
                  autoLoopRef.current = false;
                  setIsAutoLoop(false);
                }
              }
            };
            startRec();
          }
          }, 220);
        },
        contextNextWord
      );
    },
    [weekNum, advanceStep, stopVoiceSession, clearRecorderTimers]
  );

  const handleToggleVoicePractice = async () => {
    if (isAutoLoop) {
      stopVoiceSession();
      return;
    }

    if (fullPlayRef.current) {
      fullPlayRef.current = false;
      setIsFullPlaying(false);
      if (fullPlayTimerRef.current !== null) {
        window.clearTimeout(fullPlayTimerRef.current);
        fullPlayTimerRef.current = null;
      }
    }

    setRepeatSubmittedMsg(null);
    sessionTranscriptRef.current = [];
    // Prepare recorder in paused state; it resumes strictly during the student's turn.
    await startAudioCapture({ startPaused: true });
    autoLoopRef.current = true;
    setIsAutoLoop(true);

    if (weekNum === 1) {
      runVoiceStep(
        cleanActiveWord,
        0.72,
        activeWords[safeWordIdx + 1] || "",
        sentenceIdx,
        safeWordIdx,
        safeChunkIdx
      );
    } else if (weekNum === 2 && activeChunk) {
      runVoiceStep(activeChunk.text, 0.76, undefined, sentenceIdx, safeWordIdx, safeChunkIdx);
    } else if (activeSent) {
      runVoiceStep(
        activeSent,
        weekNum === 4 ? 0.94 : 0.88,
        undefined,
        sentenceIdx,
        safeWordIdx,
        safeChunkIdx
      );
    }
  };

  const handleSubmitRepeatToTeacher = async () => {
    if (submittingRepeat) return;
    setSubmittingRepeat(true);
    stopVoiceSession();

    const transcript = sessionTranscriptRef.current.join(" ").trim();
    const audioDataUrl = await stopAudioCaptureAndGetDataUrl();

    let alreadyCreditedToday = false;
    let nextProgress = weekProgress;
    let nextRepeat = completedRepeats;
    let updatedUser: StudentUser | undefined;
    let weakWords: string[] = [];
    let pronunciationTip = "오늘 하루도 정말 잘 읽었어요! 다음 회차도 차근차근 도전해 보아요.";
    let intonationTip = "문장 끝에 리듬을 실어 자연스럽게 읽어 보아요.";
    let recordingSaved = false;

    try {
      if (userId) {
        const progRes = await fetch("/api/users/progress", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId,
            week: weekNum,
            enforceDailyLimit: true
          })
        });
        if (progRes.ok) {
          const progData = await progRes.json();
          alreadyCreditedToday = Boolean(progData.alreadyCreditedToday);
          if (typeof progData.progress === "number") {
            nextProgress = progData.progress;
          }
          if (progData.user) {
            updatedUser = progData.user;
          }
        }
        nextRepeat = Math.min(5, Math.max(1, Math.round((nextProgress || 0) / 20)));

        const recRes = await fetch("/api/recordings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId,
            bookId: book.id,
            weekNum,
            repeatNum: nextRepeat,
            transcript: transcript || "(원서 따라 읽기 완료)",
            audioDataUrl,
            expectedText: book.full_text,
            level: book.level
          })
        });
        if (recRes.ok) {
          recordingSaved = true;
          const recData = await recRes.json();
          const fb = recData?.recording?.ai_feedback;
          if (fb) {
            weakWords = Array.isArray(fb.weak_words) ? fb.weak_words : [];
            pronunciationTip = fb.pronunciation_tip_kr || pronunciationTip;
            intonationTip = fb.intonation_tip_kr || intonationTip;
          }
        }
      }

      setAiCoachingTip({ pronunciation: pronunciationTip, intonation: intonationTip, weakWords });
      setRepeatSubmittedMsg(
        alreadyCreditedToday
          ? `오늘 ${weekNum}주차 학습(${completedRepeats}/5회)은 이미 기록되었어요! 내일 다시 참여하면 다음 회차가 열립니다.`
          : recordingSaved
            ? audioDataUrl
              ? `오늘 ${nextRepeat}/5회차 완료! 녹음 파일과 학습 기록이 선생님께 전송되었어요.`
              : `오늘 ${nextRepeat}/5회차 완료! 학습 기록이 선생님께 전송되었어요. (음성 녹음은 마이크 권한 허용 시 함께 저장됩니다)`
            : nextRepeat >= 5
              ? `${weekNum}주차 5회 반복 완주! 진주 5개를 모두 모았어요!`
              : `오늘 ${nextRepeat}회차 읽기 완료! 진주 ${nextRepeat}/5개를 모았어요.`
      );
      playSoftTone(880, 0.22);

      if (onRecordRepeatComplete) {
        onRecordRepeatComplete({
          repeatNum: nextRepeat,
          nextProgress,
          weakWords,
          feedbackTip: pronunciationTip,
          updatedUser
        });
      }
    } finally {
      setSubmittingRepeat(false);
    }
  };

  const handleManualNext = () => {
    const wasAutoLoop = isAutoLoop;
    stopVoiceSession();
    playSoftTone(720, 0.12);

    const currentUnit =
      weekNum === 1 ? cleanActiveWord : weekNum === 2 && activeChunk ? activeChunk.text : activeSent;
    if (currentUnit) {
      sessionTranscriptRef.current.push(currentUnit);
    }

    if (isAtFinalStep) {
      setIsBookFinished(true);
      setCompletedSentences(() => {
        const next = new Set<number>();
        for (let i = 0; i < sentences.length; i += 1) next.add(i);
        return next;
      });
      if (!submittingRepeat && !repeatSubmittedMsg) {
        void handleSubmitRepeatToTeacher();
      }
      return;
    }

    const next = advanceStep(sentenceIdx, safeWordIdx, safeChunkIdx);
    if (next.finishedAll) {
      setIsBookFinished(true);
      if (!submittingRepeat && !repeatSubmittedMsg) {
        void handleSubmitRepeatToTeacher();
      }
      return;
    }

    if (wasAutoLoop && next.nextSpeechText) {
      autoLoopRef.current = true;
      setIsAutoLoop(true);
      runVoiceStep(
        next.nextSpeechText,
        next.nextSpeechRate,
        next.nextContextWord,
        next.nextSentIdx,
        next.nextWordIdx,
        next.nextChunkIdx
      );
      return;
    }

    if (next.nextSpeechText) {
      speakEnglish(next.nextSpeechText, next.nextSpeechRate, 1.04, null, next.nextContextWord || "");
    }
  };

  const handleListenCurrent = () => {
    stopVoiceSession();
    if (weekNum === 1) {
      speakEnglish(cleanActiveWord, 0.72, 1.04, null, activeWords[safeWordIdx + 1] || "");
    } else if (weekNum === 2 && activeChunk) {
      speakEnglish(activeChunk.text, 0.76, 1.04);
    } else if (activeSent) {
      speakEnglish(activeSent, weekNum === 4 ? 0.94 : 0.88, 1.04);
    }
  };

  const handleToggleFullPlay = useCallback(() => {
    if (fullPlayRef.current) {
      stopVoiceSession();
      return;
    }

    stopVoiceSession();
    const queue: Array<{ spreadIdx: number; sentenceIndex: number; text: string }> = [];
    spreads.forEach((sp, spIdx) => {
      sp.sentences.forEach((s) => {
        const clean = String(s.en || "").trim();
        if (clean) {
          queue.push({ spreadIdx: spIdx, sentenceIndex: s.sentenceIndex, text: clean });
        }
      });
    });
    if (queue.length === 0) return;

    setHasListenedFullOnce(true);
    fullPlayRef.current = true;
    setIsFullPlaying(true);

    const playQueueAt = (qIdx: number) => {
      if (!fullPlayRef.current) return;
      if (qIdx >= queue.length) {
        fullPlayRef.current = false;
        setIsFullPlaying(false);
        return;
      }

      const item = queue[qIdx];
      const spoken = /[.!?]["'”’)\]]?$/.test(item.text) ? item.text : `${item.text}.`;

      const startNarration = () => {
        if (!fullPlayRef.current) return;
        setSentenceIdx(item.sentenceIndex);
        setWordIdx(0);
        setChunkIdx(0);
        speakEnglish(spoken, weekNum <= 2 ? 0.78 : 0.9, 1.04, () => {
          if (!fullPlayRef.current) return;
          const nextItem = queue[qIdx + 1];
          const pauseMs = !nextItem
            ? 150
            : nextItem.spreadIdx !== item.spreadIdx
              ? 420
              : 240;
          fullPlayTimerRef.current = window.setTimeout(() => {
            playQueueAt(qIdx + 1);
          }, pauseMs);
        });
      };

      if (item.spreadIdx !== pageIdxRef.current) {
        triggerBookFlip(item.spreadIdx > pageIdxRef.current ? "next" : "prev");
        setPageIdx(item.spreadIdx);
        pageIdxRef.current = item.spreadIdx;
        setSentenceIdx(item.sentenceIndex);
        setWordIdx(0);
        setChunkIdx(0);
        fullPlayTimerRef.current = window.setTimeout(startNarration, 380);
      } else {
        startNarration();
      }
    };

    playQueueAt(0);
  }, [spreads, weekNum, stopVoiceSession, triggerBookFlip]);

  const handleTurnPage = (dir: -1 | 1) => {
    stopVoiceSession();
    if (dir === -1 && pageIdx === 0) {
      playPageFlipSound();
      setIsCoverOpen(false);
      return;
    }
    if (dir > 0 && currentSpread?.sentences?.length) {
      setCompletedSentences((prev) => {
        const next = new Set(prev);
        currentSpread.sentences.forEach((s) => next.add(s.sentenceIndex));
        return next;
      });
    }
    const nextP = Math.min(spreads.length - 1, Math.max(0, pageIdx + dir));
    if (nextP === pageIdx) return;
    triggerBookFlip(dir > 0 ? "next" : "prev");
    setPageIdx(nextP);
    const firstSentOnPage = spreads[nextP]?.sentences[0];
    if (firstSentOnPage) {
      setSentenceIdx(firstSentOnPage.sentenceIndex);
      setWordIdx(0);
      setChunkIdx(0);
    }
  };

  const weekGuidance =
    weekNum === 1
      ? "한 단어씩 천천히 듣고 따라 말해봐요."
      : weekNum === 2
        ? "의미를 생각하며 따라 말해봐요."
        : weekNum === 3
          ? "이야기 줄거리를 생각하며 한 문장씩 따라 읽어봐요."
          : "전체 이야기를 자신있게 말해봐요.";

  const focusDisplay = hoveredWordInfo
    ? hoveredWordInfo
    : weekNum === 2 && activeChunk
      ? {
        word: activeChunk.text,
        kr: activeChunk.meaning_kr,
        phonetic: `구 ${safeChunkIdx + 1}/${activeChunks.length}`
      }
      : {
        word: activeWordInfo.word,
        kr: activeWordInfo.hasMeaning ? activeWordInfo.kr : "",
        phonetic: activeWordInfo.hasMeaning ? activeWordInfo.phonetic : "",
        nextWord: activeWords[safeWordIdx + 1] || ""
      };

  // Auto-save recording & progress ONCE as soon as the child finishes the book
  useEffect(() => {
    if (isBookFinished && !autoSubmittedRef.current && !submittingRepeat) {
      autoSubmittedRef.current = true;
      void handleSubmitRepeatToTeacher();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isBookFinished]);

  const handleRestartBook = () => {
    stopVoiceSession();
    setPageIdx(0);
    setSentenceIdx(0);
    setWordIdx(0);
    setChunkIdx(0);
    setCompletedSentences(new Set());
    setIsBookFinished(false);
    setShowMiniQuiz(false);
    setRepeatSubmittedMsg(null);
    setAiCoachingTip(null);
    autoSubmittedRef.current = false;
    sessionTranscriptRef.current = [];
  };

  const activeSentenceKr = useMemo(() => {
    if (!activeSent) return "";
    return getSentenceKoreanMeaning(book, activeSent, sentenceIdx);
  }, [book, activeSent, sentenceIdx]);

  const activeTurnDisplay = useMemo(() => {
    if (hoveredWordInfo) {
      return {
        en: hoveredWordInfo.word,
        kr: hoveredWordInfo.kr,
        subKr: weekNum === 1 ? activeSentenceKr : ""
      };
    }
    if (weekNum === 1) {
      return {
        en: activeWordInfo.word || cleanActiveWord,
        kr: activeWordInfo.hasMeaning ? activeWordInfo.kr : "",
        subKr: activeSentenceKr
      };
    }
    if (weekNum === 2 && activeChunk) {
      return {
        en: activeChunk.text,
        kr: activeChunk.meaning_kr,
        subKr: activeSentenceKr
      };
    }
    return {
      en: activeSent,
      kr: activeSentenceKr,
      subKr: ""
    };
  }, [hoveredWordInfo, weekNum, activeWordInfo, cleanActiveWord, activeChunk, activeSent, activeSentenceKr]);

  const bookLevelNum = useMemo(() => {
    const clean = String(book.level || "").trim();
    if (/pre/i.test(clean)) return 0;
    const m = /(\d+)/.exec(clean);
    return m ? Number(m[1]) : 2;
  }, [book.level]);

  if (showMiniQuiz) {
    return (
      <div className="py-4 md:py-6 px-2 min-h-[calc(100vh-40px)] flex flex-col justify-center">
        <StorybookMiniQuiz
          book={book}
          weekNum={weekNum}
          student={student}
          userId={userId}
          onFinishToMap={() => {
            if (onBackHome) onBackHome();
            else handleRestartBook();
          }}
          onOpenPhonicsTest={
            onOpenPhonicsTest && isPhonicsDecodableBookId(book.id)
              ? onOpenPhonicsTest
              : undefined
          }
        />
      </div>
    );
  }

  if (!isCoverOpen) {
    return (
      <div className="relative flex flex-col items-center justify-center gap-6 h-[calc(100vh-16px)] min-h-[560px]">
        {onBackHome && (
          <button
            type="button"
            onClick={onBackHome}
            className="absolute top-2 left-2 inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/85 hover:bg-white border border-[#e5dcc9] text-xs font-bold text-slate-700 shadow-xs transition"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            탐험 맵
          </button>
        )}
        <div className="w-full max-w-sm space-y-5 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#f4efe5] border border-[#e5dcc9] text-xs font-bold text-amber-900">
            {weekNum}주차 원서 읽기 · 반복 {completedRepeats}/5
          </div>

          <BookCover
            book={book}
            size="lg"
            onClick={() => {
              playPageFlipSound();
              setIsCoverOpen(true);
            }}
            className="shadow-[0_24px_48px_-14px_rgba(30,41,59,0.28)]"
          />

          <p className="text-xs text-slate-600">{weekGuidance}</p>

          <button
            type="button"
            onClick={() => {
              playPageFlipSound();
              setIsCoverOpen(true);
            }}
            className="w-full py-3.5 px-6 rounded-full btn-water-glass font-bold text-sm inline-flex items-center justify-center gap-2"
          >
            책 펼치기 (1쪽 시작)
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  const isChapterBook = bookLevelNum >= 3;
  const isNovelOrnament = bookLevelNum >= 7;
  const hasArtOnPage = Boolean(illustrationImageUrl);
  const usePaperbackTwoPage = isChapterBook && (!hasArtOnPage || isNovelOrnament);
  const leftSplitCount =
    currentSpread.sentences.length >= 2 ? Math.ceil(currentSpread.sentences.length / 2) : currentSpread.sentences.length;
  const leftSentences = usePaperbackTwoPage
    ? currentSpread.sentences.slice(0, leftSplitCount)
    : [];
  const rightSentences = usePaperbackTwoPage
    ? currentSpread.sentences.slice(leftSplitCount)
    : currentSpread.sentences;

  const renderSentenceList = (sents: typeof currentSpread.sentences) => (
    <div className="my-auto py-3 space-y-5 divide-y divide-[#ece4d3]/80">
      {sents.map((s) => {
        const isActSent = s.sentenceIndex === sentenceIdx;
        const isDoneSent = completedSentences.has(s.sentenceIndex);
        const words = s.en.split(/\s+/).filter(Boolean);
        const sChunks = weekNum === 2 ? getSentenceChunksForWeek2(s.en, book) : [];
        const chunkEnds = new Set(sChunks.slice(0, -1).map((c) => c.endWordIdx));

        return (
          <div
            key={s.sentenceIndex}
            onClick={() => {
              stopVoiceSession();
              if (s.sentenceIndex > 0) {
                setCompletedSentences((prev) => {
                  const next = new Set(prev);
                  for (let i = 0; i < s.sentenceIndex; i += 1) next.add(i);
                  return next;
                });
              }
              setSentenceIdx(s.sentenceIndex);
              setWordIdx(0);
              setChunkIdx(0);
            }}
            className={`pt-4 first:pt-0 pl-3.5 py-1.5 border-l-2 transition cursor-pointer ${isActSent
              ? "border-sky-600 bg-amber-50/45 rounded-r-lg"
              : isDoneSent
                ? "border-success-400/70 text-slate-600"
                : "border-transparent hover:border-stone-300"
              }`}
          >
            <p className={`book-serif font-semibold text-slate-800 ${isChapterBook ? "text-lg md:text-[21px] leading-[1.95]" : "text-xl md:text-[23px] leading-[2.05]"}`}>
              {words.map((tok, wIdx) => {
                const info = lookupWordMeaning(tok, book);
                const wKey = `${s.sentenceIndex}-${wIdx}`;
                const isAutoActiveWord = weekNum === 1 && isActSent && wIdx === safeWordIdx;
                const isDoneWord = weekNum === 1 && isActSent && wIdx < safeWordIdx;
                const isChunkActive =
                  weekNum === 2 &&
                  isActSent &&
                  activeChunk &&
                  wIdx >= activeChunk.startWordIdx &&
                  wIdx <= activeChunk.endWordIdx;
                const isPinned = pinnedWordKey === wKey || isAutoActiveWord;

                return (
                  <React.Fragment key={wKey}>
                    <span
                      tabIndex={0}
                      onMouseEnter={() =>
                        setHoveredWordInfo({
                          word: info.word,
                          kr: info.hasMeaning ? info.kr : "",
                          phonetic: info.hasMeaning ? info.phonetic : "",
                          nextWord: words[wIdx + 1] || ""
                        })
                      }
                      onMouseLeave={() => setHoveredWordInfo(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        stopVoiceSession();
                        if (s.sentenceIndex > 0) {
                          setCompletedSentences((prev) => {
                            const next = new Set(prev);
                            for (let i = 0; i < s.sentenceIndex; i += 1) next.add(i);
                            return next;
                          });
                        }
                        setSentenceIdx(s.sentenceIndex);
                        if (weekNum === 1) {
                          setWordIdx(wIdx);
                          speakEnglish(info.word, 0.72, 1.04, null, words[wIdx + 1] || "");
                        } else {
                          setPinnedWordKey(pinnedWordKey === wKey ? null : wKey);
                          speakEnglish(info.word, 0.86, 1.04, null, words[wIdx + 1] || "");
                        }
                      }}
                      className={`group relative inline-block px-1 py-0.5 mx-0.5 rounded-lg border-b-2 transition cursor-pointer ${isAutoActiveWord
                        ? "bg-amber-100 border-amber-500 text-slate-900 scale-105 z-20"
                        : isChunkActive
                          ? "bg-sky-100 border-sky-600 text-sky-950"
                          : isDoneWord
                            ? "text-teal-700 border-success-400"
                            : info.isCore
                              ? "bg-sky-50/80 border-sky-400 text-slate-900 hover:bg-amber-100"
                              : "border-dotted border-stone-300 hover:bg-amber-100"
                        }`}
                    >
                      {tok}
                      {info.hasMeaning && (
                        <span
                          className={`pointer-events-none font-sans absolute left-1/2 -translate-x-1/2 bottom-[calc(100%+8px)] whitespace-nowrap bg-slate-900 text-white text-xs font-semibold px-2.5 py-1.5 rounded-lg shadow-lg z-30 transition-opacity ${isPinned
                            ? "opacity-100"
                            : "opacity-0 group-hover:opacity-100 group-focus:opacity-100"
                            }`}
                        >
                          <span className="text-amber-300 font-bold">{info.kr}</span>
                          {info.phonetic && (
                            <span className="text-slate-300 ml-1.5 font-normal">{info.phonetic}</span>
                          )}
                        </span>
                      )}
                    </span>{" "}
                    {weekNum === 2 && wIdx < words.length - 1 && chunkEnds.has(wIdx) && (
                      <span className="font-sans inline-block mx-1 px-1.5 py-0.5 text-xs font-bold rounded bg-stone-100 text-sky-700 border border-stone-200 align-middle">
                        /
                      </span>
                    )}
                  </React.Fragment>
                );
              })}
            </p>

            <p
              className={`mt-2 text-sm md:text-base leading-relaxed ${isActSent ? "font-bold text-slate-700" : "font-medium text-slate-500"
                }`}
            >
              {s.kr}
            </p>

            {weekNum === 2 && isActSent && activeChunk && (
              <div className="mt-1 text-xs font-semibold text-sky-700">
                현재 구: "{activeChunk.text}" → {activeChunk.meaning_kr}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="flex flex-col justify-between gap-2 h-[calc(100vh-16px)] min-h-[580px]">
      {showCoverModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowCoverModal(false)}
        >
          <div
            className="bg-white rounded-3xl p-5 max-w-sm w-full shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-slate-800">원서 표지</span>
              <button
                type="button"
                onClick={() => setShowCoverModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <BookCover book={book} size="lg" />
            <button
              type="button"
              onClick={() => setShowCoverModal(false)}
              className="w-full py-2.5 rounded-xl btn-water-glass text-sm font-bold"
            >
              책 계속 읽기
            </button>
          </div>
        </div>
      )}

      {/* Open Book Spread: Picture Book (Lv.0-2) | Ink Vignette (Lv.3-6 art) | Paperback Two-Page Text (Lv.3-8) */}
      <div
        className={`book-stage relative flex-1 min-h-0 rounded-2xl shadow-[0_18px_44px_-12px_rgba(92,74,48,0.22)] border border-[#e5dcc9] bg-[#fdfaf2] overflow-hidden grid grid-cols-1 ${
          usePaperbackTwoPage
            ? "md:grid-cols-[8px_1fr_6px_1fr_8px]"
            : "md:grid-cols-[8px_1.08fr_6px_1fr_8px]"
        }`}
      >
        {/* Left Stacked Paper Thickness */}
        <div className="hidden md:block book-edges-left border-r border-[#e5dcc9]" />

        {/* LEFT PAGE */}
        {usePaperbackTwoPage ? (
          <div className="relative bg-[#fdfaf2] book-gutter-left px-6 py-4 md:px-9 md:py-5 flex flex-col justify-between overflow-y-auto">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#ece4d3]">
              {onBackHome ? (
                <button
                  type="button"
                  onClick={() => {
                    stopVoiceSession();
                    onBackHome();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700 text-[11px] font-bold transition cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  탐험 맵
                </button>
              ) : (
                <span />
              )}
              <span className="book-serif text-[11px] font-semibold italic text-stone-400 truncate max-w-[65%]">
                {book.title}
              </span>
            </div>

            {isNovelOrnament && pageIdx === 0 && hasArtOnPage && (
              <div className="pt-4 pb-1 flex flex-col items-center gap-1.5">
                <img
                  src={illustrationImageUrl}
                  alt={currentIllustration?.scene_caption_kr || book.title}
                  className="w-24 h-24 md:w-28 md:h-28 object-contain mix-blend-multiply"
                />
                <span className="book-serif text-xs font-bold tracking-widest uppercase text-stone-400">
                  {book.title}
                </span>
              </div>
            )}

            {renderSentenceList(leftSentences)}

            <div className="pt-2 text-left text-[11px] book-serif text-stone-400">
              {pageIdx * 2 + 1}
            </div>
          </div>
        ) : (
          <div
            className={`relative book-gutter-left flex flex-col items-center justify-center overflow-hidden min-h-[240px] ${
              isChapterBook ? "bg-[#fdfaf2] p-6 md:p-10" : "bg-[#f7f2e7]"
            }`}
          >
            {illustrationImageUrl ? (
              <img
                src={illustrationImageUrl}
                alt={currentIllustration?.scene_caption_kr || book.title}
                className={
                  isChapterBook
                    ? "max-w-full max-h-[84%] object-contain mix-blend-multiply"
                    : "w-full h-full object-contain"
                }
              />
            ) : (
              <div className="text-xs text-stone-400">그림을 준비하고 있어요</div>
            )}

            {onBackHome && (
              <button
                type="button"
                onClick={() => {
                  stopVoiceSession();
                  onBackHome();
                }}
                className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/85 hover:bg-white text-slate-700 text-[11px] font-bold shadow-xs backdrop-blur-xs transition cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                탐험 맵
              </button>
            )}

            {currentIllustration?.scene_caption_kr &&
              (isChapterBook ? (
                <p className="mt-3 text-center text-xs font-medium italic text-stone-500">
                  {currentIllustration.scene_caption_kr}
                </p>
              ) : (
                <div className="absolute inset-x-0 bottom-0 px-4 py-2.5 bg-gradient-to-t from-slate-950/55 via-slate-950/15 to-transparent">
                  <span className="text-xs font-semibold text-white drop-shadow">
                    {currentIllustration.scene_caption_kr}
                  </span>
                </div>
              ))}
          </div>
        )}

        {/* REALISTIC CENTER BOOK SPINE CREASE */}
        <div className="hidden md:block bg-gradient-to-r from-[#d2c8b4] via-[#9e937e] to-[#d2c8b4]" />

        {/* RIGHT PAGE */}
        <div
          className={`bg-[#fdfaf2] book-gutter-right flex flex-col justify-between overflow-y-auto ${
            usePaperbackTwoPage ? "px-6 py-4 md:px-9 md:py-5" : "px-5 py-4 md:px-7 md:py-5"
          }`}
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#ece4d3]">
            <span className="text-[11px] text-stone-400">
              {usePaperbackTwoPage ? `${book.level}` : "단어에 마우스를 올리면 뜻이 보입니다"}
            </span>
            <div className="flex items-center gap-1.5">
              <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#f4efe5]">
                <span className="text-[11px] font-bold text-amber-900">{weekNum}주차 {completedRepeats}/5</span>
                {Array.from({ length: 5 }).map((_, idx) => (
                  <img
                    key={idx}
                    src="/assets/pearl-badge-3d.jpg"
                    alt={`${idx + 1}회차`}
                    className={`w-3.5 h-3.5 rounded-full object-cover ${idx < completedRepeats ? "opacity-100 ring-1 ring-cyan-400" : "opacity-30 grayscale"
                      }`}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={handleToggleFullPlay}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                  isFullPlaying
                    ? "bg-danger-100 hover:bg-danger-200 text-danger-800 border border-danger-300"
                    : "bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700"
                }`}
              >
                {isFullPlaying ? (
                  <>
                    <Square className="w-3 h-3" />
                    전체 듣기 멈춤
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-sky-700" />
                    이야기 먼저 듣기
                  </>
                )}
              </button>
            </div>
          </div>

          {rightSentences.length > 0 ? (
            renderSentenceList(rightSentences)
          ) : (
            <div className="my-auto text-center text-xs book-serif italic text-stone-400">
              {pageIdx < spreads.length - 1 ? "다음 장에서 계속됩니다" : "이야기의 끝"}
            </div>
          )}

          {usePaperbackTwoPage && (
            <div className="pt-2 text-right text-[11px] book-serif text-stone-400">
              {pageIdx * 2 + 2}
            </div>
          )}
        </div>

        {/* Right Stacked Paper Thickness */}
        <div className="hidden md:block book-edges-right border-l border-[#e5dcc9]" />

        {/* 3D Turning Paper Leaf Overlay ("샤락" page flip across full picture-book spread) */}
        {flipLeaf && (
          <div
            key={flipLeaf.key}
            className={`hidden md:block pointer-events-none absolute inset-y-0 z-30 ${flipLeaf.dir === "next"
              ? "left-1/2 right-2 book-leaf-next bg-gradient-to-l from-[#f5eedf] via-[#fdfaf2] to-[#ede4d1] border-l border-[#d8ceb8]"
              : "left-2 right-1/2 book-leaf-prev bg-gradient-to-r from-[#f5eedf] via-[#fdfaf2] to-[#ede4d1] border-r border-[#d8ceb8]"
              }`}
          />
        )}
      </div>

      {/* Central Traffic-Light Speaking Turn & Meaning Bar (right beneath the book) */}
      <div
        className={`rounded-2xl border-2 px-4 py-3 md:px-5 md:py-3.5 transition-colors shrink-0 ${
          voiceStatus === "listening"
            ? "bg-amber-50 border-amber-400"
            : voiceStatus === "playing"
              ? "bg-sky-50 border-sky-300"
              : voiceStatus === "matched"
                ? "bg-[#f0f7f6] border-[#9ec5bf]"
                : voiceStatus === "retry" || voiceStatus === "unsupported"
                  ? "bg-amber-50 border-amber-300"
                  : "bg-[#fdfaf2] border-[#e5dcc9]"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Status badge */}
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold shrink-0 ${
                voiceStatus === "listening"
                  ? "bg-amber-500 text-white animate-pulse"
                  : voiceStatus === "playing"
                    ? "bg-[#0284c7] text-white"
                    : voiceStatus === "matched"
                      ? "bg-[#2b6960] text-white"
                      : voiceStatus === "retry" || voiceStatus === "unsupported"
                        ? "bg-amber-600 text-white"
                        : "bg-[#f2ece1] text-slate-700"
              }`}
            >
              {voiceStatus === "playing" && (
                <>
                  <Volume2 className="w-3.5 h-3.5" />
                  기다려요 · 듣는 중
                </>
              )}
              {voiceStatus === "listening" && (
                <>
                  <Mic className="w-3.5 h-3.5" />
                  지금 말해요!
                </>
              )}
              {voiceStatus === "matched" && (
                <>
                  <Check className="w-3.5 h-3.5" />
                  잘했어요!
                </>
              )}
              {voiceStatus === "retry" && (
                <>
                  <Mic className="w-3.5 h-3.5" />
                  다시 말해요!
                </>
              )}
              {voiceStatus === "unsupported" && (
                <>
                  <MicOff className="w-3.5 h-3.5" />
                  버튼으로 넘겨요
                </>
              )}
              {voiceStatus === "idle" && (
                <>
                  <BookOpen className="w-3.5 h-3.5 text-sky-700" />
                  뜻 보기
                </>
              )}
            </span>

            {voiceStatus === "listening" && (
              <span
                className="w-20 h-2.5 rounded-full bg-amber-200 overflow-hidden inline-block shrink-0"
                aria-label="마이크 입력 세기"
              >
                <span
                  className="block h-full bg-amber-600 transition-all duration-75"
                  style={{ width: `${Math.max(12, micLevel)}%` }}
                />
              </span>
            )}
          </div>

          {/* Retry / Unsupported fallback skip button ONLY shown when stuck */}
          {(voiceStatus === "retry" || voiceStatus === "unsupported") && (
            <button
              type="button"
              onClick={handleManualNext}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white border border-amber-400 hover:bg-amber-100 text-amber-950 text-xs font-extrabold cursor-pointer transition"
            >
              다음으로 넘어가기
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Large English + Korean Meaning Pair */}
        <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <div className="flex flex-wrap items-baseline gap-2.5 min-w-0">
            <span className="book-serif text-base md:text-lg font-extrabold text-slate-900">
              {activeTurnDisplay.en}
            </span>
            {activeTurnDisplay.kr && (
              <span className="text-sm md:text-base font-extrabold text-amber-900 bg-amber-100/80 px-2.5 py-0.5 rounded-lg">
                {activeTurnDisplay.kr}
              </span>
            )}
          </div>
          {voiceStatus === "listening" && recognizedText && (
            <span className="text-xs font-bold text-slate-600">
              들린 말: "{recognizedText}"
            </span>
          )}
        </div>

        {activeTurnDisplay.subKr && activeTurnDisplay.subKr !== activeTurnDisplay.kr && (
          <p className="mt-1 text-xs md:text-sm font-semibold text-slate-600 truncate">
            전체 문장 뜻: {activeTurnDisplay.subKr}
          </p>
        )}

        {voiceStatus === "idle" && completedRepeats === 0 && !hasListenedFullOnce && (
          <div className="mt-1">
            <button
              type="button"
              onClick={handleToggleFullPlay}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-800 text-[11px] font-bold cursor-pointer hover:bg-sky-100"
            >
              <Volume2 className="w-3 h-3" />
              먼저 듣기 추천
            </button>
          </div>
        )}
      </div>

      {/* Simplified Bottom Controls: Page Turn + Single Primary Follow-Along Button */}
      <div className="pt-0.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleTurnPage(-1)}
            className="inline-flex items-center gap-1 px-3.5 py-2.5 rounded-xl bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700 text-xs font-bold transition cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            {pageIdx === 0 ? "표지로" : "이전 장"}
          </button>
          <span className="text-xs font-bold text-slate-600 px-2">
            {pageIdx + 1} / {spreads.length} 장
          </span>
          <button
            type="button"
            onClick={() => handleTurnPage(1)}
            disabled={pageIdx >= spreads.length - 1}
            className="inline-flex items-center gap-1 px-3.5 py-2.5 rounded-xl bg-[#f2ece1] hover:bg-[#e8dfd1] disabled:opacity-40 text-slate-700 text-xs font-bold transition cursor-pointer"
          >
            다음 장
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleToggleVoicePractice}
          className={`inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-extrabold transition shadow-sm cursor-pointer ${
            isAutoLoop ? "bg-danger-600 hover:bg-danger-700 text-white" : "btn-water-glass"
          }`}
        >
          {isAutoLoop ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          {isAutoLoop ? "잠깐 멈추기" : "듣고 따라 말하기"}
        </button>
      </div>

      {/* Clean Book Completion Overlay Card */}
      {isBookFinished && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#fdfaf2] border border-[#e5dcc9] rounded-3xl max-w-md w-full p-6 md:p-7 text-center space-y-5 shadow-2xl">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#f0f7f6] border border-[#b8d8d3] text-[#2b6960] text-xs font-extrabold">
              <Check className="w-3.5 h-3.5" />
              {weekNum}주차 원서 읽기 완료
            </div>

            <div className="space-y-1.5">
              <h3 className="text-xl font-black text-slate-900">
                《{book.title}》 다 읽었어요!
              </h3>
              <p className="text-xs font-semibold text-slate-600">
                {submittingRepeat
                  ? "녹음과 진주를 저장하고 있어요..."
                  : repeatSubmittedMsg || `진주 ${completedRepeats}/5개를 모았어요.`}
              </p>
            </div>

            <div className="flex items-center justify-center gap-2 py-1">
              {Array.from({ length: 5 }).map((_, idx) => (
                <img
                  key={idx}
                  src="/assets/pearl-badge-3d.jpg"
                  alt={`${idx + 1}회차`}
                  className={`w-8 h-8 rounded-full object-cover border ${
                    idx < completedRepeats
                      ? "opacity-100 border-[#0284c7]"
                      : "opacity-25 grayscale border-slate-300"
                  }`}
                />
              ))}
            </div>

            {aiCoachingTip?.pronunciation && (
              <div className="rounded-xl bg-white border border-[#e5dcc9] px-3.5 py-2.5 text-xs text-slate-700 leading-relaxed">
                <strong className="text-sky-800">발음 팁:</strong> {aiCoachingTip.pronunciation}
              </div>
            )}

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowMiniQuiz(true)}
                className="w-full py-3.5 px-6 rounded-full btn-water-glass text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                내용 확인 미니 퀴즈 풀기
                <ArrowRight className="w-4 h-4" />
              </button>

              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={handleRestartBook}
                  className="px-4 py-2 rounded-full bg-white border border-[#d8ceb8] hover:bg-[#f2ece1] text-slate-700 text-xs font-bold cursor-pointer"
                >
                  한 번 더 읽기
                </button>
                {onBackHome && (
                  <button
                    type="button"
                    onClick={onBackHome}
                    className="px-4 py-2 rounded-full bg-[#f2ece1] hover:bg-[#e8dfd1] text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    탐험 맵으로
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
