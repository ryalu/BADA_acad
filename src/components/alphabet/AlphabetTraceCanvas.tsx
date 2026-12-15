import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Play, RotateCcw } from "lucide-react";
import {
  GUIDE_Y,
  pointsToSvgPath,
  type AlphabetGlyphSpec,
  type StrokePoint
} from "../../data/alphabetCurriculum";
import { playSoftTone, speakAlphabetLetterName } from "../../utils/speech";

interface AlphabetTraceCanvasProps {
  glyph: AlphabetGlyphSpec;
  onComplete: () => void;
  autoDemo?: boolean;
}

function computeStrokeLength(points: StrokePoint[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i += 1) {
    len += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return len;
}

export const AlphabetTraceCanvas: React.FC<AlphabetTraceCanvasProps> = ({
  glyph,
  onComplete,
  autoDemo = true
}) => {
  const [activeIdx, setActiveIdx] = useState(0);
  const [progressIdx, setProgressIdx] = useState(0);
  const [demoPoint, setDemoPoint] = useState<StrokePoint | null>(null);
  const [demoRunKey, setDemoRunKey] = useState(0);
  const [hintMsg, setHintMsg] = useState<string | null>(null);
  const [shakeBoard, setShakeBoard] = useState(false);
  const [idleNudge, setIdleNudge] = useState(false);
  const [completedAll, setCompletedAll] = useState(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const drawingRef = useRef(false);
  const progressRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const completeTimerRef = useRef<number | null>(null);
  const hintTimerRef = useRef<number | null>(null);
  const shakeTimerRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    progressRef.current = progressIdx;
  }, [progressIdx]);

  const activeStroke = glyph.strokes[activeIdx] || null;
  const activeStrokeLen = useMemo(
    () => (activeStroke ? computeStrokeLength(activeStroke.points) : 0),
    [activeStroke]
  );

  const cancelDemo = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setDemoPoint(null);
  }, []);

  const clearTimers = useCallback(() => {
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (completeTimerRef.current !== null) {
      window.clearTimeout(completeTimerRef.current);
      completeTimerRef.current = null;
    }
    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
    if (shakeTimerRef.current !== null) {
      window.clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = null;
    }
  }, []);

  // Reset all state when glyph changes
  useEffect(() => {
    cancelDemo();
    clearTimers();
    drawingRef.current = false;
    progressRef.current = 0;
    setActiveIdx(0);
    setProgressIdx(0);
    setHintMsg(null);
    setShakeBoard(false);
    setIdleNudge(false);
    setCompletedAll(false);
    setDemoRunKey((k) => k + 1);
  }, [glyph.key, cancelDemo, clearTimers]);

  useEffect(() => {
    return () => {
      cancelDemo();
      clearTimers();
    };
  }, [cancelDemo, clearTimers]);

  const runDemoAnimation = useCallback(
    (points: StrokePoint[], totalLen: number) => {
      cancelDemo();
      if (!points || points.length === 0) return;
      if (totalLen < 10) {
        setDemoPoint(points[0]);
        const start = performance.now();
        const step = (now: number) => {
          if (now - start < 420) {
            rafRef.current = window.requestAnimationFrame(step);
          } else {
            rafRef.current = null;
            setDemoPoint(null);
          }
        };
        rafRef.current = window.requestAnimationFrame(step);
        return;
      }

      const durationMs = 850;
      const start = performance.now();
      const step = (now: number) => {
        const elapsed = now - start;
        const t = Math.min(1, elapsed / durationMs);
        const exact = t * (points.length - 1);
        const i0 = Math.floor(exact);
        const i1 = Math.min(points.length - 1, i0 + 1);
        const frac = exact - i0;
        setDemoPoint({
          x: points[i0].x + (points[i1].x - points[i0].x) * frac,
          y: points[i0].y + (points[i1].y - points[i0].y) * frac
        });
        if (t < 1) {
          rafRef.current = window.requestAnimationFrame(step);
        } else {
          rafRef.current = null;
          setDemoPoint(null);
        }
      };
      rafRef.current = window.requestAnimationFrame(step);
    },
    [cancelDemo]
  );

  // Auto-play demo dot for the current active stroke
  useEffect(() => {
    if (!autoDemo || completedAll || !activeStroke) return;
    runDemoAnimation(activeStroke.points, activeStrokeLen);
    return () => cancelDemo();
  }, [autoDemo, completedAll, activeStroke, activeStrokeLen, demoRunKey, runDemoAnimation, cancelDemo]);

  const scheduleIdleNudge = useCallback(() => {
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (completedAll || !activeStroke) return;
    idleTimerRef.current = window.setTimeout(() => {
      setIdleNudge(true);
      runDemoAnimation(activeStroke.points, activeStrokeLen);
    }, 4500);
  }, [completedAll, activeStroke, activeStrokeLen, runDemoAnimation]);

  useEffect(() => {
    scheduleIdleNudge();
    return () => {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
    };
  }, [scheduleIdleNudge]);

  const getSvgCoords = (e: React.PointerEvent<SVGSVGElement>): StrokePoint => {
    const svg = svgRef.current;
    if (!svg) return { x: 50, y: 50 };
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
    return {
      x: Math.min(100, Math.max(0, x)),
      y: Math.min(100, Math.max(0, y))
    };
  };

  const triggerWrongStart = (strokeNumber: number) => {
    setShakeBoard(true);
    setHintMsg(`${strokeNumber}번부터!`);
    playSoftTone(260, 0.08);
    if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
    if (hintTimerRef.current !== null) window.clearTimeout(hintTimerRef.current);
    shakeTimerRef.current = window.setTimeout(() => setShakeBoard(false), 360);
    hintTimerRef.current = window.setTimeout(() => setHintMsg(null), 1100);
  };

  const completeCurrentStroke = useCallback(() => {
    drawingRef.current = false;
    if (activeIdx + 1 < glyph.strokes.length) {
      playSoftTone(660 + activeIdx * 60, 0.09);
      progressRef.current = 0;
      setProgressIdx(0);
      setActiveIdx((prev) => prev + 1);
      setIdleNudge(false);
    } else {
      const ptsLen = glyph.strokes[activeIdx]?.points.length || 1;
      progressRef.current = ptsLen - 1;
      setProgressIdx(ptsLen - 1);
      setCompletedAll(true);
      setIdleNudge(false);
      cancelDemo();
      playSoftTone(880, 0.14);
      speakAlphabetLetterName(glyph.letter);
      completeTimerRef.current = window.setTimeout(() => {
        onCompleteRef.current();
      }, 650);
    }
  }, [activeIdx, glyph, cancelDemo]);

  const advanceAlongStroke = (pt: StrokePoint) => {
    if (!activeStroke || completedAll) return;
    const pts = activeStroke.points;
    const cur = progressRef.current;
    const maxLook = pts.length >= 20 ? 6 : 5;
    const endWindow = Math.min(pts.length - 1, cur + maxLook);

    let best = cur;
    for (let i = cur; i <= endWindow; i += 1) {
      const dist = Math.hypot(pt.x - pts[i].x, pt.y - pts[i].y);
      if (dist <= 19) {
        best = i;
      }
    }

    if (best > cur) {
      progressRef.current = best;
      setProgressIdx(best);
    }

    const doneThreshold = pts.length <= 6 ? pts.length - 1 : pts.length - 2;
    if (best >= doneThreshold) {
      completeCurrentStroke();
    }
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (completedAll || !activeStroke) return;
    e.preventDefault();
    cancelDemo();
    setIdleNudge(false);
    scheduleIdleNudge();

    const pt = getSvgCoords(e);
    const pts = activeStroke.points;

    // Single tap completes tiny dot strokes on lowercase i and j
    if (activeStrokeLen < 10) {
      const dist = Math.hypot(pt.x - pts[0].x, pt.y - pts[0].y);
      if (dist <= 20) {
        completeCurrentStroke();
      } else {
        triggerWrongStart(activeIdx + 1);
      }
      return;
    }

    const anchor = pts[progressRef.current] || pts[0];
    const dist = Math.hypot(pt.x - anchor.x, pt.y - anchor.y);
    if (dist > 20) {
      triggerWrongStart(activeIdx + 1);
      return;
    }

    drawingRef.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unsupported
    }
    advanceAlongStroke(pt);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!drawingRef.current || completedAll || !activeStroke) return;
    e.preventDefault();
    scheduleIdleNudge();
    const pt = getSvgCoords(e);
    advanceAlongStroke(pt);
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const handleResetGlyph = () => {
    cancelDemo();
    clearTimers();
    drawingRef.current = false;
    progressRef.current = 0;
    setActiveIdx(0);
    setProgressIdx(0);
    setHintMsg(null);
    setIdleNudge(false);
    setCompletedAll(false);
    setDemoRunKey((k) => k + 1);
  };

  const cueLabel = glyph.bdHint
    ? glyph.bdHint
    : glyph.isMagicCGroup
      ? "Magic c ↺"
      : null;

  const activeStart = activeStroke?.points[0] || null;
  const activeColor = activeStroke?.isMagicC ? "#ea580c" : "#0284c7";
  const activeGuideColor = activeStroke?.isMagicC ? "#fed7aa" : "#bae6fd";

  const tracedPath = useMemo(() => {
    if (!activeStroke || completedAll || progressIdx <= 0) return "";
    return pointsToSvgPath(activeStroke.points.slice(0, progressIdx + 1));
  }, [activeStroke, completedAll, progressIdx]);

  const nudgeY = activeStart ? (activeStart.y > 24 ? activeStart.y - 12 : activeStart.y + 15) : 16;

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      {cueLabel && (
        <div className="inline-flex items-center px-3.5 py-1 rounded-full bg-orange-50 border border-orange-200 text-orange-700 text-sm font-extrabold shadow-2xs">
          {cueLabel}
        </div>
      )}

      <div
        className={`relative aspect-square w-full max-w-[340px] mx-auto bg-[#fdfaf2] border-2 border-[#e5dcc9] rounded-3xl shadow-inner overflow-hidden select-none ${
          shakeBoard ? "animate-gentle-shake" : ""
        }`}
      >
        <svg
          ref={svgRef}
          viewBox="0 0 100 100"
          className="w-full h-full touch-none cursor-crosshair"
          style={{ touchAction: "none" }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          {/* 4-Line Handwriting Guide */}
          <line x1="6" y1={GUIDE_Y.top} x2="94" y2={GUIDE_Y.top} stroke="#cbd5e1" strokeWidth="1" />
          <line
            x1="6"
            y1={GUIDE_Y.mid}
            x2="94"
            y2={GUIDE_Y.mid}
            stroke="#f87171"
            strokeWidth="1"
            strokeDasharray="3 2.5"
          />
          <line x1="6" y1={GUIDE_Y.base} x2="94" y2={GUIDE_Y.base} stroke="#64748b" strokeWidth="1.2" />
          <line
            x1="6"
            y1={GUIDE_Y.desc}
            x2="94"
            y2={GUIDE_Y.desc}
            stroke="#cbd5e1"
            strokeWidth="0.9"
            strokeDasharray="2 2"
          />

          {/* Ghost track for all strokes */}
          {glyph.strokes.map((s, idx) => (
            <path
              key={`ghost-${glyph.key}-${idx}`}
              d={pointsToSvgPath(s.points)}
              fill="none"
              stroke="#e2e8f0"
              strokeWidth="11"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}

          {/* Highlight active stroke track */}
          {!completedAll && activeStroke && (
            <path
              d={pointsToSvgPath(activeStroke.points)}
              fill="none"
              stroke={activeGuideColor}
              strokeWidth="11"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Completed strokes */}
          {glyph.strokes.map((s, idx) => {
            const isDone = completedAll || idx < activeIdx;
            if (!isDone) return null;
            return (
              <path
                key={`done-${glyph.key}-${idx}`}
                d={pointsToSvgPath(s.points)}
                fill="none"
                stroke={s.isMagicC ? "#ea580c" : "#0284c7"}
                strokeWidth="10.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            );
          })}

          {/* Partial live traced path */}
          {tracedPath && (
            <path
              d={tracedPath}
              fill="none"
              stroke={activeColor}
              strokeWidth="10.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Active stroke start point badge */}
          {!completedAll && activeStart && (
            <g className="pointer-events-none">
              <circle
                cx={activeStart.x}
                cy={activeStart.y}
                r="8.5"
                fill="none"
                stroke={activeColor}
                strokeWidth="1.8"
                className="animate-start-ring"
                style={{ transformOrigin: `${activeStart.x}px ${activeStart.y}px` }}
              />
              <circle
                cx={activeStart.x}
                cy={activeStart.y}
                r="6.2"
                fill={activeColor}
                stroke="#ffffff"
                strokeWidth="1.4"
              />
              <text
                x={activeStart.x}
                y={activeStart.y + 2.4}
                textAnchor="middle"
                fontSize="7"
                fontWeight="800"
                fill="#ffffff"
              >
                {activeIdx + 1}
              </text>
              {idleNudge && (
                <g>
                  <rect
                    x={Math.min(72, Math.max(8, activeStart.x - 10))}
                    y={nudgeY - 6}
                    width="20"
                    height="10"
                    rx="5"
                    fill="#fbbf24"
                  />
                  <text
                    x={Math.min(82, Math.max(18, activeStart.x))}
                    y={nudgeY + 1.5}
                    textAnchor="middle"
                    fontSize="5.4"
                    fontWeight="800"
                    fill="#0f172a"
                  >
                    여기!
                  </text>
                </g>
              )}
            </g>
          )}

          {/* Auto-demo moving bead */}
          {demoPoint && !completedAll && (
            <g className="pointer-events-none">
              <circle cx={demoPoint.x} cy={demoPoint.y} r="9.5" fill={activeColor} opacity="0.28" />
              <circle
                cx={demoPoint.x}
                cy={demoPoint.y}
                r="5.2"
                fill="#fbbf24"
                stroke="#ffffff"
                strokeWidth="1.6"
              />
            </g>
          )}
        </svg>

        {hintMsg && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-full bg-amber-400 text-slate-900 text-xs font-extrabold shadow-md">
            {hintMsg}
          </div>
        )}
      </div>

      <div className="flex items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={() => {
            if (activeStroke && !completedAll) {
              runDemoAnimation(activeStroke.points, activeStrokeLen);
            }
          }}
          className="btn-clear-glass px-3.5 py-2 rounded-full text-xs font-bold text-slate-700 inline-flex items-center gap-1.5"
        >
          <Play className="w-3.5 h-3.5" />
          다시 보기
        </button>
        <button
          type="button"
          onClick={handleResetGlyph}
          className="btn-clear-glass px-3.5 py-2 rounded-full text-xs font-bold text-slate-700 inline-flex items-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          다시 쓰기
        </button>
      </div>
    </div>
  );
};
