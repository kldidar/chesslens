import { cloneElement, useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from "react";
import { FLOATING_STYLE, useFloating, type Placement } from "./floating";

const SHOW_DELAY_MS = 300;
const HIDE_DELAY_MS = 120;

/** Keyboard focus shows the tooltip; a mouse click that focuses the trigger does not. */
function focusVisible(element: Element): boolean {
  try {
    return element.matches(":focus-visible");
  } catch {
    return true; // engines without :focus-visible
  }
}

/**
 * A short, neutral label for a control (DESIGN_DIRECTION §8: every icon-only button has one).
 *
 * Shows on hover after a short delay and at once on keyboard focus; Escape dismisses it, and the pointer can
 * move onto it without it closing (WCAG 1.4.13). It never holds interactive content. With `describe`, the
 * trigger is described by the tooltip; icon buttons pass `describe={false}` because the same text is
 * already their accessible name.
 */
export function Tooltip({
  content,
  children,
  placement = "top",
  describe = true,
}: {
  content: ReactNode;
  children: ReactElement<{ "aria-describedby"?: string }>;
  placement?: Extract<Placement, "top" | "bottom">;
  describe?: boolean;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const floating = useFloating<HTMLSpanElement>(open, anchor, placement);

  const later = (next: boolean, delay: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(next), delay);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <span
      ref={anchor}
      className="inline-flex"
      onPointerEnter={(event) => event.pointerType === "mouse" && later(true, SHOW_DELAY_MS)}
      onPointerLeave={() => later(false, HIDE_DELAY_MS)}
      onFocus={(event) => {
        if (focusVisible(event.target)) {
          window.clearTimeout(timer.current);
          setOpen(true);
        }
      }}
      onBlur={() => {
        window.clearTimeout(timer.current);
        setOpen(false);
      }}
    >
      {describe ? cloneElement(children, { "aria-describedby": id }) : children}
      <span
        ref={floating}
        id={id}
        role="tooltip"
        hidden={!open}
        style={FLOATING_STYLE}
        onPointerEnter={() => window.clearTimeout(timer.current)}
        className="z-50 max-w-64 rounded-sm border border-hairline bg-raised px-2 py-1 text-caption text-primary shadow-popover"
      >
        {content}
      </span>
    </span>
  );
}
