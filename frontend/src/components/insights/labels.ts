import type { Outcome } from "../../lib/types";

export const OUTCOME_LABEL: Record<Outcome, string> = {
  win: "Win",
  draw: "Draw",
  loss: "Loss",
  unfinished: "Unfinished",
};

export const PHASE_LABEL = { opening: "Opening", middlegame: "Middlegame", endgame: "Endgame" } as const;

export function formatInsightDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  if (!year || !month || !day) return iso;
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}
