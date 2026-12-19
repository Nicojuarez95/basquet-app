import React from "react";

// Dígitos de 7 segmentos dibujados en SVG, como un tablero LED real.
const SEGMENTS = {
  a: "10,7 15,2 45,2 50,7 45,12 15,12",
  g: "10,50 15,45 45,45 50,50 45,55 15,55",
  d: "10,93 15,88 45,88 50,93 45,98 15,98",
  f: "8,9 13,14 13,43 8,48 3,43 3,14",
  b: "52,9 57,14 57,43 52,48 47,43 47,14",
  e: "8,52 13,57 13,86 8,91 3,86 3,57",
  c: "52,52 57,57 57,86 52,91 47,86 47,57",
};

const DIGITS = {
  0: "abcdef",
  1: "bc",
  2: "abged",
  3: "abgcd",
  4: "fgbc",
  5: "afgcd",
  6: "afgecd",
  7: "abc",
  8: "abcdefg",
  9: "abcdfg",
  "-": "g",
  " ": "",
};

export const LED_COLORS = {
  red: "#ff3b30",
  amber: "#ffb020",
  green: "#3ddc68",
  white: "#f1f5f9",
};

const DIGIT_W = 60;
const GAP = 10;
const SEP_W = 22;

export default function Led({ value, color = "red", className = "", dim = false, label, height }) {
  const fill = LED_COLORS[color] ?? color;
  const chars = String(value).split("");
  let x = 0;
  const parts = chars.map((ch, i) => {
    const at = x;
    if (ch === ":" || ch === ".") {
      x += SEP_W + GAP;
      return (
        <g key={i} transform={`translate(${at},0)`} fill={fill}>
          {ch === ":" ? (
            <>
              <circle cx={SEP_W / 2} cy="32" r="6" />
              <circle cx={SEP_W / 2} cy="68" r="6" />
            </>
          ) : (
            <circle cx={SEP_W / 2} cy="92" r="6" />
          )}
        </g>
      );
    }
    x += DIGIT_W + GAP;
    const on = DIGITS[ch] ?? "";
    return (
      <g key={i} transform={`translate(${at},0)`}>
        {Object.entries(SEGMENTS).map(([name, points]) => (
          <polygon key={name} points={points} fill={fill} opacity={on.includes(name) ? 1 : 0.07} />
        ))}
      </g>
    );
  });
  const width = Math.max(1, x - GAP);
  return (
    <svg
      viewBox={`0 0 ${width} 100`}
      className={className}
      role="img"
      aria-label={label ?? String(value)}
      style={{
        height,
        width: "auto",
        display: "block",
        maxWidth: "100%",
        filter: `drop-shadow(0 0 0.35em ${fill}88)`,
        opacity: dim ? 0.35 : 1,
        transform: "skewX(-4deg)",
      }}
    >
      {parts}
    </svg>
  );
}

// Fila de puntitos de faltas: se encienden de a una y la quinta (roja) es la expulsión.
export function FoulDots({ count, total = 5, size = "0.6em", reverse = false, className = "" }) {
  const dots = Array.from({ length: total }, (_, i) => {
    const lit = i < count;
    const last = i === total - 1;
    const color = !lit ? "#1e293b" : last || count >= total ? LED_COLORS.red : LED_COLORS.amber;
    return (
      <span
        key={i}
        style={{
          width: size,
          height: size,
          background: color,
          boxShadow: lit ? `0 0 0.5em ${color}` : "none",
        }}
        className="inline-block rounded-full"
      />
    );
  });
  return (
    <span
      className={`inline-flex items-center gap-[0.35em] ${reverse ? "flex-row-reverse" : ""} ${className}`}
      role="img"
      aria-label={`${count} de ${total} faltas`}
    >
      {dots}
    </span>
  );
}
