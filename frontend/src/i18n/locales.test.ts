import { afterEach, describe, expect, it, vi } from "vitest";
import { initialLocale, matchLocale, storedLocale, storeLocale, takeLocaleFromUrl } from "./locales";

afterEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, "", "/");
});

describe("choosing the interface language", () => {
  it.each([
    [["ru-RU", "en"], "ru"],
    [["de-DE", "ru"], "ru"],
    [["en-GB", "ru"], "en"],
    [["RU"], "ru"],
    [["de", "fr"], "en"],
    [[], "en"],
  ])("matches %j to %s", (languages, expected) => {
    expect(matchLocale(languages)).toBe(expected);
  });

  it("prefers a stored choice to the browser's languages", () => {
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["en-US"]);
    expect(initialLocale()).toBe("en");
    storeLocale("ru");
    expect(initialLocale()).toBe("ru");
  });

  it("takes ?lang= once, stores it and removes it from the address", () => {
    window.history.replaceState(null, "", "/dashboard?q=morphy&lang=ru#top");
    expect(takeLocaleFromUrl()).toBe("ru");
    expect(`${window.location.pathname}${window.location.search}${window.location.hash}`).toBe(
      "/dashboard?q=morphy#top",
    );
    expect(storedLocale()).toBe("ru");
    expect(takeLocaleFromUrl()).toBeNull();
  });

  it("ignores an unknown ?lang= value but still removes it", () => {
    window.history.replaceState(null, "", "/?lang=de");
    expect(takeLocaleFromUrl()).toBeNull();
    expect(window.location.search).toBe("");
    expect(storedLocale()).toBeNull();
  });

  it("ignores a stored value that is not a supported language", () => {
    window.localStorage.setItem("chesslens.locale", "de");
    expect(storedLocale()).toBeNull();
  });
});
