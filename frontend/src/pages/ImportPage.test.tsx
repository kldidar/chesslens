import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vitest";
import type { ImportPreview } from "../lib/types";
import ImportPage from "./ImportPage";

const PREVIEW: ImportPreview = {
  import_id: "imp-1",
  filename: "",
  truncated: false,
  max_games: 50,
  games: [
    {
      index: 0,
      white: "Alice",
      black: "Bob",
      white_elo: 1500,
      black_elo: 1450,
      event: "Club",
      site: "",
      date: "2026.01.02",
      result: "1-0",
      eco: "",
      opening: "",
      time_control: "",
      ply_count: 7,
      final_status: "checkmate",
      has_clock: false,
      is_valid: true,
      issues: [],
      preview_san: ["e4", "e5"],
    },
    {
      index: 1,
      white: "Carol",
      black: "Dan",
      white_elo: null,
      black_elo: null,
      event: "",
      site: "",
      date: "????.??.??",
      result: "*",
      eco: "",
      opening: "",
      time_control: "",
      ply_count: 4,
      final_status: "ongoing",
      has_clock: false,
      is_valid: false,
      issues: [
        {
          code: "illegal_move",
          severity: "error",
          message: "Move 3. 'Ke3' is not a legal move in that position.",
          ply: 5,
          params: { move: "3.", san: "Ke3" },
        },
      ],
      preview_san: [],
    },
  ],
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function setup() {
  const router = createMemoryRouter(
    [
      { path: "/import", element: <ImportPage /> },
      { path: "/games/:id", element: <p>Workspace</p> },
    ],
    { initialEntries: ["/import"] },
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

describe("ImportPage", () => {
  it("previews pasted PGN, blocks invalid games, imports and starts analysis", async () => {
    document.cookie = "csrftoken=test-token; path=/";
    const calls: { url: string; init: RequestInit | undefined }[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      calls.push({ url, init });
      if (url === "/api/imports/preview/") return json(PREVIEW, 201);
      if (url === "/api/imports/imp-1/commit/") return json({ games: [{ id: "game-1" }] }, 201);
      if (url === "/api/games/game-1/analyses/") return json({ id: "run-1", status: "queued" }, 201);
      return json({ error: { code: "not_found", message: "nope" } }, 404);
    });

    const router = setup();
    await userEvent.click(screen.getByRole("button", { name: "Use a sample game" }));
    await userEvent.click(screen.getByRole("button", { name: "Preview games" }));

    expect(await screen.findByText(/2 games found/)).toBeInTheDocument();
    expect(screen.getByText("Move 3. 'Ke3' is not a legal move in that position.")).toBeInTheDocument();
    const boxes = screen.getAllByRole("checkbox", { name: /vs/ });
    expect(boxes[0]).toBeChecked();
    expect(boxes[1]).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: /Import 1 game/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/games/game-1"));

    const preview = calls.find((c) => c.url === "/api/imports/preview/");
    expect(JSON.parse(String(preview?.init?.body)).pgn).toContain("Rd8#");
    expect((preview?.init?.headers as Record<string, string>)["X-CSRFToken"]).toBe("test-token");
    const commit = calls.find((c) => c.url === "/api/imports/imp-1/commit/");
    expect(JSON.parse(String(commit?.init?.body))).toEqual({ indices: [0] });
    const start = calls.find((c) => c.url === "/api/games/game-1/analyses/");
    expect(JSON.parse(String(start?.init?.body))).toEqual({ preset: "standard" });
  });

  it("explains a rejected PGN by its error code", async () => {
    document.cookie = "csrftoken=test-token; path=/";
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      json({ error: { code: "no_games_found", message: "Server wording, shown to developers only." } }, 400),
    );
    setup();
    await userEvent.type(screen.getByLabelText("PGN text"), "hello");
    await userEvent.click(screen.getByRole("button", { name: "Preview games" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("No chess games were found in this text.");
  });

  it("rejects non-PGN uploads before sending them", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    setup();
    await userEvent.click(screen.getByRole("radio", { name: "Upload file" }));
    const input = screen.getByLabelText("PGN file");
    await userEvent.upload(input, new File(["x"], "evil.exe", { type: "application/octet-stream" }), {
      applyAccept: false,
    });
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose a .pgn or .txt file.");
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
