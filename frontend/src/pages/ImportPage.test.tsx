import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createEvent, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ImportPreview } from "../lib/types";
import { useNotifications } from "../state/notifications";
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
      in_library: null,
    },
    {
      index: 1,
      white: "Carol",
      black: "Dan",
      white_elo: null,
      black_elo: null,
      event: "",
      site: "",
      date: "",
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
      in_library: null,
    },
  ],
};

/** A file of three games: the first is already in the user's library (ADR-0020). */
const WITH_SAVED: ImportPreview = {
  ...PREVIEW,
  import_id: "imp-2",
  games: [
    { ...PREVIEW.games[0]!, index: 0, in_library: "saved-1" },
    { ...PREVIEW.games[0]!, index: 1, white: "Erin" },
    { ...PREVIEW.games[0]!, index: 2, white: "Frank" },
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
      { path: "/dashboard", element: <p>Library</p> },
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
      if (url === "/api/imports/imp-1/commit/")
        return json({ games: [{ id: "game-1" }], results: [{ index: 0, game_id: "game-1", created: true }] }, 201);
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

  it("leaves games already in the library unselected and says what the commit added", async () => {
    document.cookie = "csrftoken=test-token; path=/";
    useNotifications.getState().clear();
    const calls: { url: string; init: RequestInit | undefined }[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      calls.push({ url, init });
      if (url === "/api/imports/preview/") return json(WITH_SAVED, 201);
      if (url === "/api/imports/imp-2/commit/")
        return json(
          {
            games: [{ id: "saved-1" }, { id: "game-2" }, { id: "game-3" }],
            results: [
              { index: 0, game_id: "saved-1", created: false },
              { index: 1, game_id: "game-2", created: true },
              { index: 2, game_id: "game-3", created: true },
            ],
          },
          201,
        );
      return json({ error: { code: "not_found", message: "nope" } }, 404);
    });

    const router = setup();
    await userEvent.type(screen.getByLabelText("PGN text"), "1. e4");
    await userEvent.click(screen.getByRole("button", { name: "Preview games" }));

    expect(await screen.findByText(/1 already in your library/)).toBeInTheDocument();
    expect(screen.getByText("In your library")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open it" })).toHaveAttribute("href", "/games/saved-1");
    const boxes = screen.getAllByRole("checkbox", { name: /vs/ });
    expect(boxes.map((b) => (b as HTMLInputElement).checked)).toEqual([false, true, true]);

    // Choosing the saved game as well is allowed: the server returns it instead of copying it.
    await userEvent.click(boxes[0]!);
    await userEvent.click(screen.getByRole("button", { name: /Import 3 games/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/dashboard"));

    const commit = calls.find((c) => c.url === "/api/imports/imp-2/commit/");
    expect(JSON.parse(String(commit?.init?.body))).toEqual({ indices: [0, 1, 2] });
    expect(useNotifications.getState().notices.map((n) => [n.tone, n.message])).toEqual([
      ["success", "2 games added to your library"],
      ["info", "1 game was already in your library"],
    ]);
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

/** Three new games and one the parser refused. */
const SEVERAL: ImportPreview = {
  ...PREVIEW,
  import_id: "imp-3",
  filename: "club.pgn",
  games: [
    { ...PREVIEW.games[0]!, index: 0 },
    { ...PREVIEW.games[0]!, index: 1, white: "Erin", in_library: "saved-1" },
    { ...PREVIEW.games[0]!, index: 2, white: "Frank" },
    { ...PREVIEW.games[1]!, index: 3 },
  ],
};

const pgnFile = (name = "club.pgn") => new File(["1. e4 e5 *"], name, { type: "application/x-chess-pgn" });

/** Answers each preview request in turn: a body to return, or an error to fail with. */
function answerPreviews(...answers: (() => Response | Promise<Response>)[]) {
  const sent: BodyInit[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    if (String(input) !== "/api/imports/preview/") return json({ error: { code: "not_found", message: "nope" } }, 404);
    sent.push(init!.body!);
    return answers[Math.min(sent.length, answers.length) - 1]!();
  });
  return sent;
}

function drop(target: Element, files: File[]) {
  const event = createEvent.drop(target, { dataTransfer: { files, types: ["Files"] } });
  fireEvent(target, event);
  return event;
}

describe("ImportPage: dropping files", () => {
  beforeEach(() => {
    document.cookie = "csrftoken=test-token; path=/";
  });

  it("reads a file dropped anywhere on the page, also while pasting", async () => {
    const sent = answerPreviews(() => json(SEVERAL, 201));
    setup();
    const event = drop(screen.getByLabelText("PGN text"), [pgnFile()]);
    expect(event.defaultPrevented).toBe(true); // otherwise the browser opens the file and leaves the page
    expect(await screen.findByRole("heading", { name: "4 games found in club.pgn" })).toBeInTheDocument();
    expect((sent[0] as FormData).get("file")).toHaveProperty("name", "club.pgn");
  });

  it("asks for one file when several are dropped", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    setup();
    drop(document.body, [pgnFile("a.pgn"), pgnFile("b.pgn")]);
    expect(await screen.findByRole("alert")).toHaveTextContent("Import one file at a time.");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("keeps the preview when a file is dropped on it", async () => {
    const sent = answerPreviews(() => json(SEVERAL, 201));
    setup();
    drop(document.body, [pgnFile()]);
    await screen.findByRole("heading", { name: /4 games found/ });
    expect(drop(document.body, [pgnFile("other.pgn")]).defaultPrevented).toBe(true);
    expect(sent).toHaveLength(1);
  });
});

describe("ImportPage: errors and retry", () => {
  beforeEach(() => {
    document.cookie = "csrftoken=test-token; path=/";
  });

  it("sends the same file again after a connection failure", async () => {
    const sent = answerPreviews(
      () => Promise.reject(new TypeError("Failed to fetch")),
      () => json(SEVERAL, 201),
    );
    setup();
    drop(document.body, [pgnFile()]);
    expect(await screen.findByRole("alert")).toHaveTextContent("Network error");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("heading", { name: "4 games found in club.pgn" });
    expect((sent[1] as FormData).get("file")).toHaveProperty("name", "club.pgn");
  });

  it("offers no retry for a file that would fail the same way", async () => {
    answerPreviews(() => json({ error: { code: "unreadable_file", message: "x" } }, 400));
    setup();
    drop(document.body, [pgnFile()]);
    expect(await screen.findByRole("alert")).toHaveTextContent("This file is not readable PGN text.");
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("ties an error to the text it is about", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Preview games" }));
    const box = screen.getByLabelText("PGN text");
    expect(box).toHaveAttribute("aria-invalid", "true");
    expect(box).toHaveAccessibleDescription(/Paste a PGN first\./);
  });

  it("names the file while it is being read", async () => {
    answerPreviews(() => new Promise<Response>(() => undefined));
    setup();
    drop(document.body, [pgnFile()]);
    expect(await screen.findByText("Reading club.pgn…")).toBeInTheDocument();
  });

  it("reads the PGN again when the preview has expired", async () => {
    const sent = answerPreviews(() => json(SEVERAL, 201));
    setup();
    drop(document.body, [pgnFile()]);
    await userEvent.click(await screen.findByRole("button", { name: "Import 2 games" }));
    await userEvent.click(await screen.findByRole("button", { name: "Read it again" }));
    await waitFor(() => expect(sent).toHaveLength(2));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Read it again" })).not.toBeInTheDocument());
    expect(screen.getByRole("heading", { name: /4 games found/ })).toBeInTheDocument();
  });

  it("says so when the game was saved but its analysis did not start", async () => {
    useNotifications.getState().clear();
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url === "/api/imports/preview/") return json(PREVIEW, 201);
      if (url === "/api/imports/imp-1/commit/")
        return json({ games: [{ id: "game-1" }], results: [{ index: 0, game_id: "game-1", created: true }] }, 201);
      return json({ error: { code: "queue_unavailable", message: "x" } }, 503);
    });
    const router = setup();
    drop(document.body, [pgnFile()]);
    await userEvent.click(await screen.findByRole("button", { name: "Import 1 game" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/games/game-1"));
    expect(useNotifications.getState().notices.map((n) => [n.tone, n.message])).toEqual([
      [
        "error",
        "The game is saved, but its analysis did not start. The analysis queue is unavailable. Try again in a minute.",
      ],
    ]);
  });
});

describe("ImportPage: choosing games", () => {
  beforeEach(() => {
    document.cookie = "csrftoken=test-token; path=/";
  });

  async function preview(body: ImportPreview) {
    answerPreviews(() => json(body, 201));
    setup();
    drop(document.body, [pgnFile()]);
    return screen.findByRole("heading", { level: 2 });
  }

  it("moves the focus to the result, and back to the form", async () => {
    const heading = await preview(SEVERAL);
    await waitFor(() => expect(heading).toHaveFocus());
    await userEvent.click(screen.getByRole("button", { name: "Choose another file" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Choose file" })).toHaveFocus());
  });

  it("selects and clears every new game at once", async () => {
    await preview(SEVERAL);
    const all = screen.getByRole("checkbox", { name: "Select all new games" });
    const checked = () =>
      within(screen.getByRole("list", { name: "Games in this PGN" }))
        .getAllByRole("checkbox")
        .map((box) => (box as HTMLInputElement).checked);
    expect(all).toBeChecked();
    await userEvent.click(all);
    expect(checked()).toEqual([false, false, false, false]);
    expect(screen.getByRole("button", { name: "Import games" })).toBeDisabled();
    await userEvent.click(screen.getByRole("checkbox", { name: /Frank/ }));
    expect((all as HTMLInputElement).indeterminate).toBe(true);
    await userEvent.click(all);
    expect(checked()).toEqual([true, false, true, false]); // neither the saved game nor the refused one
  });

  it("explains a file without a single importable game", async () => {
    await preview({ ...SEVERAL, games: [{ ...PREVIEW.games[1]!, index: 0 }] });
    expect(screen.getByText("No game here can be imported")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Import/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Choose another file" })).toBeInTheDocument();
  });

  it("keeps the pasted text when going back to edit it", async () => {
    answerPreviews(() => json(PREVIEW, 201));
    setup();
    await userEvent.type(screen.getByLabelText("PGN text"), "1. e4 e5");
    expect(screen.queryByRole("button", { name: "Use a sample game" })).not.toBeInTheDocument(); // it would replace the text
    await userEvent.click(screen.getByRole("button", { name: "Preview games" }));
    await userEvent.click(await screen.findByRole("button", { name: "Edit the text" }));
    const box = screen.getByLabelText("PGN text");
    expect(box).toHaveValue("1. e4 e5");
    await waitFor(() => expect(box).toHaveFocus());
  });
});
