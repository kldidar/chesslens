# ADR-0019 — Bounded PGN parsing: games split first, side lines skipped, coded issues

**Status:** accepted · 2026-12-31 (roadmap Day 13). It applies to `apps/games/pgn.py`, which every import
goes through. It extends [ADR-0009](0009-interface-languages.md) and
[ADR-0017](0017-application-shell-and-navigation.md) to the parser's messages and closes the parser part of
I18N-1.

## Context
Day 13 asks for a PGN parser that reads headers, moves, comments and results, supports several games per
file, refuses other variants explicitly, validates malformed and incomplete input, and has file-size and ply
limits. Valid, incomplete, malformed and multi-game PGNs must produce predictable structured outcomes, and
the parser must not be able to execute uploaded content.

A parser existed (python-chess underneath, legal-move replay, game and ply limits, 14 tests). Probing it with
malformed and oversized input showed where it fell short:

* **Silent loss and merging.** A comment that was never closed swallowed every following game, and the game
  holding it was reported valid. A game that started without a blank line was appended to the previous one
  (`1. e4 e5 2. d4 d5`: legal, and wrong). A blank line between moves split one game in two, and a tag line
  python-chess could not read was dropped without a word.
* **Wrong verdicts.** An illegal move inside a side line made the whole game invalid, although side lines are
  never imported. An unknown variant (`Bughouse`) was reported as an unreadable FEN.
* **Unbounded work.** The ply limit was checked after python-chess had read the whole game. A 1 MB upload
  kept a web worker busy for 2.7 s (one legal 250,000-ply game), 1.7 s (side lines), 26 s (lines of `{;}`)
  or **130 s** (comments after one move): python-chess re-filters a move's comment list every time it adds
  one, so many comments cost quadratic time. The preview parses the text and the commit parses it again.
* **Messages, not outcomes.** An issue was a severity and an English sentence, with a raw exception text in
  one case. The interface could not translate it or tell two problems apart except by their wording.
* Comments, annotation symbols (`!`, `?!`, `$14`) and the result written after the moves were discarded.

## Decision
1. **Split the text into games before python-chess reads it.** `split_games` follows `{…}` and `;` comments
   line by line. A game ends where the next one's tags begin (with or without a blank line), at a blank line
   after a result, or, for a game with tags and no moves, at a blank line before new tags. Blank lines among
   the moves are dropped, and moves written on a tag line are moved to the moves. A complete tag line inside
   a comment ends that comment and its game; the game gets `unclosed_comment`, an error, because what the
   comment swallowed cannot be known. Each game is then read on its own, so no game can affect another; a
   test parses every fixture game alone and inside its file and compares the outcomes.
2. **Bound python-chess.** A visitor (`_GameReader`) returns SKIP for every side line, so side lines cost
   only their tokens, and for every move past `max_plies` (`ANALYSIS_MAX_PLIES`, 600), so a long game costs
   what 600 moves cost. It keeps at most `MAX_COMMENTS` (2,000) comments per game. A game keeps at most 60
   tags of up to 200 characters each, and comments of up to 1,000 characters; each limit that cuts something adds a warning.
   Every 1 MB worst case measured parses in at most 0.2 s (table in `DAY_LOG.md`, Day 13). The upload limit
   (1 MB) and the game limit (50) stay where they were, in the import service.
3. **Report outcomes, not sentences.** Every issue is `{code, severity, message, ply, params}`. The codes are
   a closed list (`ISSUE_CODES`, API contract §3.3), the parameters hold the values the message quotes, and
   the message is rendered with `gettext` in the request's language. An error makes the game impossible to
   import; a warning does not. Exception texts never reach a message. A test requires every code to be
   produced by a fixture or a generated case, so the list holds no dead entries.
4. **Keep people's words, not other programs' numbers.** Comments are kept per move and for the game, with
   `[%…]` commands removed, whitespace collapsed and invisible characters (bidirectional overrides,
   zero-width spaces, control characters) dropped. Annotation symbols are kept as NAG numbers. Clocks are
   read as before. `[%eval]` values from other engines are **not** imported: ChessLens shows only results
   its own engine produced. Storing comments and symbols is Day 14's persistence work.
5. **Check results against the moves.** Warnings, not errors, because the moves are still sound: a Result
   tag that is not a chess result, no result, moves that do not end with a result marker while the tag has
   one (the file may be cut short), a tag that contradicts the marker (the tag is used), and a final
   position that contradicts the result (checkmate, or a draw by the rules such as stalemate). The position
   checks run only when every move was read.
6. **Prove that content stays data.** The parser module imports only the standard library, python-chess and
   Django's translation functions, and calls nothing that runs code; a test reads its syntax tree. A second
   test parses every fixture, including one whose tags and comments imitate shell, Python, SQL, template and
   HTML injection, while an audit hook (PEP 578) watches for `exec`, `compile`, `import`, `open`, process,
   socket and file events, and requires none.
7. **Fixtures with expected outcomes.** `backend/tests/fixtures/pgn/` holds seven files (37 games; nine files and 55 games since Day 17): annotated,
   several games, incomplete, malformed, other variants, contradictory results and hostile content. Every
   game's outcome (validity, plies, result, final position, issues with their plies and parameters) was
   worked out by hand and is written in `tests/test_pgn_fixtures.py`. The games are public domain (Morphy's
   Opera Game, Loyd's stalemate, the fool's and scholar's mates) or written for the tests.

8. **Nothing is skipped (2027-01-02, Day 17).** python-chess searches the moves for what looks like a move and passes
   over the rest without an error. `Кf3` and `Sf3`, a knight in Russian and German letters, `♘f3` and `nf3` were read as
   the pawn move `f3`, and the resulting game, legal and wrong, was saved as valid. The parser now looks at the main
   line's words itself: one that holds a letter or a chess figurine python-chess did not read as part of a move stops
   the game with `invalid_notation`. Three things are let through: `e.p.`, words after the result, and a move cut off at
   the very end of the text, which `missing_termination` already reports.

## Rejected alternatives
* **Reading other languages' piece letters.** The same letter can mean different pieces: `R` is a rook in
  English and a king in French. It needs a choice of
  language by the person importing, and is a feature to decide on, not a guess for the parser to make.
* **A PGN grammar of our own.** python-chess is the rules authority and reads SAN correctly; the problems were
  in how games were delimited and how much work was allowed, which a splitter and a visitor fix.
* **Rejecting a file with any malformed game.** A 40-game export with one broken game would lose 39 good
  ones; each game gets its own outcome instead.
* **Importing the moves read before an unclosed comment, with a warning.** The comment may hide any number of
  moves; importing a shortened game that looks complete is the silent loss this decision removes.
* **Timing limits** (stopping the parse after N seconds). Counting moves and comments bounds the work the
  same way on every machine and keeps outcomes deterministic.
* **Translating issues in the browser from their codes.** Server messages already follow `Accept-Language`
  (ADR-0017); doing the same here keeps one way. The codes and parameters are there for a client that wants
  its own wording.

## Consequences
* The preview's `issues` gain `code` and `params` (API contract §3.3; the frontend type follows). The commit's
  `invalid_selection` details are translated.
* Some files read differently, deliberately: games that were merged or swallowed now appear on their own;
  games whose only fault was an illegal side line become importable; a game with an unclosed comment becomes
  an error.
* The commit parses the stored text again and selects games by number. A preview made before this change
  and committed after it can therefore number a file's games differently, if the old parser had joined or
  swallowed some. Previews expire after 24 hours, so this lasts one day after a deployment; the commit
  still refuses an invalid game.
* Tests reset the active language before and after each test (`conftest.py`). Django's `LocaleMiddleware`
  leaves a request's language active in the test's thread, so a test that sent `Accept-Language: ru` turned
  later tests' messages Russian.
* Since Day 17 a game with loose words among its moves ("Black resigns") is refused, where they used to be dropped.
  PGN puts such words in braces, and the message names the word. Games imported before then are not checked again: the
  uploaded text is not kept, so a game misread earlier cannot be told from a real one.
* `split_games` assumes that a line holding only complete tags, inside a comment, is the start of a new
  game. A comment that quotes PGN tags on lines of their own would be cut there; no real export does that.
* The python-chess behaviour this relies on (visitor hooks, SKIP, how comments are stored) is covered by the
  fixture tests, so a python-chess upgrade that changes it fails them.
