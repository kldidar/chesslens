import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { AuthCard } from "../components/layout/AuthCard";
import { Button } from "../components/ui/Button";
import { InlineError } from "../components/ui/Feedback";
import { useI18n } from "../i18n/context";
import { ApiError } from "../lib/api";
import { PASSWORD_RESET_NOTICE, readResetLink } from "../lib/auth";
import { useConfirmPasswordReset } from "../lib/queries";

function RequestNewLink({ title, lead }: { title: string; lead: string }) {
  const { t } = useI18n();
  return (
    <AuthCard title={title} lead={lead}>
      <p className="mt-6 text-center text-body-ui">
        <Link to="/forgot-password" className="font-medium text-accent-ink hover:text-accent-ink">
          {t("reset.requestNew")}
        </Link>
      </p>
    </AuthCard>
  );
}

export default function ResetPasswordPage() {
  const { t, errorText } = useI18n();
  const location = useLocation();
  const navigate = useNavigate();
  // Read the link once, then take it out of the address bar so it is not left on screen or in history.
  const [link] = useState(() => readResetLink(location.hash));
  useEffect(() => {
    if (location.hash) void navigate({ pathname: location.pathname, hash: "" }, { replace: true });
  }, [location.hash, location.pathname, navigate]);

  const confirm = useConfirmPasswordReset();
  const [password, setPassword] = useState("");

  if (!link) {
    return <RequestNewLink title={t("reset.incomplete.title")} lead={t("reset.incomplete.lead")} />;
  }
  if (confirm.error instanceof ApiError && confirm.error.code === "invalid_reset_link") {
    return <RequestNewLink title={t("reset.expired.title")} lead={errorText(confirm.error)} />;
  }

  const fieldErrors = confirm.error instanceof ApiError ? confirm.error.fieldErrors : {};
  const generalError = confirm.error && !fieldErrors.password ? errorText(confirm.error) : null;

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!link) return;
    confirm.mutate(
      { ...link, password },
      { onSuccess: () => void navigate("/login", { replace: true, state: { notice: PASSWORD_RESET_NOTICE } }) },
    );
  }

  return (
    <AuthCard title={t("reset.title")} lead={t("reset.lead")}>
      <form className="mt-6 space-y-4" onSubmit={onSubmit} noValidate>
        <div>
          <label htmlFor="new-password" className="mb-1.5 block text-body-ui font-medium">
            {t("reset.newPassword")}
          </label>
          <input
            id="new-password"
            type="password"
            className="input"
            autoComplete="new-password"
            required
            minLength={10}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={Boolean(fieldErrors.password) || undefined}
            aria-describedby={fieldErrors.password ? "password-error" : "password-hint"}
          />
          {!fieldErrors.password && (
            <p id="password-hint" className="mt-1.5 text-caption text-muted">
              {t("auth.passwordHint")}
            </p>
          )}
          <InlineError id="password-error">{fieldErrors.password}</InlineError>
        </div>
        <InlineError>{generalError}</InlineError>
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={confirm.isPending}>
          {t("reset.submit")}
        </Button>
      </form>
    </AuthCard>
  );
}
