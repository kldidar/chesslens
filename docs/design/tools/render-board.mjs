#!/usr/bin/env node
/**
 * Renders the Day 04 reference-board plates (docs/design/board/*.png) from the token draft.
 *
 *   node docs/design/tools/render-board.mjs
 *
 * Inputs:
 *   docs/design/tokens.draft.json           colours, type, spacing (the single source)
 *   docs/design/board/sample-analysis.json  a real ChessLens analysis of a public-domain game
 *   fonts   npm packages @fontsource-variable/{geologica,literata}@6.0.0 (fetched with `npm pack`
 *           into a temporary folder) and the frontend's installed JetBrains Mono
 *   pieces  Colin M.L. Burnett's originals from Wikimedia Commons (BSD-3-Clause option), fetched
 *           into the same temporary folder and recoloured with the token palette
 * Needs network access the first time, and Playwright's Chromium (installed for the frontend's E2E).
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../../..");
const outDir = join(repo, "docs/design/board");
const cache = join(tmpdir(), "chesslens-design-board");
const require = createRequire(join(repo, "frontend/package.json"));
const { chromium } = require("playwright");

const tokens = JSON.parse(readFileSync(join(repo, "docs/design/tokens.draft.json"), "utf8"));
const sample = JSON.parse(readFileSync(join(outDir, "sample-analysis.json"), "utf8"));

// ---------- inputs ----------
function fontPackage(name, version) {
  const dir = join(cache, `${name}@${version}`);
  if (!existsSync(join(dir, "package/index.css"))) {
    mkdirSync(dir, { recursive: true });
    const tgz = execFileSync("npm", ["pack", "--silent", "--ignore-scripts", `@fontsource-variable/${name}@${version}`, "--pack-destination", dir], { encoding: "utf8" }).trim().split("\n").pop();
    execFileSync("tar", ["-xzf", join(dir, tgz), "-C", dir]);
  }
  return pathToFileURL(join(dir, "package/index.css")).href;
}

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

function commonsPieces() {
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

// ---------- tokens ----------
function node(path) {
  return path.split(".").reduce((n, k) => n[k], tokens);
}
function color(path) {
  const v = node(path).$value;
  const alias = /^\{(.+)\}$/.exec(v);
  return alias ? color(alias[1]) : v;
}
const T = (theme) => (role) => color(`color.${theme}.${role}`);
const B = (role) => color(`color.board.${role}`);

// ---------- chess helpers ----------
const FILES = "abcdefgh";
function parseFen(fen) {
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
const isLight = (sq) => (FILES.indexOf(sq[0]) + Number(sq[1])) % 2 === 0;
const xy = (sq) => [FILES.indexOf(sq[0]) + 0.5, 8 - Number(sq[1]) + 0.5];

/** Paints the outline-and-fill originals with the board tokens. The 2007 files use named and hex colours. */
function recolor(svg) {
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

function reticlePath(x, y, size, arm) {
  const [l, t, r, b] = [x, y, x + size, y + size];
  return `M${l} ${t + arm}V${t}H${l + arm} M${r - arm} ${t}H${r}V${t + arm} M${r} ${b - arm}V${b}H${r - arm} M${l + arm} ${b}H${l}V${b - arm}`;
}

/** A board with outside coordinate rails, highlights, arrows and the lens reticle. */
function board({ fen, size, lastMove = [], arrows = [], reticle, check, theme, pieces }) {
  const t = T(theme);
  const sq = size / 8;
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
  const files = FILES.split("").map((f) => `<span>${f}</span>`).join("");
  const ranks = [8, 7, 6, 5, 4, 3, 2, 1].map((n) => `<span>${n}</span>`).join("");
  return `<div class="board-wrap" style="--sq:${sq}px;--rail:${t("text.muted")};--frame:${t("line.control")}">
    <div class="ranks">${ranks}</div>
    <div class="board" style="width:${size}px;height:${size}px">${cells}
      <svg class="overlay" viewBox="0 0 8 8">${arrowSvg}${ret}</svg></div>
    <div></div><div class="files">${files}</div></div>`;
}

function evalBar(win, height, theme) {
  const t = T(theme);
  const white = Math.max(0, Math.min(100, win));
  return `<div class="evalbar" style="height:${height}px;background:${B("piece.black-fill")};border:1px solid ${t("line.control")}">
    <div style="height:${white}%;background:${B("square.light")}"></div></div>`;
}

function evalText(e) {
  if (e.mate !== null && e.mate !== undefined) return `${e.mate > 0 ? "" : "−"}M${Math.abs(e.mate)}`;
  const v = e.cp / 100;
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}`;
}

// Informant-style annotation symbols. Best moves get a mark but no symbol.
const NAG = { best: "", excellent: "!", good: "", forced: "□", inaccuracy: "?!", mistake: "?", blunder: "??" };

/** The report's win_before / win_after are relative to the side that moved; charts use White's chances. */
const whiteWin = (m, key) => (m.color === "white" ? m[key] : 100 - m[key]);

// ---------- page frame ----------
function page(body, { fonts, width = 1440 }) {
  const g = T("graphite");
  const fam = (k) => node(`font.family.${k}`).$value.map((f) => (f.includes(" ") || /\d/.test(f) ? `'${f}'` : f)).join(", ");
  return `<!doctype html><html><head><meta charset="utf-8">${fonts.map((f) => `<link rel="stylesheet" href="${f}">`).join("")}
<style>
*{box-sizing:border-box} body{margin:0;width:${width}px;background:${g("bg.canvas")};color:${g("text.primary")};font-family:${fam("ui")};font-feature-settings:"tnum" 1}
.ui{font-family:${fam("ui")}} .prose{font-family:${fam("prose")}} .mono{font-family:${fam("mono")}}
.plate{padding:48px 56px 56px}
.plate-title{font-size:28px;line-height:34px;font-weight:620;letter-spacing:-0.01em;margin:0 0 6px}
.plate-sub{font-size:14px;line-height:20px;color:${g("text.secondary")};margin:0 0 32px;max-width:900px}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:0}
.col{padding:32px}
.h{font-size:16px;line-height:22px;font-weight:600;margin:0 0 14px}
.board-wrap{display:grid;grid-template-columns:18px auto;grid-template-rows:auto 18px;gap:6px 8px;align-items:center}
.board{display:grid;grid-template-columns:repeat(8,1fr);grid-template-rows:repeat(8,1fr);position:relative;outline:1px solid var(--frame)}
.sq{position:relative}.pc{position:absolute;inset:4%}.pc svg{width:100%;height:100%}
.overlay{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.ranks{display:grid;grid-template-rows:repeat(8,var(--sq));align-items:center;justify-items:end}
.files{display:grid;grid-template-columns:repeat(8,var(--sq));justify-items:center}
.ranks span,.files span{font-family:${fam("mono")};font-size:11px;line-height:14px;font-weight:500;color:var(--rail)}
.evalbar{width:10px;display:flex;flex-direction:column-reverse}
.cap{font-size:13px;line-height:18px;font-weight:540}
.meta{font-size:12px;line-height:16px}
</style></head><body>${body}</body></html>`;
}

// ---------- plates ----------
function swatchColumn(theme, title) {
  const t = T(theme);
  const groups = [
    ["Surfaces", [["bg.sunken", "Wells, inputs, the board mat"], ["bg.canvas", "Page"], ["bg.surface", "Panels and rails"], ["bg.raised", "Menus, hovered rows"]]],
    ["Lines", [["line.subtle", "Separators (decorative)"], ["line.control", "Control borders, board frame · ≥ 3:1"]]],
    ["Text", [["text.primary", "Body, moves, values · ≥ 11:1"], ["text.secondary", "Supporting text · ≥ 7:1"], ["text.muted", "Metadata, coordinates · ≥ 4.5:1"]]],
    ["Accent", [["accent.fill", "Active analysis, primary action"], ["accent.text", "Links, cursor, focus ring"]]],
    ["Move quality (marks)", [["quality.best", "Best (engine)"], ["quality.excellent", "Excellent !"], ["quality.good", "Good (neutral)"], ["quality.forced", "Forced □"], ["quality.inaccuracy", "Inaccuracy ?!"], ["quality.mistake", "Mistake ? · warning"], ["quality.blunder", "Blunder ?? · critical"]]],
  ];
  const rows = groups
    .map(([g, items]) => `<div style="margin:0 0 18px"><div class="cap" style="color:${t("text.secondary")};margin:0 0 8px">${g}</div>
      ${items.map(([role, job]) => `<div style="display:grid;grid-template-columns:28px 150px 74px 1fr;gap:10px;align-items:center;margin:0 0 6px">
        <div style="width:28px;height:20px;border-radius:3px;background:${t(role)};outline:1px solid ${t("line.subtle")}"></div>
        <div class="mono" style="font-size:12px;color:${t("text.primary")}">${role}</div>
        <div class="mono" style="font-size:12px;color:${t("text.muted")}">${t(role)}</div>
        <div style="font-size:13px;color:${t("text.secondary")}">${job}</div></div>`).join("")}</div>`)
    .join("");
  return `<div class="col" style="background:${t("bg.canvas")};color:${t("text.primary")}"><div class="h">${title}</div>${rows}</div>`;
}

function platePalette() {
  const g = T("graphite");
  const boardRow = [["square.light", "Light square"], ["square.dark", "Dark square"], ["highlight.light", "Last move · light"], ["highlight.dark", "Last move · dark"], ["check.light", "Check · light"], ["check.dark", "Check · dark"], ["arrow.engine", "Engine arrow"], ["arrow.refutation", "Refutation arrow"], ["arrow.exploration", "Exploration arrow"]]
    .map(([r, l]) => `<div><div style="height:44px;border-radius:3px;background:${B(r)}"></div><div class="meta" style="margin-top:6px;color:${g("text.secondary")}">${l}</div><div class="mono meta" style="color:${g("text.muted")}">${B(r)}</div></div>`)
    .join("");
  return `<div class="plate"><h1 class="plate-title">Colour roles</h1>
  <p class="plate-sub">Two themes from one set of roles. Graphite is the default; Paper is for daylight, presenting to a student and printed-looking share pages. The signal mint is the only accent. Amber and coral mean warning and critical, and they appear as marks beside text, never as the text itself.</p>
  <div class="cols" style="border:1px solid ${g("line.subtle")}">${swatchColumn("graphite", "Graphite (default)")}${swatchColumn("paper", "Paper")}</div>
  <div class="h" style="margin:32px 0 12px">Board (shared by both themes and the video renderer)</div>
  <div style="display:grid;grid-template-columns:repeat(9,1fr);gap:12px">${boardRow}</div></div>`;
}

function plateType() {
  const g = T("graphite");
  const row = (label, spec, content) => `<div style="display:grid;grid-template-columns:220px 1fr;gap:32px;padding:22px 0;border-top:1px solid ${g("line.subtle")}">
    <div><div class="cap">${label}</div><div class="mono meta" style="color:${g("text.muted")};margin-top:4px">${spec}</div></div><div>${content}</div></div>`;
  const two = (en, ru) => `<div style="display:grid;grid-template-columns:1fr 1fr;gap:40px"><div>${en}</div><div>${ru}</div></div>`;
  return `<div class="plate"><h1 class="plate-title">Type roles</h1>
  <p class="plate-sub">Geologica runs the interface, Literata carries long reading, JetBrains Mono is kept for measurement and notation. All three are OFL-1.1 and cover Latin and Cyrillic fully (checked glyph by glyph). Specimen text, not product copy.</p>
  ${row("Display", "Geologica · 72/74 · 660 · −0.03em", two(`<div style="font-size:72px;line-height:74px;font-weight:660;letter-spacing:-0.03em">See beyond the moves.</div>`, `<div style="font-size:72px;line-height:74px;font-weight:660;letter-spacing:-0.03em">Видеть дальше ходов.</div>`))}
  ${row("Page title · panel title", "Geologica · 28/34 · 620 · 16/22 · 600", two(`<div style="font-size:28px;line-height:34px;font-weight:620;letter-spacing:-0.01em">Analysis Studio</div><div style="font-size:16px;line-height:22px;font-weight:600;margin-top:10px">Engine lines</div>`, `<div style="font-size:28px;line-height:34px;font-weight:620;letter-spacing:-0.01em">Студия анализа</div><div style="font-size:16px;line-height:22px;font-weight:600;margin-top:10px">Линии движка</div>`))}
  ${row("Interface text", "Geologica · 14/20 · 420 · labels 13/18 · 540", two(`<div style="font-size:14px;line-height:20px;font-weight:420;color:${g("text.primary")}">Import a PGN file or paste a game. Multi-game files keep every game until you choose.</div><div class="cap" style="margin-top:8px;color:${g("text.secondary")}">Accuracy 87.4% · 1,024 games · Depth 16</div>`, `<div style="font-size:14px;line-height:20px;font-weight:420">Загрузите PGN-файл или вставьте партию. Из файла с несколькими партиями ничего не теряется, пока вы не выберете.</div><div class="cap" style="margin-top:8px;color:${g("text.secondary")}">Точность 87,4% · 1 024 партии · Глубина 16</div>`))}
  ${row("Coach prose", "Literata · 16/26 · 400 · measure ≤ 68ch", two(`<p class="prose" style="font-size:16px;line-height:26px;margin:0;max-width:62ch">Taking back with the knight looks natural, but it lets the queen reach b8 with check. After the forced capture, the rook mates on d8. Recapturing with the queen keeps the back rank covered.</p>`, `<p class="prose" style="font-size:16px;line-height:26px;margin:0;max-width:62ch">Взятие конём выглядит естественно, но оно пускает ферзя на b8 с шахом. После вынужденного взятия ладья ставит мат на d8. Взятие ферзём сохраняет защиту последней горизонтали.</p>`))}
  ${row("Measurement", "JetBrains Mono · 13/18 · 500 · readout 20/24 · 600", two(`<div class="mono" style="font-size:20px;line-height:24px;font-weight:600">+3.30 <span style="color:${g("text.muted")};font-size:13px;font-weight:500">depth 16</span></div><div class="mono" style="font-size:13px;line-height:18px;margin-top:8px">10…Qb4+ 11. Qxb4 Bxb4+ 12. c3 cxb5</div><div class="mono" style="font-size:13px;line-height:18px;color:${g("text.muted")};margin-top:4px">rn2kb1r/p3qppp/2p2n2/1N2p1B1/2B1P3/1Q6/PPP2PPP/R3K2R b KQkq - 0 10</div>`, `<div class="mono" style="font-size:20px;line-height:24px;font-weight:600">M2 <span style="color:${g("text.muted")};font-size:13px;font-weight:500">мат в 2 хода</span></div><div class="mono" style="font-size:13px;line-height:18px;margin-top:8px">16. Qb8+ Nxb8 17. Rd8# <span style="color:${g("text.muted")}">(SAN stays English, ADR-0009)</span></div>`))}
  </div>`;
}

function plateBoard(pieces) {
  const pos = Object.fromEntries(sample.positions.map((p) => [p.ply, p]));
  const mv = Object.fromEntries(sample.moves.map((m) => [m.ply, m]));
  const sqs = (uci) => [uci.slice(0, 2), uci.slice(2, 4)];
  const panel = (theme, title, caption, b, ply, chip) => {
    const t = T(theme);
    const e = pos[ply].eval;
    const win = mv[ply + 1] ? whiteWin(mv[ply + 1], "win_before") : whiteWin(mv[ply], "win_after");
    return `<div class="col" style="background:${t("bg.canvas")};color:${t("text.primary")};padding:40px">
      <div class="h">${title}</div>
      <div style="display:flex;gap:14px;align-items:flex-start">${evalBar(win, 528, theme)}${board({ ...b, size: 528, theme, pieces })}</div>
      <div style="display:flex;gap:16px;align-items:baseline;margin-top:18px">
        <div class="mono" style="font-size:20px;line-height:24px;font-weight:600">${evalText(e)}</div>
        <div class="cap" style="color:${t("text.secondary")}">${caption}</div>${chip ?? ""}</div></div>`;
  };
  const mistake = mv[30];
  const chip = `<span class="mono" style="display:inline-flex;align-items:center;gap:6px;font-size:12px;color:${T("paper")("text.primary")}"><span style="width:8px;height:8px;border-radius:2px;background:${T("paper")("quality.mistake")}"></span>${mistake.classification} ${NAG[mistake.classification]}</span>`;
  return `<div class="plate"><h1 class="plate-title">Board study</h1>
  <p class="plate-sub">Coordinates sit outside the board on a mono rail, like a scale on an instrument. The last move is a solid mint wash tuned separately for light and dark squares. Engine arrows are deep mint and refutations coral. The lens reticle marks the square under study. Positions and lines come from a real ChessLens analysis (Stockfish 17.1, depth 16) of Morphy – Duke Karl & Count Isouard, Paris 1858.</p>
  <div class="cols">
  ${panel("graphite", "Graphite · replay", `After 10. Nxb5: the engine's reply for Black is 10…Qb4+`, { fen: pos[19].fen, lastMove: sqs(mv[19].uci), arrows: [{ from: "e7", to: "b4", role: "engine" }], reticle: "b5" }, 19)}
  ${panel("paper", "Paper · mistake investigation", `15…Nxd7 allowed mate: 16. Qb8+ Nxb8 17. Rd8#`, { fen: pos[30].fen, lastMove: sqs(mv[30].uci), arrows: [{ from: "b3", to: "b8", role: "refutation" }], reticle: "d7" }, 30, chip)}
  </div>
  <p class="meta" style="color:${T("graphite")("text.muted")};margin:16px 0 0">Pieces: Colin M.L. Burnett, Wikimedia Commons (2007 revisions), BSD-3-Clause, recoloured. Notice: docs/design/board/NOTICE.md.</p></div>`;
}

function plateInstrument() {
  const g = T("graphite");
  const W = 1220;
  const H = 168;
  const n = sample.moves.length;
  const xs = (ply) => 24 + (ply / n) * (W - 48);
  const TOP = 30;
  const ys = (win) => TOP + (1 - win / 100) * (H - TOP - 12);
  const pts = [[0, whiteWin(sample.moves[0], "win_before")], ...sample.moves.map((m) => [m.ply, whiteWin(m, "win_after")])];
  const line = pts.map(([p, w], i) => `${i ? "L" : "M"}${xs(p).toFixed(1)} ${ys(w).toFixed(1)}`).join(" ");
  const area = `${line} L${xs(n)} ${H - 12} L${xs(0)} ${H - 12} Z`;
  const errors = sample.moves.filter((m) => ["inaccuracy", "mistake", "blunder"].includes(m.classification));
  const cursor = 30;
  const phaseStarts = sample.moves.filter((m, i) => i > 0 && m.phase !== sample.moves[i - 1].phase).map((m) => [m.ply, m.phase]);
  const ticks = Array.from({ length: Math.floor(n / 2) + 1 }, (_, i) => i).filter((m) => m % 2 === 1 || m === 0)
    .map((m) => `<text x="${xs(m * 2)}" y="${H + 14}" text-anchor="middle" font-family="JetBrains Mono Variable" font-size="11" fill="${g("text.muted")}">${m || ""}</text><line x1="${xs(m * 2)}" x2="${xs(m * 2)}" y1="${H - 12}" y2="${H - 7}" stroke="${g("line.control")}"/>`).join("");
  const reticle = (x) => `<path d="M${x - 9} ${TOP - 6}h-3v6 M${x + 9} ${TOP - 6}h3v6 M${x - 9} ${H - 4}h-3v-6 M${x + 9} ${H - 4}h3v-6" fill="none" stroke="${g("accent.text")}" stroke-width="2"/>`;
  const svg = `<svg width="${W}" height="${H + 22}" viewBox="0 0 ${W} ${H + 22}">
    <rect x="0" y="0" width="${W}" height="${H}" fill="${g("bg.surface")}"/>
    ${phaseStarts.map(([p, ph]) => `<line x1="${xs(p - 1)}" x2="${xs(p - 1)}" y1="8" y2="${H - 12}" stroke="${g("line.subtle")}"/><text x="${xs(p - 1) + 6}" y="20" font-size="12" font-family="Geologica Variable" fill="${g("text.muted")}">${ph}</text>`).join("")}
    <path d="${area}" fill="${B("square.light")}" fill-opacity="0.9"/>
    <line x1="${xs(0)}" x2="${xs(n)}" y1="${ys(50)}" y2="${ys(50)}" stroke="${g("line.control")}" stroke-dasharray="2 4"/>
    <path d="${line}" fill="none" stroke="${g("text.secondary")}" stroke-width="1.5"/>
    <line x1="${xs(cursor)}" x2="${xs(cursor)}" y1="${TOP - 6}" y2="${H - 4}" stroke="${g("accent.text")}" stroke-width="1.5"/>${reticle(xs(cursor))}
    ${errors.map((m) => `<circle cx="${xs(m.ply)}" cy="${ys(whiteWin(m, "win_after"))}" r="5" fill="${g(`quality.${m.classification}`)}" stroke="${g("bg.surface")}" stroke-width="2"/>`).join("")}
    ${ticks}</svg>`;
  const rows = sample.moves.filter((m) => m.ply >= 25 && m.ply <= 33);
  const moveRows = rows.map((m) => {
    const active = m.ply === cursor;
    const isErr = ["inaccuracy", "mistake", "blunder"].includes(m.classification);
    const mark = isErr || m.classification === "best" ? `<span style="width:8px;height:8px;border-radius:2px;background:${g(`quality.${m.classification}`)}"></span>` : `<span style="width:8px"></span>`;
    const num = m.color === "white" ? `${(m.ply + 1) / 2}.` : `${m.ply / 2}…`;
    return `<div style="position:relative;display:grid;grid-template-columns:44px 12px 70px 34px 1fr;gap:8px;align-items:center;height:28px;padding:0 10px;${active ? `background:${g("bg.raised")}` : ""}">
      ${active ? `<svg style="position:absolute;inset:0" width="100%" height="28"><path d="M1 8V1h7 M1 20v7h7" fill="none" stroke="${g("accent.text")}" stroke-width="2"/></svg>` : ""}
      <span class="mono" style="font-size:12px;color:${g("text.muted")}">${num}</span>${mark}
      <span style="font-size:14px;font-weight:${active ? 600 : 450}">${m.san}</span>
      <span class="mono" style="font-size:13px;color:${isErr ? g(`quality-text.${m.classification}`) : g("text.muted")}">${NAG[m.classification]}</span>
      <span class="meta" style="color:${g("text.muted")}">${isErr ? `${m.classification} · best ${m.best_san}` : m.classification === "forced" ? "forced" : ""}</span></div>`;
  }).join("");
  const legend = ["best", "excellent", "inaccuracy", "mistake", "blunder"].map((k) => `<span style="display:inline-flex;align-items:center;gap:6px;margin-right:18px"><span style="width:8px;height:8px;border-radius:2px;background:${g(`quality.${k}`)}"></span><span class="meta" style="color:${g("text.secondary")}">${k}${NAG[k] ? ` <span class="mono">${NAG[k]}</span>` : ""}</span></span>`).join("");
  return `<div class="plate"><h1 class="plate-title">The evaluation instrument</h1>
  <p class="plate-sub">White's winning chances over the whole game, on the same paper tone as the light squares. Marks appear only where a move lost something, in the severity colours. The mint cursor and its reticle follow the selected move in the move list. The move list's ply numbers share the timeline's mono ruler. Real data from the same analysis; this game has exactly one move classified as a mistake.</p>
  <div style="padding:24px;background:${g("bg.surface")};border:1px solid ${g("line.subtle")}">${svg}<div style="margin-top:12px">${legend}</div></div>
  <div style="display:grid;grid-template-columns:420px 1fr;gap:32px;margin-top:28px">
    <div style="background:${g("bg.surface")};border:1px solid ${g("line.subtle")};padding:8px 0">${moveRows}</div>
    <div style="font-size:14px;line-height:20px;color:${g("text.secondary")}">
      <div class="h" style="color:${g("text.primary")}">Grammar</div>
      <p style="margin:0 0 10px">One axis, one series. No gridlines except the 50% baseline. Phase boundaries are hairlines with a sentence-case label.</p>
      <p style="margin:0 0 10px">Severity colour lives in an 8px mark; move text stays in text inks, and the annotation symbol carries the same meaning for colour-blind readers.</p>
      <p style="margin:0">The reticle is the only moving part: the cursor moves in 120 ms with the selected move, and never animates on its own.</p></div></div></div>`;
}

/** Variant A: the reticle over a 2x2 board fragment; the studied square carries the accent. */
function markA(size, { bracket, light, dark, mint, tile }) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 32 32">${tile ? `<rect width="32" height="32" rx="7" fill="${tile}"/>` : ""}
    <path d="M5.5 11.5V5.5h6 M20.5 5.5h6v6 M26.5 20.5v6h-6 M11.5 26.5h-6v-6" fill="none" stroke="${bracket}" stroke-width="2.5" stroke-linecap="square"/>
    <rect x="10" y="10" width="5.5" height="5.5" fill="${light}"/><rect x="16.5" y="10" width="5.5" height="5.5" fill="${mint}"/>
    <rect x="10" y="16.5" width="5.5" height="5.5" fill="${dark}"/><rect x="16.5" y="16.5" width="5.5" height="5.5" fill="${light}"/></svg>`;
}

/** Variant B: the reticle around a single studied square. */
function markB(size, { bracket, mint, tile }) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 32 32">${tile ? `<rect width="32" height="32" rx="7" fill="${tile}"/>` : ""}
    <path d="M5.5 11.5V5.5h6 M20.5 5.5h6v6 M26.5 20.5v6h-6 M11.5 26.5h-6v-6" fill="none" stroke="${bracket}" stroke-width="2.5" stroke-linecap="square"/>
    <rect x="11" y="11" width="10" height="10" fill="${mint}"/></svg>`;
}

function plateMark() {
  const g = T("graphite");
  const p = T("paper");
  const onG = { bracket: g("text.primary"), light: B("square.light"), dark: B("square.dark"), mint: color("color.brand.accent"), tile: g("bg.canvas") };
  const onP = { bracket: p("text.primary"), light: p("bg.sunken"), dark: B("square.dark"), mint: color("color.brand.accent-deep"), tile: null };
  const sizes = [16, 24, 32, 64, 128];
  const strip = (draw, opts, bg, fg, label) => `<div style="background:${bg};padding:24px 28px;display:flex;gap:28px;align-items:flex-end">
    <div class="cap" style="width:120px;color:${fg}">${label}</div>
    ${sizes.map((s) => `<div style="text-align:center">${draw(s, opts)}<div class="mono meta" style="color:${fg};margin-top:6px">${s}</div></div>`).join("")}
    <div style="display:flex;align-items:center;gap:12px;margin-left:24px">${draw(40, { ...opts, tile: null })}<span style="font-size:30px;font-weight:620;letter-spacing:-0.015em;color:${opts.bracket}">ChessLens</span></div></div>`;
  return `<div class="plate"><h1 class="plate-title">Mark: two drafts</h1>
  <p class="plate-sub">The lens reticle from the interface becomes the mark: four corner brackets frame the square under study. A shows it over a fragment of the board, B over a single square. Both are drafts for the owner's review; the final mark, wordmark spacing and favicon set are made on Day 10.</p>
  ${strip(markA, onG, g("bg.canvas"), g("text.muted"), "A · board fragment")}
  ${strip(markA, onP, p("bg.canvas"), p("text.muted"), "A · on paper")}
  <div style="height:16px"></div>
  ${strip(markB, onG, g("bg.canvas"), g("text.muted"), "B · single square")}
  ${strip(markB, onP, p("bg.canvas"), p("text.muted"), "B · on paper")}</div>`;
}

// ---------- render ----------
const fonts = [
  fontPackage("geologica", "6.0.0"),
  fontPackage("literata", "6.0.0"),
  pathToFileURL(join(repo, "frontend/node_modules/@fontsource-variable/jetbrains-mono/index.css")).href,
];
const pieces = commonsPieces();
const plates = { "01-colour-roles": platePalette(), "02-type-roles": plateType(), "03-board-study": plateBoard(pieces), "04-evaluation-instrument": plateInstrument(), "05-mark-draft": plateMark() };

const browser = await chromium.launch();
try {
  const pageObj = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  for (const [name, body] of Object.entries(plates)) {
    const file = join(cache, `${name}.html`);
    writeFileSync(file, page(body, { fonts }));
    await pageObj.goto(pathToFileURL(file).href);
    await pageObj.evaluate(() => document.fonts.ready);
    const failed = await pageObj.evaluate(() => [...document.fonts].filter((f) => f.status === "error").map((f) => f.family));
    if (failed.length) throw new Error(`Fonts failed to load: ${[...new Set(failed)].join(", ")}`);
    await pageObj.screenshot({ path: join(outDir, `${name}.png`), fullPage: true });
    console.log(`wrote docs/design/board/${name}.png`);
  }
} finally {
  await browser.close();
}
