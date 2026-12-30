"""The video's colours, read from the design tokens (DUP-1, ADR-0016).

``palette.json`` is generated from ``docs/design/tokens.json`` by ``npm run tokens`` in ``frontend/``, so a
video uses the same Graphite roles, classification colours and board colours as the app. The frontend's
``tooling/tokens.test.ts`` fails when the file is out of date; this module fails at import when a colour the
renderer needs is missing, so a renamed token cannot ship a video in a default colour.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from pathlib import Path

PALETTE_FILE = Path(__file__).resolve().parent / "palette.json"

RGB = tuple[int, int, int]

_HEX = re.compile(r"#[0-9a-fA-F]{6}")

#: Every role the renderer draws with; the file may hold more.
ROLES = (
    "sunken", "canvas", "surface", "raised", "hairline", "control",
    "primary", "secondary", "muted", "on-accent", "accent", "accent-ink",
    "q-best", "q-excellent", "q-good", "q-forced", "q-inaccuracy", "q-mistake", "q-blunder",
    "q-ink-best", "q-ink-blunder",
    "chart-white-fill", "chart-black-fill", "chart-line", "chart-baseline", "chart-grid", "chart-ring",
    "chart-cursor",
)
BOARD_ROLES = ("highlight-light", "highlight-dark", "arrow-engine", "arrow-refutation")
BOARD_THEMES = ("ivory", "walnut", "slate")


class PaletteError(ValueError):
    """palette.json is missing a colour the renderer needs, or holds a value that is not #rrggbb."""


def hex_rgb(value: str) -> RGB:
    if not isinstance(value, str) or not _HEX.fullmatch(value):
        raise PaletteError(f"not a #rrggbb colour: {value!r}")
    return int(value[1:3], 16), int(value[3:5], 16), int(value[5:7], 16)


@dataclass(frozen=True)
class Palette:
    theme: str
    roles: dict[str, RGB]
    board: dict[str, RGB]
    board_themes: dict[str, tuple[RGB, RGB]]


def _pick(section: object, names: tuple[str, ...], where: str) -> dict[str, RGB]:
    if not isinstance(section, dict):
        raise PaletteError(f"{where} is missing")
    missing = [name for name in names if name not in section]
    if missing:
        raise PaletteError(f"{where} lacks {', '.join(missing)}")
    return {name: hex_rgb(section[name]) for name in names}


def parse_palette(data: object) -> Palette:
    if not isinstance(data, dict):
        raise PaletteError("palette.json is not an object")
    themes = data.get("board_themes")
    if not isinstance(themes, dict):
        raise PaletteError("board_themes is missing")
    board_themes: dict[str, tuple[RGB, RGB]] = {}
    for name in BOARD_THEMES:
        pair = _pick(themes.get(name), ("light", "dark"), f"board_themes.{name}")
        board_themes[name] = (pair["light"], pair["dark"])
    return Palette(
        theme=str(data.get("theme", "")),
        roles=_pick(data.get("roles"), ROLES, "roles"),
        board=_pick(data.get("board"), BOARD_ROLES, "board"),
        board_themes=board_themes,
    )


def load_palette(path: Path = PALETTE_FILE) -> Palette:
    return parse_palette(json.loads(path.read_text(encoding="utf-8")))
