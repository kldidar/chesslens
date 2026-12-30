import { act, renderHook } from "@testing-library/react";
// public/appearance.js, the classic script that sets the theme before the first paint.
import BOOT_SCRIPT from "../../public/appearance.js?raw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CANVAS } from "../styles/tokens.gen";
import {
  APPEARANCE_KEY,
  APPEARANCES,
  defaultAppearance,
  readAppearance,
  resolveTheme,
  setAppearance,
  startAppearance,
  useAppearance,
} from "./appearance";

const runBootScript = () => new Function(BOOT_SCRIPT)();

function prefersLight(matches: boolean) {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query: string) =>
      ({
        matches: query.includes("light") ? matches : false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList,
  );
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
  document.head.innerHTML = '<meta name="theme-color" content="#000000" />';
  window.history.replaceState({}, "", "/");
});

afterEach(() => {
  window.history.replaceState({}, "", "/");
});

describe("the boot script", () => {
  it("defaults to Graphite in the app", () => {
    runBootScript();
    expect(document.documentElement.dataset.theme).toBe("graphite");
  });

  it("follows the system on a shared page", () => {
    window.history.replaceState({}, "", "/s/abc123");
    runBootScript();
    expect(document.documentElement.dataset.theme).toBe("system");
  });

  it.each(APPEARANCES)("applies a stored %s", (value) => {
    window.history.replaceState({}, "", "/s/abc123");
    localStorage.setItem(APPEARANCE_KEY, value);
    runBootScript();
    expect(document.documentElement.dataset.theme).toBe(value);
  });

  it("ignores a stored value it does not know", () => {
    localStorage.setItem(APPEARANCE_KEY, "sepia");
    runBootScript();
    expect(document.documentElement.dataset.theme).toBe("graphite");
  });

  it("keeps the default when storage is blocked", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    runBootScript();
    expect(document.documentElement.dataset.theme).toBe("graphite");
  });

  it("uses the same key, values and share-page rule as the app", () => {
    expect(BOOT_SCRIPT).toContain(`"${APPEARANCE_KEY}"`);
    for (const value of APPEARANCES) expect(BOOT_SCRIPT).toContain(`"${value}"`);
    expect(BOOT_SCRIPT).toContain('"/s/"');
    expect(defaultAppearance("/s/x")).toBe("system");
    expect(defaultAppearance("/games/1")).toBe("graphite");
  });
});

describe("the appearance module", () => {
  it("stores and applies a choice, with the matching toolbar colour", () => {
    setAppearance("paper");
    expect(localStorage.getItem(APPEARANCE_KEY)).toBe("paper");
    expect(document.documentElement.dataset.theme).toBe("paper");
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute("content")).toBe(CANVAS.paper);
    expect(readAppearance()).toBe("paper");
  });

  it("still applies a choice when storage is blocked", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("blocked", "QuotaExceededError");
    });
    setAppearance("paper");
    expect(document.documentElement.dataset.theme).toBe("paper");
  });

  it("resolves System from the device's colour scheme", () => {
    prefersLight(true);
    expect(resolveTheme("system")).toBe("paper");
    prefersLight(false);
    expect(resolveTheme("system")).toBe("graphite");
    expect(resolveTheme("paper")).toBe("paper");
  });

  it("follows a choice made in another tab", () => {
    const stop = startAppearance();
    window.dispatchEvent(new StorageEvent("storage", { key: APPEARANCE_KEY, newValue: "paper" }));
    expect(document.documentElement.dataset.theme).toBe("paper");
    window.dispatchEvent(new StorageEvent("storage", { key: APPEARANCE_KEY, newValue: null }));
    expect(document.documentElement.dataset.theme).toBe("graphite");
    stop();
  });

  it("re-renders components when the appearance changes", () => {
    prefersLight(true);
    const { result } = renderHook(() => useAppearance());
    expect(result.current.appearance).toBe("graphite");
    act(() => result.current.setAppearance("system"));
    expect(result.current.appearance).toBe("system");
    expect(result.current.theme).toBe("paper");
  });
});
