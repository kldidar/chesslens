/**
 * Colour checks for the design-token draft (docs/design/tokens.draft.json).
 *
 * The draft declares its own checks under $extensions["chesslens.checks"]: WCAG contrast pairs and
 * pairs that must stay distinguishable for colour-blind readers. This module resolves token aliases and
 * evaluates those checks, so every contrast or separation claim in the design docs is reproducible.
 */

type Rgb = [number, number, number];

export interface ContrastCheck {
  fg: string;
  on: string[];
  min: number;
  max?: number;
  why: string;
}

export interface DistinctCheck {
  a: string;
  b: string;
  minDeltaE: number;
  alpha?: number;
  why: string;
}

export interface TokenChecks {
  contrast: ContrastCheck[];
  distinct: DistinctCheck[];
}

export type Vision = "normal" | "protan" | "deutan" | "tritan";

export const VISIONS: readonly Vision[] = ["normal", "protan", "deutan", "tritan"];

/** Machado, Oliveira & Fernandes (2009), severity 1.0, applied to linear sRGB. */
const MACHADO: Record<Exclude<Vision, "normal">, [Rgb, Rgb, Rgb]> = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritan: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};

const HEX = /^#[0-9a-f]{6}$/i;
const ALIAS = /^\{([^}]+)\}$/;
const CHECKS_KEY = "chesslens.checks";

function lookup(tokens: unknown, path: string): unknown {
  let node: unknown = tokens;
  for (const key of path.split(".")) {
    if (typeof node !== "object" || node === null || !(key in node)) {
      throw new Error(`Unknown token path: ${path}`);
    }
    node = (node as Record<string, unknown>)[key];
  }
  return node;
}

/** Resolves a colour token path (following {alias} references) to a lower-case #rrggbb string. */
export function resolveColor(tokens: unknown, path: string, seen: string[] = []): string {
  if (seen.includes(path)) throw new Error(`Alias cycle: ${[...seen, path].join(" -> ")}`);
  const token = lookup(tokens, path);
  const value = typeof token === "object" && token !== null ? (token as { $value?: unknown }).$value : undefined;
  if (typeof value !== "string") throw new Error(`Token ${path} has no string $value`);
  const alias = ALIAS.exec(value);
  if (alias) return resolveColor(tokens, alias[1], [...seen, path]);
  if (!HEX.test(value)) throw new Error(`Token ${path} is not a #rrggbb colour: ${value}`);
  return value.toLowerCase();
}

/** Every colour token path in the file (leaves with $type "color"). */
export function colorPaths(tokens: unknown, prefix = ""): string[] {
  if (typeof tokens !== "object" || tokens === null) return [];
  const node = tokens as Record<string, unknown>;
  if (node.$type === "color" && "$value" in node) return [prefix];
  return Object.entries(node)
    .filter(([key]) => !key.startsWith("$"))
    .flatMap(([key, child]) => colorPaths(child, prefix ? `${prefix}.${key}` : key));
}

/** The checks the draft declares about itself. */
export function readChecks(tokens: unknown): TokenChecks {
  const extensions = (tokens as { $extensions?: Record<string, unknown> }).$extensions;
  const checks = extensions?.[CHECKS_KEY] as TokenChecks | undefined;
  if (!checks || !Array.isArray(checks.contrast) || !Array.isArray(checks.distinct)) {
    throw new Error(`$extensions["${CHECKS_KEY}"] must hold "contrast" and "distinct" lists`);
  }
  return checks;
}

function toLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function hexToLinear(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return [toLinear((n >> 16) & 255), toLinear((n >> 8) & 255), toLinear(n & 255)];
}

/** WCAG 2.x relative luminance. */
export function luminance(hex: string): number {
  const [r, g, b] = hexToLinear(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.x contrast ratio, 1–21. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Composites `fg` at `alpha` over `bg` per 8-bit channel, as a browser draws rgba() over a colour. */
export function composite(fg: string, bg: string, alpha: number): string {
  const channels = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  const [f, b] = [channels(fg), channels(bg)];
  return `#${f
    .map((c, i) =>
      Math.round(alpha * c + (1 - alpha) * b[i])
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

function simulate(rgb: Rgb, vision: Vision): Rgb {
  if (vision === "normal") return rgb;
  const m = MACHADO[vision];
  return [0, 1, 2].map((i) => m[i][0] * rgb[0] + m[i][1] * rgb[1] + m[i][2] * rgb[2]) as Rgb;
}

function oklab([r, g, b]: Rgb): Rgb {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** OKLab distance ×100 between two colours, as seen with the given vision type. */
export function deltaE(a: string, b: string, vision: Vision = "normal"): number {
  const [x, y] = [a, b].map((hex) => oklab(simulate(hexToLinear(hex), vision)));
  return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

/** The smallest separation across normal vision and the three simulated deficiencies. */
export function worstDeltaE(a: string, b: string): { value: number; vision: Vision } {
  return VISIONS.map((vision) => ({ value: deltaE(a, b, vision), vision })).reduce((worst, c) =>
    c.value < worst.value ? c : worst,
  );
}

/** Evaluates every declared check; returns one readable line per failure (empty when all pass). */
export function failures(tokens: unknown, checks: TokenChecks): string[] {
  const out: string[] = [];
  for (const c of checks.contrast) {
    const fg = resolveColor(tokens, c.fg);
    for (const path of c.on) {
      const ratio = contrastRatio(fg, resolveColor(tokens, path));
      if (ratio < c.min || (c.max !== undefined && ratio > c.max)) {
        const range = c.max === undefined ? `>= ${c.min}` : `${c.min}–${c.max}`;
        out.push(`contrast ${c.fg} on ${path} = ${ratio.toFixed(2)}, needs ${range} (${c.why})`);
      }
    }
  }
  for (const d of checks.distinct) {
    const b = resolveColor(tokens, d.b);
    const a = d.alpha === undefined ? resolveColor(tokens, d.a) : composite(resolveColor(tokens, d.a), b, d.alpha);
    const worst = worstDeltaE(a, b);
    if (worst.value < d.minDeltaE) {
      out.push(
        `distinct ${d.a} vs ${d.b} = ${worst.value.toFixed(1)} (${worst.vision}), needs >= ${d.minDeltaE} (${d.why})`,
      );
    }
  }
  return out;
}
