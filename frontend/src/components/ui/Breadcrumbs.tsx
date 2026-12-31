import { ChevronRight } from "lucide-react";
import { Link } from "react-router";
import { useI18n } from "../../i18n/context";
import { cn } from "../../lib/format";

export interface Crumb {
  label: string;
  /** The page's own crumb has no link. */
  to?: string;
}

/**
 * Where a page sits below a section, for pages one or two levels deep (a game, its video). The last crumb is
 * the current page; long labels are cut with an ellipsis and keep their full text as a tooltip. Used from
 * 640 px; below it the studio bar's back button does the job (SCREEN_MAP §2).
 */
export function Breadcrumbs({ items, className }: { items: Crumb[]; className?: string }) {
  const { t } = useI18n();
  return (
    <nav aria-label={t("nav.breadcrumb")} className={cn("min-w-0", className)}>
      <ol className="flex min-w-0 items-center gap-1 text-body-ui">
        {items.map((item, i) => {
          const last = i === items.length - 1;
          return (
            <li key={`${i}-${item.label}`} className={cn("flex items-center gap-1", last ? "min-w-0" : "shrink-0")}>
              {i > 0 && <ChevronRight size={14} aria-hidden className="shrink-0 text-muted" />}
              {item.to && !last ? (
                <Link to={item.to} className="rounded-sm text-secondary hover:text-primary hover:underline">
                  {item.label}
                </Link>
              ) : (
                <span aria-current={last ? "page" : undefined} title={item.label} className="truncate text-muted">
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
