import { useI18n } from "../../i18n/context";
import { Segmented } from "../ui/Segmented";
import { useSetGameSide } from "../../lib/queries";
import type { Side } from "../../lib/types";

type Choice = Side | "none";

/** "Which side were you?" — Insights only count games where the user's side is known. */
export function SidePicker({
  gameId,
  value,
  white,
  black,
}: {
  gameId: string;
  value: Side | null;
  white: string;
  black: string;
}) {
  const { t } = useI18n();
  const setSide = useSetGameSide(gameId);
  const pending = setSide.isPending ? setSide.variables : undefined;
  const current: Choice = pending !== undefined ? (pending ?? "none") : (value ?? "none");
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 text-caption text-muted">
      <span aria-hidden>{t("side.youPlayed")}</span>
      <Segmented<Choice>
        label={t("side.label")}
        size="sm"
        value={current}
        onChange={(choice) => setSide.mutate(choice === "none" ? null : choice)}
        options={[
          { value: "white", label: t("common.white"), description: white },
          { value: "black", label: t("common.black"), description: black },
          { value: "none", label: t("side.neither"), description: t("side.neitherHint") },
        ]}
      />
      {setSide.isError && <span className="text-q-ink-blunder">{t("side.saveError")}</span>}
    </div>
  );
}
