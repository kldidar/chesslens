import { useLayoutEffect, useRef, type RefObject } from "react";

export type Placement = "top" | "bottom" | "bottom-start" | "bottom-end";

const GAP = 6;
const MARGIN = 8;

/**
 * Keeps a `position: fixed` element next to its anchor while `open`: below or above it, flipped when the
 * preferred side has no room, and clamped inside the viewport so it never causes sideways scrolling.
 * Writes the position straight to the element's style, so nothing re-renders. Returns the ref to put on the
 * floating element.
 */
export function useFloating<T extends HTMLElement>(
  open: boolean,
  anchor: RefObject<HTMLElement | null>,
  placement: Placement,
): RefObject<T | null> {
  const floating = useRef<T>(null);
  useLayoutEffect(() => {
    const target = floating.current;
    if (!open || !target) return;
    function update() {
      const a = anchor.current?.getBoundingClientRect();
      const el = floating.current;
      if (!a || !el) return;
      const f = el.getBoundingClientRect();
      const { innerWidth: vw, innerHeight: vh } = window;
      const below = a.bottom + GAP;
      const above = a.top - GAP - f.height;
      const fitsBelow = below + f.height <= vh - MARGIN;
      const fitsAbove = above >= MARGIN;
      const top =
        placement === "top" ? (fitsAbove || !fitsBelow ? above : below) : fitsBelow || !fitsAbove ? below : above;
      const left =
        placement === "bottom-start"
          ? a.left
          : placement === "bottom-end"
            ? a.right - f.width
            : a.left + a.width / 2 - f.width / 2;
      el.style.top = `${Math.round(Math.max(MARGIN, top))}px`;
      el.style.left = `${Math.round(Math.min(Math.max(MARGIN, left), vw - f.width - MARGIN))}px`;
      el.style.visibility = "visible";
    }
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      target.style.visibility = "hidden";
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open, anchor, placement]);
  return floating;
}

/** Initial style of a floating element: fixed, out of the way and invisible until it is placed. */
export const FLOATING_STYLE = { position: "fixed", top: 0, left: 0, visibility: "hidden" } as const;
