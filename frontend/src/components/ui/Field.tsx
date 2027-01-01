import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { cn } from "../../lib/format";
import { InlineError } from "./Feedback";

/** What a control inside a Field needs to be labelled and described. */
export interface FieldControlProps {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
}

/**
 * A labelled form control: the label above, then the control, then either a hint or an error (an error
 * replaces the hint, so there is one message under a field at a time). The render prop hands the control
 * its id and description, so the label and the message are always wired to it.
 */
export function Field({
  label,
  hint,
  error,
  className,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  className?: string;
  children: (control: FieldControlProps) => ReactNode;
}) {
  const id = useId();
  const messageId = `${id}-message`;
  const hasMessage = Boolean(error || hint);
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-label text-primary">
        {label}
      </label>
      {children({
        id,
        ...(hasMessage ? { "aria-describedby": messageId } : {}),
        ...(error ? { "aria-invalid": true as const } : {}),
      })}
      {error ? (
        <InlineError id={messageId}>{error}</InlineError>
      ) : (
        hint && (
          <p id={messageId} className="text-caption text-muted">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

export function TextInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn("input", className)} {...rest} />;
}

export function TextArea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn("input min-h-24 resize-y", className)} {...rest} />;
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn("input appearance-auto pr-2", className)} {...rest}>
      {children}
    </select>
  );
}

/** A native checkbox with its label to the right and an optional description below. */
export function Checkbox({
  label,
  description,
  indeterminate = false,
  className,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  label: ReactNode;
  description?: ReactNode;
  /** Some, but not all, of what the box stands for is chosen. The DOM has a property for it, no attribute. */
  indeterminate?: boolean;
}) {
  const id = useId();
  return (
    <div className={cn("flex items-start gap-2.5", className)}>
      <input
        id={id}
        ref={(input) => {
          if (input) input.indeterminate = indeterminate;
        }}
        type="checkbox"
        className="mt-0.5 size-4 shrink-0 cursor-pointer"
        aria-describedby={description ? `${id}-description` : undefined}
        {...rest}
      />
      <div className="min-w-0">
        <label htmlFor={id} className="cursor-pointer text-body-ui text-primary">
          {label}
        </label>
        {description && (
          <p id={`${id}-description`} className="text-caption text-muted">
            {description}
          </p>
        )}
      </div>
    </div>
  );
}
