from __future__ import annotations

from typing import Any, ClassVar

from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.db import models
from django.db.models.functions import Lower


class ExplanationLevel(models.TextChoices):
    BEGINNER = "beginner", "Beginner"
    INTERMEDIATE = "intermediate", "Intermediate"
    ADVANCED = "advanced", "Advanced"


class BoardTheme(models.TextChoices):
    IVORY = "ivory", "Ivory"
    WALNUT = "walnut", "Walnut"
    SLATE = "slate", "Slate"


class Language(models.TextChoices):
    """Interface languages of release 1 (ADR-0009). Blank means none chosen yet: the device decides."""

    ENGLISH = "en", "English"
    RUSSIAN = "ru", "Russian"


class UserManager(BaseUserManager["User"]):
    use_in_migrations = True

    def _create(self, email: str, password: str | None, **extra: Any) -> User:
        if not email:
            raise ValueError("Email is required")
        user = self.model(email=self.normalize_email(email).lower(), **extra)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_user(self, email: str, password: str | None = None, **extra: Any) -> User:
        extra.setdefault("is_staff", False)
        extra.setdefault("is_superuser", False)
        return self._create(email, password, **extra)

    def create_superuser(self, email: str, password: str | None = None, **extra: Any) -> User:
        extra.update(is_staff=True, is_superuser=True)
        return self._create(email, password, **extra)


class User(AbstractUser):
    """Email-based account. ``player_aliases`` maps PGN player names to this user."""

    username = None  # type: ignore[assignment]
    email = models.EmailField("email address", unique=True)
    display_name = models.CharField(max_length=80, blank=True)
    player_aliases = models.JSONField(default=list, blank=True)
    explanation_level = models.CharField(
        max_length=16, choices=ExplanationLevel.choices, default=ExplanationLevel.INTERMEDIATE
    )
    board_theme = models.CharField(max_length=16, choices=BoardTheme.choices, default=BoardTheme.IVORY)
    # The interface language chosen on this account. Coach explanations and videos made later use it too
    # (ADR-0009, ADR-0017). Blank until the user picks one, so an older account keeps its device's language.
    language = models.CharField(max_length=2, choices=Language.choices, blank=True, default="")

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS: ClassVar[list[str]] = []

    objects = UserManager()  # type: ignore[misc]

    class Meta(AbstractUser.Meta):
        constraints: ClassVar[list[models.BaseConstraint]] = [
            # The manager stores addresses in lower case; this makes the database refuse any other path, so
            # ``unique=True`` on ``email`` is case-insensitive uniqueness (ADR-0013).
            models.CheckConstraint(condition=models.Q(email=Lower("email")), name="users_user_email_lowercase"),
            models.CheckConstraint(
                condition=models.Q(language__in=["", *Language.values]), name="users_user_language_valid"
            ),
        ]

    def __str__(self) -> str:
        return self.email

    def matches_player(self, name: str) -> bool:
        needle = name.strip().casefold()
        return bool(needle) and any(needle == a.strip().casefold() for a in self.player_aliases)
