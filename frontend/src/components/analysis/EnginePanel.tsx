import { Cpu } from "lucide-react";
import { useI18n } from "../../i18n/context";
import { enumLabel } from "../../i18n/labels";
import { formatEval } from "../../lib/eval";
import { cn } from "../../lib/format";
import type { Eval, ProbeResult } from "../../lib/types";
import { Spinner } from "../ui/Feedback";
import { LineChips } from "./LineChips";

interface Line {
  eval: Eval;
  moves_san: string[];
  depth: number;
}

function EvalChip({ value }: { value: Eval }) {
  const text = formatEval(value);
  const whiteGood = value.mate !== null ? value.mate > 0 || value.winner === "white" : (value.cp ?? 0) >= 0;
  return (
    <span
      className={cn(
        // The side that stands better, in the chart fills: White's light, Black's dark (DESIGN_SYSTEM §6).
        "inline-flex min-w-[3.75rem] justify-center rounded-sm px-1.5 py-0.5 font-mono text-mono-sm font-semibold",
        whiteGood
          ? "bg-chart-white-fill text-on-accent"
          : "bg-chart-black-fill text-primary ring-1 ring-control ring-inset",
      )}
    >
      {text}
    </span>
  );
}

export function EnginePanel({
  fen,
  lines,
  engine,
  terminal,
  probe,
  probeError,
  emptyHint,
}: {
  fen: string;
  lines: Line[] | null;
  engine?: string;
  terminal?: string | null;
  /** Present in exploration mode. */
  probe?: { result: ProbeResult | undefined; loading: boolean };
  probeError?: string | null;
  emptyHint?: string;
}) {
  const { t } = useI18n();
  let body;
  const probing = probe && (probe.loading || probe.result?.status === "pending");
  if (probeError) {
    body = <p className="text-body-ui text-q-ink-blunder">{probeError}</p>;
  } else if (probing) {
    body = (
      <p className="flex items-center gap-2 text-body-ui text-secondary" role="status">
        <Spinner size={14} /> {t("engine.evaluating")}
      </p>
    );
  } else if (terminal) {
    body = (
      <p className="text-body-ui text-secondary">{t("engine.gameOver", { reason: enumLabel("final", terminal, t) })}</p>
    );
  } else if (lines && lines.length) {
    body = (
      <ol className="space-y-2">
        {lines.map((line, i) => (
          <li key={i} className="flex items-start gap-2.5">
            <EvalChip value={line.eval} />
            <LineChips fen={fen} sans={line.moves_san} max={10} className="min-w-0 flex-1" />
          </li>
        ))}
      </ol>
    );
  } else {
    body = <p className="text-body-ui text-muted">{emptyHint ?? t("engine.empty")}</p>;
  }

  const depth = lines?.[0]?.depth;
  return (
    <section className="panel p-4" aria-labelledby="engine-heading">
      <div className="mb-3 flex items-center justify-between">
        <h2 id="engine-heading" className="flex items-center gap-2 text-body-ui font-semibold">
          <Cpu size={15} className="text-accent-ink" aria-hidden /> {t("engine.title")}
        </h2>
        <span className="text-caption text-muted">
          {[engine, depth ? t("engine.depth", { depth }) : null, probe ? t("engine.liveProbe") : null]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </div>
      {body}
    </section>
  );
}

export { EvalChip };
