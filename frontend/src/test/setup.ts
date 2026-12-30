import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";
import { loadMessages } from "../i18n/catalogue";

// Every language is available to every test, as it is in the app once its chunk has loaded. Loaded before the
// test file is imported, because some tests build translators at module level.
await loadMessages("ru");

// Tooling tests run in Node (`// @vitest-environment node`), where there is no DOM to reset.
const hasDom = typeof window !== "undefined";

afterEach(() => {
  vi.restoreAllMocks();
  if (!hasDom) return;
  cleanup();
  document.cookie.split(";").forEach((c) => {
    const name = c.split("=")[0]?.trim();
    if (name) document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
  });
});

// jsdom lacks matchMedia; components only use it for prefers-reduced-motion.
if (hasDom && !window.matchMedia) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}
