import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "../../lib/format";

export interface TabItem<T extends string> {
  value: T;
  label: ReactNode;
  /** A count shown after the label, in the muted ink. */
  count?: number;
  disabled?: boolean;
}

/**
 * Tabs that switch between views of the same thing (WAI-ARIA tabs, automatic activation). Left and Right
 * move and select, Home and End jump; only the selected tab is in the Tab order. The selected tab is
 * marked by its ink and a 2 px rule in the accent, as the primary navigation is in the prototypes.
 * `children` is the selected panel's content.
 */
export function Tabs<T extends string>({
  label,
  items,
  value,
  onChange,
  children,
  className,
}: {
  label: string;
  items: TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  children: ReactNode;
  className?: string;
}) {
  const base = useId();
  const refs = useRef<Partial<Record<T, HTMLButtonElement | null>>>({});
  const enabled = items.filter((i) => !i.disabled);
  const tabId = (v: T) => `${base}-tab-${v}`;
  const panelId = `${base}-panel`;

  function onKeyDown(event: KeyboardEvent) {
    const at = enabled.findIndex((i) => i.value === value);
    const target = {
      ArrowRight: enabled[(at + 1) % enabled.length],
      ArrowLeft: enabled[(at - 1 + enabled.length) % enabled.length],
      Home: enabled[0],
      End: enabled.at(-1),
    }[event.key];
    if (!target) return;
    event.preventDefault();
    onChange(target.value);
    refs.current[target.value]?.focus();
  }

  return (
    <div className={className}>
      <div
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
        className="flex gap-1 overflow-x-auto border-b border-hairline"
      >
        {items.map((item) => {
          const selected = item.value === value;
          return (
            <button
              key={item.value}
              ref={(el) => {
                refs.current[item.value] = el;
              }}
              id={tabId(item.value)}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={selected ? panelId : undefined}
              tabIndex={selected ? 0 : -1}
              disabled={item.disabled}
              onClick={() => onChange(item.value)}
              className={cn(
                "relative inline-flex h-10 shrink-0 items-center gap-1.5 px-3 text-label font-medium whitespace-nowrap",
                "focus-visible:outline-offset-[-2px] disabled:opacity-40",
                "after:absolute after:inset-x-3 after:-bottom-px after:h-0.5",
                selected ? "text-primary after:bg-accent-ink" : "text-secondary hover:text-primary",
              )}
            >
              {item.label}
              {item.count !== undefined && <span className="text-muted">{item.count}</span>}
            </button>
          );
        })}
      </div>
      <div
        role="tabpanel"
        id={panelId}
        aria-labelledby={tabId(value)}
        tabIndex={0}
        className="pt-4 focus-visible:outline-offset-4"
      >
        {children}
      </div>
    </div>
  );
}
