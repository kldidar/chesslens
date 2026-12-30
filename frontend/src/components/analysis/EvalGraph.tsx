import { scaleLinear } from "d3-scale";
import { area, curveMonotoneX, line } from "d3-shape";
import { useMemo, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useI18n } from "../../i18n/context";
import { moveNumberLabel } from "../../lib/chess";
import { CLASSIFICATION, isError } from "../../lib/classification";
import { formatEval, mateSide, whiteWinPercent } from "../../lib/eval";
import { cn } from "../../lib/format";
import type { MoveReport, PositionReport } from "../../lib/types";
import { useElementWidth } from "../../lib/useElementWidth";

const HEIGHT = 148;
const PAD_X = 10;
const PAD_Y = 12;

export interface EvalGraphProps {
  positions: PositionReport[];
  moves: MoveReport[];
  sans: string[];
  initialFen: string;
  ply: number;
  onSeek: (ply: number) => void;
}

/**
 * White's expected score per position (0–100, the same logistic the classifier uses), so a +2 and
 * a +20 position are both readable. Errors are marked in their quality colour, ringed in the chart
 * ring so they stay apart from the fills; positions with a forced mate get a diamond on the winning edge.
 */
export function EvalGraph({ positions, moves, sans, initialFen, ply, onSeek }: EvalGraphProps) {
  const { t } = useI18n();
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const maxPly = Math.max(1, positions.length - 1);

  const data = useMemo(() => positions.map((p) => ({ ply: p.ply, win: whiteWinPercent(p.eval), pos: p })), [positions]);
  const x = useMemo(
    () =>
      scaleLinear()
        .domain([0, maxPly])
        .range([PAD_X, Math.max(PAD_X + 1, width - PAD_X)]),
    [maxPly, width],
  );
  const y = useMemo(
    () =>
      scaleLinear()
        .domain([0, 100])
        .range([HEIGHT - PAD_Y, PAD_Y]),
    [],
  );

  const paths = useMemo(() => {
    const areaGen = area<(typeof data)[number]>()
      .x((d) => x(d.ply))
      .y0(HEIGHT)
      .y1((d) => y(d.win))
      .curve(curveMonotoneX);
    const lineGen = line<(typeof data)[number]>()
      .x((d) => x(d.ply))
      .y((d) => y(d.win))
      .curve(curveMonotoneX);
    return { area: areaGen(data) ?? "", line: lineGen(data) ?? "" };
  }, [data, x, y]);

  const markers = useMemo(() => moves.filter((m) => isError(m.classification)), [moves]);
  const mates = useMemo(() => data.filter((d) => d.pos.eval.mate !== null && d.pos.eval.mate !== 0), [data]);

  function plyFromPointer(event: PointerEvent<SVGRectElement>): number {
    const rect = event.currentTarget.getBoundingClientRect();
    const scale = width / rect.width || 1;
    return Math.round(x.invert((event.clientX - rect.left) * scale));
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const map: Record<string, number> = {
      ArrowLeft: ply - 1,
      ArrowRight: ply + 1,
      Home: 0,
      End: maxPly,
      PageUp: ply - 10,
      PageDown: ply + 10,
    };
    const target = map[event.key];
    if (target === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    onSeek(Math.max(0, Math.min(maxPly, target)));
  }

  const focus = hover ?? ply;
  const focusPoint = data[focus];
  const label = (p: number) => (p === 0 ? t("graph.start") : `${moveNumberLabel(p, initialFen)} ${sans[p - 1] ?? ""}`);
  const valueText = focusPoint ? `${label(ply)}, ${formatEval(data[ply]?.pos.eval ?? focusPoint.pos.eval)}` : "";

  return (
    <div
      ref={ref}
      className="relative w-full touch-none select-none rounded-md focus-visible:outline-2"
      role="slider"
      tabIndex={0}
      aria-label={t("graph.label")}
      aria-valuemin={0}
      aria-valuemax={maxPly}
      aria-valuenow={ply}
      aria-valuetext={valueText}
      onKeyDown={onKeyDown}
    >
      {width > 0 && (
        <svg width={width} height={HEIGHT} className="block overflow-hidden rounded-sm" aria-hidden>
          {/* Black's share is the field; White's share rises from the bottom (chart tokens, DESIGN_SYSTEM §6). */}
          <rect x={0} y={0} width={width} height={HEIGHT} className="fill-chart-black-fill" />
          <path d={paths.area} className="fill-chart-white-fill" />
          <line x1={0} x2={width} y1={y(50)} y2={y(50)} className="stroke-chart-baseline" strokeDasharray="3 3" />
          <path d={paths.line} fill="none" className="stroke-chart-line" strokeWidth={1.25} />

          {mates.map((d) => {
            const side = mateSide(d.pos.eval);
            const cy = side === "white" ? PAD_Y - 5 : HEIGHT - PAD_Y + 5;
            const cx = x(d.ply);
            return (
              <path
                key={`m${d.ply}`}
                d={`M${cx} ${cy - 4} L${cx + 4} ${cy} L${cx} ${cy + 4} L${cx - 4} ${cy} Z`}
                className={cn(
                  "stroke-chart-baseline",
                  side === "white" ? "fill-chart-black-fill" : "fill-chart-white-fill",
                )}
                strokeWidth={1}
              />
            );
          })}

          {hover !== null && hover !== ply && (
            <line x1={x(hover)} x2={x(hover)} y1={0} y2={HEIGHT} className="stroke-chart-baseline" />
          )}
          <line x1={x(ply)} x2={x(ply)} y1={0} y2={HEIGHT} className="stroke-chart-cursor" strokeWidth={1.5} />

          {markers.map((m) => {
            const d = data[m.ply];
            if (!d) return null;
            return (
              <circle
                key={m.ply}
                cx={x(m.ply)}
                cy={y(d.win)}
                r={m.classification === "inaccuracy" ? 3.5 : 4.5}
                style={{ fill: CLASSIFICATION[m.classification].mark }}
                className="stroke-chart-ring"
                strokeWidth={2}
              />
            );
          })}
          {data[ply] && (
            <circle
              cx={x(ply)}
              cy={y(data[ply].win)}
              r={5}
              className="fill-chart-cursor stroke-chart-ring"
              strokeWidth={2}
            />
          )}

          <rect
            x={0}
            y={0}
            width={width}
            height={HEIGHT}
            fill="transparent"
            className="cursor-crosshair"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              onSeek(Math.max(0, Math.min(maxPly, plyFromPointer(e))));
            }}
            onPointerMove={(e) => {
              const p = Math.max(0, Math.min(maxPly, plyFromPointer(e)));
              setHover(p);
              if (e.buttons === 1) onSeek(p);
            }}
            onPointerLeave={() => setHover(null)}
          />
        </svg>
      )}
      {hover !== null && data[hover] && (
        <div
          className="pointer-events-none absolute top-2 rounded-sm border border-hairline bg-raised px-2.5 py-1.5 text-caption shadow-popover"
          style={{ left: Math.min(Math.max(8, x(hover) - 60), Math.max(8, width - 128)) }}
          aria-hidden
        >
          <div className="font-medium text-primary">{label(hover)}</div>
          <div className="font-mono text-secondary">{formatEval(data[hover].pos.eval)}</div>
        </div>
      )}
      <span className="sr-only" aria-live="polite">
        {valueText}
      </span>
    </div>
  );
}
