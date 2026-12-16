"""Structured coach output. The same schema is used for LLM output and the deterministic fallback."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Level = Literal["beginner", "intermediate", "advanced"]
Difficulty = Literal["Beginner", "Intermediate", "Advanced"]


class CitedLine(BaseModel):
    """A variation quoted in the explanation. Must be a prefix of an engine line."""

    model_config = ConfigDict(extra="forbid")

    origin: Literal["before", "after"] = Field(
        description='"before" = a line from the position before the played move (an alternative); '
        '"after" = the opponent\'s best line after the played move (the punishment).'
    )
    moves: list[str] = Field(description="Moves in SAN, copied from the engine line, starting at its first move.")


class CoachDraft(BaseModel):
    """What the LLM must return. Prose only explains facts supplied in the engine data."""

    model_config = ConfigDict(extra="forbid")

    headline: str = Field(description="One short sentence naming the core lesson (max ~12 words).")
    what_happened: str = Field(description="What the player played and what changed (evaluation, material, threats).")
    why_mistake: str = Field(description="The tactical, positional or strategic reason, supported by the engine data.")
    what_to_play: str = Field(description="The engine's recommended move and the idea of its continuation.")
    overlooked: str = Field(
        description="The threat, loose piece, tactical idea or weakness the player missed — only if supported by "
        "the engine lines or annotations; otherwise say the engine data does not show a single concrete idea."
    )
    how_to_improve: str = Field(description="A practical, transferable lesson for future games.")
    recommended_move: str = Field(description="The engine best move in SAN, exactly as given in the data.")
    cited_lines: list[CitedLine] = Field(
        description="Every variation mentioned in the prose, each copied from an engine line.",
    )


class CoachExplanationContent(CoachDraft):
    """Stored content: the draft plus fields ChessLens computes itself from engine data."""

    difficulty: Difficulty
    difficulty_reason: str
