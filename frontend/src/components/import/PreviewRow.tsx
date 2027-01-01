import { AlertTriangle, Library, XCircle } from "lucide-react";
import { Link } from "react-router";
import { useI18n } from "../../i18n/context";
import { enumLabel } from "../../i18n/labels";
import type { PreviewGame } from "../../lib/types";
import { Badge } from "../ui/Badge";

/** One game of the import preview: what it is, what is wrong with it, and whether to keep it. */
export function PreviewRow({ game, checked, onToggle }: { game: PreviewGame; checked: boolean; onToggle: () => void }) {
  const { t, fmt } = useI18n();
  const errors = game.issues.filter((i) => i.severity === "error");
  const warnings = game.issues.filter((i) => i.severity === "warning");
  const id = `game-${game.index}`;
  const hasIssues = errors.length + warnings.length > 0;
  return (
    <li className="flex items-start gap-2.5 px-4 py-3">
      <input
        id={id}
        type="checkbox"
        // The scroll margin keeps a focused checkbox clear of the import bar stuck to the bottom edge.
        className="mt-0.5 size-4 shrink-0 scroll-mb-48 cursor-pointer disabled:cursor-not-allowed"
        checked={checked}
        disabled={!game.is_valid}
        onChange={onToggle}
        aria-describedby={hasIssues ? `${id}-meta ${id}-issues` : `${id}-meta`}
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          <label htmlFor={id} className="min-w-0 cursor-pointer font-medium wrap-anywhere">
            {game.white}
            {game.white_elo ? <span className="text-muted"> {game.white_elo}</span> : null}
            <span className="text-muted"> {t("common.versus")} </span>
            {game.black}
            {game.black_elo ? <span className="text-muted"> {game.black_elo}</span> : null}
            <span className="ml-2 font-mono text-body-ui text-secondary">{game.result}</span>
          </label>
          {game.in_library ? (
            <Badge tone="accent">
              <Library size={12} aria-hidden /> {t("import.inLibrary")}
            </Badge>
          ) : (
            !game.is_valid && <Badge tone="critical">{t("import.invalid")}</Badge>
          )}
        </div>
        <p id={`${id}-meta`} className="mt-0.5 text-body-ui wrap-anywhere text-muted">
          {[
            game.event && game.event !== "?" ? game.event : null,
            fmt.pgnDate(game.date),
            game.opening || game.eco || null,
            t("import.plies", { count: game.ply_count }),
            enumLabel("final", game.final_status, t),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {game.preview_san.length > 0 && (
          <p className="mt-1 truncate font-mono text-caption text-muted">
            {game.preview_san.join(" ")}
            {game.ply_count > game.preview_san.length ? " …" : ""}
          </p>
        )}
        {game.in_library && (
          <p className="mt-1 text-body-ui text-secondary">
            {t("import.inLibraryNote")}{" "}
            <Link to={`/games/${game.in_library}`} className="font-medium text-accent-ink hover:underline">
              {t("import.openSaved")}
            </Link>
          </p>
        )}
        {hasIssues && (
          <ul id={`${id}-issues`} className="mt-1.5 space-y-1 text-body-ui">
            {errors.map((issue, i) => (
              <li key={`e${i}`} className="flex gap-1.5 text-q-ink-blunder">
                <XCircle size={15} className="mt-0.5 shrink-0" aria-hidden />
                <span className="min-w-0 wrap-anywhere">{issue.message}</span>
              </li>
            ))}
            {warnings.map((issue, i) => (
              <li key={`w${i}`} className="flex gap-1.5 text-q-ink-inaccuracy">
                <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden />
                <span className="min-w-0 wrap-anywhere">{issue.message}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}
