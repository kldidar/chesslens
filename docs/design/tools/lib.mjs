/**
 * Shared helpers for the design renderers (render-board.mjs, render-screens.mjs): the token draft,
 * fonts, the pinned cburnett pieces, lucide icons and a token-driven board.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const repo = resolve(here, "../../..");
export const cache = join(tmpdir(), "chesslens-design-board");
const require = createRequire(join(repo, "frontend/package.json"));
export const { chromium } = require("playwright");

export const tokens = JSON.parse(readFileSync(join(repo, "docs/design/tokens.draft.json"), "utf8"));

// ---------- fonts ----------
function fontPackage(name, version) {
  const dir = join(cache, `${name}@${version}`);
  if (!existsSync(join(dir, "package/index.css"))) {
    mkdirSync(dir, { recursive: true });
    const tgz = execFileSync("npm", ["pack", "--silent", "--ignore-scripts", `@fontsource-variable/${name}@${version}`, "--pack-destination", dir], { encoding: "utf8" }).trim().split("\n").pop();
    execFileSync("tar", ["-xzf", join(dir, tgz), "-C", dir]);
  }
  return pathToFileURL(join(dir, "package/index.css")).href;
}

/** Stylesheet URLs for Geologica and Literata (fetched with `npm pack`) and the frontend's JetBrains Mono. */
export function fontStylesheets() {
  return [
    fontPackage("geologica", "6.0.0"),
    fontPackage("literata", "6.0.0"),
    pathToFileURL(join(repo, "frontend/node_modules/@fontsource-variable/jetbrains-mono/index.css")).href,
  ];
}

/** Fails when a font did not load, so a plate never ships with a fallback face. */
export async function assertFontsLoaded(page) {
  await page.evaluate(() => document.fonts.ready);
  const failed = await page.evaluate(() => [...document.fonts].filter((f) => f.status === "error").map((f) => f.family));
  if (failed.length) throw new Error(`Fonts failed to load: ${[...new Set(failed)].join(", ")}`);
}

// ---------- pieces ----------
/**
 * Colin M.L. Burnett's own last revision of each piece (uploaded 2007-01-03), pinned by SHA-1.
 * Later revisions on Commons were uploaded by other contributors; pinning the author's revision keeps the
 * licence unambiguous (the author's BSD-3-Clause option) and the plates reproducible.
 */
const CBURNETT_REVISIONS = {
  "Chess_bdt45.svg": ["9/98/20101006020321%21Chess_bdt45.svg", "5d3598addb9da11011f5e3c85361a6b10805ee16"],
  "Chess_blt45.svg": ["b/b1/20101006020239%21Chess_blt45.svg", "ce7ba142a35dd3ca6b46ffa54cf8f1026d2a22d8"],
  "Chess_kdt45.svg": ["f/f0/20101006015832%21Chess_kdt45.svg", "bcb92de2513541f6fb1b51605b59d91799d9ca7b"],
  "Chess_klt45.svg": ["4/42/20101006015721%21Chess_klt45.svg", "3e10903ac5f0a37584c1b1a383abcabeac588276"],
  "Chess_ndt45.svg": ["e/ef/20101006020140%21Chess_ndt45.svg", "d4c45f4450229c38a56578e84563475a73f6b1ef"],
  "Chess_nlt45.svg": ["7/70/20101006020054%21Chess_nlt45.svg", "a7660e97869c127ac2b8103e61a5332a44800c25"],
  "Chess_pdt45.svg": ["c/c7/20101006020440%21Chess_pdt45.svg", "6d097283a843b065980f802c8ed64efce27edc8e"],
  "Chess_plt45.svg": ["4/45/20101006020358%21Chess_plt45.svg", "1325d83948cef24dba779e080648135e04d99745"],
  "Chess_qdt45.svg": ["4/47/20101006020010%21Chess_qdt45.svg", "a1082cde5c86104d8d5f0e4398439b8da9ec086c"],
  "Chess_qlt45.svg": ["1/15/20101006015920%21Chess_qlt45.svg", "17a554bd078c697b0d4685a3740aa9e9e4092251"],
  "Chess_rdt45.svg": ["f/ff/20101006020629%21Chess_rdt45.svg", "b66a2d4a3e36acda44ea1acc99f90ca19dac1d99"],
  "Chess_rlt45.svg": ["7/72/20101006020544%21Chess_rlt45.svg", "62121a4770d82a4093254a0efdf3304cfaebb087"],
};

export function commonsPieces() {
  const dir = join(cache, "commons-cburnett-2007");
  mkdirSync(dir, { recursive: true });
  const pieces = {};
  for (const [file, [archivePath, sha1]] of Object.entries(CBURNETT_REVISIONS)) {
    const path = join(dir, file);
    if (!existsSync(path)) {
      const url = `https://upload.wikimedia.org/wikipedia/commons/archive/${archivePath}`;
      execFileSync("curl", ["-sfL", "--retry", "3", "--retry-max-time", "90", "--max-time", "30", "-A", "ChessLens design docs renderer", "-o", path, url]);
    }
    const bytes = readFileSync(path);
    const actual = createHash("sha1").update(bytes).digest("hex");
    if (actual !== sha1) throw new Error(`${file}: SHA-1 ${actual} does not match the pinned revision; delete ${path} and retry`);
    const [, kind, side] = /^Chess_([kqrbnp])([ld])t45\.svg$/.exec(file);
    pieces[(side === "l" ? "w" : "b") + kind.toUpperCase()] = bytes.toString("utf8");
  }
  return pieces;
}

// ---------- icons ----------
/** A lucide icon (ISC) as inline SVG, read from the frontend's installed lucide-react. */
export function icon(name, { size = 20, stroke = "currentColor", width = 1.75, label } = {}) {
  const src = readFileSync(join(repo, `frontend/node_modules/lucide-react/dist/esm/icons/${name}.mjs`), "utf8");
  const nodes = [...src.matchAll(/\[\s*"(\w+)",\s*\{([^}]*)\}\s*\]/g)].map(([, tag, attrs]) => {
    const kept = [...attrs.matchAll(/(\w+): "([^"]*)"/g)].filter(([, k]) => k !== "key").map(([, k, v]) => `${k}="${v}"`);
    return `<${tag} ${kept.join(" ")}/>`;
  });
  if (!nodes.length) throw new Error(`lucide icon ${name} has no shapes`);
  const a11y = label ? `role="img" aria-label="${label}"` : `aria-hidden="true"`;
  return `<svg ${a11y} width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${nodes.join("")}</svg>`;
}

// ---------- tokens ----------
export function node(path) {
  return path.split(".").reduce((n, k) => n[k], tokens);
}
export function color(path) {
  const v = node(path).$value;
  const alias = /^\{(.+)\}$/.exec(v);
  return alias ? color(alias[1]) : v;
}
export const T = (theme) => (role) => color(`color.${theme}.${role}`);
export const B = (role) => color(`color.board.${role}`);
export const fontFamily = (k) => node(`font.family.${k}`).$value.map((f) => (f.includes(" ") || /\d/.test(f) ? `'${f}'` : f)).join(", ");

// ---------- chess helpers ----------
export const FILES = "abcdefgh";
export function parseFen(fen) {
  const squares = {};
  fen.split(" ")[0].split("/").forEach((row, r) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) f += Number(ch);
      else {
        squares[`${FILES[f]}${8 - r}`] = (ch === ch.toUpperCase() ? "w" : "b") + ch.toUpperCase();
        f += 1;
      }
    }
  });
  return squares;
}
export const isLight = (sq) => (FILES.indexOf(sq[0]) + Number(sq[1])) % 2 === 0;
export const xy = (sq) => [FILES.indexOf(sq[0]) + 0.5, 8 - Number(sq[1]) + 0.5];

/** Paints the outline-and-fill originals with the board tokens. The 2007 files use named and hex colours. */
export function recolor(svg) {
  const paint = { black: B("piece.black-fill"), white: B("piece.white-fill") };
  const tone = (v) => (/^(black|#000|#000000)$/i.test(v) ? paint.black : /^(white|#fff|#ffffff)$/i.test(v) ? paint.white : v);
  return svg
    .replace(/<\?xml[^>]*>/, "")
    .replace(/<!DOCTYPE[^>]*>/, "")
    .replace(/<sodipodi:namedview[\s\S]*?(\/>|<\/sodipodi:namedview>)/, "")
    .replace(/<metadata[\s\S]*?<\/metadata>/, "")
    .replace(/\b(fill|stroke)\s*:\s*([#\w]+)/g, (_, prop, v) => `${prop}:${tone(v)}`)
    .replace(/\b(fill|stroke)="([#\w]+)"/g, (_, prop, v) => `${prop}="${tone(v)}"`);
}

export function reticlePath(x, y, size, arm) {
  const [l, t, r, b] = [x, y, x + size, y + size];
  return `M${l} ${t + arm}V${t}H${l + arm} M${r - arm} ${t}H${r}V${t + arm} M${r} ${b - arm}V${b}H${r - arm} M${l + arm} ${b}H${l}V${b - arm}`;
}

/**
 * A board with outside coordinate rails, highlights, arrows and the lens reticle.
 * `size` is a number of pixels or a CSS length (for example "var(--board)").
 */
export function board({ fen, size, lastMove = [], arrows = [], reticle, check, theme, pieces, rails = true }) {
  const t = T(theme);
  const css = typeof size === "number" ? `${size}px` : size;
  const sqLen = typeof size === "number" ? `${size / 8}px` : `calc(${size} / 8)`;
  const squares = parseFen(fen);
  let cells = "";
  for (let r = 8; r >= 1; r -= 1) {
    for (const f of FILES) {
      const s = `${f}${r}`;
      const tone = isLight(s) ? "light" : "dark";
      let bg = B(`square.${tone}`);
      if (lastMove.includes(s)) bg = B(`highlight.${tone}`);
      if (check === s) bg = B(`check.${tone}`);
      const piece = squares[s] ? `<div class="pc">${recolor(pieces[squares[s]])}</div>` : "";
      cells += `<div class="sq" style="background:${bg}">${piece}</div>`;
    }
  }
  const arrowSvg = arrows
    .map(({ from, to, role }) => {
      const [x1, y1] = xy(from);
      const [x2, y2] = xy(to);
      const len = Math.hypot(x2 - x1, y2 - y1);
      const [ux, uy] = [(x2 - x1) / len, (y2 - y1) / len];
      const head = 0.42;
      const [ex, ey] = [x2 - ux * head, y2 - uy * head];
      const [px, py] = [-uy, ux];
      const c = B(`arrow.${role}`);
      return `<g opacity="0.9" fill="${c}" stroke="${c}"><line x1="${x1 + ux * 0.18}" y1="${y1 + uy * 0.18}" x2="${ex}" y2="${ey}" stroke-width="0.17" stroke-linecap="round"/><path d="M${x2 - ux * 0.08} ${y2 - uy * 0.08} L${ex + px * 0.27} ${ey + py * 0.27} L${ex - px * 0.27} ${ey - py * 0.27}Z" stroke="none"/></g>`;
    })
    .join("");
  const ret = reticle
    ? (() => {
        const [cx, cy] = xy(reticle);
        const p = reticlePath(cx - 0.5 + 0.06, cy - 0.5 + 0.06, 0.88, 0.26);
        return `<path d="${p}" fill="none" stroke="${B("square.light")}" stroke-width="0.11" stroke-linecap="square"/><path d="${p}" fill="none" stroke="${B("piece.black-fill")}" stroke-width="0.06" stroke-linecap="square"/>`;
      })()
    : "";
  const grid = `<div class="board" style="width:${css};height:${css}">${cells}
      <svg class="overlay" viewBox="0 0 8 8">${arrowSvg}${ret}</svg></div>`;
  if (!rails) return `<div class="board-wrap no-rails" style="--sq:${sqLen};--frame:${t("line.control")}">${grid}</div>`;
  const files = FILES.split("").map((f) => `<span>${f}</span>`).join("");
  const ranks = [8, 7, 6, 5, 4, 3, 2, 1].map((n) => `<span>${n}</span>`).join("");
  return `<div class="board-wrap" style="--sq:${sqLen};--rail:${t("text.muted")};--frame:${t("line.control")}">
    <div class="ranks">${ranks}</div>
    ${grid}
    <div></div><div class="files">${files}</div></div>`;
}

export function evalBar(win, height, theme) {
  const t = T(theme);
  const white = Math.max(0, Math.min(100, win));
  const h = typeof height === "number" ? `${height}px` : height;
  return `<div class="evalbar" style="height:${h};background:${B("piece.black-fill")};border:1px solid ${t("line.control")}">
    <div style="height:${white}%;background:${B("square.light")}"></div></div>`;
}

export function evalText(e) {
  if (e.mate === 0) return "#"; // checkmate on the board: there is nothing left to evaluate
  if (e.mate !== null && e.mate !== undefined) return `${e.mate > 0 ? "" : "−"}M${Math.abs(e.mate)}`;
  const v = e.cp / 100;
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}`;
}

// Informant-style annotation symbols. Best moves get a mark but no symbol.
export const NAG = { best: "", excellent: "!", good: "", forced: "□", inaccuracy: "?!", mistake: "?", blunder: "??" };

/** The report's win_before / win_after are relative to the side that moved; charts use White's chances. */
export const whiteWin = (m, key) => (m.color === "white" ? m[key] : 100 - m[key]);

/** Mark B (DESIGN_DIRECTION §11): the reticle around a single studied square. */
export function markB(size, { bracket, mint, tile }) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true">${tile ? `<rect width="32" height="32" rx="7" fill="${tile}"/>` : ""}
    <path d="M5.5 11.5V5.5h6 M20.5 5.5h6v6 M26.5 20.5v6h-6 M11.5 26.5h-6v-6" fill="none" stroke="${bracket}" stroke-width="2.5" stroke-linecap="square"/>
    <rect x="11" y="11" width="10" height="10" fill="${mint}"/></svg>`;
}
