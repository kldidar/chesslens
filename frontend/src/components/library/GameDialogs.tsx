import { useEffect, useRef, useState } from "react";
import { useI18n } from "../../i18n/context";
import { useDeleteGame, useRenameGame } from "../../lib/queries";
import type { GameSummary } from "../../lib/types";
import { notify } from "../../state/notifications";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { InlineError } from "../ui/Feedback";
import { Field } from "../ui/Field";

/** The server's limit for `Game.title`. */
const TITLE_MAX = 120;

/** Gives a game the owner's own name. The players and the other PGN tags stay as imported. */
export function RenameDialog({ game, onClose }: { game: GameSummary; onClose: () => void }) {
  const { t, errorText } = useI18n();
  const [title, setTitle] = useState(game.title);
  const input = useRef<HTMLInputElement>(null);
  const rename = useRenameGame();
  // After the dialog has opened, which puts the focus on its first control.
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);

  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title={t("library.rename.title")}
      description={t("common.vs", { white: game.white, black: game.black })}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          rename.mutate({ id: game.id, title: title.trim() }, { onSuccess: onClose });
        }}
      >
        <Field
          label={t("library.rename.label")}
          hint={t("library.rename.hint")}
          error={rename.error ? errorText(rename.error) : undefined}
        >
          {(control) => (
            <input
              {...control}
              ref={input}
              className="input"
              value={title}
              maxLength={TITLE_MAX}
              onChange={(event) => setTitle(event.target.value)}
            />
          )}
        </Field>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" variant="primary" loading={rename.isPending}>
            {t("common.save")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function DeleteDialog({ game, onClose }: { game: GameSummary; onClose: () => void }) {
  const { t, errorText } = useI18n();
  const remove = useDeleteGame();
  const players = { white: game.white, black: game.black };
  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title={t("library.delete.title")}
      description={game.title ? `${game.title} · ${t("common.vs", players)}` : t("common.vs", players)}
      footer={
        <>
          <Button onClick={onClose}>{t("common.cancel")}</Button>
          <Button
            variant="danger"
            loading={remove.isPending}
            onClick={() =>
              remove.mutate(game.id, {
                onSuccess: () => {
                  onClose();
                  // The row leaves the list, so a notice confirms it (and is read out where focus was lost).
                  notify("success", t("library.deleted", players));
                },
              })
            }
          >
            {t("library.delete.confirm")}
          </Button>
        </>
      }
    >
      <p className="text-body-ui text-secondary">{t("library.delete.body")}</p>
      {remove.error && <InlineError>{errorText(remove.error)}</InlineError>}
    </Dialog>
  );
}
