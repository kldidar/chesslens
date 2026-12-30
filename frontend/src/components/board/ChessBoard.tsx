import { useReducedMotion } from "motion/react";
import { useMemo, useState, type CSSProperties } from "react";
import { Chessboard, type PieceRenderObject } from "react-chessboard";
import { tryMove, type LegalMoveResult } from "../../lib/chess";
import { BOARD_THEMES } from "../../lib/theme";
import type { BoardTheme, Side } from "../../lib/types";
import type { BoardArrow } from "../analysis/decorations";

const PIECE_CODES = ["wP", "wN", "wB", "wR", "wQ", "wK", "bP", "bN", "bB", "bR", "bQ", "bK"] as const;

// cburnett set (Colin M.L. Burnett) — see docs/licensing.md.
const PIECES: PieceRenderObject = Object.fromEntries(
  PIECE_CODES.map((code) => [
    code,
    (props?: { svgStyle?: CSSProperties }) => (
      <img
        src={`/pieces/cburnett/${code}.svg`}
        alt=""
        draggable={false}
        style={{ width: "100%", height: "100%", ...props?.svgStyle }}
      />
    ),
  ]),
);

export interface ChessBoardProps {
  id: string;
  fen: string;
  orientation: Side;
  theme?: BoardTheme;
  arrows?: BoardArrow[];
  squareStyles?: Record<string, CSSProperties>;
  /** When given, the user may move pieces (drag or click-click); only legal moves are accepted. */
  onMove?: (move: LegalMoveResult) => void;
  caption?: string;
}

export function ChessBoard({
  id,
  fen,
  orientation,
  theme = "ivory",
  arrows = [],
  squareStyles = {},
  onMove,
  caption,
}: ChessBoardProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const colours = BOARD_THEMES[theme];
  const reduced = useReducedMotion() ?? false;

  // Clear a click-selection when the position changes underneath it (render-time state adjustment).
  const [selectionFen, setSelectionFen] = useState(fen);
  if (selectionFen !== fen) {
    setSelectionFen(fen);
    setSelected(null);
  }

  const styles = useMemo(() => {
    if (!selected) return squareStyles;
    return {
      ...squareStyles,
      [selected]: { ...squareStyles[selected], boxShadow: "inset 0 0 0 3px rgba(239,192,98,0.9)" },
    };
  }, [selected, squareStyles]);

  function attempt(from: string, to: string): boolean {
    if (!onMove) return false;
    const result = tryMove(fen, from, to);
    if (!result) return false;
    onMove(result);
    return true;
  }

  return (
    <figure className="m-0 w-full">
      <div className="aspect-square w-full overflow-hidden rounded-xl shadow-[0_30px_60px_-30px_rgb(0_0_0/0.8)] ring-1 ring-black/40">
        <Chessboard
          options={{
            id,
            position: fen,
            boardOrientation: orientation,
            pieces: PIECES,
            arrows,
            squareStyles: styles,
            lightSquareStyle: { backgroundColor: colours.light },
            darkSquareStyle: { backgroundColor: colours.dark },
            lightSquareNotationStyle: { color: colours.dark, fontWeight: 600, fontSize: "11px" },
            darkSquareNotationStyle: { color: colours.light, fontWeight: 600, fontSize: "11px" },
            dropSquareStyle: { boxShadow: "inset 0 0 0 3px rgba(239,192,98,0.75)" },
            animationDurationInMs: reduced ? 0 : 180,
            showAnimations: !reduced,
            allowDragging: Boolean(onMove),
            allowDrawingArrows: true,
            clearArrowsOnPositionChange: true,
            onPieceDrop: ({ sourceSquare, targetSquare }) => {
              setSelected(null);
              return targetSquare ? attempt(sourceSquare, targetSquare) : false;
            },
            onSquareClick: ({ square, piece }) => {
              if (!onMove) return;
              if (selected && selected !== square && attempt(selected, square)) {
                setSelected(null);
                return;
              }
              setSelected(piece && selected !== square ? square : null);
            },
          }}
        />
      </div>
      {caption && (
        <figcaption className="sr-only" aria-live="polite">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}
