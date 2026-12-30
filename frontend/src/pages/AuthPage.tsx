import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router";
import { AuthCard } from "../components/layout/AuthCard";
import { Button } from "../components/ui/Button";
import { InlineError } from "../components/ui/Feedback";
import { ApiError, errorMessage } from "../lib/api";
import { PASSWORD_RESET_NOTICE } from "../lib/auth";
import { useLogin, useMe, useRegister } from "../lib/queries";

function safeNext(raw: string | null): string {
  // Only allow same-site relative paths (prevents open redirects via ?next=).
  if (raw && raw.startsWith("/") && !raw.startsWith("//") && !raw.startsWith("/\\")) return raw;
  return "/dashboard";
}

export default function AuthPage({ mode }: { mode: "login" | "register" }) {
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
      ? errorMessage(mutation.error)
      : null;

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const onSuccess = () => void navigate(next, { replace: true });
    if (mode === "login") login.mutate({ email, password }, { onSuccess });
    else register.mutate({ email, password, display_name: displayName }, { onSuccess });
  }

  const isRegister = mode === "register";
  return (
    <AuthCard
      title={isRegister ? "Create your account" : "Welcome back"}
      lead={
        isRegister
          ? "Your games stay private unless you choose to share them."
          : "Sign in to continue analysing your games."
      }
    >
      {afterReset && !isRegister && (
        <p role="status" className="mt-5 rounded-lg border border-q-best/30 bg-q-best/[0.06] px-3 py-2 text-sm">
          Your password has been changed. Sign in with the new one.
        </p>
      )}
      <form className="mt-6 space-y-4" onSubmit={onSubmit} noValidate>
        {isRegister && (
          <div>
            <label htmlFor="display_name" className="mb-1.5 block text-sm font-medium">
              Name <span className="font-normal text-fog-500">(optional)</span>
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
          <label htmlFor="email" className="mb-1.5 block text-sm font-medium">
            Email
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
            <label htmlFor="password" className="block text-sm font-medium">
              Password
            </label>
            {!isRegister && (
              <Link to="/forgot-password" className="text-sm text-lens-300 hover:text-lens-400">
                Forgot password?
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
            <p id="password-hint" className="mt-1.5 text-xs text-fog-500">
              At least 10 characters, not a common password.
            </p>
          )}
          <InlineError id="password-error">{fieldErrors.password}</InlineError>
        </div>
        <InlineError>{generalError}</InlineError>
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={mutation.isPending}>
          {isRegister ? "Create account" : "Sign in"}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-fog-400">
        {isRegister ? "Already have an account? " : "New to ChessLens? "}
        <Link
          to={`${isRegister ? "/login" : "/register"}${params.get("next") ? `?next=${encodeURIComponent(next)}` : ""}`}
          className="font-medium text-lens-300 hover:text-lens-400"
        >
          {isRegister ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </AuthCard>
  );
}
