"""User-facing video options. The canonical JSON of a config (plus the analysis run) fully determines
the rendered video."""

from __future__ import annotations

import hashlib
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

Aspect = Literal["landscape", "portrait", "square"]
SIZES: dict[str, tuple[int, int]] = {"landscape": (1920, 1080), "portrait": (1080, 1920), "square": (1080, 1080)}
# Seconds per game move during normal playback.
SPEEDS: dict[str, float] = {"slow": 1.1, "normal": 0.7, "fast": 0.4}
RENDERER_VERSION = "video-v2"  # bump when the visual output changes


class VideoConfig(BaseModel):
    model_config = ConfigDict(extra="forbid")

    aspect: Aspect = "landscape"
    title: str = Field(default="", max_length=80)
    theme: Literal["ivory", "walnut", "slate"] = "walnut"
    speed: Literal["slow", "normal", "fast"] = "normal"
    orientation: Literal["auto", "white", "black"] = "auto"
    # Plies of the moments to feature; None = choose automatically by importance.
    moments: list[int] | None = Field(default=None, max_length=12)
    max_moments: int = Field(default=4, ge=0, le=8)
    target_duration: int = Field(default=90, ge=20, le=600, description="Seconds; capped by the server limit.")
    explanations: bool = True
    best_line: bool = True
    level: Literal["beginner", "intermediate", "advanced"] = "intermediate"

    @field_validator("title")
    @classmethod
    def _clean_title(cls, value: str) -> str:
        return " ".join(value.split())

    @field_validator("moments")
    @classmethod
    def _unique_plies(cls, value: list[int] | None) -> list[int] | None:
        if value is None:
            return None
        if any(p < 1 for p in value):
            raise ValueError("Moment plies must be positive.")
        return sorted(set(value))

    @property
    def size(self) -> tuple[int, int]:
        return SIZES[self.aspect]

    def fingerprint(self, run_id: str, fps: int) -> str:
        payload = f"{RENDERER_VERSION}|{run_id}|{fps}|{self.model_dump_json()}"
        return hashlib.sha256(payload.encode()).hexdigest()
