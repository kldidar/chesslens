/**
 * Single source of truth for the analysis workspace: which ply is shown, board orientation,
 * autoplay, how the current move is visualised, and an optional exploration line.
 *
 * Board, move list, eval graph, engine panel and keyboard shortcuts all read and write this
 * store, which is what keeps them synchronised.
 */
import { create } from "zustand";
import type { LegalMoveResult } from "../lib/chess";
import type { Side } from "../lib/types";

/** How the move that led to the current ply is drawn on the board. */
export type BoardView =
  | "position" // the position after the move, last move highlighted
  | "compare" // the position before the move: played move vs engine best move
  | "refutation"; // the position after the move with the opponent's best reply

export interface Exploration {
  /** Game ply the exploration branches from. */
  fromPly: number;
  baseFen: string;
  moves: LegalMoveResult[];
}

interface WorkspaceState {
  ply: number;
  maxPly: number;
  orientation: Side;
  autoplay: boolean;
  view: BoardView;
  showBestArrow: boolean;
  exploration: Exploration | null;

  reset: (maxPly: number, orientation: Side, ply?: number) => void;
  goTo: (ply: number) => void;
  next: () => void;
  prev: () => void;
  first: () => void;
  last: () => void;
  flip: () => void;
  setAutoplay: (on: boolean) => void;
  setView: (view: BoardView) => void;
  setShowBestArrow: (on: boolean) => void;
  explore: (fromPly: number, baseFen: string, move: LegalMoveResult) => void;
  undoExplore: () => void;
  exitExploration: () => void;
}

const clamp = (ply: number, maxPly: number) => Math.max(0, Math.min(maxPly, Math.round(ply)));

export const useWorkspace = create<WorkspaceState>()((set, get) => ({
  ply: 0,
  maxPly: 0,
  orientation: "white",
  autoplay: false,
  view: "position",
  showBestArrow: true,
  exploration: null,

  reset: (maxPly, orientation, ply = 0) =>
    set({ maxPly, orientation, ply: clamp(ply, maxPly), autoplay: false, view: "position", exploration: null }),

  goTo: (ply) => set({ ply: clamp(ply, get().maxPly), exploration: null }),
  next: () => {
    const { ply, maxPly, exploration } = get();
    if (exploration) return;
    if (ply >= maxPly) set({ autoplay: false });
    else set({ ply: ply + 1 });
  },
  prev: () => {
    const { ply, exploration } = get();
    if (exploration) {
      get().undoExplore();
      return;
    }
    set({ ply: Math.max(0, ply - 1), autoplay: false });
  },
  first: () => set({ ply: 0, autoplay: false, exploration: null }),
  last: () => set({ ply: get().maxPly, autoplay: false, exploration: null }),
  flip: () => set({ orientation: get().orientation === "white" ? "black" : "white" }),
  setAutoplay: (on) => {
    const { ply, maxPly } = get();
    // Starting autoplay at the end restarts from the beginning.
    if (on && ply >= maxPly) set({ ply: 0, autoplay: true, exploration: null, view: "position" });
    else set({ autoplay: on, exploration: on ? null : get().exploration, view: on ? "position" : get().view });
  },
  setView: (view) => set({ view, exploration: null }),
  setShowBestArrow: (on) => set({ showBestArrow: on }),

  explore: (fromPly, baseFen, move) => {
    const current = get().exploration;
    if (current && current.fromPly === fromPly && current.baseFen === baseFen) {
      set({ exploration: { ...current, moves: [...current.moves, move] }, autoplay: false });
    } else {
      set({ exploration: { fromPly, baseFen, moves: [move] }, autoplay: false, view: "position" });
    }
  },
  undoExplore: () => {
    const current = get().exploration;
    if (!current) return;
    const moves = current.moves.slice(0, -1);
    set({ exploration: moves.length ? { ...current, moves } : null });
  },
  exitExploration: () => set({ exploration: null }),
}));

/** FEN currently shown in exploration mode, or null when following the game. */
export function explorationFen(exploration: Exploration | null): string | null {
  if (!exploration) return null;
  return exploration.moves.at(-1)?.fen ?? exploration.baseFen;
}
