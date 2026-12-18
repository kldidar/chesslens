# Player analytics methodology (Insights)

The Insights page summarises how a user plays across their analysed games. It follows three rules:

* **It never invents statistics.** Every number on the page is a count, a mean or an interval over stored
  Stockfish analysis data.
* **A single game is never a habit.** One game can only produce observations.
* **Observations and statistically supported findings are labelled differently.**

Code: `backend/apps/analytics/` (`stats.py`, `report.py`, `services.py`); UI: `frontend/src/pages/InsightsPage.tsx`.
API: `GET /api/analytics/report/?color=white|black&last=10|25|50|all`. Each user sees only their own games.

## Which data is used

* **Games:** the user's games with a **completed** analysis. When a game has several analyses, only the
  most recent completed one counts.
* **Moves:** only the **user's side** (`Game.user_color`). The side is set in one of these ways:
  - automatically at import, when a player name matches one of the user's *player names* (Settings);
  - automatically for games whose side is still unknown, when those names change. A side chosen by hand is
    never overwritten.
  - by hand on the game page ("You played White / Black / Neither").
* **Excluded games:** games with an unknown side, and games that have not been analysed, are left out.
  The page always says how many were left out and why.
* **Forced moves:** moves that were the only legal option involve no decision. They are left out of every
  rate, but count towards game accuracy so that it matches the game page.
* **Chronology:** the PGN date when it is complete; otherwise the import date, which the timeline marks as
  "Imported".

## Numbers

| Number | Definition |
|---|---|
| Game accuracy | Mean per-move accuracy of the user's side, the same value the game page shows (see `chess-evaluation-methodology.md`). |
| Average accuracy | Mean of the game accuracies (each game weighs the same), with the min–max range. |
| Errors per 100 moves | Count ÷ non-forced moves × 100. |
| Phase rates | Mistakes + blunders per 100 moves within each phase. The 95 % range is a Wilson score interval over moves. It shows sampling uncertainty only, because moves within a game are not independent. |
| Results | Win, draw or loss from the user's side. Games without a result count as "unfinished". |

## Mistake categories

Categories are built from stored classifications, engine flags and tactical annotations (`TacticalAnnotation`,
see `chess-evaluation-methodology.md`). "Serious" means *mistake* or *blunder*.

| Category | A move counts when |
|---|---|
| Walking into tactics | It is serious and the engine's reply line contains a fork, double attack, pin, skewer, discovered attack or back-rank pattern. |
| Missed tactical chances | The engine flagged `missed_mate` or `missed_opportunity`, or the move is serious and the best line contained a tactic or a confirmed material win. |
| Material blunders | It is serious and the reply line confirms a material loss, or a piece was left hanging. |
| King safety | It allowed a forced mate, or it is serious and it exposed the king or allowed a back-rank or mating pattern. |
| Opening mistakes / Endgame mistakes | It is serious and was played in that phase. Only games that reached the phase count. |
| Mistakes with little time left | It is serious and was played with at most max(10 s, 10 % of the starting time) on the clock. Only games with `[%clk]` data count; the starting time is approximated by the largest clock reading. The card also compares the error rate with and without a low clock and calls it "clearly worse" only when the two 95 % intervals do not overlap. |
| Piece coordination | **Not measured.** There is no reliable detector, so the page says so instead of guessing. |

One move can fall into several categories.

## Observation vs pattern vs trend

**Pattern.** A category is called a *pattern* only when all three conditions hold:

1. at least **5** games could have shown it (`PATTERN_MIN_GAMES`);
2. it occurred in at least **3 different** games (`PATTERN_MIN_OCCURRENCE_GAMES`);
3. the lower bound of the 95 % Wilson interval for the share of affected games is at least **20 %**
   (`PATTERN_MIN_SHARE_LOW`).

Counting *games* rather than moves stops one bad game from producing a "pattern". The lower bound keeps a
rare event from counting as a habit just because the user has played many games. Anything that occurred but
fails these tests is an **observation**. The page explains why: too few games, or not frequent enough.

**Trend.** *Improving* or *declining* requires at least **8** games (`TREND_MIN_GAMES`). It also requires the
95 % confidence interval of the least-squares slope of game accuracy over game order to exclude zero
(Student's t, n − 2 degrees of freedom). Otherwise the page reports "no clear trend" or "not enough games",
and the chart shows only the average line.

These are **descriptive statistics about the analysed games**. They are not a model of the player's strength,
and there is no comparison with other players: ChessLens has no population data and does not invent any.

## Training priorities

The page suggests up to three priorities, ranked as follows:

1. patterns before observations;
2. then by the number of distinct affected games;
3. then by the share of affected games;
4. then by the number of occurrences.

Ranking by distinct games stops "1 of 2 games" from outranking "3 of 7 games". Each priority shows its
evidence level and a fixed piece of advice for its category, and links to up to three example moves from the
user's games (`/games/<id>?ply=<n>`). The advice texts are fixed and contain no AI-generated claims.

## Limitations

* The categories rely on heuristic motif detection, whose limits are listed in
  `chess-evaluation-methodology.md`. A miss there is a miss here.
* The phase is classified heuristically by material on the board and move number.
* Clock analysis needs `[%clk]` comments. Games without them are never guessed at.
* With a small number of games most findings will be observations. This is intended.
