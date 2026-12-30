import { Gauge, RefreshCw, X } from "lucide-react";
import { useState } from "react";
import { en } from "../../i18n/catalogue";
import { useI18n, type I18n } from "../../i18n/context";
import { useCancelAnalysis, usePresets, useStartAnalysis } from "../../lib/queries";
import type { AnalysisBrief, Preset } from "../../lib/types";
import { Button } from "../ui/Button";
import { InlineError, ProgressBar } from "../ui/Feedback";
import { Segmented } from "../ui/Segmented";

const DEFAULT_PRESETS = ["quick", "standard", "deep"] as const;
type KnownPreset = (typeof DEFAULT_PRESETS)[number];

function isKnownPreset(name: string): name is KnownPreset {
  return `analysis.preset.${name}` in en;
}

/** A preset's name in the interface language; a preset the client does not know keeps the server's label. */
function presetLabel(name: string, t: I18n["t"], serverLabel?: string): string {
  return isKnownPreset(name) ? t(`analysis.preset.${name}`) : (serverLabel ?? name);
}

/** "Balanced · depth 16 · 3 lines", built from the server's real depth and line count. */
function presetDescription(preset: Preset, t: I18n["t"]): string {
  return isKnownPreset(preset.name)
    ? t(`analysis.preset.${preset.name}.description`, { depth: preset.depth, count: preset.multipv })
    : preset.description;
}

function PresetPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useI18n();
  const presets = usePresets();
  const options = presets.data
    ? presets.data.map((p) => ({
        value: p.name,
        label: presetLabel(p.name, t, p.label),
        description: presetDescription(p, t),
      }))
    : DEFAULT_PRESETS.map((name) => ({ value: name, label: presetLabel(name, t) }));
  const selected = presets.data?.find((p) => p.name === value);
  return (
    <div>
      <Segmented label={t("analysis.depth")} value={value} onChange={onChange} options={options} className="w-full" />
      {selected && <p className="mt-1.5 text-caption text-muted">{presetDescription(selected, t)}</p>}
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
  const { t, fmt, errorText, jobErrorText } = useI18n();
  const start = useStartAnalysis(gameId);
  const cancel = useCancelAnalysis();
  const [preset, setPreset] = useState(completed?.preset === "standard" ? "deep" : "standard");
  const [showRerun, setShowRerun] = useState(false);

  if (active) {
    const queued = active.status === "queued";
    return (
      <section className="panel p-4" aria-live="polite">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-body-ui font-semibold">
            <Gauge size={15} className="text-accent-ink" aria-hidden />
            {queued ? t("analysis.waiting") : t("analysis.running")}
          </h2>
          <Button
            size="sm"
            variant="quiet"
            icon={<X size={14} aria-hidden />}
            loading={cancel.isPending}
            onClick={() => cancel.mutate(active.id)}
          >
            {t("common.cancel")}
          </Button>
        </div>
        <ProgressBar value={active.progress} label={t("analysis.progress")} />
        <p className="mt-2 text-caption text-muted">
          {active.positions_total > 0
            ? t("analysis.evaluated", { done: active.positions_done, total: active.positions_total })
            : t("analysis.preparing")}
          {active.cache_hits > 0 && ` · ${t("analysis.fromCache", { count: active.cache_hits })}`}
        </p>
        <InlineError>{cancel.error ? errorText(cancel.error) : null}</InlineError>
      </section>
    );
  }

  const failed =
    latest && (latest.status === "failed" || latest.status === "cancelled") && latest.id !== completed?.id
      ? latest
      : null;
  const failure = failed?.status === "failed" ? (jobErrorText(failed.error?.code) ?? t("error.generic")) : "";

  if (completed && !showRerun) {
    const done = {
      engine: completed.engine || "Stockfish",
      preset: presetLabel(completed.preset, t),
    };
    return (
      <section className="panel flex flex-wrap items-center justify-between gap-2 p-3 px-4 text-caption text-muted">
        <span>
          {completed.finished_at
            ? t("analysis.done", { ...done, when: fmt.relative(completed.finished_at) })
            : t("analysis.doneUndated", done)}
        </span>
        <Button size="sm" variant="quiet" icon={<RefreshCw size={13} aria-hidden />} onClick={() => setShowRerun(true)}>
          {t("analysis.reanalyse")}
        </Button>
        {failed && (
          <p className="w-full text-q-ink-mistake">
            {failed.status === "cancelled"
              ? t("analysis.latestCancelled")
              : t("analysis.latestFailed", { reason: failure })}
          </p>
        )}
      </section>
    );
  }

  return (
    <section className="panel p-4">
      <h2 className="text-body-ui font-semibold">{completed ? t("analysis.titleRerun") : t("analysis.title")}</h2>
      <p className="mt-1 mb-3 text-caption text-muted">{t("analysis.lead")}</p>
      {failed && (
        <p
          role="alert"
          className="mb-3 rounded-md border border-critical bg-critical/10 p-2.5 text-caption text-q-ink-blunder"
        >
          {failed.status === "cancelled"
            ? t("analysis.previousCancelled")
            : t("analysis.previousFailed", { reason: failure })}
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
          {completed ? t("analysis.runAgain") : t("analysis.start")}
        </Button>
        {completed && (
          <Button variant="quiet" onClick={() => setShowRerun(false)}>
            {t("common.close")}
          </Button>
        )}
      </div>
      <InlineError>{start.error ? errorText(start.error) : null}</InlineError>
    </section>
  );
}
