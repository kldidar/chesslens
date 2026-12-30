import { Link } from "react-router";
import { ClassificationBadge } from "../ui/Badge";
import { useI18n } from "../../i18n/context";
import { cn } from "../../lib/format";
import type { InsightCategory, InsightExample } from "../../lib/types";
import { EvidenceBadge } from "./EvidenceBadge";
import { categoryText, evidenceSummary } from "./text";

const ONE_DECIMAL = { minimumFractionDigits: 1, maximumFractionDigits: 1 } as const;

export function ExampleLinks({ examples }: { examples: InsightExample[] }) {
  const { t } = useI18n();
  if (examples.length === 0) return null;
  return (
    <ul className="mt-3 space-y-1.5" aria-label={t("insights.examples")}>
      {examples.map((e) => (
        <li key={`${e.game_id}-${e.ply}`} className="flex min-w-0 items-center gap-2 text-caption">
          <ClassificationBadge value={e.classification} />
          <Link to={`/games/${e.game_id}?ply=${e.ply}`} className="min-w-0 truncate text-primary hover:text-accent-ink">
            <span className="font-mono">{e.san}</span>
            <span className="text-muted"> · {e.game_title}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** One mistake category: evidence level first, then the numbers, the definition and examples. */
export function CategoryCard({ category, patternMinGames }: { category: InsightCategory; patternMinGames: number }) {
  const i18n = useI18n();
  const { t, fmt } = i18n;
  const per100 = (value: number | null | undefined) => (value == null ? "–" : fmt.number(value, ONE_DECIMAL));
  const measured = category.measured;
  const comparison = category.clock_comparison;
  return (
    <article
      className={cn("panel flex flex-col p-4", !measured && "bg-transparent")}
      aria-labelledby={`cat-${category.key}`}
      data-testid="insight-category"
    >
      <div className="flex items-start justify-between gap-3">
        <h3 id={`cat-${category.key}`} className={cn("font-medium", measured ? "text-primary" : "text-muted")}>
          {categoryText(category.key, "label", category.label, t)}
        </h3>
        <EvidenceBadge evidence={category.evidence} />
      </div>
      {measured && category.summary && (
        <p className="mt-2 text-body-ui text-secondary">{evidenceSummary(category, patternMinGames, i18n)}</p>
      )}
      {measured && (category.occurrences ?? 0) > 0 && (
        <p className="mt-2 text-caption text-muted">
          {t("insights.occurrences", { count: category.occurrences ?? 0, rate: per100(category.per_100_moves) })}
        </p>
      )}
      {comparison && comparison.otherwise.moves + comparison.low_clock.moves > 0 && (
        <p className="mt-2 text-caption text-muted">
          {comparison.low_clock.moves === 0
            ? t("insights.clock.none", { count: comparison.otherwise.moves })
            : `${t("insights.clock.compare", {
                low: per100(comparison.low_clock.per_100_moves),
                lowMoves: t("insights.moves", { count: comparison.low_clock.moves }),
                rest: per100(comparison.otherwise.per_100_moves),
                restMoves: t("insights.moves", { count: comparison.otherwise.moves }),
              })} ${comparison.clearly_worse_when_low ? t("insights.clock.worse") : t("insights.clock.same")}`}
        </p>
      )}
      <details className="mt-auto pt-3 text-caption">
        <summary className="cursor-pointer text-muted hover:text-primary">
          {measured ? t("insights.whatCounts") : t("insights.whyNot")}
        </summary>
        <p className="mt-1.5 text-muted">{categoryText(category.key, "definition", category.definition, t)}</p>
      </details>
      {category.examples && <ExampleLinks examples={category.examples} />}
    </article>
  );
}
