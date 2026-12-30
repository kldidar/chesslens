import { AlertCircle, AlertTriangle, CircleCheck, Info, OctagonAlert, RotateCcw } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useI18n } from "../../i18n/context";
import { cn } from "../../lib/format";

/**
 * Loading, empty, error and status feedback (docs/design/DESIGN_SYSTEM.md §8). Nothing here pretends to
 * measure work it does not measure: the spinner says "busy", and only ProgressBar shows a fraction, fed by
 * real numbers from the server.
 */

export function Spinner({ size = 20, className }: { size?: number; className?: string }) {
  return (
    <svg
      role="presentation"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={cn("animate-spin text-current", className)}
      fill="none"
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.5" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

/**
 * A page that is loading. With `delayMs` the spinner appears only if the wait lasts, so a fast load does not
 * flash it; the space it holds is there from the start, so the frame around it does not move.
 */
export function PageLoader({ label, delayMs = 0 }: { label?: string; delayMs?: number }) {
  const { t } = useI18n();
  const [shown, setShown] = useState(delayMs === 0);
  useEffect(() => {
    if (delayMs === 0) return;
    const id = window.setTimeout(() => setShown(true), delayMs);
    return () => window.clearTimeout(id);
  }, [delayMs]);
  return (
    <div className="flex min-h-[40vh] items-center justify-center gap-3 text-secondary" role="status">
      {shown && (
        <>
          <Spinner />
          <span>{label ?? t("common.loading")}</span>
        </>
      )}
    </div>
  );
}

export function ErrorState({
  error,
  title,
  onRetry,
  className,
  level = 2,
  live = true,
}: {
  error: unknown;
  title?: string;
  onRetry?: () => void;
  className?: string;
  /** The heading level, so the state fits the outline of the page it is on. */
  level?: 2 | 3;
  /** Announce it as an alert when it appears (off for a specimen that is there from the start). */
  live?: boolean;
}) {
  const { t, errorText } = useI18n();
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <div role={live ? "alert" : undefined} className={cn("panel flex flex-col items-start gap-2 p-5", className)}>
      <div className="flex items-center gap-2">
        <AlertTriangle size={18} aria-hidden className="text-q-ink-blunder" />
        <Heading className="text-title-sm">{title ?? t("common.somethingWrong")}</Heading>
      </div>
      <p className="text-secondary">{errorText(error)}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="-ml-2 mt-1 inline-flex h-8 items-center gap-2 rounded-md px-2 text-label font-medium text-primary hover:bg-raised"
        >
          <RotateCcw size={14} aria-hidden /> {t("common.tryAgain")}
        </button>
      )}
    </div>
  );
}

/** A field's error: an icon and text, so colour is never the only signal. */
export function InlineError({ children, id }: { children: ReactNode; id?: string }) {
  if (!children) return null;
  return (
    <p id={id} role="alert" className="mt-1.5 flex items-start gap-1.5 text-label text-q-ink-blunder">
      <AlertCircle size={14} aria-hidden className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

export function EmptyState({
  icon,
  title,
  children,
  action,
  level = 2,
}: {
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  level?: 2 | 3;
}) {
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <div className="flex flex-col items-center gap-3 rounded-md border border-dashed border-control px-6 py-12 text-center">
      {icon && <div className="text-muted [&_svg]:size-6">{icon}</div>}
      <Heading className="text-title">{title}</Heading>
      {children && <div className="max-w-reading text-body text-secondary">{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export type NoticeTone = "info" | "success" | "warning" | "critical";

const NOTICE: Record<NoticeTone, { icon: typeof Info; border: string; ink: string }> = {
  info: { icon: Info, border: "border-control", ink: "text-secondary" },
  success: { icon: CircleCheck, border: "border-accent-ink", ink: "text-accent-ink" },
  warning: { icon: AlertTriangle, border: "border-warning", ink: "text-q-ink-mistake" },
  critical: { icon: OctagonAlert, border: "border-critical", ink: "text-q-ink-blunder" },
};

/**
 * A message about the state of something: a service, a job, a setting. The icon and the words carry the
 * meaning; the coloured border only repeats it. `live` makes a screen reader announce it when it appears.
 */
export function Notice({
  tone = "info",
  title,
  children,
  action,
  live = false,
  className,
}: {
  tone?: NoticeTone;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  live?: boolean;
  className?: string;
}) {
  const { icon: Icon, border, ink } = NOTICE[tone];
  return (
    <div
      role={live ? (tone === "critical" ? "alert" : "status") : undefined}
      className={cn("flex items-start gap-3 rounded-md border bg-surface px-4 py-3", border, className)}
    >
      <Icon size={18} aria-hidden className={cn("mt-px shrink-0", ink)} />
      <div className="min-w-0 flex-1">
        {title && <p className="font-medium text-primary">{title}</p>}
        {children && <div className="text-secondary">{children}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/** Determinate progress bar. Only ever fed real progress numbers from the server. */
export function ProgressBar({ value, label }: { value: number; label: string }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className="h-1.5 w-full overflow-hidden rounded-sm bg-sunken ring-1 ring-hairline ring-inset"
    >
      <div
        className="h-full bg-accent-ink transition-[width] duration-(--duration-base) ease-out"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/**
 * Where content will appear. Static on purpose: a pulsing block would be motion that measures nothing.
 * Pair it with a status message for screen readers.
 */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("rounded-sm bg-hairline/70", className)} aria-hidden />;
}
