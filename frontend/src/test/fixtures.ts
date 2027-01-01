import { Chess } from "chess.js";
import { START_FEN } from "../lib/chess";
import type { AnalysisReport, Eval, GameDetail, MoveReport, PositionReport } from "../lib/types";

/** Scholar's mate: 1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6?? 4. Qxf7# */
export const SCHOLAR_SANS = ["e4", "e5", "Qh5", "Nc6", "Bc4", "Nf6", "Qxf7#"];

export function scholarGame(): GameDetail {
  const chess = new Chess();
  const moves = SCHOLAR_SANS.map((san, i) => {
    const m = chess.move(san);
    return {
      ply: i + 1,
      san: m.san,
      uci: m.from + m.to,
      fen_after: chess.fen(),
      clock_seconds: null,
      comment: "",
      nags: [],
    };
  });
  return {
    id: "g1",
    title: "",
    white: "Alice",
    black: "Bob",
    white_elo: 1500,
    black_elo: null,
    result: "1-0",
    event: "Casual",
    site: "",
    date: "2026.01.02",
    eco: "C23",
    opening: "",
    time_control: "",
    ply_count: moves.length,
    final_status: "checkmate",
    user_color: "white",
    created_at: "2026-01-02T10:00:00Z",
    latest_analysis: null,
    round: "",
    termination: "",
    initial_fen: START_FEN,
    headers: {},
    has_clock_data: false,
    intro_comment: "",
    pgn: "",
    moves,
  };
}

const cp = (value: number): Eval => ({ cp: value, mate: null, winner: null });

/** Synthetic report (test data only): 3…Nf6 is a blunder that allows mate in one. */
export function scholarReport(game: GameDetail = scholarGame()): AnalysisReport {
  const evals: Eval[] = [
    cp(20),
    cp(30),
    cp(25),
    cp(10),
    cp(40),
    cp(-30),
    { cp: null, mate: 1, winner: null },
    { cp: null, mate: 0, winner: "white" },
  ];
  const best = [null, "e7e5", null, "g7g6", null, "d8e7", "h5f7", null];
  const positions: PositionReport[] = evals.map((e, ply) => ({
    ply,
    fen: ply === 0 ? START_FEN : game.moves[ply - 1]!.fen_after,
    eval: e,
    best_move: best[ply] ?? (ply < 7 ? "e2e4" : null),
    depth: ply === 7 ? 0 : 16,
    terminal: ply === 7 ? "checkmate" : null,
    lines:
      ply === 6
        ? [{ rank: 1, eval: { cp: null, mate: 1, winner: null }, moves_uci: ["h5f7"], moves_san: ["Qxf7#"], depth: 16 }]
        : ply === 5
          ? [{ rank: 1, eval: cp(-30), moves_uci: ["g7g6", "h5f3"], moves_san: ["g6", "Qf3"], depth: 16 }]
          : [],
  }));
  const moves: MoveReport[] = game.moves.map((m) => {
    const blunder = m.ply === 6;
    return {
      id: m.ply,
      ply: m.ply,
      color: m.ply % 2 === 1 ? "white" : "black",
      played: { uci: m.uci, san: m.san },
      best: blunder ? { uci: "g7g6", san: "g6" } : { uci: m.uci, san: m.san },
      eval_before: evals[m.ply - 1]!,
      eval_after: evals[m.ply]!,
      played_eval_source: blunder ? "next_position" : "best",
      win_before: 50,
      win_after: blunder ? 0 : 50,
      win_loss: blunder ? 52.7 : 0,
      cp_loss: null,
      accuracy: blunder ? 0 : 100,
      classification: blunder ? "blunder" : "best",
      flags: blunder ? ["allowed_mate"] : [],
      phase: "opening",
      annotations: blunder
        ? [
            {
              motif: "allowed_mate",
              line: "played",
              confidence: "engine_confirmed",
              description: "Allows mate in 1.",
              squares: ["f7"],
              arrows: [["h5", "f7"]],
              evidence: {},
            },
          ]
        : [],
    };
  });
  const side = {
    moves: 3,
    accuracy: 70,
    acpl: 30,
    acpl_sample: 3,
    counts: { best: 3, excellent: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 1, forced: 0 },
  };
  return {
    id: "r1",
    game_id: game.id,
    status: "completed",
    preset: "standard",
    engine: "Stockfish 17.1",
    positions_done: 8,
    positions_total: 8,
    progress: 1,
    cache_hits: 0,
    error: null,
    summary: { white: side, black: side, key_moments: [6] },
    created_at: "2026-01-02T10:00:00Z",
    started_at: "2026-01-02T10:00:00Z",
    finished_at: "2026-01-02T10:00:05Z",
    config: {},
    positions,
    moves,
  };
}
