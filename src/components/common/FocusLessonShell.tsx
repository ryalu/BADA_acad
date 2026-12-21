import React from "react";
import { X } from "lucide-react";

interface FocusLessonShellProps {
  onExit: () => void;
  current: number;
  total: number;
  exitLabel?: string;
  children: React.ReactNode;
}

export const FocusLessonShell: React.FC<FocusLessonShellProps> = ({
  onExit,
  current,
  total,
  exitLabel = "나가기",
  children
}) => {
  const safeTotal = Math.max(1, total);
  const clampedCurrent = Math.max(0, Math.min(safeTotal, current));
  const pct = Math.round((clampedCurrent / safeTotal) * 100);

  return (
    <div className="max-w-xl mx-auto w-full min-h-[calc(100vh-5rem)] flex flex-col justify-between py-2 sm:py-4 gap-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onExit}
          className="px-3 py-1.5 rounded-full bg-white/85 hover:bg-white border border-[#e5dcc9] text-xs font-bold text-slate-700 inline-flex items-center gap-1 cursor-pointer shrink-0 transition"
        >
          <X className="w-3.5 h-3.5" />
          <span>{exitLabel}</span>
        </button>

        <div className="flex-1 h-2.5 rounded-full bg-slate-200/80 overflow-hidden">
          <div
            className="h-full rounded-full bg-sky-600 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>

        <span className="text-xs font-bold text-slate-600 tabular-nums shrink-0 min-w-[2.75rem] text-right">
          {clampedCurrent} / {safeTotal}
        </span>
      </div>

      <div className="flex-1 flex flex-col justify-center">{children}</div>
    </div>
  );
};
