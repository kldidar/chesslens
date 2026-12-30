import type { Classification } from "./types";

/** Display data for a move class. Names live in the catalogue: classification.<class> and classification.plural.<class>. */
export interface ClassificationMeta {
  symbol: string;
  /** CSS custom property holding the colour (see styles/index.css). */
  color: string;
  /** Literal colour for SVG attributes and canvas (CSS variables do not resolve there). */
  hex: string;
  severity: number;
}

export const CLASSIFICATION: Record<Classification, ClassificationMeta> = {
  best: { symbol: "★", color: "var(--color-q-best)", hex: "#3fbf8f", severity: 0 },
  excellent: { symbol: "!", color: "var(--color-q-excellent)", hex: "#7ccaa8", severity: 0 },
  good: { symbol: "✓", color: "var(--color-q-good)", hex: "#a7b0c0", severity: 1 },
  forced: { symbol: "□", color: "var(--color-q-forced)", hex: "#8c94a5", severity: 0 },
  inaccuracy: { symbol: "?!", color: "var(--color-q-inaccuracy)", hex: "#e9c252", severity: 2 },
  mistake: { symbol: "?", color: "var(--color-q-mistake)", hex: "#f0883e", severity: 3 },
  blunder: { symbol: "??", color: "var(--color-q-blunder)", hex: "#ef4f56", severity: 4 },
};

export const ERROR_CLASSES: Classification[] = ["inaccuracy", "mistake", "blunder"];

export function isError(c: Classification): boolean {
  return ERROR_CLASSES.includes(c);
}

/** Moves the coach can explain: errors, plus mates and wins that were missed or allowed. */
export function isExplainable(move: { classification: Classification; flags: readonly string[] }): boolean {
  return (
    isError(move.classification) ||
    move.flags.some((f) => f === "missed_mate" || f === "missed_opportunity" || f === "allowed_mate")
  );
}
