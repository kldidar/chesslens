import { Check, Star, type LucideIcon } from "lucide-react";
import type { Classification } from "./types";

/**
 * How a move class is shown (DESIGN_DIRECTION §3.2). Names live in the catalogue: classification.<class>
 * and classification.plural.<class>.
 *
 * Colour is a mark (an 8px square, a chart dot), never the move's text, and never the only signal: every
 * class also has its notation symbol or a drawn icon, and its word.
 */
export interface ClassificationMeta {
  /** The chess annotation symbol, shown as text in the mono face; null where notation has none. */
  symbol: string | null;
  /** A drawn icon for the classes chess notation does not mark. */
  icon: LucideIcon | null;
  /** The mark colour: a CSS variable from tokens.css. */
  mark: string;
  /** The colour for the symbol as text, checked at ≥ 4.5:1 on every surface of both themes. */
  ink: string;
  severity: number;
}

export const CLASSIFICATION: Record<Classification, ClassificationMeta> = {
  best: { symbol: null, icon: Star, mark: "var(--color-q-best)", ink: "var(--color-q-ink-best)", severity: 0 },
  excellent: {
    symbol: "!",
    icon: null,
    mark: "var(--color-q-excellent)",
    ink: "var(--color-secondary)",
    severity: 0,
  },
  good: { symbol: null, icon: Check, mark: "var(--color-q-good)", ink: "var(--color-secondary)", severity: 1 },
  forced: { symbol: "□", icon: null, mark: "var(--color-q-forced)", ink: "var(--color-secondary)", severity: 0 },
  inaccuracy: {
    symbol: "?!",
    icon: null,
    mark: "var(--color-q-inaccuracy)",
    ink: "var(--color-q-ink-inaccuracy)",
    severity: 2,
  },
  mistake: {
    symbol: "?",
    icon: null,
    mark: "var(--color-q-mistake)",
    ink: "var(--color-q-ink-mistake)",
    severity: 3,
  },
  blunder: {
    symbol: "??",
    icon: null,
    mark: "var(--color-q-blunder)",
    ink: "var(--color-q-ink-blunder)",
    severity: 4,
  },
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
