import { ChartLine, Info } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { AccuracyTimeline } from "../components/insights/AccuracyTimeline";
import { CategoryCard, ExampleLinks } from "../components/insights/CategoryCard";
import { EvidenceBadge } from "../components/insights/EvidenceBadge";
import { PHASE_LABEL } from "../components/insights/labels";
import { PhaseBreakdown } from "../components/insights/PhaseBreakdown";
import { EmptyState, ErrorState, Skeleton } from "../components/ui/Feedback";
import { Segmented } from "../components/ui/Segmented";
import { CLASSIFICATION, ERROR_PLURAL } from "../lib/classification";
import { cn } from "../lib/format";
import { useInsights } from "../lib/queries";
import type { InsightsLast, PlayerReport, Side } from "../lib/types";

type ColorChoice = "all" | Side;

function Section({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const id = `insights-${title.toLowerCase().replace(/[^a-z]+/g, "-")}`;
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

function Stat({ label, value, detail }: { label: string; value: ReactNode; detail?: ReactNode }) {
  return (
    <div className="card p-4">
      <p className="text-xs text-fog-500">{label}</p>
      <p className="mt-1 text-3xl font-semibold leading-none text-fog-100">{value}</p>
      {detail && <div className="mt-2 text-xs text-fog-400">{detail}</div>}
    </div>
  );
}

function SampleNotice({ report }: { report: PlayerReport }) {
  const { sample } = report;
  const { side_unknown: sideUnknown, not_analysed: notAnalysed } = sample.excluded;
  return (
    <div className="card flex gap-3 p-4 text-sm" role="note" data-testid="insights-sample">
      <Info size={18} className="mt-0.5 shrink-0 text-lens-300" aria-hidden />
      <div className="space-y-1.5 text-fog-300">
        <p className="text-fog-100">
          Based on <strong>{sample.games}</strong> analysed game{sample.games === 1 ? "" : "s"} ({sample.moves} of your
          moves, forced moves left out). Only your side of each game counts.
        </p>
        {!sample.enough_for_patterns && (
          <p>
            With fewer than {sample.pattern_min_games} games everything below is an <strong>observation</strong>: one
            game is not enough to tell a habit from a one-off.
          </p>
        )}
        {sideUnknown > 0 && (
          <p>
            {sideUnknown} analysed game{sideUnknown === 1 ? " is" : "s are"} not included because your side is unknown.
            Add the names you play under in{" "}
            <Link to="/settings" className="text-lens-300 hover:text-lens-200">
              Settings
            </Link>
            , or choose your side on the game page.
          </p>
        )}
        {notAnalysed > 0 && (
          <p>
            {notAnalysed} game{notAnalysed === 1 ? " has" : "s have"} not been analysed yet.
          </p>
        )}
      </div>
    </div>
  );
}

function Methodology({ report }: { report: PlayerReport }) {
  return (
    <details className="card p-4 text-sm text-fog-300">
      <summary className="cursor-pointer font-medium text-fog-100">How these numbers are computed</summary>
      <ul className="mt-3 list-disc space-y-1.5 pl-5">
        <li>
          Only Stockfish data from the latest completed analysis of each game, and only your moves. Nothing is
          estimated.
        </li>
        <li>
          Accuracy per game is the mean per-move accuracy (the same number the game page shows); the average is over
          games.
        </li>
        <li>
          A category becomes a <strong>pattern</strong> only with at least {report.sample.pattern_min_games} games,
          occurrences in at least 3 different games, and a 95 % Wilson interval for the share of affected games whose
          lower bound is 20 % or more. Everything else is an <strong>observation</strong>.
        </li>
        <li>
          A <strong>trend</strong> needs at least {report.trend.min_games} games and a least-squares slope whose 95 %
          confidence interval excludes zero.
        </li>
        <li>Rates are per 100 non-forced moves. Intervals show how uncertain a rate is with this many moves.</li>
        <li>
          Patterns describe your analysed games, not your strength in general; more games make them more reliable.
        </li>
      </ul>
    </details>
  );
}

function Report({ report }: { report: PlayerReport }) {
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
          label="Average accuracy"
          value={report.accuracy.mean?.toFixed(1) ?? "–"}
          detail={
            report.accuracy.min !== null &&
            report.accuracy.max !== null && (
              <>
                Range {report.accuracy.min.toFixed(1)}–{report.accuracy.max.toFixed(1)}
              </>
            )
          }
        />
        <Stat
          label="Results"
          value={
            <span className="tabular">
              {results.win}–{results.draw}–{results.loss}
            </span>
          }
          detail={<>Wins–draws–losses{results.unfinished ? ` · ${results.unfinished} unfinished` : ""}</>}
        />
        <Stat label="Mistakes + blunders" value={seriousPer100?.toFixed(1) ?? "–"} detail="per 100 of your moves" />
        <div className="card p-4">
          <p className="text-xs text-fog-500">Errors in total</p>
          <ul className="mt-2 space-y-1 text-sm" aria-label="Errors by type">
            {(["inaccuracy", "mistake", "blunder"] as const).map((c) => (
              <li key={c} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-fog-300">
                  <span className="h-2 w-2 rounded-full" style={{ background: CLASSIFICATION[c].hex }} aria-hidden />
                  {ERROR_PLURAL[c]}
                </span>
                <span className="tabular text-fog-100">{errors.counts[c]}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <Section
        title="Where to focus"
        description="Ranked by how consistently each issue appears across your games. Each suggestion links to the moves behind it."
      >
        {report.priorities.length === 0 ? (
          <p className="card p-4 text-sm text-fog-300">
            No mistakes or blunders in the analysed games, so there is nothing to prioritise yet.
          </p>
        ) : (
          <ol className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {report.priorities.map((p, i) => (
              <li key={p.key} className="card flex flex-col p-4" data-testid="insight-priority">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-medium text-fog-100">
                    <span className="mr-2 text-fog-500">{i + 1}.</span>
                    {p.label}
                  </h3>
                  <EvidenceBadge evidence={p.evidence} />
                </div>
                <p className="mt-2 text-sm text-fog-400">{p.summary}</p>
                <p className="mt-2 text-sm text-fog-200">{p.advice}</p>
                <ExampleLinks examples={p.examples} />
              </li>
            ))}
          </ol>
        )}
      </Section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Section title="Accuracy over time" description={report.trend.summary}>
          <div className="card p-4">
            <AccuracyTimeline timeline={report.timeline} trend={report.trend} mean={report.accuracy.mean} />
          </div>
        </Section>
        <Section
          title="Mistakes by phase"
          description="Mistakes and blunders per 100 of your moves in each phase. The thin line is the 95 % range."
        >
          <div className="card p-4">
            <PhaseBreakdown phases={report.phases} />
          </div>
        </Section>
      </div>

      <Section
        title="Mistake categories"
        description="What kind of errors you make. One move can fall into more than one category."
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {measured.map((c) => (
            <CategoryCard key={c.key} category={c} />
          ))}
          {unmeasured.map((c) => (
            <CategoryCard key={c.key} category={c} />
          ))}
        </div>
      </Section>

      {report.openings.length > 0 && (
        <Section
          title="Openings"
          description="Your most frequent openings in the analysed games. A handful of games per opening says little on its own."
        >
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm whitespace-nowrap">
              <thead className="text-xs text-fog-500">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    Opening
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    Side
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">
                    Games
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">
                    W–D–L
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">
                    {PHASE_LABEL.opening} accuracy
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">
                    Opening mistakes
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
                    <td className="px-4 py-2.5 capitalize text-fog-300">{o.color}</td>
                    <td className="px-4 py-2.5 text-right tabular">{o.games}</td>
                    <td className="px-4 py-2.5 text-right tabular text-fog-300">
                      {o.results.win}–{o.results.draw}–{o.results.loss}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular">{o.opening_accuracy?.toFixed(1) ?? "–"}</td>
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
          <h1 className="font-display text-2xl sm:text-3xl">Insights</h1>
          <p className="mt-1 text-sm text-fog-400">
            How you play across your analysed games, from Stockfish data only.
          </p>
        </div>
        <div className={cn("flex flex-wrap gap-3", insights.isFetching && "opacity-70")}>
          <Segmented<ColorChoice>
            label="Your side"
            size="sm"
            value={color}
            onChange={setColor}
            options={[
              { value: "all", label: "Both sides" },
              { value: "white", label: "White" },
              { value: "black", label: "Black" },
            ]}
          />
          <Segmented<InsightsLast>
            label="Games"
            size="sm"
            value={last}
            onChange={setLast}
            options={[
              { value: "10", label: "Last 10" },
              { value: "25", label: "Last 25" },
              { value: "50", label: "Last 50" },
              { value: "all", label: "All" },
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
            title={filtered ? "No games match these filters" : "No analysed games yet"}
            action={
              <Link to={sideUnknown > 0 ? "/settings" : "/import"} className="text-lens-300 hover:text-lens-200">
                {sideUnknown > 0 ? "Add your player names" : "Import games"}
              </Link>
            }
          >
            {sideUnknown > 0 ? (
              <>
                {sideUnknown} analysed game{sideUnknown === 1 ? " is" : "s are"} waiting for your side to be known. Add
                the names you play under in Settings, or choose your side on each game page.
              </>
            ) : (
              <>
                Insights are built from your analysed games. Import a few games, analyse them, and they will show up
                here.
              </>
            )}
          </EmptyState>
        ) : report ? (
          <Report report={report} />
        ) : null}
      </div>
    </div>
  );
}
