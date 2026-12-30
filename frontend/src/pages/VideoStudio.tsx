import { ArrowLeft, Clapperboard, Info } from "lucide-react";
import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import { RenderCard } from "../components/video/RenderCard";
import { Badge, ClassificationBadge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { EmptyState, ErrorState, InlineError, PageLoader, Skeleton } from "../components/ui/Feedback";
import { Segmented } from "../components/ui/Segmented";
import { useI18n } from "../i18n/context";
import { cn, formatDuration } from "../lib/format";
import { useGame, useGameAnalyses, useMe, useRunVideos, useStartVideo, useVideoPlan } from "../lib/queries";
import type { BoardTheme, ExplanationLevel, GameDetail, VideoConfig, VideoPlanResponse } from "../lib/types";

const THEME_SWATCH: Record<BoardTheme, [string, string]> = {
  walnut: ["#e6cfa7", "#a2714c"],
  ivory: ["#ece4d2", "#9a7b5c"],
  slate: ["#dfe3e8", "#6f7e92"],
};

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(id);
  }, [value, ms]);
  return debounced;
}

function Field({
  label,
  hint,
  children,
  htmlFor,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  htmlFor?: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      {htmlFor ? (
        <label htmlFor={htmlFor} className="text-sm font-medium text-fog-200">
          {label}
        </label>
      ) : (
        <span className="text-sm font-medium text-fog-200">{label}</span>
      )}
      {children}
      {hint && <p className="text-xs text-fog-500">{hint}</p>}
    </div>
  );
}

function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description: string;
}) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 h-4 w-4 accent-[var(--color-lens-400)]"
        aria-describedby={`${id}-d`}
      />
      <div>
        <label htmlFor={id} className="text-sm text-fog-100">
          {label}
        </label>
        <p id={`${id}-d`} className="text-xs text-fog-500">
          {description}
        </p>
      </div>
    </div>
  );
}

function FormatLabel({ ratio, size }: { ratio: string; size: string }) {
  return (
    <span className="flex flex-col items-center leading-tight">
      <span>{ratio}</span>
      <span className="text-[11px] font-normal text-fog-500">{size}</span>
    </span>
  );
}

function PlanSummary({ data, pending }: { data: VideoPlanResponse | undefined; pending: boolean }) {
  const { t, fmt, jobErrorText } = useI18n();
  if (!data) return <Skeleton className="h-28" />;
  if (data.error || !data.plan) {
    return <InlineError>{jobErrorText(data.error?.code) ?? t("studio.cannotRender")}</InlineError>;
  }
  const plan = data.plan;
  const notes: string[] = [];
  if (plan.condensed) notes.push(t("studio.condensed"));
  if (plan.dropped_moments.length) notes.push(t("studio.dropped", { count: plan.dropped_moments.length }));
  return (
    <div className={cn("flex flex-col gap-3 transition-opacity", pending && "opacity-60")} aria-busy={pending}>
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <p>
          <span className="font-mono text-3xl text-fog-100 tabular-nums">{formatDuration(plan.duration_seconds)}</span>
          <span className="ml-2 text-sm text-fog-500">{t("studio.long")}</span>
        </p>
        <p className="text-sm text-fog-400">
          {t("studio.frames", {
            count: plan.frames,
            fps: plan.fps,
            seconds: fmt.number(plan.seconds_per_move, TWO_DECIMALS),
          })}
        </p>
      </div>
      {notes.length > 0 && (
        <p className="flex gap-2 text-xs text-fog-400">
          <Info size={14} className="mt-px shrink-0" aria-hidden /> {t("studio.toFit", { notes: fmt.list(notes) })}
        </p>
      )}
      {plan.featured.length > 0 ? (
        <ul className="flex flex-col gap-1.5" aria-label={t("studio.featured")}>
          {plan.featured.map((m) => (
            <li key={m.ply} className="flex items-center gap-2 text-sm">
              <span className="w-24 shrink-0 font-mono text-fog-100">{m.label}</span>
              <span className="text-fog-400">{m.kind}</span>
              <Badge className="ml-auto" tone={m.source === "ai" ? "lens" : "neutral"}>
                {m.source === "ai" ? t("studio.sourceAi") : t("studio.sourceEngine")}
              </Badge>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-fog-400">{t("studio.noFeatured")}</p>
      )}
    </div>
  );
}

const TWO_DECIMALS = { minimumFractionDigits: 2, maximumFractionDigits: 2 } as const;
const LEVELS = ["beginner", "intermediate", "advanced"] as const satisfies readonly ExplanationLevel[];

const DEFAULT_CONFIG: VideoConfig = {
  aspect: "landscape",
  title: "",
  theme: "walnut",
  speed: "normal",
  orientation: "auto",
  moments: null,
  max_moments: 4,
  target_duration: 90,
  explanations: true,
  best_line: true,
  level: "intermediate",
};

export default function VideoStudio() {
  const { t } = useI18n();
  const { gameId = "" } = useParams();
  const game = useGame(gameId);
  const runs = useGameAnalyses(gameId);
  const me = useMe();
  if (game.isPending || runs.isPending || me.isPending) return <PageLoader />;
  if (game.isError) {
    return (
      <div className="mx-auto max-w-lg p-8">
        <ErrorState error={game.error} title={t("studio.gameError")} />
      </div>
    );
  }
  const run = runs.data?.find((r) => r.status === "completed") ?? null;
  return (
    <Studio
      gameId={gameId}
      game={game.data}
      runId={run?.id ?? null}
      initial={{
        ...DEFAULT_CONFIG,
        theme: me.data?.board_theme ?? "walnut",
        level: me.data?.explanation_level ?? "intermediate",
      }}
    />
  );
}

function Studio({
  gameId,
  game: g,
  runId,
  initial,
}: {
  gameId: string;
  game: GameDetail;
  runId: string | null;
  initial: VideoConfig;
}) {
  const { t, fmt, errorText } = useI18n();
  const videos = useRunVideos(runId);
  const start = useStartVideo(runId ?? "");
  const [config, setConfig] = useState<VideoConfig>(initial);
  const set = <K extends keyof VideoConfig>(key: K, value: VideoConfig[K]) =>
    setConfig((c) => ({ ...c, [key]: value }));
  const debounced = useDebounced(config, 350);
  const plan = useVideoPlan(runId, debounced);
  const candidates = plan.data?.candidates ?? [];
  const maxDuration = plan.data?.max_duration_seconds ?? 240;
  const selected = useMemo(() => new Set(config.moments ?? []), [config.moments]);
  const titleId = useId();
  const placeholder = t("common.vs", { white: g.white, black: g.black });

  function toggleMoment(ply: number) {
    const next = new Set(selected);
    if (next.has(ply)) next.delete(ply);
    else next.add(ply);
    set(
      "moments",
      [...next].sort((a, b) => a - b),
    );
  }

  const canRender =
    runId !== null &&
    Boolean(plan.data?.plan) &&
    !plan.data?.error &&
    (config.moments === null || config.moments.length > 0);

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-5 sm:px-6">
      <Link
        to={`/games/${gameId}`}
        className="mb-2 inline-flex items-center gap-1.5 text-sm text-fog-400 hover:text-fog-100"
      >
        <ArrowLeft size={14} aria-hidden /> {t("studio.backToAnalysis")}
      </Link>
      <h1 className="font-display text-2xl sm:text-3xl">{t("studio.title")}</h1>
      <p className="mt-1 text-sm text-fog-400">
        {placeholder} · {t("studio.lead")}
      </p>

      {runId === null ? (
        <div className="mt-6">
          <EmptyState
            icon={<Clapperboard size={28} aria-hidden />}
            title={t("studio.needAnalysis")}
            action={
              <Link to={`/games/${gameId}`} className="text-lens-300 hover:text-lens-200">
                {t("studio.openAnalysis")}
              </Link>
            }
          >
            {t("studio.needAnalysisBody")}
          </EmptyState>
        </div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <form
            className="card flex flex-col gap-6 p-5"
            aria-label={t("studio.options")}
            onSubmit={(e) => {
              e.preventDefault();
              if (canRender) start.mutate(config);
            }}
          >
            <Field label={t("studio.videoTitle")} htmlFor={titleId} hint={t("studio.videoTitleHint")}>
              <input
                id={titleId}
                className="input"
                maxLength={80}
                value={config.title}
                placeholder={placeholder}
                onChange={(e) => set("title", e.target.value)}
              />
            </Field>
            <Field label={t("studio.format")}>
              <Segmented
                label={t("studio.format")}
                value={config.aspect}
                onChange={(v) => set("aspect", v)}
                options={[
                  {
                    value: "landscape",
                    label: <FormatLabel ratio="16:9" size="1920×1080" />,
                    description: t("studio.format.landscape"),
                  },
                  {
                    value: "portrait",
                    label: <FormatLabel ratio="9:16" size="1080×1920" />,
                    description: t("studio.format.portrait"),
                  },
                  {
                    value: "square",
                    label: <FormatLabel ratio="1:1" size="1080×1080" />,
                    description: t("studio.format.square"),
                  },
                ]}
              />
            </Field>
            <div className="grid gap-6 sm:grid-cols-2">
              <Field label={t("studio.theme")}>
                <Segmented
                  label={t("studio.theme")}
                  value={config.theme}
                  onChange={(v) => set("theme", v)}
                  options={(Object.keys(THEME_SWATCH) as BoardTheme[]).map((theme) => ({
                    value: theme,
                    label: (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="inline-flex overflow-hidden rounded-sm" aria-hidden>
                          <span className="h-3 w-2" style={{ background: THEME_SWATCH[theme][0] }} />
                          <span className="h-3 w-2" style={{ background: THEME_SWATCH[theme][1] }} />
                        </span>
                        {t(`boardTheme.${theme}`)}
                      </span>
                    ),
                  }))}
                />
              </Field>
              <Field label={t("studio.orientation")}>
                <Segmented
                  label={t("studio.orientation")}
                  value={config.orientation}
                  onChange={(v) => set("orientation", v)}
                  options={[
                    {
                      value: "auto",
                      label: t("studio.orientation.auto"),
                      description: t("studio.orientation.autoHint"),
                    },
                    { value: "white", label: t("common.white") },
                    { value: "black", label: t("common.black") },
                  ]}
                />
              </Field>
            </div>
            <div className="grid gap-6 sm:grid-cols-2">
              <Field label={t("studio.speed")}>
                <Segmented
                  label={t("studio.speed")}
                  value={config.speed}
                  onChange={(v) => set("speed", v)}
                  options={[
                    { value: "slow", label: t("studio.speed.slow") },
                    { value: "normal", label: t("studio.speed.normal") },
                    { value: "fast", label: t("studio.speed.fast") },
                  ]}
                />
              </Field>
              <Field
                label={t("studio.length", { duration: formatDuration(config.target_duration) })}
                hint={t("studio.lengthHint", { duration: formatDuration(maxDuration) })}
              >
                <input
                  type="range"
                  min={20}
                  max={maxDuration}
                  step={5}
                  value={Math.min(config.target_duration, maxDuration)}
                  onChange={(e) => set("target_duration", Number(e.target.value))}
                  aria-label={t("studio.lengthAria")}
                  className="accent-[var(--color-lens-400)]"
                />
              </Field>
            </div>

            <fieldset className="flex flex-col gap-3">
              <legend className="mb-2 text-sm font-medium text-fog-200">{t("summary.keyMoments")}</legend>
              <Segmented
                label={t("studio.momentsMode")}
                size="sm"
                value={config.moments === null ? "auto" : "manual"}
                onChange={(v) => set("moments", v === "auto" ? null : (plan.data?.plan?.moments ?? []))}
                options={[
                  { value: "auto", label: t("studio.momentsAuto") },
                  { value: "manual", label: t("studio.momentsManual") },
                ]}
                className="self-start"
              />
              {config.moments === null ? (
                <Field label={t("studio.maxMoments", { count: config.max_moments })} hint={t("studio.maxMomentsHint")}>
                  <input
                    type="range"
                    min={0}
                    max={8}
                    value={config.max_moments}
                    onChange={(e) => set("max_moments", Number(e.target.value))}
                    aria-label={t("studio.maxMomentsAria")}
                    className="accent-[var(--color-lens-400)]"
                  />
                </Field>
              ) : candidates.length === 0 ? (
                <p className="text-sm text-fog-400">{t("studio.noCandidates")}</p>
              ) : (
                <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto pr-1" aria-label={t("studio.momentsList")}>
                  {candidates.map((c) => (
                    <li key={c.ply}>
                      <label className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-white/[0.04]">
                        <input
                          type="checkbox"
                          checked={selected.has(c.ply)}
                          onChange={() => toggleMoment(c.ply)}
                          className="h-4 w-4 accent-[var(--color-lens-400)]"
                        />
                        <span className="w-24 shrink-0 font-mono text-sm text-fog-100">{c.label}</span>
                        <ClassificationBadge value={c.classification} />
                        <span className="truncate text-xs text-fog-500">
                          {t("studio.chanceLost", { percent: `−${fmt.percent(c.win_loss, 0)}` })}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
              {config.moments !== null && config.moments.length === 0 && candidates.length > 0 && (
                <p className="text-xs text-fog-500">{t("studio.selectOne")}</p>
              )}
            </fieldset>

            <fieldset className="flex flex-col gap-3">
              <legend className="mb-2 text-sm font-medium text-fog-200">{t("studio.explanations")}</legend>
              <Toggle
                checked={config.explanations}
                onChange={(v) => set("explanations", v)}
                label={t("studio.showCoach")}
                description={t("studio.showCoachHint")}
              />
              <Toggle
                checked={config.best_line}
                onChange={(v) => set("best_line", v)}
                label={t("studio.bestLine")}
                description={t("studio.bestLineHint")}
              />
              <Segmented<ExplanationLevel>
                label={t("coach.level")}
                size="sm"
                value={config.level}
                onChange={(v) => set("level", v)}
                options={LEVELS.map((value) => ({ value, label: t(`level.${value}`) }))}
                className="self-start"
              />
            </fieldset>

            <div className="flex flex-col gap-2 border-t border-white/[0.06] pt-5">
              {start.isError && <InlineError>{errorText(start.error)}</InlineError>}
              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={start.isPending}
                disabled={!canRender}
                icon={<Clapperboard size={18} aria-hidden />}
              >
                {t("studio.render")}
              </Button>
              <p className="text-xs text-fog-500">{t("studio.privacy")}</p>
            </div>
          </form>

          <div className="flex flex-col gap-6">
            <section className="card p-5" aria-labelledby="plan-heading">
              <h2 id="plan-heading" className="eyebrow mb-3">
                {t("studio.planTitle")}
              </h2>
              {plan.isError ? (
                <InlineError>{errorText(plan.error)}</InlineError>
              ) : (
                <PlanSummary data={plan.data} pending={plan.isFetching} />
              )}
            </section>
            <section aria-labelledby="renders-heading" className="flex flex-col gap-3">
              <h2 id="renders-heading" className="eyebrow">
                {t("studio.rendersTitle")}
              </h2>
              {videos.isPending ? (
                <Skeleton className="h-24" />
              ) : videos.isError ? (
                <ErrorState error={videos.error} onRetry={() => void videos.refetch()} />
              ) : videos.data.length === 0 ? (
                <p className="text-sm text-fog-400">{t("studio.noRenders")}</p>
              ) : (
                videos.data.map((v) => <RenderCard key={v.id} video={v} />)
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
