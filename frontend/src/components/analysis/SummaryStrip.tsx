import { moveNumberLabel } from "../../lib/chess";
import { useI18n } from "../../i18n/context";
import { CLASSIFICATION } from "../../lib/classification";
import { QualityMark, QualitySymbol } from "../ui/Badge";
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
        // The reader's own side is outlined in the accent; no tint, so the numbers keep their contrast.
        "rounded-md border p-3",
        highlight ? "border-accent-ink" : "border-hairline",
      )}
    >
      <div className="flex items-center gap-2">
        <span
          className={cn(
            "size-3 shrink-0 rounded-[2px] ring-1 ring-control",
            side === "white" ? "bg-board-piece-white-fill" : "bg-board-piece-black-fill",
          )}
          aria-hidden
        />
        <span className="truncate text-body-ui font-medium" title={name}>
          {name}
        </span>
      </div>
      <div className="mt-2 flex items-end gap-4">
        <div>
          <p className="text-page-title leading-none">
            {summary.accuracy !== null ? fmt.number(summary.accuracy, ONE_DECIMAL) : "–"}
          </p>
          <p className="mt-1 text-caption text-muted">{t("summary.accuracy")}</p>
        </div>
        <div>
          <p className="font-mono text-title-sm leading-none text-primary">{summary.acpl ?? "–"}</p>
          <p className="mt-1 text-caption text-muted" title={t("summary.acplHint", { count: summary.acpl_sample })}>
            {t("summary.acpl")}
          </p>
        </div>
      </div>
      <ul className="mt-3 flex gap-3 text-caption" aria-label={t("summary.errors", { name })}>
        {(["inaccuracy", "mistake", "blunder"] as const).map((c) => (
          <li key={c} className="flex items-center gap-1" title={t(`classification.${c}`)}>
            <QualityMark value={c} />
            <QualitySymbol value={c} className="text-mono-sm" />
            <span className="text-primary">{summary.counts[c] ?? 0}</span>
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
    <section className="panel p-4" aria-labelledby="summary-heading">
      <h2 id="summary-heading" className="mb-3 text-title-sm">
        {t("summary.title")}
      </h2>
      <div className="grid grid-cols-2 gap-3">
        <SideCard side="white" name={white} summary={summary.white} highlight={userColor === "white"} />
        <SideCard side="black" name={black} summary={summary.black} highlight={userColor === "black"} />
      </div>
      {summary.key_moments.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-2 text-caption font-semibold text-muted">{t("summary.keyMoments")}</h3>
          <ul className="flex flex-wrap gap-1.5">
            {summary.key_moments.map((ply) => {
              const move = moves.get(ply);
              if (!move) return null;
              return (
                <li key={ply}>
                  <button
                    type="button"
                    onClick={() => onSeek(ply)}
                    className="inline-flex h-7 items-center gap-1.5 rounded-sm border border-hairline bg-surface px-2 font-mono text-mono-sm transition-colors hover:border-control hover:bg-raised"
                    aria-label={`${moveNumberLabel(ply, initialFen)} ${move.played.san}, ${t(`classification.${move.classification}`)}`}
                  >
                    <span className="text-muted">{moveNumberLabel(ply, initialFen)}</span>
                    <span>{move.played.san}</span>
                    <QualityMark value={move.classification} />
                    {move.flags.includes("only_move") && CLASSIFICATION[move.classification].severity === 0 ? (
                      <QualitySymbol value="excellent" className="text-mono-sm" />
                    ) : (
                      <QualitySymbol value={move.classification} className="text-mono-sm" />
                    )}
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
