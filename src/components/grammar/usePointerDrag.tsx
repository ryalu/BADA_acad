import React, { useCallback, useEffect, useRef, useState } from "react";

export interface DragItemPayload {
  id: string;
  label: string;
  image?: string;
}

export interface ActiveDragState {
  item: DragItemPayload;
  x: number;
  y: number;
  startedDrag: boolean;
  activeZoneId: string | null;
}

interface UsePointerDragOptions {
  disabled?: boolean;
  onDrop: (item: DragItemPayload, zoneId: string) => void;
  onTap?: (item: DragItemPayload) => void;
}

function findDropZoneAt(clientX: number, clientY: number): string | null {
  if (typeof document === "undefined") return null;
  const elements = document.elementsFromPoint(clientX, clientY);
  for (const el of elements) {
    const zoneEl = (el as HTMLElement).closest?.("[data-drop-zone]") as HTMLElement | null;
    if (zoneEl?.dataset?.dropZone) {
      return zoneEl.dataset.dropZone;
    }
  }
  return null;
}

/**
 * Smooth cross-device (mouse + touch) pointer drag-and-drop controller
 * that also treats short (<6px) presses as taps for effortless kid interaction.
 */
export function usePointerDrag({ disabled = false, onDrop, onTap }: UsePointerDragOptions) {
  const [dragState, setDragState] = useState<ActiveDragState | null>(null);
  const internalRef = useRef<{
    item: DragItemPayload;
    startX: number;
    startY: number;
    startedDrag: boolean;
    activeZoneId: string | null;
  } | null>(null);

  const onDropRef = useRef(onDrop);
  const onTapRef = useRef(onTap);
  onDropRef.current = onDrop;
  onTapRef.current = onTap;

  useEffect(() => {
    if (!dragState) return;

    const handleMove = (ev: PointerEvent) => {
      const cur = internalRef.current;
      if (!cur) return;
      const dx = ev.clientX - cur.startX;
      const dy = ev.clientY - cur.startY;
      const movedFar = cur.startedDrag || Math.hypot(dx, dy) >= 6;
      const zoneId = movedFar ? findDropZoneAt(ev.clientX, ev.clientY) : null;
      cur.startedDrag = movedFar;
      cur.activeZoneId = zoneId;
      setDragState({
        item: cur.item,
        x: ev.clientX,
        y: ev.clientY,
        startedDrag: movedFar,
        activeZoneId: zoneId
      });
    };

    const handleUp = (ev: PointerEvent) => {
      const cur = internalRef.current;
      internalRef.current = null;
      setDragState(null);
      if (!cur) return;

      if (cur.startedDrag) {
        const finalZone = findDropZoneAt(ev.clientX, ev.clientY) || cur.activeZoneId;
        if (finalZone) {
          onDropRef.current(cur.item, finalZone);
        }
      } else {
        onTapRef.current?.(cur.item);
      }
    };

    const handleCancel = () => {
      internalRef.current = null;
      setDragState(null);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleCancel);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleCancel);
    };
  }, [Boolean(dragState)]);

  const startDrag = useCallback(
    (e: React.PointerEvent, item: DragItemPayload) => {
      if (disabled) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      internalRef.current = {
        item,
        startX: e.clientX,
        startY: e.clientY,
        startedDrag: false,
        activeZoneId: null
      };
      setDragState({
        item,
        x: e.clientX,
        y: e.clientY,
        startedDrag: false,
        activeZoneId: null
      });
    },
    [disabled]
  );

  return {
    dragState,
    activeZoneId: dragState?.startedDrag ? dragState.activeZoneId : null,
    draggingItemId: dragState?.startedDrag ? dragState.item.id : null,
    startDrag
  };
}

export const DragFloatingGhost: React.FC<{ dragState: ActiveDragState | null }> = ({ dragState }) => {
  if (!dragState || !dragState.startedDrag) return null;
  const { item, x, y } = dragState;
  return (
    <div
      aria-hidden="true"
      className={`fixed z-50 pointer-events-none select-none flex items-center surface-water-glass border-2 border-sky-400 shadow-xl ${
        item.image
          ? "flex-col gap-1.5 p-3 rounded-3xl"
          : "gap-2 px-4 py-2.5 rounded-2xl"
      }`}
      style={{
        left: x,
        top: y,
        transform: "translate(-50%, -70%) rotate(-2deg) scale(1.06)"
      }}
    >
      {item.image && (
        <img
          src={item.image}
          alt=""
          className="w-16 h-16 rounded-2xl object-contain bg-[#fffdf2] border border-white p-1 shrink-0"
        />
      )}
      <span className="storybook-font text-base sm:text-lg font-black text-slate-900 whitespace-nowrap">
        {item.label}
      </span>
    </div>
  );
};
