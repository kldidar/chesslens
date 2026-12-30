import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run against the real stack (Django + Celery worker + Stockfish + Postgres +
 * Redis, with the SPA served by Vite or by Django). Nothing is mocked. Start the services first —
 * see the "Tests" section of README.md — then `npm run e2e`.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 240_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://127.0.0.1:5173",
    // The specs read English text; pin the browser language so a machine set to Russian runs them the same.
    locale: "en-GB",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
  },
  projects: [{ name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
});
