import { AlertTriangle, RotateCcw } from "lucide-react";
import type { ReactNode } from "react";
import { useI18n } from "../../i18n/context";
import { cn } from "../../lib/format";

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
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.2" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function PageLoader({ label }: { label?: string }) {
  const { t } = useI18n();
  return (
    <div className="flex min-h-[40vh] items-center justify-center gap-3 text-fog-300" role="status">
      <Spinner />
      <span>{label ?? t("common.loading")}</span>
    </div>
  );
}

export function ErrorState({
  error,
  title,
  onRetry,
  className,
}: {
  error: unknown;
  title?: string;
  onRetry?: () => void;
  className?: string;
}) {
  const { t, errorText } = useI18n();
  return (
    <div role="alert" className={cn("card flex flex-col items-start gap-3 p-6", className)}>
      <div className="flex items-center gap-2 text-q-blunder">
        <AlertTriangle size={18} aria-hidden />
        <h2 className="font-semibold">{title ?? t("common.somethingWrong")}</h2>
      </div>
      <p className="text-sm text-fog-300">{errorText(error)}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm text-fog-100 hover:bg-white/5"
        >
          <RotateCcw size={14} aria-hidden /> {t("common.tryAgain")}
        </button>
      )}
    </div>
  );
}

export function InlineError({ children, id }: { children: ReactNode; id?: string }) {
  if (!children) return null;
  return (
    <p id={id} role="alert" className="mt-1.5 text-sm text-q-blunder">
      {children}
    </p>
  );
}

export function EmptyState({
  icon,
  title,
  children,
  action,
}: {
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="card flex flex-col items-center gap-4 px-6 py-14 text-center">
      {icon && <div className="grid h-14 w-14 place-items-center rounded-2xl bg-lens-400/10 text-lens-300">{icon}</div>}
      <div className="max-w-md">
        <h2 className="font-display text-2xl">{title}</h2>
        {children && <div className="mt-2 text-fog-300">{children}</div>}
      </div>
      {action}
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
      className="h-2 w-full overflow-hidden rounded-full bg-white/[0.06]"
    >
      <div
        className="h-full rounded-full bg-gradient-to-r from-lens-500 to-lens-300 transition-[width] duration-500 ease-out"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-white/[0.05]", className)} aria-hidden />;
}
