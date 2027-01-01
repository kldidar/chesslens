import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AnalysisBrief, GameSummary } from "../lib/types";
import { useNotifications } from "../state/notifications";
import { scholarGame } from "../test/fixtures";
import Dashboard from "./Dashboard";

const COUNTS = { best: 0, excellent: 0, good: 0, forced: 0, inaccuracy: 0, mistake: 0, blunder: 0 };
const side = (accuracy: number, counts: Partial<typeof COUNTS>) => ({
  moves: 20,
  accuracy,
  acpl: 30,
  acpl_sample: 20,
  counts: { ...COUNTS, ...counts },
});

const ANALYSED: AnalysisBrief = {
  id: "run-1",
  game_id: "g1",
  status: "completed",
  preset: "standard",
  engine: "Stockfish 17.1",
  positions_done: 8,
  positions_total: 8,
  progress: 1,
  cache_hits: 0,
  error: null,
  summary: {
    white: side(91.2, { inaccuracy: 1 }),
    black: side(60, { blunder: 1, inaccuracy: 2 }),
    key_moments: [],
  },
  created_at: "2026-01-02T10:00:00Z",
  started_at: null,
  finished_at: null,
};

const game = (over: Partial<GameSummary> = {}): GameSummary => ({ ...scholarGame(), title: "", ...over });

type Handler = (url: URL, init?: RequestInit) => unknown;

/** Serves /api/games/ from `list`; other requests go to `other`. Returns the requests made. */
function serve(list: (params: URLSearchParams) => { count: number; results: GameSummary[] }, other?: Handler) {
  const calls: { method: string; url: URL; body: unknown }[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = new URL(String(input), "http://localhost");
    const method = init?.method ?? "GET";
    calls.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (url.pathname === "/api/games/") {
      const page = Number(url.searchParams.get("page") ?? 1);
      const { count, results } = list(url.searchParams);
      if (page > 1 && (page - 1) * 20 >= count)
        return new Response(JSON.stringify({ error: { code: "not_found", message: "Invalid page." } }), {
          status: 404,
        });
      const next = page * 20 < count ? "http://localhost/api/games/?page=2" : null;
      return new Response(JSON.stringify({ count, next, previous: page > 1 ? "x" : null, results }), { status: 200 });
    }
    if (method === "DELETE") {
      other?.(url, init);
      return new Response(null, { status: 204 });
    }
    return new Response(JSON.stringify(other?.(url, init) ?? {}), { status: 200 });
  });
  return calls;
}

function setup(path = "/dashboard") {
  const router = createMemoryRouter(
    [
      { path: "/dashboard", element: <Dashboard /> },
      { path: "/games/:id", element: <p>Workspace</p> },
      { path: "/import", element: <p>Import page</p> },
    ],
    { initialEntries: [path] },
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

const row = (name: RegExp) => screen.findByRole("row", { name });

beforeEach(() => {
  document.cookie = "csrftoken=test-token; path=/";
  useNotifications.getState().clear();
});

describe("Dashboard: the table", () => {
  it("shows the user's own errors and accuracy when their side is known", async () => {
    serve(() => ({ count: 1, results: [game({ latest_analysis: ANALYSED, user_color: "white" })] }));
    setup();
    const cells = within(await row(/Alice/));
    expect(cells.getAllByText("1 inaccuracy")[0]).toBeInTheDocument();
    expect(cells.queryByText("1 blunder")).not.toBeInTheDocument();
    expect(cells.getAllByText(/91% accuracy/)[0]).toBeInTheDocument();
    expect(cells.getByRole("link", { name: /Alice vs Bob/ })).toHaveAttribute("href", "/games/g1");
  });

  it("shows both sides' errors and no accuracy when the side is unknown", async () => {
    serve(() => ({ count: 1, results: [game({ latest_analysis: ANALYSED, user_color: null })] }));
    setup();
    const cells = within(await row(/Alice/));
    expect(cells.getAllByText("1 blunder")[0]).toBeInTheDocument();
    expect(cells.getAllByText("3 inaccuracies")[0]).toBeInTheDocument();
    expect(cells.queryByText(/accuracy/)).not.toBeInTheDocument();
  });

  it("says when an analysis found nothing", async () => {
    const clean = { ...ANALYSED, summary: { white: side(99, {}), black: side(98, {}), key_moments: [] } };
    serve(() => ({ count: 1, results: [game({ latest_analysis: clean })] }));
    setup();
    expect(within(await row(/Alice/)).getAllByText("No errors found")[0]).toBeInTheDocument();
  });

  it("starts the analysis of a game that has none", async () => {
    const calls = serve(
      () => ({ count: 1, results: [game()] }),
      () => ANALYSED,
    );
    setup();
    expect(within(await row(/Alice/)).getAllByText("Not analysed yet")[0]).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole("button", { name: "Analyse Alice vs Bob" })[0]!);
    await waitFor(() =>
      expect(calls.find((c) => c.method === "POST")).toMatchObject({
        url: { pathname: "/api/games/g1/analyses/" },
        body: { preset: "standard" },
      }),
    );
  });
});

describe("Dashboard: finding a game", () => {
  it("keeps the search and filters in the address", async () => {
    const calls = serve(() => ({ count: 1, results: [game()] }));
    const router = setup("/dashboard?page=1");
    await row(/Alice/);
    await userEvent.type(screen.getByRole("searchbox", { name: "Search games" }), "ali");
    await userEvent.selectOptions(screen.getByLabelText("Result"), "1-0");
    // Both survive, although the filter was chosen while the search was still waiting for the typing to end.
    await waitFor(() =>
      expect(Object.fromEntries(new URLSearchParams(router.state.location.search))).toEqual({
        q: "ali",
        result: "1-0",
      }),
    );
    await waitFor(() => expect(calls.at(-1)!.url.search).toBe("?page=1&q=ali&result=1-0"));
  });

  it("opens with the filters of the address", async () => {
    const calls = serve(() => ({ count: 1, results: [game()] }));
    setup("/dashboard?q=bob&from=2026-01-01&to=2026-02-01");
    await row(/Alice/);
    expect(calls[0]!.url.search).toBe("?page=1&q=bob&date_from=2026-01-01&date_to=2026-02-01");
    expect(screen.getByRole("searchbox")).toHaveValue("bob");
    expect(screen.getByLabelText("From")).toHaveValue("2026-01-01");
  });

  it("empties the search field when the library is opened afresh", async () => {
    serve(() => ({ count: 1, results: [game()] }));
    const router = setup("/dashboard?q=bob");
    await row(/Alice/);
    await act(() => router.navigate("/dashboard"));
    expect(screen.getByRole("searchbox")).toHaveValue("");
  });

  it("clears a search that matches nothing", async () => {
    serve((params) => (params.get("result") ? { count: 0, results: [] } : { count: 1, results: [game()] }));
    const router = setup("/dashboard?result=0-1");
    await screen.findByText("No games match");
    await userEvent.click(screen.getByRole("button", { name: "Clear search and filters" }));
    await row(/Alice/);
    expect(router.state.location.search).toBe("");
  });

  it("does not ask for a range that ends before it starts", async () => {
    const calls = serve(() => ({ count: 1, results: [game()] }));
    setup("/dashboard?from=2026-02-01&to=2026-01-01");
    expect(await screen.findByText("The end date is before the start date.")).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it("invites a new user to import, without filters to fill in", async () => {
    serve(() => ({ count: 0, results: [] }));
    setup();
    expect(await screen.findByText("No games yet")).toBeInTheDocument();
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
  });

  it("goes to the last page when the one asked for is gone", async () => {
    serve(() => ({ count: 20, results: [game()] }));
    const router = setup("/dashboard?page=2");
    await row(/Alice/);
    expect(router.state.location.search).toBe("");
  });
});

describe("Dashboard: managing a game", () => {
  async function choose(action: string) {
    await row(/Alice/);
    await userEvent.click(screen.getByRole("button", { name: "More for Alice vs Bob" }));
    await userEvent.click(screen.getByRole("menuitem", { name: action }));
  }

  it("renames a game", async () => {
    let title = "";
    const calls = serve(
      () => ({ count: 1, results: [game({ title })] }),
      (_, init) => {
        title = (JSON.parse(String(init?.body)) as { title: string }).title;
        return game({ title });
      },
    );
    setup();
    await choose("Rename");
    const field = screen.getByLabelText("Name");
    expect(field).toHaveFocus();
    await userEvent.type(field, "My first win{Enter}");
    expect(await screen.findByText("My first win")).toBeInTheDocument();
    expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({ title: "My first win" });
  });

  it("deletes only after the dialog is confirmed", async () => {
    const calls = serve(() => ({ count: 1, results: [game()] }));
    setup();
    await choose("Delete");
    const dialog = screen.getByRole("dialog", { name: "Delete this game?" });
    expect(dialog).toHaveTextContent("Alice vs Bob");
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);

    await choose("Delete");
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete game" }));
    await waitFor(() => expect(calls.some((c) => c.method === "DELETE")).toBe(true));
    await waitFor(() =>
      expect(useNotifications.getState().notices.map((n) => n.message)).toEqual(["Deleted Alice vs Bob."]),
    );
  });
});
