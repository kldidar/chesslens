import type { ReactNode } from "react";
import { useI18n } from "../../i18n/context";
import { CLASSIFICATION } from "../../lib/classification";
import { cn } from "../../lib/format";
import type { Classification } from "../../lib/types";

export type BadgeTone = "neutral" | "accent" | "warning" | "critical";

const TONES: Record<BadgeTone, string> = {
  neutral: "border-control text-secondary",
  accent: "border-accent-ink text-accent-ink",
  warning: "border-warning text-q-ink-mistake",
  critical: "border-critical text-q-ink-blunder",
};

/**
 * A short status label: an outline in the role's colour and words in its legible ink (3 px radius, as for
 * marks and small controls). The words carry the meaning; the colour repeats it.
 */
export function Badge({
  children,
  tone = "neutral",
  className,
  title,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex h-5 items-center gap-1 rounded-sm border px-1.5 text-caption font-medium whitespace-nowrap",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** The 8 px square that carries a move class's colour (DESIGN_DIRECTION §3.2). Decorative. */
export function QualityMark({ value, className }: { value: Classification; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block size-2 shrink-0 rounded-[2px]", className)}
      style={{ background: CLASSIFICATION[value].mark }}
    />
  );
}

/**
 * A move class's notation symbol (?!, ?, ??, !, □) in the mono face and its legible ink, or a drawn icon for
 * the classes notation does not mark (best, good). Decorative: the class's word is always nearby.
 */
export function QualitySymbol({ value, className }: { value: Classification; className?: string }) {
  const meta = CLASSIFICATION[value];
  if (meta.icon) {
    const Icon = meta.icon;
    return (
      <Icon
        aria-hidden
        size={12}
        strokeWidth={2.25}
        className={cn("shrink-0", className)}
        style={{ color: meta.ink }}
      />
    );
  }
  return (
    <span aria-hidden className={cn("font-mono text-mono font-semibold", className)} style={{ color: meta.ink }}>
      {meta.symbol}
    </span>
  );
}

/** Mark, symbol and word: the three signals of a move class together. */
export function ClassificationBadge({ value, className }: { value: Classification; className?: string }) {
  const { t } = useI18n();
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-label whitespace-nowrap text-primary", className)}>
      <QualityMark value={value} />
      <QualitySymbol value={value} />
      {t(`classification.${value}`)}
    </span>
  );
}
