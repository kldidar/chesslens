# Changelog

Meaningful product changes, newest first. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
No version has been released or tagged yet.

## [Unreleased]

### Added
- Day 16: the library filters games by result and date and keeps the search and filters in the address, so Back returns
  to the same list. A game dated only "1858" is found by any range within that year.
- Day 16: a game can be given a name that only its owner sees, and can be searched by it.
- Day 16: an analysis can be started from the library, and each row shows the errors the last one found.
- Day 15: a PGN file can be dropped anywhere on the import page, also while pasting; before, a file that missed the
  box made the browser leave the page. The page says which file it is reading.
- Day 15: **Try again** after a connection or server failure, and **Read it again** when a preview has expired, both
  without choosing the file again.
- Day 15: **Select all new games** in the import preview, and a clear message when no game in a file can be
  imported.

- Day 14: each game is kept once per user. Importing a file again, or the same game from another file, opens
  the saved game instead of making a copy. The import preview marks such games **In your library**, leaves
  them unselected and links to them; after importing several games a notice says how many were added and how
  many were already there.
- Day 14: comments and annotation symbols are saved with each move, and the comment before the first move
  with the game. They are the owner's notes: a public share link does not include them.

- Day 13: the import preview explains each problem in a game with a stable code and a message in the
  interface's language (English or Russian), and points at the move concerned. New checks: a variant other
  than standard chess named as such, a comment that is never closed, a null move, a result tag that
  contradicts the moves or the final position, moves that stop without a result (a file cut short), tags that
  could not be read.
- Day 13: comments and annotation symbols (`!`, `?!`, `$14`) are read with each move; other programs'
  `[%eval]` values are left out. They are saved from Day 14.

- Day 12: three commands for development: `scripts/setup.sh` once (dependencies, `.env` with a key of its
  own, PostgreSQL and Redis, tables), `scripts/dev.sh` every day (Django, the Celery workers and Vite in one
  terminal; Ctrl+C stops all), and `scripts/check.sh`, the checks CI runs.
- Day 12: PostgreSQL and Redis for development from Docker (`docker-compose.dev.yml`), with the rootless
  runtime kept for machines without Docker; both on the same ports, so one `.env` works with either.
- Day 12: health checks for the three Celery workers and beat in the Docker stack, so `docker compose ps` shows
  whether each one works and `docker compose up --wait` returns when the whole stack is ready.
- Day 12: a licence check for the backend's runtime packages on every build (R-13).

- Day 11: navigation that fits the screen: a top bar with Games, Import, Insights and Videos on wider
  screens, a bottom tab bar on phones, and on a phone in the Analysis and Video Studio a compact bar with
  back, the game's title and "More". The current section is marked.
- Day 11: an account menu with Settings, the Appearance choices and Sign out, under the account's name and
  email.
- Day 11: an English / Russian switch on every screen. Signed in, the choice is saved on the account and
  follows the user to every device; a new account starts in the language it was created in.
- Day 11: short notices for results that happen out of view (a game or video deleted, a link revoked, a
  setting that could not be saved), read out by screen readers.
- Day 11: each page names itself in the browser tab, and after moving to another page the focus is on its
  content. Breadcrumbs show where a game and its video sit.
- Day 11: a footer on public pages with the licence, the source code, the third-party licences and the
  design system.

- Day 10: an Appearance setting: Graphite (dark), Paper (light, for daylight and projectors) or System,
  in Settings and on shared games. It is remembered on the device and applied before the page draws, so
  there is no flash of the wrong theme. Shared games follow the reader's system setting.
- Day 10: the design system's gallery at `/design`: every component, colour role, type style and board
  theme, in the active theme and language.
- Day 10: the new ChessLens mark and a full icon set: favicons, a home-screen icon and a web manifest.
- Day 10: Settings shows a preview of each board theme.

- Day 09: the whole interface in Russian as well as English. It follows the browser's language;
  `?lang=ru` or `?lang=en` in the address chooses one and remembers it on that device. Numbers and dates
  are written the way the reader's language writes them; engine evaluations keep a decimal point in both.
- Day 09: a notice under the header says when part of the server is unavailable (the server itself, the
  database, Redis, the chess engine or video rendering) and what that means, before an action fails.

- Day 08: `manage.py check_ownership` checks that videos, share links, analyses and imports belong to the
  same user as their game.
- Day 07: password reset by email. "Forgot password?" sends a link that works once, for one hour, and
  the answer is the same whether or not the address has an account. It needs a mail server
  (`EMAIL_URL`); without one, the page says that reset is not available on this server.
- Day 07: change the password in Settings. Other devices are signed out; this one stays signed in.

- Day 02: ChessLens is released under the MIT License (`LICENSE`).
- Day 02: the web app serves the licences of every package in its JavaScript and CSS at
  `/third-party-licenses.txt`. The build fails if a copyleft package would reach the browser.
- Day 02: licence texts next to the chess-piece SVGs; the font licence names all three bundled fonts.

### Changed
- Day 19: `ENGINE_MAX_PROCESSES` (2 by default) limits the Stockfish processes on a machine and sizes the analysis
  worker. Each engine also has a memory limit. In development, analysis has a worker of its own.
- Day 18: the Docker image analyses with Stockfish 17.1 instead of 15.1. Stockfish 16 or later is required; an older
  one, another engine, or threads and hash settings it cannot take are refused with the reason in the server log.
- Day 18: the service status reports the engine as unavailable when it does not start, not only when its file is missing.
- Day 16: the library is a table that folds on narrower screens, and deleting a game is confirmed in a dialog that says
  what goes with it.
- Day 15: the import preview is one list of rows instead of a card for each game, and marks only the games that need
  attention.
- Day 14: game details are stored in one form: an unknown event, site or round is empty rather than "?",
  dates are written `YYYY.MM.DD` with `??` for an unknown month or day (dates with dashes or slashes are read
  too), and an ECO code is kept only when it is a real one. Existing games are converted. The original tags
  are still kept as written.
- Day 14: a game's PGN is written from what is stored, with the comments and symbols and without clock
  commands, so it always matches the moves.

- Day 13: side lines in a PGN are skipped without being read, so a mistake inside one no longer rejects the
  game; the preview says how many were skipped.

- Day 12: CI runs the same check script as developers, starts PostgreSQL and Redis the way developers do, and
  starts the whole Docker stack and waits until every service is healthy. Any warning in the backend tests now
  fails them.
- Day 12: every container image comes from a named registry (Docker's official images through the ECR Public
  mirror), so builds no longer depend on Docker Hub's limits.

- Day 11: messages about a form field (a password that is too common, an address already in use) come in
  the language of the page, not always in English.
- Day 11: the landing, shared games and the design gallery share one public header instead of three.

- Day 10: a new look from the design direction: the mint accent, Geologica for the interface and
  Literata for reading, flat panels with hairlines, sentence-case headings without small labels above
  them, and icons instead of text glyphs. Status badges now mean the same thing everywhere: grey for a
  settled state, mint for something running or an engine fact, amber for a critical moment, red for a
  failure.
- Day 10: board highlights, arrows, the evaluation bar and the charts use the theme's own colours.
- Day 10: rendered videos use the same colours as the app.

- Day 09: error messages are written by ChessLens in the reader's language, from the error's code, instead
  of showing the server's English text.
- Day 09: Insights sentences (how often a mistake recurs, whether a trend is real) are written in the
  reader's language from the same numbers.

- Day 08: the database refuses impossible values (unknown statuses, contradictory evaluations, an
  "engine-checked" flag without finished text). 23 indexes that no query needed are replaced by 5 targeted
  ones (63 → 45), so analyses write less.
- Day 07: a CSRF failure answers `403 csrf_failed` in the usual JSON error format on every endpoint,
  including sign-in and registration (it was an HTML page there). The web app retries once with a fresh
  token.
- Day 07: two sign-ups with one address at the same moment give a clear error instead of a server error;
  email addresses are stored in lower case by a database rule.
- Day 06: a request without a session now gets **401** with a `WWW-Authenticate` challenge on every
  endpoint (it was 403 everywhere but the video file); 403 means a signed-in user who is not allowed.
- Day 06: every list endpoint is paginated as `{count, next, previous, results}`: the analyses of a game,
  the videos of an analysis, the video library and the share links. They used to stop silently at 20, 50,
  100 and 200 items. The web app follows the pages, so nothing is cut.
- Day 06: validation errors always list their messages by field, including those from video options,
  analytics filters and share links.
- Day 06: with `DJANGO_DEBUG=false`, the server refuses to start without `DJANGO_ALLOWED_HOSTS` instead of
  answering every request with 400.

- Day 02: CI's dependency audit accepts documented exceptions only until a fix exists
  (`backend/tools/pip_audit_gate.py`). It fails on any new finding, on a fix becoming available, and
  on stale exceptions.

### Security
- Day 13: reading a PGN costs at most about 0.2 s for any 1 MB file. Before, crafted uploads kept a server
  process busy for up to 130 s (R-22, ADR-0019). Tests prove that parsing runs no code and opens nothing.

- Day 12: the configuration template no longer offers a secret key, and production settings refuse a key that
  anyone can read (an old template's placeholder, the development key, Django's `django-insecure-` keys).
- Day 09: the frontend build fails if a `VITE_` variable would expose something that looks like a secret,
  or if the value of a secret from the environment or the backend's `.env` appears in the browser bundle.

- Day 07: rate limits no longer trust a client-supplied `X-Forwarded-For` header, which let any client
  avoid them. Set `TRUSTED_PROXY_COUNT` when running behind a reverse proxy.
- Day 07: after 10 failed sign-ins for one address within 15 minutes, sign-in for that address pauses
  until the 15 minutes are up. A password reset lifts the pause.
- Day 07: with secure cookies, the session cookie is named `__Host-sessionid`, so a subdomain cannot set
  it. Everyone is signed out once when this takes effect.
- Day 07: every private object is fetched through one ownership helper, and a test checks every API
  route for both anonymous access and another user's identifiers.

### Fixed
- Day 19: an analysis stopped by its time limit left Stockfish calculating with a full processor core.
- Day 19: a Stockfish process that hung could outlive the worker that had started it.
- Day 18: a Stockfish process that stopped answering kept running after ChessLens had replaced it.
- Day 17: a PGN with pieces in Russian or German letters, or as figurines, was imported as a different game: `Кf3` became
  the pawn move f3. Such a game is now refused, and the message names the move and the letters PGN uses.
- Day 15: on a phone, the button that imports the chosen games was hidden behind the tab bar.
- Day 15: when a game was saved but its automatic analysis could not start, nothing said so.
- Day 15: after the preview appeared, keyboard and screen-reader users were returned to the top of the page.
- Day 14: a game's date came only from `Date` while its calendar date also used `UTCDate`, and `c41` or
  `Z99` were stored as opening codes.

- Day 13: a comment that was never closed swallowed every following game in the file, and the game itself
  looked fine; it is now an error for that game only, and the other games are read.
- Day 13: two games without a blank line between them were joined into one, and a blank line between moves
  split one game in two.
- Day 13: an unknown variant was reported as an unreadable position, and a message could show the parser's
  internal error text.

- Day 12: scheduled clean-ups (retrying stuck jobs, deleting expired imports and videos) never ran in local
  development, because no beat was started; the development worker now runs it.
- Day 12: a video render that failed or was cancelled left the worker's pipe to the encoder open.

- Day 11: sign-up said nothing when a password was refused for being too common or too close to the email;
  the reason is now shown under the password.
- Day 11: no page scrolls sideways on a phone any more, in English or Russian; long Russian labels in
  switches wrap instead of pushing the page wider (19 cases at 320–1440 px, from up to 72 px down to 0).

- Day 10: the header no longer makes pages scroll sideways on tablets and phones.
- Day 10: in the game library on a phone, the delete button no longer covers the players' names.
- Day 10: in the Paper theme, the evaluation chart's 50 % line is visible on Black's side as well.

- Day 08: deleting a game, an analysis or an account now deletes its rendered videos' files too. Before,
  the files stayed on the server, out of reach but not removed. Files left that way earlier are removed by
  the hourly cleanup.
- Day 08: while an explanation is being rewritten, it no longer shows the previous text marked as
  checked against the engine.

### Documentation
- Day 14: ADR-0020 (game persistence and duplicates); the API contract describes the duplicate rules, the
  stored tag values, the commit's per-game results and the move notes; the schema document covers the new
  constraints and the three-step data migration.

- Day 13: ADR-0019 (bounded PGN parsing); the API contract lists every import issue code with its values.

- Day 12: `docs/development.md` (setup, daily commands, local services, the test database, checks,
  troubleshooting) and ADR-0018.
- Day 11: ADR-0017 (the application shell, navigation, the language on the account and server messages in
  the request's language); the API contract describes `language` and `Accept-Language`.
- Day 10: the design system (`docs/design/DESIGN_SYSTEM.md`): the token pipeline, themes and Appearance,
  colour and type roles, layout, components with their keyboard behaviour, board and chart roles, focus,
  motion, the mark and how it is all checked; ADR-0016. The design direction, screen map, user flows,
  licensing, video methodology and risk register follow it.

- Day 08: the database schema (`docs/database/SCHEMA.md`) with a diagram generated from the models,
  ownership, deletion and retention, constraints, indexes, sizes and migration rules; ADR-0014.
- Day 07: ADR-0013 (account security). The API contract, user flows, environment guide, `.env.example`,
  README and risk register (R-19, R-20) follow it.
- Day 06: ADR-0012 (API conventions for release 1, including why the API has no version in its path yet).
  The API contract, the permission table in the user flows and the environment guide follow it.
- Day 05: the screen map (`docs/design/SCREEN_MAP.md`), the interaction specification
  (`docs/design/INTERACTION_SPEC.md`) and ADR-0011 (navigation and the three-column Analysis Studio).
  The landing page, game library, Studio replay and a critical blunder are prototyped as CSS from the
  design tokens with real Stockfish analyses of five public-domain games, and captured in English and
  Russian at desktop, tablet and phone widths, plus Paper on a projector (`docs/design/prototypes/`).
  The renderer fails if any screen scrolls sideways at a breakpoint edge.
- Day 04: the visual direction, "The Chess Observatory" (`docs/design/DESIGN_DIRECTION.md`): a signal-mint
  accent, Graphite and Paper themes, Geologica, Literata and JetBrains Mono with full Cyrillic, the lens
  reticle, and rules for the board, icons, charts and motion. A reference board with five plates
  rendered from a real analysis (`docs/design/REFERENCE_BOARD.md`). The product context (`PRODUCT.md`).
  ADR-0009 (English and Russian in release 1) and ADR-0010 (visual direction).
- Day 04: a first design-tokens draft (`docs/design/tokens.draft.json`) that stores its own contrast and
  colour-vision checks. The frontend test run enforces them.
- Day 03: product scope and user flows (`docs/product/USER_FLOWS.md`): every screen's purpose, data
  source, access rule and states; release-1 scope; an acceptance checklist.
- Day 03: an API contract (`docs/api/API_CONTRACT.md`) for all 31 routes, with resource shapes, status
  codes, rate limits and an error catalogue. A test keeps it in sync with the code.

- Day 02: a licensing inventory with open legal-review items (`docs/licensing.md`); ADR-0008 (licensing
  and distribution); a risk register (`docs/RISK_REGISTER.md`); `ARCHITECTURE.md` corrected and extended
  (queues, storage, deployment, module map); `CLAUDE.md` for coding agents.
- Day 01: the baseline audit and test report (`docs/audits/`); the 54-day roadmap adopted as
  `IMPLEMENTATION_PLAN.md`; `DAY_LOG.md` and this changelog started. No product behaviour changed.

## Baseline before the roadmap (2026-12-14 → 2026-12-20)

Reconstructed from git history (commits `85075a1` to `1750421`, PRs #1–#4) so the changelog starts from
what actually exists.

### Added
- PGN import: paste or upload, multi-game preview, select, then commit. Size, game and ply limits.
- Asynchronous Stockfish analysis on Celery:
  - White-relative evaluations with separate mate scores;
  - move classification and tactical motifs;
  - real progress, cancellation and a global position cache.
- Analysis workspace:
  - board, eval bar, synced evaluation graph, move list and engine lines;
  - key moments and a moment panel;
  - keyboard navigation, autoplay, and exploration with live engine probes.
- AI coach at three levels:
  - engine-grounded context and a structured schema;
  - a validator that checks every move, line and number against the engine output;
  - a deterministic fallback when there is no key or validation fails;
  - Anthropic and OpenAI-compatible providers (keys from the environment only).
- MP4 video generator:
  - a deterministic scene planner and a Pillow frame renderer;
  - FFmpeg libx264 in 16:9, 9:16 and 1:1;
  - real frame progress, cancellation and private downloads with Range support.
- Insights (player analytics): observations, patterns and trends with explicit statistical gates
  (PR #3).
- Public sharing: explicit, revocable, read-only links with optional name hiding, expiry and a video
  (PR #4).
- Operations: an environment guide (`docs/environment.md`), a Docker Compose stack, and CI that builds and
  smoke-tests the image (PR #2).

### Fixed
- CI: service images are pulled from the ECR Public mirror (PR #1). Coach tests no longer depend on which
  moves a given Stockfish version prefers.
