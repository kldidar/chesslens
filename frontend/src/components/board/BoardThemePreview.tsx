import { cn } from "../../lib/format";
import { BOARD_THEMES } from "../../lib/theme";
import type { BoardTheme } from "../../lib/types";
import { BOARD } from "../../styles/tokens.gen";
import { ARROW } from "../analysis/decorations";

const FILES = ["e", "f", "g", "h"] as const;
const RANKS = [8, 7, 6, 5] as const;
const S = 10; // one square in viewBox units

/** The scene: the queen has just come from h5 to h7 with check, and the engine's answer is Kf8. */
const PIECES = [
  { square: "g8", code: "bK" },
  { square: "f7", code: "bP" },
  { square: "g7", code: "bP" },
  { square: "h7", code: "wQ" },
] as const;
const LAST_MOVE = ["h5", "h7"];
const CHECKED = "g8";
const STUDIED = "f8";

function at(square: string) {
  return {
    x: FILES.indexOf(square[0] as (typeof FILES)[number]) * S,
    y: RANKS.indexOf(Number(square[1]) as (typeof RANKS)[number]) * S,
  };
}

/** a1 is dark: a square is light when its file index and rank add up to an even number. */
function isLight(square: string) {
  return (square.charCodeAt(0) - 97 + Number(square[1])) % 2 === 0;
}

function squareFill(square: string, theme: BoardTheme) {
  const light = isLight(square);
  if (square === CHECKED) return BOARD[light ? "check-light" : "check-dark"];
  if (LAST_MOVE.includes(square)) return BOARD[light ? "highlight-light" : "highlight-dark"];
  return BOARD_THEMES[theme][light ? "light" : "dark"];
}

/** Four corner brackets around a square: arms 26 % of the square, inset 6 %, ink over a light halo (§6). */
function reticlePath(square: string) {
  const { x, y } = at(square);
  const i = S * 0.06;
  const a = S * 0.26;
  const [l, t, r, b] = [x + i, y + i, x + S - i, y + S - i];
  return [
    `M${l} ${t + a}V${t}H${l + a}`,
    `M${r - a} ${t}H${r}V${t + a}`,
    `M${r} ${b - a}V${b}H${r - a}`,
    `M${l + a} ${b}H${l}V${b - a}`,
  ].join("");
}

/**
 * A 4 × 4 corner of a board in one theme, with every board decoration at once: last-move highlight, check,
 * the engine's arrow and the reticle on the studied square. Settings and the design-system page show it,
 * so a theme is judged with what will sit on it, not as two bare swatches. Decorative: the theme's name is
 * the accessible label of the control around it.
 */
export function BoardThemePreview({
  theme,
  size = 96,
  className,
}: {
  theme: BoardTheme;
  size?: number;
  className?: string;
}) {
  const from = at("g8");
  const to = at("f8");
  const arrowY = from.y + S / 2;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${S * 4} ${S * 4}`}
      className={cn("block shrink-0", className)}
      aria-hidden
    >
      {RANKS.flatMap((rank) =>
        FILES.map((file) => {
          const square = `${file}${rank}`;
          const { x, y } = at(square);
          return <rect key={square} x={x} y={y} width={S} height={S} fill={squareFill(square, theme)} />;
        }),
      )}
      {PIECES.map(({ square, code }) => {
        const { x, y } = at(square);
        return <image key={square} href={`/pieces/cburnett/${code}.svg`} x={x} y={y} width={S} height={S} />;
      })}
      <g fill={ARROW.best} stroke={ARROW.best}>
        <line x1={from.x + S * 0.5} y1={arrowY} x2={to.x + S * 0.86} y2={arrowY} strokeWidth={S * 0.18} />
        <path d={`M${to.x + S * 0.5} ${arrowY}l${S * 0.38} ${-S * 0.26}v${S * 0.52}z`} stroke="none" />
      </g>
      <path d={reticlePath(STUDIED)} fill="none" stroke={BOARD["piece-white-fill"]} strokeWidth={S * 0.14} />
      <path d={reticlePath(STUDIED)} fill="none" stroke={BOARD["piece-black-fill"]} strokeWidth={S * 0.07} />
    </svg>
  );
}
