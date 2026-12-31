import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "./api";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const csrfFailed = () => json({ error: { code: "csrf_failed", message: "Reload the page and try again." } }, 403);

afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.lang = "en";
});

describe("the request language", () => {
  it("asks for field messages in the language the page is shown in", async () => {
    const sent: (string | null)[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      sent.push(new Headers(init?.headers).get("Accept-Language"));
      return json({ ok: true });
    });
    document.documentElement.lang = "ru";
    await api.get("/api/auth/me/");
    document.documentElement.lang = "en";
    await api.get("/api/auth/me/");
    document.documentElement.lang = "x-unknown";
    await api.get("/api/auth/me/");
    expect(sent).toEqual(["ru", "en", null]); // an unknown page language leaves the browser's own header
  });
});

describe("api.getAll", () => {
  it("asks for the largest page, follows next on this origin only, and returns every item", async () => {
    const urls: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      urls.push(url);
      if (url === "/api/shares/?game=g1&page_size=100") {
        // DRF builds absolute links from the request's host, which behind a dev proxy is another origin.
        return json({
          count: 3,
          next: "http://127.0.0.1:8000/api/shares/?game=g1&page=2&page_size=100",
          previous: null,
          results: [1, 2],
        });
      }
      if (url === "/api/shares/?game=g1&page=2&page_size=100") {
        return json({
          count: 3,
          next: null,
          previous: "http://127.0.0.1:8000/api/shares/?game=g1&page_size=100",
          results: [3],
        });
      }
      throw new Error(`unexpected request ${url}`);
    });

    await expect(api.getAll<number>("/api/shares/?game=g1")).resolves.toEqual([1, 2, 3]);
    expect(urls).toEqual(["/api/shares/?game=g1&page_size=100", "/api/shares/?game=g1&page=2&page_size=100"]);
  });

  it("stops after a bounded number of pages if next never ends", async () => {
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => json({ count: 1, next: "/api/videos/?page=2", previous: null, results: ["v"] }));
    const items = await api.getAll<string>("/api/videos/");
    expect(fetch).toHaveBeenCalledTimes(50);
    expect(items).toHaveLength(50);
  });
});

describe("CSRF failures", () => {
  function server(refuse: (token: string | null) => boolean) {
    const calls: { url: string; token: string | null }[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      const token = new Headers(init?.headers).get("X-CSRFToken");
      calls.push({ url, token });
      if (url === "/api/auth/csrf/") {
        document.cookie = "csrftoken=fresh; path=/";
        return json({ csrfToken: "fresh" });
      }
      return refuse(token) ? csrfFailed() : json({ ok: true });
    });
    return calls;
  }

  it("fetches a fresh token and sends an unsafe request once more", async () => {
    document.cookie = "csrftoken=stale; path=/";
    const calls = server((token) => token === "stale");
    await expect(api.post("/api/shares/", { game_id: "g1" })).resolves.toEqual({ ok: true });
    expect(calls).toEqual([
      { url: "/api/shares/", token: "stale" },
      { url: "/api/auth/csrf/", token: null },
      { url: "/api/shares/", token: "fresh" },
    ]);
  });

  it("retries only once", async () => {
    document.cookie = "csrftoken=stale; path=/";
    const calls = server(() => true);
    await expect(api.post("/api/shares/", {})).rejects.toMatchObject({ status: 403, code: "csrf_failed" });
    expect(calls.filter((c) => c.url === "/api/shares/")).toHaveLength(2);
  });

  it("does not retry other refusals", async () => {
    document.cookie = "csrftoken=t; path=/";
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => json({ error: { code: "permission_denied", message: "No." } }, 403));
    await expect(api.delete("/api/shares/s1/")).rejects.toMatchObject({ code: "permission_denied" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
