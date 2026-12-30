import { useI18n } from "../../i18n/context";
import type { Evidence } from "../../lib/types";
import { Badge, type BadgeTone } from "../ui/Badge";

/**
 * Badge tone per evidence level; the name is evidence.<level> and its explanation evidence.<level>.hint. Only
 * a statistically clear pattern takes the accent: an observation must not look like a finding.
 */
const TONE: Record<Evidence, BadgeTone> = {
  pattern: "accent",
  observation: "neutral",
  none: "neutral",
  not_measured: "neutral",
};

export function EvidenceBadge({ evidence }: { evidence: Evidence }) {
  const { t } = useI18n();
  return (
    <Badge
      tone={TONE[evidence]}
      title={t(`evidence.${evidence}.hint`)}
      className={evidence === "not_measured" ? "opacity-70" : undefined}
    >
      {t(`evidence.${evidence}`)}
    </Badge>
  );
}
