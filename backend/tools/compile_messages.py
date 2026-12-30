"""Compile ChessLens's own translations (``locale/<lang>/LC_MESSAGES/django.po``) into the ``.mo`` files Django reads.

    uv run python tools/compile_messages.py           # write every .mo next to its .po
    uv run python tools/compile_messages.py --check   # exit 1 if a committed .mo differs from its .po

Django's ``compilemessages`` needs GNU gettext's ``msgfmt``, which neither the development machine nor the
Docker image has. ChessLens's catalogues are small and use one subset of the PO format: ``msgid`` and
``msgstr`` with continuation lines and C escapes, and comments. No plural forms (messages are worded so that
they need none) and no ``msgctxt``. Anything else is refused rather than guessed. The ``.mo`` files are
committed, so neither CI nor Docker runs this; ``tests/test_translations.py`` fails when one is stale (ADR-0017).
"""

from __future__ import annotations

import ast
import struct
import sys
from pathlib import Path

LOCALE_DIR = Path(__file__).resolve().parents[1] / "locale"
MO_MAGIC = 0x950412DE


class PoError(ValueError):
    pass


def parse_po(text: str) -> dict[str, str]:
    """``msgid`` → ``msgstr``, the header (``msgid ""``) included. Untranslated entries are left out."""
    catalog: dict[str, str] = {}
    entry: dict[str, str] = {}
    key: str | None = None

    def finish() -> None:
        if "msgid" in entry:
            if "msgstr" not in entry:
                raise PoError(f"msgid {entry['msgid']!r} has no msgstr")
            if entry["msgid"] in catalog:
                raise PoError(f"msgid {entry['msgid']!r} appears twice")
            if entry["msgstr"]:
                catalog[entry["msgid"]] = entry["msgstr"]
        entry.clear()

    for number, raw in enumerate(text.splitlines(), start=1):
        line = raw.strip()
        if not line:
            finish()
            key = None
            continue
        if line.startswith("#"):
            continue
        if line.startswith('"'):
            if key is None:
                raise PoError(f"line {number}: a string outside an entry")
            entry[key] += _string(line, number)
            continue
        word, _, rest = line.partition(" ")
        if word not in ("msgid", "msgstr"):
            raise PoError(f"line {number}: {word!r} is not supported (only msgid and msgstr)")
        if word == "msgid" and "msgid" in entry:
            finish()
        key = word
        entry[key] = _string(rest.strip(), number)
    finish()
    return catalog


def _string(token: str, number: int) -> str:
    if len(token) < 2 or not (token.startswith('"') and token.endswith('"')):
        raise PoError(f"line {number}: expected a quoted string")
    value = ast.literal_eval(token)  # a PO string is a C string; Python's literal rules cover its escapes
    if not isinstance(value, str):
        raise PoError(f"line {number}: expected a string")
    return value


def compile_mo(catalog: dict[str, str]) -> bytes:
    """The GNU ``.mo`` layout (little-endian, no hash table), as Python's ``gettext`` module reads it."""
    keys = sorted(catalog)
    ids = b""
    strs = b""
    spans: list[tuple[int, int, int, int]] = []
    for key in keys:
        source, target = key.encode(), catalog[key].encode()
        spans.append((len(ids), len(source), len(strs), len(target)))
        ids += source + b"\0"
        strs += target + b"\0"
    header_size = 7 * 4
    table_size = 8 * len(keys)
    ids_start = header_size + 2 * table_size
    strs_start = ids_start + len(ids)
    originals = b"".join(struct.pack("<2I", length, ids_start + offset) for offset, length, _, _ in spans)
    translations = b"".join(struct.pack("<2I", length, strs_start + offset) for _, _, offset, length in spans)
    # magic, revision, count, offset of the originals table, offset of the translations table, hash size 0
    header = struct.pack("<7I", MO_MAGIC, 0, len(keys), header_size, header_size + table_size, 0, 0)
    return header + originals + translations + ids + strs


def catalogues() -> list[Path]:
    return sorted(LOCALE_DIR.glob("*/LC_MESSAGES/django.po"))


def main(argv: list[str]) -> int:
    check = "--check" in argv
    stale: list[str] = []
    for po in catalogues():
        mo = po.with_suffix(".mo")
        data = compile_mo(parse_po(po.read_text(encoding="utf-8")))
        if check:
            if not mo.exists() or mo.read_bytes() != data:
                stale.append(str(mo.relative_to(LOCALE_DIR.parent)))
        else:
            mo.write_bytes(data)
            print(f"wrote {mo.relative_to(LOCALE_DIR.parent)}")
    if stale:
        print("Out of date; run `uv run python tools/compile_messages.py`: " + ", ".join(stale))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
