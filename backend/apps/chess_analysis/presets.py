"""Analysis presets and reproducible configuration hashing."""

from __future__ import annotations

import hashlib
import json
from typing import Any

from django.conf import settings

ALGORITHM_VERSION = "2026.12-1"

PRESETS: dict[str, dict[str, Any]] = {
    "quick": {"depth": 12, "multipv": 2, "label": "Quick", "description": "Fast overview · depth 12 · 2 lines"},
    "standard": {"depth": 16, "multipv": 3, "label": "Standard", "description": "Balanced · depth 16 · 3 lines"},
    "deep": {"depth": 20, "multipv": 3, "label": "Deep", "description": "Thorough · depth 20 · 3 lines"},
}


def _parse_overrides(raw: str) -> dict[str, dict[str, int]]:
    """``"quick:depth=10,multipv=2;standard:depth=14"`` → {"quick": {"depth": 10, ...}, ...}."""
    result: dict[str, dict[str, int]] = {}
    for chunk in filter(None, (c.strip() for c in raw.split(";"))):
        name, _, params = chunk.partition(":")
        values: dict[str, int] = {}
        for pair in filter(None, (p.strip() for p in params.split(","))):
            key, _, value = pair.partition("=")
            if key in ("depth", "multipv") and value.isdigit():
                values[key] = int(value)
        if name in PRESETS and values:
            result[name] = values
    return result


def get_presets() -> dict[str, dict[str, Any]]:
    presets = {name: dict(cfg) for name, cfg in PRESETS.items()}
    for name, values in _parse_overrides(settings.ANALYSIS_PRESET_OVERRIDES).items():
        presets[name].update(values)
    return presets


def build_run_config(preset: str) -> dict[str, Any]:
    cfg = get_presets()[preset]
    return {
        "preset": preset,
        "engine": {
            "depth": cfg["depth"],
            "multipv": cfg["multipv"],
            "time_cap_s": settings.ENGINE_MAX_SECONDS_PER_POSITION,
            "threads": settings.ENGINE_THREADS,
            "hash_mb": settings.ENGINE_HASH_MB,
        },
        "thresholds": dict(settings.CLASSIFICATION_THRESHOLDS),
        "algorithm_version": ALGORITHM_VERSION,
    }


def stable_hash(data: Any) -> str:
    return hashlib.sha256(json.dumps(data, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def engine_cache_key(engine_name: str, engine_cfg: dict[str, Any]) -> str:
    """Cache key for PositionEvaluation: anything that can change the engine's output."""
    return stable_hash({"engine": engine_name, **{k: engine_cfg[k] for k in
                        ("depth", "multipv", "time_cap_s", "threads", "hash_mb")}})


def probe_config() -> dict[str, Any]:
    return {
        "depth": settings.ENGINE_PROBE_DEPTH,
        "multipv": settings.ENGINE_PROBE_MULTIPV,
        "time_cap_s": settings.ENGINE_MAX_SECONDS_PER_POSITION,
        "threads": settings.ENGINE_THREADS,
        "hash_mb": settings.ENGINE_HASH_MB,
    }


def probe_cache_key() -> str:
    return stable_hash({"probe": True, **probe_config()})
