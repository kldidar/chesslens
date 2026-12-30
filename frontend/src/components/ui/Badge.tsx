import type { ReactNode } from "react";
import { useI18n } from "../../i18n/context";
import { CLASSIFICATION } from "../../lib/classification";
import { cn } from "../../lib/format";
import type { Classification } from "../../lib/types";

export function Badge({
  children,
  tone = "neutral",
  className,
  title,
}: {
  children: ReactNode;
  tone?: "neutral" | "lens" | "good" | "warn" | "bad";
  className?: string;
  title?: string;
}) {
  const tones = {
    neutral: "bg-white/[0.06] text-fog-200 border-white/10",
    lens: "bg-lens-400/10 text-lens-300 border-lens-400/25",
    good: "bg-q-best/10 text-q-best border-q-best/25",
    warn: "bg-q-inaccuracy/10 text-q-inaccuracy border-q-inaccuracy/25",
    bad: "bg-q-blunder/10 text-q-blunder border-q-blunder/30",
  } as const;
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function ClassificationBadge({ value, className }: { value: Classification; className?: string }) {
  const { t } = useI18n();
  const meta = CLASSIFICATION[value];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        className,
      )}
      style={{
        color: meta.color,
        borderColor: `color-mix(in oklab, ${meta.color} 35%, transparent)`,
        background: `color-mix(in oklab, ${meta.color} 12%, transparent)`,
      }}
    >
      <span aria-hidden className="font-mono">
        {meta.symbol}
      </span>
      {t(`classification.${value}`)}
    </span>
  );
}
