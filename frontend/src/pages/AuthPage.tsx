import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router";
import { AuthCard } from "../components/layout/AuthCard";
import { Button } from "../components/ui/Button";
import { InlineError, Notice } from "../components/ui/Feedback";
import { useI18n } from "../i18n/context";
import { ApiError } from "../lib/api";
import { PASSWORD_RESET_NOTICE } from "../lib/auth";
import { useLogin, useMe, useRegister } from "../lib/queries";

function safeNext(raw: string | null): string {
  // Only allow same-site relative paths (prevents open redirects via ?next=).
  if (raw && raw.startsWith("/") && !raw.startsWith("//") && !raw.startsWith("/\\")) return raw;
  return "/dashboard";
}

export default function AuthPage({ mode }: { mode: "login" | "register" }) {
  const { t, rich, errorText, locale } = useI18n();
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const navigate = useNavigate();
  const location = useLocation();
  const afterReset = (location.state as { notice?: string } | null)?.notice === PASSWORD_RESET_NOTICE;
  const me = useMe();
  const login = useLogin();
  const register = useRegister();
  const mutation = mode === "login" ? login : register;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");

  if (me.data) return <Navigate to={next} replace />;

  const fieldErrors = mutation.error instanceof ApiError ? mutation.error.fieldErrors : {};
  const generalError =
    mutation.error && !(mutation.error instanceof ApiError && Object.keys(fieldErrors).length > 0)
      ? errorText(mutation.error)
      : null;

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const onSuccess = () => void navigate(next, { replace: true });
    if (mode === "login") login.mutate({ email, password }, { onSuccess });
    // The new account starts in the language it was created in (ADR-0009).
    else register.mutate({ email, password, display_name: displayName, language: locale }, { onSuccess });
  }

  const isRegister = mode === "register";
  const switchTo = `${isRegister ? "/login" : "/register"}${params.get("next") ? `?next=${encodeURIComponent(next)}` : ""}`;
  return (
    <AuthCard
      title={isRegister ? t("auth.register.title") : t("auth.login.title")}
      lead={isRegister ? t("auth.register.lead") : t("auth.login.lead")}
    >
      {afterReset && !isRegister && (
        <Notice tone="success" live className="mt-5">
          {t("auth.passwordChanged")}
        </Notice>
      )}
      <form className="mt-6 space-y-4" onSubmit={onSubmit} noValidate>
        {isRegister && (
          <div>
            <label htmlFor="display_name" className="mb-1.5 block text-body-ui font-medium">
              {t("auth.name")} <span className="font-normal text-muted">{t("auth.optional")}</span>
            </label>
            <input
              id="display_name"
              className="input"
              autoComplete="nickname"
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
            <InlineError>{fieldErrors.display_name}</InlineError>
          </div>
        )}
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
        <div>
          <div className="mb-1.5 flex items-baseline justify-between gap-3">
            <label htmlFor="password" className="block text-body-ui font-medium">
              {t("auth.password")}
            </label>
            {!isRegister && (
              <Link to="/forgot-password" className="text-body-ui text-accent-ink hover:text-accent-ink">
                {t("auth.forgot")}
              </Link>
            )}
          </div>
          <input
            id="password"
            type="password"
            className="input"
            autoComplete={isRegister ? "new-password" : "current-password"}
            required
            minLength={isRegister ? 10 : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={Boolean(fieldErrors.password) || undefined}
            aria-describedby={fieldErrors.password ? "password-error" : isRegister ? "password-hint" : undefined}
          />
          {isRegister && !fieldErrors.password && (
            <p id="password-hint" className="mt-1.5 text-caption text-muted">
              {t("auth.passwordHint")}
            </p>
          )}
          <InlineError id="password-error">{fieldErrors.password}</InlineError>
        </div>
        <InlineError>{generalError}</InlineError>
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={mutation.isPending}>
          {isRegister ? t("auth.createAccount") : t("auth.signIn")}
        </Button>
      </form>
      <p className="mt-6 text-center text-body-ui text-muted">
        {rich(isRegister ? "auth.haveAccount" : "auth.newHere", {
          link: (chunks) => (
            <Link to={switchTo} className="font-medium text-accent-ink hover:text-accent-ink">
              {chunks}
            </Link>
          ),
        })}
      </p>
    </AuthCard>
  );
}
