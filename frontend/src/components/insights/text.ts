/**
 * Insight sentences in the interface language, built from the report's numbers. They mirror the English the
 * server writes (backend/apps/analytics/report.py), so nothing is added or estimated on the client; a category
 * or status the client does not know falls back to the server's own text.
 */
import type { I18n } from "../../i18n/context";
import { knownKey } from "../../i18n/labels";
import type { InsightCategory, PlayerReport } from "../../lib/types";

type Texts = Pick<I18n, "t" | "fmt">;

const ONE_DECIMAL = { minimumFractionDigits: 1, maximumFractionDigits: 1 } as const;
const SIGNED = { ...ONE_DECIMAL, signDisplay: "always" } as const;

/** A category's label, definition or advice; the server's text when the client has no translation for it. */
export function categoryText(
  key: string,
  part: "label" | "definition" | "advice",
  serverText: string | undefined,
  t: I18n["t"],
): string {
  const known = knownKey(`insight.${key}.${part}`);
  return known ? t(known) : (serverText ?? "");
}

/** How strong the evidence for a category is, in words ("Seen in 2 of 3 games. …"). */
export function evidenceSummary(category: InsightCategory, patternMinGames: number, { t }: Texts): string {
  const { evidence, games_with: seenIn, games_applicable: games, share_interval: interval } = category;
  if (seenIn === undefined || games === undefined) return category.summary ?? "";
  if (games === 0) return t("insight.summary.unmeasurable");
  if (evidence === "none") return t("insight.summary.none", { count: games });
  const seen = t("insight.seen", { k: seenIn, count: games });
  if (evidence === "pattern" && interval) {
    return t("insight.summary.pattern", {
      seen,
      low: Math.round(interval[0] * 100),
      high: Math.round(interval[1] * 100),
    });
  }
  if (games < patternMinGames) return t("insight.summary.tooFew", { seen, min: patternMinGames });
  return t("insight.summary.notFrequent", { seen });
}

/** The accuracy trend in words, with the slope and its 95 % interval. */
export function trendSummary(trend: PlayerReport["trend"], { t, fmt }: Texts): string {
  if (trend.status === "insufficient_data") {
    return t("insight.trend.insufficient", { min: trend.min_games, games: trend.games });
  }
  if (trend.slope_per_game === null || !trend.interval) return trend.summary;
  const low = fmt.number(trend.interval[0], SIGNED);
  const high = fmt.number(trend.interval[1], SIGNED);
  if (trend.status === "no_clear_trend") {
    return t("insight.trend.none", { slope: fmt.number(trend.slope_per_game, SIGNED), low, high });
  }
  return t(`insight.trend.${trend.status}`, {
    slope: fmt.number(Math.abs(trend.slope_per_game), ONE_DECIMAL),
    low,
    high,
  });
}
