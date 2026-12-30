import { ShieldCheck, Sparkles, TriangleAlert } from "lucide-react";
import { moveNumberLabel } from "../../lib/chess";
import { useI18n } from "../../i18n/context";
import { enumLabel } from "../../i18n/labels";
import { isError } from "../../lib/classification";
import { formatEval } from "../../lib/eval";
import type { MoveReport, PositionReport } from "../../lib/types";
import { useWorkspace, type BoardView } from "../../state/workspace";
import { Badge, ClassificationBadge } from "../ui/Badge";
import { Segmented } from "../ui/Segmented";
import { LineChips } from "./LineChips";

/**
 * Engine facts about the move that led to the current position: what was played, what the engine
 * preferred, the opponent's best reply, and tactical motifs with an honest confidence label.
 */
export function MomentPanel({
  move,
  before,
  after,
  initialFen,
}: {
  move: MoveReport;
  before: PositionReport | undefined;
  after: PositionReport | undefined;
  initialFen: string;
}) {
  const { t, fmt } = useI18n();
  const view = useWorkspace((s) => s.view);
  const setView = useWorkspace((s) => s.setView);
  const label = `${moveNumberLabel(move.ply, initialFen)} ${move.played.san}`;
  const playedBest = !move.best || move.best.uci === move.played.uci;
  const bestLine = before?.lines[0];
  const reply = after?.lines[0];
  const error = isError(move.classification);

  const viewOptions: { value: BoardView; label: string; disabled?: boolean }[] = [
    { value: "position", label: t("moment.view.position") },
    { value: "compare", label: t("moment.view.compare"), disabled: playedBest },
    { value: "refutation", label: t("moment.view.refutation"), disabled: !reply || Boolean(after?.terminal) },
  ];

  return (
    <section className="card p-4" aria-labelledby="moment-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="moment-heading" className="font-mono text-base font-semibold">
          {label}
        </h2>
        <ClassificationBadge value={move.classification} />
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg bg-white/[0.03] px-2 py-1.5">
          <dt className="text-[11px] text-fog-500">{t("moment.before")}</dt>
          <dd className="font-mono text-sm tabular">{formatEval(move.eval_before)}</dd>
        </div>
        <div className="rounded-lg bg-white/[0.03] px-2 py-1.5">
          <dt className="text-[11px] text-fog-500">{t("moment.after")}</dt>
          <dd className="font-mono text-sm tabular">{formatEval(move.eval_after)}</dd>
        </div>
        <div className="rounded-lg bg-white/[0.03] px-2 py-1.5">
          <dt className="text-[11px] text-fog-500" title={t("moment.winChanceHint")}>
            {t("moment.winChance")}
          </dt>
          <dd className="font-mono text-sm tabular" style={{ color: error ? "var(--color-q-mistake)" : undefined }}>
            {move.win_loss > 0.05 ? `−${fmt.percent(move.win_loss)}` : "±0"}
          </dd>
        </div>
      </dl>

      {!playedBest && move.best && (
        <div className="mt-3 rounded-lg border border-q-best/20 bg-q-best/[0.06] p-3">
          <p className="text-xs font-semibold text-q-best">{t("moment.preferred", { move: move.best.san })}</p>
          {bestLine && before && (
            <LineChips fen={before.fen} sans={bestLine.moves_san} max={8} className="mt-1 block" />
          )}
        </div>
      )}
      {error && reply && after && !after.terminal && (
        <div className="mt-2 rounded-lg border border-q-blunder/20 bg-q-blunder/[0.05] p-3">
          <p className="text-xs font-semibold text-q-blunder">{t("moment.strongestReply")}</p>
          <LineChips fen={after.fen} sans={reply.moves_san} max={8} className="mt-1 block" />
        </div>
      )}

      {move.flags.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label={t("moment.flags")}>
          {move.flags.map((flag) => (
            <li key={flag}>
              <Badge
                tone={flag === "only_move" ? "good" : flag === "critical" || flag === "swing" ? "lens" : "bad"}
                title={t(`flag.${flag}.description`)}
              >
                {t(`flag.${flag}.label`)}
              </Badge>
            </li>
          ))}
        </ul>
      )}

      {move.annotations.length > 0 && (
        <ul className="mt-3 space-y-2" aria-label={t("moment.motifs")}>
          {move.annotations.map((a, i) => (
            <li key={i} className="flex gap-2.5 text-sm">
              {a.line === "best" ? (
                <Sparkles size={16} className="mt-0.5 shrink-0 text-q-best" aria-hidden />
              ) : (
                <TriangleAlert size={16} className="mt-0.5 shrink-0 text-q-mistake" aria-hidden />
              )}
              <div className="min-w-0">
                <p className="text-fog-200">
                  <span className="font-semibold text-fog-100">{enumLabel("motif", a.motif, t)}</span>
                  <span className="text-fog-500">
                    {" · "}
                    {a.line === "best" ? t("moment.inEngineLine") : t("moment.afterMove")}
                  </span>
                </p>
                <p className="text-fog-300">{a.description}</p>
                <p className="mt-0.5 flex items-center gap-1 text-[11px] text-fog-500">
                  {a.confidence === "engine_confirmed" ? (
                    <>
                      <ShieldCheck size={12} className="text-q-best" aria-hidden /> {t("moment.confirmed")}
                    </>
                  ) : (
                    <>{t("moment.heuristic")}</>
                  )}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4">
        <Segmented
          label={t("moment.showOnBoard")}
          size="sm"
          value={view}
          onChange={setView}
          options={viewOptions}
          className="w-full"
        />
      </div>
      <p className="mt-2 text-[11px] text-fog-500">
        {t(move.played_eval_source === "multipv" ? "moment.sourceMultipv" : "moment.source", {
          accuracy: fmt.percent(move.accuracy, 0),
          phase: t(`phase.${move.phase}`),
        })}
      </p>
    </section>
  );
}
