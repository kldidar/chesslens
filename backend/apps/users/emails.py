"""Account emails, in plain text and in the two release-1 languages (ADR-0009).

Plain text on purpose: no HTML, no images, no tracking, nothing that loads from a server when the email is
opened.
"""

from __future__ import annotations

from .models import Language

# The interface languages (one list for the account setting and the emails).
LANGUAGES: tuple[str, ...] = tuple(Language.values)

_PASSWORD_RESET = {
    "en": (
        "Reset your ChessLens password",
        "Hello,\n\n"
        "Someone asked to reset the password of the ChessLens account that uses this email address. "
        "If it was you, open this link within {duration} and choose a new password:\n\n"
        "{link}\n\n"
        "The link works once. If you did not ask for this, ignore this email: your password stays as it is.\n\n"
        "ChessLens\n",
    ),
    "ru": (
        "Сброс пароля ChessLens",
        "Здравствуйте!\n\n"
        "Кто-то запросил сброс пароля для аккаунта ChessLens с этим адресом. "
        "Если это были вы, откройте ссылку в течение {duration} и задайте новый пароль:\n\n"
        "{link}\n\n"
        "Ссылка работает один раз. Если вы ничего не запрашивали, просто не обращайте внимания на это "
        "письмо: пароль останется прежним.\n\n"
        "ChessLens\n",
    ),
}


def _duration(language: str, minutes: int) -> str:
    if language == "ru":
        # "в течение" takes the genitive: 1, 21, 31 … минуты; every other number минут.
        word = "минуты" if minutes % 10 == 1 and minutes % 100 != 11 else "минут"
        return f"{minutes} {word}"
    return f"{minutes} minute" if minutes == 1 else f"{minutes} minutes"


def password_reset_email(language: str, *, link: str, minutes: int) -> tuple[str, str]:
    """Subject and body of the password-reset email. An unknown language falls back to English."""
    language = language if language in LANGUAGES else "en"
    subject, body = _PASSWORD_RESET[language]
    return subject, body.format(link=link, duration=_duration(language, minutes))
