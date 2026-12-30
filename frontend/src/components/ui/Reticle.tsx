import type { CSSProperties, ReactNode } from "react";
import { cn } from "../../lib/format";

const CORNERS = [
  "top-0 left-0 border-t-2 border-l-2",
  "top-0 right-0 border-t-2 border-r-2",
  "right-0 bottom-0 border-r-2 border-b-2",
  "bottom-0 left-0 border-b-2 border-l-2",
] as const;

/**
 * The lens reticle, ChessLens's signature (DESIGN_DIRECTION §6): four corner brackets around the thing
 * being studied. In the interface it is a 2 px stroke in the accent ink. It never pulses or loops, and it is
 * never the only sign of what is current: pair it with aria-current and a raised background.
 */
export function Reticle({
  active = true,
  arm = 8,
  inset = 0,
  className,
  children,
}: {
  active?: boolean;
  /** Length of each bracket's arms in px. */
  arm?: number;
  /** Distance of the brackets outside the content, in px (negative draws them inside). */
  inset?: number;
  className?: string;
  children: ReactNode;
}) {
  const style = { "--arm": `${arm}px`, "--inset": `${-inset}px` } as CSSProperties;
  return (
    <span className={cn("relative inline-flex", className)} style={style}>
      {children}
      {active &&
        CORNERS.map((corner) => (
          <span
            key={corner}
            aria-hidden
            className={cn("pointer-events-none absolute m-(--inset) size-(--arm) border-accent-ink", corner)}
          />
        ))}
    </span>
  );
}
