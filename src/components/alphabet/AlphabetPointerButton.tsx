import React from "react";

interface AlphabetPointerButtonProps {
  label: string;
  onClick: () => void;
  showPointer?: boolean;
  pointerText?: string;
  disabled?: boolean;
  icon?: React.ReactNode;
  className?: string;
}

export const AlphabetPointerButton: React.FC<AlphabetPointerButtonProps> = ({
  label,
  onClick,
  showPointer = true,
  pointerText = "여기 눌러요!",
  disabled = false,
  icon,
  className = ""
}) => {
  return (
    <div className="relative inline-flex flex-col items-center">
      {showPointer && !disabled && (
        <div
          aria-hidden="true"
          className="animate-guide-bob pointer-events-none mb-1.5 flex flex-col items-center"
        >
          <span className="bg-amber-400 text-slate-900 text-xs font-extrabold px-3 py-1 rounded-full shadow-md border border-amber-500/40 whitespace-nowrap">
            {pointerText}
          </span>
          <span className="w-0 h-0 border-l-[6px] border-r-[6px] border-t-[7px] border-l-transparent border-r-transparent border-t-amber-400 -mt-[1px]" />
        </div>
      )}
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        className={`btn-water-glass min-h-[56px] px-7 rounded-2xl text-lg font-extrabold inline-flex items-center justify-center gap-2 transition disabled:opacity-45 disabled:cursor-not-allowed ${className}`}
      >
        <span>{label}</span>
        {icon}
      </button>
    </div>
  );
};
