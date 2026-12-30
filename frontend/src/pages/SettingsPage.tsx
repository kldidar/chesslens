import { Check } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "../components/ui/Button";
import { InlineError, PageLoader, Skeleton } from "../components/ui/Feedback";
import { Segmented } from "../components/ui/Segmented";
import { useI18n } from "../i18n/context";
import { ApiError } from "../lib/api";
import { cn } from "../lib/format";
import { BOARD_THEMES } from "../lib/theme";
import { useChangePassword, useMe, useRevokeShare, useShares, useUpdateMe } from "../lib/queries";
import { ShareLinkRow } from "../components/sharing/ShareLinkRow";
import type { BoardTheme, ExplanationLevel, User } from "../lib/types";

const LEVELS = ["beginner", "intermediate", "advanced"] as const satisfies readonly ExplanationLevel[];

function SettingsForm({ user }: { user: User }) {
  const { t, errorText } = useI18n();
  const update = useUpdateMe();
  const [displayName, setDisplayName] = useState(user.display_name);
  const [aliases, setAliases] = useState(user.player_aliases.join(", "));
  const [level, setLevel] = useState<ExplanationLevel>(user.explanation_level);
  const [theme, setTheme] = useState<BoardTheme>(user.board_theme);
  const [saved, setSaved] = useState(false);
  const fieldErrors = update.error instanceof ApiError ? update.error.fieldErrors : {};

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSaved(false);
    update.mutate(
      {
        display_name: displayName.trim(),
        player_aliases: aliases
          .split(/[,\n]/)
          .map((a) => a.trim())
          .filter(Boolean),
        explanation_level: level,
        board_theme: theme,
      },
      { onSuccess: () => setSaved(true) },
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-8 space-y-8">
      <section className="card space-y-5 p-6">
        <h2 className="text-lg font-semibold">{t("settings.profile")}</h2>
        <div>
          <label htmlFor="display_name" className="mb-1.5 block text-sm font-medium">
            {t("settings.displayName")}
          </label>
          <input
            id="display_name"
            className="input"
            maxLength={80}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
          <InlineError>{fieldErrors.display_name}</InlineError>
        </div>
        <div>
          <label htmlFor="aliases" className="mb-1.5 block text-sm font-medium">
            {t("settings.aliases")}
          </label>
          <input
            id="aliases"
            className="input"
            placeholder={t("settings.aliasesPlaceholder")}
            value={aliases}
            onChange={(e) => setAliases(e.target.value)}
            aria-describedby="aliases-hint"
          />
          <p id="aliases-hint" className="mt-1.5 text-xs text-fog-500">
            {t("settings.aliasesHint")}
          </p>
          <InlineError>{fieldErrors.player_aliases}</InlineError>
        </div>
      </section>

      <section className="card space-y-5 p-6">
        <h2 className="text-lg font-semibold">{t("settings.coaching")}</h2>
        <div>
          <p className="mb-2 text-sm font-medium" id="level-label">
            {t("coach.level")}
          </p>
          <Segmented
            label={t("coach.level")}
            value={level}
            onChange={setLevel}
            options={LEVELS.map((value) => ({
              value,
              label: t(`level.${value}`),
              description: t(`settings.level.${value}.hint`),
            }))}
          />
        </div>
      </section>

      <section className="card space-y-4 p-6">
        <h2 className="text-lg font-semibold">{t("settings.board")}</h2>
        <div role="radiogroup" aria-label={t("studio.theme")} className="flex flex-wrap gap-3">
          {(Object.keys(BOARD_THEMES) as BoardTheme[]).map((key) => {
            const colours = BOARD_THEMES[key];
            const active = key === theme;
            return (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setTheme(key)}
                className={cn(
                  "flex items-center gap-3 rounded-xl border p-2 pr-4 transition-colors",
                  active ? "border-lens-400/60 bg-lens-400/[0.06]" : "border-white/10 hover:border-white/20",
                )}
              >
                <span className="grid h-10 w-10 grid-cols-2 overflow-hidden rounded-md" aria-hidden>
                  <span style={{ background: colours.light }} />
                  <span style={{ background: colours.dark }} />
                  <span style={{ background: colours.dark }} />
                  <span style={{ background: colours.light }} />
                </span>
                <span className="text-sm">{t(`boardTheme.${key}`)}</span>
                {active && <Check size={15} className="text-lens-400" aria-hidden />}
              </button>
            );
          })}
        </div>
      </section>

      <div className="flex items-center gap-4">
        <Button type="submit" variant="primary" loading={update.isPending}>
          {t("settings.save")}
        </Button>
        {saved && !update.isPending && (
          <span role="status" className="flex items-center gap-1.5 text-sm text-q-best">
            <Check size={15} aria-hidden /> {t("common.saved")}
          </span>
        )}
        {update.error && Object.keys(fieldErrors).length === 0 && <InlineError>{errorText(update.error)}</InlineError>}
      </div>
    </form>
  );
}

/** A separate form, so saving settings never sends a password. Other devices are signed out on success. */
export function ChangePassword({ email }: { email: string }) {
  const { t, errorText } = useI18n();
  const change = useChangePassword();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [done, setDone] = useState(false);
  const fieldErrors = change.error instanceof ApiError ? change.error.fieldErrors : {};
  const generalError = change.error && Object.keys(fieldErrors).length === 0 ? errorText(change.error) : null;

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setDone(false);
    change.mutate(
      { current_password: current, new_password: next },
      {
        onSuccess: () => {
          setCurrent("");
          setNext("");
          setDone(true);
        },
      },
    );
  }

  return (
    <form onSubmit={onSubmit} className="card mt-8 space-y-5 p-6" aria-labelledby="password-heading" noValidate>
      <div>
        <h2 id="password-heading" className="text-lg font-semibold">
          {t("settings.password")}
        </h2>
        <p className="mt-1 text-sm text-fog-400">{t("settings.passwordLead")}</p>
      </div>
      {/* Lets password managers tie the new password to this account. */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <div>
        <label htmlFor="current-password" className="mb-1.5 block text-sm font-medium">
          {t("settings.currentPassword")}
        </label>
        <input
          id="current-password"
          type="password"
          className="input"
          autoComplete="current-password"
          required
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          aria-invalid={Boolean(fieldErrors.current_password) || undefined}
          aria-describedby={fieldErrors.current_password ? "current-password-error" : undefined}
        />
        <InlineError id="current-password-error">{fieldErrors.current_password}</InlineError>
      </div>
      <div>
        <label htmlFor="new-password" className="mb-1.5 block text-sm font-medium">
          {t("reset.newPassword")}
        </label>
        <input
          id="new-password"
          type="password"
          className="input"
          autoComplete="new-password"
          required
          minLength={10}
          value={next}
          onChange={(e) => setNext(e.target.value)}
          aria-invalid={Boolean(fieldErrors.new_password) || undefined}
          aria-describedby={fieldErrors.new_password ? "new-password-error" : "new-password-hint"}
        />
        {!fieldErrors.new_password && (
          <p id="new-password-hint" className="mt-1.5 text-xs text-fog-500">
            {t("auth.passwordHint")}
          </p>
        )}
        <InlineError id="new-password-error">{fieldErrors.new_password}</InlineError>
      </div>
      <div className="flex items-center gap-4">
        <Button type="submit" variant="secondary" loading={change.isPending}>
          {t("settings.changePassword")}
        </Button>
        {done && !change.isPending && (
          <span role="status" className="flex items-center gap-1.5 text-sm text-q-best">
            <Check size={15} aria-hidden /> {t("settings.passwordChanged")}
          </span>
        )}
        <InlineError>{generalError}</InlineError>
      </div>
    </form>
  );
}

/** Every public link the user has made, so they can be reviewed and turned off in one place. */
function PublicLinks() {
  const { t, errorText } = useI18n();
  const shares = useShares(null);
  const revoke = useRevokeShare();
  return (
    <section className="card mt-8 space-y-4 p-6" aria-labelledby="links-heading">
      <div>
        <h2 id="links-heading" className="text-lg font-semibold">
          {t("settings.links")}
        </h2>
        <p className="mt-1 text-sm text-fog-400">{t("settings.linksLead")}</p>
      </div>
      {shares.isPending ? (
        <Skeleton className="h-16" />
      ) : shares.isError ? (
        <InlineError>{errorText(shares.error)}</InlineError>
      ) : shares.data.length === 0 ? (
        <p className="text-sm text-fog-500">{t("settings.noLinks")}</p>
      ) : (
        <ul className="space-y-2">
          {shares.data.map((link) => (
            <ShareLinkRow
              key={link.id}
              link={link}
              showGame
              revoking={revoke.isPending && revoke.variables === link.id}
              onRevoke={() => revoke.mutate(link.id)}
            />
          ))}
        </ul>
      )}
      {revoke.isError && <InlineError>{errorText(revoke.error)}</InlineError>}
    </section>
  );
}

export default function SettingsPage() {
  const { t } = useI18n();
  const me = useMe();
  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <p className="eyebrow">{t("settings.eyebrow")}</p>
      <h1 className="font-display text-4xl">{t("settings.title")}</h1>
      {me.data && <p className="mt-2 text-sm text-fog-400">{t("settings.signedInAs", { email: me.data.email })}</p>}
      {me.data ? (
        <>
          <SettingsForm user={me.data} />
          <ChangePassword email={me.data.email} />
          <PublicLinks />
        </>
      ) : (
        <PageLoader />
      )}
    </div>
  );
}
