import { scaleLinear } from "d3-scale";
import { useMemo, useState, type MouseEvent } from "react";
import { Link, useNavigate } from "react-router";
import type { PlayerReport } from "../../lib/types";
import { useElementWidth } from "../../lib/useElementWidth";
import { OUTCOME_LABEL, formatInsightDate } from "./labels";

const HEIGHT = 208;
const PAD = { left: 34, right: 58, top: 14, bottom: 26 };
const SURFACE = "#11141a"; // card surface (ink-850): ring colour for dots
const ACCENT = "#e2a63b"; // lens-500
const GRID = "#1e232d";
const TEXT_MUTED = "#7c7b75";
const TEXT_SECONDARY = "#9a9890";

type Timeline = PlayerReport["timeline"];
type Point = Timeline[number] & { accuracy: number; index: number };

/**
 * Accuracy of each analysed game in chronological order (one series, so no legend). A trend line
 * is drawn only when the server found a statistically clear trend; otherwise only the average.
 */
export function AccuracyTimeline({
  timeline,
  trend,
  mean,
}: {
  timeline: Timeline;
  trend: PlayerReport["trend"];
  mean: number | null;
}) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const navigate = useNavigate();

  const points = useMemo<Point[]>(
    () =>
      timeline
        .filter((t): t is Timeline[number] & { accuracy: number } => t.accuracy !== null)
        .map((t, index) => ({ ...t, index })),
    [timeline],
  );
  const n = points.length;
  const lowest = Math.min(...points.map((p) => p.accuracy), mean ?? 100);
  const y = useMemo(
    () =>
      scaleLinear()
        .domain([Math.max(0, Math.floor((lowest - 5) / 10) * 10), 100])
        .range([HEIGHT - PAD.bottom, PAD.top]),
    [lowest],
  );
  const x = useMemo(() => {
    const right = Math.max(PAD.left + 1, width - PAD.right);
    return n <= 1
      ? () => (PAD.left + right) / 2
      : scaleLinear()
          .domain([0, n - 1])
          .range([PAD.left, right]);
  }, [n, width]);

  const slope = trend.slope_per_game;
  const showTrend = (trend.status === "improving" || trend.status === "declining") && slope !== null && n >= 2;
  const fitted = useMemo(() => {
    if (!showTrend || slope === null) return null;
    // Least-squares line through (mean index, mean accuracy) with the server's slope.
    const meanY = points.reduce((s, p) => s + p.accuracy, 0) / n;
    const meanX = (n - 1) / 2;
    const at = (i: number) => meanY + slope * (i - meanX);
    return { y0: at(0), y1: at(n - 1) };
  }, [showTrend, slope, points, n]);

  function nearest(event: MouseEvent<SVGRectElement>): number | null {
    const first = points[0];
    if (!first) return null;
    const px = event.clientX - event.currentTarget.getBoundingClientRect().left;
    let best = first;
    for (const p of points) if (Math.abs(x(p.index) - px) < Math.abs(x(best.index) - px)) best = p;
    return best.index;
  }

  const active = hover !== null ? points[hover] : undefined;
  const first = points[0];
  const last = points[n - 1];
  const path = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.index)} ${y(p.accuracy)}`).join(" ");

  return (
    <figure className="m-0">
      <div ref={ref} className="relative w-full select-none">
        {width > 0 && first && last && (
          <svg width={width} height={HEIGHT} className="block" aria-hidden>
            {y.ticks(4).map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth={1} />
                <text
                  x={PAD.left - 8}
                  y={y(t)}
                  dy="0.32em"
                  textAnchor="end"
                  fontSize={11}
                  fill={TEXT_MUTED}
                  className="tabular"
                >
                  {t}
                </text>
              </g>
            ))}
            {mean !== null && (
              <g>
                <line
                  x1={PAD.left}
                  x2={width - PAD.right}
                  y1={y(mean)}
                  y2={y(mean)}
                  stroke={TEXT_SECONDARY}
                  strokeWidth={1.5}
                  strokeDasharray="6 4"
                />
                <text x={width - PAD.right + 6} y={y(mean)} dy="0.32em" fontSize={11} fill={TEXT_SECONDARY}>
                  avg {mean.toFixed(1)}
                </text>
              </g>
            )}
            {fitted && (
              <g>
                <line
                  x1={x(0)}
                  x2={x(n - 1)}
                  y1={y(fitted.y0)}
                  y2={y(fitted.y1)}
                  stroke="#dcd8d0"
                  strokeOpacity={0.7}
                  strokeWidth={1.5}
                />
                <text
                  x={width - PAD.right + 6}
                  y={y(fitted.y1)}
                  dy={fitted.y1 > (mean ?? 0) ? "-0.6em" : "1.2em"}
                  fontSize={11}
                  fill={TEXT_SECONDARY}
                >
                  trend
                </text>
              </g>
            )}
            {n > 1 && (
              <path d={path} fill="none" stroke={ACCENT} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            )}
            {active && (
              <line
                x1={x(active.index)}
                x2={x(active.index)}
                y1={PAD.top}
                y2={HEIGHT - PAD.bottom}
                stroke={TEXT_SECONDARY}
                strokeOpacity={0.5}
              />
            )}
            {points.map((p) => (
              <circle
                key={p.game_id}
                cx={x(p.index)}
                cy={y(p.accuracy)}
                r={hover === p.index ? 6 : 4.5}
                fill={ACCENT}
                stroke={SURFACE}
                strokeWidth={2}
              />
            ))}
            <text x={PAD.left} y={HEIGHT - 6} fontSize={11} fill={TEXT_MUTED}>
              {formatInsightDate(first.date)}
            </text>
            {n > 1 && (
              <text x={width - PAD.right} y={HEIGHT - 6} textAnchor="end" fontSize={11} fill={TEXT_MUTED}>
                {formatInsightDate(last.date)}
              </text>
            )}
            <rect
              x={0}
              y={0}
              width={width}
              height={HEIGHT}
              fill="transparent"
              className="cursor-pointer"
              onPointerMove={(e) => setHover(nearest(e))}
              onPointerLeave={() => setHover(null)}
              onClick={(e) => {
                const i = nearest(e);
                const target = i !== null ? points[i] : undefined;
                if (target) void navigate(`/games/${target.game_id}`);
              }}
            />
          </svg>
        )}
        {active && (
          <div
            className="pointer-events-none absolute top-1 z-10 w-56 rounded-lg border border-white/10 bg-ink-950/95 px-3 py-2 text-xs shadow-lg"
            style={{ left: Math.min(Math.max(4, x(active.index) - 112), Math.max(4, width - 228)) }}
            aria-hidden
          >
            <p className="truncate font-medium text-fog-100">{active.title}</p>
            <p className="text-fog-400">
              {active.date_source === "imported" ? "Imported " : ""}
              {formatInsightDate(active.date)} · {OUTCOME_LABEL[active.outcome]}
            </p>
            <p className="mt-1 text-fog-200">
              Accuracy <span className="tabular">{active.accuracy.toFixed(1)}</span> · {active.serious_errors}{" "}
              {active.serious_errors === 1 ? "serious error" : "serious errors"}
            </p>
          </div>
        )}
      </div>
      <figcaption className="sr-only">
        Accuracy of each analysed game in chronological order. The same data is in the table below.
      </figcaption>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-fog-400 hover:text-fog-100">Show games as a table</summary>
        <div className="mt-2 max-h-72 overflow-auto rounded-lg border border-white/[0.06]">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-ink-850 text-fog-500">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  Date
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Game
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Result
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Accuracy
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Mistakes + blunders
                </th>
              </tr>
            </thead>
            <tbody>
              {timeline.map((t) => (
                <tr key={t.game_id} className="border-t border-white/[0.04]">
                  <td className="px-3 py-1.5 whitespace-nowrap text-fog-400">{formatInsightDate(t.date)}</td>
                  <td className="max-w-[16rem] truncate px-3 py-1.5">
                    <Link to={`/games/${t.game_id}`} className="text-fog-100 hover:text-lens-300">
                      {t.title}
                    </Link>
                  </td>
                  <td className="px-3 py-1.5 text-fog-300">{OUTCOME_LABEL[t.outcome]}</td>
                  <td className="px-3 py-1.5 text-right tabular">{t.accuracy?.toFixed(1) ?? "–"}</td>
                  <td className="px-3 py-1.5 text-right tabular">{t.serious_errors}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
