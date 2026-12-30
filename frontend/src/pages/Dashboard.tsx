import { ChevronLeft, ChevronRight, Search, Trash2, Upload } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { Link } from "react-router";
import { Badge } from "../components/ui/Badge";
import { ButtonLink } from "../components/ui/Button";
import { EmptyState, ErrorState, Skeleton } from "../components/ui/Feedback";
import { errorMessage } from "../lib/api";
import { formatPgnDate, formatRelative, JOB_STATUS_LABEL } from "../lib/format";
import { useDeleteGame, useGames } from "../lib/queries";
import type { GameSummary } from "../lib/types";

function AnalysisBadge({ game }: { game: GameSummary }) {
  const run = game.latest_analysis;
  if (!run) return <Badge>Not analysed</Badge>;
  if (run.status === "completed") {
    const side = game.user_color;
    const acc = side ? run.summary?.[side].accuracy : null;
    return (
      <Badge tone="good">Analysed{acc !== null && acc !== undefined ? ` · ${acc.toFixed(1)}% accuracy` : ""}</Badge>
    );
  }
  if (run.status === "running" || run.status === "queued") {
    return (
      <Badge tone="lens">{run.status === "queued" ? "Queued" : `Analysing ${Math.round(run.progress * 100)}%`}</Badge>
    );
  }
  return <Badge tone={run.status === "failed" ? "bad" : "neutral"}>{JOB_STATUS_LABEL[run.status]}</Badge>;
}

function GameRow({ game }: { game: GameSummary }) {
  const del = useDeleteGame();
  const date = formatPgnDate(game.date);
  return (
    <li className="group relative">
      <Link
        to={`/games/${game.id}`}
        className="card flex flex-col gap-3 p-4 transition-colors hover:border-white/15 hover:bg-white/[0.03] sm:flex-row sm:items-center"
      >
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">
            <span className={game.user_color === "white" ? "text-lens-300" : undefined}>{game.white}</span>
            {game.white_elo ? <span className="text-fog-500"> {game.white_elo}</span> : null}
            <span className="text-fog-500"> vs </span>
            <span className={game.user_color === "black" ? "text-lens-300" : undefined}>{game.black}</span>
            {game.black_elo ? <span className="text-fog-500"> {game.black_elo}</span> : null}
          </p>
          <p className="mt-0.5 truncate text-sm text-fog-400">
            {[
              game.event && game.event !== "?" ? game.event : null,
              date,
              game.opening || game.eco || null,
              `${Math.ceil(game.ply_count / 2)} moves`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="flex items-center gap-3 sm:pr-10">
          <span className="font-mono text-sm">{game.result}</span>
          <AnalysisBadge game={game} />
          <span className="hidden text-xs text-fog-500 md:inline">{formatRelative(game.created_at)}</span>
        </div>
      </Link>
      <button
        type="button"
        aria-label={`Delete game ${game.white} vs ${game.black}`}
        title="Delete game"
        disabled={del.isPending}
        onClick={() => {
          if (window.confirm(`Delete ${game.white} vs ${game.black}? Its analysis will be deleted too.`))
            del.mutate(game.id);
        }}
        className="absolute top-4 right-3 grid h-8 w-8 place-items-center rounded-lg text-fog-500 opacity-60 transition hover:bg-q-blunder/10 hover:text-q-blunder group-hover:opacity-100 focus-visible:opacity-100 sm:top-1/2 sm:-translate-y-1/2"
      >
        <Trash2 size={15} aria-hidden />
      </button>
      {del.isError && <p className="mt-1 text-sm text-q-blunder">{errorMessage(del.error)}</p>}
    </li>
  );
}

export default function Dashboard() {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const deferred = useDeferredValue(query);
  const games = useGames(deferred, page);
  const total = games.data?.count ?? 0;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Library</p>
          <h1 className="font-display text-4xl">Your games</h1>
        </div>
        <ButtonLink to="/import" variant="primary" icon={<Upload size={16} aria-hidden />}>
          Import PGN
        </ButtonLink>
      </div>

      <div className="relative mb-5">
        <Search
          size={16}
          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-fog-500"
          aria-hidden
        />
        <label htmlFor="game-search" className="sr-only">
          Search games
        </label>
        <input
          id="game-search"
          type="search"
          className="input pl-10"
          placeholder="Search by player, event or opening"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
        />
      </div>

      {games.isPending ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[76px] rounded-2xl" />
          ))}
        </div>
      ) : games.isError ? (
        <ErrorState error={games.error} title="Could not load your games" onRetry={() => void games.refetch()} />
      ) : total === 0 && !deferred ? (
        <EmptyState
          icon={<Upload size={24} aria-hidden />}
          title="No games yet"
          action={
            <ButtonLink to="/import" variant="primary">
              Import your first game
            </ButtonLink>
          }
        >
          Paste a PGN or upload a file exported from Lichess, Chess.com or any chess program.
        </EmptyState>
      ) : total === 0 ? (
        <p className="py-10 text-center text-fog-400">No games match “{deferred}”.</p>
      ) : (
        <>
          <ul className="space-y-3" aria-label="Games">
            {games.data.results.map((g) => (
              <GameRow key={g.id} game={g} />
            ))}
          </ul>
          {(games.data.next || games.data.previous) && (
            <nav className="mt-6 flex items-center justify-center gap-3" aria-label="Pagination">
              <button
                type="button"
                className="grid h-9 w-9 place-items-center rounded-lg text-fog-300 hover:bg-white/[0.06] disabled:opacity-30"
                disabled={!games.data.previous}
                onClick={() => setPage((p) => p - 1)}
                aria-label="Previous page"
              >
                <ChevronLeft size={18} aria-hidden />
              </button>
              <span className="text-sm text-fog-400 tabular">
                Page {page} of {Math.max(1, Math.ceil(total / 20))}
              </span>
              <button
                type="button"
                className="grid h-9 w-9 place-items-center rounded-lg text-fog-300 hover:bg-white/[0.06] disabled:opacity-30"
                disabled={!games.data.next}
                onClick={() => setPage((p) => p + 1)}
                aria-label="Next page"
              >
                <ChevronRight size={18} aria-hidden />
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
