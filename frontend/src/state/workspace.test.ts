import { beforeEach, describe, expect, it } from "vitest";
import { boardDecorations, fenAtPly } from "../components/analysis/decorations";
import { createTranslator } from "../i18n/translate";
import { START_FEN } from "../lib/chess";
import { BOARD } from "../styles/tokens.gen";
import { scholarGame, scholarReport } from "../test/fixtures";
import { explorationFen, useWorkspace } from "./workspace";

const ws = () => useWorkspace.getState();
const AFTER_D4 = "rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq - 0 1";

describe("workspace store", () => {
  beforeEach(() => ws().reset(7, "white"));

  it("clamps navigation to the game", () => {
    ws().prev();
    expect(ws().ply).toBe(0);
    ws().goTo(99);
    expect(ws().ply).toBe(7);
    ws().next();
    expect(ws().ply).toBe(7);
    ws().first();
    expect(ws().ply).toBe(0);
    ws().last();
    expect(ws().ply).toBe(7);
  });

  it("restarts autoplay from the beginning when at the end, and stops at the end", () => {
    ws().goTo(7);
    ws().setAutoplay(true);
    expect(ws().ply).toBe(0);
    expect(ws().autoplay).toBe(true);
    for (let i = 0; i < 10; i++) ws().next();
    expect(ws().ply).toBe(7);
    expect(ws().autoplay).toBe(false);
  });

  it("explores, undoes and returns to the game", () => {
    ws().goTo(2);
    const base = "fen-at-2";
    ws().explore(2, base, { san: "Nf3", uci: "g1f3", fen: "f1" });
    ws().explore(2, base, { san: "Nc6", uci: "b8c6", fen: "f2" });
    expect(explorationFen(ws().exploration)).toBe("f2");
    ws().next(); // ignored while exploring
    expect(ws().ply).toBe(2);
    ws().prev(); // undoes an exploration move
    expect(explorationFen(ws().exploration)).toBe("f1");
    ws().goTo(4); // navigating the game leaves exploration
    expect(ws().exploration).toBeNull();
    expect(ws().ply).toBe(4);
  });

  it("flips orientation", () => {
    ws().flip();
    expect(ws().orientation).toBe("black");
  });
});

describe("board decorations", () => {
  const game = scholarGame();
  const report = scholarReport(game);
  const positions = new Map(report.positions.map((p) => [p.ply, p]));
  const moves = new Map(report.moves.map((m) => [m.ply, m]));
  const { t } = createTranslator("en");
  const base = { game, positions, moves, exploration: null, showBestArrow: true, t };

  it("shows the position after the move with the engine best move", () => {
    const d = boardDecorations({ ...base, ply: 6, view: "position" });
    expect(d.fen).toBe(fenAtPly(game, 6));
    expect(d.arrows.map((a) => a.startSquare + a.endSquare)).toEqual(["h5f7"]);
    expect(d.squareStyles.g8).toBeDefined(); // last move Nf6 highlighted (g8→f6)
    expect(d.caption).toBe("Position after Nf6.");
  });

  it("compares the played move with the best move on the position before it", () => {
    const d = boardDecorations({ ...base, ply: 6, view: "compare" });
    expect(d.fen).toBe(fenAtPly(game, 5));
    expect(d.arrows.map((a) => a.startSquare + a.endSquare)).toEqual(["g7g6", "g8f6"]);
    expect(d.caption).toBe("Before Nf6: played Nf6, engine preferred g6.");
  });

  it("describes the board in the interface language", () => {
    const ru = createTranslator("ru").t;
    expect(boardDecorations({ ...base, t: ru, ply: 6, view: "position" }).caption).toBe("Позиция после Nf6.");
    expect(boardDecorations({ ...base, t: ru, ply: 0, view: "position" }).caption).toBe("Начальная позиция.");
  });

  it("draws the refutation after a blunder", () => {
    const d = boardDecorations({ ...base, ply: 6, view: "refutation" });
    expect(d.arrows[0]?.startSquare + (d.arrows[0]?.endSquare ?? "")).toBe("h5f7");
    expect(d.squareStyles.f7).toBeDefined();
  });

  it("follows an exploration line instead of the game", () => {
    const d = boardDecorations({
      ...base,
      ply: 0,
      view: "position",
      exploration: { fromPly: 0, baseFen: START_FEN, moves: [{ san: "d4", uci: "d2d4", fen: AFTER_D4 }] },
      probeBestUci: "d7d5",
    });
    expect(d.fen).toBe(AFTER_D4);
    expect(d.squareStyles.d2).toBeDefined();
    expect(d.arrows[0]?.endSquare).toBe("d5");
  });

  it("marks a king in check", () => {
    const d = boardDecorations({ ...base, ply: 7, view: "position" });
    // e8 is a light square: the check takes the light-square check colour (DESIGN_DIRECTION §3.5).
    expect(d.squareStyles.e8?.background).toBe(BOARD["check-light"]);
  });
});
