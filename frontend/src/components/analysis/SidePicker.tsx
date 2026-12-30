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
  const setSide = useSetGameSide(gameId);
  const pending = setSide.isPending ? setSide.variables : undefined;
  const current: Choice = pending !== undefined ? (pending ?? "none") : (value ?? "none");
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-fog-400">
      <span aria-hidden>You played</span>
      <Segmented<Choice>
        label="Which side you played"
        size="sm"
        value={current}
        onChange={(choice) => setSide.mutate(choice === "none" ? null : choice)}
        options={[
          { value: "white", label: "White", description: white },
          { value: "black", label: "Black", description: black },
          { value: "none", label: "Neither", description: "Not my game: leave it out of Insights" },
        ]}
      />
      {setSide.isError && <span className="text-q-blunder">Could not save. Try again.</span>}
    </div>
  );
}
