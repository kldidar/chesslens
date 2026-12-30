import { Link } from "react-router";
import { useI18n } from "../../i18n/context";
import { cn } from "../../lib/format";

/** Lens mark: a ring over a 2×2 board fragment. */
export function LogoMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden>
      <defs>
        <linearGradient id="cl-lens" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f6d58e" />
          <stop offset="1" stopColor="#e2a63b" />
        </linearGradient>
        <clipPath id="cl-clip">
          <circle cx="14" cy="14" r="9" />
        </clipPath>
      </defs>
      <g clipPath="url(#cl-clip)">
        <rect x="5" y="5" width="9" height="9" fill="#f1eee8" />
        <rect x="14" y="5" width="9" height="9" fill="#2a303c" />
        <rect x="5" y="14" width="9" height="9" fill="#2a303c" />
        <rect x="14" y="14" width="9" height="9" fill="#f1eee8" />
      </g>
      <circle cx="14" cy="14" r="9.5" fill="none" stroke="url(#cl-lens)" strokeWidth="2.5" />
      <path d="M21 21l6.5 6.5" stroke="url(#cl-lens)" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ to = "/", className }: { to?: string; className?: string }) {
  const { t } = useI18n();
  return (
    <Link to={to} className={cn("inline-flex items-center gap-2.5 rounded-lg", className)} aria-label={t("app.home")}>
      <LogoMark />
      <span className="font-display text-xl font-semibold tracking-tight">
        Chess<span className="text-lens-400">Lens</span>
      </span>
    </Link>
  );
}
