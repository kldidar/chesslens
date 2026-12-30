import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { InsightCategory, PlayerReport } from "../lib/types";
import InsightsPage from "./InsightsPage";

function category(key: string, label: string, overrides: Partial<InsightCategory> = {}): InsightCategory {
  return {
    key,
    label,
    definition: `${label} definition.`,
    measured: true,
    evidence: "none",
    advice: `${label} advice.`,
    summary: "Not seen in 1 analysed game.",
    occurrences: 0,
    games_with: 0,
    games_applicable: 1,
    moves_applicable: 7,
    per_100_moves: 0,
    share_of_games: 0,
    share_interval: null,
    examples: [],
    ...overrides,
  };
}

const EXAMPLE = {
  game_id: "g1",
  game_title: "Alice vs Bob",
  ply: 7,
  san: "Nxe5",
  classification: "blunder" as const,
  phase: "opening",
};

function report(overrides: Partial<PlayerReport> = {}): PlayerReport {
  const tactics = category("tactics_allowed", "Walking into tactics", {
    evidence: "observation",
    occurrences: 1,
    games_with: 1,
    per_100_moves: 14.3,
    summary: "Seen in 1 of 1 game. That is too few games to tell a habit from a one-off; at least 5 are needed.",
    examples: [EXAMPLE],
  });
  return {
    filters: { color: null, last: null },
    sample: {
      games: 1,
      moves: 7,
      excluded: { side_unknown: 2, not_analysed: 0 },
      pattern_min_games: 5,
      trend_min_games: 8,
      enough_for_patterns: false,
    },
    accuracy: { mean: 61.2, min: 61.2, max: 61.2 },
    results: { win: 0, draw: 0, loss: 1, unfinished: 0 },
    errors: {
      counts: { inaccuracy: 1, mistake: 0, blunder: 1 },
      per_100_moves: { inaccuracy: 14.3, mistake: 0, blunder: 14.3 },
    },
    phases: [
      {
        phase: "opening",
        games: 1,
        moves: 7,
        accuracy: 61.2,
        counts: { inaccuracy: 1, mistake: 0, blunder: 1 },
        serious_per_100_moves: 14.3,
        serious_interval: [2.6, 51.3],
      },
      {
        phase: "middlegame",
        games: 0,
        moves: 0,
        accuracy: null,
        counts: { inaccuracy: 0, mistake: 0, blunder: 0 },
        serious_per_100_moves: null,
        serious_interval: null,
      },
      {
        phase: "endgame",
        games: 0,
        moves: 0,
        accuracy: null,
        counts: { inaccuracy: 0, mistake: 0, blunder: 0 },
        serious_per_100_moves: null,
        serious_interval: null,
      },
    ],
    timeline: [
      {
        game_id: "g1",
        title: "Alice vs Bob",
        date: "2024-03-09",
        date_source: "played",
        color: "white",
        outcome: "loss",
        accuracy: 61.2,
        serious_errors: 1,
        moves: 7,
      },
    ],
    trend: {
      status: "insufficient_data",
      games: 1,
      min_games: 8,
      slope_per_game: null,
      interval: null,
      summary: "A trend needs at least 8 analysed games; you have 1.",
    },
    openings: [
      {
        opening: "Italian Game",
        eco: "C50",
        color: "white",
        games: 1,
        results: { win: 0, draw: 0, loss: 1 },
        opening_accuracy: 61.2,
        opening_serious_errors: 1,
        game_ids: ["g1"],
      },
    ],
    categories: [
      tactics,
      category("endgame_errors", "Endgame mistakes", {
        games_applicable: 0,
        summary: "No analysed game gave a chance to measure this yet.",
      }),
      {
        key: "piece_coordination",
        label: "Piece coordination",
        definition: "ChessLens has no reliable detector for piece coordination yet.",
        measured: false,
        evidence: "not_measured",
      },
    ],
    priorities: [
      {
        key: "tactics_allowed",
        label: "Walking into tactics",
        evidence: "observation",
        summary: tactics.summary ?? "",
        advice: "Walking into tactics advice.",
        examples: [EXAMPLE],
      },
    ],
    ...overrides,
  };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function setup(responder: (url: string) => PlayerReport) {
  const urls: string[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = String(input);
    urls.push(url);
    return json(responder(url));
  });
  const router = createMemoryRouter(
    [
      { path: "/insights", element: <InsightsPage /> },
      { path: "/games/:id", element: <p>Workspace</p> },
      { path: "/settings", element: <p>Settings page</p> },
    ],
    { initialEntries: ["/insights"] },
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { urls, router };
}

afterEach(() => vi.restoreAllMocks());

describe("InsightsPage", () => {
  it("presents a single game as observations only, with the sample and its limits up front", async () => {
    setup(() => report());
    const notice = await screen.findByTestId("insights-sample");
    expect(notice).toHaveTextContent("Based on 1 analysed game (7 of your moves");
    expect(notice).toHaveTextContent("one game is not enough to tell a habit from a one-off");
    expect(notice).toHaveTextContent("2 analysed games are not included because your side is unknown");
    expect(within(notice).getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/settings");

    expect(screen.queryByText("Pattern")).not.toBeInTheDocument();
    expect(screen.getByText("A trend needs at least 8 analysed games; you have 1.")).toBeInTheDocument();
    expect(screen.getByText("Not measured")).toBeInTheDocument();

    const priority = screen.getByTestId("insight-priority");
    expect(priority).toHaveTextContent("Walking into tactics advice.");
    expect(within(priority).getByRole("link", { name: /Nxe5/ })).toHaveAttribute("href", "/games/g1?ply=7");
    expect(screen.getAllByText("0–0–1")).toHaveLength(2); // results tile + openings table
  });

  it("labels patterns and sends the filters to the API", async () => {
    const base = report();
    const first = base.priorities[0];
    if (!first) throw new Error("fixture has a priority");
    const pattern = report({
      sample: { ...base.sample, games: 7, enough_for_patterns: true, excluded: { side_unknown: 0, not_analysed: 0 } },
      priorities: [{ ...first, evidence: "pattern", summary: "Seen in 4 of 7 games: recurring across games." }],
    });
    const { urls } = setup(() => pattern);
    expect(await screen.findByText("Seen in 4 of 7 games: recurring across games.")).toBeInTheDocument();
    expect(screen.getAllByText("Pattern").length).toBeGreaterThan(0);
    expect(screen.queryByText(/not included because your side is unknown/)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("radio", { name: "Black" }));
    await userEvent.click(screen.getByRole("radio", { name: "Last 10" }));
    expect(urls.at(-1)).toBe("/api/analytics/report/?last=10&color=black");
  });

  it("explains what to do when no game can be counted yet", async () => {
    const base = report();
    setup(() =>
      report({ sample: { ...base.sample, games: 0, moves: 0, excluded: { side_unknown: 3, not_analysed: 1 } } }),
    );
    expect(await screen.findByText("No analysed games yet")).toBeInTheDocument();
    expect(screen.getByText(/3 analysed games are waiting for your side to be known/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Add your player names" })).toHaveAttribute("href", "/settings");
  });
});
