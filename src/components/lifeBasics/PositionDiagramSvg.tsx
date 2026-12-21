import React from "react";
import type { PositionKey } from "../../data/lifeBasicsCurriculum";

interface PositionDiagramSvgProps {
  position: PositionKey;
  size?: number;
}

/**
 * Clean minimal spatial diagram showing a sky-blue ball relative to a warm-ivory box.
 * Lets learners visually identify prepositions without relying on Korean translation.
 */
export const PositionDiagramSvg: React.FC<PositionDiagramSvgProps> = ({
  position,
  size = 112
}) => {
  return (
    <svg width={size} height={size} viewBox="0 0 120 100" aria-hidden="true">
      {/* Ground line */}
      <line x1="8" y1="86" x2="112" y2="86" stroke="#e5dcc9" strokeWidth="2.5" strokeLinecap="round" />

      {position === "in" && (
        <>
          <rect x="34" y="42" width="52" height="44" rx="5" fill="#f5ebd6" stroke="#b49b72" strokeWidth="2.5" />
          <circle cx="60" cy="46" r="14" fill="#0284c7" stroke="#0369a1" strokeWidth="2" />
          <rect x="34" y="54" width="52" height="32" rx="4" fill="#f5ebd6" stroke="#b49b72" strokeWidth="2.5" />
        </>
      )}

      {position === "on" && (
        <>
          <rect x="34" y="46" width="52" height="40" rx="5" fill="#f5ebd6" stroke="#b49b72" strokeWidth="2.5" />
          <circle cx="60" cy="31" r="14" fill="#0284c7" stroke="#0369a1" strokeWidth="2" />
        </>
      )}

      {position === "under" && (
        <>
          <rect x="26" y="24" width="68" height="12" rx="3" fill="#f5ebd6" stroke="#b49b72" strokeWidth="2.5" />
          <line x1="32" y1="36" x2="32" y2="86" stroke="#b49b72" strokeWidth="4" strokeLinecap="round" />
          <line x1="88" y1="36" x2="88" y2="86" stroke="#b49b72" strokeWidth="4" strokeLinecap="round" />
          <circle cx="60" cy="71" r="14" fill="#0284c7" stroke="#0369a1" strokeWidth="2" />
        </>
      )}

      {position === "next_to" && (
        <>
          <rect x="22" y="44" width="44" height="42" rx="5" fill="#f5ebd6" stroke="#b49b72" strokeWidth="2.5" />
          <circle cx="84" cy="71" r="14" fill="#0284c7" stroke="#0369a1" strokeWidth="2" />
        </>
      )}

      {position === "between" && (
        <>
          <rect x="10" y="44" width="32" height="42" rx="5" fill="#f5ebd6" stroke="#b49b72" strokeWidth="2.5" />
          <circle cx="60" cy="71" r="14" fill="#0284c7" stroke="#0369a1" strokeWidth="2" />
          <rect x="78" y="44" width="32" height="42" rx="5" fill="#f5ebd6" stroke="#b49b72" strokeWidth="2.5" />
        </>
      )}

      {position === "behind" && (
        <>
          <circle cx="76" cy="48" r="14" fill="#0284c7" stroke="#0369a1" strokeWidth="2" />
          <rect x="34" y="42" width="48" height="44" rx="5" fill="#f5ebd6" stroke="#b49b72" strokeWidth="2.5" />
        </>
      )}

      {position === "in_front_of" && (
        <>
          <rect x="34" y="34" width="52" height="52" rx="5" fill="#f5ebd6" stroke="#b49b72" strokeWidth="2.5" />
          <circle cx="52" cy="72" r="14" fill="#0284c7" stroke="#0369a1" strokeWidth="2" />
        </>
      )}
    </svg>
  );
};
