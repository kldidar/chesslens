# ADR-0020 — Game persistence: one form for tags, one copy of each game, notes kept

**Status:** accepted · 2026-12-31 (roadmap Day 14). It applies to `apps/games` (`normalise.py`, `pgn.py`,
`services.py`, the models and migrations `0004`–`0006`). It builds on
[ADR-0014](0014-database-schema-rules.md) (schema rules) and [ADR-0019](0019-bounded-pgn-parsing.md) (the
parser).

## Context
Day 14 asks for imported games to be saved and reopened: an import endpoint, a paste endpoint, a preview of
a multi-game file with a choice of games, normalised headers, stored and reconstructable moves, a strategy
for duplicates, and ownership checks. A file with several games must not lose any of them silently.

The endpoints existed. `POST /api/imports/preview/` takes a multipart `file` or JSON `{pgn}`, so one route
serves both the upload and the paste; the commit stored the selected games, refused the whole selection
when one index was invalid, and returned the first game again when an index was committed twice. Ownership
was enforced (`owned_or_404`, owner-scoped querysets). Reading the code and its data showed what was missing:

* **No duplicate detection.** Importing the same file again, or the same game from another file, created a
  second copy, with its own analyses and share links.
* **Tags in several forms.** The library columns were filled by small helpers that disagreed: `date` came
  from `Date` only, while `played_on` also used `UTCDate`; `2024-03-05` was stored as written and never
  became a calendar date; `ECO` was cut to three characters, so `c41` and `Z99` were stored as codes;
  the helper knew four spellings of "unknown" (`?`, `??`, `-`, `????.??.??`), so `???` was stored as a
  name and `????-??-??` as a date.
* **Notes lost.** The parser has kept comments and NAGs since Day 13, but the save dropped them; `pgn` was the
  bare mainline.
* **A copy that could disagree.** `Game.pgn` was the parser's text and the `GameMove` rows were written
  separately, so nothing guaranteed that they held the same game. PostgreSQL's `jsonb` also reorders keys, so
  `Game.headers` does not remember the order in which the tags were written.

## Decision
1. **One function decides what a tag means: `normalise.game_tags`.** It is used by the preview, the save and
   the data migration, so a preview shows exactly the values that will be stored.
   * Spaces are collapsed, and every way of writing "unknown" (`?`, `??`, `-`, `????.??.??`, empty) becomes
     `""`.
   * `date` is `YYYY.MM.DD` with `??` for an unknown month or day, or `""` without a year. Dashes and
     slashes are read; an impossible month makes the month and day `??`, an impossible day (31 April,
     30 February) makes the day `??`. `UTCDate` is used when `Date` gives nothing. `played_on` is set only
     for a complete date that exists.
   * `eco` is `A00`–`E99` after upper-casing, or `""`. Ratings are 1–3999. The result is one of the four
     PGN results or `*`.
   * Text is cut to its column's width. `Game.headers` keeps every tag exactly as written.
   * The database refuses an ECO or a date in another form (`game_eco_valid`, `game_date_valid`).
2. **A fingerprint identifies a game: `normalise.game_fingerprint`.** It is the SHA-256 of a canonical JSON
   object holding a recipe version, the starting FEN, the moves in UCI, and the identifying tags: `white`,
   `black`, `event` and `site` compared without case, `round`, `date` and `result`. Comments, clocks,
   ratings, the opening name and the other tags are left out, as is `+`/`#` (the moves are UCI): the same
   game exported by two sites, with or without clocks and comments, is the same game. Two games with the
   same moves but another date, round, event or player are different games, as a repeated opening trap
   should be.
3. **A user has each game once.** `uniq_game_owner_fingerprint (owner, fingerprint)` makes it a database
   rule. The commit looks the fingerprint up before inserting, and inserts inside a savepoint; if a
   concurrent commit inserted the same game first, the `IntegrityError` is caught and the existing game is
   returned. The commit returns one result per index, `{index, game_id, created}`, and `games` lists each
   game once. The preview marks each valid game the user already has with `in_library` (its id), and the
   import page leaves those games unselected and links to the saved copy. Only the owner's games are ever
   compared, so the preview reveals nothing about other users' libraries.
4. **Notes are stored with the moves.** `GameMove.comment` (≤ 1000 characters, `""` when none) and
   `GameMove.nags` (a JSON list of numbers), and `Game.intro_comment` for the comment before the first
   move. They are the owner's notes: the API returns them to the owner, and the public share payload, an
   allow-list, does not include them.
5. **The PGN is written from what is stored: `pgn.export_pgn`.** It writes the tags (the Seven Tag Roster in
   its order, then the other tags by name), the mainline with comments and NAGs, and the result. Clock
   commands are left out because the clocks are in `GameMove.clock_seconds`. The parser produces `pgn` with
   the same function, so `Game.pgn == export_pgn(game's tags and rows)` holds for every game, and a test
   reads `pgn` back and compares it with the rows.
6. **Existing games move to the new form in three migrations.** `0004` adds the columns. `0005` (data) runs
   `game_tags` over every stored game's headers, computes the fingerprints, and rewrites `pgn` from the rows
   (with no comments, since older games did not keep them). Where one owner already has the same game twice,
   the oldest keeps the fingerprint and the later ones keep NULL: nothing is deleted, and the user can still
   delete a copy. `0006` adds the unique constraint and the checks. Reversing `0005` clears the
   fingerprints.

## Rejected alternatives
* **One endpoint for uploads and one for pasted text.** The existing route already accepts both and answers
  the same way; two routes would duplicate the preview logic and the error handling.
* **Refusing a duplicate with an error.** Re-importing a file the user already imported is ordinary (a
  monthly export from a chess site overlaps the previous one). Returning the saved game lets the other games
  of the file go through.
* **Comparing only the moves.** Short games and opening traps repeat move for move between different
  players and dates; they would be merged.
* **Comparing every tag.** Two exports of one game differ in clocks, ratings, annotator and site-specific
  tags; they would not be recognised.
* **Comparing other users' libraries.** A global fingerprint would let one user learn whether another has a
  game, and would make one user's game depend on another's.
* **An `ArrayField` for NAGs.** It needs `django.contrib.postgres` in `INSTALLED_APPS` (system check
  `postgres.E005`), and an empty `jsonb` list takes less room than an empty array (5 against 13 bytes,
  measured).
* **Storing `""` for an unknown player instead of "White"/"Black".** Stored names are read by about fifteen
  places (the library, the workspace, sharing, video titles and frames); the change belongs with the
  interface's translation of those words (finding F-14-4, I18N-1).

## Consequences
* The commit response gains `results`; `games` lists each game once. The preview's games gain `in_library`;
  game details gain `intro_comment`, and moves `comment` and `nags`; `pgn` now includes comments and NAGs
  (API contract §3.3). The frontend types follow, and the import page shows the "In your library" badge and
  reports, after a commit of several games, how many were added and how many were already there.
* Tests that imported the same game twice to get two games now give the second copy another round
  (`pgn_fixtures.in_round`).
* Changing the fingerprint's recipe changes every fingerprint. It requires raising `FINGERPRINT_VERSION`
  and a data migration that recomputes the stored values, in the same change.
* A game edited outside the import (none can be today) would need its fingerprint and `pgn` recomputed;
  both come from functions that take only stored values, so that is one call each.
* Comments are stored and returned, but the workspace does not show them yet.
