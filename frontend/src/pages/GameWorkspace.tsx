import { useQueryClient } from "@tanstack/react-query";
import { ArrowUpDown, Clapperboard, Compass, Settings, Share2, Undo2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { SidePicker } from "../components/analysis/SidePicker";
import { useStudioBar, type StudioBarConfig } from "../components/layout/shell";
import { Breadcrumbs } from "../components/ui/Breadcrumbs";
import { Container } from "../components/ui/Layout";
import { SharePanel } from "../components/sharing/SharePanel";
import { AnalysisLauncher } from "../components/analysis/AnalysisLauncher";
import { boardDecorations } from "../components/analysis/decorations";
import { CoachCard } from "../components/analysis/CoachCard";
import { useI18n } from "../i18n/context";
import { enumLabel } from "../i18n/labels";
import { isExplainable } from "../lib/classification";
import { EnginePanel } from "../components/analysis/EnginePanel";
import { EvalGraph } from "../components/analysis/EvalGraph";
import { MomentPanel } from "../components/analysis/MomentPanel";
import { MoveList } from "../components/analysis/MoveList";
import { SummaryStrip } from "../components/analysis/SummaryStrip";
import { BoardControls } from "../components/board/BoardControls";
import { ChessBoard } from "../components/board/ChessBoard";
import { EvalBar } from "../components/board/EvalBar";
import { ErrorState, PageLoader, Skeleton } from "../components/ui/Feedback";
import { moveNumberLabel } from "../lib/chess";
import { keys, useAnalysis, useGame, useGameAnalyses, useMe, useProbe, useReport } from "../lib/queries";
import type { AnalysisBrief, MoveReport, PositionReport } from "../lib/types";
import { explorationFen, useWorkspace } from "../state/workspace";
import { useAutoplay, useWorkspaceKeys } from "../state/workspaceControls";

const ACTIVE = new Set(["queued", "running"]);

/** Picks the run to follow (active) and the run whose report is shown (latest completed). */
function useRuns(gameId: string) {
  const qc = useQueryClient();
  const runs = useGameAnalyses(gameId);
  const listedActive = runs.data?.find((r) => ACTIVE.has(r.status)) ?? null;
  const polled = useAnalysis(listedActive?.id ?? null);
  const polledStatus = polled.data?.status;

  useEffect(() => {
    if (polledStatus && !ACTIVE.has(polledStatus)) {
      void qc.invalidateQueries({ queryKey: keys.analyses(gameId) });
      void qc.invalidateQueries({ queryKey: ["games"] });
    }
  }, [polledStatus, gameId, qc]);

  let active: AnalysisBrief | null = null;
  if (listedActive) active = polled.data ? (ACTIVE.has(polled.data.status) ? polled.data : null) : listedActive;
  const completed = runs.data?.find((r) => r.status === "completed") ?? null;
  const latest = runs.data?.[0] ?? null;
  return { runs, active, completed, latest };
}

export default function GameWorkspace() {
  const { t, fmt, errorText } = useI18n();
  const { gameId = "" } = useParams();
  const [params] = useSearchParams();
  const game = useGame(gameId);
  const me = useMe();
  const { runs, active, completed, latest } = useRuns(gameId);
  const report = useReport(completed?.id ?? null, Boolean(completed));
  const [sharing, setSharing] = useState(false);

  const ws = useWorkspace();
  const { reset } = ws;
  useWorkspaceKeys();
  useAutoplay();

  const gameData = game.data;
  useEffect(() => {
    if (!gameData) return;
    const initial = Number.parseInt(params.get("ply") ?? "", 10);
    reset(gameData.moves.length, gameData.user_color ?? "white", Number.isFinite(initial) ? initial : 0);
    // Only when a different game is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameData?.id, reset]);

  const positions = useMemo(
    () => new Map<number, PositionReport>((report.data?.positions ?? []).map((p) => [p.ply, p])),
    [report.data],
  );
  const moves = useMemo(
    () => new Map<number, MoveReport>((report.data?.moves ?? []).map((m) => [m.ply, m])),
    [report.data],
  );

  // Below 640 px the studio bar replaces the top bar: back to the library, the game, and "More" (SCREEN_MAP §2).
  const navigate = useNavigate();
  const { flip } = ws;
  const players = gameData ? t("common.vs", { white: gameData.white, black: gameData.black }) : t("title.game");
  const analysed = Boolean(completed);
  const openShare = useCallback(() => {
    setSharing(true);
    window.requestAnimationFrame(() => document.getElementById("share-heading")?.focus());
  }, []);
  const studioBar = useMemo<StudioBarConfig>(
    () => ({
      title: players,
      back: { to: "/dashboard", label: t("workspace.allGames") },
      actions: [
        ...(analysed
          ? [
              { id: "share", label: t("workspace.share"), icon: <Share2 />, onSelect: openShare },
              {
                id: "video",
                label: t("workspace.video"),
                icon: <Clapperboard />,
                onSelect: () => void navigate(`/games/${gameId}/video`),
              },
            ]
          : []),
        { id: "flip", label: t("controls.flip"), icon: <ArrowUpDown />, onSelect: flip },
        { id: "settings", label: t("nav.settings"), icon: <Settings />, onSelect: () => void navigate("/settings") },
      ],
    }),
    [players, analysed, openShare, gameId, flip, navigate, t],
  );
  useStudioBar(studioBar);

  const exploreFen = explorationFen(ws.exploration);
  const probe = useProbe(exploreFen);
  const probeResult = probe.data;
  const probeBest = probeResult?.status === "completed" ? (probeResult.lines[0]?.moves_uci[0] ?? null) : null;

  if (game.isPending) return <PageLoader label={t("workspace.loading")} />;
  if (game.isError || !gameData) {
    return (
      <div className="mx-auto max-w-xl p-8">
        <ErrorState error={game.error} title={t("workspace.openError")} onRetry={() => void game.refetch()} />
      </div>
    );
  }

  const ply = Math.min(ws.ply, gameData.moves.length);
  const deco = boardDecorations({
    game: gameData,
    ply,
    view: ws.view,
    showBestArrow: ws.showBestArrow,
    exploration: ws.exploration,
    positions,
    moves,
    probeBestUci: probeBest,
    t,
  });
  const shownPly = ws.view === "compare" && !ws.exploration && moves.get(ply) ? ply - 1 : ply;
  const shownPosition = positions.get(shownPly);
  const currentMove = ply > 0 ? moves.get(ply) : undefined;
  const sans = gameData.moves.map((m) => m.san);

  let barEval = shownPosition?.eval ?? null;
  if (ws.exploration) barEval = probeResult?.status === "completed" ? probeResult.eval : null;

  const date = fmt.pgnDate(gameData.date);
  const subtitle = [
    gameData.event && gameData.event !== "?" ? gameData.event : null,
    date,
    gameData.opening || gameData.eco || null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Container className="py-5 max-sm:pb-[calc(5rem+env(safe-area-inset-bottom))]">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <Breadcrumbs
            className="mb-2 max-sm:hidden"
            items={[{ label: t("nav.games"), to: "/dashboard" }, { label: players }]}
          />
          {/* On a phone the studio bar shows the players, so the heading is kept for screen readers only. */}
          <h1 className="text-title leading-tight max-sm:sr-only sm:text-page-title">
            {gameData.white} <span className="text-muted">{t("common.versus")}</span> {gameData.black}
          </h1>
          {subtitle && <p className="mt-1 truncate text-body-ui text-muted">{subtitle}</p>}
          <SidePicker gameId={gameId} value={gameData.user_color} white={gameData.white} black={gameData.black} />
        </div>
        <div className="flex flex-wrap items-end gap-3 sm:gap-5">
          {completed && (
            <button
              type="button"
              onClick={() => setSharing((open) => !open)}
              aria-expanded={sharing}
              aria-controls="share-panel"
              className="inline-flex h-10 items-center gap-2 rounded-md border border-hairline bg-raised px-4 text-body-ui font-medium text-primary transition-colors hover:border-control hover:bg-raised max-sm:hidden"
            >
              <Share2 size={16} aria-hidden /> {t("workspace.share")}
            </button>
          )}
          {completed && (
            <Link
              to={`/games/${gameId}/video`}
              className="inline-flex h-10 items-center gap-2 rounded-md border border-hairline bg-raised px-4 text-body-ui font-medium text-primary transition-colors hover:border-control hover:bg-raised max-sm:hidden"
            >
              <Clapperboard size={16} aria-hidden /> {t("workspace.video")}
            </Link>
          )}
          <div className="text-right">
            <p className="font-mono text-title">{gameData.result}</p>
            <p className="text-caption text-muted">{enumLabel("final", gameData.final_status, t)}</p>
          </div>
        </div>
      </div>

      {sharing && completed && <SharePanel gameId={gameId} runId={completed.id} onClose={() => setSharing(false)} />}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
        {/* Board column */}
        <div className="flex min-w-0 flex-col gap-4">
          {ws.exploration && (
            <div className="panel flex flex-wrap items-center gap-3 border-accent-ink p-3 text-body-ui" role="status">
              <Compass size={16} className="text-accent-ink" aria-hidden />
              <span className="text-secondary">
                {ws.exploration.fromPly === 0
                  ? t("workspace.exploringStart")
                  : t("workspace.exploringFrom", {
                      move: `${moveNumberLabel(ws.exploration.fromPly, gameData.initial_fen)} ${sans[ws.exploration.fromPly - 1] ?? ""}`,
                    })}
              </span>
              <span className="font-mono text-primary">{ws.exploration.moves.map((m) => m.san).join(" ")}</span>
              <div className="ml-auto flex gap-1">
                <button
                  type="button"
                  onClick={ws.undoExplore}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-secondary hover:bg-raised"
                >
                  <Undo2 size={14} aria-hidden /> {t("workspace.undo")}
                </button>
                <button
                  type="button"
                  onClick={ws.exitExploration}
                  className="rounded-md px-2 py-1 text-accent-ink hover:bg-raised"
                >
                  {t("workspace.backToGame")}
                </button>
              </div>
            </div>
          )}

          <div className="mx-auto flex w-full max-w-[min(100%,calc(100dvh-210px))] gap-2 sm:gap-3">
            <EvalBar
              evaluation={barEval}
              orientation={ws.orientation}
              pending={Boolean(ws.exploration) && probeResult?.status !== "completed"}
            />
            <div className="min-w-0 flex-1">
              <ChessBoard
                id="workspace"
                fen={deco.fen}
                orientation={ws.orientation}
                theme={me.data?.board_theme}
                arrows={deco.arrows}
                squareStyles={deco.squareStyles}
                caption={deco.caption}
                onMove={(move) =>
                  ws.explore(ws.exploration?.fromPly ?? shownPly, ws.exploration?.baseFen ?? deco.fen, move)
                }
              />
            </div>
          </div>
          <div className="mx-auto w-full max-w-[min(100%,calc(100dvh-210px))]">
            {/* Below 640 px the replay controls hold the bottom edge, where the tab bar is elsewhere (SCREEN_MAP §2). */}
            <div className="max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-20 max-sm:border-t max-sm:border-hairline max-sm:bg-canvas max-sm:px-3 max-sm:pt-2 max-sm:pb-[max(0.5rem,env(safe-area-inset-bottom))]">
              <BoardControls flipOnPhone={false} />
            </div>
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
            {report.data ? (
              <EvalGraph
                positions={report.data.positions}
                moves={report.data.moves}
                sans={sans}
                initialFen={gameData.initial_fen}
                ply={ply}
                onSeek={ws.goTo}
              />
            ) : report.isPending && completed ? (
              <Skeleton className="h-[148px]" />
            ) : (
              <div className="grid h-[148px] place-items-center rounded-md bg-raised text-body-ui text-muted">
                {active ? t("workspace.graphPending") : t("workspace.graphEmpty")}
              </div>
            )}
            {report.isError && <p className="mt-2 text-body-ui text-q-ink-blunder">{errorText(report.error)}</p>}
          </section>

          {report.data?.summary && (
            <SummaryStrip
              summary={report.data.summary}
              white={gameData.white}
              black={gameData.black}
              userColor={gameData.user_color}
              moves={moves}
              initialFen={gameData.initial_fen}
              onSeek={ws.goTo}
            />
          )}
        </div>

        {/* Side column */}
        <div className="flex min-w-0 flex-col gap-4">
          {runs.isError ? (
            <ErrorState error={runs.error} title={t("workspace.analysesError")} onRetry={() => void runs.refetch()} />
          ) : runs.isPending ? (
            <Skeleton className="h-24" />
          ) : (
            <AnalysisLauncher gameId={gameId} active={active} completed={completed} latest={latest} />
          )}

          {currentMove && !ws.exploration && (
            <MomentPanel
              move={currentMove}
              before={positions.get(ply - 1)}
              after={positions.get(ply)}
              initialFen={gameData.initial_fen}
            />
          )}

          {currentMove && !ws.exploration && completed && isExplainable(currentMove) && (
            <CoachCard key={completed.id} runId={completed.id} ply={ply} />
          )}

          <section className="panel p-3" aria-labelledby="moves-heading">
            <h2 id="moves-heading" className="mb-2 px-1 text-title-sm">
              {t("workspace.moves")}
            </h2>
            <MoveList
              moves={gameData.moves}
              initialFen={gameData.initial_fen}
              analysis={moves}
              ply={ply}
              onSelect={ws.goTo}
              result={gameData.result}
            />
          </section>

          <EnginePanel
            fen={deco.fen}
            engine={ws.exploration ? undefined : report.data?.engine}
            lines={
              ws.exploration
                ? probeResult?.status === "completed"
                  ? probeResult.lines
                  : null
                : (shownPosition?.lines ?? null)
            }
            terminal={
              ws.exploration
                ? probeResult?.status === "completed"
                  ? probeResult.terminal
                  : null
                : shownPosition?.terminal
            }
            probe={ws.exploration ? { result: probeResult, loading: probe.isPending } : undefined}
            probeError={ws.exploration && probe.isError ? errorText(probe.error) : null}
            emptyHint={report.data ? t("workspace.noLines") : t("workspace.noAnalysisHint")}
          />
          <p className="px-1 text-caption text-muted">{t("workspace.shortcuts")}</p>
        </div>
      </div>
    </Container>
  );
}
