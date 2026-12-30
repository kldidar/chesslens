import { describe, expect, it } from "vitest";
import { createTranslator } from "../i18n/translate";
import { moveNumberLabel, moverOfPly, numberedLine, START_FEN, tryMove } from "./chess";
import { describeEval, formatEval, moverWinPercent, whiteWinPercent, winPercentFromCp } from "./eval";

describe("win percentage", () => {
  it("is 50 at equality and symmetric", () => {
    expect(winPercentFromCp(0)).toBe(50);
    expect(winPercentFromCp(150) + winPercentFromCp(-150)).toBeCloseTo(100, 10);
  });

  it("matches the backend logistic (Lichess fit)", () => {
    // Value computed by backend/apps/chess_analysis/domain/evaluation.py for +100 cp.
    expect(winPercentFromCp(100)).toBeCloseTo(59.1, 1);
  });

  it("clamps beyond ±1000 cp", () => {
    expect(winPercentFromCp(5000)).toBe(winPercentFromCp(1000));
    expect(winPercentFromCp(-5000)).toBe(winPercentFromCp(-1000));
  });

  it("treats mate scores as certain results, never as centipawns", () => {
    expect(whiteWinPercent({ cp: null, mate: 3, winner: null })).toBe(100);
    expect(whiteWinPercent({ cp: null, mate: -2, winner: null })).toBe(0);
    expect(whiteWinPercent({ cp: null, mate: 0, winner: "black" })).toBe(0);
    expect(whiteWinPercent({ cp: null, mate: 0, winner: "white" })).toBe(100);
  });

  it("converts to the mover's perspective", () => {
    expect(moverWinPercent({ cp: 300, mate: null, winner: null }, "black")).toBeCloseTo(
      100 - winPercentFromCp(300),
      10,
    );
  });
});

describe("formatting", () => {
  it.each([
    [{ cp: 53, mate: null, winner: null }, "+0.53"],
    [{ cp: -120, mate: null, winner: null }, "−1.20"],
    [{ cp: 0, mate: null, winner: null }, "0.00"],
    [{ cp: null, mate: 3, winner: null }, "M3"],
    [{ cp: null, mate: -2, winner: null }, "−M2"],
    [{ cp: null, mate: 0, winner: "white" }, "1-0"],
    [{ cp: null, mate: 0, winner: "black" }, "0-1"],
  ] as const)("formats %o as %s", (value, text) => {
    expect(formatEval(value)).toBe(text);
  });

  it("describes evaluations in words", () => {
    const { t } = createTranslator("en");
    expect(describeEval({ cp: null, mate: -2, winner: null }, t)).toBe("Black mates in 2");
    expect(describeEval({ cp: 10, mate: null, winner: null }, t)).toMatch(/equal/);
    expect(describeEval({ cp: -150, mate: null, winner: null }, t)).toBe("Black is better by 1.5 pawns");
    expect(describeEval({ cp: null, mate: 0, winner: "white" }, t)).toBe("Checkmate, white wins");
  });

  it("describes evaluations in Russian with plural forms and a decimal point", () => {
    const { t } = createTranslator("ru");
    expect(describeEval({ cp: null, mate: 2, winner: null }, t)).toBe("Белые ставят мат в 2 хода");
    expect(describeEval({ cp: null, mate: -5, winner: null }, t)).toBe("Чёрные ставят мат в 5 ходов");
    expect(describeEval({ cp: 150, mate: null, winner: null }, t)).toBe("У белых перевес 1.5 пешки");
  });
});

describe("chess helpers", () => {
  const blackToMove = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";

  it("numbers moves for games starting with either side", () => {
    expect(moveNumberLabel(1, START_FEN)).toBe("1.");
    expect(moveNumberLabel(2, START_FEN)).toBe("1…");
    expect(moveNumberLabel(3, START_FEN)).toBe("2.");
    expect(moveNumberLabel(1, blackToMove)).toBe("1…");
    expect(moveNumberLabel(2, blackToMove)).toBe("2.");
    expect(moverOfPly(1, blackToMove)).toBe("black");
  });

  it("numbers engine lines from their start position", () => {
    expect(numberedLine(blackToMove, ["e5", "Nf3", "Nc6"]).map((x) => `${x.label ?? ""}${x.san}`)).toEqual([
      "1…e5",
      "2.Nf3",
      "Nc6",
    ]);
  });

  it("accepts only legal moves and auto-promotes to a queen", () => {
    expect(tryMove(START_FEN, "e2", "e5")).toBeNull();
    expect(tryMove(START_FEN, "e2", "e4")?.san).toBe("e4");
    const promo = tryMove("8/P7/8/8/8/8/8/k6K w - - 0 1", "a7", "a8");
    expect(promo?.san).toBe("a8=Q+");
    expect(promo?.uci).toBe("a7a8q");
  });
});
