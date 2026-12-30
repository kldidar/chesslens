import { useI18n } from "../../i18n/context";
import type { Evidence } from "../../lib/types";
import { Badge } from "../ui/Badge";

/** Badge colour per evidence level; the name is evidence.<level> and its explanation evidence.<level>.hint. */
const TONE: Record<Evidence, "neutral" | "lens" | "good"> = {
  pattern: "lens",
  observation: "neutral",
  none: "good",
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
