import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "../../lib/format";

export interface SegmentOption<T extends string> {
  value: T;
  label: ReactNode;
  description?: string;
  disabled?: boolean;
}

/**
 * A single choice among two to four short options (WAI-ARIA radio group with roving focus). The chosen
 * segment is raised and outlined in the control colour, so the state does not rest on a tint alone. The group
 * never grows past its container: when the labels do not fit on one line (a phone, a longer language), they
 * wrap inside their segments, which all keep the same height.
 */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  size = "md",
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  options: SegmentOption<T>[];
  label: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const id = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const enabled = options.filter((o) => !o.disabled);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const delta =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    if (!delta) return;
    event.preventDefault();
    event.stopPropagation();
    const index = enabled.findIndex((o) => o.value === value);
    const nextOption = enabled[(index + delta + enabled.length) % enabled.length];
    if (!nextOption) return;
    onChange(nextOption.value);
    refs.current[options.indexOf(nextOption)]?.focus();
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn("inline-flex max-w-full gap-0.5 rounded-md border border-control p-0.5", className)}
    >
      {options.map((option, i) => {
        const checked = option.value === value;
        return (
          <button
            key={option.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            id={`${id}-${option.value}`}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            disabled={option.disabled}
            title={option.description}
            onClick={() => onChange(option.value)}
            className={cn(
              "inline-flex min-w-0 flex-auto flex-wrap items-center justify-center gap-x-1.5 rounded-sm py-0.5 text-center font-medium transition-colors disabled:opacity-40",
              size === "sm" ? "min-h-6 px-2 text-caption" : "min-h-7 px-2.5 text-label",
              checked
                ? "bg-raised text-primary ring-1 ring-control ring-inset"
                : "text-secondary hover:bg-raised hover:text-primary",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
