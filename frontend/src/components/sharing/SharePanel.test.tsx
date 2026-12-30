import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ShareLink } from "../../lib/types";
import { SharePanel } from "./SharePanel";

const LINK: ShareLink = {
  id: "s1",
  token: "tok_abcdefghijklmnopqrstu",
  path: "/s/tok_abcdefghijklmnopqrstu",
  game_id: "g1",
  game_title: "Alice vs Bob",
  run_id: "r1",
  preset: "standard",
  video_id: null,
  video_available: false,
  hide_names: true,
  expires_at: "2026-12-28T10:00:00Z",
  expired: false,
  view_count: 0,
  last_viewed_at: null,
  created_at: new Date().toISOString(),
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
/** Every list endpoint answers one page of `{count, next, previous, results}`. */
const page = <T,>(results: T[]) => ({ count: results.length, next: null, previous: null, results });

afterEach(() => vi.restoreAllMocks());

describe("SharePanel", () => {
  it("creates a link only on request, with the chosen options, and turns it off", async () => {
    document.cookie = "csrftoken=test-token";
    let links: ShareLink[] = [];
    const calls: { method: string; url: string; body: unknown }[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      calls.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : null });
      if (url.startsWith("/api/analyses/r1/videos/")) return json(page([]));
      if (method === "POST" && url === "/api/shares/") {
        links = [LINK];
        return json(LINK, 201);
      }
      if (method === "DELETE") {
        links = [];
        return new Response(null, { status: 204 });
      }
      return json(page(links));
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <SharePanel gameId="g1" runId="r1" onClose={() => undefined} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const user = userEvent.setup();

    expect(await screen.findByText("No public links for this game. It is private.")).toBeInTheDocument();
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(0);

    await user.click(screen.getByRole("checkbox", { name: /hide player names/i }));
    await user.selectOptions(screen.getByRole("combobox", { name: /link expires/i }), "7");
    await user.click(screen.getByRole("button", { name: "Create link" }));

    const field = await screen.findByRole("textbox", { name: "Public link" });
    expect(field).toHaveValue(`${window.location.origin}/s/tok_abcdefghijklmnopqrstu`);
    expect(screen.getByText(/Names hidden · expires/)).toBeInTheDocument();
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({
      game_id: "g1",
      run_id: "r1",
      hide_names: true,
      expires_in_days: 7,
      video_id: null,
    });

    await user.click(screen.getByRole("button", { name: "Turn off" }));
    expect(await screen.findByText("No public links for this game. It is private.")).toBeInTheDocument();
    expect(calls.some((c) => c.method === "DELETE" && c.url === "/api/shares/s1/")).toBe(true);
  });
});
