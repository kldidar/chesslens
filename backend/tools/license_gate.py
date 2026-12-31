"""Licence gate for the backend's runtime dependencies (R-13).

Walks the runtime closure of ``pyproject.toml``'s ``[project].dependencies`` (extras followed, markers
evaluated for this machine, development tools left out) through the installed metadata, prints every
package with its licence, and fails when one of them:

* has a licence outside ``PERMISSIVE`` and is not in ``REVIEWED``;
* is in ``REVIEWED`` but now declares a different licence (read it again before changing the entry);
* declares no licence that can be read;
* is required but not installed (run ``uv sync``).

A ``REVIEWED`` entry that matches no installed runtime package also fails, so the list cannot go stale.
The reasons behind each entry are in ``docs/licensing.md``.

Usage (from ``backend/``): ``uv run python tools/license_gate.py``
"""

from __future__ import annotations

import re
import sys
import tomllib
from dataclasses import dataclass
from importlib import metadata
from pathlib import Path

from packaging.requirements import Requirement

PYPROJECT = Path(__file__).resolve().parents[1] / "pyproject.toml"

# SPDX identifiers that allow use in a program under any licence. "BSD" stands for a BSD licence whose
# variant the package does not name (every variant is permissive).
PERMISSIVE = frozenset(
    {"MIT", "MIT-0", "MIT-CMU", "BSD", "BSD-2-Clause", "BSD-3-Clause", "Apache-2.0", "ISC", "PSF-2.0"}
)

# Copyleft (or otherwise notable) packages whose terms were read and accepted, with the licence they had.
REVIEWED: dict[str, tuple[str, str]] = {
    "chess": ("GPL-3.0-or-later", "imported in-process; a distribution of ChessLens with it follows GPL-3.0"),
    "psycopg": ("LGPL-3.0-only", "unmodified, installed separately"),
    "psycopg-binary": ("LGPL-3.0-only", "unmodified, installed separately"),
    "cairosvg": ("LGPL-3.0-or-later", "unmodified, installed separately"),
    "certifi": ("MPL-2.0", "file-level copyleft; unmodified"),
    "imageio-ffmpeg": ("BSD-2-Clause", "the wrapper; the FFmpeg binary it ships is GPL-3.0, a separate program"),
}

# What packages write in the free-text ``License`` field or in classifiers, as SPDX identifiers.
ALIASES = {
    "MIT License": "MIT",
    "BSD License": "BSD",
    "New BSD": "BSD-3-Clause",
    "Apache Software License": "Apache-2.0",
    "PSFL": "PSF-2.0",
    "Python Software Foundation License": "PSF-2.0",
    "Mozilla Public License 2.0 (MPL 2.0)": "MPL-2.0",
    "ISC License (ISCL)": "ISC",
}
SPDX_ID = re.compile(r"^[A-Za-z0-9.+-]+$")


def canonical(name: str) -> str:
    return re.sub(r"[-_.]+", "-", name).lower()


def runtime_closure(roots: list[str]) -> tuple[dict[str, metadata.Distribution], set[str]]:
    """Installed distributions reachable from ``roots``, and the names that are required but missing."""
    found: dict[str, metadata.Distribution] = {}
    extras: dict[str, set[str]] = {}
    missing: set[str] = set()
    queue = [req for req in map(Requirement, roots) if req.marker is None or req.marker.evaluate({"extra": ""})]
    while queue:
        req = queue.pop()
        name = canonical(req.name)
        wanted = extras.get(name, set()) | set(req.extras)
        if name in found and wanted == extras[name]:
            continue
        try:
            dist = found.get(name) or metadata.distribution(req.name)
        except metadata.PackageNotFoundError:
            missing.add(name)
            continue
        found[name], extras[name] = dist, wanted
        for line in dist.requires or []:
            child = Requirement(line)
            if child.marker is None or any(child.marker.evaluate({"extra": extra}) for extra in {"", *wanted}):
                queue.append(child)
    return found, missing


def licence_of(meta: metadata.PackageMetadata) -> str | None:
    """The package's licence as an SPDX-style expression, or None when it declares nothing readable."""
    expression = (meta.get("License-Expression") or "").strip()
    if expression:
        return expression
    field = (meta.get("License") or "").strip()
    if field and "\n" not in field and len(field) <= 40:
        if field in ALIASES:
            return ALIASES[field]
        if all(SPDX_ID.match(part) for part in re.split(r" (?:OR|AND) ", field)):
            return field
    licence_classifiers = [c for c in meta.get_all("Classifier") or [] if c.startswith("License ::")]
    classified = sorted({ALIASES.get(c.split("::")[-1].strip(), "?") for c in licence_classifiers})
    if classified and "?" not in classified:
        return " OR ".join(classified)  # several licence classifiers mean a choice (dual licensing)
    return None


@dataclass(frozen=True)
class Verdict:
    ok: bool
    note: str


def judge(name: str, licence: str | None) -> Verdict:
    if licence is None:
        return Verdict(False, "no readable licence: read the project's licence, then add it to REVIEWED")
    if name in REVIEWED:
        expected, reason = REVIEWED[name]
        if licence != expected:
            return Verdict(False, f"was reviewed as {expected}, now declares {licence}: review it again")
        return Verdict(True, f"reviewed: {reason}")
    if "(" in licence:
        return Verdict(False, "compound expression: review it and add it to REVIEWED")
    if " OR " in licence:
        ok = any(part in PERMISSIVE for part in licence.split(" OR "))
    else:
        ok = all(part in PERMISSIVE for part in licence.split(" AND "))
    return Verdict(ok, "" if ok else "not permissive: review it and add it to REVIEWED with a reason")


def main(argv: list[str] | None = None) -> int:
    roots = tomllib.loads(PYPROJECT.read_text(encoding="utf-8"))["project"]["dependencies"]
    found, missing = runtime_closure(roots)
    failures = [f"{name}: required but not installed (run `uv sync`)" for name in sorted(missing)]
    reviewed = 0
    print(f"Runtime dependencies of {PYPROJECT.name}: {len(found)} installed packages")
    for name in sorted(found):
        meta = found[name].metadata
        licence = licence_of(meta)
        verdict = judge(name, licence)
        reviewed += name in REVIEWED and verdict.ok
        mark = "ok  " if verdict.ok else "FAIL"
        print(f"  {mark} {name:<24} {meta['Version']:<12} {licence or '-':<28} {verdict.note}".rstrip())
        if not verdict.ok:
            failures.append(f"{name}: {verdict.note}")
    stale = [name for name in REVIEWED if name not in found]
    failures += [f"{name}: listed in REVIEWED but not a runtime dependency (remove it)" for name in stale]
    if failures:
        print("\nLicence gate failed:", *failures, sep="\n  ", file=sys.stderr)
        return 1
    print(f"OK: {len(found) - reviewed} permissive, {reviewed} reviewed (docs/licensing.md).")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
