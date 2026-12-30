/**
 * Turns docs/design/tokens.json into the files the app and the video renderer read (ADR-0016):
 *
 *   src/styles/tokens.css                        Tailwind @theme (Graphite values) + the Paper and System themes
 *   src/styles/tokens.gen.ts                     values TypeScript needs at run time (board colours, durations)
 *   ../backend/apps/video_rendering/palette.json the renderer's colours, so a video matches the app (DUP-1)
 *
 * `npm run tokens` writes them (tooling/write-tokens.ts); tooling/tokens.test.ts fails when a committed copy
 * differs from what this module generates, so the JSON file stays the single source of every value.
 */
import { colorPaths, resolveColor } from "./design-tokens.ts";

export type Tokens = Record<string, unknown>;
export const THEMES = ["graphite", "paper"] as const;
export type Theme = (typeof THEMES)[number];

const HEADER = "Generated from docs/design/tokens.json by `npm run tokens` (tooling/tokens.ts). Do not edit.";
const ALIAS = /^\{([^}]+)\}$/;

function lookup(tokens: Tokens, path: string): Record<string, unknown> {
  let node: unknown = tokens;
  for (const key of path.split(".")) {
    if (typeof node !== "object" || node === null || !(key in node)) throw new Error(`Unknown token path: ${path}`);
    node = (node as Record<string, unknown>)[key];
  }
  if (typeof node !== "object" || node === null) throw new Error(`Token path is not a group or token: ${path}`);
  return node as Record<string, unknown>;
}

/** A token's $value with a top-level {alias} followed. */
function valueOf(tokens: Tokens, path: string): unknown {
  const value = lookup(tokens, path).$value;
  if (value === undefined) throw new Error(`Token ${path} has no $value`);
  const alias = typeof value === "string" ? ALIAS.exec(value) : null;
  return alias ? valueOf(tokens, alias[1]) : value;
}

/** Child names of a token group, without $-keys. */
function children(tokens: Tokens, path: string): string[] {
  return Object.keys(lookup(tokens, path)).filter((key) => !key.startsWith("$"));
}

function px(tokens: Tokens, path: string): number {
  const value = valueOf(tokens, path);
  const match = typeof value === "string" ? /^(-?\d+(?:\.\d+)?)px$/.exec(value) : null;
  if (!match) throw new Error(`Token ${path} is not a px dimension: ${String(value)}`);
  return Number(match[1]);
}

/** px → rem at a 16px root, so text and spacing follow the reader's browser font size. */
function rem(value: number): string {
  return value === 0 ? "0" : `${Number((value / 16).toFixed(4))}rem`;
}

const GENERIC_FAMILIES = new Set([
  "serif",
  "sans-serif",
  "monospace",
  "system-ui",
  "ui-serif",
  "ui-sans-serif",
  "ui-monospace",
]);

function fontStack(families: unknown): string {
  if (!Array.isArray(families)) throw new Error("A font family token must be a list");
  return families.map((f: string) => (GENERIC_FAMILIES.has(f) ? f : `"${f}"`)).join(", ");
}

// ---------------------------------------------------------------- colour roles

/**
 * The CSS name of a theme colour role. Tailwind builds utilities from `--color-<name>`, so the names are
 * short words that read well in a class: bg-surface, text-muted, border-control, bg-q-blunder.
 * An unknown group throws, so a new group in the JSON gets a deliberate name here.
 */
export function roleName(role: string): string {
  const [group, key, ...rest] = role.split(".");
  if (rest.length) throw new Error(`Theme colour roles are at most two levels deep: ${role}`);
  if (key === undefined) return group; // "focus"
  switch (group) {
    case "bg":
    case "text":
    case "state":
      return key;
    case "line":
      return key === "subtle" ? "hairline" : key;
    case "accent":
      return key === "fill" ? "accent" : "accent-ink";
    case "quality":
      return `q-${key}`;
    case "quality-text":
      return `q-ink-${key}`;
    case "chart":
      return `chart-${key}`;
    default:
      throw new Error(`No CSS name for the colour group "${group}" (${role})`);
  }
}

/** Every colour role of a theme, as [css name, #rrggbb], in the order of the JSON file. */
export function themeColours(tokens: Tokens, theme: Theme): [string, string][] {
  const prefix = `color.${theme}.`;
  return colorPaths(tokens)
    .filter((path) => path.startsWith(prefix))
    .map((path) => [roleName(path.slice(prefix.length)), resolveColor(tokens, path)]);
}

/** The board palette, the same in both themes: board-light, board-highlight-dark, board-arrow-engine, … */
export function boardColours(tokens: Tokens): [string, string][] {
  return colorPaths(tokens)
    .filter((path) => path.startsWith("color.board."))
    .map((path) => {
      const [group, key] = path.slice("color.board.".length).split(".");
      return [group === "square" ? `board-${key}` : `board-${group}-${key}`, resolveColor(tokens, path)];
    });
}

function boardThemes(tokens: Tokens): Record<string, { light: string; dark: string }> {
  return Object.fromEntries(
    children(tokens, "color.board-theme").map((name) => [
      name,
      {
        light: resolveColor(tokens, `color.board-theme.${name}.light`),
        dark: resolveColor(tokens, `color.board-theme.${name}.dark`),
      },
    ]),
  );
}

// ---------------------------------------------------------------- tokens.css

export interface TypeRole {
  name: string;
  size: number;
  lineHeight: number;
  weight: number;
  letterSpacing?: string;
  family: string;
}

export function typeRoles(tokens: Tokens): TypeRole[] {
  return children(tokens, "type").map((name) => {
    const v = valueOf(tokens, `type.${name}`) as Record<string, unknown>;
    const familyAlias = ALIAS.exec(String(v.fontFamily));
    if (!familyAlias) throw new Error(`type.${name}.fontFamily must be an alias of font.family.*`);
    const parse = (s: unknown) => Number(/^(\d+(?:\.\d+)?)px$/.exec(String(s))?.[1] ?? Number.NaN);
    const role: TypeRole = {
      name,
      size: parse(v.fontSize),
      lineHeight: parse(v.lineHeight),
      weight: Number(v.fontWeight),
      family: familyAlias[1].split(".").at(-1) ?? "",
      ...(v.letterSpacing ? { letterSpacing: String(v.letterSpacing) } : {}),
    };
    if (![role.size, role.lineHeight, role.weight].every(Number.isFinite))
      throw new Error(`type.${name} is incomplete`);
    return role;
  });
}

function cubic(tokens: Tokens, path: string): string {
  const v = valueOf(tokens, path);
  if (!Array.isArray(v) || v.length !== 4) throw new Error(`${path} must be four numbers`);
  return `cubic-bezier(${v.join(", ")})`;
}

function shadow(tokens: Tokens, path: string): string {
  const s = valueOf(tokens, path) as Record<string, string>;
  return `${s.offsetX} ${s.offsetY} ${s.blur} ${s.spread} ${s.color}`;
}

const decl = (name: string, value: string) => `  --${name}: ${value};`;

/** The CSS: Tailwind's theme from the tokens (its defaults reset, so only token values exist), then the themes. */
export function tokensCss(tokens: Tokens): string {
  const graphite = themeColours(tokens, "graphite");
  const paper = themeColours(tokens, "paper");
  const roles = (list: [string, string][]) => list.map(([n, hex]) => decl(`color-${n}`, hex));

  const type = typeRoles(tokens).flatMap((r) => [
    decl(`text-${r.name}`, rem(r.size)),
    decl(`text-${r.name}--line-height`, rem(r.lineHeight)),
    decl(`text-${r.name}--font-weight`, String(r.weight)),
    ...(r.letterSpacing ? [decl(`text-${r.name}--letter-spacing`, r.letterSpacing)] : []),
  ]);
  const durationNames = children(tokens, "duration");

  const theme = [
    "@theme static {",
    "  /* Tailwind's own palettes, type sizes, radii and shadows are removed: only the tokens below exist. */",
    "  --color-*: initial;",
    "  --font-*: initial;",
    "  --text-*: initial;",
    "  --font-weight-*: initial;",
    "  --tracking-*: initial;",
    "  --radius-*: initial;",
    "  --shadow-*: initial;",
    "  --inset-shadow-*: initial;",
    "  --drop-shadow-*: initial;",
    "  --text-shadow-*: initial;",
    "  --ease-*: initial;",
    "  --animate-*: initial;",
    "  --breakpoint-*: initial;",
    "",
    "  /* Colour roles. These are the Graphite values; the Paper theme below overrides them. */",
    ...roles(graphite),
    "",
    "  /* The board (the same in both themes) and the square colours a user can choose. */",
    ...boardColours(tokens).map(([n, hex]) => decl(`color-${n}`, hex)),
    ...Object.entries(boardThemes(tokens)).flatMap(([name, c]) => [
      decl(`color-board-${name}-light`, c.light),
      decl(`color-board-${name}-dark`, c.dark),
    ]),
    "",
    "  /* Type: families, the scale (size, line height, weight, tracking) and the weights the scale uses. */",
    ...children(tokens, "font.family").map((n) => decl(`font-${n}`, fontStack(valueOf(tokens, `font.family.${n}`)))),
    decl("default-font-family", "var(--font-ui)"),
    decl("default-mono-font-family", "var(--font-mono)"),
    decl("default-font-feature-settings", String(valueOf(tokens, "font.feature.numeric"))),
    ...type,
    decl("font-weight-normal", "420"),
    decl("font-weight-medium", "540"),
    decl("font-weight-semibold", "600"),
    decl("font-weight-bold", "640"),
    decl("tracking-tight", "-0.015em"),
    "",
    "  /* Shape and depth: three radii; one shadow, for things that float above content. */",
    ...children(tokens, "radius")
      .filter((n) => n !== "none")
      .map((n) => decl(`radius-${n}`, String(valueOf(tokens, `radius.${n}`)))),
    ...children(tokens, "shadow").map((n) => decl(`shadow-${n}`, shadow(tokens, `shadow.${n}`))),
    "",
    "  /* Motion. Durations are plain variables, set to 0 under prefers-reduced-motion. */",
    ...children(tokens, "easing").map((n) => decl(`ease-${n}`, cubic(tokens, `easing.${n}`))),
    ...durationNames.map((n) => decl(`duration-${n}`, String(valueOf(tokens, `duration.${n}`)))),
    decl("default-transition-duration", "var(--duration-fast)"),
    decl("default-transition-timing-function", "var(--ease-out)"),
    decl("animate-spin", "spin 1s linear infinite"),
    "",
    "  /* Layout: breakpoints, measures and the Analysis Studio's columns. */",
    ...children(tokens, "layout.breakpoint").map((n) =>
      decl(`breakpoint-${n}`, String(valueOf(tokens, `layout.breakpoint.${n}`))),
    ),
    decl("container-content", String(valueOf(tokens, "layout.content-max"))),
    decl("container-reading", String(valueOf(tokens, "layout.reading-max"))),
    decl("container-studio-panel", String(valueOf(tokens, "layout.studio-panel"))),
    decl("container-studio-moves", String(valueOf(tokens, "layout.studio-moves"))),
    decl("board-max", String(valueOf(tokens, "layout.board-max"))),
    decl("board-min", String(valueOf(tokens, "layout.board-min"))),
    ...children(tokens, "density").map((n) => decl(`density-${n}`, rem(px(tokens, `density.${n}`)))),
    "",
    "  @keyframes spin {",
    "    to {",
    "      transform: rotate(360deg);",
    "    }",
    "  }",
    "}",
  ];

  const paperBlock = (selector: string, indent = "") =>
    [
      `${indent}${selector} {`,
      `${indent}  color-scheme: light;`,
      ...roles(paper).map((line) => indent + line),
      `${indent}}`,
    ].join("\n");

  return [
    `/* ${HEADER} */`,
    "",
    theme.join("\n"),
    "",
    "/*",
    ' * Themes (DESIGN_DIRECTION §2). <html data-theme="graphite|paper|system"> is set before the first paint by',
    " * public/appearance.js. Graphite is the default; System follows prefers-color-scheme.",
    " */",
    ":root {",
    "  color-scheme: dark;",
    "}",
    "",
    paperBlock(':root[data-theme="paper"]'),
    "",
    "@media (prefers-color-scheme: light) {",
    paperBlock(':root[data-theme="system"]', "  "),
    "}",
    "",
    "@media (prefers-reduced-motion: reduce) {",
    "  :root {",
    ...durationNames.map((n) => `    --duration-${n}: 0ms;`),
    "  }",
    "}",
    "",
  ].join("\n");
}

// ---------------------------------------------------------------- tokens.gen.ts

const literal = (value: unknown) => JSON.stringify(value, null, 2);

export function tokensTs(tokens: Tokens): string {
  const board = Object.fromEntries(boardColours(tokens).map(([n, hex]) => [n.replace(/^board-/, ""), hex]));
  const canvas = Object.fromEntries(THEMES.map((t) => [t, resolveColor(tokens, `color.${t}.bg.canvas`)]));
  const durations = Object.fromEntries(
    children(tokens, "duration").map((n) => [n, Number(String(valueOf(tokens, `duration.${n}`)).replace("ms", ""))]),
  );
  const breakpoints = Object.fromEntries(
    children(tokens, "layout.breakpoint").map((n) => [n, px(tokens, `layout.breakpoint.${n}`)]),
  );
  return [
    `// ${HEADER}`,
    "// Colours here are for places CSS cannot reach (the board library's inline styles, canvases).",
    "// Everything else uses the CSS variables in tokens.css.",
    "",
    "/** The board palette (DESIGN_DIRECTION §3.5), the same in both themes. */",
    `export const BOARD = ${literal(board)} as const;`,
    "",
    "/** The square colours a user can choose in Settings (Day 27 re-derives them). */",
    `export const BOARD_THEMES = ${literal(boardThemes(tokens))} as const;`,
    "",
    '/** Each theme\'s page colour, for <meta name="theme-color">. */',
    `export const CANVAS = ${literal(canvas)} as const;`,
    "",
    "/** Motion durations in milliseconds; use 0 when the reader asks for reduced motion. */",
    `export const DURATION_MS = ${literal(durations)} as const;`,
    "",
    "/** Breakpoints in px (min-width). */",
    `export const BREAKPOINT_PX = ${literal(breakpoints)} as const;`,
    "",
  ].join("\n");
}

// ---------------------------------------------------------------- the video renderer's palette

/**
 * The renderer draws on a dark canvas, so it takes the Graphite roles, the board and the board themes.
 * Day 44 rebuilds the composition; until then it reads its colours from here instead of keeping copies.
 */
export function rendererPalette(tokens: Tokens): string {
  const palette = {
    $comment: HEADER,
    theme: "graphite",
    roles: Object.fromEntries(themeColours(tokens, "graphite")),
    board: Object.fromEntries(boardColours(tokens).map(([n, hex]) => [n.replace(/^board-/, ""), hex])),
    board_themes: boardThemes(tokens),
  };
  return `${JSON.stringify(palette, null, 2)}\n`;
}
