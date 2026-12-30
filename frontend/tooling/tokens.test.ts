// @vitest-environment node
import { readFileSync } from "node:fs";
import { relative } from "node:path";
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { MARK, MARK_SMALL } from "../src/lib/mark";
import { generatedFiles, readTokens, REPO } from "./generated";
import { encodeIco, encodePng, rasterize } from "./icons";
import { roleName, themeColours, tokensCss, typeRoles } from "./tokens";

/** The RGBA rows of a PNG, so two encodings of the same picture compare equal. */
function pngPixels(png: Buffer): Buffer {
  const parts: Buffer[] = [];
  for (let at = 8; at < png.length;) {
    const length = png.readUInt32BE(at);
    if (png.toString("ascii", at + 4, at + 8) === "IDAT") parts.push(png.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  return inflateSync(Buffer.concat(parts));
}

function icoImages(ico: Buffer): { size: number; pixels: Buffer }[] {
  return Array.from({ length: ico.readUInt16LE(4) }, (_, i) => {
    const entry = 6 + 16 * i;
    const [length, offset] = [ico.readUInt32LE(entry + 8), ico.readUInt32LE(entry + 12)];
    return { size: ico[entry] || 256, pixels: pngPixels(ico.subarray(offset, offset + length)) };
  });
}

describe("generated token files", () => {
  it("are up to date with docs/design/tokens.json (run `npm run tokens` after changing it)", async () => {
    const files = await generatedFiles();
    expect(files.size).toBeGreaterThanOrEqual(9);
    for (const [path, expected] of files) {
      const name = relative(REPO, path);
      const committed = readFileSync(path);
      if (path.endsWith(".png")) {
        expect(pngPixels(committed).equals(pngPixels(expected as Buffer)), name).toBe(true);
      } else if (path.endsWith(".ico")) {
        expect(icoImages(committed), name).toEqual(icoImages(expected as Buffer));
      } else {
        expect(committed.toString("utf8"), `${name} is stale: run npm run tokens`).toBe(expected);
      }
    }
  }, 30_000);
});

describe("tokens.css", () => {
  const tokens = readTokens();

  it("gives every colour role a CSS name, and Paper overrides every Graphite role", () => {
    const graphite = themeColours(tokens, "graphite").map(([name]) => name);
    const paper = themeColours(tokens, "paper").map(([name]) => name);
    expect(paper).toEqual(graphite);
    expect(new Set(graphite).size).toBe(graphite.length);
    expect(graphite).toEqual(expect.arrayContaining(["canvas", "primary", "accent-ink", "q-blunder", "chart-cursor"]));
  });

  it("names roles predictably and refuses a group it has no name for", () => {
    expect(roleName("bg.surface")).toBe("surface");
    expect(roleName("line.subtle")).toBe("hairline");
    expect(roleName("accent.text")).toBe("accent-ink");
    expect(roleName("quality-text.mistake")).toBe("q-ink-mistake");
    expect(roleName("focus")).toBe("focus");
    expect(() => roleName("glow.outer")).toThrow(/glow/);
  });

  it("resets Tailwind's defaults so only token values exist", () => {
    const css = tokensCss(tokens);
    for (const ns of ["color", "text", "radius", "shadow", "font", "breakpoint"]) {
      expect(css).toContain(`--${ns}-*: initial;`);
    }
    expect(css).toContain('--default-font-feature-settings: "tnum" 1;');
  });

  it("switches to Paper by choice, or by the system setting when the reader chose System", () => {
    const css = tokensCss(tokens);
    expect(css).toMatch(/:root\[data-theme="paper"\] \{\n {2}color-scheme: light;\n {2}--color-sunken: #ede9e1;/);
    expect(css).toMatch(/@media \(prefers-color-scheme: light\) \{\n {2}:root\[data-theme="system"\]/);
  });

  it("turns every duration to 0 under prefers-reduced-motion", () => {
    const reduced = tokensCss(tokens).split("@media (prefers-reduced-motion: reduce)")[1] ?? "";
    for (const name of ["fast", "base", "slow", "emphasis"]) expect(reduced).toContain(`--duration-${name}: 0ms;`);
  });

  it("includes the type roles found on Day 05 (F-05-5) and the Studio columns (F-05-9)", () => {
    const names = typeRoles(tokens).map((r) => r.name);
    expect(names).toEqual(expect.arrayContaining(["lead", "lead-sm", "prose", "eval-readout"]));
    expect(typeRoles(tokens).find((r) => r.name === "lead")).toMatchObject({
      size: 20,
      lineHeight: 31,
      family: "prose",
    });
    const css = tokensCss(tokens);
    expect(css).toContain("--container-studio-moves: 280px;");
    expect(css).toContain("--container-studio-panel: 380px;");
  });
});

describe("icons", () => {
  it("draws a rectangle exactly and blends a half-covered pixel", () => {
    const whole = rasterize(2, [{ colour: "#ff0000", inside: (x) => x < 1 }], 4);
    expect([...whole.subarray(0, 4)]).toEqual([255, 0, 0, 255]);
    expect([...whole.subarray(4, 8)]).toEqual([0, 0, 0, 0]);
    const half = rasterize(1, [{ colour: "#ffffff", inside: (x) => x < 0.5 }], 4);
    expect(half[3]).toBe(128);
  });

  it("writes a valid PNG and an ICO that points at its PNG entries", () => {
    const png = encodePng(1, new Uint8Array([1, 2, 3, 4]));
    expect(png.subarray(1, 4).toString("ascii")).toBe("PNG");
    expect([...pngPixels(png)]).toEqual([0, 1, 2, 3, 4]);
    const ico = encodeIco([{ size: 1, png }]);
    expect(ico.readUInt16LE(2)).toBe(1);
    expect(ico.subarray(ico.readUInt32LE(18)).equals(png)).toBe(true);
  });

  it("keeps the brackets clear of the studied square in both drawings", () => {
    for (const mark of [MARK, MARK_SMALL]) {
      const s = mark.square;
      for (const b of mark.brackets) {
        const overlaps = b.x < s.x + s.w && b.x + b.w > s.x && b.y < s.y + s.h && b.y + b.h > s.y;
        expect(overlaps).toBe(false);
      }
    }
  });
});
