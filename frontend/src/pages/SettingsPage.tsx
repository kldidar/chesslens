import { Check } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "../components/ui/Button";
import { InlineError, PageLoader, Skeleton } from "../components/ui/Feedback";
import { Segmented } from "../components/ui/Segmented";
import { ApiError, errorMessage } from "../lib/api";
import { cn } from "../lib/format";
import { BOARD_THEMES } from "../lib/theme";
import { useChangePassword, useMe, useRevokeShare, useShares, useUpdateMe } from "../lib/queries";
import { ShareLinkRow } from "../components/sharing/ShareLinkRow";
import type { BoardTheme, ExplanationLevel, User } from "../lib/types";

function SettingsForm({ user }: { user: User }) {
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
        <h2 className="text-lg font-semibold">Profile</h2>
        <div>
          <label htmlFor="display_name" className="mb-1.5 block text-sm font-medium">
            Display name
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
            Your player names
          </label>
          <input
            id="aliases"
            className="input"
            placeholder="e.g. magnus_fan, Jane Doe"
            value={aliases}
            onChange={(e) => setAliases(e.target.value)}
            aria-describedby="aliases-hint"
          />
          <p id="aliases-hint" className="mt-1.5 text-xs text-fog-500">
            Comma-separated usernames as they appear in your PGNs. ChessLens uses them to know which side you played.
          </p>
          <InlineError>{fieldErrors.player_aliases}</InlineError>
        </div>
      </section>

      <section className="card space-y-5 p-6">
        <h2 className="text-lg font-semibold">Coaching</h2>
        <div>
          <p className="mb-2 text-sm font-medium" id="level-label">
            Explanation level
          </p>
          <Segmented
            label="Explanation level"
            value={level}
            onChange={setLevel}
            options={[
              { value: "beginner", label: "Beginner", description: "Plain language, one idea at a time" },
              { value: "intermediate", label: "Intermediate", description: "Concrete lines and plans" },
              { value: "advanced", label: "Advanced", description: "Dense, variation-heavy" },
            ]}
          />
        </div>
      </section>

      <section className="card space-y-4 p-6">
        <h2 className="text-lg font-semibold">Board</h2>
        <div role="radiogroup" aria-label="Board theme" className="flex flex-wrap gap-3">
          {(Object.keys(BOARD_THEMES) as BoardTheme[]).map((key) => {
            const t = BOARD_THEMES[key];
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
                  <span style={{ background: t.light }} />
                  <span style={{ background: t.dark }} />
                  <span style={{ background: t.dark }} />
                  <span style={{ background: t.light }} />
                </span>
                <span className="text-sm">{t.label}</span>
                {active && <Check size={15} className="text-lens-400" aria-hidden />}
              </button>
            );
          })}
        </div>
      </section>

      <div className="flex items-center gap-4">
        <Button type="submit" variant="primary" loading={update.isPending}>
          Save settings
        </Button>
        {saved && !update.isPending && (
          <span role="status" className="flex items-center gap-1.5 text-sm text-q-best">
            <Check size={15} aria-hidden /> Saved
          </span>
        )}
        {update.error && Object.keys(fieldErrors).length === 0 && (
          <InlineError>{errorMessage(update.error)}</InlineError>
        )}
      </div>
    </form>
  );
}

/** A separate form, so saving settings never sends a password. Other devices are signed out on success. */
export function ChangePassword({ email }: { email: string }) {
  const change = useChangePassword();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [done, setDone] = useState(false);
  const fieldErrors = change.error instanceof ApiError ? change.error.fieldErrors : {};
  const generalError = change.error && Object.keys(fieldErrors).length === 0 ? errorMessage(change.error) : null;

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
          Password
        </h2>
        <p className="mt-1 text-sm text-fog-400">Changing it signs you out on every other device.</p>
      </div>
      {/* Lets password managers tie the new password to this account. */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <div>
        <label htmlFor="current-password" className="mb-1.5 block text-sm font-medium">
          Current password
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
          New password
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
            At least 10 characters, not a common password.
          </p>
        )}
        <InlineError id="new-password-error">{fieldErrors.new_password}</InlineError>
      </div>
      <div className="flex items-center gap-4">
        <Button type="submit" variant="secondary" loading={change.isPending}>
          Change password
        </Button>
        {done && !change.isPending && (
          <span role="status" className="flex items-center gap-1.5 text-sm text-q-best">
            <Check size={15} aria-hidden /> Password changed
          </span>
        )}
        <InlineError>{generalError}</InlineError>
      </div>
    </form>
  );
}

/** Every public link the user has made, so they can be reviewed and turned off in one place. */
function PublicLinks() {
  const shares = useShares(null);
  const revoke = useRevokeShare();
  return (
    <section className="card mt-8 space-y-4 p-6" aria-labelledby="links-heading">
      <div>
        <h2 id="links-heading" className="text-lg font-semibold">
          Public links
        </h2>
        <p className="mt-1 text-sm text-fog-400">
          Games are private. These links show one analysed game, read-only, to anyone who has them. Turning a link off
          takes effect at once.
        </p>
      </div>
      {shares.isPending ? (
        <Skeleton className="h-16" />
      ) : shares.isError ? (
        <InlineError>{errorMessage(shares.error)}</InlineError>
      ) : shares.data.length === 0 ? (
        <p className="text-sm text-fog-500">You have no public links. Create one from a game's Share button.</p>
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
      {revoke.isError && <InlineError>{errorMessage(revoke.error)}</InlineError>}
    </section>
  );
}

export default function SettingsPage() {
  const me = useMe();
  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <p className="eyebrow">Account</p>
      <h1 className="font-display text-4xl">Settings</h1>
      <p className="mt-2 text-sm text-fog-400">Signed in as {me.data?.email}</p>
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
