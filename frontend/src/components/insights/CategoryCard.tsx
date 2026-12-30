import { Link } from "react-router";
import { ClassificationBadge } from "../ui/Badge";
import { cn } from "../../lib/format";
import type { InsightCategory, InsightExample } from "../../lib/types";
import { EvidenceBadge } from "./EvidenceBadge";

export function ExampleLinks({ examples }: { examples: InsightExample[] }) {
  if (examples.length === 0) return null;
  return (
    <ul className="mt-3 space-y-1.5" aria-label="Examples from your games">
      {examples.map((e) => (
        <li key={`${e.game_id}-${e.ply}`} className="flex min-w-0 items-center gap-2 text-xs">
          <ClassificationBadge value={e.classification} />
          <Link to={`/games/${e.game_id}?ply=${e.ply}`} className="min-w-0 truncate text-fog-200 hover:text-lens-300">
            <span className="font-mono">{e.san}</span>
            <span className="text-fog-500"> · {e.game_title}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** One mistake category: evidence level first, then the numbers, the definition and examples. */
export function CategoryCard({ category }: { category: InsightCategory }) {
  const measured = category.measured;
  const comparison = category.clock_comparison;
  return (
    <article
      className={cn("card flex flex-col p-4", !measured && "bg-transparent")}
      aria-labelledby={`cat-${category.key}`}
      data-testid="insight-category"
    >
      <div className="flex items-start justify-between gap-3">
        <h3 id={`cat-${category.key}`} className={cn("font-medium", measured ? "text-fog-100" : "text-fog-400")}>
          {category.label}
        </h3>
        <EvidenceBadge evidence={category.evidence} />
      </div>
      {measured && category.summary && <p className="mt-2 text-sm text-fog-300">{category.summary}</p>}
      {measured && (category.occurrences ?? 0) > 0 && (
        <p className="mt-2 text-xs text-fog-500">
          {category.occurrences} time{category.occurrences === 1 ? "" : "s"} · {category.per_100_moves?.toFixed(1)} per
          100 moves
        </p>
      )}
      {comparison && comparison.otherwise.moves + comparison.low_clock.moves > 0 && (
        <p className="mt-2 text-xs text-fog-400">
          {comparison.low_clock.moves === 0 ? (
            <>None of your {comparison.otherwise.moves} timed moves was played with a low clock.</>
          ) : (
            <>
              With a low clock: {comparison.low_clock.per_100_moves?.toFixed(1)} per 100 moves (
              {comparison.low_clock.moves} moves); otherwise {comparison.otherwise.per_100_moves?.toFixed(1) ?? "–"} (
              {comparison.otherwise.moves} moves).{" "}
              {comparison.clearly_worse_when_low ? "Clearly worse with little time." : "No clear difference yet."}
            </>
          )}
        </p>
      )}
      <details className="mt-auto pt-3 text-xs">
        <summary className="cursor-pointer text-fog-500 hover:text-fog-200">
          {measured ? "What counts" : "Why not"}
        </summary>
        <p className="mt-1.5 text-fog-400">{category.definition}</p>
      </details>
      {category.examples && <ExampleLinks examples={category.examples} />}
    </article>
  );
}
