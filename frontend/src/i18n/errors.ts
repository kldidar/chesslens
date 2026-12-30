/**
 * API errors as messages in the reader's language (ADR-0009 §4).
 *
 * The API returns a stable `error.code` (docs/api/API_CONTRACT.md §4); its `message` is English, for logs
 * and developers, and is never shown. A screen can give a code a more specific message where the general one
 * would be vague, for example `not_found` on the import page means "this import expired".
 */
import { ApiError } from "../lib/api";
import { en, type MessageKey } from "./catalogue";
import type { SimpleKey, Translator } from "./translate";

export type ErrorCodeKey = Extract<MessageKey, `error.code.${string}`>;
export type ErrorOverrides = Readonly<Partial<Record<string, SimpleKey>>>;

export function errorCodeKey(code: string | null | undefined): ErrorCodeKey | null {
  if (!code) return null;
  const key = `error.code.${code}`;
  return key in en ? (key as ErrorCodeKey) : null;
}

/** Seconds to wait, from `details.retry_after` of a `rate_limited` error. */
function retryAfter(details: unknown): number | null {
  if (!details || typeof details !== "object") return null;
  const value = (details as { retry_after?: unknown }).retry_after;
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.ceil(value) : null;
}

export function errorText(error: unknown, t: Translator["t"], overrides?: ErrorOverrides): string {
  if (!(error instanceof ApiError)) return t("error.generic");
  const override = overrides?.[error.code];
  if (override) return t(override);
  if (error.code === "rate_limited") {
    const wait = retryAfter(error.details);
    if (wait !== null) {
      return wait < 120
        ? t("error.retrySeconds", { count: wait })
        : t("error.retryMinutes", { count: Math.ceil(wait / 60) });
    }
  }
  const key = errorCodeKey(error.code);
  return key ? t(key) : t("error.generic");
}

/** The message for a failed job's `error.code` (an analysis or a render), or null for an unknown code. */
export function jobErrorText(code: string | null | undefined, t: Translator["t"]): string | null {
  const key = errorCodeKey(code);
  return key ? t(key) : null;
}
