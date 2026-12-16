"""Any OpenAI-compatible chat-completions endpoint (self-hosted or third-party), via plain HTTP.

The response must be JSON matching :class:`CoachDraft`; it is validated with Pydantic and then by
the chess validator like every other draft.
"""

from __future__ import annotations

import json
from typing import Any

import httpx
import pydantic
from django.conf import settings

from ..schemas import CoachDraft
from . import ProviderError


class OpenAICompatibleProvider:
    name = "openai"

    def __init__(self, model: str, transport: httpx.BaseTransport | None = None) -> None:
        self.model = model
        self._client = httpx.Client(
            base_url=settings.OPENAI_BASE_URL.rstrip("/"),
            timeout=settings.AI_TIMEOUT_SECONDS,
            transport=transport,
            headers={"Authorization": f"Bearer {settings.OPENAI_API_KEY}"},
        )

    def generate(self, system: str, prompt: str) -> CoachDraft:
        body: dict[str, Any] = {
            "model": self.model,
            "max_tokens": settings.AI_MAX_OUTPUT_TOKENS,
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": prompt}],
            "response_format": {
                "type": "json_schema",
                "json_schema": {"name": "coach_draft", "strict": True, "schema": CoachDraft.model_json_schema()},
            },
        }
        try:
            response = self._client.post("/chat/completions", json=body)
        except httpx.TimeoutException as exc:
            raise ProviderError("provider_timeout", "The AI provider timed out.", retryable=True) from exc
        except httpx.HTTPError as exc:
            raise ProviderError("provider_unavailable", "The AI provider could not be reached.",
                                retryable=True) from exc
        if response.status_code in (401, 403):
            raise ProviderError("provider_auth", "The AI provider rejected the configured credentials.")
        if response.status_code == 429:
            raise ProviderError("provider_rate_limited", "The AI provider is rate limiting requests.", retryable=True)
        if response.status_code >= 400:
            raise ProviderError("provider_error", f"The AI provider returned an error ({response.status_code}).",
                                retryable=response.status_code >= 500)
        try:
            choice = response.json()["choices"][0]
            if choice.get("finish_reason") == "length":
                raise ProviderError("provider_truncated", "The AI response was cut off before it was complete.")
            return CoachDraft.model_validate(json.loads(choice["message"]["content"]))
        except ProviderError:
            raise
        except (KeyError, IndexError, TypeError, ValueError, pydantic.ValidationError) as exc:
            raise ProviderError("provider_invalid_output", "The AI response did not match the schema.") from exc
