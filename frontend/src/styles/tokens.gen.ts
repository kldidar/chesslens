// Generated from docs/design/tokens.json by `npm run tokens` (tooling/tokens.ts). Do not edit.
// Colours here are for places CSS cannot reach (the board library's inline styles, canvases).
// Everything else uses the CSS variables in tokens.css.

/** The board palette (DESIGN_DIRECTION §3.5), the same in both themes. */
export const BOARD = {
  light: "#e6e3d7",
  dark: "#97897d",
  "highlight-light": "#8acfc0",
  "highlight-dark": "#8bb6a7",
  "check-light": "#d28a81",
  "check-dark": "#b95048",
  "arrow-engine": "#01675b",
  "arrow-refutation": "#b02b27",
  "arrow-exploration": "#3d4958",
  "piece-white-fill": "#f9f7f1",
  "piece-black-fill": "#1f2329",
} as const;

/** The square colours a user can choose in Settings (Day 27 re-derives them). */
export const BOARD_THEMES = {
  ivory: {
    light: "#ece4d2",
    dark: "#9a7b5c",
  },
  walnut: {
    light: "#e6cfa7",
    dark: "#a2714c",
  },
  slate: {
    light: "#dfe3e8",
    dark: "#6f7e92",
  },
} as const;

/** Each theme's page colour, for <meta name="theme-color">. */
export const CANVAS = {
  graphite: "#1b1e23",
  paper: "#f6f3ed",
} as const;

/** Motion durations in milliseconds; use 0 when the reader asks for reduced motion. */
export const DURATION_MS = {
  instant: 0,
  fast: 120,
  base: 180,
  slow: 260,
  emphasis: 520,
} as const;

/** Breakpoints in px (min-width). */
export const BREAKPOINT_PX = {
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
  "2xl": 1536,
} as const;
