from __future__ import annotations

from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.common.models import TimeStampedModel, UUIDModel, one_of


class PgnImport(UUIDModel, TimeStampedModel):
    """Raw PGN kept between preview and commit. Purged after 24 h (uncommitted) / 7 days."""

    class Source(models.TextChoices):
        UPLOAD = "upload", "File upload"
        PASTE = "paste", "Pasted text"

    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="pgn_imports")
    source = models.CharField(max_length=10, choices=Source.choices)
    original_filename = models.CharField(max_length=120, blank=True)  # display only, never used as a path
    raw_text = models.TextField()
    game_count = models.PositiveIntegerField(default=0)
    committed = models.JSONField(default=dict, blank=True)  # {"<index>": "<game uuid>"}

    class Meta:
        indexes = [models.Index(fields=["created_at"], name="pgnimport_created_idx")]  # hourly purge


class GameResult(models.TextChoices):
    WHITE_WINS = "1-0", "White won"
    BLACK_WINS = "0-1", "Black won"
    DRAW = "1/2-1/2", "Draw"
    UNFINISHED = "*", "Unfinished"


class Side(models.TextChoices):
    WHITE = "white", "White"
    BLACK = "black", "Black"


class Game(UUIDModel, TimeStampedModel):
    # Indexed by game_owner_created_idx, whose first column is the owner.
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="games", db_index=False
    )
    source_import = models.ForeignKey(
        PgnImport, on_delete=models.SET_NULL, null=True, blank=True, related_name="games"
    )
    source_index = models.PositiveIntegerField(null=True, blank=True)

    # The owner's own name for the game, or "". Never shared; the PGN tags below stay as imported.
    title = models.CharField(max_length=120, blank=True, default="")
    white = models.CharField(max_length=200)
    black = models.CharField(max_length=200)
    white_elo = models.PositiveIntegerField(null=True, blank=True)
    black_elo = models.PositiveIntegerField(null=True, blank=True)
    event = models.CharField(max_length=200, blank=True)
    site = models.CharField(max_length=200, blank=True)
    round = models.CharField(max_length=50, blank=True)
    date = models.CharField(max_length=10, blank=True)  # "YYYY.MM.DD", "??" for an unknown month or day
    played_on = models.DateField(null=True, blank=True)  # set only when the PGN date is complete
    result = models.CharField(max_length=7, choices=GameResult.choices, default=GameResult.UNFINISHED)
    termination = models.CharField(max_length=120, blank=True)
    final_status = models.CharField(max_length=32, blank=True)  # checkmate / stalemate / ... / ongoing
    eco = models.CharField(max_length=3, blank=True)
    opening = models.CharField(max_length=200, blank=True)
    time_control = models.CharField(max_length=50, blank=True)

    initial_fen = models.CharField(max_length=100)
    ply_count = models.PositiveIntegerField()
    pgn = models.TextField()  # the stored game written out: tags, main line, comments, symbols (export_pgn)
    headers = models.JSONField(default=dict, blank=True)  # every tag as written
    intro_comment = models.CharField(max_length=1000, blank=True, default="")  # before the first move
    # The same game imported again by its owner is found by this (normalise.game_fingerprint). NULL only for
    # games that already had an identical twin when fingerprints were introduced (migration 0005).
    fingerprint = models.CharField(max_length=64, null=True, blank=True)  # noqa: DJ001
    has_clock_data = models.BooleanField(default=False)
    # NULL = unknown side (tri-state); deliberately not "".
    user_color = models.CharField(max_length=5, choices=Side.choices, null=True, blank=True)  # noqa: DJ001

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["owner", "-created_at"], name="game_owner_created_idx")]
        constraints = [
            one_of("result", GameResult.values, name="game_result_valid"),
            one_of("user_color", Side.values, null=True, name="game_user_color_valid"),
            models.UniqueConstraint(fields=["owner", "fingerprint"], name="uniq_game_owner_fingerprint"),
            models.CheckConstraint(condition=Q(eco="") | Q(eco__regex=r"^[A-E][0-9]{2}$"), name="game_eco_valid"),
            models.CheckConstraint(
                condition=Q(date="") | Q(date__regex=r"^[0-9]{4}\.([0-9]{2}|\?\?)\.([0-9]{2}|\?\?)$"),
                name="game_date_valid",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.white} vs {self.black}"


class GameMove(models.Model):
    game = models.ForeignKey(Game, on_delete=models.CASCADE, related_name="moves", db_index=False)  # uniq_game_move_ply
    ply = models.PositiveSmallIntegerField()  # 1-based half-move index
    san = models.CharField(max_length=12)
    uci = models.CharField(max_length=5)
    fen_after = models.CharField(max_length=100)
    clock_seconds = models.FloatField(null=True, blank=True)
    comment = models.CharField(max_length=1000, blank=True, default="")  # after the move, commands removed
    nags = models.JSONField(default=list, blank=True)  # annotation symbols as NAG numbers: 1 = "!", 1–255

    class Meta:
        ordering = ["ply"]
        constraints = [
            models.UniqueConstraint(fields=["game", "ply"], name="uniq_game_move_ply"),
            models.CheckConstraint(condition=Q(ply__gte=1), name="game_move_ply_positive"),
        ]

    @property
    def color(self) -> str:
        """Side that played this move (assumes the game started with White to move or not)."""
        return "white" if " b " in self.fen_after else "black"
