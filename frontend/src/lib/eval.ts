/**
 * Evaluation helpers. Mirrors backend `domain/evaluation.py` so the graph, the eval bar and the
 * stored per-move win percentages agree exactly (Lichess logistic fit, cp clamped to ±1000).
 */
import type { Translator } from "../i18n/translate";
import type { Eval, Side } from "./types";

const K = 0.00368208;
const CP_CLAMP = 1000;

export function winPercentFromCp(cp: number): number {
  const clamped = Math.max(-CP_CLAMP, Math.min(CP_CLAMP, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-K * clamped)) - 1);
}

/** White's expected score (0–100) for a White-relative evaluation. */
export function whiteWinPercent(evaluation: Eval): number {
  if (evaluation.mate !== null) {
    if (evaluation.mate === 0) {
      if (evaluation.winner === "white") return 100;
      if (evaluation.winner === "black") return 0;
      return 50;
    }
    return evaluation.mate > 0 ? 100 : 0;
  }
  if (evaluation.cp !== null) return winPercentFromCp(evaluation.cp);
  // Drawn terminal position (stalemate, insufficient material…) is stored as cp 0, but be safe.
  return 50;
}

export function isMate(evaluation: Eval): boolean {
  return evaluation.mate !== null;
}

/** Which side the mate is for, if any. */
export function mateSide(evaluation: Eval): Side | null {
  if (evaluation.mate === null) return null;
  if (evaluation.mate === 0) return evaluation.winner;
  return evaluation.mate > 0 ? "white" : "black";
}

/** Human formatting: "+0.53", "−1.20", "0.00", "M3", "−M2", "1-0", "0-1". */
export function formatEval(evaluation: Eval): string {
  if (evaluation.mate !== null) {
    if (evaluation.mate === 0) {
      if (evaluation.winner === "white") return "1-0";
      if (evaluation.winner === "black") return "0-1";
      return "½-½";
    }
    return evaluation.mate > 0 ? `M${evaluation.mate}` : `−M${Math.abs(evaluation.mate)}`;
  }
  if (evaluation.cp === null) return "–";
  const pawns = evaluation.cp / 100;
  if (Math.abs(pawns) < 0.005) return "0.00";
  return `${pawns > 0 ? "+" : "−"}${Math.abs(pawns).toFixed(2)}`;
}

/** Short spoken description for screen readers. Pawn counts keep a decimal point, like the evaluation itself. */
export function describeEval(evaluation: Eval, t: Translator["t"]): string {
  if (evaluation.mate !== null) {
    if (evaluation.mate === 0) return evaluation.winner ? t(`eval.checkmate.${evaluation.winner}`) : t("eval.gameOver");
    const side = evaluation.mate > 0 ? "white" : "black";
    return t(`eval.mates.${side}`, { count: Math.abs(evaluation.mate) });
  }
  if (evaluation.cp === null) return t("eval.none");
  if (Math.abs(evaluation.cp) < 30) return t("eval.equal", { eval: formatEval(evaluation) });
  const pawns = Math.abs(evaluation.cp / 100).toFixed(1);
  return t(evaluation.cp > 0 ? "eval.better.white" : "eval.better.black", { pawns });
}

/** Mover-relative win percentage. */
export function moverWinPercent(evaluation: Eval, mover: Side): number {
  const white = whiteWinPercent(evaluation);
  return mover === "white" ? white : 100 - white;
}
