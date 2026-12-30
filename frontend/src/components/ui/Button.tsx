import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import { Link, type LinkProps } from "react-router";
import { buttonClass, iconButtonClass, type ButtonSize, type ButtonVariant } from "./buttonStyles";

export type { ButtonSize, ButtonVariant } from "./buttonStyles";
import { Spinner } from "./Feedback";
import { Tooltip } from "./Tooltip";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner, disables the button and marks it busy. */
  loading?: boolean;
  icon?: ReactNode;
  ref?: Ref<HTMLButtonElement>;
}

export function Button({
  variant = "secondary",
  size = "md",
  loading = false,
  icon,
  className,
  children,
  disabled,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClass(variant, size, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Spinner size={16} /> : icon}
      {children}
    </button>
  );
}

export function ButtonLink({
  variant = "secondary",
  size = "md",
  className,
  icon,
  children,
  ...rest
}: LinkProps & { variant?: ButtonVariant; size?: ButtonSize; icon?: ReactNode }) {
  return (
    <Link className={buttonClass(variant, size, className)} {...rest}>
      {icon}
      {children}
    </Link>
  );
}

/**
 * A button that shows only an icon. `label` is required: it is the accessible name and the tooltip, so the
 * action is never a guess (DESIGN_DIRECTION §8).
 */
export function IconButton({
  label,
  icon,
  variant = "quiet",
  size = "md",
  className,
  type = "button",
  ...rest
}: Omit<ButtonProps, "children" | "aria-label" | "loading"> & { label: string; icon: ReactNode }) {
  return (
    <Tooltip content={label} describe={false}>
      <button type={type} aria-label={label} className={iconButtonClass(variant, size, className)} {...rest}>
        {icon}
      </button>
    </Tooltip>
  );
}
