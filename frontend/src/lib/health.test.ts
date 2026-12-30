import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchReadiness, serviceProblems, type Readiness } from "./health";

const HEALTHY: Readiness = {
  status: "ok",
  components: { database: "ok", redis: "ok", engine: "ok", ffmpeg: "ok" },
  ai_provider: "none",
};

function respond(body: unknown, status = 200, contentType = "application/json") {
  return vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(typeof body === "string" ? body : JSON.stringify(body), {
      status,
      headers: { "Content-Type": contentType },
    }),
  );
}

afterEach(() => vi.restoreAllMocks());

describe("fetchReadiness", () => {
  it("reads the readiness endpoint", async () => {
    const spy = respond(HEALTHY);
    await expect(fetchReadiness()).resolves.toEqual(HEALTHY);
    expect(String(spy.mock.calls[0]?.[0])).toBe("/api/health/ready/");
  });

  it("reads the body of a 503 too, because it says what is down", async () => {
    const down: Readiness = { ...HEALTHY, status: "down", components: { ...HEALTHY.components, redis: "unavailable" } };
    respond(down, 503);
    await expect(fetchReadiness()).resolves.toEqual(down);
  });

  it("treats other statuses, other shapes and HTML error pages as unreachable", async () => {
    respond(HEALTHY, 502);
    await expect(fetchReadiness()).resolves.toBeNull();
    respond({ status: "fine" });
    await expect(fetchReadiness()).resolves.toBeNull();
    respond({ ...HEALTHY, components: { database: "ok" } });
    await expect(fetchReadiness()).resolves.toBeNull();
    respond("<html>Bad gateway</html>", 503, "text/html");
    await expect(fetchReadiness()).resolves.toBeNull();
  });

  it("treats a network failure as unreachable but lets an abort through", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(fetchReadiness()).resolves.toBeNull();
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new DOMException("aborted", "AbortError"));
    await expect(fetchReadiness()).rejects.toThrow("aborted");
  });
});

describe("serviceProblems", () => {
  it("lists nothing for a healthy server", () => {
    expect(serviceProblems(HEALTHY)).toEqual([]);
  });

  it("lists each unavailable part, most serious first", () => {
    const report: Readiness = {
      status: "degraded",
      components: { database: "ok", redis: "ok", engine: "unavailable", ffmpeg: "unavailable" },
      ai_provider: "none",
    };
    expect(serviceProblems(report)).toEqual(["engine", "ffmpeg"]);
  });

  it("reports an unreachable server on its own", () => {
    expect(serviceProblems(null)).toEqual(["unreachable"]);
  });
});
