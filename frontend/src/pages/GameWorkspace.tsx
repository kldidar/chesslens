import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Clapperboard, Compass, Share2, Undo2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { SidePicker } from "../components/analysis/SidePicker";
import { SharePanel } from "../components/sharing/SharePanel";
import { AnalysisLauncher } from "../components/analysis/AnalysisLauncher";
import { boardDecorations } from "../components/analysis/decorations";
import { CoachCard } from "../components/analysis/CoachCard";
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
import { errorMessage } from "../lib/api";
import { moveNumberLabel } from "../lib/chess";
import { finalStatusLabel, formatPgnDate } from "../lib/format";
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

  const exploreFen = explorationFen(ws.exploration);
  const probe = useProbe(exploreFen);
  const probeResult = probe.data;
  const probeBest = probeResult?.status === "completed" ? (probeResult.lines[0]?.moves_uci[0] ?? null) : null;

  if (game.isPending) return <PageLoader label="Loading game…" />;
  if (game.isError || !gameData) {
    return (
      <div className="mx-auto max-w-xl p-8">
        <ErrorState error={game.error} title="This game could not be opened" onRetry={() => void game.refetch()} />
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
  });
  const shownPly = ws.view === "compare" && !ws.exploration && moves.get(ply) ? ply - 1 : ply;
  const shownPosition = positions.get(shownPly);
  const currentMove = ply > 0 ? moves.get(ply) : undefined;
  const sans = gameData.moves.map((m) => m.san);

  let barEval = shownPosition?.eval ?? null;
  if (ws.exploration) barEval = probeResult?.status === "completed" ? probeResult.eval : null;

  const date = formatPgnDate(gameData.date);
  const subtitle = [
    gameData.event && gameData.event !== "?" ? gameData.event : null,
    date,
    gameData.opening || gameData.eco || null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <Link
            to="/dashboard"
            className="mb-2 inline-flex items-center gap-1.5 text-sm text-fog-400 hover:text-fog-100"
          >
            <ArrowLeft size={14} aria-hidden /> All games
          </Link>
          <h1 className="font-display text-2xl leading-tight sm:text-3xl">
            {gameData.white} <span className="text-fog-500">vs</span> {gameData.black}
          </h1>
          {subtitle && <p className="mt-1 truncate text-sm text-fog-400">{subtitle}</p>}
          <SidePicker gameId={gameId} value={gameData.user_color} white={gameData.white} black={gameData.black} />
        </div>
        <div className="flex flex-wrap items-end gap-3 sm:gap-5">
          {completed && (
            <button
              type="button"
              onClick={() => setSharing((open) => !open)}
              aria-expanded={sharing}
              aria-controls="share-panel"
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 text-sm font-medium text-fog-100 transition-colors hover:border-white/15 hover:bg-white/[0.08]"
            >
              <Share2 size={16} aria-hidden /> Share
            </button>
          )}
          {completed && (
            <Link
              to={`/games/${gameId}/video`}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 text-sm font-medium text-fog-100 transition-colors hover:border-white/15 hover:bg-white/[0.08]"
            >
              <Clapperboard size={16} aria-hidden /> Create video
            </Link>
          )}
          <div className="text-right">
            <p className="font-mono text-2xl">{gameData.result}</p>
            <p className="text-xs text-fog-500">{finalStatusLabel(gameData.final_status)}</p>
          </div>
        </div>
      </div>

      {sharing && completed && <SharePanel gameId={gameId} runId={completed.id} onClose={() => setSharing(false)} />}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
        {/* Board column */}
        <div className="flex min-w-0 flex-col gap-4">
          {ws.exploration && (
            <div className="card flex flex-wrap items-center gap-3 border-lens-400/30 p-3 text-sm" role="status">
              <Compass size={16} className="text-lens-400" aria-hidden />
              <span className="text-fog-300">
                Exploring from{" "}
                {ws.exploration.fromPly === 0
                  ? "the start"
                  : `${moveNumberLabel(ws.exploration.fromPly, gameData.initial_fen)} ${sans[ws.exploration.fromPly - 1]}`}
                :
              </span>
              <span className="font-mono text-fog-100">{ws.exploration.moves.map((m) => m.san).join(" ")}</span>
              <div className="ml-auto flex gap-1">
                <button
                  type="button"
                  onClick={ws.undoExplore}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-fog-300 hover:bg-white/[0.06]"
                >
                  <Undo2 size={14} aria-hidden /> Undo
                </button>
                <button
                  type="button"
                  onClick={ws.exitExploration}
                  className="rounded-lg px-2 py-1 text-lens-300 hover:bg-white/[0.06]"
                >
                  Back to game (Esc)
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
            <BoardControls />
            <label className="mt-2 flex items-center gap-2 text-xs text-fog-400">
              <input
                type="checkbox"
                checked={ws.showBestArrow}
                onChange={(e) => ws.setShowBestArrow(e.target.checked)}
                className="accent-lens-400"
              />
              Show engine best move on the board
            </label>
          </div>

          <section className="card p-3" aria-labelledby="graph-heading">
            <h2 id="graph-heading" className="eyebrow mb-2 px-1">
              Evaluation · White's winning chances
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
              <div className="grid h-[148px] place-items-center rounded-xl bg-ink-700/50 text-sm text-fog-500">
                {active
                  ? "The graph appears when the analysis finishes."
                  : "Analyse the game to draw its evaluation graph."}
              </div>
            )}
            {report.isError && <p className="mt-2 text-sm text-q-blunder">{errorMessage(report.error)}</p>}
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
            <ErrorState error={runs.error} title="Could not load analyses" onRetry={() => void runs.refetch()} />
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

          <section className="card p-3" aria-labelledby="moves-heading">
            <h2 id="moves-heading" className="eyebrow mb-2 px-1">
              Moves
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
            probeError={ws.exploration && probe.isError ? errorMessage(probe.error) : null}
            emptyHint={
              report.data
                ? "No engine lines for this position."
                : "Analyse the game to see engine lines — or move a piece on the board to explore any position with Stockfish."
            }
          />
          <p className="px-1 text-xs text-fog-500">
            Shortcuts: ← → move · Home/End · Space play · F flip · drag a piece to explore · Esc returns to the game
          </p>
        </div>
      </div>
    </div>
  );
}
