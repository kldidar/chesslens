# ADR-0013 — Account security: password reset, sign-in limits and CSRF errors

**Status:** accepted · 2026-12-30 (roadmap Day 07). Builds on ADR-0006 (sessions and CSRF, not JWT) and
refines ADR-0012 (a CSRF failure now has its own code).

## Context
Day 07 has to make access control real: registration, sign-in and sign-out, password reset, profile
basics, permission helpers, the cookie decision and rate limits. ADR-0006 already settled the session
model: Django sessions with CSRF, not JWT, because the SPA and the API share one origin. Checking the code
against that turned up these gaps:

* **No password reset.** A user who forgot the password had no way back in. Reset needs outbound email,
  and the plan requires the email provider to stay optional: a self-hosted instance must run without one.
* **Rate limits could be bypassed.** DRF identifies an anonymous client by `X-Forwarded-For` when
  `NUM_PROXIES` is unset, and it takes the whole header. Any client could send a new value with every
  request and never reach a limit. A test sending three sign-ins with three forged addresses got
  `400, 400, 400` against a limit of two.
* **Sign-in was limited per client only.** 20 attempts a minute per address, with nothing per account, so
  many clients could guess one account's password in parallel.
* **API-4.** A CSRF failure on login or register returned Django's HTML 403 page. On signed-in endpoints it
  was a JSON `permission_denied`, the same code as any other refusal, so a client could not tell that
  fetching a fresh token would help.
* **Ownership checks were repeated by hand.** Each app looked objects up with its own
  `get_object_or_404(..., owner=request.user)`. They were right, but nothing would catch a view that forgot
  the owner, and no test covered every route.
* **Smaller items.** Two sign-ups with one address at the same moment ended in a 500 from the database's
  unique constraint. Lower-case email addresses were a convention of the manager, not a rule of the
  database. The session cookie could be set by a sibling subdomain.

## Decision

### Password reset
1. **Email is optional.** `EMAIL_URL` configures it (`smtp+tls://…`). Without it, reset is switched off
   and `POST /api/auth/password-reset/` answers `503 password_reset_unavailable`, which the page shows; an
   administrator can still run `manage.py changepassword`. Development defaults to `consolemail://`. In
   production, `EMAIL_URL` without `PUBLIC_BASE_URL` and `DEFAULT_FROM_EMAIL` stops start-up.
2. **The answer never says whether an account exists.** Every valid request answers `202` with the same
   body. The request only queues a task with the address; the worker looks it up and emails active
   accounts only. So the request does the same work for every address, and its timing is the same too.
3. **The token is Django's `PasswordResetTokenGenerator`**, signed with the secret key over the user's
   password hash, last sign-in and email. It works once (the password hash changes), for one hour
   (`PASSWORD_RESET_TIMEOUT`, down from Django's three days), and only while the account is unchanged.
   Every bad link gets one answer, `invalid_reset_link`.
4. **The link carries the uid and token in the fragment**: `PUBLIC_BASE_URL/reset-password#uid=…&token=…`.
   Browsers never send a fragment to a server, so the token cannot reach access logs or a `Referer`
   header. The page reads it once and removes it from the address bar. The base URL comes from settings,
   never from the request's `Host` header.
5. **The email is plain text** in English or Russian (the request's `language`): no HTML, images or
   tracking. One address receives at most three reset emails an hour; further requests still answer 202.
   The task's `argsrepr` keeps the address out of Celery's logs.
6. **A reset or a password change ends the user's other sessions.** Django ties each session to the
   password hash. A change keeps the current session; a reset signs the user out everywhere, and they sign
   in with the new password. Both clear the sign-in pause.
7. **No email verification in release 1.** Verification would make email mandatory. Without it, someone
   can register with an address that is not theirs; the address's real owner can then take the account over
   with a reset, which is the safe direction.

### Sign-in limits
8. **Clients are identified by the connecting address.** `NUM_PROXIES` comes from `TRUSTED_PROXY_COUNT`
   (default 0), so `X-Forwarded-For` is read only through proxies the operator declared. This applies to
   every throttle, the `public_share` one included.
9. **Per-account sign-in pause.** After 10 failed sign-ins for one address within 15 minutes, from any
   number of clients, sign-in for that address answers `429 rate_limited` (with `retry_after`) until the
   window ends, even with the right password, so a pause is not an oracle. It counts unknown addresses the
   same way, so a pause reveals nothing about whether an account exists. A wrong current password on the
   change-password form counts too, so a stolen session cannot guess faster than the sign-in form.
   *Trade-off:* someone who knows an address can keep its sign-in paused by failing on purpose. Password
   reset still works during a pause and lifts it, and the pause ends on its own. Per-account limits with
   that cost are preferred to unlimited parallel guessing.
10. **Registration says when an address is taken.** Hiding it properly would mean "check your email to
    finish", which needs mandatory email (see 7). The `auth` rate limit bounds how fast addresses can be
    tested this way.

### Errors, cookies, ownership
11. **A CSRF failure is `403 csrf_failed` in the JSON envelope**, on every endpoint. Django's own check
    (login, register, password reset) goes through `CSRF_FAILURE_VIEW`; DRF's check (signed-in
    endpoints) through `ChallengeSessionAuthentication.enforce_csrf`, which also logs the reason to
    `django.security.csrf`. Paths outside `/api/`, such as the admin, keep Django's page. The SPA fetches
    a fresh token and retries such a request once. `permission_denied` stays for other refusals.
12. **The session cookie is `__Host-sessionid` when cookies are Secure.** Browsers accept a `__Host-`
    cookie only if it is Secure, host-only and on `/`, so another subdomain cannot plant a session. Plain
    HTTP development keeps `sessionid`. The CSRF cookie keeps its name, because the SPA reads it; Django's
    Origin and Referer checks over HTTPS already refuse a forged request from another subdomain.
13. **Lower-case email is a database rule.** A check constraint (`users_user_email_lowercase`) refuses any
    other form, which makes the existing unique index case-insensitive. A concurrent duplicate sign-up now
    answers `validation_error` on `email` instead of 500.
14. **One helper for private objects.** `apps.common.permissions.owned_or_404` looks an object up through
    its owner, so another user's object is a 404 like a missing one; every view and service uses it.
    `tests/test_access_control.py` takes every route from Django and its access level from the API
    contract's index, then checks that anonymous requests get 401 and that user A gets 404 for user B's
    identifiers on every private route and method, with B's data unchanged.
15. **No social sign-in.** No provider is chosen and no credentials exist (the roadmap's condition).

## Consequences
* New endpoints: `POST /api/auth/password/`, `POST /api/auth/password-reset/` and
  `POST /api/auth/password-reset/confirm/`; new error codes `csrf_failed`, `invalid_reset_link` and
  `password_reset_unavailable`; `service_unavailable` is now raised when the queue refuses a reset email.
  The API contract and its test cover them.
* New settings: `EMAIL_URL`, `DEFAULT_FROM_EMAIL`, `PUBLIC_BASE_URL`, `PASSWORD_RESET_EMAILS_PER_HOUR`,
  `TRUSTED_PROXY_COUNT`, `LOGIN_FAILURE_LIMIT`, `LOGIN_FAILURE_WINDOW_SECONDS` (`docs/environment.md`).
  An operator behind a proxy must set `TRUSTED_PROXY_COUNT`, or every client behind that proxy shares one
  limit.
* Deployments that switch to Secure cookies sign everyone out once, because the cookie name changes.
* The worker on the `default` queue sends the emails, so it needs the email settings too.
* Django 6 encodes long email lines as quoted-printable; mail clients decode it. The E2E recovery test
  decodes it itself.
* The SPA has three new screens: "Forgot password?", "Choose a new password" and the password section of
  Settings. They use the current styling; Day 10 restyles them with the rest of the app.
