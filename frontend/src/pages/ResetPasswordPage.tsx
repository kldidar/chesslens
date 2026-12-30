import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { AuthCard } from "../components/layout/AuthCard";
import { Button } from "../components/ui/Button";
import { InlineError } from "../components/ui/Feedback";
import { ApiError, errorMessage } from "../lib/api";
import { PASSWORD_RESET_NOTICE, readResetLink } from "../lib/auth";
import { useConfirmPasswordReset } from "../lib/queries";

function RequestNewLink({ title, lead }: { title: string; lead: string }) {
  return (
    <AuthCard title={title} lead={lead}>
      <p className="mt-6 text-center text-sm">
        <Link to="/forgot-password" className="font-medium text-lens-300 hover:text-lens-400">
          Request a new link
        </Link>
      </p>
    </AuthCard>
  );
}

export default function ResetPasswordPage() {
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
    return (
      <RequestNewLink
        title="This link is incomplete"
        lead="Open the link from the email again, or ask for a new one."
      />
    );
  }
  if (confirm.error instanceof ApiError && confirm.error.code === "invalid_reset_link") {
    return <RequestNewLink title="This link no longer works" lead={confirm.error.message} />;
  }

  const fieldErrors = confirm.error instanceof ApiError ? confirm.error.fieldErrors : {};
  const generalError = confirm.error && !fieldErrors.password ? errorMessage(confirm.error) : null;

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!link) return;
    confirm.mutate(
      { ...link, password },
      { onSuccess: () => void navigate("/login", { replace: true, state: { notice: PASSWORD_RESET_NOTICE } }) },
    );
  }

  return (
    <AuthCard
      title="Choose a new password"
      lead="You will sign in with it afterwards. Every device signed in to your account is signed out."
    >
      <form className="mt-6 space-y-4" onSubmit={onSubmit} noValidate>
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
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={Boolean(fieldErrors.password) || undefined}
            aria-describedby={fieldErrors.password ? "password-error" : "password-hint"}
          />
          {!fieldErrors.password && (
            <p id="password-hint" className="mt-1.5 text-xs text-fog-500">
              At least 10 characters, not a common password.
            </p>
          )}
          <InlineError id="password-error">{fieldErrors.password}</InlineError>
        </div>
        <InlineError>{generalError}</InlineError>
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={confirm.isPending}>
          Set new password
        </Button>
      </form>
    </AuthCard>
  );
}
