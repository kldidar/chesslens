import { Gauge, RefreshCw, X } from "lucide-react";
import { useState } from "react";
import { errorMessage } from "../../lib/api";
import { formatRelative } from "../../lib/format";
import { useCancelAnalysis, usePresets, useStartAnalysis } from "../../lib/queries";
import type { AnalysisBrief } from "../../lib/types";
import { Button } from "../ui/Button";
import { InlineError, ProgressBar } from "../ui/Feedback";
import { Segmented } from "../ui/Segmented";

function PresetPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const presets = usePresets();
  const options = (
    presets.data ?? [
      { name: "quick", label: "Quick" },
      { name: "standard", label: "Standard" },
      { name: "deep", label: "Deep" },
    ]
  ).map((p) => ({ value: p.name, label: p.label, description: "description" in p ? p.description : undefined }));
  const selected = presets.data?.find((p) => p.name === value);
  return (
    <div>
      <Segmented label="Analysis depth" value={value} onChange={onChange} options={options} className="w-full" />
      {selected && <p className="mt-1.5 text-xs text-fog-500">{selected.description}</p>}
    </div>
  );
}

/** Start / follow / cancel / retry an engine analysis. Progress shown is the server's real count. */
export function AnalysisLauncher({
  gameId,
  active,
  completed,
  latest,
}: {
  gameId: string;
  active: AnalysisBrief | null;
  completed: AnalysisBrief | null;
  latest: AnalysisBrief | null;
}) {
  const start = useStartAnalysis(gameId);
  const cancel = useCancelAnalysis();
  const [preset, setPreset] = useState(completed?.preset === "standard" ? "deep" : "standard");
  const [showRerun, setShowRerun] = useState(false);

  if (active) {
    const queued = active.status === "queued";
    return (
      <section className="card p-4" aria-live="polite">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Gauge size={15} className="text-lens-400" aria-hidden />
            {queued ? "Waiting for an engine worker…" : "Stockfish is analysing"}
          </h2>
          <Button
            size="sm"
            variant="ghost"
            icon={<X size={14} aria-hidden />}
            loading={cancel.isPending}
            onClick={() => cancel.mutate(active.id)}
          >
            Cancel
          </Button>
        </div>
        <ProgressBar value={active.progress} label="Analysis progress" />
        <p className="mt-2 text-xs text-fog-400 tabular">
          {active.positions_total > 0
            ? `${active.positions_done} of ${active.positions_total} positions evaluated`
            : "Preparing positions…"}
          {active.cache_hits > 0 && ` · ${active.cache_hits} from cache`}
        </p>
        <InlineError>{cancel.error ? errorMessage(cancel.error) : null}</InlineError>
      </section>
    );
  }

  const failed =
    latest && (latest.status === "failed" || latest.status === "cancelled") && latest.id !== completed?.id
      ? latest
      : null;

  if (completed && !showRerun) {
    return (
      <section className="card flex flex-wrap items-center justify-between gap-2 p-3 px-4 text-xs text-fog-400">
        <span>
          {completed.engine || "Stockfish"} · {completed.preset} · analysed{" "}
          {completed.finished_at ? formatRelative(completed.finished_at) : ""}
        </span>
        <Button size="sm" variant="ghost" icon={<RefreshCw size={13} aria-hidden />} onClick={() => setShowRerun(true)}>
          Re-analyse
        </Button>
        {failed && (
          <p className="w-full text-q-mistake">
            The latest re-analysis{" "}
            {failed.status === "cancelled" ? "was cancelled" : `failed: ${failed.error?.message ?? "unknown error"}`}.
          </p>
        )}
      </section>
    );
  }

  return (
    <section className="card p-4">
      <h2 className="text-sm font-semibold">{completed ? "Re-analyse this game" : "Analyse with Stockfish"}</h2>
      <p className="mt-1 mb-3 text-xs text-fog-400">
        Every position is evaluated by the engine. Mistakes, best moves and the graph come from these evaluations —
        nothing is guessed.
      </p>
      {failed && (
        <p
          role="alert"
          className="mb-3 rounded-lg border border-q-blunder/25 bg-q-blunder/[0.06] p-2.5 text-xs text-q-blunder"
        >
          {failed.status === "cancelled"
            ? "The previous analysis was cancelled."
            : `The previous analysis failed: ${failed.error?.message ?? "unknown error"}`}
        </p>
      )}
      <PresetPicker value={preset} onChange={setPreset} />
      <div className="mt-3 flex gap-2">
        <Button
          variant="primary"
          className="flex-1"
          loading={start.isPending}
          onClick={() => start.mutate({ preset, force: Boolean(completed) }, { onSuccess: () => setShowRerun(false) })}
        >
          {completed ? "Run again" : "Analyse game"}
        </Button>
        {completed && (
          <Button variant="ghost" onClick={() => setShowRerun(false)}>
            Close
          </Button>
        )}
      </div>
      <InlineError>{start.error ? errorMessage(start.error) : null}</InlineError>
    </section>
  );
}
