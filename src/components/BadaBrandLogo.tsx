import React from "react";

interface BadaBrandLogoProps {
  size?: "sm" | "md" | "lg";
  showTagline?: boolean;
  showAvatar?: boolean;
  onClick?: () => void;
  className?: string;
}

interface BadaHighlightPhraseProps {
  text: string;
  emphasisChars?: string[];
  underline?: boolean;
  className?: string;
}

/**
 * Renders a short Korean phrase with muted Popo blush-pink dots (and optional underline)
 * placed strictly above the specified emphasis characters (e.g. "바" and "다").
 */
export const BadaHighlightPhrase: React.FC<BadaHighlightPhraseProps> = ({
  text,
  emphasisChars = ["바", "다"],
  underline = false,
  className = ""
}) => {
  const chars = Array.from(text);
  const marked = new Set<number>();

  // Highlight first occurrence of each emphasis character to stay restrained and clean.
  for (const target of emphasisChars) {
    const idx = chars.indexOf(target);
    if (idx !== -1) marked.add(idx);
  }

  return (
    <span className={`inline-flex items-baseline whitespace-nowrap ${className}`}>
      {chars.map((ch, idx) => {
        if (ch === " ") {
          return (
            <span key={idx} className="inline-block w-[0.28em]">
              {"\u00A0"}
            </span>
          );
        }
        if (!marked.has(idx)) {
          return <span key={idx}>{ch}</span>;
        }
        return (
          <span key={idx} className="relative inline-flex flex-col items-center leading-none">
            <span
              aria-hidden="true"
              className="absolute -top-[0.42em] left-1/2 -translate-x-1/2 w-[0.26em] h-[0.26em] min-w-[4px] min-h-[4px] rounded-full bg-[#e87a90]"
            />
            <span
              className={
                underline
                  ? "relative pb-[2px] border-b-[2px] border-[#f29cb0] text-[#0f172a] font-bold"
                  : "text-[#0f172a] font-bold"
              }
            >
              {ch}
            </span>
          </span>
        );
      })}
    </span>
  );
};

export const BadaBrandLogo: React.FC<BadaBrandLogoProps> = ({
  size = "md",
  showTagline = false,
  showAvatar = true,
  onClick,
  className = ""
}) => {
  const avatarClass =
    size === "sm"
      ? "w-8 h-8"
      : size === "lg"
        ? "w-12 h-12"
        : "w-10 h-10";

  const wordmarkClass =
    size === "sm"
      ? "text-[17px]"
      : size === "lg"
        ? "text-[26px]"
        : "text-[21px]";

  const dropletSize =
    size === "sm"
      ? { w: 18, h: 10 }
      : size === "lg"
        ? { w: 28, h: 15 }
        : { w: 22, h: 12 };

  const taglineClass =
    size === "sm"
      ? "text-[10px]"
      : size === "lg"
        ? "text-[12px]"
        : "text-[10.5px]";

  const content = (
    <span className={`inline-flex items-center gap-2.5 select-none group ${className}`}>
      {showAvatar && (
        <span
          className={`${avatarClass} rounded-full overflow-hidden border border-[#d8ceb8] bg-white shrink-0 transition-transform duration-300 group-hover:scale-105`}
        >
          <img
            src="/assets/popo-3d.jpg"
            alt="바다영어 포포"
            className="w-full h-full object-cover"
          />
        </span>
      )}
      <span className="inline-flex flex-col items-start leading-none">
        <span
          className={`${wordmarkClass} font-extrabold tracking-[-0.03em] text-[#0f172a] inline-flex items-baseline`}
          style={{ fontFamily: "'Nunito', 'Noto Sans KR', sans-serif" }}
        >
          <span>바</span>
          <span className="relative inline-block">
            <svg
              aria-hidden="true"
              width={dropletSize.w}
              height={dropletSize.h}
              viewBox="0 0 24 13"
              fill="none"
              className="absolute -top-[0.44em] left-1/2 -translate-x-1/2 pointer-events-none overflow-visible"
            >
              <circle
                cx="5"
                cy="8.5"
                r="2.1"
                fill="#38bdf8"
                className="landing-droplet-1"
              />
              <circle
                cx="12"
                cy="3.5"
                r="2.6"
                fill="#0284c7"
                className="landing-droplet-2"
              />
              <circle
                cx="19"
                cy="8"
                r="1.8"
                fill="#f29cb0"
                className="landing-droplet-3"
              />
            </svg>
            다
          </span>
          <span className="text-[#0284c7]">영어</span>
        </span>
        {showTagline && (
          <span
            className={`${taglineClass} font-medium tracking-[-0.01em] text-slate-500 mt-[6px] pl-[1px]`}
          >
            <BadaHighlightPhrase text="바른 기초로 다지는" />
          </span>
        )}
      </span>
    </span>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label="바다영어 홈으로 이동"
        className="inline-flex items-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284c7]/40 rounded-xl"
      >
        {content}
      </button>
    );
  }

  return content;
};
