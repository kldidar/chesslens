import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "./api";

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });

afterEach(() => vi.restoreAllMocks());

describe("api.getAll", () => {
  it("asks for the largest page, follows next on this origin only, and returns every item", async () => {
    const urls: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      urls.push(url);
      if (url === "/api/shares/?game=g1&page_size=100") {
        // DRF builds absolute links from the request's host, which behind a dev proxy is another origin.
        return json({ count: 3, next: "http://127.0.0.1:8000/api/shares/?game=g1&page=2&page_size=100", previous: null, results: [1, 2] });
      }
      if (url === "/api/shares/?game=g1&page=2&page_size=100") {
        return json({ count: 3, next: null, previous: "http://127.0.0.1:8000/api/shares/?game=g1&page_size=100", results: [3] });
      }
      throw new Error(`unexpected request ${url}`);
    });

    await expect(api.getAll<number>("/api/shares/?game=g1")).resolves.toEqual([1, 2, 3]);
    expect(urls).toEqual(["/api/shares/?game=g1&page_size=100", "/api/shares/?game=g1&page=2&page_size=100"]);
  });

  it("stops after a bounded number of pages if next never ends", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      json({ count: 1, next: "/api/videos/?page=2", previous: null, results: ["v"] }),
    );
    const items = await api.getAll<string>("/api/videos/");
    expect(fetch).toHaveBeenCalledTimes(50);
    expect(items).toHaveLength(50);
  });
});
