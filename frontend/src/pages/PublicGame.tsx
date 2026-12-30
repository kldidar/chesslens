import { EyeOff, GraduationCap, Link2Off } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { ExplanationView } from "../components/analysis/CoachCard";
import { boardDecorations } from "../components/analysis/decorations";
import { EnginePanel } from "../components/analysis/EnginePanel";
import { EvalGraph } from "../components/analysis/EvalGraph";
import { MomentPanel } from "../components/analysis/MomentPanel";
import { MoveList } from "../components/analysis/MoveList";
import { SummaryStrip } from "../components/analysis/SummaryStrip";
import { BoardControls } from "../components/board/BoardControls";
import { ChessBoard } from "../components/board/ChessBoard";
import { EvalBar } from "../components/board/EvalBar";
import { Logo } from "../components/layout/Logo";
import { AppearanceSwitch } from "../components/ui/AppearanceSwitch";
import { ButtonLink } from "../components/ui/Button";
import { ErrorState, PageLoader } from "../components/ui/Feedback";
import { Segmented } from "../components/ui/Segmented";
import { useI18n } from "../i18n/context";
import { enumLabel } from "../i18n/labels";
import { ApiError } from "../lib/api";
import { usePublicShare } from "../lib/queries";
import type { ExplanationLevel, MoveReport, PositionReport, PublicShare } from "../lib/types";
import { useWorkspace } from "../state/workspace";
import { useAutoplay, useWorkspaceKeys } from "../state/workspaceControls";

/** Shared links are unlisted: ask search engines not to index them (the API also sends X-Robots-Tag). */
function useNoIndex() {
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);
}

function Shell({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-hairline bg-canvas">
        <div className="mx-auto flex h-16 max-w-content items-center gap-3 px-4 sm:px-6 lg:px-8">
          <Logo />
          <span className="ml-auto hidden text-body-ui text-muted sm:inline">{t("public.banner")}</span>
          {/* A shared page follows the reader's system until they choose (DESIGN_DIRECTION §2). */}
          <AppearanceSwitch compact className="ml-auto sm:ml-0" />
          <ButtonLink to="/register" size="sm" variant="secondary">
            {t("public.cta")}
          </ButtonLink>
        </div>
      </header>
      <main id="main" className="flex-1" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}

/** Saved explanations of the current move (the viewer cannot generate new ones). */
function SharedCoach({ explanations }: { explanations: PublicShare["explanations"] }) {
  const { t } = useI18n();
  const [chosen, setChosen] = useState<ExplanationLevel | null>(null);
  const current = explanations.find((e) => e.level === chosen) ?? explanations[0];
  if (!current) return null;
  return (
    <section className="panel p-4" aria-labelledby="coach-heading">
      <h2 id="coach-heading" className="flex items-center gap-1.5 text-title-sm">
        <GraduationCap className="h-3.5 w-3.5" aria-hidden />
        {t("coach.title")}
      </h2>
      {explanations.length > 1 && (
        <Segmented
          className="mt-3"
          size="sm"
          label={t("coach.level")}
          value={current.level}
          options={explanations.map((e) => ({ value: e.level, label: t(`level.${e.level}`) }))}
          onChange={setChosen}
        />
      )}
      <article className="mt-3">
        <ExplanationView explanation={current} aiConfigured={false} />
      </article>
    </section>
  );
}

function SharedGame({ token, data }: { token: string; data: PublicShare }) {
  const { t, fmt } = useI18n();
  const [params] = useSearchParams();
  const { game, report } = data;
  const ws = useWorkspace();
  const { reset } = ws;
  useWorkspaceKeys();
  useAutoplay();

  useEffect(() => {
    const initial = Number.parseInt(params.get("ply") ?? "", 10);
    reset(game.moves.length, "white", Number.isFinite(initial) ? initial : 0);
    // Only when a different link is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, reset]);

  const positions = useMemo(() => new Map<number, PositionReport>(report.positions.map((p) => [p.ply, p])), [report]);
  const moves = useMemo(() => new Map<number, MoveReport>(report.moves.map((m) => [m.ply, m])), [report]);

  const ply = Math.min(ws.ply, game.moves.length);
  const deco = boardDecorations({
    game,
    ply,
    view: ws.view,
    showBestArrow: ws.showBestArrow,
    exploration: null,
    positions,
    moves,
    probeBestUci: null,
    t,
  });
  const shownPly = ws.view === "compare" && moves.get(ply) ? ply - 1 : ply;
  const shownPosition = positions.get(shownPly);
  const currentMove = ply > 0 ? moves.get(ply) : undefined;
  const explanations = data.explanations.filter((e) => e.ply === ply && e.content);
  const sans = game.moves.map((m) => m.san);

  const subtitle = [
    game.event && game.event !== "?" ? game.event : null,
    fmt.pgnDate(game.date),
    game.opening || game.eco || null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="mx-auto max-w-content px-4 py-5 sm:px-6 lg:px-8">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-title leading-tight sm:text-page-title">
            {game.white} <span className="text-muted">{t("common.versus")}</span> {game.black}
          </h1>
          {subtitle && <p className="mt-1 truncate text-body-ui text-muted">{subtitle}</p>}
          {data.share.hide_names && (
            <p className="mt-1.5 flex items-center gap-1.5 text-caption text-muted">
              <EyeOff className="h-3.5 w-3.5" aria-hidden /> {t("public.namesHidden")}
            </p>
          )}
        </div>
        <div className="text-right">
          <p className="font-mono text-title">{game.result}</p>
          <p className="text-caption text-muted">{enumLabel("final", game.final_status, t)}</p>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="mx-auto flex w-full max-w-[min(100%,calc(100dvh-210px))] gap-2 sm:gap-3">
            <EvalBar evaluation={shownPosition?.eval ?? null} orientation={ws.orientation} pending={false} />
            <div className="min-w-0 flex-1">
              <ChessBoard
                id="shared"
                fen={deco.fen}
                orientation={ws.orientation}
                arrows={deco.arrows}
                squareStyles={deco.squareStyles}
                caption={deco.caption}
              />
            </div>
          </div>
          <div className="mx-auto w-full max-w-[min(100%,calc(100dvh-210px))]">
            <BoardControls />
            <label className="mt-2 flex items-center gap-2 text-caption text-muted">
              <input
                type="checkbox"
                checked={ws.showBestArrow}
                onChange={(e) => ws.setShowBestArrow(e.target.checked)}
              />
              {t("workspace.showBest")}
            </label>
          </div>

          <section className="panel p-3" aria-labelledby="graph-heading">
            <h2 id="graph-heading" className="mb-2 px-1 text-title-sm">
              {t("workspace.graph")}
            </h2>
            <EvalGraph
              positions={report.positions}
              moves={report.moves}
              sans={sans}
              initialFen={game.initial_fen}
              ply={ply}
              onSeek={ws.goTo}
            />
          </section>

          {report.summary && (
            <SummaryStrip
              summary={report.summary}
              white={game.white}
              black={game.black}
              userColor={null}
              moves={moves}
              initialFen={game.initial_fen}
              onSeek={ws.goTo}
            />
          )}

          {data.video && (
            <section className="panel p-3" aria-labelledby="video-heading">
              <h2 id="video-heading" className="mb-2 px-1 text-title-sm">
                {t("share.video")}
              </h2>
              <video
                controls
                preload="metadata"
                src={`/api/public/shares/${encodeURIComponent(token)}/video/`}
                width={data.video.width}
                height={data.video.height}
                className="mx-auto h-auto max-h-[70dvh] w-auto max-w-full rounded-md bg-sunken"
              >
                {t("public.noVideoSupport")}
              </video>
            </section>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          {currentMove && (
            <MomentPanel
              move={currentMove}
              before={positions.get(ply - 1)}
              after={positions.get(ply)}
              initialFen={game.initial_fen}
            />
          )}
          {explanations.length > 0 && <SharedCoach key={ply} explanations={explanations} />}

          <section className="panel p-3" aria-labelledby="moves-heading">
            <h2 id="moves-heading" className="mb-2 px-1 text-title-sm">
              {t("workspace.moves")}
            </h2>
            <MoveList
              moves={game.moves}
              initialFen={game.initial_fen}
              analysis={moves}
              ply={ply}
              onSelect={ws.goTo}
              result={game.result}
            />
          </section>

          <EnginePanel
            fen={deco.fen}
            engine={report.engine}
            lines={shownPosition?.lines ?? null}
            terminal={shownPosition?.terminal}
            emptyHint={t("workspace.noLines")}
          />
          <p className="px-1 text-caption text-muted">{t("public.shortcuts")}</p>
        </div>
      </div>
    </div>
  );
}

/** Screen 9: a read-only page for one game its owner chose to share. */
export default function PublicGame() {
  const { t, errorText } = useI18n();
  const { token = "" } = useParams();
  const shared = usePublicShare(token);
  useNoIndex();

  if (shared.isPending) return <PageLoader label={t("public.loading")} />;
  if (shared.isError) {
    const gone = shared.error instanceof ApiError && shared.error.status === 404;
    return (
      <Shell>
        <div className="mx-auto max-w-xl px-4 py-16">
          {gone ? (
            <div className="panel p-8 text-center" role="alert">
              <Link2Off className="mx-auto h-8 w-8 text-muted" aria-hidden />
              <h1 className="mt-4 text-title">{t("public.gone")}</h1>
              <p className="mt-2 text-body-ui text-muted">{errorText(shared.error)}</p>
              <Link to="/" className="mt-6 inline-block text-body-ui text-accent-ink hover:underline">
                {t("public.whatIs")}
              </Link>
            </div>
          ) : (
            <ErrorState error={shared.error} title={t("public.loadError")} onRetry={() => void shared.refetch()} />
          )}
        </div>
      </Shell>
    );
  }
  return (
    <Shell>
      <SharedGame token={token} data={shared.data} />
    </Shell>
  );
}
