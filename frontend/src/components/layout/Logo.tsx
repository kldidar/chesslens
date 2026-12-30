import { Link } from "react-router";
import { useI18n } from "../../i18n/context";
import { cn } from "../../lib/format";
import { markFor, rectsPath } from "../../lib/mark";

/**
 * The mark (DESIGN_DIRECTION §11, draft B): the lens reticle around one studied square. The brackets take
 * the primary ink and the square the accent ink, so the mark follows the theme. Below 40 px it uses the
 * drawing hinted to whole pixels.
 */
export function LogoMark({ size = 24, className }: { size?: number; className?: string }) {
  const mark = markFor(size);
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${mark.grid} ${mark.grid}`}
      className={cn("shrink-0", className)}
      aria-hidden
    >
      <path d={rectsPath(mark.brackets)} className="fill-primary" />
      <path d={rectsPath([mark.square])} className="fill-accent-ink" />
    </svg>
  );
}

/**
 * The mark and the wordmark: "ChessLens" in Geologica at weight 620, tracked −0.015 em. `collapse` shows only
 * the mark below the `sm` breakpoint, for a header that is full on a narrow phone; the link keeps its name.
 */
export function Logo({
  to = "/",
  collapse = false,
  className,
}: {
  to?: string;
  collapse?: boolean;
  className?: string;
}) {
  const { t } = useI18n();
  return (
    <Link to={to} className={cn("inline-flex items-center gap-2.5 rounded-md", className)} aria-label={t("app.home")}>
      <LogoMark />
      <span className={cn("text-wordmark text-primary", collapse && "hidden sm:inline")}>ChessLens</span>
    </Link>
  );
}
