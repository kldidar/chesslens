import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../i18n/I18nProvider";
import type { Locale } from "../../i18n/locales";
import { ServiceStatus } from "./ServiceStatus";

function setup(reply: () => Promise<Response>, locale: Locale = "en") {
  vi.spyOn(globalThis, "fetch").mockImplementation(reply);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <I18nProvider locale={locale}>
      <QueryClientProvider client={client}>
        <ServiceStatus />
      </QueryClientProvider>
    </I18nProvider>,
  );
}

function readiness(engine: "ok" | "unavailable", status = 200) {
  const body = {
    status: engine === "ok" ? "ok" : "degraded",
    components: { database: "ok", redis: "ok", engine, ffmpeg: "ok" },
    ai_provider: "none",
  };
  return async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

afterEach(() => vi.restoreAllMocks());

describe("ServiceStatus", () => {
  it("stays empty while the server is healthy", async () => {
    setup(readiness("ok"));
    const region = screen.getByRole("status", { name: "Server status" });
    await vi.waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
    expect(region).toBeEmptyDOMElement();
  });

  it("says which part of the server is missing", async () => {
    setup(readiness("unavailable"));
    expect(await screen.findByText(/The chess engine is not available on this server/)).toBeInTheDocument();
  });

  it("says when the server cannot be reached, in the interface language", async () => {
    setup(() => Promise.reject(new TypeError("Failed to fetch")), "ru");
    expect(await screen.findByText(/ChessLens не может связаться со своим сервером/)).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Состояние сервера" })).toHaveTextContent("каждые 20 секунд");
  });
});
