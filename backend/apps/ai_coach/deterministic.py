"""Engine-grounded explanations without an LLM.

Every sentence is assembled from facts in :class:`MoveContext` (Stockfish evaluations and lines,
python-chess material counts and the tactical annotations). It is used when no AI provider is
configured, when the provider fails, and when an AI draft keeps failing validation.
"""

from __future__ import annotations

from dataclasses import dataclass

import chess

from apps.chess_analysis.domain.evaluation import Evaluation
from apps.chess_analysis.domain.material import material_balance

from .context import EngineLineInfo, MoveContext
from .schemas import CitedLine, CoachDraft, CoachExplanationContent, Difficulty, Level

TEMPLATE_VERSION = "engine-v1"  # bump when the wording below changes, so stored texts are rebuilt
LINE_PLIES: dict[str, int] = {"beginner": 4, "intermediate": 6, "advanced": 10}

# Lessons keyed by motif, written per explanation level.
LESSONS: dict[str, dict[str, str]] = {
    "mate": {
        "beginner": "Before every move, look at your opponent's checks first. If a check could lead to mate, "
        "deal with it before anything else.",
        "intermediate": "Run a quick safety check on every move: list your opponent's checks, captures and "
        "threats against your king before committing.",
        "advanced": "When the king's cover is thin, calculate the opponent's forcing sequences to the end — "
        "checks first, then captures — before spending a tempo elsewhere.",
    },
    "missed_mate": {
        "beginner": "When the enemy king looks exposed, try every check you have. Sometimes one of them is mate.",
        "intermediate": "Start your thinking with your own forcing moves: checks, captures and threats. "
        "A forced win often hides behind a check that looks like it does nothing.",
        "advanced": "In sharp positions, calculate every forcing continuation before choosing a quiet move — "
        "the engine found a forced mate that a candidate-move search would have revealed.",
    },
    "material": {
        "beginner": "Before you move, ask: after this move, which of my pieces can be captured for free?",
        "intermediate": "After choosing a move, do a blunder check: which pieces become undefended, and what "
        "captures or double attacks does the opponent get?",
        "advanced": "Check the opponent's best forcing reply to your candidate move, not just the obvious one; "
        "the material was lost to a concrete sequence, not to a single capture.",
    },
    "fork": {
        "beginner": "Watch out for squares where one enemy piece can attack two of yours at once — "
        "knights are especially good at this.",
        "intermediate": "Keep valuable pieces off squares that can be hit together, and check which squares "
        "the opponent's knights and queen can reach next move.",
        "advanced": "Map the opponent's double-attack squares before moving; pieces on the same knight or "
        "queen geometry are a liability.",
    },
    "line": {
        "beginner": "Be careful when your pieces stand on the same line as your king or queen — "
        "an enemy bishop, rook or queen can pin or skewer them.",
        "intermediate": "Look for alignments on files, ranks and diagonals: they create pins, skewers and "
        "discovered attacks.",
        "advanced": "Treat alignments between your king, queen and loose pieces as tactical debts; resolve "
        "them before they can be exploited by a line piece.",
    },
    "gain": {
        "beginner": "When your opponent leaves a piece undefended, check whether you can win it.",
        "intermediate": "Look for your own forcing moves first: the engine found a way to win material here.",
        "advanced": "Opportunities appear when the opponent's pieces are loose; calculate forcing lines "
        "for yourself before choosing a safe-looking move.",
    },
    "king": {
        "beginner": "Pawns in front of your castled king protect it. Move them only with a good reason.",
        "intermediate": "Every pawn move near your king creates permanent weaknesses; check what the opponent's "
        "pieces can do with the new holes.",
        "advanced": "Weakening the king's pawn cover changes which attacking ideas work; evaluate the long-term "
        "holes, not just the immediate threat.",
    },
    "opening": {
        "beginner": "In the opening, develop your pieces, control the centre and castle early.",
        "intermediate": "Compare candidate moves by development and central control; small inaccuracies "
        "in the opening add up quickly.",
        "advanced": "Compare the plans behind the candidate moves — the engine's choice keeps better piece "
        "activity and structure.",
    },
    "middlegame": {
        "beginner": "Before moving, compare at least two candidate moves and ask which one improves your "
        "worst piece.",
        "intermediate": "Compare candidate moves by how they change piece activity, king safety and pawn "
        "structure, not only by immediate threats.",
        "advanced": "The difference is positional: weigh the long-term factors (activity, structure, "
        "weak squares) of each candidate rather than looking for a tactic.",
    },
    "endgame": {
        "beginner": "In the endgame, activate your king and push passed pawns.",
        "intermediate": "In endgames, king activity, passed pawns and tempo count are decisive — "
        "compare moves by those factors.",
        "advanced": "Endgames are decided by tempi and zugzwang-type details; calculate the race precisely "
        "instead of relying on general principles.",
    },
}

MOTIF_LESSON = {
    "allowed_mate": "mate",
    "back_rank": "mate",
    "missed_mate": "missed_mate",
    "hanging_piece": "material",
    "material_loss": "material",
    "fork": "fork",
    "double_attack": "fork",
    "pin": "line",
    "skewer": "line",
    "discovered_attack": "line",
    "material_gain": "gain",
    "king_exposure": "king",
}

MOTIF_PHRASE = {
    "allowed_mate": "a forced mate",
    "back_rank": "a back-rank mate",
    "missed_mate": "a missed mate",
    "hanging_piece": "an undefended piece",
    "material_loss": "a loss of material",
    "fork": "a fork",
    "double_attack": "a double attack",
    "pin": "a pin",
    "skewer": "a skewer",
    "discovered_attack": "a discovered attack",
    "material_gain": "a material win",
    "king_exposure": "a weakened king",
}


@dataclass(frozen=True)
class MaterialSwing:
    delta: int  # material change for the mover along the line (negative = mover loses material)
    plies: int


def material_swing(fen: str, moves: list[str], color: chess.Color, max_plies: int = 8) -> MaterialSwing:
    board = chess.Board(fen)
    start = material_balance(board)
    plies = 0
    for san in moves[:max_plies]:
        try:
            board.push_san(san)
        except ValueError:
            break
        plies += 1
    delta = material_balance(board) - start
    return MaterialSwing(delta if color == chess.WHITE else -delta, plies)


def describe_eval(evaluation: Evaluation, mover: chess.Color) -> str:
    if evaluation.mate is not None:
        side = "White" if evaluation.winner == chess.WHITE else "Black"
        if evaluation.mate == 0:
            return f"checkmate — {side} has won"
        return f"a forced mate for {side} in {abs(evaluation.mate)}"
    cp = evaluation.cp or 0
    magnitude = abs(cp)
    side = "White" if cp > 0 else "Black"
    if magnitude < 50:
        return "roughly equal"
    if magnitude < 150:
        return f"slightly better for {side}"
    if magnitude < 400:
        return f"clearly better for {side}"
    return f"winning for {side}"


def numbered_line(fen: str, moves: list[str]) -> str:
    board = chess.Board(fen)
    parts: list[str] = []
    for index, san in enumerate(moves):
        if board.turn == chess.WHITE:
            parts.append(f"{board.fullmove_number}. {san}")
        elif index == 0:
            parts.append(f"{board.fullmove_number}… {san}")
        else:
            parts.append(san)
        try:
            board.push_san(san)
        except ValueError:
            break
    return " ".join(parts)


def _primary_annotation(ctx: MoveContext, line: str) -> dict[str, object] | None:
    for annotation in ctx.annotations:
        if annotation.get("line") == line and annotation.get("confidence") == "engine_confirmed":
            return annotation
    for annotation in ctx.annotations:
        if annotation.get("line") == line:
            return annotation
    return None


def _annotation_sentence(annotation: dict[str, object]) -> str:
    text = str(annotation.get("description", "")).strip()
    if annotation.get("confidence") == "heuristic":
        return f"Pattern hint (heuristic, not proven by the engine line): {text}"
    return text


def _eval_phrase(evaluation: Evaluation, ctx: MoveContext, level: str) -> str:
    words = describe_eval(evaluation, ctx.mover)
    if level == "beginner" or evaluation.mate is not None:
        return words
    return f"{evaluation.format()} ({words})"


def compute_difficulty(ctx: MoveContext) -> tuple[Difficulty, str]:
    """How hard the idea was to see, judged from the engine lines (not from the reader's level)."""
    reply = ctx.reply_line.san if ctx.reply_line else []
    motifs = {str(a.get("motif")) for a in ctx.annotations}
    mate_after = ctx.eval_after.mate
    if "allowed_mate" in ctx.flags and mate_after is not None and abs(mate_after) <= 2:
        moves = abs(mate_after)
        return "Beginner", f"The opponent's mate takes only {moves} move{'s' if moves != 1 else ''}."
    if "missed_mate" in ctx.flags and ctx.eval_before.mate is not None and abs(ctx.eval_before.mate) <= 1:
        return "Beginner", "The missed win was a mate in one."
    swing = material_swing(ctx.fen_after, reply, ctx.mover, max_plies=2)
    if swing.delta <= -3:
        return "Beginner", "The opponent wins material on the very next move."
    long_swing = material_swing(ctx.fen_after, reply, ctx.mover, max_plies=8)
    tactical = motifs & set(MOTIF_LESSON)
    if long_swing.delta <= -2 or tactical or mate_after is not None:
        plies = max(long_swing.plies, 1)
        if plies >= 7 and swing.delta > -2:
            return "Advanced", "The refutation only becomes clear after a long forcing sequence."
        return "Intermediate", "The punishment is a short tactical sequence rather than a single capture."
    return "Advanced", "No material changes hands in the engine line; the loss is positional."


def _what_happened(ctx: MoveContext, level: str) -> str:
    before = _eval_phrase(ctx.eval_before, ctx, level)
    after = _eval_phrase(ctx.eval_after, ctx, level)
    text = (
        f"{ctx.mover_name} played {ctx.move_label} {ctx.played_san}. Before the move the engine rated the position "
        f"as {before}; after it, {after}."
    )
    if ctx.eval_before.mate is None and ctx.eval_after.mate is None:
        text += (
            f" {ctx.mover_name}'s winning chances went from {ctx.win_before:.0f}% to {ctx.win_after:.0f}%."
        )
    if ctx.terminal_after:
        text += f" The game ended immediately ({ctx.terminal_after})."
    return text


def _why_mistake(ctx: MoveContext, level: str) -> tuple[str, list[CitedLine]]:
    cited: list[CitedLine] = []
    reply = ctx.reply_line.san if ctx.reply_line else []
    shown = reply[: LINE_PLIES[level]]
    annotation = _primary_annotation(ctx, "played")
    parts: list[str] = []

    if "allowed_mate" in ctx.flags and ctx.eval_after.mate is not None and shown:
        parts.append(
            f"It allows a forced mate: {ctx.opponent_name} mates in {abs(ctx.eval_after.mate)}, "
            f"starting with {shown[0]}."
            + (f" The engine's line: {numbered_line(ctx.fen_after, shown)}." if level != "beginner" else "")
        )
        cited.append(CitedLine(origin="after", moves=shown))
    elif "missed_mate" in ctx.flags and ctx.eval_before.mate is not None and ctx.best_san:
        parts.append(
            f"{ctx.mover_name} had a forced mate in {abs(ctx.eval_before.mate)} starting with {ctx.best_san}, "
            f"and {ctx.played_san} lets it slip."
        )
    if annotation is not None and annotation.get("motif") not in ("allowed_mate", "missed_mate"):
        parts.append(_annotation_sentence(annotation))
    if not parts or (annotation is None and "allowed_mate" not in ctx.flags):
        swing = material_swing(ctx.fen_after, reply, ctx.mover)
        if shown and swing.delta <= -1:
            parts.append(
                f"In the engine's main line {ctx.opponent_name} answers {shown[0]}, and {ctx.mover_name} ends up "
                f"about {-swing.delta} point{'s' if swing.delta != -1 else ''} of material down."
            )
            cited.append(CitedLine(origin="after", moves=shown))
        elif not parts:
            parts.append(
                "No material is lost in the engine's line, so this is a positional or strategic error: "
                f"the move gives {ctx.opponent_name} an easier position than the engine's choice would have."
            )
    if shown and not cited and level != "beginner":
        parts.append(f"The engine's best reply line is {numbered_line(ctx.fen_after, shown)}.")
        cited.append(CitedLine(origin="after", moves=shown))
    return " ".join(parts), cited


def _what_to_play(ctx: MoveContext, level: str) -> tuple[str, list[CitedLine]]:
    best = ctx.principal_best_line
    if not ctx.best_san or best is None:
        return "The engine did not return an alternative line for this position.", []
    shown = best.san[: LINE_PLIES[level]]
    text = f"The engine preferred {ctx.best_san}"
    if len(shown) > 1:
        text += f", continuing {numbered_line(ctx.fen_before, shown)}"
    text += f". That line is evaluated as {_eval_phrase(best.evaluation, ctx, level)}."
    best_annotation = _primary_annotation(ctx, "best")
    if best_annotation is not None:
        text += " " + _annotation_sentence(best_annotation)
    return text, [CitedLine(origin="before", moves=shown)]


def _overlooked(ctx: MoveContext, level: str) -> str:
    reply: EngineLineInfo | None = ctx.reply_line
    annotation = _primary_annotation(ctx, "played")
    if "missed_mate" in ctx.flags and ctx.best_san:
        return f"The forcing move {ctx.best_san}: checking every check and capture would have revealed the mate."
    if reply and reply.san:
        sentence = f"The key reply was {reply.san[0]}"
        if annotation is not None and annotation.get("motif") in MOTIF_LESSON:
            sentence += f" — the engine line shows {MOTIF_PHRASE.get(str(annotation.get('motif')), 'a tactic')}"
        sentence += "."
        if annotation is None:
            sentence += (
                " The engine data does not single out one tactical idea; compare the engine's line with the game "
                "move by move to see what changed."
            )
        return sentence
    return "The engine data does not single out one concrete idea for this move."


def _lesson(ctx: MoveContext, level: str) -> str:
    for annotation in ctx.annotations:
        key = MOTIF_LESSON.get(str(annotation.get("motif")))
        if key:
            return LESSONS[key][level]
    if "allowed_mate" in ctx.flags:
        return LESSONS["mate"][level]
    if "missed_mate" in ctx.flags:
        return LESSONS["missed_mate"][level]
    if "missed_opportunity" in ctx.flags:
        return LESSONS["gain"][level]
    phase = ctx.phase if ctx.phase in LESSONS else "middlegame"
    return LESSONS[phase][level]


def _headline(ctx: MoveContext) -> str:
    if "allowed_mate" in ctx.flags:
        return f"{ctx.played_san} allowed a forced mate"
    if "missed_mate" in ctx.flags:
        return f"A forced mate with {ctx.best_san} was missed"
    annotation = _primary_annotation(ctx, "played")
    if annotation is not None and annotation.get("confidence") == "engine_confirmed":
        return f"{ctx.played_san} ran into {MOTIF_PHRASE.get(str(annotation.get('motif')), 'a tactic')}"
    if ctx.best_san and not ctx.played_is_best:
        return f"{ctx.best_san} was stronger than {ctx.played_san}"
    return f"{ctx.played_san} gave away part of the advantage"


def explain(ctx: MoveContext, level: Level) -> CoachExplanationContent:
    why, why_lines = _why_mistake(ctx, level)
    play, play_lines = _what_to_play(ctx, level)
    difficulty, reason = compute_difficulty(ctx)
    draft = CoachDraft(
        headline=_headline(ctx),
        what_happened=_what_happened(ctx, level),
        why_mistake=why,
        what_to_play=play,
        overlooked=_overlooked(ctx, level),
        how_to_improve=_lesson(ctx, level),
        recommended_move=ctx.best_san or ctx.played_san,
        cited_lines=[*why_lines, *play_lines],
    )
    return CoachExplanationContent(**draft.model_dump(), difficulty=difficulty, difficulty_reason=reason)
