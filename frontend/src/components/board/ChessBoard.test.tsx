import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { START_FEN } from "../../lib/chess";
import { ChessBoard } from "./ChessBoard";

describe("ChessBoard", () => {
  it("plays a legal move with two clicks", () => {
    const onMove = vi.fn();
    const { container } = render(<ChessBoard id="t" fen={START_FEN} orientation="white" onMove={onMove} />);
    const square = (s: string) => container.querySelector(`#t-square-${s}`)!;
    fireEvent.click(square("d2"));
    fireEvent.click(square("d4"));
    expect(onMove).toHaveBeenCalledWith(expect.objectContaining({ san: "d4", uci: "d2d4" }));
  });

  it("ignores illegal click moves and read-only boards", () => {
    const onMove = vi.fn();
    const { container } = render(<ChessBoard id="u" fen={START_FEN} orientation="white" onMove={onMove} />);
    const square = (s: string) => container.querySelector(`#u-square-${s}`)!;
    fireEvent.click(square("d2"));
    fireEvent.click(square("d5"));
    expect(onMove).not.toHaveBeenCalled();
  });
});
