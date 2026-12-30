import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { scholarGame, scholarReport } from "../../test/fixtures";
import { EvalGraph } from "./EvalGraph";
import { MoveList } from "./MoveList";
import { SummaryStrip } from "./SummaryStrip";

const game = scholarGame();
const report = scholarReport(game);
const analysis = new Map(report.moves.map((m) => [m.ply, m]));

describe("MoveList", () => {
  it("renders numbered moves, marks errors and the current move", () => {
    render(
      <MoveList
        moves={game.moves}
        initialFen={game.initial_fen}
        analysis={analysis}
        ply={6}
        onSelect={() => {}}
        result="1-0"
      />,
    );
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(4);
    expect(within(rows[2]!).getByText("3.")).toBeInTheDocument();
    const current = screen.getByRole("button", { name: "Nf6, Blunder" });
    expect(current).toHaveAttribute("aria-current", "step");
    expect(current).toHaveTextContent("??");
    expect(screen.getByText("1-0")).toBeInTheDocument();
  });

  it("selects a move on click", async () => {
    const onSelect = vi.fn();
    render(
      <MoveList moves={game.moves} initialFen={game.initial_fen} analysis={new Map()} ply={0} onSelect={onSelect} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Qh5" }));
    expect(onSelect).toHaveBeenCalledWith(3);
    await userEvent.click(screen.getByRole("button", { name: "Starting position" }));
    expect(onSelect).toHaveBeenCalledWith(0);
  });
});

describe("EvalGraph", () => {
  it("is a keyboard-operable slider synced with the current ply", () => {
    const onSeek = vi.fn();
    render(
      <EvalGraph
        positions={report.positions}
        moves={report.moves}
        sans={game.moves.map((m) => m.san)}
        initialFen={game.initial_fen}
        ply={6}
        onSeek={onSeek}
      />,
    );
    const slider = screen.getByRole("slider");
    expect(slider).toHaveAttribute("aria-valuenow", "6");
    expect(slider).toHaveAttribute("aria-valuemax", "7");
    expect(slider.getAttribute("aria-valuetext")).toContain("3… Nf6");
    fireEvent.keyDown(slider, { key: "ArrowRight" });
    expect(onSeek).toHaveBeenLastCalledWith(7);
    fireEvent.keyDown(slider, { key: "Home" });
    expect(onSeek).toHaveBeenLastCalledWith(0);
    fireEvent.keyDown(slider, { key: "End" });
    expect(onSeek).toHaveBeenLastCalledWith(7);
  });
});

describe("SummaryStrip", () => {
  it("shows per-side accuracy and jumps to key moments", async () => {
    const onSeek = vi.fn();
    render(
      <SummaryStrip
        summary={report.summary!}
        white="Alice"
        black="Bob"
        userColor="white"
        moves={analysis}
        initialFen={game.initial_fen}
        onSeek={onSeek}
      />,
    );
    expect(screen.getAllByText("70.0")).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: "3… Nf6, Blunder" }));
    expect(onSeek).toHaveBeenCalledWith(6);
  });
});
