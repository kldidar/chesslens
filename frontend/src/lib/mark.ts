/**
 * The ChessLens mark (DESIGN_DIRECTION §11, draft B, chosen 2026-12-27): four corner brackets, the lens
 * reticle, around one studied square. The same rectangles draw the logo in the app (Logo.tsx) and are
 * rasterised into the favicon set (tooling/icons.ts), so there is one drawing of the mark.
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MarkGeometry {
  /** Side of the drawing grid; an SVG uses it as its viewBox. */
  grid: number;
  /** The four L-shaped brackets, two rectangles each, not overlapping. */
  brackets: readonly Rect[];
  /** The studied square. */
  square: Rect;
}

/**
 * The master drawing on a 32-unit grid: 2.5-unit strokes with square caps, as on plate 05. Used from 40 px
 * up, where its half-unit edges no longer blur.
 */
export const MARK: MarkGeometry = {
  grid: 32,
  brackets: [
    { x: 4.25, y: 4.25, w: 2.5, h: 8.5 },
    { x: 6.75, y: 4.25, w: 6, h: 2.5 },
    { x: 25.25, y: 4.25, w: 2.5, h: 8.5 },
    { x: 19.25, y: 4.25, w: 6, h: 2.5 },
    { x: 25.25, y: 19.25, w: 2.5, h: 8.5 },
    { x: 19.25, y: 25.25, w: 6, h: 2.5 },
    { x: 4.25, y: 19.25, w: 2.5, h: 8.5 },
    { x: 6.75, y: 25.25, w: 6, h: 2.5 },
  ],
  square: { x: 11, y: 11, w: 10, h: 10 },
};

/**
 * Hinted to whole pixels on a 16-unit grid, so it is sharp at 16 and 32 px (the favicon sizes) and close
 * to sharp at 24 px. The strokes are relatively heavier and the square smaller than in the master, which
 * keeps the brackets and the square apart at 16 px.
 */
export const MARK_SMALL: MarkGeometry = {
  grid: 16,
  brackets: [
    { x: 2, y: 2, w: 2, h: 5 },
    { x: 4, y: 2, w: 3, h: 2 },
    { x: 12, y: 2, w: 2, h: 5 },
    { x: 9, y: 2, w: 3, h: 2 },
    { x: 12, y: 9, w: 2, h: 5 },
    { x: 9, y: 12, w: 3, h: 2 },
    { x: 2, y: 9, w: 2, h: 5 },
    { x: 4, y: 12, w: 3, h: 2 },
  ],
  square: { x: 6, y: 6, w: 4, h: 4 },
};

/** The geometry to draw at a given pixel size. */
export function markFor(size: number): MarkGeometry {
  return size < 40 ? MARK_SMALL : MARK;
}

/** One SVG path for a list of rectangles. */
export function rectsPath(rects: readonly Rect[]): string {
  return rects.map((r) => `M${r.x} ${r.y}h${r.w}v${r.h}h${-r.w}z`).join("");
}
