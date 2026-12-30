import { moveNumberLabel } from "../../lib/chess";
import { useI18n } from "../../i18n/context";
import { CLASSIFICATION } from "../../lib/classification";
import { cn } from "../../lib/format";
import type { AnalysisSummary, MoveReport, Side } from "../../lib/types";

const ONE_DECIMAL = { minimumFractionDigits: 1, maximumFractionDigits: 1 } as const;

function SideCard({
  side,
  name,
  summary,
  highlight,
}: {
  side: Side;
  name: string;
  summary: AnalysisSummary[Side];
  highlight: boolean;
}) {
  const { t, fmt } = useI18n();
  return (
    <div
      className={cn(
        "rounded-xl border p-3",
        highlight ? "border-lens-400/30 bg-lens-400/[0.04]" : "border-white/[0.06] bg-white/[0.02]",
      )}
    >
      <div className="flex items-center gap-2">
        <span
          className={cn("h-3 w-3 rounded-full ring-1 ring-white/20", side === "white" ? "bg-fog-100" : "bg-ink-950")}
          aria-hidden
        />
        <span className="truncate text-sm font-medium" title={name}>
          {name}
        </span>
      </div>
      <div className="mt-2 flex items-end gap-4">
        <div>
          <p className="font-display text-3xl leading-none tabular">
            {summary.accuracy !== null ? fmt.number(summary.accuracy, ONE_DECIMAL) : "–"}
          </p>
          <p className="mt-1 text-[11px] text-fog-500">{t("summary.accuracy")}</p>
        </div>
        <div>
          <p className="font-mono text-lg leading-none tabular text-fog-200">{summary.acpl ?? "–"}</p>
          <p className="mt-1 text-[11px] text-fog-500" title={t("summary.acplHint", { count: summary.acpl_sample })}>
            {t("summary.acpl")}
          </p>
        </div>
      </div>
      <ul className="mt-3 flex gap-3 text-xs" aria-label={t("summary.errors", { name })}>
        {(["inaccuracy", "mistake", "blunder"] as const).map((c) => (
          <li key={c} className="flex items-center gap-1" title={t(`classification.${c}`)}>
            <span className="font-mono font-bold" style={{ color: CLASSIFICATION[c].color }} aria-hidden>
              {CLASSIFICATION[c].symbol}
            </span>
            <span className="tabular text-fog-200">{summary.counts[c] ?? 0}</span>
            <span className="sr-only">{t(`classification.plural.${c}`)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SummaryStrip({
  summary,
  white,
  black,
  userColor,
  moves,
  initialFen,
  onSeek,
}: {
  summary: AnalysisSummary;
  white: string;
  black: string;
  userColor: Side | null;
  moves: Map<number, MoveReport>;
  initialFen: string;
  onSeek: (ply: number) => void;
}) {
  const { t } = useI18n();
  return (
    <section className="card p-4" aria-labelledby="summary-heading">
      <h2 id="summary-heading" className="eyebrow mb-3">
        {t("summary.title")}
      </h2>
      <div className="grid grid-cols-2 gap-3">
        <SideCard side="white" name={white} summary={summary.white} highlight={userColor === "white"} />
        <SideCard side="black" name={black} summary={summary.black} highlight={userColor === "black"} />
      </div>
      {summary.key_moments.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-2 text-xs font-semibold text-fog-400">{t("summary.keyMoments")}</h3>
          <ul className="flex flex-wrap gap-1.5">
            {summary.key_moments.map((ply) => {
              const move = moves.get(ply);
              if (!move) return null;
              const meta = CLASSIFICATION[move.classification];
              return (
                <li key={ply}>
                  <button
                    type="button"
                    onClick={() => onSeek(ply)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2 py-1 font-mono text-xs transition-colors hover:border-white/20 hover:bg-white/[0.07]"
                    aria-label={`${moveNumberLabel(ply, initialFen)} ${move.played.san}, ${t(`classification.${move.classification}`)}`}
                  >
                    <span className="text-fog-500">{moveNumberLabel(ply, initialFen)}</span>
                    <span>{move.played.san}</span>
                    <span style={{ color: meta.color }} aria-hidden>
                      {move.flags.includes("only_move") && meta.severity === 0 ? "!" : meta.symbol}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
