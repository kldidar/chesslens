import { describe, expect, it } from "vitest";
import { createFormatters } from "../../i18n/format";
import type { Locale } from "../../i18n/locales";
import { createTranslator } from "../../i18n/translate";
import type { InsightCategory, PlayerReport } from "../../lib/types";
import { evidenceSummary, trendSummary } from "./text";

function texts(locale: Locale) {
  const { t } = createTranslator(locale);
  return { t, fmt: createFormatters(locale, [locale === "en" ? "en-GB" : "ru-RU"], t) };
}

function trend(overrides: Partial<PlayerReport["trend"]>): PlayerReport["trend"] {
  return {
    status: "improving",
    games: 12,
    min_games: 8,
    slope_per_game: 0.84,
    interval: [0.21, 1.47],
    summary: "server sentence",
    ...overrides,
  };
}

function category(overrides: Partial<InsightCategory>): InsightCategory {
  return { key: "king_safety", label: "King safety", definition: "", measured: true, evidence: "none", ...overrides };
}

describe("insight sentences", () => {
  it("say the trend the way the server does", () => {
    const en = texts("en");
    expect(trendSummary(trend({}), en)).toBe(
      "Game accuracy is improving by about 0.8 points per game (95 % interval +0.2 to +1.5).",
    );
    expect(trendSummary(trend({ status: "declining", slope_per_game: -1.26, interval: [-2.1, -0.4] }), en)).toBe(
      "Game accuracy is declining by about 1.3 points per game (95 % interval -2.1 to -0.4).",
    );
    expect(trendSummary(trend({ status: "no_clear_trend", slope_per_game: 0.3, interval: [-0.5, 1.1] }), en)).toBe(
      "No clear trend: the change per game (+0.3 points) is within the noise (95 % interval -0.5 to +1.1).",
    );
    expect(trendSummary(trend({ status: "insufficient_data", games: 3, slope_per_game: null }), en)).toBe(
      "A trend needs at least 8 analysed games; you have 3.",
    );
  });

  it("keep the server's sentence when a number is missing", () => {
    expect(trendSummary(trend({ slope_per_game: null, interval: null }), texts("en"))).toBe("server sentence");
    expect(evidenceSummary(category({ summary: "server" }), 5, texts("en"))).toBe("server");
  });

  it("grade the evidence in words", () => {
    const en = texts("en");
    expect(evidenceSummary(category({ games_with: 0, games_applicable: 0 }), 5, en)).toBe(
      "No analysed game gave a chance to measure this yet.",
    );
    expect(evidenceSummary(category({ games_with: 0, games_applicable: 3 }), 5, en)).toBe(
      "Not seen in 3 analysed games.",
    );
    expect(evidenceSummary(category({ evidence: "observation", games_with: 2, games_applicable: 9 }), 5, en)).toBe(
      "Seen in 2 of 9 games. Not frequent enough across games to call it a pattern yet.",
    );
  });

  it("decline Russian numbers and use a decimal comma for the slope", () => {
    const ru = texts("ru");
    expect(evidenceSummary(category({ games_with: 0, games_applicable: 5 }), 5, ru)).toBe(
      "Не встречалось в 5 проанализированных партиях.",
    );
    expect(evidenceSummary(category({ evidence: "observation", games_with: 2, games_applicable: 3 }), 5, ru)).toBe(
      "Встречалось в 2 из 3 партий. Это слишком мало партий, чтобы отличить привычку от случайности; нужно хотя бы 5.",
    );
    expect(trendSummary(trend({}), ru)).toBe(
      "Точность партий растёт примерно на 0,8 пункта за партию (95 % интервал от +0,2 до +1,5).",
    );
  });
});
