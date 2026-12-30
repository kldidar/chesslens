import { Check } from "lucide-react";
import { useState, type FormEvent } from "react";
import { BoardThemePreview } from "../components/board/BoardThemePreview";
import { LanguageSwitch } from "../components/layout/LanguageSwitch";
import { AppearanceSwitch } from "../components/ui/AppearanceSwitch";
import { Button } from "../components/ui/Button";
import { InlineError, PageLoader, Skeleton } from "../components/ui/Feedback";
import { Field, TextInput } from "../components/ui/Field";
import { Segmented } from "../components/ui/Segmented";
import { Container } from "../components/ui/Layout";
import { useI18n } from "../i18n/context";
import { ApiError } from "../lib/api";
import { cn } from "../lib/format";
import { BOARD_THEMES } from "../lib/theme";
import { useChangePassword, useMe, useRevokeShare, useShares, useUpdateMe } from "../lib/queries";
import { ShareLinkRow } from "../components/sharing/ShareLinkRow";
import type { BoardTheme, ExplanationLevel, User } from "../lib/types";
import { notify } from "../state/notifications";

const LEVELS = ["beginner", "intermediate", "advanced"] as const satisfies readonly ExplanationLevel[];
const THEMES = Object.keys(BOARD_THEMES) as BoardTheme[];

/** Graphite, Paper or System. Kept on this device rather than in the account, so it applies at once. */
function AppearanceSection() {
  const { t } = useI18n();
  return (
    <section className="panel mt-8 space-y-3 p-6" aria-labelledby="appearance-heading">
      <h2 id="appearance-heading" className="text-title-sm">
        {t("appearance.label")}
      </h2>
      <AppearanceSwitch />
      <p className="text-caption text-muted">{t("appearance.hint")}</p>
    </section>
  );
}

/** English or Russian. Saved on the account, so every device the user signs in on follows it (ADR-0009). */
function LanguageSection() {
  const { t } = useI18n();
  return (
    <section className="panel mt-8 space-y-3 p-6" aria-labelledby="language-heading">
      <h2 id="language-heading" className="text-title-sm">
        {t("language.label")}
      </h2>
      <LanguageSwitch />
      <p className="text-caption text-muted">{t("language.hint")}</p>
    </section>
  );
}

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
      <section className="panel space-y-5 p-6">
        <h2 className="text-title-sm">{t("settings.profile")}</h2>
        <Field label={t("settings.displayName")} error={fieldErrors.display_name}>
          {(control) => (
            <TextInput
              {...control}
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          )}
        </Field>
        <Field label={t("settings.aliases")} hint={t("settings.aliasesHint")} error={fieldErrors.player_aliases}>
          {(control) => (
            <TextInput
              {...control}
              placeholder={t("settings.aliasesPlaceholder")}
              value={aliases}
              onChange={(e) => setAliases(e.target.value)}
            />
          )}
        </Field>
      </section>

      <section className="panel space-y-5 p-6">
        <h2 className="text-title-sm">{t("settings.coaching")}</h2>
        <div>
          <p className="mb-2 text-label text-primary" id="level-label">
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

      <section className="panel space-y-4 p-6">
        <h2 className="text-title-sm">{t("settings.board")}</h2>
        {/* Native radios, so arrow keys move the choice; each shows the theme with its decorations. */}
        <fieldset>
          <legend className="sr-only">{t("studio.theme")}</legend>
          <div className="grid grid-cols-3 gap-3">
            {THEMES.map((key) => {
              const active = key === theme;
              return (
                <label
                  key={key}
                  className={cn(
                    "flex cursor-pointer flex-col gap-2 rounded-md border p-2 transition-colors",
                    "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus",
                    active ? "border-accent-ink" : "border-hairline hover:border-control",
                  )}
                >
                  <input
                    type="radio"
                    name="board-theme"
                    value={key}
                    checked={active}
                    onChange={() => setTheme(key)}
                    className="sr-only"
                  />
                  <BoardThemePreview theme={key} className="h-auto w-full" />
                  <span className="flex items-center justify-between gap-2 px-0.5 text-label text-primary">
                    {t(`boardTheme.${key}`)}
                    {active && <Check size={15} className="text-accent-ink" aria-hidden />}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      </section>

      <div className="flex items-center gap-4">
        <Button type="submit" variant="primary" loading={update.isPending}>
          {t("settings.save")}
        </Button>
        {saved && !update.isPending && (
          <span role="status" className="flex items-center gap-1.5 text-body-ui text-accent-ink">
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
    <form onSubmit={onSubmit} className="panel mt-8 space-y-5 p-6" aria-labelledby="password-heading" noValidate>
      <div>
        <h2 id="password-heading" className="text-title-sm">
          {t("settings.password")}
        </h2>
        <p className="mt-1 text-body-ui text-muted">{t("settings.passwordLead")}</p>
      </div>
      {/* Lets password managers tie the new password to this account. */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <Field label={t("settings.currentPassword")} error={fieldErrors.current_password}>
        {(control) => (
          <TextInput
            {...control}
            type="password"
            autoComplete="current-password"
            required
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
        )}
      </Field>
      <Field label={t("reset.newPassword")} hint={t("auth.passwordHint")} error={fieldErrors.new_password}>
        {(control) => (
          <TextInput
            {...control}
            type="password"
            autoComplete="new-password"
            required
            minLength={10}
            value={next}
            onChange={(e) => setNext(e.target.value)}
          />
        )}
      </Field>
      <div className="flex items-center gap-4">
        <Button type="submit" variant="secondary" loading={change.isPending}>
          {t("settings.changePassword")}
        </Button>
        {done && !change.isPending && (
          <span role="status" className="flex items-center gap-1.5 text-body-ui text-accent-ink">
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
    <section className="panel mt-8 space-y-4 p-6" aria-labelledby="links-heading">
      <div>
        <h2 id="links-heading" className="text-title-sm">
          {t("settings.links")}
        </h2>
        <p className="mt-1 text-body-ui text-muted">{t("settings.linksLead")}</p>
      </div>
      {shares.isPending ? (
        <Skeleton className="h-16" />
      ) : shares.isError ? (
        <InlineError>{errorText(shares.error)}</InlineError>
      ) : shares.data.length === 0 ? (
        <p className="text-body-ui text-muted">{t("settings.noLinks")}</p>
      ) : (
        <ul className="space-y-2">
          {shares.data.map((link) => (
            <ShareLinkRow
              key={link.id}
              link={link}
              showGame
              revoking={revoke.isPending && revoke.variables === link.id}
              onRevoke={() => revoke.mutate(link.id, { onSuccess: () => notify("success", t("share.revokedNotice")) })}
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
    <Container className="py-8">
      <div className="max-w-2xl">
        <h1 className="text-page-title">{t("settings.title")}</h1>
        {me.data && (
          <p className="mt-2 text-body-ui text-muted">{t("settings.signedInAs", { email: me.data.email })}</p>
        )}
        {me.data ? (
          <>
            <AppearanceSection />
            <LanguageSection />
            <SettingsForm user={me.data} />
            <ChangePassword email={me.data.email} />
            <PublicLinks />
          </>
        ) : (
          <PageLoader />
        )}
      </div>
    </Container>
  );
}
