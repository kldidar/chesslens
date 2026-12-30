import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "../../lib/format";

export interface SegmentOption<T extends string> {
  value: T;
  label: ReactNode;
  description?: string;
  disabled?: boolean;
}

/** Accessible single-choice segmented control (WAI-ARIA radio group with roving focus). */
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
      className={cn("inline-flex rounded-xl border border-white/10 bg-ink-950/60 p-1", className)}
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
              "flex-1 rounded-lg font-medium whitespace-nowrap transition-colors duration-150 disabled:opacity-40",
              size === "sm" ? "px-2.5 py-1 text-xs" : "px-3.5 py-1.5 text-sm",
              checked
                ? "bg-white/[0.1] text-fog-100 shadow-[0_1px_0_0_rgb(255_255_255/0.08)_inset]"
                : "text-fog-400 hover:text-fog-200",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
