import type { ButtonHTMLAttributes, ReactNode } from "react";
import { forwardRef } from "react";
import { Link, type LinkProps } from "react-router";
import { cn } from "../../lib/format";
import { Spinner } from "./Feedback";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg" | "icon";

const base =
  "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-[background,color,border-color,transform] duration-150 select-none disabled:cursor-not-allowed disabled:opacity-50 active:translate-y-px";

const variants: Record<Variant, string> = {
  primary:
    "bg-lens-400 text-ink-950 hover:bg-lens-300 shadow-[0_1px_0_0_rgb(255_255_255/0.35)_inset,0_8px_24px_-12px_rgb(226_166_59/0.7)]",
  secondary: "border border-white/10 bg-white/[0.04] text-fog-100 hover:bg-white/[0.08] hover:border-white/15",
  ghost: "text-fog-300 hover:text-fog-100 hover:bg-white/[0.06]",
  danger: "border border-q-blunder/40 text-q-blunder hover:bg-q-blunder/10",
};

const sizes: Record<Size, string> = {
  sm: "h-8 px-3 text-sm",
  md: "h-10 px-4 text-sm",
  lg: "h-12 px-6 text-base",
  icon: "h-9 w-9 p-0",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = "secondary",
    size = "md",
    loading = false,
    icon,
    className,
    children,
    disabled,
    type = "button",
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(base, variants[variant], sizes[size], className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Spinner size={16} /> : icon}
      {children}
    </button>
  );
});

export function ButtonLink({
  variant = "secondary",
  size = "md",
  className,
  icon,
  children,
  ...rest
}: LinkProps & { variant?: Variant; size?: Size; icon?: ReactNode }) {
  return (
    <Link className={cn(base, variants[variant], sizes[size], className)} {...rest}>
      {icon}
      {children}
    </Link>
  );
}
