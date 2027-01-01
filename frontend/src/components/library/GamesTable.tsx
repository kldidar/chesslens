import { Ellipsis, Pencil, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { useI18n } from "../../i18n/context";
import { knownKey } from "../../i18n/labels";
import { ERROR_CLASSES } from "../../lib/classification";
import { cn } from "../../lib/format";
import { useStartAnalysis } from "../../lib/queries";
import type { AnalysisSummary, Classification, GameSummary } from "../../lib/types";
import { notify } from "../../state/notifications";
import { QualityMark } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Menu } from "../ui/Menu";
import { DeleteDialog, RenameDialog } from "./GameDialogs";

type ErrorClass = "blunder" | "mistake" | "inaccuracy";
/** The worst first. */
const MARKS = [...ERROR_CLASSES].reverse() as ErrorClass[];

/** What the analysis found: the user's own errors when their side is known, otherwise both sides' together. */
function Findings({ summary, side }: { summary: AnalysisSummary; side: GameSummary["user_color"] }) {
  const { t } = useI18n();
  const sides = side ? [summary[side]] : [summary.white, summary.black];
  const count = (value: Classification) => sides.reduce((sum, s) => sum + s.counts[value], 0);
  const found = MARKS.filter((value) => count(value) > 0);
  if (found.length === 0) return <span className="text-muted">{t("library.noErrors")}</span>;
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-0.5">
      {found.map((value) => (
        <span key={value} className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <QualityMark value={value} />
          <span>{t(`library.count.${value}`, { count: count(value) })}</span>
        </span>
      ))}
    </span>
  );
}

function Analysis({ game }: { game: GameSummary }) {
  const { t, fmt, errorText } = useI18n();
  const start = useStartAnalysis(game.id);
  const run = game.latest_analysis;
  if (run?.status === "completed" && run.summary) {
    const accuracy = game.user_color ? run.summary[game.user_color].accuracy : null;
    const preset = knownKey(`analysis.preset.${run.preset}`);
    return (
      <>
        <Findings summary={run.summary} side={game.user_color} />
        <p className="mt-0.5 text-muted">
          {[
            accuracy === null ? null : t("library.accuracy", { accuracy: fmt.percent(accuracy, 0) }),
            preset && t(preset),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </>
    );
  }
  if (run?.status === "queued") return <span className="text-accent-ink">{t("library.queued")}</span>;
  if (run?.status === "running")
    return (
      <span className="text-accent-ink">{t("library.analysing", { percent: fmt.percent(run.progress * 100, 0) })}</span>
    );
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className={run?.status === "failed" ? "text-q-ink-blunder" : "text-muted"}>
        {run?.status === "failed" || run?.status === "cancelled" ? t(`job.${run.status}`) : t("library.notAnalysed")}
      </span>
      <Button
        size="sm"
        // Above the link that covers the row.
        className="relative z-10"
        loading={start.isPending}
        aria-label={t("library.analyseGame", { white: game.white, black: game.black })}
        onClick={() => start.mutate({ preset: "standard" }, { onError: (error) => notify("error", errorText(error)) })}
      >
        {t("library.analyse")}
      </Button>
    </div>
  );
}

function Player({ name, elo, black, own }: { name: string; elo: number | null; black?: boolean; own: boolean }) {
  return (
    <span className="flex items-baseline gap-2">
      <span
        aria-hidden
        className={cn("size-2.5 shrink-0 border border-secondary", black ? "bg-transparent" : "bg-primary")}
      />
      <span className={cn("min-w-0 font-medium wrap-anywhere", own && "text-accent-ink")}>
        {name}
        {elo ? <span className="font-normal text-muted"> {elo}</span> : null}
      </span>
    </span>
  );
}

const joined = (parts: (ReactNode | null)[]) => parts.filter(Boolean).join(" · ");

/**
 * The game library (SCREEN_MAP §5). One table for every width: from 1024 px all the columns; below that the event,
 * date and move count fold under the players, and below 640 px everything but the menu does.
 */
export function GamesTable({ games }: { games: GameSummary[] }) {
  const { t, fmt } = useI18n();
  const [dialog, setDialog] = useState<{ kind: "rename" | "delete"; game: GameSummary } | null>(null);
  const close = () => setDialog(null);
  const head = "px-3 py-2 text-left text-label font-medium text-secondary";
  const cell = "px-3 py-3 align-top";

  return (
    <>
      <table className="w-full border-collapse text-body-ui" aria-label={t("library.list")}>
        <thead className="max-sm:sr-only">
          <tr className="border-b border-control">
            <th scope="col" className={cn(head, "max-sm:px-0")}>
              {t("library.col.players")}
            </th>
            <th scope="col" className={cn(head, "max-sm:hidden")}>
              {t("library.col.result")}
            </th>
            <th scope="col" className={cn(head, "max-lg:hidden")}>
              {t("library.col.event")}
            </th>
            <th scope="col" className={cn(head, "max-sm:hidden")}>
              {t("library.col.opening")}
            </th>
            <th scope="col" className={cn(head, "text-right max-lg:hidden")}>
              {t("library.col.moves")}
            </th>
            <th scope="col" className={cn(head, "max-sm:hidden")}>
              {t("library.col.analysis")}
            </th>
            <th scope="col" className={head}>
              <span className="sr-only">{t("library.col.more")}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {games.map((game) => {
            const players = { white: game.white, black: game.black };
            const date = fmt.pgnDate(game.date);
            const opening = [game.eco, game.opening].filter(Boolean).join(" ");
            const moves = Math.ceil(game.ply_count / 2);
            return (
              <tr key={game.id} className="relative border-b border-hairline transition-colors hover:bg-raised">
                <td className={cn(cell, "max-sm:pl-0")}>
                  {/* The link covers the row, so the whole row opens the game. */}
                  <Link
                    to={`/games/${game.id}`}
                    aria-label={joined([game.title, t("common.vs", players)])}
                    className="block after:absolute after:inset-0"
                  >
                    {game.title && <span className="mb-1 block font-semibold wrap-anywhere">{game.title}</span>}
                    <Player name={game.white} elo={game.white_elo} own={game.user_color === "white"} />
                    <Player name={game.black} elo={game.black_elo} own={game.user_color === "black"} black />
                  </Link>
                  <p className="mt-1 wrap-anywhere text-muted sm:hidden">
                    <span className="font-mono text-primary">{game.result}</span> ·{" "}
                    {joined([opening, date, t("library.moves", { count: moves })])}
                  </p>
                  <p className="mt-1 hidden wrap-anywhere text-muted sm:max-lg:block">
                    {joined([game.event, date, t("library.moves", { count: moves })])}
                  </p>
                  <div className="mt-1.5 sm:hidden">
                    <Analysis game={game} />
                  </div>
                </td>
                <td className={cn(cell, "font-mono whitespace-nowrap max-sm:hidden")}>{game.result}</td>
                <td className={cn(cell, "max-lg:hidden")}>
                  <span className="wrap-anywhere">{game.event || t("common.none")}</span>
                  {date && <p className="mt-0.5 text-muted">{date}</p>}
                </td>
                <td className={cn(cell, "wrap-anywhere max-sm:hidden")}>{opening || t("common.none")}</td>
                <td className={cn(cell, "text-right max-lg:hidden")}>{fmt.number(moves)}</td>
                <td className={cn(cell, "max-sm:hidden")}>
                  <Analysis game={game} />
                </td>
                <td className="w-0 py-2 pl-1 align-top">
                  <div className="relative z-10">
                    <Menu
                      label={t("library.moreFor", players)}
                      iconOnly
                      icon={<Ellipsis size={18} aria-hidden />}
                      variant="quiet"
                      items={[
                        {
                          id: "rename",
                          label: t("library.rename"),
                          icon: <Pencil />,
                          onSelect: () => setDialog({ kind: "rename", game }),
                        },
                        {
                          id: "delete",
                          label: t("common.delete"),
                          icon: <Trash2 />,
                          danger: true,
                          onSelect: () => setDialog({ kind: "delete", game }),
                        },
                      ]}
                    />
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {dialog?.kind === "rename" && <RenameDialog game={dialog.game} onClose={close} />}
      {dialog?.kind === "delete" && <DeleteDialog game={dialog.game} onClose={close} />}
    </>
  );
}
