import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  colorPaths,
  composite,
  contrastRatio,
  deltaE,
  failures,
  readChecks,
  resolveColor,
  worstDeltaE,
} from "./design-tokens";

const DRAFT = resolve(__dirname, "../../docs/design/tokens.draft.json");

function loadDraft(): Record<string, unknown> {
  return JSON.parse(readFileSync(DRAFT, "utf8")) as Record<string, unknown>;
}

/** Replaces one token's $value in a copy of the draft. */
function withValue(tokens: Record<string, unknown>, path: string, value: string): Record<string, unknown> {
  const copy = structuredClone(tokens);
  let node = copy as Record<string, unknown>;
  for (const key of path.split(".")) node = node[key] as Record<string, unknown>;
  node.$value = value;
  return copy;
}

describe("colour maths", () => {
  it("matches known WCAG contrast ratios", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
    expect(contrastRatio("#767676", "#ffffff")).toBeCloseTo(4.54, 2);
  });

  it("composites like rgba() over a solid colour", () => {
    expect(composite("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(composite("#ff0000", "#0000ff", 1)).toBe("#ff0000");
    expect(composite("#ff0000", "#0000ff", 0)).toBe("#0000ff");
  });

  it("measures colour distance, and red/green collapse under deuteranopia", () => {
    expect(deltaE("#123456", "#123456")).toBe(0);
    expect(deltaE("#000000", "#ffffff")).toBeCloseTo(100, 0);
    expect(deltaE("#d43c3c", "#3c9a3c", "deutan")).toBeLessThan(deltaE("#d43c3c", "#3c9a3c") / 2);
  });
});

describe("tokens.draft.json", () => {
  const tokens = loadDraft();
  const checks = readChecks(tokens);

  it("resolves every colour token, aliases included, to #rrggbb", () => {
    const paths = colorPaths(tokens);
    expect(paths.length).toBeGreaterThan(40);
    for (const path of paths) expect(resolveColor(tokens, path), path).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("declares checks for both themes and the board", () => {
    const referenced = [
      ...checks.contrast.flatMap((c) => [c.fg, ...c.on]),
      ...checks.distinct.flatMap((d) => [d.a, d.b]),
    ];
    for (const scope of ["color.graphite.", "color.paper.", "color.board."]) {
      expect(
        referenced.some((p) => p.startsWith(scope)),
        scope,
      ).toBe(true);
    }
  });

  it("passes every contrast and colour-vision check it declares", () => {
    expect(failures(tokens, checks)).toEqual([]);
  });

  it("fails loudly when a colour breaks a check", () => {
    const broken = withValue(tokens, "color.graphite.text.muted", "#3a3e44");
    expect(failures(broken, checks).some((line) => line.includes("color.graphite.text.muted"))).toBe(true);
  });

  it("records why the accent is mint: it keeps far more distance from the amber warning than any lime", () => {
    const warning = resolveColor(tokens, "color.graphite.state.warning");
    const mint = worstDeltaE(resolveColor(tokens, "color.brand.accent"), warning);
    expect(mint.value).toBeGreaterThanOrEqual(12);
    // Muted lime, a darker lime, electric lime, and the lime Lichess uses for its last-move highlight.
    for (const lime of ["#c1e975", "#bbe26e", "#b9f55d", "#9bc700"]) {
      const worst = worstDeltaE(lime, warning);
      expect(worst.vision, lime).toBe("deutan");
      expect(worst.value, lime).toBeLessThan(mint.value - 3);
    }
  });
});
