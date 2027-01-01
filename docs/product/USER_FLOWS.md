# ChessLens — product scope and user flows

_Roadmap Day 03 · 2026-12-26. Written from the code at `9597f12`, not from intentions. Every screen and
flow below names its route, its API data source, and its loading, error and empty states. Resource
shapes and error codes are defined in [`docs/api/API_CONTRACT.md`](../api/API_CONTRACT.md). Updated on Day 07
(2026-12-30) for password reset and change (ADR-0013)._

## 1. Who ChessLens is for

* **Player (primary).** An online or club player who wants to understand their own games. They:
  * import PGN and run a real engine analysis;
  * replay it, look closely at the mistakes and read coaching;
  * follow their progress across games;
  * now and then share a game or export a video.
* **Coach (primary; added on Day 04, 2026-12-26).** A coach who reviews a student's game and then
  explains it, on a shared screen, through a share link or through an exported video. In R1 a coach uses
  the same flows as a player: they import the student's game into their own account. Separating several
  students inside one account is undecided and not in R1 (`PRODUCT.md`). The coach audience is why the
  design has a light Paper theme and why release 1 ships in English and Russian (ADR-0009, ADR-0010).
* **Viewer (secondary).** Someone who received a share link. They have no account and see one game,
  read-only, showing only what the owner chose to share.

Out of scope:
* a playing server or live games;
* opponent accounts or coaching marketplaces;
* any kind of social feed.

## 2. Scope labels

The roadmap uses "PHASE 0–8" for *engineering* stages. This document uses two *product* labels instead,
so the two are not confused:

* **R1 (release 1)** is what the roadmap's release candidate (Day 54) must contain: the ten product
  outcomes in `IMPLEMENTATION_PLAN.md` §1. Most R1 features already exist; the day shown verifies and
  completes them.
* **Later** is a useful enhancement that R1 does not need. It stays out of the build until R1 is done,
  unless the owner promotes it.

## 3. Screen inventory

Every screen has a purpose and a data source. The "Auth" column says who can open it:
* *public*: anyone;
* *guest*: signed-out visitors only; signed-in users are redirected;
* *owner*: signed-in users, and only their own data.

A signed-out visit to an owner screen redirects to `/login?next=<path>`, which returns there after sign-in.

Every screen sits in one of two frames (ADR-0017, SCREEN_MAP §2). Owner screens have the app shell: from
768 px a top bar with Games, Import, Insights and Videos, the language switch and the account menu (name and
email, Settings, Appearance, Sign out); below 768 px the four sections move to a bottom tab bar; below 640 px
the Studio and the Video Studio have their own bar (back, title, "More"). Public screens have the public
bar ("How it works", "Open source", the language switch, Sign in and Create account, or "Open your games"
when signed in) and a footer with the licence, the source, the third-party licences and the design system.
Each screen names itself in the window title.

| Route | Screen | Purpose | Data source | Auth | Loading / error / empty | Scope |
|---|---|---|---|---|---|---|
| `/` | Landing | Explain the product; lead to sign-up or into the app | `GET /api/auth/me/` (only to switch the call to action) | public | static content; no error or empty state needed | R1 |
| `/register`, `/login` | Auth | Create an account or sign in | `POST /api/auth/register/`, `POST /api/auth/login/` | guest | busy button; field and form errors inline; a notice after a password reset | R1 |
| `/forgot-password` | Forgot password | Ask for a reset link by email | `POST /api/auth/password-reset/` | public | busy button; inline errors; one confirmation whether or not the address has an account | R1 |
| `/reset-password#uid=…&token=…` | New password | Set a new password from the emailed link | `POST /api/auth/password-reset/confirm/` | public | busy button; field error; "This link is incomplete" and "This link no longer works", both linking to a new request | R1 |
| `/dashboard` | Game library | Find, open and delete imported games; see each game's latest analysis | `GET /api/games/?q=&result=&date_from=&date_to=&page=` | owner | skeleton rows; error with retry; "No games yet" linking to import; "No games match …" for an empty search | R1 |
| `/import` | Import | Paste or upload PGN, preview every game, choose which to keep | `POST /api/imports/preview/`, `POST /api/imports/{id}/commit/` | owner | busy buttons; inline errors by code, with a retry where it can help; invalid games shown but not selectable | R1 |
| `/games/:gameId` | Analysis Studio | Run analysis, replay, investigate mistakes, explore, read coaching, share | game, analyses, report, probe and coach endpoints | owner | skeletons; error with retry for the game and the analysis list; an analysis launcher before the first run | R1 |
| `/games/:gameId/video` | Video Studio | Configure, preview and render an MP4 of the game | game, analyses, `POST …/videos/plan/`, `…/videos/` | owner | skeletons; error with retry; "Analyse the game first" when no analysis has finished | R1 |
| `/videos` | Video library | All renders: progress, playback, download, cancel, delete | `GET /api/videos/` | owner | skeletons; error with retry; "No videos yet" | R1 |
| `/insights` | Insights | Honest analytics across the user's analysed games | `GET /api/analytics/report/?color=&last=` | owner | skeletons; error with retry; "No analysed games yet" or "No games match these filters", linking to Import or, when sides are unknown, to Settings | R1 |
| `/settings` | Settings | Appearance on this device, profile, player names, coaching level, board theme, password, public links | `GET/PATCH /api/auth/me/`, `POST /api/auth/password/`, `GET /api/shares/`, `DELETE /api/shares/{id}/` | owner | skeleton for links; inline errors; "You have no public links" | R1 |
| `/s/:token` | Shared game | Read-only view of one game its owner chose to share | `GET /api/public/shares/{token}/` (+ `…/video/`) | public | page loader; error with retry; one message for every not-found case | R1 |
| `/design` | Design system | The living reference of the components and tokens, in the active theme and language (`docs/design/DESIGN_SYSTEM.md`) | none | public | static content | R1 (reference) |
| `*` | Not found | Recover from a wrong link | — | public | — | R1 |

## 4. Permissions

| Action | Anonymous | Signed-in owner | Another signed-in user | Share-link holder |
|---|---|---|---|---|
| Register, sign in | yes | — | — | — |
| Read or change own profile | 401 | yes | — | — |
| Import, list, open, delete games | 401 | own games only | **404** (never 403, so existence is not revealed) | — |
| Start, view, cancel analysis; read report | 401 | own games only | 404 | the shared run only, read-only |
| Probe an explored position | 401 | yes (rate-limited) | — | no |
| Request or read coaching | 401 | own runs only | 404 | stored explanations of the shared run only; never generates new ones |
| Render, list, download, cancel, delete videos | 401 | own videos only | 404 | the one video attached to the link, stream only |
| Analytics report | 401 | own games only | — | no |
| Create, list, revoke share links | 401 | own links only | 404 | no |

"401" means the response carries `error.code` = `not_authenticated` and a `WWW-Authenticate` challenge,
on every endpoint including the video file (ADR-0012). 403 is kept for a signed-in user who is not
allowed, such as a CSRF failure (`permission_denied`). Clients may branch on the status or on
`error.code`.

Unsafe requests must carry the CSRF token (`X-CSRFToken`). Public share endpoints ignore the session
entirely, so being signed in does not change what a link shows.

## 5. Flows

Each flow gives:
* the user story;
* the steps;
* the API calls;
* the states the UI must handle;
* the scope;
* the roadmap day that verifies or completes it.

Error codes are the `error.code` values from the API contract.

### F-01 Sign up, sign in, sign out, recover the account
* **Story:** As a new player, I want an account so that my games and analyses are private to me, and a way
  back in when I forget the password.
* **Steps:**
  1. `/register` asks for an email, a password and an optional display name.
  2. The new user is signed in at once and lands on `/dashboard`.
  3. `/login` returns to `next` when it is present.
  4. Sign out from the account menu in the app shell.
  5. "Forgot password?" on `/login` opens `/forgot-password`. The page confirms in the same words whether
     or not the address has an account, and a worker emails active accounts a link valid once, for one
     hour.
  6. The link opens `/reset-password`, which removes the link from the address bar, takes a new password
     and returns to `/login` with a notice. Every existing session has ended.
* **API:** `GET /api/auth/csrf/` once, then `POST /api/auth/register/` or `/login/`; `POST /api/auth/logout/`;
  `POST /api/auth/password-reset/` and `/password-reset/confirm/`.
* **States:**
  * a busy button;
  * inline field errors in the interface language (`validation_error`: email already taken, weak password;
    Day 11 moved the password rules next to the password field, F-11-2);
  * `invalid_credentials`, without saying which field was wrong;
  * `rate_limited` after repeated attempts: 20 a minute per client, and a 15-minute pause for one address
    after 10 failures from anywhere (ADR-0013);
  * `csrf_failed`, retried once by the SPA with a fresh token;
  * `password_reset_unavailable` when the server has no email provider; `invalid_reset_link` for a wrong,
    used or expired link.
* **Scope:** R1, password reset included; it works only where an email provider is configured, which stays
  optional. **Later:** email verification, which would make email mandatory (ADR-0013).
* **Verified by:** Day 07.

### F-02 Import PGN (paste or upload)
* **Story:** As a player, I want to paste a game or upload a `.pgn` file from any site so that I can
  analyse it.
* **Steps:** `/import` → paste text and press **Preview games**, or choose a file, or drop one anywhere on the page.
  A sample game can be filled in while the text field is empty.
* **API:** `POST /api/imports/preview/`, with JSON `pgn` or multipart `file`.
* **Limits:**
  * 1 MB per upload (`PGN_MAX_UPLOAD_BYTES`);
  * 50 games per import (`PGN_MAX_GAMES_PER_IMPORT`); the preview reports `truncated` when a file has
    more;
  * 600 plies analysed per game (`ANALYSIS_MAX_PLIES`).
* **States:**
  * reading, with the file's name;
  * a wrong file type, several files at once, or more than 1 MB: refused before anything is sent;
  * a failure that is not about the PGN (network, server, rate limit): **Try again** sends the same file or text;
  * `invalid_input`, `file_too_large`, `unsupported_format`, `unreadable_file`, `empty_pgn` and
    `no_games_found`, each with a readable message;
  * per-game `issues` inside the preview: each has a stable code and a message in the interface's
    language; an error (an illegal move, another variant, a comment never closed) makes that game
    impossible to select, a warning (no result, side lines skipped) does not.
* **Safety:** PGN is decoded as text and parsed by python-chess only; it is never executed (ADR-0019). The
  uploaded file name is never used as a storage name. Parsing is bounded: about 0.2 s for any 1 MB file.
* **Scope:** R1. **Verified by:** Days 13–15 and 17.

### F-03 Choose games from a multi-game file
* **Story:** As a player with a 40-game export, I want to keep only the games I care about.
* **Steps:**
  1. The preview lists every game: players, ratings, result, date, opening, move count, first moves and
     validity, with the tag values the game will be stored with.
  2. All valid games start selected, except those already in the user's library, which carry an
     **In your library** badge and a link to the saved game.
  3. The user adjusts the selection, one by one or with **Select all new games**, and presses **Import N games**. One game opens in the workspace;
     several open the library, with a notice of how many were added and how many were already there.
* **API:** `POST /api/imports/{import_id}/commit/` with `indices`.
  * A user has each game once (ADR-0020). Committing an index again, importing the same game from another
    file, or a file holding the same game twice returns the saved game (`created: false`), not a copy.
  * Games left out can be committed later from the same preview.
  * An uncommitted preview expires after 24 hours.
* **States:**
  * invalid games are shown with their issues but cannot be selected;
  * games already in the library start unselected; choosing one opens the saved game;
  * `empty_selection` and `invalid_selection`;
  * no importable game: a notice says so, and the way back is **Edit the text** or **Choose another file**;
  * `not_found` once the preview has expired: **Read it again** sends the same PGN;
  * the game is saved but its analysis could not start: a notice gives the reason.
* **Scope:** R1. **Verified by:** Days 14–15.

### F-04 Game library and history
* **Story:** As a returning player, I want to find a game and see whether it has been analysed.
* **Steps:**
  * `/dashboard` lists games newest first, 20 per page, searchable by player, event, opening or the game's own name,
    and filtered by result and date. The address keeps them, so Back returns to the same list.
  * Each row shows what the latest analysis found: the user's own errors and accuracy when their side is known,
    otherwise both sides' errors. A game without an analysis has **Analyse**.
  * **More** holds **Rename**, which gives the game a name only its owner sees, and **Delete**, which asks for
    confirmation in a dialog that says what is deleted with it.
* **API:** `GET /api/games/?q=&result=&date_from=&date_to=&page=&page_size=`; `PATCH` and
  `DELETE /api/games/{id}/`; `POST /api/games/{id}/analyses/`.
* **States:**
  * skeleton rows;
  * error with retry;
  * "No games yet", with a link to import;
  * "No games match", with a button that clears the search and filters;
  * a date range that ends before it starts: said at the field, nothing is requested.
* **Scope:** R1. **Later:** filters by colour and time control, and sorting (ADR-0021).
* **Verified by:** Day 16.

### F-05 Run an analysis
* **Story:** As a player, I want a real engine analysis of my game, with honest progress.
* **Steps:**
  1. Open a game and choose a preset: Quick (depth 12), Standard (depth 16) or Deep (depth 20).
  2. Press **Analyse**.
  3. Progress shows positions done out of the total, and the user may cancel.
  4. Starting the same preset again returns the existing run instead of creating a duplicate; `force`
     re-runs it.
* **API:**
  * `GET /api/analysis/presets/`;
  * `POST /api/games/{id}/analyses/`;
  * poll `GET /api/analyses/{run_id}/`;
  * `POST /api/analyses/{run_id}/cancel/`;
  * once completed, `GET /api/analyses/{run_id}/report/`.
* **States:**
  * `queued`, `running` (a real counter), `completed`, `cancelled`;
  * `failed`, with a stable `error.code` and a readable message;
  * `rate_limited`.
* **Scope:** R1. A per-user cap on concurrent analyses is still missing; it is R1 work for Day 25 (R-08).
* **Verified by:** Days 18–26.

### F-06 Replay the game
* **Story:** As a player, I want to step through the game with the evaluation always in sync.
* **Steps:**
  * The Studio shows the board, evaluation bar, evaluation graph and move list, all following one
    current ply.
  * Navigate by clicking a move or a point on the graph, with the buttons, or with the keyboard:
    ← → Home End, Space for autoplay, F to flip the board, Esc to leave exploration.
* **API:** the report loaded in F-05. Navigation makes no further requests.
* **States:**
  * before an analysis, replay works without evaluations;
  * a failed analysis shows its error with a retry.
* **Scope:** R1. **Later:** user comments on moves; variation trees beyond the engine lines.
* **Verified by:** Days 27–34.

### F-07 Investigate a mistake
* **Story:** As a player, I want to see why a move was a mistake and what should have been played.
* **Steps:**
  1. Key moments (blunders, mistakes, missed wins) are listed.
  2. Opening one shows:
     * the played move against the engine's best move, with arrows;
     * the evaluation before and after;
     * the engine lines and the detected tactical motifs.
  3. The user can play alternative moves on the board. chess.js decides legality, and the engine
     evaluates each explored position.
* **API:** the report; `GET /api/engine/evaluate/?fen=`, which returns `pending` until the probe finishes
  and then the lines.
* **States:**
  * probe `pending` (spinner) and `completed`;
  * `invalid_fen`, `illegal_position`, `queue_unavailable`;
  * motifs that come from heuristics are labelled as such.
* **Scope:** R1. **Verified by:** Days 33 and 35–36.
* **Known issues:**
  * UI-2: the board leaves the viewport when a moment opens at 1440 × 900;
  * API-1: see the API contract.

### F-08 Read coaching
* **Story:** As a player, I want an explanation in plain language that I can trust.
* **Steps:**
  1. The coach card for a moment requests an explanation at the user's level (beginner, intermediate or
     advanced), which can be changed per request.
  2. It shows the text and whether it passed the engine checks.
  3. The user can ask for a fresh draft.
* **API:**
  * `GET /api/coach/status/`;
  * `GET` or `POST /api/analyses/{run_id}/moves/{ply}/explanation/`;
  * `POST /api/analyses/{run_id}/explanations/` for the batch.
* **Honesty rules:**
  * "Engine-checked" appears only when the validator passed the text (`engine_checked`).
  * Without an AI provider, or when drafts fail validation, the card shows the deterministic engine-based
    text and says so (`source`, `fallback_reason`, `fallback_message`).
* **States:**
  * `queued` or `running` (skeleton), `completed`;
  * `failed`, with a retry;
  * `not_generated` before the first request, and `analysis_not_ready`;
  * `rate_limited`.
* **Scope:** R1. **Verified by:** Days 37–39. A live provider is optional and configured only through the
  environment (§7).

### F-09 Follow progress across games (Insights)
* **Story:** As a player, I want to know what to work on, without invented numbers.
* **Steps:**
  * `/insights` filters by colour (all, white or black) and by window (last 10, 25, 50 or all games).
  * The sections are:
    * where to focus;
    * accuracy over time, with a trend test;
    * mistakes by phase, with 95 % ranges;
    * mistake categories;
    * openings.
  * Each finding is graded as an observation, a pattern or a trend, and links to the moves behind it.
* **API:** `GET /api/analytics/report/?color=&last=`.
* **States:**
  * skeletons;
  * error with retry;
  * "No analysed games yet", or "No games match these filters", with a link to Settings when the user's
    side is unknown in some games;
  * a small sample is labelled as such rather than hidden.
* **Prerequisite:** the user's side must be known in each game. It comes from the player names in
  Settings, or is set per game with `PATCH /api/games/{id}/` and `user_color`.
* **Scope:** R1. **Verified by:** Days 40–41.

### F-10 Share a game
* **Story:** As a player, I want to send one analysed game to a coach or a friend without making anything
  else public.
* **Steps:**
  1. **Share** in the Studio offers three options:
     * hide player names;
     * attach a finished video;
     * an expiry of 1, 7 or 30 days, or until revoked.
  2. A link `/s/<token>` is created.
  3. Links are listed per game and in Settings, with their view counts.
  4. Turning a link off deletes it immediately.
* **API:**
  * owner: `POST /api/shares/`, `GET /api/shares/?game=`, `DELETE /api/shares/{id}/`;
  * viewer: `GET /api/public/shares/{token}/` and `…/video/`.
* **Privacy:**
  * Private by default: nothing is shared without this action.
  * The public payload is allow-listed, never cached (`Cache-Control: private, no-store`) and marked
    `noindex`.
  * It never starts engine or AI work.
* **States:** a single not-found message (`share_not_found`) for unknown, expired and revoked links, so
  the three cannot be told apart.
* **Scope:** R1. **Verified by:** Day 42.

### F-11 Export a video
* **Story:** As a player, I want an MP4 of the game's story to keep or to post.
* **Steps:**
  1. `/games/:id/video` offers aspect (16:9, 9:16 or 1:1), theme, speed, orientation, moments,
     explanation level and title.
  2. The plan preview shows the duration and the featured moments.
  3. **Render** shows real frame progress.
  4. The finished video plays inline or downloads. Renders are listed in `/videos`.
* **API:**
  * `POST /api/analyses/{run_id}/videos/plan/`;
  * `POST /api/analyses/{run_id}/videos/`;
  * `GET /api/videos/`, `GET /api/videos/{id}/`, `POST …/cancel/`, `DELETE /api/videos/{id}/`;
  * `GET /api/videos/{id}/file/`, with `?download=1` for an attachment.
* **Limits:**
  * at most 2 active renders per user (`VIDEO_MAX_ACTIVE_PER_USER`);
  * at most 240 s per video (`VIDEO_MAX_DURATION_SECONDS`);
  * files kept for 30 days (`VIDEO_RETENTION_DAYS`).
* **States:**
  * `queued`, `running` (frames done out of the total), `completed`, `failed`, `cancelled`;
  * expired: `410 video_expired`, and the user renders again;
  * `too_many_active_videos`.
* **Scope:** R1. **Later:** narration, only if it is reliable and optional (Day 48).
* **Verified by:** Days 43–48.

### F-12 Settings
* **Story:** As a player, I want ChessLens to recognise my side and to speak at my level, and to keep my
  account safe.
* **Steps:** `/settings` holds:
  * the Appearance (Graphite, Paper or System), stored on this device rather than in the account, and
    applied at once; the account menu offers the same three choices;
  * the interface language (English or Russian), saved on the account and used on every device where the
    user signs in. The same switch is in the top bar on every screen (ADR-0009, ADR-0017);
  * the display name;
  * the player names the user has on chess sites, up to 10. Adding a name assigns the user's side in
    games imported earlier.
  * the default coaching level;
  * the board theme;
  * the password, changed with the current one in a separate form. This session stays signed in; the
    others end;
  * the list of public links, each of which can be revoked.
* **API:** `GET` and `PATCH /api/auth/me/`, `POST /api/auth/password/`, plus the share endpoints from F-10.
* **States:** inline save errors; "Password changed"; a wrong current password next to its field;
  "You have no public links"; a notice when a language could not be saved on the account (it still applies
  on this device) and when a link is revoked.
* **Scope:** R1, password change included (Day 07). **Later:** export all data, delete the account. Day 51
  decides which of these R1 needs for privacy.

## 6. Later enhancements (not in R1 unless promoted)

| Enhancement | Why later | Earliest day it could be reconsidered |
|---|---|---|
| Email verification | Would make an outbound email provider mandatory; password reset shipped on Day 07 without it (ADR-0013) | 51 |
| Library filters and sorting beyond search | Search covers the core need | 16 |
| User comments and side variations in the move list | Not needed to understand a mistake | 30 |
| Video narration (text-to-speech) | Only if it is reliable and optional | 48 |
| Account data export and deletion | The privacy review decides what R1 needs | 51 |
| Importing directly from chess sites by username | Needs third-party APIs and agreeing to their terms | after R1 |
| Opening explorer and opening-book comparison | A separate data source, and a licence review | after R1 |

## 7. External services and credentials

Every external credential is optional, configured only through the environment, and never entered in or
shown by the UI.

| Service | Variables | Without it |
|---|---|---|
| AI provider (Anthropic or an OpenAI-compatible API) | `AI_PROVIDER`, `AI_MODEL`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `OPENAI_BASE_URL` | `AI_PROVIDER=none` is the default. Coaching uses the deterministic engine-based explainer, and `GET /api/coach/status/` says why (for example "ANTHROPIC_API_KEY is not set."). A missing key is covered by `tests/test_ai_coach.py`. |
| Email | — | Not used. No R1 feature depends on email. |

The following are infrastructure settings, not third-party credentials: `DJANGO_SECRET_KEY`,
`DATABASE_URL`, `REDIS_URL`, `STOCKFISH_PATH` and `FFMPEG_PATH`.
* Production refuses to start without `DJANGO_SECRET_KEY`.
* Everything else has a working default for local use.
* All of them are documented in [`docs/environment.md`](../environment.md).

## 8. Acceptance checklist (initial)

Each roadmap day ticks the items it verifies. An item is ticked only with evidence recorded in
`DAY_LOG.md`: a test, a screenshot or a measurement.

**Defined on Day 03 (this document):**
- [x] Every screen in §3 has a purpose, a data source, an access rule, and loading, error and empty
  states.
- [x] Every external credential is optional and set only through the environment (§7).
- [x] Every `/api/` route is in the API contract, and a test fails when the routes and the contract
  drift apart (`backend/tests/test_api_contract.py`).

**Verified later (owner day):**
- [x] F-01: sign-up, sign-in and sign-out, including throttling and CSRF (07). Also password reset and
  change. Evidence: `backend/tests/test_auth.py`, `backend/tests/test_access_control.py`,
  `frontend/e2e/account.spec.ts` (Day 07 in `DAY_LOG.md`)
- [ ] F-02/F-03: import of real multi-game files from at least two sites; limits and malformed input
  (13–17)
- [x] F-04: library search, filters, pagination, rename and delete (16). Evidence:
  `backend/tests/test_game_library.py`, `frontend/src/pages/Dashboard.test.tsx`, `frontend/e2e/library.spec.ts`
- [ ] F-05: every analysis state, including failure, cancel, resume after a worker crash, and a per-user
  cap (24–26)
- [ ] F-06: replay stays in sync across board, graph, bar and move list, with mouse and keyboard (32)
- [ ] F-07: the mistake view at 390, 768, 1024 and 1440 px without the board leaving the viewport (34, 36)
- [ ] F-08: no explanation is labelled engine-checked unless validation passed (38–39)
- [ ] F-09: no statistic is shown without its sample and grade (40–41)
- [ ] F-10: another user and a signed-out visitor get only what the link allows; revocation is
  immediate (42)
- [ ] F-11: a real MP4 at each aspect; progress, cancel, expiry and download permissions (47–48)
- [ ] F-12: changing player names reassigns sides; settings persist (07, 41)
- [ ] The full-journey E2E covers F-01 to F-11 (52)
