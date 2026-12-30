import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CoachExplanation, PublicShare } from "../lib/types";
import { scholarGame, scholarReport } from "../test/fixtures";
import PublicGame from "./PublicGame";

function sharedGame(): PublicShare {
  const game = scholarGame();
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id, game_id, cache_hits, ...report } = scholarReport(game);
  const explanation: Omit<CoachExplanation, "id"> = {
    ply: 6,
    level: "beginner",
    status: "completed",
    source: "engine",
    provider: null,
    model: null,
    content: {
      headline: "Nf6 allows mate in one",
      what_happened: "Black developed the knight.",
      why_mistake: "It leaves f7 undefended.",
      what_to_play: "g6 was better.",
      overlooked: "Qxf7# is mate.",
      how_to_improve: "Check the opponent's checks first.",
      recommended_move: "g6",
      cited_lines: [],
      difficulty: "Beginner",
      difficulty_reason: "A one-move threat.",
    },
    engine_checked: true,
    checks: { moves: 2, lines: 1, numbers: 0, rejected_drafts: 0 },
    fallback_reason: "ai_not_configured",
    fallback_message: null,
    updated_at: "2026-12-20T10:00:00Z",
  };
  return {
    share: { hide_names: true, created_at: "2026-12-20T10:00:00Z", expires_at: null },
    game: { ...game, white: "White", black: "Black", white_elo: null, black_elo: null, event: "", site: "", round: "" },
    report,
    explanations: [explanation],
    video: null,
  };
}

function setup(path: string, respond: () => Response) {
  const urls: string[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    urls.push(String(input));
    return respond();
  });
  const router = createMemoryRouter([{ path: "/s/:token", element: <PublicGame /> }], { initialEntries: [path] });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return urls;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

afterEach(() => {
  vi.restoreAllMocks();
  document.head.querySelectorAll('meta[name="robots"]').forEach((m) => m.remove());
});

describe("PublicGame", () => {
  it("shows the shared analysis read-only, with saved explanations and no other requests", async () => {
    const urls = setup("/s/tok_abcdefghijklmnopqrstu?ply=6", () => json(sharedGame()));

    expect(await screen.findByRole("heading", { level: 1, name: "White vs Black" })).toBeInTheDocument();
    expect(screen.getByText(/hid the players' names/)).toBeInTheDocument();
    expect(screen.getByText(/allows mate in one/)).toBeInTheDocument();
    expect(screen.getByText(/checked against the Stockfish analysis/)).toBeInTheDocument();
    // No way to request new explanations or engine work on the owner's behalf.
    expect(screen.queryByRole("button", { name: /explain this move/i })).toBeNull();
    // The way to an account is in the public bar now (PublicShell); the page says what the reader is looking at.
    expect(screen.getByText("Shared analysis · read-only")).toBeInTheDocument();
    expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
    expect(urls).toEqual(["/api/public/shares/tok_abcdefghijklmnopqrstu/"]);
  });

  it("explains that a revoked or expired link is gone", async () => {
    const message = "This link does not exist, has expired or was turned off by its owner.";
    setup("/s/revoked_token_xxxxxxxxxx", () =>
      json({ error: { code: "share_not_found", message: "Server wording, shown to developers only." } }, 404),
    );

    expect(await screen.findByRole("heading", { name: "This link isn't available" })).toBeInTheDocument();
    expect(screen.getByText(message)).toBeInTheDocument();
  });
});
