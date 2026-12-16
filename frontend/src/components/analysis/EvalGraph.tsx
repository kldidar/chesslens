import { scaleLinear } from "d3-scale";
import { area, curveMonotoneX, line } from "d3-shape";
import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { moveNumberLabel } from "../../lib/chess";
import { CLASSIFICATION, isError } from "../../lib/classification";
import { formatEval, mateSide, whiteWinPercent } from "../../lib/eval";
import type { MoveReport, PositionReport } from "../../lib/types";

const HEIGHT = 148;
const PAD_X = 10;
const PAD_Y = 12;

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.getBoundingClientRect().width);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => entry && setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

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
 * a +20 position are both readable. Errors are marked in their classification colour; positions
 * with a forced mate are marked with a diamond on the winning edge.
 */
export function EvalGraph({ positions, moves, sans, initialFen, ply, onSeek }: EvalGraphProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const maxPly = Math.max(1, positions.length - 1);

  const data = useMemo(() => positions.map((p) => ({ ply: p.ply, win: whiteWinPercent(p.eval), pos: p })), [positions]);
  const x = useMemo(() => scaleLinear().domain([0, maxPly]).range([PAD_X, Math.max(PAD_X + 1, width - PAD_X)]), [maxPly, width]);
  const y = useMemo(() => scaleLinear().domain([0, 100]).range([HEIGHT - PAD_Y, PAD_Y]), []);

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
    const map: Record<string, number> = { ArrowLeft: ply - 1, ArrowRight: ply + 1, Home: 0, End: maxPly, PageUp: ply - 10, PageDown: ply + 10 };
    const target = map[event.key];
    if (target === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    onSeek(Math.max(0, Math.min(maxPly, target)));
  }

  const focus = hover ?? ply;
  const focusPoint = data[focus];
  const label = (p: number) => (p === 0 ? "Start" : `${moveNumberLabel(p, initialFen)} ${sans[p - 1] ?? ""}`);
  const valueText = focusPoint ? `${label(ply)}, ${formatEval(data[ply]?.pos.eval ?? focusPoint.pos.eval)}` : "";

  return (
    <div
      ref={ref}
      className="relative w-full touch-none select-none rounded-xl focus-visible:outline-2"
      role="slider"
      tabIndex={0}
      aria-label="Evaluation graph — choose a position"
      aria-valuemin={0}
      aria-valuemax={maxPly}
      aria-valuenow={ply}
      aria-valuetext={valueText}
      onKeyDown={onKeyDown}
    >
      {width > 0 && (
        <svg width={width} height={HEIGHT} className="block" aria-hidden>
          <defs>
            <linearGradient id="eg-white" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#f1eee8" stopOpacity="0.92" />
              <stop offset="1" stopColor="#dcd8d0" stopOpacity="0.85" />
            </linearGradient>
          </defs>
          <rect x={0} y={0} width={width} height={HEIGHT} rx={12} fill="#1e232d" />
          <path d={paths.area} fill="url(#eg-white)" clipPath="inset(0 round 12px)" />
          <line x1={0} x2={width} y1={y(50)} y2={y(50)} stroke="#e2a63b" strokeOpacity={0.35} strokeDasharray="3 4" />
          <path d={paths.line} fill="none" stroke="#b98224" strokeWidth={1.25} strokeOpacity={0.7} />

          {mates.map((d) => {
            const side = mateSide(d.pos.eval);
            const cy = side === "white" ? PAD_Y - 5 : HEIGHT - PAD_Y + 5;
            const cx = x(d.ply);
            return (
              <path
                key={`m${d.ply}`}
                d={`M${cx} ${cy - 4} L${cx + 4} ${cy} L${cx} ${cy + 4} L${cx - 4} ${cy} Z`}
                fill={side === "white" ? "#0c0e13" : "#f1eee8"}
                stroke="#e2a63b"
                strokeWidth={1}
              />
            );
          })}

          <line x1={x(ply)} x2={x(ply)} y1={0} y2={HEIGHT} stroke="#efc062" strokeWidth={1.5} />
          {hover !== null && hover !== ply && (
            <line x1={x(hover)} x2={x(hover)} y1={0} y2={HEIGHT} stroke="#9a9890" strokeOpacity={0.6} />
          )}

          {markers.map((m) => {
            const d = data[m.ply];
            if (!d) return null;
            return (
              <circle
                key={m.ply}
                cx={x(m.ply)}
                cy={y(d.win)}
                r={m.classification === "inaccuracy" ? 3.5 : 4.5}
                fill={CLASSIFICATION[m.classification].hex}
                stroke="#0c0e13"
                strokeWidth={1.5}
              />
            );
          })}
          {data[ply] && <circle cx={x(ply)} cy={y(data[ply].win)} r={5} fill="#efc062" stroke="#0c0e13" strokeWidth={2} />}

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
          className="pointer-events-none absolute top-2 rounded-lg border border-white/10 bg-ink-950/90 px-2.5 py-1.5 text-xs shadow-lg backdrop-blur"
          style={{ left: Math.min(Math.max(8, x(hover) - 60), Math.max(8, width - 128)) }}
          aria-hidden
        >
          <div className="font-medium text-fog-100">{label(hover)}</div>
          <div className="font-mono text-fog-300 tabular">{formatEval(data[hover].pos.eval)}</div>
        </div>
      )}
      <span className="sr-only" aria-live="polite">
        {valueText}
      </span>
    </div>
  );
}
