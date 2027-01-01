import { ChevronLeft, ChevronRight, ListFilter, Search, Upload } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import { useSearchParams } from "react-router";
import { GamesTable } from "../components/library/GamesTable";
import { Button, ButtonLink, IconButton } from "../components/ui/Button";
import { EmptyState, ErrorState, InlineError, Skeleton } from "../components/ui/Feedback";
import { Container, PageHeader } from "../components/ui/Layout";
import { useI18n } from "../i18n/context";
import { ApiError } from "../lib/api";
import { useGames } from "../lib/queries";

/** The server's default page size (ADR-0012). */
const PAGE_SIZE = 20;
const RESULTS = ["1-0", "0-1", "1/2-1/2", "*"] as const;
/** How long the typing pauses before the search runs. */
const SEARCH_DELAY_MS = 250;

/**
 * The library. The search, the filters and the page live in the address, so Back returns to the same list and a
 * reload keeps it.
 */
export default function Dashboard() {
  const { t, fmt } = useI18n();
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const result = params.get("result") ?? "";
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const page = Math.max(1, Math.floor(Number(params.get("page"))) || 1);
  const [text, setText] = useState(q);
  // The field follows the address when something else changed it, such as the "Games" link in the bar.
  const [lastQ, setLastQ] = useState(q);
  const [sentQ, setSentQ] = useState(q);
  if (q !== lastQ) {
    setLastQ(q);
    if (q !== sentQ) {
      setSentQ(q);
      setText(q);
    }
  }
  const [showFilters, setShowFilters] = useState(false);

  const backwards = from !== "" && to !== "" && from > to;
  const games = useGames({ q, result, from, to, page }, !backwards);
  const total = games.data?.count ?? 0;
  const filterCount = [result, from, to].filter(Boolean).length;
  const narrowed = q !== "" || filterCount > 0;
  const pageGone = page > 1 && games.error instanceof ApiError && games.error.status === 404;

  /** Changes part of the address; anything but the page itself starts again from the first page. */
  function change(next: Record<string, string>) {
    setParams(
      (prev) => {
        const merged = new URLSearchParams(prev);
        merged.delete("page");
        for (const [key, value] of Object.entries(next)) {
          if (value) merged.set(key, value);
          else merged.delete(key);
        }
        return merged;
      },
      { replace: true },
    );
  }

  // Effect events, because a change made while the search waits (a filter) must not be undone by an old address.
  const search = useEffectEvent(() => {
    const next = text.trim();
    if (next === q) return;
    setSentQ(next);
    change({ q: next });
  });
  useEffect(() => {
    const id = window.setTimeout(() => search(), SEARCH_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [text]);

  // The last game of the last page was deleted, or the address is old.
  const previousPage = useEffectEvent(() => change({ page: page > 2 ? String(page - 1) : "" }));
  useEffect(() => {
    if (pageGone) previousPage();
  }, [pageGone, page]);

  function clear() {
    setText("");
    setParams({}, { replace: true });
  }

  const empty = games.isSuccess && total === 0 && !narrowed;
  return (
    <Container className="py-8">
      <PageHeader
        title={t("library.title")}
        count={total > 0 ? fmt.number(total) : undefined}
        actions={
          <ButtonLink
            to="/import"
            variant="primary"
            className="max-sm:hidden" // on a phone the tab bar has it
            icon={<Upload size={16} aria-hidden />}
          >
            {t("library.import")}
          </ButtonLink>
        }
      />

      {!empty && (
        <search className="mt-5 flex flex-wrap items-end gap-3">
          <div className="relative min-w-0 flex-1 sm:min-w-64">
            <Search
              size={16}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
              aria-hidden
            />
            <input
              type="search"
              aria-label={t("library.search")}
              className="input pl-9"
              placeholder={t("library.searchPlaceholder")}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </div>
          <Button
            className="sm:hidden"
            icon={<ListFilter size={16} aria-hidden />}
            aria-expanded={showFilters}
            aria-controls="library-filters"
            onClick={() => setShowFilters((shown) => !shown)}
          >
            {filterCount > 0 ? t("library.filtersCount", { count: filterCount }) : t("library.filters")}
          </Button>
          <div
            id="library-filters"
            className={
              showFilters
                ? "grid grid-cols-2 gap-3 max-sm:w-full sm:flex"
                : "grid grid-cols-2 gap-3 max-sm:hidden sm:flex"
            }
          >
            <label className="flex flex-col gap-1 text-caption text-secondary max-sm:col-span-2">
              {t("library.col.result")}
              <select
                className="input appearance-auto pr-2"
                value={result}
                onChange={(e) => change({ result: e.target.value })}
              >
                <option value="">{t("library.anyResult")}</option>
                {RESULTS.map((value) => (
                  <option key={value} value={value}>
                    {t(`library.result.${value}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 flex-col gap-1 text-caption text-secondary">
              {t("library.from")}
              <input type="date" className="input" value={from} onChange={(e) => change({ from: e.target.value })} />
            </label>
            <label className="flex min-w-0 flex-col gap-1 text-caption text-secondary">
              {t("library.to")}
              <input
                type="date"
                className="input"
                value={to}
                aria-invalid={backwards ? true : undefined}
                aria-describedby={backwards ? "library-range-error" : undefined}
                onChange={(e) => change({ to: e.target.value })}
              />
            </label>
          </div>
        </search>
      )}
      {backwards && <InlineError id="library-range-error">{t("library.rangeError")}</InlineError>}

      <div className="mt-5">
        {backwards ? null : games.isPending || pageGone ? (
          <div className="space-y-px" role="status" aria-label={t("common.loading")}>
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-16" />
            ))}
          </div>
        ) : games.isError ? (
          <ErrorState error={games.error} title={t("library.loadError")} onRetry={() => void games.refetch()} />
        ) : empty ? (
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
          <EmptyState title={t("library.noMatch")} action={<Button onClick={clear}>{t("library.clear")}</Button>}>
            {(from || to) && t("library.noMatchDates")}
          </EmptyState>
        ) : (
          <>
            <GamesTable games={games.data.results} />
            <nav className="mt-4 flex items-center gap-2" aria-label={t("library.pagination")}>
              <p className="mr-auto text-label text-muted" aria-live="polite">
                {t("library.range", {
                  first: fmt.number((page - 1) * PAGE_SIZE + 1),
                  last: fmt.number((page - 1) * PAGE_SIZE + games.data.results.length),
                  total: fmt.number(total),
                })}
              </p>
              {total > PAGE_SIZE && (
                <>
                  <IconButton
                    label={t("library.previous")}
                    icon={<ChevronLeft size={18} aria-hidden />}
                    disabled={page === 1}
                    onClick={() => change({ page: page > 2 ? String(page - 1) : "" })}
                  />
                  <IconButton
                    label={t("library.next")}
                    icon={<ChevronRight size={18} aria-hidden />}
                    disabled={!games.data.next}
                    onClick={() => change({ page: String(page + 1) })}
                  />
                </>
              )}
            </nav>
          </>
        )}
      </div>
    </Container>
  );
}
