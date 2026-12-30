import { describe, expect, it } from "vitest";
import { createTranslator } from "./translate";

const en = createTranslator("en");
const ru = createTranslator("ru");

describe("translate", () => {
  it("returns the message in the requested language", () => {
    expect(en.t("common.tryAgain")).toBe("Try again");
    expect(ru.t("common.tryAgain")).toBe("Попробовать снова");
  });

  it("inserts values, formatting numbers for the locale and strings as given", () => {
    expect(en.t("common.vs", { white: "Morphy", black: "Duke Karl / Count Isouard" })).toBe(
      "Morphy vs Duke Karl / Count Isouard",
    );
    expect(en.t("error.retrySeconds", { count: 1500 })).toContain("1,500 seconds");
    expect(ru.t("error.retrySeconds", { count: 1500 })).toMatch(/1\s500 секунд\./u);
    // A rating is passed as a string, so it is never grouped ("2,850").
    expect(en.t("common.playerWithRating", { name: "Carlsen", rating: String(2850) })).toBe("Carlsen (2850)");
  });

  it.each([
    [1, "1 second"],
    [2, "2 seconds"],
    [0, "0 seconds"],
  ])("picks the English plural form for %d", (count, expected) => {
    expect(en.t("error.retrySeconds", { count })).toContain(`in ${expected}.`);
  });

  it.each([
    [1, "1 секунду"],
    [21, "21 секунду"],
    [2, "2 секунды"],
    [24, "24 секунды"],
    [5, "5 секунд"],
    [11, "11 секунд"],
    [12, "12 секунд"],
    [0, "0 секунд"],
    [111, "111 секунд"],
  ])("picks the Russian plural form for %d", (count, expected) => {
    expect(ru.t("error.retrySeconds", { count })).toContain(`через ${expected}.`);
  });

  it("checks keys and values at compile time", () => {
    // These lines are type errors; `npm run typecheck` fails if any of them compiles.
    // @ts-expect-error unknown key
    expect(en.t("common.doesNotExist")).toBe("common.doesNotExist");
    // @ts-expect-error a message with placeholders needs its values
    expect(en.t("common.vs")).toBe("{white} vs {black}");
    // @ts-expect-error `count` picks the plural form, so it must be a number
    expect(en.t("error.retrySeconds", { count: "3" })).toContain("3");
  });

  it("leaves a placeholder visible when a value is missing at runtime", () => {
    const loose = en.t as (key: string, values?: Record<string, string>) => string;
    expect(loose("common.vs", { white: "A" })).toBe("A vs {black}");
  });
});
