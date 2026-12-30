/**
 * Pure mapping from (game, analysis, workspace state) → what the board should display.
 * Kept free of React so it can be unit-tested and reused by the mistake view.
 */
import type { CSSProperties } from "react";
import type { Translator } from "../../i18n/translate";
import { CLASSIFICATION, isError } from "../../lib/classification";
import { checkedKingSquare, uciSquares } from "../../lib/chess";
import type { GameDetail, MoveReport, PositionReport } from "../../lib/types";
import type { BoardView, Exploration } from "../../state/workspace";
import { explorationFen } from "../../state/workspace";

export interface BoardArrow {
  startSquare: string;
  endSquare: string;
  color: string;
}

export interface BoardDecorations {
  fen: string;
  arrows: BoardArrow[];
  squareStyles: Record<string, CSSProperties>;
  /** Plain-language description of what is drawn, announced to screen readers. */
  caption: string;
}

export const ARROW = {
  best: "rgba(63, 191, 143, 0.88)",
  refutation: "rgba(239, 79, 86, 0.85)",
  neutral: "rgba(122, 162, 255, 0.8)",
  probe: "rgba(63, 191, 143, 0.75)",
} as const;

const LAST_MOVE = "rgba(232, 197, 108, 0.38)";
const CHECK = "radial-gradient(circle, rgba(239,79,86,0.9) 0%, rgba(239,79,86,0.45) 45%, transparent 75%)";

/** The parts of a game the board needs (a full game or the public, shared one). */
export type BoardGame = Pick<GameDetail, "initial_fen" | "moves">;

export function fenAtPly(game: BoardGame, ply: number): string {
  if (ply <= 0) return game.initial_fen;
  return game.moves[ply - 1]?.fen_after ?? game.initial_fen;
}

function arrowFromUci(uci: string | null | undefined, color: string): BoardArrow | null {
  if (!uci || uci.length < 4) return null;
  const [from, to] = uciSquares(uci);
  return from === to ? null : { startSquare: from, endSquare: to, color };
}

function highlight(styles: Record<string, CSSProperties>, squares: string[], background: string) {
  for (const sq of squares) styles[sq] = { ...styles[sq], background };
}

function withCheck(fen: string, styles: Record<string, CSSProperties>) {
  const king = checkedKingSquare(fen);
  if (king) styles[king] = { ...styles[king], backgroundImage: CHECK };
}

export interface DecorationInput {
  game: BoardGame;
  ply: number;
  view: BoardView;
  showBestArrow: boolean;
  exploration: Exploration | null;
  positions: Map<number, PositionReport>;
  moves: Map<number, MoveReport>;
  /** Best move for the exploration position, from an engine probe. */
  probeBestUci?: string | null;
  /** Translates the screen-reader caption into the interface language. */
  t: Translator["t"];
}

export function boardDecorations(input: DecorationInput): BoardDecorations {
  const { game, ply, view, showBestArrow, exploration, positions, moves, t } = input;
  const styles: Record<string, CSSProperties> = {};

  const exploreFen = explorationFen(exploration);
  if (exploration && exploreFen) {
    const last = exploration.moves.at(-1);
    if (last) highlight(styles, uciSquares(last.uci), LAST_MOVE);
    withCheck(exploreFen, styles);
    const arrows: BoardArrow[] = [];
    const probe = showBestArrow ? arrowFromUci(input.probeBestUci, ARROW.probe) : null;
    if (probe) arrows.push(probe);
    return {
      fen: exploreFen,
      arrows,
      squareStyles: styles,
      caption: t("board.exploring", { moves: exploration.moves.map((m) => m.san).join(" ") }),
    };
  }

  const move = moves.get(ply);
  const gameMove = ply > 0 ? game.moves[ply - 1] : undefined;

  if (view === "compare" && move && gameMove) {
    // Position before the move: what was played vs what the engine preferred.
    const fen = fenAtPly(game, ply - 1);
    const arrows: BoardArrow[] = [];
    const playedColor = isError(move.classification) ? CLASSIFICATION[move.classification].hex : ARROW.neutral;
    const best = move.best && move.best.uci !== move.played.uci ? arrowFromUci(move.best.uci, ARROW.best) : null;
    if (best) arrows.push(best);
    const played = arrowFromUci(move.played.uci, playedColor);
    if (played) arrows.push(played);
    for (const a of move.annotations.filter((x) => x.line === "best")) {
      highlight(styles, a.squares, "rgba(63, 191, 143, 0.22)");
    }
    withCheck(fen, styles);
    const caption = best
      ? t("board.compareBest", { move: gameMove.san, played: move.played.san, best: move.best?.san ?? "" })
      : t("board.compareSame", { move: gameMove.san });
    return { fen, arrows, squareStyles: styles, caption };
  }

  const fen = fenAtPly(game, ply);
  if (gameMove) highlight(styles, uciSquares(gameMove.uci), LAST_MOVE);
  withCheck(fen, styles);
  const arrows: BoardArrow[] = [];

  if (view === "refutation" && move) {
    const reply = positions.get(ply)?.lines[0]?.moves_uci[0];
    const refutation = arrowFromUci(reply, ARROW.refutation);
    if (refutation) arrows.push(refutation);
    for (const a of move.annotations.filter((x) => x.line === "played")) {
      highlight(styles, a.squares, "rgba(239, 79, 86, 0.22)");
      for (const [from, to] of a.arrows) {
        if (!arrows.some((x) => x.startSquare === from && x.endSquare === to)) {
          arrows.push({ startSquare: from, endSquare: to, color: "rgba(240, 136, 62, 0.7)" });
        }
      }
    }
    return {
      fen,
      arrows,
      squareStyles: styles,
      caption: refutation
        ? t("board.refutation", { move: move.played.san })
        : t("board.after", { move: move.played.san }),
    };
  }

  if (showBestArrow) {
    const best = arrowFromUci(positions.get(ply)?.best_move, ARROW.best);
    if (best) arrows.push(best);
  }
  return {
    fen,
    arrows,
    squareStyles: styles,
    caption: gameMove ? t("board.position", { move: gameMove.san }) : t("board.start"),
  };
}
