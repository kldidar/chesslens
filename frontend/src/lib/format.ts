import type { GameSummary, JobStatus } from "./types";

export function playerLine(game: Pick<GameSummary, "white" | "black" | "white_elo" | "black_elo">): string {
  const w = game.white_elo ? `${game.white} (${game.white_elo})` : game.white;
  const b = game.black_elo ? `${game.black} (${game.black_elo})` : game.black;
  return `${w} vs ${b}`;
}

/** PGN dates look like "2024.03.17", "1858.??.??" or "????.??.??". */
export function formatPgnDate(date: string): string | null {
  if (!date || date.startsWith("????")) return null;
  const [y, m, d] = date.split(".");
  if (!y) return null;
  if (!m || m.startsWith("?")) return y;
  const month = Number.parseInt(m, 10);
  const monthName = new Date(2000, month - 1, 1).toLocaleString(undefined, { month: "short" });
  if (!d || d.startsWith("?")) return `${monthName} ${y}`;
  return `${Number.parseInt(d, 10)} ${monthName} ${y}`;
}

export function formatRelative(iso: string): string {
  const then = new Date(iso).getTime();
  const seconds = Math.round((Date.now() - then) / 1000);
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  if (Math.abs(seconds) < 60) return rtf.format(-seconds, "second");
  const minutes = Math.round(seconds / 60);
  if (Math.abs(minutes) < 60) return rtf.format(-minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return rtf.format(-hours, "hour");
  const days = Math.round(hours / 24);
  if (Math.abs(days) < 30) return rtf.format(-days, "day");
  return new Date(iso).toLocaleDateString();
}

export const FINAL_STATUS_LABEL: Record<string, string> = {
  checkmate: "Checkmate",
  stalemate: "Stalemate",
  insufficient_material: "Insufficient material",
  threefold_repetition: "Threefold repetition",
  fivefold_repetition: "Fivefold repetition",
  fifty_moves: "Fifty-move rule",
  seventyfive_moves: "75-move rule",
  ongoing: "Not finished on the board",
};

export function finalStatusLabel(status: string): string {
  return FINAL_STATUS_LABEL[status] ?? status.replaceAll("_", " ");
}

export const JOB_STATUS_LABEL: Record<JobStatus, string> = {
  queued: "Queued",
  running: "Analysing",
  completed: "Analysed",
  failed: "Failed",
  cancelled: "Cancelled",
};

export function pct(value: number | null | undefined, digits = 1): string {
  return value === null || value === undefined ? "–" : `${value.toFixed(digits)}%`;
}

export function formatClock(seconds: number | null): string | null {
  if (seconds === null) return null;
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`
    : `${m}:${String(sec).padStart(2, "0")}`;
}

export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

/** Seconds as m:ss, truncated like media players display it. */
export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null) return "—";
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function formatBytes(bytes: number | null): string {
  if (bytes == null) return "—";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
