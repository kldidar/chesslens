import { Chess } from "chess.js";
import type { Side } from "./types";

export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export function sideToMove(fen: string): Side {
  return fen.split(" ")[1] === "b" ? "black" : "white";
}

export function fullmoveNumber(fen: string): number {
  const n = Number.parseInt(fen.split(" ")[5] ?? "1", 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

/** Colour of the side that played the move at `ply` (1-based) in a game starting from `initialFen`. */
export function moverOfPly(ply: number, initialFen: string): Side {
  const blackStarts = sideToMove(initialFen) === "black";
  const odd = ply % 2 === 1;
  return odd !== blackStarts ? "white" : "black";
}

/** Move-number prefix for the move at `ply`, e.g. "12." for White, "12…" for Black. */
export function moveNumberLabel(ply: number, initialFen: string): string {
  const startNumber = fullmoveNumber(initialFen);
  const blackStarts = sideToMove(initialFen) === "black";
  const index = ply - 1 + (blackStarts ? 1 : 0);
  const number = startNumber + Math.floor(index / 2);
  return moverOfPly(ply, initialFen) === "white" ? `${number}.` : `${number}…`;
}

export function uciSquares(uci: string): [string, string] {
  return [uci.slice(0, 2), uci.slice(2, 4)];
}

/** Render a SAN line with move numbers starting from `fen` ("12. Nf3 Nc6 13. Bb5" / "12… Nc6 13. Bb5"). */
export function numberedLine(fen: string, sans: readonly string[]): { label: string | null; san: string }[] {
  let number = fullmoveNumber(fen);
  let side = sideToMove(fen);
  return sans.map((san, i) => {
    let label: string | null = null;
    if (side === "white") label = `${number}.`;
    else if (i === 0) label = `${number}…`;
    if (side === "black") number += 1;
    side = side === "white" ? "black" : "white";
    return { label, san };
  });
}

export interface LegalMoveResult {
  san: string;
  uci: string;
  fen: string;
}

/** Validate a user move on `fen`. Promotions default to a queen unless given. Returns null if illegal. */
export function tryMove(fen: string, from: string, to: string, promotion?: string): LegalMoveResult | null {
  const chess = new Chess(fen);
  const piece = chess.get(from as Parameters<Chess["get"]>[0]);
  if (!piece) return null;
  const isPromotion = piece.type === "p" && (to[1] === "8" || to[1] === "1");
  try {
    const move = chess.move({ from, to, ...(isPromotion ? { promotion: promotion ?? "q" } : {}) });
    return { san: move.san, uci: move.from + move.to + (move.promotion ?? ""), fen: chess.fen() };
  } catch {
    return null;
  }
}

/** Squares of the king of the side to move when it is in check (for highlighting). */
export function checkedKingSquare(fen: string): string | null {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return null;
  }
  if (!chess.inCheck()) return null;
  const turn = chess.turn();
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell && cell.type === "k" && cell.color === turn) return cell.square;
    }
  }
  return null;
}
