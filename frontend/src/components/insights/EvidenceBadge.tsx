import { Badge } from "../ui/Badge";
import type { Evidence } from "../../lib/types";

const EVIDENCE: Record<Evidence, { label: string; tone: "neutral" | "lens" | "good"; title: string }> = {
  pattern: {
    label: "Pattern",
    tone: "lens",
    title: "Recurs across enough different games that chance alone is an unlikely explanation.",
  },
  observation: {
    label: "Observation",
    tone: "neutral",
    title: "Happened in your analysed games, but there is not enough evidence to call it a habit.",
  },
  none: { label: "Not seen", tone: "good", title: "Did not occur in the analysed games." },
  not_measured: { label: "Not measured", tone: "neutral", title: "ChessLens cannot measure this reliably yet." },
};

export function EvidenceBadge({ evidence }: { evidence: Evidence }) {
  const meta = EVIDENCE[evidence];
  return (
    <Badge tone={meta.tone} title={meta.title} className={evidence === "not_measured" ? "opacity-70" : undefined}>
      {meta.label}
    </Badge>
  );
}
