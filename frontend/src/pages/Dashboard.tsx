import { ChevronLeft, ChevronRight, Search, Trash2, Upload } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { Link } from "react-router";
import { Badge } from "../components/ui/Badge";
import { ButtonLink } from "../components/ui/Button";
import { EmptyState, ErrorState, Skeleton } from "../components/ui/Feedback";
import { Container } from "../components/ui/Layout";
import { useI18n } from "../i18n/context";
import { useDeleteGame, useGames } from "../lib/queries";
import { notify } from "../state/notifications";
import type { GameSummary } from "../lib/types";

function AnalysisBadge({ game }: { game: GameSummary }) {
  const { t, fmt } = useI18n();
  const run = game.latest_analysis;
  if (!run) return <Badge>{t("library.notAnalysed")}</Badge>;
  if (run.status === "completed") {
    const side = game.user_color;
    const acc = side ? run.summary?.[side].accuracy : null;
    return (
      <Badge>
        {acc !== null && acc !== undefined
          ? t("library.analysedAccuracy", { accuracy: fmt.percent(acc) })
          : t("library.analysed")}
      </Badge>
    );
  }
  if (run.status === "running" || run.status === "queued") {
    return (
      <Badge tone="accent">
        {run.status === "queued"
          ? t("library.queued")
          : t("library.analysing", { percent: fmt.percent(run.progress * 100, 0) })}
      </Badge>
    );
  }
  return <Badge tone={run.status === "failed" ? "critical" : "neutral"}>{t(`job.${run.status}`)}</Badge>;
}

function GameRow({ game }: { game: GameSummary }) {
  const { t, fmt, errorText } = useI18n();
  const del = useDeleteGame();
  const date = fmt.pgnDate(game.date);
  const players = { white: game.white, black: game.black };
  return (
    <li className="group relative">
      <Link
        to={`/games/${game.id}`}
        className="panel flex flex-col gap-3 p-4 transition-colors hover:border-control hover:bg-raised sm:flex-row sm:items-center"
      >
        {/* On a phone the delete button sits at the top right, so the text keeps clear of it. */}
        <div className="min-w-0 flex-1 pr-10 sm:pr-0">
          <p className="truncate font-medium">
            <span className={game.user_color === "white" ? "text-accent-ink" : undefined}>{game.white}</span>
            {game.white_elo ? <span className="text-muted"> {game.white_elo}</span> : null}
            <span className="text-muted"> {t("common.versus")} </span>
            <span className={game.user_color === "black" ? "text-accent-ink" : undefined}>{game.black}</span>
            {game.black_elo ? <span className="text-muted"> {game.black_elo}</span> : null}
          </p>
          <p className="mt-0.5 truncate text-body-ui text-muted">
            {[
              game.event && game.event !== "?" ? game.event : null,
              date,
              game.opening || game.eco || null,
              t("library.moves", { count: Math.ceil(game.ply_count / 2) }),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="flex items-center gap-3 sm:pr-10">
          <span className="font-mono text-body-ui">{game.result}</span>
          <AnalysisBadge game={game} />
          <span className="hidden text-caption text-muted md:inline">{fmt.relative(game.created_at)}</span>
        </div>
      </Link>
      <button
        type="button"
        aria-label={t("library.deleteGame", players)}
        title={t("library.delete")}
        disabled={del.isPending}
        onClick={() => {
          if (window.confirm(t("library.deleteConfirm", players)))
            // The row leaves the list, so a notice confirms it (and is read out where focus was lost).
            del.mutate(game.id, { onSuccess: () => notify("success", t("library.deleted", players)) });
        }}
        className="absolute top-4 right-3 grid h-8 w-8 place-items-center rounded-md text-muted opacity-60 transition hover:bg-critical/10 hover:text-q-ink-blunder group-hover:opacity-100 focus-visible:opacity-100 sm:top-1/2 sm:-translate-y-1/2"
      >
        <Trash2 size={15} aria-hidden />
      </button>
      {del.isError && <p className="mt-1 text-body-ui text-q-ink-blunder">{errorText(del.error)}</p>}
    </li>
  );
}

export default function Dashboard() {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const deferred = useDeferredValue(query);
  const games = useGames(deferred, page);
  const total = games.data?.count ?? 0;

  return (
    <Container className="py-8">
      <div className="max-w-5xl">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-page-title">{t("library.title")}</h1>
          </div>
          <ButtonLink to="/import" variant="primary" icon={<Upload size={16} aria-hidden />}>
            {t("library.import")}
          </ButtonLink>
        </div>

        <div className="relative mb-5">
          <Search
            size={16}
            className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
            aria-hidden
          />
          <label htmlFor="game-search" className="sr-only">
            {t("library.search")}
          </label>
          <input
            id="game-search"
            type="search"
            className="input pl-10"
            placeholder={t("library.searchPlaceholder")}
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
              <Skeleton key={i} className="h-[76px] rounded-lg" />
            ))}
          </div>
        ) : games.isError ? (
          <ErrorState error={games.error} title={t("library.loadError")} onRetry={() => void games.refetch()} />
        ) : total === 0 && !deferred ? (
          <EmptyState
            icon={<Upload size={24} aria-hidden />}
            title={t("library.empty.title")}
            action={
              <ButtonLink to="/import" variant="primary">
                {t("library.empty.action")}
              </ButtonLink>
            }
          >
            {t("library.empty.body")}
          </EmptyState>
        ) : total === 0 ? (
          <p className="py-10 text-center text-muted">{t("library.noMatch", { query: deferred })}</p>
        ) : (
          <>
            <ul className="space-y-3" aria-label={t("library.list")}>
              {games.data.results.map((g) => (
                <GameRow key={g.id} game={g} />
              ))}
            </ul>
            {(games.data.next || games.data.previous) && (
              <nav className="mt-6 flex items-center justify-center gap-3" aria-label={t("library.pagination")}>
                <button
                  type="button"
                  className="grid h-9 w-9 place-items-center rounded-md text-secondary hover:bg-raised disabled:opacity-30"
                  disabled={!games.data.previous}
                  onClick={() => setPage((p) => p - 1)}
                  aria-label={t("library.previous")}
                >
                  <ChevronLeft size={18} aria-hidden />
                </button>
                <span className="text-body-ui text-muted">
                  {t("library.page", { page, pages: Math.max(1, Math.ceil(total / 20)) })}
                </span>
                <button
                  type="button"
                  className="grid h-9 w-9 place-items-center rounded-md text-secondary hover:bg-raised disabled:opacity-30"
                  disabled={!games.data.next}
                  onClick={() => setPage((p) => p + 1)}
                  aria-label={t("library.next")}
                >
                  <ChevronRight size={18} aria-hidden />
                </button>
              </nav>
            )}
          </>
        )}
      </div>
    </Container>
  );
}
