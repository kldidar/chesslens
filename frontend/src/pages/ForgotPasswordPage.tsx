import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { AuthCard } from "../components/layout/AuthCard";
import { Button } from "../components/ui/Button";
import { InlineError } from "../components/ui/Feedback";
import { ApiError, errorMessage } from "../lib/api";
import { emailLanguage } from "../lib/auth";
import { useRequestPasswordReset } from "../lib/queries";

export default function ForgotPasswordPage() {
  const reset = useRequestPasswordReset();
  const [email, setEmail] = useState("");
  const fieldErrors = reset.error instanceof ApiError ? reset.error.fieldErrors : {};
  const generalError = reset.error && !fieldErrors.email ? errorMessage(reset.error) : null;

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    reset.mutate({ email: email.trim(), language: emailLanguage() });
  }

  return (
    <AuthCard
      title="Reset your password"
      lead={
        reset.isSuccess
          ? "Open the link in the email to choose a new password."
          : "Enter the email you signed up with, and we will send you a link to choose a new password."
      }
    >
      {reset.isSuccess ? (
        <div role="status" className="mt-6 space-y-3 text-sm">
          <p className="font-medium">Check your inbox.</p>
          <p className="text-fog-400">
            If an account uses <span className="font-medium text-fog-200">{email.trim()}</span>, an email with a reset
            link is on its way. The link works once, for one hour. Nothing after a few minutes? Check the spam folder,
            or request a new link.
          </p>
          <button type="button" className="font-medium text-lens-300 hover:text-lens-400" onClick={() => reset.reset()}>
            Use another address
          </button>
        </div>
      ) : (
        <form className="mt-6 space-y-4" onSubmit={onSubmit} noValidate>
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
          <InlineError>{generalError}</InlineError>
          <Button type="submit" variant="primary" size="lg" className="w-full" loading={reset.isPending}>
            Send reset link
          </Button>
        </form>
      )}
      <p className="mt-6 text-center text-sm text-fog-400">
        <Link to="/login" className="font-medium text-lens-300 hover:text-lens-400">
          Back to sign in
        </Link>
      </p>
    </AuthCard>
  );
}
