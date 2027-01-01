# ADR-0021 — Game library: filters over partly known dates, and a name of the owner's own

**Status:** accepted · 2027-01-02 (roadmap Day 16). It applies to `apps/games` and the library screen, and builds on
[ADR-0012](0012-api-conventions-for-release-1.md) (pagination) and
[ADR-0020](0020-game-persistence-and-duplicates.md) (the form of tags, and duplicates).

## Context
Day 16 asks for search and filters by player, date and result, and for rules on renaming and deleting. Two points
were not obvious.

* **Dates are often partly known.** PGN writes `1858.??.??`. `played_on` is set only for a complete date, so a filter
  on it would silently hide most historical games.
* **A game has no name of its own.** It is known by its players, which come from the PGN and are part of the
  fingerprint that recognises the game when it is imported again.

## Decision
1. **A partly known date matches when some day it can stand for is in the range.** `1858.??.??` is found by
   June 1858. A game without a date never matches a date filter, and an empty result says so. The comparison is on
   the text column, with `??` read as `00` for the earliest day and `99` for the latest; `game_date_valid` guarantees
   the form.
2. **Renaming gives the game a `title`** of up to 120 characters, next to the players. The tags, the PGN and the
   fingerprint do not change, so the same file imported again is still recognised. The title is the owner's note: the
   share payload is an allow-list and does not include it.
3. **Deleting** is confirmed in a dialog that names what goes with the game. There is no undo and no bin.
4. **The filters are in the address** (`q`, `result`, `from`, `to`, `page`), so Back from a game returns to the same
   list. An invalid filter is a 400 that names the field, not an empty list.

## Consequences
* The date comparison uses no index of its own. It runs on one owner's games, which
  `game_owner_created_idx` already selects.
* Editing wrong tags, such as a misspelt player, is still not possible. It would change what makes two games the
  same, and needs its own decision.
* Filters by colour and time control, and sorting, are left for after release 1.
