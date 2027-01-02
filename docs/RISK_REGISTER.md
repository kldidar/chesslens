# ChessLens — risk register

_Created 2026-12-23 (roadmap Day 02). Reviewed at the end of every roadmap day that touches a listed area.
IDs are stable: a closed risk keeps its ID. `backend/tools/pip_audit_gate.py` and the ADRs refer to these IDs._

**Scales.** Likelihood: Low, Medium or High within the roadmap's lifetime. Impact: Low (cosmetic or
internal), Medium (a feature is wrong or unavailable), High (user data or trust, legal exposure, or the
product cannot ship).

**Status values:**
* **Open:** not yet mitigated.
* **Mitigated:** controls are in place, and the residual risk is accepted.
* **Accepted:** known, deliberately tolerated, with a revisit trigger.
* **Closed:** no longer applies.

## Summary

| ID | Risk | L | I | Status | Owner day |
|---|---|---|---|---|---|
| R-01 | GPL obligations triggered by distributing binaries or images | Low | High | Mitigated | 02, 53 |
| R-02 | Provenance of the cburnett piece artwork, and its effect on exported videos | Medium | Medium | Open (LR-2); BSD-3 source verified on Day 04 | 27, 44 |
| R-03 | Pillow advisory CVE-2026-137940 without a fixed release (BF-1) | Low | Medium | Accepted (self-expiring) | 02 → each dependency update |
| R-04 | Engine version drift between environments | Medium | Medium | Mitigated 2027-01-02 (17.1 locally and in Docker, held there; CI tests the oldest supported, 16; ADR-0022) | 26 |
| R-05 | The live LLM providers have never been exercised against a real API | Medium | Medium | Open | 37, 38 |
| R-06 | Single-host deployment: no redundancy, backups undocumented | Medium | High | Open | 53 |
| R-07 | Video storage depends on a local filesystem path (`default_storage.path()`) | Medium | Medium | Open | 47, 48 |
| R-08 | No per-user cap on concurrent analysis runs | Medium | Medium | Open | 25 |
| R-09 | Visual-direction rework touches every screen (accent, fonts, pieces) | Low | Medium | Mitigated (tokens, themes and fonts implemented on Day 10; pieces remain) | 27, 44 |
| R-10 | Layout overflow at tablet width on every signed-in page (UI-1) | Low | Medium | Mitigated 2026-12-31 (the shell rebuilt; 0 px on 14 routes at 320–1440 px in EN and RU, ADR-0017) | 34, 49 |
| R-11 | A public share link exposes a game beyond its owner's intent | Low | High | Mitigated | 42, 51 |
| R-12 | Engine I/O thread keeps a process alive at exit | — | — | Closed 2027-01-02 (ADR-0023) | 19 |
| R-13 | Backend licence inventory is checked by hand only | Low | Medium | Mitigated 2026-12-31 (licence gate in CI) | 53 |
| R-14 | Redis 8 licence (RSALv2/SSPLv1/AGPLv3) for a hosted deployment | Low | Medium | Open (LR-4) | 53 |
| R-15 | Browser bundle shipped without third-party notices | — | — | Closed 2026-12-23 | 02 |
| R-16 | Queued (not yet running) jobs are lost if Redis restarts | Medium | Medium | Open | 24 |
| R-17 | Engine probes are effectively unthrottled (`GET` enqueues work; the throttle covers only `POST`) | Medium | Medium | Open | 25 |
| R-18 | Two interface languages (EN, RU) in release 1 widen the scope of many days (ADR-0009) | Medium | Medium | Open (the whole interface in both languages since Day 09; field messages from the server since Day 11) | 13–15, 28, 38, 39, 44, 49, 52 |
| R-19 | Rate limits keyed on a client-chosen `X-Forwarded-For` | Medium | High | Mitigated 2026-12-30 (ADR-0013); depends on `TRUSTED_PROXY_COUNT` | 07, 53 |
| R-20 | Someone keeps another person's sign-in paused by failing on purpose | Low | Medium | Accepted (ADR-0013) | 07 → revisit if reported |
| R-21 | The shared engine cache (`PositionEvaluation`) never expires and grows with every distinct position | Medium | Medium | Open | 25 |
| R-22 | One crafted PGN upload keeps a web worker busy for minutes | Low | High | Mitigated 2026-12-31 (bounded parser, ADR-0019) | 13 |

## Details

### R-01 — GPL obligations on distribution
* **Risk:**
  * python-chess (GPL-3.0-or-later) is imported by the backend.
  * Stockfish and the imageio-ffmpeg FFmpeg build (GPL-3.0, with libx264) ship inside the Docker image.
  * Publishing an image, or a closed-source build, without license texts and corresponding source would
    breach those licenses.
* **Mitigation:**
  * ADR-0008: MIT for ChessLens's own code; GPL engines run as separate processes; no images are
    published.
  * Obligations are written down in `docs/licensing.md` (LR-1, LR-3).
* **Trigger to revisit:** any plan to publish an image or binary, or to relicense or sell the product.
* **Owner days:** 02 (decision), 53 (deployment documentation).

### R-02 — cburnett piece provenance
* **Risk:**
  * The SVGs came through Lichess (GPL-2.0-or-later), while the author also offers them under BSD-3-Clause.
  * It is unresolved which licence applies to our copies, and what it requires for MP4s that show the
    pieces.
* **Mitigation:**
  * The copies are treated as GPL-2.0-or-later, with `LICENSE.md` and `COPYING` beside both.
  * Attribution is shown in the browser notices.
  * Legal-review item LR-2.
* **Resolution plan:** re-source the originals from Wikimedia Commons, or design an original ChessLens
  piece set as part of the visual direction (Days 04 and 27). Then confirm the video credit line (Day 44).
* **Progress (Day 04, 2026-12-26):**
  * All 12 Commons file pages carry the author's `{{self|GFDL|migration=relicense|BSD|GPL}}`, and
    `Template:BSD` defaults to BSD-3-Clause.
  * The current revisions on Commons include edits by other contributors (2010–2022). The author's own
    last revisions are dated 2007-01-03. The design plates use those, pinned by SHA-1, under BSD-3-Clause
    with a notice (`docs/design/board/NOTICE.md`).
  * Day 27 applies the same source to the product's piece files, or ships an original set. LR-2 stays
    open until then.

### R-03 — Pillow CVE-2026-137940 (BF-1)
* **Risk:** pillow 13.0.0 has advisory GHSA-rr9w-vmjp-9cg9: `ImageMath` crashes on INT32_MIN / -1.
  No fixed release exists, so a plain `pip-audit` fails CI.
* **Exposure:** ChessLens never calls `ImageMath` and never decodes user-supplied images. Pillow only
  draws video frames from server-side assets.
* **Mitigation:**
  * `backend/tools/pip_audit_gate.py` accepts this finding only while no fix exists.
  * The gate fails CI as soon as a fixed version is published, so the exception cannot outlive the fix.
  * It also fails if the finding disappears (stale exception) or any other vulnerability appears.
* **Action when the gate fails:** upgrade pillow (`uv lock --upgrade-package pillow`), remove the
  `ACCEPTED` entry, and close this risk.

### R-04 — Engine version drift
* **Risk:** environments can run different Stockfish versions. Evaluations, best moves and therefore
  classifications can differ between them, so a stored analysis may not be reproducible.
* **Existing controls:**
  * Each `AnalysisRun` records `engine_name`.
  * The position cache key includes the engine identity (`engine_cache_key`), so results from different
    engines are never mixed.
* **Plan:**
  * Done on Day 18 (ADR-0022): 17.1 in development and in the image, where the package version is held; older than 16 is
    refused at start; CI runs the oldest supported version.
  * Make regression fixtures assert outcomes (classifications), not raw centipawns (Day 26).

### R-05 — LLM providers untested against a live API
* **Risk:** the Anthropic and OpenAI-compatible providers are covered only by mocked tests. A schema or
  API change could break them unnoticed. The deterministic fallback hides the failure, so users would
  get templated coaching.
* **Mitigation:**
  * The stored record already states which path produced each explanation.
  * Days 37–38 add a contract test that runs only when the owner supplies a key through the environment,
    and a provider health indicator.

### R-06 — Single-host deployment
* **Risk:** Docker Compose on one host is the only deployment target. Postgres, Redis and media all live
  on one machine, with no documented backup or restore.
* **Plan:** Day 53 documents TLS termination, backups (`pg_dump` plus media), restore drills and resource
  sizing. Multi-host deployment is out of scope for the roadmap.

### R-07 — Filesystem-bound video storage
* **Risk:**
  * Reads, deletes and downloads go through Django's Storage API.
  * But the encoder writes to `default_storage.path(...)` (`apps/video_rendering/services.py`), and the
    temp-file sweep also uses `.path("videos")`.
  * Object storage such as S3 has no `.path()`, so media cannot move off the host.
* **Decision (Day 02):** keep the Storage API. On Day 47, encode to a local temporary file, then hand it
  to `default_storage.save()`, and make the temp-file sweep local to the worker.

### R-08 — No per-user analysis cap
* **Risk:** a user can queue many analyses and monopolise the `analysis` workers. Videos already have
  `VIDEO_MAX_ACTIVE_PER_USER`; analyses have no equivalent.
* **Plan:** Day 25 adds an active-run cap and a clear "too many active analyses" error, matching the
  video behaviour.

### R-09 — Visual-direction rework
* **Risk:** the roadmap's "Chess Observatory" direction differs from the shipped UI: an amber accent,
  Fraunces (no Cyrillic glyphs), and the cburnett pieces. Reworking tokens late would touch every screen
  and the video renderer.
* **Mitigation:**
  * The direction and tokens are decided before any screen work (Days 04, 05, 10).
  * Colours shared by the UI and the renderer get a single source (DUP-1).
* **Progress (Day 04, 2026-12-26):** the direction is decided (`docs/design/DESIGN_DIRECTION.md`,
  ADR-0010). The tokens draft stores its own contrast and colour-vision checks, and the frontend test run
  enforces them, so Day 10 substitutes values that are already verified. Likelihood lowered from High to
  Medium; the rework itself (every screen, Day 10) remains.
* **Progress (Day 05, 2026-12-30):** the four core screens exist as CSS prototypes built from the tokens
  (`docs/design/SCREEN_MAP.md`, ADR-0011), so the layouts the rework targets are already tested at every
  breakpoint edge. They found one token-level defect early: the Paper timeline (F-05-1).
* **Progress (Day 10, 2026-12-30):** the tokens are implemented for both themes, with the Appearance
  setting, and every screen was migrated in one change (ADR-0016). Geologica and Literata replace Inter and
  Fraunces in the browser. `tooling/design-system.test.ts` fails on any default or pre-Day-10 class, and
  the video renderer reads the same colours (DUP-1). Likelihood lowered to Low. What remains is the
  pieces (Day 27, R-02) and the video's fonts and mark (Day 44).

### R-18 — Two interface languages in release 1
* **Risk:** ADR-0009 adds Russian to every screen, the coach, the fallback templates and the videos.
  The extra work is spread over Days 09, 11, 38–39, 44, 49 and 52. Russian text is longer than English
  and can break layouts, and unreviewed translations can misstate what the analysis shows.
* **Mitigation:**
  * typed message keys, so a missing translation fails the typecheck;
  * the visual audit and the journey E2E run in both languages;
  * a fluent reviewer for Russian copy before release (by default the owner);
  * statistical terms keep their meaning in translation (`docs/analytics-methodology.md`).
* **Progress (Day 05, 2026-12-30):** every core screen was drawn in Russian at 1440 and 390 px. Russian
  labels measured 22 % wider in total, up to 118 % for one word ("Поделиться"); the layouts hold because
  nothing has a fixed width (SCREEN_MAP §9). Two language defects were found before any code: the F
  shortcut fails with a Russian keyboard layout (UI-3, Day 28), and numbers need a rule (evaluations keep
  the point; accuracy and percentages follow the locale; Day 09).
* **Progress (Day 09, 2026-12-30):** every interface string is in a typed English and Russian catalogue
  (664 messages, ADR-0015). A missing key or plural form fails the typecheck; a hard-coded string fails the
  lint; the catalogue tests check placeholders, tags and that nothing is left untranslated. Numbers and dates
  follow the locale, evaluations keep the point. A walk through ten screens in Russian found no English
  interface text. Still English: messages the server writes (field validation until Day 11, coach text until
  Days 38–39, motif descriptions and video text until Day 44). The Russian copy has not had a fluent
  review yet.
* **Progress (Day 11, 2026-12-31):** a language switch on every screen, saved on the account (ADR-0017).
  Field messages from the server follow the page's language: Django's and DRF's from their own
  translations, ChessLens's ten from `backend/locale/ru`, with a test that fails on a missing or stale one.
  A sweep in Russian at 320–1440 px found the longer labels pushing four screens sideways (F-11-1); the
  segmented control now wraps them. Still English: PGN parser issues in the import preview (Days 13–15),
  coach text, motif descriptions and video text.

### R-10 — Tablet overflow (UI-1)
* **Risk:** at 768 px every signed-in page overflows horizontally by 254 px, caused by the AppShell
  header. At 1440 × 900 the board scrolls out of view when a key moment opens (UI-2).
* **Plan:** the application shell is rebuilt on Day 11. Day 34 makes the Studio responsive. Day 49
  audits every page at 390, 768, 1024 and 1440 px.
* **Progress (Day 05, 2026-12-30):** the target layouts are defined and prototyped (ADR-0011). The
  prototype renderer loads every screen at 320, 639, 640, 767, 768, 1023, 1024, 1279, 1280 and 1536 px
  and fails on sideways scrolling; it caught one case (a long player name in the library) that the
  captures did not show. In the new Studio the moment panel has its own column, which removes UI-2's
  cause.
* **Progress (Day 10, 2026-12-30):** the header no longer overflows. Measured before the change at
  768, 834 and 1024 px: 268, 202 and 20 px; after: 0 at each width. Navigation labels show from `md`, the
  account email from `xl`, and the sign-out label from `lg`. The shell itself is still rebuilt on Day 11,
  and Day 49 audits every page. Likelihood lowered to Medium.
* **Progress (Day 11, 2026-12-31):** the shell is rebuilt (ADR-0017): a top bar from 768 px, a bottom tab bar
  below it and a studio bar below 640 px, chosen by CSS so nothing jumps. A sweep of 9 signed-in and 5 public
  routes at 320, 360, 390, 640, 768, 1024 and 1440 px in English and Russian found sideways scrolling in 19 of
  196 measurements, up to 72 px, from three causes (segmented controls that could not wrap, grids with an
  implicit column, the public bar's wordmark on a phone); after the fixes, 0. UI-1 and UI-1b are closed.
  Likelihood lowered to Low; Day 34 (the Studio) and Day 49 (the audit) keep it checked.

### R-11 — Public sharing exposure
* **Risk:** a share link makes a game, its analysis and its coaching visible to anyone who holds the link.
* **Mitigation:**
  * Sharing is opt-in and private by default.
  * Tokens are random (`secrets.token_urlsafe(18)`, 144 bits), revocable, and can carry an optional
    expiry.
  * Owner-only data never appears in shared payloads.
  * `docs/sharing.md` describes the full model.
* **Revisit:** Day 42 (access-control tests) and Day 51 (security review).

### R-12 — Engine thread at process exit
* **Risk:** python-chess runs the engine's I/O loop in a non-daemon thread. A process that started the
  engine and never shuts it down hangs at exit.
* **Closed on Day 19 (ADR-0023):** `get_engine()` starts a small watcher that stops the engine when the main thread
  ends. A test starts an engine in a process that never stops it, and the process exits. Celery and pytest still stop
  it themselves, which is quicker.

### R-13 — Manual backend licence inventory
* **Risk:** a new or upgraded Python dependency could bring a copyleft or unknown licence without anyone
  noticing. The frontend has a build-time check; the backend does not yet.
* **Mitigation (Day 12, ADR-0018):** `tools/license_gate.py` runs in `scripts/check.sh`, so in CI on every
  push. It lists every runtime package with its licence and fails on one that is not permissive unless it is
  on a reviewed list with its reason (python-chess, psycopg, psycopg-binary, CairoSVG, certifi,
  imageio-ffmpeg). The list pins each reviewed licence, so a relicensed package fails until it is read again.
* **Left:** packages whose metadata understates what they ship (imageio-ffmpeg's FFmpeg binary) are caught
  only because they are on the list; the final licence review is on Day 53.

### R-14 — Redis 8 licence
* **Risk:** Redis 8 is offered under RSALv2, SSPLv1 or AGPLv3. ChessLens uses it unmodified, as a
  separate service, which these licences appear to allow. This needs confirming (LR-4).
* **Fallback:** Valkey (BSD-3-Clause) is wire-compatible for every feature ChessLens uses (broker,
  cache, throttles).

### R-15 — Missing browser notices (closed)
* **Risk:** the minified bundle removed the copyright notices that MIT, ISC and BSD require.
* **Closed 2026-12-23:** the build now emits `third-party-licenses.txt`, which CI checks for and the
  Docker image serves at `/third-party-licenses.txt`.

### R-16 — Queued jobs lost on a Redis restart
* **Risk:**
  * Compose runs Redis without persistence (`--save "" --appendonly no`).
  * `common.reap_stale_jobs` recovers only jobs in the `running` state.
  * A job that was still `queued` when Redis restarted keeps that status in PostgreSQL, but its task
    message is gone. The UI would show "queued" indefinitely.
  * Found while writing `ARCHITECTURE.md` on Day 02.
* **Plan:** Day 24 (async jobs) extends the reaper to `queued` jobs older than a threshold, or enables
  Redis AOF persistence, with a test for the chosen recovery path.

### R-17 — Unthrottled engine probes
* **Risk:**
  * `GET /api/engine/evaluate/?fen=` enqueues a Stockfish evaluation, the same as `POST`.
  * The `engine_probe` throttle (600/hour) is attached only to `POST`, and the SPA only uses `GET`.
  * A signed-in client can therefore queue distinct positions at the general `user` rate (1200/min) and
    keep the `analysis` workers busy. Repeating a position is de-duplicated by a pending key, but distinct
    positions are not limited.
  * Found while writing the API contract on Day 03 (API-1).
* **Plan (Day 25):**
  * Make `GET` read-only (poll the cache).
  * Keep enqueueing on `POST` under the `engine_probe` throttle.
  * Switch the SPA to POST-then-poll.
  * Add a test that `GET` never enqueues.

### R-19 — Rate limits keyed on a forgeable header
* **Risk:**
  * DRF identifies an anonymous client by `X-Forwarded-For` when `NUM_PROXIES` is unset, and it uses the
    whole header. Until Day 07 it was unset, so a client could send a new value with every request and
    escape the `anon`, `auth` and `public_share` limits, including the sign-in limit.
  * Found on Day 07; `tests/test_auth.py` reproduced it (three forged addresses, limit two:
    `400, 400, 400`).
* **Mitigation (Day 07, ADR-0013):** `NUM_PROXIES` comes from `TRUSTED_PROXY_COUNT`, default 0, so the
  header is ignored unless the operator declares a proxy. The test now gets `400, 400, 429`, and a second
  test checks that a declared proxy is honoured. A per-account sign-in pause also limits guessing from many
  addresses.
* **Residual:** a deployment behind a proxy that leaves `TRUSTED_PROXY_COUNT` at 0 puts every client in one
  bucket (too strict, not too loose); one that sets it higher than its real proxies lets clients choose
  their address again. Day 53 (deployment) states the value for the documented setup.

### R-20 — Sign-in pause used against someone else
* **Risk:** the per-account sign-in pause (10 failures in 15 minutes) counts failures from anyone. Someone
  who knows a user's email address can keep that user's sign-in paused by failing on purpose.
* **Accepted (ADR-0013) because:** without it, many clients could guess one password in parallel; the
  pause ends on its own; password reset still works during a pause and lifts it; the `auth` limit bounds
  the attacker's own rate.
* **Revisit if:** a user reports it, or a deployment sees it in the logs. Options then: count failures per
  account and client together, or ask for a reset link instead of pausing.

### R-21 — Engine cache without a bound
* **Risk:**
  * `PositionEvaluation` caches Stockfish results by position and engine settings, for all users. That is
    the point: a position analysed once is not analysed again.
  * Nothing removes rows. Each distinct position adds about 730 bytes (measured on Day 08), so a million
    analysed positions is roughly 0.7 GB plus its index, and the table only grows.
  * It holds no personal data (a position and engine lines, no game or user), so this is a cost and
    operations risk, not a privacy one.
  * Found while measuring storage on Day 08 (`docs/database/SCHEMA.md` §8).
* **Plan (Day 25):** choose a bound, for example evict rows unused for N days (this needs a last-used
  column) or cap the table and drop the oldest. Measure the hit rate before and after.

### R-22 — Crafted PGN ties up a web worker
* **Risk:**
  * The preview parses the uploaded text inside the web request, and the commit parses it again. Before
    Day 13 the work grew with what the file contained, not with what ChessLens keeps: python-chess read a
    whole game before the ply limit was checked, parsed every side line, and re-filtered a move's comments
    each time it added one.
  * Measured on Day 13 with 1 MB files (the upload limit): 2.7 s for one legal 250,000-ply game, 1.7 s for
    side lines, 26 s for lines of `{;}` and 130 s for comments after one move. The import throttle limits
    how often, not how long, so a few requests could occupy every web worker.
  * Found while probing the parser for Day 13; no report or incident.
* **Mitigation (ADR-0019):** python-chess reads at most 600 main-line moves and 2,000 comments of a game and
  skips side lines unparsed; the text is split into games first. Every measured 1 MB case now parses in at
  most 0.2 s. Tests count the moves python-chess parses, so the bound cannot silently go away.
* **Left:** parsing still happens in the request. If a future limit (more games or plies per import) raises
  the cost, move the preview to a worker.
