# ADR-0014 — Database schema rules: checks, indexes, files and ownership

**Status:** accepted · 2026-12-30 (roadmap Day 08). The schema itself is described in
[`docs/database/SCHEMA.md`](../database/SCHEMA.md).

## Context
Day 08 asks for stable domain persistence: constraints, indexes, ownership rules, a migration strategy, model
tests and a schema diagram. The models already cover every entity the roadmap names (users, games, move
snapshots, analysis runs, position evaluations, variations, annotations, coach explanations, video renders
and share links). Reading them against the database turned up these gaps:

* **BF-2 (found on Day 03).** Deleting a game deleted its render rows by cascade but left the MP4 files in
  storage. Only `VideoService.delete` removed a file, and the retention purge works from rows, so it could
  never find those files. Deleting an account had the same gap. A render that finished at the moment its row
  was deleted could also leave a file behind: the worker checked that the row existed, then saved it, and
  a delete between the two raised an error and kept the file.
* **No value checks in the database.** Choices were validated by serializers only, but workers write status
  fields with `update()`. Evaluations are stored as three columns (centipawns, mate, winner) whose
  invariants lived only in the Python `Evaluation` class.
* **Repeated indexes.** 63 indexes on the application's tables. Nine were single-column foreign-key indexes
  already led by a composite index or unique key; others (`created_at` everywhere; `status`, `config_hash`
  and `fingerprint` with their text-pattern twins) served no query. The largest tables, written once per
  ply or per line in every analysis, paid for them on every insert.
* **Ownership copies with nothing checking them.** `VideoRender.owner` and `ShareLink.owner` copy the game's
  owner, and some rows point at two parents that must agree (a link's analysis and its game). No foreign
  key can express that.
* **No schema diagram, no test that migrations reverse, and no measurement of PGN storage.**

## Decision
1. **Files follow rows.** A `post_delete` receiver on `VideoRender` removes the stored file after the
   transaction commits. It covers the video's own delete and every cascade from its analysis, game or owner,
   and a rolled-back delete keeps the file. The worker completes a render with one conditional `UPDATE`; if
   no row is left, it removes the file it has just written. The hourly purge also removes MP4 files that
   no row refers to and that are more than a day old. These are files orphaned before this fix: the local
   database had one, from 2026-12-16.
2. **The database refuses impossible values.** There are check constraints for every status and enum column
   that workers or services write. The evaluation columns get the `Evaluation` invariants: exactly one of
   centipawns and mate, a winner only with mate, agreeing with its sign, and a stored winner for mate 0.
   `explanation_checked_has_content` allows "engine-checked" only on a finished explanation that has text.
   The checks are built from the Python enums (`apps.common.models.one_of`), so a new enum value without a
   migration fails `makemigrations --check` in CI.
3. **Index rules:** every foreign key leads an index, and no index starts with the same columns as another.
   Both are tested against the live database. Jobs that scan by status get partial indexes (running jobs by
   heartbeat; completed renders with a file by expiry) instead of whole-column status indexes. The net change
   is 63 → 45 indexes.
4. **Ownership copies stay, and are checked.** They keep the library, the link list and the per-user limits
   to one indexed query. Seven cross-table rules are written as queries in `apps/common/integrity.py`. The
   tests prove they hold and that each break is detected; `manage.py check_ownership` checks a live
   database. The rules are not database triggers: the services are the only writers, triggers would hide
   logic from the code, and an audit command is enough for release 1.
5. **Copied values are listed with their reason** (SCHEMA.md §7). There is no further normalisation:
   analyses stay self-contained snapshots, readable move by move without joins.
6. **The diagram is generated** from the models (`tools/schema_diagram.py`) into SCHEMA.md, and a test
   fails when it drifts.
7. **Migrations must reverse.** A test builds a throwaway database, applies every migration, unapplies them
   all and applies them again. Further rules (no edits to applied migrations, separate reversible data
   migrations, checking existing rows before adding a constraint, two-step renames) are in SCHEMA.md §9.
8. **PGN storage stays as it is.** PostgreSQL already compresses long text (TOAST): a near-limit import
   is stored at 31% of its size, and a game keeps its mainline PGN, with clocks in a numeric column. A
   test holds both. No other compression method, and no PGN outside the database.

## Consequences
* A queued or running explanation has no text and is never engine-checked. The first run of the new check
  found that re-queuing an explanation kept the previous text and flag. The service now clears them, and
  the API contract says so.
* Migrations `games.0003`, `chess_analysis.0004`, `ai_coach.0002`, `video_rendering.0002` and
  `sharing.0002` drop and add indexes and validate the new checks against existing rows. On the local
  database with real analyses, no row broke a check.
* A model change must also regenerate the diagram (`uv run python tools/schema_diagram.py --write`), or
  the test suite fails.
* `video_rendering` now has an `AppConfig` (`apps.py`) to connect its receiver. Its app label is unchanged.
* The shared engine cache (`PositionEvaluation`) still never expires (R-21, Day 25).
