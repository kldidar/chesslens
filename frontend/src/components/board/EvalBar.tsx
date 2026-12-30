import { useI18n } from "../../i18n/context";
import { describeEval, formatEval, whiteWinPercent } from "../../lib/eval";
import { cn } from "../../lib/format";
import type { Eval, Side } from "../../lib/types";

/** Vertical evaluation bar; the white share is White's expected score (same scale as the graph). */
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
        "relative h-full w-7 shrink-0 overflow-hidden rounded-lg bg-ink-700 ring-1 ring-black/50 sm:w-8",
        pending && "opacity-60",
      )}
      role="img"
      aria-label={evaluation ? t("eval.label", { text: describeEval(evaluation, t) }) : t("eval.notYet")}
    >
      <div
        className={cn(
          "absolute inset-x-0 bg-gradient-to-b from-fog-100 to-fog-200 transition-[height] duration-500 ease-out",
          whiteAtBottom ? "bottom-0" : "top-0",
        )}
        style={{ height: `${white}%` }}
      />
      <div className="absolute inset-x-0 top-1/2 h-px bg-lens-400/50" aria-hidden />
      {evaluation && (
        <span
          className={cn(
            "absolute inset-x-0 text-center font-mono text-[10px] font-semibold tabular sm:text-[11px]",
            labelAtBottom ? "bottom-1.5" : "top-1.5",
            whiteAhead ? "text-ink-900" : "text-fog-100",
          )}
          aria-hidden
        >
          {label.replace("+", "")}
        </span>
      )}
    </div>
  );
}
