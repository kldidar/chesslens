import { describe, expect, it } from "vitest";
import { formatEval } from "../lib/eval";
import { createFormatters, formattingTag } from "./format";
import type { Locale } from "./locales";
import { createTranslator } from "./translate";

const fmt = (locale: Locale, languages: readonly string[] = []) =>
  createFormatters(locale, languages, createTranslator(locale).t);

/** Intl writes narrow or ordinary no-break spaces in Russian numbers; compare them as plain spaces. */
const spaces = (text: string) => text.replace(/[\u00a0\u202f]/g, " ");

describe("formatting", () => {
  it("formats in the browser's variant of the interface language", () => {
    expect(formattingTag("en", ["ru-RU", "en-GB"])).toBe("en-GB");
    expect(formattingTag("ru", ["en-US"])).toBe("ru");
    expect(formattingTag("en", ["not a tag", "en"])).toBe("en");
  });

  it("writes percentages with the locale's separator and spacing", () => {
    expect(fmt("en").percent(87.4)).toBe("87.4%");
    expect(spaces(fmt("ru").percent(87.4))).toBe("87,4 %");
    expect(fmt("en").percent(50, 0)).toBe("50%");
    expect(fmt("ru").percent(null)).toBe("–");
  });

  it("keeps engine evaluations in chess notation with a point in every language", () => {
    expect(formatEval({ cp: 125, mate: null, winner: null })).toBe("+1.25");
    expect(formatEval({ cp: -40, mate: null, winner: null })).toBe("−0.40");
  });

  it("writes file sizes", () => {
    expect(fmt("en").bytes(2048)).toBe("2 KB");
    expect(fmt("en").bytes(1_758_604)).toBe("1.7 MB");
    expect(fmt("ru").bytes(1_758_604)).toBe("1,7 МБ");
    expect(fmt("en").bytes(null)).toBe("—");
  });

  it("writes PGN dates as far as they are known", () => {
    expect(fmt("en", ["en-GB"]).pgnDate("2024.03.17")).toBe("17 Mar 2024");
    expect(fmt("en", ["en-US"]).pgnDate("2024.03.17")).toBe("Mar 17, 2024");
    expect(fmt("ru").pgnDate("2024.03.17")).toBe("17 мар. 2024 г.");
    expect(fmt("en", ["en-GB"]).pgnDate("1858.11.??")).toBe("Nov 1858");
    expect(fmt("en").pgnDate("1858.??.??")).toBe("1858");
    expect(fmt("en").pgnDate("????.??.??")).toBeNull();
    expect(fmt("en").pgnDate("")).toBeNull();
    expect(fmt("en").pgnDate("1858.13.40")).toBe("1858");
  });

  it("writes calendar days from the API without a time-zone shift", () => {
    expect(fmt("en", ["en-GB"]).day("2026-01-01")).toBe("1 Jan 2026");
    expect(fmt("ru").day("2026-12-31")).toBe("31 дек. 2026 г.");
    expect(fmt("en").day("not a date")).toBe("not a date");
  });

  it("says how long ago, then falls back to the date", () => {
    const now = Date.UTC(2026, 11, 30, 12, 0, 0);
    const ago = (seconds: number) => new Date(now - seconds * 1000).toISOString();
    expect(fmt("en").relative(ago(5 * 60), now)).toBe("5 minutes ago");
    expect(fmt("ru").relative(ago(5 * 60), now)).toBe("5 минут назад");
    expect(fmt("en").relative(ago(3 * 3600), now)).toBe("3 hours ago");
    expect(fmt("en").relative(ago(24 * 3600), now)).toBe("yesterday");
    expect(fmt("ru").relative(ago(24 * 3600), now)).toBe("вчера");
    expect(fmt("en", ["en-GB"]).relative(ago(40 * 24 * 3600), now)).toBe("20 Nov 2026");
  });

  it("joins lists", () => {
    expect(fmt("en", ["en-GB"]).list(["a", "b", "c"])).toBe("a, b and c");
    expect(fmt("ru").list(["a", "b", "c"])).toBe("a, b и c");
  });
});
