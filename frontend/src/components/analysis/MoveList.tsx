import { useEffect, useMemo, useRef } from "react";
import { fullmoveNumber, sideToMove } from "../../lib/chess";
import { useI18n } from "../../i18n/context";
import { isError } from "../../lib/classification";
import { cn } from "../../lib/format";
import type { GameMove, MoveReport } from "../../lib/types";
import { QualitySymbol } from "../ui/Badge";

interface Row {
  number: number;
  white: GameMove | null;
  black: GameMove | null;
}

function buildRows(moves: GameMove[], initialFen: string): Row[] {
  const rows: Row[] = [];
  let number = fullmoveNumber(initialFen);
  let index = 0;
  if (sideToMove(initialFen) === "black" && moves.length) {
    rows.push({ number, white: null, black: moves[0] ?? null });
    index = 1;
    number += 1;
  }
  for (; index < moves.length; index += 2) {
    rows.push({ number, white: moves[index] ?? null, black: moves[index + 1] ?? null });
    number += 1;
  }
  return rows;
}

export function MoveList({
  moves,
  initialFen,
  analysis,
  ply,
  onSelect,
  result,
}: {
  moves: GameMove[];
  initialFen: string;
  analysis: Map<number, MoveReport>;
  ply: number;
  onSelect: (ply: number) => void;
  result?: string;
}) {
  const { t } = useI18n();
  const rows = useMemo(() => buildRows(moves, initialFen), [moves, initialFen]);
  const containerRef = useRef<HTMLDivElement>(null);

  // Keep the current move visible without scrolling the page itself.
  useEffect(() => {
    const container = containerRef.current;
    const active = container?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!container || !active) return;
    const top = active.offsetTop - container.offsetTop;
    const bottom = top + active.offsetHeight;
    if (top < container.scrollTop + 8) container.scrollTop = Math.max(0, top - 40);
    else if (bottom > container.scrollTop + container.clientHeight - 8)
      container.scrollTop = bottom - container.clientHeight + 40;
  }, [ply]);

  function cell(move: GameMove | null) {
    if (!move) return <span className="px-2 text-muted">…</span>;
    const info = analysis.get(move.ply);
    const flagged = info && isError(info.classification);
    const current = move.ply === ply;
    const label = info ? `${move.san}, ${t(`classification.${info.classification}`)}` : move.san;
    return (
      <button
        type="button"
        onClick={() => onSelect(move.ply)}
        aria-current={current ? "step" : undefined}
        aria-label={label}
        className={cn(
          "flex w-full items-center justify-between gap-1 rounded-sm px-2 py-1 text-left font-mono text-mono transition-colors",
          current ? "bg-raised text-primary ring-1 ring-accent-ink ring-inset" : "text-primary hover:bg-raised",
        )}
      >
        <span>{move.san}</span>
        {flagged && info && <QualitySymbol value={info.classification} className="text-mono-sm" />}
        {info?.flags.includes("only_move") && !flagged && <QualitySymbol value="excellent" className="text-mono-sm" />}
      </button>
    );
  }

  return (
    <div
      ref={containerRef}
      className="max-h-[420px] overflow-y-auto overscroll-contain pr-1"
      role="list"
      aria-label={t("workspace.moves")}
    >
      <button
        type="button"
        onClick={() => onSelect(0)}
        aria-current={ply === 0 ? "step" : undefined}
        className={cn(
          "mb-1 w-full rounded-sm px-2 py-1 text-left text-caption",
          ply === 0 ? "bg-raised text-primary ring-1 ring-accent-ink ring-inset" : "text-muted hover:bg-raised",
        )}
      >
        {t("moves.start")}
      </button>
      {rows.map((row) => (
        <div key={row.number} role="listitem" className="grid grid-cols-[2.5rem_1fr_1fr] items-center gap-1 py-px">
          <span className="pr-1 text-right font-mono text-caption text-muted">{row.number}.</span>
          {cell(row.white)}
          {row.black ? cell(row.black) : <span />}
        </div>
      ))}
      {result && result !== "*" && <p className="mt-2 text-center font-mono text-body-ui text-secondary">{result}</p>}
    </div>
  );
}
