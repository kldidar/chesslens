import type { EmailLanguage } from "./types";

/** `location.state.notice` the sign-in page shows after a password reset. */
export const PASSWORD_RESET_NOTICE = "password-reset";

/** The emailed link is `/reset-password#uid=…&token=…`: the fragment never reaches a server (ADR-0013). */
export function readResetLink(hash: string): { uid: string; token: string } | null {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const uid = params.get("uid");
  const token = params.get("token");
  return uid && token ? { uid, token } : null;
}

/** The reset email's language. Until the interface is translated (Day 09 onwards), it follows the browser. */
export function emailLanguage(languages: readonly string[] = navigator.languages): EmailLanguage {
  return languages[0]?.toLowerCase().startsWith("ru") ? "ru" : "en";
}
