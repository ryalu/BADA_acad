import React from "react";

interface AnalogClockProps {
  hour: number;
  minute: number;
  size?: number;
  className?: string;
}

/**
 * Clean, crisp SVG analog clock matching BADA's warm-ivory & sky-blue palette.
 */
export const AnalogClock: React.FC<AnalogClockProps> = ({
  hour,
  minute,
  size = 210,
  className = ""
}) => {
  const safeHour = ((Number(hour) || 12) % 12 + 12) % 12;
  const safeMinute = ((Number(minute) || 0) % 60 + 60) % 60;
  const hourAngle = (safeHour + safeMinute / 60) * 30;
  const minuteAngle = safeMinute * 6;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 200 200"
      className={className}
      aria-label={`${safeHour === 0 ? 12 : safeHour}시 ${safeMinute}분 시계`}
    >
      {/* Outer ring */}
      <circle
        cx="100"
        cy="100"
        r="92"
        fill="#fdfaf2"
        stroke="#d6ccb6"
        strokeWidth="6"
      />
      <circle
        cx="100"
        cy="100"
        r="86"
        fill="#ffffff"
        stroke="#e5dcc9"
        strokeWidth="1.5"
      />

      {/* 60 subtle minute ticks & 12 hour ticks */}
      {Array.from({ length: 60 }, (_, i) => {
        const isHour = i % 5 === 0;
        const rad = ((i * 6 - 90) * Math.PI) / 180;
        const rOuter = 82;
        const rInner = isHour ? 73 : 78;
        const x1 = 100 + Math.cos(rad) * rInner;
        const y1 = 100 + Math.sin(rad) * rInner;
        const x2 = 100 + Math.cos(rad) * rOuter;
        const y2 = 100 + Math.sin(rad) * rOuter;
        return (
          <line
            key={i}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={isHour ? "#475569" : "#cbd5e1"}
            strokeWidth={isHour ? "2.6" : "1.2"}
            strokeLinecap="round"
          />
        );
      })}

      {/* Hour numbers 1..12 */}
      {Array.from({ length: 12 }, (_, idx) => {
        const num = idx + 1;
        const rad = ((num * 30 - 90) * Math.PI) / 180;
        const x = 100 + Math.cos(rad) * 60;
        const y = 100 + Math.sin(rad) * 60;
        return (
          <text
            key={num}
            x={x}
            y={y}
            textAnchor="middle"
            dominantBaseline="central"
            fill="#0f172a"
            fontSize="16"
            fontWeight="800"
            fontFamily="ui-sans-serif, system-ui, sans-serif"
          >
            {num}
          </text>
        );
      })}

      {/* Hour hand (short, deep navy) */}
      <g transform={`rotate(${hourAngle} 100 100)`}>
        <line
          x1="100"
          y1="106"
          x2="100"
          y2="56"
          stroke="#0f172a"
          strokeWidth="6.5"
          strokeLinecap="round"
        />
      </g>

      {/* Minute hand (long, sky blue) */}
      <g transform={`rotate(${minuteAngle} 100 100)`}>
        <line
          x1="100"
          y1="108"
          x2="100"
          y2="34"
          stroke="#0284c7"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
      </g>

      {/* Center cap */}
      <circle cx="100" cy="100" r="6" fill="#0284c7" stroke="#ffffff" strokeWidth="2" />
    </svg>
  );
};
