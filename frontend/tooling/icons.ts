/**
 * The favicon set, drawn from the mark's rectangles (src/lib/mark.ts) in the token colours.
 *
 * The mark is made of axis-aligned rectangles, so a small supersampling rasteriser draws it exactly and
 * the same way on every machine: no browser, no image library. PNGs are RGBA; the ICO file holds PNG
 * entries, which every browser that still asks for favicon.ico understands.
 */
import { crc32, deflateSync } from "node:zlib";
import { MARK_SMALL, markFor, rectsPath, type MarkGeometry, type Rect } from "../src/lib/mark.ts";
import { resolveColor } from "./design-tokens.ts";
import type { Tokens } from "./tokens.ts";

interface Shape {
  colour: string;
  /** True when the point (in pixels) is inside the shape. */
  inside: (x: number, y: number) => boolean;
}

const inRect = (r: Rect) => (x: number, y: number) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
const inAny = (rects: Rect[]) => (x: number, y: number) => rects.some((r) => inRect(r)(x, y));

function inRoundedRect(size: number, radius: number) {
  return (x: number, y: number) => {
    const cx = Math.min(Math.max(x, radius), size - radius);
    const cy = Math.min(Math.max(y, radius), size - radius);
    return x >= 0 && y >= 0 && x < size && y < size && (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2;
  };
}

const scaleRect = (r: Rect, k: number, offset: number): Rect => ({
  x: r.x * k + offset,
  y: r.y * k + offset,
  w: r.w * k,
  h: r.h * k,
});

function hexRgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Draws shapes in order with `samples`² samples per pixel; returns RGBA bytes, row by row. */
export function rasterize(size: number, shapes: Shape[], samples: number): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  const step = 1 / samples;
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      // Premultiplied "over" compositing of each shape's coverage.
      let [r, g, b, a] = [0, 0, 0, 0];
      for (const shape of shapes) {
        let hits = 0;
        for (let sy = 0; sy < samples; sy += 1) {
          for (let sx = 0; sx < samples; sx += 1) {
            if (shape.inside(px + (sx + 0.5) * step, py + (sy + 0.5) * step)) hits += 1;
          }
        }
        const cover = hits / (samples * samples);
        if (!cover) continue;
        const [cr, cg, cb] = hexRgb(shape.colour);
        r = cr * cover + r * (1 - cover);
        g = cg * cover + g * (1 - cover);
        b = cb * cover + b * (1 - cover);
        a = cover + a * (1 - cover);
      }
      const i = (py * size + px) * 4;
      out[i] = a ? Math.round(r / a) : 0;
      out[i + 1] = a ? Math.round(g / a) : 0;
      out[i + 2] = a ? Math.round(b / a) : 0;
      out[i + 3] = Math.round(a * 255);
    }
  }
  return out;
}

function chunk(type: string, data: Uint8Array): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

/** A PNG (RGBA, 8 bits per channel, no filtering) from rasterize()'s output. */
export function encodePng(size: number, rgba: Uint8Array): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8); // bit depth 8, colour type RGBA, deflate, no filter set, no interlace
  const rows = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y += 1) {
    rows[y * (size * 4 + 1)] = 0; // filter type: none
    rows.set(rgba.subarray(y * size * 4, (y + 1) * size * 4), y * (size * 4 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", new Uint8Array()),
  ]);
}

/** An ICO file whose entries are PNGs. */
export function encodeIco(images: { size: number; png: Buffer }[]): Buffer {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(images.length, 4);
  let offset = 6 + 16 * images.length;
  const entries = images.map(({ size, png }) => {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt16LE(1, 4); // colour planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += png.length;
    return entry;
  });
  return Buffer.concat([header, ...entries, ...images.map((i) => i.png)]);
}

interface Palette {
  tile: string;
  brackets: string;
  square: string;
}

/** The mark on a Graphite tile: readable on any browser chrome, light or dark. */
function graphite(tokens: Tokens): Palette {
  return {
    tile: resolveColor(tokens, "color.graphite.bg.canvas"),
    brackets: resolveColor(tokens, "color.graphite.text.primary"),
    square: resolveColor(tokens, "color.graphite.accent.text"),
  };
}

/**
 * Draws the mark at `size` px. `markShare` is the part of the icon the mark's grid takes. A rounded
 * tile (`radius` > 0) leaves the corners transparent; radius 0 fills the whole square, for platforms that
 * cut their own shape (iOS, Android adaptive icons).
 */
export function markIcon(tokens: Tokens, size: number, { markShare, radius }: { markShare: number; radius: number }) {
  const colours = graphite(tokens);
  const geometry: MarkGeometry = markFor(size * markShare);
  const k = (size * markShare) / geometry.grid;
  const offset = (size - size * markShare) / 2;
  const shapes: Shape[] = [
    {
      colour: colours.tile,
      inside: radius ? inRoundedRect(size, radius) : (x, y) => x >= 0 && y >= 0 && x < size && y < size,
    },
    // The brackets are one shape: sampling their union avoids seams where two rectangles meet.
    { colour: colours.brackets, inside: inAny(geometry.brackets.map((r) => scaleRect(r, k, offset))) },
    { colour: colours.square, inside: inRect(scaleRect(geometry.square, k, offset)) },
  ];
  return encodePng(size, rasterize(size, shapes, size <= 64 ? 8 : 4));
}

/**
 * The SVG favicon has no tile: it follows the browser's colour scheme instead, with the Paper colours on a
 * light tab strip and the Graphite colours on a dark one. It uses the hinted 16-unit drawing.
 */
export function faviconSvg(tokens: Tokens): string {
  const c = (path: string) => resolveColor(tokens, path);
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">',
    `<style>.b{fill:${c("color.paper.text.primary")}}.s{fill:${c("color.paper.accent.text")}}`,
    `@media (prefers-color-scheme:dark){.b{fill:${c("color.graphite.text.primary")}}.s{fill:${c("color.graphite.accent.text")}}}</style>`,
    `<path class="b" d="${rectsPath(MARK_SMALL.brackets)}"/>`,
    `<path class="s" d="${rectsPath([MARK_SMALL.square])}"/>`,
    "</svg>",
    "",
  ].join("\n");
}

export function webManifest(tokens: Tokens): string {
  const canvas = resolveColor(tokens, "color.graphite.bg.canvas");
  return `${JSON.stringify(
    {
      name: "ChessLens",
      short_name: "ChessLens",
      start_url: "/",
      display: "standalone",
      background_color: canvas,
      theme_color: canvas,
      icons: [
        { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any maskable" },
        { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
      ],
    },
    null,
    2,
  )}\n`;
}

/** Every icon file, by its path under public/. */
export function iconFiles(tokens: Tokens): Record<string, Buffer | string> {
  // Favicons: the hinted drawing fills a rounded tile edge to edge (sharp at 16 and 32 px).
  const favicon = (size: number) => markIcon(tokens, size, { markShare: 1, radius: size * 0.1875 });
  // Home-screen icons: full bleed, the master drawing kept inside the maskable safe zone (the middle 80 %).
  const homeScreen = (size: number, share: number) => markIcon(tokens, size, { markShare: share, radius: 0 });
  return {
    "favicon.svg": faviconSvg(tokens),
    "favicon.ico": encodeIco([16, 32].map((size) => ({ size, png: favicon(size) }))),
    "apple-touch-icon.png": homeScreen(180, 0.75),
    "icon-192.png": homeScreen(192, 0.68),
    "icon-512.png": homeScreen(512, 0.68),
    "site.webmanifest": webManifest(tokens),
  };
}
