# ChessLens — Day log

One entry per roadmap day ([IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md)), newest first.
Each entry records the objective, what changed, the checks that ran and their results, and what remains.
A commit cannot contain its own hash, so each day's hash is recorded at the top of the next day's entry.

---

## Day 19 — UCI protocol and bounded execution

* **Date:** 2027-01-02
* **Status:** DONE
* **Previous day's commit:** Day 18 = `6c34cd9`, pull request #20, merged by the owner as `aab067a`.
* **Commit:** `day-19: feat(engine): bound engine processes, memory and lifetime`.

### Objective
Engine analysis that cannot block HTTP or take over the machine. Acceptance: concurrent analyses cannot start unlimited
engine processes; restarting a worker leaves no orphans.

### Starting point
Analysis ran in Celery with one engine per worker process, so HTTP was not blocked. Each way for a worker to end was tried
with real processes: a normal exit, the soft time limit, a kill, and a kill with a frozen engine.

### What changed
* **F-19-1:** a frozen engine outlived a killed worker process, also one killed by the hard time limit. The kernel now ends
  an engine together with its worker.
* **F-19-2:** after a time limit had interrupted a search, the engine went on with a full core. It is now ended.
* **R-12 closed:** a process that had used the engine and not stopped it never exited.
* **Limits:** `ENGINE_MAX_PROCESSES` for the whole machine, held by the engines themselves; a memory limit for each. A
  worker started without `-c` used to get one process, and so one engine, per processor core.
* **Workflow:** merge commits now take the pull request's description (repository setting, asked for by the owner).

### Checks run (results)
| Check | Result |
|---|---|
| `scripts/check.sh backend` | 9 of 9; **587 pytest** (572 before) |
| `scripts/check.sh frontend` | 8 of 8; 2,023 vitest |
| Tests first | `test_engine_limits.py` failed before the change, for the reasons above |
| Real workers | restart, killed process, killed worker, hard time limit: no engine left |
| E2E | `account`, `import` (4), `journey` and `library` pass |

### Remaining
* A task that kills its worker process every time is delivered again without end: Day 24.

---

## Day 18 — Stockfish integration decision and engine runner

* **Date:** 2027-01-02
* **Status:** DONE
* **Previous day's commits:** Day 17 = `1e541da`, `7a4bd80`, pull request #19, merged by the owner as `23e54bf`.
* **Commit:** `day-18: feat(engine): add strict Stockfish runner and version policy`.

### Objective
Make engine execution safe and configurable: the distribution and version decision, and a runner with a configurable
path, start-up checks, a timeout and a clean shutdown. Acceptance: a missing engine is reported clearly; engine processes
start and stop safely; resource settings are configurable.

### Starting point
A runner existed, with a path, a start-up timeout, threads and hash from the environment, and one restart after a crash.
It was probed with a missing file, a file without permission, a folder, a program that ends, one that stays silent, one
that talks nonsense, resource values out of range, and an engine frozen in and outside a search.

### What changed
* **F-18-1:** a frozen engine was never killed, so each failure left a process behind. Stopping now always ends it.
* **F-18-2:** `ENGINE_THREADS=0` or too large a hash made the engine run with its own defaults. Values that are not
  positive now stop ChessLens at start; values the engine refuses make it unavailable, with the reason.
* **F-18-3:** readiness reported any executable file as a working engine. It now starts the engine and keeps the answer.
* **F-18-4:** every failure to start gave the same message. There are now seven reasons, and `manage.py check_engine`.
* **F-18-5:** in CI, the engine tests would have been skipped without a word if Stockfish had failed to install.
* **Version policy (ADR-0022):** Debian 13's package in the image, held to 17.1; 16 is the oldest supported and is what CI
  tests with.

### Checks run (results)
| Check | Result |
|---|---|
| Backend | 9 of 9 checks; **572 pytest** (547 before). The dependency audit timed out against pypi.org and passed when run again |
| `scripts/check.sh frontend` | 8 of 8; 2,023 vitest |
| Tests first | the new tests failed before the runner was changed |
| Stability | `test_engine_runner.py` three times in a row: 20 passed each time, no Stockfish process left |
| E2E | `account`, `import` (4), `journey` and `library` pass |
| Docker image | not built here: the registry and Debian's servers were too slow or refused. CI's docker job builds it, runs `check_engine` in it and starts the whole stack |

### Remaining
* Engines orphaned by a killed worker, and limits across workers: Day 19.
* CI does not run the test suite on the shipped version 17.1; Day 26 decides whether it should.

---

## Day 17 — PGN end-to-end quality gate

* **Date:** 2027-01-02
* **Status:** DONE
* **Previous day's commits:** Day 16 = `b69cbed`, `ebdf983`, pull request #18. The owner merged #17 as `71424a4` and #18
  as `6fbbb4f`; CI on `main` passed.
* **Commits:**
  * `day-17: docs(workflow): limit commits to finished units of work`;
  * `day-17: fix(pgn): refuse moves the parser cannot read and cover the whole import`.

### Objective
Prove the import as a real user journey: sign in, upload or paste, choose games, open the saved game; and regression
games for castling, en passant, promotion, checkmate, stalemate and invalid moves. Acceptance: the whole workflow passes
against the real backend and database, with no mocked import endpoint.

### Starting point
The parser's own tests covered each special move, but nothing followed one into the database and back. No browser test
signed in to an existing account, chose some of a file's games, or looked at the pieces of an imported game.

### What changed
* **F-17-1, a wrong game saved as valid.** Probing with invalid moves showed that python-chess passes over what it cannot
  read. `1. e4 e5 2. Кf3 Кc6 3. Сc4` came back as `e4 e5 f3 c6 c4`, legal and accepted. The parser now refuses a game
  with a word it cannot read (ADR-0019, decision 8).
* **F-17-2:** the message for an illegal move in long notation (`e2e4`) had an empty name for the move.
* **Fixtures:** `special_moves.pgn` (8 games) and `notation.pgn` (10), outcomes worked out by hand.
* **Commit policy** set by the owner: one or two commits a day, three at most. In `CLAUDE.md`, `docs/development.md`, the
  plan and the tooling policy.

### Checks run (results)
| Check | Result |
|---|---|
| Backend | 9 of 9 checks; **547 pytest** (537 before). The dependency audit timed out against pypi.org and passed when run again |
| `scripts/check.sh frontend` | 8 of 8; 2,023 vitest |
| Tests first | the games of `notation.pgn` failed before the fix, in the parser's tests and through the API; the special moves passed at once, so those tests guard what already worked |
| E2E | all four specs pass, `import.spec.ts` with two new tests |
| Worst cases of 1 MB | twelve shapes of text, each parsed in under 0.5 s; the new check takes at most 0.31 s of it |

### Findings during the day
* F-17-3 (fixed before commit): the first version of the check copied the rest of the text for every word, which would
  have made a file of `1 1 1 …` take time with the square of its size.

### Remaining
* Games misread before this fix cannot be found: the uploaded text is not kept. A game imported from a PGN with
  non-English piece letters should be deleted and imported again with English ones.
* Reading Russian or German piece letters would be a new feature, and is the owner's decision.

---

## Day 16 — Game library and history

* **Date:** 2027-01-02
* **Status:** DONE
* **Previous day's commits:** Day 15 = `ebddac7`, `ab50d05`, pull request #17: every check passed, not merged yet.
* **Commits:**
  * `day-16: feat(games): add searchable game library`;
  * `day-16: docs(games): record the library decisions`.

### Objective
Manage stored games: paginated history, search and filters by player, date and result, rename and delete rules, an empty
state and permission tests. Acceptance: users see only their own private games, and pagination keeps a long history from
loading at once.

### Starting point
Text search, pagination and delete existed. Renaming did not, although the roadmap's baseline said so. There were no
filters, the list was cards rather than the table of SCREEN_MAP §5, and deleting used the browser's own confirmation.

### What changed
* **API:** `result`, `date_from` and `date_to` on `GET /api/games/`; `title` in the answers, in the search and in
  `PATCH`, which now changes only the fields it is sent. Migration `0007` adds the column.
* **Dates:** a partly known date matches any day it can stand for (ADR-0021).
* **Library screen** (`components/library/`): one table for every width; the user's own errors and accuracy when their
  side is known, otherwise both sides' errors; **Analyse** in the row; **Rename** and **Delete** under **More**.
* **Address:** the search, filters and page are in it. An old or emptied page leads to the one before.

### Checks run (results)
| Check | Result |
|---|---|
| Backend | pytest **537 passed** (518 before); `scripts/check.sh backend` 9 of 9 in 74 s, with the dependency audit |
| `scripts/check.sh frontend` | 8 of 8 pass; **2,023 vitest** (1,952 before), most of the increase being the catalogue checks of the new messages |
| Tests first | 16 of the 17 backend tests for the library and all 12 screen tests failed before the code; the pagination test passed, because pagination already existed |
| E2E | `account`, `import`, `journey` and `library` all pass. The journey first failed on a selector that matched both the phone and the wide form of a row; the selector was made exact |
| By eye | 320 to 1440 px in English and Russian: no sideways scrolling |

### Acceptance
* **Only the user's own games:** another user gets an empty list with any filter, and 404 for renaming and deleting.
* **A long history is not loaded at once:** a page of two out of five games is read in at most six queries.

### Findings during the day
* F-16-1 (fixed before commit): a filter chosen while the search waited for the typing to end was lost, because the
  delayed search wrote an old address. The screen test found it.
* F-16-2: several games imported together had to be opened one by one to be analysed. The row now has the button.

### Remaining
* Wrong tags, such as a misspelt player, cannot be corrected (ADR-0021).

---

## Day 15 — Import experience

* **Date:** 2027-01-02
* **Status:** DONE
* **Previous day's commits:** Day 14 = `4c4e1cc`, `9400a1e`, `d4fe9ab`, merged with PR #16 as `fefef87`.
* **Commits:**
  * `day-15: feat(import): build PGN import experience`;
  * `day-15: docs(tooling): record development tools and close the day`.

### Objective
Make import intuitive and resilient: drag and drop, paste, progress, preview, choice of games, validation errors,
retry, a sample game, clear limits and accessible controls. Acceptance: a real PGN can be imported through the
interface, and an invalid file gives a helpful error without a page crash.

### Starting point
Paste, upload, preview, selection and the sample existed. The page was first used in a real browser at 1440 and
390 px, which found F-15-1 to F-15-8.

### What changed
* **Dropping a file** (`lib/useFileDrop.ts`): the whole page takes it, also while pasting. Several files at once are
  refused with a reason. During a preview a dropped file is ignored, without leaving the page. Dragged text still
  works as usual.
* **Retry:** network, server, token and rate-limit failures offer **Try again** with the same file or text. Errors
  about the PGN itself do not, because the answer would be the same. An expired preview offers **Read it again**.
* **Progress:** a status line names the file being read. There is no percentage: nothing measures one.
* **Preview** (`components/import/PreviewRow.tsx`): one panel of rows instead of a card for each game; only games
  that need attention have a badge; refused games keep full contrast. **Select all new games** has three states.
  A file without an importable game says so.
* **The way back** is named after the source, **Edit the text** or **Choose another file**, and keeps the text. The
  sample is offered only while the field is empty, so it cannot replace a pasted game.
* **Focus** goes to the result's heading, and back to the field or button. The error and the limits are tied to
  their control.
* **The import bar** sits above what the shell fixes at the bottom edge (`--shell-bottom`).
* `Checkbox` has an `indeterminate` state. `Segmented` sizes each segment to its label, because equal widths wrapped
  "Upload file" on a wide screen.
* **Development tooling**, asked for by the owner: five plugins installed for this repository only, with a registry, a
  usage policy and a list of deferred tools. HyperFrames could not be downloaded.

### Checks run (results)
| Check | Result |
|---|---|
| `scripts/check.sh frontend` | 8 of 8 pass in 36 s; **1,952 vitest** (1,921 before). The 13 new page tests were run first against the old page and all failed |
| Backend | pytest **518 passed**; no backend code changed. uv.lock, ruff, mypy, migrations, bandit and the licence gate passed before the day's changes |
| `pip-audit` gate | Passed on a later attempt; pypi.org had timed out three times |
| E2E | `import.spec.ts` (2 tests), `journey.spec.ts` and `account.spec.ts` pass against `scripts/dev.sh` and Stockfish 17.1 |
| By eye | Form, error and preview at 320, 390, 834 and 1440 px, in English and Russian, Graphite and Paper: no sideways scrolling |

### Acceptance
* **A real PGN through the interface:** the journey imports the Opera Game and analyses it; `import.spec.ts` imports
  the good games of a mixed file.
* **Invalid files give helpful errors without a crash:** a wrong type, a binary file, an empty file, text without a
  game, a file over 1 MB and an illegal move each show their reason, and the test fails on any page error.

### Findings during the day
* F-15-1: on a phone the import button was behind the tab bar.
* F-15-2: a file dropped outside the box made the browser open it and leave the page.
* F-15-3: "Upload file" wrapped onto two lines at 1440 px.
* F-15-4: if the automatic analysis could not start, its error was set on a page that was already closing.
* F-15-5: after the preview the focus fell to the top of the page.
* F-15-6: after a network failure the file had to be chosen again.
* F-15-7: there was no way to select or clear 50 games at once.
* F-15-8: of several dropped files, the first was taken and the others ignored without a word.
* F-15-9 (open): the limits named on the page are the server's defaults, not its settings.

### Remaining
* Day 17 extends the import E2E with the regression games (castling, promotion, mate and others).
* Day 16: the game library.

---

## Day 14 — Game persistence and import API

* **Date:** 2026-12-31
* **Status:** DONE
* **Previous day's commits:** Day 13 = `5c060b9`, `31d8eaa`, `5e44aef`, `782ba76`, merged with PR #15 as
  `16697b4` after every check passed.
* **Commits:**
  * `day-14: feat(games): persist imported PGN games`;
  * `day-14: test(e2e): wait for the reset page before filling it`;
  * `day-14: docs(games): record the persistence decisions`.

### Objective
Save and retrieve imported games: an import endpoint, a paste endpoint, a preview and selection of the games
in a multi-game file, normalised headers, stored and reconstructable moves, a duplicate-detection strategy
and ownership checks, with the import, list and detail endpoints documented. Acceptance: a selected game can
be stored and reopened, and a PGN holding several games does not silently discard the others.

### Starting point
The routes existed and were owner-scoped: `POST /api/imports/preview/` (a multipart `file` or JSON `{pgn}`,
so upload and paste share one route), `POST /api/imports/{id}/commit/`, `GET /api/games/` and
`GET/PATCH/DELETE /api/games/{id}/`. A selection with one invalid index was refused whole, and an index
committed twice returned the first game. Reading the save path and the stored data found F-14-1 to F-14-4.

### What changed
* **Tags in one form** (`apps/games/normalise.py`, `game_tags`): every spelling of "unknown" becomes `""`,
  dates become `YYYY.MM.DD` with `??` parts (dashes and slashes read, impossible months and days made `??`,
  `UTCDate` used when `Date` is missing, `played_on` only for a real date), ECO `A00`–`E99` or `""`, ratings
  1–3999, results checked, text cut to its column. The preview, the save and the data migration all use it,
  so the preview shows the stored values. `Game.headers` keeps the tags as written.
* **Duplicates** (`game_fingerprint`, ADR-0020): SHA-256 of the starting FEN, the UCI moves, the players,
  event and site (without case), round, date and result. Unique per owner
  (`uniq_game_owner_fingerprint`). The commit returns the saved game instead of a copy, for an index
  committed before, the same game from another file, or an identical game earlier in the same file; a lost
  race (`IntegrityError` inside a savepoint) returns the game that won. Other users' games are never
  compared.
* **API:** the commit returns `results: [{index, game_id, created}]` next to `games` (each game once). The
  preview's games carry `in_library`. Moves gain `comment` and `nags`, games `intro_comment`; `pgn` is the
  stored game written out (API contract §3.3). The public share payload leaves the notes out (§3.8,
  `docs/sharing.md`).
* **Model** (migrations `0004`–`0006`): `GameMove.comment`, `GameMove.nags` (JSON list), `Game.intro_comment`,
  `Game.fingerprint`; checks `game_eco_valid` and `game_date_valid`. `0005` brings stored games into the new
  form: tag columns from the headers, fingerprints (the oldest of an owner's twins keeps it, later twins keep
  NULL, nothing deleted), `pgn` rewritten from the rows. Checked on the local database first: 26 games, no
  violations, no twins.
* **Reconstruction** (`pgn.export_pgn`): the PGN is written from the stored tags and rows, the Seven Tag
  Roster first and the other tags by name (jsonb does not keep their order), with comments and NAGs, without
  clock commands. The parser uses the same function, so `Game.pgn` always equals the rows.
* **Import page:** games already in the library start unselected, with an **In your library** badge and an
  **Open it** link to the saved game; the summary line counts them. After a commit of several games, a notice
  says how many were added and how many were already there. Six new messages in English and Russian.
* **Tests (41 backend):** `test_game_persistence.py` (36): every importable fixture game stored through the
  API and reopened unchanged (moves, comments, NAGs, clocks, replayed positions, `pgn` equal to the rows and
  read back to the same game, fingerprint recomputed); the preview's values; several games, a refused
  selection that stores nothing and names each problem, games committed later, the same file imported
  again; what does and does not tell two games apart; an identical pair in one file; the database refusing
  a copy and a lost race returning the first game; another user's copy neither found nor shown, another
  user's preview 404; the date table; tags normalised and kept as written; the data migration on old games
  and old twins. Plus one sharing test (the owner's notes stay private) and four refused values in the
  schema tests (`Z99`, `c41`, `5 March`, `????.??.??`). Tests that imported one game twice to get two games
  now give the second another round (`pgn_fixtures.in_round`). **Frontend:** one import page test (a saved
  game unselected, badge, link, notices) and 12 catalogue checks for the new messages.
* **Docs:** ADR-0020, API contract §3.3 and §3.8, `docs/database/SCHEMA.md` (tables, constraints, copied
  values, row size, the three-step migration), `docs/sharing.md`, `USER_FLOWS.md` F-03, ARCHITECTURE.

### Checks run (results)
| Check | Result |
|---|---|
| `scripts/check.sh backend` | 9 of 9 pass in 101 s. pytest **518 passed** (477 before); ruff, mypy (strict, 101 files), bandit clean; migrations up to date; licence gate 50 permissive and 6 reviewed; audit passed (R-03) |
| `scripts/check.sh frontend` | 8 of 8 pass in 38 s: **1,921 vitest** (1,908 before), typecheck, lint, Prettier, build (entry 467.9 kB, 148.1 kB gzip), notices, `npm audit` 0 |
| Race handling | the lost-race test fails when the `IntegrityError` handling is removed |
| Row width | `GameMove` 121 → 135 bytes on the local database; an empty `jsonb` list takes 5 bytes, an empty array 13 |
| E2E, both specs (`scripts/dev.sh`, Stockfish 17.1) | both pass (about 28 s), including on two fresh starts of the development server. Before the spec fix the journey passed every time, but the account spec failed on each fresh start (twice of two, F-14-5) and passed on a warm server. One earlier attempt used `filemail:///tmp/…` (three slashes), which is a path relative to `backend/`; that stray folder was removed and the runs repeated with the absolute form the spec names |
| Import page, by eye | English and Russian at 1280 px: the sample game imported, then previewed again, shows the badge, the count and the link |

### Acceptance
* **A selected game can be stored and reopened:** every importable fixture game goes through preview and
  commit and is read back through the detail endpoint with the same moves, positions, clocks, comments and
  NAGs, and its `pgn` parses back to the same game.
* **A PGN with several games does not silently discard the others:** each game has its own outcome in the
  preview; a commit stores every selected game, or none with a reason for each invalid index; games left out
  can be committed later from the same preview; an identical pair is stored once and reported for both
  indices; a game already saved is reported with `created: false`, never dropped.
* **Documented import, list and detail endpoints:** API contract §3.3, with the duplicate rules and the
  tag values.

### Findings during the day
* F-14-1: importing the same file again, or the same game from another file, created a copy (with its own
  analyses and share links).
* F-14-2: the tag columns disagreed with each other: `date` from `Date` only while `played_on` used
  `UTCDate`; `2024-03-05` never became a calendar date; ECO cut to three characters, so `c41` and `Z99`
  were stored as codes; `???` stored as a name.
* F-14-3: comments and NAGs read by the parser were dropped on save, and the stored PGN was produced apart
  from the move rows, so nothing tied the two together; rewritten from jsonb, the tags came out in another
  order.
* F-14-4 (open): an unknown player is stored as the English word "White" or "Black", so a Russian interface
  shows it in English. About fifteen places read the stored names; the change goes with I18N-1.
* F-14-5 (fixed, test only): the account E2E spec failed whenever the development server had just started.
  The "Forgot password?" page loads on demand, and the sign-in page, which also has an Email field, stays
  until it arrives; the spec typed the address into the old field, and the new page sent an empty one (the
  server answered `400`, "This field may not be blank"). The spec now waits for the page's heading. The app
  behaved correctly.

### Remaining
* The workspace does not show comments and NAGs yet; they are stored and returned.
* Day 15: the import experience (drag and drop, progress, retry, format and size limits, accessible
  controls).

---

## Day 13 — PGN parser service

* **Date:** 2026-12-31
* **Status:** DONE
* **Previous day's commits:** Day 11 = `089992a`, `230d244`, `308525a`, merged with PR #13 as `1e1229d`.
  Day 12 = `31a7339`, `6c03683`, `d953d23`, `591378b`, `c4a1aa9`, merged with PR #14 as `0e4a78a`. GitHub
  could be reached again; both pull requests passed every check (PR #14 after two fixes, recorded in the
  Day 12 entry, and one rerun when ECR's monthly data limit refused the backend job's images).
* **Commits:**
  * `day-13: feat(pgn): parse and validate PGN games`;
  * `day-13: test(e2e): take section links from the main navigation`;
  * `day-13: docs(pgn): record the parser decisions`.

### Objective
A PGN parsing service on python-chess: headers, moves, comments and results; several games per file; other
variants refused explicitly; malformed and incomplete input validated; file-size and ply limits. Acceptance:
valid, incomplete, malformed and multi-game PGNs produce predictable structured outcomes, and the parser
cannot execute uploaded content.

### Starting point
`apps/games/pgn.py` (239 lines) parsed with python-chess, replayed moves for legality, and had game and ply
limits; `tests/test_pgn.py` had 14 tests. Probing it with incomplete, malformed and oversized files found
the defects F-13-1 to F-13-6 below, so the parser was rewritten around them (ADR-0019) rather than patched.

### What changed
* **Games are split before python-chess reads them** (`split_games`): it follows `{…}` and `;` comments line
  by line and ends a game where the next one's tags begin, at a blank line after a result, or at a blank line
  before new tags. Each game is read on its own, so no game affects another.
* **Bounded reading:** a visitor skips every side line unparsed, stops parsing moves at `max_plies` (600) and
  keeps at most 2,000 comments a game. Tags: 60 per game, 200 characters each; comments: 1,000 characters.
* **Issues:** `{code, severity, message, ply, params}` with 22 codes (11 errors, 11 warnings), listed in the
  API contract §3.3. Messages go through `gettext` and follow `Accept-Language`; all 23 new server messages
  have Russian lines (the commit's "no game with this number" detail too). The frontend type gained `code`
  and `params`.
* **Checks added:** an explicit `unsupported_variant` (Chess960, Crazyhouse, Bughouse…) before the board is
  built; `invalid_fen` and `illegal_position` kept apart; `null_move`; `unclosed_comment`; `unreadable_tag`;
  `missing_termination`, `result_mismatch`, `checkmate_result`, `draw_result` (stalemate, insufficient
  material); `variations_ignored` with a count.
* **Comments and annotation symbols** are read per move and for the game: `[%…]` commands removed (clocks are
  read as before, other engines' `[%eval]` never imported), whitespace collapsed, invisible and control
  characters dropped. Persisting them is Day 14's model change.
* **The stored normalised PGN** carries the cleaned (shortened) tags.
* **Fixtures:** `backend/tests/fixtures/pgn/`, seven files with 37 games (annotated, several games,
  incomplete, malformed, other variants, contradictory results, hostile content). Each game's expected
  outcome was worked out by hand and is written in `tests/test_pgn_fixtures.py`.
* **Tests:** 31 in `test_pgn_fixtures.py` (expected outcomes, the same outcome alone and inside the file,
  replay of each importable game, comments, clocks without evals, every limit, side lines never parsed,
  every issue code produced, messages in both languages, no code run, the parser module's imports and
  calls); 2 in `test_games_api.py` (issue shape and both languages through the API, translated commit
  details); 23 translation checks for the new messages. Two old tests were corrected: one asserted a
  message's wording instead of its code, and one used an illegal move (`Kxb2`, the king on a1 guards b2) to
  set up insufficient material.
* **Test isolation:** `conftest.py` resets the active language around every test. Django's `LocaleMiddleware`
  leaves a request's language active in the test's thread, so a test sending `Accept-Language: ru` made later
  tests' messages Russian (6 failures in a combined run, none alone).
* **E2E:** the journey's section links now come from the main navigation, and after clicking Videos it waits
  for `/videos`. The Video Studio shows the same title as the library's card, so the spec went on while still
  in the studio, where "Games" matched both the main navigation and the breadcrumb.
* **Docs:** ADR-0019, API contract §3.3, `USER_FLOWS.md` F-02, risk R-22 (new, mitigated), ARCHITECTURE's ADR
  range.

### Parse time at the 1 MB upload limit
Best of two runs each, `max_games=50`, `max_plies=600`, Stockfish not involved.

| Input (1 MB) | Before | After |
|---|---|---|
| one legal game of 250,000 plies | 2.65 s | 0.13 s |
| side lines everywhere | 1.67 s | 0.15 s |
| lines of `{;} ;{ }` | 25.79 s | 0.18 s |
| comments after one move (`{c} {c} …`) | **129.62 s** | 0.16 s |
| null moves (`-- -- …`) | 1.84 s | 0.14 s |
| annotation symbols everywhere | 0.16 s | 0.20 s |
| one giant comment, an unclosed comment, many tiny games, tags only, one giant tag, unterminated quotes, unknown words | 0.00–0.08 s | 0.02–0.12 s |

The cases that were cheap before cost slightly more now, because the text is scanned once more by the
splitter; none exceeds 0.2 s.

### Checks run (results)
| Check | Result |
|---|---|
| `scripts/check.sh backend` | 9 of 9 pass in 85 s. pytest **477 passed** (421 before: 31 fixture tests, 2 API tests, 23 translation checks); ruff, mypy (strict, 100 files), bandit clean; licence gate 50 permissive and 6 reviewed; audit passed (R-03) |
| `scripts/check.sh frontend` | 8 of 8 pass in 27 s: 1,908 vitest, typecheck, lint, Prettier, build (entry 467.4 kB, 148.0 kB gzip, unchanged), notices, `npm audit` 0 |
| Parser, combined run with the translation tests | 95 passed after the language reset (6 failed before it) |
| Audit hook while parsing every fixture in Russian | no `exec`, `compile`, `import`, `open`, process, socket or file event; the same hook sees all of them when they do happen |
| E2E journey (`scripts/dev.sh`, Stockfish 17.1) | passed in 20.5 s after the navigation fix: register, import, analyse, key moment, probe, MP4 render and download, Insights, share and revoke |

### Acceptance
* **Valid, incomplete, malformed and multi-game PGNs produce predictable structured outcomes:** each of the
  37 fixture games has its outcome written down (validity, plies, result, final position, issue codes with
  their plies and values), and a test compares every game read alone and inside its file, twice.
* **The parser cannot execute uploaded content:** it only reads text with python-chess; a test reads the
  module's syntax tree (allowed imports only; no `eval`, `exec`, `compile`, `open`, `__import__`, `getattr`)
  and another parses every fixture, including shell, Python, SQL, template and HTML text in tags and
  comments, under an audit hook that records no event. Hostile text comes back as plain text.
* **File-size and ply limits:** the 1 MB upload and 50-game limits stay in the import service; the parser
  now enforces the 600-ply limit while reading, and every measured 1 MB input parses in at most 0.2 s.

### Findings during the day
* F-13-1: a comment that was never closed swallowed every following game, and the game holding it was
  reported valid.
* F-13-2: a game that started without a blank line was appended to the previous one, and a blank line among
  the moves split one game in two.
* F-13-3: an illegal move inside a side line made the whole game invalid, although side lines are never
  imported; an unknown variant was reported as an unreadable FEN; a tag line python-chess could not read
  was dropped without a word; a file cut mid-game, and a Result tag contradicting the moves, went unnoticed.
* F-13-4: the ply limit was checked after the whole game had been read; crafted 1 MB uploads cost up to
  130 s of a web worker (R-22).
* F-13-5: issues were English sentences only, one with python-chess's exception text (I18N-1, parser part),
  and the commit's "no game with this number" detail was English only.
* F-13-6: comments, annotation symbols and the movetext result were discarded, and the stored PGN kept
  untrimmed tags.
* Test isolation: the request language leaked between tests (fixed in `conftest.py`).
* The E2E journey had not run since Day 11. A race in the spec (above) made one of its locators match two
  links; the app was right.

### Remaining
* Day 14: persist comments and annotation symbols with the moves (model change), duplicate detection and the
  documented import, list and detail endpoints.

---

## Day 12 — Local infrastructure and CI

* **Date:** 2026-12-31
* **Status:** DONE
* **Previous day's commits:** Day 11 = `089992a`, `230d244`, `308525a`, on `roadmap/day-11`. Not pushed yet:
  GitHub could not be reached from this machine all day (its names resolved to 127.0.0.1, and `ghcr.io`
  refused connections). Day 12 is on `roadmap/day-12`, which starts from Day 11.
* **Commits:**
  * `day-12: fix(video): close the encoder's pipe when a render stops`;
  * `day-12: build(infra): add reproducible local services and CI`;
  * `day-12: docs(infra): record the development setup`.

### Objective
Make development reproducible: PostgreSQL and Redis from Compose, Celery worker and beat only where needed,
health checks, local storage, a test database, CI for the backend and frontend checks, and documented
setup. Acceptance: a clean environment can start the required services, CI runs the same quality checks,
and local development needs no production secret.

### What changed
* **One check script** (`scripts/check.sh [backend|frontend]`): 9 backend checks (the lockfile, ruff, mypy,
  migrations, pytest, bandit, the licence gate, the dependency audit) and 8 frontend checks. CI prepares
  the machine and runs it; each check is a log group in GitHub Actions. A test fails if CI runs a check
  directly or the script loses one.
* **Local services:** `docker-compose.dev.yml` runs PostgreSQL and Redis with the stack's images, commands
  and health checks, on 127.0.0.1:5433 and :6380, the rootless runtime's ports. `scripts/dev-services.sh`
  gains Docker, `status`, and a rule for choosing (the runtime where it holds data, Docker otherwise, or
  `DEV_SERVICES`). The template's `DATABASE_URL` carries the password Docker needs; the runtime ignores it.
  CI's backend job starts its services with the same script instead of GitHub's `services:`.
* **Setup and daily start:** `scripts/setup.sh` (tools, `uv sync --frozen`, `npm ci`, `.env` with a random
  key and mode 600 if missing, services, migrations, where Stockfish is) and `scripts/dev.sh` (services,
  migrations, then Django, the `main` worker with beat inside, the `video` worker and Vite in one terminal
  with tagged lines; Ctrl+C stops the group).
* **Health checks:** each worker answers `celery inspect ping` addressed to its own node; beat writes a
  heartbeat file on every pass of its loop (`config.celery.HeartbeatScheduler`, at least once a minute) and
  is unhealthy when it is older than 180 s; every check probes every 2–5 s while starting. CI's docker job
  now also starts the whole stack with `--wait`, asks the readiness endpoint and the app through it, prints
  states and logs on failure, and removes the stack.
* **Images:** PostgreSQL and Redis from the ECR Public mirror, like the Dockerfile's bases; a test fails on
  an image that would come from Docker Hub.
* **Versions:** `backend/.python-version` (3.12) and `frontend/.nvmrc` (22), read by uv, `setup-node`,
  `scripts/setup.sh` and a test that compares them with the Dockerfile and `engines` (`>=22.22.2 <23`, the
  lowest Node that every dependency accepts).
* **Secrets:** the template's `DJANGO_SECRET_KEY` is empty (debug uses its own key; Compose now really
  refuses to start without one), and with debug off the settings refuse keys starting with `change-me`,
  `dev-insecure-` or `django-insecure-`.
* **Tests:** `filterwarnings = ["error"]`; T-1 fixed at its cause (`WHITENOISE_AUTOREFRESH` in test settings);
  the old Celery exception was no longer needed. The encoder closes FFmpeg's stdin on abort.
* **Licence gate (R-13):** `tools/license_gate.py`; PyYAML and packaging became explicit development
  dependencies (both were in the lock already, through bandit and gunicorn).
* **Docs:** `docs/development.md`, ADR-0018 (and a status note on ADR-0007), README, `CLAUDE.md`,
  `ARCHITECTURE.md`, `docs/environment.md`, `docs/licensing.md`, the risk register (R-13 mitigated).

### Checks run (results)
| Check | Result |
|---|---|
| `scripts/check.sh backend` (rootless runtime) | 9 of 9 pass. pytest **420 passed** in 42 s with warnings as errors (360 before: 31 configuration, 25 licence gate, 1 encoder, 3 settings). The first run's audit hit a PyPI read timeout; run again, it passed (R-03 accepted) |
| `scripts/check.sh frontend` | 8 of 8 pass: typecheck, lint, Prettier, **1,908** vitest, build (entry 467.4 kB, 148.0 kB gzip; CSS 60.2 kB; unchanged), notices; `npm audit` first answered with an endpoint error, then 0 vulnerabilities |
| Licence gate | 56 runtime packages: 50 permissive, 6 reviewed; matches `docs/licensing.md` |
| Configuration tests against breakage | a worker pinging another node and an image without a registry each fail the tests (3 failures) |
| `docker compose config` | both files valid; the development file needs no key |
| Clean copy (no `.env`, `.runtime`, `node_modules`, `.venv`): `scripts/setup.sh` | Docker chosen on its own, every migration applied, `.env` created with mode 600 and a key; a second run left `.env` untouched. The first attempt stopped when Docker Desktop could not resolve `public.ecr.aws`; the image was pulled and the run repeated |
| Clean copy: `scripts/check.sh backend` on the Docker services | 9 of 9 pass in 60 s, 420 tests |
| Clean copy: `scripts/dev.sh` | all four processes up in about 6 s; beat started inside `main`; readiness through Vite's proxy: database, Redis, engine and FFmpeg ok; Ctrl+C emptied the process group in 3 s. The first attempt found port 8000 taken and stopped everything with a message, as designed |
| Clean copy: `docker compose up --wait` | every service healthy in 15 s, `migrate` exited 0; readiness and the app answer on :8000; beat runs `HeartbeatScheduler` |
| Health checks can fail | ping to another node exits 69, to its own 0; a heartbeat aged 5 minutes exits 1, and beat renewed it within the minute; with Redis stopped the three workers turned unhealthy in about 120 s and healthy 30 s after it returned |
| Image build | not possible here: `ghcr.io` refused connections and Docker Desktop lost `public.ecr.aws` at times. The stack run used the image from 2026-12-23 (same runtime packages as the lock) with today's backend mounted; CI builds the image |

### Acceptance
* **A clean environment can start the required services:** a clean copy of the tree set itself up with one
  command and started PostgreSQL and Redis from Docker, then the app (`scripts/dev.sh`) and the whole stack
  with every service healthy. CI's backend job does the same on every push.
* **CI runs the same quality checks:** CI calls `scripts/check.sh`, and a test keeps it that way. To be seen
  on GitHub once Days 11 and 12 can be pushed.
* **No production secret for local development:** the template has no key, debug uses its own, the AI coach
  and email are off by default; `scripts/setup.sh` writes a local key only for the Docker stack.

### Findings during the day
* F-12-1: no local command started beat, so in development stuck jobs were never retried and expired
  imports and videos were never deleted. The development worker now runs beat.
* F-12-2: a `.env` copied from the template passed Compose's required-key check and ran the production
  configuration with a key printed in the repository; `docs/environment.md` said Compose would refuse.
* F-12-3: making warnings errors showed an unclosed pipe after an aborted render (a ResourceWarning that the
  141 static-files warnings had buried).
* Network on 2026-12-31: GitHub and Docker Hub unreachable, `public.ecr.aws` lost by Docker Desktop's DNS at
  times, PyPI and npm's audit endpoint slow; every failure seen was a connection, and each passed on retry.
* Starting Docker Desktop also restarted the Docker stack built on 2026-12-23 (`restart: unless-stopped`); it
  held port 8000, so its containers were stopped (not removed; its volumes are untouched). The test stacks
  were stopped too; their volumes (`clean1_*`, `chesslens-dev_pgdata`) remain and can be removed.
* This machine's Node is 22.22.1; jsdom 31.3 asks for 22.22.2. npm warns, the tests pass.
* The first CI run of PR #14 stopped at the image build (ECR Public answered 429, "Data limit exceeded"),
  and the two clean-up steps then failed too: the key that Compose needs to read its file was generated only
  in the start step, which never ran. The key is now generated first, for every step. The second run built
  the image and then lost both PostgreSQL and Redis pulls to ECR's "Rate exceeded", in the backend job and
  in the stack. `scripts/dev-services.sh` now pulls missing images first and retries a refusal (checked with
  a stand-in `docker` that refuses twice: it succeeded on the third pull after 45 s); the docker job pulls
  the stack's PostgreSQL and Redis the same way.
* The Dockerfile pins uv 0.9 while development and CI use the newest uv (0.13.9 here); the lockfile works
  with both. Worth pinning one version later.

### Remaining
* Push Days 11 and 12 and see CI run the new jobs; merge each when green.
* Day 13: the PGN parser service.
* R-04 (one Stockfish version everywhere) on Day 18.

---

## Day 11 — Application shell and navigation

* **Date:** 2026-12-31
* **Status:** DONE
* **Previous day's commits:** Day 10 = `6dd1fcd`, `392a006`, `2e62efb`, merged with PR #12 as `4b5bd96`
  after backend, frontend and docker passed.
* **Commits:**
  * `day-11: feat(accounts): save the interface language and answer in it`;
  * `day-11: feat(ui): build responsive application shell`;
  * `day-11: docs(ui): record the shell and navigation`.

### Objective
Build the usable product frame: responsive navigation, an account menu, a top-bar strategy, page containers,
breadcrumbs where they help, global notifications and route-level loading states, without an admin-template
look. Deliverable: the shell for the dashboard, analysis, video and settings routes. Acceptance: navigation
works with keyboard and touch; the layout does not jump or overflow on a phone. The plan row adds SCREEN_MAP
§2 and ADR-0011 (top bar from 768 px, bottom tab bar below, studio bar below 640 px), the language switch
with the account setting (ADR-0009), the Appearance switch, and UI-1b (5 px at 320 px on the English landing).

### What changed
* **Two shells** (ADR-0017). `AppShell`: a 56 px top bar from 768 px (mark, Games, Import, Insights, Videos,
  `EN | RU`, account menu), a 64 px bottom tab bar below it, and below 640 px on the Analysis Studio and the
  Video Studio a 48 px studio bar (back, title, "More" with the page's actions and the language) with the
  replay controls fixed at the bottom. CSS chooses the bar. `PublicShell`: a bar with "How it works", "Open
  source", the language, Sign in and Create account (or "Open your games"), the mark alone below 640 px, and
  a footer with the licence, the source, the third-party licences, the gallery and the Appearance switch.
  The landing, the share page and the gallery lost their own headers.
* **Account menu:** name and email, Settings, Appearance (Graphite, Paper, System), Sign out. `Menu` gained
  radio items, labelled groups and a header that describes the menu.
* **Language on the account:** `User.language` (`en`, `ru` or blank for "the device decides") with a check
  constraint and migration `users.0003_account_language`; in `/api/auth/me/` and as an optional field of
  `/api/auth/register/`. The switch saves it when signed in, and a notice says when that failed. A session
  that starts with a saved language applies it. Sign-up sends the page's language. Settings has a Language
  section.
* **Server messages in the page's language** (I18N-1, first part). The API client sends `Accept-Language`;
  `LocaleMiddleware` activates it; Django's and DRF's own messages come translated, ChessLens's ten from
  `backend/locale/ru/LC_MESSAGES/django.po`, compiled by `tools/compile_messages.py` (our own; no gettext
  binaries here). The envelope's `message` stays English (ADR-0009 §4).
* **Notices:** `notify(tone, text)` and a `Toaster` with an assertive and a polite region, timers that wait on
  hover and focus, at most three. Used for deleting a game or a video, revoking a link, a language not saved,
  a failed sign-out.
* **Per route:** window titles in the interface language ("Games — ChessLens"), focus to `#main` after a
  change of path, `ScrollRestoration`, a skip link, and a page loader that appears only after 200 ms and
  keeps its space.
* **Breadcrumbs** on the Studio and the Video Studio from 640 px; the Studio's heading moves into the studio
  bar on phones, and Share and Video into "More".
* **Containers:** every page on `Container`. The segmented control wraps long labels inside its segments;
  grids with columns only from some width declare one column below it; the featured-move row in the video
  studio wraps; the video form has less padding on phones.
* **Gallery:** a Navigation section (breadcrumbs, both switches, the account menu, notices). 16 sections.
* **Docs:** ADR-0017; API contract (`language`, the request language, password rules under the field);
  SCREEN_MAP §2, INTERACTION_SPEC §12 and §14, USER_FLOWS (the frames, F-01, F-12), FOUNDATION §3, §4, §6
  and §7, DESIGN_SYSTEM (§2.2, §4, §4.1, §5.2, §8), the risk register (R-10, R-18), SCHEMA.md's diagram,
  `CLAUDE.md`.

### Checks run (results)
| Check | Result |
|---|---|
| Frontend typecheck / lint / `format:check` | pass / pass / pass |
| Frontend vitest | **1,908 passed** in 35 files (1,800 before the day): the shell, public bar, route titles and focus, language and account language (21); menus with groups, breadcrumbs and notices (7); sign-up (2); the request language (1); the gallery's Navigation section; the rest are per-message catalogue checks for the new messages |
| Production build | pass; entry chunk 467.4 kB (148.0 kB gzip), was 444.3 kB (141.0 kB); CSS 60.2 kB; Russian 78.9 kB; gallery 24.7 kB (27.3 kB) |
| Licence gate / `npm audit` (production, high) | no new package / 0 vulnerabilities |
| Backend ruff / mypy (99 files) / bandit / dependency gate | pass / pass / pass / pass (R-03 accepted) |
| Backend pytest | **360 passed** (329 before): 4 for the account language and 27 for the server translations and the compiler; the sign-up test now also checks where the password rules go |
| Overflow sweep: 9 signed-in and 5 public routes × 320, 360, 390, 640, 768, 1024, 1440 px × EN, RU | before the fixes 19 of 196 overflowed (up to 72 px); after, **0 of 196** |
| Keyboard in a real browser (Chromium) | the first Tab shows "Skip to content" and Enter moves focus to the content; the account menu opens on Enter with focus on Settings, Escape returns focus to its button; after following a section link focus is on `#main` and the title names the page |
| Touch widths | tab bar at 390 px; studio bar, "More" and the fixed replay controls at 390 px; `--shell-bottom` 4 rem on studio phones, 4 rem + safe area elsewhere below 768 px, unset from 1024 px |
| E2E on a local stack (Django, two Celery workers, Vite; email to a folder) | **both passed** (25.8 s): the journey and `account.spec.ts` (reset by email, sign-in, sign-out through the account menu, password change) |

### Acceptance
* **Keyboard and touch:** every bar is links and buttons in the Tab order behind a skip link; menus follow
  the WAI-ARIA menu button pattern; tab-bar targets are 64 px high, replay controls 44 px on coarse pointers.
  Unit tests and a browser walk cover both.
* **No jump or overflow on a phone:** CSS chooses the bar before the first paint and the shell draws before
  the session check; route loaders hold their space; 0 px of sideways scrolling in 196 measurements.

### Findings during the day
* F-11-1: the sweep found 19 overflows, mostly in Russian: the public bar on a phone (signed in, and on
  `/login`), segmented controls that could not wrap (Insights filters, Settings Appearance, video format),
  implicit grid columns (the gallery, the video studio) and the featured-move row. Fixed at the source.
* F-11-2: sign-up showed no message when Django refused a password, because the rules came back under
  `non_field_errors` while the form shows `password` and hides the general error when any field error
  exists. They are now under `password`, as the password change and reset already did.
* Vitest's module cache refused the raw import of `API_CONTRACT.md` after the contract changed ("Denied ID"),
  because the file is outside the frontend folder. `vite.config.ts` now allows `docs/api/`; checked by
  changing the contract and rerunning.
* The checks added test accounts to the local database (E2E and visual-check accounts).
* Separate development servers and workers were started for the checks and stopped afterwards.

### Remaining
* Day 12: local infrastructure and CI.
* Server text still in English: PGN parser issues in the import preview (Days 13–15), coach text
  (Days 38–39), motif descriptions and video text (Day 44).
* Day 28: letter shortcuts by `event.code` (UI-3) and the Studio's live region. Day 34: the Studio's own
  responsive layout and bottom sheets. Day 49: the full audit.

---

## Day 10 — Design system implementation

* **Date:** 2026-12-30
* **Status:** DONE
* **Previous day's commits:** Day 09 = `1ca1d99`, `2e536a3`, `f3f54bd`, merged with PR #11 as `91dbeef`
  after backend, frontend and docker passed.
* **Commits:**
  * `day-10: feat(ui): implement ChessLens design system`;
  * `day-10: refactor(video): draw frames in the token colours`;
  * `day-10: docs(design): record the design system`.

### Objective
Turn the visual direction into reusable UI foundations: tokens, typography, buttons, fields, menus,
tooltips, tabs, panels, dialogs, badges, skeletons, empty and error states, layout primitives, a board theme
preview, chart styling, focus states and a reduced-motion policy. Deliverables: `DESIGN_SYSTEM.md` and a
component gallery. Acceptance: components use shared tokens; keyboard focus and contrast are checked; the
system looks cohesive at three viewport sizes. The plan row adds both themes with an Appearance setting,
Geologica and Literata, the removal of `.eyebrow` and the glyph icons, the final mark and favicon, `type.lead`
(F-05-5), `layout.studio-moves` (F-05-9) and the renderer reading the same tokens (DUP-1).

### What changed
* **Tokens to code** (ADR-0016). `docs/design/tokens.draft.json` became `tokens.json`. `npm run tokens`
  writes `src/styles/tokens.css` (Tailwind 4 theme variables for Graphite, a Paper block, a System block, the
  reduced-motion overrides), `src/styles/tokens.gen.ts`, the favicon set and `site.webmanifest`, and
  `backend/apps/video_rendering/palette.json`. A drift test regenerates them in memory.
* **Tailwind's defaults removed** (colours, type sizes, weights, tracking, radii, shadows, easings,
  animations, breakpoints). `tooling/design-system.test.ts` scans the source for default and old classes,
  gradients, looping animations, glass, eyebrows, hard-coded colours and colour classes naming no role.
* **Themes and Appearance:** `<html data-theme>` with Graphite, Paper and System, stored per device and
  applied by `public/appearance.js` before the first paint (CSP allows no inline script); share pages default
  to System; `useAppearance()`; `<meta name="theme-color">` follows. The switch is in Settings and on share
  pages.
* **Fonts:** Geologica and Literata (Fontsource) replace Inter and Fraunces in the browser; the licence
  gate's font list names them.
* **The mark:** draft B as rectangles in `src/lib/mark.ts` (32-unit master, hinted 16-unit drawing below
  40 px). `Logo` draws it; the generator rasterises it into PNG and ICO with its own encoder.
  `type.wordmark` added.
* **Primitives** in `components/ui/`: `Field` with `TextInput`, `TextArea`, `Select`, `Checkbox`; `Menu`
  (menu button); `Tooltip`; `Tabs`; `Panel`; `Dialog` (native `<dialog>`); `Container`, `Stack`, `Cluster`,
  `PageHeader`, `Kbd`; `Reticle`; `AppearanceSwitch`; `buttonStyles.ts`; `BoardThemePreview`. Buttons gained
  `quiet` (was `ghost`); badges have four tones with fixed meanings; `QualityMark` and `QualitySymbol`
  replace glyphs. `ErrorState` and `EmptyState` take a heading level.
* **Every screen migrated:** colours through roles, type through type roles, `max-w-content` and one gutter
  rule; eyebrows, the landing glow and the amber accent gone. Settings uses the field primitives and shows
  board-theme previews in a radio group. The library row keeps its text clear of the delete button on
  phones.
* **Board and charts:** `decorations.ts` builds highlights, check and arrows from `BOARD`; the evaluation
  graph and bar, the engine score chip, the accuracy timeline and the phase breakdown use the chart roles.
  Chart tokens for both themes, with four new stored checks (61 in all).
* **Header overflow (UI-1):** navigation labels from `md`, the email from `xl`, the sign-out label from `lg`,
  and the logo shows only the mark below `sm`.
* **Video renderer (DUP-1):** `palette.py` loads and checks `palette.json`; `render.py` draws with the
  Graphite roles, the quality colours, the board's last-move shades and arrows, and the chart roles. The
  quality badge on the board now has a dark symbol on its colour instead of white.
* **Gallery** at `/design` (public, lazy): fifteen sections, token values read from the page, EN and RU.
* **Docs:** `docs/design/DESIGN_SYSTEM.md`, ADR-0016, and updates to DESIGN_DIRECTION (§9, §11, §13, §15),
  SCREEN_MAP (F-05-1, F-05-5, F-05-9), INTERACTION_SPEC, ADR-0010, USER_FLOWS, the video methodology,
  `docs/licensing.md`, the risk register (R-09, R-10), README and `CLAUDE.md`.

### Checks run (results)
| Check | Result |
|---|---|
| Frontend typecheck / lint / `format:check` | pass / pass / pass |
| Frontend vitest | **1,800 passed** in 33 files (1,543 before the day; 1,527 per-message catalogue checks) |
| Production build | pass; entry chunk 444.3 kB (141.0 kB gzip), was 431.2 kB; CSS 57.6 kB; Russian 75.8 kB; gallery 27.3 kB |
| Licence gate / `npm audit` (production, high) | 35 packages (19 MIT, 11 ISC, 3 OFL-1.1, 1 BSD-2-Clause, 1 0BSD) / 0 vulnerabilities |
| Backend ruff / mypy (98 files) / bandit / dependency gate | pass / pass / pass / pass (R-03 accepted) |
| Backend pytest | **329 passed** (325 before; 4 palette tests) |
| Design-system guard on the migrated code | failed once, on a real leftover: `bg-fog-100` in the engine panel, a class that no longer generated CSS. Fixed |
| Overflow, signed-in pages and landing, 320 / 390 / 768 / 1024 / 1440 px | 0 everywhere except the English landing header at 320 px (5 px). Before: 268, 202 and 20 px at 768, 834 and 1024 px |
| Gallery at 390, 834 and 1440 px, Graphite and Paper | no sideways scrolling, no console errors |
| Keyboard on the gallery | menu opens on ArrowDown, End reaches the last item, Escape returns focus; Tab shows the tooltip; the dialog takes focus and Escape returns it; ArrowRight changes tab |
| Screens reviewed in both themes | Studio (1440 and 390), Settings, landing, library at 320 and 768 |
| Video | sample frames in landscape and portrait; a 53 s MP4 rendered through the API on the local stack |
| E2E on a local stack (Django, two Celery workers, Vite) | journey **passed** (19.8 s); `account.spec.ts` skipped (no `E2E_MAIL_DIR`) |

### Acceptance
* **Components use shared tokens:** every colour, size, radius and shadow comes from `tokens.json`; the
  guard test fails on anything else, and the renderer has no colour values of its own.
* **Keyboard focus and contrast are checked:** the global focus ring, focus return in menus and dialogs,
  keyboard tests for each pattern; 61 contrast and distinctness rules in both themes.
* **Cohesive at three sizes:** the gallery and the main screens at 390, 834 and 1440 px in both themes.

### Findings during the day
* F-10-1: on Paper the chart baseline in `text.secondary` was 2.67:1 on the dark-square fill; it is now
  `text.primary` (4.93:1), with a stored check.
* The header overflow was larger than recorded: 268 px at 768 px (254 on Day 01).
* `cn()` is a plain join, so a className that repeats a property the component sets is a silent conflict.
  Four were found (the gallery header, the mark row, the icon-only menu trigger, the nav links) and fixed at
  the source; the rule is in DESIGN_SYSTEM §12.
* The licence gate still listed Inter and Fraunces and failed the build until its list was updated.
* In the library on phones the delete button covered the players' names; fixed.
* The user's own local dev servers were not running for the last checks; separate instances were started
  for them and stopped afterwards.
* The checks added test accounts and games to the local database (a visual-check account and E2E accounts).

### Remaining
* Day 11: the shell (bottom tab bar on phones, studio bar), the language and Appearance switches in it, and
  the English landing header at 320 px (UI-1b).
* Day 27: pieces, coordinate rails, the reticle on the board. Day 31: the evaluation timeline of
  DESIGN_DIRECTION §9. Day 34: the Studio adopts `studio-panel` and `studio-moves`. Day 44: the video's
  fonts, mark and composition.
* A fluent review of the Russian copy, including the gallery's 98 new messages (ADR-0009).

---

## Day 09 — Frontend foundation

* **Date:** 2026-12-30
* **Status:** DONE
* **Previous day's commits:** Day 08 = `663b851`, `fd687a9`, merged with PR #10 as `ab57f34` after
  backend, frontend and docker passed.
* **Commits:**
  * `day-09: style(frontend): adopt Prettier and format the code` (`1ca1d99`, formatting only; listed in
    `.git-blame-ignore-revs`);
  * `day-09: feat(frontend): establish React TypeScript foundation`;
  * `day-09: docs(frontend): record the frontend foundation`.

### Objective
A maintainable React and TypeScript app: Vite, strict TypeScript, routing, an API client, environment
configuration, an error boundary, query and UI-state strategies, tests, lint and format rules, route-level
lazy loading. Deliverable: a frontend shell connected to the backend health endpoint. Acceptance: typecheck,
tests and production build pass; no secrets in client variables. The plan row adds the i18n foundation of
ADR-0009 (a typed EN/RU catalogue, `Intl` formatting, error codes mapped to messages) and the number rule
F-05-3.

### Verified as already in place
* Vite 8; TypeScript 6 with `strict` and `noUncheckedIndexedAccess`; `tsc -b` over the app, the tooling
  and the Playwright code.
* A data router with every page except sign-in and "not found" loaded lazily, and a route error element.
* A same-origin API client with CSRF handling and the error envelope as `ApiError` (Days 06–07).
* TanStack Query with keys in one place, no retry on 4xx, polling only while a job runs, and
  `not_authenticated` clearing the cached user; one zustand store for the workspace.
* Vitest, Testing Library, Playwright and ESLint.

### What changed
* **Prettier** (print width 120) formats the frontend; `npm run format:check` runs in CI. The formatting
  is one separate commit.
* **A typed message catalogue of our own** (`src/i18n/`, ADR-0015), with no new dependency:
  * 664 messages in eleven areas; English in `messages/<area>.ts`, Russian in `messages/ru/<area>.ts`;
  * template-literal types check keys, `{values}` and `<tag>` renderers; `Russian<>` requires every key
    and the four Russian plural forms;
  * Russian is its own chunk, loaded before the first paint; the provider never shows two languages at
    once;
  * the language comes from a stored choice, then `?lang=`, then the browser, then English.
* **Every screen moved to the catalogue:** library, import, workspace, coach, sharing, the public page,
  video studio and library, Insights, settings, landing, sign-in and the shell. Labels for server values
  (game endings, motifs, presets, insight categories) are keys, with readable server text for values the
  client does not know. The English tables in components (`insights/labels.ts`, the label maps in
  `lib/classification.ts`, `lib/format.ts` and `lib/theme.ts`) are gone.
* **Formatting through `Intl`** in the reader's locale (`fmt`): numbers, percentages, dates, relative times,
  calendar days without a time-zone shift, PGN dates, sizes and lists. Evaluations stay notation with a
  point in both languages (F-05-3).
* **Errors by code.** `errorText()` maps `ApiError.code` to a message; `errorMessage()`, which showed the
  server's English, is removed.
* **Insights sentences** are rebuilt from the report's numbers (`components/insights/text.ts`) with the
  rules of `report.py`, so they follow the language.
* **A lint rule, `chesslens/no-ui-literals`,** fails on words in JSX text, text attributes, label
  properties and `confirm()`/`alert()`.
* **The shell reads `/api/health/ready/`.** `ServiceStatus` lists what is unavailable (the server, the
  database, Redis, the engine, FFmpeg) in a polite status region, rechecking every minute while healthy and
  every 20 seconds otherwise.
* **A client environment guard** (`tooling/client-env-guard.ts`): `envDir` pinned to `frontend/`, only the
  `VITE_` prefix, an empty allow list, secret-looking names refused, and every emitted file searched for
  secret values from the environment and the backend's `.env`. Messages name variables, never values.
* **Tests:** the shared setup runs in Node for tooling tests and loads Russian before test files;
  Playwright pins `locale: "en-GB"`.
* **Docs:** ADR-0015, `docs/frontend/FOUNDATION.md`, ADR-0009 (link to ADR-0015), INTERACTION_SPEC §14
  (the localisation gap resolved), R-18, README, `CLAUDE.md`, `.git-blame-ignore-revs`.

### Checks run (results)
| Check | Result |
|---|---|
| Frontend typecheck / lint / `format:check` | pass / pass / pass |
| Frontend vitest | **1,543 passed** in 28 files (1,329 per-message catalogue checks; 76 before the day) |
| Production build | pass; entry chunk 431.2 kB (136.5 kB gzip), was 385.7 kB (121.7 kB); Russian chunk 66.4 kB (16.8 kB gzip) |
| Licence gate / `npm audit` (production, high) | 35 packages, all permissive / 0 vulnerabilities |
| Guard on the real config: `VITE_API_KEY=abc` / `VITE_FEATURE_X=1` | build fails, naming the variable / build fails, "not on the allow list" |
| Guard in a real build: a secret value from the environment in the code | build fails, names the variable and file, does not print the value |
| Mutation: a Russian key removed | typecheck fails |
| Mutation: "Page not found" written into a component | lint fails (`no-ui-literals`) |
| E2E on a local stack (Django, two Celery workers, Vite) | journey **passed** (22.9 s); `account.spec.ts` skipped (no `E2E_MAIL_DIR`) |
| Manual: ten screens in Russian (browser set to ru-RU), from sign-up to an analysed game | no English interface text; Latin only in notation, site names, the e-mail address, the PGN's opening name and key names (Home, End, Esc); no overflow at 1440 px |
| Backend | not run: no backend change (CI runs it) |

### Acceptance
* **A working shell connected to the health endpoint:** the banner reads `/api/health/ready/`; tests cover a
  healthy server, a missing engine, a 503 body, an HTML error page, a network failure and an abort.
* **Typecheck, tests and production build pass:** see the table.
* **No secrets in client variables:** the app reads no `VITE_*` variable; the build refuses one that is not
  allow-listed or looks secret, and refuses a bundle that contains a secret value.

### Findings during the day
* Without a split, both languages put the entry chunk at 497 kB (152 kB gzip); moving Russian to its own
  chunk brought it to 431 kB.
* Tests that build translators at module level run before a `beforeAll`, so the setup loads Russian with a
  top-level `await`.
* The import page asserted the server's error text; it now asserts the catalogue message for the code,
  and the catalogue's English matches the server's wording.
* The "server unreachable" message said "every minute", but an unreachable server is rechecked every
  20 seconds; the text now says so.
* Still English from the server (I18N-1): DRF field validation (Day 11), coach text (Days 38–39), motif
  descriptions and video text (Day 44). A client-side Insights sentence can differ from the server's by one
  in the last digit at a .5 boundary.
* The E2E run and the Russian walk-through added test accounts and games to the local database.

### Remaining
* Day 10: design system implementation. New strings go in the catalogue in both languages.
* Day 11: the language switch and the account language, and `Accept-Language` for server messages.
* A fluent review of the Russian copy before release (ADR-0009).

---

## Day 08 — Core database schema

* **Date:** 2026-12-30
* **Status:** DONE
* **Previous day's commits:** Day 07 = `42f778e`, `ea19495`, merged with PR #9 as `9960201` after backend,
  frontend and docker passed (docker on a rerun: the image registry answered 429 "Data limit exceeded").
* **Commits:**
  * `day-08: feat(db): add ChessLens domain models`;
  * `day-08: docs(db): document the schema and its rules`.

### Objective
Stable domain persistence: constraints, indexes, ownership rules and a migration strategy, with model tests
and a schema diagram. Acceptance: migrations apply cleanly to an empty database; relationships and ownership
are tested; large PGN data is stored efficiently. Close BF-2 (deleting a game left its MP4 files).

### Verified as already in place
Every entity the roadmap names exists:
* users, games and move snapshots (`GameMove`);
* analysis runs, position evaluations (a per-run table and a global engine cache), variations and tactical
  annotations;
* coach explanations, video renders and share links.

Primary keys of exposed objects are random UUIDs. Uniqueness already held per game and ply, per run and
ply, and per position and rank, with partial unique indexes against duplicate active jobs.

### What changed
* **BF-2 fixed.** A `post_delete` receiver removes a render's file when its row is deleted by any path: the
  video, its analysis, its game or its owner. The removal runs after commit, so a rolled-back delete keeps
  the file. A render finishing as its row is deleted now completes with one conditional `UPDATE` and
  removes its file if no row is left, where before a delete between the existence check and the save left
  the file. The hourly purge also removes MP4 files that no row refers to and that are more than a day old.
* **25 check constraints** for:
  * job statuses, render stages, results and sides;
  * classifications, phases, annotation lines and confidences, reader levels and sources;
  * ply and rank bounds;
  * the evaluation invariants on four column triples;
  * `explanation_checked_has_content`.
* **A bug found by the new check.** When an explanation was queued again (an engine text upgraded to AI,
  or a forced redo), the row kept its previous text and `engine_checked: true` until the new job finished,
  and the API returned them. The service now clears the result when it re-queues. A test asserts it, and
  the API contract says so.
* **Indexes 63 → 45.** Removed:
  * nine foreign-key indexes already led by a composite index or unique key;
  * the `created_at` index in every table;
  * unused `status`, `config_hash` and `fingerprint` indexes and their text-pattern twins.

  Added partial indexes for the reaper and the purge, `(owner, fingerprint)` for render reuse, and a
  `created_at` index on imports for their purge.
* **Ownership:** seven cross-table rules in `apps/common/integrity.py`, and `manage.py check_ownership`.
* **Docs and tools:**
  * `docs/database/SCHEMA.md`, with the diagram written by `tools/schema_diagram.py`;
  * ADR-0014;
  * the data model in `ARCHITECTURE.md` corrected: it named `AIExplanation` and the wrong unique and
    deduplication keys;
  * the API contract (BF-2 resolved; explanation fields while queued);
  * R-21 in the risk register; README; `CLAUDE.md` (regenerate the diagram after a model change).

### Checks run (results)
| Check | Result |
|---|---|
| Backend ruff / mypy (strict, 97 files) / migrations check / bandit / dependency audit gate | pass / pass / no changes / pass / pass (1 accepted finding, R-03) |
| Backend pytest | **325 passed** (286 + 39 in `tests/test_schema.py`) |
| Frontend vitest | 76 passed (no frontend change) |
| E2E on a local stack (Django, two Celery workers, Vite) | **2 passed** (27.8 s) |
| Migrations on the local database with real analyses | applied; no existing row broke a new check |
| Migrations in a throwaway database | applied from empty, unapplied to zero, applied again, `migrate --check` clean |
| Mutation: file-cleanup receiver not connected | 3 deletion tests fail; restored |
| Mutation: a repeated index added / a foreign-key index dropped | each caught by name |
| Mermaid 11.17.2 in Chromium | the diagram renders: 13 tables, 18 relations |
| Manual: delete a game whose video the E2E rendered | the file was gone after the delete; `check_ownership` clean |

### Acceptance
* **Migrations apply cleanly from an empty database:** the round trip runs in the test suite, and CI
  checks for missing migrations.
* **Relationships and ownership are tested:**
  * the cascades from a game, a video, an import and an account, with another user's data unchanged;
  * the seven ownership rules, each broken once and detected;
  * the access matrix from Day 07.
* **Large PGN data is stored efficiently:**
  * a 435 kB, 50-game import is stored in 136 kB (31%);
  * a game keeps its mainline, at under 30% of the uploaded text, with clocks in a column;
  * about 120 bytes per ply for a game and 1 kB per ply for each analysis (SCHEMA.md §8).

### Findings during the day
* A real BF-2 orphan existed locally: a video file from 2026-12-16 with no row. The new purge rule
  removes such files after a day.
* The engine cache never expires (R-21, Day 25).
* `delete()` clears the instance's id even when the transaction rolls back, so a test must keep the id
  beforehand. The first draft of the rollback test (and of a manual check) tripped on it.
* Django re-creates a foreign key's constraint when its index setting changes, so the migration revalidates
  those keys. That is acceptable at release-1 sizes and noted in SCHEMA.md §9.

### Remaining / handed on
* **Day 16:** library search without a trigram index; measure with a large library.
* **Day 25:** R-21 (engine cache bound) and API-1.
* **Day 47:** the encoder still writes through `default_storage.path()` (R-07).

---

## Day 07 — User identity and authentication

* **Date:** 2026-12-30
* **Status:** DONE
* **Previous day's commits:** Day 06 = `2881572`, `6b9cdd7`, `1529fcc`, merged with PR #8 as `79c7409`
  after backend, frontend and docker passed (the docker job needed the fix in `1529fcc` first).
* **Commits:**
  * `day-07: feat(auth): implement secure user authentication`;
  * `day-07: docs(auth): record account security decisions`.

### Objective
Make access control real and tested: registration, sign-in, sign-out, password reset, profile basics,
permission helpers, the cookie decision and rate limits. Close the gaps assigned to this day: no password
reset, with the email provider kept optional, and API-4 (HTML on a CSRF failure at login or register).
No social sign-in, because no provider is chosen and no credentials exist.

### Verified as already in place
* A custom user model with email as the username, session authentication with CSRF, registration and
  sign-in that rotate the session key, sign-out, `GET/PATCH /api/auth/me/` for the profile basics, Django's
  password validators, and the `auth` rate limit (20 a minute per client).
* Owner-scoped lookups in every view. They were correct, but repeated by hand in each app and not covered
  route by route.

### What changed
* **Password reset by email, optional (ADR-0013).** `EMAIL_URL` configures it; without it,
  `POST /api/auth/password-reset/` answers 503 `password_reset_unavailable` and the page says so. Every
  request gets the same 202 whether the address has an account or not. A Celery task looks the address up
  and emails active accounts a plain-text link in English or Russian. The link is valid once, for one hour,
  and carries the uid and token in the URL fragment, so they never reach a server log; the page removes
  them from the address bar. At most 3 emails an hour per address. The task's log line hides the address.
* **Password change** at `POST /api/auth/password/` and in Settings. It keeps this session and ends the
  others; a reset ends them all.
* **Rate limits can no longer be dodged with `X-Forwarded-For` (R-19).** DRF trusted the whole header,
  so a client could pick a new address for each request. `NUM_PROXIES` now comes from
  `TRUSTED_PROXY_COUNT` (default 0).
* **A per-account sign-in pause (R-20):** 10 failures for one address in 15 minutes, from any client,
  pause sign-in for it (429 with `retry_after`). Unknown addresses are counted the same way, and wrong
  current passwords on the change form count too. A reset lifts the pause.
* **CSRF failures are JSON `csrf_failed` on every endpoint (API-4),** and the SPA fetches a fresh token and
  retries once. The admin keeps Django's page.
* **Smaller changes:** the session cookie is `__Host-sessionid` when cookies are Secure; lower-case email is
  a database check constraint (migration `users.0002`); a concurrent duplicate sign-up answers 400 on
  `email` instead of 500.
* **`apps.common.permissions.owned_or_404`** replaces the hand-written owner lookups in every view and in
  the sharing service. `tests/test_access_control.py` reads every route from Django and its access level
  from the API contract's index.
* **Frontend:** "Forgot password?" on the sign-in page, `/forgot-password`, `/reset-password`, a notice
  after a reset, and a password section in Settings.
* Docs: ADR-0013; the API contract (three routes, three error codes, rate-limit and cookie conventions,
  API-4 resolved); `docs/environment.md` and `.env.example` (seven new variables); `docs/product/USER_FLOWS.md`
  (F-01 with recovery, F-12, the screen list, F-01 ticked); risks R-19 and R-20; README; `CLAUDE.md`
  (the ownership helper rule); a note in ADR-0012.

### Checks run (results)
| Check | Result |
|---|---|
| Backend ruff / mypy (strict, 89 files) / migrations check / bandit / dependency audit gate | pass / pass / no changes / pass / pass (1 accepted finding, R-03) |
| Backend pytest | **286 passed** (169 + 34 auth + 70 access-matrix + 13 settings tests) |
| Frontend typecheck / lint / vitest / build | pass / pass / **76 passed** (62 + 14) / pass |
| `npm audit --omit=dev --audit-level=high` | 0 vulnerabilities |
| E2E on a local stack (Django, two Celery workers, Vite) | **2 passed** (32.1 s): the journey, and account recovery with the email written by the real worker |
| Mutation: `NUM_PROXIES` unset again | the forged-header test fails (`400, 400, 400`); restored |
| Mutation: `owned_or_404` ignores the owner | 16 access tests fail; restored |
| Reset email and worker log, read by hand | the link is in the fragment; the worker log has neither the address nor the token |
| `/login`, `/forgot-password`, `/reset-password` at 1280 and 375 px | no sideways scrolling; screenshots looked at |

### Acceptance
* **Anonymous users cannot reach private games:** every owner route and method in the contract answers
  401 with a challenge (`test_anonymous_gets_401_on_every_owner_route`).
* **User A cannot read or change user B's resources:** for every route with an identifier, every method
  answers 404 `not_found` with B's game, analysis, video, share link and import unchanged; lists and
  reports are empty for A; A cannot share B's game.
* **Auth failures are handled safely:** one answer for a wrong address or password, one for every bad
  reset link, JSON for CSRF failures, a pause that does not reveal whether an account exists, and no
  passwords, tokens or addresses in the logs.

### Findings during the day
* **R-19 was found by testing, not by reading.** A sign-in test sent forged `X-Forwarded-For` headers and
  was never limited. DRF's default (`NUM_PROXIES = None`) uses the whole header as the client's address.
* DRF loads the authentication class while `rest_framework.views` is still being imported, so
  `apps/common/authentication.py` cannot import `apps/common/exceptions.py`. The CSRF and pause exception
  classes therefore live in `authentication.py`.
* `email_url_config("filemail:///abs")` drops the leading slash, so an absolute folder needs four
  slashes. Django 6 encodes the email body as quoted-printable; the E2E test decodes it.
* The first copy of the "email sent" screen kept the "Enter the email…" lead above the confirmation. The
  lead now changes with the state.
* `npx prettier` is not a project tool, and running it reformatted `AuthPage.tsx`. The file was rebuilt
  from `HEAD` with only the intended changes.

### Remaining / handed on
* **Day 08:** BF-2 (deleting a game leaves its MP4 files) and the schema diagram.
* **Day 25:** API-1 (GET probes bypass the probe throttle).
* **Day 51:** email verification, account export and deletion (USER_FLOWS §6).
* **Day 53:** state `TRUSTED_PROXY_COUNT` for the documented deployment (R-19).

---

## Day 06 — Backend foundation

* **Date:** 2026-12-30
* **Status:** DONE
* **Previous day's commits:** Day 05 = `bc9dd05`, `edc22ae`, merged with PR #7 as `1fcf19b` after
  backend, frontend and docker passed. From this day on, a day's pull request is merged as soon as its CI
  is green (the owner's standing approval, 2026-12-30).
* **Commits:**
  * `day-06: feat(backend): settle API conventions and validate production settings`;
  * `day-06: docs(api): record API conventions for release 1`;
  * `day-06: fix(docker): give the image build a placeholder host`.

### Objective
Establish a clean Django foundation: verify what exists against the roadmap's list and close the four
contract gaps Day 03 assigned to this day (API-2, API-3, API-5, API-6).

### Verified as already in place
* Settings from the environment (`django-environ`, `docs/environment.md`); `DJANGO_SECRET_KEY` and
  `LOG_FORMAT` validated at start-up.
* Health probes: `/api/health/live/` (no dependencies) and `/api/health/ready/` (database, Redis,
  Stockfish, FFmpeg; 503 when a critical one is down; no paths or exception text).
* One error envelope for every API error, with 404 and 500 handlers that never leak internals.
* Logging with a request ID on every line, secret redaction, and plain or JSON output.
* Session auth with CSRF, secure cookies outside debug, CORS and CSRF origins from the environment,
  owner-scoped querysets.

### What changed
* **401 for "not signed in", everywhere (API-3).** `ChallengeSessionAuthentication` adds a
  `WWW-Authenticate: Session realm="ChessLens"` challenge, so DRF answers 401 instead of 403; the video
  file view sends the same header. A CSRF failure stays 403 `permission_denied`.
* **One shape for validation details (API-5).** `field_errors()` builds field → list of messages for the
  errors raised outside serializers: video options, analytics filters and share links.
* **Every list paginated (API-2).** `paginated_response()` serves the analyses of a game, the videos of
  an analysis, the video library and the share links as `{count, next, previous, results}`, newest first
  then by id. The SPA's new `api.getAll()` follows the pages (100 at a time, path only, at most 50 pages),
  so its screens are unchanged.
* **No version in the path for release 1 (API-6),** decided in ADR-0012 with the rule for when `/api/v2/`
  appears.
* **Production settings refuse to load without `DJANGO_ALLOWED_HOSTS`;** before, the server started and
  answered every request with 400. Empty entries are ignored. The CI image smoke test and the Dockerfile's
  `collectstatic` step now pass a host.
* Docs: ADR-0012; `docs/api/API_CONTRACT.md` (conventions, statuses, pagination, catalogue, §5 marked
  resolved); `docs/product/USER_FLOWS.md` §4; `docs/environment.md`; `PROJECT_STATE.md` (also the standing
  merge approval and a `migrate` step in "Running locally"); `IMPLEMENTATION_PLAN.md`; `CHANGELOG.md`.

### Checks run (results)
| Check | Result |
|---|---|
| Backend ruff / mypy (strict, 85 files) / bandit / dependency audit gate | pass / pass / pass / pass (1 accepted finding, R-03) |
| Backend pytest | **169 passed** (151 + 11 API-convention tests + 7 settings tests) |
| Frontend typecheck / lint / vitest / build | pass / pass / **62 passed** (60 + 2 for `getAll`) / pass |
| `npm audit --omit=dev --audit-level=high` | 0 vulnerabilities |
| E2E journey (local stack: Django, two Celery workers, Vite) | **1 passed** (20.7 s) |

### Findings during the day
* **The E2E journey caught what the unit tests could not:** the local development database had never
  received `sharing.0001_initial`, so the share panel failed with 500. The code was right; the database
  was behind. `PROJECT_STATE.md` now lists `migrate` in "Running locally".
* One new test expectation was wrong: an unsupported share expiry is rejected by the serializer
  (with DRF's own wording) before the service check runs. The test now checks the shape, and a second
  test covers the service-level path (an unavailable video) with its exact message.
* Docker's WSL integration was still off, so the E2E ran against a local stack instead. That hid one
  failure until CI: the image build runs `collectstatic` with production settings, and the new
  `DJANGO_ALLOWED_HOSTS` check stopped it (PR #8, docker job). The Dockerfile now passes a build-only
  placeholder host next to the existing placeholder secret, and a new test reads that step from the
  Dockerfile and loads the settings with its variables, so the next such break fails locally too. It was
  confirmed to fail against the old Dockerfile.

### Remaining / handed on
* **Day 07:** password reset (optional email provider), and API-4 (HTML on a CSRF failure at login).
* **Day 25:** API-1 (GET probes bypass the probe throttle).

---

## Day 05 — Wireframes and high-fidelity design gate

* **Date:** 2026-12-30
* **Status:** DONE
* **Previous day's commits:** Day 04 = `ebc3139`, `ee691e8`, and `a1062d4` (the three design questions,
  decided 2026-12-27 under the owner's delegation). Days 03–04 went to GitHub as PR #6 on 2026-12-29:
  backend, frontend and docker passed, and it was merged as `5fb7eb5` on the owner's instruction ("сделай
  сам все это").
* **Commits:**
  * `day-05: build(design): render screen prototypes from tokens and real analyses`;
  * `day-05: docs(design): approve core ChessLens screen layouts`.

### Objective
Validate the four most important screens (landing, game library, Analysis Studio, mistake
investigation) at desktop, tablet and phone widths, in English and Russian, before any of them is
built; define panel behaviour, mobile navigation, keyboard use and reduced motion.

### Tasks
- [x] Layouts for the four screens at 1440, 834 and 390 px, in English and Russian (Russian at 1440 and
  390 px), plus the Studio in Paper at 1280 × 720 for projectors.
- [x] Exact hierarchy and panel behaviour per breakpoint (`SCREEN_MAP.md` §4–7, `INTERACTION_SPEC.md` §7).
- [x] A game-replay state (Opera Game, 14. Rd1) and a critical-blunder state (Evergreen Game, 19…Qxf3??).
- [x] Keyboard and reduced-motion review against today's code (`INTERACTION_SPEC.md` §2, §10, §14).
- [x] Mobile navigation (bottom tab bar, studio bar) and panel collapse (tabbed rail, bottom sheet).
- [x] ADR-0011 for the navigation model and the three-column Studio.

### What changed
* New: `docs/design/SCREEN_MAP.md`, `docs/design/INTERACTION_SPEC.md`, `docs/adr/0011-core-screen-layouts.md`;
  `docs/design/prototypes/` (21 PNG captures, `NOTICE.md`, `data/classic-games.pgn`,
  `data/analyses.json`); `docs/design/tools/render-screens.mjs`, `export_analysis.py` and `lib.mjs`.
* `render-board.mjs` now imports its helpers from `lib.mjs`. All five Day 04 plates re-rendered
  byte-identical (SHA-1 compared).
* Updated: `DESIGN_DIRECTION.md` (§5 the Studio layout, §9 the timeline on Paper and its phase band,
  §13); `REFERENCE_BOARD.md`; `docs/licensing.md` (a row for the prototypes); `IMPLEMENTATION_PLAN.md`
  (Day 05 DONE; hand-off notes on Days 09, 10, 11, 16, 28, 31, 34, 36); `docs/RISK_REGISTER.md` (R-09,
  R-10, R-18 progress); `PROJECT_STATE.md` (also PR #6 and the new UI-3); `README.md`, `CLAUDE.md`,
  `CHANGELOG.md`, this log.
* No application code changed.

### How claims were verified
* **Prototypes are CSS, not pictures.** Each screen is one HTML document built from the tokens; the same
  document is captured at every width. The renderer also loads each document at 320, 639, 640, 767,
  768, 1023, 1024, 1279, 1280 and 1536 px and exits non-zero on sideways scrolling.
* **Real data.** `export_analysis.py` ran ChessLens's PGN parser and analysis executor (Stockfish 17.1,
  preset `standard`) on five public-domain games inside a transaction that is always rolled back: 73 s,
  nothing stored. It also stored the deterministic coach text for each mistake and blunder. The PGNs were
  first validated with python-chess (legal, each ends in mate).
* **Measurements, not estimates:** board sizes (648, 468, 556 and 350 px), column widths (396 px) and
  the width of 18 English and Russian labels in Geologica were read from the rendered pages.
* **The captures were inspected** after each render. Defects found and fixed in the prototypes: phase
  labels drawn on the fill and clipped at the edge; the mobile sheet covering the board (a CSS variable
  defined in the wrong scope); the mobile timeline pushed under the sheet (grid rows stretching); the
  hero card hiding pieces and, in Russian, text; the library's tablet column rule losing to a more
  specific selector; `−M0` for a finished mate; the language switch hidden on the mobile landing.

### Checks run (results)
| Check | Result |
|---|---|
| `render-screens.mjs` (21 captures, overflow guard at 10 edge widths) | pass, no overflow |
| `render-board.mjs` on the shared helpers | 5 plates byte-identical |
| `export_analysis.py` ruff / mypy | pass / pass |
| Relative links in the changed documents | 0 broken |
| Frontend typecheck / lint / vitest / build | pass / pass / **60 passed** / pass |
| `npm audit --omit=dev --audit-level=high` | 0 vulnerabilities |
| Backend ruff / mypy (strict) / bandit / dependency audit gate | pass / pass (84 files) / pass / pass (1 accepted finding, R-03) |
| Backend pytest | **151 passed** |
| E2E | not run: no runtime code changed |

### Findings during the day
* **F-05-1:** on Paper the timeline's fill and plot were 1.06:1 apart, so the chart disappeared on the
  projector capture. Black's side now takes the dark-square colour (2.64:1). DESIGN_DIRECTION §9.
* **F-05-2 / UI-3:** today's F shortcut tests `event.key`; with a Russian layout the key gives "а" and
  nothing happens. Letter shortcuts must test `event.code` (Day 28).
* **F-05-3 … F-05-9:** number formatting by language, "#" for mate on the board, a `type.lead` token, no
  overlays on squares, wrapping player names, labels for critical best moves, and the Studio width
  tokens. Details in SCREEN_MAP §8.
* GitHub from this machine is unreliable: connections are refused for hours, or TLS is reset mid-call.
  Pushes and API calls are retried, and a pull request is created only after checking that none exists.

### Remaining / handed on
* **Day 06:** the backend foundation (API-2, API-3, API-5, API-6).
* **Day 09:** number and date formatting by language (F-05-3). **Day 10:** `type.lead`, the Studio width
  tokens. **Day 11:** the shell from SCREEN_MAP §2. **Day 28:** `event.code` shortcuts and the live region.
  **Days 31, 34, 36:** the timeline, the responsive Studio and the moment, to SCREEN_MAP §6–7.

---

## Day 04 — Design research and visual direction

* **Date:** 2026-12-26
* **Status:** DONE
* **Previous day's commits:** Day 03 = `7563afa`, `5776c31`, pushed to `roadmap/day-03`. The pull request
  could not be opened from this machine: `api.github.com` refused connections, while github.com worked.
* **Commits:**
  * `day-04: docs(design): establish ChessLens visual direction`;
  * `day-04: test(design): check token contrast and colour-vision separation`.

### Objective
Turn "The Chess Observatory" into a direction specific enough to tell ChessLens apart from a generic
dashboard, with semantic roles for colour and type, before any screen is rebuilt.

### Owner decisions (asked at the start of the day)
* Coaches are a primary audience, next to players.
* Release 1 ships in English and Russian (ADR-0009).
* The current magnifier logo is replaced.
* The failure to avoid above all: an interface too dim or low-contrast for long sessions.

### Tasks
- [x] `PRODUCT.md`: users, purpose, operating context, constraints, principles, accessibility.
- [x] References studied for patterns: Lichess and chessground, annotation symbols and printed diagrams,
  TCEC, FT Visual Vocabulary, Datawrapper, Our World in Data, Linear, Observable, Frame.io.
- [x] Colour roles for two themes (Graphite default, Paper), the board palette, and the accent decision.
- [x] Typography: 15 faces checked for licence, Cyrillic coverage and tabular figures; three chosen.
- [x] Grid, spacing, density, radii, depth; the Studio layout at three widths.
- [x] Board, pieces, icons, charts, motion; the lens reticle as the signature and the new mark.
- [x] Tokens draft with stored checks, and a test that enforces them.
- [x] Reference board with five plates rendered from a real analysis.
- [x] ADR-0009 (interface languages) and ADR-0010 (visual direction).

### What changed
* New: `PRODUCT.md`; `docs/design/DESIGN_DIRECTION.md`, `REFERENCE_BOARD.md`, `tokens.draft.json`;
  `docs/design/board/` (5 PNG plates, `sample-analysis.json`, `NOTICE.md`);
  `docs/design/tools/render-board.mjs`; `frontend/tooling/design-tokens.ts` and its test; ADR-0009 and
  ADR-0010.
* Updated: `docs/product/USER_FLOWS.md` (the coach persona); `IMPLEMENTATION_PLAN.md` (Day 04 DONE;
  hand-off notes on Days 05, 09, 10, 11, 27, 31, 38, 39, 41, 44, 49, 52); `docs/RISK_REGISTER.md` (R-02
  progress, R-09 lowered, new R-18); `docs/licensing.md` (the plates, LR-2 evidence, the font plan);
  `README.md`, `CLAUDE.md`, this log, `CHANGELOG.md`, `PROJECT_STATE.md`.
* No application code changed. The design takes effect on Day 10.

### How claims were verified
* **Colour.** Every contrast and colour-vision number comes from code, not from a palette tool's
  screenshot: WCAG contrast, Machado 2009 simulation in linear RGB, OKLab ΔE ×100. The 57 checks are
  stored in the tokens file and enforced by `design-tokens.test.ts`; a deliberate mutation (muted text
  set to `#3a3e44`) makes the suite fail.
* **A correction during the day.** An early comparison put a muted lime 7.8 from the warning amber
  under deuteranopia. That figure was measured against an intermediate amber. Against the final warning
  colour the limes score 3.3 to 10.6 and mint 14.2. The test was written around the margin (mint at
  least 3 better than every lime tested, and at least 12), not around one lime that happens to fail.
* **Fonts.** Licences and subsets from the Fontsource API; coverage and features read from the
  `@fontsource-variable/*` 6.0.0 package files with fontTools: every Russian letter including Ёё, the
  Ukrainian and Belarusian letters, typographic punctuation, and Latin Extended letters from player
  names. Wix Madefor Text was rejected for lacking `tnum`; Fraunces and Newsreader have no Cyrillic.
* **Real data on the plates.** `sample-analysis.json` comes from running ChessLens's own analysis
  service (preset `standard`: Stockfish 17.1, depth 16, three lines) on the Opera Game (Paris 1858,
  public domain) through a throwaway test that was deleted afterwards. The engine classified exactly
  one move as a mistake (15…Nxd7, allowing mate in two); the plates show that and nothing invented.
* **The piece licence.** All 12 Commons file pages read through the MediaWiki API:
  `{{self|GFDL|migration=relicense|BSD|GPL}}` by Cburnett. The file histories show that every current
  revision includes later edits by other contributors (2010–2022). The renderer therefore pins the
  author's own revisions of 2007-01-03 by SHA-1.
* **The plates were inspected** after each render. Two problems were found and fixed: the evaluation
  curve was drawn from mover-relative win chances (it zig-zagged; now White-relative), and the
  first mark draft blurred at 16 px (a second draft, B, was added).

### Checks run (results)
| Check | Result |
|---|---|
| Frontend typecheck / lint / vitest / build | pass / pass / **60 passed** (52 + 8 token tests) / pass |
| `npm audit --omit=dev --audit-level=high` | 0 vulnerabilities |
| Backend ruff / mypy (strict) / bandit / dependency audit gate | pass / pass (84 files) / pass / pass (1 accepted finding, R-03) |
| Backend pytest | **151 passed** |
| E2E | not run: no runtime code changed |

### Findings during the day
* Today's amber accent is 3.5 ΔE from the amber warning (2.4 for protanopia): the "look here" colour and
  the "mistake" colour are nearly the same. Fixed by the direction; implemented on Day 10.
* Today's `font-feature-settings: "cv11", "ss01"` for Inter does nothing: the Fontsource subsets do not
  include those features.
* `api.github.com` is unreachable from this machine, so pull requests must be opened in the browser.

### Remaining / handed on
* **Day 05:** screen map and interaction spec, using the direction and drawing the Russian variants.
* **Day 10:** implement the tokens and make mark B (chosen on 2026-12-27, `DESIGN_DIRECTION.md` §14).
* **Day 27:** the pieces (LR-2).

---

## Day 03 — Product scope, flows and API contract

* **Date:** 2026-12-26
* **Status:** DONE
* **Previous day's commits:** Day 02 = `7b27aa4`, `fe0ba6a`, `5521312`. Days 01–02 were merged through
  PR #5 as `9597f12` after CI passed (backend, frontend, docker).
* **Commits:**
  * `day-03: docs: define product flows and API contracts`;
  * `day-03: test(api): keep the API contract in sync with the URL routes`.

### Objective
Turn the vision into implementable workflows:
* map every flow, with user stories, permissions, and loading, error and empty states;
* define the core API resource shapes;
* separate release-1 features from later enhancements;
* make sure that every external credential is optional.

### Tasks
- [x] Flows F-01…F-12, written from the code (routes, hooks, views, serializers, services), not from
  memory: sign-up, import, multi-game selection, library and history, analysis, replay, mistake
  investigation, coach, analytics, sharing, video export, settings.
- [x] A screen inventory (11 routes). Each screen has a purpose, a data source, an access rule, and
  loading, error and empty states.
- [x] A permissions matrix: anonymous, owner, another user, share-link holder.
- [x] R1 versus later (product labels, kept separate from the roadmap's engineering phases), plus a list
  of later enhancements.
- [x] External credentials: only the AI provider keys. They are optional (`AI_PROVIDER=none` is the
  default) and covered by an existing test. Email is not used.
- [x] API contract:
  * conventions, status codes, pagination and throttles;
  * an endpoint index of all 31 routes;
  * resource shapes;
  * an error catalogue of every code the backend can return;
  * known issues.
- [x] An initial acceptance checklist, with an owner day for every item.

### What changed
* `docs/product/USER_FLOWS.md` and `docs/api/API_CONTRACT.md` (new).
* `backend/tests/test_api_contract.py` (new). It checks:
  * every `/api/` route and its methods against the contract's endpoint index, in both directions;
  * every error code in the backend (`code=`, `error_body(`, `default_code`, the DRF mapping,
    `mark_failed(`) against the error catalogue.
* `IMPLEMENTATION_PLAN.md`: Day 03 marked DONE; the new findings added to the gap notes of Days 06, 07, 08
  and 25.
* `docs/RISK_REGISTER.md`: R-17.
* Links added from `README.md`, `ARCHITECTURE.md` and `CLAUDE.md`. `CLAUDE.md` gained a new rule: an API
  change updates the contract.

### How claims were verified
* **Routes and methods:** collected from Django's URL resolver, not from reading `urls.py`.
* **Unauthenticated responses:** observed with the test client.
  * DRF endpoints answer 403 `not_authenticated`; the video file view answers 401 (API-3).
  * A CSRF failure on login returns Django's HTML 403 page (API-4).
* **BF-2:** a throwaway test rendered a real MP4, deleted the game through the API, and listed the media
  folder.
  * The render rows were gone (0), but the MP4 file was still there.
  * The test was deleted afterwards and is not committed.
* **The contract test was checked against four deliberate mutations of the contract**, and each one made
  it fail: a missing route, wrong methods, a missing error code, an invented route. The document was then
  restored byte for byte.
* **A flaky case was found and fixed before commit.** In the full suite DRF had added `head` to the
  ViewSet's shared `actions` dict during earlier requests, so the result depended on test order. HEAD and
  OPTIONS are now ignored, since GET implies them.

### Checks run (results)
| Check | Result |
|---|---|
| Backend ruff / mypy (strict) / bandit / dependency audit gate | pass / pass (84 files) / pass / pass (1 accepted finding, R-03) |
| Backend pytest | **151 passed** (148 + 3 contract tests) |
| Frontend typecheck / lint / vitest | pass / pass / **52 passed** (no frontend code changed) |
| E2E | not run: no runtime code changed, and Docker's WSL integration was off on this date |

### Findings during the day
* **BF-2:** deleting a game orphans its MP4 files. This is a privacy and data-retention bug. Owner: Day 08,
  unless the owner asks for it sooner.
* **API-1 / R-17:** GET probes enqueue engine work outside the probe throttle. Owner: Day 25.
* **API-2…API-6:** pagination, 401 versus 403, CSRF HTML response, two `details` shapes, no API version.
  Owners: Days 06 and 07.

### Remaining / handed on
* **Day 04:** design direction. It includes the accent colour, Cyrillic font coverage and the piece set
  (R-02).

---

## Day 02 — Architecture, risk register and licensing gate

* **Date:** 2026-12-23
* **Status:** DONE
* **Previous day's commit:** Day 01 = `c20825f` (`day-01: chore: audit repository and record baseline`)
* **Commits:**
  * `day-02: build(ci): gate pip-audit with documented, self-expiring exceptions`;
  * `day-02: chore(legal): license ChessLens under MIT and ship third-party notices`;
  * `day-02: docs: define architecture and licensing decisions`.

### Objective
Decide the major boundaries before more code is written. That covers the architecture, queues, storage
and deployment, and the licence of every dependency. Flag GPL obligations, and settle the distribution
intent.

### Owner decisions used
* **Q1:** "It is basically a portfolio project, but i want it to be also as an open-source project. Add
  license too any license that needed". Result: MIT for ChessLens, plus a full third-party inventory.
* **Q2:** "Do what you think will best suit this project". Result: a scoped pip-audit exception that
  expires on its own, instead of a red CI or an ignore flag.

### Tasks
- [x] Architecture: Django monolith, React SPA, PostgreSQL, Redis/Celery.
  * Four queues (`analysis`, `default`, `ai`, `video`), with concurrency and reasons.
  * Engine-probe flow; storage abstraction decision (R-07); deployment assumptions; module dependency map.
  * D-1 drift fixed in `ARCHITECTURE.md`.
- [x] Licence review, with sources recorded in `docs/licensing.md`:
  * Stockfish; python-chess; FFmpeg build options (`-buildconf`: GPL-3.0 with libx264).
  * The chessboard and rules packages (react-chessboard, chess.js; chessground rejected).
  * Charting and animation (d3, motion), icons, fonts (copyrights read from the TTF name tables).
  * Pieces (Wikimedia Commons and Lichess provenance), Remotion terms, PostgreSQL, Redis 8, Cairo, and
    every backend runtime package.
- [x] GPL obligations flagged: distributed combinations with python-chess (LR-1), and publishing images
  (LR-3). Unresolved questions LR-1…LR-5 are marked for review, not guessed.
- [x] Distribution intent confirmed: a portfolio project, published as open source.
- [x] Deliverables:
  * `ARCHITECTURE.md`, `docs/RISK_REGISTER.md`;
  * ADR-0008 (roadmap "ADR-002");
  * a dated update to ADR-0001 (roadmap "ADR-001");
  * update notes in ADR-0003 (piece licence) and ADR-0007 (Docker now available).

### What changed
* **Licence files:**
  * `LICENSE` (MIT);
  * `license` fields in `backend/pyproject.toml` and `frontend/package.json` (plus the lockfile root);
  * `OFL.txt` now names all three fonts (the Fraunces and JetBrains Mono notices were missing; Inter's
    year was wrong);
  * `LICENSE.md` and `COPYING` (GPL-2.0) beside both copies of the cburnett pieces.
* **Browser notices:** a Vite plugin (`frontend/tooling/third-party-licenses.ts`, with tests) writes
  `dist/third-party-licenses.txt`. It walks the bundle's module graph and each package's runtime
  dependency closure, since react-chessboard inlines @dnd-kit. The build fails on any licence outside
  MIT, ISC, BSD-2/3, 0BSD, Apache-2.0 and OFL-1.1. When the closure walk briefly included build-only
  packages, it caught `lightningcss` (MPL-2.0), which showed the gate works.
* **CI:**
  * backend: `tools/pip_audit_gate.py` replaces bare pip-audit, and bandit now also scans `tools/`;
  * frontend: checks the notices file is produced;
  * docker: checks the image contains it.
* **Documentation:**
  * `docs/licensing.md`, `docs/RISK_REGISTER.md`, ADR-0008 and a short `CLAUDE.md`;
  * README "License" section;
  * `playwright.config.ts` no longer points at the missing `docs/testing.md`;
  * the video methodology's piece-licence line is corrected.

### Checks run (results)
| Check | Result |
|---|---|
| Backend ruff / mypy (strict) / makemigrations --check / bandit (`apps config tools`) | pass / pass (84 files) / pass / pass |
| Backend pytest (real PostgreSQL, Stockfish 17.1, FFmpeg) | **148 passed** (141 + 7 gate tests) |
| Dependency audit gate | pass: 1 accepted finding (R-03), no others |
| Frontend typecheck / lint / vitest / build / npm audit | pass / pass / **52 passed** / pass / 0 vulnerabilities |
| Notices file | 35 packages (MIT, ISC, BSD-2-Clause, 0BSD, OFL-1.1) plus the piece licence; entry chunk unchanged at 383.82 kB |
| Docker stack rebuilt | readiness OK; `/third-party-licenses.txt`, `/pieces/cburnett/LICENSE.md` and `COPYING` all return 200 |
| E2E journey against Docker | **1 passed** (22.7 s) |

### Findings during the day
* R-16: a job still *queued* when Redis restarts is never recovered. Found while checking the reaper for
  `ARCHITECTURE.md`; handed to Day 24.
* ADR-0003 claimed the pieces were "used under BSD", but our copies came through Lichess (GPL-2.0+).
  Corrected by ADR-0008, with LR-2 open.
* An agent's `npm ci --dry-run` emptied `frontend/node_modules` (npm 9.2 behaviour). It was restored with
  `npm ci` from the unchanged lockfile. Avoid `npm ci --dry-run` on this machine.

### Remaining / handed on
* Legal review: LR-1…LR-5 (`docs/licensing.md`).
* Day 03: product flows and the API contract.
* Later days own: R-02 (Days 04/27/44), R-04 (Days 18/26), R-07 (Day 47), R-08 (Day 25), R-13 (Day 12)
  and R-16 (Day 24).

---

## Day 01 — Repository and environment audit

* **Date:** 2026-12-23
* **Status:** DONE
* **Baseline commit:** `1750421` (main)
* **Commit:** `day-01: chore: audit repository and record baseline`

### Objective
Establish the real starting point before the roadmap is executed. Inspect the repository, the environment,
the services, the tests and the UI; run every baseline check without changing behaviour; record failures
with evidence.

### Tasks
- [x] Git state, history, remotes and branches; tracked versus ignored files (no secrets or user data tracked)
- [x] Tool versions: Python, uv, Node, npm, Docker, Compose, Stockfish (local, Docker, CI) and FFmpeg
- [x] Dependency manifests (`backend/pyproject.toml` plus `uv.lock`; `frontend/package.json` plus lockfile)
- [x] Backend and frontend structure mapped to the roadmap modules and entities; API surface listed
- [x] Docker Compose topology, Celery queues and concurrency, health checks
- [x] Claude instructions and MCP configuration in the repository
- [x] Baseline checks:
  * backend: ruff, ruff format, mypy, migrations, pytest, `check --deploy`, bandit, pip-audit;
  * frontend: typecheck, lint, vitest, build, npm audit;
  * the E2E journey against Docker.
- [x] UI capture of 10 screens × 3 widths, with horizontal-overflow measurement
- [x] Missing and duplicated code and configuration; documentation drift; gaps against the roadmap
- [x] Documents written:
  * `docs/audits/BASELINE_AUDIT.md` and `docs/audits/BASELINE_TEST_REPORT.md`;
  * `IMPLEMENTATION_PLAN.md` replaced by the 54-day roadmap plus a status table;
  * `DAY_LOG.md` and `CHANGELOG.md` created;
  * `PROJECT_STATE.md` updated.

### What changed
Documentation only. No application code, configuration, tests or dependencies were modified.

### Checks run (results)
| Check | Result |
|---|---|
| Backend: ruff check / mypy (strict) / makemigrations --check / bandit | pass / pass (82 files) / pass / pass |
| Backend pytest (real PostgreSQL, Stockfish 17.1, FFmpeg) | **141 passed** |
| Backend pip-audit | **FAIL**: Pillow 13.0.0, CVE-2026-137940, no fix released (BF-1) |
| Backend ruff format --check | 44 files would be reformatted (not enforced by CI) |
| Frontend typecheck / lint / vitest / build / npm audit | pass / pass / **47 passed** / pass / 0 vulnerabilities |
| E2E journey against the Docker stack (Stockfish 15.1) | **1 passed** (19.7 s) |
| Overflow at 768 px | **254 px on every signed-in page** (UI-1) |

### Screenshots
Thirty captures were taken with a throwaway Playwright script outside the repository. They were reviewed,
not committed, because they contain a throwaway account and would add binary weight. The overflow figures
and the observations are in the audit. Committed before/after evidence is a Day 49 deliverable.

### Findings (details in the audit)
* BF-1: the pip-audit failure (Pillow advisory, unreachable in ChessLens, no fix yet).
* UI-1, UI-1b and UI-2: tablet header overflow; 1–4 px mobile overflow; the board leaves the viewport
  when a key moment opens at 1440×900.
* D-1…D-5: `ARCHITECTURE.md` drift (paths; "256-bit" share tokens are really 144-bit); missing
  `docs/security.md`, `docs/testing.md` and `docs/licensing.md`; roadmap-to-existing file mapping.
* DUP-1…DUP-4: colour tokens duplicated between the frontend and the video renderer; piece SVGs in two
  places; logo drawn twice; local and Compose worker layouts differ.
* Gaps by day: licensing (02), visual direction (04/05), API versioning (06), password reset (07), library
  filters (16), task correlation IDs (24), per-user analysis cap (25), quality documents (49–51), missing
  documentation (53).

### Remaining / handed to Day 02
* Decisions needed from the owner: distribution intent (Q1), how to handle BF-1 (Q2), and the publishing
  policy for day commits (Q3). See the audit, §10.
* Day 02: `ARCHITECTURE.md` (fix D-1), `docs/RISK_REGISTER.md`, a licensing and distribution ADR, and
  architecture ADR mapping.
