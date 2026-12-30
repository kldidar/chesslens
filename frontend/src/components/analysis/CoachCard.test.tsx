import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { CoachExplanation } from "../../lib/types";
import { CoachCard, Notation } from "./CoachCard";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function explanation(level: CoachExplanation["level"], overrides: Partial<CoachExplanation> = {}): CoachExplanation {
  return {
    id: `exp-${level}`,
    ply: 6,
    level,
    status: "completed",
    source: "engine",
    provider: null,
    model: null,
    engine_checked: true,
    checks: { moves: 3, lines: 2, numbers: 1, rejected_drafts: 0 },
    fallback_reason: "ai_not_configured",
    fallback_message: "No AI provider is configured.",
    updated_at: "2026-12-14T10:00:00Z",
    content: {
      headline: "Nf6 allowed a forced mate",
      what_happened: `Black played 3… Nf6 (${level}).`,
      why_mistake: "It allows a forced mate: White mates in 1, starting with Qxf7#.",
      what_to_play: "The engine preferred g6.",
      overlooked: "The key reply was Qxf7#.",
      how_to_improve: "Look at your opponent's checks first.",
      recommended_move: "g6",
      cited_lines: [{ origin: "after", moves: ["Qxf7#"] }],
      difficulty: "Beginner",
      difficulty_reason: "The opponent's mate takes only 1 move.",
    },
    ...overrides,
  };
}

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <CoachCard runId="run-1" ply={6} />
    </QueryClientProvider>,
  );
}

const BASE = "/api/analyses/run-1/moves/6/explanation/";

describe("CoachCard", () => {
  it("generates an engine-based explanation on request and shows the verification note", async () => {
    document.cookie = "csrftoken=t; path=/";
    const stored = new Map<string, CoachExplanation>();
    const posts: unknown[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url === "/api/auth/me/") return json({ email: "a@b.c", explanation_level: "beginner" });
      if (url === "/api/coach/status/") return json({ provider: "none", configured: false, model: "", reason: "" });
      if (url.startsWith(BASE) && (!init?.method || init.method === "GET")) {
        const level = new URL(url, "http://x").searchParams.get("level") ?? "";
        const found = stored.get(level);
        return found ? json(found) : json({ error: { code: "not_generated", message: "none" } }, 404);
      }
      if (url === BASE && init?.method === "POST") {
        const body = JSON.parse(String(init.body)) as { level: CoachExplanation["level"] };
        posts.push(body);
        const created = explanation(body.level);
        stored.set(body.level, created);
        return json(created, 201);
      }
      return json({ error: { code: "not_found", message: "nope" } }, 404);
    });

    setup();
    const button = await screen.findByRole("button", { name: /explain this move/i });
    expect(screen.getByText(/built directly from the Stockfish analysis/i)).toBeInTheDocument();
    await userEvent.click(button);

    expect(await screen.findByText(/Black played .*\(beginner\)/)).toBeInTheDocument();
    expect(screen.getByText("Engine-based")).toBeInTheDocument();
    expect(screen.getByText("What was overlooked")).toBeInTheDocument();
    expect(
      screen.getByText(/checked against the Stockfish analysis \(3 moves, 2 lines, 1 number\)/),
    ).toBeInTheDocument();
    // No AI configured: the "no provider" fallback note is not repeated as a warning.
    expect(screen.queryByText("No AI provider is configured.")).not.toBeInTheDocument();
    expect(posts).toEqual([{ level: "beginner", force: false }]);

    // Switching level after engaging generates the new level automatically.
    await userEvent.click(screen.getByRole("radio", { name: "Advanced" }));
    expect(await screen.findByText(/Black played .*\(advanced\)/)).toBeInTheDocument();
    await waitFor(() => expect(posts).toEqual([{ level: "beginner", force: false }, { level: "advanced" }]));
  });

  it("labels AI explanations, reports rejected drafts and flags unverified text", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url === "/api/auth/me/") return json({ email: "a@b.c", explanation_level: "intermediate" });
      if (url === "/api/coach/status/")
        return json({ provider: "anthropic", configured: true, model: "claude-opus-5-5", reason: "" });
      if (url.startsWith(BASE))
        return json(
          explanation("intermediate", {
            source: "ai",
            fallback_reason: null,
            fallback_message: null,
            engine_checked: false,
            checks: { moves: 2, lines: 1, numbers: 0, rejected_drafts: 1 },
          }),
        );
      return json({}, 404);
    });

    setup();
    expect(await screen.findByText("AI coach")).toBeInTheDocument();
    expect(screen.getByText(/could not be fully checked/i)).toBeInTheDocument();
    expect(screen.queryByText(/Every move, line and number/i)).not.toBeInTheDocument();
    expect(screen.getByText(/1 earlier draft was rejected/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /rewrite/i })).toBeInTheDocument();
  });
});

describe("Notation", () => {
  it("sets moves in notation style but leaves squares and words alone", () => {
    const { container } = render(<Notation text="After Nxd7, O-O and exd5 the e4 square and Knight stay." />);
    const marked = [...container.querySelectorAll("span")].map((s) => s.textContent);
    expect(marked).toEqual(["Nxd7", "O-O", "exd5"]);
  });
});
