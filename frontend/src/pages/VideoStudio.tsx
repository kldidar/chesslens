import { ArrowLeft, Clapperboard, Info } from "lucide-react";
import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import { RenderCard } from "../components/video/RenderCard";
import { Badge, ClassificationBadge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { EmptyState, ErrorState, InlineError, PageLoader, Skeleton } from "../components/ui/Feedback";
import { Segmented } from "../components/ui/Segmented";
import { errorMessage } from "../lib/api";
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
  if (!data) return <Skeleton className="h-28" />;
  if (data.error || !data.plan) {
    return <InlineError>{data.error?.message ?? "This configuration cannot be rendered."}</InlineError>;
  }
  const plan = data.plan;
  const notes: string[] = [];
  if (plan.condensed) notes.push("only the moves leading into each moment are played");
  if (plan.dropped_moments.length)
    notes.push(`${plan.dropped_moments.length} lower-priority moment(s) left out to fit the length`);
  return (
    <div className={cn("flex flex-col gap-3 transition-opacity", pending && "opacity-60")} aria-busy={pending}>
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <p>
          <span className="font-mono text-3xl text-fog-100 tabular-nums">{formatDuration(plan.duration_seconds)}</span>
          <span className="ml-2 text-sm text-fog-500">long</span>
        </p>
        <p className="text-sm text-fog-400">
          {plan.frames.toLocaleString()} frames at {plan.fps} fps · {plan.seconds_per_move.toFixed(2)} s per move
        </p>
      </div>
      {notes.length > 0 && (
        <p className="flex gap-2 text-xs text-fog-400">
          <Info size={14} className="mt-px shrink-0" aria-hidden /> To fit the target length, {notes.join(" and ")}.
        </p>
      )}
      {plan.featured.length > 0 ? (
        <ul className="flex flex-col gap-1.5" aria-label="Featured moments">
          {plan.featured.map((m) => (
            <li key={m.ply} className="flex items-center gap-2 text-sm">
              <span className="w-24 shrink-0 font-mono text-fog-100">{m.label}</span>
              <span className="text-fog-400">{m.kind}</span>
              <Badge className="ml-auto" tone={m.source === "ai" ? "lens" : "neutral"}>
                {m.source === "ai" ? "AI coach, engine-checked" : "Engine-based text"}
              </Badge>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-fog-400">
          No key moments will be featured — the video replays the game with the evaluation graph.
        </p>
      )}
    </div>
  );
}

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
  const { gameId = "" } = useParams();
  const game = useGame(gameId);
  const runs = useGameAnalyses(gameId);
  const me = useMe();
  if (game.isPending || runs.isPending || me.isPending) return <PageLoader />;
  if (game.isError) {
    return (
      <div className="mx-auto max-w-lg p-8">
        <ErrorState error={game.error} title="Game not available" />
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
  const placeholder = `${g.white} vs ${g.black}`;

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
        <ArrowLeft size={14} aria-hidden /> Back to analysis
      </Link>
      <h1 className="font-display text-2xl sm:text-3xl">Video studio</h1>
      <p className="mt-1 text-sm text-fog-400">
        {g.white} vs {g.black} · Renders a real MP4 from the Stockfish analysis: the game, its key moments and the
        engine's lines.
      </p>

      {runId === null ? (
        <div className="mt-6">
          <EmptyState
            icon={<Clapperboard size={28} aria-hidden />}
            title="Analyse the game first"
            action={
              <Link to={`/games/${gameId}`} className="text-lens-300 hover:text-lens-200">
                Open the analysis
              </Link>
            }
          >
            Videos are built from a finished engine analysis, so every evaluation and line in them is real.
          </EmptyState>
        </div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <form
            className="card flex flex-col gap-6 p-5"
            aria-label="Video options"
            onSubmit={(e) => {
              e.preventDefault();
              if (canRender) start.mutate(config);
            }}
          >
            <Field label="Title" htmlFor={titleId} hint="Shown on the title card and in the file name.">
              <input
                id={titleId}
                className="input"
                maxLength={80}
                value={config.title}
                placeholder={placeholder}
                onChange={(e) => set("title", e.target.value)}
              />
            </Field>
            <Field label="Format">
              <Segmented
                label="Format"
                value={config.aspect}
                onChange={(v) => set("aspect", v)}
                options={[
                  {
                    value: "landscape",
                    label: <FormatLabel ratio="16:9" size="1920×1080" />,
                    description: "YouTube, desktop",
                  },
                  {
                    value: "portrait",
                    label: <FormatLabel ratio="9:16" size="1080×1920" />,
                    description: "Shorts, Reels, TikTok",
                  },
                  { value: "square", label: <FormatLabel ratio="1:1" size="1080×1080" />, description: "Feeds" },
                ]}
              />
            </Field>
            <div className="grid gap-6 sm:grid-cols-2">
              <Field label="Board theme">
                <Segmented
                  label="Board theme"
                  value={config.theme}
                  onChange={(v) => set("theme", v)}
                  options={(Object.keys(THEME_SWATCH) as BoardTheme[]).map((t) => ({
                    value: t,
                    label: (
                      <span className="inline-flex items-center gap-1.5 capitalize">
                        <span className="inline-flex overflow-hidden rounded-sm" aria-hidden>
                          <span className="h-3 w-2" style={{ background: THEME_SWATCH[t][0] }} />
                          <span className="h-3 w-2" style={{ background: THEME_SWATCH[t][1] }} />
                        </span>
                        {t}
                      </span>
                    ),
                  }))}
                />
              </Field>
              <Field label="Board orientation">
                <Segmented
                  label="Board orientation"
                  value={config.orientation}
                  onChange={(v) => set("orientation", v)}
                  options={[
                    { value: "auto", label: "Auto", description: "Your side when known, otherwise White" },
                    { value: "white", label: "White" },
                    { value: "black", label: "Black" },
                  ]}
                />
              </Field>
            </div>
            <div className="grid gap-6 sm:grid-cols-2">
              <Field label="Playback speed">
                <Segmented
                  label="Playback speed"
                  value={config.speed}
                  onChange={(v) => set("speed", v)}
                  options={[
                    { value: "slow", label: "Slow" },
                    { value: "normal", label: "Normal" },
                    { value: "fast", label: "Fast" },
                  ]}
                />
              </Field>
              <Field
                label={`Target length: ${formatDuration(config.target_duration)}`}
                hint={`Up to ${formatDuration(maxDuration)}. Longer games are condensed to fit.`}
              >
                <input
                  type="range"
                  min={20}
                  max={maxDuration}
                  step={5}
                  value={Math.min(config.target_duration, maxDuration)}
                  onChange={(e) => set("target_duration", Number(e.target.value))}
                  aria-label="Target length in seconds"
                  className="accent-[var(--color-lens-400)]"
                />
              </Field>
            </div>

            <fieldset className="flex flex-col gap-3">
              <legend className="mb-2 text-sm font-medium text-fog-200">Key moments</legend>
              <Segmented
                label="How moments are chosen"
                size="sm"
                value={config.moments === null ? "auto" : "manual"}
                onChange={(v) => set("moments", v === "auto" ? null : (plan.data?.plan?.moments ?? []))}
                options={[
                  { value: "auto", label: "Most important" },
                  { value: "manual", label: "Choose myself" },
                ]}
                className="self-start"
              />
              {config.moments === null ? (
                <Field
                  label={`Feature up to ${config.max_moments} moment${config.max_moments === 1 ? "" : "s"}`}
                  hint="Ranked by severity, then by how much winning chance was lost."
                >
                  <input
                    type="range"
                    min={0}
                    max={8}
                    value={config.max_moments}
                    onChange={(e) => set("max_moments", Number(e.target.value))}
                    aria-label="Maximum number of moments"
                    className="accent-[var(--color-lens-400)]"
                  />
                </Field>
              ) : candidates.length === 0 ? (
                <p className="text-sm text-fog-400">
                  The engine found no inaccuracies, mistakes or blunders to feature in this game.
                </p>
              ) : (
                <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto pr-1" aria-label="Moments to feature">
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
                        <span className="truncate text-xs text-fog-500">−{c.win_loss.toFixed(0)}% winning chances</span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
              {config.moments !== null && config.moments.length === 0 && candidates.length > 0 && (
                <p className="text-xs text-fog-500">Select at least one moment, or switch back to “Most important”.</p>
              )}
            </fieldset>

            <fieldset className="flex flex-col gap-3">
              <legend className="mb-2 text-sm font-medium text-fog-200">Explanations</legend>
              <Toggle
                checked={config.explanations}
                onChange={(v) => set("explanations", v)}
                label="Show the coach's explanation for each moment"
                description="Uses an AI explanation only if it passed the engine checks; otherwise the engine-based text."
              />
              <Toggle
                checked={config.best_line}
                onChange={(v) => set("best_line", v)}
                label="Play the engine's better line"
                description="After the punishing reply, also show what Stockfish preferred."
              />
              <Segmented<ExplanationLevel>
                label="Explanation level"
                size="sm"
                value={config.level}
                onChange={(v) => set("level", v)}
                options={[
                  { value: "beginner", label: "Beginner" },
                  { value: "intermediate", label: "Intermediate" },
                  { value: "advanced", label: "Advanced" },
                ]}
                className="self-start"
              />
            </fieldset>

            <div className="flex flex-col gap-2 border-t border-white/[0.06] pt-5">
              {start.isError && <InlineError>{errorMessage(start.error)}</InlineError>}
              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={start.isPending}
                disabled={!canRender}
                icon={<Clapperboard size={18} aria-hidden />}
              >
                Render MP4
              </Button>
              <p className="text-xs text-fog-500">Videos are private to you and kept for a limited time.</p>
            </div>
          </form>

          <div className="flex flex-col gap-6">
            <section className="card p-5" aria-labelledby="plan-heading">
              <h2 id="plan-heading" className="eyebrow mb-3">
                What this video will contain
              </h2>
              {plan.isError ? (
                <InlineError>{errorMessage(plan.error)}</InlineError>
              ) : (
                <PlanSummary data={plan.data} pending={plan.isFetching} />
              )}
            </section>
            <section aria-labelledby="renders-heading" className="flex flex-col gap-3">
              <h2 id="renders-heading" className="eyebrow">
                Your renders
              </h2>
              {videos.isPending ? (
                <Skeleton className="h-24" />
              ) : videos.isError ? (
                <ErrorState error={videos.error} onRetry={() => void videos.refetch()} />
              ) : videos.data.length === 0 ? (
                <p className="text-sm text-fog-400">No videos yet. Choose your options and press “Render MP4”.</p>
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
