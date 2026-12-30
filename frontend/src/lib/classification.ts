import type { Classification, MoveFlag } from "./types";

export interface ClassificationMeta {
  label: string;
  symbol: string;
  /** CSS custom property holding the colour (see styles/index.css). */
  color: string;
  /** Literal colour for SVG attributes and canvas (CSS variables do not resolve there). */
  hex: string;
  severity: number;
}

export const CLASSIFICATION: Record<Classification, ClassificationMeta> = {
  best: { label: "Best", symbol: "★", color: "var(--color-q-best)", hex: "#3fbf8f", severity: 0 },
  excellent: { label: "Excellent", symbol: "!", color: "var(--color-q-excellent)", hex: "#7ccaa8", severity: 0 },
  good: { label: "Good", symbol: "✓", color: "var(--color-q-good)", hex: "#a7b0c0", severity: 1 },
  forced: { label: "Forced", symbol: "□", color: "var(--color-q-forced)", hex: "#8c94a5", severity: 0 },
  inaccuracy: { label: "Inaccuracy", symbol: "?!", color: "var(--color-q-inaccuracy)", hex: "#e9c252", severity: 2 },
  mistake: { label: "Mistake", symbol: "?", color: "var(--color-q-mistake)", hex: "#f0883e", severity: 3 },
  blunder: { label: "Blunder", symbol: "??", color: "var(--color-q-blunder)", hex: "#ef4f56", severity: 4 },
};

export const ERROR_CLASSES: Classification[] = ["inaccuracy", "mistake", "blunder"];

export const ERROR_PLURAL = { inaccuracy: "Inaccuracies", mistake: "Mistakes", blunder: "Blunders" } as const;

export function isError(c: Classification): boolean {
  return ERROR_CLASSES.includes(c);
}

export const FLAG_LABEL: Record<MoveFlag, { label: string; description: string }> = {
  missed_mate: { label: "Missed mate", description: "A forced mate was available and not played." },
  allowed_mate: { label: "Allowed mate", description: "This move allows a forced mate that best play avoided." },
  missed_opportunity: {
    label: "Missed chance",
    description: "The opponent had just erred, and this move did not take advantage of it.",
  },
  critical: { label: "Critical", description: "Only one move kept the evaluation — the alternatives were much worse." },
  only_move: { label: "Only move", description: "A critical position where the single good move was found." },
  defensive_resource: {
    label: "Defensive resource",
    description: "A critical moment for the side that was not better.",
  },
  swing: { label: "Big swing", description: "The evaluation changed sharply on this move." },
};

export const MOTIF_LABEL: Record<string, string> = {
  hanging_piece: "Hanging piece",
  fork: "Fork",
  double_attack: "Double attack",
  pin: "Pin",
  skewer: "Skewer",
  discovered_attack: "Discovered attack",
  back_rank: "Back-rank mate",
  allowed_mate: "Allows mate",
  missed_mate: "Missed mate",
  material_loss: "Material loss",
  material_gain: "Material gain",
  king_exposure: "King exposure",
};

export function motifLabel(motif: string): string {
  return MOTIF_LABEL[motif] ?? motif.replaceAll("_", " ");
}

/** Moves the coach can explain: errors, plus mates and wins that were missed or allowed. */
export function isExplainable(move: { classification: Classification; flags: readonly string[] }): boolean {
  return (
    isError(move.classification) ||
    move.flags.some((f) => f === "missed_mate" || f === "missed_opportunity" || f === "allowed_mate")
  );
}
