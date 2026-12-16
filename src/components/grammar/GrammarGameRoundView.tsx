import React, { useEffect, useMemo, useState } from "react";
import { Check, RotateCcw, Volume2 } from "lucide-react";
import type { GrammarGameRound } from "../../data/grammarCurriculum";
import { playSoftTone, speakEnglish, speakPopoKorean } from "../../utils/speech";
import { DragFloatingGhost, usePointerDrag, type DragItemPayload } from "./usePointerDrag";

interface GrammarGameRoundViewProps {
  round: GrammarGameRound;
  roundNum: number;
  totalRounds: number;
  onPassRound: (missedOnce: boolean, weakTag: string) => void;
}

function getBinTheme(color: "sky" | "rose" | "emerald" | "amber", isHovered: boolean) {
  const ring = isHovered ? "ring-4 ring-sky-300 scale-[1.02]" : "";
  switch (color) {
    case "rose":
      return `bg-danger-50/90 border-danger-300 text-danger-950 ${ring}`;
    case "emerald":
      return `bg-success-50/90 border-success-300 text-success-950 ${ring}`;
    case "amber":
      return `bg-amber-50/90 border-amber-300 text-amber-950 ${ring}`;
    default:
      return `bg-sky-50/90 border-sky-300 text-sky-950 ${ring}`;
  }
}

/**
 * Tactile kids mini-game renderer supporting drag-and-drop sorting, sentence train building,
 * front-jump questioning, sticker scene matching, bubble tapping, and clean picture choices.
 * Hints appear ONLY after a wrong attempt. Zero emojis.
 */
export const GrammarGameRoundView: React.FC<GrammarGameRoundViewProps> = ({
  round,
  roundNum,
  totalRounds,
  onPassRound
}) => {
  const [feedbackState, setFeedbackState] = useState<"idle" | "wrong" | "correct">("idle");
  const [missedOnce, setMissedOnce] = useState(false);
  const [selectedTapItem, setSelectedTapItem] = useState<DragItemPayload | null>(null);

  // Per-mechanic states
  const [sortedBins, setSortedBins] = useState<Record<string, string[]>>({});
  const [trainSlots, setTrainSlots] = useState<(DragItemPayload | null)[]>([]);
  const [trainPool, setTrainPool] = useState<DragItemPayload[]>([]);
  const [jumpDone, setJumpDone] = useState(false);
  const [matchedScenes, setMatchedScenes] = useState<Record<string, string>>({});
  const [tappedIndices, setTappedIndices] = useState<number[]>([]);
  const [fixedWord, setFixedWord] = useState<string>("");
  const [pickedOption, setPickedOption] = useState<string>("");

  const shuffledTrainItems = useMemo(() => {
    if (round.type !== "drag_train") return [];
    const items = round.answerTokens.map((tok, idx) => ({
      id: `tr-${roundNum}-${idx}`,
      label: tok
    }));
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = (roundNum * 5 + i * 7) % (i + 1);
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    if (
      copy.map((c) => c.label).join(" ") === round.answerTokens.join(" ") &&
      copy.length > 1
    ) {
      copy.reverse();
    }
    return copy;
  }, [round, roundNum]);

  useEffect(() => {
    setFeedbackState("idle");
    setMissedOnce(false);
    setSelectedTapItem(null);
    setSortedBins({});
    setJumpDone(false);
    setMatchedScenes({});
    setTappedIndices([]);
    setFixedWord("");
    setPickedOption("");
    if (round.type === "drag_train") {
      setTrainSlots(new Array(round.answerTokens.length).fill(null));
      setTrainPool(shuffledTrainItems);
    } else {
      setTrainSlots([]);
      setTrainPool([]);
    }
  }, [round, shuffledTrainItems]);

  const triggerSuccess = (spokenEn?: string) => {
    setFeedbackState("correct");
    setSelectedTapItem(null);
    playSoftTone(860, 0.16);
    if (spokenEn) {
      speakEnglish(spokenEn.replace(/[()]/g, ""), 0.88, 1.05);
    }
    window.setTimeout(() => {
      onPassRound(missedOnce, round.weakTag);
    }, 800);
  };

  const triggerWrong = () => {
    setMissedOnce(true);
    setFeedbackState("wrong");
    setSelectedTapItem(null);
    playSoftTone(330, 0.14);
  };

  // Unified drop/tap handler routed by current round type
  const handleDropToZone = (item: DragItemPayload, zoneId: string) => {
    if (feedbackState === "correct") return;

    if (round.type === "drag_sort") {
      const target = round.items.find((it) => it.id === item.id);
      if (!target) return;
      if (target.targetBinId === zoneId) {
        const nextMap = {
          ...sortedBins,
          [zoneId]: Array.from(new Set([...(sortedBins[zoneId] || []), item.id]))
        };
        setSortedBins(nextMap);
        setFeedbackState("idle");
        setSelectedTapItem(null);
        playSoftTone(740, 0.12);
        speakEnglish(target.label, 0.86, 1.05);
        const totalPlaced = Object.values(nextMap).reduce((sum, arr) => sum + arr.length, 0);
        if (totalPlaced >= round.items.length) {
          triggerSuccess();
        }
      } else {
        triggerWrong();
      }
      return;
    }

    if (round.type === "drag_train" && zoneId.startsWith("slot-")) {
      const slotIdx = Number(zoneId.replace("slot-", ""));
      if (!Number.isInteger(slotIdx) || slotIdx < 0 || slotIdx >= round.answerTokens.length) return;
      const existingInSlot = trainSlots[slotIdx];
      const nextSlots = [...trainSlots];
      nextSlots[slotIdx] = item;
      let nextPool = trainPool.filter((p) => p.id !== item.id);
      if (existingInSlot) nextPool = [...nextPool, existingInSlot];

      setTrainSlots(nextSlots);
      setTrainPool(nextPool);
      setSelectedTapItem(null);
      speakEnglish(item.label.replace(/[()]/g, ""), 0.88, 1.05);

      if (nextSlots.every((s) => s !== null)) {
        const built = nextSlots.map((s) => s!.label);
        if (built.join(" ") === round.answerTokens.join(" ")) {
          triggerSuccess(built.join(" "));
        } else {
          triggerWrong();
        }
      } else {
        setFeedbackState("idle");
      }
      return;
    }

    if (round.type === "drag_jump" && zoneId === "jump-front") {
      if (round.mode === "move_front") {
        const draggedIdx = Number(item.id.replace("jf-", ""));
        if (draggedIdx === round.movableIndex) {
          setJumpDone(true);
          triggerSuccess(round.resultTokens.join(" "));
        } else {
          triggerWrong();
        }
      } else if (round.mode === "drop_helper") {
        if (item.label === round.correctHelper) {
          setJumpDone(true);
          triggerSuccess(round.resultTokens.join(" "));
        } else {
          triggerWrong();
        }
      }
      return;
    }

    if (round.type === "drag_scene") {
      const target = round.targets.find((t) => t.id === zoneId);
      if (!target) return;
      if (target.answerSticker === item.label) {
        const nextMatched = { ...matchedScenes, [zoneId]: item.label };
        setMatchedScenes(nextMatched);
        setFeedbackState("idle");
        setSelectedTapItem(null);
        playSoftTone(760, 0.12);
        speakEnglish(item.label, 0.86, 1.05);
        if (Object.keys(nextMatched).length >= round.targets.length) {
          triggerSuccess();
        }
      } else {
        triggerWrong();
      }
      return;
    }

    if (round.type === "bubble_tap" && round.mode === "fix_word" && zoneId === "fix-slot") {
      setPickedOption(item.label);
      if (item.label === round.answer) {
        setFixedWord(item.label);
        const fixedSentence = round.words
          .map((w, idx) => (idx === round.brokenIdx ? item.label : w))
          .join(" ");
        triggerSuccess(fixedSentence);
      } else {
        triggerWrong();
      }
    }
  };

  const handleTapFallback = (item: DragItemPayload) => {
    if (feedbackState === "correct") return;

    if (round.type === "drag_train") {
      const firstEmpty = trainSlots.findIndex((s) => s === null);
      if (firstEmpty >= 0) {
        handleDropToZone(item, `slot-${firstEmpty}`);
        return;
      }
    }

    if (round.type === "drag_jump") {
      handleDropToZone(item, "jump-front");
      return;
    }

    if (round.type === "bubble_tap" && round.mode === "fix_word") {
      handleDropToZone(item, "fix-slot");
      return;
    }

    setSelectedTapItem((prev) => (prev?.id === item.id ? null : item));
  };

  const { dragState, activeZoneId, draggingItemId, startDrag } = usePointerDrag({
    disabled: feedbackState === "correct",
    onDrop: handleDropToZone,
    onTap: handleTapFallback
  });

  const handleTapZone = (zoneId: string) => {
    if (selectedTapItem) {
      handleDropToZone(selectedTapItem, zoneId);
    }
  };

  const pct = Math.round((roundNum / Math.max(1, totalRounds)) * 100);

  return (
    <div className="card-clear-glass rounded-3xl p-5 md:p-7 space-y-5 relative">
      <DragFloatingGhost dragState={dragState} />

      {/* Minimal Top Progress Strip */}
      <div className="flex items-center gap-3">
        <div className="flex-1 h-2.5 rounded-full bg-white/60 border border-white/80 overflow-hidden">
          <div
            className="h-full rounded-full bg-sky-500 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="text-xs font-black text-slate-600 shrink-0">
          {roundNum} / {totalRounds}
        </span>
      </div>

      <h3 className="text-xl md:text-2xl font-black text-slate-900 leading-snug">
        {round.promptKr}
      </h3>

      {/* 1. DRAG SORT */}
      {round.type === "drag_sort" && (() => {
        const placedIds = new Set(Object.values(sortedBins).flat());
        const remaining = round.items.filter((it) => !placedIds.has(it.id));
        return (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-center gap-3.5 min-h-[108px] rounded-2xl bg-white/55 border border-white p-4">
              {remaining.length === 0 ? (
                <span className="text-sm font-extrabold text-success-700">
                  모두 알맞은 상자에 넣었어요!
                </span>
              ) : (
                remaining.map((it) => {
                  const isLifted = draggingItemId === it.id;
                  const isPicked = selectedTapItem?.id === it.id;
                  return (
                    <button
                      key={it.id}
                      type="button"
                      style={{ touchAction: "none" }}
                      onPointerDown={(e) => startDrag(e, it)}
                      className={`select-none flex items-center justify-center border-2 bg-white shadow-xs transition cursor-grab active:cursor-grabbing ${
                        it.image
                          ? "flex-col gap-2 p-3 min-w-[116px] sm:min-w-[132px] rounded-3xl"
                          : "px-5 py-3 rounded-2xl"
                      } ${
                        isLifted
                          ? "opacity-25 scale-95"
                          : isPicked
                            ? "border-sky-500 ring-4 ring-sky-200 scale-105"
                            : "border-white hover:border-sky-300 hover:scale-[1.03]"
                      }`}
                    >
                      {it.image && (
                        <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-[#fffdf2] border border-amber-100/80 p-1.5 flex items-center justify-center overflow-hidden pointer-events-none">
                          <img
                            src={it.image}
                            alt=""
                            className="w-full h-full object-contain pointer-events-none"
                          />
                        </div>
                      )}
                      <span
                        className={`storybook-font font-black text-slate-900 text-center leading-tight ${
                          it.image ? "text-base sm:text-lg" : "text-lg md:text-xl"
                        }`}
                      >
                        {it.label}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            <div className={`grid gap-3 ${round.bins.length === 3 ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-1 sm:grid-cols-2"}`}>
              {round.bins.map((bin) => {
                const insideIds = sortedBins[bin.id] || [];
                const insideItems = round.items.filter((it) => insideIds.includes(it.id));
                const isHovered = activeZoneId === bin.id;
                return (
                  <div
                    key={bin.id}
                    data-drop-zone={bin.id}
                    onClick={() => handleTapZone(bin.id)}
                    className={`min-h-[126px] rounded-3xl border-2 border-dashed p-4 flex flex-col items-center justify-center gap-2 transition ${getBinTheme(
                      bin.color,
                      isHovered
                    )} ${selectedTapItem ? "cursor-pointer" : ""}`}
                  >
                    <div className="text-base font-black">{bin.labelKr}</div>
                    {insideItems.length > 0 ? (
                      <div className="flex flex-wrap justify-center gap-1.5">
                        {insideItems.map((it) => (
                          <span
                            key={it.id}
                            className="px-3 py-1 rounded-xl bg-white/90 border border-white text-sm font-black storybook-font text-slate-900 shadow-2xs"
                          >
                            {it.label}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className="text-xs font-bold opacity-65">여기로 끌어다 놓아요</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* 2. DRAG TRAIN */}
      {round.type === "drag_train" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-sky-50/85 border border-sky-200 px-4 py-3">
            {round.image && (
              <img
                src={round.image}
                alt=""
                className="w-12 h-12 rounded-xl object-contain bg-[#fffdf2] border border-white shrink-0"
              />
            )}
            <span className="text-sm md:text-base font-extrabold text-sky-950">
              {round.storyKr}
            </span>
          </div>

          <div
            className={`grid gap-2.5 ${
              round.slots.length <= 3 ? "grid-cols-3" : "grid-cols-2 sm:grid-cols-4"
            }`}
          >
            {round.slots.map((slotLabel, idx) => {
              const filled = trainSlots[idx];
              const isHovered = activeZoneId === `slot-${idx}`;
              return (
                <button
                  key={`${slotLabel}-${idx}`}
                  type="button"
                  data-drop-zone={`slot-${idx}`}
                  onClick={() => {
                    if (selectedTapItem) {
                      handleDropToZone(selectedTapItem, `slot-${idx}`);
                      return;
                    }
                    if (filled && feedbackState !== "correct") {
                      const nextSlots = [...trainSlots];
                      nextSlots[idx] = null;
                      setTrainSlots(nextSlots);
                      setTrainPool([...trainPool, filled]);
                      setFeedbackState("idle");
                    }
                  }}
                  className={`min-h-[80px] rounded-2xl border-2 p-2.5 flex flex-col items-center justify-center gap-1 transition ${
                    isHovered
                      ? "surface-water-glass border-sky-500 ring-4 ring-sky-200 scale-[1.03]"
                      : filled
                        ? "surface-water-glass border-sky-400"
                        : "border-dashed border-slate-300 bg-white/60"
                  }`}
                >
                  <span className="text-[11px] font-extrabold text-slate-500">{slotLabel}</span>
                  <span className="storybook-font text-lg md:text-xl font-black text-slate-900">
                    {filled ? filled.label : ""}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 min-h-[60px]">
            {trainPool.map((item) => {
              const isLifted = draggingItemId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  style={{ touchAction: "none" }}
                  onPointerDown={(e) => startDrag(e, item)}
                  className={`select-none min-h-[52px] px-5 py-2.5 rounded-2xl btn-clear-glass storybook-font text-lg md:text-xl font-black text-slate-900 cursor-grab active:cursor-grabbing transition ${
                    isLifted ? "opacity-25 scale-95" : "hover:scale-105"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {trainSlots.some((s) => s !== null) && feedbackState !== "correct" && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => {
                  const back = trainSlots.filter((s): s is DragItemPayload => s !== null);
                  setTrainPool([...trainPool, ...back]);
                  setTrainSlots(new Array(round.answerTokens.length).fill(null));
                  setFeedbackState("idle");
                }}
                className="px-4 py-1.5 rounded-full bg-white/80 border border-slate-200 text-xs font-extrabold text-slate-600 inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" /> 다시 놓기
              </button>
            </div>
          )}
        </div>
      )}

      {/* 3. DRAG JUMP (Move Verb Front or Drop Do/Does Helper) */}
      {round.type === "drag_jump" && (
        <div className="space-y-5">
          {jumpDone ? (
            <div className="rounded-3xl bg-success-50/90 border-2 border-success-400 p-6 flex flex-wrap items-center justify-center gap-2.5">
              {round.resultTokens.map((t, i) => (
                <span
                  key={`${t}-${i}`}
                  className={`px-4 py-2.5 rounded-2xl storybook-font text-xl md:text-2xl font-black ${
                    i === 0
                      ? "bg-amber-100 border-2 border-amber-400 text-amber-950 scale-105"
                      : "bg-white border border-success-200 text-slate-900"
                  }`}
                >
                  {t}
                </span>
              ))}
            </div>
          ) : (
            <>
              <div className="rounded-3xl bg-white/80 border border-white p-5 flex flex-wrap items-center justify-center gap-2.5">
                <div
                  data-drop-zone="jump-front"
                  onClick={() => handleTapZone("jump-front")}
                  className={`min-w-[128px] min-h-[58px] px-4 py-2 rounded-2xl border-2 border-dashed flex items-center justify-center text-xs font-black transition ${
                    activeZoneId === "jump-front"
                      ? "bg-amber-100 border-amber-500 text-amber-900 ring-4 ring-amber-200 scale-105"
                      : "bg-amber-50/80 border-amber-300 text-amber-800"
                  }`}
                >
                  여기로 끌어와요
                </div>

                {round.sentenceTokens.map((tok, i) => {
                  const itemPayload: DragItemPayload = { id: `jf-${i}`, label: tok };
                  if (round.mode === "move_front") {
                    const isLifted = draggingItemId === itemPayload.id;
                    return (
                      <button
                        key={`${tok}-${i}`}
                        type="button"
                        style={{ touchAction: "none" }}
                        onPointerDown={(e) => startDrag(e, itemPayload)}
                        className={`select-none px-4 py-2.5 rounded-2xl border-2 bg-white shadow-xs storybook-font text-xl font-black text-slate-900 cursor-grab active:cursor-grabbing transition ${
                          isLifted ? "opacity-25 scale-95" : "border-slate-200 hover:border-sky-400"
                        }`}
                      >
                        {tok}
                      </button>
                    );
                  }
                  return (
                    <span
                      key={`${tok}-${i}`}
                      className="px-4 py-2.5 rounded-2xl bg-slate-100 border border-slate-200 storybook-font text-xl font-black text-slate-900"
                    >
                      {tok}
                    </span>
                  );
                })}
                <span className="storybook-font text-2xl font-black text-sky-700">?</span>
              </div>

              {round.mode === "drop_helper" && round.helperChoices && (
                <div className="flex flex-wrap items-center justify-center gap-3">
                  {round.helperChoices.map((h) => {
                    const payload: DragItemPayload = { id: `helper-${h}`, label: h };
                    const isLifted = draggingItemId === payload.id;
                    return (
                      <button
                        key={h}
                        type="button"
                        style={{ touchAction: "none" }}
                        onPointerDown={(e) => startDrag(e, payload)}
                        className={`select-none min-h-[54px] px-6 py-2.5 rounded-2xl btn-clear-glass storybook-font text-xl font-black text-slate-900 cursor-grab active:cursor-grabbing transition ${
                          isLifted ? "opacity-25 scale-95" : "hover:scale-105"
                        }`}
                      >
                        {h}
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* 4. DRAG SCENE (Picture Cards + Draggable Stickers) */}
      {round.type === "drag_scene" && (() => {
        const usedStickers = new Set(Object.values(matchedScenes));
        const freeStickers = round.stickers.filter((s) => !usedStickers.has(s));
        return (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {round.targets.map((target) => {
                const matched = matchedScenes[target.id];
                const isHovered = activeZoneId === target.id;
                return (
                  <div
                    key={target.id}
                    data-drop-zone={target.id}
                    onClick={() => handleTapZone(target.id)}
                    className={`rounded-3xl border-2 p-4 flex flex-col items-center gap-3 transition ${
                      isHovered
                        ? "surface-water-glass border-sky-500 ring-4 ring-sky-200 scale-[1.03]"
                        : matched
                          ? "bg-success-50/90 border-success-400"
                          : "bg-white/85 border-white shadow-xs"
                    }`}
                  >
                    <div className="w-28 h-28 rounded-2xl bg-[#fffdf2] border border-amber-100/80 overflow-hidden p-1.5">
                      <img
                        src={target.image}
                        alt=""
                        className="w-full h-full object-contain pointer-events-none"
                      />
                    </div>
                    <div
                      className={`w-full min-h-[46px] rounded-2xl border-2 flex items-center justify-center px-3 py-1.5 ${
                        matched
                          ? "bg-success-100 border-success-400 text-success-950"
                          : "border-dashed border-slate-300 bg-slate-50/80 text-slate-400"
                      }`}
                    >
                      {matched ? (
                        <span className="storybook-font text-xl font-black inline-flex items-center gap-1">
                          <Check className="w-4 h-4 text-success-600" />
                          {matched}
                        </span>
                      ) : (
                        <span className="text-xs font-extrabold">스티커 자리</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 min-h-[60px]">
              {freeStickers.map((st) => {
                const payload: DragItemPayload = { id: `st-${st}`, label: st };
                const isLifted = draggingItemId === payload.id;
                const isPicked = selectedTapItem?.id === payload.id;
                return (
                  <button
                    key={st}
                    type="button"
                    style={{ touchAction: "none" }}
                    onPointerDown={(e) => startDrag(e, payload)}
                    className={`select-none min-h-[54px] px-6 py-2.5 rounded-2xl border-2 bg-white shadow-sm storybook-font text-xl font-black text-slate-900 cursor-grab active:cursor-grabbing transition ${
                      isLifted
                        ? "opacity-25 scale-95"
                        : isPicked
                          ? "border-sky-500 ring-4 ring-sky-200 scale-105"
                          : "border-sky-200 hover:border-sky-400 hover:scale-105"
                    }`}
                  >
                    {st}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* 5. BUBBLE TAP (Find Target Words OR Drag-to-Repair Broken Slot) */}
      {round.type === "bubble_tap" && round.mode === "find_target" && (
        <div className="space-y-3">
          <div className="rounded-3xl bg-white/80 border border-white p-6 flex flex-wrap items-center justify-center gap-3">
            {round.words.map((w, idx) => {
              const hit = tappedIndices.includes(idx);
              const colorCls =
                round.badgeColor === "rose"
                  ? "bg-danger-100 border-danger-500 text-danger-950"
                  : round.badgeColor === "emerald"
                    ? "bg-success-100 border-success-500 text-success-950"
                    : round.badgeColor === "amber"
                      ? "bg-amber-100 border-amber-500 text-amber-950"
                      : "bg-sky-100 border-sky-500 text-sky-950";
              return (
                <button
                  key={`${w}-${idx}`}
                  type="button"
                  disabled={feedbackState === "correct"}
                  onClick={() => {
                    if ((round.targetIndices || []).includes(idx)) {
                      const next = Array.from(new Set([...tappedIndices, idx]));
                      setTappedIndices(next);
                      setFeedbackState("idle");
                      playSoftTone(760, 0.12);
                      speakEnglish(w, 0.86, 1.05);
                      if (next.length >= (round.targetIndices || []).length) {
                        triggerSuccess();
                      }
                    } else {
                      triggerWrong();
                    }
                  }}
                  className={`min-h-[58px] px-5 py-3 rounded-full border-2 storybook-font text-xl md:text-2xl font-black transition ${
                    hit
                      ? `${colorCls} scale-105 shadow-sm`
                      : "bg-white hover:bg-sky-50 border-sky-200/80 text-slate-900 shadow-xs hover:-translate-y-0.5"
                  }`}
                >
                  {w}
                </button>
              );
            })}
          </div>
          <div className="text-center text-xs font-extrabold text-slate-600">
            찾은 단어 {tappedIndices.length} / {(round.targetIndices || []).length}
          </div>
        </div>
      )}

      {round.type === "bubble_tap" && round.mode === "fix_word" && (
        <div className="space-y-5">
          <div className="rounded-3xl bg-white/80 border border-white p-5 flex flex-wrap items-center justify-center gap-2.5">
            {round.words.map((tok, idx) => {
              if (idx === round.brokenIdx) {
                const isHovered = activeZoneId === "fix-slot";
                return (
                  <span
                    key={`fix-${idx}`}
                    data-drop-zone="fix-slot"
                    onClick={() => handleTapZone("fix-slot")}
                    className={`min-w-[100px] min-h-[52px] px-4 py-2 rounded-2xl border-2 storybook-font text-xl font-black inline-flex items-center justify-center transition ${
                      fixedWord
                        ? "bg-success-100 border-success-500 text-success-950"
                        : isHovered
                          ? "bg-sky-100 border-sky-500 ring-4 ring-sky-200 text-sky-900"
                          : "bg-danger-50 border-dashed border-danger-400 text-danger-700"
                    }`}
                  >
                    {fixedWord || tok}
                  </span>
                );
              }
              return (
                <span
                  key={`${tok}-${idx}`}
                  className="px-4 py-2 rounded-2xl bg-slate-100 storybook-font text-lg md:text-xl font-black text-slate-900"
                >
                  {tok}
                </span>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            {(round.fixChoices || []).map((opt) => {
              const payload: DragItemPayload = { id: `fx-${opt}`, label: opt };
              const isLifted = draggingItemId === payload.id;
              const isRight = opt === round.answer && feedbackState === "correct";
              return (
                <button
                  key={opt}
                  type="button"
                  style={{ touchAction: "none" }}
                  disabled={feedbackState === "correct"}
                  onPointerDown={(e) => startDrag(e, payload)}
                  className={`select-none min-h-[56px] px-6 py-3 rounded-2xl border-2 storybook-font text-lg md:text-xl font-black cursor-grab active:cursor-grabbing transition ${
                    isRight
                      ? "bg-success-100 border-success-500 text-success-950"
                      : pickedOption === opt && feedbackState === "wrong"
                        ? "bg-danger-50 border-danger-300 text-danger-800"
                        : isLifted
                          ? "opacity-25 scale-95"
                          : "bg-white hover:bg-sky-50 border-white hover:border-sky-300 text-slate-900 shadow-xs"
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 6. PICTURE CHOICE (Clean options — ZERO spoiler subKr) */}
      {round.type === "picture_choice" && (
        <div className="space-y-4">
          {round.image && (
            <div className="w-44 h-36 mx-auto rounded-3xl bg-[#fffdf2] border-2 border-white shadow-xs overflow-hidden p-2 flex items-center justify-center">
              <img src={round.image} alt="" className="w-full h-full object-contain" />
            </div>
          )}

          {round.sentenceWithBlank && (
            <div className="rounded-2xl bg-white/85 border border-white p-4 flex flex-wrap items-center justify-center gap-3">
              <span className="storybook-font text-2xl md:text-3xl font-black text-slate-900">
                {round.sentenceWithBlank}
              </span>
              <button
                type="button"
                onClick={() =>
                  speakEnglish(
                    round.sentenceWithBlank!.replace(/_{2,}/g, round.answer),
                    0.85,
                    1.05
                  )
                }
                className="p-2 rounded-full surface-water-glass text-sky-800"
                title="문장 들어보기"
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>
          )}

          <div
            className={`grid gap-3 ${
              round.options.length === 2 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1 sm:grid-cols-3"
            }`}
          >
            {round.options.map((opt) => {
              const isSelected = pickedOption === opt.value;
              const isRight = opt.value === round.answer && feedbackState === "correct";
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={feedbackState === "correct"}
                  onClick={() => {
                    setPickedOption(opt.value);
                    if (opt.value === round.answer) {
                      triggerSuccess(
                        round.sentenceWithBlank
                          ? round.sentenceWithBlank.replace(/_{2,}/g, opt.value)
                          : opt.value
                      );
                    } else {
                      triggerWrong();
                    }
                  }}
                  className={`min-h-[64px] p-4 rounded-2xl border-2 text-center transition flex items-center justify-center gap-2 ${
                    opt.image ? "flex-col" : ""
                  } ${
                    isRight
                      ? "bg-success-100 border-success-500 text-success-950 scale-[1.02]"
                      : isSelected && feedbackState === "wrong"
                        ? "bg-danger-50 border-danger-300 text-danger-800"
                        : "bg-white/90 hover:bg-white border-white hover:border-sky-300 text-slate-900 shadow-xs"
                  }`}
                >
                  {opt.image && (
                    <img
                      src={opt.image}
                      alt=""
                      className="w-20 h-20 rounded-2xl object-contain bg-[#fffdf2] p-1"
                    />
                  )}
                  <span className="storybook-font text-lg md:text-xl font-black">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Feedback Strip: Correct OR Popo Wrong Hint (ONLY on wrong attempt!) */}
      {feedbackState === "correct" && (
        <div className="rounded-2xl bg-success-100/90 border border-success-300 px-4 py-3 flex items-center gap-2.5 text-sm font-black text-success-900">
          <Check className="w-5 h-5 text-success-600 shrink-0" />
          <span>잘했어요! 다음 놀이로 넘어가요</span>
        </div>
      )}

      {feedbackState === "wrong" && (
        <button
          type="button"
          onClick={() => void speakPopoKorean(round.wrongHintKr)}
          className="w-full text-left rounded-2xl bg-amber-50 hover:bg-amber-100/80 border border-amber-300 px-4 py-3 flex items-center gap-3 transition"
        >
          <img
            src="/assets/popo-3d.jpg"
            alt="포포 힌트"
            className="w-10 h-10 rounded-full object-cover border-2 border-amber-300 shrink-0"
          />
          <span className="text-sm font-extrabold text-amber-950">{round.wrongHintKr}</span>
        </button>
      )}
    </div>
  );
};
