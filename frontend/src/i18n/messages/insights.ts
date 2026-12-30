/**
 * Player insights. The category texts and the evidence and trend sentences mirror what
 * backend/apps/analytics/report.py writes; the client builds them from the report's numbers so they follow
 * the interface language. The server's English stays the fallback for a category the client does not know.
 */
export const en = {
  "insights.title": "Insights",
  "insights.lead": "How you play across your analysed games, from Stockfish data only.",
  "insights.side": "Your side",
  "insights.bothSides": "Both sides",
  "insights.games": "Games",
  "insights.lastN": "Last {n}",
  "insights.all": "All",
  "insights.noMatch": "No games match these filters",
  "insights.empty": "No analysed games yet",
  "insights.addNames": "Add your player names",
  "insights.importGames": "Import games",
  "insights.waitingSide": {
    one: "{count} analysed game is waiting for your side to be known. Add the names you play under in Settings, or choose your side on each game page.",
    other:
      "{count} analysed games are waiting for your side to be known. Add the names you play under in Settings, or choose your side on each game page.",
  },
  "insights.emptyBody":
    "Insights are built from your analysed games. Import a few games, analyse them, and they will show up here.",

  "insights.basedOn": {
    one: "Based on <b>{count}</b> analysed game ({moves} of your moves, forced moves left out). Only your side of each game counts.",
    other:
      "Based on <b>{count}</b> analysed games ({moves} of your moves, forced moves left out). Only your side of each game counts.",
  },
  "insights.fewGames":
    "With fewer than {min} games everything below is an <b>observation</b>: one game is not enough to tell a habit from a one-off.",
  "insights.sideUnknown": {
    one: "{count} analysed game is not included because your side is unknown. Add the names you play under in <link>Settings</link>, or choose your side on the game page.",
    other:
      "{count} analysed games are not included because your side is unknown. Add the names you play under in <link>Settings</link>, or choose your side on the game page.",
  },
  "insights.notAnalysed": {
    one: "{count} game has not been analysed yet.",
    other: "{count} games have not been analysed yet.",
  },

  "insights.method.title": "How these numbers are computed",
  "insights.method.data":
    "Only Stockfish data from the latest completed analysis of each game, and only your moves. Nothing is estimated.",
  "insights.method.accuracy":
    "Accuracy per game is the mean per-move accuracy (the same number the game page shows); the average is over games.",
  "insights.method.pattern":
    "A category becomes a <b>pattern</b> only with at least {min} games, occurrences in at least 3 different games, and a 95 % Wilson interval for the share of affected games whose lower bound is 20 % or more. Everything else is an <b>observation</b>.",
  "insights.method.trend":
    "A <b>trend</b> needs at least {min} games and a least-squares slope whose 95 % confidence interval excludes zero.",
  "insights.method.rates":
    "Rates are per 100 non-forced moves. Intervals show how uncertain a rate is with this many moves.",
  "insights.method.scope":
    "Patterns describe your analysed games, not your strength in general; more games make them more reliable.",

  "insights.avgAccuracy": "Average accuracy",
  "insights.range": "Range {min}–{max}",
  "insights.results": "Results",
  "insights.resultsDetail": "Wins–draws–losses",
  "insights.unfinished": "{n} unfinished",
  "insights.serious": "Mistakes + blunders",
  "insights.per100": "per 100 of your moves",
  "insights.errorsTotal": "Errors in total",
  "insights.errorsByType": "Errors by type",
  "insights.focus": "Where to focus",
  "insights.focusLead":
    "Ranked by how consistently each issue appears across your games. Each suggestion links to the moves behind it.",
  "insights.nothingToFocus": "No mistakes or blunders in the analysed games, so there is nothing to prioritise yet.",
  "insights.timeline": "Accuracy over time",
  "insights.phases": "Mistakes by phase",
  "insights.phasesLead": "Mistakes and blunders per 100 of your moves in each phase. The thin line is the 95 % range.",
  "insights.categories": "Mistake categories",
  "insights.categoriesLead": "What kind of errors you make. One move can fall into more than one category.",
  "insights.openings": "Openings",
  "insights.openingsLead":
    "Your most frequent openings in the analysed games. A handful of games per opening says little on its own.",
  "insights.col.opening": "Opening",
  "insights.col.side": "Side",
  "insights.col.games": "Games",
  "insights.col.wdl": "W–D–L",
  "insights.col.openingAccuracy": "Opening accuracy",
  "insights.col.openingMistakes": "Opening mistakes",

  "insights.examples": "Examples from your games",
  "insights.occurrences": {
    one: "{count} time · {rate} per 100 moves",
    other: "{count} times · {rate} per 100 moves",
  },
  "insights.moves": { one: "{count} move", other: "{count} moves" },
  "insights.inGames": { one: "in {count} game", other: "in {count} games" },
  "insights.clock.none": {
    one: "Your {count} timed move was not played with a low clock.",
    other: "None of your {count} timed moves was played with a low clock.",
  },
  "insights.clock.compare": "With a low clock: {low} per 100 moves ({lowMoves}); otherwise {rest} ({restMoves}).",
  "insights.clock.worse": "Clearly worse with little time.",
  "insights.clock.same": "No clear difference yet.",
  "insights.whatCounts": "What counts",
  "insights.whyNot": "Why not",
  "insights.noMovesYet": "no moves yet",
  "insights.per100Moves": "per 100 moves",
  "insights.phaseAccuracy": "accuracy {value}",
  "insights.range95": "95 % range {low}–{high}",

  "evidence.pattern": "Pattern",
  "evidence.pattern.hint": "Recurs across enough different games that chance alone is an unlikely explanation.",
  "evidence.observation": "Observation",
  "evidence.observation.hint": "Happened in your analysed games, but there is not enough evidence to call it a habit.",
  "evidence.none": "Not seen",
  "evidence.none.hint": "Did not occur in the analysed games.",
  "evidence.not_measured": "Not measured",
  "evidence.not_measured.hint": "ChessLens cannot measure this reliably yet.",

  "outcome.win": "Win",
  "outcome.draw": "Draw",
  "outcome.loss": "Loss",
  "outcome.unfinished": "Unfinished",

  "timeline.avg": "avg {value}",
  "timeline.trend": "trend",
  "timeline.imported": "Imported {date}",
  "timeline.accuracy": "Accuracy {value} · {errors}",
  "timeline.seriousErrors": { one: "{count} serious error", other: "{count} serious errors" },
  "timeline.caption": "Accuracy of each analysed game in chronological order. The same data is in the table below.",
  "timeline.table": "Show games as a table",
  "timeline.col.date": "Date",
  "timeline.col.game": "Game",
  "timeline.col.result": "Result",
  "timeline.col.accuracy": "Accuracy",

  "insight.seen": { one: "{k} of {count} game", other: "{k} of {count} games" },
  "insight.summary.unmeasurable": "No analysed game gave a chance to measure this yet.",
  "insight.summary.none": { one: "Not seen in {count} analysed game.", other: "Not seen in {count} analysed games." },
  "insight.summary.pattern": "Seen in {seen}: recurring across games (95 % interval: {low}–{high} % of games).",
  "insight.summary.tooFew":
    "Seen in {seen}. That is too few games to tell a habit from a one-off; at least {min} are needed.",
  "insight.summary.notFrequent": "Seen in {seen}. Not frequent enough across games to call it a pattern yet.",
  "insight.trend.insufficient": "A trend needs at least {min} analysed games; you have {games}.",
  "insight.trend.improving":
    "Game accuracy is improving by about {slope} points per game (95 % interval {low} to {high}).",
  "insight.trend.declining":
    "Game accuracy is declining by about {slope} points per game (95 % interval {low} to {high}).",
  "insight.trend.none":
    "No clear trend: the change per game ({slope} points) is within the noise (95 % interval {low} to {high}).",

  "insight.tactics_allowed.label": "Walking into tactics",
  "insight.tactics_allowed.definition":
    "A mistake or blunder after which the engine's reply line contains a fork, double attack, pin, skewer, discovered attack or back-rank pattern against you.",
  "insight.tactics_allowed.advice":
    "Before each move, list your opponent's forcing replies (checks, captures, threats). Practise puzzles with forks, pins and skewers, including from the defending side.",
  "insight.missed_tactics.label": "Missed tactical chances",
  "insight.missed_tactics.definition":
    "The engine flagged a missed mate or a missed opportunity, or you made a mistake while the best line contained a tactic or a confirmed material win.",
  "insight.missed_tactics.advice":
    "When the opponent's last move changed the position, look for your own checks, captures and threats first. Regular tactics puzzles train exactly this skill.",
  "insight.material_blunders.label": "Material blunders",
  "insight.material_blunders.definition":
    "A mistake or blunder that left a piece hanging or lost material in the engine's line.",
  "insight.material_blunders.advice":
    "Before releasing a move, check which of your pieces it leaves undefended and what the opponent can capture next.",
  "insight.king_safety.label": "King safety",
  "insight.king_safety.definition":
    "A move that allowed a forced mate, or a mistake or blunder that exposed your king or allowed a back-rank pattern.",
  "insight.king_safety.advice":
    "Watch the squares around your king: avoid loosening pawn moves in front of it and check for back-rank and mating patterns before going on the attack.",
  "insight.opening_errors.label": "Opening mistakes",
  "insight.opening_errors.definition": "Mistakes and blunders made in the opening phase.",
  "insight.opening_errors.advice":
    "Replay the opening positions where you went wrong and learn the plans behind the openings you play most, not only the move order.",
  "insight.endgame_errors.label": "Endgame mistakes",
  "insight.endgame_errors.definition": "Mistakes and blunders made in the endgame phase.",
  "insight.endgame_errors.advice":
    "Study core endgame technique (king activity, passed pawns, rook endings) and replay the endgames in which you lost value.",
  "insight.time_trouble.label": "Mistakes with little time left",
  "insight.time_trouble.definition":
    "Mistakes and blunders made with at most max(10 s, 10 % of the starting time) on your clock. Only games with clock data count.",
  "insight.time_trouble.advice":
    "Keep a time reserve: play routine moves faster so you still have time when the position becomes critical.",
  "insight.piece_coordination.label": "Piece coordination",
  "insight.piece_coordination.definition":
    "ChessLens has no reliable detector for piece coordination yet, so it does not report on it rather than guess.",
} as const;
