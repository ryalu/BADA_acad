import React from "react";
import type { ShapeKey } from "../../data/lifeBasicsCurriculum";

interface ShapeSvgProps {
  shape: ShapeKey;
  color?: string;
  size?: number;
  stroke?: string;
}

export const ShapeSvg: React.FC<ShapeSvgProps> = ({
  shape,
  color = "#0284c7",
  size = 64,
  stroke = "#334155"
}) => {
  const needsBorder = color.toLowerCase() === "#ffffff";
  const sColor = needsBorder ? "#94a3b8" : stroke;
  const sWidth = needsBorder ? 2.5 : 0;

  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      {shape === "circle" && (
        <circle cx="50" cy="50" r="38" fill={color} stroke={sColor} strokeWidth={sWidth} />
      )}
      {shape === "square" && (
        <rect x="16" y="16" width="68" height="68" rx="6" fill={color} stroke={sColor} strokeWidth={sWidth} />
      )}
      {shape === "triangle" && (
        <polygon points="50,14 88,84 12,84" fill={color} stroke={sColor} strokeWidth={sWidth} strokeLinejoin="round" />
      )}
      {shape === "rectangle" && (
        <rect x="10" y="26" width="80" height="48" rx="6" fill={color} stroke={sColor} strokeWidth={sWidth} />
      )}
      {shape === "star" && (
        <polygon
          points="50,10 61,36 90,38 68,57 75,85 50,70 25,85 32,57 10,38 39,36"
          fill={color}
          stroke={sColor}
          strokeWidth={sWidth}
          strokeLinejoin="round"
        />
      )}
      {shape === "heart" && (
        <path
          d="M50 84 C50 84 14 60 14 34 C14 21 24 14 35 14 C42 14 47 18 50 24 C53 18 58 14 65 14 C76 14 86 21 86 34 C86 60 50 84 50 84 Z"
          fill={color}
          stroke={sColor}
          strokeWidth={sWidth}
          strokeLinejoin="round"
        />
      )}
      {shape === "oval" && (
        <ellipse cx="50" cy="50" rx="40" ry="26" fill={color} stroke={sColor} strokeWidth={sWidth} />
      )}
      {shape === "diamond" && (
        <polygon points="50,10 86,50 50,90 14,50" fill={color} stroke={sColor} strokeWidth={sWidth} strokeLinejoin="round" />
      )}
    </svg>
  );
};
