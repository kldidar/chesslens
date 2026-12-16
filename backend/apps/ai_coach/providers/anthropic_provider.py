"""Claude via the official Anthropic SDK, with structured (schema-validated) output."""

from __future__ import annotations

import logging
from typing import Any, cast

import anthropic
import pydantic
from anthropic import omit
from django.conf import settings

from ..schemas import CoachDraft
from . import ProviderError

logger = logging.getLogger(__name__)

# Models that accept the server-side refusal fallback (beta). Other models are called without it.
_FALLBACK_MODELS = {"claude-fable-5-2", "claude-fable-5-1", "claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5"}
_FALLBACK_BETA = "server-side-fallback-2026-07-01"
_EFFORTS = {"low", "medium", "high", "xhigh", "max"}


class AnthropicProvider:
    name = "anthropic"

    def __init__(self, model: str, client: anthropic.Anthropic | None = None) -> None:
        self.model = model
        self._client = client or anthropic.Anthropic(
            api_key=settings.ANTHROPIC_API_KEY,
            timeout=settings.AI_TIMEOUT_SECONDS,
            max_retries=2,  # the SDK retries 429/5xx/connection errors with backoff
        )

    def generate(self, system: str, prompt: str) -> CoachDraft:
        use_fallback = self.model in _FALLBACK_MODELS
        effort = settings.AI_EFFORT if settings.AI_EFFORT in _EFFORTS else "medium"
        try:
            response = self._client.beta.messages.parse(
                model=self.model,
                max_tokens=settings.AI_MAX_OUTPUT_TOKENS,
                system=system,
                messages=[{"role": "user", "content": prompt}],
                thinking={"type": "adaptive"},
                output_config=cast(Any, {"effort": effort}),
                output_format=CoachDraft,
                betas=[_FALLBACK_BETA] if use_fallback else omit,
                fallbacks="default" if use_fallback else omit,
            )
        except anthropic.AuthenticationError as exc:
            raise ProviderError("provider_auth", "The AI provider rejected the configured credentials.") from exc
        except anthropic.PermissionDeniedError as exc:
            raise ProviderError("provider_auth", "The AI provider denied access for this model.") from exc
        except anthropic.NotFoundError as exc:
            raise ProviderError("provider_bad_config", "The configured AI model was not found.") from exc
        except anthropic.BadRequestError as exc:
            logger.warning("Anthropic rejected the coach request: %s", exc.message)
            raise ProviderError("provider_bad_request", "The AI provider rejected the request.") from exc
        except anthropic.RateLimitError as exc:
            raise ProviderError("provider_rate_limited", "The AI provider is rate limiting requests.",
                                retryable=True) from exc
        except anthropic.APIStatusError as exc:
            raise ProviderError("provider_error", f"The AI provider returned an error ({exc.status_code}).",
                                retryable=exc.status_code >= 500) from exc
        except anthropic.APITimeoutError as exc:
            raise ProviderError("provider_timeout", "The AI provider timed out.", retryable=True) from exc
        except anthropic.APIConnectionError as exc:
            raise ProviderError("provider_unavailable", "The AI provider could not be reached.",
                                retryable=True) from exc
        except pydantic.ValidationError as exc:
            raise ProviderError("provider_invalid_output", "The AI response did not match the schema.") from exc

        if response.stop_reason == "refusal":
            raise ProviderError("provider_refused", "The AI provider declined to answer.")
        if response.stop_reason == "max_tokens":
            raise ProviderError("provider_truncated", "The AI response was cut off before it was complete.")
        draft = response.parsed_output
        if draft is None:
            raise ProviderError("provider_invalid_output", "The AI response contained no structured output.")
        return draft
