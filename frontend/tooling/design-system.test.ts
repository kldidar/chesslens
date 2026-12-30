// @vitest-environment node
/**
 * Keeps the interface on the design system (docs/design/DESIGN_SYSTEM.md, ADR-0016).
 *
 * tokens.css resets Tailwind's default palette, type scale, radii and shadows, so a default class such as
 * `text-sm` or `bg-white` no longer produces any CSS: it fails silently, as unstyled text. This test turns
 * that into a build failure, and also catches the patterns the direction bans (DESIGN_DIRECTION §12).
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { CANVAS } from "../src/styles/tokens.gen";
import { FRONTEND } from "./generated";

const SRC = join(FRONTEND, "src");
const GENERATED = new Set(["styles/tokens.gen.ts", "styles/tokens.css"]);

function sourceFiles(dir = SRC): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const FILES = sourceFiles()
  .map((path) => ({ path: relative(SRC, path), text: readFileSync(path, "utf8") }))
  .filter(({ path }) => !GENERATED.has(path) && !path.startsWith("i18n/messages/"));

const PALETTE =
  "white|black|slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const COLOUR_UTILITIES = "bg|text|border|ring|fill|stroke|divide|outline|from|to|via|decoration|accent|caret|shadow";

/** Each rule: what it catches, and why the code must not contain it. */
const BANNED: { name: string; pattern: RegExp; why: string }[] = [
  {
    name: "a Tailwind default colour",
    pattern: new RegExp(
      `(?<![\\w-])(?:[a-z-]+:)*(?:${COLOUR_UTILITIES})-(?:${PALETTE})(?:-\\d{2,3})?(?:/[\\w.[\\]]+)?(?![\\w-])`,
    ),
    why: "the default palette is reset; use a role (bg-surface, text-secondary, border-hairline…)",
  },
  {
    name: "a pre-Day-10 palette class",
    pattern: /(?<![\w-])(?:[a-z-]+:)*[a-z]+-(?:ink|fog|lens)-\d{2,3}(?![\w-])/,
    why: "the ink, fog and lens scales were replaced by the token roles",
  },
  {
    name: "a Tailwind default text size",
    pattern: /(?<![\w-])(?:[a-z-]+:)*text-(?:xs|sm|base|lg|[2-9]?xl)(?![\w-])/,
    why: "the type scale is reset; use a type role (text-body-ui, text-label, text-title…)",
  },
  {
    name: "a radius above the scale",
    pattern: /(?<![\w-])(?:[a-z-]+:)*rounded(?:-[trbl]{1,2})?-(?:xl|2xl|3xl|4xl)(?![\w-])/,
    why: "corners stop at radius-lg (10 px)",
  },
  {
    name: "a default or arbitrary shadow",
    pattern: /(?<![\w-])(?:[a-z-]+:)*shadow-(?:2xs|xs|sm|md|lg|xl|2xl|inner|\[)/,
    why: "only floating layers have a shadow, and it is shadow-popover",
  },
  {
    name: "a gradient",
    pattern: /bg-gradient-|bg-linear-|bg-radial|linear-gradient\(|radial-gradient\(/,
    why: "surfaces are flat (DESIGN_DIRECTION §12)",
  },
  {
    name: "a looping animation",
    pattern: /(?<![\w-])animate-(?:pulse|bounce|ping)(?![\w-])/,
    why: "motion confirms a change and never loops; skeletons are static",
  },
  {
    name: "an eyebrow label",
    pattern: /["'\s`]eyebrow["'\s`]/,
    why: "labels above titles were removed (DESIGN_DIRECTION §12)",
  },
  {
    name: "the display face class",
    pattern: /(?<![\w-])font-display(?![\w-])/,
    why: "the interface has one sans (Geologica) and one reading face (Literata)",
  },
  {
    name: "a hard-coded colour",
    pattern: /["'`]#[0-9a-fA-F]{3,8}["'`]|rgba?\(\s*\d/,
    why: "colours come from tokens.json through tokens.css or tokens.gen.ts",
  },
  {
    name: "backdrop blur",
    pattern: /(?<![\w-])backdrop-blur/,
    why: "no glass: bars and layers are solid surfaces",
  },
];

describe("design-system usage", () => {
  it("scans the interface code", () => {
    expect(FILES.length).toBeGreaterThan(50);
  });

  it.each(BANNED)("has no $name", ({ pattern, why }) => {
    const hits = FILES.flatMap(({ path, text }) =>
      text.split("\n").flatMap((line, i) => (pattern.test(line) ? [`${path}:${i + 1}: ${line.trim()}`] : [])),
    );
    expect(hits, `Not allowed: ${why}`).toEqual([]);
  });

  const css = readFileSync(join(SRC, "styles/tokens.css"), "utf8");
  const colours = new Set([...css.matchAll(/--color-([a-z0-9-]+):/g)].map((m) => m[1]));

  it("names only colour roles that exist in var()", () => {
    const used = FILES.flatMap(({ path, text }) =>
      [...text.matchAll(/var\(--color-([a-z0-9-]+)\)/g)].map((m) => ({ path, role: m[1] ?? "" })),
    );
    expect(used.length).toBeGreaterThan(0);
    expect(used.filter(({ role }) => !colours.has(role))).toEqual([]);
  });

  it("names only colour roles that exist in classes", () => {
    // A colour class with an unknown name generates no CSS at all. The words below are the same prefixes'
    // non-colour utilities (alignment, sides, styles), the type roles, and Tailwind's literal colours.
    const typeRoles = [...css.matchAll(/--text-([a-z0-9-]+):/g)]
      .map((m) => m[1] ?? "")
      .filter((r) => !r.includes("--"));
    const literal = ["transparent", "current", "inherit"];
    const notColour: Record<string, string[]> = {
      text: [
        ...typeRoles,
        "left",
        "center",
        "right",
        "justify",
        "start",
        "end",
        "balance",
        "pretty",
        "wrap",
        "nowrap",
        "ellipsis",
        "clip",
      ],
      border: [
        "t",
        "b",
        "l",
        "r",
        "x",
        "y",
        "s",
        "e",
        "solid",
        "dashed",
        "dotted",
        "double",
        "none",
        "hidden",
        "collapse",
        "separate",
      ],
      ring: ["inset"],
      fill: ["none"],
      stroke: ["none"],
      outline: ["none", "hidden", "dashed", "dotted", "double", "solid", "offset"],
      divide: ["x", "y", "solid", "dashed", "dotted", "none"],
      bg: [
        "none",
        "fixed",
        "local",
        "scroll",
        "clip",
        "origin",
        "repeat",
        "no",
        "cover",
        "contain",
        "center",
        "top",
        "bottom",
        "left",
        "right",
        "auto",
      ],
    };
    const pattern =
      /(?<![\w$-])(?:[a-z0-9-]+:)*(bg|text|border|ring|fill|stroke|outline|divide)-([a-z][a-z0-9-]*)(?:\/[\w.[\]]+)?(?![\w-])/g;
    const unknown = FILES.flatMap(({ path, text }) =>
      [...text.matchAll(pattern)].flatMap(([match, kind = "", name = ""]) => {
        const allowed = notColour[kind] ?? [];
        const known =
          colours.has(name) ||
          literal.includes(name) ||
          allowed.includes(name) ||
          allowed.includes(name.split("-")[0] ?? "");
        return known ? [] : [`${path}: ${match}`];
      }),
    );
    expect(unknown).toEqual([]);
  });
});

describe("the page shell", () => {
  const html = readFileSync(join(FRONTEND, "index.html"), "utf8");

  it("paints the Graphite canvas before the app loads", () => {
    expect(html).toContain('data-theme="graphite"');
    expect(html).toMatch(new RegExp(`<meta name="theme-color" content="${CANVAS.graphite}"`));
    expect(html).toContain('<meta name="color-scheme" content="dark light"');
  });

  it("runs the appearance script from a file, before the stylesheet matters", () => {
    expect(html).toMatch(/<script src="\/appearance\.js"><\/script>/);
    expect(html).not.toMatch(/<script>(?!<\/script>)/);
  });

  it("links the generated icons", () => {
    for (const icon of ["/favicon.ico", "/favicon.svg", "/apple-touch-icon.png", "/site.webmanifest"]) {
      expect(html).toContain(`href="${icon}"`);
    }
  });
});
