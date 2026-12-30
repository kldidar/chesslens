import { cn } from "../../lib/format";

export type ButtonVariant = "primary" | "secondary" | "quiet" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

/**
 * Buttons (docs/design/DESIGN_SYSTEM.md §5). One primary action per view, in the signal mint; the rest are
 * outlined (secondary) or bare (quiet). Heights follow the density tokens: 32, 36 and 44 px, the last being
 * the minimum touch target.
 */
const BASE =
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-md border font-medium whitespace-nowrap select-none " +
  "transition-colors disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:shrink-0";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "border-accent bg-accent text-on-accent hover:bg-accent/85 disabled:hover:bg-accent",
  secondary: "border-control text-primary hover:bg-raised disabled:hover:bg-transparent",
  quiet: "border-transparent text-secondary hover:bg-raised hover:text-primary disabled:hover:bg-transparent",
  danger: "border-critical text-q-ink-blunder hover:bg-raised disabled:hover:bg-transparent",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-label",
  md: "h-9 px-3.5 text-label",
  lg: "h-11 px-5 text-body-ui",
};

export const ICON_SIZES: Record<ButtonSize, string> = { sm: "size-8", md: "size-9", lg: "size-11" };

export function buttonClass(variant: ButtonVariant = "secondary", size: ButtonSize = "md", className?: string) {
  return cn(BASE, VARIANTS[variant], SIZES[size], className);
}

/** The classes of a square, icon-only button of the given variant and size. */
export function iconButtonClass(variant: ButtonVariant = "quiet", size: ButtonSize = "md", className?: string) {
  return cn(BASE, VARIANTS[variant], ICON_SIZES[size], "p-0", className);
}
