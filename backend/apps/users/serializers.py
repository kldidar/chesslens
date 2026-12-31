from __future__ import annotations

from typing import Any

from django.contrib.auth import password_validation
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils.translation import gettext as _
from django.utils.translation import gettext_noop
from rest_framework import serializers

from .emails import LANGUAGES
from .models import Language, User

MAX_ALIASES = 10
MAX_ALIAS_LENGTH = 64
# Field messages follow the request's language (ADR-0017); the Russian text is in locale/ru.
EMAIL_TAKEN = gettext_noop("An account with this email already exists.")


class UserSerializer(serializers.ModelSerializer[User]):
    class Meta:
        model = User
        fields = [
            "email",
            "display_name",
            "player_aliases",
            "explanation_level",
            "board_theme",
            "language",
            "date_joined",
        ]
        read_only_fields = ["email", "date_joined"]

    def validate_player_aliases(self, value: Any) -> list[str]:
        if not isinstance(value, list) or not all(isinstance(v, str) for v in value):
            raise serializers.ValidationError(_("Must be a list of names."))
        cleaned: list[str] = []
        seen: set[str] = set()
        for raw in value:
            name = raw.strip()
            if not name:
                continue
            if len(name) > MAX_ALIAS_LENGTH:
                raise serializers.ValidationError(
                    _("Names must be at most {limit} characters.").format(limit=MAX_ALIAS_LENGTH)
                )
            if name.casefold() not in seen:
                seen.add(name.casefold())
                cleaned.append(name)
        if len(cleaned) > MAX_ALIASES:
            raise serializers.ValidationError(_("At most {limit} names are allowed.").format(limit=MAX_ALIASES))
        return cleaned


class RegisterSerializer(serializers.Serializer[User]):
    email = serializers.EmailField(max_length=254)
    password = serializers.CharField(write_only=True, max_length=128, trim_whitespace=False)
    display_name = serializers.CharField(max_length=80, required=False, allow_blank=True)
    # The language the visitor signed up in, so the new account starts in it (ADR-0009).
    language = serializers.ChoiceField(choices=Language.choices, required=False)

    def validate_email(self, value: str) -> str:
        value = value.strip().lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError(_(EMAIL_TAKEN))
        return value

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        candidate = User(email=attrs["email"], display_name=attrs.get("display_name", ""))
        try:
            password_validation.validate_password(attrs["password"], candidate)
        except DjangoValidationError as exc:
            # Under the field, as the password change and reset report them, so the form shows the rules
            # next to the password (F-11-2; DRF would put them under non_field_errors).
            raise serializers.ValidationError({"password": list(exc.messages)}) from exc
        return attrs

    def create(self, validated_data: dict[str, Any]) -> User:
        return User.objects.create_user(
            email=validated_data["email"],
            password=validated_data["password"],
            display_name=validated_data.get("display_name", ""),
            language=validated_data.get("language", ""),
        )


class LoginSerializer(serializers.Serializer[Any]):
    email = serializers.EmailField(max_length=254)
    password = serializers.CharField(write_only=True, max_length=128, trim_whitespace=False)


class PasswordResetRequestSerializer(serializers.Serializer[Any]):
    email = serializers.EmailField(max_length=254)
    language = serializers.ChoiceField(choices=list(LANGUAGES), default="en")  # of the email


class PasswordResetConfirmSerializer(serializers.Serializer[Any]):
    uid = serializers.CharField(max_length=64)
    token = serializers.CharField(max_length=128)
    password = serializers.CharField(write_only=True, max_length=128, trim_whitespace=False)


class PasswordChangeSerializer(serializers.Serializer[Any]):
    current_password = serializers.CharField(write_only=True, max_length=128, trim_whitespace=False)
    new_password = serializers.CharField(write_only=True, max_length=128, trim_whitespace=False)
