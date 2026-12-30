import type { PlayerReport } from "../../lib/types";
import { PHASE_LABEL } from "./labels";

/**
 * Mistakes and blunders per 100 moves in each game phase. Plain HTML bars (one series, every value
 * labelled in text), with the 95 % interval as a thin whisker so small samples look uncertain.
 */
export function PhaseBreakdown({ phases }: { phases: PlayerReport["phases"] }) {
  const max = Math.max(5, ...phases.map((p) => p.serious_interval?.[1] ?? p.serious_per_100_moves ?? 0));
  const scale = (v: number) => `${Math.min(100, (v / max) * 100)}%`;
  return (
    <ul className="space-y-4">
      {phases.map((p) => {
        const value = p.serious_per_100_moves;
        return (
          <li key={p.phase}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-medium text-fog-100">{PHASE_LABEL[p.phase]}</span>
              <span className="text-fog-200">
                {value === null ? (
                  <span className="text-fog-500">no moves yet</span>
                ) : (
                  <>
                    <span className="font-semibold">{value.toFixed(1)}</span>
                    <span className="text-fog-500"> per 100 moves</span>
                  </>
                )}
              </span>
            </div>
            <div className="relative mt-1.5 h-3" aria-hidden>
              <div className="absolute inset-y-1 left-0 right-0 rounded-full bg-white/[0.04]" />
              {value !== null && value > 0 && (
                <div
                  className="absolute inset-y-0 left-0 rounded-r-[4px] bg-q-mistake"
                  style={{ width: scale(value) }}
                />
              )}
              {p.serious_interval && (
                <div
                  className="absolute top-1/2 h-px -translate-y-1/2 bg-fog-300"
                  style={{
                    left: scale(p.serious_interval[0]),
                    width: `calc(${scale(p.serious_interval[1])} - ${scale(p.serious_interval[0])})`,
                  }}
                />
              )}
            </div>
            <p className="mt-1 text-xs text-fog-500">
              {p.moves} move{p.moves === 1 ? "" : "s"} in {p.games} game{p.games === 1 ? "" : "s"}
              {p.accuracy !== null && <> · accuracy {p.accuracy.toFixed(1)}</>}
              {p.serious_interval && (
                <>
                  {" "}
                  · 95 % range {p.serious_interval[0].toFixed(1)}–{p.serious_interval[1].toFixed(1)}
                </>
              )}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
