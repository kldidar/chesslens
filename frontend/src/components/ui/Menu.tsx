import { Check, ChevronDown } from "lucide-react";
import { Fragment, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "../../lib/format";
import { buttonClass, iconButtonClass, type ButtonSize, type ButtonVariant } from "./buttonStyles";
import { FLOATING_STYLE, useFloating } from "./floating";

export interface MenuItem {
  id: string;
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  /** Destructive actions read in the critical ink. */
  danger?: boolean;
  disabled?: boolean;
  /** Makes the item one choice of a set (`menuitemradio`): true for the current one. */
  checked?: boolean;
  /** Consecutive items with the same group form a labelled group, set apart by a rule. */
  group?: string;
}

/**
 * A menu of actions behind a button (WAI-ARIA menu button). Arrow keys, Home and End move between items;
 * Enter or Space chooses; Escape closes and returns focus to the button; Tab or a click outside closes.
 * With `iconOnly` the label becomes the button's accessible name. `header` is shown above the items and read as
 * the menu's description (an account menu's name and email); it holds no controls.
 */
export function Menu({
  label,
  icon,
  iconOnly = false,
  items,
  align = "end",
  variant = "secondary",
  size = "md",
  header,
  triggerClassName,
}: {
  label: string;
  icon?: ReactNode;
  iconOnly?: boolean;
  items: MenuItem[];
  align?: "start" | "end";
  variant?: ButtonVariant;
  size?: ButtonSize;
  header?: ReactNode;
  /** Extra classes for the trigger, for properties its variant and size do not set. */
  triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const buttonId = useId();
  const menuId = useId();
  const headerId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const menu = useFloating<HTMLDivElement>(open, trigger, align === "end" ? "bottom-end" : "bottom-start");

  const enabled = items.map((item, i) => (item.disabled ? -1 : i)).filter((i) => i >= 0);
  // Runs of items that share a group label, in order; an item without one is its own run.
  const groups: { label?: string; entries: { item: MenuItem; index: number }[] }[] = [];
  items.forEach((item, index) => {
    const last = groups.at(-1);
    if (last && item.group !== undefined && last.label === item.group) last.entries.push({ item, index });
    else if (last && item.group === undefined && last.label === undefined) last.entries.push({ item, index });
    else groups.push({ label: item.group, entries: [{ item, index }] });
  });

  useEffect(() => {
    if (open) itemRefs.current[active]?.focus();
  }, [open, active]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menu.current?.contains(target) && !trigger.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open, menu]);

  function openAt(index: number | undefined) {
    if (index === undefined) return;
    setActive(index);
    setOpen(true);
  }

  function close(returnFocus: boolean) {
    setOpen(false);
    if (returnFocus) trigger.current?.focus();
  }

  function onTriggerKey(event: KeyboardEvent) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      openAt(enabled[0]);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      openAt(enabled.at(-1));
    }
  }

  function onMenuKey(event: KeyboardEvent) {
    const at = enabled.indexOf(active);
    const move: Record<string, number | undefined> = {
      ArrowDown: enabled[(at + 1) % enabled.length],
      ArrowUp: enabled[(at - 1 + enabled.length) % enabled.length],
      Home: enabled[0],
      End: enabled.at(-1),
    };
    if (event.key in move) {
      event.preventDefault();
      const next = move[event.key];
      if (next !== undefined) setActive(next);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  }

  return (
    <>
      <button
        ref={trigger}
        id={buttonId}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={iconOnly ? label : undefined}
        onClick={() => (open ? setOpen(false) : openAt(enabled[0]))}
        onKeyDown={onTriggerKey}
        className={
          iconOnly ? iconButtonClass(variant, size, triggerClassName) : buttonClass(variant, size, triggerClassName)
        }
      >
        {icon}
        {!iconOnly && (
          <>
            {label}
            <ChevronDown size={14} aria-hidden className="-mr-1 text-muted" />
          </>
        )}
      </button>
      <div
        ref={menu}
        id={menuId}
        role="menu"
        aria-labelledby={buttonId}
        aria-describedby={header ? headerId : undefined}
        hidden={!open}
        style={FLOATING_STYLE}
        onKeyDown={onMenuKey}
        className="z-50 min-w-48 rounded-md border border-hairline bg-raised p-1 shadow-popover"
      >
        {header && (
          <div id={headerId} className="mb-1 border-b border-hairline px-2.5 pt-1.5 pb-2.5">
            {header}
          </div>
        )}
        {groups.map(({ label: groupLabel, entries }, g) => {
          const rows = entries.map(({ item, index: i }) => (
            <button
              key={item.id}
              ref={(el) => {
                itemRefs.current[i] = el;
              }}
              type="button"
              role={item.checked === undefined ? "menuitem" : "menuitemradio"}
              aria-checked={item.checked}
              tabIndex={-1}
              disabled={item.disabled}
              onClick={() => {
                close(true);
                item.onSelect();
              }}
              onPointerMove={() => !item.disabled && setActive(i)}
              className={cn(
                "flex h-9 w-full items-center gap-2.5 rounded-sm px-2.5 text-left text-body-ui whitespace-nowrap",
                "focus-visible:outline-offset-[-2px] disabled:cursor-not-allowed disabled:opacity-50",
                i === active ? "bg-sunken" : "",
                item.danger ? "text-q-ink-blunder" : "text-primary",
              )}
            >
              {item.icon && <span className="text-secondary [&_svg]:size-4">{item.icon}</span>}
              <span className="flex-1">{item.label}</span>
              {item.checked && <Check size={16} aria-hidden className="text-accent-ink" />}
            </button>
          ));
          return (
            <Fragment key={groupLabel ?? `items-${g}`}>
              {g > 0 && <div role="separator" className="my-1 h-px bg-hairline" />}
              {groupLabel ? (
                <div role="group" aria-label={groupLabel}>
                  <div aria-hidden className="px-2.5 pt-1 pb-1.5 text-caption text-muted">
                    {groupLabel}
                  </div>
                  {rows}
                </div>
              ) : (
                rows
              )}
            </Fragment>
          );
        })}
      </div>
    </>
  );
}
