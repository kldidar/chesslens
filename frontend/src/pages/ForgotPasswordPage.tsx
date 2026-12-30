import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { AuthCard } from "../components/layout/AuthCard";
import { Button } from "../components/ui/Button";
import { InlineError } from "../components/ui/Feedback";
import { useI18n } from "../i18n/context";
import { ApiError } from "../lib/api";
import { useRequestPasswordReset } from "../lib/queries";

export default function ForgotPasswordPage() {
  const { t, rich, errorText, locale } = useI18n();
  const reset = useRequestPasswordReset();
  const [email, setEmail] = useState("");
  const fieldErrors = reset.error instanceof ApiError ? reset.error.fieldErrors : {};
  const generalError = reset.error && !fieldErrors.email ? errorText(reset.error) : null;

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    // The email is written in the language of the interface the request came from.
    reset.mutate({ email: email.trim(), language: locale });
  }

  return (
    <AuthCard title={t("forgot.title")} lead={reset.isSuccess ? t("forgot.leadSent") : t("forgot.lead")}>
      {reset.isSuccess ? (
        <div role="status" className="mt-6 space-y-3 text-body-ui">
          <p className="font-medium">{t("forgot.checkInbox")}</p>
          <p className="text-muted">
            {rich(
              "forgot.sent",
              { email: (chunks) => <span className="font-medium text-primary">{chunks}</span> },
              { email: email.trim() },
            )}
          </p>
          <button
            type="button"
            className="font-medium text-accent-ink hover:text-accent-ink"
            onClick={() => reset.reset()}
          >
            {t("forgot.another")}
          </button>
        </div>
      ) : (
        <form className="mt-6 space-y-4" onSubmit={onSubmit} noValidate>
          <div>
            <label htmlFor="email" className="mb-1.5 block text-body-ui font-medium">
              {t("auth.email")}
            </label>
            <input
              id="email"
              type="email"
              className="input"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={Boolean(fieldErrors.email) || undefined}
              aria-describedby={fieldErrors.email ? "email-error" : undefined}
            />
            <InlineError id="email-error">{fieldErrors.email}</InlineError>
          </div>
          <InlineError>{generalError}</InlineError>
          <Button type="submit" variant="primary" size="lg" className="w-full" loading={reset.isPending}>
            {t("forgot.send")}
          </Button>
        </form>
      )}
      <p className="mt-6 text-center text-body-ui text-muted">
        <Link to="/login" className="font-medium text-accent-ink hover:text-accent-ink">
          {t("forgot.backToSignIn")}
        </Link>
      </p>
    </AuthCard>
  );
}
