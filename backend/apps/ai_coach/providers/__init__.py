"""LLM provider abstraction. Credentials come only from settings, which read the environment."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol

from django.conf import settings

from ..schemas import CoachDraft


class ProviderError(Exception):
    """A provider call failed. ``code`` is safe to store and show; ``message`` never holds secrets."""

    def __init__(self, code: str, message: str, *, retryable: bool = False) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.retryable = retryable


class CoachProvider(Protocol):
    name: str
    model: str

    def generate(self, system: str, prompt: str) -> CoachDraft: ...


@dataclass(frozen=True)
class ProviderStatus:
    provider: str  # none | anthropic | openai
    configured: bool
    model: str
    reason: str  # why it is not configured, if it is not

    def to_dict(self) -> dict[str, object]:
        return {"provider": self.provider, "configured": self.configured, "model": self.model, "reason": self.reason}


DEFAULT_MODELS = {"anthropic": "claude-opus-5-5", "openai": ""}


def provider_status() -> ProviderStatus:
    name = (settings.AI_PROVIDER or "none").strip().lower()
    model = settings.AI_MODEL or DEFAULT_MODELS.get(name, "")
    if name in ("", "none"):
        return ProviderStatus("none", False, "", "No AI provider is configured; explanations are engine-based.")
    if name == "anthropic":
        if not settings.ANTHROPIC_API_KEY:
            return ProviderStatus(name, False, model, "ANTHROPIC_API_KEY is not set.")
        return ProviderStatus(name, True, model, "")
    if name == "openai":
        if not settings.OPENAI_API_KEY:
            return ProviderStatus(name, False, model, "OPENAI_API_KEY is not set.")
        if not model:
            return ProviderStatus(name, False, model, "AI_MODEL must name the model for an OpenAI-compatible API.")
        return ProviderStatus(name, True, model, "")
    return ProviderStatus(name, False, model, f"Unknown AI_PROVIDER '{name}'.")


def get_provider() -> CoachProvider | None:
    status = provider_status()
    if not status.configured:
        return None
    if status.provider == "anthropic":
        from .anthropic_provider import AnthropicProvider

        return AnthropicProvider(model=status.model)
    from .openai_compat import OpenAICompatibleProvider

    return OpenAICompatibleProvider(model=status.model)
