# ChessLens — API contract

_Written on roadmap Day 03 (2026-12-26) from the code at `9597f12`; updated on Day 06 (2026-12-30) for the
conventions in [ADR-0012](../adr/0012-api-conventions-for-release-1.md); updated on Day 07 (2026-12-30) for account
security in [ADR-0013](../adr/0013-account-security.md); on Day 08 an explanation being redone stopped
returning its previous text ([ADR-0014](../adr/0014-database-schema-rules.md)). The product flows that use these endpoints are in [`docs/product/USER_FLOWS.md`](../product/USER_FLOWS.md)._

**Kept honest by a test.** `backend/tests/test_api_contract.py` fails when:
* a route exists in Django but not in the [endpoint index](#2-endpoint-index), or the other way round;
* a route accepts different HTTP methods than the index lists;
* the backend contains an error code that is missing from the [error catalogue](#4-error-catalogue).

Field-level shapes are described below. The TypeScript types the SPA uses are in
`frontend/src/lib/types.ts`.

## 1. Conventions

* **Base path:** `/api/`, on the same origin as the SPA. Release 1 is not versioned: the SPA ships with
  the API, and changes stay additive. ADR-0012 says when `/api/v2/` appears.
* **Format:** JSON in and out (`Content-Type: application/json`). The exceptions are the PGN upload
  (`multipart/form-data`) and video files (`video/mp4` streams).
* **Authentication:** a Django session cookie, valid for 14 days. It is HttpOnly and SameSite=Lax. In
  production it is also Secure and named `__Host-sessionid`, a prefix that stops another subdomain from
  setting it; in plain-HTTP development it is `sessionid`. Every endpoint requires a signed-in user unless
  the index marks it *public*. Changing or resetting the password ends the user's other sessions.
* **CSRF:** `GET /api/auth/csrf/` sets the `csrftoken` cookie. Every `POST`, `PATCH` and `DELETE` must
  echo it in the `X-CSRFToken` header, including the public ones: register, login and password reset. A
  failed check answers `403 csrf_failed` in the JSON envelope; the client can fetch a new token and retry.
* **Identifiers:** UUIDs, except `ply` (an integer; 0 is the starting position) and share tokens
  (opaque strings).
* **Times:** ISO 8601 with a time zone, for example `2026-12-26T10:15:00.123456+00:00`.
* **Ownership:** every object belongs to one user. Another user's object returns **404** `not_found`,
  never 403, so its existence is not revealed.
* **Evaluations** are always White-relative, as `{cp, mate, winner}`:
  * `cp`: centipawns, or null;
  * `mate`: moves to mate, positive when White mates, or null;
  * `winner`: `"white"` or `"black"` for a position that is already decided, otherwise null.

  A mate score is never folded into a centipawn number.
* **Jobs** (analyses, explanations, videos) have a `status`: `queued`, `running`, `completed`, `failed`
  or `cancelled`. Progress counters are real counts, never estimates.

### Errors
Every error from a JSON endpoint has the same shape:

```json
{ "error": { "code": "file_too_large", "message": "The PGN is too large (maximum 1000 KB).", "details": … } }
```

* `code` is stable and machine-readable; clients branch on it.
* `message` is safe to show to the user. It never contains stack traces, file paths or internal
  exception text. It is always English, for logs and developers (ADR-0009 §4); the SPA shows a
  translated text chosen by `code`.
* `details` is optional:
  * for `validation_error`, it always maps a field name to a list of messages, whether a serializer or
    a service raised it; an error that belongs to no single field is under `non_field_errors`
    (ADR-0012). Password rules are under the password field (`password`, `new_password`);
  * for `rate_limited`, it is `{retry_after: seconds}`.

### Language
Field messages in `details` are written in the request's language, taken from `Accept-Language`: `en` or
`ru`, otherwise English (ADR-0017). The SPA sends the language the page is shown in. Responses carry
`Content-Language` and `Vary: Accept-Language`. Nothing else in a response depends on the language; the
password-reset email's language is the `language` field of that request.

### Status codes
| Status | Meaning |
|---|---|
| 200 | OK. Also returned when a POST finds an existing job instead of creating one (analysis, video, explanation). |
| 201 | Created. |
| 202 | Accepted: a batch of explanation jobs was queued, or a password-reset email. |
| 204 | Done, no body (delete, logout, revoke). |
| 206 | Partial content: a byte range of a video. |
| 400 | Invalid input or a broken rule; see `error.code`. |
| 401 | Not signed in (`not_authenticated`) or an invalid session (`authentication_failed`), on every endpoint. The response carries `WWW-Authenticate: Session realm="ChessLens"` (ADR-0012). |
| 403 | The CSRF check failed (`csrf_failed`), on every endpoint including the public ones (ADR-0013). `permission_denied` is reserved for any other refused permission. |
| 404 | Not found, or not yours. |
| 405 | Method not allowed. |
| 409 | Conflicts with the current state (`analysis_not_ready`, `too_many_active_videos`, `video_not_ready`, …). |
| 410 | The video file has expired. |
| 415 | Unsupported `Content-Type`. |
| 416 | The byte range cannot be satisfied. |
| 429 | Throttled (`rate_limited`), including a paused sign-in. |
| 500 | `internal_error`. Details go to the server log only. |
| 503 | A dependency is unavailable: password reset without an email provider (`password_reset_unavailable`), or a queue that refused the job (`service_unavailable`). |

### Pagination
* **Every list is paginated** (ADR-0012): the game list, the analyses of a game, the videos of an
  analysis, the video library and the share links. They accept `?page=1&page_size=20` (`page_size` at
  most 100) and return `{count, next, previous, results}`, newest first. `next` and `previous` are
  absolute URLs or null. A page past the end is `404 not_found`.
* Nothing is cut silently: `count` is the real total.

### Rate limits
Defaults come from environment variables (`docs/environment.md`); counters are kept in Redis. A client is
identified by its connecting address. `X-Forwarded-For` is read only through the number of proxies set in
`TRUSTED_PROXY_COUNT` (default 0), so a client cannot pick a new identity per request (ADR-0013).

| Scope | Default | Applies to |
|---|---|---|
| `anon` | 120/min | every anonymous request |
| `user` | 1200/min | every signed-in request |
| `auth` | 20/min | register, login, password change, password reset and its confirmation |
| `pgn_import` | 60/hour | import preview |
| `analysis` | 60/hour | starting an analysis |
| `engine_probe` | 600/hour | `POST /api/engine/evaluate/` only (API-1) |
| `ai` | 200/hour | requesting explanations |
| `video` | 30/hour | starting a render |
| `public_share` | 120/min | public share views |

Two limits count something other than requests:
* **Sign-in pause.** After `LOGIN_FAILURE_LIMIT` (10) failed sign-ins for one email address within
  `LOGIN_FAILURE_WINDOW_SECONDS` (15 minutes), from any number of clients, sign-in for that address answers
  `429 rate_limited` until the window ends, even with the right password. A wrong current password on
  `POST /api/auth/password/` counts too. It applies to addresses without an account in the same way, and
  a successful sign-in or a password reset clears it.
* **Reset emails.** One address receives at most `PASSWORD_RESET_EMAILS_PER_HOUR` (3) reset emails an
  hour. Further requests still answer `202`, so the limit reveals nothing.

## 2. Endpoint index

One row per route. *Public* routes need no session. The contract test parses this table, so keep the
row format `| METHODS | \`/api/path/\` | access | summary |`.

| Methods | Path | Access | Summary |
|---|---|---|---|
| GET | `/api/health/live/` | public | The process is up |
| GET | `/api/health/ready/` | public | Database, Redis, engine and FFmpeg are reachable |
| GET | `/api/auth/csrf/` | public | Set the CSRF cookie |
| POST | `/api/auth/register/` | public | Create an account and sign in |
| POST | `/api/auth/login/` | public | Sign in |
| POST | `/api/auth/logout/` | owner | Sign out |
| GET, PATCH | `/api/auth/me/` | owner | Read or update the profile |
| POST | `/api/auth/password/` | owner | Change the password |
| POST | `/api/auth/password-reset/` | public | Email a password-reset link |
| POST | `/api/auth/password-reset/confirm/` | public | Set a new password from a reset link |
| POST | `/api/imports/preview/` | owner | Parse PGN and preview its games |
| POST | `/api/imports/{import_id}/commit/` | owner | Create games from the selected preview entries |
| GET | `/api/games/` | owner | List games (paginated, searchable) |
| GET, PATCH, DELETE | `/api/games/{game_id}/` | owner | Read a game with its moves; set the user's side; delete |
| GET | `/api/analysis/presets/` | owner | Available analysis presets |
| GET, POST | `/api/games/{game_id}/analyses/` | owner | List a game's analyses; start one |
| GET | `/api/analyses/{run_id}/` | owner | Analysis status and summary |
| POST | `/api/analyses/{run_id}/cancel/` | owner | Cancel a queued or running analysis |
| GET | `/api/analyses/{run_id}/report/` | owner | Full per-move report of a completed analysis |
| GET, POST | `/api/engine/evaluate/` | owner | Evaluate an explored position (a probe) |
| GET | `/api/coach/status/` | owner | Which AI provider is configured, if any |
| GET, POST | `/api/analyses/{run_id}/moves/{ply}/explanation/` | owner | Read or request coaching for one move |
| GET, POST | `/api/analyses/{run_id}/explanations/` | owner | Read or request coaching for all key moves |
| GET, POST | `/api/analyses/{run_id}/videos/` | owner | List an analysis's renders; start one |
| POST | `/api/analyses/{run_id}/videos/plan/` | owner | Dry run: what a video configuration would produce |
| GET | `/api/videos/` | owner | All of the user's renders |
| GET, DELETE | `/api/videos/{video_id}/` | owner | Read a render; delete it and its file |
| POST | `/api/videos/{video_id}/cancel/` | owner | Cancel a render |
| GET | `/api/videos/{video_id}/file/` | owner | Stream or download the MP4 |
| GET | `/api/analytics/report/` | owner | Player analytics across analysed games |
| GET, POST | `/api/shares/` | owner | List public links; create one |
| DELETE | `/api/shares/{share_id}/` | owner | Revoke a public link |
| GET | `/api/public/shares/{token}/` | public | Read-only shared game |
| GET | `/api/public/shares/{token}/video/` | public | The video attached to a share link |

Outside `/api/` there are:
* `/django-admin/` (staff only);
* `/static/…` and `/third-party-licenses.txt`;
* the SPA, for every other path.

An unknown `/api/` path returns the JSON 404 envelope in production. With `DJANGO_DEBUG=true` it returns
Django's debug page instead.

## 3. Endpoints and resources

### 3.1 Health
* `GET /api/health/live/` → `200 {"status": "ok"}`.
* `GET /api/health/ready/` → `200` when every critical component is up, otherwise `503`.
  * Body: `{status, components: {database, redis, engine, ffmpeg}, ai_provider}`.
  * `engine` is `ok` when Stockfish starts in a supported version. It is not started for every request: the answer is
    kept for an hour, or for a minute when it failed (ADR-0022).
  * `ai_provider` is `"deterministic"` when no AI is configured.
  * No versions, paths or secrets are exposed.

### 3.2 Authentication and profile
**User**

| Field | Type | Notes |
|---|---|---|
| `email` | string | read-only; unique, stored in lower case |
| `display_name` | string | ≤ 80 characters |
| `player_aliases` | string[] | the user's names on chess sites. At most 10, each ≤ 64 characters; trimmed and de-duplicated ignoring case. |
| `explanation_level` | `"beginner"` \| `"intermediate"` \| `"advanced"` | default coaching level |
| `board_theme` | `"ivory"` \| `"walnut"` \| `"slate"` | |
| `language` | `"en"` \| `"ru"` \| `""` | the interface language chosen on the account (ADR-0009). `""` until the user picks one; the client then keeps the language of the device. Coach explanations and videos will use it (Days 38–44) |
| `date_joined` | datetime | read-only |

* `GET /api/auth/csrf/` → `200 {"csrfToken": "…"}`, and sets the cookie.
* `POST /api/auth/register/` with `{email, password, display_name?, language?}` → `201` User, already signed
  in. `language` is the interface language the visitor signed up in.
  * Errors: `validation_error` (email taken, or password rejected by Django's validators), `rate_limited`,
    `csrf_failed`. Registration says when an address is taken; ADR-0013 explains why.
* `POST /api/auth/login/` with `{email, password}` → `200` User, with a new session.
  * Errors: `invalid_credentials` (without saying which field was wrong, and the same for an unknown
    address and an inactive account), `rate_limited` (the `auth` limit or the sign-in pause; `details`
    has `retry_after`), `csrf_failed`.
* `POST /api/auth/logout/` → `204`.
* `GET /api/auth/me/` → User.
* `PATCH /api/auth/me/` with any writable fields → User. Changing `player_aliases` also sets the user's
  side in existing games where it was unknown.
* `POST /api/auth/password/` with `{current_password, new_password}` → `204`. This session stays signed
  in; the user's other sessions end.
  * Errors: `validation_error` (`details.current_password` when it is wrong, `details.new_password` when
    Django's validators reject it), `rate_limited`.
* `POST /api/auth/password-reset/` with `{email, language?}` → `202 {"status": "accepted"}`, whether or not
  an account uses the address. `language` (`"en"` or `"ru"`, default `"en"`) is the email's language. A
  worker sends a plain-text email to an active account with a link to
  `PUBLIC_BASE_URL/reset-password#uid=…&token=…`. The link works once and for one hour; its parts are in
  the fragment, which browsers do not send to servers.
  * Errors: `validation_error`, `rate_limited`, `csrf_failed`, `password_reset_unavailable` (503: no email
    provider is configured), `service_unavailable` (503: the task queue refused the email).
* `POST /api/auth/password-reset/confirm/` with `{uid, token, password}` → `204`. The user then signs in
  with the new password; every existing session has ended.
  * Errors: `invalid_reset_link` (the same answer for a wrong, used or expired link), `validation_error`
    (`details.password`), `rate_limited`, `csrf_failed`.

### 3.3 Import and games
**Preview.** `POST /api/imports/preview/` takes either a multipart `file` (a `.pgn` up to
`PGN_MAX_UPLOAD_BYTES`) or JSON `{pgn}`, and returns `201`:

```json
{ "import_id": "uuid", "filename": "lichess_2026.pgn" | null, "truncated": false, "max_games": 50,
  "games": [ PreviewGame, … ] }
```

Each **PreviewGame** has:
* `index`;
* the players: `white`, `black`, `white_elo`, `black_elo`;
* the headers: `event`, `site`, `date`, `result`, `eco`, `opening`, `time_control`, with the values the game
  would be stored with (see *Tag values* below);
* `ply_count`, `final_status`, `has_clock`;
* `is_valid` and `issues: ParseIssue[]`;
* `preview_san: string[]`, the first 16 moves;
* `in_library`: the id of the user's game that is this same game (see *Duplicates*), or null. Only the
  user's own games are compared.

Each **ParseIssue** is `{code, severity, message, ply, params}` (ADR-0019):
* `code` is stable and `params` holds its values; `message` says the same in the request's language
  (`Accept-Language`, ADR-0017); `ply` is the half-move concerned, or null;
* `severity: "error"` makes the game impossible to import (`is_valid: false`); `"warning"` does not.
* Errors:
  * `unsupported_variant` (`variant`): any variant but standard chess, Chess960 included;
  * `invalid_fen`, `illegal_position`: the FEN tag cannot be read, or is not a legal position;
  * `illegal_move`, `ambiguous_move`, `invalid_notation` (`move`, `san`), `null_move` (`move`),
    `unreadable_moves` (`move`). `invalid_notation` covers every word among the moves that is not a move, such as a
    piece in another language's letters (`Кf3`, `Sf3`); nothing is skipped;
  * `unclosed_comment` (`move`): a `{` comment is never closed, so the rest of the game cannot be read;
  * `too_long` (`limit`): more half-moves than `ANALYSIS_MAX_PLIES`;
  * `no_moves`.
* Warnings:
  * `unreadable_tag` (`line`), `tags_shortened`, `comment_shortened` (`limit`), `comments_dropped` (`limit`);
  * `unknown_result` (`result`), `no_result`, `missing_termination` (the moves do not end with a result,
    so the file may be cut short), `result_mismatch` (`tag`, `movetext`; the tag is used),
    `checkmate_result` and `draw_result` (`result`: the final position contradicts it);
  * `variations_ignored` (`count`): side lines are not imported.

Errors: `invalid_input`, `file_too_large`, `unsupported_format`, `unreadable_file`, `empty_pgn`,
`no_games_found`, `rate_limited`.

**Commit.** `POST /api/imports/{import_id}/commit/` takes `{indices: int[]}` (1–200 entries) and returns
`201`:

```json
{ "games": [ GameSummary, … ],
  "results": [ { "index": 0, "game_id": "uuid", "created": true }, … ] }
```

* `results` has one entry per selected index, in index order. `created` is false when the user already had
  the game. `games` lists each game once, in the same order.
* Games left out can be committed later from the same preview; a selection is all or nothing, so one
  invalid index stores none of them.
* Errors:
  * `empty_selection`;
  * `invalid_selection`, with `details` giving each invalid index its reason, in the request's language;
  * `not_found` when the preview has expired. Previews expire 24 hours after creation if nothing was
    committed, otherwise after 7 days.

**Duplicates** (ADR-0020). A user has each game once. A commit returns the existing game, with
`created: false`, when:
* the index was committed before from this preview;
* the user imported the same game from another file or paste;
* the same game appears earlier in the same file.

Two games are the same when they start from the same position, have the same moves, and the same `white`,
`black`, `event`, `site` (compared without case), `round`, `date` and `result`. Comments, clocks, ratings,
the opening name and other tags do not count, and neither does `+` or `#` in the notation. Other users'
games are never compared.

**Tag values** (ADR-0020). The players, event, site and the other columns hold the tags as read:
* spaces are collapsed, and `?`, `-`, `????.??.??` and an empty value all become `""`;
* `date` is `YYYY.MM.DD`, with `??` for an unknown month or day (`2024.03.??`), or `""` without a year.
  `2024-03-05` and `2024/03/05` are read too; an impossible month or day becomes `??`. `UTCDate` is used
  when `Date` is missing;
* `eco` is a code `A00`–`E99`, or `""`; `white_elo`/`black_elo` a number from 1 to 3999, or null;
* `result` is `1-0`, `0-1`, `1/2-1/2` or `*`;
* an unknown player is shown as `"White"` or `"Black"`.

`headers` keeps every tag as written in the file.

**GameSummary.** `GET /api/games/?q=&result=&date_from=&date_to=&page=&page_size=` lists games newest first. The
filters combine, and an empty one is ignored:
* `q` matches the title, players, event and opening, ignoring case, up to 100 characters;
* `result` is `1-0`, `0-1`, `1/2-1/2` or `*`;
* `date_from` and `date_to` are `YYYY-MM-DD`, both included. A partly known date (`1858.??.??`) matches when some day
  it can stand for is in the range; a game without a date never does (ADR-0021).

A value that is not one of these, or a range that ends before it starts, is a `validation_error` naming the
parameter. Each GameSummary has:
* `id`;
* `title`: the owner's own name for the game, or `""`. It is never shared;
* the players: `white`, `black`, `white_elo`, `black_elo`;
* the headers: `result`, `event`, `site`, `date`, `eco`, `opening`, `time_control`;
* `ply_count`, `final_status`;
* `user_color`: `"white"`, `"black"` or null;
* `created_at`;
* `latest_analysis`: an AnalysisBrief, or null.

**GameDetail.** `GET /api/games/{game_id}/` returns a GameSummary plus:
* `round`, `termination`, `initial_fen`, `headers` (an object), `has_clock_data`;
* `intro_comment`: the comment before the first move, or `""`;
* `pgn`: the stored game written out as PGN: the tags (Seven Tag Roster first, then the rest by name), the
  mainline with its comments and NAGs. Clock commands are left out; the clocks are in `moves`;
* `moves: [{ply, san, uci, fen_after, clock_seconds, comment, nags}]`. `comment` is the comment after the
  move without `[%…]` commands (at most 1000 characters, `""` when none); `nags` the move's numeric
  annotation glyphs (`$1`… as `[1]`), in the order written.

Comments, NAGs and `intro_comment` are the owner's notes. A public share link does not include them
(§3.8).

**Changing a game:**
* `PATCH /api/games/{game_id}/` with `{user_color: "white" | "black" | null, title: string}` → GameDetail. Either field
  may be left out, not both. `title` has at most 120 characters, and `""` removes it. The PGN tags do not change.
* `DELETE /api/games/{game_id}/` → `204`. The game's analyses, explanations, renders and share links are
  deleted with it, and their MP4 files are removed from storage once the delete commits (BF-2, fixed on
  Day 08).

### 3.4 Analysis
`GET /api/analysis/presets/` → `[{name, label, description, depth, multipv}]`. The presets are `quick`
(depth 12), `standard` (16) and `deep` (20).

**AnalysisBrief** is returned by `GET /api/analyses/{run_id}/` and by the list and start endpoints:

| Field | Type | Notes |
|---|---|---|
| `id`, `game_id` | uuid | |
| `status` | job status | |
| `preset` | string | |
| `engine` | string | the engine's own name, e.g. `"Stockfish 17.1"`; empty until the run starts |
| `positions_done`, `positions_total` | int | real counts |
| `progress` | 0…1 | `positions_done / positions_total` |
| `cache_hits` | int | positions served from the evaluation cache |
| `error` | `{code, message}` \| null | set when `failed`; see the job codes in §4 |
| `summary` | object \| null | per side: accuracy, ACPL, counts per classification; key moments |
| `created_at`, `started_at`, `finished_at` | datetime \| null | |

**Starting, listing, cancelling:**
* `POST /api/games/{game_id}/analyses/` with `{preset?: "standard", force?: false}`:
  * `201` when a new run is created;
  * `200` with the existing queued, running or completed run for the same configuration, unless `force`
    is set;
  * errors: `validation_error`, `rate_limited`. If the queue is down, the run comes back already
    `failed` with job code `queue_unavailable`.
* `GET /api/games/{game_id}/analyses/` → a page of AnalysisBrief, newest first.
* `POST /api/analyses/{run_id}/cancel/` → AnalysisBrief.

**AnalysisReport.** `GET /api/analyses/{run_id}/report/` returns `409 analysis_not_ready` until the run
completes. It is an AnalysisBrief plus:
* `config`: the frozen engine configuration (depth, multipv, limits, thresholds);
* `positions`, one per position, each with:
  * `ply`, `fen`, `eval`;
  * `best_move` (UCI), `depth`;
  * `terminal`: `"checkmate"`, `"stalemate"`, … or null;
  * `lines`: `[{rank, eval, moves_uci[], moves_san[], depth}]`.
* `moves`, one per move, each with:
  * `id`, `ply`, `color`;
  * `played: {uci, san}` and `best: {uci, san}` (null when there is no best move);
  * `eval_before`, `eval_after`, `played_eval_source`;
  * `win_before`, `win_after`, `win_loss`: the mover's chance of winning, 0–100;
  * `cp_loss`, `accuracy`, `classification`, `flags[]`, `phase`;
  * `annotations: [{motif, line, confidence, description, squares, arrows, evidence}]`, where
    `confidence` is `"engine_confirmed"` or `"heuristic"`.

The method behind the numbers is in `docs/chess-evaluation-methodology.md`.

**Probe.** `GET /api/engine/evaluate/?fen=…` or `POST {fen}`:
* `{status: "pending", fen}` while the evaluation runs; poll again.
* `{status: "completed", fen, eval, lines, terminal?}` when done, with lines shaped as in the report.
  A terminal position is answered at once, without the engine.
* Errors: `validation_error`, `invalid_fen`, `illegal_position`, `queue_unavailable`, and
  `rate_limited` (POST only; see API-1).

### 3.5 Coaching
`GET /api/coach/status/` → `{provider: "none" | "anthropic" | "openai", configured, model, reason}`.
When the provider is not configured, `reason` is a plain sentence; it never contains a key.

**Explanation**

| Field | Type | Notes |
|---|---|---|
| `id` | uuid | |
| `ply`, `level` | int, level | |
| `status` | job status | |
| `source` | string \| null | which path produced the text: the AI provider or the deterministic engine explainer |
| `provider`, `model` | string \| null | |
| `content` | object \| null | structured sections (see `docs/ai-explanation-methodology.md`); null while queued or running |
| `engine_checked` | bool | **true only if the validator passed this exact text**; always false while queued or running, enforced by the database (Day 08) |
| `checks` | `{moves, lines, numbers, rejected_drafts}` | how much was verified, and how many AI drafts were rejected |
| `fallback_reason`, `fallback_message` | string \| null | why engine-based text is shown instead of AI text |
| `updated_at` | datetime | |

* `GET /api/analyses/{run_id}/moves/{ply}/explanation/?level=` → Explanation, or `404 not_generated`
  if it was never requested. `level` defaults to the user's setting.
* `POST /api/analyses/{run_id}/moves/{ply}/explanation/` with `{level?, force?}`:
  * `201` when queued, `200` when it already exists; `force` asks for a fresh draft;
  * errors: `analysis_not_ready`, `not_explainable`, `not_found` (no such ply), `rate_limited`.
  * If the AI queue is down, the engine-based text is stored instead, with
    `fallback_reason: "queue_unavailable"`.
* `GET /api/analyses/{run_id}/explanations/?level=` → Explanation[] for that level.
* `POST /api/analyses/{run_id}/explanations/` with `{level?}` → `202` Explanation[]. It queues coaching
  for up to 40 key moves.

### 3.6 Videos
**VideoConfig** is the request body. Pydantic validates it and rejects unknown fields.

| Field | Type | Default |
|---|---|---|
| `aspect` | `"landscape"` (16:9) \| `"portrait"` (9:16) \| `"square"` (1:1) | `landscape` |
| `title` | string ≤ 80 | `""` (players' names) |
| `theme` | `"ivory"` \| `"walnut"` \| `"slate"` | `walnut` |
| `speed` | `"slow"` \| `"normal"` \| `"fast"` | `normal` |
| `orientation` | `"auto"` \| `"white"` \| `"black"` | `auto` |
| `moments` | int[] ≤ 12 \| null | null (chosen automatically) |
| `max_moments` | 0–8 | 4 |
| `target_duration` | 20–600 s, capped at `VIDEO_MAX_DURATION_SECONDS` (240) | 90 |
| `explanations`, `best_line` | bool | true |
| `level` | explanation level | `intermediate` |

**VideoRender** has:
* `id`, `run_id`, `game_id`;
* `status`, `stage`;
* `progress: {frames_done, frames_total, percent}`;
* `config`, `plan`;
* `width`, `height`, `fps`, `duration_seconds`;
* `file_size`, null when there is no file;
* `error: {code, message}` or null;
* `created_at`, `finished_at`, `expires_at`;
* `expired`: the render completed but its file has been purged;
* `file_url`, `download_url`: null unless the file is available.

**Planning and rendering:**
* `POST /api/analyses/{run_id}/videos/plan/` with a VideoConfig → `{plan, error, candidates,
  max_duration_seconds}`. A dry run: nothing is rendered.
* `POST /api/analyses/{run_id}/videos/` with a VideoConfig:
  * `201` when a new render is queued, `200` with an existing render of the same configuration;
  * errors:
    * `validation_error`, with `details[{field, message}]`;
    * `invalid_video_config`;
    * `analysis_not_ready`;
    * `too_many_active_videos` (at most 2 active per user);
    * `rate_limited`.

**Listing and managing:**
* `GET /api/analyses/{run_id}/videos/` → a page of VideoRender, newest first.
* `GET /api/videos/` → a page of VideoRender, newest first.
* `GET /api/videos/{video_id}/` → VideoRender.
* `DELETE /api/videos/{video_id}/` → `204`. The file is removed too.
* `POST /api/videos/{video_id}/cancel/` → VideoRender.

**The file:** `GET /api/videos/{video_id}/file/[?download=1]`:
* Returns `200` or `206 video/mp4`; a single `Range: bytes=a-b` is supported.
* Sends `Accept-Ranges`, `Content-Disposition` and `Cache-Control: private, no-store`.
  `Content-Disposition` is inline, or an attachment named `chesslens-<title>-<aspect>.mp4`.
* Errors: `401 not_authenticated`, `404`, `409 video_not_ready`, `410 video_expired`, `416`.
* The storage path is never revealed.

### 3.7 Analytics
`GET /api/analytics/report/?color=white|black&last=10|25|50|all` returns a report with the top-level keys
`sample`, `accuracy`, `results`, `errors`, `phases`, `timeline`, `trend`, `openings`, `categories`,
`priorities` and `filters: {color, last}`.
* Only the user's own analysed games are used.
* Every statistic carries its sample size.
* Findings are graded as observation, pattern or trend, by the tests in `docs/analytics-methodology.md`.
* Invalid filters return `validation_error` with `details[{field, message}]`.

### 3.8 Sharing
**ShareLink** (the owner's view) has:
* `id`, `token`, `path` (`/s/<token>`);
* `game_id`, `game_title`, `run_id`, `preset`;
* `video_id`, `video_available`;
* `hide_names`, `expires_at`, `expired`;
* `view_count`, `last_viewed_at`;
* `created_at`.

**Managing links:**
* `GET /api/shares/?game=` → a page of ShareLink, newest first.
* `POST /api/shares/` with `{game_id, run_id?, video_id?, hide_names?: false, expires_in_days?}`:
  * `expires_in_days` is 1, 7, 30 or null;
  * returns `201` ShareLink;
  * `run_id` defaults to the game's latest completed analysis;
  * a video cannot be attached while names are hidden, because the video shows them;
  * errors: `analysis_not_ready`, `validation_error`, `share_limit_reached` (100 links per user),
    `not_found`.
* `DELETE /api/shares/{share_id}/` → `204`. The token stops working immediately.

**The public view:** `GET /api/public/shares/{token}/` (public) returns:

```
{ share: {hide_names, created_at, expires_at},
  game: {…allow-listed game fields, white, black, white_elo, black_elo, moves[]},
  report: AnalysisReport without id, game_id, cache_hits,
  explanations: Explanation[] (completed only, without id),
  video: {width, height, duration_seconds} | null }
```

* `moves[]` are `{ply, san, uci, fen_after, clock_seconds}`: the owner's comments and NAGs are not shared.
* With `hide_names`, the names, ratings, event, site and round are blanked.
* Responses carry `Cache-Control: private, no-store` and `X-Robots-Tag: noindex, nofollow`.
* Unknown, expired and revoked tokens all return the same `404 share_not_found`.
* `GET /api/public/shares/{token}/video/` (public) streams the attached video, with the same range support
  and errors as the owner endpoint.

The full privacy rules are in `docs/sharing.md`.

## 4. Error catalogue

These are all the `error.code` values the API can return. A code in the backend that is missing here
fails the contract test.

| Code | Status | Where |
|---|---|---|
| `validation_error` | 400 | any endpoint with input; `details` holds the field errors |
| `malformed_request` | 400 | the body is not valid JSON |
| `invalid_request` | 400 | generic broken rule (the default for service errors) |
| `invalid_credentials` | 400 | login |
| `invalid_reset_link` | 400 | password-reset confirmation: a wrong, used or expired link |
| `invalid_input` | 400 | import preview: neither or both of file and text |
| `file_too_large` | 400 | import preview |
| `unsupported_format` | 400 | import preview: not a `.pgn` file |
| `unreadable_file` | 400 | import preview: not text, or binary content |
| `empty_pgn` | 400 | import preview |
| `no_games_found` | 400 | import preview |
| `empty_selection` | 400 | import commit |
| `invalid_selection` | 400 | import commit |
| `invalid_preset` | 400 | start analysis (defence in depth; the serializer normally answers `validation_error` first) |
| `invalid_fen` | 400 | probe |
| `illegal_position` | 400 | probe |
| `queue_unavailable` | 400 | probe: the task broker could not accept work (also a job code) |
| `invalid_video_config` | 400 | video plan or start: the configuration does not fit this game, e.g. an unknown moment |
| `corrupt_game` | 400 | video plan: a stored move is illegal (also a job code; should not happen) |
| `not_authenticated` | 401 | not signed in |
| `authentication_failed` | 401 | invalid session |
| `csrf_failed` | 403 | the CSRF token is missing or wrong, on any endpoint (ADR-0013) |
| `permission_denied` | 403 | another refused permission (none today; kept for DRF's own checks) |
| `not_found` | 404 | unknown object, or another user's object |
| `not_generated` | 404 | the explanation was never requested |
| `share_not_found` | 404 | unknown, expired or revoked share token |
| `method_not_allowed` | 405 | |
| `unsupported_media_type` | 415 | wrong `Content-Type` |
| `conflict` | 409 | generic state conflict (the default; every current conflict uses a specific code) |
| `analysis_not_ready` | 409 | report, coaching, sharing or video before the analysis completed |
| `not_explainable` | 409 | coaching for a move that is not an inaccuracy, mistake, blunder or missed win |
| `too_many_active_videos` | 409 | more than `VIDEO_MAX_ACTIVE_PER_USER` active renders |
| `share_limit_reached` | 409 | 100 share links already exist |
| `video_not_ready` | 409 | the file was requested before the render finished |
| `video_expired` | 410 | the file was purged after `VIDEO_RETENTION_DAYS` |
| `rate_limited` | 429 | any throttle or a paused sign-in; `details.retry_after` is in seconds |
| `internal_error` | 500 | unexpected error, logged on the server only |
| `password_reset_unavailable` | 503 | password reset when no email provider is configured |
| `service_unavailable` | 503 | an unavailable dependency: the task queue refused a password-reset email |
| `error` | varies | fallback for an unmapped framework exception (should not happen) |

**Job error codes** do not come back as HTTP errors. They appear in `error.code` of a failed analysis or
render:

| Code | Meaning |
|---|---|
| `engine_unavailable` | |
| `timeout` | |
| `queue_unavailable` | |
| `stale` | the worker stopped sending heartbeats; the job was retried once, then failed |
| `encoder_failed` | |
| `stale_config` | the server's video settings changed after the request |
| `corrupt_game` | |
| `internal_error` | |

## 5. Known contract issues

These are recorded so the contract says what the code does today. Each has an owner day.

| ID | Issue | Effect | Owner day |
|---|---|---|---|
| API-1 | `GET /api/engine/evaluate/` starts engine work just like `POST`, but the `engine_probe` throttle applies only to `POST`. The SPA uses `GET`. | The per-hour probe limit never applies in practice; only the general `user` limit (1200/min) does. Repeating a position is de-duplicated, but distinct positions are not limited, and a GET with side effects breaks HTTP semantics. (R-17) | 25 |
| API-2 | Only the game list is paginated; the other lists are capped arrays. | Long histories are cut at the cap without telling the client. | **Resolved** on Day 06 (ADR-0012) |
| API-3 | A request without a session gets 403 from DRF endpoints but 401 from the video file endpoint. | Clients must branch on `error.code`, which the SPA does. | **Resolved** on Day 06 (ADR-0012) |
| API-4 | A CSRF failure on login or register returns Django's HTML 403 page instead of the JSON envelope. | Users do not see it, because the SPA always fetches the CSRF cookie first; other clients would. | **Resolved** on Day 07 (ADR-0013) |
| API-5 | `validation_error.details` is a field→messages object from serializers, but a `[{field, message}]` list from video options and analytics filters. | Clients need two parsers. | **Resolved** on Day 06 (ADR-0012) |
| API-6 | The API has no version, in the path or in headers. | Breaking changes cannot be rolled out side by side. Day 06 decides whether R1 needs a version; the SPA and the API ship together. | **Resolved** on Day 06 (ADR-0012) |
| BF-2 | Deleting a game deletes its render rows by cascade, but leaves their MP4 files in storage. The retention purge finds files only through rows, so these are never removed. Verified on 2026-12-26 with a throwaway test: 0 rows, the file still present. | A user who deletes a game keeps a private video, possibly with player names, on the server indefinitely. Nobody can reach it through the API, because nothing references it. | **Resolved** on Day 08 (ADR-0014): the file goes with its row, for every cascade |
