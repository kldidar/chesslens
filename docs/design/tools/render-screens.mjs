#!/usr/bin/env node
/**
 * Renders the Day 05 screen prototypes (docs/design/prototypes/screens/*.png).
 *
 *   node docs/design/tools/render-screens.mjs
 *
 * Each screen is one HTML document whose layout is plain CSS (grid, media queries and custom properties
 * from the token draft). The same document is captured at desktop, tablet and mobile widths, so the
 * captures test the responsive rules in docs/design/SCREEN_MAP.md instead of being three drawings.
 *
 * Data: docs/design/prototypes/data/analyses.json, real ChessLens analyses of public-domain games
 * (docs/design/tools/export_analysis.py). Strings: English and Russian below; moves stay in English SAN
 * (ADR-0009). Helpers, fonts and pieces: ./lib.mjs.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { B, NAG, T, assertFontsLoaded, board, cache, chromium, color, commonsPieces, evalText, fontFamily, fontStylesheets, icon, markB, repo, whiteWin } from "./lib.mjs";

const outDir = join(repo, "docs/design/prototypes/screens");
const data = JSON.parse(readFileSync(join(repo, "docs/design/prototypes/data/analyses.json"), "utf8"));
const [OPERA, , EVERGREEN] = data.games;
const ENGINE = /\(([^)]+)\)/.exec(data.source)[1];
const pieces = commonsPieces();

// ---------- strings ----------
const S = {
  en: {
    nav: { games: "Games", import: "Import", insights: "Insights", videos: "Videos" },
    account: "Account", language: "Interface language", search: "Search by player, event or opening",
    importGames: "Import games", players: "Players", event: "Event", opening: "Opening", moves: "Moves",
    analysis: "Analysis", result: "Result", more: "More actions", noErrors: "No errors found",
    shown: (a, b, n) => `${a}–${b} of ${n}`, standard: "Standard", depth: (d) => `depth ${d}`,
    back: "Games", accuracy: "Accuracy", white: "White", black: "Black", share: "Share", video: "Video",
    first: "First move", prev: "Previous move", play: "Autoplay", next: "Next move", last: "Last move", flip: "Flip board",
    tabMoves: "Moves", tabAnalysis: "Analysis", tabCoach: "Coach", tabMoment: "Moment",
    engineLines: "Engine lines", keyMoments: "Key moments", timeline: "Evaluation timeline",
    tableView: "Show as table", ofMoments: (i, n) => `${i} of ${n}`, played: "Played", best: "Best",
    chances: (side, a, b) => `${side}'s winning chances ${a} → ${b}`, refutation: "Refutation", bestLine: "Best line",
    motifs: "Motifs", tryMove: "Try your own move on the board; the engine evaluates it.",
    coachSource: "Engine-based explanation", coachNote: "No AI provider is configured, so this text is built from the engine's data.",
    level: "Level: intermediate", explain: "Explain this moment", notRequested: "No explanation yet.",
    afterMove: (mv) => `after ${mv}`, moveOf: (a, n) => `${a} / ${n}`,
  },
  ru: {
    nav: { games: "Партии", import: "Импорт", insights: "Аналитика", videos: "Видео" },
    account: "Аккаунт", language: "Язык интерфейса", search: "Поиск по игроку, турниру или дебюту",
    importGames: "Импортировать партии", players: "Игроки", event: "Турнир", opening: "Дебют", moves: "Ходов",
    analysis: "Анализ", result: "Результат", more: "Другие действия", noErrors: "Ошибок не найдено",
    shown: (a, b, n) => `${a}–${b} из ${n}`, standard: "Стандартный", depth: (d) => `глубина ${d}`,
    back: "Партии", accuracy: "Точность", white: "Белые", black: "Чёрные", share: "Поделиться", video: "Видео",
    first: "Первый ход", prev: "Предыдущий ход", play: "Автопросмотр", next: "Следующий ход", last: "Последний ход", flip: "Перевернуть доску",
    tabMoves: "Ходы", tabAnalysis: "Анализ", tabCoach: "Тренер", tabMoment: "Момент",
    engineLines: "Линии движка", keyMoments: "Ключевые моменты", timeline: "Шкала оценки",
    tableView: "Показать таблицей", ofMoments: (i, n) => `${i} из ${n}`, played: "Сыграно", best: "Лучше",
    chances: (side, a, b) => `Шансы ${side === "Белые" ? "белых" : "чёрных"} ${a} → ${b}`, refutation: "Опровержение", bestLine: "Лучшая линия",
    motifs: "Мотивы", tryMove: "Сделайте свой ход на доске — движок его оценит.",
    coachSource: "Объяснение по данным движка", coachNote: "AI-провайдер не настроен, поэтому текст собран из данных движка.",
    level: "Уровень: средний", explain: "Объяснить момент", notRequested: "Объяснение ещё не запрошено.",
    afterMove: (mv) => `после ${mv}`, moveOf: (a, n) => `${a} / ${n}`,
  },
};
const CLASS = {
  en: { best: "best", excellent: "excellent", good: "good", forced: "only move", inaccuracy: "inaccuracy", mistake: "mistake", blunder: "blunder" },
  ru: { best: "лучший", excellent: "отличный", good: "хороший", forced: "единственный", inaccuracy: "неточность", mistake: "ошибка", blunder: "зевок" },
};
const PLURAL = {
  en: { blunder: { one: "blunder", other: "blunders" }, mistake: { one: "mistake", other: "mistakes" }, inaccuracy: { one: "inaccuracy", other: "inaccuracies" }, move: { one: "move", other: "moves" } },
  ru: { blunder: { one: "зевок", few: "зевка", many: "зевков" }, mistake: { one: "ошибка", few: "ошибки", many: "ошибок" }, inaccuracy: { one: "неточность", few: "неточности", many: "неточностей" }, move: { one: "ход", few: "хода", many: "ходов" } },
};
const count = (lang, n, word) => `${n} ${PLURAL[lang][word][new Intl.PluralRules(lang).select(n)] ?? PLURAL[lang][word].other}`;
const PHASE = { en: { opening: "opening", middlegame: "middlegame", endgame: "endgame" }, ru: { opening: "дебют", middlegame: "миттельшпиль", endgame: "эндшпиль" } };
const FLAG = {
  en: { critical: "critical", only_move: "only move", missed_opportunity: "missed chance", swing: "turning point", allowed_mate: "allowed mate", defensive_resource: "defensive resource" },
  ru: { critical: "критический момент", only_move: "единственный ход", missed_opportunity: "упущенная возможность", swing: "перелом", allowed_mate: "допустил мат", defensive_resource: "защитный ресурс" },
};
const MOTIF = {
  en: { material_loss: "Material loss", hanging_piece: "Hanging piece", allowed_mate: "Allows mate", skewer: "Skewer", double_attack: "Double attack", material_gain: "Material gain" },
  ru: { material_loss: "Потеря материала", hanging_piece: "Незащищённая фигура", allowed_mate: "Допускает мат", skewer: "Линейный удар", double_attack: "Двойной удар", material_gain: "Выигрыш материала" },
};
const CONFIDENCE = { en: { engine_confirmed: "engine-confirmed", heuristic: "heuristic" }, ru: { engine_confirmed: "подтверждено движком", heuristic: "эвристика" } };
// Russian drafts of the backend's motif templates (the backend writes English today; Day 35 localises them).
const MOTIF_TEXT_RU = { material_loss: (m) => `По главной линии движка после ${m.played.san} ${m.color === "white" ? "белые" : "чёрные"} теряют около ${-m.annotations[0].evidence.material_delta} очков материала.` };

// ---------- formatting ----------
const ERRORS = ["blunder", "mistake", "inaccuracy"];
const moveNo = (ply) => Math.ceil(ply / 2);
const sanWithNo = (ply, san) => (ply % 2 === 1 ? `${moveNo(ply)}. ${san}` : `${moveNo(ply)}…${san}`);
function numberedLine(startPly, sans) {
  return sans.map((san, i) => {
    const ply = startPly + i;
    if (ply % 2 === 1) return `${moveNo(ply)}. ${san}`;
    return i === 0 ? `${moveNo(ply)}…${san}` : san;
  }).join(" ");
}
function pgnDate(lang, d) {
  const [y, m, day] = d.split(".");
  if (m === "??" || day === "??") return y;
  return new Intl.DateTimeFormat(lang, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(+y, +m - 1, +day)));
}
// Engine evaluations are chess notation (+4.26, M2) and keep the point in both languages, like SAN.
// Accuracy and percentages are interface numbers and follow the locale ("94,4", "50 %" in Russian).
const num1 = (lang, v) => new Intl.NumberFormat(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(v);
const pct = (lang, v) => new Intl.NumberFormat(lang, { style: "percent", maximumFractionDigits: 0 }).format(v / 100);
const result = (r) => r.replace("-", "–").replace("1/2", "½");
const errorCounts = (g) => Object.fromEntries(ERRORS.map((k) => [k, g.summary.white.counts[k] + g.summary.black.counts[k]]));
const moveAt = (g, ply) => g.moves.find((m) => m.ply === ply);
const posAt = (g, ply) => g.positions.find((p) => p.ply === ply);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// ---------- document frame ----------
const ROLES = ["bg.sunken", "bg.canvas", "bg.surface", "bg.raised", "line.subtle", "line.control", "text.primary", "text.secondary", "text.muted", "text.on-accent", "accent.fill", "accent.text", "focus",
  "quality.best", "quality.excellent", "quality.inaccuracy", "quality.mistake", "quality.blunder", "quality-text.inaccuracy", "quality-text.mistake", "quality-text.blunder"];
const themeVars = (theme) => ROLES.map((r) => `--${r.replace(/\./g, "-")}:${T(theme)(r)}`).join(";");
// The timeline reads like the board: White's chances fill in the light-square colour. On Graphite the rest is the
// sunken surface; on Paper that surface is almost the light square's tone (1.06:1), so Black's side takes the
// dark-square colour instead (2.64:1, the board's own square contrast).
const timelineVars = (theme) => (theme === "paper"
  ? `--tl-bg:${B("square.dark")};--tl-ring:${T("paper")("bg.raised")};--tl-base:${T("paper")("text.secondary")}`
  : "--tl-bg:var(--bg-sunken);--tl-ring:var(--bg-sunken);--tl-base:var(--line-control)");
const shadow = (() => { const s = JSON.parse(JSON.stringify(tokensShadow())); return `${s.offsetX} ${s.offsetY} ${s.blur} ${s.spread} ${s.color}`; })();
function tokensShadow() { return JSON.parse(readFileSync(join(repo, "docs/design/tokens.draft.json"), "utf8")).shadow.popover.$value; }

const UI = fontFamily("ui");
const MONO = fontFamily("mono");
const PROSE = fontFamily("prose");

const BASE_CSS = `
*{box-sizing:border-box}
body{margin:0;background:var(--bg-canvas);color:var(--text-primary);font:420 14px/20px ${UI};font-feature-settings:"tnum" 1;-webkit-font-smoothing:antialiased}
::selection{background:var(--accent-fill);color:var(--text-on-accent)}
:focus-visible{outline:2px solid var(--focus);outline-offset:2px}
a{color:inherit;text-decoration:none}
h1,h2,h3,p{margin:0}
.mono{font-family:${MONO}}
.prose{font-family:${PROSE};font-size:16px;line-height:26px;font-weight:400}
.muted{color:var(--text-muted)} .secondary{color:var(--text-secondary)}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:36px;padding:0 14px;border-radius:6px;border:1px solid var(--line-control);background:transparent;color:var(--text-primary);font:540 13px/18px ${UI};white-space:nowrap}
.btn svg{flex:none}
.btn-primary{background:var(--accent-fill);border-color:var(--accent-fill);color:var(--text-on-accent)}
.btn-quiet{border-color:transparent;color:var(--text-secondary)}
.btn-lg{height:44px;padding:0 20px;font-size:14px}
.icon-btn{width:36px;padding:0}
.field{display:flex;align-items:center;gap:8px;height:36px;padding:0 12px;border:1px solid var(--line-control);border-radius:6px;background:var(--bg-sunken);color:var(--text-muted);min-width:0}
.field span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mark{display:inline-block;width:8px;height:8px;border-radius:2px;flex:none}
.seg{display:inline-flex;padding:2px;border:1px solid var(--line-control);border-radius:6px;gap:2px}
.seg span{height:26px;display:inline-flex;align-items:center;padding:0 9px;border-radius:4px;font:540 12px/16px ${UI};color:var(--text-secondary)}
.seg span[aria-pressed=true],.seg span[aria-selected=true]{background:var(--bg-raised);color:var(--text-primary)}
.board-wrap{display:grid;grid-template-columns:14px auto;grid-template-rows:auto 14px;gap:4px 6px;align-items:center}
.board{display:grid;grid-template-columns:repeat(8,1fr);grid-template-rows:repeat(8,1fr);position:relative;outline:1px solid var(--frame)}
.sq{position:relative}.pc{position:absolute;inset:4%}.pc svg{width:100%;height:100%;display:block}
.overlay{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.ranks{display:grid;grid-template-rows:repeat(8,var(--sq));align-items:center;justify-items:end}
.files{display:grid;grid-template-columns:repeat(8,var(--sq));justify-items:center}
.ranks span,.files span{font:500 11px/14px ${MONO};color:var(--rail)}
.evalbar{width:10px;display:flex;flex-direction:column-reverse;flex:none}
/* app top bar */
.topbar{height:56px;display:flex;align-items:center;gap:20px;padding:0 24px;border-bottom:1px solid var(--line-subtle)}
.brand{display:inline-flex;align-items:center;gap:10px;font:620 17px/22px ${UI};letter-spacing:-0.015em;flex:none}
.primary-nav{display:flex;height:100%;margin-left:12px}
.primary-nav a{position:relative;display:inline-flex;align-items:center;gap:8px;padding:0 12px;color:var(--text-secondary);font-weight:540}
.primary-nav a[aria-current=page]{color:var(--text-primary)}
.primary-nav a[aria-current=page]::after{content:"";position:absolute;left:12px;right:12px;bottom:-1px;height:2px;background:var(--accent-fill)}
.topbar-end{margin-left:auto;display:flex;align-items:center;gap:8px}
.tabbar{display:none}
@media (max-width:767px){
  .topbar{padding:0 16px;gap:12px}
  .primary-nav{display:none}
  .tabbar{display:grid;grid-template-columns:repeat(4,1fr);position:fixed;left:0;right:0;bottom:0;height:64px;padding-bottom:4px;background:var(--bg-surface);border-top:1px solid var(--line-subtle);z-index:5}
  .tabbar a{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;font:540 12px/16px ${UI};color:var(--text-secondary)}
  .tabbar a[aria-current=page]{color:var(--text-primary)}
  .tabbar a[aria-current=page] svg{color:var(--accent-text)}
}
`;

function doc({ lang, theme, title, body, css }) {
  const fonts = fontStylesheets().map((f) => `<link rel="stylesheet" href="${f}">`).join("");
  const scheme = theme === "paper" ? "light" : "dark";
  return `<!doctype html><html lang="${lang}" data-theme="${theme}" style="color-scheme:${scheme}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>${fonts}
<style>:root{${themeVars(theme)};${timelineVars(theme)}}${BASE_CSS}${css}</style></head><body>${body}
<script>for (const el of document.querySelectorAll("[data-scroll-to]")) { const c = el.closest("[data-scroller]"); if (c) c.scrollTop = el.offsetTop - c.clientHeight / 2 + el.offsetHeight / 2; }</script>
</body></html>`;
}

const mark = (theme, size) => markB(size, { bracket: T(theme)("text.primary"), mint: theme === "paper" ? color("color.brand.accent-deep") : color("color.brand.accent"), tile: null });
const NAV_ICON = { games: "library", import: "file-up", insights: "chart-line", videos: "clapperboard" };

function appTopbar(lang, theme, current) {
  const s = S[lang];
  const links = Object.entries(s.nav).map(([k, label]) => `<a href="#"${k === current ? ' aria-current="page"' : ""}>${label}</a>`).join("");
  return `<header class="topbar"><a class="brand" href="#">${mark(theme, 24)}<span>ChessLens</span></a>
    <nav class="primary-nav" aria-label="Main">${links}</nav>
    <div class="topbar-end"><div class="seg" role="group" aria-label="${s.language}"><span aria-pressed="${lang === "en"}">EN</span><span aria-pressed="${lang === "ru"}">RU</span></div>
    <button class="btn btn-quiet icon-btn" aria-label="${s.account}">${icon("circle-user-round", { size: 20 })}</button></div></header>`;
}
function tabbar(lang, current) {
  return `<nav class="tabbar" aria-label="Main">${Object.entries(S[lang].nav).map(([k, label]) => `<a href="#"${k === current ? ' aria-current="page"' : ""}>${icon(NAV_ICON[k], { size: 22 })}<span>${label}</span></a>`).join("")}</nav>`;
}

// ---------- the evaluation timeline (responsive: SVG plot + HTML marks) ----------
function timeline(lang, g, cursor, { compact = false } = {}) {
  const n = g.moves.length;
  const X = (p) => (p / n) * 100;
  const Y = (w) => 100 - w;
  const pts = [[0, whiteWin(g.moves[0], "win_before")], ...g.moves.map((m) => [m.ply, whiteWin(m, "win_after")])];
  const line = pts.map(([p, w], i) => `${i ? "L" : "M"}${X(p).toFixed(2)} ${Y(w).toFixed(2)}`).join(" ");
  const area = `${line} L100 100 L0 100 Z`;
  const dots = g.moves.filter((m) => ERRORS.includes(m.classification))
    .map((m) => `<span class="tl-dot" style="left:${X(m.ply)}%;top:${Y(whiteWin(m, "win_after"))}%;background:var(--quality-${m.classification})" title="${sanWithNo(m.ply, m.played.san)} ${CLASS[lang][m.classification]}"></span>`).join("");
  // Phase labels sit in a band above the plot, so they never cross the fill. Near the right edge a label
  // hangs to the left of its boundary instead of running out of the chart.
  const phases = g.moves.filter((m, i) => i > 0 && m.phase !== g.moves[i - 1].phase)
    .map((m) => `<span class="tl-phase${X(m.ply - 1) > 80 ? " end" : ""}" style="left:${X(m.ply - 1)}%">${compact ? "" : `<span>${PHASE[lang][m.phase]}</span>`}</span>`).join("");
  const step = n > 60 ? 10 : 5;
  const ticks = Array.from({ length: Math.floor(n / 2 / step) }, (_, i) => (i + 1) * step)
    .map((mv) => `<span class="tl-tick" style="left:${X(mv * 2 - 1)}%">${mv}</span>`).join("");
  const cur = moveAt(g, cursor);
  const ev = evalText(posAt(g, cursor).eval);
  return `<div class="timeline${compact ? " compact" : ""}" role="slider" tabindex="0" aria-label="${S[lang].timeline}" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${cursor}" aria-valuetext="${sanWithNo(cursor, cur.played.san)}, ${ev}">
    <div class="tl-plot">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="${area}" fill="${B("square.light")}" fill-opacity="0.9"/>
        <line x1="0" x2="100" y1="50" y2="50" stroke="var(--tl-base)" stroke-dasharray="2 4" vector-effect="non-scaling-stroke"/>
        <path d="${line}" fill="none" stroke="var(--text-secondary)" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>
      ${phases}
      <span class="tl-cursor" style="left:${X(cursor)}%"><i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="c4"></i></span>
      ${dots}
    </div>
    <div class="tl-ruler" aria-hidden="true">${ticks}</div></div>`;
}
const TIMELINE_CSS = `
.timeline{position:relative;padding:20px 10px 0}
.tl-plot{position:relative;height:96px;background:var(--tl-bg)}
.timeline.compact{padding-top:0}
.timeline.compact .tl-plot{height:48px}
.tl-plot svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.tl-dot{position:absolute;width:10px;height:10px;margin:-5px 0 0 -5px;border-radius:50%;box-shadow:0 0 0 2px var(--tl-ring)}
.tl-phase{position:absolute;top:0;bottom:0;border-left:1px solid var(--line-subtle)}
.tl-phase span{position:absolute;top:-19px;left:6px;font:420 12px/16px ${UI};color:var(--text-muted);white-space:nowrap}
.tl-phase.end span{left:auto;right:6px}
.tl-cursor{position:absolute;top:-6px;bottom:-6px;width:0;border-left:1.5px solid var(--accent-text)}
.tl-cursor i{position:absolute;width:5px;height:6px;border:0 solid var(--accent-text)}
.tl-cursor .c1{top:0;left:-9px;border-width:2px 0 0 2px}.tl-cursor .c2{top:0;left:4px;border-width:2px 2px 0 0}
.tl-cursor .c3{bottom:0;left:-9px;border-width:0 0 2px 2px}.tl-cursor .c4{bottom:0;left:4px;border-width:0 2px 2px 0}
.tl-ruler{position:relative;height:18px;border-top:1px solid var(--line-control)}
.tl-tick{position:absolute;top:0;transform:translateX(-50%);padding-top:3px;font:420 11px/14px ${MONO};color:var(--text-muted)}
.tl-tick::before{content:"";position:absolute;top:0;left:50%;height:3px;border-left:1px solid var(--line-control)}
`;

// ---------- studio pieces ----------
function moveList(lang, g, cursor) {
  const rows = [];
  for (let ply = 1; ply <= g.moves.length; ply += 2) {
    const cell = (m) => {
      if (!m) return `<span class="mv-cell empty"></span>`;
      const err = ERRORS.includes(m.classification);
      const markEl = err || m.classification === "best" ? `<span class="mark" style="background:var(--quality-${m.classification})"></span>` : `<span class="mark"></span>`;
      const nag = NAG[m.classification] ? `<span class="mono nag"${err ? ` style="color:var(--quality-text-${m.classification})"` : ""}>${NAG[m.classification]}</span>` : "";
      const current = m.ply === cursor;
      return `<a href="#" class="mv-cell${current ? " current" : ""}"${current ? ' aria-current="step" data-scroll-to' : ""} aria-label="${sanWithNo(m.ply, m.played.san)}, ${CLASS[lang][m.classification]}">${markEl}<span class="san">${m.played.san}</span>${nag}</a>`;
    };
    rows.push(`<div class="mv-row"><span class="mono mv-no">${moveNo(ply)}.</span>${cell(moveAt(g, ply))}${cell(moveAt(g, ply + 1))}</div>`);
  }
  return `<div class="movelist" data-scroller role="list">${rows.join("")}</div>`;
}

function engineLines(lang, g, cursor) {
  const p = posAt(g, cursor);
  return p.lines.map((l) => `<div class="eline"><span class="mono ev">${evalText(l.eval)}</span><span class="mono pv">${numberedLine(cursor + 1, l.moves_san.slice(0, 8))}</span></div>`).join("");
}

function keyMoments(lang, g, selected) {
  return g.summary.key_moments.map((ply) => {
    const m = moveAt(g, ply);
    const err = ERRORS.includes(m.classification);
    const tag = err ? CLASS[lang][m.classification] : m.flags.map((f) => FLAG[lang][f]).filter(Boolean).slice(0, 2).join(" · ");
    return `<a href="#" class="km${ply === selected ? " selected" : ""}"${ply === selected ? ' aria-current="true"' : ""}><span class="mark" style="background:${err ? `var(--quality-${m.classification})` : "var(--quality-best)"}"></span>
      <span class="km-move">${sanWithNo(ply, m.played.san)}${NAG[m.classification] ? `<span class="mono nag"${err ? ` style="color:var(--quality-text-${m.classification})"` : ""}>${NAG[m.classification]}</span>` : ""}</span>
      <span class="km-tag">${tag}</span><span class="mono km-ev">${evalText(posAt(g, ply).eval)}</span></a>`;
  }).join("");
}

function gameHead(lang, g, { run = true } = {}) {
  const s = S[lang];
  const gm = g.game;
  const meta = [gm.event, pgnDate(lang, gm.date), gm.eco ? `${gm.eco} ${gm.opening}` : null].filter(Boolean).join(" · ");
  return `<div class="game-head">
    <a class="btn btn-quiet back" href="#">${icon("arrow-left", { size: 16 })}${s.back}</a>
    <div class="gh-title"><h1>${esc(gm.white)} – ${esc(gm.black)} <span class="mono result">${result(gm.result)}</span></h1><p class="secondary">${esc(meta)}</p></div>
    <div class="gh-acc"><span class="muted">${s.accuracy}</span><span>${s.white} <b class="mono">${num1(lang, g.summary.white.accuracy)}</b></span><span>${s.black} <b class="mono">${num1(lang, g.summary.black.accuracy)}</b></span></div>
    ${run ? `<span class="seg gh-run"><span aria-selected="true">${s.standard} · ${s.depth(16)}</span></span>` : ""}
    <button class="btn">${icon("share-2", { size: 16 })}<span class="lbl">${s.share}</span></button>
    <button class="btn">${icon("clapperboard", { size: 16 })}<span class="lbl">${s.video}</span></button></div>`;
}

function controls(lang, g, cursor) {
  const s = S[lang];
  const b = (name, label) => `<button class="btn btn-quiet icon-btn" aria-label="${label}">${icon(name, { size: 20 })}</button>`;
  return `<div class="controls"><span class="mono eval-readout">${evalText(posAt(g, cursor).eval)}</span>
    <div class="ctl-group">${b("chevron-first", s.first)}${b("chevron-left", s.prev)}${b("play", s.play)}${b("chevron-right", s.next)}${b("chevron-last", s.last)}</div>
    <span class="mono muted ply">${s.moveOf(cursor, g.moves.length)}</span>${b("arrow-up-down", s.flip)}</div>`;
}

function momentPanel(lang, g, ply) {
  const s = S[lang];
  const m = moveAt(g, ply);
  const side = m.color === "white" ? s.white : s.black;
  const before = posAt(g, ply - 1);
  const after = posAt(g, ply);
  const idx = g.summary.key_moments.indexOf(ply) + 1;
  const a = m.annotations[0];
  const motifText = lang === "ru" ? MOTIF_TEXT_RU[a.motif]?.(m) : a.description;
  return `<section class="moment" aria-labelledby="moment-title">
    <div class="mo-nav"><a href="#" class="btn btn-quiet">${icon("arrow-left", { size: 16 })}${s.keyMoments}</a>
      <span class="mono muted">${s.ofMoments(idx, g.summary.key_moments.length)}</span>
      <span class="mo-step"><button class="btn btn-quiet icon-btn" aria-label="${s.prev}">${icon("chevron-left", { size: 18 })}</button><button class="btn btn-quiet icon-btn" aria-label="${s.next}">${icon("chevron-right", { size: 18 })}</button></span></div>
    <h2 id="moment-title" class="mo-title"><span class="mark mark-lg" style="background:var(--quality-${m.classification})"></span>${sanWithNo(ply, m.played.san)}<span class="mono nag" style="color:var(--quality-text-${m.classification})">${NAG[m.classification]}</span><span class="mo-word">${CLASS[lang][m.classification]}</span></h2>
    <p class="mo-chances">${s.chances(side, pct(lang, m.win_before), pct(lang, m.win_after))}</p>
    <div class="mo-compare">
      <div class="mo-cell played"><span class="muted">${s.played}</span><b>${m.played.san}</b><span class="mono">${evalText(m.eval_after)}</span></div>
      <div class="mo-cell bestc"><span class="muted">${s.best}</span><b>${m.best.san}</b><span class="mono">${evalText(m.eval_before)}</span></div></div>
    <div class="seg mo-toggle" role="tablist"><span role="tab" aria-selected="true">${s.refutation}</span><span role="tab" aria-selected="false">${s.bestLine}</span></div>
    <p class="mono mo-line" title="${s.bestLine}: ${numberedLine(ply, before.lines[0].moves_san.slice(0, 6))}">${numberedLine(ply + 1, after.lines[0].moves_san.slice(0, 6))}</p>
    <div class="mo-motif"><span class="motif-name">${MOTIF[lang][a.motif]}</span><span class="motif-conf">${icon("crosshair", { size: 14 })}${CONFIDENCE[lang][a.confidence]}</span><p class="secondary">${esc(motifText)}</p></div>
    <p class="mo-try muted">${icon("move-diagonal", { size: 16 })}<span>${s.tryMove}</span></p></section>`;
}

function coachCard(lang, g, ply) {
  const s = S[lang];
  const c = g.coach_engine_text[String(ply)];
  if (lang === "ru" || !c) {
    return `<section class="coach"><div class="coach-head"><h3>${s.tabCoach}</h3><span class="muted">${s.level}</span></div>
      <p class="secondary">${s.notRequested}</p><button class="btn">${icon("message-square-text", { size: 16 })}${s.explain}</button></section>`;
  }
  return `<section class="coach"><div class="coach-head"><h3>${s.tabCoach}</h3><span class="muted">${s.level}</span></div>
    <p class="coach-source">${icon("info", { size: 14 })}<span><b>${s.coachSource}.</b> ${s.coachNote}</span></p>
    <h4 class="coach-headline">${esc(c.headline)}</h4>
    <p class="prose">${esc(c.what_happened)}</p><p class="prose">${esc(c.why_mistake)}</p><p class="prose">${esc(c.what_to_play)}</p></section>`;
}

const STUDIO_CSS = `
html,body{height:100%}
body{--board:clamp(288px,calc(100vh - 252px),880px);display:flex;flex-direction:column;overflow:hidden}
.studio{flex:1;min-height:0;display:grid;gap:16px 24px;padding:16px 24px 20px;
  grid-template-columns:auto minmax(0,280px) minmax(0,1fr);grid-template-rows:auto auto minmax(0,1fr);
  grid-template-areas:"head head head" "board tl tl" "board moves ctx"}
.game-head{grid-area:head;display:flex;align-items:center;gap:12px;min-width:0}
.game-head .back{margin-left:-14px}
.gh-title{min-width:0;flex:1}
.gh-title h1{font:620 20px/26px ${UI};letter-spacing:-0.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gh-title p{font-size:13px;line-height:18px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.result{font-size:15px;font-weight:500;color:var(--text-secondary);margin-left:6px}
.gh-acc{display:flex;gap:14px;align-items:baseline;font-size:13px;white-space:nowrap;padding:0 8px}
.gh-acc b{font-weight:600;font-size:14px;color:var(--text-primary)}
.board-area{grid-area:board;display:flex;flex-direction:column;gap:12px;align-self:start}
.board-row{display:flex;gap:10px;align-items:flex-start}
.board-row .evalbar{height:var(--board)}
.controls{display:flex;align-items:center;gap:8px;height:40px;padding-left:20px}
.eval-readout{font-size:20px;line-height:24px;font-weight:600;min-width:72px}
.ctl-group{display:flex;gap:2px;margin:0 auto}
.ply{font-size:12px}
.tl-area{grid-area:tl;align-self:start}
.tl-head{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px}
.tl-head h2,.panel h2{font:600 13px/18px ${UI};color:var(--text-secondary)}
.tl-head a{font-size:12px;color:var(--accent-text)}
.moves-area{grid-area:moves;min-height:0;display:flex;flex-direction:column;background:var(--bg-surface);border:1px solid var(--line-subtle)}
.ctx-area{grid-area:ctx;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:20px;padding-right:4px}
.panel-head{display:flex;justify-content:space-between;align-items:center;height:36px;padding:0 12px;border-bottom:1px solid var(--line-subtle)}
.panel-head h2{font:600 13px/18px ${UI};color:var(--text-secondary)}
.movelist{overflow:auto;padding:4px 0;flex:1;min-height:0}
.mv-row{display:grid;grid-template-columns:40px 1fr 1fr;align-items:center;height:28px;padding:0 6px}
.mv-no{font-size:12px;color:var(--text-muted)}
.mv-cell{position:relative;display:flex;align-items:center;gap:7px;height:26px;padding:0 8px;border-radius:3px}
.mv-cell .san{font-weight:450}
.mv-cell.current{background:var(--bg-raised)}
.mv-cell.current .san{font-weight:620}
.mv-cell.current::before,.mv-cell.current::after{content:"";position:absolute;top:0;bottom:0;width:6px;border:2px solid var(--accent-text)}
.mv-cell.current::before{left:0;border-right:0}.mv-cell.current::after{right:0;border-left:0}
.nag{font-size:13px;color:var(--text-secondary)}
.section h2{font:600 13px/18px ${UI};color:var(--text-secondary);margin-bottom:8px}
.eline{display:grid;grid-template-columns:56px 1fr;gap:10px;padding:7px 0;border-top:1px solid var(--line-subtle);font-size:13px;line-height:18px}
.eline .ev{font-weight:600}
.eline .pv{color:var(--text-secondary)}
.km{display:grid;grid-template-columns:8px auto 1fr auto;gap:10px;align-items:center;min-height:36px;padding:0 10px;border-top:1px solid var(--line-subtle)}
.km.selected{background:var(--bg-raised)}
.km-move{font-weight:540;display:inline-flex;gap:4px}
.km-tag{color:var(--text-secondary);font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.km-ev{font-size:12px;color:var(--text-muted)}
.rail-tabs{display:none}
/* moment and coach */
.moment{display:flex;flex-direction:column;gap:12px}
.mo-nav{display:flex;align-items:center;gap:8px}.mo-nav .btn:first-child{margin-left:-14px}
.mo-step{margin-left:auto;display:flex}
.mo-title{display:flex;align-items:center;gap:10px;font:620 22px/28px ${UI}}
.mark-lg{width:12px;height:12px;border-radius:3px}
.mo-title .nag{font-size:20px}
.mo-word{font:540 13px/18px ${UI};color:var(--text-secondary);border:1px solid var(--line-control);border-radius:3px;padding:1px 7px}
.mo-chances{font-size:15px;line-height:22px;font-weight:540}
.mo-compare{display:grid;grid-template-columns:1fr 1fr;gap:1px;background:var(--line-subtle);border:1px solid var(--line-subtle)}
.mo-cell{display:grid;gap:2px;padding:10px 12px;background:var(--bg-surface)}
.mo-cell b{font:620 18px/24px ${UI}}
.mo-cell.bestc b{color:var(--accent-text)}
.mo-cell .mono{font-size:13px;color:var(--text-secondary)}
.mo-toggle{align-self:flex-start}
.mo-line{font-size:13px;line-height:20px}
.mo-motif{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;padding:10px 12px;border:1px solid var(--line-subtle);border-radius:6px}
.motif-name{font-weight:600}
.motif-conf{display:inline-flex;align-items:center;gap:4px;font-size:12px;color:var(--text-secondary)}
.mo-motif p{flex-basis:100%;font-size:13px;line-height:18px}
.mo-try{display:flex;gap:8px;align-items:flex-start;font-size:13px;line-height:18px}
.coach{display:flex;flex-direction:column;gap:12px;padding-top:16px;border-top:1px solid var(--line-subtle)}
.coach .btn{align-self:flex-start}
.coach-head{display:flex;justify-content:space-between;align-items:baseline}
.coach-head h3{font:620 16px/22px ${UI}}
.coach-head span{font-size:12px}
.coach-source{display:flex;gap:8px;align-items:flex-start;font-size:12px;line-height:16px;color:var(--text-secondary);background:var(--bg-surface);padding:8px 10px;border-radius:6px}
.coach-source svg{margin-top:1px;flex:none}
.coach-headline{font:620 16px/22px ${UI};margin:0}
.coach .prose{max-width:68ch}
.studio-bar,.sheet,.mobile-controls,.eval-strip{display:none}
/* below 1280: one rail with tabs */
@media (max-width:1279px){
  .studio{grid-template-columns:auto minmax(0,1fr);grid-template-areas:"head head" "board tl" "board rail"}
  .rail-tabs{display:flex}
}
/* tablet: one column */
@media (max-width:1023px){
  body{--board:min(calc(100vw - 96px),50vh)}
  .studio{grid-template-columns:minmax(0,1fr);grid-template-rows:auto auto auto minmax(0,1fr);
    grid-template-areas:"head" "board" "tl" "rail";overflow:hidden}
  .studio .tl-plot{height:64px}
  .board-area{justify-self:center}
  .gh-acc,.gh-run,.game-head .btn .lbl{display:none}
}
/* mobile: full-width board, sticky controls, panels as bottom sheets */
@media (max-width:639px){
  .topbar{display:none}
  .studio-bar{display:flex;align-items:center;gap:4px;height:48px;padding:0 6px;border-bottom:1px solid var(--line-subtle)}
  .studio-bar .t{flex:1;min-width:0;font:600 15px/20px ${UI};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .eval-strip{display:flex;align-items:center;gap:10px;height:34px;padding:0 14px}
  .eval-strip .mono{font-size:15px;font-weight:600}
  .eval-strip .bar{flex:1;height:6px;background:${B("piece.black-fill")};outline:1px solid var(--line-control)}
  .eval-strip .bar i{display:block;height:100%;background:${B("square.light")}}
  body{--board:calc(100vw - 40px)}
  .studio{padding:0 8px;gap:8px;grid-template-rows:auto auto;align-content:start;grid-template-areas:"board" "tl"}
  .game-head,.controls,.board-row .evalbar,.moves-area,.ctx-area,.rail{display:none !important}
  .sheet{display:flex;flex-direction:column;position:fixed;left:0;right:0;bottom:56px;top:var(--sheet-top);background:var(--bg-surface);border-top:1px solid var(--line-control);border-radius:10px 10px 0 0;box-shadow:${shadow};z-index:4}
  .sheet .grab{width:36px;height:4px;border-radius:2px;background:var(--line-control);margin:8px auto 4px}
  .sheet-body{overflow:auto;padding:4px 14px 12px;flex:1;min-height:0}
  .mobile-controls{display:flex;justify-content:space-around;align-items:center;position:fixed;left:0;right:0;bottom:0;height:56px;background:var(--bg-canvas);border-top:1px solid var(--line-subtle);z-index:5}
  .mobile-controls .btn{width:44px;height:44px}
}
.rail{grid-area:rail;min-height:0;display:flex;flex-direction:column;border:1px solid var(--line-subtle);background:var(--bg-surface)}
.rail-tabs{gap:0;border-bottom:1px solid var(--line-subtle);padding:0 6px}
.rail-tabs span{position:relative;display:inline-flex;align-items:center;height:40px;padding:0 12px;font-weight:540;color:var(--text-secondary)}
.rail-tabs span[aria-selected=true]{color:var(--text-primary)}
.rail-tabs span[aria-selected=true]::after{content:"";position:absolute;left:12px;right:12px;bottom:-1px;height:2px;background:var(--accent-fill)}
.rail-body{overflow:auto;padding:12px;min-height:0;flex:1}
@media (min-width:1280px){.rail{display:none}}
@media (max-width:1279px){.moves-area,.ctx-area{display:none}}
`;

function studio(lang, theme, { g, cursor, mode }) {
  const s = S[lang];
  const m = moveAt(g, cursor);
  const fenPos = posAt(g, cursor);
  const sq = (uci) => [uci.slice(0, 2), uci.slice(2, 4)];
  const isMoment = mode === "moment";
  const after = posAt(g, cursor);
  const refutation = after.lines[0];
  const arrows = isMoment ? [{ from: refutation.moves_uci[0].slice(0, 2), to: refutation.moves_uci[0].slice(2, 4), role: "refutation" }] : [{ from: fenPos.best_move.slice(0, 2), to: fenPos.best_move.slice(2, 4), role: "engine" }];
  const reticle = isMoment ? refutation.moves_uci[0].slice(2, 4) : m.played.uci.slice(2, 4);
  const win = whiteWin(m, "win_after");
  const boardHtml = board({ fen: fenPos.fen, size: "var(--board)", lastMove: sq(m.played.uci), arrows, reticle, theme, pieces });
  const tl = `<div class="tl-area"><div class="tl-head"><h2>${s.timeline}</h2><a href="#">${s.tableView}</a></div>${timeline(lang, g, cursor)}</div>`;
  const ctx = isMoment
    ? `${momentPanel(lang, g, cursor)}${coachCard(lang, g, cursor)}`
    : `<div class="section"><h2>${s.engineLines} · <span class="muted">${s.afterMove(sanWithNo(cursor, m.played.san))}</span></h2>${engineLines(lang, g, cursor)}</div>
       <div class="section"><h2>${s.keyMoments}</h2>${keyMoments(lang, g, null)}</div>`;
  const railTabs = isMoment ? [s.tabMoment, s.tabMoves, s.tabCoach] : [s.tabMoves, s.tabAnalysis, s.tabCoach];
  const railBody = isMoment ? momentPanel(lang, g, cursor) : moveList(lang, g, cursor);
  // Bottom sheet: "half" for a moment (the board and its arrow stay visible), "peek" during replay (the
  // timeline stays visible too). Offsets: studio bar 48, eval strip 34, file rail 18 and gaps.
  const sheetTop = isMoment ? "calc(48px + 34px + var(--board) + 26px)" : "calc(48px + 34px + var(--board) + 26px + 8px + 62px + 8px)";
  const sheetBody = isMoment
    ? momentPanel(lang, g, cursor)
    : `${moveList(lang, g, cursor)}`;
  const mobileB = (name, label) => `<button class="btn btn-quiet icon-btn" aria-label="${label}">${icon(name, { size: 22 })}</button>`;
  const body = `${appTopbar(lang, theme, "games")}
  <div class="studio-bar"><button class="btn btn-quiet icon-btn" aria-label="${s.back}">${icon("arrow-left", { size: 20 })}</button><span class="t">${esc(g.game.white)} – ${esc(g.game.black)}</span><button class="btn btn-quiet icon-btn" aria-label="${s.more}">${icon("ellipsis", { size: 20 })}</button></div>
  <div class="eval-strip"><span class="mono">${evalText(fenPos.eval)}</span><span class="bar"><i style="width:${win}%"></i></span><span class="muted" style="font-size:12px">${sanWithNo(cursor, m.played.san)}</span></div>
  <main class="studio">
    ${gameHead(lang, g)}
    <div class="board-area"><div class="board-row">${`<div class="evalbar" style="background:${B("piece.black-fill")};border:1px solid var(--line-control)"><div style="height:${win}%;background:${B("square.light")}"></div></div>`}${boardHtml}</div>${controls(lang, g, cursor)}</div>
    ${tl}
    <section class="moves-area"><div class="panel-head"><h2>${s.tabMoves}</h2><span class="mono muted" style="font-size:12px">${ENGINE}</span></div>${moveList(lang, g, cursor)}</section>
    <aside class="ctx-area">${ctx}</aside>
    <section class="rail"><div class="rail-tabs" role="tablist">${railTabs.map((t, i) => `<span role="tab" aria-selected="${i === 0}">${t}</span>`).join("")}</div><div class="rail-body" data-scroller>${railBody}</div></section>
  </main>
  <div class="sheet" style="--sheet-top:${sheetTop}" role="dialog" aria-label="${railTabs[0]}"><div class="grab"></div>
    <div class="rail-tabs" role="tablist" style="display:flex">${railTabs.map((t, i) => `<span role="tab" aria-selected="${i === 0}">${t}</span>`).join("")}</div><div class="sheet-body" data-scroller>${sheetBody}</div></div>
  <nav class="mobile-controls" aria-label="Replay">${mobileB("chevron-first", s.first)}${mobileB("chevron-left", s.prev)}${mobileB("play", s.play)}${mobileB("chevron-right", s.next)}${mobileB("chevron-last", s.last)}</nav>`;
  return doc({ lang, theme, title: `${g.game.white} – ${g.game.black}`, body, css: STUDIO_CSS + TIMELINE_CSS + `@media (max-width:639px){.studio .tl-area .tl-head{display:none}.studio .timeline{padding:0}.studio .tl-plot{height:44px}.tl-phase span{display:none}}` });
}

// ---------- dashboard ----------
function errorChips(lang, g) {
  const c = errorCounts(g);
  const chips = ERRORS.filter((k) => c[k] > 0).map((k) => `<span class="chip"><span class="mark" style="background:var(--quality-${k})"></span>${count(lang, c[k], k)}</span>`);
  return chips.length ? chips.join("") : `<span class="muted">${S[lang].noErrors}</span>`;
}
const DASH_CSS = `
.page{max-width:1440px;margin:0 auto;padding:28px 24px 96px}
.page-head{display:flex;align-items:center;gap:16px;margin-bottom:20px;flex-wrap:wrap}
.page-head h1{font:620 28px/34px ${UI};letter-spacing:-0.01em;display:flex;align-items:baseline;gap:10px}
.page-head h1 .count{font:500 15px/20px ${MONO};color:var(--text-muted)}
.page-head .actions{margin-left:auto;display:flex;gap:10px;align-items:center}
.search{width:340px}
table{width:100%;border-collapse:collapse}
th{text-align:left;font:540 13px/18px ${UI};color:var(--text-secondary);height:36px;padding:0 12px;border-bottom:1px solid var(--line-control);white-space:nowrap}
td{padding:10px 12px;border-bottom:1px solid var(--line-subtle);vertical-align:top}
tr.hover td{background:var(--bg-raised)}
.pl{display:grid;gap:2px}
.pl span{display:flex;align-items:flex-start;gap:8px}
.side{width:10px;height:10px;margin-top:5px;border:1px solid var(--line-control);flex:none}
.res{font:500 14px/20px ${MONO}}
.ev2{display:grid;gap:2px}
.small{font-size:13px;line-height:18px}
.chips{display:flex;flex-wrap:wrap;gap:4px 12px}
.chip{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.num{font-family:${MONO};text-align:right}
.pager{display:flex;justify-content:space-between;align-items:center;margin-top:16px;color:var(--text-muted);font-size:13px}
.pl .only-narrow,.game-list{display:none}
th.num{font-family:${UI}}
@media (max-width:1023px){.col-event,.col-moves{display:none}.pl .only-narrow{display:flex}.search{width:260px}}
@media (max-width:639px){
  .page{padding:16px 16px 96px}
  .page-head h1{font-size:24px;line-height:30px}
  .page-head .actions{width:100%;margin:0}
  .page-head .actions .btn{display:none}
  .search{width:100%;flex:1}
  table{display:none}
  .game-list{display:block;margin:0;padding:0;list-style:none}
  .game-list li{padding:14px 0;border-bottom:1px solid var(--line-subtle);display:grid;gap:6px}
  .game-list .top{display:flex;justify-content:space-between;gap:12px}
}
`;
function dashboard(lang, theme) {
  const s = S[lang];
  const gs = data.games;
  const rows = gs.map((g, i) => {
    const gm = g.game;
    const opening = gm.eco ? `<span class="mono">${gm.eco}</span> ${esc(gm.opening)}` : `<span class="muted">—</span>`;
    return `<tr${i === 2 ? ' class="hover"' : ""}>
      <td><div class="pl"><span><i class="side" style="background:${B("piece.white-fill")}"></i>${esc(gm.white)}</span><span><i class="side" style="background:${B("piece.black-fill")}"></i>${esc(gm.black)}</span>
        <span class="only-narrow small muted">${esc(gm.event)} · ${pgnDate(lang, gm.date)}</span></div></td>
      <td class="res">${result(gm.result)}</td>
      <td class="col-event"><div class="ev2"><span>${esc(gm.event)}</span><span class="small muted">${pgnDate(lang, gm.date)}</span></div></td>
      <td>${opening}</td>
      <td class="col-moves num">${moveNo(gm.ply_count)}</td>
      <td><div class="ev2"><div class="chips small">${errorChips(lang, g)}</div><span class="small muted">${s.standard} · ${s.depth(16)}</span></div></td>
      <td><button class="btn btn-quiet icon-btn" aria-label="${s.more}">${icon("ellipsis", { size: 18 })}</button></td></tr>`;
  }).join("");
  const list = gs.map((g) => {
    const gm = g.game;
    return `<li><div class="top"><div class="pl"><span><i class="side" style="background:${B("piece.white-fill")}"></i>${esc(gm.white)}</span><span><i class="side" style="background:${B("piece.black-fill")}"></i>${esc(gm.black)}</span></div><span class="res">${result(gm.result)}</span></div>
      <span class="small muted">${[gm.eco ? `${gm.eco} ${gm.opening}` : null, pgnDate(lang, gm.date), count(lang, moveNo(gm.ply_count), "move")].filter(Boolean).map(esc).join(" · ")}</span>
      <div class="chips small">${errorChips(lang, g)}</div></li>`;
  }).join("");
  const body = `${appTopbar(lang, theme, "games")}
  <main class="page"><div class="page-head"><h1>${s.nav.games}<span class="count">${gs.length}</span></h1>
    <div class="actions"><label class="field search">${icon("search", { size: 16 })}<span>${s.search}</span></label><a class="btn btn-primary" href="#">${icon("file-up", { size: 16 })}${s.importGames}</a></div></div>
    <table><thead><tr><th>${s.players}</th><th>${s.result}</th><th class="col-event">${s.event}</th><th>${s.opening}</th><th class="col-moves num">${s.moves}</th><th>${s.analysis}</th><th><span class="sr">${s.more}</span></th></tr></thead><tbody>${rows}</tbody></table>
    <ul class="game-list">${list}</ul>
    <div class="pager"><span>${s.shown(1, gs.length, gs.length)}</span></div></main>
  ${tabbar(lang, "games")}`;
  return doc({ lang, theme, title: s.nav.games, body, css: DASH_CSS });
}

// ---------- landing ----------
const L = {
  en: {
    how: "How it works", source: "Open source", signIn: "Sign in", create: "Create account",
    headline: "See beyond the moves.",
    lead: "Import a PGN. ChessLens runs Stockfish over every position, finds the moments that decided the game, and explains each one in plain language.",
    cta: "Analyse a game", trust: "Free and open source. Your games stay private unless you share them.",
    caption: (e) => `Anderssen – Dufresne, Berlin 1852. A real ChessLens analysis: ${e}, depth 16.`,
    readTitle: "One game, read end to end",
    steps: [
      ["Import", "Paste a PGN or upload a file from Lichess, Chess.com or a club record. Up to 50 games at a time; a broken game is flagged, never guessed."],
      ["Analyse", "Stockfish evaluates every position. Progress counts the positions done, so it never runs ahead of the work."],
      ["Investigate", "Open a mistake to see the move played against the best one, the refutation and the tactical motif."],
    ],
    honestTitle: "What ChessLens will not do",
    honest: [
      "Invent an evaluation. Every number comes from Stockfish, on your game.",
      "Call an explanation engine-checked unless it passed the engine checks. Otherwise it says where the text came from.",
      "Show progress that is not counting real work.",
      "Call a pattern a trend before enough games support it.",
    ],
    coachTitle: "Teach from the same screen",
    coach: "A light Paper theme for daylight and projectors, read-only share links that need no account, and short videos of a game's key moments.",
    footer: ["MIT licence", "Source code", "Third-party licences"],
    credits: "Analysis by Stockfish (GPL-3.0), run as a separate program. Pieces by Colin M.L. Burnett (BSD-3-Clause).",
  },
  ru: {
    how: "Как это работает", source: "Открытый код", signIn: "Войти", create: "Создать аккаунт",
    headline: "Смотрите дальше ходов.",
    lead: "Загрузите PGN. ChessLens прогоняет каждую позицию через Stockfish, находит моменты, которые решили партию, и объясняет каждый простым языком.",
    cta: "Разобрать партию", trust: "Бесплатно и с открытым кодом. Ваши партии видите только вы, пока сами ими не поделитесь.",
    caption: (e) => `Андерсен – Дюфрен, Берлин, 1852. Настоящий анализ ChessLens: ${e}, глубина 16.`,
    readTitle: "Одна партия от начала до конца",
    steps: [
      ["Импорт", "Вставьте PGN или загрузите файл с Lichess, Chess.com или из клубной записи. До 50 партий за раз; испорченная партия помечается, а не угадывается."],
      ["Анализ", "Stockfish оценивает каждую позицию. Прогресс считает готовые позиции, поэтому никогда не обгоняет работу."],
      ["Разбор", "Откройте ошибку: сыгранный ход рядом с лучшим, опровержение и тактический мотив."],
    ],
    honestTitle: "Чего ChessLens не делает",
    honest: [
      "Не придумывает оценки. Каждое число получено от Stockfish на вашей партии.",
      "Не называет объяснение проверенным движком, если оно не прошло проверку. Иначе указывает, откуда взят текст.",
      "Не показывает прогресс, за которым не стоит реальная работа.",
      "Не называет закономерность тенденцией, пока её не подтвердит достаточно партий.",
    ],
    coachTitle: "Учите с того же экрана",
    coach: "Светлая тема Paper для дневного света и проектора, ссылки только для просмотра без регистрации и короткие видео с ключевыми моментами партии.",
    footer: ["Лицензия MIT", "Исходный код", "Лицензии компонентов"],
    credits: "Анализ — Stockfish (GPL-3.0), запускается отдельной программой. Фигуры — Colin M.L. Burnett (BSD-3-Clause).",
  },
};
const LANDING_CSS = `
.pub-bar{height:64px;display:flex;align-items:center;gap:20px;padding:0 40px;max-width:1440px;margin:0 auto}
.pub-bar nav{display:flex;gap:4px;margin-left:24px}
.pub-bar nav a{padding:0 10px;color:var(--text-secondary);font-weight:540}
.pub-end{margin-left:auto;display:flex;align-items:center;gap:10px}
.wrap{max-width:1440px;margin:0 auto;padding:0 40px}
.hero{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:64px;align-items:center;padding:56px 0 72px}
.hero h1{font:600 72px/74px ${UI};letter-spacing:-0.03em;max-width:11ch;text-wrap:balance}
.lead{font:400 20px/31px ${PROSE};color:var(--text-secondary);max-width:46ch;margin-top:24px}
.cta{display:flex;gap:12px;margin-top:36px;flex-wrap:wrap}
.trust{margin-top:18px;font-size:13px;color:var(--text-muted)}
.specimen{position:relative;--board:520px}
.specimen .board-row{display:flex;gap:10px}
.specimen .evalbar{height:var(--board)}
.card{position:relative;margin:14px 0 0 40px;background:var(--bg-surface);border:1px solid var(--line-control);border-radius:10px;padding:12px 16px;display:grid;gap:6px}
.card .t{display:flex;align-items:center;gap:8px;font:620 18px/24px ${UI}}
.card .t .w{font:540 12px/16px ${UI};color:var(--text-secondary);border:1px solid var(--line-control);border-radius:3px;padding:1px 6px}
.card .b{font-size:13px;line-height:18px;color:var(--text-secondary)}
.card .b b{color:var(--accent-text);font-weight:600}
.cap{margin-top:10px;font-size:12px;line-height:16px;color:var(--text-muted);padding-left:40px}
.specimen .card,.specimen .cap{max-width:calc(var(--board) + 40px)}
.specimen .card{max-width:var(--board)}
section.band{padding:72px 0;border-top:1px solid var(--line-subtle)}
h2.big{font:620 32px/38px ${UI};letter-spacing:-0.015em;margin-bottom:28px;max-width:22ch}
.read{position:relative}
.read .timeline{padding:0}
.read .tl-plot{height:180px}
.steps{display:grid;grid-template-columns:repeat(3,1fr);gap:40px;margin-top:28px}
.step{position:relative;padding-top:14px;border-top:2px solid var(--line-control)}
.step.on{border-top-color:var(--accent-fill)}
.step h3{font:620 17px/22px ${UI};margin-bottom:6px}
.step p{color:var(--text-secondary);max-width:40ch}
.honest{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:64px}
.honest ul{list-style:none;margin:0;padding:0}
.honest li{display:grid;grid-template-columns:24px 1fr;gap:14px;padding:16px 0;border-top:1px solid var(--line-subtle);font-size:16px;line-height:24px}
.honest li:last-child{border-bottom:1px solid var(--line-subtle)}
.honest li svg{color:var(--text-secondary);margin-top:2px}
.coach-band{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:64px;align-items:center}
.coach-band p{font:400 18px/29px ${PROSE};color:var(--text-secondary);max-width:44ch}
.paper-specimen{display:flex;gap:28px;align-items:flex-start;padding:32px;border-radius:10px;--board:300px}
.paper-specimen .mini-list{flex:1;font-size:14px;display:grid;gap:2px;align-content:start}
.paper-specimen .mini-list div{display:grid;grid-template-columns:34px 1fr 1fr;height:28px;align-items:center;padding:0 8px}
.paper-specimen .mini-list .cur{background:var(--bg-raised);font-weight:620}
footer{border-top:1px solid var(--line-subtle);padding:32px 0 48px;color:var(--text-muted);font-size:13px}
footer .row{display:flex;gap:24px;align-items:center;flex-wrap:wrap}
footer a{color:var(--text-secondary)}
footer p{margin-top:12px;max-width:90ch}
@media (max-width:1279px){.specimen{--board:420px}.hero h1{font-size:60px;line-height:62px}}
@media (max-width:1023px){
  .pub-bar{padding:0 24px}.pub-bar nav{display:none}.wrap{padding:0 24px}
  .hero{grid-template-columns:1fr;gap:48px;padding:40px 0 56px}
  .specimen{--board:min(calc(100vw - 120px),560px);justify-self:center}
  .card{position:relative;left:auto;right:auto;bottom:auto;width:auto;margin-top:14px;box-shadow:none}
  .cap{padding-left:0}
  .honest,.coach-band{grid-template-columns:1fr;gap:28px}
  .steps{gap:24px}
}
@media (max-width:639px){
  .pub-bar{padding:0 16px;height:56px;gap:8px}.pub-bar .create{display:none}.pub-end{gap:4px}
  .wrap{padding:0 16px}
  .hero{padding:24px 0 48px}
  .hero h1{font-size:44px;line-height:46px}
  .lead{font-size:18px;line-height:28px}
  .cta .btn{flex:1}
  .specimen{--board:calc(100vw - 72px);justify-self:stretch}
  .card{position:relative;left:auto;right:auto;bottom:auto;width:auto;margin-top:14px;box-shadow:none}
  .cap{padding-left:0}
  section.band{padding:48px 0}
  h2.big{font-size:26px;line-height:32px}
  .read .tl-plot{height:120px}
  .steps{grid-template-columns:1fr;gap:20px}
  .paper-specimen{flex-direction:column;padding:20px;--board:calc(100vw - 110px)}
  .paper-specimen .mini-list{display:none}
}
`;
function landing(lang, theme) {
  const s = L[lang];
  const g = EVERGREEN;
  const ply = 38;
  const m = moveAt(g, ply);
  const after = posAt(g, ply);
  const r = after.lines[0].moves_uci[0];
  const specBoard = board({ fen: after.fen, size: "var(--board)", lastMove: [m.played.uci.slice(0, 2), m.played.uci.slice(2, 4)], arrows: [{ from: r.slice(0, 2), to: r.slice(2, 4), role: "refutation" }], reticle: r.slice(2, 4), theme, pieces });
  const win = whiteWin(m, "win_after");
  const side = m.color === "white" ? S[lang].white : S[lang].black;
  const opera = OPERA;
  const op = posAt(opera, 27);
  const opm = moveAt(opera, 27);
  const paperBoard = board({ fen: op.fen, size: "var(--board)", lastMove: [opm.played.uci.slice(0, 2), opm.played.uci.slice(2, 4)], arrows: [], reticle: opm.played.uci.slice(2, 4), theme: "paper", pieces });
  const mini = [11, 12, 13, 14, 15].map((mv) => {
    const w = moveAt(opera, mv * 2 - 1); const b = moveAt(opera, mv * 2);
    return `<div class="${mv === 14 ? "cur" : ""}"><span class="mono muted">${mv}.</span><span>${w.played.san}</span><span>${b ? b.played.san : ""}</span></div>`;
  }).join("");
  const body = `<header class="pub-bar"><a class="brand" href="#">${mark(theme, 26)}<span>ChessLens</span></a>
    <nav><a href="#">${s.how}</a><a href="#">${s.source}</a></nav>
    <div class="pub-end"><div class="seg" role="group" aria-label="${S[lang].language}"><span aria-pressed="${lang === "en"}">EN</span><span aria-pressed="${lang === "ru"}">RU</span></div>
      <a class="btn btn-quiet" href="#">${s.signIn}</a><a class="btn btn-primary create" href="#">${s.create}</a></div></header>
  <main>
  <div class="wrap"><section class="hero">
    <div><h1>${s.headline}</h1><p class="lead">${s.lead}</p>
      <div class="cta"><a class="btn btn-primary btn-lg" href="#">${icon("file-up", { size: 18 })}${s.cta}</a><a class="btn btn-lg" href="#">${s.signIn}</a></div>
      <p class="trust">${s.trust}</p></div>
    <figure class="specimen" style="margin:0"><div class="board-row"><div class="evalbar" style="background:${B("piece.black-fill")};border:1px solid var(--line-control)"><div style="height:${win}%;background:${B("square.light")}"></div></div>${specBoard}</div>
      <div class="card"><div class="t"><span class="mark" style="width:10px;height:10px;background:var(--quality-blunder)"></span>${sanWithNo(ply, m.played.san)}<span class="mono" style="color:var(--quality-text-blunder)">??</span><span class="w">${CLASS[lang].blunder}</span></div>
        <div class="b">${S[lang].chances(side, pct(lang, m.win_before), pct(lang, m.win_after))}</div>
        <div class="b">${S[lang].best} <b>${sanWithNo(ply, m.best.san)}</b> · ${S[lang].refutation.toLowerCase()} <span class="mono">${numberedLine(ply + 1, after.lines[0].moves_san.slice(0, 3))}</span></div></div>
      <figcaption class="cap">${s.caption(ENGINE)}</figcaption></figure></section></div>
  <section class="band"><div class="wrap"><h2 class="big">${s.readTitle}</h2>
    <div class="read">${timeline(lang, g, ply)}</div>
    <div class="steps">${s.steps.map(([h, p], i) => `<div class="step${i === 2 ? " on" : ""}"><h3>${h}</h3><p>${p}</p></div>`).join("")}</div></div></section>
  <section class="band"><div class="wrap honest"><h2 class="big">${s.honestTitle}</h2>
    <ul>${s.honest.map((t) => `<li>${icon("circle-slash", { size: 20 })}<span>${t}</span></li>`).join("")}</ul></div></section>
  <section class="band"><div class="wrap coach-band"><div><h2 class="big">${s.coachTitle}</h2><p>${s.coach}</p></div>
    <div class="paper-specimen" style="${themeVars("paper")};background:var(--bg-canvas);color:var(--text-primary)">${paperBoard}<div class="mini-list">${mini}</div></div></div></section>
  </main>
  <footer><div class="wrap"><div class="row"><span class="brand">${mark(theme, 20)}<span style="font-size:15px">ChessLens</span></span>${s.footer.map((f) => `<a href="#">${f}</a>`).join("")}</div><p>${s.credits}</p></div></footer>`;
  return doc({ lang, theme, title: "ChessLens", body, css: LANDING_CSS + TIMELINE_CSS });
}

// ---------- render ----------
const VIEW = { desktop: { width: 1440, height: 900 }, tablet: { width: 834, height: 1112 }, mobile: { width: 390, height: 844 }, projector: { width: 1280, height: 720 } };
const jobs = [
  ["landing", "en", "graphite", () => landing("en", "graphite"), ["desktop", "tablet", "mobile"], true],
  ["landing", "ru", "graphite", () => landing("ru", "graphite"), ["desktop", "mobile"], true],
  ["dashboard", "en", "graphite", () => dashboard("en", "graphite"), ["desktop", "tablet", "mobile"], false],
  ["dashboard", "ru", "graphite", () => dashboard("ru", "graphite"), ["desktop", "mobile"], false],
  ["studio-replay", "en", "graphite", () => studio("en", "graphite", { g: OPERA, cursor: 27, mode: "replay" }), ["desktop", "tablet", "mobile"], false],
  ["studio-replay", "ru", "graphite", () => studio("ru", "graphite", { g: OPERA, cursor: 27, mode: "replay" }), ["desktop", "mobile"], false],
  ["studio-replay", "en", "paper", () => studio("en", "paper", { g: OPERA, cursor: 27, mode: "replay" }), ["projector"], false],
  ["studio-blunder", "en", "graphite", () => studio("en", "graphite", { g: EVERGREEN, cursor: 38, mode: "moment" }), ["desktop", "tablet", "mobile"], false],
  ["studio-blunder", "ru", "graphite", () => studio("ru", "graphite", { g: EVERGREEN, cursor: 38, mode: "moment" }), ["desktop", "mobile"], false],
];

// Every document is also loaded at the edges of each breakpoint (SCREEN_MAP §2) and must not scroll
// sideways there. The captures above are the review; these widths are the guard.
const EDGE_WIDTHS = [320, 639, 640, 767, 768, 1023, 1024, 1279, 1280, 1536];

mkdirSync(outDir, { recursive: true });
const only = process.argv[2];
const overflows = [];
const browser = await chromium.launch();
try {
  for (const [screen, lang, theme, build, views, fullPage] of jobs) {
    if (only && !screen.startsWith(only)) continue;
    const file = join(cache, `${screen}-${lang}-${theme}.html`);
    writeFileSync(file, build());
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    await page.goto(pathToFileURL(file).href);
    await assertFontsLoaded(page);
    for (const width of [...EDGE_WIDTHS, ...views.map((v) => VIEW[v].width)]) {
      await page.setViewportSize({ width, height: 900 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (overflow > 0) overflows.push(`${screen}-${lang}-${theme} at ${width}px: ${overflow}px`);
    }
    for (const v of views) {
      await page.setViewportSize(VIEW[v]);
      await page.evaluate(() => { for (const el of document.querySelectorAll("[data-scroll-to]")) { const c = el.closest("[data-scroller]"); if (c) c.scrollTop = el.offsetTop - c.clientHeight / 2 + el.offsetHeight / 2; } });
      const name = `${screen}-${lang}${theme === "paper" ? "-paper" : ""}-${v}.png`;
      await page.screenshot({ path: join(outDir, name), fullPage });
      console.log(`wrote docs/design/prototypes/screens/${name}`);
    }
    await page.close();
  }
} finally {
  await browser.close();
}
if (overflows.length) {
  console.error(`Horizontal overflow:\n  ${overflows.join("\n  ")}`);
  process.exitCode = 1;
}
