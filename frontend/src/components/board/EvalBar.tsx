import { useI18n } from "../../i18n/context";
import { describeEval, formatEval, whiteWinPercent } from "../../lib/eval";
import { cn } from "../../lib/format";
import type { Eval, Side } from "../../lib/types";

/**
 * Vertical evaluation bar; the white share is White's expected score (same scale as the graph). It uses the
 * chart fills, square-edged and framed like the board it stands beside.
 */
export function EvalBar({
  evaluation,
  orientation,
  pending = false,
}: {
  evaluation: Eval | null;
  orientation: Side;
  pending?: boolean;
}) {
  const { t } = useI18n();
  const white = evaluation ? whiteWinPercent(evaluation) : 50;
  const whiteAtBottom = orientation === "white";
  const label = evaluation ? formatEval(evaluation) : "";
  const whiteAhead = white >= 50;
  // The label sits at the end of the bar belonging to the side that is better.
  const labelAtBottom = whiteAtBottom ? whiteAhead : !whiteAhead;

  return (
    <div
      className={cn(
        "relative h-full w-7 shrink-0 overflow-hidden bg-chart-black-fill outline-1 outline-control sm:w-8",
        pending && "opacity-60",
      )}
      role="img"
      aria-label={evaluation ? t("eval.label", { text: describeEval(evaluation, t) }) : t("eval.notYet")}
    >
      <div
        className={cn(
          "absolute inset-x-0 bg-chart-white-fill transition-[height] duration-(--duration-base) ease-out",
          whiteAtBottom ? "bottom-0" : "top-0",
        )}
        style={{ height: `${white}%` }}
      />
      <div className="absolute inset-x-0 top-1/2 h-px bg-chart-baseline" aria-hidden />
      {evaluation && (
        <span
          className={cn(
            "absolute inset-x-0 text-center font-mono text-mono-sm font-semibold",
            labelAtBottom ? "bottom-1.5" : "top-1.5",
            whiteAhead ? "text-on-accent" : "text-primary",
          )}
          aria-hidden
        >
          {label.replace("+", "")}
        </span>
      )}
    </div>
  );
}
