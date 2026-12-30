# ADR-0012 — API conventions for release 1

**Status:** accepted · 2026-12-30 (roadmap Day 06). Refined by ADR-0013: a CSRF failure answers its own code,
`csrf_failed`, instead of `permission_denied`.

## Context
Day 03 wrote the API contract down as implemented and found four inconsistencies that Day 06 owns
(`docs/api/API_CONTRACT.md` §5):
* **API-2:** only the game list was paginated. Four other lists returned plain arrays cut at a silent cap
  (analyses of a game 20, videos of an analysis 50, video library 100, share links 200).
* **API-3:** "not signed in" was 403 on every DRF endpoint and 401 on the video file. DRF answers 403
  when its first authenticator offers no `WWW-Authenticate` challenge, which session authentication
  does not.
* **API-5:** `validation_error.details` was a field→messages object from serializers, but a
  `[{field, message}]` list from video options, analytics filters and share links. The SPA's
  `ApiError.fieldErrors` reads only the object form, so for those three places it returned nothing; only
  the general message reached the user.
* **API-6:** the API has no version.

The SPA is the only client. It is built from the same repository and served from the same origin as
the API, so the two always ship together.

## Decision
1. **Not signed in is 401 everywhere.** A `ChallengeSessionAuthentication` subclass of DRF's session
   authentication sends `WWW-Authenticate: Session realm="ChessLens"`, so DRF answers 401; the video file
   view sends the same header. `Session` is not a scheme browsers act on, so no login dialog appears.
   403 now means only "you are known but may not do this": a CSRF failure or another denied permission.
2. **One shape for `validation_error.details`:** a field name mapped to a list of messages, the shape
   DRF serializers already produce. `apps.common.exceptions.field_errors()` builds it for errors raised
   outside serializers; an error that belongs to no field goes under `non_field_errors`.
3. **Every list endpoint is paginated** with the existing `DefaultPagination`: `{count, next, previous,
   results}`, `?page` and `?page_size` (at most 100), with a stable order (newest first, then by id). The
   SPA's `api.getAll()` asks for pages of 100 and follows `next`, keeping only the path so a proxy can
   never send it to another origin, and stops after 50 pages.
4. **No version in the path for release 1.** The only client ships with the API, so a version would add
   a second set of routes and no protection. Instead:
   * changes within release 1 are additive (new fields, new routes, new error codes), and the contract
     test keeps the routes, methods and error codes in sync with `docs/api/API_CONTRACT.md`;
   * the first breaking change after release 1, or the first client that does not ship with the SPA
     (a mobile app, a public API), introduces `/api/v2/` next to `/api/`, which then stays unchanged for
     a stated deprecation period.

## Consequences
* Clients can branch on the status again: 401 means sign in, 403 means not allowed. `error.code` still
  says which (`not_authenticated`, `permission_denied`).
* Field errors from video options, analytics filters and share links are now readable by the SPA's one
  parser, so a form can show them next to the field.
* No list is cut without telling the client; the counts are real.
* `backend/tests/test_api_conventions.py` enforces all three rules on real routes, including a plain
  Django view; `frontend/src/lib/api.test.ts` covers `getAll`.
* Moving to a versioned path later means one URL prefix in `config/urls.py` and the SPA's API client.
