import { ChartLine, Info } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { AccuracyTimeline } from "../components/insights/AccuracyTimeline";
import { CategoryCard, ExampleLinks } from "../components/insights/CategoryCard";
import { EvidenceBadge } from "../components/insights/EvidenceBadge";
import { PhaseBreakdown } from "../components/insights/PhaseBreakdown";
import { categoryText, evidenceSummary, trendSummary } from "../components/insights/text";
import { EmptyState, ErrorState, Skeleton } from "../components/ui/Feedback";
import { Segmented } from "../components/ui/Segmented";
import { useI18n, type I18n } from "../i18n/context";
import { CLASSIFICATION } from "../lib/classification";
import { cn } from "../lib/format";
import { useInsights } from "../lib/queries";
import type { InsightCategory, InsightsLast, PlayerReport, Side } from "../lib/types";

type ColorChoice = "all" | Side;

function Section({
  id: name,
  title,
  description,
  children,
  className,
}: {
  /** Stable part of the heading id; titles change with the language. */
  id: string;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const id = `insights-${name}`;
  return (
    <section aria-labelledby={id} className={className}>
      <h2 id={id} className="font-display text-xl">
        {title}
      </h2>
      {description && <p className="mt-1 text-sm text-fog-400">{description}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** A priority's evidence sentence, from the matching category's numbers when the report has them. */
function summaryOf(
  category: InsightCategory | undefined,
  serverSummary: string,
  patternMin: number,
  i18n: Pick<I18n, "t" | "fmt">,
): string {
  return category ? evidenceSummary(category, patternMin, i18n) : serverSummary;
}

function Stat({ label, value, detail }: { label: string; value: ReactNode; detail?: ReactNode }) {
  return (
    <div className="card p-4">
      <p className="text-xs text-fog-500">{label}</p>
      <p className="mt-1 text-3xl font-semibold leading-none text-fog-100">{value}</p>
      {detail && <div className="mt-2 text-xs text-fog-400">{detail}</div>}
    </div>
  );
}

const ONE_DECIMAL = { minimumFractionDigits: 1, maximumFractionDigits: 1 } as const;
const bold = (chunks: ReactNode) => <strong>{chunks}</strong>;

function SampleNotice({ report }: { report: PlayerReport }) {
  const { t, rich } = useI18n();
  const { sample } = report;
  const { side_unknown: sideUnknown, not_analysed: notAnalysed } = sample.excluded;
  return (
    <div className="card flex gap-3 p-4 text-sm" role="note" data-testid="insights-sample">
      <Info size={18} className="mt-0.5 shrink-0 text-lens-300" aria-hidden />
      <div className="space-y-1.5 text-fog-300">
        <p className="text-fog-100">
          {rich("insights.basedOn", { b: bold }, { count: sample.games, moves: sample.moves })}
        </p>
        {!sample.enough_for_patterns && (
          <p>{rich("insights.fewGames", { b: bold }, { min: sample.pattern_min_games })}</p>
        )}
        {sideUnknown > 0 && (
          <p>
            {rich(
              "insights.sideUnknown",
              {
                link: (chunks) => (
                  <Link to="/settings" className="text-lens-300 hover:text-lens-200">
                    {chunks}
                  </Link>
                ),
              },
              { count: sideUnknown },
            )}
          </p>
        )}
        {notAnalysed > 0 && <p>{t("insights.notAnalysed", { count: notAnalysed })}</p>}
      </div>
    </div>
  );
}

function Methodology({ report }: { report: PlayerReport }) {
  const { t, rich } = useI18n();
  return (
    <details className="card p-4 text-sm text-fog-300">
      <summary className="cursor-pointer font-medium text-fog-100">{t("insights.method.title")}</summary>
      <ul className="mt-3 list-disc space-y-1.5 pl-5">
        <li>{t("insights.method.data")}</li>
        <li>{t("insights.method.accuracy")}</li>
        <li>{rich("insights.method.pattern", { b: bold }, { min: report.sample.pattern_min_games })}</li>
        <li>{rich("insights.method.trend", { b: bold }, { min: report.trend.min_games })}</li>
        <li>{t("insights.method.rates")}</li>
        <li>{t("insights.method.scope")}</li>
      </ul>
    </details>
  );
}

function Report({ report }: { report: PlayerReport }) {
  const i18n = useI18n();
  const { t, fmt } = i18n;
  const decimal = (value: number | null) => (value === null ? "–" : fmt.number(value, ONE_DECIMAL));
  const patternMin = report.sample.pattern_min_games;
  const categoryByKey = new Map(report.categories.map((c) => [c.key, c]));
  const { errors, results } = report;
  const serious = errors.counts.mistake + errors.counts.blunder;
  const seriousPer100 = report.sample.moves ? (100 * serious) / report.sample.moves : null;
  const measured = report.categories.filter((c) => c.measured);
  const unmeasured = report.categories.filter((c) => !c.measured);

  return (
    <div className="space-y-8">
      <SampleNotice report={report} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label={t("insights.avgAccuracy")}
          value={decimal(report.accuracy.mean)}
          detail={
            report.accuracy.min !== null &&
            report.accuracy.max !== null &&
            t("insights.range", { min: decimal(report.accuracy.min), max: decimal(report.accuracy.max) })
          }
        />
        <Stat
          label={t("insights.results")}
          value={
            <span className="tabular">
              {results.win}–{results.draw}–{results.loss}
            </span>
          }
          detail={
            results.unfinished
              ? `${t("insights.resultsDetail")} · ${t("insights.unfinished", { n: results.unfinished })}`
              : t("insights.resultsDetail")
          }
        />
        <Stat label={t("insights.serious")} value={decimal(seriousPer100)} detail={t("insights.per100")} />
        <div className="card p-4">
          <p className="text-xs text-fog-500">{t("insights.errorsTotal")}</p>
          <ul className="mt-2 space-y-1 text-sm" aria-label={t("insights.errorsByType")}>
            {(["inaccuracy", "mistake", "blunder"] as const).map((c) => (
              <li key={c} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-fog-300">
                  <span className="h-2 w-2 rounded-full" style={{ background: CLASSIFICATION[c].hex }} aria-hidden />
                  {t(`classification.plural.${c}`)}
                </span>
                <span className="tabular text-fog-100">{errors.counts[c]}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <Section id="focus" title={t("insights.focus")} description={t("insights.focusLead")}>
        {report.priorities.length === 0 ? (
          <p className="card p-4 text-sm text-fog-300">{t("insights.nothingToFocus")}</p>
        ) : (
          <ol className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {report.priorities.map((p, i) => (
              <li key={p.key} className="card flex flex-col p-4" data-testid="insight-priority">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-medium text-fog-100">
                    <span className="mr-2 text-fog-500">{i + 1}.</span>
                    {categoryText(p.key, "label", p.label, t)}
                  </h3>
                  <EvidenceBadge evidence={p.evidence} />
                </div>
                <p className="mt-2 text-sm text-fog-400">
                  {summaryOf(categoryByKey.get(p.key), p.summary, patternMin, i18n)}
                </p>
                <p className="mt-2 text-sm text-fog-200">{categoryText(p.key, "advice", p.advice, t)}</p>
                <ExampleLinks examples={p.examples} />
              </li>
            ))}
          </ol>
        )}
      </Section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Section id="timeline" title={t("insights.timeline")} description={trendSummary(report.trend, i18n)}>
          <div className="card p-4">
            <AccuracyTimeline timeline={report.timeline} trend={report.trend} mean={report.accuracy.mean} />
          </div>
        </Section>
        <Section id="phases" title={t("insights.phases")} description={t("insights.phasesLead")}>
          <div className="card p-4">
            <PhaseBreakdown phases={report.phases} />
          </div>
        </Section>
      </div>

      <Section id="categories" title={t("insights.categories")} description={t("insights.categoriesLead")}>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {measured.map((c) => (
            <CategoryCard key={c.key} category={c} patternMinGames={patternMin} />
          ))}
          {unmeasured.map((c) => (
            <CategoryCard key={c.key} category={c} patternMinGames={patternMin} />
          ))}
        </div>
      </Section>

      {report.openings.length > 0 && (
        <Section id="openings" title={t("insights.openings")} description={t("insights.openingsLead")}>
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm whitespace-nowrap">
              <thead className="text-xs text-fog-500">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    {t("insights.col.opening")}
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    {t("insights.col.side")}
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">
                    {t("insights.col.games")}
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">
                    {t("insights.col.wdl")}
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">
                    {t("insights.col.openingAccuracy")}
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">
                    {t("insights.col.openingMistakes")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {report.openings.map((o) => (
                  <tr key={`${o.opening}-${o.color}`} className="border-t border-white/[0.05]">
                    <td className="px-4 py-2.5">
                      <span className="text-fog-100">{o.opening}</span>
                      {o.eco && !o.opening.startsWith("ECO") && (
                        <span className="ml-2 font-mono text-xs text-fog-500">{o.eco}</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-fog-300">{t(`common.${o.color}`)}</td>
                    <td className="px-4 py-2.5 text-right tabular">{o.games}</td>
                    <td className="px-4 py-2.5 text-right tabular text-fog-300">
                      {o.results.win}–{o.results.draw}–{o.results.loss}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular">{decimal(o.opening_accuracy)}</td>
                    <td className="px-4 py-2.5 text-right tabular">{o.opening_serious_errors}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      <Methodology report={report} />
    </div>
  );
}

/** Player statistics across analysed games: observations vs. statistically supported patterns. */
export default function InsightsPage() {
  const { t } = useI18n();
  const [color, setColor] = useState<ColorChoice>("all");
  const [last, setLast] = useState<InsightsLast>("all");
  const insights = useInsights(color === "all" ? null : color, last);
  const report = insights.data;
  const filtered = color !== "all" || last !== "all";
  const sideUnknown = report?.sample.excluded.side_unknown ?? 0;

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl">{t("insights.title")}</h1>
          <p className="mt-1 text-sm text-fog-400">{t("insights.lead")}</p>
        </div>
        <div className={cn("flex flex-wrap gap-3", insights.isFetching && "opacity-70")}>
          <Segmented<ColorChoice>
            label={t("insights.side")}
            size="sm"
            value={color}
            onChange={setColor}
            options={[
              { value: "all", label: t("insights.bothSides") },
              { value: "white", label: t("common.white") },
              { value: "black", label: t("common.black") },
            ]}
          />
          <Segmented<InsightsLast>
            label={t("insights.games")}
            size="sm"
            value={last}
            onChange={setLast}
            options={[
              { value: "10", label: t("insights.lastN", { n: 10 }) },
              { value: "25", label: t("insights.lastN", { n: 25 }) },
              { value: "50", label: t("insights.lastN", { n: 50 }) },
              { value: "all", label: t("insights.all") },
            ]}
          />
        </div>
      </div>

      <div className="mt-6">
        {insights.isPending ? (
          <div className="space-y-4" aria-busy>
            <Skeleton className="h-20" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Skeleton className="h-28" />
              <Skeleton className="h-28" />
              <Skeleton className="h-28" />
              <Skeleton className="h-28" />
            </div>
            <Skeleton className="h-64" />
          </div>
        ) : insights.isError ? (
          <ErrorState error={insights.error} onRetry={() => void insights.refetch()} />
        ) : report && report.sample.games === 0 ? (
          <EmptyState
            icon={<ChartLine size={28} aria-hidden />}
            title={filtered ? t("insights.noMatch") : t("insights.empty")}
            action={
              <Link to={sideUnknown > 0 ? "/settings" : "/import"} className="text-lens-300 hover:text-lens-200">
                {sideUnknown > 0 ? t("insights.addNames") : t("insights.importGames")}
              </Link>
            }
          >
            {sideUnknown > 0 ? t("insights.waitingSide", { count: sideUnknown }) : t("insights.emptyBody")}
          </EmptyState>
        ) : report ? (
          <Report report={report} />
        ) : null}
      </div>
    </div>
  );
}
