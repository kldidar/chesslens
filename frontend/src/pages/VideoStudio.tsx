import { Clapperboard, Info, ListVideo, Settings } from "lucide-react";
import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { RenderCard } from "../components/video/RenderCard";
import { Badge, ClassificationBadge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { useStudioBar, type StudioBarConfig } from "../components/layout/shell";
import { Breadcrumbs } from "../components/ui/Breadcrumbs";
import { EmptyState, ErrorState, InlineError, PageLoader, Skeleton } from "../components/ui/Feedback";
import { Container } from "../components/ui/Layout";
import { Segmented } from "../components/ui/Segmented";
import { useI18n } from "../i18n/context";
import { cn, formatDuration } from "../lib/format";
import { BOARD_THEMES } from "../lib/theme";
import { useGame, useGameAnalyses, useMe, useRunVideos, useStartVideo, useVideoPlan } from "../lib/queries";
import type { BoardTheme, ExplanationLevel, GameDetail, VideoConfig, VideoPlanResponse } from "../lib/types";

/** The order the video options list the board themes in. */
const VIDEO_THEMES: BoardTheme[] = ["walnut", "ivory", "slate"];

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
        <label htmlFor={htmlFor} className="text-body-ui font-medium text-primary">
          {label}
        </label>
      ) : (
        <span className="text-body-ui font-medium text-primary">{label}</span>
      )}
      {children}
      {hint && <p className="text-caption text-muted">{hint}</p>}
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
        className="mt-1 h-4 w-4"
        aria-describedby={`${id}-d`}
      />
      <div>
        <label htmlFor={id} className="text-body-ui text-primary">
          {label}
        </label>
        <p id={`${id}-d`} className="text-caption text-muted">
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
      <span className="text-caption font-normal text-muted">{size}</span>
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
          <span className="font-mono text-page-title text-primary -nums">{formatDuration(plan.duration_seconds)}</span>
          <span className="ml-2 text-body-ui text-muted">{t("studio.long")}</span>
        </p>
        <p className="text-body-ui text-muted">
          {t("studio.frames", {
            count: plan.frames,
            fps: plan.fps,
            seconds: fmt.number(plan.seconds_per_move, TWO_DECIMALS),
          })}
        </p>
      </div>
      {notes.length > 0 && (
        <p className="flex gap-2 text-caption text-muted">
          <Info size={14} className="mt-px shrink-0" aria-hidden /> {t("studio.toFit", { notes: fmt.list(notes) })}
        </p>
      )}
      {plan.featured.length > 0 ? (
        <ul className="flex flex-col gap-1.5" aria-label={t("studio.featured")}>
          {plan.featured.map((m) => (
            <li key={m.ply} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body-ui">
              <span className="w-24 shrink-0 font-mono text-primary">{m.label}</span>
              <span className="text-muted">{m.kind}</span>
              <Badge className="ml-auto">{m.source === "ai" ? t("studio.sourceAi") : t("studio.sourceEngine")}</Badge>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-body-ui text-muted">{t("studio.noFeatured")}</p>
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
  const navigate = useNavigate();
  // Below 640 px the studio bar replaces the top bar (SCREEN_MAP §2): back to the game's analysis.
  const players = game.data ? t("common.vs", { white: game.data.white, black: game.data.black }) : t("studio.title");
  const studioBar = useMemo<StudioBarConfig>(
    () => ({
      title: players,
      back: { to: `/games/${gameId}`, label: t("studio.backToAnalysis") },
      actions: [
        { id: "videos", label: t("nav.videos"), icon: <ListVideo />, onSelect: () => void navigate("/videos") },
        { id: "settings", label: t("nav.settings"), icon: <Settings />, onSelect: () => void navigate("/settings") },
      ],
    }),
    [players, gameId, navigate, t],
  );
  useStudioBar(studioBar);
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
    <Container className="py-5">
      <Breadcrumbs
        className="mb-2 max-sm:hidden"
        items={[
          { label: t("nav.games"), to: "/dashboard" },
          { label: placeholder, to: `/games/${gameId}` },
          { label: t("studio.title") },
        ]}
      />
      <h1 className="text-title sm:text-page-title">{t("studio.title")}</h1>
      <p className="mt-1 text-body-ui text-muted">
        {placeholder} · {t("studio.lead")}
      </p>

      {runId === null ? (
        <div className="mt-6">
          <EmptyState
            icon={<Clapperboard size={28} aria-hidden />}
            title={t("studio.needAnalysis")}
            action={
              <Link to={`/games/${gameId}`} className="text-accent-ink hover:underline">
                {t("studio.openAnalysis")}
              </Link>
            }
          >
            {t("studio.needAnalysisBody")}
          </EmptyState>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <form
            className="panel flex flex-col gap-6 p-4 sm:p-5"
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
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              <Field label={t("studio.theme")}>
                <Segmented
                  label={t("studio.theme")}
                  value={config.theme}
                  onChange={(v) => set("theme", v)}
                  options={VIDEO_THEMES.map((theme) => ({
                    value: theme,
                    label: (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="inline-flex overflow-hidden rounded-sm" aria-hidden>
                          <span className="h-3 w-2" style={{ background: BOARD_THEMES[theme].light }} />
                          <span className="h-3 w-2" style={{ background: BOARD_THEMES[theme].dark }} />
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
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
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
                />
              </Field>
            </div>

            <fieldset className="flex flex-col gap-3">
              <legend className="mb-2 text-body-ui font-medium text-primary">{t("summary.keyMoments")}</legend>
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
                  />
                </Field>
              ) : candidates.length === 0 ? (
                <p className="text-body-ui text-muted">{t("studio.noCandidates")}</p>
              ) : (
                <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto pr-1" aria-label={t("studio.momentsList")}>
                  {candidates.map((c) => (
                    <li key={c.ply}>
                      <label className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 hover:bg-raised">
                        <input
                          type="checkbox"
                          checked={selected.has(c.ply)}
                          onChange={() => toggleMoment(c.ply)}
                          className="h-4 w-4"
                        />
                        <span className="w-24 shrink-0 font-mono text-body-ui text-primary">{c.label}</span>
                        <ClassificationBadge value={c.classification} />
                        <span className="truncate text-caption text-muted">
                          {t("studio.chanceLost", { percent: `−${fmt.percent(c.win_loss, 0)}` })}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
              {config.moments !== null && config.moments.length === 0 && candidates.length > 0 && (
                <p className="text-caption text-muted">{t("studio.selectOne")}</p>
              )}
            </fieldset>

            <fieldset className="flex flex-col gap-3">
              <legend className="mb-2 text-body-ui font-medium text-primary">{t("studio.explanations")}</legend>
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

            <div className="flex flex-col gap-2 border-t border-hairline pt-5">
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
              <p className="text-caption text-muted">{t("studio.privacy")}</p>
            </div>
          </form>

          <div className="flex flex-col gap-6">
            <section className="panel p-5" aria-labelledby="plan-heading">
              <h2 id="plan-heading" className="mb-3 text-title-sm">
                {t("studio.planTitle")}
              </h2>
              {plan.isError ? (
                <InlineError>{errorText(plan.error)}</InlineError>
              ) : (
                <PlanSummary data={plan.data} pending={plan.isFetching} />
              )}
            </section>
            <section aria-labelledby="renders-heading" className="flex flex-col gap-3">
              <h2 id="renders-heading" className="text-title-sm">
                {t("studio.rendersTitle")}
              </h2>
              {videos.isPending ? (
                <Skeleton className="h-24" />
              ) : videos.isError ? (
                <ErrorState error={videos.error} onRetry={() => void videos.refetch()} />
              ) : videos.data.length === 0 ? (
                <p className="text-body-ui text-muted">{t("studio.noRenders")}</p>
              ) : (
                videos.data.map((v) => <RenderCard key={v.id} video={v} />)
              )}
            </section>
          </div>
        </div>
      )}
    </Container>
  );
}
